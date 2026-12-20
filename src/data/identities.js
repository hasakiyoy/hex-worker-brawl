// Cosmetic titles do not change the character, deck or rules.
export const titles = Object.freeze({
  ppt: {
    name: 'PPT 战神',
    goal: '职场牌组中，打出「底层逻辑对齐PPT」或「全员月度述职答辩」，升星版也算。',
  },
  fire: { name: '救火队长', goal: '用一次「集中救火」清空至少 2 件待办。试试先打「接下急单」。' },
  clock: {
    name: '准点下班侠',
    goal: '同回合依次打出「准点下班」和「去健身」。入职教学第 3 轮也能完成。',
  },
});
export const titleKeys = Object.keys(titles);
export const validTitle = (key) => typeof key === 'string' && titleKeys.includes(key);
export const titleLabel = (key) => (validTitle(key) ? titles[key].name : '');

// Called after the play is accepted, before applyDay consumes the player's task counter.
export function recordTitle(p, card) {
  if (p.isBot || p.auto || p.managed) return;
  let key;
  if (card.id === 'ppt_align' || card.id === 'monthly_ppt') key = 'ppt';
  if (card.id === 'day_fire' && p.todo >= 2) key = 'fire';
  if (card.id === 'fit_1' && p.offDuty) key = 'clock';
  if (key && !(p.earnedTitles ??= []).includes(key)) p.earnedTitles.push(key);
}
