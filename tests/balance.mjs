// node tests/balance.mjs [number of paired seeds] [first seed]
// To compare revisions, run the same script in both trees, including the baseline.
import { game, net } from '../src/session.js';
import { roles } from '../src/data/roles.js';
import { buildMatchState } from '../src/game/match.js';
import { runBotStep } from '../src/game/bots.js';

const pairs = Number(process.argv[2] ?? 1000);
const start = Number(process.argv[3] ?? 1);
const manager = 'c_storm';
function randomStream(seed) {
  return () => {
    let t = (seed = (seed + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function play(left, right, second, seed) {
  Math.random = randomStream(seed);
  game.size = left.length;
  game.deck = 'office';
  net.mode = 'host';
  net.myId = '0';
  const seats = left.flatMap((role, i) => (second ? [right[i], role] : [role, right[i]]));
  const g = (game.match = buildMatchState(
    seats.map((role, i) => ({ id: String(i), role, name: role + i, deck: 'office', shift: 'free' })),
    seats[0],
  ));
  // Use human seats so no automatic starting augment. Enable AI only during
  // the acting seat's decisions, never for an incoming seat's round 4 draft.
  let steps = 0;
  while (!g.winnerId && g.roundNum <= 2000) {
    const actor = g.players[g.activeIdx];
    actor.auto = true;
    runBotStep(actor.id);
    while (net.pending) {
      if (++steps > 100000) throw Error('stalled AI');
      const { timer, step } = net.pending;
      clearTimeout(timer);
      net.pending = null;
      step();
    }
    actor.auto = false;
    if (g.players.some((p) => p.augments.length)) throw Error('unexpected augment');
  }
  if (!g.winnerId) return 'timeout';
  if (g.winnerId === 'draw') return 'draw';
  const winner = g.players.find((p) => p.id === g.winnerId);
  return winner.team === (second ? 2 : 1) ? 'win' : 'loss';
}
function series(left, right) {
  const sides = [false, true].map((second) => {
    const count = { win: 0, loss: 0, draw: 0, timeout: 0 };
    for (let i = start; i < start + pairs; i++) count[play(left, right, second, i)]++;
    return count;
  });
  console.log(JSON.stringify({ left, right, start, pairs, first: sides[0], second: sides[1] }));
}
const orig = Math.random;
try {
  for (const role of roles) if (role.id !== manager) series([manager], [role.id]);
  series([manager, manager, 'p_arc'], ['c_die', 'c_heal', 'p_arc']);
} finally {
  Math.random = orig;
}
