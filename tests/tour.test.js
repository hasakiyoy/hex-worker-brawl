import test from 'node:test';
import assert from 'node:assert/strict';
import { lessonSteps } from '../src/ui/tour.js';

const lesson = (roundNum) => ({
  g: { training: { merged: roundNum === 2 }, roundNum },
  turn: true,
  me: { hand: [], cardsPlayedThisTurn: 0 },
});
const anchors = (s, mobile = true, ready = true) =>
  lessonSteps(s, mobile, ready, true).map((x) => x.element);

test('入职第一轮按实际手牌、目标和费用推进，不修改牌局', () => {
  const s = lesson(1);
  const snapshot = structuredClone(s);
  assert.deepEqual(anchors(s), [
    '#moWallet .energy',
    '#moFloor .moDesk:not(.myStation)',
    '#moCards .coachPick',
  ]);
  assert.equal(anchors(s, false).at(-1), '#handRow .coachPick');
  assert.deepEqual(s, snapshot);
  s.c = { id: 'day_task' };
  s.need = 'foe';
  assert.deepEqual(anchors(s), ['#moFloor .moDesk.legal']);
  s.need = '';
  assert.deepEqual(anchors(s), ['#moPlay']);
  s.c = null;
  s.me.cardsPlayedThisTurn = 1;
  assert.deepEqual(anchors(s, true, false), ['#moEnd']);
  assert.deepEqual(anchors(s, false, false), ['#btnEndTurn']);
});
test('合成与准点下班联动的导览只展示真实进度', () => {
  const second = lessonSteps(lesson(2), true, true, false)[0];
  assert.match(second.zh, /合成/);
  assert.match(second.en, /merged/);
  const s = lesson(3);
  s.me.hand = [{ id: 'day_off' }, { id: 'fit_1' }];
  s.c = s.me.hand[1];
  assert.deepEqual(anchors(s), ['#moCards [data-hand="0"]']);
  s.me.offDuty = true;
  assert.deepEqual(anchors(s), ['#moPlay']);
  s.c = null;
  assert.match(lessonSteps(s, false, true, false)[0].zh, /去健身/);
  s.g.training.linked = true;
  assert.match(lessonSteps(s, false, false, false)[0].zh, /额外 \+3/);
});
test('普通局、陪练回合、托管和结算均无导览', () => {
  const s = lesson(1);
  for (const state of [
    { g: {} },
    { turn: false },
    { me: { auto: true } },
    { g: { training: {}, winnerId: 'p' } },
  ])
    assert.deepEqual(anchors({ ...s, ...state }), []);
});
