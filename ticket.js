const {
  SlashCommandBuilder, ChannelType, PermissionFlagsBits, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  StringSelectMenuBuilder, UserSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, EmbedBuilder, AttachmentBuilder, MessageFlags,
} = require('discord.js');
const db = require('../db');
const { withStyle } = require('./extras');
const { COLORS, parseColor, isUrl } = require('../utils');

const EPH = MessageFlags.Ephemeral;

const TYPES = {
  support: { label: 'تذكرة دعم فني', emoji: '🛠️', word: 'دعم', color: COLORS.blue },
  inquiry: { label: 'استفسار', emoji: '❓', word: 'استفسار', color: COLORS.green },
  report: { label: 'إبلاغ', emoji: '🚨', word: 'بلاغ', color: COLORS.red },
  order: { label: 'طلب', emoji: '🛒', word: 'طلب', color: COLORS.gold },
};

// ───────── النصوص الافتراضية للبانلات (تقدر تعدلها من المودال عند إرسال البانل) ─────────
const DEFAULTS = {
  support: {
    title: '🎫 DZZONE • الدعم الفني',
    description: [
      '# 🎫 الدعم الفني',
      '### 📌 الخدمات المتاحة',
      '> 🛠️ **الدعم الفني**',
      '> ❓ **للاستفسار والمساعدة**',
      '> 🤝 **للشركة أو إعلان**',
      '> 🚨 **البلاغ عن شخص** — *لازم تكون معك أدلة*',
      '',
      '## 📜 القوانين',
      '• ❌ ممنوع فتح التكت لأسباب تافهة',
      '• ❌ ممنوع تفتح تكت وتسحب علينا',
      '• ❌ ممنوع منشن رتب عالية بدون سبب زي الأونر وغيرها',
      '• ⚠️ الأسلوب ولو كان سيئ',
      '',
      '👇 **اختر نوع التذكرة من القائمة بالأسفل**',
    ].join('\n'),
    color: '#3498DB',
    footer: 'DZZONE • الدعم الفني',
  },
  orders: {
    title: '🛒 DZ STORE | تكت الطلبات',
    description: [
      '# 🛒 DZ STORE | تكت الطلبات',
      '## 👋 أهلاً بيك في DZ STORE',
      'هنا تقدر تطلب أي حاجة في **Blox Fruits** وفريقنا هيرد عليك في أسرع وقت.',
      '',
      '### 📝 اكتب طلبك بالشكل ده:',
      '```',
      'الطلب:',
      'الكمية:',
      'اسم اللاعب في اللعبة:',
      'طريقة الدفع: (فلوس / فاكهة / بيرم)',
      'لو الدفع فاكهة أو بيرم: اسمها',
      '```',
      '💎 **Fragments**',
      '↳ شراء فراجمنت بأي كمية',
      '💰 **Beli (فلوس)**',
      '↳ فلوس اللعبة بأي مبلغ',
      '🧬 **Race (ريس)**',
      '↳ V2 / V3 / V4 + كل الريسات',
      '⚔️ **Swords (سيوف)**',
      '↳ كل السيوف في اللعبة',
      '🔫 **Guns (جنز)**',
      '↳ كل الأسلحة النارية',
      '🍎 **Fruits & أي حاجة تانية**',
      '↳ فواكه، أكسسوارات، جيمباسز، وأي حاجة في اللعبة',
      '',
      '## 🔄 الدفع مقابل فاكهة أو بيرم',
      'تقدر تدفع 🍇 **فاكهة** أو 💠 **بيرم (Permanent Fruit)** مقابل أي طلب.',
      'الإدارة بتقيّم الفاكهة/البيرم وتحدد قيمتها قبل الاتفاق.',
      '',
      '### ✍️ اكتب في التيكت',
      '• اسم الفاكهة أو البيرم اللي معاك',
      '• عايز تاخد إيه في المقابل',
      '',
      '## 📜 قواعد التيكت',
      '• اكتب طلبك بوضوح ومتعملش منشن للإدارة',
      '• متفتحش أكتر من تيكت في نفس الوقت',
      '• الدفع (فلوس أو فاكهة أو بيرم) قبل التسليم حسب اتفاقك مع الإدارة',
      '• أي تيكت من غير رد 24 ساعة بيتقفل',
    ].join('\n'),
    color: '#E63946',
    footer: 'DZ STORE • Blox Fruits Shop',
  },
};

// ───────── المكونات ─────────
const supportRow = () =>
  new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId('ticket:select')
      .setPlaceholder('Select a ticket option...')
      .addOptions(
        { label: 'تذكرة دعم فني', value: 'support', emoji: { name: '🛠️' }, description: 'مشكلة أو مساعدة تقنية' },
        { label: 'استفسار', value: 'inquiry', emoji: { name: '❓' }, description: 'للاستفسار أو الشراكة أو الإعلان' },
        { label: 'إبلاغ', value: 'report', emoji: { name: '🚨' }, description: 'الإبلاغ عن شخص (لازم أدلة)' },
      ),
  );

const orderRow = () =>
  new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('ticket:order').setLabel('إنشاء طلب').setEmoji('🛒').setStyle(ButtonStyle.Danger),
  );

const ticketButtons = () => [
  new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('ticket:close').setLabel('إغلاق').setEmoji('🔒').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId('ticket:claim').setLabel('استلام').setEmoji('🚨').setStyle(ButtonStyle.Primary),
  ),
  new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('ticket:adduser').setLabel('إضافة مستخدم').setEmoji('➕').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('ticket:remuser').setLabel('إزالة مستخدم').setEmoji('➖').setStyle(ButtonStyle.Secondary),
  ),
];

const input = (id, label, style, required = true, max = 200, value) => {
  const t = new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setRequired(required).setMaxLength(max);
  if (value) t.setValue(value);
  return new ActionRowBuilder().addComponents(t);
};
const S = TextInputStyle.Short;
const P = TextInputStyle.Paragraph;

const FIELDS = {
  support: [['subject', 'عنوان المشكلة', S, 200], ['details', 'اشرح مشكلتك بالتفصيل', P, 1000]],
  inquiry: [['details', 'ما هو استفسارك؟', P, 1000]],
  report: [['who', 'اسم أو ايدي الشخص', S, 200], ['details', 'سبب البلاغ', P, 1000], ['proof', 'الأدلة (روابط صور/فيديو)', P, 1000]],
  order: [
    ['item', 'الطلب', S, 200], ['qty', 'الكمية', S, 100], ['player', 'اسم اللاعب في اللعبة', S, 100],
    ['pay', 'طريقة الدفع (فلوس / فاكهة / بيرم)', S, 100], ['fruit', 'اسم الفاكهة/البيرم (لو الدفع بها)', S, 100, false],
  ],
};

function ticketModal(type) {
  const m = new ModalBuilder().setCustomId(`ticket:modal:${type}`).setTitle(`${TYPES[type].emoji} ${TYPES[type].label}`.slice(0, 45));
  m.addComponents(FIELDS[type].map(([id, label, style, max, req]) => input(id, label, style, req !== false, max)));
  return m;
}

function panelModal(type, channelId) {
  const d = DEFAULTS[type];
  return new ModalBuilder()
    .setCustomId(`ticketpanel:${type}:${channelId}`)
    .setTitle(type === 'orders' ? 'تصميم بانل الطلبات' : 'تصميم بانل الدعم')
    .addComponents(
      input('title', 'العنوان', S, true, 256, d.title),
      input('description', 'النص (يدعم # للكتابة الكبيرة والإيموجي)', P, true, 4000, d.description),
      input('image', 'رابط صورة البانر (اختياري)', S, false, 500),
      input('thumbnail', 'رابط الصورة الصغيرة / اللوغو (اختياري)', S, false, 500),
      input('color', 'اللون HEX مثل #E63946', S, false, 7, d.color),
    );
}

async function panelSubmit(i, client, [type, channelId]) {
  const f = (n) => i.fields.getTextInputValue(n).trim();
  const d = DEFAULTS[type];
  const e = new EmbedBuilder().setColor(parseColor(f('color'), COLORS.main)).setTitle(f('title')).setDescription(f('description')).setFooter({ text: d.footer });
  if (isUrl(f('image'))) e.setImage(f('image'));
  if (isUrl(f('thumbnail'))) e.setThumbnail(f('thumbnail'));
  withStyle(e, i.guildId);
  const ch = await i.guild.channels.fetch(channelId).catch(() => null);
  if (!ch?.isTextBased()) return i.reply({ content: '❌ ما قدرت ألقى الروم.', flags: EPH });
  await ch.send({ embeds: [e], components: [type === 'orders' ? orderRow() : supportRow()] });
  await i.reply({ content: `✅ تم إرسال البانل في <#${channelId}>`, flags: EPH });
}

// ───────── أدوات ─────────
const isStaff = (member, g) =>
  member.permissions.has(PermissionFlagsBits.ManageMessages) || [g.tickets.staffRole, ...g.tickets.mentionRoles].some((r) => r && member.roles.cache.has(r));

async function transcript(channel) {
  const all = [];
  let before;
  for (let n = 0; n < 10; n++) {
    const msgs = await channel.messages.fetch({ limit: 100, before }).catch(() => null);
    if (!msgs || !msgs.size) break;
    all.push(...msgs.values());
    before = msgs.last().id;
  }
  return all
    .reverse()
    .map((m) => {
      const files = m.attachments.size ? ' ' + [...m.attachments.values()].map((a) => a.url).join(' ') : '';
      const emb = !m.content && m.embeds.length ? ' [embed]' : '';
      return `[${new Date(m.createdTimestamp).toISOString()}] ${m.author.tag}: ${m.content}${files}${emb}`;
    })
    .join('\n');
}

async function createTicket(i, type) {
  await i.deferReply({ flags: EPH });
  const g = db.guild(i.guildId);
  const group = type === 'order' ? 'order' : 'support';

  const existing = Object.entries(db.data.tickets).find(([, t]) => t.guildId === i.guildId && t.userId === i.user.id && t.group === group);
  if (existing) {
    if (i.guild.channels.cache.has(existing[0])) return i.editReply(`❌ عندك تذكرة مفتوحة بالفعل: <#${existing[0]}>`);
    delete db.data.tickets[existing[0]];
  }

  g.tickets.counter++;
  const num = String(g.tickets.counter).padStart(4, '0');
  const T = TYPES[type];
  const parent = type === 'order' ? g.tickets.ordersCategory : g.tickets.supportCategory;
  const allow = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.EmbedLinks];
  const overwrites = [
    { id: i.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
    { id: i.user.id, allow },
    { id: i.client.user.id, allow: [...allow, PermissionFlagsBits.ManageChannels] },
  ];
  const tagRoles = [...new Set([g.tickets.staffRole, ...g.tickets.mentionRoles].filter((r) => r && i.guild.roles.cache.has(r)))];
  for (const r of tagRoles) overwrites.push({ id: r, allow: [...allow, PermissionFlagsBits.ManageMessages] });

  const options = { name: `${T.emoji}┃${T.word}-${num}`, type: ChannelType.GuildText, topic: `ticket:${i.user.id}`, permissionOverwrites: overwrites };
  if (parent && i.guild.channels.cache.has(parent)) options.parent = parent;
  const ch = await i.guild.channels.create(options);

  const fields = FIELDS[type]
    .map(([id, label]) => ({ name: label, value: i.fields.getTextInputValue(id) || '—' }))
    .filter((f) => f.value !== '—');
  const e = withStyle(new EmbedBuilder()
    .setColor(T.color)
    .setDescription(`# ${T.emoji} ${T.label} • #${num}\nأهلاً ${i.user}، تم فتح تذكرتك وسيرد عليك الفريق قريباً.\n⚠️ لا تمنشن الإدارة بدون سبب.`)
    .addFields(fields)
    .setThumbnail(i.user.displayAvatarURL())
    .setFooter({ text: `بواسطة ${i.user.username}` })
    .setTimestamp(), i.guildId);

  db.data.tickets[ch.id] = { guildId: i.guildId, userId: i.user.id, type, group, createdAt: Date.now(), claimedBy: null };
  db.save();
  await ch.send({ content: `${i.user} ${tagRoles.map((r) => `<@&${r}>`).join(' ')}`.trim(), allowedMentions: { users: [i.user.id], roles: tagRoles }, embeds: [e], components: ticketButtons() });
  await i.editReply(`✅ تم فتح تذكرتك: ${ch}`);
}

async function closeTicket(i, g, t) {
  await i.update({ content: '🔒 جاري إغلاق التذكرة وحفظ السجل...', embeds: [], components: [] });
  const ch = i.channel;
  if (g.tickets.logChannel) {
    const log = await i.guild.channels.fetch(g.tickets.logChannel).catch(() => null);
    if (log?.isTextBased()) {
      const text = await transcript(ch);
      const e = new EmbedBuilder().setColor(COLORS.red).setTitle('📁 تم إغلاق تذكرة')
        .addFields(
          { name: 'التذكرة', value: ch.name, inline: true },
          { name: 'صاحبها', value: `<@${t.userId}>`, inline: true },
          { name: 'أغلقها', value: `${i.user}`, inline: true },
          { name: 'المستلم', value: t.claimedBy ? `<@${t.claimedBy}>` : 'لا أحد', inline: true },
        ).setTimestamp();
      await log.send({ embeds: [e], files: [new AttachmentBuilder(Buffer.from(text || 'فارغ', 'utf8'), { name: `${ch.name}.txt` })] }).catch(() => {});
    }
  }
  delete db.data.tickets[ch.id];
  db.save();
  setTimeout(() => ch.delete().catch(() => {}), 4000);
}

// ───────── المعالج ─────────
async function handler(i, client, [action, extra]) {
  const g = db.guild(i.guildId);

  if (action === 'select') {
    await i.showModal(ticketModal(i.values[0]));
    i.message.edit({ components: [supportRow()] }).catch(() => {}); // يرجّع القائمة لوضعها الطبيعي
    return;
  }
  if (action === 'order') return i.showModal(ticketModal('order'));
  if (action === 'modal') return createTicket(i, extra);

  const t = db.data.tickets[i.channelId];
  if (!t) return i.reply({ content: '❌ هذه الروم ليست تذكرة.', flags: EPH });
  const staff = isStaff(i.member, g);

  if (action === 'adduser' || action === 'remuser') {
    if (!staff) return i.reply({ content: '❌ هذا الزر للإدارة فقط.', flags: EPH });
    const add = action === 'adduser';
    return i.reply({
      flags: EPH,
      content: add ? '➕ اختر العضو الذي تبي تضيفه للتذكرة:' : '➖ اختر العضو الذي تبي تزيله من التذكرة:',
      components: [new ActionRowBuilder().addComponents(new UserSelectMenuBuilder().setCustomId(add ? 'ticket:addsel' : 'ticket:remsel').setPlaceholder('اختر عضو...').setMinValues(1).setMaxValues(5))],
    });
  }
  if (action === 'addsel' || action === 'remsel') {
    if (!staff) return i.reply({ content: '❌ ما عندك صلاحية.', flags: EPH });
    for (const id of i.values) {
      if (id === t.userId) continue;
      if (action === 'addsel') await i.channel.permissionOverwrites.edit(id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true });
      else await i.channel.permissionOverwrites.delete(id).catch(() => {});
    }
    const list = i.values.map((id) => `<@${id}>`).join(' ');
    await i.update({ content: action === 'addsel' ? `✅ تمت إضافة ${list}` : `✅ تمت إزالة ${list}`, components: [] });
    return;
  }
  if (action === 'close') {
    if (!staff && i.user.id !== t.userId) return i.reply({ content: '❌ ما عندك صلاحية.', flags: EPH });
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('ticket:yes').setLabel('تأكيد الإغلاق').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId('ticket:no').setLabel('إلغاء').setStyle(ButtonStyle.Secondary),
    );
    return i.reply({ content: '⚠️ هل أنت متأكد من إغلاق التذكرة؟', components: [row] });
  }
  if (action === 'yes') {
    if (!staff && i.user.id !== t.userId) return i.reply({ content: '❌ ما عندك صلاحية.', flags: EPH });
    return closeTicket(i, g, t);
  }
  if (action === 'no') return i.update({ content: '✅ تم إلغاء الإغلاق.', components: [] });
  if (action === 'claim') {
    if (!staff) return i.reply({ content: '❌ هذا الزر للإدارة فقط.', flags: EPH });
    if (t.claimedBy) return i.reply({ content: `❌ التذكرة مستلمة من <@${t.claimedBy}>`, flags: EPH });
    t.claimedBy = i.user.id;
    db.save();
    return i.reply({ embeds: [new EmbedBuilder().setColor(COLORS.green).setDescription(`✋ ${i.user} استلم هذه التذكرة وسيتابع معك.`)] });
  }
}

// ───────── الأمر ─────────
const command = {
  category: 'admin',
  data: new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('🎫 نظام التذاكر والطلبات')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)
    .addSubcommand((s) => s.setName('setup').setDescription('⚙️ إعداد النظام')
      .addChannelOption((o) => o.setName('support_category').setDescription('كاتيجوري تذاكر الدعم').addChannelTypes(ChannelType.GuildCategory))
      .addChannelOption((o) => o.setName('orders_category').setDescription('كاتيجوري تذاكر الطلبات').addChannelTypes(ChannelType.GuildCategory))
      .addRoleOption((o) => o.setName('staff_role').setDescription('رتبة الإدارة/الدعم'))
      .addChannelOption((o) => o.setName('logs').setDescription('روم سجل التذاكر (Transcript)').addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((s) => s.setName('panel').setDescription('📨 إرسال بانل التذاكر أو الطلبات (مع تعديل النص)')
      .addStringOption((o) => o.setName('type').setDescription('نوع البانل').setRequired(true)
        .addChoices({ name: '🎫 دعم فني (قائمة اختيار)', value: 'support' }, { name: '🛒 طلبات المتجر (زر)', value: 'orders' }))
      .addChannelOption((o) => o.setName('channel').setDescription('الروم الذي يُرسل فيه (الحالي افتراضياً)').addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((s) => s.setName('roles').setDescription('🏷️ تحديد الرتب التي يمنشنها البوت عند فتح أي تذكرة')
      .addStringOption((o) => o.setName('action').setDescription('العملية').setRequired(true)
        .addChoices({ name: '➕ إضافة رتبة', value: 'add' }, { name: '➖ حذف رتبة', value: 'remove' }, { name: '📋 عرض الرتب', value: 'list' }, { name: '🗑️ حذف الكل', value: 'clear' }))
      .addRoleOption((o) => o.setName('role').setDescription('الرتبة (للإضافة/الحذف)')))
    .addSubcommand((s) => s.setName('add').setDescription('➕ إضافة عضو للتذكرة')
      .addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true)))
    .addSubcommand((s) => s.setName('remove').setDescription('➖ إزالة عضو من التذكرة')
      .addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true))),
  async execute(i) {
    const g = db.guild(i.guildId);
    const sub = i.options.getSubcommand();
    if (sub === 'setup') {
      const sc = i.options.getChannel('support_category');
      const oc = i.options.getChannel('orders_category');
      const role = i.options.getRole('staff_role');
      const logs = i.options.getChannel('logs');
      if (sc) g.tickets.supportCategory = sc.id;
      if (oc) g.tickets.ordersCategory = oc.id;
      if (role) g.tickets.staffRole = role.id;
      if (logs) g.tickets.logChannel = logs.id;
      db.save();
      const t = g.tickets;
      return i.reply({
        flags: EPH,
        embeds: [new EmbedBuilder().setColor(COLORS.green).setTitle('⚙️ إعدادات التذاكر').setDescription([
          `📁 كاتيجوري الدعم: ${t.supportCategory ? `<#${t.supportCategory}>` : '`غير محدد`'}`,
          `🛒 كاتيجوري الطلبات: ${t.ordersCategory ? `<#${t.ordersCategory}>` : '`غير محدد`'}`,
          `👮 رتبة الإدارة: ${t.staffRole ? `<@&${t.staffRole}>` : '`غير محدد`'}`,
          `📜 روم السجل: ${t.logChannel ? `<#${t.logChannel}>` : '`غير محدد`'}`,
        ].join('\n'))],
      });
    }
    if (sub === 'roles') {
      const act = i.options.getString('action'); const role = i.options.getRole('role');
      const list = g.tickets.mentionRoles;
      if ((act === 'add' || act === 'remove') && !role) return i.reply({ content: '❌ اختر الرتبة.', flags: EPH });
      if (act === 'add' && !list.includes(role.id)) list.push(role.id);
      if (act === 'remove') g.tickets.mentionRoles = list.filter((r) => r !== role.id);
      if (act === 'clear') g.tickets.mentionRoles = [];
      db.save();
      const now = g.tickets.mentionRoles;
      return i.reply({ flags: EPH, content: now.length ? `🏷️ الرتب اللي يمنشنها البوت عند فتح تذكرة:\n${now.map((r) => `<@&${r}>`).join(' ')}` : '🏷️ ما فيه رتب محددة (يستخدم رتبة الإدارة فقط إن وُجدت).', allowedMentions: { parse: [] } });
    }
    if (sub === 'panel') {
      const ch = i.options.getChannel('channel') || i.channel;
      return i.showModal(panelModal(i.options.getString('type'), ch.id));
    }
    const t = db.data.tickets[i.channelId];
    if (!t) return i.reply({ content: '❌ استخدم الأمر داخل تذكرة.', flags: EPH });
    const u = i.options.getUser('user');
    if (sub === 'add') {
      await i.channel.permissionOverwrites.edit(u.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true });
      return i.reply(`✅ تمت إضافة ${u} للتذكرة.`);
    }
    await i.channel.permissionOverwrites.delete(u.id);
    return i.reply(`✅ تمت إزالة ${u} من التذكرة.`);
  },
};

module.exports = { commands: [command], components: { ticket: handler, ticketpanel: panelSubmit } };
