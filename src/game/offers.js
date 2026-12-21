import { applyInstantAugBonus, rollSingleAugment } from './cards.js';
import { roles } from '../data/roles.js';
import { broadcastLog } from './reports.js';

export function needsAugment(g, p) {
  return p.augments.length < (g.roundNum >= 4 ? 2 : 1);
}

export function draftFor(g, p, previous) {
  if (!g || !p || g.training || g.winnerId || p.hp <= 0 || p.auto || p.isBot || !needsAugment(g, p))
    return null;
  if (previous?.level === p.augments.length) return previous;
  const d = { level: p.augments.length, choices: [], used: [false, false, false], revision: 0 };
  while (d.choices.length < 3)
    d.choices.push(rollSingleAugment([...p.augments, ...d.choices].map((a) => a.id)));
  return d;
}
export function refreshCost(d, i) {
  if (![0, 1, 2].includes(i)) return Infinity;
  // Opening: one shared free reroll. Round four keeps one free reroll per slot.
  return d.level === 0 ? (d.revision ? 1 : 0) : d.used[i] ? Infinity : 0;
}
export function resolveOffer(p, d, msg) {
  if (!d || d.level !== p.augments.length) return false;
  if (msg.type === 'REQ_AUG') {
    const a = d.choices.find((x) => x.id === msg.aug?.id);
    if (!a) return false;
    if (msg.role !== undefined) {
      if (d.level !== 0 || !roles.some((r) => r.id === msg.role)) return false;
      p.role = msg.role;
    }
    p.augments.push(a);
    applyInstantAugBonus(p, a);
    broadcastLog(p.name + ' 激活了【' + a.name + '】', 'aug');
    return true;
  }
  if (
    !['REQ_REROLL', 'reroll'].includes(msg.type) ||
    msg.level !== d.level ||
    msg.revision !== d.revision
  )
    return false;
  const cost = refreshCost(d, msg.i);
  if (p.gold < cost) return false;
  d.choices[msg.i] = rollSingleAugment([...p.augments, ...d.choices].map((a) => a.id));
  d.used[msg.i] = true;
  d.revision++;
  p.gold -= cost;
  if (cost) broadcastLog(p.name + ' · 花 1 金刷新海克斯', 'aug');
  return true;
}
// Peer mode transfers the authority with the match. Cloud offers stay in r.drafts.
export function peerOffers(g) {
  if (!g || g.training) return;
  for (const p of g.players) {
    const d = draftFor(g, p, p.offer);
    if (d) p.offer = d;
    else delete p.offer;
  }
}
