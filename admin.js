const {
  SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits, ChannelType, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  ModalBuilder, TextInputBuilder, TextInputStyle, MessageFlags,
} = require('discord.js');
const db = require('../db');
const { COLORS, parseColor, isUrl, fmt } = require('../utils');

const EPH = MessageFlags.Ephemeral;
const P = PermissionFlagsBits;
const adm = (name, desc, perm) => new SlashCommandBuilder().setName(name).setDescription(desc).setDefaultMemberPermissions(perm).setDMPermission(false);
const pub = (name, desc) => new SlashCommandBuilder().setName(name).setDescription(desc).setDMPermission(false);
const textCh = (o) => o.addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement);

const ti = (id, label, style, req = false, max = 1000, val) => {
  const t = new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setRequired(req).setMaxLength(max);
  if (val) t.setValue(val);
  return new ActionRowBuilder().addComponents(t);
};

async function modlog(guild, title, fields, color = COLORS.red) {
  const id = db.guild(guild.id).channels.logs;
  if (!id) return;
  const ch = await guild.channels.fetch(id).catch(() => null);
  if (ch?.isTextBased()) ch.send({ embeds: [new EmbedBuilder().setColor(color).setTitle(title).addFields(fields).setTimestamp()] }).catch(() => {});
}

const TYPE_LABEL = { bank: '🏦 البنك', games: '🎮 الألعاب', general: '📋 الأوامر العامة (رانك/صوت)', logs: '📜 سجل الإدارة' };
const TYPE_INTRO = {
  bank: '# 🏦 روم البنك\nأوامر هذه الروم:\n`/balance` `/daily` `/work` `/deposit` `/withdraw` `/transfer` `/rob` `/leaderboard`',
  games: '# 🎮 روم الألعاب\nأوامر هذه الروم:\n`/coinflip` `/slots` `/dice` `/rps` `/tictactoe` `/trivia` `/guess` `/typing` `/math` `/blackjack`\n🪙 الفلوس نفسها من البنك — لكن أوامر البنك في رومها الخاص.',
  general: '# 📋 روم الأوامر\nأوامر هذه الروم:\n`/rank` `/top-levels` `/voice`',
};

const commands = [
  {
    category: 'admin',
    data: adm('setchannel', '📍 تحديد الروم المسموح فيه استخدام أوامر (بنك / ألعاب / عامة)', P.ManageGuild)
      .addStringOption((o) => o.setName('type').setDescription('نوع الأوامر').setRequired(true)
        .addChoices(...Object.entries(TYPE_LABEL).map(([value, name]) => ({ name, value }))))
      .addChannelOption((o) => textCh(o.setName('channel').setDescription('الروم').setRequired(true))),
    async execute(i) {
      const type = i.options.getString('type'); const ch = i.options.getChannel('channel');
      db.guild(i.guildId).channels[type] = ch.id; db.save();
      if (TYPE_INTRO[type]) await ch.send({ embeds: [new EmbedBuilder().setColor(COLORS.main).setDescription(TYPE_INTRO[type])] }).catch(() => {});
      await i.reply({ content: `✅ ${TYPE_LABEL[type]} ➜ ${ch}${TYPE_INTRO[type] ? '\nتم إرسال رسالة تعريفية في الروم.' : ''}`, flags: EPH });
    },
  },
  {
    category: 'admin',
    data: adm('resetchannel', '♻️ إلغاء تقييد روم (يسمح بالأوامر في كل الرومات)', P.ManageGuild)
      .addStringOption((o) => o.setName('type').setDescription('نوع الأوامر').setRequired(true)
        .addChoices(...Object.entries(TYPE_LABEL).map(([value, name]) => ({ name, value })))),
    async execute(i) {
      db.guild(i.guildId).channels[i.options.getString('type')] = null; db.save();
      await i.reply({ content: '✅ تم إلغاء التقييد.', flags: EPH });
    },
  },
  // ───── إرسال رسائل ─────
  {
    category: 'admin',
    data: adm('say', '💬 إرسال رسالة عادية بالبوت (سطور متعددة وإيموجي)', P.ManageMessages)
      .addChannelOption((o) => textCh(o.setName('channel').setDescription('الروم (الحالي افتراضياً)'))),
    async execute(i) {
      const ch = i.options.getChannel('channel') || i.channel;
      await i.showModal(new ModalBuilder().setCustomId(`adm:say:${ch.id}`).setTitle('💬 إرسال رسالة').addComponents(ti('text', 'نص الرسالة', TextInputStyle.Paragraph, true, 2000)));
    },
  },
  {
    category: 'admin',
    data: adm('embed', '🖼️ إرسال إمبد مخصص (كتابة كبيرة + صور)', P.ManageMessages)
      .addChannelOption((o) => textCh(o.setName('channel').setDescription('الروم (الحالي افتراضياً)'))),
    async execute(i) {
      const ch = i.options.getChannel('channel') || i.channel;
      await i.showModal(new ModalBuilder().setCustomId(`adm:embed:${ch.id}`).setTitle('🖼️ إرسال إمبد').addComponents(
        ti('title', 'العنوان', TextInputStyle.Short, false, 256),
        ti('description', 'النص (يدعم # للكتابة الكبيرة)', TextInputStyle.Paragraph, true, 4000),
        ti('image', 'رابط صورة كبيرة (اختياري)', TextInputStyle.Short, false, 500),
        ti('thumbnail', 'رابط صورة صغيرة (اختياري)', TextInputStyle.Short, false, 500),
        ti('color', 'اللون HEX مثل #5865F2', TextInputStyle.Short, false, 7),
      ));
    },
  },
  // ───── مسح الشات ─────
  {
    category: 'admin',
    data: adm('clear', '🧹 مسح عدد من الرسائل', P.ManageMessages)
      .addIntegerOption((o) => o.setName('amount').setDescription('العدد (1-1000)').setRequired(true).setMinValue(1).setMaxValue(1000))
      .addUserOption((o) => o.setName('user').setDescription('مسح رسائل عضو معين فقط')),
    async execute(i) {
      await i.deferReply({ flags: EPH });
      const user = i.options.getUser('user'); let left = i.options.getInteger('amount'); let deleted = 0;
      if (user) {
        const msgs = (await i.channel.messages.fetch({ limit: 100 })).filter((m) => m.author.id === user.id).first(left);
        deleted = (await i.channel.bulkDelete(msgs, true)).size;
      } else {
        while (left > 0) {
          const n = Math.min(100, left);
          const res = await i.channel.bulkDelete(n, true).catch(() => null);
          if (!res || !res.size) break;
          deleted += res.size; left -= n;
          if (res.size < n) break;
        }
      }
      await i.editReply(`🧹 تم مسح **${deleted}** رسالة. (الرسائل الأقدم من 14 يوم لا تُمسح — استخدم /nuke)`);
    },
  },
  {
    category: 'admin',
    data: adm('nuke', '💥 مسح كل الشات (إعادة إنشاء الروم بنفس الإعدادات)', P.ManageChannels),
    async execute(i) {
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('adm:nukeyes').setLabel('نعم، امسح كل شيء').setEmoji('💥').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId('adm:nukeno').setLabel('إلغاء').setStyle(ButtonStyle.Secondary),
      );
      await i.reply({ content: '⚠️ سيتم **مسح كل الرسائل** في هذه الروم نهائياً. متأكد؟', components: [row], flags: EPH });
    },
  },
  // ───── إدارة ─────
  {
    category: 'admin',
    data: adm('lock', '🔒 قفل الروم', P.ManageChannels),
    async execute(i) { await i.channel.permissionOverwrites.edit(i.guild.roles.everyone, { SendMessages: false }); await i.reply('🔒 تم قفل الروم.'); },
  },
  {
    category: 'admin',
    data: adm('unlock', '🔓 فتح الروم', P.ManageChannels),
    async execute(i) { await i.channel.permissionOverwrites.edit(i.guild.roles.everyone, { SendMessages: null }); await i.reply('🔓 تم فتح الروم.'); },
  },
  {
    category: 'admin',
    data: adm('slowmode', '🐢 الوضع البطيء', P.ManageChannels).addIntegerOption((o) => o.setName('seconds').setDescription('الثواني (0 = إيقاف)').setRequired(true).setMinValue(0).setMaxValue(21600)),
    async execute(i) { const s = i.options.getInteger('seconds'); await i.channel.setRateLimitPerUser(s); await i.reply(`🐢 الوضع البطيء: **${s}** ثانية`); },
  },
  {
    category: 'admin',
    data: adm('ban', '🔨 حظر عضو', P.BanMembers)
      .addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true))
      .addStringOption((o) => o.setName('reason').setDescription('السبب')),
    async execute(i) {
      const u = i.options.getUser('user'); const reason = i.options.getString('reason') || 'بدون سبب';
      const m = await i.guild.members.fetch(u.id).catch(() => null);
      if (m && !m.bannable) return i.reply({ content: '❌ لا أستطيع حظره (رتبته أعلى أو مساوية لرتبتي).', flags: EPH });
      if (m && i.member.roles.highest.position <= m.roles.highest.position && i.guild.ownerId !== i.user.id) return i.reply({ content: '❌ رتبته أعلى منك.', flags: EPH });
      await i.guild.members.ban(u.id, { reason: `${i.user.tag}: ${reason}` });
      await i.reply(`🔨 تم حظر **${u.tag}** — ${reason}`);
      modlog(i.guild, '🔨 حظر', [{ name: 'العضو', value: `${u.tag}`, inline: true }, { name: 'بواسطة', value: `${i.user}`, inline: true }, { name: 'السبب', value: reason }]);
    },
  },
  {
    category: 'admin',
    data: adm('kick', '👢 طرد عضو', P.KickMembers)
      .addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true))
      .addStringOption((o) => o.setName('reason').setDescription('السبب')),
    async execute(i) {
      const m = i.options.getMember('user'); const reason = i.options.getString('reason') || 'بدون سبب';
      if (!m?.kickable) return i.reply({ content: '❌ لا أستطيع طرده.', flags: EPH });
      await m.kick(`${i.user.tag}: ${reason}`);
      await i.reply(`👢 تم طرد **${m.user.tag}** — ${reason}`);
      modlog(i.guild, '👢 طرد', [{ name: 'العضو', value: `${m.user.tag}`, inline: true }, { name: 'بواسطة', value: `${i.user}`, inline: true }, { name: 'السبب', value: reason }], COLORS.gold);
    },
  },
  {
    category: 'admin',
    data: adm('timeout', '⏳ كتم عضو مؤقتاً', P.ModerateMembers)
      .addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true))
      .addIntegerOption((o) => o.setName('minutes').setDescription('المدة بالدقائق').setRequired(true).setMinValue(1).setMaxValue(40320))
      .addStringOption((o) => o.setName('reason').setDescription('السبب')),
    async execute(i) {
      const m = i.options.getMember('user'); const min = i.options.getInteger('minutes'); const reason = i.options.getString('reason') || 'بدون سبب';
      if (!m?.moderatable) return i.reply({ content: '❌ لا أستطيع كتمه.', flags: EPH });
      await m.timeout(min * 60000, `${i.user.tag}: ${reason}`);
      await i.reply(`⏳ تم كتم **${m.user.tag}** لمدة **${min}** دقيقة — ${reason}`);
      modlog(i.guild, '⏳ كتم', [{ name: 'العضو', value: `${m.user.tag}`, inline: true }, { name: 'المدة', value: `${min} د`, inline: true }, { name: 'بواسطة', value: `${i.user}`, inline: true }, { name: 'السبب', value: reason }], COLORS.gold);
    },
  },
  {
    category: 'admin',
    data: adm('untimeout', '🔊 فك الكتم', P.ModerateMembers).addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true)),
    async execute(i) {
      const m = i.options.getMember('user');
      if (!m?.moderatable) return i.reply({ content: '❌ لا أستطيع.', flags: EPH });
      await m.timeout(null); await i.reply(`🔊 تم فك الكتم عن **${m.user.tag}**`);
    },
  },
  {
    category: 'admin',
    data: adm('warn', '⚠️ تحذير عضو', P.ModerateMembers)
      .addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true))
      .addStringOption((o) => o.setName('reason').setDescription('السبب').setRequired(true)),
    async execute(i) {
      const u = i.options.getUser('user'); const reason = i.options.getString('reason');
      const w = (db.guild(i.guildId).warns[u.id] ??= []); w.push({ by: i.user.id, reason, at: Date.now() }); db.save();
      await i.reply(`⚠️ تم تحذير ${u} (التحذير رقم **${w.length}**) — ${reason}`);
      u.send(`⚠️ تلقيت تحذيراً في **${i.guild.name}**: ${reason}`).catch(() => {});
      modlog(i.guild, '⚠️ تحذير', [{ name: 'العضو', value: `${u}`, inline: true }, { name: 'بواسطة', value: `${i.user}`, inline: true }, { name: 'السبب', value: reason }], COLORS.gold);
    },
  },
  {
    category: 'admin',
    data: adm('warnings', '📋 عرض تحذيرات عضو', P.ModerateMembers).addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true)),
    async execute(i) {
      const u = i.options.getUser('user'); const w = db.guild(i.guildId).warns[u.id] || [];
      await i.reply({ flags: EPH, content: w.length ? `⚠️ تحذيرات ${u}:\n${w.map((x, n) => `**${n + 1}.** ${x.reason} — <t:${Math.floor(x.at / 1000)}:R> (<@${x.by}>)`).join('\n')}` : '✅ لا توجد تحذيرات.' });
    },
  },
  // ───── عامة ─────
  {
    category: 'misc',
    data: pub('ping', '🏓 سرعة البوت'),
    async execute(i, client) { await i.reply(`🏓 **${Math.round(client.ws.ping)}ms**`); },
  },
  {
    category: 'misc',
    data: pub('avatar', '🖼️ صورة عضو').addUserOption((o) => o.setName('user').setDescription('العضو')),
    async execute(i) {
      const u = i.options.getUser('user') || i.user;
      await i.reply({ embeds: [new EmbedBuilder().setColor(COLORS.main).setTitle(u.username).setImage(u.displayAvatarURL({ size: 1024 }))] });
    },
  },
  {
    category: 'misc',
    data: pub('userinfo', '👤 معلومات عضو').addUserOption((o) => o.setName('user').setDescription('العضو')),
    async execute(i) {
      const u = i.options.getUser('user') || i.user; const m = await i.guild.members.fetch(u.id).catch(() => null);
      await i.reply({ embeds: [new EmbedBuilder().setColor(COLORS.main).setThumbnail(u.displayAvatarURL()).setTitle(u.tag).addFields(
        { name: '🆔 الايدي', value: u.id, inline: true },
        { name: '📅 إنشاء الحساب', value: `<t:${Math.floor(u.createdTimestamp / 1000)}:R>`, inline: true },
        { name: '📥 دخل السيرفر', value: m ? `<t:${Math.floor(m.joinedTimestamp / 1000)}:R>` : '—', inline: true },
        { name: '🎭 أعلى رتبة', value: m ? `${m.roles.highest}` : '—', inline: true },
      )] });
    },
  },
  {
    category: 'misc',
    data: pub('serverinfo', '🏠 معلومات السيرفر'),
    async execute(i) {
      const g = i.guild;
      await i.reply({ embeds: [new EmbedBuilder().setColor(COLORS.main).setThumbnail(g.iconURL()).setTitle(g.name).addFields(
        { name: '👑 المالك', value: `<@${g.ownerId}>`, inline: true },
        { name: '👥 الأعضاء', value: fmt(g.memberCount), inline: true },
        { name: '💬 الرومات', value: fmt(g.channels.cache.size), inline: true },
        { name: '🎭 الرتب', value: fmt(g.roles.cache.size), inline: true },
        { name: '📅 تاريخ الإنشاء', value: `<t:${Math.floor(g.createdTimestamp / 1000)}:D>`, inline: true },
      )] });
    },
  },
  {
    category: 'misc',
    data: pub('help', '📖 قائمة أوامر البوت'),
    async execute(i) {
      await i.reply({ flags: EPH, embeds: [new EmbedBuilder().setColor(COLORS.main).setDescription([
        '# 📖 أوامر البوت',
        '### 🏦 البنك',
        '`/balance` `/daily` `/work` `/deposit` `/withdraw` `/transfer` `/rob` `/leaderboard`',
        '### 🎮 الألعاب',
        '`/coinflip` `/slots` `/dice` `/blackjack` `/rps` `/tictactoe` `/trivia` `/guess` `/typing` `/math`',
        '### 📊 المستويات',
        '`/rank` `/top-levels`',
        '### 🔊 الصوت',
        '`/voice create|rename|limit|lock|unlock|invite|kick|delete`',
        '### 🎫 الإدارة (للإدارة فقط)',
        '`/ticket setup|panel|add|remove` • `/giveaway start|end|reroll|list`',
        '`/welcome setup|channels|design|test|off` • `/autorole set|off`',
        '`/levels channel|toggle|reward-add|reward-remove|set` • `/protection status|toggle|word|whitelist|log|settings`',
        '`/setchannel` `/resetchannel` `/tempvoice` `/say` `/embed` `/clear` `/nuke` `/lock` `/unlock` `/slowmode`',
        '`/ban` `/kick` `/timeout` `/untimeout` `/warn` `/warnings` `/money`',
      ].join('\n'))] });
    },
  },
];

// ───── مودالات وأزرار ─────
async function handler(i, client, [action, arg]) {
  if (action === 'say') {
    if (!i.memberPermissions.has(P.ManageMessages)) return i.reply({ content: '❌ ما عندك صلاحية.', flags: EPH });
    const ch = await i.guild.channels.fetch(arg).catch(() => null);
    if (!ch?.isTextBased()) return i.reply({ content: '❌ الروم غير موجود.', flags: EPH });
    await ch.send({ content: i.fields.getTextInputValue('text'), allowedMentions: { parse: [] } });
    return i.reply({ content: `✅ تم الإرسال في ${ch}`, flags: EPH });
  }
  if (action === 'embed') {
    if (!i.memberPermissions.has(P.ManageMessages)) return i.reply({ content: '❌ ما عندك صلاحية.', flags: EPH });
    const ch = await i.guild.channels.fetch(arg).catch(() => null);
    if (!ch?.isTextBased()) return i.reply({ content: '❌ الروم غير موجود.', flags: EPH });
    const f = (n) => i.fields.getTextInputValue(n).trim();
    const e = new EmbedBuilder().setColor(parseColor(f('color'))).setDescription(f('description'));
    if (f('title')) e.setTitle(f('title'));
    if (isUrl(f('image'))) e.setImage(f('image'));
    if (isUrl(f('thumbnail'))) e.setThumbnail(f('thumbnail'));
    await ch.send({ embeds: [e] });
    return i.reply({ content: `✅ تم الإرسال في ${ch}`, flags: EPH });
  }
  if (action === 'nukeno') return i.update({ content: '✅ تم الإلغاء.', components: [] });
  if (action === 'nukeyes') {
    if (!i.memberPermissions.has(P.ManageChannels)) return i.reply({ content: '❌ ما عندك صلاحية.', flags: EPH });
    await i.update({ content: '💥 جاري المسح...', components: [] });
    const old = i.channel;
    const fresh = await old.clone({ reason: `nuke by ${i.user.tag}` });
    await fresh.setPosition(old.position).catch(() => {});
    await old.delete().catch(() => {});
    await fresh.send({ embeds: [new EmbedBuilder().setColor(COLORS.red).setDescription(`# 💥 تم مسح الشات\nبواسطة ${i.user}`)] });
  }
}

module.exports = { commands, components: { adm: handler } };
