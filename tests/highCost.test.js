import test from 'node:test';
import assert from 'node:assert/strict';
import { game, net } from '../src/session.js';
import { themes } from '../src/data/decks.js';
import { buildMatchState } from '../src/game/match.js';
import { makeCard, drawBase, drawCardIntoHand, promotion } from '../src/game/cards.js';
import { executeForgeCard } from '../src/game/actions.js';
import { executeCardPlay } from '../src/game/combat.js';
import { executeEndTurn } from '../src/game/turns.js';

function start(deck) {
  game.size = 2;
  game.deck = deck;
  game.privateHands = true;
  net.myId = 'p';
  game.match = buildMatchState(
    ['p', 'q', 'r', 's'].map((id) => ({ id, name: id, deck, role: 'c_storm' })),
    'c_storm',
  );
  return game.match.players;
}
for (const [deck, { cards }] of Object.entries(themes)) {
  test(deck + ' 高费牌数量逐档递减，达到费用上限才进入摸牌池', (t) => {
    const [p] = start(deck);
    assert.ok(p.hand.every((c) => c.cost <= 5));
    assert.deepEqual(
      [6, 7, 8, 9, 10].map((n) => cards.filter((c) => c.cost === n).length),
      [5, 4, 3, 2, 1],
    );
    t.mock.method(Math, 'random', () => 0.999999);
    for (let mana = 0; mana <= 12; mana++) {
      const card = drawBase([], mana);
      if (mana < 6) assert.ok(card.cost <= 5);
      else assert.equal(card.cost, Math.min(10, mana));
    }
  });
  test(deck + ' 从 5 费逐次升至 10 费，隐藏手牌且按实际费用结算', () => {
    const [p, q] = start(deck);
    p.hand = [makeCard(cards.find((c) => c.cost === 5))];
    p.maxMana = 10;
    for (let cost = 6; cost <= 10; cost++) {
      p.mana = 10;
      const prev = p.hand[0];
      const expect = promotion(prev);
      executeForgeCard(p.id, prev.uid, false, true);
      const card = p.hand[0];
      assert.equal(p.mana, 9);
      assert.equal(card.cost, cost);
      assert.equal(card.star, 2);
      assert.equal(card.deck, deck);
      assert.equal(card.id, expect.id);
      assert.notEqual(card.uid, prev.uid);
      assert.ok(!JSON.stringify(game.match.reports).includes(card.name));
      executeForgeCard(p.id, card.uid, false, true);
      assert.equal(p.hand[0], card);
      assert.equal(p.mana, 9);
      for (const seat of game.match.players) executeEndTurn(seat.id);
    }
    const max = p.hand[0];
    assert.equal(promotion(max), null);
    executeForgeCard(p.id, max.uid, false, true);
    assert.equal(p.mana, 10);
    assert.equal(p.forgedThisTurn, false);
    p.mana = 9;
    executeCardPlay(p.id, max.uid, q.id, p.id);
    assert.equal(p.hand[0], max);
    p.mana = 10;
    executeCardPlay(p.id, max.uid, q.id, p.id);
    assert.equal(game.match.lastCard.paid, 10);
    assert.equal(p.mana, 0);
    assert.ok(q.hp < 42);
  });
}
test('普通升星和同名合成不加费，非法升费不扣费，免费升费保留折扣', () => {
  const [p, q] = start('office');
  const base = themes.office.cards.find((c) => c.cost === 5);
  p.hand = [makeCard(base), makeCard(themes.office.cards[0])];
  for (const [a, uid] of [
    [q, p.hand[0].uid],
    [p, p.hand[1].uid],
    [p, null],
    [p, 'fake'],
  ])
    executeForgeCard(a.id, uid, false, true);
  assert.equal(p.mana, 1);
  assert.equal(p.forgedThisTurn, false);
  executeForgeCard(p.id, p.hand[0].uid);
  assert.deepEqual([p.hand[0].cost, p.hand[0].star, p.mana], [5, 2, 0]);
  p.hand = [makeCard(base, 1, 1)];
  drawCardIntoHand(p, base);
  assert.deepEqual([p.hand[0].cost, p.hand[0].star], [5, 2]);
  p.augments = [{ id: 'auto_star' }];
  executeForgeCard(p.id, p.hand[0].uid, false, true);
  assert.deepEqual([p.hand[0].cost, p.hand[0].discount, p.bonusUsed, p.mana], [6, 1, true, 0]);
});
