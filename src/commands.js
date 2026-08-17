import { SlashCommandBuilder } from 'discord.js';
import {
  ACCEPT_GROUP_ID,
  ACCEPT_GROUP_NAME,
  GLORY_GROUP_ID,
  GLORY_TAGS,
  GROUP_NAME,
  OWNER_IDS,
  RANK_250,
} from './constants.js';
import {
  addAdmin,
  addBlacklist,
  getAllAdmins,
  getAllBlacklist,
  isAdmin,
  isBlacklisted,
  logTag,
  removeAdmin,
  removeBlacklist,
  setCookie,
} from './db.js';
import {
  acceptJoinRequest,
  getGroupRoles,
  getJoinRequests,
  getUser,
  getUserAvatar,
  getUserRole,
  setRank,
} from './roblox.js';
import {
  cleanText,
  failure,
  info,
  listEmbed,
  reply,
  success,
  withThumbnail,
  warning,
} from './ui.js';
import { postPanel } from './panel.js';

const isOwner = id => OWNER_IDS.has(id);
const canManage = id => isOwner(id) || isAdmin(id);

function requireAdmin(interaction) {
  return canManage(interaction.user.id);
}

function requireOwner(interaction) {
  return isOwner(interaction.user.id);
}

async function resolveUser(interaction, optionName = 'username') {
  const username = interaction.options.getString(optionName, true).trim();
  const user = await getUser(username).catch(() => null);
  return { username, user };
}

async function replyForUser(interaction, embed, userId, ephemeral = false) {
  const imageUrl = await getUserAvatar(userId).catch(() => null);
  return reply(interaction, withThumbnail(embed, imageUrl), ephemeral);
}

function userNotFound(username) {
  return failure('Roblox user not found', `No Roblox account matched **${cleanText(username)}**.`);
}

function listFields(rows, emptyLabel) {
  if (!rows.length) return [{ name: 'Nothing here yet', value: emptyLabel }];
  return rows.map(row => ({ name: row.name, value: row.value }));
}

const gloryCommands = GLORY_TAGS.map(tag => ({
  data: new SlashCommandBuilder()
    .setName(tag.name)
    .setDescription(`give the ${tag.label.toLowerCase()} Glory tag to a Roblox user`)
    .addStringOption(option => option
      .setName('username')
      .setDescription('the Roblox username')
      .setRequired(true)),
  async execute(interaction) {
    if (!requireAdmin(interaction)) {
      return reply(interaction, failure('Admin only', 'You need to be on the admin whitelist.'), true);
    }
    await interaction.deferReply();
    const username = interaction.options.getString('username', true).trim();
    if (isBlacklisted(username)) {
      return reply(interaction, warning('Blacklisted user', `**${cleanText(username)}** is blocked from receiving tags.`));
    }

    const user = await getUser(username).catch(() => null);
    if (!user) return reply(interaction, userNotFound(username));

    try {
      await setRank(GLORY_GROUP_ID, user.id, tag.roleId);
      logTag(interaction.user.id, user.name, tag.label, GLORY_GROUP_ID);
      return replyForUser(interaction, success('Tag applied', `**${user.name}** — **${tag.label}** tag set.`), user.id);
    } catch (error) {
      return replyForUser(interaction, failure('Tag failed', error.message), user.id);
    }
  },
}));

const gloryPanelCommand = {
  data: new SlashCommandBuilder()
    .setName('glory-panel')
    .setDescription('post the interactive Glory tag panel in this channel'),
  async execute(interaction) {
    if (!requireAdmin(interaction)) {
      return reply(interaction, failure('Admin only', 'You need to be on the admin whitelist.'), true);
    }
    if (!interaction.channel?.isTextBased()) {
      return reply(interaction, failure('Channel not supported', 'The panel must be posted in a text channel.'), true);
    }

    await interaction.deferReply({ ephemeral: true });
    await postPanel(interaction.channel);
    return reply(interaction, success('Panel posted', 'The persistent Glory tag panel is ready in this channel.'), true);
  },
};

export const commands = [
  gloryPanelCommand,
  ...gloryCommands,
  {
    data: new SlashCommandBuilder()
      .setName('set-cookie')
      .setDescription('save the Roblox cookie used for group actions')
      .addStringOption(option => option
        .setName('cookie')
        .setDescription('the .ROBLOSECURITY cookie value')
        .setRequired(true)),
    async execute(interaction) {
      if (!requireOwner(interaction)) {
        return reply(interaction, failure('Owner only', 'Only a configured bot owner can change the Roblox cookie.'), true);
      }
      const cookie = interaction.options.getString('cookie', true).trim();
      if (cookie.length < 20) {
        return reply(interaction, failure('Invalid cookie', 'That cookie value looks too short to be valid.'), true);
      }
      setCookie(cookie.replace(/^\.ROBLOSECURITY=/, ''));
      return reply(interaction, success('Cookie saved', 'The Roblox cookie was stored securely for future group actions.'), true);
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('whitelist-admin')
      .setDescription('add or remove a Discord user from the admin whitelist')
      .addStringOption(option => option
        .setName('action')
        .setDescription('choose whether to add or remove the user')
        .setRequired(true)
        .addChoices({ name: 'Add', value: 'add' }, { name: 'Remove', value: 'remove' }))
      .addUserOption(option => option
        .setName('user')
        .setDescription('the Discord user')
        .setRequired(true)),
    async execute(interaction) {
      if (!requireAdmin(interaction)) {
        return reply(interaction, failure('Admin only', 'You need to be on the admin whitelist.'), true);
      }
      const action = interaction.options.getString('action', true);
      const target = interaction.options.getUser('user', true);
      if (target.bot) return reply(interaction, failure('Invalid user', 'Bots cannot be added to the admin whitelist.'), true);

      if (action === 'add') {
        if (isAdmin(target.id)) return reply(interaction, info('Already whitelisted', `**${target.username}** already has admin access.`), true);
        addAdmin(target.id, interaction.user.id);
        return reply(interaction, success('Admin added', `**${target.username}** can now use the bot.`));
      }

      if (!removeAdmin(target.id)) return reply(interaction, info('Not found', `**${target.username}** was not on the admin whitelist.`), true);
      return reply(interaction, success('Admin removed', `**${target.username}** no longer has admin access.`));
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('whitelist-row')
      .setDescription('show every Discord user on the admin whitelist'),
    async execute(interaction) {
      if (!requireAdmin(interaction)) return reply(interaction, failure('Admin only', 'You need to be on the admin whitelist.'), true);
      const rows = getAllAdmins();
      const fields = rows.map(row => ({
        name: `<@${row.discordId}>`,
        value: `Added by <@${row.addedBy}> • <t:${row.addedAt}:D>`,
      }));
      return reply(interaction, listEmbed(`Whitelist • ${rows.length}`, 'Discord users who can manage the bot.', listFields(fields, 'No admins have been added yet.')));
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('blacklist')
      .setDescription('add or remove a Roblox username from the blacklist')
      .addStringOption(option => option
        .setName('action')
        .setDescription('choose whether to add or remove the username')
        .setRequired(true)
        .addChoices({ name: 'Add', value: 'add' }, { name: 'Remove', value: 'remove' }))
      .addStringOption(option => option
        .setName('username')
        .setDescription('the Roblox username')
        .setRequired(true)),
    async execute(interaction) {
      if (!requireAdmin(interaction)) return reply(interaction, failure('Admin only', 'You need to be on the admin whitelist.'), true);
      const action = interaction.options.getString('action', true);
      const username = interaction.options.getString('username', true).trim();
      if (action === 'add') {
        if (isBlacklisted(username)) return reply(interaction, info('Already blacklisted', `**${cleanText(username)}** is already blocked.`), true);
        addBlacklist(username, interaction.user.id);
        return reply(interaction, success('Blacklisted', `**${cleanText(username)}** can no longer receive a group action.`));
      }
      if (!removeBlacklist(username)) return reply(interaction, info('Not found', `**${cleanText(username)}** was not on the blacklist.`), true);
      return reply(interaction, success('Removed', `**${cleanText(username)}** was removed from the blacklist.`));
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('blacklist-row')
      .setDescription('show every Roblox username on the blacklist'),
    async execute(interaction) {
      if (!requireAdmin(interaction)) return reply(interaction, failure('Admin only', 'You need to be on the admin whitelist.'), true);
      const rows = getAllBlacklist();
      const fields = rows.map(row => ({
        name: cleanText(row.username),
        value: `Added by <@${row.addedBy}> • <t:${row.addedAt}:D>`,
      }));
      return reply(interaction, listEmbed(`Blacklist • ${rows.length}`, 'Roblox users blocked from group actions.', listFields(fields, 'The blacklist is empty.')));
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('rolecheck')
      .setDescription('check a Roblox user’s current role in the Glory group')
      .addStringOption(option => option
        .setName('username')
        .setDescription('the Roblox username')
        .setRequired(true)),
    async execute(interaction) {
      if (!requireAdmin(interaction)) return reply(interaction, failure('Admin only', 'You need to be on the admin whitelist.'), true);
      await interaction.deferReply();
      const { username, user } = await resolveUser(interaction);
      if (!user) return reply(interaction, userNotFound(username));
      const role = await getUserRole(GLORY_GROUP_ID, user.id).catch(() => null);
      const roleText = role ? `**${cleanText(role.name)}**\nRank \`${role.rank}\`` : 'Not currently in the group.';
      return replyForUser(interaction, listEmbed(`${user.name} • Role check`, 'Current Roblox membership details.', [{ name: 'Current role', value: roleText }]), user.id);
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('roles')
      .setDescription('list every role in the Glory group'),
    async execute(interaction) {
      if (!requireAdmin(interaction)) return reply(interaction, failure('Admin only', 'You need to be on the admin whitelist.'), true);
      await interaction.deferReply();
      const roles = await getGroupRoles(GLORY_GROUP_ID).catch(() => []);
      if (!roles.length) return reply(interaction, failure('Could not load roles', 'Roblox did not return the Glory group roles.'));
      const fields = roles
        .filter(role => role.rank > 0)
        .sort((a, b) => b.rank - a.rank)
        .slice(0, 25)
        .map(role => ({
          name: `${cleanText(role.name)} • Rank ${role.rank}`,
          value: `${role.memberCount ?? 0} members`,
        }));
      return reply(interaction, listEmbed('Roles', 'Available Roblox roles.', fields));
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('tag-wipe')
      .setDescription('reset a Roblox user to the base role in the Glory group')
      .addStringOption(option => option
        .setName('username')
        .setDescription('the Roblox username')
        .setRequired(true)),
    async execute(interaction) {
      if (!requireAdmin(interaction)) return reply(interaction, failure('Admin only', 'You need to be on the admin whitelist.'), true);
      await interaction.deferReply();
      const { username, user } = await resolveUser(interaction);
      if (!user) return reply(interaction, userNotFound(username));
      if (isBlacklisted(user.name)) return reply(interaction, warning('Blacklisted user', `**${user.name}** is blocked from group actions.`), true);

      const roles = await getGroupRoles(GLORY_GROUP_ID).catch(() => []);
      const baseRole = roles.find(role => role.isBase) ?? roles.filter(role => role.rank > 0).sort((a, b) => a.rank - b.rank)[0];
      if (!baseRole) return reply(interaction, failure('No base role', 'The Glory group did not return a usable base role.'));

      const currentRole = await getUserRole(GLORY_GROUP_ID, user.id).catch(() => null);
      if (!currentRole) return replyForUser(interaction, warning('Not in group', `**${user.name}** is not currently in ${GROUP_NAME}.`), user.id, true);
      if (currentRole.id === baseRole.id) return replyForUser(interaction, info('Already clean', `**${user.name}** is already at **${baseRole.name}**.`), user.id, true);

      try {
        await setRank(GLORY_GROUP_ID, user.id, baseRole.id);
        return replyForUser(interaction, success('Tag wiped', `**${user.name}** was reset to **${baseRole.name}**.`), user.id);
      } catch (error) {
        return replyForUser(interaction, failure('Tag wipe failed', error.message), user.id);
      }
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('hmm')
      .setDescription('give a Roblox user the exact rank 250 role in the Glory group')
      .addStringOption(option => option
        .setName('username')
        .setDescription('the Roblox username')
        .setRequired(true)),
    async execute(interaction) {
      if (!requireAdmin(interaction)) return reply(interaction, failure('Admin only', 'You need to be on the admin whitelist.'), true);
      await interaction.deferReply();
      const { username, user } = await resolveUser(interaction);
      if (!user) return reply(interaction, userNotFound(username));
      if (isBlacklisted(user.name)) return reply(interaction, warning('Blacklisted user', `**${user.name}** is blocked from group actions.`), true);

      const roles = await getGroupRoles(GLORY_GROUP_ID).catch(() => []);
      const rankRole = roles.find(role => role.rank === RANK_250);
      if (!rankRole) return reply(interaction, failure('Rank unavailable', `The Glory group does not currently have a role at rank ${RANK_250}.`));

      try {
        await setRank(GLORY_GROUP_ID, user.id, rankRole.id);
        return replyForUser(interaction, success('Rank applied', `**${user.name}** now has **${rankRole.name}**.\nRank \`${RANK_250}\`.`), user.id);
      } catch (error) {
        return replyForUser(interaction, failure('Rank change failed', error.message), user.id);
      }
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('accept')
      .setDescription('accept one pending Roblox join request')
      .addStringOption(option => option
        .setName('username')
        .setDescription('the Roblox username')
        .setRequired(true)),
    async execute(interaction) {
      if (!requireAdmin(interaction)) return reply(interaction, failure('Admin only', 'You need to be on the admin whitelist.'), true);
      await interaction.deferReply();
      const { username, user } = await resolveUser(interaction);
      if (!user) return reply(interaction, userNotFound(username));
      try {
        await acceptJoinRequest(ACCEPT_GROUP_ID, user.id);
        return replyForUser(interaction, success('Request accepted', `**${user.name}** was accepted.`), user.id);
      } catch (error) {
        return replyForUser(interaction, failure('Accept failed', error.message), user.id);
      }
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('acceptall')
      .setDescription('accept every pending Roblox join request'),
    async execute(interaction) {
      if (!requireAdmin(interaction)) return reply(interaction, failure('Admin only', 'You need to be on the admin whitelist.'), true);
      await interaction.deferReply();
      try {
        const requests = await getJoinRequests(ACCEPT_GROUP_ID);
        if (!requests.length) return reply(interaction, warning('Queue is empty', `There are no pending requests in ${ACCEPT_GROUP_NAME}.`));

        let accepted = 0;
        const failed = [];
        for (const request of requests) {
          const requester = request.requester ?? {};
          const id = requester.userId ?? requester.id;
          const name = requester.username ?? requester.name ?? String(id);
          if (!id) {
            failed.push(name);
            continue;
          }
          try {
            await acceptJoinRequest(ACCEPT_GROUP_ID, id);
            accepted++;
          } catch {
            failed.push(name);
          }
        }

        const details = [`Accepted **${accepted}** of **${requests.length}** requests.`];
        if (failed.length) details.push(`Could not accept: ${failed.slice(0, 10).map(cleanText).join(', ')}`);
        return reply(interaction, success('Queue processed', details.join('\n')));
      } catch (error) {
        return reply(interaction, failure('Queue failed', error.message));
      }
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('pending')
      .setDescription('show pending Roblox join requests'),
    async execute(interaction) {
      if (!requireAdmin(interaction)) return reply(interaction, failure('Admin only', 'You need to be on the admin whitelist.'), true);
      await interaction.deferReply();
      try {
        const requests = await getJoinRequests(ACCEPT_GROUP_ID);
        const fields = requests.slice(0, 25).map(request => {
          const requester = request.requester ?? {};
          return {
            name: cleanText(requester.username ?? requester.name ?? requester.userId),
            value: `Roblox ID: \`${requester.userId ?? requester.id ?? 'unknown'}\``,
          };
        });
        const description = requests.length
          ? `${requests.length} request${requests.length === 1 ? '' : 's'} are waiting.`
          : 'No one is waiting right now.';
        return reply(interaction, listEmbed('Pending requests', description, fields));
      } catch (error) {
        return reply(interaction, failure('Could not load pending', error.message));
      }
    },
  },
];

export const commandMap = new Map(commands.map(command => [command.data.name, command]));