import { getCookie } from './db.js';

const GROUPS_API = 'https://groups.roblox.com/v1';
const USERS_API = 'https://users.roblox.com/v1';

function authHeaders(cookie) {
  if (!cookie) return {};
  const value = cookie.replace(/^\.ROBLOSECURITY=/, '');
  return { Cookie: `.ROBLOSECURITY=${value}` };
}

function ensureCookie() {
  const cookie = getCookie();
  if (!cookie) {
    throw new Error('No Roblox cookie is configured. An owner must run `/set-cookie` first.');
  }
  return cookie;
}

async function readJson(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.errors?.[0]?.message ?? `Roblox returned HTTP ${response.status}.`);
  }
  return data;
}

export async function getUser(username) {
  const response = await fetch(`${USERS_API}/usernames/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usernames: [username], excludeBannedUsers: false }),
  });
  const data = await readJson(response);
  return data.data?.[0] ?? null;
}

export async function getUserAvatar(userId) {
  const url = new URL('https://thumbnails.roblox.com/v1/users/avatar-headshot');
  url.searchParams.set('userIds', String(userId));
  url.searchParams.set('size', '150x150');
  url.searchParams.set('format', 'Png');
  url.searchParams.set('isCircular', 'true');

  const response = await fetch(url);
  const data = await readJson(response);
  return data.data?.[0]?.imageUrl ?? null;
}

export async function getGroupRoles(groupId) {
  const response = await fetch(`${GROUPS_API}/groups/${groupId}/roles`);
  const data = await readJson(response);
  return data.roles ?? [];
}

export async function getUserRole(groupId, userId) {
  const response = await fetch(`https://groups.roblox.com/v2/users/${userId}/groups/roles`);
  const data = await readJson(response);
  return data.data?.find(entry => entry.group?.id === groupId)?.role ?? null;
}

export async function setRank(groupId, userId, roleId) {
  const cookie = ensureCookie();
  const csrfToken = await getCsrfToken(cookie);
  const response = await fetch(`${GROUPS_API}/groups/${groupId}/users/${userId}`, {
    method: 'PATCH',
    headers: {
      ...authHeaders(cookie),
      'Content-Type': 'application/json',
      'X-CSRF-TOKEN': csrfToken,
    },
    body: JSON.stringify({ roleId }),
  });
  await readJson(response);
}

export async function getJoinRequests(groupId) {
  const cookie = ensureCookie();
  const requests = [];
  let cursor = '';

  do {
    const url = new URL(`${GROUPS_API}/groups/${groupId}/join-requests`);
    url.searchParams.set('limit', '100');
    url.searchParams.set('sortOrder', 'Asc');
    if (cursor) url.searchParams.set('cursor', cursor);

    const response = await fetch(url, { headers: authHeaders(cookie) });
    const data = await readJson(response);
    requests.push(...(data.data ?? []));
    cursor = data.nextPageCursor ?? '';
  } while (cursor);

  return requests;
}

export async function acceptJoinRequest(groupId, userId) {
  const cookie = ensureCookie();
  const csrfToken = await getCsrfToken(cookie);
  const response = await fetch(
    `${GROUPS_API}/groups/${groupId}/join-requests/users/${userId}`,
    {
      method: 'POST',
      headers: {
        ...authHeaders(cookie),
        'X-CSRF-TOKEN': csrfToken,
      },
    },
  );
  await readJson(response);
}

async function getCsrfToken(cookie) {
  const response = await fetch('https://auth.roblox.com/v2/logout', {
    method: 'POST',
    headers: authHeaders(cookie),
  });
  return response.headers.get('x-csrf-token') ?? '';
}