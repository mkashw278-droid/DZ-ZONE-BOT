const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags,
} = require('discord.js');
const db = require('../db');
const { COLORS, CUR, fmt, rand, pick, sleep, uid, shuffle } = require('../utils');

const EPH = MessageFlags.Ephemeral;
const G = (name, desc) => new SlashCommandBuilder().setName(name).setDescription(desc).setDMPermission(false);
const betOpt = (req = true) => (o) => o.setName('bet').setDescription('مبلغ الرهان').setRequired(req).setMinValue(req ? 10 : 0);
const e = (color = COLORS.purple) => new EmbedBuilder().setColor(color);

// حالات الألعاب الجارية
const games = new Map();
setInterval(() => { const now = Date.now(); for (const [k, v] of games) if (v.exp < now) games.delete(k); }, 60000).unref();
const newGame = (state) => { const id = uid(); games.set(id, { ...state, exp: Date.now() + 10 * 60000 }); return id; };

const enough = (i, bet) => {
  const u = db.user(i.guildId, i.user.id);
  if (u.bal < bet) { i.reply({ content: `❌ رصيدك **${fmt(u.bal)}** ${CUR} فقط — لا يكفي للرهان.`, flags: EPH }); return null; }
  return u;
};
const settle = (gid, winner, loser, bet) => {
  const l = db.user(gid, loser); const w = db.user(gid, winner);
  const amt = Math.min(bet, l.bal);
  l.bal -= amt; w.bal += amt; db.save();
  return amt;
};

// ═════════════ 🪙 عملة ═════════════
const coinflip = {
  category: 'games',
  data: G('coinflip', '🪙 اقلب العملة وراهن')
    .addStringOption((o) => o.setName('side').setDescription('اختر وجه العملة').setRequired(true).addChoices({ name: '🦅 وجه', value: 'heads' }, { name: '📜 كتابة', value: 'tails' }))
    .addIntegerOption(betOpt()),
  async execute(i) {
    const bet = i.options.getInteger('bet');
    const u = enough(i, bet); if (!u) return;
    const side = i.options.getString('side');
    const res = Math.random() < 0.5 ? 'heads' : 'tails';
    const win = res === side;
    u.bal += win ? bet : -bet; db.save();
    const name = { heads: '🦅 وجه', tails: '📜 كتابة' };
    await i.reply({ embeds: [e(win ? COLORS.green : COLORS.red).setDescription(`# 🪙 العملة\nالنتيجة: **${name[res]}**\n${win ? `🎉 ربحت **${fmt(bet)}** ${CUR}` : `💀 خسرت **${fmt(bet)}** ${CUR}`}\n👛 رصيدك: **${fmt(u.bal)}**`)] });
  },
};

// ═════════════ 🎰 سلوتس ═════════════
const slots = {
  category: 'games',
  data: G('slots', '🎰 ماكينة الحظ').addIntegerOption(betOpt()),
  async execute(i) {
    const bet = i.options.getInteger('bet');
    const u = enough(i, bet); if (!u) return;
    u.bal -= bet; db.save();
    const syms = ['🍒', '🍋', '🍇', '🔔', '💎', '7️⃣'];
    const r = [pick(syms), pick(syms), pick(syms)];
    await i.reply({ embeds: [e().setDescription('# 🎰 السلوتس\n╔═══════════╗\n║ 🔄 | 🔄 | 🔄 ║\n╚═══════════╝')] });
    await sleep(1300);
    let payout = 0; let txt = '💀 خسرت';
    if (r[0] === r[1] && r[1] === r[2]) {
      const mult = r[0] === '7️⃣' ? 15 : r[0] === '💎' ? 10 : 5;
      payout = bet * mult; txt = `🎉 **جاكبوت x${mult}!**`;
    } else if (r[0] === r[1] || r[1] === r[2] || r[0] === r[2]) {
      payout = Math.floor(bet * 1.5); txt = '✨ اثنين متشابهين x1.5';
    }
    u.bal += payout; db.save();
    await i.editReply({ embeds: [e(payout > bet ? COLORS.green : COLORS.red).setDescription(`# 🎰 السلوتس\n╔═══════════╗\n║ ${r.join(' | ')} ║\n╚═══════════╝\n${txt}\n${payout ? `💰 استلمت **${fmt(payout)}** ${CUR}` : `💸 خسرت **${fmt(bet)}** ${CUR}`}\n👛 رصيدك: **${fmt(u.bal)}**`)] });
  },
};

// ═════════════ 🎲 نرد ═════════════
const dice = {
  category: 'games',
  data: G('dice', '🎲 نرد ضد البوت').addIntegerOption(betOpt()),
  async execute(i) {
    const bet = i.options.getInteger('bet');
    const u = enough(i, bet); if (!u) return;
    const me = rand(1, 6) + rand(1, 6); const bot = rand(1, 6) + rand(1, 6);
    let txt; let color;
    if (me > bot) { u.bal += bet; txt = `🎉 ربحت **${fmt(bet)}** ${CUR}`; color = COLORS.green; }
    else if (me < bot) { u.bal -= bet; txt = `💀 خسرت **${fmt(bet)}** ${CUR}`; color = COLORS.red; }
    else { txt = '🤝 تعادل — رجعت فلوسك'; color = COLORS.gold; }
    db.save();
    await i.reply({ embeds: [e(color).setDescription(`# 🎲 النرد\n🧑 أنت: **${me}**\n🤖 البوت: **${bot}**\n${txt}\n👛 رصيدك: **${fmt(u.bal)}**`)] });
  },
};

// ═════════════ ✂️ حجر ورقة مقص ═════════════
const RPS = { rock: { e: '🪨', n: 'حجر', beats: 'scissors' }, paper: { e: '📄', n: 'ورقة', beats: 'rock' }, scissors: { e: '✂️', n: 'مقص', beats: 'paper' } };
const rpsRow = (id) => new ActionRowBuilder().addComponents(
  Object.entries(RPS).map(([k, v]) => new ButtonBuilder().setCustomId(`g:rps:${id}:${k}`).setLabel(v.n).setEmoji(v.e).setStyle(ButtonStyle.Primary)),
);
const rps = {
  category: 'games',
  data: G('rps', '✂️ حجر ورقة مقص (ضد البوت أو عضو)')
    .addUserOption((o) => o.setName('opponent').setDescription('الخصم (اتركه فاضي للعب ضد البوت)'))
    .addIntegerOption(betOpt(false)),
  async execute(i) {
    const opp = i.options.getUser('opponent');
    const bet = i.options.getInteger('bet') || 0;
    if (opp && (opp.bot || opp.id === i.user.id)) return i.reply({ content: '❌ خصم غير صالح.', flags: EPH });
    if (bet) {
      if (!enough(i, bet)) return;
      if (opp && db.user(i.guildId, opp.id).bal < bet) return i.reply({ content: '❌ رصيد الخصم لا يكفي لهذا الرهان.', flags: EPH });
    }
    const id = newGame({ kind: 'rps', gid: i.guildId, p1: i.user.id, p2: opp?.id || null, bet, choices: {} });
    await i.reply({
      content: opp ? `${i.user} 🆚 ${opp}` : undefined,
      embeds: [e().setDescription(`# ✂️ حجر ورقة مقص\n${opp ? `${i.user} 🆚 ${opp}` : `${i.user} 🆚 🤖`}${bet ? `\n💰 الرهان: **${fmt(bet)}** ${CUR}` : ''}\n👇 اختر بسرعة`)],
      components: [rpsRow(id)],
    });
  },
};
async function rpsClick(i, g, id, choice) {
  const players = [g.p1, g.p2].filter(Boolean);
  if (!players.includes(i.user.id)) return i.reply({ content: '❌ هذه ليست لعبتك.', flags: EPH });
  if (g.choices[i.user.id]) return i.reply({ content: '✅ اخترت بالفعل.', flags: EPH });
  g.choices[i.user.id] = choice;
  if (!g.p2) g.choices.bot = pick(Object.keys(RPS));
  const a = g.choices[g.p1]; const b = g.p2 ? g.choices[g.p2] : g.choices.bot;
  if (!a || !b) return i.reply({ content: `✅ اخترت ${RPS[choice].e}، بانتظار الخصم...`, flags: EPH });
  let txt; let color = COLORS.gold;
  const nameB = g.p2 ? `<@${g.p2}>` : '🤖 البوت';
  if (a === b) txt = '🤝 تعادل!';
  else {
    const p1Win = RPS[a].beats === b;
    const winner = p1Win ? g.p1 : g.p2;
    color = COLORS.green;
    if (g.bet) {
      if (g.p2) { const amt = settle(g.gid, winner, p1Win ? g.p2 : g.p1, g.bet); txt = `🏆 الفائز <@${winner}> وربح **${fmt(amt)}** ${CUR}`; }
      else { const u = db.user(g.gid, g.p1); u.bal += p1Win ? g.bet : -g.bet; db.save(); txt = p1Win ? `🏆 فزت وربحت **${fmt(g.bet)}** ${CUR}` : `💀 خسرت **${fmt(g.bet)}** ${CUR}`; if (!p1Win) color = COLORS.red; }
    } else {
      txt = winner ? `🏆 الفائز <@${winner}>` : p1Win ? `🏆 فزت!` : '💀 فاز البوت!';
      if (!p1Win && !g.p2) color = COLORS.red;
    }
  }
  games.delete(id);
  await i.update({ embeds: [e(color).setDescription(`# ✂️ النتيجة\n<@${g.p1}>: ${RPS[a].e} **${RPS[a].n}**\n${nameB}: ${RPS[b].e} **${RPS[b].n}**\n\n${txt}`)], components: [], content: null });
}

// ═════════════ ❌⭕ إكس أو ═════════════
const WINS = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const tttRows = (id, board, over = false) => [0, 1, 2].map((r) => new ActionRowBuilder().addComponents(
  [0, 1, 2].map((c) => {
    const idx = r * 3 + c; const v = board[idx];
    return new ButtonBuilder().setCustomId(`g:ttt:${id}:${idx}`).setLabel(v === 0 ? '❌' : v === 1 ? '⭕' : '⬜')
      .setStyle(v === 0 ? ButtonStyle.Danger : v === 1 ? ButtonStyle.Primary : ButtonStyle.Secondary).setDisabled(over || v !== null);
  }),
));
const ttt = {
  category: 'games',
  data: G('tictactoe', '❌⭕ إكس أو ضد عضو').addUserOption((o) => o.setName('opponent').setDescription('الخصم').setRequired(true)),
  async execute(i) {
    const opp = i.options.getUser('opponent');
    if (opp.bot || opp.id === i.user.id) return i.reply({ content: '❌ خصم غير صالح.', flags: EPH });
    const board = Array(9).fill(null);
    const id = newGame({ kind: 'ttt', p: [i.user.id, opp.id], board, turn: 0 });
    await i.reply({ content: `❌ ${i.user} 🆚 ⭕ ${opp}\n🎯 الدور على: ${i.user}`, components: tttRows(id, board) });
  },
};
async function tttClick(i, g, id, idx) {
  if (!g.p.includes(i.user.id)) return i.reply({ content: '❌ هذه ليست لعبتك.', flags: EPH });
  if (g.p[g.turn] !== i.user.id) return i.reply({ content: '⏳ مو دورك!', flags: EPH });
  if (g.board[idx] !== null) return i.deferUpdate();
  g.board[idx] = g.turn;
  const won = WINS.some((w) => w.every((k) => g.board[k] === g.turn));
  const full = g.board.every((x) => x !== null);
  if (won || full) {
    games.delete(id);
    return i.update({ content: won ? `🏆 الفائز <@${i.user.id}> ${g.turn === 0 ? '❌' : '⭕'}` : '🤝 تعادل!', components: tttRows(id, g.board, true) });
  }
  g.turn = 1 - g.turn;
  await i.update({ content: `❌ <@${g.p[0]}> 🆚 ⭕ <@${g.p[1]}>\n🎯 الدور على: <@${g.p[g.turn]}>`, components: tttRows(id, g.board) });
}

// ═════════════ ❓ أسئلة ═════════════
const QUESTIONS = [
  ['ما عاصمة مصر؟', ['القاهرة', 'الإسكندرية', 'الجيزة', 'أسوان'], 0],
  ['كم عدد أيام الأسبوع؟', ['5', '6', '7', '8'], 2],
  ['ما أكبر كوكب في المجموعة الشمسية؟', ['زحل', 'المشتري', 'الأرض', 'المريخ'], 1],
  ['ما أسرع حيوان بري؟', ['الفهد', 'الأسد', 'الحصان', 'النمر'], 0],
  ['كم ناتج 12 × 12؟', ['124', '144', '134', '154'], 1],
  ['ما عاصمة السعودية؟', ['جدة', 'الدمام', 'الرياض', 'مكة'], 2],
  ['ما أكبر محيط في العالم؟', ['الأطلسي', 'الهندي', 'المتجمد', 'الهادئ'], 3],
  ['كم عدد ألوان قوس قزح؟', ['5', '6', '7', '8'], 2],
  ['ما عاصمة الجزائر؟', ['وهران', 'الجزائر', 'قسنطينة', 'عنابة'], 1],
  ['أي معدن يكون سائلاً في درجة حرارة الغرفة؟', ['الحديد', 'الزئبق', 'النحاس', 'الذهب'], 1],
  ['كم عدد قارات العالم؟', ['5', '6', '7', '8'], 2],
  ['في Blox Fruits ما اسم عملة اللعبة الأساسية؟', ['Robux', 'Beli', 'Gold', 'Coins'], 1],
  ['أي فاكهة في Blox Fruits تعطي قدرة النار؟', ['Light', 'Flame', 'Ice', 'Sand'], 1],
  ['ما أكبر حيوان في العالم؟', ['الفيل', 'الحوت الأزرق', 'الزرافة', 'القرش'], 1],
  ['كم عدد حروف اللغة العربية؟', ['26', '28', '30', '32'], 1],
];
const trivia = {
  category: 'games',
  data: G('trivia', '❓ سؤال سريع — أول واحد يجاوب صح يفوز'),
  async execute(i) {
    const [q, opts, correct] = pick(QUESTIONS);
    const id = newGame({ kind: 'trv', gid: i.guildId, correct, wrong: new Set(), done: false });
    const prize = rand(150, 300);
    const g = games.get(id); g.prize = prize;
    const row = new ActionRowBuilder().addComponents(opts.map((o, n) => new ButtonBuilder().setCustomId(`g:trv:${id}:${n}`).setLabel(o).setStyle(ButtonStyle.Secondary)));
    await i.reply({ embeds: [e().setDescription(`# ❓ سؤال سريع\n## ${q}\n💰 الجائزة: **${prize}** ${CUR} • ⏰ 20 ثانية`)], components: [row] });
    setTimeout(async () => {
      if (g.done) return; g.done = true;
      await i.editReply({ embeds: [e(COLORS.red).setDescription(`# ⌛ انتهى الوقت\nالإجابة الصحيحة: **${opts[correct]}**`)], components: [] }).catch(() => {});
    }, 20000);
  },
};
async function trvClick(i, g, id, n) {
  if (g.done) return i.update({ components: [] }).catch(() => {});
  if (g.wrong.has(i.user.id)) return i.reply({ content: '❌ جاوبت غلط قبل، انتظر الجولة الجاية.', flags: EPH });
  if (Number(n) !== g.correct) { g.wrong.add(i.user.id); return i.reply({ content: '❌ إجابة خاطئة!', flags: EPH }); }
  g.done = true; games.delete(id);
  db.user(g.gid, i.user.id).bal += g.prize; db.save();
  await i.update({ embeds: [e(COLORS.green).setDescription(`# 🏆 إجابة صحيحة!\n${i.user} فاز بـ **${g.prize}** ${CUR}`)], components: [] });
}

// ═════════════ 🔢 خمّن الرقم ═════════════
const guess = {
  category: 'games',
  data: G('guess', '🔢 خمّن الرقم من 1 إلى 100 (6 محاولات)'),
  async execute(i) {
    const num = rand(1, 100); let tries = 6;
    await i.reply({ embeds: [e().setDescription(`# 🔢 خمّن الرقم\n${i.user} اكتب رقم بين **1** و **100** في الشات\nلديك **${tries}** محاولات ⏰ 30 ثانية لكل محاولة`)] });
    while (tries > 0) {
      const col = await i.channel.awaitMessages({ filter: (m) => m.author.id === i.user.id && /^\d{1,3}$/.test(m.content.trim()), max: 1, time: 30000 });
      const m = col.first();
      if (!m) return i.followUp(`⌛ انتهى الوقت! الرقم كان **${num}**`);
      const n = Number(m.content.trim()); tries--;
      if (n === num) {
        const prize = 100 + tries * 60; db.user(i.guildId, i.user.id).bal += prize; db.save();
        return m.reply(`🎉 صح! الرقم **${num}** — ربحت **${prize}** ${CUR}`);
      }
      if (tries === 0) return m.reply(`💀 خلصت المحاولات! الرقم كان **${num}**`);
      await m.reply(`${n < num ? '⬆️ أعلى' : '⬇️ أقل'} — باقي **${tries}** محاولات`);
    }
  },
};

// ═════════════ ⌨️ كتابة سريعة ═════════════
const WORDS = ['dzzone', 'blox fruits', 'الصبر مفتاح الفرج', 'سيرفر دي زد زون', 'ديسكورد بوت', 'منجا فروت', 'بسم الله نبدأ اللعب', 'discord community', 'رحلة ممتعة معنا'];
const typing = {
  category: 'games',
  data: G('typing', '⌨️ سباق الكتابة — أول واحد يكتب الجملة يفوز'),
  async execute(i) {
    const w = pick(WORDS); const prize = rand(100, 250);
    await i.reply({ embeds: [e().setDescription(`# ⌨️ سباق الكتابة\nاكتب بالضبط:\n\`\`\`${w}\`\`\`\n💰 الجائزة: **${prize}** ${CUR} • ⏰ 25 ثانية`)] });
    const col = await i.channel.awaitMessages({ filter: (m) => !m.author.bot && m.content.trim().toLowerCase() === w.toLowerCase(), max: 1, time: 25000 });
    const m = col.first();
    if (!m) return i.followUp('⌛ ما أحد كتبها في الوقت!');
    db.user(i.guildId, m.author.id).bal += prize; db.save();
    await m.reply(`🏆 ${m.author} الأسرع! ربح **${prize}** ${CUR}`);
  },
};

// ═════════════ ➕ رياضيات ═════════════
const math = {
  category: 'games',
  data: G('math', '➕ مسألة حسابية سريعة — أول واحد يحلها يفوز'),
  async execute(i) {
    const a = rand(5, 60); const b = rand(2, 30); const op = pick(['+', '-', '×']);
    const ans = op === '+' ? a + b : op === '-' ? a - b : a * b;
    const prize = rand(100, 250);
    await i.reply({ embeds: [e().setDescription(`# ➕ رياضيات\n## ${a} ${op} ${b} = ؟\n💰 الجائزة: **${prize}** ${CUR} • ⏰ 20 ثانية`)] });
    const col = await i.channel.awaitMessages({ filter: (m) => !m.author.bot && m.content.trim() === String(ans), max: 1, time: 20000 });
    const m = col.first();
    if (!m) return i.followUp(`⌛ انتهى الوقت! الجواب **${ans}**`);
    db.user(i.guildId, m.author.id).bal += prize; db.save();
    await m.reply(`🏆 ${m.author} حلها! ربح **${prize}** ${CUR}`);
  },
};

// ═════════════ 🃏 بلاك جاك ═════════════
const SUITS = ['♠️', '♥️', '♦️', '♣️']; const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const val = (h) => { let t = 0; let a = 0; for (const c of h) { if (c.r === 'A') { a++; t += 11; } else if ('JQK'.includes(c.r)) t += 10; else t += Number(c.r); } while (t > 21 && a) { t -= 10; a--; } return t; };
const show = (h) => h.map((c) => `\`${c.r}${c.s}\``).join(' ');
const bjRow = (id) => new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId(`g:bj:${id}:hit`).setLabel('سحب ورقة').setEmoji('🃏').setStyle(ButtonStyle.Primary),
  new ButtonBuilder().setCustomId(`g:bj:${id}:stand`).setLabel('ثبات').setEmoji('✋').setStyle(ButtonStyle.Success),
);
const bjEmbed = (g, reveal, note, color = COLORS.purple) => e(color).setDescription(
  `# 🃏 بلاك جاك\n💰 الرهان: **${fmt(g.bet)}** ${CUR}\n\n🧑 أنت (**${val(g.player)}**): ${show(g.player)}\n🤖 الموزع (**${reveal ? val(g.dealer) : '?'}**): ${reveal ? show(g.dealer) : `${show([g.dealer[0]])} \`??\``}${note ? `\n\n${note}` : ''}`,
);
function bjFinish(g, id, type) {
  games.delete(id);
  const u = db.user(g.gid, g.uid);
  let payout = 0; let note; let color = COLORS.red;
  const p = val(g.player); let d = val(g.dealer);
  if (type === 'bust') note = '💥 تجاوزت 21 — خسرت!';
  else {
    while (d < 17) { g.dealer.push(g.deck.pop()); d = val(g.dealer); }
    if (type === 'natural' && d !== 21) { payout = Math.floor(g.bet * 2.5); note = '🎉 بلاك جاك طبيعي!'; color = COLORS.green; }
    else if (d > 21 || p > d) { payout = g.bet * 2; note = '🏆 فزت!'; color = COLORS.green; }
    else if (p === d) { payout = g.bet; note = '🤝 تعادل — رجعت فلوسك'; color = COLORS.gold; }
    else note = '💀 فاز الموزع!';
  }
  u.bal += payout; db.save();
  return bjEmbed(g, true, `${note}\n${payout ? `💰 استلمت **${fmt(payout)}** ${CUR}` : `💸 خسرت **${fmt(g.bet)}** ${CUR}`}`, color);
}
const blackjack = {
  category: 'games',
  data: G('blackjack', '🃏 بلاك جاك ضد الموزع').addIntegerOption(betOpt()),
  async execute(i) {
    const bet = i.options.getInteger('bet');
    const u = enough(i, bet); if (!u) return;
    u.bal -= bet; db.save();
    const deck = shuffle(SUITS.flatMap((s) => RANKS.map((r) => ({ r, s }))));
    const g = { kind: 'bj', gid: i.guildId, uid: i.user.id, bet, deck, player: [deck.pop(), deck.pop()], dealer: [deck.pop(), deck.pop()] };
    const id = newGame(g);
    if (val(g.player) === 21) return i.reply({ embeds: [bjFinish(g, id, 'natural')] });
    await i.reply({ embeds: [bjEmbed(g, false)], components: [bjRow(id)] });
  },
};
async function bjClick(i, g, id, act) {
  if (i.user.id !== g.uid) return i.reply({ content: '❌ هذه ليست لعبتك.', flags: EPH });
  if (act === 'hit') {
    g.player.push(g.deck.pop());
    const v = val(g.player);
    if (v > 21) return i.update({ embeds: [bjFinish(g, id, 'bust')], components: [] });
    if (v === 21) return i.update({ embeds: [bjFinish(g, id, 'stand')], components: [] });
    return i.update({ embeds: [bjEmbed(g, false)], components: [bjRow(id)] });
  }
  await i.update({ embeds: [bjFinish(g, id, 'stand')], components: [] });
}

// ═════════════ موزّع الأزرار ═════════════
async function handler(i, client, [kind, id, arg]) {
  const g = games.get(id);
  if (!g) return i.update({ content: '⌛ انتهت هذه اللعبة.', components: [] }).catch(() => {});
  if (kind === 'rps') return rpsClick(i, g, id, arg);
  if (kind === 'ttt') return tttClick(i, g, id, Number(arg));
  if (kind === 'trv') return trvClick(i, g, id, arg);
  if (kind === 'bj') return bjClick(i, g, id, arg);
}

module.exports = { commands: [coinflip, slots, dice, rps, ttt, trivia, guess, typing, math, blackjack], components: { g: handler } };
