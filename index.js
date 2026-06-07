const {
  Client,
  GatewayIntentBits,
  EmbedBuilder,
  PermissionsBitField,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle
} = require('discord.js');

const fs = require('fs');
require('dotenv').config();

// ─── PERSISTANCE JSON ────────────────────────────────────────────────────────

const DATA_FILE = './data.json';

function loadData() {
  if (!fs.existsSync(DATA_FILE)) {
    return {
      sysPlusUsers: [],
      sysUsers: [],
      ownerUsers: [],
      logs: { owner: null, sys: null, clear: null, renew: null, mod: null, suggest: null },
      warns: {},
      roleLimits: {},
      antiEveryChannels: [],
      antiChannelChannels: [],
      antiLinkChannels: [],
      antiRoleChannels: [],
      antiRankChannels: [],
      blackRankChannels: [],
      antiEveryEnforced: true,
      antibotEnabled: true,
      nodeRankRoles: []
    };
  }
  try {
    const d = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    if (!d.warns) d.warns = {};
    if (!d.roleLimits) d.roleLimits = {};
    if (!d.sysPlusUsers) d.sysPlusUsers = [];
    if (!d.logs.suggest) d.logs.suggest = null;
    if (!d.antiEveryChannels) d.antiEveryChannels = [];
    if (!d.antiChannelChannels) d.antiChannelChannels = [];
    if (!d.antiLinkChannels) d.antiLinkChannels = [];
    if (!d.antiRoleChannels) d.antiRoleChannels = [];
    if (!d.antiRankChannels) d.antiRankChannels = [];
    if (!d.blackRankChannels) d.blackRankChannels = [];
    if (typeof d.antiEveryEnforced !== 'boolean') d.antiEveryEnforced = true;
    if (typeof d.antibotEnabled !== 'boolean') d.antibotEnabled = true;
    if (!d.nodeRankRoles) d.nodeRankRoles = [];
    return d;
  } catch {
    return {
      sysPlusUsers: [],
      sysUsers: [],
      ownerUsers: [],
      logs: { owner: null, sys: null, clear: null, renew: null, mod: null, suggest: null },
      warns: {},
      roleLimits: {},
      antiEveryChannels: [],
      antiChannelChannels: [],
      antiLinkChannels: [],
      antiRoleChannels: [],
      antiRankChannels: [],
      blackRankChannels: [],
      antiEveryEnforced: true,
      antibotEnabled: true,
      nodeRankRoles: []
    };
  }
}

function saveData() {
  fs.writeFileSync(DATA_FILE, JSON.stringify({
    sysPlusUsers: [...sysPlusUsers],
    sysUsers: [...sysUsers],
    ownerUsers: [...ownerUsers],
    logs,
    warns,
    roleLimits,
    antiEveryChannels: [...antiEveryChannels],
    antiChannelChannels: [...antiChannelChannels],
    antiLinkChannels: [...antiLinkChannels],
    antiRoleChannels: [...antiRoleChannels],
    antiRankChannels: [...antiRankChannels],
    blackRankChannels: [...blackRankChannels],
    antiEveryEnforced,
    antibotEnabled,
    nodeRankRoles: [...nodeRankRoles]
  }, null, 2));
}

const savedData = loadData();
const sysPlusUsers = new Set(savedData.sysPlusUsers);
const sysUsers = new Set(savedData.sysUsers);
const ownerUsers = new Set(savedData.ownerUsers);
const logs = savedData.logs;
const warns = savedData.warns;
const roleLimits = savedData.roleLimits;
const antiEveryChannels = new Set(savedData.antiEveryChannels);
const antiChannelChannels = new Set(savedData.antiChannelChannels);
const antiLinkChannels = new Set(savedData.antiLinkChannels);
const antiRoleChannels = new Set(savedData.antiRoleChannels);
const antiRankChannels = new Set(savedData.antiRankChannels);
const blackRankChannels = new Set(savedData.blackRankChannels);
const nodeRankRoles = new Set(savedData.nodeRankRoles);
let antiEveryEnforced = savedData.antiEveryEnforced;
let antibotEnabled = savedData.antibotEnabled;

// ─── ANTI-SPAM COOLDOWN ──────────────────────────────────────────────────────

const cooldowns = new Map();

function isOnCooldown(userId) {
  const last = cooldowns.get(userId);
  if (!last) return false;
  return Date.now() - last < 1500;
}

// ─── CLIENT ──────────────────────────────────────────────────────────────────

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessageReactions
  ]
});

const prefix = '-';

// ─── CONFIG SUGGESTIONS ──────────────────────────────────────────────────────
const SUGGEST_PING_ROLES = [
  '1503799906140160001',
  '1503483277300727868'
];
const SUGGEST_MIN_VOTES = 5;

client.once('clientReady', () => {
  console.log(`${client.user.tag} connecté`);
  if (process.env.OWNER_ID) {
    sysPlusUsers.add(process.env.OWNER_ID);
    sysUsers.add(process.env.OWNER_ID);
    ownerUsers.add(process.env.OWNER_ID);
    saveData();
  }
});

// ─── HELPERS ─────────────────────────────────────────────────────────────────

function sendLog(channelId, embed, guild) {
  if (!channelId) return;
  const ch = guild.channels.cache.get(channelId);
  if (ch) ch.send({ embeds: [embed] }).catch(() => {});
}

async function checkBotPermission(message, permission) {
  if (!message.guild.members.me.permissions.has(permission)) {
    await message.channel.send({
      embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Je n\'ai pas la permission nécessaire.')]
    });
    return false;
  }
  return true;
}

function getRank(userId) {
  if (userId === process.env.OWNER_ID) return 3;
  if (sysPlusUsers.has(userId)) return 2;
  if (sysUsers.has(userId)) return 1;
  if (ownerUsers.has(userId)) return 0;
  return -1;
}

function getRankLabel(userId) {
  if (userId === process.env.OWNER_ID) return 'OWNER PRINCIPAL';
  if (sysPlusUsers.has(userId)) return 'SYS+';
  if (sysUsers.has(userId)) return 'SYS';
  if (ownerUsers.has(userId)) return 'OWNER';
  return 'Membre';
}

function logUnauth(message, command) {
  sendLog(logs.mod, new EmbedBuilder()
    .setColor('#ff6600')
    .setTitle('Tentative non autorisée')
    .addFields(
      { name: 'Utilisateur', value: `<@${message.author.id}> (${message.author.username})`, inline: true },
      { name: 'Commande', value: `\`-${command}\``, inline: true },
      { name: 'Salon', value: `<#${message.channel.id}>`, inline: true }
    )
    .setTimestamp(), message.guild
  );
}

// ─── ANTIBOT ─────────────────────────────────────────────────────────────────

client.on('guildMemberAdd', async (member) => {
  if (!member.user.bot) return;
  if (!antibotEnabled) return;

  const guild = member.guild;
  const fetchedLogs = await guild.fetchAuditLogs({ limit: 1, type: 28 }).catch(() => null);
  const entry = fetchedLogs?.entries.first();
  if (!entry) return;

  const executor = entry.executor;

  if (!sysUsers.has(executor.id) && !sysPlusUsers.has(executor.id)) {
    await member.kick('Antibot — ajout non autorisé').catch(() => {});
    sendLog(logs.mod, new EmbedBuilder()
      .setColor('#ff0000')
      .setTitle('Antibot — Bot expulsé')
      .setDescription(`<@${executor.id}> a tenté d'ajouter le bot **${member.user.username}** sans être SYS.\nBot expulsé automatiquement.`)
      .setTimestamp(), guild
    );
  }
});

// ─── DETECTION PERM ADMIN + LIMITROLE ────────────────────────────────────────

client.on('guildMemberUpdate', async (oldMember, newMember) => {

  const oldAdminRoles = oldMember.roles.cache.filter(r => r.permissions.has(PermissionsBitField.Flags.Administrator));
  const newAdminRoles = newMember.roles.cache.filter(r => r.permissions.has(PermissionsBitField.Flags.Administrator));
  const addedAdminRoles = newAdminRoles.filter(r => !oldAdminRoles.has(r.id));

  if (addedAdminRoles.size) {
    const fetchedLogs = await newMember.guild.fetchAuditLogs({ limit: 1, type: 25 }).catch(() => null);
    const entry = fetchedLogs?.entries.first();
    if (entry) {
      const executor = entry.executor;
      if (!sysUsers.has(executor.id) && !sysPlusUsers.has(executor.id)) {
        for (const [, role] of addedAdminRoles) {
          await newMember.roles.remove(role).catch(() => {});
        }
        sendLog(logs.mod, new EmbedBuilder()
          .setColor('#ff0000')
          .setTitle('Permission Admin retirée automatiquement')
          .setDescription(`<@${executor.id}> a tenté de donner une perm admin à <@${newMember.id}>.\nRetirée automatiquement — il n'est pas SYS.`)
          .setTimestamp(), newMember.guild
        );
      } else {
        for (const [, role] of addedAdminRoles) {
          sendLog(logs.mod, new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('Permission Admin ajoutée par un SYS')
            .setDescription(`SYS <@${executor.id}> a donné <@&${role.id}> à <@${newMember.id}>.`)
            .setTimestamp(), newMember.guild
          );
        }
      }
    }
  }

  const addedRoles = newMember.roles.cache.filter(r => !oldMember.roles.cache.has(r.id));

  for (const [roleId] of addedRoles) {
    if (!roleLimits[roleId]) continue;

    const data = roleLimits[roleId];
    const fetchedRole = await newMember.guild.roles.fetch(roleId).catch(() => null);
    if (!fetchedRole) continue;

    const realCount = fetchedRole.members.size;

    if (realCount >= data.limit) {
      try {
        await newMember.roles.remove(roleId);
      } catch (e) {
        console.error(`Limitrole — impossible de retirer le rôle : ${e.message}`);
        continue;
      }

      saveData();

      const logChannelId = roleLimits.logsChannel;
      if (!logChannelId) continue;

      const logChannel = newMember.guild.channels.cache.get(logChannelId);
      if (!logChannel) continue;

      logChannel.send({
        embeds: [
          new EmbedBuilder()
            .setColor('#ff0000')
            .setTitle('⚠️ Limite de rôle atteinte')
            .addFields(
              { name: 'Membre', value: `<@${newMember.id}> (${newMember.user.username})`, inline: true },
              { name: 'Rôle', value: `<@&${roleId}>`, inline: true },
              { name: 'Limite', value: `${data.limit} membres`, inline: true },
              { name: 'Action', value: 'Le rôle lui a été retiré automatiquement.', inline: false }
            )
            .setTimestamp()
        ]
      });
    }
  }

  const removedRoles = oldMember.roles.cache.filter(r => !newMember.roles.cache.has(r.id));

  for (const [roleId] of removedRoles) {
    if (!roleLimits[roleId]) continue;
    roleLimits[roleId].members = roleLimits[roleId].members.filter(id => id !== newMember.id);
    saveData();
  }
});

// ─── ANTI-EVERYONE ───────────────────────────────────────────────────────────
// Détecte @everyone ou @here dans tous les salons.
// Seuls les salons listés via -antievery sont autorisés.
// Les Owner/SYS sont exemptés. Toute autre utilisation entraîne un derank automatique.

client.on('messageCreate', async (message) => {
  if (message.author.bot) return;
  if (!message.guild) return;

  // On traite l'anti-everyone AVANT le reste (pas besoin du prefix)
  const channelMention = /<#[0-9]+>/.test(message.content);
  const linkDetected = /https?:\/\/|www\./i.test(message.content);
  const roleMention = /<@&[0-9]+>/.test(message.content);
  const rankWord = /\brank\b/i.test(message.content);

  if (antiChannelChannels.has(message.channel.id) && channelMention) {
    await message.delete().catch(() => {});
    return;
  }

  if (antiLinkChannels.has(message.channel.id) && linkDetected) {
    await message.delete().catch(() => {});
    return;
  }

  if (antiRoleChannels.has(message.channel.id) && roleMention) {
    await message.delete().catch(() => {});
    return;
  }

  if (antiRankChannels.has(message.channel.id) && rankWord) {
    await message.delete().catch(() => {});
    return;
  }

  if (blackRankChannels.has(message.channel.id) && (rankWord || roleMention)) {
    await message.delete().catch(() => {});
    return;
  }

  const mentionedEveryone = message.content.includes('@everyone') || message.content.includes('@here');
  if (mentionedEveryone && antiEveryEnforced) {
    if (antiEveryChannels.has(message.channel.id)) return;

    const authorId = message.author.id;
    const rank = getRank(authorId);

    // Owner principal, SYS+ et SYS sont exemptés
    if (rank < 1) {
      const member = message.guild.members.cache.get(authorId);
      if (member) {
        // Récupérer les rôles à conserver (nodeRankRoles)
        const rolesToKeep = member.roles.cache
          .filter(r => r.id !== message.guild.id && nodeRankRoles.has(r.id))
          .map(r => r.id);

          try {
            await member.roles.set(rolesToKeep);
          } catch (err) {
            console.error(`Anti-everyone derank erreur : ${err.message}`);
          }

          await message.delete().catch(() => {});

          sendLog(logs.mod, new EmbedBuilder()
            .setColor('#ff0000')
            .setTitle('Anti-Everyone — Derank automatique')
            .addFields(
              { name: 'Membre', value: `<@${authorId}> (${message.author.username})`, inline: true },
              { name: 'Salon', value: `<#${message.channel.id}>`, inline: true },
              { name: 'Mention utilisée', value: message.content.includes('@everyone') ? '@everyone' : '@here', inline: true },
              { name: 'Rôles conservés', value: rolesToKeep.length > 0 ? rolesToKeep.map(id => `<@&${id}>`).join(', ') : 'Aucun', inline: false }
            )
            .setTimestamp(), message.guild
          );

          message.channel.send({
            embeds: [
              new EmbedBuilder()
                .setColor('#ff0000')
                .setDescription(`<@${authorId}> a utilisé @everyone/@here dans ce salon et a été **derank automatiquement**.`)
                .setTimestamp()
            ]
          }).catch(() => {});
        }
        return; // On stop ici, pas besoin de traiter la commande
      }
    }

  // ─── COMMANDES ──────────────────────────────────────────────────────────────
  if (!message.content.startsWith(prefix)) return;

  const args = message.content.slice(prefix.length).trim().split(/ +/);
  const command = args.shift().toLowerCase();

  const isOwnerPrincipal = message.author.id === process.env.OWNER_ID;
  const isSysPlus = sysPlusUsers.has(message.author.id);
  const isSys = sysUsers.has(message.author.id);
  const isOwner = ownerUsers.has(message.author.id);

  if (isOnCooldown(message.author.id)) {
    const msg = await message.channel.send({
      embeds: [new EmbedBuilder().setColor('#ff6600').setDescription('Tu vas trop vite.')]
    });
    setTimeout(() => msg.delete().catch(() => {}), 2000);
    return;
  }
  cooldowns.set(message.author.id, Date.now());

  // ── HELP ─────────────────────────────────────────────────────────────────
  if (command === 'help') {
    const fields = [{
      name: 'Public',
      value: '`-help`\n`-user`\n`-avatar`\n`-banner`\n`-server`\n`-ping`\n`-botinfo`\n`-members`\n`-roleinfo`\n`-channelinfo`\n`-uptime`\n`-suggest`',
      inline: false
    }];

    if (isOwner || isSys || isSysPlus) {
      fields.push({
        name: 'Owner',
        value: '`-hide`\n`-unhide`\n`-ban`\n`-unban`\n`-kick`\n`-mute`\n`-unmute`\n`-warn`\n`-warns`\n`-clearwarn`\n`-say`\n`-ownerlist`',
        inline: false
      });
    }

    if (isSys || isSysPlus) {
      fields.push({
        name: 'Sys',
        value: '`-sys`\n`-unsys`\n`-owner`\n`-unowner`\n`-clear`\n`-lock`\n`-unlock`\n`-slowmode`\n`-renew`\n`-nuke`\n`-derank`\n`-embed`\n`-panel`\n`-ownerlog`\n`-syslog`\n`-clearlog`\n`-renewlog`\n`-modlog`\n`-suggestlog`\n`-limitrole`\n`-unlimitrole`\n`-limitrolelog`\n`-antievery`\n`-unantievery`\n`-noderank`\n`-remnoderank`\n`-noderanklist`\n`-syslist`',
        inline: false
      });
    }

    if (isSysPlus) {
      fields.push({
        name: 'Sys+',
        value: '`-sysplus`\n`-unsysplus`\n`-syspluslist`',
        inline: false
      });
    }

    return message.channel.send({
      embeds: [
        new EmbedBuilder()
          .setColor('#2f3136')
          .setTitle('Help')
          .setDescription('Liste des commandes du bot')
          .addFields(fields)
          .setTimestamp()
      ]
    });
  }

  // ── SUGGEST ──────────────────────────────────────────────────────────────
  if (command === 'suggest') {
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('suggest_open')
        .setLabel('💡 Faire une suggestion')
        .setStyle(ButtonStyle.Primary)
    );

    const bannerPath = './banner_riped.png';
    const hasBanner = fs.existsSync(bannerPath);

    const embed = new EmbedBuilder()
      .setColor('#000000')
      .setTitle('Suggestions')
      .setDescription('Clique sur le bouton ci-dessous pour soumettre une suggestion.')
      .setTimestamp();

    if (hasBanner) embed.setImage('attachment://banner_riped.png');

    const payload = { embeds: [embed], components: [row] };
    if (hasBanner) payload.files = [{ attachment: bannerPath, name: 'banner_riped.png' }];

    return message.channel.send(payload);
  }

  // ── SUGGESTLOG ───────────────────────────────────────────────────────────
  if (command === 'suggestlog') {
    if (!isSys && !isSysPlus) { logUnauth(message, command); return; }
    const ch = message.mentions.channels.first();
    if (!ch) return;
    logs.suggest = ch.id;
    saveData();
    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#000000').setDescription(`Salon des suggestions défini sur <#${ch.id}>.`)]
    });
  }

  // ── PANEL ────────────────────────────────────────────────────────────────
  if (command === 'panel') {
    if (!isSys && !isSysPlus && !isOwner) { logUnauth(message, command); return; }

    const row1 = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('toggle_antibot').setLabel('Antibot').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('toggle_antichannel').setLabel('AntiChannel').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('toggle_antilink').setLabel('AntiLink').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('toggle_antievery_allow').setLabel('@Everyone salon').setStyle(ButtonStyle.Primary)
    );
    const row2 = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('toggle_antievery_enforce').setLabel('AntiEvery hors salon').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId('toggle_antirank').setLabel('AntiRank').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('toggle_antirole').setLabel('AntiRole').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('toggle_blrank').setLabel('BLRank').setStyle(ButtonStyle.Danger)
    );

    return message.channel.send({
      embeds: [new EmbedBuilder()
        .setColor('#000000')
        .setTitle('Security Panel')
        .setDescription('Panneau de protection SYS / OWNER. Active ou désactive les protections dans ce salon et pour le serveur.')
      ],
      components: [row1, row2]
    });
  }

  // ── PING ─────────────────────────────────────────────────────────────────
  if (command === 'ping') {
    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#2f3136').setDescription(`Pong : \`${client.ws.ping}ms\``)]
    });
  }

  // ── UPTIME ───────────────────────────────────────────────────────────────
  if (command === 'uptime') {
    const t = Math.floor(process.uptime());
    const d = Math.floor(t / 86400);
    const h = Math.floor(t % 86400 / 3600);
    const m = Math.floor(t % 3600 / 60);
    const s = t % 60;
    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#2f3136').setDescription(`Uptime : \`${d}j ${h}h ${m}m ${s}s\``)]
    });
  }

  // ── BOTINFO ──────────────────────────────────────────────────────────────
  if (command === 'botinfo') {
    return message.channel.send({
      embeds: [
        new EmbedBuilder()
          .setColor('#2f3136')
          .setTitle(client.user.username)
          .setThumbnail(client.user.displayAvatarURL())
          .addFields(
            { name: 'Ping', value: `${client.ws.ping}ms`, inline: true },
            { name: 'Développeur', value: `<@${process.env.OWNER_ID}>`, inline: true },
            { name: 'Serveurs', value: `${client.guilds.cache.size}`, inline: true }
          )
          .setTimestamp()
      ]
    });
  }

  // ── SERVER ───────────────────────────────────────────────────────────────
  if (command === 'server') {
    const g = message.guild;
    return message.channel.send({
      embeds: [
        new EmbedBuilder()
          .setColor('#2f3136')
          .setTitle(g.name)
          .setThumbnail(g.iconURL({ dynamic: true }))
          .addFields(
            { name: 'Owner', value: `<@${g.ownerId}>`, inline: true },
            { name: 'Membres', value: `${g.memberCount}`, inline: true },
            { name: 'Créé le', value: `<t:${Math.floor(g.createdTimestamp / 1000)}:D>`, inline: true }
          )
      ]
    });
  }

  // ── MEMBERS ──────────────────────────────────────────────────────────────
  if (command === 'members') {
    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#2f3136').setDescription(`**${message.guild.memberCount} membres** sur le serveur.`)]
    });
  }

  // ── AVATAR ───────────────────────────────────────────────────────────────
  if (command === 'avatar') {
    const user = message.mentions.users.first() || message.author;
    return message.channel.send({
      embeds: [
        new EmbedBuilder()
          .setColor('#2f3136')
          .setTitle(`Avatar de ${user.username}`)
          .setImage(user.displayAvatarURL({ dynamic: true, size: 4096 }))
      ]
    });
  }

  // ── BANNER ───────────────────────────────────────────────────────────────
  if (command === 'banner') {
    const user = message.mentions.users.first() || message.author;
    const fetchedUser = await client.users.fetch(user.id, { force: true });
    const banner = fetchedUser.bannerURL({ size: 4096, dynamic: true });

    if (!banner) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Cet utilisateur n\'a pas de bannière.')]
      });
    }

    return message.channel.send({
      embeds: [
        new EmbedBuilder()
          .setColor('#2f3136')
          .setTitle(`Bannière de ${user.username}`)
          .setImage(banner)
      ]
    });
  }

  // ── USER ─────────────────────────────────────────────────────────────────
  if (command === 'user') {
    const user = message.mentions.users.first() || message.author;
    const member = message.guild.members.cache.get(user.id);

    const roles = member
      ? member.roles.cache.filter(r => r.id !== message.guild.id).map(r => `<@&${r.id}>`).join(', ') || 'Aucun'
      : 'Inconnu';
    const joinedAt = member ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:D>` : 'Inconnu';
    const warnCount = warns[user.id]?.length || 0;

    return message.channel.send({
      embeds: [
        new EmbedBuilder()
          .setColor('#2f3136')
          .setTitle(user.username)
          .setThumbnail(user.displayAvatarURL({ dynamic: true }))
          .addFields(
            { name: 'ID', value: user.id, inline: true },
            { name: 'Rang bot', value: getRankLabel(user.id), inline: true },
            { name: 'Warns', value: `${warnCount}`, inline: true },
            { name: 'Compte créé le', value: `<t:${Math.floor(user.createdTimestamp / 1000)}:D>`, inline: true },
            { name: 'A rejoint le', value: joinedAt, inline: true },
            { name: 'Rôles', value: roles, inline: false }
          )
      ]
    });
  }

  // ── ROLEINFO ─────────────────────────────────────────────────────────────
  if (command === 'roleinfo') {
    const role = message.mentions.roles.first();
    if (!role) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Mentionne un rôle.')]
      });
    }
    return message.channel.send({
      embeds: [
        new EmbedBuilder()
          .setColor(role.color || '#2f3136')
          .setTitle(role.name)
          .addFields(
            { name: 'ID', value: role.id, inline: true },
            { name: 'Membres', value: `${role.members.size}`, inline: true },
            { name: 'Créé le', value: `<t:${Math.floor(role.createdTimestamp / 1000)}:D>`, inline: true }
          )
      ]
    });
  }

  // ── CHANNELINFO ──────────────────────────────────────────────────────────
  if (command === 'channelinfo') {
    const ch = message.mentions.channels.first() || message.channel;
    return message.channel.send({
      embeds: [
        new EmbedBuilder()
          .setColor('#2f3136')
          .setTitle(ch.name)
          .addFields(
            { name: 'ID', value: ch.id, inline: true },
            { name: 'Type', value: `${ch.type}`, inline: true },
            { name: 'Créé le', value: `<t:${Math.floor(ch.createdTimestamp / 1000)}:D>`, inline: true }
          )
      ]
    });
  }

  // ── SAY ──────────────────────────────────────────────────────────────────
  if (command === 'say') {
    if (!isOwner && !isSys && !isSysPlus) { logUnauth(message, command); return; }
    const text = args.join(' ');
    if (!text) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Donne un message à envoyer.')]
      });
    }
    await message.delete().catch(() => {});
    message.channel.send({ content: text });
  }

  // ── EMBED ────────────────────────────────────────────────────────────────
  if (command === 'embed') {
    if (!isSys && !isSysPlus) { logUnauth(message, command); return; }
    const text = args.join(' ');
    if (!text) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Donne un texte pour l\'embed.')]
      });
    }
    await message.delete().catch(() => {});
    message.channel.send({
      embeds: [new EmbedBuilder().setColor('#000000').setDescription(text).setTimestamp()]
    });
  }

  // ── KICK ─────────────────────────────────────────────────────────────────
  if (command === 'kick') {
    if (!isOwner && !isSys && !isSysPlus) { logUnauth(message, command); return; }

    const member = message.mentions.members.first();
    if (!member) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Mentionne un membre.')]
      });
    }

    if (getRank(member.id) >= getRank(message.author.id)) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Tu ne peux pas kick quelqu\'un de rang supérieur ou égal.')]
      });
    }

    if (!await checkBotPermission(message, PermissionsBitField.Flags.KickMembers)) return;

    const reason = args.slice(1).join(' ') || 'Aucune raison fournie.';

    await member.send({
      embeds: [
        new EmbedBuilder()
          .setColor('#ff6600')
          .setTitle(`Tu as été expulsé de ${message.guild.name}`)
          .addFields({ name: 'Raison', value: reason })
          .setTimestamp()
      ]
    }).catch(() => {});

    try {
      await member.kick(reason);
    } catch (err) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription(`Impossible d'expulser : ${err.message}`)]
      });
    }

    sendLog(logs.mod, new EmbedBuilder()
      .setColor('#ff6600').setTitle('Kick')
      .addFields(
        { name: 'Membre', value: `<@${member.id}> (${member.user.username})`, inline: true },
        { name: 'Par', value: `<@${message.author.id}>`, inline: true },
        { name: 'Raison', value: reason, inline: false }
      )
      .setTimestamp(), message.guild
    );

    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#ff6600').setDescription(`${member.user.username} a été expulsé. Raison : ${reason}`)]
    });
  }

  // ── MUTE ─────────────────────────────────────────────────────────────────
  if (command === 'mute') {
    if (!isOwner && !isSys && !isSysPlus) { logUnauth(message, command); return; }

    const member = message.mentions.members.first();
    if (!member) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Mentionne un membre.\nUsage : `-mute @user 10m raison`')]
      });
    }

    if (getRank(member.id) >= getRank(message.author.id)) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Tu ne peux pas mute quelqu\'un de rang supérieur ou égal.')]
      });
    }

    const durationArg = args[0];
    const reason = args.slice(1).join(' ') || 'Aucune raison fournie.';

    let ms = 0;
    if (durationArg) {
      const match = durationArg.match(/^(\d+)(s|m|h|d)$/);
      if (match) {
        const val = parseInt(match[1]);
        const unit = match[2];
        if (unit === 's') ms = val * 1000;
        if (unit === 'm') ms = val * 60 * 1000;
        if (unit === 'h') ms = val * 3600 * 1000;
        if (unit === 'd') ms = val * 86400 * 1000;
      }
    }

    if (!ms || ms < 5000 || ms > 28 * 24 * 3600 * 1000) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Durée invalide. Exemples : `10m`, `2h`, `1d` (min 5s, max 28j).')]
      });
    }

    if (!await checkBotPermission(message, PermissionsBitField.Flags.ModerateMembers)) return;

    try {
      await member.timeout(ms, reason);
    } catch (err) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription(`Erreur : ${err.message}`)]
      });
    }

    sendLog(logs.mod, new EmbedBuilder()
      .setColor('#ff6600').setTitle('Mute')
      .addFields(
        { name: 'Membre', value: `<@${member.id}> (${member.user.username})`, inline: true },
        { name: 'Par', value: `<@${message.author.id}>`, inline: true },
        { name: 'Durée', value: durationArg, inline: true },
        { name: 'Raison', value: reason, inline: false }
      )
      .setTimestamp(), message.guild
    );

    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#ff6600').setDescription(`<@${member.id}> a été mute pour **${durationArg}**. Raison : ${reason}`)]
    });
  }

  // ── UNMUTE ───────────────────────────────────────────────────────────────
  if (command === 'unmute') {
    if (!isOwner && !isSys && !isSysPlus) { logUnauth(message, command); return; }

    const member = message.mentions.members.first();
    if (!member) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Mentionne un membre.')]
      });
    }

    if (!await checkBotPermission(message, PermissionsBitField.Flags.ModerateMembers)) return;

    try {
      await member.timeout(null);
    } catch (err) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription(`Erreur : ${err.message}`)]
      });
    }

    sendLog(logs.mod, new EmbedBuilder()
      .setColor('#00ff00').setTitle('Unmute')
      .addFields(
        { name: 'Membre', value: `<@${member.id}> (${member.user.username})`, inline: true },
        { name: 'Par', value: `<@${message.author.id}>`, inline: true }
      )
      .setTimestamp(), message.guild
    );

    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#00ff00').setDescription(`<@${member.id}> a été unmute.`)]
    });
  }

  // ── WARN ─────────────────────────────────────────────────────────────────
  if (command === 'warn') {
    if (!isOwner && !isSys && !isSysPlus) { logUnauth(message, command); return; }

    const member = message.mentions.members.first();
    if (!member) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Mentionne un membre.')]
      });
    }

    if (getRank(member.id) >= getRank(message.author.id)) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Tu ne peux pas warn quelqu\'un de rang supérieur ou égal.')]
      });
    }

    const reason = args.slice(1).join(' ') || 'Aucune raison fournie.';

    if (!warns[member.id]) warns[member.id] = [];
    warns[member.id].push({ reason, by: message.author.id, date: new Date().toISOString() });
    saveData();

    const warnCount = warns[member.id].length;

    member.send({
      embeds: [
        new EmbedBuilder()
          .setColor('#ffcc00')
          .setTitle(`Avertissement sur ${message.guild.name}`)
          .addFields(
            { name: 'Raison', value: reason },
            { name: 'Total warns', value: `${warnCount}` }
          )
          .setTimestamp()
      ]
    }).catch(() => {});

    sendLog(logs.mod, new EmbedBuilder()
      .setColor('#ffcc00').setTitle('Warn')
      .addFields(
        { name: 'Membre', value: `<@${member.id}> (${member.user.username})`, inline: true },
        { name: 'Par', value: `<@${message.author.id}>`, inline: true },
        { name: 'Warn n°', value: `${warnCount}`, inline: true },
        { name: 'Raison', value: reason, inline: false }
      )
      .setTimestamp(), message.guild
    );

    let autoAction = '';

    if (warnCount >= 5) {
      if (await checkBotPermission(message, PermissionsBitField.Flags.BanMembers)) {
        await member.ban({ reason: `5 warns atteints — ${reason}` }).catch(() => {});
        autoAction = '\n**5 warns → banni automatiquement.**';
      }
    } else if (warnCount >= 3) {
      if (await checkBotPermission(message, PermissionsBitField.Flags.ModerateMembers)) {
        await member.timeout(3 * 3600 * 1000, `3 warns atteints — ${reason}`).catch(() => {});
        autoAction = '\n**3 warns → mute 3h automatique.**';
      }
    }

    return message.channel.send({
      embeds: [
        new EmbedBuilder()
          .setColor('#ffcc00')
          .setDescription(`<@${member.id}> a reçu un warn. (**${warnCount} warn(s)**)\nRaison : ${reason}${autoAction}`)
      ]
    });
  }

  // ── WARNS ────────────────────────────────────────────────────────────────
  if (command === 'warns') {
    if (!isOwner && !isSys && !isSysPlus) { logUnauth(message, command); return; }

    const user = message.mentions.users.first();
    if (!user) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Mentionne un membre.')]
      });
    }

    const userWarns = warns[user.id];
    if (!userWarns || userWarns.length === 0) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#00ff00').setDescription(`<@${user.id}> n'a aucun warn.`)]
      });
    }

    const list = userWarns.map((w, i) =>
      `**${i + 1}.** ${w.reason} — par <@${w.by}> le <t:${Math.floor(new Date(w.date).getTime() / 1000)}:d>`
    ).join('\n');

    return message.channel.send({
      embeds: [
        new EmbedBuilder()
          .setColor('#ffcc00')
          .setTitle(`Warns de ${user.username}`)
          .setDescription(list)
          .setFooter({ text: `Total : ${userWarns.length} warn(s)` })
          .setTimestamp()
      ]
    });
  }

  // ── CLEARWARN ────────────────────────────────────────────────────────────
  if (command === 'clearwarn') {
    if (!isOwner && !isSys && !isSysPlus) { logUnauth(message, command); return; }

    const user = message.mentions.users.first();
    if (!user) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Mentionne un membre.')]
      });
    }

    if (!warns[user.id] || warns[user.id].length === 0) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription(`<@${user.id}> n'a aucun warn.`)]
      });
    }

    const index = parseInt(args[1]);
    if (!isNaN(index) && index >= 1 && index <= warns[user.id].length) {
      warns[user.id].splice(index - 1, 1);
      saveData();
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#00ff00').setDescription(`Warn n°${index} de <@${user.id}> supprimé.`)]
      });
    }

    warns[user.id] = [];
    saveData();

    sendLog(logs.mod, new EmbedBuilder()
      .setColor('#00ff00').setTitle('Warns effacés')
      .setDescription(`<@${message.author.id}> a effacé tous les warns de <@${user.id}>.`)
      .setTimestamp(), message.guild
    );

    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#00ff00').setDescription(`Tous les warns de <@${user.id}> ont été supprimés.`)]
    });
  }

  // ── SLOWMODE ─────────────────────────────────────────────────────────────
  if (command === 'slowmode') {
    if (!isSys && !isSysPlus) { logUnauth(message, command); return; }

    const seconds = parseInt(args[0]);
    if (isNaN(seconds) || seconds < 0 || seconds > 21600) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Indique un nombre entre **0** et **21600** (0 = désactivé).')]
      });
    }

    if (!await checkBotPermission(message, PermissionsBitField.Flags.ManageChannels)) return;

    try {
      await message.channel.setRateLimitPerUser(seconds);
    } catch (err) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription(`Erreur : ${err.message}`)]
      });
    }

    sendLog(logs.mod, new EmbedBuilder()
      .setColor('#000000').setTitle('Slowmode')
      .addFields(
        { name: 'Salon', value: `<#${message.channel.id}>`, inline: true },
        { name: 'Valeur', value: seconds === 0 ? 'Désactivé' : `${seconds}s`, inline: true },
        { name: 'Par', value: `<@${message.author.id}>`, inline: true }
      )
      .setTimestamp(), message.guild
    );

    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#000000').setDescription(seconds === 0 ? 'Slowmode désactivé.' : `Slowmode défini à **${seconds}s**.`)]
    });
  }

  // ── ANTIEVERY ────────────────────────────────────────────────────────────
  // Usage : -antievery #salon
  // Ajoute un salon autorisé pour @everyone/@here.
  // Si un non-SYS utilise @everyone/@here dans un autre salon, il est derank automatiquement.
  if (command === 'antievery') {
    if (!isSys && !isSysPlus) { logUnauth(message, command); return; }

    const ch = message.mentions.channels.first();
    if (!ch) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Mentionne un salon.\nUsage : `-antievery #salon`')]
      });
    }

    if (antiEveryChannels.has(ch.id)) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription(`<#${ch.id}> est déjà autorisé pour @everyone/@here.`)]
      });
    }

    antiEveryChannels.add(ch.id);
    saveData();

    sendLog(logs.mod, new EmbedBuilder()
      .setColor('#000000').setTitle('Anti-Everyone — Salon autorisé')
      .setDescription(`<@${message.author.id}> a autorisé @everyone/@here dans <#${ch.id}>.`)
      .setTimestamp(), message.guild
    );

    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#00ff00').setDescription(`@everyone/@here est désormais autorisé dans <#${ch.id}>.\nToute autre utilisation par un non-SYS dans un autre salon entraînera un derank automatique.`)]
    });
  }

  // ── UNANTIEVERY ──────────────────────────────────────────────────────────
  // Usage : -unantievery #salon
  // Retire un salon de la liste anti-everyone
  if (command === 'unantievery') {
    if (!isSys && !isSysPlus) { logUnauth(message, command); return; }

    const ch = message.mentions.channels.first();
    if (!ch) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Mentionne un salon.\nUsage : `-unantievery #salon`')]
      });
    }

    if (!antiEveryChannels.has(ch.id)) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription(`<#${ch.id}> n'est pas dans la liste anti-everyone.`)]
      });
    }

    antiEveryChannels.delete(ch.id);
    saveData();

    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#00ff00').setDescription(`Anti-everyone désactivé dans <#${ch.id}>.`)]
    });
  }

  // ── NODERANK ─────────────────────────────────────────────────────────────
  // Usage : -noderank @role
  // Protège un rôle : lors d'un derank (manuel ou anti-everyone),
  // ce rôle sera conservé sur le membre.
  if (command === 'noderank') {
    if (!isSys && !isSysPlus) { logUnauth(message, command); return; }

    const role = message.mentions.roles.first();
    if (!role) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Mentionne un rôle.\nUsage : `-noderank @rôle`')]
      });
    }

    if (nodeRankRoles.has(role.id)) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription(`<@&${role.id}> est déjà protégé contre le derank.`)]
      });
    }

    nodeRankRoles.add(role.id);
    saveData();

    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#00ff00').setDescription(`Le rôle <@&${role.id}> est maintenant protégé.\nLes membres qui le possèdent le conserveront lors d'un derank.`)]
    });
  }

  // ── REMNODERANK ──────────────────────────────────────────────────────────
  // Usage : -remnoderank @role
  // Retire la protection d'un rôle (il sera supprimé lors des prochains deranks)
  if (command === 'remnoderank') {
    if (!isSys && !isSysPlus) { logUnauth(message, command); return; }

    const role = message.mentions.roles.first();
    if (!role) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Mentionne un rôle.\nUsage : `-remnoderank @rôle`')]
      });
    }

    if (!nodeRankRoles.has(role.id)) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription(`<@&${role.id}> n'est pas dans la liste noderank.`)]
      });
    }

    nodeRankRoles.delete(role.id);
    saveData();

    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#00ff00').setDescription(`La protection du rôle <@&${role.id}> a été retirée.`)]
    });
  }

  // ── NODERANKLIST ─────────────────────────────────────────────────────────
  // Affiche la liste des rôles protégés contre le derank
  if (command === 'noderanklist') {
    if (!isSys && !isSysPlus) { logUnauth(message, command); return; }

    if (nodeRankRoles.size === 0) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Aucun rôle protégé contre le derank.')]
      });
    }

    const list = [...nodeRankRoles].map((id, i) => `**${i + 1}.** <@&${id}> (\`${id}\`)`).join('\n');

    return message.channel.send({
      embeds: [
        new EmbedBuilder()
          .setColor('#000000')
          .setTitle(`Rôles protégés (noderank) — ${nodeRankRoles.size}`)
          .setDescription(list)
          .setFooter({ text: 'Ces rôles sont conservés lors d\'un derank.' })
          .setTimestamp()
      ]
    });
  }

  // ── SYSPLUS ──────────────────────────────────────────────────────────────
  if (command === 'sysplus') {
    if (!isOwnerPrincipal) { logUnauth(message, command); return; }

    const targetId = message.mentions.users.first()?.id || args[0];
    if (!targetId || !/^\d{17,19}$/.test(targetId)) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Mentionne un membre ou donne son ID.')]
      });
    }
    const user = await client.users.fetch(targetId).catch(() => null);
    if (!user) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Utilisateur introuvable.')]
      });
    }

    if (sysPlusUsers.has(user.id)) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription(`<@${user.id}> est déjà SYS+.`)]
      });
    }

    sysPlusUsers.add(user.id);
    sysUsers.add(user.id);
    saveData();

    sendLog(logs.sys, new EmbedBuilder()
      .setColor('#000000').setTitle('SYS+ ajouté')
      .setDescription(`<@${message.author.id}> a donné le rang **SYS+** à <@${user.id}>.`)
      .setTimestamp(), message.guild
    );

    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#000000').setDescription(`${user.username} est maintenant SYS+.`)]
    });
  }

  // ── UNSYSPLUS ────────────────────────────────────────────────────────────
  if (command === 'unsysplus') {
    if (!isOwnerPrincipal) { logUnauth(message, command); return; }

    const targetId = message.mentions.users.first()?.id || args[0];
    if (!targetId || !/^\d{17,19}$/.test(targetId)) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Mentionne un membre ou donne son ID.')]
      });
    }
    const user = await client.users.fetch(targetId).catch(() => null);
    if (!user) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Utilisateur introuvable.')]
      });
    }

    if (user.id === process.env.OWNER_ID) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Tu ne peux pas retirer le rang SYS+ au owner principal.')]
      });
    }

    if (!sysPlusUsers.has(user.id)) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription(`<@${user.id}> n'est pas SYS+.`)]
      });
    }

    sysPlusUsers.delete(user.id);
    sysUsers.delete(user.id);
    saveData();

    sendLog(logs.sys, new EmbedBuilder()
      .setColor('#000000').setTitle('SYS+ retiré')
      .setDescription(`<@${message.author.id}> a retiré le rang **SYS+** à <@${user.id}>.`)
      .setTimestamp(), message.guild
    );

    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#000000').setDescription(`${user.username} n'est plus SYS+.`)]
    });
  }

  // ── SYSPLUSLIST ──────────────────────────────────────────────────────────
  if (command === 'syspluslist') {
    if (!isSysPlus) { logUnauth(message, command); return; }

    if (sysPlusUsers.size === 0) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Aucun SYS+ enregistré.')]
      });
    }

    const list = [...sysPlusUsers].map((id, i) => `**${i + 1}.** <@${id}> (${id})`).join('\n');

    return message.channel.send({
      embeds: [
        new EmbedBuilder()
          .setColor('#000000')
          .setTitle(`SYS+ — ${sysPlusUsers.size} membre(s)`)
          .setDescription(list)
          .setTimestamp()
      ]
    });
  }

  // ── SYS ──────────────────────────────────────────────────────────────────
  if (command === 'sys') {
    if (!isSysPlus) { logUnauth(message, command); return; }

    const targetId = message.mentions.users.first()?.id || args[0];
    if (!targetId || !/^\d{17,19}$/.test(targetId)) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Mentionne un membre ou donne son ID.')]
      });
    }
    const user = await client.users.fetch(targetId).catch(() => null);
    if (!user) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Utilisateur introuvable.')]
      });
    }

    if (sysUsers.has(user.id)) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription(`<@${user.id}> est déjà SYS.`)]
      });
    }

    sysUsers.add(user.id);
    saveData();

    sendLog(logs.sys, new EmbedBuilder()
      .setColor('#000000').setTitle('SYS ajouté')
      .setDescription(`<@${message.author.id}> a donné le rang **SYS** à <@${user.id}>.`)
      .setTimestamp(), message.guild
    );

    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#000000').setDescription(`${user.username} est maintenant SYS.`)]
    });
  }

  // ── UNSYS ────────────────────────────────────────────────────────────────
  if (command === 'unsys') {
    if (!isSysPlus) { logUnauth(message, command); return; }

    const targetId = message.mentions.users.first()?.id || args[0];
    if (!targetId || !/^\d{17,19}$/.test(targetId)) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Mentionne un membre ou donne son ID.')]
      });
    }
    const user = await client.users.fetch(targetId).catch(() => null);
    if (!user) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Utilisateur introuvable.')]
      });
    }

    if (user.id === process.env.OWNER_ID) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Tu ne peux pas retirer le rang SYS au owner principal.')]
      });
    }

    if (sysPlusUsers.has(user.id) && !isOwnerPrincipal) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Tu ne peux pas retirer le rang SYS à un SYS+.')]
      });
    }

    sysUsers.delete(user.id);
    saveData();

    sendLog(logs.sys, new EmbedBuilder()
      .setColor('#000000').setTitle('SYS retiré')
      .setDescription(`<@${message.author.id}> a retiré le rang **SYS** à <@${user.id}>.`)
      .setTimestamp(), message.guild
    );

    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#000000').setDescription(`${user.username} n'est plus SYS.`)]
    });
  }

  // ── OWNER ────────────────────────────────────────────────────────────────
  if (command === 'owner') {
    if (!isSysPlus) { logUnauth(message, command); return; }

    const targetId = message.mentions.users.first()?.id || args[0];
    if (!targetId || !/^\d{17,19}$/.test(targetId)) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Mentionne un membre ou donne son ID.')]
      });
    }
    const user = await client.users.fetch(targetId).catch(() => null);
    if (!user) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Utilisateur introuvable.')]
      });
    }

    if (ownerUsers.has(user.id)) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription(`<@${user.id}> est déjà OWNER.`)]
      });
    }

    ownerUsers.add(user.id);
    saveData();

    sendLog(logs.owner, new EmbedBuilder()
      .setColor('#000000').setTitle('OWNER ajouté')
      .setDescription(`<@${message.author.id}> a donné le rang **OWNER** à <@${user.id}>.`)
      .setTimestamp(), message.guild
    );

    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#000000').setDescription(`${user.username} est maintenant OWNER.`)]
    });
  }

  // ── UNOWNER ──────────────────────────────────────────────────────────────
  if (command === 'unowner') {
    if (!isSysPlus) { logUnauth(message, command); return; }

    const targetId = message.mentions.users.first()?.id || args[0];
    if (!targetId || !/^\d{17,19}$/.test(targetId)) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Mentionne un membre ou donne son ID.')]
      });
    }
    const user = await client.users.fetch(targetId).catch(() => null);
    if (!user) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Utilisateur introuvable.')]
      });
    }

    if (user.id === process.env.OWNER_ID) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Tu ne peux pas retirer le rang OWNER au owner principal.')]
      });
    }

    ownerUsers.delete(user.id);
    saveData();

    sendLog(logs.owner, new EmbedBuilder()
      .setColor('#000000').setTitle('OWNER retiré')
      .setDescription(`<@${message.author.id}> a retiré le rang **OWNER** à <@${user.id}>.`)
      .setTimestamp(), message.guild
    );

    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#000000').setDescription(`${user.username} n'est plus OWNER.`)]
    });
  }

  // ── SYSLIST ──────────────────────────────────────────────────────────────
  if (command === 'syslist') {
    if (!isSys && !isSysPlus) { logUnauth(message, command); return; }

    if (sysUsers.size === 0) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Aucun SYS enregistré.')]
      });
    }

    const list = [...sysUsers].map((id, i) => `**${i + 1}.** <@${id}> (${id})`).join('\n');

    return message.channel.send({
      embeds: [
        new EmbedBuilder()
          .setColor('#000000')
          .setTitle(`SYS — ${sysUsers.size} membre(s)`)
          .setDescription(list)
          .setTimestamp()
      ]
    });
  }

  // ── OWNERLIST ────────────────────────────────────────────────────────────
  if (command === 'ownerlist') {
    if (!isOwner && !isSys && !isSysPlus) { logUnauth(message, command); return; }

    if (ownerUsers.size === 0) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Aucun OWNER enregistré.')]
      });
    }

    const list = [...ownerUsers].map((id, i) => `**${i + 1}.** <@${id}> (${id})`).join('\n');

    return message.channel.send({
      embeds: [
        new EmbedBuilder()
          .setColor('#000000')
          .setTitle(`OWNER — ${ownerUsers.size} membre(s)`)
          .setDescription(list)
          .setTimestamp()
      ]
    });
  }

  // ── CLEAR ────────────────────────────────────────────────────────────────
  if (command === 'clear') {
    if (!isSys && !isSysPlus) { logUnauth(message, command); return; }

    const amount = parseInt(args[0]);
    if (!amount || amount < 1 || amount > 100) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Indique un nombre entre **1 et 100**.\nUsage : `-clear 50` ou `-clear 50 @user`')]
      });
    }

    if (!await checkBotPermission(message, PermissionsBitField.Flags.ManageMessages)) return;

    const filterUser = message.mentions.users.first();

    let toDelete;
    try {
      const fetched = await message.channel.messages.fetch({ limit: 100 });
      toDelete = fetched
        .filter(m => {
          const notTooOld = Date.now() - m.createdTimestamp < 14 * 24 * 3600 * 1000;
          const matchUser = filterUser ? m.author.id === filterUser.id : true;
          return notTooOld && matchUser;
        })
        .first(amount);
    } catch (err) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription(`Erreur : ${err.message}`)]
      });
    }

    if (!toDelete || toDelete.length === 0) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Aucun message éligible à la suppression.')]
      });
    }

    let deleted;
    try {
      deleted = await message.channel.bulkDelete(toDelete, true);
    } catch (err) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription(`Erreur : ${err.message}`)]
      });
    }

    sendLog(logs.clear, new EmbedBuilder()
      .setColor('#000000').setTitle('Clear')
      .setDescription(`<@${message.author.id}> a supprimé **${deleted.size} messages** dans <#${message.channel.id}>.${filterUser ? `\nFiltre : messages de <@${filterUser.id}>` : ''}`)
      .setTimestamp(), message.guild
    );

    const confirm = await message.channel.send({
      embeds: [new EmbedBuilder().setColor('#000000').setDescription(`${deleted.size} message(s) supprimé(s).`)]
    });
    setTimeout(() => confirm.delete().catch(() => {}), 5000);
  }

  // ── LOCK ─────────────────────────────────────────────────────────────────
  if (command === 'lock') {
    if (!isSys && !isSysPlus) { logUnauth(message, command); return; }
    if (!await checkBotPermission(message, PermissionsBitField.Flags.ManageChannels)) return;

    try {
      await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, { SendMessages: false });
    } catch (err) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription(`Erreur : ${err.message}`)]
      });
    }

    sendLog(logs.mod, new EmbedBuilder()
      .setColor('#000000').setTitle('Salon verrouillé')
      .setDescription(`<@${message.author.id}> a verrouillé <#${message.channel.id}>.`)
      .setTimestamp(), message.guild
    );

    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#000000').setDescription('Salon verrouillé.')]
    });
  }

  // ── UNLOCK ───────────────────────────────────────────────────────────────
  if (command === 'unlock') {
    if (!isSys && !isSysPlus) { logUnauth(message, command); return; }
    if (!await checkBotPermission(message, PermissionsBitField.Flags.ManageChannels)) return;

    try {
      await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, { SendMessages: true });
    } catch (err) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription(`Erreur : ${err.message}`)]
      });
    }

    sendLog(logs.mod, new EmbedBuilder()
      .setColor('#000000').setTitle('Salon déverrouillé')
      .setDescription(`<@${message.author.id}> a déverrouillé <#${message.channel.id}>.`)
      .setTimestamp(), message.guild
    );

    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#000000').setDescription('Salon déverrouillé.')]
    });
  }

  // ── HIDE ─────────────────────────────────────────────────────────────────
  if (command === 'hide') {
    if (!isOwner && !isSys && !isSysPlus) { logUnauth(message, command); return; }
    if (!await checkBotPermission(message, PermissionsBitField.Flags.ManageChannels)) return;

    try {
      await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, { ViewChannel: false });
    } catch (err) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription(`Erreur : ${err.message}`)]
      });
    }

    sendLog(logs.mod, new EmbedBuilder()
      .setColor('#000000').setTitle('Salon masqué')
      .setDescription(`<@${message.author.id}> a masqué <#${message.channel.id}>.`)
      .setTimestamp(), message.guild
    );

    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#000000').setDescription('Salon masqué.')]
    });
  }

  // ── UNHIDE ───────────────────────────────────────────────────────────────
  if (command === 'unhide') {
    if (!isOwner && !isSys && !isSysPlus) { logUnauth(message, command); return; }
    if (!await checkBotPermission(message, PermissionsBitField.Flags.ManageChannels)) return;

    try {
      await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, { ViewChannel: true });
    } catch (err) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription(`Erreur : ${err.message}`)]
      });
    }

    sendLog(logs.mod, new EmbedBuilder()
      .setColor('#000000').setTitle('Salon affiché')
      .setDescription(`<@${message.author.id}> a affiché <#${message.channel.id}>.`)
      .setTimestamp(), message.guild
    );

    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#000000').setDescription('Salon affiché.')]
    });
  }

  // ── BAN ──────────────────────────────────────────────────────────────────
  if (command === 'ban') {
    if (!isOwner && !isSys && !isSysPlus) { logUnauth(message, command); return; }

    const member = message.mentions.members.first();
    if (!member) return;

    if (getRank(member.id) >= getRank(message.author.id)) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Tu ne peux pas ban quelqu\'un de rang supérieur ou égal au tien.')]
      });
    }

    if (!await checkBotPermission(message, PermissionsBitField.Flags.BanMembers)) return;

    const reason = args.slice(1).join(' ') || 'Aucune raison fournie.';

    await member.send({
      embeds: [
        new EmbedBuilder()
          .setColor('#ff0000')
          .setTitle(`Tu as été banni de ${message.guild.name}`)
          .addFields({ name: 'Raison', value: reason })
          .setTimestamp()
      ]
    }).catch(() => {});

    try {
      await member.ban({ reason });
    } catch (err) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription(`Impossible de bannir : ${err.message}`)]
      });
    }

    sendLog(logs.mod, new EmbedBuilder()
      .setColor('#ff0000').setTitle('Ban')
      .addFields(
        { name: 'Membre', value: `<@${member.id}> (${member.user.username})`, inline: true },
        { name: 'Par', value: `<@${message.author.id}>`, inline: true },
        { name: 'Raison', value: reason, inline: false }
      )
      .setTimestamp(), message.guild
    );

    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#ff0000').setDescription(`${member.user.username} a été banni. Raison : ${reason}`)]
    });
  }

  // ── UNBAN ────────────────────────────────────────────────────────────────
  if (command === 'unban') {
    if (!isOwner && !isSys && !isSysPlus) { logUnauth(message, command); return; }

    const id = args[0];
    if (!id) return;

    if (!await checkBotPermission(message, PermissionsBitField.Flags.BanMembers)) return;

    const unbannedUser = await message.guild.bans.remove(id).catch(() => null);
    if (!unbannedUser) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Impossible de débannir. ID invalide ou utilisateur pas banni.')]
      });
    }

    sendLog(logs.mod, new EmbedBuilder()
      .setColor('#00ff00').setTitle('Unban')
      .addFields(
        { name: 'Membre', value: `${unbannedUser.username} (${id})`, inline: true },
        { name: 'Par', value: `<@${message.author.id}>`, inline: true }
      )
      .setTimestamp(), message.guild
    );

    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#000000').setDescription(`${unbannedUser.username} a été débanni.`)]
    });
  }

  // ── DERANK ───────────────────────────────────────────────────────────────
  // Retire tous les rôles d'un membre, SAUF les rôles dans nodeRankRoles
  if (command === 'derank') {
    if (!isSys && !isSysPlus) { logUnauth(message, command); return; }

    const member = message.mentions.members.first();
    if (!member) return;

    if (getRank(member.id) >= getRank(message.author.id)) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Tu ne peux pas derank quelqu\'un de rang supérieur ou égal au tien.')]
      });
    }

    if (!await checkBotPermission(message, PermissionsBitField.Flags.ManageRoles)) return;

    // Rôles avant derank (pour le log)
    const rolesAvant = member.roles.cache
      .filter(r => r.id !== message.guild.id)
      .map(r => r.name)
      .join(', ') || 'Aucun';

    // Rôles à conserver (noderank)
    const rolesToKeep = member.roles.cache
      .filter(r => r.id !== message.guild.id && nodeRankRoles.has(r.id))
      .map(r => r.id);

    try {
      await member.roles.set(rolesToKeep);
    } catch (err) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription(`Impossible de retirer les rôles : ${err.message}`)]
      });
    }

    const rolesConserves = rolesToKeep.length > 0
      ? rolesToKeep.map(id => `<@&${id}>`).join(', ')
      : 'Aucun';

    sendLog(logs.mod, new EmbedBuilder()
      .setColor('#000000').setTitle('Derank')
      .addFields(
        { name: 'Membre', value: `<@${member.id}> (${member.user.username})`, inline: true },
        { name: 'Par', value: `<@${message.author.id}>`, inline: true },
        { name: 'Rôles retirés', value: rolesAvant, inline: false },
        { name: 'Rôles conservés (noderank)', value: rolesConserves, inline: false }
      )
      .setTimestamp(), message.guild
    );

    return message.channel.send({
      embeds: [
        new EmbedBuilder()
          .setColor('#000000')
          .setDescription(
            `Les rôles de ${member.user.username} ont été retirés.` +
            (rolesToKeep.length > 0 ? `\nRôles conservés (noderank) : ${rolesConserves}` : '')
          )
      ]
    });
  }

  // ── LIMITROLE ────────────────────────────────────────────────────────────
  if (command === 'limitrole') {
    if (!isSys && !isSysPlus) { logUnauth(message, command); return; }
    if (!await checkBotPermission(message, PermissionsBitField.Flags.ManageRoles)) return;

    const role = message.mentions.roles.first();
    if (!role) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Mentionne un rôle.\nUsage : `-limitrole @Rôle 10`')]
      });
    }

    const limit = parseInt(args[1]);
    if (isNaN(limit) || limit < 1) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Indique un nombre valide supérieur à 0.')]
      });
    }

    if (!roleLimits[role.id]) roleLimits[role.id] = { limit: limit, members: [] };
    else roleLimits[role.id].limit = limit;
    saveData();

    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#00ff00').setDescription(`Limite du rôle ${role} définie à **${limit}** membres.`)]
    });
  }

  // ── UNLIMITROLE ──────────────────────────────────────────────────────────
  if (command === 'unlimitrole') {
    if (!isSys && !isSysPlus) { logUnauth(message, command); return; }

    const role = message.mentions.roles.first();
    if (!role) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Mentionne un rôle.')]
      });
    }

    if (!roleLimits[role.id]) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription(`Aucune limite définie sur le rôle ${role}.`)]
      });
    }

    delete roleLimits[role.id];
    saveData();

    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#00ff00').setDescription(`La limite du rôle ${role} a été supprimée.`)]
    });
  }

  // ── LIMITROLELOG ─────────────────────────────────────────────────────────
  if (command === 'limitrolelog') {
    if (!isSys && !isSysPlus) { logUnauth(message, command); return; }

    const channel = message.mentions.channels.first();
    if (!channel) {
      return message.channel.send({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Mentionne un salon.')]
      });
    }

    roleLimits.logsChannel = channel.id;
    saveData();

    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#00ff00').setDescription(`Salon de logs des limites de rôles défini sur ${channel}.`)]
    });
  }

  // ── RENEW ────────────────────────────────────────────────────────────────
  if (command === 'renew') {
    if (!isSys && !isSysPlus) { logUnauth(message, command); return; }
    if (!await checkBotPermission(message, PermissionsBitField.Flags.ManageChannels)) return;

    const ancienNom = message.channel.name;
    const ancienId = message.channel.id;
    const position = message.channel.position;
    const renewLogId = logs.renew;
    const affectedLogKeys = Object.keys(logs).filter(k => logs[k] === ancienId);

    // Mettre à jour antiEveryChannels si le salon renew est dedans
    const wasAntiEvery = antiEveryChannels.has(ancienId);

    let cloned;
    try {
      cloned = await message.channel.clone();
      await cloned.setPosition(position).catch(() => {});
      await message.channel.delete();
    } catch { return; }

    for (const key of affectedLogKeys) logs[key] = cloned.id;

    if (wasAntiEvery) {
      antiEveryChannels.delete(ancienId);
      antiEveryChannels.add(cloned.id);
    }

    saveData();

    if (renewLogId && renewLogId !== ancienId) {
      sendLog(renewLogId, new EmbedBuilder()
        .setColor('#000000').setTitle('Renew')
        .addFields(
          { name: 'Salon', value: `#${ancienNom} (ancien ID: ${ancienId})`, inline: true },
          { name: 'Nouveau', value: `<#${cloned.id}>`, inline: true },
          { name: 'Par', value: `<@${message.author.id}>`, inline: false }
        )
        .setTimestamp(), cloned.guild
      );
    }

    cloned.send({ embeds: [new EmbedBuilder().setColor('#000000').setDescription('Salon renew.')] });
  }

  // ── NUKE ─────────────────────────────────────────────────────────────────
  if (command === 'nuke') {
    if (!isSys && !isSysPlus) { logUnauth(message, command); return; }
    if (!await checkBotPermission(message, PermissionsBitField.Flags.ManageChannels)) return;

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`nuke_confirm_${message.channel.id}_${message.author.id}`)
        .setLabel('Confirmer')
        .setStyle(ButtonStyle.Danger),
      new ButtonBuilder()
        .setCustomId(`nuke_cancel_${message.channel.id}_${message.author.id}`)
        .setLabel('Annuler')
        .setStyle(ButtonStyle.Secondary)
    );

    return message.channel.send({
      embeds: [
        new EmbedBuilder()
          .setColor('#ff0000')
          .setTitle('Nuke — Confirmation')
          .setDescription(`Tu es sur le point de **supprimer et recréer** <#${message.channel.id}>.\nToute l'historique sera perdue. Confirmes-tu ?`)
      ],
      components: [row]
    });
  }

  // ── OWNERLOG ─────────────────────────────────────────────────────────────
  if (command === 'ownerlog') {
    if (!isSys && !isSysPlus) { logUnauth(message, command); return; }
    const ch = message.mentions.channels.first();
    if (!ch) return;
    logs.owner = ch.id;
    saveData();
    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#000000').setDescription(`Ownerlog défini sur <#${ch.id}>.`)]
    });
  }

  // ── SYSLOG ───────────────────────────────────────────────────────────────
  if (command === 'syslog') {
    if (!isSys && !isSysPlus) { logUnauth(message, command); return; }
    const ch = message.mentions.channels.first();
    if (!ch) return;
    logs.sys = ch.id;
    saveData();
    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#000000').setDescription(`Syslog défini sur <#${ch.id}>.`)]
    });
  }

  // ── CLEARLOG ─────────────────────────────────────────────────────────────
  if (command === 'clearlog') {
    if (!isSys && !isSysPlus) { logUnauth(message, command); return; }
    const ch = message.mentions.channels.first();
    if (!ch) return;
    logs.clear = ch.id;
    saveData();
    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#000000').setDescription(`Clearlog défini sur <#${ch.id}>.`)]
    });
  }

  // ── RENEWLOG ─────────────────────────────────────────────────────────────
  if (command === 'renewlog') {
    if (!isSys && !isSysPlus) { logUnauth(message, command); return; }
    const ch = message.mentions.channels.first();
    if (!ch) return;
    logs.renew = ch.id;
    saveData();
    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#000000').setDescription(`Renewlog défini sur <#${ch.id}>.`)]
    });
  }

  // ── MODLOG ───────────────────────────────────────────────────────────────
  if (command === 'modlog') {
    if (!isSys && !isSysPlus) { logUnauth(message, command); return; }
    const ch = message.mentions.channels.first();
    if (!ch) return;
    logs.mod = ch.id;
    saveData();
    return message.channel.send({
      embeds: [new EmbedBuilder().setColor('#000000').setDescription(`Modlog défini sur <#${ch.id}>.`)]
    });
  }

});

// ─── GESTION DES BOUTONS & MODALS ────────────────────────────────────────────

client.on('interactionCreate', async (interaction) => {

  if (interaction.isModalSubmit() && interaction.customId === 'suggest_modal') {
    const text = interaction.fields.getTextInputValue('suggest_input');
    const suggestChannelId = logs.suggest;

    if (!suggestChannelId) {
      return interaction.reply({
        content: 'Aucun salon de suggestions configuré. Un SYS doit faire `-suggestlog #salon`.',
        ephemeral: true
      });
    }

    const ch = interaction.guild.channels.cache.get(suggestChannelId);
    if (!ch) {
      return interaction.reply({ content: 'Salon introuvable.', ephemeral: true });
    }

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`suggest_accept_${interaction.user.id}`)
        .setLabel('✅ Accepter')
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(`suggest_refuse_${interaction.user.id}`)
        .setLabel('❌ Refuser')
        .setStyle(ButtonStyle.Danger)
    );

    const bannerPath = './banner_riped.png';
    const hasBanner = fs.existsSync(bannerPath);

    const embed = new EmbedBuilder()
      .setColor('#000000')
      .setTitle('💡 Nouvelle suggestion')
      .setDescription(text)
      .setThumbnail(interaction.user.displayAvatarURL({ dynamic: true }))
      .addFields({ name: 'Proposé par', value: `<@${interaction.user.id}>`, inline: true })
      .setTimestamp();

    if (hasBanner) embed.setImage('attachment://banner_riped.png');

    const msgPayload = { embeds: [embed], components: [row] };
    if (hasBanner) msgPayload.files = [{ attachment: bannerPath, name: 'banner_riped.png' }];

    await interaction.deferReply({ ephemeral: true });

    try {
      const msg = await ch.send(msgPayload);
      await msg.react('✅').catch(() => {});
      await msg.react('❌').catch(() => {});

      const pingText = SUGGEST_PING_ROLES.map(id => `<@&${id}>`).join(' ');
      await ch.send({
        content: `${pingText}\n> 💡 Nouvelle suggestion — **${SUGGEST_MIN_VOTES} votes ✅ minimum** requis pour l'activer.`,
        allowedMentions: { roles: SUGGEST_PING_ROLES }
      }).catch(() => {});

      return interaction.editReply({ content: '💡 Ta suggestion a bien été envoyée !' });
    } catch (err) {
      console.error('Erreur suggest:', err);
      return interaction.editReply({ content: `❌ Erreur lors de l'envoi : ${err.message}` });
    }
  }

  if (!interaction.isButton()) return;

  const isSysPlus = sysPlusUsers.has(interaction.user.id);
  const isSys = sysUsers.has(interaction.user.id);
  const isOwner = ownerUsers.has(interaction.user.id);

  if (interaction.customId === 'suggest_open') {
    const modal = new ModalBuilder()
      .setCustomId('suggest_modal')
      .setTitle('Nouvelle suggestion');

    const input = new TextInputBuilder()
      .setCustomId('suggest_input')
      .setLabel('Ta suggestion')
      .setStyle(TextInputStyle.Paragraph)
      .setPlaceholder('Décris ta suggestion ici...')
      .setMinLength(10)
      .setMaxLength(1000)
      .setRequired(true);

    modal.addComponents(new ActionRowBuilder().addComponents(input));
    return interaction.showModal(modal);
  }

  if (interaction.customId.startsWith('suggest_accept_') || interaction.customId.startsWith('suggest_refuse_')) {
    if (!isSys && !isSysPlus) {
      return interaction.reply({ content: 'Seuls les SYS peuvent accepter/refuser une suggestion.', ephemeral: true });
    }

    const yesReaction = interaction.message.reactions.cache.get('✅');
    const yesCount = yesReaction ? yesReaction.count - 1 : 0;
    if (yesCount < SUGGEST_MIN_VOTES) {
      return interaction.reply({
        content: `❌ Cette suggestion n'a pas encore atteint les **${SUGGEST_MIN_VOTES} votes ✅** minimum. (Actuellement : **${yesCount}/${SUGGEST_MIN_VOTES}**)`,
        ephemeral: true
      });
    }

    const accepted = interaction.customId.startsWith('suggest_accept_');
    const originalEmbed = interaction.message.embeds[0];

    const updatedEmbed = EmbedBuilder.from(originalEmbed)
      .setColor(accepted ? '#00ff00' : '#ff0000')
      .setFooter({
        text: `${accepted ? '✅ Acceptée' : '❌ Refusée'} par ${interaction.user.username} • ${yesCount} vote(s) ✅`
      });

    return interaction.update({ embeds: [updatedEmbed], components: [] });
  }

  if (interaction.customId.startsWith('admin_')) {
    if (!isSys && !isSysPlus) {
      return interaction.reply({ content: 'Seuls les SYS peuvent agir ici.', ephemeral: true });
    }

    const parts = interaction.customId.split('_');
    const decision = parts[1];
    const userId = parts[2];
    const roleIds = parts[3] ? parts[3].split(',') : [];
    const member = await interaction.guild.members.fetch(userId).catch(() => null);

    if (decision === 'no') {
      return interaction.update({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription(`Perm Admin **définitivement retirée** à <@${userId}>.`)],
        components: []
      });
    }

    if (decision === 'yes') {
      if (!member) return interaction.reply({ content: 'Membre introuvable.', ephemeral: true });
      for (const roleId of roleIds) {
        const role = interaction.guild.roles.cache.get(roleId);
        if (role) await member.roles.add(role).catch(() => {});
      }
      return interaction.update({
        embeds: [new EmbedBuilder().setColor('#00ff00').setDescription(`Perm Admin **remise** à <@${userId}>.`)],
        components: []
      });
    }
  }

  if (['toggle_antibot', 'toggle_antichannel', 'toggle_antilink', 'toggle_antievery_allow', 'toggle_antievery_enforce', 'toggle_antirank', 'toggle_antirole', 'toggle_blrank'].includes(interaction.customId)) {
    if (!isSys && !isSysPlus && !isOwner) {
      return interaction.reply({ content: 'Permission refusée.', ephemeral: true });
    }

    const ch = interaction.channel;
    if (!ch || !ch.isTextBased || !ch.isTextBased()) {
      return interaction.reply({ content: 'Salon invalide.', ephemeral: true });
    }

    if (interaction.customId === 'toggle_antibot') {
      antibotEnabled = !antibotEnabled;
      saveData();
      return interaction.reply({ content: `Antibot est maintenant ${antibotEnabled ? 'activé' : 'désactivé'}.`, ephemeral: true });
    }

    if (interaction.customId === 'toggle_antichannel') {
      if (antiChannelChannels.has(ch.id)) {
        antiChannelChannels.delete(ch.id);
        saveData();
        return interaction.reply({ content: `AntiChannel désactivé dans <#${ch.id}>.`, ephemeral: true });
      }
      antiChannelChannels.add(ch.id);
      saveData();
      return interaction.reply({ content: `AntiChannel activé dans <#${ch.id}>.`, ephemeral: true });
    }

    if (interaction.customId === 'toggle_antilink') {
      if (antiLinkChannels.has(ch.id)) {
        antiLinkChannels.delete(ch.id);
        saveData();
        return interaction.reply({ content: `AntiLink désactivé dans <#${ch.id}>.`, ephemeral: true });
      }
      antiLinkChannels.add(ch.id);
      saveData();
      return interaction.reply({ content: `AntiLink activé dans <#${ch.id}>.`, ephemeral: true });
    }

    if (interaction.customId === 'toggle_antievery_allow') {
      if (antiEveryChannels.has(ch.id)) {
        antiEveryChannels.delete(ch.id);
        saveData();
        return interaction.reply({ content: `<#${ch.id}> n'est plus autorisé pour @everyone/@here.`, ephemeral: true });
      }
      antiEveryChannels.add(ch.id);
      saveData();
      return interaction.reply({ content: `<#${ch.id}> est désormais autorisé pour @everyone/@here.`, ephemeral: true });
    }

    if (interaction.customId === 'toggle_antievery_enforce') {
      antiEveryEnforced = !antiEveryEnforced;
      saveData();
      return interaction.reply({ content: `AntiEveryone hors salon est maintenant ${antiEveryEnforced ? 'activé' : 'désactivé'}.`, ephemeral: true });
    }

    if (interaction.customId === 'toggle_antirank') {
      if (antiRankChannels.has(ch.id)) {
        antiRankChannels.delete(ch.id);
        saveData();
        return interaction.reply({ content: `AntiRank désactivé dans <#${ch.id}>.`, ephemeral: true });
      }
      antiRankChannels.add(ch.id);
      saveData();
      return interaction.reply({ content: `AntiRank activé dans <#${ch.id}>.`, ephemeral: true });
    }

    if (interaction.customId === 'toggle_antirole') {
      if (antiRoleChannels.has(ch.id)) {
        antiRoleChannels.delete(ch.id);
        saveData();
        return interaction.reply({ content: `AntiRole désactivé dans <#${ch.id}>.`, ephemeral: true });
      }
      antiRoleChannels.add(ch.id);
      saveData();
      return interaction.reply({ content: `AntiRole activé dans <#${ch.id}>.`, ephemeral: true });
    }

    if (interaction.customId === 'toggle_blrank') {
      if (blackRankChannels.has(ch.id)) {
        blackRankChannels.delete(ch.id);
        saveData();
        return interaction.reply({ content: `BLRank désactivé dans <#${ch.id}>.`, ephemeral: true });
      }
      blackRankChannels.add(ch.id);
      saveData();
      return interaction.reply({ content: `BLRank activé dans <#${ch.id}>.`, ephemeral: true });
    }
  }

  if (interaction.customId.startsWith('nuke_')) {
    if (!isSys && !isSysPlus) {
      return interaction.reply({ content: 'Seuls les SYS peuvent nuke.', ephemeral: true });
    }

    const parts = interaction.customId.split('_');
    const decision = parts[1];
    const channelId = parts[2];
    const authorId = parts[3];

    if (decision === 'cancel') {
      return interaction.update({
        embeds: [new EmbedBuilder().setColor('#555555').setDescription('Nuke annulé.')],
        components: []
      });
    }

    if (decision === 'confirm') {
      const targetCh = interaction.guild.channels.cache.get(channelId);
      if (!targetCh) {
        return interaction.update({
          embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Salon introuvable.')],
          components: []
        });
      }

      await interaction.update({
        embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Nuke en cours...')],
        components: []
      });

      const ancienNom = targetCh.name;
      const ancienId = targetCh.id;
      const position = targetCh.position;
      const renewLogId = logs.renew;
      const affectedLogKeys = Object.keys(logs).filter(k => logs[k] === ancienId);
      const wasAntiEvery = antiEveryChannels.has(ancienId);

      const cloned = await targetCh.clone().catch(() => null);
      if (!cloned) return;
      await cloned.setPosition(position).catch(() => {});
      await targetCh.delete().catch(() => {});

      for (const key of affectedLogKeys) logs[key] = cloned.id;
      if (wasAntiEvery) {
        antiEveryChannels.delete(ancienId);
        antiEveryChannels.add(cloned.id);
      }
      saveData();

      if (renewLogId && renewLogId !== ancienId) {
        sendLog(renewLogId, new EmbedBuilder()
          .setColor('#ff0000').setTitle('Nuke')
          .addFields(
            { name: 'Salon', value: `#${ancienNom} (ancien ID: ${ancienId})`, inline: true },
            { name: 'Nouveau', value: `<#${cloned.id}>`, inline: true },
            { name: 'Par', value: `<@${authorId}>`, inline: false }
          )
          .setTimestamp(), cloned.guild
        );
      }

      cloned.send({ embeds: [new EmbedBuilder().setColor('#ff0000').setDescription('Salon nuked.')] });
    }
  }
});

client.login(process.env.TOKEN);