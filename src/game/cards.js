import { handLimit } from './chief.js';
import { game } from '../session.js';
import { drawWeight, duelEligible, poolFor } from './pool.js';
import { cardArchive, workday } from '../data/decks.js';
import { HEX_AUGMENTS, odds } from '../data/augments.js';

const randomPick = (a) => a[Math.floor(Math.random() * a.length)];

// Preserve the pre-trim odds for the 6–10 band. Only the second step
// (picking a card within that band) uses the recipient's deck focus.
const originalTickets = (c) => (c.heal || c.groupHeal ? 1 : 2);
const earlyTickets = (cards) =>
  cards.reduce((n, c) => n + (!c.rarity && c.cost <= 5 ? originalTickets(c) : 0), 0);
const originalEarly = earlyTickets(Object.values(cardArchive).flat());
const activeEarly = earlyTickets(workday.cards);

function pickDraw(pool, shift) {
  if (!pool.length) return;
  let roll = Math.random();
  if (pool.some((c) => c.cost > 5)) {
    const early = pool.filter((c) => c.cost <= 5);
    const late = pool.filter((c) => c.cost > 5);
    const low = early.reduce((n, c) => n + originalTickets(c), 0) * originalEarly;
    const high = late.reduce((n, c) => n + originalTickets(c), 0) * activeEarly;
    const split = low / (low + high);
    if (roll < split) {
      pool = early;
      roll /= split;
    } else {
      pool = late;
      roll = (roll - split) / (1 - split);
    }
  }
  const total = pool.reduce((n, c) => n + drawWeight(c, shift), 0);
  let ticket = Math.floor(roll * total);
  return pool.find((c) => (ticket -= drawWeight(c, shift)) < 0);
}

function drawBase(exclude = [], maxMana = 10, openingLimit = false, shift = 'free') {
  const roll = Math.random(),
    tier = roll < 0.01 ? 'prism' : roll < 0.04 ? 'chaos' : undefined;
  const pool = poolFor(game.size).filter(
    (c) => c.cost <= (openingLimit ? 1 : Math.max(5, maxMana)) && !exclude.includes(c.id),
  );
  return (
    pickDraw(pool.filter((c) => c.rarity === tier), shift) ||
    pickDraw(pool.filter((c) => !c.rarity), shift)
  );
}

export function drawFor(player, exclude = [], openingLimit = false) {
  return drawBase(exclude, player.maxMana, openingLimit, player.shift);
}

function limitDebuffs(t) {
  t.poisonStacks = Math.max(0, Math.min(5, Math.round(t.poisonStacks * 10) / 10));
  t.nextManaLoss = t.boss ? 0 : Math.min(2, t.nextManaLoss);
}

function makeCard(base, star = 1, discount = 0) {
  return { ...base, uid: Math.random().toString(36).slice(2, 9), star, discount };
}

const allowed = (c) => game.size !== 1 || duelEligible(c);

// Reserve a cheap final draw only if the free opener would otherwise be unplayable.
export function dealOpening(player, plan) {
  if (plan) player.hand = plan.cards.filter(allowed).map((c) => makeCard(c));
  const count = player.boss ? 8 : 4;
  for (let i = player.hand.length; i < count; i++) {
    const guarantee = !plan && i === count - 1 && !player.hand.some((c) => c.cost <= 1);
    drawCardIntoHand(player, drawFor(player, [], guarantee));
  }
}
function drawCardIntoHand(playerObj, fixedCard) {
  if (playerObj.hand.length >= handLimit(playerObj)) return;
  const base = fixedCard && allowed(fixedCard) ? fixedCard : drawFor(playerObj);
  const existingIdx = playerObj.hand.findIndex((c) => c.id === base.id && c.star === 1);
  if (existingIdx !== -1) {
    playerObj.hand[existingIdx].star = 2;
    if (playerObj.shiftNotes) playerObj.shiftNotes.merges++;
    return { merged: true, cardName: base.upName };
  } else {
    playerObj.hand.push(makeCard(base, 1));
    return { merged: false, cardName: base.name };
  }
}

function hasAug(p, augId) {
  return p.augments.some((a) => a.id === augId);
}

function getEffectiveCost(p, card) {
  let cost = Math.max(0, card.cost - (card.discount || 0));
  if (hasAug(p, 'ppt_storm') && p.cardsPlayedThisTurn === 0) {
    cost = Math.max(0, cost - 1);
  }
  return cost;
}

function applyInstantAugBonus(p, aug) {
  if (aug.id === 'reserve') p.gold += 4;
  if (aug.id === 'vest') {
    p.shield += 9;
    (p.sources ??= {}).shield = aug.name;
  }
  if (aug.id === 'stock') {
    drawCardIntoHand(p);
    drawCardIntoHand(p);
  }
  if (aug.id === 'health') {
    p.maxHp += 6;
    p.hp += 6;
  }
  if (aug.id === 'coffee_iv') p.hp = Math.min(p.maxHp, p.hp + 10);
  else if (aug.id === 'ot_king') p.mana += 1;
}

// Both the preview and the authority derive the destination from the source card.
// The card's original deck follows it even if another player stole it.
export function promotion(card) {
  if (!card || card.cost < 5 || card.cost >= 10) return null;
  const pool = poolFor(game.size, card.deck ?? 'office');
  if (!pool) return null;
  const index = pool.filter((c) => c.cost === card.cost).findIndex((c) => c.id === card.id);
  if (index < 0) return null;
  const nextCost = (c) => c.cost === card.cost + 1;
  let next = pool.filter(nextCost);
  // Some themes have only group finishers at 10 cost.
  if (!next.length && game.size === 1) next = poolFor(1).filter(nextCost);
  return next.length ? next[index % next.length] : null;
}

function forgePlan(p) {
  if (!p) return null;
  if (hasAug(p, 'auto_star') && !p.bonusUsed) return { bonus: true, cost: 0 };
  if (p.forgedThisTurn) return null;
  return { bonus: false, cost: hasAug(p, 'big_pie') ? 0 : 1 };
}

function rollSingleAugment(excludeIds) {
  const pool = HEX_AUGMENTS.filter((a) => !excludeIds.includes(a.id));
  if (!pool.length) return null;
  const n = Math.random() * 100;
  return (
    randomPick(
      pool.filter(
        (a) => a.tier === (n < odds.silver ? 'silver' : n < 100 - odds.prism ? 'gold' : 'prism'),
      ),
    ) || randomPick(pool)
  );
}
export {
  applyInstantAugBonus,
  drawBase,
  drawCardIntoHand,
  forgePlan,
  getEffectiveCost,
  hasAug,
  limitDebuffs,
  makeCard,
  randomPick,
  rollSingleAugment,
};
