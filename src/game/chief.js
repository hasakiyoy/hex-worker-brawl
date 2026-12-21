import { broadcastLog } from './reports.js';

// The seat determines the rules, even when a human hands control to AI.
const director = { hp: 180, shield: 5, budget: 3, sweep: 3 };
const raidDirector = { hp: 215, shield: 10, budget: 5, sweep: 4 };
export const bossRules = (coop) => (coop ? raidDirector : director);
export const handLimit = (player) => (player.boss ? 9 : 6);

export function enrage(p, log = broadcastLog) {
  if (p.boss && !p.rage && p.hp > 0 && p.hp <= p.maxHp / 2) {
    p.rage = true;
    log(p.name + ' · 终审狂暴！永久增伤 30% · 减伤 20%', 'hit');
  }
}

export function damage(a, b, n) {
  if (n <= 0) return 0;
  return Math.max(1, Math.round(n * (a.rage ? 1.3 : 1) * (b.rage ? 0.8 : 1)));
}

export function sweepBase(coop, rage, round) {
  return (rage ? 4 : bossRules(coop).sweep) + Math.max(0, round - 20);
}
export function sweepDamage(coop, p, round) {
  return damage(p, {}, sweepBase(coop, p.rage, round));
}
