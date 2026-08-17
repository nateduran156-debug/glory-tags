import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} from 'discord.js';
import { GLORY_GROUP_ID, GLORY_TAGS } from './constants.js';
import { isBlacklisted, logTag } from './db.js';
import {
  getGroupRoles,
  getUser,
  getUserAvatar,
  setRank,
} from './roblox.js';
import {
  BLUE,
  cleanText,
  failure,
  info,
  listEmbed,
  success,
  warning,
  withThumbnail,
} from './ui.js';

export const PANEL_BUTTON_ID = 'glory_panel:start';
const SESSION_TTL = 20_000;
const sessions = new Map();

const keyFor = message =>
  `${message.guildId}:${message.channelId}:${message.author.id}`;

function panelRow() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(PANEL_BUTTON_ID)
      .setLabel('req')
      .setStyle(ButtonStyle.Primary),
  );
}

export function panelPayload() {
  const tags = GLORY_TAGS.map(tag => `• ${tag.label}`).join('\n');
  const embed = new EmbedBuilder()
    .setColor(BLUE)
    .setTitle('Panel')
    .setDescription('Use this panel to assign an approved Glory tag.')
    .addFields({
      name: 'Available tags',
      value: tags || 'No tags configured.',
    });

  return { embeds: [embed], components: [panelRow()] };
}

function isPanelMessage(message) {
  return message.author?.bot && message.components?.some(row =>
    row.components?.some(component => component.customId === PANEL_BUTTON_ID),
  );
}

async function removeExistingPanels(channel) {
  if (!channel.messages?.fetch) return;

  const messages = await channel.messages.fetch({ limit: 100 }).catch(() => null);
  if (!messages) return;

  const oldPanels = [...messages.values()].filter(isPanelMessage);
  await Promise.all(oldPanels.map(message => message.delete().catch(() => null)));
}

export async function postPanel(channel) {
  await removeExistingPanels(channel);
  return channel.send(panelPayload());
}

function scheduleMessageDelete(message) {
  setTimeout(() => {
    message.delete().catch(() => {});
  }, SESSION_TTL);
}

async function sendTemporaryMessage(channel, payload) {
  const sentMessage = await channel.send(payload);
  scheduleMessageDelete(sentMessage);
  return sentMessage;
}

function scheduleSessionExpiry(key, session) {
  const version = (session.expiryVersion ?? 0) + 1;
  session.expiryVersion = version;
  setTimeout(() => {
    if (sessions.get(key) === session && session.expiryVersion === version) {
      sessions.delete(key);
    }
  }, SESSION_TTL);
}

function normalize(value) {
  return value.trim().toLocaleLowerCase();
}

async function getAllowedRoles() {
  const liveRoles = await getGroupRoles(GLORY_GROUP_ID).catch(() => []);
  const liveById = new Map(liveRoles.map(role => [String(role.id), role]));

  return GLORY_TAGS.map(tag => {
    const liveRole = liveById.get(String(tag.roleId));
    return {
      ...tag,
      roleName: liveRole?.name ?? tag.label,
      roleId: liveRole?.id ?? tag.roleId,
    };
  });
}

async function sendUserEmbed(channel, embed, userId) {
  const avatarUrl = await getUserAvatar(userId).catch(() => null);
  return sendTemporaryMessage(channel, { embeds: [withThumbnail(embed, avatarUrl)] });
}

function roleFields(roles) {
  return roles.map(role => ({
    name: cleanText(role.roleName),
    value: `Type **${cleanText(role.roleName)}** exactly to assign this tag.`,
  }));
}

export async function handlePanelButton(interaction) {
  if (!interaction.isButton() || interaction.customId !== PANEL_BUTTON_ID) return false;
  if (!interaction.guildId || !interaction.channelId) {
    await interaction.reply({
      embeds: [failure('Server only', 'The role panel can only be used inside a server channel.')],
      ephemeral: true,
    });
    return true;
  }

  const key = `${interaction.guildId}:${interaction.channelId}:${interaction.user.id}`;
  const session = {
    discordId: interaction.user.id,
    channelId: interaction.channelId,
    step: 'username',
  };
  sessions.set(key, session);
  scheduleSessionExpiry(key, session);

  await interaction.reply({
    embeds: [info('Send the Roblox username', 'Send the Roblox username in this channel within **20 seconds**. Your message will be removed after the timer; the panel will stay.')],
    ephemeral: true,
  });
  return true;
}

export async function handlePanelMessage(message) {
  if (!message.guildId || message.author.bot) return false;

  const key = keyFor(message);
  const session = sessions.get(key);
  if (!session) return false;

  scheduleMessageDelete(message);
  const value = message.content.trim();
  if (!value) return true;

  if (session.step === 'username') {
    const user = await getUser(value).catch(() => null);
    if (!user) {
      sessions.delete(key);
      await sendTemporaryMessage(message.channel, {
        embeds: [failure('Roblox user not found', `No Roblox account matched **${cleanText(value)}**. Start again from the panel.`)],
      });
      return true;
    }

    const roles = await getAllowedRoles();
    session.step = 'role';
    session.user = user;
    session.roles = roles;
    scheduleSessionExpiry(key, session);

    const roleEmbed = listEmbed(
      `${user.name} • Choose a tag`,
      'Type the exact role name from this list in the channel within **20 seconds**.',
      roleFields(roles),
    );
    await sendUserEmbed(message.channel, roleEmbed, user.id);
    return true;
  }

  if (session.step !== 'role') return true;

  const selectedRole = session.roles.find(
    role => normalize(role.roleName) === normalize(value),
  );

  if (!selectedRole) {
    await sendTemporaryMessage(message.channel, {
      embeds: [warning('Exact role required', 'That role was not in the displayed tag list. Type one of the listed role names exactly, or start again from the panel.')],
    });
    return true;
  }

  sessions.delete(key);
  const user = session.user;
  if (isBlacklisted(user.name)) {
    await sendUserEmbed(
      message.channel,
      warning('Blacklisted user', `**${user.name}** is blocked from receiving tags.`),
      user.id,
    );
    return true;
  }

  try {
    await setRank(GLORY_GROUP_ID, user.id, selectedRole.roleId);
    logTag(message.author.id, user.name, selectedRole.label, GLORY_GROUP_ID);
    await sendUserEmbed(
      message.channel,
      success('Tag applied', `**${user.name}** — **${selectedRole.roleName}** was assigned.`),
      user.id,
    );
  } catch (error) {
    await sendUserEmbed(message.channel, failure('Tag failed', error.message), user.id);
  }
  return true;
}