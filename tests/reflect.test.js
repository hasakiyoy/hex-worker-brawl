import test from 'node:test';
import assert from 'node:assert/strict';
import { game, net } from '../src/session.js';
import { linked, dayText } from '../src/data/day.js';
import { enText } from '../src/i18n/messages.js';
import { buildMatchState } from '../src/game/match.js';
import { rollReflect, reflectCard } from '../src/game/reflect.js';
import { drawCardIntoHand, makeCard } from '../src/game/cards.js';
import { executeEndTurn } from '../src/game/turns.js';
import { executeCardPlay } from '../src/game/combat.js';
import { forecast } from '../src/game/attack.js';
import { playedCard } from '../src/ui/played.js';
import { poolFor } from '../src/game/pool.js';

function table(size = 1) {
  game.size = size;
  net.myId = '0';
  const seats = Array.from({ length: size * 2 }, (_, i) => ({
    id: String(i), name: 'P' + i, shift: 'fire', role: 'c_shift',
  }));
  const g = (game.match = buildMatchState(seats, 'c_shift'));
  g.roundNum = 3;
  for (const p of g.players) {
    Object.assign(p, { hand: [], mana: 3, maxMana: 3, shield: 18, cardsPlayedThisTurn: 1 });
  }
  return g;
}

test('一桌只判定一次，错过后不能靠其他座位、补抽或重连重复刷', (t) => {
  const g = table();
  const [a, b] = g.players;
  const random = t.mock.method(Math, 'random', () => 0.028);
  assert.equal(rollReflect(g, a), undefined);
  random.mock.mockImplementation(() => 0);
  assert.equal(rollReflect(structuredClone(g), b), undefined);
  assert.equal(random.mock.callCount(), 1);
  drawCardIntoHand(a);
  assert.notEqual(a.hand[0].id, reflectCard.id);
  assert.equal(poolFor(1).length, 144);
  assert.equal(poolFor(3).length, 200);
  assert.ok(!poolFor(3).includes(reflectCard));
});

test('门槛不足、满手、固定发牌、教学及 BOSS 战不占用机会', (t) => {
  const g = table();
  const raid = table(6);
  game.match = g;
  game.size = 1;
  const [a, b] = g.players;
  t.mock.method(Math, 'random', () => 0);
  for (const props of [{ shield: 17 }, { mana: 1 }, { hand: Array(6) }]) {
    assert.equal(rollReflect(g, { ...a, ...props }), undefined);
  }
  assert.equal(rollReflect({ ...g, training: true }, a), undefined);
  assert.equal(rollReflect(raid, raid.players[1]), undefined);
  g.roundNum = 2;
  assert.equal(rollReflect(g, a), undefined);
  g.roundNum = 4;
  executeEndTurn(a.id);
  assert.equal(g.reflectRolled, undefined);
  assert.notEqual(b.hand[0].id, reflectCard.id);
  executeEndTurn(b.id);
  assert.equal(a.hand[0].id, reflectCard.id);
  assert.equal(g.reflectRolled, true);
  assert.equal(b.hp, 42);
  assert.equal(rollReflect(g, b), undefined);
});

test('团队局预估与实战一致，只秒杀所选敌人，穿过顶班、延后和护盾', () => {
  const g = table(3);
  const [a, guard, ally, target] = g.players;
  guard.cover = 10;
  Object.assign(target, { hp: 48, maxHp: 48, shield: 50, defer: 5 });
  const c = makeCard(reflectCard);
  a.hand.push(c);
  assert.ok(linked(a, c));
  assert.match(enText(dayText(a, c)), /KO/);
  const prior = structuredClone(g);
  const view = forecast(g, a, c, target);
  assert.deepEqual(g, prior);
  assert.deepEqual(view.rows.map((r) => r.loss), [0, 48, 0]);
  executeCardPlay(a.id, c.uid, target.id);
  assert.deepEqual([a.shield, a.mana, target.hp, target.shield, target.debt], [0, 1, 0, 50, 0]);
  assert.deepEqual([guard.hp, guard.cover, ally.hp, g.winnerId], [42, 10, 42, null]);
  const event = g.reports.findLast((r) => r.event?.type === 'card.play').event;
  assert.deepEqual(event.targets.map((p) => p.id), [target.id]);
  assert.match(event.card, /反甲秒杀/);
  assert.match(playedCard(g, true), /反甲秒杀/);
  assert.match(playedCard(g), /反甲秒杀/);
  executeCardPlay(a.id, c.uid, guard.id);
  assert.equal(guard.hp, 42);
});

test('出牌时重验护盾，不足时按普通攻击结算，升星只增强保底攻击', () => {
  for (const star of [1, 2]) {
    const g = table();
    const [a, b] = g.players;
    const c = makeCard(reflectCard, star);
    a.hand.push(c);
    a.shield = 17;
    b.shield = 3;
    assert.ok(!linked(a, c));
    assert.doesNotMatch(enText(dayText(a, c)), /[一-龥]/);
    executeCardPlay(a.id, c.uid, b.id);
    assert.equal(a.shield, 0);
    assert.equal(b.hp, 42 - (17 * star - 3));
    assert.equal(g.lastCard.combo, undefined);
  }
});

test('单挑仍由正常胜负和反击陷阱结算，复制只产生普通盾猛', () => {
  const g = table();
  const [a, b] = g.players;
  const c = makeCard(reflectCard);
  const clone = makeCard({ id: 'copy', name: '复制', cost: 0, cloneHand: 1 });
  a.hand.push(c, clone);
  executeCardPlay(a.id, clone.uid, b.id);
  assert.deepEqual(a.hand.map((x) => x.id), [reflectCard.id, 'blame_bash']);
  b.trapDmg = 6;
  executeCardPlay(a.id, c.uid, b.id);
  assert.deepEqual([g.winnerId, b.hp, a.hp, a.shield], [a.id, 0, 36, 0]);
});
