const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits, ChannelType, MessageFlags, Events } = require('discord.js');
const db = require('../db');
const { COLORS, rand, fmt, bar } = require('../utils');

const EPH = MessageFlags.Ephemeral;
const need = (l) => 5 * l * l + 50 * l + 100; // XP المطلوب للانتقال من مستوى l إلى l+1

function rankOf(gid, id) {
  const all = db.usersOf(gid).sort((a, b) => b.level - a.level || b.xp - a.xp);
  return all.findIndex((u) => u.id === id) + 1;
}

const rankCmd = {
  category: 'general',
  data: new SlashCommandBuilder().setName('rank').setDescription('📊 مستواك وخبرتك').setDMPermission(false)
    .addUserOption((o) => o.setName('user').setDescription('العضو')),
  async execute(i) {
    const t = i.options.getUser('user') || i.user;
    const u = db.user(i.guildId, t.id);
    const n = need(u.level);
    await i.reply({
      embeds: [new EmbedBuilder().setColor(COLORS.purple).setAuthor({ name: t.username, iconURL: t.displayAvatarURL() })
        .setThumbnail(t.displayAvatarURL())
        .setDescription(`# 📊 البطاقة\n🏅 **المستوى:** ${u.level}\n🏆 **الترتيب:** #${rankOf(i.guildId, t.id)}\n✨ **الخبرة:** ${fmt(u.xp)} / ${fmt(n)}\n${bar(u.xp / n, 14)} **${Math.floor((u.xp / n) * 100)}%**\n💬 **الرسائل:** ${fmt(u.msgs)}`)],
    });
  },
};

const topCmd = {
  category: 'general',
  data: new SlashCommandBuilder().setName('top-levels').setDescription('🏆 لوحة صدارة المستويات').setDMPermission(false),
  async execute(i) {
    const top = db.usersOf(i.guildId).filter((u) => u.level > 0 || u.xp > 0).sort((a, b) => b.level - a.level || b.xp - a.xp).slice(0, 10);
    const medals = ['🥇', '🥈', '🥉'];
    const lines = top.map((u, n) => `${medals[n] || `**${n + 1}.**`} <@${u.id}> — لفل **${u.level}** (${fmt(u.xp)} XP)`);
    await i.reply({ embeds: [new EmbedBuilder().setColor(COLORS.gold).setDescription(`# 🏆 أعلى المستويات\n${lines.join('\n') || 'لا يوجد بيانات بعد.'}`)] });
  },
};

const levelsCmd = {
  category: 'admin',
  data: new SlashCommandBuilder().setName('levels').setDescription('⚙️ إعدادات نظام المستويات')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).setDMPermission(false)
    .addSubcommand((s) => s.setName('channel').setDescription('📍 تحديد الروم الذي تُرسل فيه تحسينات اللفل')
      .addChannelOption((o) => o.setName('channel').setDescription('الروم').setRequired(true).addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((s) => s.setName('toggle').setDescription('🔛 تشغيل/إيقاف النظام')
      .addBooleanOption((o) => o.setName('enabled').setDescription('تشغيل؟').setRequired(true)))
    .addSubcommand((s) => s.setName('reward-add').setDescription('🎁 رتبة مكافأة عند لفل معين')
      .addIntegerOption((o) => o.setName('level').setDescription('اللفل').setRequired(true).setMinValue(1))
      .addRoleOption((o) => o.setName('role').setDescription('الرتبة').setRequired(true)))
    .addSubcommand((s) => s.setName('reward-remove').setDescription('🗑️ حذف مكافأة لفل')
      .addIntegerOption((o) => o.setName('level').setDescription('اللفل').setRequired(true)))
    .addSubcommand((s) => s.setName('set').setDescription('✏️ تحديد لفل عضو')
      .addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true))
      .addIntegerOption((o) => o.setName('level').setDescription('اللفل').setRequired(true).setMinValue(0)))
    .addSubcommand((s) => s.setName('status').setDescription('📋 عرض الإعدادات')),
  async execute(i) {
    const g = db.guild(i.guildId);
    const sub = i.options.getSubcommand();
    if (sub === 'channel') { g.channels.levelup = i.options.getChannel('channel').id; db.save(); return i.reply({ content: `✅ تحسينات اللفل ستُرسل في <#${g.channels.levelup}>`, flags: EPH }); }
    if (sub === 'toggle') { g.levels.enabled = i.options.getBoolean('enabled'); db.save(); return i.reply({ content: g.levels.enabled ? '✅ تم تشغيل المستويات.' : '⛔ تم إيقاف المستويات.', flags: EPH }); }
    if (sub === 'reward-add') { g.levels.rewards[i.options.getInteger('level')] = i.options.getRole('role').id; db.save(); return i.reply({ content: '✅ تمت إضافة المكافأة.', flags: EPH }); }
    if (sub === 'reward-remove') { delete g.levels.rewards[i.options.getInteger('level')]; db.save(); return i.reply({ content: '✅ تم الحذف.', flags: EPH }); }
    if (sub === 'set') {
      const u = db.user(i.guildId, i.options.getUser('user').id); u.level = i.options.getInteger('level'); u.xp = 0; db.save();
      return i.reply({ content: '✅ تم تعديل لفل العضو.', flags: EPH });
    }
    const rewards = Object.entries(g.levels.rewards).map(([l, r]) => `لفل **${l}** ➜ <@&${r}>`).join('\n') || 'لا يوجد';
    await i.reply({ flags: EPH, content: `🔛 النظام: ${g.levels.enabled ? '✅' : '⛔'}\n📍 روم التحسينات: ${g.channels.levelup ? `<#${g.channels.levelup}>` : '`نفس روم الرسالة`'}\n🎁 المكافآت:\n${rewards}` });
  },
};

function init(client) {
  client.on(Events.MessageCreate, async (m) => {
    try {
      if (!m.guild || m.author.bot || !m.member) return;
      const g = db.guild(m.guild.id);
      if (!g.levels.enabled) return;
      const u = db.user(m.guild.id, m.author.id);
      u.msgs++;
      if (Date.now() - u.lastMsg < 60000) return db.save();
      u.lastMsg = Date.now();
      u.xp += rand(15, 25);
      let up = false;
      while (u.xp >= need(u.level)) { u.xp -= need(u.level); u.level++; up = true; }
      db.save();
      if (!up) return;

      const rewardId = g.levels.rewards[u.level];
      if (rewardId) await m.member.roles.add(rewardId).catch(() => {});
      const ch = (g.channels.levelup && (await m.guild.channels.fetch(g.channels.levelup).catch(() => null))) || m.channel;
      await ch.send({
        content: `${m.author}`,
        embeds: [new EmbedBuilder().setColor(COLORS.gold).setThumbnail(m.author.displayAvatarURL())
          .setDescription(`# 🎉 لفل جديد!\nمبروك ${m.author} وصلت إلى **لفل ${u.level}** 🚀${rewardId ? `\n🎁 حصلت على رتبة <@&${rewardId}>` : ''}`)],
      }).catch(() => {});
    } catch (e) { console.error('levels', e); }
  });
}

module.exports = { commands: [rankCmd, topCmd, levelsCmd], init };
