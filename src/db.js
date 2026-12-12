const fs = require('fs');
const path = require('path');
const { fill } = require('./utils');

const FILE = path.join(__dirname, '..', 'data', 'db.json');
fs.mkdirSync(path.dirname(FILE), { recursive: true });

let data = { guilds: {}, users: {}, giveaways: {}, tickets: {}, tempvoice: {}, applications: {} };
try {
  if (fs.existsSync(FILE)) data = Object.assign(data, JSON.parse(fs.readFileSync(FILE, 'utf8')));
} catch (e) {
  console.error('⚠️ فشل قراءة قاعدة البيانات:', e);
}

let timer = null;
function flush() {
  try {
    fs.writeFileSync(FILE + '.tmp', JSON.stringify(data));
    fs.renameSync(FILE + '.tmp', FILE);
  } catch (e) {
    console.error('⚠️ فشل حفظ قاعدة البيانات:', e);
  }
}
function save() {
  clearTimeout(timer);
  timer = setTimeout(flush, 800);
}
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { flush(); process.exit(0); });

const GUILD_DEFAULT = {
  channels: { bank: null, games: null, general: null, levelup: null, logs: null },
  welcome: {
    enabled: false, channel: null, title: null, intro: null, outro: null, image: null, color: null,
    links: { rules: null, news: null, giveaway: null, chat: null, hydra: null, roblox: null, support: null },
  },
  autorole: { member: null, bot: null },
  levels: { enabled: true, rewards: {} },
  protection: {
    enabled: true, antiLink: false, antiInvite: true, antiSpam: true, antiMention: true, badWords: false,
    words: [], whitelistRoles: [], logChannel: null, minAccountAgeDays: 0, spamLimit: 5, mentionLimit: 5,
  },
  tickets: { supportCategory: null, ordersCategory: null, staffRole: null, logChannel: null, counter: 0, mentionRoles: [] },
  tempvoice: { lobby: null, category: null },
  warns: {},
  aliases: { ban: [], kick: [], timeout: [], unban: [], warn: [] },
  rules: { title: null, text: null, image: null, color: null },
  apply: { channel: null, role: null, open: true, image: null },
  style: { gif: null },
  vc: { channel: null, mode: null, url: null, name: null },
  athkar: { channel: null, minutes: 30, vc: null, vcMinutes: 30 },
};
const USER_DEFAULT = { bal: 0, bank: 0, xp: 0, level: 0, lastDaily: 0, lastWork: 0, lastRob: 0, lastMsg: 0, msgs: 0, lastWeekly: 0, lastCrime: 0, lastFish: 0, lastInvest: 0, lastRep: 0, rep: 0, afk: null };

const guild = (id) => fill((data.guilds[id] ??= {}), GUILD_DEFAULT);
const user = (gid, uid) => fill((data.users[`${gid}:${uid}`] ??= {}), USER_DEFAULT);
const usersOf = (gid) =>
  Object.entries(data.users)
    .filter(([k]) => k.startsWith(gid + ':'))
    .map(([k, v]) => ({ id: k.split(':')[1], ...fill(v, USER_DEFAULT) }));

module.exports = { data, save, flush, guild, user, usersOf };
