import test from 'node:test';
import assert from 'node:assert/strict';
import { game, net } from '../src/session.js';
import { buildMatchState } from '../src/game/match.js';
import { armClock } from '../src/game/authority.js';
import { resolveOffer } from '../src/game/offers.js';

function setup(t) {
  t.after(() => clearTimeout(net.alarm));
  game.size = 1;
  const g = (game.match = buildMatchState([
    { id: 'a', role: 'qa', name: 'A' },
    { id: 'b', role: 'sre', name: 'B' },
  ]));
  g.openingPending = true;
  g.turnSeconds = 15;
  return g;
}

test('开局与第四轮各 60 秒，刷新和重复同步不续时，超时只结算一次', (t) => {
  const g = setup(t);
  const [a, b] = g.players;
  const drafts = {};
  for (const level of [0, 1]) {
    g.roundNum = level ? 4 : 1;
    const start = 100000 * (level + 1);
    armClock(start, drafts);
    const d = drafts.a;
    assert.equal(d.until, start + 60000);
    assert.equal(drafts.b.until, d.until);
    assert.equal(a.offer, undefined);
    const roll = { type: 'REQ_REROLL', i: 0, level, slotRevision: 0 };
    assert(resolveOffer(a, d, roll, undefined, start + 10000));
    const auto = d.choices[0];
    const manual = drafts.b.choices[2];
    assert(resolveOffer(b, drafts.b, { type: 'REQ_AUG', aug: manual }, undefined, start + 14000));
    armClock(start + 59999, drafts);
    assert.equal(g.clock, undefined);
    assert.equal(drafts.a.until, d.until);
    assert.equal(drafts.b, undefined);
    const gold = a.gold;
    assert(!resolveOffer(a, d, { ...roll, slotRevision: 1 }, undefined, d.until));
    assert(!resolveOffer(a, d, { type: 'REQ_AUG', aug: d.choices[2] }, undefined, d.until));
    assert.equal(a.gold, gold);
    armClock(d.until, drafts);
    armClock(d.until + 200, drafts);
    assert.deepEqual(drafts, {});
    assert.equal(a.augments.length, level + 1);
    assert.equal(a.augments[level], auto);
    assert.equal(b.augments[level], manual);
    assert.equal(a.gold, gold + (auto.id === 'reserve' ? 4 : 0));
    assert.equal(a.auto, false);
    assert.equal(g.openingPending, false);
    assert.equal(g.clock.until, d.until + 15000);
  }
});

test('关闭出牌限时仍有海克斯倒计时，教学局不生成海克斯', (t) => {
  const g = setup(t);
  g.turnSeconds = 0;
  g.training = {};
  armClock(1000);
  assert(g.players.every((p) => !p.offer));
  delete g.training;
  armClock(2000);
  assert(g.players.every((p) => p.offer.until === 62000));
  armClock(62000);
  assert(g.players.every((p) => !p.offer && p.augments.length === 1));
  assert.equal(g.clock, undefined);
});
