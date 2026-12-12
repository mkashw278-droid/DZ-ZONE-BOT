require('dotenv').config();
const fs = require('fs');
const path = require('path');
const {
  Client, GatewayIntentBits, Partials, Collection, Events, MessageFlags, PermissionFlagsBits, ActivityType,
} = require('discord.js');
const db = require('./src/db');

if (!process.env.TOKEN) {
  console.error('❌ حط توكن البوت في ملف .env  (TOKEN=...)');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.MessageContent,
  ],
  partials: [Partials.Channel, Partials.Message],
});

client.commands = new Collection();
client.components = new Map();

// تحميل كل الوحدات من src/modules
const dir = path.join(__dirname, 'src', 'modules');
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.js'))) {
  const mod = require(path.join(dir, file));
  for (const cmd of mod.commands || []) client.commands.set(cmd.data.name, cmd);
  for (const [prefix, fn] of Object.entries(mod.components || {})) client.components.set(prefix, fn);
  if (mod.init) mod.init(client);
}

// تقييد الأوامر بالرومات (بنك / ألعاب / عامة)
function gate(i, cmd) {
  if (!['bank', 'games', 'general'].includes(cmd.category)) return null;
  if (i.memberPermissions?.has(PermissionFlagsBits.Administrator)) return null;
  const id = db.guild(i.guildId).channels[cmd.category];
  if (!id || !i.guild.channels.cache.has(id)) return null;
  if (i.channelId === id || i.channel?.parentId === id) return null;
  const label = { bank: '🏦 أوامر البنك', games: '🎮 أوامر الألعاب', general: '📋 الأوامر العامة' }[cmd.category];
  return `❌ ${label} تشتغل فقط في <#${id}>`;
}

client.on(Events.InteractionCreate, async (i) => {
  try {
    if (i.isChatInputCommand()) {
      const cmd = client.commands.get(i.commandName);
      if (!cmd) return;
      if (!i.inGuild()) return i.reply({ content: 'الأوامر تشتغل داخل السيرفرات فقط.', flags: MessageFlags.Ephemeral });
      const blocked = gate(i, cmd);
      if (blocked) return i.reply({ content: blocked, flags: MessageFlags.Ephemeral });
      await cmd.execute(i, client);
    } else if (i.isButton() || i.isAnySelectMenu() || i.isModalSubmit()) {
      const [prefix, ...args] = i.customId.split(':');
      const handler = client.components.get(prefix);
      if (handler) await handler(i, client, args);
    }
  } catch (e) {
    console.error('Interaction error:', e);
    const msg = { content: '❌ صار خطأ غير متوقع، حاول مرة ثانية.', flags: MessageFlags.Ephemeral };
    if (i.deferred || i.replied) i.followUp(msg).catch(() => {});
    else i.reply(msg).catch(() => {});
  }
});

client.once(Events.ClientReady, async (c) => {
  console.log(`✅ البوت شغال: ${c.user.tag}`);
  c.user.setActivity('DZ ZONE • /help', { type: ActivityType.Playing });
  const body = [...client.commands.values()].map((x) => x.data.toJSON());
  try {
    await c.application.commands.set(body, process.env.GUILD_ID || undefined);
    console.log(`📌 تم تسجيل ${body.length} أمر ${process.env.GUILD_ID ? '(على السيرفر)' : '(عام - قد يتأخر ساعة)'}`);
  } catch (e) {
    console.error('فشل تسجيل الأوامر:', e);
  }
});

process.on('unhandledRejection', (e) => console.error('unhandledRejection:', e));
client.login(process.env.TOKEN);
