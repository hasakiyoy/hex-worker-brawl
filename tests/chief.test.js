import test from 'node:test';
import assert from 'node:assert/strict';
import { game } from '../src/session.js';
import { buildMatchState } from '../src/game/match.js';
import { dealDamageWithTrap } from '../src/game/actions.js';
import { drawCardIntoHand, makeCard } from '../src/game/cards.js';
import { executeCardPlay } from '../src/game/combat.js';
import { executeEndTurn } from '../src/game/turns.js';
import { cueTracker } from '../src/sound/events.js';
import { effect } from '../src/sound/score.js';
import { themes } from '../src/data/decks.js';

function match(coop = false) {
  Object.assign(game, { size: 6, coop, deck: 'office' });
  const g = (game.match = buildMatchState(
    Array.from({ length: 6 }, (_, i) => ({
      id: 'p' + i,
      name: '工位' + i,
      role: 'c_shift',
      shift: 'fire',
      identity: 'random',
    })),
  ));
  return { g, b: g.players.find((x) => x.boss), p: g.players.find((x) => !x.boss) };
}
const countDraws = (p) => p.hand.reduce((n, c) => n + c.star, 0);
for (const coop of [false, true]) {
  const name = coop ? '挑战 AI 总监' : '玩家总监';
  test(name + ' · 初始资源、保留流派与天赋、预算和上限', () => {
    const { g, b, p } = match(coop);
    assert.deepEqual([b.hp, b.shield, b.maxMana], coop ? [215, 10, 2] : [180, 5, 4]);
    assert.equal(b.role, 'c_shift');
    assert.ok(b.hand.some((c) => c.id === 'day_task'));
    assert.equal(countDraws(b), 8);
    for (let i = 0; i < 15; i++) {
      drawCardIntoHand(b, { id: 'extra' + i });
      drawCardIntoHand(p, { id: 'extra' + i });
    }
    assert.equal(b.hand.length, 9);
    assert.equal(p.hand.length, 6);
    b.hand = [];
    b.shield = 0;
    g.activeIdx = (g.players.indexOf(b) + 5) % 6;
    executeEndTurn(g.players[g.activeIdx].id);
    assert.deepEqual([b.maxMana, b.shield, countDraws(b)], coop ? [4, 5, 3] : [6, 3, 3]);
    b.maxMana = 11;
    g.activeIdx = (g.players.indexOf(b) + 5) % 6;
    executeEndTurn(g.players[g.activeIdx].id);
    assert.equal(b.maxMana, 12);
  });
  test(name + ' · 蓝屏、强制弃牌免疫，允许加班，来源正确', () => {
    const { g, b, p } = match(coop);
    g.activeIdx = g.players.indexOf(p);
    b.quiet = true;
    const original = b.hand.slice();
    p.hand = [
      makeCard({
        id: 'test',
        name: '临时催单',
        cost: 0,
        manaLock: 2,
        aoeManaLock: 2,
        discardOpp: 2,
        poison: 1,
        trap: 3,
      }),
    ];
    executeCardPlay(p.id, p.hand[0].uid, b.id);
    assert.equal(b.quiet, true);
    assert.equal(b.nextManaLoss, 0);
    assert.deepEqual(b.hand, original);
    assert.equal(b.poisonStacks, 1);
    assert.equal(b.sources.poisonStacks, p.name + ' · 临时催单');
    assert.equal(p.sources.trapDmg, p.name + ' · 临时催单');
  });
  test(name + ' · 半血永久狂暴，回血不重置，反击只触发一次', () => {
    const { g, b, p } = match(coop);
    b.shield = 0;
    b.hp = Math.floor(b.maxHp / 2) + 1;
    p.trapDmg = 1;
    dealDamageWithTrap(b, p, 1);
    assert.ok(b.rage);
    b.hp = b.maxHp;
    assert.equal(dealDamageWithTrap(b, p, 10), 13);
    assert.equal(dealDamageWithTrap(p, b, 10), 8);
    assert.equal(g.reports.filter((r) => r.text.includes('终审狂暴')).length, 1);
  });
  test(name + ' · 交接群攻及第 21 轮成长，保留对局序列', () => {
    for (const [round, rage, damage] of [
      [1, false, coop ? 4 : 3],
      [20, true, 5],
      [21, false, coop ? 5 : 4],
      [21, true, 7],
      [22, true, 8],
    ]) {
      const { g, b, p } = match(coop);
      g.roundNum = round;
      b.rage = rage;
      g.activeIdx = g.players.indexOf(b);
      g.fx = { seq: 9 };
      executeEndTurn(b.id);
      assert.equal(g.fx.seq, 10);
      assert.ok(g.fx.sweep);
      assert.equal(g.fx.to.length, 5);
      assert.equal(g.fx.amount, damage);
      assert.equal(p.hp, 42 - damage);
      assert.equal(g.lastCard.name, rage ? '狂暴清场' : '全员述职');
    }
  });
}
test('第 9 轮起先减半再追加预算，每轮一次', () => {
  const { g, b, p } = match();
  b.shield = p.shield = 11;
  g.activeIdx = 5;
  g.roundNum = 8;
  executeEndTurn('p5');
  assert.equal(b.shield, 8);
  assert.equal(p.shield, 5);
  executeEndTurn(b.id);
  assert.equal(p.shield, 2);
  g.activeIdx = 5;
  executeEndTurn('p5');
  assert.equal(p.shield, 1);
  assert.equal(b.shield, 7);
});
test('首击已淘汰时，连击的未执行段不计入 KPI 吸血', () => {
  const { b, p } = match();
  b.hp = 20;
  b.augments = [{ id: 'kpi_vampire' }];
  p.hp = 3;
  b.hand = [makeCard(themes.office.cards.find((c) => c.id === 'bug_prod'))];
  executeCardPlay(b.id, b.hand[0].uid, p.id);
  assert.equal(p.hp, 0);
  assert.equal(b.hp, 22);
});
test('狂暴和群攻不重响，恢复快照静音，原创音效峰值留有余量', () => {
  const { g, b, p } = match();
  const observe = cueTracker();
  observe(g, p, false);
  b.rage = true;
  assert.deepEqual(observe(g, p, false), ['rage']);
  assert.deepEqual(observe(g, p, false), []);
  executeEndTurn(b.id);
  assert.ok(observe(g, p, true).includes('sweep'));
  assert.deepEqual(observe(g, p, true), []);
  g.fx.seq++;
  assert.deepEqual(observe(g, p, true, true), []);
  assert.deepEqual(observe(g, p, true), []);
  for (const id of ['sweep', 'rage', 'win', 'lose', 'guard', 'ko', 'curse', 'heal']) {
    const s = effect(id);
    assert.ok(
      s.some((x) => Math.abs(x) > 0.08),
      id,
    );
    assert.ok(
      s.every((x) => Math.abs(x) < 0.9),
      id,
    );
  }
});
