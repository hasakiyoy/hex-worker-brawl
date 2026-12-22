import test from 'node:test';
import assert from 'node:assert/strict';
import { game, net } from '../src/session.js';
import { shifts } from '../src/data/day.js';
import { workday } from '../src/data/decks.js';
import { poolFor, canRecover } from '../src/game/pool.js';
import { buildMatchState } from '../src/game/match.js';
import { drawBase, drawCardIntoHand, promotion, makeCard, applyInstantAugBonus } from '../src/game/cards.js';
import { executeForgeCard } from '../src/game/actions.js';
import { deskAction } from '../src/game/hand.js';
import { executeEndTurn } from '../src/game/turns.js';

function duel(shift = 'free') {
  game.size = 1;
  net.myId = 'p';
  game.match = buildMatchState(
    ['p', 'q'].map((id) => ({ id, name: id, shift, role: 'product' })),
    'product',
  );
  return game.match;
}

function checkCard(c) {
  assert.ok(c);
  assert.ok(!c.isAoe && !c.aoePoison && !c.upAoePoison && !c.groupHeal && !c.upGroupHeal, c.id);
  assert.ok(!c.chaos && !c.upChaos && !c.options?.some((k) => k === 'squad' || k === 'wave'), c.id);
}

test('单挑逐张检查普通、升星与随机牌，转到其他模式仍可用完整牌池', (t) => {
  game.size = 1;
  const cards = poolFor(1);
  assert.equal(cards.length, 144);
  assert.equal(cards.filter(canRecover).length, 23);
  cards.forEach(checkCard);
  let rate;
  t.mock.method(Math, 'random', () => rate);
  for (const card of workday.cards) {
    rate = { prism: 0.005, chaos: 0.02 }[card.rarity] ?? 0.5;
    const exclude = workday.cards.filter((c) => c !== card).map((c) => c.id);
    assert.equal(drawBase(exclude, 10), cards.includes(card) ? card : undefined, card.id);
    for (const size of [0, 2, 3, 4, 5, 6]) {
      game.size = size;
      assert.equal(drawBase(exclude, 10), card);
    }
    game.size = 1;
  }
});

test('单挑所有合法的 5–9 费牌都能升至 10 费，预览与实际获得的牌一致', () => {
  const [p] = duel().players;
  p.maxMana = 10;
  for (const base of poolFor(1).filter((c) => c.cost >= 5)) {
    p.hand = [makeCard(base)];
    for (let cost = base.cost + 1; cost <= 10; cost++) {
      const prev = p.hand[0];
      const preview = promotion(prev);
      checkCard(preview);
      assert.equal(preview.cost, cost);
      p.mana = 10;
      p.forgedThisTurn = false;
      executeForgeCard(p.id, prev.uid, false, true);
      assert.equal(p.hand[0].id, preview.id);
      assert.equal(p.hand[0].star, 2);
      assert.equal(p.mana, 9);
    }
    assert.equal(promotion(p.hand[0]), null);
  }
});

test('单挑起手、定向摸牌、加抽、海克斯、洗牌、弃补、交接都遵循本局牌池', () => {
  for (const shift of ['free', ...Object.keys(shifts)]) {
    const g = duel(shift);
    const [p, q] = g.players;
    for (const seat of g.players) {
      seat.hand.forEach(checkCard);
      assert.ok(seat.hand.some((c) => c.cost <= 1));
      if (shift !== 'free')
        assert.deepEqual(seat.hand.map(c => c.id), shifts[shift].cards.map(c => c.id));
      seat.augments = [{ id: 'reserve' }];
      seat.maxMana = 10;
    }
    p.gold = 10;
    const act = (action) => deskAction({
      action, game: g.game, round: g.roundNum, gen: p.generation,
      playerId: p.id, uid: p.hand[0].uid,
    });
    act('shuffle');
    assert.equal(p.gold, 8);
    p.hand.forEach(checkCard);
    act('swap');
    assert.ok(p.swapped);
    p.hand.forEach(checkCard);
    act('draw');
    assert.equal(p.gold, 5);
    p.hand.forEach(checkCard);
    p.hand = [];
    applyInstantAugBonus(p, { id: 'stock' });
    assert.ok(p.hand.length);
    p.hand.forEach(checkCard);
    p.hand = [];
    for (const id of ['fun_94', 'food_93', 'commute_28']) {
      drawCardIntoHand(p, workday.cards.find(c => c.id === id));
      p.hand.forEach(checkCard);
    }
    executeEndTurn(p.id);
    executeEndTurn(q.id);
    assert.equal(g.roundNum, 2);
    for (const seat of g.players) seat.hand.forEach(checkCard);
  }
});
