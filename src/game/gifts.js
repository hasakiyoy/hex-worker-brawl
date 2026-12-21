// Shared by local matches, the room host and the authoritative server.
// Only these wire IDs are cosmetic. Never accept an arbitrary client-supplied icon or label.
export const giftCooldownMs = 5000;
export const gifts = Object.freeze({
  coffee: '请喝咖啡',
  pan: '甩锅',
  brief: '扔需求',
  flowers: '送花',
  egg: '扔鸡蛋',
  envelope: '发红包',
  fish: '一起摸鱼',
  award: '颁发奖状',
  paper: '扔纸团',
});
export const isGift = (kind) => typeof kind === 'string' && Object.hasOwn(gifts, kind);
