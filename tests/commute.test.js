import test from 'node:test';
import assert from 'node:assert/strict';
import { game, net } from '../src/session.js';
import { bonusReady, themes } from '../src/data/decks.js';
import { shifts } from '../src/data/day.js';
import { buildMatchState } from '../src/game/match.js';
import { makeCard } from '../src/game/cards.js';
import { forecast } from '../src/game/attack.js';
import { executeCardPlay } from '../src/game/combat.js';
import { executeEndTurn } from '../src/game/turns.js';
import { enText } from '../src/i18n/messages.js';

function setup(size = 1) {
  game.size = size;
  net.myId = 'me';
  const g = (game.match = buildMatchState(
    ['me', 'rival', 'mate', 'other'].slice(0, size * 2).map((id) => ({ id, name: id, role: 'product' })),
    'product',
  ));
  const [me, rival] = g.players;
  const play = (name, star = 1) => {
    const base = [...shifts.clock.cards, ...themes.commute.cards].find((c) => c.name === name);
    assert.ok(base, name);
    const card = makeCard(base, star);
    me.hand = [card];
    me.mana = card.cost;
    const preview = forecast(g, me, card, rival);
    executeCardPlay(me.id, card.uid, rival.id, me.id);
    assert.equal(g.lastCard.uid, card.uid);
    return preview;
  };
  return { g, me, rival, play };
}

test('换乘要求紧邻其他主题，连续出行不叠加，伤害预估与结算一致', () => {
  const { g, me, rival, play } = setup();
  const rush = themes.commute.cards.find((c) => c.name === '地铁关门冲刺');
  assert.equal(bonusReady(me, rush), false);
  play('准点下班');
  assert.ok(bonusReady(me, rush));
  const hp = rival.hp;
  assert.equal(play('地铁关门冲刺').rows[0].loss, 5);
  assert.equal(hp - rival.hp, 5);
  assert.equal(g.lastCard.combo, '换乘');
  assert.equal(enText(g.lastCard.combo), 'Transfer');
  assert.equal(bonusReady(me, rush), false);
  assert.equal(play('地铁关门冲刺').rows[0].loss, 3);
  assert.equal(hp - rival.hp, 8);
  assert.ok(!g.lastCard.combo);
});
test('换乘额外护盾只给自己，交接后清除资格', () => {
  const { g, me, play } = setup(2);
  play('准点下班');
  const shield = me.shield;
  play('通勤单车最后一辆');
  assert.equal(me.shield - shield, 4);
  assert.equal(g.players[2].shield, 0);
  play('准点下班');
  for (const player of g.players) executeEndTurn(player.id);
  assert.equal(g.players[g.activeIdx].id, me.id);
  assert.equal(play('地铁关门冲刺').rows[0].loss, 3);
});
test('2v2 换乘升星群攻对每位对手额外造成 1 伤', () => {
  const { g, play } = setup(2);
  play('准点下班');
  const before = g.players.map((p) => p.hp);
  const preview = play('早高峰集体罚站', 2);
  assert.deepEqual(
    preview.rows.map((r) => r.loss),
    [7, 7],
  );
  assert.deepEqual(
    g.players.map((p, i) => before[i] - p.hp),
    [0, 7, 0, 7],
  );
});
