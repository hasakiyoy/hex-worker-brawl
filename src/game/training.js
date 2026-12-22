// Training controls the deal and the finish line only. Card effects and merging
// still run through the regular combat and hand code.
import { shifts } from '../data/day.js';
import { drawCardIntoHand, makeCard } from './cards.js';
import { broadcastLog } from './reports.js';
import { emit } from './events.js';

// Practice labels describe the attack. Ordinary cards keep their original copy.
const attack = {
  ...shifts.fire.cards.find((c) => c.id === 'day_task'),
  desc: '攻击 3 点，待办 +1',
  upDesc: '攻击 5 点，待办 +2',
};
const [off, gym] = shifts.clock.cards;
export function startTraining(g) {
  g.training = { rounds: 3, linked: false };

  for (const p of g.players) {
    p.role = 'c_storm';
    p.augments = [];
    p.gold = 3;
    p.hp = p.maxHp = 42;
    p.shield = p.mana = p.maxMana = 0;

    p.hand = [];
  }
  const [player, bot] = g.players;
  player.mana = player.maxMana = 1;
  player.hand.push(makeCard(attack));
  bot.name = '陪练小周';
}
export function trainingDraw(g, p) {
  if (p.isBot) {
    p.hand = [makeCard(attack, g.roundNum === 3 ? 2 : 1)];
    return;
  }
  if (g.roundNum === 2) {
    const one = p.hand.some((c) => c.id === attack.id && c.star === 1);
    if (!one) drawCardIntoHand(p, attack);
    const res = drawCardIntoHand(p, attack);
    if (res?.merged) {
      g.training.merged = true;
      broadcastLog('合成成功 · 两张拆分需求自动合成拆分需求★，攻击从 3 点升到 5 点。', 'aug');
    }
  } else if (g.roundNum === 3) {
    // Keep existing cards, even after a reroll or an early end.
    for (const c of [off, gym]) if (!p.hand.some((x) => x.id === c.id)) p.hand.unshift(makeCard(c));
    p.hand.sort((a, b) => priority(a) - priority(b));
    broadcastLog('职场 × 生活 · 同回合先准点下班，再去健身，可以额外获得 3 盾。', 'turn');
  }
}
function priority(c) {
  return c.id === off.id ? 0 : c.id === gym.id ? 1 : 2;
}
export function finishTraining(g, current) {
  if (!g.training || !current.isBot || g.roundNum !== g.training.rounds) return false;
  const [a, b] = g.players;
  g.winnerId = a.hp === b.hp ? 'draw' : a.hp > b.hp ? a.id : b.id;
  broadcastLog(
    '入职短局结束 · 剩余心态 ' +
      a.hp +
      ' 比 ' +
      b.hp +
      ' · ' +
      (g.winnerId === 'draw' ? '平局' : (a.hp > b.hp ? a.name : b.name) + '获胜'),
    'turn',
  );
  emit(
    'finished',
    g.players.filter((p) => p.id === g.winnerId),
  );
  return true;
}
