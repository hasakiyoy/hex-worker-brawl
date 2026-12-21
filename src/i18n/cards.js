import { cardArchive, themes } from '../data/decks.js';
import { shifts } from '../data/day.js';
import { luckEffects } from '../data/effects.js';
import { names } from './cardNames.js';
import { english } from './en.js';

const decks = {
  office: ['Office Brawl', 'Classic Office deck. Any role, any Augment. HR never has to know.'],
  fit: ['Wellness', 'Have 4+ Shield before playing a Charge card to trigger its bonus.', 'Charge'],
  fun: ['Off Duty', 'Encore bonuses kick in from the second card you play each turn.', 'Encore'],
  commute: [
    'Commute',
    'Play a Transfer card right after a non-Commute card on the same turn for a bonus.',
    'Transfer',
  ],
  food: [
    'Food & Flush',
    'Clean Plate triggers at 2 or fewer cards left after play, before drawing.',
    'Clean Plate',
  ],
};
const types = {
  单体: 'Strike',
  单体核爆: 'Nuke',
  无视护盾: 'Pierce',
  斩杀收割: 'Execute',
  '攻击＋治疗': 'Hit & heal',
  破盾克星: 'Shatter',
  连击: 'Flurry',
  盾猛转化: 'Bash',
  连携: 'Chain',
  精准: 'Precision',
  群攻AOE: 'AoE',
  终结AOE: 'Finisher',
  整活群吸: 'Drain',
  群控AOE: 'Lockdown',
  真实AOE: 'True AoE',
  周末团建: 'Retreat',
  早高峰: 'Rush hour',
  群盾反击: 'Shield AoE',
  整活偷牌: 'Swipe',
  整活吸盾: 'Siphon',
  混沌随机: 'Gamble',
  移花接木: 'Swap',
  复制镜像: 'Copy',
  偷取咖啡: 'Coffee heist',
  全手重抽: 'Redraw',
  转嫁诅咒: 'Pass on',
  单体治疗: 'Heal',
  召唤替身: 'Stand-in',
  控制锁费: 'Lock',
  陷阱反甲: 'Counter',
  持续折磨: 'DoT',
  弃牌破坏: 'Discard',
  反击陷阱: 'Trap',
  引爆加班: 'Detonate',
  沉默干扰: 'Disrupt',
  群体诅咒: 'Curse',
  精神威慑: 'Intimidate',
  过牌: 'Cycle',
  零费透支: 'Overdraft',
  绝对防御: 'Fortify',
  降噪防护: 'Mute',
  敌方全体: 'All rivals',
  整活: 'Trick',
  控制: 'Control',
  防御: 'Guard',
  团队治疗: 'Team heal',
  棱彩: 'Prism',
  混沌: 'Chaos',
  补给: 'Supply',
  治疗: 'Heal',
  群攻: 'AoE',
  群疗: 'Team heal',
};

// Read both tiers from the same card records used by the engine. Never mutate a wire card.
export function describe(c, star) {
  const stat = (key) => (star ? (c['up' + key[0].toUpperCase() + key.slice(1)] ?? c[key]) : c[key]);
  if (c.options)
    return (
      'Random ' +
      (c.rarity === 'prism' ? 2 : 1) +
      ': ' +
      c.options
        .map((k) => {
          const effect = luckEffects[k];
          return english[effect[0]] + ' ' + effect[star ? 2 : 1];
        })
        .join(' / ')
    );
  const parts = [];
  const add = (key, fn) => {
    if (stat(key)) parts.push(fn(stat(key)));
  };
  add('selfHpCost', (n) => 'Pay ' + n + ' Sanity');
  add('cleanse', () => 'Clear debuffs');
  add('shatterShield', () => 'Break all Shield');
  add('swapShield', () => 'Swap Shields');
  add('transferPoison', () => 'Pass all your Overtime to target');
  add('stealShield', (n) => 'Steal up to ' + n + ' Shield');
  add('steal', (n) => 'Steal ' + n + ' card' + (stat('stealDiscount') ? ' (−1 cost)' : ''));
  add('cloneHand', (n) => 'Copy ' + n + ' random card' + (stat('cloneStar') ? ' at ★' : ''));
  add('mulligan', () => 'Redraw hand +1' + (stat('mulliganStar') ? ', first card ★' : ''));
  add('discardOpp', (n) => 'Foe discards ' + n);
  add('manaLock', (n) => 'Lock ' + n + ' Caffeine next turn');
  add('aoeManaLock', (n) => 'Lock ' + n + ' Caffeine next turn');
  add('poison', (n) => '+' + n + ' Overtime');
  add('aoePoison', (n) => '+' + n + ' Overtime');
  add('detonatePoison', (n) => 'Bypass Shield, −' + n + ' Sanity per Overtime (max 5)');
  add('trap', (n) => 'Counter trap ' + n);
  add(
    'shieldBash',
    (n) => 'Sanity loss = ' + n + '× Shield. ' + (stat('keepHalfShield') ? 'Keep half' : 'Spend all') + ' Shield',
  );
  add('pierce', (n) => 'Bypass Shield, −' + n + ' Sanity');
  add('dmg', (n) => '−' + n + (stat('multiHit') ? ' × ' + stat('multiHit') : '') + ' Sanity');
  add('execHp', (n) => 'Double at ≤' + n + ' Sanity');
  add('comboDmg', (n) => n + ' instead if not first play');
  add('fullHpDmg', (n) => n + ' instead vs full Sanity');
  add('vampPerTarget', (n) => 'Heal ' + n + ' per target');
  add('chaos', (n) => 'Roll ×' + n + ': +8 Sanity / all rivals −4 Sanity / draw 3 / +2 Caffeine');
  add('heal', (n) => 'Heal ' + n);
  add('groupHeal', (n) => 'Team heals ' + n);
  add('shield', (n) => 'Gain ' + n + ' Shield');
  add('draw', (n) => 'Draw ' + n);
  add('tempMana', (n) => 'Gain ' + n + ' Caffeine');
  if (c.bonus)
    parts.push(
      decks[c.deck][2] +
        (c.bonus === 'ward' ? ' +3 Shield' : c.isAoe ? ' −1 more Sanity each' : ' −2 more Sanity'),
    );
  return (c.isAoe ? 'All rivals: ' : '') + parts.join('. ');
}
export const cardText = { ...types };
for (const [id, t] of Object.entries(themes)) {
  const [name, tip, tag] = decks[id];
  cardText[t.name] = name;
  cardText[t.tip] = tip;
  if (tag) cardText[t.tag] = tag;
  for (const c of cardArchive[id]) {
    const [base, up = base + '★'] = names[c.id];
    cardText[c.name] = base;
    cardText[c.upName] = up;
    cardText[c.upName.replaceAll('★', '')] = up.replaceAll('★', '');
    cardText[c.type] = c.type
      .split('·')
      .map((k) => cardText[k])
      .join(' · ');
    cardText[c.desc] = describe(c, false);
    cardText[c.upDesc] = describe(c, true);
  }
}
for (const s of Object.values(shifts))
  for (const c of s.cards) {
    const name = english[c.name] || cardText[c.name];
    cardText[c.name] = name;
    cardText[c.upName] = name + '★';
    if (c.origin)
      for (const desc of [c.desc, c.upDesc]) {
        const i = desc.lastIndexOf('。');
        cardText[desc] = cardText[desc.slice(0, i)] + '. ' + english[desc.slice(i + 1)];
      }
  }
