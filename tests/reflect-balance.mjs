// node tests/reflect-balance.mjs [games per mode] [first seed]
import { game, net } from '../src/session.js';
import { roles } from '../src/data/roles.js';
import { buildMatchState } from '../src/game/match.js';
import { runBotStep } from '../src/game/bots.js';
import { reflectCard } from '../src/game/reflect.js';

function randomStream(seed) {
  return () => {
    let t = (seed = (seed + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function play(size, seed) {
  Math.random = randomStream(seed);
  game.size = size;
  net.mode = 'host';
  net.myId = '0';
  const seats = Array.from({ length: size ? size * 2 : 10 }, (_, i) => ({
    id: String(i), name: 'AI ' + i, isBot: true,
    shift: ['free', 'fire', 'clock', 'team'][Math.floor(Math.random() * 4)],
  }));
  const g = (game.match = buildMatchState(seats, roles[Math.floor(Math.random() * roles.length)].id));
  let steps = 0, found = false, executed = false;
  while (!g.winnerId) {
    const actor = g.players[g.activeIdx];
    if (actor.hand.some((c) => c.id === reflectCard.id)) found = true;
    runBotStep(actor.id);
    while (net.pending) {
      if (++steps > 10000) throw Error('stalled AI');
      const { timer, step } = net.pending;
      clearTimeout(timer);
      net.pending = null;
      step();
      if (g.lastCard?.combo === '反甲秒杀') executed = true;
    }
  }
  return { rolled: !!g.reflectRolled, found, executed };
}
const count = Number(process.argv[2] ?? 500);
const first = Number(process.argv[3] ?? 1);
const orig = Math.random;
try {
  for (const size of [1, 2, 3, 4, 5, 0]) {
    const totals = { rolled: 0, found: 0, executed: 0 };
    for (let i = 0; i < count; i++) {
      const result = play(size, first + i + size * 1000000);
      for (const key of Object.keys(totals)) totals[key] += Number(result[key]);
    }
    console.log({ size, count, ...totals });
  }
} finally {
  Math.random = orig;
}
