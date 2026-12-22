import { game, net } from '../session.js';
import { needsAugment, syncOffers } from './offers.js';
import { deskAction } from './hand.js';
import { emit } from './events.js';
import { broadcastLog } from './reports.js';
import { checkBattleEnd, executeEndTurn } from './turns.js';

// The room authority supplies the mode. A quick AI game is never matchmaking.
export function turnLimit(mode, seconds) {
  if (mode !== 'friends') return 15;
  return [0, 15, 30, 60, 90].includes(seconds) ? seconds : 60;
}

export const requiredVotes = (count) => Math.floor(count / 2) + 1;
export function electorate(g, p) {
  return g.players.filter(
    (x) => (p.team ? x.team === p.team : x === p) && !x.isBot && !x.managed && !x.left && x.hp > 0,
  );
}
function reject(g, team) {
  delete g.votes[team];
  broadcastLog('投降投票未通过', 'turn');
}

export function surrender(id, request, now = Date.now()) {
  const g = game.match;
  if (!g || g.winnerId || g.training || request.game !== g.game) return;
  const p = g.players.find((x) => x.id === id);
  if (!p || p.isBot || p.managed || p.left || p.hp <= 0 || request.gen !== p.generation) return;
  const team = p.team;
  const voters = electorate(g, p);
  const ballot = g.votes?.[team];
  if (ballot) {
    if (
      ballot.until <= now ||
      ballot.id !== request.ballot ||
      !ballot.ids.includes(id) ||
      ballot.yes.includes(id) ||
      ballot.no.includes(id) ||
      typeof request.yes !== 'boolean'
    )
      return;
    (request.yes ? ballot.yes : ballot.no).push(id);
    if (ballot.yes.length < ballot.needed) {
      if (ballot.ids.length - ballot.no.length < ballot.needed) reject(g, team);
      return emit('change');
    }
  } else {
    if (
      request.ballot != null ||
      request.yes !== true ||
      request.turn !== g.roundNum ||
      (team && g.votedAt?.[team] === g.roundNum)
    )
      return;
    if (voters.length > 1) {
      (g.votedAt ??= {})[team] = g.roundNum;
      (g.votes ??= {})[team] = {
        id: g.roundNum,
        ids: voters.map((x) => x.id),
        needed: requiredVotes(voters.length),
        yes: [id],
        no: [],
        until: now + 30000,
      };
      return emit('change');
    }
  }
  if (team && g.votes) delete g.votes[team];
  for (const x of g.players) {
    if ((team ? x.team === team : x === p) && x.hp > 0) {
      x.surrendered = true;
      x.hp = 0;
    }
  }
  broadcastLog(p.name + (ballot ? ' · 小队投降通过' : ' · 已投降'), 'ko');
  checkBattleEnd();
  const active = g.players[g.activeIdx];
  if (!g.winnerId && active.hp <= 0) return executeEndTurn(active.id);
  emit('change');
}

// Only the active seat's confirmed draft and accepted plays start a new
// decision window. Reconnects, rerolls and other syncs keep the deadline.
export function armClock(now = Date.now(), drafts) {
  clearTimeout(net.alarm);
  const g = game.match;
  if (!g || g.winnerId || g.training || net.mode === 'join' || net.cloudSend) return;
  const nextDraft = syncOffers(g, now, drafts);
  const p = g.players[g.activeIdx];
  if (
    g.openingPending &&
    !g.players.some((x) => !x.isBot && !x.auto && x.hp > 0 && !x.augments.length)
  ) {
    g.openingPending = false;
    if (p.isBot || p.auto) emit('bot', p.id);
  }
  const deadlines = Number.isFinite(nextDraft) ? [nextDraft] : [];
  for (const [team, v] of Object.entries(g.votes || {})) {
    if (v.until <= now) reject(g, team);
    else deadlines.push(v.until);
  }
  if (
    !g.openingPending &&
    !needsAugment(g, p) &&
    g.turnSeconds &&
    g.afterTutorial !== 'waiting' &&
    !p.isBot &&
    p.hp > 0
  ) {
    const key = g.roundNum + '-' + g.activeIdx;
    const step = p.cardsPlayedThisTurn || 0;
    if (g.clock?.key !== key || (!p.auto && g.clock.step !== step)) {
      g.clock = { key, step, until: now + g.turnSeconds * 1000 };
    } else if (p.auto) {
      // A bot play must not unlock a seat already taken over on timeout.
      g.clock.step = step;
    }
    if (!p.auto) deadlines.push(g.clock.until);
  } else delete g.clock;
  g.clockNow = now; // Also synchronizes prop cooldowns during bot turns and untimed games.
  if (!deadlines.length) return;
  net.alarm = setTimeout(
    () => {
      if (g !== game.match || g.winnerId || net.mode === 'join' || net.cloudSend) return;
      if (!expireTurn()) emit('change');
    },
    Math.max(0, Math.min(...deadlines) - now),
  );
  net.alarm.unref?.();
}

export function expireTurn(now = Date.now()) {
  const g = game.match;
  if (!g?.clock || g.winnerId || g.clock.until > now) return false;
  const p = g.players[g.activeIdx];
  if (p.isBot || p.auto || p.hp <= 0 || g.clock.key !== g.roundNum + '-' + g.activeIdx) return false;
  broadcastLog(p.name + ' · 出牌超时，AI 接管', 'turn');
  deskAction({ playerId: p.id, gen: p.generation, game: g.game, action: 'auto' });
  return true;
}
