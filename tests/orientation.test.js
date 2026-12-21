import test from 'node:test';
import assert from 'node:assert/strict';
import { example, coachingNote } from '../src/ui/orientation.js';
test('each demonstration has three steps, keeps round one focused and uses the right device controls', () => {
  for (const mobile of [true, false]) {
    for (const round of [1, 2, 3]) {
      const html = example(round, mobile);
      assert.equal(html.match(/<li>/g).length, 3);
      assert.match(html, /看示范/);
      assert.match(html, /Show me/);
      assert.doesNotMatch(html, /onclick|<button/);
    }
    assert.doesNotMatch(example(1, mobile), /合成|健身/);
    assert.match(example(1, mobile), mobile ? /再点上方亮起的陪练/ : /自动锁定/);
    assert.match(example(2, mobile), /心态扣减 3 → 5/);
    assert.match(example(3, mobile), /反过来或中途交接/);
  }
});
test('first play explanation uses real shield absorption and sanity, not the nominal card damage', () => {
  const me = { id: 'a', cardsPlayedThisTurn: 1 },
    g = {
      roundNum: 2,
      players: [me, { id: 'b', hp: 35 }],
      training: {},
      reports: [
        {
          round: 2,
          event: { actor: { id: 'a' }, impacts: [{ id: 'b', delta: { hp: -3, absorbed: 2 } }] },
        },
      ],
    };
  assert.match(coachingNote({ g, me, turn: true }, false), /护盾挡了 2 点，心态 38 → 35/);
});
test('wrong order is recoverable before playing, bonus feedback follows actual link', () => {
  const me = { hand: [{ id: 'day_off' }] },
    g = { roundNum: 3, training: {} };
  const s = { g, me, turn: true, c: { id: 'fit_1' }, playable: () => true };
  assert.match(coachingNote(s, true), /改选/);
  me.offDuty = true;
  assert.doesNotMatch(coachingNote(s, true), /改选/);
  g.training.linked = true;
  me.cardsPlayedThisTurn = 2;
  assert.match(coachingNote({ ...s, c: null }, true), /额外护盾/);
});
