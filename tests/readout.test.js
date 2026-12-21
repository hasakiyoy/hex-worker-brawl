import test from 'node:test';
import assert from 'node:assert/strict';
import { game, net } from '../src/session.js';
import { buildMatchState } from '../src/game/match.js';
import { deskAction } from '../src/game/hand.js';
import { logCard } from '../src/game/reports.js';
import { livePlay } from '../src/ui/liveReport.js';
import { visualTracker } from '../src/ui/visualEvents.js';
import { playedCard } from '../src/ui/played.js';

function match() {
  game.size = 1;
  net.mode = 'bot';
  net.myId = 'a';
  return (game.match = buildMatchState(
    [
      { id: 'a', name: '<A>', role: 'data' },
      { id: 'b', name: 'B', role: 'sre' },
    ],
    'p_rain',
  ));
}
test('only accepted exchanges animate, once and only for newly dealt slots', () => {
  const g = match(),
    p = g.players[0],
    track = visualTracker();
  const act = (action, uid) =>
    deskAction({ action, uid, playerId: p.id, gen: p.generation, round: g.roundNum, game: g.game });
  p.gold = 2;
  assert.equal(track(g, p), null);
  act('shuffle');
  const changes = track(g, p);
  assert.equal(changes.exchange, 'shuffle');
  assert.deepEqual(
    changes.draws,
    p.hand.map((_, i) => i),
  );
  act('shuffle');
  act('swap', 'stale');
  assert.equal(track(g, p), null);
  act('swap', p.hand[1].uid);
  const next = track(g, p);
  assert.equal(next.exchange, 'swap');
  assert.deepEqual(next.draws, [1]);
  act('swap', p.hand[0].uid);
  assert.equal(track(g, p), null);
  p.gold = 2;
  act('shuffle');
  assert.equal(track(g, p, true), null);
  assert.equal(track(g, p), null);
});
test('the public report attributes absorbed damage, sanity loss and shield gain to their owners', () => {
  const g = match(),
    [p, q] = g.players;
  q.shield = 1;
  const before = g.players.map((x) => ({ ...x, handCount: x.hand.length }));
  q.shield = 0;
  q.hp -= 4;
  q.absorbed = (q.absorbed || 0) + 1;
  p.shield += 2;
  logCard(before, p, '健身操强拍', 3, '', { id: 'move', star: 1 }, p, q);
  const { event, details } = g.reports.at(-1);
  assert.deepEqual(event.impacts, [
    { id: p.id, delta: { shield: 2 } },
    { id: q.id, delta: { hp: -4, shield: -1, absorbed: 1 } },
  ]);
  const html = livePlay(event, g.players, details);
  assert.match(html, /&lt;A&gt;/);
  assert.doesNotMatch(html, /<A>/);
  assert.match(html, /自身.*盾<\/span>\+2/);
  assert.match(html, /心态<\/span>-4/);
  assert.equal(livePlay({ ...event, impacts: undefined }, g.players, details), '');
  assert.equal(livePlay(event, [], details), '');
});
test('played effects precede the title in desktop, mobile and expanded view', () => {
  const g = match();
  g.lastActor = 'Jinx';
  g.lastCard = { ...g.players[0].hand[0], star: 2, upName: '★强拍', upDesc: '获得护盾' };
  for (const html of [playedCard(g), playedCard(g, true), playedCard(g, false, true)]) {
    assert.match(html, /Jinx.*playRules">.*获得护盾.*playTitle">★强拍/);
  }
});
