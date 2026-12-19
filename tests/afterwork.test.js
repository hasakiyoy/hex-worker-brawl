import test from 'node:test';
import assert from 'node:assert/strict';
import { freshNotes, recap } from '../src/game/recap.js';
import { applyDay, endDay, startDay } from '../src/game/day.js';
import { drawCardIntoHand, makeCard } from '../src/game/cards.js';
import { game } from '../src/session.js';
import { cueTracker } from '../src/sound/events.js';
import { music, tracks, effect, rate } from '../src/sound/score.js';

test('短评跟随真实事件，待办只算已清掉的；跨回合没有健身彩蛋', () => {
  const p = { name: '同事', id: 'me', hp: 42, shield: 0, todo: 0, shiftNotes: freshNotes(), hand: [] };
  game.match = { game: 'a', players: [p], roundNum: 1 };
  const play = (id) => applyDay(p, { id });
  play('day_in');
  assert.deepEqual(recap(p.shiftNotes, 'win'), { line: '项目赢了，人还在工位。', facts: [] });
  play('day_fire');
  play('day_fire');
  assert.deepEqual(recap(p.shiftNotes, 'loss').facts, ['清掉 2 件待办']);
  play('day_off');
  endDay(p);
  startDay(p);
  play('fit_1');
  assert.equal(p.shiftNotes.links, 0);
  play('day_off');
  play('fit_1');
  const card = { id: 'test' };
  p.hand = [makeCard(card)];
  drawCardIntoHand(p, card);
  assert.equal(p.shiftNotes.merges, 1);
  assert.deepEqual(recap(p.shiftNotes, 'loss'), {
    line: '这局没赢，但今天没加班。',
    facts: ['下班去健身 × 1', '清掉 2 件待办'],
  });
  assert.deepEqual(recap(null, 'win').facts, []);
  assert.match(recap(p.shiftNotes, 'draw').line, /平/);
  assert.deepEqual(freshNotes(), { off: 0, links: 0, cleared: 0, assists: 0, merges: 0 });
});
test('只有新结算的本座下班联动才响；重绘、迟到帧、恢复、普通健身与观战均不响', () => {
  const p = { id: 'p', hp: 40, shiftNotes: freshNotes() };
  const g = { game: 'A', roundNum: 1, players: [p] };
  const run = cueTracker();
  assert.deepEqual(run(g, p, true), ['turn']);
  g.fx = { from: 0, seq: 1 };
  g.lastCard = { id: 'fit_1' };
  assert.deepEqual(run(g, p, true), ['card']);
  const old = structuredClone(g);
  g.fx.seq++;
  g.lastCard.id = 'day_off';
  p.shiftNotes.off++;
  assert.deepEqual(run(g, p, true), ['card']);
  g.fx.seq++;
  g.lastCard.id = 'fit_1';
  g.lastCard.gymLink = true;
  p.shiftNotes.links++;
  assert.deepEqual(run(g, p, true), ['card', 'link']);
  assert.deepEqual(run(old, old.players[0], true), []);
  assert.deepEqual(run(g, p, true), []);
  g.fx.seq++;
  p.shiftNotes.links++;
  assert.deepEqual(run(g, p, true, true), []);
  assert.deepEqual(run(g, p, true), []);
  assert.deepEqual(run(g, null, false), []);
  g.fx.seq++;
  p.shiftNotes.links++;
  assert.deepEqual(run(g, null, false), ['card']);
  g.winnerId = 'p';
  assert.deepEqual(run(g, null, false), ['finish']);
  assert.deepEqual(run(g, null, false), []);
});
test('三首乐曲均为八小节，首尾连续；动作音色保留余量', () => {
  for (const [scene, { bpm }] of Object.entries(tracks)) {
    const a = music(scene);
    assert.equal(a.length, Math.round((rate * 32 * 60) / bpm));
    assert.ok(Math.abs(a[0] - a.at(-1)) < 0.01);
    const rms = Math.sqrt(a.reduce((sum, x) => sum + x * x, 0) / a.length);
    assert.ok(rms > 0.04 && rms < 0.12);
  }
  for (const id of ['card', 'tap', 'hit', 'merge', 'turn', 'link', 'finish', 'chat', 'hex']) {
    const s = effect(id);
    assert.ok(s.some((x) => Math.abs(x) > 0.08));
    assert.ok(s.every((x) => Math.abs(x) < 0.9));
  }
});
