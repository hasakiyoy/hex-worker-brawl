import { categories } from '../data/decks.js';

const healsTeam = (c) => c.groupHeal || c.upGroupHeal || c.options?.includes('squad');
const mysteryBox = (c) => c.chaos || c.upChaos;

export function canRecover(c) {
  return !!(c.heal || c.upHeal || healsTeam(c) || mysteryBox(c));
}

// Compare only cards in the same rarity and cost band. Healing takes precedence
// over secondary effects so a hybrid card never gets two modifiers.
export function drawWeight(c, shift) {
  if (canRecover(c)) return shift === 'team' || shift === 'clock' ? 3 : 4;
  if (shift === 'team' && (c.shield || c.upShield)) return 18;
  if (shift === 'clock' && c.cat === 'CTRL') return 18;
  return 12;
}

export function duelEligible(c) {
  return !(
    c.isAoe ||
    c.aoePoison ||
    c.upAoePoison ||
    healsTeam(c) ||
    mysteryBox(c) ||
    c.options?.includes('wave')
  );
}

// Rooms of different sizes share the catalog, never mutate it.
const duelPools = Object.fromEntries(
  Object.entries(categories).map(([id, group]) => [id, group.cards.filter(duelEligible)]),
);

export function poolFor(size, theme = 'workday') {
  return size === 1 ? duelPools[theme] : categories[theme]?.cards;
}
