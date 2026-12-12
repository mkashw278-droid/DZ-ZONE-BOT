const {
  SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits, ChannelType, ModalBuilder, TextInputBuilder, TextInputStyle,
  ActionRowBuilder, MessageFlags, Events,
} = require('discord.js');
const db = require('../db');
const { COLORS, parseColor, isUrl } = require('../utils');

const EPH = MessageFlags.Ephemeral;
const DIV = '━━━━━━━━━━━━━━━━━━';

const LINKS = [
  ['rules', '📜', 'لقراءة القوانين وتجنب المخالفات'],
  ['news', '📢', 'للاطلاع على آخر أخبار وتحديثات السيرفر'],
  ['giveaway', '🎁', 'للمشاركة في السحوبات والجوائز'],
  ['chat', '💬', 'للمشاركة والحديث مع الأعضاء'],
  ['hydra', '🐉', 'عايز تنضم معانا خش هنا'],
  ['roblox', '🔴', 'لمتابعة فعاليات بلوكس تقدر تتكلم هنا'],
  ['support', '🎟️', 'لطلب المساعدة وفتح تذكرة دعم'],
];

const fillText = (s, member) =>
  s.replaceAll('{user}', `${member}`).replaceAll('{username}', member.user.username).replaceAll('{server}', member.guild.name).replaceAll('{count}', String(member.guild.memberCount));

function buildWelcome(member) {
  const w = db.guild(member.guild.id).welcome;
  const heading = w.title ? fillText(w.title, member) : `# 👑 أهلاً بك ${member}\n## في سيرفر **${member.guild.name}**`;
  const intro = fillText(w.intro || 'نتمنى لك قضاء وقت ممتع معنا ومشاركة أجمل اللحظات ❤️', member);
  const outro = fillText(w.outro || `لتوفير بيئة ترفيهية ومفيدة للجميع يسعى مجتمع **${member.guild.name}** لتنظيم الفعاليات المستمرة.\nشكراً لانضمامك إلينا ونتمنى أن تسعد بوجودك معنا ✨`, member);
  const links = LINKS.filter(([k]) => w.links[k]).map(([k, emoji, text]) => `${emoji} ‹ : ${text}\n✦ <#${w.links[k]}>`).join('\n\n');
  const desc = [heading, intro, '', DIV, '', links, links ? `\n${DIV}\n` : '', outro].join('\n');
  const e = new EmbedBuilder().setColor(parseColor(w.color, COLORS.red)).setDescription(desc.slice(0, 4000))
    .setFooter({ text: `${member.guild.name} • العضو رقم ${member.guild.memberCount} ❤️` }).setTimestamp();
  const icon = member.guild.iconURL();
  if (icon) e.setThumbnail(icon);
  if (isUrl(w.image)) e.setImage(w.image);
  return { content: `Welcome ${member} to **${member.guild.name}**!`, embeds: [e] };
}

async function sendWelcome(member) {
  const w = db.guild(member.guild.id).welcome;
  if (!w.enabled || !w.channel) return false;
  const ch = await member.guild.channels.fetch(w.channel).catch(() => null);
  if (!ch?.isTextBased()) return false;
  await ch.send(buildWelcome(member));
  return true;
}

const ti = (id, label, style, val, req = false, max = 1000) => {
  const t = new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setRequired(req).setMaxLength(max);
  if (val) t.setValue(val);
  return new ActionRowBuilder().addComponents(t);
};

const welcomeCmd = {
  category: 'admin',
  data: new SlashCommandBuilder()
    .setName('welcome')
    .setDescription('👋 نظام الترحيب')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false)
    .addSubcommand((s) => s.setName('setup').setDescription('⚙️ تفعيل الترحيب وتحديد الروم')
      .addChannelOption((o) => o.setName('channel').setDescription('روم الترحيب').setRequired(true).addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((s) => s.setName('channels').setDescription('🔗 تحديد الرومات التي تظهر داخل رسالة الترحيب')
      .addChannelOption((o) => o.setName('rules').setDescription('روم القوانين'))
      .addChannelOption((o) => o.setName('news').setDescription('روم الأخبار'))
      .addChannelOption((o) => o.setName('giveaway').setDescription('روم الجيفاواي'))
      .addChannelOption((o) => o.setName('chat').setDescription('روم الشات'))
      .addChannelOption((o) => o.setName('hydra').setDescription('روم الانضمام / التقديم'))
      .addChannelOption((o) => o.setName('roblox').setDescription('روم شات روبلوكس'))
      .addChannelOption((o) => o.setName('support').setDescription('روم الدعم الفني')))
    .addSubcommand((s) => s.setName('design').setDescription('🎨 تعديل نص وشكل رسالة الترحيب'))
    .addSubcommand((s) => s.setName('test').setDescription('🧪 تجربة رسالة الترحيب عليك'))
    .addSubcommand((s) => s.setName('off').setDescription('⛔ إيقاف الترحيب')),
  async execute(i) {
    const g = db.guild(i.guildId);
    const sub = i.options.getSubcommand();
    if (sub === 'setup') {
      g.welcome.enabled = true; g.welcome.channel = i.options.getChannel('channel').id; db.save();
      return i.reply({ content: `✅ تم تفعيل الترحيب في <#${g.welcome.channel}>\nاستخدم \`/welcome channels\` و \`/welcome design\` للتخصيص.`, flags: EPH });
    }
    if (sub === 'off') { g.welcome.enabled = false; db.save(); return i.reply({ content: '⛔ تم إيقاف الترحيب.', flags: EPH }); }
    if (sub === 'channels') {
      for (const [k] of LINKS) { const c = i.options.getChannel(k); if (c) g.welcome.links[k] = c.id; }
      db.save();
      return i.reply({ content: '✅ تم حفظ الرومات. جرّب `/welcome test`', flags: EPH });
    }
    if (sub === 'design') {
      const w = g.welcome;
      return i.showModal(new ModalBuilder().setCustomId('welcome:design').setTitle('🎨 تصميم الترحيب').addComponents(
        ti('title', 'العنوان الكبير (يدعم # و {user} {server} {count})', TextInputStyle.Paragraph, w.title, false, 500),
        ti('intro', 'النص الافتتاحي', TextInputStyle.Paragraph, w.intro, false, 1000),
        ti('outro', 'النص الختامي', TextInputStyle.Paragraph, w.outro, false, 1000),
        ti('image', 'رابط صورة البانر (اختياري)', TextInputStyle.Short, w.image, false, 500),
        ti('color', 'اللون HEX مثل #E63946', TextInputStyle.Short, w.color, false, 7),
      ));
    }
    if (sub === 'test') {
      if (!g.welcome.channel) return i.reply({ content: '❌ حدد الروم أولاً بـ `/welcome setup`', flags: EPH });
      g.welcome.enabled = true;
      await sendWelcome(i.member);
      return i.reply({ content: '✅ تم إرسال تجربة الترحيب.', flags: EPH });
    }
  },
};

const autoroleCmd = {
  category: 'admin',
  data: new SlashCommandBuilder()
    .setName('autorole')
    .setDescription('🎭 رتبة تلقائية لأي عضو يدخل')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .setDMPermission(false)
    .addSubcommand((s) => s.setName('set').setDescription('✅ تحديد الرتب التلقائية')
      .addRoleOption((o) => o.setName('member_role').setDescription('رتبة الأعضاء'))
      .addRoleOption((o) => o.setName('bot_role').setDescription('رتبة البوتات')))
    .addSubcommand((s) => s.setName('off').setDescription('⛔ إيقاف الرتب التلقائية'))
    .addSubcommand((s) => s.setName('status').setDescription('📋 عرض الإعدادات')),
  async execute(i) {
    const g = db.guild(i.guildId);
    const sub = i.options.getSubcommand();
    if (sub === 'set') {
      const m = i.options.getRole('member_role'); const b = i.options.getRole('bot_role');
      for (const r of [m, b]) if (r && (r.managed || r.position >= i.guild.members.me.roles.highest.position)) return i.reply({ content: `❌ لا أستطيع إعطاء رتبة ${r} (أعلى من رتبتي أو رتبة بوت).`, flags: EPH });
      if (m) g.autorole.member = m.id;
      if (b) g.autorole.bot = b.id;
    } else if (sub === 'off') { g.autorole.member = null; g.autorole.bot = null; }
    db.save();
    await i.reply({ content: `🎭 رتبة الأعضاء: ${g.autorole.member ? `<@&${g.autorole.member}>` : '`لا يوجد`'}\n🤖 رتبة البوتات: ${g.autorole.bot ? `<@&${g.autorole.bot}>` : '`لا يوجد`'}`, flags: EPH });
  },
};

async function designSubmit(i) {
  const w = db.guild(i.guildId).welcome;
  const f = (n) => i.fields.getTextInputValue(n).trim() || null;
  w.title = f('title'); w.intro = f('intro'); w.outro = f('outro'); w.image = f('image'); w.color = f('color');
  db.save();
  await i.reply({ content: '✅ تم حفظ التصميم. جرّب `/welcome test`', flags: EPH });
}

function init(client) {
  client.on(Events.GuildMemberAdd, async (member) => {
    try {
      const g = db.guild(member.guild.id);
      const roleId = member.user.bot ? g.autorole.bot : g.autorole.member;
      if (roleId) await member.roles.add(roleId).catch((e) => console.error('autorole', e.message));
      if (!member.user.bot) await sendWelcome(member);
    } catch (e) { console.error('welcome', e); }
  });
}

module.exports = { commands: [welcomeCmd, autoroleCmd], components: { welcome: designSubmit }, init };
