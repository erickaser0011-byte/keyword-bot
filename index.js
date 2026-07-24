// index.js

import { Client } from "discord.js-selfbot-v13";
import dotenv from "dotenv";
import axios from "axios";
import express from "express";


dotenv.config();

// Render Health Check Server
const app = express();
const PORT = process.env.PORT || 3000;
app.get("/", (req, res) => res.send("Ticket Monitor Active"));
app.listen(PORT, () => console.log(`Health check live on port ${PORT}`));

const client = new Client({
  checkUpdate: false,
});

// =========================
// Keywords Configuration
// =========================

const KEYWORDS =
  process.env.KEYWORDS?.split(",")
    .map((s) => s.trim())
    .filter(Boolean) || [];

const escapedKeywords = KEYWORDS.map((k) =>
  k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
);

const keywordRegex =
  escapedKeywords.length > 0
    ? new RegExp(`\\b(${escapedKeywords.join("|")})\\b`, "i")
    : null;

// Helper to escape HTML characters safely so messages don't crash Telegram
function escapeHTML(str) {
  if (!str) return "";
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Helper to format date into YYYY-MM-DD
function formatDate(date) {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Helper to calculate age days and assign the exact status emoji
function getAccountAgeDetails(createdTimestamp) {
  const createdDateStr = formatDate(createdTimestamp);
  const diffTime = Math.abs(Date.now() - createdTimestamp);
  const daysOld = Math.floor(diffTime / (1000 * 60 * 60 * 24));

  let statusEmoji = "⚪"; // White: Old/Established profile (> 60 days)
  if (daysOld === 0) {
    statusEmoji = "🔴"; // Red: Created today (0 days old)
  } else if (daysOld >= 1 && daysOld <= 7) {
    statusEmoji = "🟡"; // Yellow: Fresh burner profile (1-7 days old)
  } else if (daysOld > 7 && daysOld <= 60) {
    statusEmoji = "🔵"; // Blue: Young account (8-60 days old)
  }

  return { createdDateStr, daysOld, statusEmoji };
}

// =========================
// Telegram Sender Engine
// =========================

async function sendTelegramMessage(text) {
  try {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;

    if (!token || !chatId) return;

    await axios.post(`https://api.telegram.org/bot${token}/sendMessage`, {
      chat_id: chatId,
      text,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    });
    console.log("📲 Telegram alert dispatched smoothly!");
  } catch (err) {
    console.error(
      "❌ Telegram API Error Details:",
      err.response?.data || err.message
    );
  }
}

// =========================
// Bot Initialization
// =========================

client.on("ready", () => {
  console.log(`✅ Combined Self-bot logged in as ${client.user.tag}`);
  console.log(`🔍 Monitoring keywords and tracking server joins globally...`);
});

// ==========================================
// EVENT 1: Capture when a user joins a server
// ==========================================
client.on("guildMemberAdd", async (member) => {
  try {
    const username = member.user.username;
    const serverName = member.guild.name;

    // 1. Fetch extensive user properties to parse the profile Bio
    let userBio = "None";
    try {
      const fullUser = await client.users.fetch(member.id, { force: true });
      if (fullUser && fullUser.aboutMe) {
        userBio = fullUser.aboutMe;
      }
    } catch (e) {
      userBio = "Unable to load bio";
    }

    // 2. Parse account calculations
    const { createdDateStr, daysOld, statusEmoji } = getAccountAgeDetails(
      member.user.createdTimestamp
    );

    // ==========================================
    // FULL JOIN NOTIFICATION LAYOUT (Includes Bio)
    // ==========================================
    const joinText = `🎉 <b>New member joined</b>
🏠 <b>Server joined:</b> ${escapeHTML(serverName)}
👤 <b>Display name:</b> ${escapeHTML(member.displayName || username)}
🆔 <b>Username:</b> <code>${escapeHTML(username)}</code> | ${member.id}
📝 <b>Bio:</b> ${escapeHTML(userBio)}
📅 <b>Account created:</b> ${createdDateStr} (${statusEmoji} ${daysOld} days old)`;

    await sendTelegramMessage(joinText);
    console.log(`👤 Tracked new join entry: ${username} on ${serverName}`);
  } catch (err) {
    console.error("❌ Error handling guildMemberAdd:", err);
  }
});

// ==========================================
// EVENT 2: Core Message Keyword Scanner
// ==========================================
client.on("messageCreate", async (message) => {
  try {
    if (message.author.bot) return;
    if (!keywordRegex) return;

    // Skip tracking loops if log channel matched
    if (
      process.env.LOG_CHANNEL_ID &&
      message.channel.id === process.env.LOG_CHANNEL_ID
    ) {
      return;
    }

    if (!message.content) return;

    const match = message.content.match(keywordRegex);
    if (!match) return;

    const matchedKeyword = match[0];
    const username = message.author.username;

    // Parse age calculations cleanly
    const { daysOld, statusEmoji } = getAccountAgeDetails(
      message.author.createdTimestamp
    );

    const where = message.guild ? `${message.guild.name}` : "Direct Message";
    const jump = message.guild
      ? `https://discord.com/channels/${message.guild.id}/${message.channel.id}/${message.id}`
      : `https://discord.com/channels/@me/${message.channel.id}/${message.id}`;

    // Clean user format fallback to completely prevent naked bracket HTML issues
    const cleanUserTag = `@${username} (${message.author.id})`;

    // ==========================================
    // KEYWORD TRACKER NOTIFICATION LAYOUT (No Bio, Compact Color)
    // ==========================================
    const keywordText = `🛠 <b>Support Message Detected</b>
📢 <b>Server:</b> ${escapeHTML(where)}
🆔 <b>Username:</b> <code>${escapeHTML(
      username
    )}</code> | ${statusEmoji} ${daysOld} d
💬 <b>User:</b> ${escapeHTML(cleanUserTag)}
💬 <b>Message:</b> ${escapeHTML(message.content)}

🔗 <b>Link:</b> <a href="${jump}">Jump to Message</a>`;

    await sendTelegramMessage(keywordText);
    console.log(
      `📩 Keyword "${matchedKeyword}" tracked from ${username} (${daysOld} days old)`
    );
  } catch (err) {
    console.error("❌ Error handling messageCreate:", err);
  }
});

client.login(process.env.DISCORD_TOKEN);
