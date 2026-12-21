import test from 'node:test';
import assert from 'node:assert/strict';
import { game, net } from '../src/session.js';
import { themes, workday, bonusReady } from '../src/data/decks.js';
import { buildMatchState } from '../src/game/match.js';
import { makeCard, limitDebuffs } from '../src/game/cards.js';
import { executeCardPlay } from '../src/game/combat.js';
import { executeEndTurn } from '../src/game/turns.js';
import { deskAction } from '../src/game/hand.js';

function start(deck = 'office') {
  game.deck = deck;
  game.size = 2;
  game.match = buildMatchState(
    [net.myId, 'b', 'c', 'd'].map((id) => ({ id, name: id })),
    'c_storm',
  );
  return game.match.players;
}

const ids = new Set();
for (const [key, count] of Object.entries({ office: 127, fit: 115, fun: 115, food: 115, commute: 28 })) {
  test(key + ' 普通牌与升星牌均可结算', () => {
    const cards = themes[key].cards;
    assert.equal(cards.length, count);
    for (const c of cards) {
      assert.ok(!ids.has(c.id), c.id);
      ids.add(c.id);
      for (const star of [1, 2]) {
        const players = start(key),
          [me, target] = players;
        const card = makeCard(c, star);
        me.hand = [card, ...cards.slice(0, 2).map((x) => makeCard(x))];
        Object.assign(me, {
          mana: 10,
          cardsPlayedThisTurn: 1,
          lastPlayedDeck: 'office',
          shield: 5,
          hp: 32,
        });
        if (card.bonus) assert.ok(bonusReady(me, card));
        executeCardPlay(me.id, card.uid, target.id, me.id);
        assert.equal(game.match.lastCard?.uid, card.uid, c.name);
        assert.ok(game.match.reports.length > 0);
        for (const p of players) {
          assert.ok(Number.isFinite(p.hp + p.shield + p.mana + p.poisonStacks), c.name);
          assert.ok(
            p.hand.length <= 6 && p.hand.every((h) => workday.cards.some((x) => x.id === h.id)),
            c.name,
          );
        }
      }
    }
  });
}
test('加班和锁费上限及回合衰减', () => {
  const [me, p] = start();
  p.poisonStacks = 6.3;
  p.nextManaLoss = 3;
  limitDebuffs(p);
  assert.deepEqual([p.poisonStacks, p.nextManaLoss], [5, 2]);
  executeEndTurn(me.id);
  assert.deepEqual([p.hp, p.poisonStacks, p.nextManaLoss], [37, 4, 0]);
});
test('弃换与洗牌遵守次数、金币及牌组限制', () => {
  const [me] = start('fit'),
    n = me.hand.length;
  const req = (action) =>
    deskAction({
      action,
      playerId: me.id,
      game: game.match.game,
      round: 1,
      gen: 0,
      uid: me.hand[0].uid,
    });
  const uid = me.hand[0].uid;
  req('swap');
  assert.notEqual(me.hand[0].uid, uid);
  const next = me.hand[0].uid;
  req('swap');
  assert.equal(me.hand[0].uid, next);
  req('shuffle');
  req('shuffle');
  assert.equal(me.gold, 1);
  assert.equal(me.hand.length, n);
  assert.ok(me.hand.every((c) => workday.cards.some((x) => x.id === c.id)));
});
