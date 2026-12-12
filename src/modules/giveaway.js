const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits, ChannelType, MessageFlags,
} = require('discord.js');
const db = require('../db');
const { COLORS, parseDuration, shuffle } = require('../utils');

const EPH = MessageFlags.Ephemeral;
const unix = (ms) => Math.floor(ms / 1000);

function gwEmbed(gw) {
  const ended = gw.ended;
  const lines = [
    `# 🎉 ${ended ? 'انتهى الجيفاواي' : 'جيفاواي'} 🎉`,
    `## 🎁 ${gw.prize}`,
    '',
    `⏰ **${ended ? 'انتهى' : 'ينتهي'}:** <t:${unix(gw.endsAt)}:R> (<t:${unix(gw.endsAt)}:f>)`,
    `👑 **المنظم:** <@${gw.hostId}>`,
    `🏆 **عدد الفائزين:** ${gw.winners}`,
    gw.roleId ? `🔒 **شرط الدخول:** <@&${gw.roleId}>` : null,
    `👥 **المشاركين:** ${gw.entries.length}`,
    ended ? `\n🥇 **الفائزون:** ${gw.winnerIds?.length ? gw.winnerIds.map((w) => `<@${w}>`).join('، ') : 'لا يوجد مشاركين كفاية'}` : '\n👇 اضغط على الزر للمشاركة',
  ].filter((x) => x !== null);
  return new EmbedBuilder().setColor(ended ? COLORS.red : COLORS.gold).setDescription(lines.join('\n')).setFooter({ text: ended ? 'انتهى' : 'ينتهي في' }).setTimestamp(gw.endsAt);
}
const gwRow = (gw) =>
  new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('gw:join').setLabel(`شارك • ${gw.entries.length}`).setEmoji('🎉').setStyle(ButtonStyle.Success).setDisabled(!!gw.ended),
  );

async function endGiveaway(client, id, reroll = false) {
  const gw = db.data.giveaways[id];
  if (!gw || (gw.ended && !reroll)) return null;
  gw.ended = true;
  gw.winnerIds = shuffle(gw.entries).slice(0, gw.winners);
  db.save();
  const ch = await client.channels.fetch(gw.channelId).catch(() => null);
  const msg = ch ? await ch.messages.fetch(id).catch(() => null) : null;
  if (msg) await msg.edit({ embeds: [gwEmbed(gw)], components: [gwRow(gw)] }).catch(() => {});
  if (ch) {
    const text = gw.winnerIds.length
      ? `🎊 مبروك ${gw.winnerIds.map((w) => `<@${w}>`).join('، ')}! فزتم بـ **${gw.prize}** 🎁`
      : '😢 ما فيه مشاركين كفاية لاختيار فائز.';
    await ch.send({ content: text, reply: msg ? { messageReference: id, failIfNotExists: false } : undefined }).catch(() => {});
  }
  return gw;
}

async function join(i) {
  const gw = db.data.giveaways[i.message.id];
  if (!gw || gw.ended) return i.reply({ content: '❌ هذا الجيفاواي انتهى.', flags: EPH });
  if (gw.roleId && !i.member.roles.cache.has(gw.roleId)) return i.reply({ content: `❌ تحتاج رتبة <@&${gw.roleId}> للمشاركة.`, flags: EPH });
  const idx = gw.entries.indexOf(i.user.id);
  const left = idx !== -1;
  if (left) gw.entries.splice(idx, 1); else gw.entries.push(i.user.id);
  db.save();
  await i.update({ embeds: [gwEmbed(gw)], components: [gwRow(gw)] });
  i.followUp({ content: left ? '👋 تم سحب مشاركتك.' : '✅ تم تسجيلك في الجيفاواي، بالتوفيق! 🍀', flags: EPH }).catch(() => {});
}

const command = {
  category: 'admin',
  data: new SlashCommandBuilder()
    .setName('giveaway')
    .setDescription('🎁 نظام الجيفاواي')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false)
    .addSubcommand((s) => s.setName('start').setDescription('🎉 بدء جيفاواي')
      .addStringOption((o) => o.setName('prize').setDescription('الجائزة (على شو)').setRequired(true).setMaxLength(200))
      .addStringOption((o) => o.setName('duration').setDescription('المدة مثل: 10m أو 2h أو 1d أو 1h30m').setRequired(true))
      .addIntegerOption((o) => o.setName('winners').setDescription('عدد الفائزين').setRequired(true).setMinValue(1).setMaxValue(20))
      .addChannelOption((o) => o.setName('channel').setDescription('الروم (الحالي افتراضياً)').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
      .addRoleOption((o) => o.setName('required_role').setDescription('رتبة مطلوبة للدخول (اختياري)')))
    .addSubcommand((s) => s.setName('end').setDescription('⏹️ إنهاء جيفاواي الآن')
      .addStringOption((o) => o.setName('message_id').setDescription('ايدي رسالة الجيفاواي').setRequired(true)))
    .addSubcommand((s) => s.setName('reroll').setDescription('🔁 إعادة اختيار فائزين')
      .addStringOption((o) => o.setName('message_id').setDescription('ايدي رسالة الجيفاواي').setRequired(true)))
    .addSubcommand((s) => s.setName('list').setDescription('📋 الجيفاويات الجارية')),
  async execute(i, client) {
    const sub = i.options.getSubcommand();
    if (sub === 'start') {
      const ms = parseDuration(i.options.getString('duration'));
      if (!ms || ms < 10000 || ms > 30 * 864e5) return i.reply({ content: '❌ مدة غير صحيحة. مثال: `30m` `2h` `1d` (من 10 ثواني إلى 30 يوم)', flags: EPH });
      const ch = i.options.getChannel('channel') || i.channel;
      const gw = {
        guildId: i.guildId, channelId: ch.id, prize: i.options.getString('prize'), winners: i.options.getInteger('winners'),
        hostId: i.user.id, roleId: i.options.getRole('required_role')?.id || null, endsAt: Date.now() + ms, entries: [], ended: false, winnerIds: [],
      };
      const msg = await ch.send({ content: '🎉 **جيفاواي جديد!** 🎉', embeds: [gwEmbed(gw)], components: [gwRow(gw)] });
      db.data.giveaways[msg.id] = gw; db.save();
      return i.reply({ content: `✅ تم بدء الجيفاواي في ${ch}`, flags: EPH });
    }
    if (sub === 'list') {
      const act = Object.entries(db.data.giveaways).filter(([, g]) => g.guildId === i.guildId && !g.ended);
      const txt = act.map(([id, g]) => `🎁 **${g.prize}** — <#${g.channelId}> — ينتهي <t:${unix(g.endsAt)}:R> — \`${id}\``).join('\n');
      return i.reply({ content: txt || 'لا يوجد جيفاويات جارية.', flags: EPH });
    }
    const id = i.options.getString('message_id');
    const gw = db.data.giveaways[id];
    if (!gw || gw.guildId !== i.guildId) return i.reply({ content: '❌ ما لقيت جيفاواي بهذا الايدي.', flags: EPH });
    if (sub === 'end') {
      if (gw.ended) return i.reply({ content: '❌ هذا الجيفاواي منتهي بالفعل.', flags: EPH });
      await endGiveaway(client, id);
      return i.reply({ content: '✅ تم إنهاء الجيفاواي.', flags: EPH });
    }
    if (!gw.ended) return i.reply({ content: '❌ الجيفاواي لسا ما انتهى.', flags: EPH });
    await endGiveaway(client, id, true);
    await i.reply({ content: '🔁 تم اختيار فائزين جدد.', flags: EPH });
  },
};

function init(client) {
  setInterval(() => {
    for (const [id, gw] of Object.entries(db.data.giveaways)) {
      if (!gw.ended && gw.endsAt <= Date.now()) endGiveaway(client, id).catch((e) => console.error('giveaway end', e));
    }
  }, 10000);
}

module.exports = { commands: [command], components: { gw: join }, init };
