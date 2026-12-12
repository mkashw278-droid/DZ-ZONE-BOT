const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits, ChannelType, MessageFlags, Events } = require('discord.js');
const db = require('../db');
const { COLORS } = require('../utils');

const EPH = MessageFlags.Ephemeral;
const FEATURES = {
  enabled: '🛡️ الحماية (تشغيل عام)',
  antiInvite: '🔗 منع روابط الدعوات',
  antiLink: '🌐 منع كل الروابط',
  antiSpam: '💬 منع السبام',
  antiMention: '📢 منع المنشن الكثير',
  badWords: '🤬 منع الألفاظ',
};
const spam = new Map();

async function logTo(guild, embed) {
  const g = db.guild(guild.id);
  const id = g.protection.logChannel || g.channels.logs;
  if (!id) return;
  const ch = await guild.channels.fetch(id).catch(() => null);
  if (ch?.isTextBased()) ch.send({ embeds: [embed] }).catch(() => {});
}

async function punish(m, reason, timeoutMs = 0) {
  await m.delete().catch(() => {});
  const warn = await m.channel.send(`⚠️ ${m.author} ممنوع: **${reason}**`).catch(() => null);
  if (warn) setTimeout(() => warn.delete().catch(() => {}), 5000);
  if (timeoutMs && m.member?.moderatable) await m.member.timeout(timeoutMs, `حماية: ${reason}`).catch(() => {});
  logTo(m.guild, new EmbedBuilder().setColor(COLORS.red).setTitle('🛡️ تم اتخاذ إجراء')
    .addFields({ name: 'العضو', value: `${m.author} (${m.author.id})`, inline: true }, { name: 'السبب', value: reason, inline: true }, { name: 'الروم', value: `${m.channel}`, inline: true },
      { name: 'الرسالة', value: (m.content || '—').slice(0, 900) }).setTimestamp());
}

const cmd = {
  category: 'admin',
  data: new SlashCommandBuilder().setName('protection').setDescription('🛡️ نظام الحماية')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator).setDMPermission(false)
    .addSubcommand((s) => s.setName('status').setDescription('📋 عرض حالة الحماية'))
    .addSubcommand((s) => s.setName('toggle').setDescription('🔛 تشغيل/إيقاف ميزة')
      .addStringOption((o) => o.setName('feature').setDescription('الميزة').setRequired(true)
        .addChoices(...Object.entries(FEATURES).map(([value, name]) => ({ name, value }))))
      .addBooleanOption((o) => o.setName('enabled').setDescription('تشغيل؟').setRequired(true)))
    .addSubcommand((s) => s.setName('word').setDescription('🤬 إدارة الكلمات الممنوعة')
      .addStringOption((o) => o.setName('action').setDescription('العملية').setRequired(true).addChoices({ name: 'إضافة', value: 'add' }, { name: 'حذف', value: 'remove' }, { name: 'عرض', value: 'list' }))
      .addStringOption((o) => o.setName('word').setDescription('الكلمة')))
    .addSubcommand((s) => s.setName('whitelist').setDescription('✅ رتب مستثناة من الحماية')
      .addStringOption((o) => o.setName('action').setDescription('العملية').setRequired(true).addChoices({ name: 'إضافة', value: 'add' }, { name: 'حذف', value: 'remove' }))
      .addRoleOption((o) => o.setName('role').setDescription('الرتبة').setRequired(true)))
    .addSubcommand((s) => s.setName('log').setDescription('📜 روم سجل الحماية')
      .addChannelOption((o) => o.setName('channel').setDescription('الروم').setRequired(true).addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((s) => s.setName('settings').setDescription('⚙️ حدود الحماية')
      .addIntegerOption((o) => o.setName('spam_limit').setDescription('عدد الرسائل في 6 ثواني للسبام').setMinValue(3).setMaxValue(15))
      .addIntegerOption((o) => o.setName('mention_limit').setDescription('أقصى عدد منشن في رسالة').setMinValue(2).setMaxValue(20))
      .addIntegerOption((o) => o.setName('min_account_age').setDescription('أقل عمر حساب بالأيام للدخول (0 = إيقاف)').setMinValue(0).setMaxValue(365))),
  async execute(i) {
    const p = db.guild(i.guildId).protection;
    const sub = i.options.getSubcommand();
    if (sub === 'toggle') { p[i.options.getString('feature')] = i.options.getBoolean('enabled'); db.save(); }
    if (sub === 'log') { p.logChannel = i.options.getChannel('channel').id; db.save(); }
    if (sub === 'whitelist') {
      const r = i.options.getRole('role').id;
      p.whitelistRoles = p.whitelistRoles.filter((x) => x !== r);
      if (i.options.getString('action') === 'add') p.whitelistRoles.push(r);
      db.save();
    }
    if (sub === 'settings') {
      const a = i.options.getInteger('spam_limit'); const b = i.options.getInteger('mention_limit'); const c = i.options.getInteger('min_account_age');
      if (a) p.spamLimit = a; if (b) p.mentionLimit = b; if (c !== null) p.minAccountAgeDays = c;
      db.save();
    }
    if (sub === 'word') {
      const act = i.options.getString('action'); const w = (i.options.getString('word') || '').trim().toLowerCase();
      if (act === 'list') return i.reply({ content: p.words.length ? `🤬 الكلمات:\n||${p.words.join('، ')}||` : 'لا توجد كلمات.', flags: EPH });
      if (!w) return i.reply({ content: '❌ اكتب الكلمة.', flags: EPH });
      p.words = p.words.filter((x) => x !== w);
      if (act === 'add') p.words.push(w);
      db.save();
      return i.reply({ content: act === 'add' ? '✅ تمت الإضافة.' : '✅ تم الحذف.', flags: EPH });
    }
    const lines = Object.entries(FEATURES).map(([k, n]) => `${p[k] ? '✅' : '❌'} ${n}`);
    await i.reply({
      flags: EPH,
      embeds: [new EmbedBuilder().setColor(COLORS.green).setTitle('🛡️ حالة الحماية').setDescription([
        ...lines, '',
        `⚡ حد السبام: **${p.spamLimit}** رسائل / 6 ثواني`,
        `📢 حد المنشن: **${p.mentionLimit}**`,
        `👶 أقل عمر حساب: **${p.minAccountAgeDays}** يوم`,
        `📜 روم السجل: ${p.logChannel ? `<#${p.logChannel}>` : '`غير محدد`'}`,
        `✅ رتب مستثناة: ${p.whitelistRoles.map((r) => `<@&${r}>`).join(' ') || '`لا يوجد`'}`,
      ].join('\n'))],
    });
  },
};

function init(client) {
  client.on(Events.MessageCreate, async (m) => {
    try {
      if (!m.guild || m.author.bot || !m.member) return;
      const p = db.guild(m.guild.id).protection;
      if (!p.enabled) return;
      if (m.member.permissions.has(PermissionFlagsBits.Administrator) || p.whitelistRoles.some((r) => m.member.roles.cache.has(r))) return;
      const c = m.content || '';

      if (p.antiInvite && /(discord\.gg|discord(app)?\.com\/invite)\/[\w-]+/i.test(c)) return punish(m, 'روابط دعوات ديسكورد');
      if (p.antiLink && /https?:\/\/\S+/i.test(c)) return punish(m, 'إرسال الروابط');
      if (p.badWords && p.words.some((w) => c.toLowerCase().includes(w))) return punish(m, 'ألفاظ ممنوعة');
      if (p.antiMention && (m.mentions.users.size + m.mentions.roles.size >= p.mentionLimit || (c.includes('@everyone') && !m.member.permissions.has(PermissionFlagsBits.MentionEveryone)))) return punish(m, 'منشن مفرط', 10 * 60000);
      if (p.antiSpam) {
        const k = `${m.guild.id}:${m.author.id}`;
        const now = Date.now();
        const arr = (spam.get(k) || []).filter((t) => now - t < 6000); arr.push(now); spam.set(k, arr);
        if (arr.length >= p.spamLimit) { spam.delete(k); return punish(m, 'سبام', 5 * 60000); }
      }
    } catch (e) { console.error('protection', e); }
  });

  client.on(Events.GuildMemberAdd, async (member) => {
    const p = db.guild(member.guild.id).protection;
    if (!p.enabled || !p.minAccountAgeDays || member.user.bot) return;
    const age = (Date.now() - member.user.createdTimestamp) / 864e5;
    if (age < p.minAccountAgeDays) {
      await member.send(`⛔ حسابك جديد جداً للدخول إلى **${member.guild.name}** (الحد الأدنى ${p.minAccountAgeDays} يوم).`).catch(() => {});
      await member.kick('حماية: حساب جديد').catch(() => {});
      logTo(member.guild, new EmbedBuilder().setColor(COLORS.red).setTitle('🛡️ طرد حساب جديد').setDescription(`${member.user.tag} (${member.id})\nعمر الحساب: ${age.toFixed(1)} يوم`));
    }
  });

  setInterval(() => { const now = Date.now(); for (const [k, v] of spam) if (!v.some((t) => now - t < 6000)) spam.delete(k); }, 60000).unref();
}

module.exports = { commands: [cmd], init };
