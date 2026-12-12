const { EmbedBuilder } = require('discord.js');

const COLORS = { main: 0x5865f2, red: 0xe63946, green: 0x2ecc71, gold: 0xf1c40f, blue: 0x3498db, purple: 0x9b59b6, dark: 0x2b2d31 };
const CUR = '🪙';

const fmt = (n) => Number(n).toLocaleString('en-US');
const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const uid = () => Math.random().toString(36).slice(2, 8);
const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// يحول "1h30m" أو "10د" أو "2d" إلى ميلي ثانية
function parseDuration(str) {
  const units = {
    s: 1e3, sec: 1e3, 'ث': 1e3, 'ثانية': 1e3,
    m: 6e4, min: 6e4, 'د': 6e4, 'دقيقة': 6e4,
    h: 36e5, hr: 36e5, 'س': 36e5, 'ساعة': 36e5,
    d: 864e5, 'ي': 864e5, 'يوم': 864e5,
    w: 6048e5, 'اسبوع': 6048e5, 'أسبوع': 6048e5,
  };
  let total = 0;
  let found = false;
  for (const m of String(str).toLowerCase().matchAll(/(\d+)\s*([a-zA-Z؀-ۿ]+)/g)) {
    const u = units[m[2]];
    if (!u) return null;
    total += Number(m[1]) * u;
    found = true;
  }
  return found ? total : null;
}

function msToText(ms) {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const parts = [];
  if (h) parts.push(`${h} ساعة`);
  if (m) parts.push(`${m} دقيقة`);
  if (!h && sec) parts.push(`${sec} ثانية`);
  return parts.join(' و ') || 'لحظات';
}

const parseColor = (s, def = COLORS.main) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(s || '').trim());
  return m ? parseInt(m[1], 16) : def;
};
const isUrl = (s) => /^https?:\/\/\S+$/i.test(String(s || '').trim());

const bar = (p, len = 12) => {
  const f = Math.round(Math.max(0, Math.min(1, p)) * len);
  return '▰'.repeat(f) + '▱'.repeat(len - f);
};

// يكمّل القيم الناقصة داخل كائن من القيم الافتراضية
function fill(target, defaults) {
  for (const [k, v] of Object.entries(defaults)) {
    if (target[k] === undefined) {
      target[k] = typeof v === 'object' && v !== null ? JSON.parse(JSON.stringify(v)) : v;
    } else if (v && typeof v === 'object' && !Array.isArray(v) && typeof target[k] === 'object' && target[k] !== null) {
      fill(target[k], v);
    }
  }
  return target;
}

const embed = (color = COLORS.main) => new EmbedBuilder().setColor(color);

module.exports = { COLORS, CUR, fmt, rand, pick, sleep, uid, shuffle, parseDuration, msToText, parseColor, isUrl, bar, fill, embed };
