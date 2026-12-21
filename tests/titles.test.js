import test from 'node:test';
import assert from 'node:assert/strict';
import { game, net } from '../src/session.js';
import { shifts } from '../src/data/day.js';
import { themes } from '../src/data/decks.js';
import { buildMatchState } from '../src/game/match.js';
import { executeCardPlay } from '../src/game/combat.js';
import { executeEndTurn } from '../src/game/turns.js';
import { makeCard } from '../src/game/cards.js';

function setup(title = '') {
  game.size = 1;
  net.myId = 'p0';
  game.match = buildMatchState(
    [
      { id: 'p0', name: '甲', title, deck: 'fit' },
      { id: 'p1', name: '乙', role: 'c_storm' },
    ],
    'p_arc',
  );
  const [me, foe] = game.match.players;
  function play(id, star = 1, mana = 8) {
    const card = makeCard(
      [...shifts.fire.cards, ...shifts.clock.cards, ...themes.office.cards].find((c) => c.id === id),
      star,
    );
    me.hand = [card];
    me.mana = mana;
    executeCardPlay(me.id, card.uid, foe.id, me.id);
  }
  return { me, foe, play };
}
test('有无称号均保留角色专属首牌天赋、牌组与待办结算', () => {
  for (const title of ['', 'ppt', 'fire', 'clock']) {
    const { me, foe, play } = setup(title);
    assert.equal(me.role, 'p_arc');
    assert.equal(me.deck, 'workday');
    play('day_in');
    assert.equal(foe.hp, 38);
    assert.equal(me.todo, 2);
    assert.equal(me.earnedTitles, undefined);
    play('day_fire');
    assert.equal(me.todo, 0);
    assert.equal(foe.hp, 32);
    assert.deepEqual(me.earnedTitles, ['fire']);
    assert.equal(me.title, title);
    assert.equal(foe.earnedTitles, undefined);
  }
});
test('拒绝无效出牌，PPT 两种卡和升星只解锁一次', () => {
  for (const id of ['monthly_ppt', 'ppt_align']) {
    const { me, play } = setup();
    play(id, 1, 0);
    assert.equal(me.earnedTitles, undefined);
    play(id, 2);
    assert.deepEqual(me.earnedTitles, ['ppt']);
    play(id);
    assert.deepEqual(me.earnedTitles, ['ppt']);
  }
});
test('一件待办、逆序与跨回合健身不解锁，同回合联动解锁', () => {
  const { me, foe, play } = setup();
  play('day_task');
  play('day_fire');
  play('fit_1');
  play('day_off');
  executeEndTurn(me.id);
  executeEndTurn(foe.id);
  play('fit_1');
  assert.equal(me.earnedTitles, undefined);
  play('day_off');
  play('fit_1');
  assert.deepEqual(me.earnedTitles, ['clock']);
});
test('托管、断线接管和机器人不会获得称号', () => {
  for (const flag of ['auto', 'managed', 'isBot']) {
    const { me, play } = setup();
    me[flag] = true;
    play('ppt_align');
    assert.equal(game.match.lastCard.id, 'ppt_align');
    assert.equal(me.earnedTitles, undefined);
  }
});
