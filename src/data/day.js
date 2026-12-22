import { themes } from './decks.js';

const office = (id, art, name, cost, desc, upDesc, dmg = 0, upDmg = 0) => ({
  id,
  art,
  name,
  upName: name + '★',
  cost,
  desc,
  upDesc,
  dmg,
  upDmg,
  type: dmg ? '单体' : '防御',
  cat: dmg ? 'ATK' : 'DEF',
  deck: 'office',
});
function borrow(deck, id, bonus, name) {
  const c = themes[deck].cards.find((x) => x.id === id);
  return {
    ...c,
    name: name || c.name,
    upName: name ? name + '★' : c.upName,
    origin: c.name,
    desc: c.desc + '。' + bonus,
    upDesc: c.upDesc + '。' + bonus,
  };
}
export const shifts = {
  fire: {
    title: '救火流',
    time: '09:00',
    icon: '🔥',
    tone: '#ffab87',
    cue: '接下急单 → 浓缩两份 → 拆分需求 → 集中救火',
    brief: '待办跨回合保留，最多 4 件。集中救火一次清空。',
    cards: [
      office('day_in', '📥', '接下急单', 0, '自己 +1 盾，待办 +2', '自己 +2 盾，待办 +3'),
      borrow('food', 'food_32', '本回合接过急单，待办 +1'),
      office('day_task', '📋', '拆分需求', 1, '单体心态 −3，待办 +1', '单体心态 −5，待办 +2', 3, 5),
      office(
        'day_fire',
        '🧯',
        '集中救火',
        1,
        '单体心态 −2，清空待办，每件额外扣 2 心态',
        '单体心态 −4，清空待办，每件额外扣 2 心态',
        2,
        4,
      ),
    ],
  },
  team: {
    title: '协作流',
    time: '14:00',
    icon: '🤝',
    tone: '#70ebcd',
    cue: '我来顶班 → 共享进度 → 耳机一戴',
    brief: '顶班替队友接下一击，先扣自己的盾。没有队友时改为给自己加盾。',
    cards: [
      office(
        'day_cover',
        '🛡️',
        '我来顶班',
        0,
        '自己 +2 盾，替队友挡下一击最多 3 点心态损失。单人额外 +2 盾',
        '自己 +3 盾，替队友挡下一击最多 4 点心态损失。单人额外 +2 盾',
      ),
      office(
        'day_sync',
        '📡',
        '共享进度',
        1,
        '全队 +3 盾。本回合顶班后再抽 1 张',
        '全队 +4 盾。本回合顶班后再抽 1 张',
      ),
      borrow('fun', 'fun_1', '本回合共享进度后，队友 +2 盾，无队友则自己额外 +2 盾'),
      office(
        'day_peer',
        '📝',
        '双人复核',
        1,
        '单体心态 −3。自己有 3 盾时全队 +1 盾',
        '单体心态 −5。自己有 3 盾时全队 +2 盾',
        3,
        5,
      ),
    ],
  },
  clock: {
    title: '准点下班流',
    time: '18:00',
    icon: '🌇',
    tone: '#c3afff',
    cue: '准点下班 → 去健身 → 明早再办',
    brief: '免打扰挡一次蓝屏。压力到自己下回合结束才扣，届时可用盾抵扣。',
    cards: [
      office('day_off', '🔕', '准点下班', 0, '自己 +1 盾，免疫下一次蓝屏', '自己 +2 盾，免疫下一次蓝屏'),
      borrow('fit', 'fit_1', '本回合准点下班后额外 +3 盾', '去健身'),
      office(
        'day_push',
        '📆',
        '明早再办',
        1,
        '单体心态 −3。下次受击延后最多 3 点心态损失，免打扰时上限 +2',
        '单体心态 −5。下次受击延后最多 4 点心态损失，免打扰时上限 +2',
        3,
        5,
      ),
      office(
        'day_clear',
        '🪴',
        '消化压力',
        0,
        '自己 +1 盾，清掉 3 点已延后压力',
        '自己 +2 盾，清掉 4 点已延后压力',
      ),
    ],
  },
};
for (const [key, s] of Object.entries(shifts))
  for (const c of s.cards) {
    c.shift = key;
    c.type = c.origin ? '生活联动' : s.title;
  }
export const shiftKeys = Object.keys(shifts);
export const shiftOf = (p) => (shiftKeys.includes(p?.shift) ? shifts[p.shift] : null);
export const statusOf = (p) =>
  [
    p.todo && '待办 ' + p.todo + '/4',
    p.cover && '顶班 ' + p.cover,
    p.quiet && '免打扰',
    p.defer && '可延后 ' + p.defer,
    p.debt && '压力 ' + p.debt,
  ].filter(Boolean);
export function linked(p, c) {
  if (c.executeShield) return p.shield >= c.executeShield;
  return !!{
    food_32: p.accepted,
    fun_1: p.shared,
    fit_1: p.offDuty,
    day_sync: p.covered,
    day_push: p.quiet,
    day_clear: p.debt,
    day_fire: p.todo,
    day_peer: p.shield >= 3,
  }[c.id];
}

// Preview only the printed damage and chain bonus, before status modifiers and shields.
export function dayText(p, c) {
  const star = c.star === 2;
  const base = star ? c.upDesc : c.desc;
  if (c.executeShield && p.shield >= c.executeShield) return '耗尽护盾，无视防护，秒杀单个敌人';
  if (c.id === 'day_fire' && p.todo)
    return (
      '清空 ' +
      p.todo +
      ' 件待办 · 基础 ' +
      (star ? c.upDmg : c.dmg) +
      ' + ' +
      2 * p.todo +
      ' = ' +
      ((star ? c.upDmg : c.dmg) + 2 * p.todo) +
      ' 点心态'
    );
  if (c.id === 'day_push' && p.quiet)
    return '免打扰联动 · 单体心态 −' + (star ? 5 : 3) + '，下次受击延后最多 ' + (star ? 6 : 5) + ' 点心态损失';
  if (c.id === 'fit_1' && p.offDuty) return '准点下班联动 · 自己 +' + (star ? 4 : 2) + ' 盾，额外 +3 盾';
  if (c.id === 'day_clear' && p.debt)
    return (
      '自己 +' + (star ? 2 : 1) + ' 盾，压力 ' + p.debt + ' → ' + Math.max(0, p.debt - (star ? 4 : 3))
    );
  return base;
}
