// index.js
import { Client } from "discord.js-selfbot-v13";
import dotenv from "dotenv";

dotenv.config();

const client = new Client();

// ✅ Keywords you want to detect

const KEYWORDS = process.env.KEYWORDS?.split(",")
  .map((s) => s.trim())
  .filter(Boolean)
const keywordRegex = new RegExp(`\\b(${ KEYWORDS.join("|")})\\b`, "i");

client.on("ready", () => {
  console.log(`✅ Logged in as ${client.user.tag}`);
});

// ✅ Message listener
client.on("messageCreate", async (message) => {
  try {
    if (message.author.bot) return;

    // 🛑 Skip messages from the log channel (prevents infinite loops)
    if (message.channel.id === process.env.LOG_CHANNEL_ID) return;

    if (!message.content || !keywordRegex.test(message.content)) return;

    const matchedText = message.content;

    const who = message.member?.displayName || message.author.tag;
    const where = message.guild
      ? `${message.guild.name} / #${message.channel.name}`
      : "Direct Message";

    // ✅ Correct jump link (server/channel/message or DM)
    const jump = message.guild
      ? `https://discord.com/channels/${message.guild.id}/${message.channel.id}/${message.id}`
      : `https://discord.com/channels/@me/${message.channel.id}/${message.id}`;

    const logText = `**Keyword hit detected!**\n\n> ${matchedText}\n\n**Author:** ${who}\n**Channel:** ${where}\n**Link:** ${jump}`;

    // ✅ Send to log channel
    const logChannelId = process.env.LOG_CHANNEL_ID;
    const logChannel = await client.channels
      .fetch(logChannelId)
      .catch(() => null);

    if (!logChannel) {
      console.warn(`⚠️ Could not fetch log channel ID ${logChannelId}`);
      return;
    }

    await logChannel.send({ content: logText });
    console.log(`📩 Logged match from ${who} in ${where}`);
  } catch (err) {
    console.error("❌ Error handling message:", err);
  }
});

// ✅ Login with your user token
client.login(process.env.TOKEN);
