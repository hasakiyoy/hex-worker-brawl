import test from 'node:test';
import assert from 'node:assert/strict';
import { example, coachingNote, comboStep } from '../src/ui/orientation.js';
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
    assert.match(example(2, mobile), /攻击从 3 点升到 5 点/);
    assert.match(example(3, mobile), /反过来或中途点「交接工作」/);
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
  assert.match(coachingNote({ g, me, turn: true }, false), /护盾挡住 2 点，实际扣 3 点心态/);
  g.reports[0].event.impacts[0].delta = { absorbed: 5 };
  assert.match(coachingNote({ g, me, turn: true }, false), /护盾挡住 5 点，实际扣 0 点心态/);
});
test('wrong order is recoverable before playing, bonus feedback follows actual link', () => {
  const me = { hand: [{ id: 'day_off' }, { id: 'fit_1' }] },
    g = { roundNum: 3, training: {} };
  const s = { g, me, turn: true, c: { id: 'fit_1' }, playable: () => true };
  assert.match(comboStep(s, true).zh, /改选/);
  me.offDuty = true;
  assert.doesNotMatch(comboStep(s, true).zh, /改选/);
  g.training.linked = true;
  me.cardsPlayedThisTurn = 2;
  assert.match(comboStep({ ...s, c: null }, true).zh, /联动成功，额外 \+3 护盾/);
});
