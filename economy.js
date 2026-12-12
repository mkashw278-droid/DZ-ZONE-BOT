const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const db = require('../db');
const { COLORS, CUR, fmt, rand, pick, msToText } = require('../utils');

const EPH = MessageFlags.Ephemeral;
const cd = (last, ms) => Math.max(0, last + ms - Date.now());
const parseAmt = (str, max) => {
  const s = String(str).trim().toLowerCase().replace(/,/g, '');
  if (['all', 'الكل', 'كل'].includes(s)) return max;
  const n = Math.floor(Number(s));
  return Number.isFinite(n) && n > 0 ? n : NaN;
};
const e = (color = COLORS.gold) => new EmbedBuilder().setColor(color);
const B = (name, desc) => new SlashCommandBuilder().setName(name).setDescription(desc).setDMPermission(false);

const JOBS = ['برمجت موقع لعميل 💻', 'وصّلت طلبات 🛵', 'اشتغلت في مطعم 🍔', 'صلّحت سيارة 🔧', 'صممت شعار 🎨', 'درّست طالب 📚', 'بعت فواكه في بلوكس 🍎', 'زرعت مزرعة 🌾'];

const commands = [
  {
    category: 'bank',
    data: B('balance', '💰 عرض رصيدك أو رصيد عضو').addUserOption((o) => o.setName('user').setDescription('العضو')),
    async execute(i) {
      const t = i.options.getUser('user') || i.user;
      const u = db.user(i.guildId, t.id);
      await i.reply({
        embeds: [e().setAuthor({ name: t.username, iconURL: t.displayAvatarURL() }).setTitle('🏦 الحساب البنكي').addFields(
          { name: '👛 المحفظة', value: `${fmt(u.bal)} ${CUR}`, inline: true },
          { name: '🏦 البنك', value: `${fmt(u.bank)} ${CUR}`, inline: true },
          { name: '💎 الإجمالي', value: `${fmt(u.bal + u.bank)} ${CUR}`, inline: true },
        )],
      });
    },
  },
  {
    category: 'bank',
    data: B('daily', '🎁 المكافأة اليومية'),
    async execute(i) {
      const u = db.user(i.guildId, i.user.id);
      const left = cd(u.lastDaily, 24 * 3600e3);
      if (left) return i.reply({ content: `⏳ ترجع بعد **${msToText(left)}**`, flags: EPH });
      const amt = rand(800, 1500);
      u.bal += amt; u.lastDaily = Date.now(); db.save();
      await i.reply({ embeds: [e(COLORS.green).setDescription(`# 🎁 المكافأة اليومية\nحصلت على **${fmt(amt)}** ${CUR}\n👛 رصيدك: **${fmt(u.bal)}** ${CUR}`)] });
    },
  },
  {
    category: 'bank',
    data: B('work', '💼 اشتغل واكسب فلوس'),
    async execute(i) {
      const u = db.user(i.guildId, i.user.id);
      const left = cd(u.lastWork, 3600e3);
      if (left) return i.reply({ content: `⏳ تعبان! ارتاح **${msToText(left)}**`, flags: EPH });
      const amt = rand(150, 500);
      u.bal += amt; u.lastWork = Date.now(); db.save();
      await i.reply({ embeds: [e(COLORS.blue).setDescription(`# 💼 شغل\n${pick(JOBS)}\nوكسبت **${fmt(amt)}** ${CUR}`)] });
    },
  },
  {
    category: 'bank',
    data: B('deposit', '📥 إيداع فلوس في البنك').addStringOption((o) => o.setName('amount').setDescription('المبلغ أو all').setRequired(true)),
    async execute(i) {
      const u = db.user(i.guildId, i.user.id);
      const amt = parseAmt(i.options.getString('amount'), u.bal);
      if (!amt || Number.isNaN(amt) || amt > u.bal) return i.reply({ content: '❌ مبلغ غير صحيح أو رصيدك لا يكفي.', flags: EPH });
      u.bal -= amt; u.bank += amt; db.save();
      await i.reply({ embeds: [e(COLORS.green).setDescription(`📥 تم إيداع **${fmt(amt)}** ${CUR}\n🏦 البنك: **${fmt(u.bank)}** | 👛 المحفظة: **${fmt(u.bal)}**`)] });
    },
  },
  {
    category: 'bank',
    data: B('withdraw', '📤 سحب فلوس من البنك').addStringOption((o) => o.setName('amount').setDescription('المبلغ أو all').setRequired(true)),
    async execute(i) {
      const u = db.user(i.guildId, i.user.id);
      const amt = parseAmt(i.options.getString('amount'), u.bank);
      if (!amt || Number.isNaN(amt) || amt > u.bank) return i.reply({ content: '❌ مبلغ غير صحيح أو رصيد البنك لا يكفي.', flags: EPH });
      u.bank -= amt; u.bal += amt; db.save();
      await i.reply({ embeds: [e(COLORS.blue).setDescription(`📤 تم سحب **${fmt(amt)}** ${CUR}\n🏦 البنك: **${fmt(u.bank)}** | 👛 المحفظة: **${fmt(u.bal)}**`)] });
    },
  },
  {
    category: 'bank',
    data: B('transfer', '💸 تحويل فلوس لعضو')
      .addUserOption((o) => o.setName('user').setDescription('المستلم').setRequired(true))
      .addIntegerOption((o) => o.setName('amount').setDescription('المبلغ').setRequired(true).setMinValue(1)),
    async execute(i) {
      const t = i.options.getUser('user');
      const amt = i.options.getInteger('amount');
      if (t.bot || t.id === i.user.id) return i.reply({ content: '❌ لا يمكنك التحويل لهذا الحساب.', flags: EPH });
      const me = db.user(i.guildId, i.user.id);
      if (me.bal < amt) return i.reply({ content: `❌ رصيدك في المحفظة **${fmt(me.bal)}** فقط.`, flags: EPH });
      me.bal -= amt; db.user(i.guildId, t.id).bal += amt; db.save();
      await i.reply({ embeds: [e(COLORS.green).setDescription(`# 💸 تحويل ناجح\n${i.user} ➜ ${t}\nالمبلغ: **${fmt(amt)}** ${CUR}`)] });
    },
  },
  {
    category: 'bank',
    data: B('rob', '🥷 حاول تسرق عضو').addUserOption((o) => o.setName('user').setDescription('الضحية').setRequired(true)),
    async execute(i) {
      const t = i.options.getUser('user');
      if (t.bot || t.id === i.user.id) return i.reply({ content: '❌ هدف غير صالح.', flags: EPH });
      const me = db.user(i.guildId, i.user.id);
      const left = cd(me.lastRob, 2 * 3600e3);
      if (left) return i.reply({ content: `⏳ الشرطة تراقبك! انتظر **${msToText(left)}**`, flags: EPH });
      const vic = db.user(i.guildId, t.id);
      if (vic.bal < 300) return i.reply({ content: '❌ هذا العضو محفظته فاضية تقريباً.', flags: EPH });
      me.lastRob = Date.now();
      if (Math.random() < 0.4) {
        const amt = Math.floor((vic.bal * rand(10, 30)) / 100);
        vic.bal -= amt; me.bal += amt; db.save();
        return i.reply({ embeds: [e(COLORS.green).setDescription(`# 🥷 نجحت السرقة!\nسرقت **${fmt(amt)}** ${CUR} من ${t}`)] });
      }
      const fine = Math.min(me.bal, rand(150, 400));
      me.bal -= fine; vic.bal += fine; db.save();
      await i.reply({ embeds: [e(COLORS.red).setDescription(`# 🚔 انمسكت!\nدفعت غرامة **${fmt(fine)}** ${CUR} لـ ${t}`)] });
    },
  },
  {
    category: 'bank',
    data: B('leaderboard', '🏆 أغنى الأعضاء'),
    async execute(i) {
      const top = db.usersOf(i.guildId).map((u) => ({ id: u.id, t: u.bal + u.bank })).filter((u) => u.t > 0).sort((a, b) => b.t - a.t).slice(0, 10);
      const medals = ['🥇', '🥈', '🥉'];
      const lines = top.map((u, n) => `${medals[n] || `**${n + 1}.**`} <@${u.id}> — **${fmt(u.t)}** ${CUR}`);
      await i.reply({ embeds: [e().setDescription(`# 🏆 أغنى الأعضاء\n${lines.join('\n') || 'لا يوجد بيانات بعد.'}`)] });
    },
  },
  {
    category: 'admin',
    data: B('money', '🛠️ إدارة فلوس الأعضاء (للإدارة)')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
      .addSubcommand((s) => s.setName('add').setDescription('➕ إضافة فلوس')
        .addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true))
        .addIntegerOption((o) => o.setName('amount').setDescription('المبلغ').setRequired(true).setMinValue(1)))
      .addSubcommand((s) => s.setName('remove').setDescription('➖ سحب فلوس')
        .addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true))
        .addIntegerOption((o) => o.setName('amount').setDescription('المبلغ').setRequired(true).setMinValue(1)))
      .addSubcommand((s) => s.setName('reset').setDescription('🧹 تصفير حساب عضو')
        .addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true))),
    async execute(i) {
      const sub = i.options.getSubcommand();
      const t = i.options.getUser('user');
      const u = db.user(i.guildId, t.id);
      const amt = i.options.getInteger('amount') || 0;
      if (sub === 'add') u.bal += amt;
      else if (sub === 'remove') u.bal = Math.max(0, u.bal - amt);
      else { u.bal = 0; u.bank = 0; }
      db.save();
      await i.reply({ content: `✅ تم. رصيد ${t}: **${fmt(u.bal)}** ${CUR} | البنك: **${fmt(u.bank)}**`, flags: EPH });
    },
  },
];

module.exports = { commands };
