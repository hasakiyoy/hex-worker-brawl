import test from 'node:test';
import assert from 'node:assert/strict';
import { game } from '../src/session.js';
import { buildMatchState } from '../src/game/match.js';
import { executeCardPlay } from '../src/game/combat.js';
import { makeCard } from '../src/game/cards.js';
import { deskAction } from '../src/game/hand.js';
import { draftFor, refreshCost, resolveOffer } from '../src/game/offers.js';
import { visualTracker } from '../src/ui/visualEvents.js';
import { playedCard } from '../src/ui/played.js';

function setup(role = 'product', size = 2) {
  game.size = size;
  game.deck = 'office';
  game.match = buildMatchState(
    Array.from({ length: 2 * size }, (_, i) => ({ id: 'u' + i, name: '<u>' + i, role })),
    role,
  );
  const p = game.match.players[0];
  p.hand = [1, 2].map((i) =>
    makeCard({ id: 'dummy' + i, cost: 0, type: '单体', name: 'Test', desc: 'One hit', dmg: 1 }),
  );
  return game.match.players;
}
test('Six new job talents proc on first play only, both solo and team coverage', () => {
  for (const [role, key, value, shield, size] of [
    ['product', 'gold', 4, 1],
    ['backend', 'trapDmg', 3, 1],
    ['data', 'mana', 2, 1],
    ['qa', 'poisonStacks', 1, 2],
    ['growth', 'hp', 42, 1],
    ['growth', 'hp', 42, 4, 1],
    ['sre', 'hp', 21, 6],
  ]) {
    const [p, t, mate] = setup(role, size);
    if (role === 'qa') p.poisonStacks = 3;
    if (role === 'sre') p.hp = 21;
    for (const c of [...p.hand]) {
      executeCardPlay(p.id, c.uid, t.id);
      assert.equal(p[key], value, role);
      assert.equal(p.shield, shield, role);
      if (role === 'growth' && mate) assert.equal(mate.shield, 3);
    }
    assert.equal(p.cardsPlayedThisTurn, 2);
  }
});
test('Opening rerolls share one free use, never overdraft, and keep the second draft independent', () => {
  const [p] = setup();
  const g = game.match;
  const d = draftFor(g, p);
  for (let i = 0; i < 5; i++) {
    const msg = { type: 'REQ_REROLL', level: 0, i: i % 3, revision: i };
    assert.equal(resolveOffer(p, d, msg), i < 4);
    assert.equal(p.gold, Math.max(0, 3 - i));
    assert.equal(resolveOffer(p, d, msg), false);
    assert.equal(new Set(d.choices.map((x) => x.id)).size, 3);
  }
  assert(resolveOffer(p, d, { type: 'REQ_AUG', aug: d.choices[1] }));
  g.roundNum = 4;
  const next = draftFor(g, p, d);
  assert(resolveOffer(p, next, { type: 'REQ_REROLL', level: 1, revision: 0, i: 0 }));
  assert.deepEqual(
    next.choices.map((_, i) => refreshCost(next, i)),
    [Infinity, 0, 0],
  );
});
test('Desk actions reject invalid targets and replay, gestures do not mutate combat or replay after restore', () => {
  const [p, t] = setup();
  const g = game.match;
  const watch = visualTracker();
  const act = (action, targetId) =>
    deskAction({ playerId: p.id, gen: p.generation, game: g.game, round: g.roundNum, action, targetId });
  watch(g, p);
  act('paper', t.id);
  p.augments = [{ id: 'dummy' }];
  act('paper', p.id);
  act('paper', 'stranger');
  assert.equal(p.gold, 3);
  act('paper', t.id);
  act('coffee', t.id);
  assert.equal(p.gold, 3);
  assert.deepEqual(watch(g, p).gesture, { from: 0, to: 1, seq: 1, kind: 'paper' });
  assert.equal(watch(g, p), null);
  assert.equal(t.hp, 42);
  g.roundNum++;
  act('coffee', t.id);
  assert.equal(g.gesture.kind, 'coffee');
  assert.equal(watch(g, p, true), null);
  assert.equal(watch(g, p), null);
  p.hand = [];
  p.gold = 2;
  act('draw');
  assert.equal(p.hand.length, 0);
  p.gold = 6;
  act('draw');
  act('draw');
  assert.equal(p.hand.length, 1);
  assert.equal(p.gold, 3);
  g.roundNum++;
  p.hand = Array(6).fill(p.hand[0]);
  act('draw');
  assert.equal(p.gold, 3);
});
test('Latest play shows real cost, escaped actor and upgraded rules', () => {
  const g = {
    lastActor: '<script>',
    lastCard: { name: 'One', upName: 'Two', star: 2, cost: 3, paid: 1, upDesc: 'Two hits' },
  };
  for (const phone of [false, true]) {
    const html = playedCard(g, phone);
    assert.match(html, /&lt;script&gt;/);
    assert.match(html, /Two hits/);
    assert.match(html, /data-fee="1"/);
    assert.match(html, /<b>1<\/b>/);
  }
});

test('All desk gifts work at zero gold, share a cooldown, and change only presentation metadata', () => {
  const [p, enemy, mate, out] = setup();
  const g = game.match;
  p.augments = [{ id: 'one' }, { id: 'two' }];
  p.gold = 0;
  p.hand = [];
  out.hp = 0;
  const send = (action, targetId = enemy.id, data = {}) =>
    deskAction({
      action,
      targetId,
      playerId: p.id,
      game: g.game,
      gen: p.generation,
      round: g.roundNum,
      ...data,
    });
  const initial = structuredClone(g);
  for (const action of ['__proto__', 'constructor', 'money', ['egg'], null]) send(action);
  for (const target of [p.id, out.id, 'unknown']) send('pan', target);
  for (const data of [{ round: 0 }, { gen: 21 }, { game: 'old' }, { playerId: mate.id }])
    send('egg', enemy.id, data);
  assert.deepEqual(g, initial);
  const ids = ['coffee', 'pan', 'brief', 'flowers', 'egg', 'envelope', 'fish', 'award', 'paper'];
  for (const [i, kind] of ids.entries()) {
    const target = i % 2 ? mate : enemy;
    const before = structuredClone(g);
    send(kind, target.id);
    send('coffee');
    send('pan');
    before.players[0].propRound = before.roundNum;
    before.gesture = { kind, from: 0, to: i % 2 ? 2 : 1, seq: i + 1 };
    assert.deepEqual(g, before);
    g.roundNum++;
  }
});
