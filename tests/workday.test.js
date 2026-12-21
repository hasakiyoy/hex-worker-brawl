import test from 'node:test';
import assert from 'node:assert/strict';
import { game, net } from '../src/session.js';
import { workday } from '../src/data/decks.js';
import { shifts } from '../src/data/day.js';
import { buildMatchState } from '../src/game/match.js';
import { executeCardPlay } from '../src/game/combat.js';
import { executeEndTurn } from '../src/game/turns.js';
import { dealDamageWithTrap } from '../src/game/actions.js';
import { lock } from '../src/game/day.js';
import { makeCard } from '../src/game/cards.js';
import { deskAction } from '../src/game/hand.js';

function setup(size, shift) {
  game.size = size;
  net.myId = 'p0';
  const g = (game.match = buildMatchState(
    Array.from({ length: 2 * size }, (_, i) => ({
      id: 'p' + i,
      name: '玩家' + i,
      title: i === 0 ? 'invalid' : 'clock',
      deck: i === 1 ? 'food' : 'office',
      role: 'c_storm',
      shift: i === 1 ? 'free' : shift,
    })),
    'c_storm',
  ));
  const [p, foe, mate] = g.players;
  function play(id, star = 1) {
    const card = makeCard(
      shifts[shift].cards.find((c) => c.id === id),
      star,
    );
    p.mana = card.cost;
    p.hand = [card];
    executeCardPlay(p.id, card.uid, foe.id, p.id);
    assert.equal(g.lastCard.uid, card.uid);
  }
  function cycle() {
    for (const player of g.players) executeEndTurn(player.id);
  }
  return { p, foe, mate, play, cycle, g };
}
test('未佩戴或未知称号留空，今日安排独立且重抽走统一牌池', () => {
  const { p, foe, cycle, g } = setup(1, 'team');
  assert.equal(p.title, '');
  assert.equal(foe.title, 'clock');
  assert.deepEqual(
    p.hand.map((c) => c.id),
    shifts.team.cards.map((c) => c.id),
  );
  assert(foe.hand.every((c) => workday.cards.some((x) => x.id === c.id)));
  executeEndTurn(p.id);
  deskAction({ playerId: foe.id, game: g.game, gen: 0, action: 'shuffle', round: 1 });
  assert.equal(foe.gold, 1);
  assert(foe.hand.every((c) => workday.cards.some((x) => x.id === c.id)));
  executeEndTurn(foe.id);
  cycle();
  assert.equal(p.title, '');
});
// The fixture uses the project manager. Separate the once-per-turn talent from card shields.
const firstPlayShield = 2;
for (const size of [1, 2]) {
  const mode = size + 'v' + size;
  test(mode + ' 三流派普通及升星单卡可独立打出', () => {
    for (const [key, s] of Object.entries(shifts))
      for (const c of s.cards)
        for (const star of [1, 2]) {
          const { p, foe, play } = setup(size, key);
          play(c.id, star);
          if (c.id === 'day_fire') assert.equal(foe.hp, 42 - 2 * star);
          if (c.id === 'fit_1') assert.equal(p.shield, firstPlayShield + 2 * star);
          if (c.id === 'day_sync') assert.equal(p.shield, firstPlayShield + 2 + star);
        }
  });
  test(mode + ' 救火待办跨轮保留，最多 4 件，集中打出后清零', () => {
    const { p, foe, play, cycle } = setup(size, 'fire');
    play('day_in');
    play('food_32');
    assert.equal(p.todo, 3);
    play('day_task', 2);
    const overtime = foe.poisonStacks; // In 2v2 the talent can hit either enemy.
    cycle();
    assert.equal(p.todo, 4);
    assert.equal(p.hand[0].id, 'day_in');
    play('day_fire', 2);
    assert.equal(p.todo, 0);
    assert.equal(foe.hp, 25 - overtime);
  });
  test(mode + ' 顶班与共享护盾，单人额外收益，组队仅代挡一次', () => {
    const { p, foe, mate, play } = setup(size, 'team');
    play('day_cover');
    play('day_sync');
    assert.equal(p.hand.length, 1);
    assert.equal(p.shield, firstPlayShield + (size === 1 ? 7 : 5));
    play('fun_1');
    if (mate) {
      assert.equal(mate.shield, 5);
      dealDamageWithTrap(foe, mate, 4);
      assert.equal(mate.shield, 4);
      assert.equal(p.cover, 0);
      dealDamageWithTrap(foe, mate, 2);
      assert.equal(mate.shield, 2);
    } else assert.equal(p.shield, firstPlayShield + 11);
  });
  test(mode + ' 准点下班，同回合健身才加盾，免打扰只抵挡一次', () => {
    const { p, play, cycle } = setup(size, 'clock');
    play('day_off');
    play('fit_1');
    assert.equal(p.shield, firstPlayShield + 6);
    lock(p, 1);
    assert.equal(p.nextManaLoss, 0);
    lock(p, 1);
    assert.equal(p.nextManaLoss, 1);
    cycle();
    play('fit_1');
    assert.equal(p.shield, 2 * firstPlayShield + 8);
  });
  test(mode + ' 延后只拦普通伤害，余债下回合结算', () => {
    const { p, foe, play, g } = setup(size, 'clock');
    play('day_off');
    play('day_push');
    executeEndTurn(p.id);
    dealDamageWithTrap(foe, p, 2, true);
    assert.equal(p.defer, 5);
    dealDamageWithTrap(foe, p, 6);
    assert.equal(p.debt, 5);
    for (const x of g.players.slice(1)) executeEndTurn(x.id);
    assert.equal(p.quiet, false);
    play('day_clear');
    executeEndTurn(p.id);
    assert.equal(p.hp, 40);
    assert.equal(p.debt, 0);
  });
}
