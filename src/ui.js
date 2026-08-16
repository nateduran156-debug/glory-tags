import { EmbedBuilder } from 'discord.js';

export const BLUE = 0x2f80ed;
export const BLUE_DARK = 0x102a43;

function base(title, description) {
  return new EmbedBuilder()
    .setColor(BLUE)
    .setTitle(title)
    .setDescription(description);
}

export function success(title, description) {
  return base(`✅ ${title}`, description);
}

export function failure(title, description) {
  return base(`❌ ${title}`, description);
}

export function warning(title, description) {
  return base(`⚠️ ${title}`, description);
}

export function info(title, description) {
  return base(`🔹 ${title}`, description);
}

export function listEmbed(title, description, fields = []) {
  const embed = base(`🔹 ${title}`, description);
  if (fields.length) embed.addFields(fields);
  return embed;
}

export function withThumbnail(embed, imageUrl) {
  if (imageUrl) embed.setThumbnail(imageUrl);
  return embed;
}

export function cleanText(value, fallback = 'Unknown') {
  return String(value ?? fallback).replaceAll('`', 'ˋ').slice(0, 1024);
}

export async function reply(interaction, embed, ephemeral = false) {
  const payload = { embeds: [embed] };
  if (ephemeral) payload.ephemeral = true;
  if (interaction.deferred || interaction.replied) return interaction.editReply(payload);
  return interaction.reply(payload);
}