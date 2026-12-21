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
  if (!d.revision) return i === 'all' ? 0 : Infinity;
  return [0, 1, 2].includes(i) && !d.used[i] ? 1 : Infinity;
}
export function resolveOffer(p, d, msg, onReject) {
  const reject = (why) => {
    onReject?.(why);
    return false;
  };
  if (!d || d.level !== p.augments.length) return reject('海克斯已锁定');
  if (
    (msg.level !== undefined && msg.level !== d.level) ||
    (msg.revision !== undefined && msg.revision !== d.revision)
  )
    return reject('选项已变化，请重新选择');
  if (msg.type === 'REQ_AUG') {
    const a = d.choices.find((x) => x.id === msg.aug?.id);
    if (!a) return reject('选项已变化，请重新选择');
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
    return reject('选项已变化，请重新选择');
  const cost = refreshCost(d, msg.i);
  if (!Number.isFinite(cost)) return reject(d.revision ? '刷新次数已用完' : '请先免费整组刷新');
  if (p.gold < cost) return reject('金币不足');
  // Stage the entire draw. Even the last replacement can fail without committing the others.
  const next = d.choices.slice();
  const excluded = [...p.augments, ...d.choices].map((x) => x.id);
  for (const slot of cost ? [msg.i] : [0, 1, 2]) {
    const pick = rollSingleAugment(excluded);
    if (!pick) return reject('没有足够的新选项');
    excluded.push(pick.id);
    next[slot] = pick;
  }
  d.choices = next;
  if (cost) d.used[msg.i] = true;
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
