// DZ BOT — الإضافات كلها في ملف واحد: اختصارات، ألعاب، مافيا، قوانين، تقديم، رولات، ستايل، AFK، أذكار (نص + صوت)، help، فويس 24/7، قرآن، أغاني
const db = require('../db');

// يضيف صورة/GIF البوت (من /style gif) للإمبد لو ما فيه صورة
function withStyle(embed, guildId) {
  const gif = db.guild(guildId).style.gif;
  if (gif && !embed.data.image) embed.setImage(gif);
  return embed;
}
const shortcuts = (() => {
const module = { exports: {} };
// اختصارات الأوامر: كتابية بدون سلاش (مثل بوتات الحظر) + سلاش مختصر (/b /k /t /w /ub)
const {
  SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits, MessageFlags, Events,
} = require('discord.js');
const db = require('../db');
const { COLORS } = require('../utils');

const EPH = MessageFlags.Ephemeral;
const P = PermissionFlagsBits;

// ───── الاختصارات الافتراضية (النقطة . = مسافة، مثل: كامي.هامي.ها) ─────
const DEFAULT_ALIASES = {
  ban: [
    'ban', 'b', 'حظر', 'باند', 'بان', 'تفو', 'بانكاي', 'انما', 'كامسري', 'كامي.هامي.ها', 'كف', 'كسرة', 'هاكاي',
    'حركه.النمر', 'شينرا', 'طز', 'بليز.اطلع', 'تم.تحريرك.من.عبودية', 'زيج', 'لف', 'بنعالي', 'اقول.برا',
    'برجلي', 'قبضة.البعبع', 'Tban', 'قمنقلع',
  ],
  kick: ['kick', 'k', 'طرد', 'اطرد', 'كيك'],
  timeout: ['timeout', 't', 'كتم', 'اسكت', 'ميوت', 'mute'],
  unban: ['unban', 'ub', 'فك.حظر', 'فك.البان', 'الغاء.حظر'],
  warn: ['warn', 'w', 'تحذير', 'انذار'],
};
const LABEL = { ban: '🔨 حظر', kick: '👢 طرد', timeout: '⏳ كتم', unban: '🔓 فك حظر', warn: '⚠️ تحذير' };
const PERM = { ban: P.BanMembers, kick: P.KickMembers, timeout: P.ModerateMembers, unban: P.BanMembers, warn: P.ModerateMembers };

const norm = (a) => a.replace(/\./g, ' ').toLowerCase();
const allAliases = (gid, cmd) => [...new Set([...DEFAULT_ALIASES[cmd], ...(db.guild(gid).aliases[cmd] || [])])];

const modlog = async (guild, title, fields, color = COLORS.red) => {
  const id = db.guild(guild.id).channels.logs; if (!id) return;
  const ch = await guild.channels.fetch(id).catch(() => null);
  if (ch?.isTextBased()) ch.send({ embeds: [new EmbedBuilder().setColor(color).setTitle(title).addFields(fields).setTimestamp()] }).catch(() => {});
};

// ───── التنفيذ المشترك (يرجع نص النتيجة أو { error }) ─────
async function run(cmd, guild, moderator, targetId, rest) {
  const reason = rest || 'بدون سبب';
  const modTag = moderator.user.tag;
  const m = await guild.members.fetch(targetId).catch(() => null);
  const checkHierarchy = () => {
    if (!m) return null;
    if (m.id === moderator.id) return '❌ ما تقدر تسويها على نفسك.';
    if (guild.ownerId !== moderator.id && moderator.roles.highest.position <= m.roles.highest.position) return '❌ رتبته أعلى منك أو مساوية لك.';
    return null;
  };
  if (cmd === 'ban') {
    if (m && !m.bannable) return { error: '❌ لا أستطيع حظره (رتبته أعلى أو مساوية لرتبتي).' };
    const h = checkHierarchy(); if (h) return { error: h };
    await guild.members.ban(targetId, { reason: `${modTag}: ${reason}` }).catch(() => { throw new Error('تعذر الحظر، تأكد من الايدي والصلاحيات.'); });
    modlog(guild, '🔨 حظر', [{ name: 'العضو', value: `<@${targetId}> (${targetId})`, inline: true }, { name: 'بواسطة', value: `${moderator}`, inline: true }, { name: 'السبب', value: reason }]);
    return { ok: `🔨 تم حظر <@${targetId}> — ${reason}` };
  }
  if (cmd === 'unban') {
    await guild.members.unban(targetId, `${modTag}: ${reason}`).catch(() => { throw new Error('هذا العضو غير محظور.'); });
    modlog(guild, '🔓 فك حظر', [{ name: 'العضو', value: `<@${targetId}> (${targetId})`, inline: true }, { name: 'بواسطة', value: `${moderator}`, inline: true }], COLORS.green);
    return { ok: `🔓 تم فك الحظر عن <@${targetId}>` };
  }
  if (!m) return { error: '❌ العضو مو موجود في السيرفر.' };
  const h = checkHierarchy(); if (h) return { error: h };
  if (cmd === 'kick') {
    if (!m.kickable) return { error: '❌ لا أستطيع طرده.' };
    await m.kick(`${modTag}: ${reason}`);
    modlog(guild, '👢 طرد', [{ name: 'العضو', value: `${m.user.tag}`, inline: true }, { name: 'بواسطة', value: `${moderator}`, inline: true }, { name: 'السبب', value: reason }], COLORS.gold);
    return { ok: `👢 تم طرد **${m.user.tag}** — ${reason}` };
  }
  if (cmd === 'timeout') {
    if (!m.moderatable) return { error: '❌ لا أستطيع كتمه.' };
    // أول كلمة في السبب لو كانت رقم = دقائق (مثال: كتم @user 30 سبب)
    const mm = /^(\d{1,5})\s*(.*)$/.exec(rest || '');
    const minutes = Math.min(mm ? Number(mm[1]) : 10, 40320) || 10; const why = (mm ? mm[2] : rest) || 'بدون سبب';
    await m.timeout(minutes * 60000, `${modTag}: ${why}`);
    modlog(guild, '⏳ كتم', [{ name: 'العضو', value: `${m.user.tag}`, inline: true }, { name: 'المدة', value: `${minutes} د`, inline: true }, { name: 'بواسطة', value: `${moderator}`, inline: true }, { name: 'السبب', value: why }], COLORS.gold);
    return { ok: `⏳ تم كتم **${m.user.tag}** لمدة **${minutes}** دقيقة — ${why}` };
  }
  if (cmd === 'warn') {
    const w = (db.guild(guild.id).warns[m.id] ??= []); w.push({ by: moderator.id, reason, at: Date.now() }); db.save();
    m.send(`⚠️ تلقيت تحذيراً في **${guild.name}**: ${reason}`).catch(() => {});
    modlog(guild, '⚠️ تحذير', [{ name: 'العضو', value: `${m}`, inline: true }, { name: 'بواسطة', value: `${moderator}`, inline: true }, { name: 'السبب', value: reason }], COLORS.gold);
    return { ok: `⚠️ تم تحذير ${m} (رقم **${w.length}**) — ${reason}` };
  }
  return { error: '❌ أمر غير معروف.' };
}

async function safeRun(...a) {
  try { return await run(...a); } catch (e) { return { error: `❌ ${e.message || 'صار خطأ'}` }; }
}

// ───── رسالة "أمر غلط" (مثل الصورة) ─────
function usageEmbed(gid, cmd) {
  const al = allAliases(gid, cmd).map((x) => `\`${x}\``).join(', ');
  const first = allAliases(gid, cmd).find((x) => !/[a-z]/i.test(x) && !x.includes('.')) || cmd;
  return new EmbedBuilder().setColor(COLORS.red).setDescription([
    '# ❌ أمر غلط',
    `**الاختصارات:**\n${al}`,
    '**طريقة الاستخدام:**',
    `\`\`\`\n${first} @user [reason]\n${first} userId [reason]\n\`\`\``,
  ].join('\n\n'));
}

// ───── سلاش مختصر ─────
const userOpt = (o) => o.setName('user').setDescription('العضو').setRequired(true);
const reasonOpt = (o) => o.setName('reason').setDescription('السبب');
const slash = (name, desc, cmd, perm, extra) => ({
  category: 'admin',
  data: extra(new SlashCommandBuilder().setName(name).setDescription(desc).setDefaultMemberPermissions(perm).setDMPermission(false)),
  async execute(i) {
    const u = i.options.getUser('user');
    let rest = i.options.getString('reason') || '';
    if (cmd === 'timeout') rest = `${i.options.getInteger('minutes') || 10} ${rest}`.trim();
    const r = await safeRun(cmd, i.guild, i.member, u.id, rest);
    return i.reply(r.error ? { content: r.error, flags: EPH } : { content: r.ok, allowedMentions: { parse: [] } });
  },
});

const commands = [
  slash('b', '🔨 اختصار الحظر (نفس /ban)', 'ban', P.BanMembers, (b) => b.addUserOption(userOpt).addStringOption(reasonOpt)),
  slash('k', '👢 اختصار الطرد (نفس /kick)', 'kick', P.KickMembers, (b) => b.addUserOption(userOpt).addStringOption(reasonOpt)),
  slash('t', '⏳ اختصار الكتم (نفس /timeout) — الافتراضي 10 دقائق', 'timeout', P.ModerateMembers,
    (b) => b.addUserOption(userOpt).addIntegerOption((o) => o.setName('minutes').setDescription('الدقائق').setMinValue(1).setMaxValue(40320)).addStringOption(reasonOpt)),
  slash('w', '⚠️ اختصار التحذير (نفس /warn)', 'warn', P.ModerateMembers, (b) => b.addUserOption(userOpt).addStringOption(reasonOpt)),
  {
    category: 'admin',
    data: new SlashCommandBuilder().setName('unban').setDescription('🔓 فك حظر عضو بالايدي').setDefaultMemberPermissions(P.BanMembers).setDMPermission(false)
      .addStringOption((o) => o.setName('user_id').setDescription('ايدي العضو').setRequired(true)),
    async execute(i) {
      const r = await safeRun('unban', i.guild, i.member, i.options.getString('user_id').trim(), '');
      return i.reply(r.error ? { content: r.error, flags: EPH } : { content: r.ok, allowedMentions: { parse: [] } });
    },
  },
  {
    category: 'admin',
    data: new SlashCommandBuilder().setName('ub').setDescription('🔓 اختصار فك الحظر (نفس /unban)').setDefaultMemberPermissions(P.BanMembers).setDMPermission(false)
      .addStringOption((o) => o.setName('user_id').setDescription('ايدي العضو').setRequired(true)),
    async execute(i) {
      const r = await safeRun('unban', i.guild, i.member, i.options.getString('user_id').trim(), '');
      return i.reply(r.error ? { content: r.error, flags: EPH } : { content: r.ok, allowedMentions: { parse: [] } });
    },
  },
  {
    category: 'admin',
    data: new SlashCommandBuilder().setName('alias').setDescription('🧩 إضافة/حذف اختصارات كتابية للأوامر (بدون سلاش)').setDefaultMemberPermissions(P.Administrator).setDMPermission(false)
      .addSubcommand((s) => s.setName('add').setDescription('➕ إضافة اختصار جديد')
        .addStringOption((o) => o.setName('command').setDescription('الأمر').setRequired(true).addChoices(...Object.entries(LABEL).map(([value, name]) => ({ name, value }))))
        .addStringOption((o) => o.setName('word').setDescription('الكلمة (استخدم . بدل المسافة)').setRequired(true).setMaxLength(40)))
      .addSubcommand((s) => s.setName('remove').setDescription('➖ حذف اختصار أضفته')
        .addStringOption((o) => o.setName('command').setDescription('الأمر').setRequired(true).addChoices(...Object.entries(LABEL).map(([value, name]) => ({ name, value }))))
        .addStringOption((o) => o.setName('word').setDescription('الكلمة').setRequired(true)))
      .addSubcommand((s) => s.setName('list').setDescription('📋 عرض كل الاختصارات')),
    async execute(i) {
      const g = db.guild(i.guildId); const sub = i.options.getSubcommand();
      if (sub === 'list') {
        return i.reply({ flags: EPH, embeds: [new EmbedBuilder().setColor(COLORS.main).setTitle('🧩 اختصارات الأوامر')
          .setDescription(Object.keys(LABEL).map((c) => `### ${LABEL[c]}\n${allAliases(i.guildId, c).map((x) => `\`${x}\``).join(' ')}`).join('\n').slice(0, 4000))] });
      }
      const cmd = i.options.getString('command'); const word = i.options.getString('word').trim();
      const list = g.aliases[cmd];
      if (sub === 'add') { if (!list.includes(word)) list.push(word); } else g.aliases[cmd] = list.filter((x) => x !== word);
      db.save();
      return i.reply({ content: `✅ تم — ${LABEL[cmd]}: ${allAliases(i.guildId, cmd).length} اختصار`, flags: EPH });
    },
  },
];

// ───── المعالج الكتابي ─────
function init(client) {
  client.on(Events.MessageCreate, async (m) => {
    if (m.author.bot || !m.guild || !m.content) return;
    const raw = m.content.trim().replace(/^[-!.]/, '');
    const low = raw.toLowerCase();
    let hit = null;
    for (const cmd of Object.keys(DEFAULT_ALIASES)) {
      for (const a of allAliases(m.guild.id, cmd)) {
        for (const variant of [norm(a), a.toLowerCase()]) {
          if ((low === variant || low.startsWith(`${variant} `)) && (!hit || variant.length > hit.len)) hit = { cmd, len: variant.length };
        }
      }
    }
    if (!hit) return;
    const member = m.member || await m.guild.members.fetch(m.author.id).catch(() => null);
    if (!member?.permissions.has(PERM[hit.cmd])) return; // بدون صلاحية: تجاهل بصمت (عشان ما يزعج الشات)
    const rest = raw.slice(hit.len).trim();
    const mm = /^(?:<@!?(\d{17,20})>|(\d{17,20}))\s*([\s\S]*)$/.exec(rest);
    if (!mm) {
      if (hit.len <= 2) return; // اختصارات قصيرة مثل b / t لا تطلع رسالة خطأ في الكلام العادي
      return m.reply({ embeds: [usageEmbed(m.guild.id, hit.cmd)], allowedMentions: { repliedUser: false } }).catch(() => {});
    }
    const r = await safeRun(hit.cmd, m.guild, member, mm[1] || mm[2], mm[3].trim());
    m.reply({ content: r.error || r.ok, allowedMentions: { parse: [], repliedUser: false } }).catch(() => {});
  });
}

module.exports = { commands, init };

return module.exports;
})();
const fun = (() => {
const module = { exports: {} };
// ألعاب إضافية: ألعاب فلوس (روليت، كراش، هاي-لو، عجلة، سكراتش، سباق) + ألعاب عادية + أوامر بنك جديدة
const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags,
} = require('discord.js');
const db = require('../db');
const { COLORS, CUR, fmt, rand, pick, sleep, uid, msToText } = require('../utils');

const EPH = MessageFlags.Ephemeral;
const G = (name, desc) => new SlashCommandBuilder().setName(name).setDescription(desc).setDMPermission(false);
const betOpt = (o) => o.setName('bet').setDescription('مبلغ الرهان').setRequired(true).setMinValue(10);
const e = (color = COLORS.purple) => new EmbedBuilder().setColor(color);
const cd = (last, ms) => Math.max(0, last + ms - Date.now());

const games = new Map();
setInterval(() => { const n = Date.now(); for (const [k, v] of games) if (v.exp < n) games.delete(k); }, 60000).unref();
const newGame = (s) => { const id = uid(); games.set(id, { ...s, exp: Date.now() + 10 * 60000 }); return id; };

const enough = (i, bet) => {
  const u = db.user(i.guildId, i.user.id);
  if (u.bal < bet) { i.reply({ content: `❌ رصيدك **${fmt(u.bal)}** ${CUR} فقط — لا يكفي للرهان.`, flags: EPH }); return null; }
  return u;
};
const btn = (id, label, emoji, style) => new ButtonBuilder().setCustomId(id).setLabel(label).setEmoji(emoji).setStyle(style);

// ═════════ 🎡 روليت ═════════
const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const roulette = {
  category: 'games',
  data: G('roulette', '🎡 روليت: راهن على لون أو زوجي/فردي أو رقم')
    .addIntegerOption(betOpt)
    .addStringOption((o) => o.setName('choice').setDescription('رهانك').addChoices(
      { name: '🔴 أحمر x2', value: 'red' }, { name: '⚫ أسود x2', value: 'black' }, { name: '2️⃣ زوجي x2', value: 'even' }, { name: '1️⃣ فردي x2', value: 'odd' }))
    .addIntegerOption((o) => o.setName('number').setDescription('أو رقم من 0 إلى 36 (يربح x36)').setMinValue(0).setMaxValue(36)),
  async execute(i) {
    const bet = i.options.getInteger('bet'); const choice = i.options.getString('choice'); const num = i.options.getInteger('number');
    if (!choice && num === null) return i.reply({ content: '❌ اختر لون/زوجي/فردي أو اكتب رقم.', flags: EPH });
    const u = enough(i, bet); if (!u) return;
    const n = rand(0, 36);
    const color = n === 0 ? '🟢' : REDS.has(n) ? '🔴' : '⚫';
    let mult = 0;
    if (num !== null) mult = n === num ? 36 : 0;
    else if (n !== 0) mult = (choice === 'red' && REDS.has(n)) || (choice === 'black' && !REDS.has(n)) || (choice === 'even' && n % 2 === 0) || (choice === 'odd' && n % 2 === 1) ? 2 : 0;
    u.bal += bet * mult - bet; db.save();
    await i.reply({ embeds: [e(mult ? COLORS.green : COLORS.red).setDescription(`# 🎡 الروليت\nطلع: ${color} **${n}**\n${mult ? `🎉 ربحت **${fmt(bet * (mult - 1))}** ${CUR}` : `💀 خسرت **${fmt(bet)}** ${CUR}`}\n👛 رصيدك: **${fmt(u.bal)}**`)] });
  },
};

// ═════════ 📈 كراش ═════════
const crashEmbed = (g, state = 'run') => e(state === 'crash' ? COLORS.red : state === 'win' ? COLORS.green : COLORS.gold)
  .setDescription(`# 📈 كراش\n## x${g.mult.toFixed(2)}\n💰 الرهان: **${fmt(g.bet)}** ${CUR}\n${state === 'crash' ? `💥 **انفجر عند x${g.crashAt.toFixed(2)}** — خسرت الرهان` : state === 'win' ? `✅ سحبت عند x${g.mult.toFixed(2)} وربحت **${fmt(Math.floor(g.bet * g.mult) - g.bet)}** ${CUR}` : '⏳ اسحب قبل ما ينفجر!'}`);
const crash = {
  category: 'games',
  data: G('crash', '📈 كراش: المضاعف يرتفع — اسحب قبل الانفجار').addIntegerOption(betOpt),
  async execute(i) {
    const bet = i.options.getInteger('bet'); const u = enough(i, bet); if (!u) return;
    u.bal -= bet; db.save();
    const r = Math.random();
    const crashAt = Math.min(50, Math.max(1, Math.floor((0.95 / (1 - r)) * 100) / 100));
    const id = newGame({ kind: 'crash', gid: i.guildId, uid: i.user.id, bet, mult: 1, crashAt, done: false });
    const g = games.get(id);
    await i.reply({ embeds: [crashEmbed(g)], components: [new ActionRowBuilder().addComponents(btn(`fx:crash:${id}`, 'اسحب الآن', '💰', ButtonStyle.Success))] });
    (async () => {
      while (!g.done) {
        await sleep(1500);
        if (g.done) break;
        g.mult = Math.round(g.mult * 1.16 * 100) / 100;
        if (g.mult >= g.crashAt) {
          g.done = true; g.mult = g.crashAt;
          return i.editReply({ embeds: [crashEmbed(g, 'crash')], components: [] }).catch(() => {});
        }
        await i.editReply({ embeds: [crashEmbed(g)] }).catch(() => { g.done = true; });
      }
    })();
  },
};
async function crashClick(i, g) {
  if (i.user.id !== g.uid) return i.reply({ content: '❌ هذه مو لعبتك.', flags: EPH });
  if (g.done) return i.deferUpdate().catch(() => {});
  g.done = true;
  const u = db.user(g.gid, g.uid); u.bal += Math.floor(g.bet * g.mult); db.save();
  return i.update({ embeds: [crashEmbed(g, 'win')], components: [] });
}

// ═════════ 🃏 أعلى/أقل ═════════
const CARDS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const highlow = {
  category: 'games',
  data: G('highlow', '🃏 أعلى أم أقل؟ خمّن الورقة الجاية (x1.9)').addIntegerOption(betOpt),
  async execute(i) {
    const bet = i.options.getInteger('bet'); const u = enough(i, bet); if (!u) return;
    u.bal -= bet; db.save();
    const card = rand(1, 13);
    const id = newGame({ kind: 'highlow', gid: i.guildId, uid: i.user.id, bet, card });
    await i.reply({ embeds: [e().setDescription(`# 🃏 أعلى أم أقل\nالورقة الحالية: **${CARDS[card - 1]}**\n💰 الرهان: **${fmt(bet)}** ${CUR}\nالورقة الجاية أعلى أم أقل؟`)],
      components: [new ActionRowBuilder().addComponents(btn(`fx:hl:${id}:up`, 'أعلى', '⬆️', ButtonStyle.Primary), btn(`fx:hl:${id}:down`, 'أقل', '⬇️', ButtonStyle.Danger))] });
  },
};
async function hlClick(i, g, id, dir) {
  if (i.user.id !== g.uid) return i.reply({ content: '❌ هذه مو لعبتك.', flags: EPH });
  games.delete(id);
  const next = rand(1, 13); const u = db.user(g.gid, g.uid);
  let txt; let color;
  if (next === g.card) { u.bal += g.bet; txt = '🤝 تعادل — رجعت فلوسك'; color = COLORS.gold; }
  else if ((dir === 'up') === (next > g.card)) { const p = Math.floor(g.bet * 1.9); u.bal += p; txt = `🎉 صح! ربحت **${fmt(p - g.bet)}** ${CUR}`; color = COLORS.green; }
  else { txt = `💀 غلط! خسرت **${fmt(g.bet)}** ${CUR}`; color = COLORS.red; }
  db.save();
  return i.update({ embeds: [e(color).setDescription(`# 🃏 أعلى أم أقل\n**${CARDS[g.card - 1]}** ➜ **${CARDS[next - 1]}**\n${txt}\n👛 رصيدك: **${fmt(u.bal)}**`)], components: [] });
}

// ═════════ 🎡 عجلة الحظ ═════════
const WHEEL = [[0, 30], [0.5, 25], [1, 15], [1.5, 15], [2, 10], [3, 4], [10, 1]];
const wheel = {
  category: 'games',
  data: G('wheel', '🎡 عجلة الحظ: من x0 إلى x10').addIntegerOption(betOpt),
  async execute(i) {
    const bet = i.options.getInteger('bet'); const u = enough(i, bet); if (!u) return;
    let roll = rand(1, 100); let mult = 0;
    for (const [m, w] of WHEEL) { if (roll <= w) { mult = m; break; } roll -= w; }
    await i.reply({ embeds: [e(COLORS.gold).setDescription('# 🎡 عجلة الحظ\n🔄 العجلة تدور...')] });
    await sleep(1600);
    const win = Math.floor(bet * mult); u.bal += win - bet; db.save();
    const line = win > bet ? `🎉 ربحت **${fmt(win - bet)}** ${CUR}` : win === bet ? '🤝 رجعت فلوسك' : `💸 خسرت **${fmt(bet - win)}** ${CUR}`;
    await i.editReply({ embeds: [e(win > bet ? COLORS.green : win === bet ? COLORS.gold : COLORS.red).setDescription(`# 🎡 عجلة الحظ\nوقفت على **x${mult}**\n${line}\n👛 رصيدك: **${fmt(u.bal)}**`)] });
  },
};

// ═════════ 🎟️ سكراتش ═════════
const scratch = {
  category: 'games',
  data: G('scratch', '🎟️ كرت حك: 3 متشابهة x10 — اثنين x0.5').addIntegerOption(betOpt),
  async execute(i) {
    const bet = i.options.getInteger('bet'); const u = enough(i, bet); if (!u) return;
    const s = ['💎', '🍀', '⭐', '🍒']; const r = [pick(s), pick(s), pick(s)];
    const uniq = new Set(r).size; const mult = uniq === 1 ? 10 : uniq === 2 ? 0.5 : 0;
    await i.reply({ embeds: [e().setDescription('# 🎟️ كرت الحك\n||❓|| ||❓|| ||❓||\n🪙 جاري الحك...')] });
    await sleep(1400);
    const win = Math.floor(bet * mult); u.bal += win - bet; db.save();
    await i.editReply({ embeds: [e(win > bet ? COLORS.green : COLORS.red).setDescription(`# 🎟️ كرت الحك\n${r.join(' ')}\n${win > bet ? `🎉 ربحت **${fmt(win - bet)}** ${CUR}` : win ? `😅 استرجعت نصف الرهان (**${fmt(win)}**)` : `💀 خسرت **${fmt(bet)}** ${CUR}`}\n👛 رصيدك: **${fmt(u.bal)}**`)] });
  },
};

// ═════════ 🏇 سباق خيل ═════════
const race = {
  category: 'games',
  data: G('race', '🏇 سباق خيل: اختر حصانك (x4.5)').addIntegerOption(betOpt)
    .addIntegerOption((o) => o.setName('horse').setDescription('رقم حصانك').setRequired(true).setMinValue(1).setMaxValue(5)),
  async execute(i) {
    const bet = i.options.getInteger('bet'); const horse = i.options.getInteger('horse');
    const u = enough(i, bet); if (!u) return;
    const pos = [0, 0, 0, 0, 0]; const LEN = 12; let winner = -1;
    const track = () => pos.map((p, n) => `${n + 1 === horse ? '⭐' : '▪️'}**${n + 1}** ${'─'.repeat(p)}🏇${'┈'.repeat(LEN - p)}🏁`).join('\n');
    await i.reply({ embeds: [e(COLORS.blue).setDescription(`# 🏇 السباق\n${track()}`)] });
    while (winner < 0) {
      await sleep(1200);
      for (let n = 0; n < 5; n++) { pos[n] = Math.min(LEN, pos[n] + rand(0, 3)); }
      const top = pos.filter((p) => p >= LEN);
      if (top.length) { const cands = pos.map((p, n) => (p >= LEN ? n : -1)).filter((n) => n >= 0); winner = pick(cands); }
      await i.editReply({ embeds: [e(COLORS.blue).setDescription(`# 🏇 السباق\n${track()}`)] }).catch(() => {});
    }
    const win = winner + 1 === horse; const pay = win ? Math.floor(bet * 4.5) : 0;
    u.bal += pay - bet; db.save();
    await i.editReply({ embeds: [e(win ? COLORS.green : COLORS.red).setDescription(`# 🏇 السباق\n${track()}\n🏆 الفائز: الحصان **${winner + 1}**\n${win ? `🎉 ربحت **${fmt(pay - bet)}** ${CUR}` : `💀 خسرت **${fmt(bet)}** ${CUR}`}\n👛 رصيدك: **${fmt(u.bal)}**`)] }).catch(() => {});
  },
};

// ═════════ 🎮 ألعاب عادية (بدون فلوس) ═════════
const EIGHT = ['✅ أكيد', '✅ بدون شك', '✅ على الأغلب نعم', '🤔 مو متأكد، اسأل بعدين', '🤷 ما أقدر أتوقع', '❌ لا', '❌ مستحيل', '❌ على الأغلب لا', '😂 احلم'];
const WYR = [
  ['تعيش بدون إنترنت سنة', 'تعيش بدون جوال سنة'], ['تكون غني وتعيس', 'تكون فقير وسعيد'], ['تقدر تطير', 'تقدر تصير مخفي'],
  ['تاكل بيتزا كل يوم', 'تاكل برجر كل يوم'], ['ترجع للماضي', 'تشوف المستقبل'], ['تعرف كل اللغات', 'تعزف كل الآلات'],
  ['تنام 3 ساعات وتصحى نشيط', 'تنام 12 ساعة وتصحى تعبان'], ['كل رسايلك تنقرأ قدام الكل', 'ما أحد يرد على رسايلك أبداً'],
];
const TRUTH = [
  'ما هو أغرب شي سويته وانت لوحدك؟', 'مين آخر شخص كلمته وندمت؟', 'ايش أكثر شي تخاف منه؟', 'كم مرة كذبت اليوم؟', 'ما هي عادتك السيئة اللي ما تعترف فيها؟',
  'لو تقدر تغير شي واحد في نفسك ايش يكون؟', 'ايش أحرج موقف صار لك؟', 'مين أكثر شخص تثق فيه هنا؟',
];
const DARE = [
  'اكتب اسمك بالمقلوب في الشات 3 مرات', 'ارسل آخر إيموجي استخدمته بدون ما تشرح', 'غيّر نكك نيم لـ "مطيعي" لمدة 10 دقايق', 'اعترف بشي مضحك صار لك',
  'اكتب جملة كاملة بدون ما تستخدم حرف الألف', 'سجل فويس وقول "أنا أحب الخضار" بصوت عالي',
];
const JOKES = [
  'واحد بخيل ركب تاكسي، قال للسواق: ممكن تنزلني قبل العداد ما يزيد؟ 😂',
  'سألوا المدرس: ليش نجيب الدرجات؟ قال: عشان تعرفوا قد ايش أنتم مظلومين 😭',
  'قال له: ليش ما تتزوج؟ قال: أخاف يطلع عندي مثل زوجي 🤣',
  'واحد قال لصاحبه: شفت الدكتور؟ قال: أيوه قال لي أرتاح، رحت البيت وأمي سوت لي شغل 😅',
];
const bareEmbed = (t) => e(COLORS.main).setDescription(t);
const simple = (name, desc, fn, opts = (b) => b) => ({
  category: 'games',
  data: opts(G(name, desc)),
  async execute(i) { await i.reply(await fn(i)); },
});

const eightball = simple('8ball', '🎱 اسأل الكرة السحرية', (i) => ({ embeds: [bareEmbed(`# 🎱 الكرة السحرية\n**❓ ${i.options.getString('question')}**\n${pick(EIGHT)}`)] }),
  (b) => b.addStringOption((o) => o.setName('question').setDescription('سؤالك').setRequired(true).setMaxLength(200)));
const wyr = simple('wyr', '🤔 لو خيروك بين شيئين', () => { const [a, b] = pick(WYR); return { embeds: [bareEmbed(`# 🤔 لو خيروك\n🅰️ **${a}**\n🅱️ **${b}**`)] }; });
const truth = simple('truth', '🗣️ سؤال صراحة', () => ({ embeds: [bareEmbed(`# 🗣️ صراحة\n${pick(TRUTH)}`)] }));
const dare = simple('dare', '😈 تحدي / عقاب', () => ({ embeds: [bareEmbed(`# 😈 عقاب\n${pick(DARE)}`)] }));
const joke = simple('joke', '😂 نكتة عشوائية', () => ({ embeds: [bareEmbed(`# 😂 نكتة\n${pick(JOKES)}`)] }));
const ship = simple('ship', '💘 نسبة التوافق بين عضوين', (i) => {
  const a = i.options.getUser('first'); const b = i.options.getUser('second') || i.user;
  const seed = [a.id, b.id].sort().join(''); let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) % 101;
  return { embeds: [bareEmbed(`# 💘 التوافق\n${a} ❤️ ${b}\n**${h}%** ${'█'.repeat(Math.round(h / 10))}${'░'.repeat(10 - Math.round(h / 10))}`)] };
}, (b) => b.addUserOption((o) => o.setName('first').setDescription('الأول').setRequired(true)).addUserOption((o) => o.setName('second').setDescription('الثاني (أنت افتراضياً)')));
const iq = simple('iq', '🧠 قياس ذكاء عشوائي', (i) => {
  const u = i.options.getUser('user') || i.user; return { embeds: [bareEmbed(`# 🧠 الذكاء\n${u} نسبة ذكائه **${rand(50, 200)}**`)] };
}, (b) => b.addUserOption((o) => o.setName('user').setDescription('العضو')));

// ═════════ 🏦 أوامر بنك جديدة ═════════
const B = (name, desc) => G(name, desc);
const weekly = {
  category: 'bank',
  data: B('weekly', '📅 المكافأة الأسبوعية'),
  async execute(i) {
    const u = db.user(i.guildId, i.user.id); const left = cd(u.lastWeekly, 7 * 864e5);
    if (left) return i.reply({ content: `⏳ ترجع بعد **${msToText(left)}**`, flags: EPH });
    const amt = rand(5000, 9000); u.bal += amt; u.lastWeekly = Date.now(); db.save();
    await i.reply({ embeds: [e(COLORS.green).setDescription(`# 📅 المكافأة الأسبوعية\nحصلت على **${fmt(amt)}** ${CUR}\n👛 رصيدك: **${fmt(u.bal)}**`)] });
  },
};
const crime = {
  category: 'bank',
  data: B('crime', '🕵️ جريمة محفوفة بالمخاطر (ربح أو غرامة)'),
  async execute(i) {
    const u = db.user(i.guildId, i.user.id); const left = cd(u.lastCrime, 2 * 36e5);
    if (left) return i.reply({ content: `⏳ الشرطة تدور عليك! انتظر **${msToText(left)}**`, flags: EPH });
    u.lastCrime = Date.now();
    const ok = Math.random() < 0.55;
    if (ok) { const a = rand(400, 1100); u.bal += a; db.save(); return i.reply({ embeds: [e(COLORS.green).setDescription(`# 🕵️ نجحت!\n${pick(['سرقت متجر 🏪', 'اخترقت حساب 💻', 'بعت بضاعة مهربة 📦'])}\nربحت **${fmt(a)}** ${CUR}`)] }); }
    const f = Math.min(u.bal, rand(250, 600)); u.bal -= f; db.save();
    await i.reply({ embeds: [e(COLORS.red).setDescription(`# 🚔 انمسكت!\nدفعت غرامة **${fmt(f)}** ${CUR}`)] });
  },
};
const FISH = [['👢 حذاء قديم', 0, 20], ['🐟 سمكة', 120, 35], ['🐠 سمكة ملونة', 250, 20], ['🦈 قرش', 700, 8], ['🐙 أخطبوط', 450, 10], ['👑 كنز', 1500, 2], ['🐋 حوت', 2200, 0.5]];
const fish = {
  category: 'bank',
  data: B('fish', '🎣 اصطد سمك وبعه'),
  async execute(i) {
    const u = db.user(i.guildId, i.user.id); const left = cd(u.lastFish, 30 * 6e4);
    if (left) return i.reply({ content: `⏳ الصنارة تتجهز... **${msToText(left)}**`, flags: EPH });
    let r = Math.random() * 100; let got = FISH[0];
    for (const f of FISH) { if (r <= f[2]) { got = f; break; } r -= f[2]; }
    u.lastFish = Date.now(); u.bal += got[1]; db.save();
    await i.reply({ embeds: [e(COLORS.blue).setDescription(`# 🎣 الصيد\nاصطدت ${got[0]}\n${got[1] ? `💰 بعتها بـ **${fmt(got[1])}** ${CUR}` : '😅 ما تسوى شي'}`)] });
  },
};
const INV = [[45, 0.5], [33, 1.2], [18, 1.8], [4, 3]];
const invest = {
  category: 'bank',
  data: B('invest', '📊 استثمر فلوسك (ربح أو خسارة) — مرة كل ساعة')
    .addIntegerOption((o) => o.setName('amount').setDescription('المبلغ (حتى 10,000)').setRequired(true).setMinValue(100).setMaxValue(10000)),
  async execute(i) {
    const amt = i.options.getInteger('amount'); const u = db.user(i.guildId, i.user.id);
    const left = cd(u.lastInvest, 36e5);
    if (left) return i.reply({ content: `⏳ السوق مقفل، ارجع بعد **${msToText(left)}**`, flags: EPH });
    if (u.bal < amt) return i.reply({ content: '❌ رصيدك لا يكفي.', flags: EPH });
    let r = rand(1, 100); let mult = 0.5;
    for (const [w, m] of INV) { if (r <= w) { mult = m; break; } r -= w; }
    const back = Math.floor(amt * mult); u.bal += back - amt; u.lastInvest = Date.now(); db.save();
    await i.reply({ embeds: [e(back >= amt ? COLORS.green : COLORS.red).setDescription(`# 📊 الاستثمار\nالنتيجة: **x${mult}**\n${back >= amt ? `📈 ربحت **${fmt(back - amt)}** ${CUR}` : `📉 خسرت **${fmt(amt - back)}** ${CUR}`}\n👛 رصيدك: **${fmt(u.bal)}**`)] });
  },
};

async function handler(i, client, [kind, id, arg]) {
  const g = games.get(id);
  if (!g) return i.update({ content: '⌛ انتهت هذه اللعبة.', components: [] }).catch(() => {});
  if (kind === 'crash') return crashClick(i, g);
  if (kind === 'hl') return hlClick(i, g, id, arg);
}

module.exports = {
  commands: [roulette, crash, highlow, wheel, scratch, race, eightball, wyr, truth, dare, joke, ship, iq, weekly, crime, fish, invest],
  components: { fx: handler },
};

return module.exports;
})();
const community = (() => {
const module = { exports: {} };
// القوانين • تقديم الإدارة • لوحة الرولات (أزرار) • ستايل البوت (GIF)
const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle,
  PermissionFlagsBits, ChannelType, MessageFlags,
} = require('discord.js');
const db = require('../db');
const { COLORS, parseColor, isUrl } = require('../utils');

const EPH = MessageFlags.Ephemeral;
const P = PermissionFlagsBits;
const adm = (n, d, p) => new SlashCommandBuilder().setName(n).setDescription(d).setDefaultMemberPermissions(p).setDMPermission(false);
const ti = (id, label, style, req = true, max = 1000, val, ph) => {
  const t = new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setRequired(req).setMaxLength(max);
  if (val) t.setValue(val); if (ph) t.setPlaceholder(ph);
  return new ActionRowBuilder().addComponents(t);
};
const S = TextInputStyle.Short; const PA = TextInputStyle.Paragraph;
const textCh = (o) => o.addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement);

const DEFAULT_RULES = [
  '# 📜 قوانين السيرفر',
  '**1️⃣** احترام جميع الأعضاء والإدارة.',
  '**2️⃣** ممنوع السب والشتم والعنصرية.',
  '**3️⃣** ممنوع نشر روابط أو سبام أو إعلانات بدون إذن.',
  '**4️⃣** ممنوع المحتوى الغير لائق بكل أشكاله.',
  '**5️⃣** كل روم له موضوعه، التزم فيه.',
  '**6️⃣** ممنوع منشن الإدارة بدون سبب.',
  '**7️⃣** قرارات الإدارة نهائية، والاعتراض عن طريق التكت فقط.',
  '',
  '⚠️ مخالفة أي قانون = تحذير ثم كتم ثم حظر.',
].join('\n');

// أسئلة تقديم الإدارة (5 كحد أقصى — حد ديسكورد للمودال). عدّلها هنا:
const QUESTIONS = [
  ['name', 'اسمك واسم حسابك', S, 100, 'مثال: محمد / Medo'],
  ['age', 'عمرك', S, 3, 'مثال: 18'],
  ['exp', 'خبرتك السابقة في الإدارة', PA, 500, 'وين اشتغلت قبل وكم المدة؟'],
  ['why', 'ليش تبي تصير إدارة عندنا؟', PA, 800],
  ['time', 'كم ساعة تتواجد يومياً؟ ووقت تواجدك', S, 150],
];

const commands = [
  // ───── القوانين ─────
  {
    category: 'admin',
    data: adm('rules', '📜 القوانين: تعديل وإرسال قوانين السيرفر', P.ManageGuild)
      .addSubcommand((s) => s.setName('edit').setDescription('✏️ كتابة/تعديل نص القوانين'))
      .addSubcommand((s) => s.setName('send').setDescription('📨 إرسال القوانين في روم').addChannelOption((o) => textCh(o.setName('channel').setDescription('الروم (الحالي افتراضياً)')))),
    async execute(i) {
      const g = db.guild(i.guildId); const r = g.rules;
      if (i.options.getSubcommand() === 'edit') {
        return i.showModal(new ModalBuilder().setCustomId('com:rulesmodal').setTitle('📜 تعديل القوانين').addComponents(
          ti('title', 'العنوان (اختياري)', S, false, 256, r.title || undefined),
          ti('text', 'نص القوانين (يدعم # و ** و إيموجي)', PA, true, 4000, r.text || DEFAULT_RULES),
          ti('image', 'رابط صورة/GIF (اختياري)', S, false, 500, r.image || undefined),
          ti('color', 'اللون HEX', S, false, 7, r.color || '#E63946'),
        ));
      }
      const ch = i.options.getChannel('channel') || i.channel;
      const e = new EmbedBuilder().setColor(parseColor(r.color, COLORS.red)).setDescription(r.text || DEFAULT_RULES).setTimestamp();
      if (r.title) e.setTitle(r.title);
      if (isUrl(r.image)) e.setImage(r.image);
      withStyle(e, i.guildId);
      await ch.send({ embeds: [e] });
      return i.reply({ content: `✅ تم إرسال القوانين في ${ch}`, flags: EPH });
    },
  },
  // ───── تقديم الإدارة ─────
  {
    category: 'admin',
    data: adm('apply', '📝 نظام تقديم الإدارة', P.ManageGuild)
      .addSubcommand((s) => s.setName('setup').setDescription('⚙️ تحديد روم استقبال التقديمات والرتبة الممنوحة عند القبول')
        .addChannelOption((o) => textCh(o.setName('channel').setDescription('روم مراجعة التقديمات').setRequired(true)))
        .addRoleOption((o) => o.setName('role').setDescription('الرتبة اللي تنعطى عند القبول')))
      .addSubcommand((s) => s.setName('panel').setDescription('📨 إرسال لوحة زر التقديم').addChannelOption((o) => textCh(o.setName('channel').setDescription('الروم (الحالي افتراضياً)'))))
      .addSubcommand((s) => s.setName('toggle').setDescription('🔛 فتح/إغلاق باب التقديم')
        .addBooleanOption((o) => o.setName('open').setDescription('مفتوح؟').setRequired(true))),
    async execute(i) {
      const g = db.guild(i.guildId); const sub = i.options.getSubcommand();
      if (sub === 'setup') {
        g.apply.channel = i.options.getChannel('channel').id;
        const role = i.options.getRole('role'); if (role) g.apply.role = role.id;
        db.save();
        return i.reply({ content: `✅ التقديمات تروح إلى <#${g.apply.channel}>${g.apply.role ? ` • رتبة القبول <@&${g.apply.role}>` : ''}`, flags: EPH, allowedMentions: { parse: [] } });
      }
      if (sub === 'toggle') { g.apply.open = i.options.getBoolean('open'); db.save(); return i.reply({ content: g.apply.open ? '✅ باب التقديم مفتوح.' : '🔒 باب التقديم مغلق.', flags: EPH }); }
      const ch = i.options.getChannel('channel') || i.channel;
      const e = withStyle(new EmbedBuilder().setColor(COLORS.main).setDescription('# 📝 تقديم الإدارة\nتبي تنضم لفريق الإدارة؟\nاضغط الزر بالأسفل وجاوب على الأسئلة بكل صدق.\n\n> ⚠️ الأسئلة تشمل: الاسم، العمر، الخبرة، سبب التقديم، وقت التواجد.'), i.guildId);
      await ch.send({ embeds: [e], components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('com:apply').setLabel('قدّم الآن').setEmoji('📝').setStyle(ButtonStyle.Success))] });
      return i.reply({ content: `✅ تم إرسال اللوحة في ${ch}`, flags: EPH });
    },
  },
  // ───── لوحة الرولات ─────
  {
    category: 'admin',
    data: (() => {
      const b = adm('rolepanel', '🎭 إرسال لوحة رولات بأزرار (العضو يضغط ياخذ/يشيل الرتبة)', P.ManageRoles)
        .addRoleOption((o) => o.setName('role1').setDescription('الرتبة 1').setRequired(true));
      for (let n = 2; n <= 10; n++) b.addRoleOption((o) => o.setName(`role${n}`).setDescription(`الرتبة ${n}`));
      return b.addStringOption((o) => o.setName('title').setDescription('عنوان اللوحة')).addChannelOption((o) => textCh(o.setName('channel').setDescription('الروم')));
    })(),
    async execute(i) {
      const roles = []; for (let n = 1; n <= 10; n++) { const r = i.options.getRole(`role${n}`); if (r && !roles.some((x) => x.id === r.id)) roles.push(r); }
      const bad = roles.find((r) => r.managed || r.position >= i.guild.members.me.roles.highest.position);
      if (bad) return i.reply({ content: `❌ ما أقدر أعطي رتبة ${bad} (أعلى من رتبتي أو رتبة بوت).`, flags: EPH, allowedMentions: { parse: [] } });
      const ch = i.options.getChannel('channel') || i.channel;
      const e = withStyle(new EmbedBuilder().setColor(COLORS.purple).setDescription(`# 🎭 ${i.options.getString('title') || 'اختر رتبك'}\nاضغط على الزر لأخذ الرتبة أو إزالتها:\n${roles.map((r) => `• ${r}`).join('\n')}`), i.guildId);
      const rows = [];
      for (let n = 0; n < roles.length; n += 5) rows.push(new ActionRowBuilder().addComponents(roles.slice(n, n + 5).map((r) => new ButtonBuilder().setCustomId(`com:role:${r.id}`).setLabel(r.name.slice(0, 80)).setStyle(ButtonStyle.Secondary))));
      await ch.send({ embeds: [e], components: rows });
      return i.reply({ content: `✅ تم إرسال لوحة الرولات في ${ch}`, flags: EPH });
    },
  },
  // ───── ستايل البوت ─────
  {
    category: 'admin',
    data: adm('style', '🎨 ستايل البوت: صور متحركة (GIF) للبانلات + صورة/بانر البوت', P.ManageGuild)
      .addSubcommand((s) => s.setName('gif').setDescription('🖼️ GIF/صورة تظهر أسفل كل البانلات والإمبدات (اتركه فاضي للحذف)')
        .addStringOption((o) => o.setName('url').setDescription('رابط مباشر للصورة أو الـ GIF')))
      .addSubcommand((s) => s.setName('bot-avatar').setDescription('🤖 تغيير صورة البوت (للمالك فقط)')
        .addStringOption((o) => o.setName('url').setDescription('رابط الصورة/GIF').setRequired(true)))
      .addSubcommand((s) => s.setName('bot-banner').setDescription('🏞️ تغيير بانر البوت (للمالك فقط)')
        .addStringOption((o) => o.setName('url').setDescription('رابط الصورة/GIF').setRequired(true))),
    async execute(i, client) {
      const sub = i.options.getSubcommand(); const url = (i.options.getString('url') || '').trim();
      if (sub === 'gif') {
        if (url && !isUrl(url)) return i.reply({ content: '❌ رابط غير صحيح.', flags: EPH });
        db.guild(i.guildId).style.gif = url || null; db.save();
        return i.reply({ content: url ? '✅ تم! البانلات الجديدة (تكت، قوانين، تقديم، رولات) بتظهر فيها الصورة.' : '✅ تم حذف الصورة.', flags: EPH });
      }
      const app = await client.application.fetch().catch(() => null);
      const ownerId = app?.owner?.ownerId || app?.owner?.id;
      if (ownerId && ownerId !== i.user.id) return i.reply({ content: '❌ للمالك فقط.', flags: EPH });
      if (!isUrl(url)) return i.reply({ content: '❌ رابط غير صحيح.', flags: EPH });
      await i.deferReply({ flags: EPH });
      try {
        if (sub === 'bot-avatar') await client.user.setAvatar(url); else await client.user.setBanner(url);
        await i.editReply('✅ تم التغيير.');
      } catch (err) { await i.editReply(`❌ ديسكورد رفض: ${err.message}\n(تغيير الصورة محدود بعدد مرات، وبعض الـ GIF تحتاج ميزات للبوت)`); }
    },
  },
];

// ───── المعالج ─────
const sendApplication = async (i) => {
  const g = db.guild(i.guildId);
  const ch = g.apply.channel && await i.guild.channels.fetch(g.apply.channel).catch(() => null);
  if (!ch) return i.reply({ content: '❌ الإدارة ما حددت روم التقديمات.', flags: EPH });
  const e = new EmbedBuilder().setColor(COLORS.gold).setThumbnail(i.user.displayAvatarURL()).setTitle('📝 تقديم إدارة جديد')
    .setDescription(`المتقدم: ${i.user} (\`${i.user.id}\`)`)
    .addFields(QUESTIONS.map(([id, label]) => ({ name: label, value: i.fields.getTextInputValue(id).slice(0, 1000) || '—' })))
    .setFooter({ text: 'بانتظار المراجعة' }).setTimestamp();
  const msg = await ch.send({ embeds: [e], components: [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('com:acc').setLabel('قبول').setEmoji('✅').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('com:rej').setLabel('رفض').setEmoji('❌').setStyle(ButtonStyle.Danger)),
  ] });
  db.data.applications[msg.id] = { gid: i.guildId, userId: i.user.id, status: 'pending' }; db.save();
  return i.reply({ content: '✅ تم إرسال تقديمك، انتظر رد الإدارة.', flags: EPH });
};

async function handler(i, client, [action, arg]) {
  if (action === 'rulesmodal') {
    if (!i.memberPermissions.has(P.ManageGuild)) return i.reply({ content: '❌ ما عندك صلاحية.', flags: EPH });
    const f = (n) => i.fields.getTextInputValue(n).trim();
    Object.assign(db.guild(i.guildId).rules, { title: f('title') || null, text: f('text'), image: isUrl(f('image')) ? f('image') : null, color: f('color') || null });
    db.save();
    return i.reply({ content: '✅ تم حفظ القوانين. أرسلها بـ `/rules send`', flags: EPH });
  }
  if (action === 'apply') {
    const g = db.guild(i.guildId);
    if (!g.apply.open) return i.reply({ content: '🔒 باب التقديم مغلق حالياً.', flags: EPH });
    const pending = Object.values(db.data.applications).find((a) => a.gid === i.guildId && a.userId === i.user.id && a.status === 'pending');
    if (pending) return i.reply({ content: '⏳ عندك تقديم قيد المراجعة بالفعل.', flags: EPH });
    return i.showModal(new ModalBuilder().setCustomId('com:applymodal').setTitle('📝 تقديم إدارة')
      .addComponents(QUESTIONS.map(([id, label, style, max, ph]) => ti(id, label, style, true, max, undefined, ph))));
  }
  if (action === 'applymodal') return sendApplication(i);
  if (action === 'acc' || action === 'rej') {
    if (!i.memberPermissions.has(P.ManageRoles) && !i.memberPermissions.has(P.ManageGuild)) return i.reply({ content: '❌ ما عندك صلاحية.', flags: EPH });
    const app = db.data.applications[i.message.id];
    if (!app || app.status !== 'pending') return i.reply({ content: '❌ تم البت في هذا التقديم.', flags: EPH });
    app.status = action === 'acc' ? 'accepted' : 'rejected'; db.save();
    const g = db.guild(i.guildId); const member = await i.guild.members.fetch(app.userId).catch(() => null);
    let note = '';
    if (action === 'acc' && g.apply.role && member) await member.roles.add(g.apply.role).catch(() => { note = '\n⚠️ ما قدرت أعطيه الرتبة (تأكد من ترتيب رتبة البوت).'; });
    const user = member?.user || await client.users.fetch(app.userId).catch(() => null);
    user?.send(action === 'acc' ? `✅ تم **قبولك** في الإدارة في **${i.guild.name}** 🎉` : `❌ نعتذر، تم **رفض** تقديمك في **${i.guild.name}**.`).catch(() => {});
    const e = EmbedBuilder.from(i.message.embeds[0]).setColor(action === 'acc' ? COLORS.green : COLORS.red)
      .setFooter({ text: `${action === 'acc' ? '✅ تم القبول' : '❌ تم الرفض'} بواسطة ${i.user.username}` });
    return i.update({ embeds: [e], components: [] }).then(() => note && i.followUp({ content: note, flags: EPH }));
  }
  if (action === 'role') {
    const role = i.guild.roles.cache.get(arg);
    if (!role) return i.reply({ content: '❌ الرتبة محذوفة.', flags: EPH });
    const has = i.member.roles.cache.has(role.id);
    try { if (has) await i.member.roles.remove(role); else await i.member.roles.add(role); } catch { return i.reply({ content: '❌ ما أقدر أعدل هذي الرتبة.', flags: EPH }); }
    return i.reply({ content: has ? `➖ تم إزالة ${role}` : `➕ تم إعطاؤك ${role}`, flags: EPH, allowedMentions: { parse: [] } });
  }
}

module.exports = { commands, components: { com: handler } };

return module.exports;
})();
const utility = (() => {
const module = { exports: {} };
// أوامر مفيدة (على طراز Vetox) + AFK + أذكار تلقائية (على طراز FlixerX)
const {
  SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits, ChannelType, MessageFlags, Events,
} = require('discord.js');
const db = require('../db');
const { COLORS, pick, msToText, fmt } = require('../utils');

const EPH = MessageFlags.Ephemeral;
const P = PermissionFlagsBits;
const adm = (n, d, p) => new SlashCommandBuilder().setName(n).setDescription(d).setDefaultMemberPermissions(p).setDMPermission(false);
const pub = (n, d) => new SlashCommandBuilder().setName(n).setDescription(d).setDMPermission(false);
const NOPING = { parse: [] };

const ATHKAR = [
  'سبحان الله وبحمده، سبحان الله العظيم 🌿',
  'لا إله إلا الله وحده لا شريك له، له الملك وله الحمد وهو على كل شيء قدير',
  'أستغفر الله العظيم وأتوب إليه 🤍',
  'اللهم صلِّ وسلم على نبينا محمد ﷺ',
  'لا حول ولا قوة إلا بالله العلي العظيم',
  'سبحان الله، والحمد لله، ولا إله إلا الله، والله أكبر',
  'حسبي الله لا إله إلا هو عليه توكلت وهو رب العرش العظيم',
  'اللهم إني أسألك العفو والعافية في الدنيا والآخرة',
  'رضيت بالله رباً وبالإسلام ديناً وبمحمد ﷺ نبياً',
  'يا حي يا قيوم برحمتك أستغيث 🤲',
  'اللهم اغفر لنا ولوالدينا وللمسلمين والمسلمات',
  'سبحان الله وبحمده عدد خلقه ورضا نفسه وزنة عرشه ومداد كلماته',
];

const commands = [
  // ───── AFK ─────
  {
    category: 'misc',
    data: pub('afk', '💤 تفعيل وضع AFK — البوت يخبر من يمنشنك إنك غايب').addStringOption((o) => o.setName('reason').setDescription('السبب').setMaxLength(100)),
    async execute(i) {
      const u = db.user(i.guildId, i.user.id);
      u.afk = { reason: i.options.getString('reason') || 'AFK', since: Date.now() }; db.save();
      await i.reply({ embeds: [new EmbedBuilder().setColor(COLORS.gold).setDescription(`💤 ${i.user} صار AFK — **${u.afk.reason}**`)], allowedMentions: NOPING });
    },
  },
  // ───── إدارة رومات ─────
  {
    category: 'admin',
    data: adm('hide', '🙈 إخفاء الروم عن الجميع', P.ManageChannels),
    async execute(i) { await i.channel.permissionOverwrites.edit(i.guild.roles.everyone, { ViewChannel: false }); await i.reply('🙈 تم إخفاء الروم.'); },
  },
  {
    category: 'admin',
    data: adm('unhide', '👁️ إظهار الروم', P.ManageChannels),
    async execute(i) { await i.channel.permissionOverwrites.edit(i.guild.roles.everyone, { ViewChannel: null }); await i.reply('👁️ تم إظهار الروم.'); },
  },
  {
    category: 'admin',
    data: adm('inrole', '👥 عرض أعضاء رتبة معينة', P.ManageRoles).addRoleOption((o) => o.setName('role').setDescription('الرتبة').setRequired(true)),
    async execute(i) {
      await i.deferReply({ flags: EPH });
      const role = i.options.getRole('role'); await i.guild.members.fetch().catch(() => {});
      const ms = i.guild.roles.cache.get(role.id)?.members.map((m) => `${m}`) || [];
      await i.editReply({ content: `👥 ${role} — **${fmt(ms.length)}** عضو\n${ms.slice(0, 60).join(' ')}${ms.length > 60 ? ' …' : ''}`.slice(0, 1990), allowedMentions: NOPING });
    },
  },
  {
    category: 'admin',
    data: adm('move', '🚚 نقل عضو إلى روم صوتي', P.MoveMembers)
      .addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true))
      .addChannelOption((o) => o.setName('channel').setDescription('الروم الصوتي').setRequired(true).addChannelTypes(ChannelType.GuildVoice, ChannelType.GuildStageVoice)),
    async execute(i) {
      const m = i.options.getMember('user');
      if (!m?.voice.channelId) return i.reply({ content: '❌ العضو مو في روم صوتي.', flags: EPH });
      await m.voice.setChannel(i.options.getChannel('channel')); await i.reply({ content: `🚚 تم نقل ${m}`, allowedMentions: NOPING });
    },
  },
  {
    category: 'admin',
    data: adm('mute-voice', '🔇 كتم/فك كتم عضو في الصوت', P.MuteMembers)
      .addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true))
      .addBooleanOption((o) => o.setName('mute').setDescription('كتم؟ (false = فك الكتم)').setRequired(true)),
    async execute(i) {
      const m = i.options.getMember('user'); const mute = i.options.getBoolean('mute');
      if (!m?.voice.channelId) return i.reply({ content: '❌ العضو مو في روم صوتي.', flags: EPH });
      await m.voice.setMute(mute); await i.reply({ content: mute ? `🔇 تم كتم ${m} صوتياً` : `🔊 تم فك كتم ${m}`, allowedMentions: NOPING });
    },
  },
  // ───── رتب ─────
  {
    category: 'admin',
    data: adm('role', '🎭 إعطاء/سحب رتبة من عضو', P.ManageRoles)
      .addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true))
      .addRoleOption((o) => o.setName('role').setDescription('الرتبة').setRequired(true))
      .addStringOption((o) => o.setName('action').setDescription('افتراضياً: تبديل').addChoices({ name: '➕ إعطاء', value: 'add' }, { name: '➖ سحب', value: 'remove' })),
    async execute(i) {
      const m = i.options.getMember('user'); const role = i.options.getRole('role');
      if (!m) return i.reply({ content: '❌ العضو مو موجود.', flags: EPH });
      if (role.managed || role.position >= i.guild.members.me.roles.highest.position) return i.reply({ content: '❌ هذي الرتبة أعلى من رتبتي.', flags: EPH });
      if (i.guild.ownerId !== i.user.id && role.position >= i.member.roles.highest.position) return i.reply({ content: '❌ هذي الرتبة أعلى منك.', flags: EPH });
      const act = i.options.getString('action') || (m.roles.cache.has(role.id) ? 'remove' : 'add');
      await (act === 'add' ? m.roles.add(role) : m.roles.remove(role));
      await i.reply({ content: act === 'add' ? `➕ تم إعطاء ${m} رتبة ${role}` : `➖ تم سحب ${role} من ${m}`, allowedMentions: NOPING });
    },
  },
  {
    category: 'admin',
    data: adm('rar', '🧹 سحب كل رتب عضو', P.ManageRoles).addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true)),
    async execute(i) {
      const m = i.options.getMember('user');
      if (!m) return i.reply({ content: '❌ العضو مو موجود.', flags: EPH });
      if (i.guild.ownerId !== i.user.id && m.roles.highest.position >= i.member.roles.highest.position) return i.reply({ content: '❌ رتبته أعلى منك.', flags: EPH });
      const rm = m.roles.cache.filter((r) => r.id !== i.guild.id && !r.managed && r.position < i.guild.members.me.roles.highest.position);
      await m.roles.remove(rm); await i.reply({ content: `🧹 تم سحب **${rm.size}** رتبة من ${m}`, allowedMentions: NOPING });
    },
  },
  // ───── اجتماعي ─────
  {
    category: 'misc',
    data: pub('rep', '⭐ أعطِ عضو نقطة سمعة (مرة كل 24 ساعة)').addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true)),
    async execute(i) {
      const t = i.options.getUser('user');
      if (t.bot || t.id === i.user.id) return i.reply({ content: '❌ عضو غير صالح.', flags: EPH });
      const me = db.user(i.guildId, i.user.id); const left = me.lastRep + 864e5 - Date.now();
      if (left > 0) return i.reply({ content: `⏳ ترجع بعد **${msToText(left)}**`, flags: EPH });
      me.lastRep = Date.now(); const you = db.user(i.guildId, t.id); you.rep++; db.save();
      await i.reply({ content: `⭐ ${i.user} أعطى ${t} نقطة سمعة! (المجموع **${you.rep}**)`, allowedMentions: NOPING });
    },
  },
  {
    category: 'misc',
    data: pub('banner', '🏞️ بانر عضو').addUserOption((o) => o.setName('user').setDescription('العضو')),
    async execute(i) {
      const u = await (i.options.getUser('user') || i.user).fetch(true);
      const url = u.bannerURL({ size: 1024 });
      if (!url) return i.reply({ content: '❌ ما عنده بانر.', flags: EPH });
      await i.reply({ embeds: [new EmbedBuilder().setColor(COLORS.main).setTitle(u.username).setImage(url)] });
    },
  },
  // ───── أذكار ─────
  {
    category: 'misc',
    data: pub('zikr', '🕌 ذكر عشوائي (لو أنت في روم صوتي البوت يدخل ويقرأه بصوته 🔊)'),
    async execute(i) {
      const z = pick(ATHKAR); const vcCh = i.member?.voice?.channel;
      await i.deferReply();
      let note = '';
      if (vcCh) {
        const ok = await voice247.speak(i.guild, vcCh.id, z).catch((err) => { console.error('speak:', err.message); return false; });
        note = ok ? `\n\n🔊 يقرأ الذكر في ${vcCh}` : '\n\n🔇 ما قدرت أقرأه بالصوت (البوت مشغول بصوت ثاني أو ما عندي صلاحية دخول الروم).';
      }
      await i.editReply({ embeds: [new EmbedBuilder().setColor(COLORS.green).setDescription(`# 🕌 ذكر\n${z}${note}`)] });
    },
  },
  {
    category: 'admin',
    data: adm('athkar', '🕌 أذكار تلقائية كل فترة في روم', P.ManageGuild)
      .addSubcommand((s) => s.setName('setup').setDescription('⚙️ تشغيل الأذكار في روم')
        .addChannelOption((o) => o.setName('channel').setDescription('الروم').setRequired(true).addChannelTypes(ChannelType.GuildText))
        .addIntegerOption((o) => o.setName('minutes').setDescription('كل كم دقيقة (الافتراضي 30)').setMinValue(5).setMaxValue(1440)))
      .addSubcommand((s) => s.setName('off').setDescription('⛔ إيقاف الأذكار (الكتابية)'))
      .addSubcommand((s) => s.setName('voice').setDescription('🔊 البوت يدخل الروم الصوتي ويقرأ الأذكار بصوته كل فترة')
        .addChannelOption((o) => o.setName('channel').setDescription('الروم الصوتي').setRequired(true).addChannelTypes(ChannelType.GuildVoice, ChannelType.GuildStageVoice))
        .addIntegerOption((o) => o.setName('minutes').setDescription('كل كم دقيقة (الافتراضي 30)').setMinValue(5).setMaxValue(1440)))
      .addSubcommand((s) => s.setName('voice-off').setDescription('🔇 إيقاف قراءة الأذكار بالصوت')),
    async execute(i) {
      const a = db.guild(i.guildId).athkar; const sub = i.options.getSubcommand();
      if (sub === 'off') { a.channel = null; db.save(); return i.reply({ content: '⛔ تم إيقاف الأذكار الكتابية.', flags: EPH }); }
      if (sub === 'voice-off') { a.vc = null; db.save(); return i.reply({ content: '🔇 تم إيقاف قراءة الأذكار بالصوت.', flags: EPH }); }
      if (sub === 'voice') {
        const ch = i.options.getChannel('channel');
        if (!ch.joinable) return i.reply({ content: `❌ ما أقدر أدخل ${ch} (تأكد من صلاحيات Connect و Speak للبوت).`, flags: EPH });
        a.vc = ch.id; a.vcMinutes = i.options.getInteger('minutes') || 30; db.save();
        await i.deferReply({ flags: EPH });
        const ok = await voice247.speak(i.guild, ch.id, pick(ATHKAR)).catch((err) => { console.error('speak:', err.message); return false; });
        return i.editReply(`✅ البوت بيدخل ${ch} ويقرأ ذكر كل **${a.vcMinutes}** دقيقة.\n${ok ? '🔊 جرّبت الحين وقرأ أول ذكر.' : '⚠️ ما قدرت أقرأ الحين (البوت مشغول بصوت ثاني أو فيه مشكلة اتصال) — بيشتغل في الدورة الجاية.'}`);
      }
      a.channel = i.options.getChannel('channel').id; a.minutes = i.options.getInteger('minutes') || 30; db.save();
      await i.reply({ content: `✅ الأذكار كل **${a.minutes}** دقيقة في <#${a.channel}>`, flags: EPH });
    },
  },
];

function init(client) {
  // AFK
  client.on(Events.MessageCreate, async (m) => {
    if (m.author.bot || !m.guild) return;
    const me = db.user(m.guild.id, m.author.id);
    if (me.afk) {
      const was = Date.now() - me.afk.since; me.afk = null; db.save();
      m.reply({ content: `👋 أهلاً بعودتك ${m.author}! كنت غايب **${msToText(was)}**`, allowedMentions: { repliedUser: false, parse: [] } })
        .then((r) => setTimeout(() => r.delete().catch(() => {}), 8000)).catch(() => {});
    }
    const lines = [];
    for (const [id, user] of m.mentions.users) {
      if (user.bot || id === m.author.id) continue;
      const u = db.user(m.guild.id, id);
      if (u.afk) lines.push(`💤 **${user.username}** غايب (${u.afk.reason}) — منذ <t:${Math.floor(u.afk.since / 1000)}:R>`);
    }
    if (lines.length) m.reply({ content: lines.join('\n'), allowedMentions: { repliedUser: false, parse: [] } }).catch(() => {});
  });

  // أذكار تلقائية (نص + قراءة صوتية)
  const last = new Map(); const lastVoice = new Map(); const start = Date.now();
  setInterval(async () => {
    for (const [gid, g] of Object.entries(db.data.guilds)) {
      const a = g.athkar; if (!a) continue;
      if (a.channel && Date.now() - (last.get(gid) || start) >= (a.minutes || 30) * 60000) {
        last.set(gid, Date.now());
        const ch = await client.channels.fetch(a.channel).catch(() => null);
        ch?.send({ embeds: [new EmbedBuilder().setColor(COLORS.green).setDescription(`# 🕌 ذكر\n${pick(ATHKAR)}`)] }).catch(() => {});
      }
      if (a.vc && Date.now() - (lastVoice.get(gid) || start) >= (a.vcMinutes || 30) * 60000) {
        lastVoice.set(gid, Date.now());
        const guild = client.guilds.cache.get(gid); if (!guild) continue;
        voice247.speak(guild, a.vc, pick(ATHKAR)).catch((err) => console.error('athkar voice:', err.message));
      }
    }
  }, 60000).unref();
}

module.exports = { commands, init };

return module.exports;
})();
const help = (() => {
const module = { exports: {} };
// /help تلقائي: يقرأ كل أوامر البوت مع الشرح تحت كل أمر
const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, MessageFlags } = require('discord.js');
const { COLORS } = require('../utils');

const EPH = MessageFlags.Ephemeral;
const CATS = {
  bank: ['🏦', 'البنك'], games: ['🎮', 'الألعاب'], general: ['📊', 'المستويات'], voice: ['🔊', 'الصوت'], music: ['🎵', 'الموسيقى والقرآن'],
  admin: ['🛡️', 'الإدارة'], misc: ['📋', 'عامة'],
};
const catOf = (c) => (CATS[c.category] ? c.category : 'misc');

function lines(client, cat) {
  const out = [];
  for (const c of client.commands.values()) {
    if (catOf(c) !== cat) continue;
    const j = c.data.toJSON();
    const subs = (j.options || []).filter((o) => o.type === 1 || o.type === 2);
    out.push(`**/${j.name}** — ${j.description}`);
    for (const s of subs) out.push(`  ↳ \`${s.name}\` — ${s.description}`);
  }
  return out;
}

function pages(client, cat) {
  const [emoji, name] = CATS[cat]; const ls = lines(client, cat); const embeds = []; let cur = [];
  const flush = () => { embeds.push(new EmbedBuilder().setColor(COLORS.main).setDescription(`# ${emoji} ${name}\n${cur.join('\n')}`)); cur = []; };
  for (const l of ls) { if (cur.join('\n').length + l.length > 3600) flush(); cur.push(l); }
  if (cur.length || !embeds.length) flush();
  return embeds.slice(0, 10);
}

const menu = (sel) => new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('help:cat').setPlaceholder('اختر القسم...')
  .addOptions(Object.entries(CATS).map(([value, [emoji, label]]) => ({ label, value, emoji, default: value === sel }))));

const commands = [{
  category: 'misc',
  data: new SlashCommandBuilder().setName('help').setDescription('📖 قائمة كل أوامر البوت مع شرح كل أمر').setDMPermission(false),
  async execute(i, client) {
    await i.reply({ flags: EPH, embeds: [new EmbedBuilder().setColor(COLORS.main).setDescription(`# 📖 أوامر البوت\nعدد الأوامر: **${client.commands.size}**\nاختر القسم من القائمة لعرض الأوامر مع شرح كل واحد.\n\n💡 وفيه اختصارات كتابية للإدارة: \`ban\` \`b\` \`kick\` \`k\` وغيرها — شوفها بـ \`/alias list\``)], components: [menu()] });
  },
}];

async function handler(i, client) {
  const cat = i.values[0];
  await i.update({ embeds: pages(client, cat), components: [menu(cat)] });
}

module.exports = { commands, components: { help: handler } };

return module.exports;
})();
const voice247 = (() => {
const module = { exports: {} };
// البوت في الفويس 24/7 (AFK) + موسيقى/أغاني + قرآن (إذاعات بث مباشر)
const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits, ChannelType, MessageFlags, Events } = require('discord.js');
const {
  joinVoiceChannel, createAudioPlayer, createAudioResource, AudioPlayerStatus, VoiceConnectionStatus, entersState, NoSubscriberBehavior, getVoiceConnection,
} = require('@discordjs/voice');
const db = require('../db');
const { COLORS } = require('../utils');

let play = null; try { play = require('play-dl'); } catch { /* اختياري: يوتيوب */ }
const { Readable } = require('stream');

// ───── 🔊 قراءة نص بصوت عربي (Google Translate TTS — بدون مكتبات إضافية) ─────
const TTS_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const ttsClean = (t) => t.replace(/ﷺ/g, ' صلى الله عليه وسلم ').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, ' ').replace(/[#*_`>|~]/g, ' ').replace(/\s+/g, ' ').trim();
function ttsChunks(text, max = 180) { // حد جوجل ~200 حرف للطلب الواحد
  const out = []; let cur = '';
  for (const w of text.split(' ')) {
    if (cur && `${cur} ${w}`.length > max) { out.push(cur); cur = w; } else cur = cur ? `${cur} ${w}` : w;
  }
  if (cur) out.push(cur);
  return out;
}
async function ttsResource(text) {
  const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=ar&q=${encodeURIComponent(text)}`;
  const res = await fetch(url, { headers: { 'User-Agent': TTS_UA, Referer: 'https://translate.google.com/' }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
  return createAudioResource(Readable.from([Buffer.from(await res.arrayBuffer())]));
}

const EPH = MessageFlags.Ephemeral;
const P = PermissionFlagsBits;
const VC_TYPES = [ChannelType.GuildVoice, ChannelType.GuildStageVoice];

// ⚠️ روابط الإذاعات — عدّلها/أضف عليها متى ما تبي (أي رابط بث mp3 مباشر يشتغل)
const RECITERS = {
  afasy: ['مشاري العفاسي', 'https://backup.qurango.net/radio/mishary_alafasi'],
  meaqli: ['ماهر المعيقلي', 'https://backup.qurango.net/radio/maher_al_meaqli'],
  basit: ['عبدالباسط عبدالصمد (مجوّد)', 'https://backup.qurango.net/radio/abdulbasit_abdulsamad_mojawwad'],
  cairo: ['إذاعة القرآن الكريم - القاهرة', 'https://stream.radiojar.com/8s5u5tpdtwzuv'],
};

const states = new Map(); // gid -> { player, queue: [], current }
function state(gid) {
  let s = states.get(gid);
  if (!s) {
    const player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Play } });
    s = { player, queue: [], current: null, guild: null };
    player.on(AudioPlayerStatus.Idle, () => onIdle(gid));
    player.on('error', (e) => { console.error('audio error:', e.message); setTimeout(() => onIdle(gid), 2000); });
    states.set(gid, s);
  }
  return s;
}

async function makeResource(item) {
  if (item.tts) return ttsResource(item.tts);
  if (item.yt && play) { const s = await play.stream(item.url); return createAudioResource(s.stream, { inputType: s.type }); }
  return createAudioResource(item.url);
}

async function playItem(gid, item) {
  const s = state(gid); s.current = item; clearTimeout(s.leaveTimer);
  try { s.player.play(await makeResource(item)); } catch (e) { console.error('play fail:', e.message); s.current = null; onIdle(gid); }
}

function onIdle(gid) {
  const s = state(gid); const vc = db.guild(gid).vc;
  if (s.queue.length) return playItem(gid, s.queue.shift());
  // الإذاعات المستمرة: لو انقطع البث نعيد تشغيله
  if ((vc.mode === 'quran' || vc.mode === 'radio') && vc.url && getVoiceConnection(gid)) {
    setTimeout(() => { if (state(gid).player.state.status === AudioPlayerStatus.Idle) playItem(gid, { url: vc.url, title: vc.name }); }, 3000);
  } else { s.current = null; afterIdle(gid); }
}

function connect(guild, channelId) {
  const s = state(guild.id); s.guild = guild;
  const old = getVoiceConnection(guild.id);
  if (old && old.joinConfig.channelId === channelId) return old;
  old?.destroy();
  const conn = joinVoiceChannel({ channelId, guildId: guild.id, adapterCreator: guild.voiceAdapterCreator, selfDeaf: true });
  conn.subscribe(s.player);
  conn.on(VoiceConnectionStatus.Disconnected, async () => {
    try {
      await Promise.race([entersState(conn, VoiceConnectionStatus.Signalling, 5000), entersState(conn, VoiceConnectionStatus.Connecting, 5000)]);
    } catch {
      conn.destroy();
      const want = db.guild(guild.id).vc.channel; // 24/7: نرجع نتصل
      if (want) setTimeout(() => connect(guild, want), 5000);
    }
  });
  return conn;
}

// بعد ما يخلص الصوت: لو الروم مثبّت (24/7) نرجع له، وإلا نطلع بعد فترة
function afterIdle(gid) {
  const s = state(gid); const vc = db.guild(gid).vc; const conn = getVoiceConnection(gid);
  if (vc.channel) { if (conn && s.guild && conn.joinConfig.channelId !== vc.channel) connect(s.guild, vc.channel); s.autoLeave = false; return; }
  const delay = s.autoLeave ? 3000 : 60000; s.autoLeave = false;
  clearTimeout(s.leaveTimer);
  s.leaveTimer = setTimeout(() => {
    const cur = db.guild(gid).vc;
    if (!cur.channel && !cur.mode && !s.queue.length && s.player.state.status === AudioPlayerStatus.Idle) getVoiceConnection(gid)?.destroy();
  }, delay);
}

// 🔊 يدخل الروم ويقرأ النص بصوته (يرجع false لو مشغول بصوت ثاني)
async function speak(guild, channelId, text) {
  const gid = guild.id; const s = state(gid); const vc = db.guild(gid).vc;
  if (vc.mode || s.current || s.queue.length || s.player.state.status !== AudioPlayerStatus.Idle) return false;
  const ch = guild.channels.cache.get(channelId);
  if (ch && ch.joinable === false) return false;
  const chunks = ttsChunks(ttsClean(text)); if (!chunks.length) return false;
  clearTimeout(s.leaveTimer);
  const conn = connect(guild, channelId);
  s.autoLeave = !vc.channel;
  try { await entersState(conn, VoiceConnectionStatus.Ready, 15000); } catch { if (!vc.channel) conn.destroy(); return false; }
  s.queue = chunks.slice(1).map((c) => ({ tts: c, title: 'ذكر' }));
  await playItem(gid, { tts: chunks[0], title: 'ذكر' });
  return true;
}

function leave(gid) {
  const vc = db.guild(gid).vc; vc.channel = null; vc.mode = null; vc.url = null; vc.name = null; db.save();
  const s = state(gid); clearTimeout(s.leaveTimer); s.queue = []; s.current = null; s.player.stop(true);
  getVoiceConnection(gid)?.destroy();
}

const userVoice = (i) => i.member.voice?.channel;
const ok = (t) => ({ embeds: [new EmbedBuilder().setColor(COLORS.green).setDescription(t)] });

async function resolve(q) {
  if (/^https?:\/\//i.test(q) && !/youtu\.?be/i.test(q)) return { url: q, title: q.slice(0, 80) };
  if (!play) throw new Error('يوتيوب يحتاج حزمة play-dl (npm i play-dl). الروابط المباشرة (mp3/بث) تشتغل بدونها.');
  if (/^https?:\/\//i.test(q)) { const info = await play.video_basic_info(q); return { url: q, title: info.video_details.title, yt: true }; }
  const r = await play.search(q, { limit: 1 });
  if (!r[0]) throw new Error('ما لقيت نتيجة.');
  return { url: r[0].url, title: r[0].title, yt: true };
}

const commands = [
  {
    category: 'music',
    data: new SlashCommandBuilder().setName('vc').setDescription('🎧 خلّي البوت يدخل فويس ويبقى فيه 24/7 (AFK)').setDefaultMemberPermissions(P.ManageChannels).setDMPermission(false)
      .addSubcommand((s) => s.setName('join').setDescription('📥 دخول البوت إلى روم صوتي وتثبيته (يرجع لو طلع أو انعاد تشغيله)')
        .addChannelOption((o) => o.setName('channel').setDescription('الروم الصوتي (روم عضويتك الحالي افتراضياً)').addChannelTypes(...VC_TYPES)))
      .addSubcommand((s) => s.setName('leave').setDescription('📤 خروج البوت من الفويس وإلغاء التثبيت'))
      .addSubcommand((s) => s.setName('status').setDescription('ℹ️ حالة البوت في الفويس')),
    async execute(i) {
      const sub = i.options.getSubcommand(); const vc = db.guild(i.guildId).vc;
      if (sub === 'join') {
        const ch = i.options.getChannel('channel') || userVoice(i);
        if (!ch) return i.reply({ content: '❌ حدد روم صوتي أو ادخل واحد.', flags: EPH });
        vc.channel = ch.id; db.save(); connect(i.guild, ch.id);
        return i.reply(ok(`🎧 دخلت ${ch} وبقعد فيه 24/7`));
      }
      if (sub === 'leave') { leave(i.guildId); return i.reply(ok('📤 طلعت من الفويس.')); }
      const conn = getVoiceConnection(i.guildId);
      return i.reply({ flags: EPH, content: conn ? `🎧 متصل في <#${conn.joinConfig.channelId}>${vc.mode ? ` • يشغّل: **${vc.name}**` : ''}` : '🔌 غير متصل.' });
    },
  },
  {
    category: 'music',
    data: new SlashCommandBuilder().setName('music').setDescription('🎵 تشغيل أغاني في الفويس (رابط مباشر أو يوتيوب)').setDMPermission(false)
      .addSubcommand((s) => s.setName('play').setDescription('▶️ تشغيل أغنية (رابط mp3/بث مباشر، أو رابط/اسم يوتيوب)')
        .addStringOption((o) => o.setName('query').setDescription('الرابط أو اسم الأغنية').setRequired(true)))
      .addSubcommand((s) => s.setName('radio').setDescription('📻 تشغيل إذاعة/بث مباشر بشكل مستمر (24/7)')
        .addStringOption((o) => o.setName('url').setDescription('رابط البث المباشر').setRequired(true)))
      .addSubcommand((s) => s.setName('skip').setDescription('⏭️ تخطي الأغنية'))
      .addSubcommand((s) => s.setName('pause').setDescription('⏸️ إيقاف مؤقت'))
      .addSubcommand((s) => s.setName('resume').setDescription('▶️ متابعة'))
      .addSubcommand((s) => s.setName('stop').setDescription('⏹️ إيقاف ومسح الطابور'))
      .addSubcommand((s) => s.setName('queue').setDescription('📜 عرض الطابور')),
    async execute(i) {
      const sub = i.options.getSubcommand(); const s = state(i.guildId); const vc = db.guild(i.guildId).vc;
      if (['radio'].includes(sub) && !i.memberPermissions.has(P.ManageChannels)) return i.reply({ content: '❌ الإذاعة المستمرة للإدارة.', flags: EPH });
      if (sub === 'play' || sub === 'radio') {
        const ch = userVoice(i) || (getVoiceConnection(i.guildId) && i.guild.channels.cache.get(getVoiceConnection(i.guildId).joinConfig.channelId));
        if (!ch) return i.reply({ content: '❌ ادخل روم صوتي أول.', flags: EPH });
        await i.deferReply();
        try {
          const q = i.options.getString(sub === 'play' ? 'query' : 'url').trim();
          const item = sub === 'radio' ? { url: q, title: 'إذاعة' } : await resolve(q);
          connect(i.guild, ch.id);
          if (sub === 'radio') { Object.assign(vc, { channel: ch.id, mode: 'radio', url: item.url, name: item.title }); db.save(); s.queue = []; await playItem(i.guildId, item); return i.editReply(ok(`📻 بدأ البث في ${ch}`)); }
          if (vc.mode) { vc.mode = null; vc.url = null; vc.name = null; db.save(); s.queue = []; s.current = null; s.player.stop(true); }
          if (s.current && s.player.state.status !== AudioPlayerStatus.Idle) { s.queue.push(item); return i.editReply(ok(`➕ أُضيفت للطابور: **${item.title}**`)); }
          await playItem(i.guildId, item); return i.editReply(ok(`🎵 يشغّل الآن: **${item.title}**`));
        } catch (e) { return i.editReply({ content: `❌ ${e.message}` }); }
      }
      if (sub === 'skip') { s.player.stop(); return i.reply(ok('⏭️ تم التخطي.')); }
      if (sub === 'pause') { s.player.pause(); return i.reply(ok('⏸️ إيقاف مؤقت.')); }
      if (sub === 'resume') { s.player.unpause(); return i.reply(ok('▶️ تمت المتابعة.')); }
      if (sub === 'stop') {
        if (vc.mode) { vc.mode = null; vc.url = null; db.save(); }
        s.queue = []; s.player.stop(true); return i.reply(ok('⏹️ تم الإيقاف.'));
      }
      return i.reply({ flags: EPH, content: s.current ? `🎵 الآن: **${s.current.title}**\n${s.queue.map((x, n) => `${n + 1}. ${x.title}`).join('\n') || '(الطابور فاضي)'}`.slice(0, 1900) : 'ما فيه شي يشتغل.' });
    },
  },
  {
    category: 'music',
    data: new SlashCommandBuilder().setName('quran').setDescription('📖 تشغيل القرآن الكريم 24/7 في الفويس').setDefaultMemberPermissions(P.ManageChannels).setDMPermission(false)
      .addSubcommand((s) => s.setName('play').setDescription('▶️ تشغيل إذاعة قرآن مستمرة')
        .addStringOption((o) => o.setName('reciter').setDescription('القارئ / الإذاعة').setRequired(true)
          .addChoices(...Object.entries(RECITERS).map(([value, [name]]) => ({ name, value }))))
        .addChannelOption((o) => o.setName('channel').setDescription('الروم الصوتي (روم عضويتك افتراضياً)').addChannelTypes(...VC_TYPES)))
      .addSubcommand((s) => s.setName('stop').setDescription('⏹️ إيقاف القرآن (البوت يبقى في الروم لو مثبّت)')),
    async execute(i) {
      const vc = db.guild(i.guildId).vc; const s = state(i.guildId);
      if (i.options.getSubcommand() === 'stop') { vc.mode = null; vc.url = null; db.save(); s.player.stop(true); return i.reply(ok('⏹️ تم إيقاف القرآن.')); }
      const ch = i.options.getChannel('channel') || userVoice(i) || (vc.channel && i.guild.channels.cache.get(vc.channel));
      if (!ch) return i.reply({ content: '❌ حدد روم صوتي أو ادخل واحد.', flags: EPH });
      const [name, url] = RECITERS[i.options.getString('reciter')];
      Object.assign(vc, { channel: ch.id, mode: 'quran', url, name }); db.save();
      connect(i.guild, ch.id); s.queue = []; await playItem(i.guildId, { url, title: name });
      await i.reply(ok(`📖 بدأ تشغيل **${name}** في ${ch}\nيشتغل 24/7 ويرجع تلقائياً بعد أي إعادة تشغيل.`));
    },
  },
];

function init(client) {
  client.once(Events.ClientReady, async () => {
    for (const [gid, g] of Object.entries(db.data.guilds)) {
      if (!g.vc?.channel) continue;
      const guild = await client.guilds.fetch(gid).catch(() => null); if (!guild) continue;
      connect(guild, g.vc.channel);
      if (g.vc.url) playItem(gid, { url: g.vc.url, title: g.vc.name });
    }
  });
}

module.exports = { commands, init, speak };

return module.exports;
})();
const mafia = (() => {
const module = { exports: {} };
// 🔪 لعبة المافيا: لوبي بالأزرار • مافيا / طبيب / محقق / مواطن • ليل (قوائم سرية) ونهار (تصويت علني)
const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, PermissionFlagsBits, MessageFlags,
} = require('discord.js');
const { COLORS, uid, pick } = require('../utils');

const EPH = MessageFlags.Ephemeral;
const NOPING = { parse: [] };

// ⚙️ إعدادات اللعبة — عدّلها متى ما تبي
const MIN_PLAYERS = 4;
const MAX_PLAYERS = 20;
const LOBBY_MS = 10 * 60000; // مدة انتظار اللاعبين
const NIGHT_MS = 60000; // مدة الليل
const DAY_MS = 120000; // مدة النقاش والتصويت

const ROLES = {
  mafia: { emoji: '🔪', name: 'مافيا', desc: 'كل ليلة تتفقون مع باقي المافيا على ضحية. هدفكم تصيرون عددكم مثل أو أكثر من باقي اللاعبين.' },
  doctor: { emoji: '💉', name: 'طبيب', desc: 'كل ليلة تحمي لاعب من القتل (تقدر تحمي نفسك، بس ما تحمي نفس الشخص ليلتين ورا بعض).' },
  detective: { emoji: '🕵️', name: 'محقق', desc: 'كل ليلة تفحص لاعب وتعرف هل هو مافيا أو لا.' },
  citizen: { emoji: '👤', name: 'مواطن', desc: 'ما عندك قدرة ليلية. ناقش وصوّت في النهار عشان تكتشف المافيا.' },
};

const games = new Map(); // gameId -> game
const byGuild = new Map(); // guildId -> gameId

const e = (c = COLORS.purple) => new EmbedBuilder().setColor(c);
const btn = (id, label, emoji, style) => new ButtonBuilder().setCustomId(id).setLabel(label).setEmoji(emoji).setStyle(style);
const shuffle = (a) => { for (let n = a.length - 1; n > 0; n--) { const k = Math.floor(Math.random() * (n + 1)); [a[n], a[k]] = [a[k], a[n]]; } return a; };
const alive = (g) => [...g.players.values()].filter((p) => p.alive);
const tag = (p) => `<@${p.id}>`;
const isMafia = (p) => p.role === 'mafia';
const roleLine = (p) => `${ROLES[p.role].emoji} **${ROLES[p.role].name}**`;
const opts = (list) => list.map((p, n) => ({ label: `${n + 1}. ${p.name}`.slice(0, 100), value: p.id }));
const isHost = (i, g) => i.user.id === g.hostId || i.memberPermissions?.has(PermissionFlagsBits.ManageGuild);

function finish(g) {
  clearTimeout(g.timer); g.token++; g.phase = 'end';
  games.delete(g.id); if (byGuild.get(g.gid) === g.id) byGuild.delete(g.gid);
}

async function say(client, g, payload) {
  const ch = await client.channels.fetch(g.channelId).catch(() => null);
  if (!ch) { finish(g); return null; }
  return ch.send({ allowedMentions: NOPING, ...payload }).catch(() => null);
}

function winner(g) {
  const a = alive(g); const m = a.filter(isMafia).length;
  if (!m) return 'town';
  if (m >= a.length - m) return 'mafia';
  return null;
}

async function endGame(client, g, win, text) {
  const lines = [...g.players.values()].map((p) => `${p.alive ? '🟢' : '💀'} ${tag(p)} — ${roleLine(p)}`).join('\n');
  g.dayMsg?.edit({ components: [] }).catch(() => {});
  finish(g);
  const title = win === 'town' ? '# 🏆 فاز أهل المدينة!\nتم القضاء على كل المافيا 🎉' : '# 🔪 فازت المافيا!\nسيطروا على المدينة 😈';
  await say(client, g, { embeds: [e(win === 'town' ? COLORS.green : COLORS.red).setDescription(`${title}\n\n${text ? `${text}\n\n` : ''}### 🎭 كل الأدوار\n${lines}`)] });
}

function assignRoles(g) {
  const ids = shuffle([...g.players.keys()]); const n = ids.length; let k = 0;
  const mafias = Math.max(1, Math.floor(n / 3));
  for (let x = 0; x < mafias; x++) g.players.get(ids[k++]).role = 'mafia';
  g.players.get(ids[k++]).role = 'doctor';
  if (n >= 5) g.players.get(ids[k++]).role = 'detective';
  while (k < n) g.players.get(ids[k++]).role = 'citizen';
}

// ───── اللوبي ─────
function lobbyEmbed(g) {
  const list = [...g.players.values()].map((p, n) => `${n + 1}. ${tag(p)}`).join('\n') || '—';
  return e().setDescription([
    '# 🔪 لعبة المافيا',
    `المضيف: <@${g.hostId}>`,
    '',
    `👥 **اللاعبين (${g.players.size}/${MAX_PLAYERS})**`,
    list,
    '',
    `> يحتاج **${MIN_PLAYERS}** لاعبين على الأقل • الأدوار: 🔪 مافيا • 💉 طبيب • 🕵️ محقق • 👤 مواطنين`,
  ].join('\n'));
}
const lobbyRow = (g) => new ActionRowBuilder().addComponents(
  btn(`mf:join:${g.id}`, 'انضمام', '➕', ButtonStyle.Success),
  btn(`mf:leave:${g.id}`, 'مغادرة', '➖', ButtonStyle.Secondary),
  btn(`mf:go:${g.id}`, 'ابدأ اللعبة', '▶️', ButtonStyle.Primary),
  btn(`mf:cancel:${g.id}`, 'إلغاء', '✖️', ButtonStyle.Danger),
);

// ───── الليل ─────
async function startNight(client, g) {
  g.phase = 'night'; g.round++; g.night = { votes: new Map(), save: null, acted: new Set() };
  const token = ++g.token;
  g.timer = setTimeout(() => resolveNight(client, g, token), NIGHT_MS);
  await say(client, g, {
    embeds: [e(COLORS.blue).setDescription(`# 🌙 الليل — الجولة ${g.round}\nالمدينة نامت... 😴\n\n🔪 المافيا • 💉 الطبيب • 🕵️ المحقق: اضغط الزر وتحرّك بسرية.\n👤 المواطنين: انتظروا الصباح.\n\n⏳ **${NIGHT_MS / 1000}** ثانية`)],
    components: [new ActionRowBuilder().addComponents(btn(`mf:act:${g.id}`, 'نفّذ دورك', '🌙', ButtonStyle.Primary), btn(`mf:role:${g.id}`, 'دوري', '🎭', ButtonStyle.Secondary))],
  });
}

const nightActors = (g) => alive(g).filter((p) => p.role !== 'citizen');
const nightDone = (g) => nightActors(g).every((p) => g.night.acted.has(p.id));

async function resolveNight(client, g, token) {
  if (g.phase !== 'night' || g.token !== token) return;
  clearTimeout(g.timer); g.token++;
  const tally = new Map();
  for (const t of g.night.votes.values()) tally.set(t, (tally.get(t) || 0) + 1);
  let target = null;
  if (tally.size) { const max = Math.max(...tally.values()); target = pick([...tally].filter(([, c]) => c === max).map(([t]) => t)); }
  g.lastSaved = g.night.save;
  let text;
  if (!target) text = '🌅 طلع الصباح وما صار شي... المافيا ما قرروا على أحد.';
  else if (target === g.night.save) text = '🌅 المافيا هاجموا أحدهم لكن 💉 **الطبيب أنقذه** في آخر لحظة! ما مات أحد.';
  else {
    const v = g.players.get(target); v.alive = false;
    text = `🌅 طلع الصباح ولقوا ${tag(v)} مقتول 💀\nكان ${roleLine(v)}`;
  }
  const w = winner(g);
  if (w) return endGame(client, g, w, text);
  return startDay(client, g, text);
}

// ───── النهار ─────
const dayEmbed = (g) => e(COLORS.gold).setDescription([
  `# ☀️ النهار — الجولة ${g.round}`,
  g.dayIntro,
  '',
  `👥 **الأحياء (${alive(g).length}):** ${alive(g).map(tag).join(' ')}`,
  '',
  '🗣️ ناقشوا واكشفوا المافيا ثم صوّتوا من القائمة (تقدر تغيّر صوتك).',
  `🗳️ صوّت **${g.votes.size}/${alive(g).length}** • ⏳ ${DAY_MS / 1000} ثانية`,
].join('\n'));
const voteRow = (g) => new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`mf:vt:${g.id}`).setPlaceholder('🗳️ اختر من تعدمه...')
  .addOptions([...opts(alive(g)), { label: '⏭️ تخطي (ما أحد يُعدم)', value: 'skip' }]));

async function startDay(client, g, intro) {
  g.phase = 'day'; g.votes = new Map(); g.dayIntro = intro;
  const token = ++g.token;
  g.timer = setTimeout(() => resolveDay(client, g, token), DAY_MS);
  g.dayMsg = await say(client, g, { embeds: [dayEmbed(g)], components: [voteRow(g)] });
}

async function resolveDay(client, g, token) {
  if (g.phase !== 'day' || g.token !== token) return;
  clearTimeout(g.timer); g.token++;
  g.dayMsg?.edit({ components: [] }).catch(() => {});
  const tally = new Map();
  for (const t of g.votes.values()) tally.set(t, (tally.get(t) || 0) + 1);
  const sorted = [...tally].sort((a, b) => b[1] - a[1]);
  const summary = sorted.length ? sorted.map(([t, c]) => `${t === 'skip' ? '⏭️ تخطي' : `<@${t}>`}: **${c}**`).join(' • ') : 'ما أحد صوّت.';
  const top = sorted[0]; const unique = top && (!sorted[1] || sorted[1][1] < top[1]);
  let text;
  if (top && unique && top[0] !== 'skip') {
    const v = g.players.get(top[0]); v.alive = false;
    text = `⚖️ قررت المدينة إعدام ${tag(v)}!\nكان ${roleLine(v)}`;
  } else text = '⚖️ تعادل أو تخطي — ما أُعدم أحد.';

  g.idle = !g.votes.size && !g.night.acted.size ? (g.idle || 0) + 1 : 0;
  const w = winner(g);
  if (w) return endGame(client, g, w, `${summary}\n${text}`);
  if (g.idle >= 2) { finish(g); return say(client, g, { embeds: [e(COLORS.gold).setDescription('# 💤 انتهت اللعبة\nما كان فيه نشاط لجولتين، تم إنهاء اللعبة.')] }); }
  await say(client, g, { embeds: [e(COLORS.red).setDescription(`# ⚖️ نتيجة التصويت\n${summary}\n\n${text}`)] });
  return startNight(client, g);
}

// ───── الأمر ─────
const command = {
  category: 'games',
  data: new SlashCommandBuilder().setName('mafia').setDescription('🔪 لعبة المافيا الجماعية').setDMPermission(false)
    .addSubcommand((s) => s.setName('start').setDescription('▶️ فتح لوبي لعبة مافيا جديدة'))
    .addSubcommand((s) => s.setName('stop').setDescription('⏹️ إنهاء اللعبة الحالية (المضيف أو الإدارة)'))
    .addSubcommand((s) => s.setName('rules').setDescription('📖 شرح اللعبة والأدوار')),
  async execute(i, client) {
    const sub = i.options.getSubcommand();
    if (sub === 'rules') {
      return i.reply({ flags: EPH, embeds: [e().setDescription([
        '# 📖 شرح المافيا',
        `يحتاج **${MIN_PLAYERS}** لاعبين على الأقل. كل جولة: 🌙 ليل ثم ☀️ نهار.`,
        '',
        ...Object.values(ROLES).map((r) => `${r.emoji} **${r.name}**: ${r.desc}`),
        '',
        '🌙 **الليل:** المافيا يختارون ضحية، الطبيب يحمي، المحقق يفحص (كلها بقوائم سرية).',
        '☀️ **النهار:** يُعلن من مات، تناقشون وتصوّتون على من يُعدم.',
        '🏆 **الفوز:** أهل المدينة لو انتهت المافيا — والمافيا لو صار عددهم مثل أو أكثر من الباقي.',
        '',
        '💡 الأفضل تلعبون وانتم في روم صوتي عشان النقاش.',
      ].join('\n'))] });
    }
    if (sub === 'stop') {
      const g = games.get(byGuild.get(i.guildId));
      if (!g) return i.reply({ content: '❌ ما فيه لعبة شغالة.', flags: EPH });
      if (!isHost(i, g) && !i.memberPermissions.has(PermissionFlagsBits.ManageMessages)) return i.reply({ content: '❌ المضيف أو الإدارة فقط.', flags: EPH });
      g.dayMsg?.edit({ components: [] }).catch(() => {});
      finish(g);
      return i.reply({ embeds: [e(COLORS.red).setDescription('⏹️ تم إنهاء لعبة المافيا.')] });
    }
    const old = games.get(byGuild.get(i.guildId));
    if (old) return i.reply({ content: `❌ فيه لعبة مافيا شغالة بالفعل في <#${old.channelId}>.`, flags: EPH });
    const g = { id: uid(), gid: i.guildId, channelId: i.channelId, hostId: i.user.id, players: new Map(), phase: 'lobby', round: 0, token: 0, timer: null, idle: 0, lastSaved: null };
    g.players.set(i.user.id, { id: i.user.id, name: i.member?.displayName || i.user.username, role: null, alive: true });
    games.set(g.id, g); byGuild.set(i.guildId, g.id);
    await i.reply({ embeds: [lobbyEmbed(g)], components: [lobbyRow(g)] });
    g.timer = setTimeout(() => {
      if (g.phase !== 'lobby') return;
      finish(g); say(client, g, { embeds: [e(COLORS.gold).setDescription('⌛ انتهى وقت التجميع، تم إلغاء لعبة المافيا.')] });
    }, LOBBY_MS);
  },
};

// ───── الأزرار والقوائم ─────
async function handler(i, client, [action, id]) {
  const g = games.get(id);
  if (!g) return i.reply({ content: '⌛ هذه اللعبة انتهت.', flags: EPH }).catch(() => {});
  const me = g.players.get(i.user.id);

  // لوبي
  if (action === 'join' || action === 'leave' || action === 'go' || action === 'cancel') {
    if (g.phase !== 'lobby') return i.reply({ content: '❌ اللعبة بدأت.', flags: EPH });
    if (action === 'join') {
      if (me) return i.reply({ content: '✅ أنت منضم بالفعل.', flags: EPH });
      if (g.players.size >= MAX_PLAYERS) return i.reply({ content: '❌ اللعبة ممتلئة.', flags: EPH });
      g.players.set(i.user.id, { id: i.user.id, name: i.member?.displayName || i.user.username, role: null, alive: true });
      return i.update({ embeds: [lobbyEmbed(g)], components: [lobbyRow(g)] });
    }
    if (action === 'leave') {
      if (!me) return i.reply({ content: '❌ أنت مو منضم.', flags: EPH });
      g.players.delete(i.user.id);
      return i.update({ embeds: [lobbyEmbed(g)], components: [lobbyRow(g)] });
    }
    if (!isHost(i, g)) return i.reply({ content: '❌ المضيف فقط.', flags: EPH });
    if (action === 'cancel') { finish(g); return i.update({ embeds: [e(COLORS.red).setDescription('✖️ تم إلغاء اللعبة.')], components: [] }); }
    if (g.players.size < MIN_PLAYERS) return i.reply({ content: `❌ نحتاج **${MIN_PLAYERS}** لاعبين على الأقل (الحالي ${g.players.size}).`, flags: EPH });
    clearTimeout(g.timer); g.phase = 'starting';
    assignRoles(g);
    const counts = {}; for (const p of g.players.values()) counts[p.role] = (counts[p.role] || 0) + 1;
    const dist = Object.entries(counts).map(([r, c]) => `${ROLES[r].emoji} ${ROLES[r].name} ×${c}`).join(' • ');
    await i.update({ embeds: [e(COLORS.green).setDescription(`# 🔪 بدأت اللعبة!\n👥 **${g.players.size}** لاعب\n${[...g.players.values()].map(tag).join(' ')}\n\n🎭 ${dist}`)], components: [] });
    await say(client, g, { embeds: [e().setDescription('# 🎭 تم توزيع الأدوار\nاضغط الزر لتعرف دورك (يظهر لك أنت بس).')], components: [new ActionRowBuilder().addComponents(btn(`mf:role:${g.id}`, 'اعرف دورك', '🎭', ButtonStyle.Primary))] });
    return startNight(client, g);
  }

  if (!me) return i.reply({ content: '❌ أنت مو من لاعبين هذي اللعبة.', flags: EPH });

  // عرض الدور
  if (action === 'role') {
    if (!me.role) return i.reply({ content: '⏳ الأدوار ما وُزّعت بعد.', flags: EPH });
    let txt = `# ${ROLES[me.role].emoji} دورك: **${ROLES[me.role].name}**\n${ROLES[me.role].desc}`;
    if (isMafia(me)) { const mates = [...g.players.values()].filter((p) => isMafia(p) && p.id !== me.id); txt += `\n\n🔪 فريقك: ${mates.length ? mates.map((p) => `${tag(p)}${p.alive ? '' : ' 💀'}`).join(' ') : 'أنت لحالك'}`; }
    if (!me.alive) txt += '\n\n💀 أنت ميت — تفرّج بس وما تتكلم.';
    return i.reply({ embeds: [e(COLORS.purple).setDescription(txt)], flags: EPH, allowedMentions: NOPING });
  }

  // فتح قائمة حركة الليل
  if (action === 'act') {
    if (g.phase !== 'night') return i.reply({ content: '⌛ مو وقت الليل.', flags: EPH });
    if (!me.alive) return i.reply({ content: '💀 أنت ميت.', flags: EPH });
    if (me.role === 'citizen') return i.reply({ content: '😴 أنت مواطن — ما عندك حركة بالليل. نام وانتظر الصباح.', flags: EPH });
    if (g.night.acted.has(me.id)) return i.reply({ content: '✅ نفّذت دورك هذي الليلة.', flags: EPH });
    let list; let kind; let ph; let title;
    if (me.role === 'mafia') { list = alive(g).filter((p) => !isMafia(p)); kind = 'mk'; ph = '🔪 اختر ضحيتك...'; title = '🔪 من تبي تقتل الليلة؟'; }
    else if (me.role === 'doctor') { list = alive(g).filter((p) => p.id !== g.lastSaved); if (!list.length) list = alive(g); kind = 'sv'; ph = '💉 اختر من تحميه...'; title = '💉 من تبي تحمي الليلة؟'; }
    else { list = alive(g).filter((p) => p.id !== me.id); kind = 'ck'; ph = '🕵️ اختر من تفحصه...'; title = '🕵️ من تبي تفحص الليلة؟'; }
    return i.reply({
      flags: EPH,
      embeds: [e(COLORS.blue).setDescription(`# ${title}`)],
      components: [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`mf:${kind}:${g.id}`).setPlaceholder(ph).addOptions(opts(list)))],
    });
  }

  // تنفيذ حركة الليل (القوائم السرية)
  if (action === 'mk' || action === 'sv' || action === 'ck') {
    const need = { mk: 'mafia', sv: 'doctor', ck: 'detective' }[action];
    if (g.phase !== 'night') return i.update({ content: '⌛ انتهى الليل.', embeds: [], components: [] });
    if (!me.alive || me.role !== need) return i.update({ content: '❌ ما تقدر.', embeds: [], components: [] });
    if (g.night.acted.has(me.id)) return i.update({ content: '✅ نفّذت دورك بالفعل.', embeds: [], components: [] });
    const t = g.players.get(i.values[0]);
    if (!t || !t.alive) return i.update({ content: '❌ هدف غير صالح.', embeds: [], components: [] });
    g.night.acted.add(me.id);
    let msg;
    if (action === 'mk') { g.night.votes.set(me.id, t.id); msg = `🔪 اخترت ${tag(t)} كضحية.`; }
    else if (action === 'sv') { g.night.save = t.id; msg = `💉 قررت تحمي ${tag(t)}.`; }
    else msg = `🕵️ نتيجة الفحص: ${tag(t)} ${isMafia(t) ? '**مافيا** 🔪' : '**مو مافيا** ✅'}`;
    await i.update({ content: msg, embeds: [], components: [], allowedMentions: NOPING });
    if (nightDone(g)) resolveNight(client, g, g.token);
    return undefined;
  }

  // التصويت النهاري
  if (action === 'vt') {
    if (g.phase !== 'day') return i.reply({ content: '⌛ التصويت انتهى.', flags: EPH });
    if (!me.alive) return i.reply({ content: '💀 الأموات ما يصوّتون.', flags: EPH });
    const v = i.values[0];
    if (v === me.id) return i.reply({ content: '❌ ما تقدر تصوّت على نفسك.', flags: EPH });
    const t = g.players.get(v);
    if (v !== 'skip' && (!t || !t.alive)) return i.reply({ content: '❌ هدف غير صالح.', flags: EPH });
    g.votes.set(me.id, v);
    await i.reply({ content: v === 'skip' ? '✅ صوّتّ على **التخطي**.' : `✅ صوّتّ على ${tag(t)}.`, flags: EPH, allowedMentions: NOPING });
    g.dayMsg?.edit({ embeds: [dayEmbed(g)] }).catch(() => {});
    if (g.votes.size >= alive(g).length) resolveDay(client, g, g.token);
    return undefined;
  }
  return undefined;
}

module.exports = { commands: [command], components: { mf: handler } };

return module.exports;
})();
const all = [shortcuts, fun, community, utility, help, voice247, mafia];
module.exports = {
  withStyle,
  commands: all.flatMap((m) => m.commands || []),
  components: Object.assign({}, ...all.map((m) => m.components || {})),
  init(client) { for (const m of all) if (m.init) m.init(client); },
};
