import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const localDataDir = join(dirname(fileURLToPath(import.meta.url)), '../data');
const dataDir = resolve(process.env.DATA_DIR || localDataDir);
const dataFile = join(dataDir, 'db.json');

const defaults = {
  admins: {},
  blacklist: {},
  cookie: null,
  tag_history: [],
};

function read() {
  mkdirSync(dataDir, { recursive: true });
  if (!existsSync(dataFile)) return structuredClone(defaults);

  try {
    const parsed = JSON.parse(readFileSync(dataFile, 'utf8'));
    return {
      ...structuredClone(defaults),
      ...parsed,
      admins: parsed.admins ?? {},
      blacklist: parsed.blacklist ?? {},
    };
  } catch {
    return structuredClone(defaults);
  }
}

function write(data) {
  mkdirSync(dataDir, { recursive: true });
  const tempFile = `${dataFile}.tmp`;
  writeFileSync(tempFile, JSON.stringify(data, null, 2));
  renameSync(tempFile, dataFile);
}

const now = () => Math.floor(Date.now() / 1000);

export function getCookie() {
  return read().cookie || process.env.ROBLOX_COOKIE || null;
}

export function setCookie(cookie) {
  const data = read();
  data.cookie = cookie.trim();
  write(data);
}

export function isAdmin(discordId) {
  return Boolean(read().admins[discordId]);
}

export function addAdmin(discordId, addedBy) {
  const data = read();
  data.admins[discordId] = { addedBy, addedAt: now() };
  write(data);
}

export function removeAdmin(discordId) {
  const data = read();
  const existed = Boolean(data.admins[discordId]);
  delete data.admins[discordId];
  write(data);
  return existed;
}

export function getAllAdmins() {
  return Object.entries(read().admins)
    .map(([discordId, details]) => ({ discordId, ...details }))
    .sort((a, b) => b.addedAt - a.addedAt);
}

export function isBlacklisted(username) {
  return Boolean(read().blacklist[username.toLowerCase()]);
}

export function addBlacklist(username, addedBy) {
  const data = read();
  const key = username.toLowerCase();
  const existed = Boolean(data.blacklist[key]);
  data.blacklist[key] = { username, addedBy, addedAt: now() };
  write(data);
  return !existed;
}

export function removeBlacklist(username) {
  const data = read();
  const key = username.toLowerCase();
  const existed = Boolean(data.blacklist[key]);
  delete data.blacklist[key];
  write(data);
  return existed;
}

export function getAllBlacklist() {
  return Object.values(read().blacklist)
    .sort((a, b) => b.addedAt - a.addedAt);
}

export function logTag(discordId, robloxUsername, tagName, groupId) {
  const data = read();
  data.tag_history.unshift({
    discordId,
    robloxUsername,
    tagName,
    groupId,
    givenAt: Math.floor(Date.now() / 1000),
  });
  data.tag_history = data.tag_history.slice(0, 500);
  write(data);
}