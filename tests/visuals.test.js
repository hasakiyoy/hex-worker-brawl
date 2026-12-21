import test from 'node:test';
import assert from 'node:assert/strict';
import { visualTracker } from '../src/ui/visualEvents.js';
import { frame, portrait, stickerIndex } from '../src/ui/art.js';
import { themes } from '../src/data/decks.js';
import { roles } from '../src/data/roles.js';
import { shifts } from '../src/data/day.js';
import { drawCardIntoHand, makeCard } from '../src/game/cards.js';

test('Portraits differ, all opening combos, rare cards and finishers have illustrations', () => {
  assert.equal(new Set(roles.map((r) => portrait({ role: r.id }))).size, 12);
  for (const { cards } of Object.values(shifts)) for (const c of cards) assert.ok(stickerIndex(c) >= 0);
  for (const { cards } of Object.values(themes))
    for (const c of cards) {
      if (c.cost === 10 || c.rarity) assert.ok(stickerIndex(c) >= 0);
      assert.equal(frame(c), c.rarity ?? (c.cost === 10 ? 'ultimate' : 'standard'));
    }
});
test('Repaints, restore and late packets cannot replay an effect', () => {
  const watch = visualTracker(),
    p = { id: 'p1', shield: 5, hp: 20, hand: [] };
  const g = { game: 1, roundNum: 1, players: [p] };
  assert.equal(watch(g, p), null);
  Object.assign(p, { shield: 0, hp: 15, rage: true });
  g.fx = { seq: 1 };
  const { changes, play } = watch(g, p);
  assert.deepEqual(changes, [{ i: 0, hp: -5, shield: -5, broken: true, rage: true }]);
  assert.equal(play.seq, 1);
  assert.equal(watch(g, p), null);
  g.fx.seq = 2;
  assert.equal(watch(g, p, true), null);
  assert.equal(watch({ ...g, fx: { seq: 1 } }, p), null);
  assert.equal(watch(g, p), null);
  p.hp += 3;
  assert.equal(watch(g, p).changes[0].hp, 3);
  assert.equal(watch({ ...g, game: 2 }, p), null);
});
test('Hand tracking recognizes merges and promotions without exposing another hand', () => {
  const watch = visualTracker(),
    card = themes.office.cards[0],
    me = { id: 'p', hand: [makeCard(card)] };
  const g = {
    game: 'a',
    roundNum: 1,
    players: [
      me,
      {
        id: 'bot',
        get hand() {
          throw Error('private');
        },
      },
    ],
  };
  watch(g, me);
  drawCardIntoHand(me, card);
  assert.deepEqual(watch(g, me).stars, [0]);
  assert.equal(watch(g, me), null);
  me.hand[0] = makeCard(themes.office.cards.at(-1), 2);
  assert.deepEqual(watch(g, me).stars, [0]);
  assert.equal(watch(g, null), null);
});
