import { activeCards } from './roster.js';
import { highCost } from './highCost.js';
import commute from './commute.js';
import food from './food.js';
import leisure from './leisure.js';
import fitness from './fitness.js';
import { CARD_POOL } from './office.js';
import { luckEffects } from './effects.js';

const themes = {
  office: {
    name: '职场乱斗',
    art: '💼',
    color: '#cbb0ff',
    tip: '经典职场牌组，自由搭配角色与海克斯。',
    cards: CARD_POOL,
  },
  fit: {
    name: '养生健身',
    art: '🏋️',
    color: '#77ecc3',
    tag: '蓄力',
    tip: '出牌前有至少 4 盾，触发「蓄力」牌的额外效果。',
  },
  fun: {
    name: '休闲娱乐',
    art: '🎮',
    color: '#ff9dde',
    tag: '连玩',
    tip: '本回合从第 2 张牌开始，触发「连玩」牌的额外效果。',
  },
  food: {
    name: '吃喝拉撒',
    art: '🍜',
    color: '#ffc376',
    tag: '光盘',
    tip: '打出后剩余手牌不超过 2 张，补牌前触发「光盘」效果。',
  },
  commute: {
    name: '交通出行',
    art: '🚇',
    color: '#80dcff',
    tag: '换乘',
    tip: '同一回合，紧接非出行牌打出「换乘」牌，触发额外效果。',
  },
};

const themeEffects = {
  dmg: (n) => '心态 −' + n,
  pierce: (n) => '无视护盾，心态 −' + n,
  shield: (n) => '自己 +' + n + ' 盾',
  heal: (n) => '单体心态 +' + n,
  groupHeal: (n) => '己方全体心态 +' + n,
  draw: (n) => '抽 ' + n + ' 张',
  tempMana: (n) => '自己 +' + n + ' 费',
  selfHpCost: (n) => '自己心态 −' + n,
  poison: (n) => '加班 +' + n,
  aoePoison: (n) => '加班 +' + n,
  manaLock: (n) => '锁 ' + n + ' 费',
  aoeManaLock: (n) => '锁 ' + n + ' 费',
  trap: (n) => '反击陷阱，心态 −' + n,
  steal: (n) => '偷 ' + n + ' 张牌',
  stealShield: (n) => '吸 ' + n + ' 盾',
  discardOpp: (n) => '敌弃 ' + n + ' 张',
  cloneHand: (n) => '复制手牌 ' + n + ' 张',
  cleanse: () => '净化自身',
  swapShield: () => '互换护盾',
  shatterShield: () => '击碎敌盾',
  mulligan: () => '整手重抽并补 1 张',
  detonatePoison: (n) => '引爆每层心态 −' + n + '（最多 5 层）',
};

function compileDeck(key, rows) {
  const theme = themes[key];
  const existing = theme.cards ?? [];
  const offset = existing.length;
  const compiled = rows.map(([art, name, cost, stats, bonus = false], i) => {
    const card = { art, name, cost, id: key + '_' + (offset + i + 1), upName: name + '★', deck: key };
    if (stats.options) {
      const { rarity, options } = stats,
        prism = rarity === 'prism';
      const describe = (k) =>
        (prism ? '随机两项：' : '随机一项：') +
        options.map((o) => luckEffects[o][0] + luckEffects[o][k]).join(' / ');
      return {
        ...card,
        rarity,
        options,
        cat: rarity.toUpperCase(),
        type: prism ? '棱彩' : '混沌',
        desc: describe(1),
        upDesc: describe(2),
      };
    }
    card.isAoe = !!stats.isAoe;
    const cat = card.isAoe
      ? 'AOE'
      : stats.steal || stats.swapShield || stats.cloneHand || stats.mulligan || stats.stealShield
        ? 'TRICK'
        : stats.manaLock || stats.discardOpp || stats.trap || stats.poison
          ? 'CTRL'
          : stats.dmg || stats.pierce
            ? 'ATK'
            : 'DEF';
    card.cat = cat;
    card.type = stats.groupHeal
      ? '群疗'
      : stats.heal
        ? '治疗'
        : { ATK: '单体', AOE: '群攻', DEF: '补给', CTRL: '控制', TRICK: '整活' }[cat];
    const lines = [[], []];
    for (const [field, pair] of Object.entries(stats)) {
      if (field === 'isAoe') continue;
      card[field] = pair[0];
      card['up' + field[0].toUpperCase() + field.slice(1)] = pair[1];
      if (field === 'multiHit') continue;
      pair.forEach((n, k) =>
        lines[k].push(
          themeEffects[field](n) + (field === 'dmg' && stats.multiHit ? ' × ' + stats.multiHit[k] : ''),
        ),
      );
    }
    if (bonus) {
      card.bonus = stats.dmg || stats.pierce ? 'attack' : 'ward';
      card.type = theme.tag + '·' + card.type;
    }
    [card.desc, card.upDesc] = lines.map(
      (row) =>
        (card.isAoe ? '敌全体 ' : '') +
        row.join('，') +
        (bonus
          ? '。' + theme.tag + (card.bonus === 'ward' ? ' +3 盾' : card.isAoe ? ' 各额外扣 1 心态' : ' 额外扣 2 心态')
          : ''),
    );
    return card;
  });
  theme.cards = existing.concat(compiled);
}

compileDeck('fit', fitness);

compileDeck('fun', leisure);

compileDeck('food', food);
compileDeck('commute', commute);
for (const [deck, rows] of Object.entries(highCost)) compileDeck(deck, rows);

// Archived cards are still needed to translate older replays.
export const cardArchive = Object.fromEntries(
  Object.entries(themes).map(([key, theme]) => [key, theme.cards]),
);
for (const [key, theme] of Object.entries(themes)) theme.cards = activeCards(key, theme.cards);

// Theme keys identify a card's origin (bonuses and upgrade paths), never a player choice.
export const workday = {
  name: '打工人的一天',
  art: '🌤️',
  color: '#d7ff52',
  tip: '职场、养生健身、休闲娱乐、吃喝拉撒、交通出行共用一个抽牌池，保留各自的连招。',
  cards: Object.values(themes).flatMap((t) => t.cards),
};
export const categories = { workday, ...themes };
export const deckId = 'workday';

function bonusReady(p, c, played = false) {
  if (!p || !c.bonus) return false;
  if (c.deck === 'commute') return !!p.lastPlayedDeck && p.lastPlayedDeck !== 'commute';
  if (c.deck === 'fit') return p.shield >= 4;
  if (c.deck === 'fun') return p.cardsPlayedThisTurn > 0;
  return p.hand.length <= (played ? 2 : 3);
}
export { bonusReady, themes };
