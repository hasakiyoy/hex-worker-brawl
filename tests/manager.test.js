import test from 'node:test';
import assert from 'node:assert/strict';
import { game, net } from '../src/session.js';
import { shifts } from '../src/data/day.js';
import { makeCard } from '../src/game/cards.js';
import { buildMatchState } from '../src/game/match.js';
import { executeCardPlay } from '../src/game/combat.js';
import { executeEndTurn } from '../src/game/turns.js';

function setup(size = 1) {
  game.size = size;
  net.myId = '0';
  const seats = Array.from({ length: size * 2 }, (_, i) => ({
    id: String(i),
    name: '座位' + i,
    role: i === 0 || i === 2 ? 'c_storm' : 'p_arc',
    deck: 'office',
  }));
  const g = (game.match = buildMatchState(seats, 'c_storm'));
  for (const p of g.players) {
    p.mana = 2;
    // 拆分需求 has no shield or overtime effect.
    p.hand = Array.from({ length: 2 }, () =>
      makeCard(shifts.fire.cards.find((c) => c.id === 'day_task')),
    );
  }
  return g.players;
}
function play(p, foe) {
  executeCardPlay(p.id, p.hand[0].uid, foe.id, p.id);
}
test('乱流快递只计成功出牌，每回合一次，护盾来源正确', () => {
  const [p, q] = setup();
  p.mana = 0;
  play(p, q);
  assert.deepEqual([p.cardsPlayedThisTurn, p.shield, q.poisonStacks], [0, 0, 0]);
  p.mana = 2;
  play(p, q);
  assert.deepEqual([p.shield, q.poisonStacks], [2, 1]);
  assert.equal(p.sources.shield, '座位0 · 乱流快递');
  assert.equal(q.sources.poisonStacks, p.sources.shield);
  play(p, q);
  assert.deepEqual([p.shield, q.poisonStacks], [2, 1]);
  const hp = q.hp;
  executeEndTurn(p.id);
  assert.deepEqual([q.hp, q.poisonStacks], [hp - 1, 0]);
  executeEndTurn(q.id);
  p.hand = [makeCard(shifts.fire.cards[2])];
  play(p, q);
  assert.deepEqual([p.shield, q.poisonStacks], [4, 1]);
});
test('乱流快递固定加 1，按五层上限、向下取整及衰减结算', (t) => {
  const rng = t.mock.method(Math, 'random', () => 0);
  for (const [roll, start, total, tick, remaining] of [
    [0, 0, 1, 1, 0],
    [0.4, 0.8, 1.8, 1, 0.8],
    [0.99, 3, 4, 4, 3],
    [0.6, 4, 5, 5, 4],
    [0.8, 5, 5, 5, 4],
  ]) {
    rng.mock.mockImplementation(() => roll);
    const [p, q] = setup();
    q.poisonStacks = start;
    play(p, q);
    assert.deepEqual([p.shield, q.poisonStacks], [2, total]);
    const hp = q.hp;
    executeEndTurn(p.id);
    assert.deepEqual([hp - q.hp, q.poisonStacks], [tick, remaining]);
  }
});
test('3v3 两位经理分别触发，只选存活敌人，可同时命中同一人', (t) => {
  const [a, b, c, d, e, f] = setup(3);
  d.hp = 0;
  const rng = t.mock.method(Math, 'random', () => 0.99);
  play(a, b);
  play(a, b);
  assert.deepEqual(
    game.match.players.map((p) => p.poisonStacks),
    [0, 0, 0, 0, 0, 1],
  );
  executeEndTurn(a.id);
  executeEndTurn(b.id);
  play(c, b);
  play(c, b);
  assert.deepEqual(
    game.match.players.map((p) => p.shield),
    [2, 0, 2, 0, 0, 0],
  );
  assert.deepEqual(
    game.match.players.map((p) => p.poisonStacks),
    [0, 0, 0, 0, 0, 2],
  );
  executeEndTurn(c.id);
  executeEndTurn(e.id);
  assert.equal(f.poisonStacks, 1);
  executeEndTurn(f.id);
  rng.mock.mockImplementation(() => 0);
  a.hand = [makeCard(shifts.fire.cards[2])];
  play(a, f);
  assert.deepEqual(
    game.match.players.map((p) => p.poisonStacks),
    [0, 1, 0, 0, 0, 1],
  );
});
