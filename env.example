export const GLORY_GROUP_ID = 35914267;
export const ACCEPT_GROUP_ID = 997989226;
export const RANK_250 = 250;

export const GROUP_NAME = 'Glory';
export const ACCEPT_GROUP_NAME = 'Pending Requests';

export const GLORY_TAGS = [
  { name: 'glory-009', label: '009 [TAG]', roleId: 800679036 },
  { name: 'glory-blue', label: 'BLUE [TAG]', roleId: 358924088 },
  { name: 'glory-pink', label: 'PINK [TAG]', roleId: 360664063 },
  { name: 'glory-purple', label: 'PURPLE [TAG]', roleId: 383052037 },
];

const originalOwners = [
  '1511593106305450107',
  '1447017801360474143',
  '808740055434395669',
  '1456824205545967713',
];

const configuredOwners = (process.env.OWNER_IDS ?? '')
  .split(',')
  .map(id => id.trim())
  .filter(Boolean);

export const OWNER_IDS = new Set(
  configuredOwners.length ? configuredOwners : originalOwners,
);