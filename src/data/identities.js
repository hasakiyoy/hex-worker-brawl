// 身份仅作展示。职业天赋仍由 roles.js 决定。
export const identities = Object.freeze({
  ppt: 'PPT 战神',
  fire: '救火队长',
  clock: '准点下班侠',
});
export const identityChoices = [...Object.keys(identities), 'random'];
export const identityLabel = (key) => identities[key] || '随机身份';

export function resolveIdentity(choice) {
  if (identityChoices.includes(choice) && choice !== 'random') return choice;
  const keys = Object.keys(identities);
  return keys[Math.floor(Math.random() * keys.length)];
}
