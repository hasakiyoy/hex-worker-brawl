import { applyInstantAugBonus, rollSingleAugment } from './cards.js';
import { roles } from '../data/roles.js';
import { broadcastLog } from './reports.js';

export function needsAugment(g, p) {
  return p.augments.length < (g.roundNum >= 4 ? 2 : 1);
}

export const DRAFT_SECONDS = 60;

export function draftFor(g, p, previous, now = Date.now()) {
  if (!g || !p || g.training || g.winnerId || p.hp <= 0 || p.auto || p.isBot || !needsAugment(g, p))
    return null;
  if (previous?.level === p.augments.length) {
    // A peer can inherit an untimed offer from an older host.
    previous.until ??= now + DRAFT_SECONDS * 1000;
    return previous;
  }
  const d = {
    level: p.augments.length,
    until: now + DRAFT_SECONDS * 1000,
    choices: [],
    slotUses: [0, 0, 0],
    revision: 0,
  };
  while (d.choices.length < 3)
    d.choices.push(rollSingleAugment([...p.augments, ...d.choices].map((a) => a.id)));
  return d;
}
export function refreshCost(d, i) {
  if (![0, 1, 2].includes(i)) return Infinity;
  const uses = d.slotUses?.[i];
  return uses === 0 || uses === 1 ? uses : Infinity;
}
function lockAugment(p, a, role) {
  if (role !== undefined) p.role = role;
  p.augments.push(a);
  applyInstantAugBonus(p, a);
  broadcastLog(p.name + ' 激活了【' + a.name + '】', 'aug');
  return true;
}

export function resolveOffer(p, d, msg, onReject, now = Date.now()) {
  const reject = (why) => {
    onReject?.(why);
    return false;
  };
  if (!d || d.level !== p.augments.length || now >= d.until) return reject('海克斯已锁定');
  if (
    (msg.level !== undefined && msg.level !== d.level) ||
    (msg.type === 'REQ_AUG' && msg.revision !== undefined && msg.revision !== d.revision)
  )
    return reject('选项已变化，请重新选择');
  if (msg.type === 'REQ_AUG' || msg.type === 'REQ_DRAFT_ROLE') {
    if (msg.role !== undefined && (d.level !== 0 || !roles.some((r) => r.id === msg.role))) return false;
    if (msg.type === 'REQ_DRAFT_ROLE') {
      if (!msg.role || msg.level !== 0) return false;
      d.role = msg.role;
      return true;
    }
    const a = d.choices.find((x) => x.id === msg.aug?.id);
    if (!a) return reject('选项已变化，请重新选择');
    return lockAugment(p, a, msg.role ?? d.role);
  }
  // A quote belongs to one slot. Parallel requests for different slots can both succeed.
  const cost = refreshCost(d, msg.i);
  if (!Number.isFinite(cost)) return reject('刷新次数已用完');
  if (
    !['REQ_REROLL', 'reroll'].includes(msg.type) ||
    msg.level !== d.level ||
    msg.slotRevision !== d.slotUses[msg.i]
  )
    return reject('选项已变化，请重新选择');
  if (p.gold < cost) return reject('金币不足');
  const pick = rollSingleAugment([...p.augments, ...d.choices].map((x) => x.id));
  if (!pick) return reject('没有足够的新选项');
  d.choices = d.choices.with(msg.i, pick);
  d.slotUses[msg.i]++;
  d.revision++;
  p.gold -= cost;
  if (cost) broadcastLog(p.name + ' · 花 1 金刷新海克斯', 'aug');
  return true;
}

// Peer rooms transfer offers with the host. The cloud keeps them out of public snapshots.
export function syncOffers(g, now, drafts) {
  let next = Infinity;
  for (const p of g.players) {
    const store = drafts ?? p;
    const key = drafts ? p.id : 'offer';
    const d = draftFor(g, p, store[key], now);
    if (d && now >= d.until) {
      lockAugment(p, d.choices[0], d.role);
    } else if (d) {
      store[key] = d;
      next = Math.min(next, d.until);
      continue;
    }
    delete store[key];
  }
  return next;
}
