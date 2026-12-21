import test from 'node:test';
import assert from 'node:assert/strict';
import { matchmaking, waitMs } from '../server/matching.js';
import { seatLayout } from '../src/ui/seating.js';
import { workday, themes } from '../src/data/decks.js';
import { shifts } from '../src/data/day.js';
import { drawBase, dealOpening } from '../src/game/cards.js';

test('Queue disallows duplicate accounts, respects cancellation, expiry, and mode isolation', () => {
  let time = 0;
  const pairs = [];
  const q = matchmaking({
    clock: () => time,
    notify: (s, msg) => (s.msg = msg),
    eligible: (s) => !s.closed,
    launch: (all) => pairs.push(all.map((x) => x.ws)),
  });
  const a = { session: { id: 'a' } },
    b = {},
    c = {},
    d = { session: { id: 'a' } },
    e = {};
  const join = (ws, size = 1) => q.join(ws, { size });
  join(a);
  join(d);
  assert.equal(d.msg.reason, 'duplicate');
  assert.equal(waitMs, 120000);
  time = 119999;
  join(b, 2);
  join(a);
  assert.equal(pairs.length, 0);
  time = 120000;
  join(c);
  assert.equal(a.msg.reason, 'timeout');
  assert.equal(c.msg.count, 1);
  q.cancel(c);
  assert.equal(c.msg.reason, 'cancel');
  join(e);
  e.closed = true;
  join(d);
  join(c);
  assert.deepEqual(pairs, [[d, c]]);
  assert(!q.has(c));
  assert(q.has(b));
  q.cancel(b);
});
test('All modes start only with a complete human roster', () => {
  for (const [size, total] of [
    [1, 2],
    [2, 4],
    [3, 6],
    [4, 8],
    [5, 10],
    [0, 10],
    [6, 6],
  ]) {
    let n = 0;
    const q = matchmaking({
      notify: () => {},
      eligible: () => true,
      launch: (tickets) => (n = tickets.length),
    });
    for (let i = 0; i < total; i++) {
      assert.equal(n, 0);
      q.join({}, { size });
    }
    assert.equal(n, total);
  }
});
test('Unified workday draw includes every category and legacy deck names cannot restrict it', () => {
  assert.equal(workday.cards.length, 472);
  assert.equal(new Set(workday.cards.map((c) => c.id)).size, 472);
  for (const t of Object.values(themes)) {
    const pick = t.cards.find((c) => !c.rarity && c.cost < 6);
    const exclude = workday.cards.filter((c) => c !== pick).map((c) => c.id);
    assert.equal(drawBase(exclude, 1).id, pick.id);
  }
});
test('Seat layouts preserve identity, avoid overlap and keep the boss at the head', () => {
  for (const scene of ['day', 'night', 'review']) {
    for (const size of [1, 2, 3, 4, 5, 6, 0]) {
      const people = Array.from({ length: size === 6 ? 6 : size * 2 || 10 }, (_, i) => ({
        id: i,
        boss: size === 6 && i === 0,
        team: size === 6 ? (i ? 1 : 2) : size ? 1 + (i % 2) : 0,
      }));
      for (const me of people) {
        const seats = seatLayout(people, me, scene);
        if (size === 6) assert.equal(seats[0].x, 50);
        for (const [i, a] of seats.entries())
          for (const b of seats.slice(i + 1)) {
            assert(Math.abs(a.x - b.x) >= 15 || Math.abs(a.y - b.y) >= 34, scene + size);
          }
      }
    }
  }
});
test('Free hands always include a cheap opener, later draws stay unrestricted and fixed shifts keep all four cards', (t) => {
  const normal = workday.cards.filter((c) => !c.rarity && c.cost <= 5);
  const index = normal.findIndex((c, i) => i / normal.length > 0.04 && c.cost >= 3);
  assert(index >= 0);
  const coin = (index + 0.5) / normal.length;
  t.mock.method(Math, 'random', () => coin);
  for (const boss of [false, true]) {
    const p = { boss, hand: [], maxMana: 1 };
    dealOpening(p, null);
    assert(p.hand.slice(0, -1).every((c) => c.cost >= 3));
    assert(p.hand.at(-1).cost <= 1);
    assert(drawBase([], p.maxMana).cost >= 3);
  }
  for (const plan of Object.values(shifts)) {
    const p = { hand: [], maxMana: 1 };
    dealOpening(p, plan);
    assert.deepEqual(
      p.hand.map((c) => c.id),
      plan.cards.map((c) => c.id),
    );
  }
});
