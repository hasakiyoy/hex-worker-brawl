import test from 'node:test';
import assert from 'node:assert/strict';
import { game, net } from '../src/session.js';
import { buildMatchState } from '../src/game/match.js';
import { deskAction, caffeineBlock } from '../src/game/hand.js';
import { executeEndTurn } from '../src/game/turns.js';
import { drawFor } from '../src/game/cards.js';
import { poolFor, canRecover } from '../src/game/pool.js';

function setup() {
  game.size = 1;
  net.myId = 'p';
  game.match = buildMatchState(
    ['p', 'q'].map((id) => ({ id, name: id, shift: 'fire', role: 'product' })),
    'product',
  );
  const g = game.match;
  for (const seat of g.players) seat.augments = [{ id: 'reserve' }];
  const [p, q] = g.players;
  const request = (seat = p) => ({
    action: 'buyCaffeine', playerId: seat.id, round: g.roundNum, gen: seat.generation, game: g.game,
  });
  return { g, p, q, request };
}

test('买咖啡每人每回合一次，交接后清除，旧包无效', () => {
  const { g, p, q, request } = setup();
  p.gold = 10;
  const buy = { ...request(), price: 0, amount: 99 };
  g.clock = { key: '1-0', step: 0, until: 16000 };
  deskAction(buy, 2000);
  deskAction(buy, 2001);
  assert.deepEqual([p.gold, p.mana, p.maxMana, p.caffeineRound, p.cardsPlayedThisTurn], [7, 2, 1, 1, 0]);
  assert.equal(g.clock.until, 16000);
  assert.equal(caffeineBlock(g, p), '本回合已购买');
  delete g.clock;
  executeEndTurn(p.id);
  deskAction(request(q));
  assert.deepEqual([q.gold, q.mana, q.maxMana], [0, 2, 1]);
  executeEndTurn(q.id);
  assert.equal(g.roundNum, 2);
  assert.equal(p.mana, p.maxMana);
  deskAction(buy);
  assert.equal(p.gold, 9);
  assert.equal(caffeineBlock(g, p), '');
  deskAction(request());
  assert.deepEqual([p.mana, p.maxMana, p.gold], [3, 2, 6]);
});

test('拦截托管、选海克斯、余额不足、非本人回合、超时和无效购买', () => {
  for (const [match, seat, packet] of [
    [{ training: {} }, {}], [{ openingPending: true }, {}], [{ afterTutorial: 'waiting' }, {}],
    [{ winnerId: 'q' }, {}], [{ clock: { until: 100 } }, {}], [{ activeIdx: 1 }, {}],
    [{}, { auto: true }], [{}, { left: true }], [{}, { managed: true }], [{}, { hp: 0 }],
    [{}, { isBot: true }], [{}, { gold: 2 }], [{}, { offer: {} }], [{}, { augments: [] }],
    [{ roundNum: 4 }, {}], [{}, {}, { game: 'stale' }], [{}, {}, { gen: 99 }], [{}, {}, { round: 2 }],
  ]) {
    const { g, p, request } = setup();
    Object.assign(g, match);
    Object.assign(p, seat);
    const gold = p.gold;
    deskAction({ ...request(), ...packet }, 100);
    assert.deepEqual([p.gold, p.mana, p.caffeineRound], [gold, 1, 0]);
  }
});

test('免费互动请喝咖啡不加咖啡因，和购买互不占次数', () => {
  const { g, p, q, request } = setup();
  deskAction({ ...request(), action: 'coffee', targetId: q.id }, 300);
  assert.equal(g.gesture.kind, 'coffee');
  assert.deepEqual([p.gold, p.mana, p.caffeineRound, q.mana], [3, 1, 0, 0]);
  deskAction(request(), 301);
  assert.deepEqual([p.gold, p.mana, p.caffeineRound], [0, 2, 1]);
});

test('不同玩家的治疗、护盾和控制权重独立，复合治疗不叠加', (t) => {
  let roll, draws = 0;
  t.mock.method(Math, 'random', () => ++draws % 2 ? 0.5 : roll);
  for (const size of [1, 3]) {
    game.size = size;
    const pool = poolFor(size);
    const low = pool.filter(c => !c.rarity && c.cost <= 5);
    const normal = low.find(c => c.cat === 'ATK' && !c.shield && !c.upShield && !canRecover(c));
    const shield = low.find(c => c.shield && c.cat !== 'CTRL' && !canRecover(c));
    const control = low.find(c => c.cat === 'CTRL' && !c.shield && !c.upShield && !canRecover(c));
    const mixed = low.find(c => c.cat === 'CTRL' && c.shield && !canRecover(c));
    const both = low.find(c => canRecover(c) && (c.shield || c.upShield));
    // Against one ordinary card, weight 1/3 wins 15 of 60, 1/4 wins 12 and 1.5 wins 36.
    for (const [card, expected] of [
      [low.find(c => c.heal), [15, 12, 12, 15]], [both, [15, 12, 12, 15]],
      [mixed, [30, 36, 36, 30]], [shield, [30, 36, 30, 30]], [control, [30, 30, 36, 30]],
    ]) {
      assert.ok(card && normal);
      const exclude = pool.filter(c => c !== normal && c !== card).map(c => c.id);
      const counts = ['fire', 'team', 'clock', 'free'].map(shift => {
        let n = 0;
        for (let i = 0; i < 60; i++) {
          roll = (i + 0.5) / 60;
          if (drawFor({ shift, maxMana: 5 }, exclude) === card) n++;
        }
        return n;
      });
      assert.deepEqual(counts, expected, card.name);
    }
  }
});
