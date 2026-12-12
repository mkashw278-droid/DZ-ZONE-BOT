const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags, Events, EmbedBuilder } = require('discord.js');
const db = require('../db');
const { COLORS } = require('../utils');

const EPH = MessageFlags.Ephemeral;
const tv = () => db.data.tempvoice;

function ownedBy(i) {
  const cur = i.member.voice?.channelId;
  if (cur && tv()[cur]?.owner === i.user.id) return i.guild.channels.cache.get(cur);
  const id = Object.keys(tv()).find((k) => tv()[k].owner === i.user.id && tv()[k].guildId === i.guildId);
  return id ? i.guild.channels.cache.get(id) : null;
}

async function makeChannel(guild, member, name, { limit = 0, parent = null, priv = false } = {}) {
  const overwrites = [{ id: member.id, allow: [PermissionFlagsBits.ManageChannels, PermissionFlagsBits.MoveMembers, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak] }];
  if (priv) overwrites.push({ id: guild.roles.everyone.id, deny: [PermissionFlagsBits.Connect] });
  const ch = await guild.channels.create({ name: name.slice(0, 100), type: ChannelType.GuildVoice, parent, userLimit: limit, permissionOverwrites: overwrites });
  tv()[ch.id] = { owner: member.id, guildId: guild.id };
  db.save();
  if (member.voice?.channelId) await member.voice.setChannel(ch).catch(() => {});
  else setTimeout(() => { const c = guild.channels.cache.get(ch.id); if (c && c.members.size === 0) { c.delete().catch(() => {}); delete tv()[ch.id]; db.save(); } }, 60000);
  return ch;
}

const voiceCmd = {
  category: 'voice',
  data: new SlashCommandBuilder().setName('voice').setDescription('🔊 إدارة رومك الصوتي')
    .setDMPermission(false)
    .addSubcommand((s) => s.setName('create').setDescription('➕ إنشاء روم صوتي خاص')
      .addStringOption((o) => o.setName('name').setDescription('اسم الروم').setRequired(true).setMaxLength(90))
      .addIntegerOption((o) => o.setName('limit').setDescription('الحد الأقصى للأعضاء (0 = بلا حد)').setMinValue(0).setMaxValue(99))
      .addBooleanOption((o) => o.setName('private').setDescription('روم مقفل (لا أحد يدخل إلا بدعوتك)')))
    .addSubcommand((s) => s.setName('rename').setDescription('✏️ تغيير اسم رومك')
      .addStringOption((o) => o.setName('name').setDescription('الاسم الجديد').setRequired(true).setMaxLength(90)))
    .addSubcommand((s) => s.setName('limit').setDescription('👥 تحديد عدد الأعضاء')
      .addIntegerOption((o) => o.setName('limit').setDescription('العدد (0 = بلا حد)').setRequired(true).setMinValue(0).setMaxValue(99)))
    .addSubcommand((s) => s.setName('lock').setDescription('🔒 قفل رومك'))
    .addSubcommand((s) => s.setName('unlock').setDescription('🔓 فتح رومك'))
    .addSubcommand((s) => s.setName('invite').setDescription('📨 السماح لعضو بالدخول')
      .addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true)))
    .addSubcommand((s) => s.setName('kick').setDescription('👢 طرد عضو من رومك')
      .addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true)))
    .addSubcommand((s) => s.setName('delete').setDescription('🗑️ حذف رومك')),
  async execute(i) {
    const g = db.guild(i.guildId);
    const sub = i.options.getSubcommand();
    if (sub === 'create') {
      const parent = g.tempvoice.category && i.guild.channels.cache.has(g.tempvoice.category) ? g.tempvoice.category : null;
      const ch = await makeChannel(i.guild, i.member, i.options.getString('name'), { limit: i.options.getInteger('limit') || 0, parent, priv: !!i.options.getBoolean('private') });
      return i.reply({ content: `✅ تم إنشاء ${ch}${i.member.voice?.channelId ? '' : '\n⚠️ ادخله خلال دقيقة وإلا سيُحذف.'}`, flags: EPH });
    }
    const ch = ownedBy(i);
    if (!ch) return i.reply({ content: '❌ ما عندك روم صوتي مؤقت. أنشئ واحداً بـ `/voice create`', flags: EPH });
    if (sub === 'rename') await ch.setName(i.options.getString('name'));
    else if (sub === 'limit') await ch.setUserLimit(i.options.getInteger('limit'));
    else if (sub === 'lock') await ch.permissionOverwrites.edit(i.guild.roles.everyone, { Connect: false });
    else if (sub === 'unlock') await ch.permissionOverwrites.edit(i.guild.roles.everyone, { Connect: null });
    else if (sub === 'invite') await ch.permissionOverwrites.edit(i.options.getUser('user').id, { Connect: true, ViewChannel: true });
    else if (sub === 'kick') {
      const m = await i.guild.members.fetch(i.options.getUser('user').id).catch(() => null);
      if (m?.voice.channelId === ch.id) await m.voice.disconnect();
      await ch.permissionOverwrites.edit(i.options.getUser('user').id, { Connect: false });
    } else if (sub === 'delete') { delete tv()[ch.id]; db.save(); await ch.delete(); }
    await i.reply({ content: '✅ تم.', flags: EPH });
  },
};

const setupCmd = {
  category: 'admin',
  data: new SlashCommandBuilder().setName('tempvoice').setDescription('🔊 نظام الرومات الصوتية المؤقتة (ادخل الروم لإنشاء روم خاص بك)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels).setDMPermission(false)
    .addSubcommand((s) => s.setName('setup').setDescription('⚙️ إنشاء روم الانتظار (Join to Create)')
      .addChannelOption((o) => o.setName('category').setDescription('كاتيجوري (يُنشأ واحد جديد إن لم تحدد)').addChannelTypes(ChannelType.GuildCategory)))
    .addSubcommand((s) => s.setName('off').setDescription('⛔ إيقاف النظام')),
  async execute(i) {
    const g = db.guild(i.guildId);
    if (i.options.getSubcommand() === 'off') { g.tempvoice.lobby = null; db.save(); return i.reply({ content: '⛔ تم الإيقاف.', flags: EPH }); }
    await i.deferReply({ flags: EPH });
    let cat = i.options.getChannel('category');
    if (!cat) cat = await i.guild.channels.create({ name: '🔊 الرومات الصوتية', type: ChannelType.GuildCategory });
    const lobby = await i.guild.channels.create({ name: '➕ ادخل لإنشاء روم', type: ChannelType.GuildVoice, parent: cat.id });
    g.tempvoice.lobby = lobby.id; g.tempvoice.category = cat.id; db.save();
    await i.editReply(`✅ تم! أي عضو يدخل ${lobby} يتم إنشاء روم صوتي خاص له تلقائياً ويُحذف إذا فضي.`);
  },
};

function init(client) {
  client.on(Events.VoiceStateUpdate, async (oldS, newS) => {
    try {
      const g = db.guild(newS.guild.id);
      if (newS.channelId && newS.channelId === g.tempvoice.lobby && newS.member) {
        const lobby = newS.channel;
        await makeChannel(newS.guild, newS.member, `🔊・${newS.member.displayName}`, { parent: lobby?.parentId || null });
      }
      if (oldS.channelId && tv()[oldS.channelId] && oldS.channel && oldS.channel.members.size === 0) {
        delete tv()[oldS.channelId]; db.save();
        await oldS.channel.delete().catch(() => {});
      }
    } catch (e) { console.error('tempvoice', e); }
  });
  client.once(Events.ClientReady, () => {
    for (const [id, info] of Object.entries(tv())) {
      const ch = client.channels.cache.get(id);
      if (!ch) { delete tv()[id]; continue; }
      if (ch.members?.size === 0) { ch.delete().catch(() => {}); delete tv()[id]; }
    }
    db.save();
  });
}

module.exports = { commands: [voiceCmd, setupCmd], init };
