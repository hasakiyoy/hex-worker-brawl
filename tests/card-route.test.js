import test from 'node:test';
import assert from 'node:assert/strict';
import { game, net } from '../src/session.js';
import { workday } from '../src/data/decks.js';
import { makeCard } from '../src/game/cards.js';
import { buildMatchState } from '../src/game/match.js';
import { executeCardPlay } from '../src/game/combat.js';
import { playedCard } from '../src/ui/played.js';

function start(role = 'c_storm') {
  game.size = 3;
  net.myId = '0';
  const seats = Array.from({ length: 6 }, (_, i) => ({ id: String(i), name: '同事' + i }));
  const g = (game.match = buildMatchState(seats, role));
  g.players[0].mana = 20;
  return g;
}

function play(g, base, foe = 1, ally = 0) {
  const card = makeCard(typeof base === 'string' ? workday.cards.find((c) => c.id === base) : base);
  const p = g.players[0];
  p.hand = [card];
  executeCardPlay(p.id, card.uid, g.players[foe].id, g.players[ally].id);
  const { event } = g.reports.at(-1);
  assert.deepEqual(
    event.targets.map((t) => t.id),
    g.fx.to.map((i) => g.players[i].id),
  );
  return event;
}

test('自用补给与随机天赋独立，已满的加班不显示增加，再次出牌不沿用天赋', (t) => {
  const g = start();
  t.mock.method(Math, 'random', () => 0.99);
  g.players[5].poisonStacks = 5;
  const first = play(g, 'food_81');
  assert.deepEqual(g.fx.to, [0]);
  assert.deepEqual(first.impacts, [{ id: '0', delta: { mana: 1, draw: 1 } }]);
  assert.equal(g.fx.talentDetail.skill, '乱流快递');
  assert.match(g.fx.talentDetail.details, /自己 · 护盾 \+2.*同事5 · 加班已满/);
  assert.doesNotMatch(JSON.stringify(first), /同事5|poisonStacks|shield|uid/);
  assert.match(playedCard(g, true, true), /乱流快递.*同事5/);
  const second = play(g, 'food_81');
  assert.deepEqual(second.impacts, first.impacts);
  assert.equal(g.fx.talentDetail, undefined);
  assert.equal(g.reports.filter((r) => r.text.includes('乱流快递')).length, 1);
});

test('单体、群体、群疗与同一目标上的天赋分账', (t) => {
  t.mock.method(Math, 'random', () => 0.99);
  for (const [card, targets] of [
    [{ dmg: 3 }, [1]],
    [{ dmg: 3, isAoe: true }, [1, 3, 5]],
    [{ groupHeal: 3 }, [0, 2, 4]],
    [{ heal: 4 }, [2]],
  ]) {
    const g = start();
    const event = play(g, { ...card, name: '测试', id: 'report', cost: 1 }, 1, 2);
    assert.deepEqual(g.fx.to, targets);
    assert.doesNotMatch(JSON.stringify(event.impacts), /poisonStacks|shield/);
    assert.match(g.fx.talentDetail.details, /同事5 · 加班 \+1/);
  }
  const g = start();
  g.players[5].poisonStacks = 3.5;
  const event = play(g, { poison: 1, shield: 3, id: 'both', name: '测试', cost: 1 }, 5);
  assert.deepEqual(event.impacts, [
    { id: '0', delta: { shield: 3 } },
    { id: '5', delta: { poisonStacks: 1 } },
  ]);
  assert.match(g.fx.talentDetail.details, /护盾 \+2.*加班 \+0\.5/);
  assert.equal(g.players[0].shield, 5);
  assert.equal(g.players[5].poisonStacks, 5);
});

test('随机牌和天赋分别记录实际命中，治疗天赋按实际恢复量显示', (t) => {
  const g = start('c_heal');
  t.mock.method(Math, 'random', () => 0.99);
  g.players[4].hp--;
  const hit = play(g, { options: ['blast'], name: '测试', id: 'random', cost: 1 });
  assert.deepEqual(g.fx.to, [5]);
  assert.equal(hit.impacts.length, 1);
  assert.match(g.fx.talentDetail.details, /同事4 · 心态 \+1/);
  assert.ok(g.reports.some((r) => r.text.includes('随机效果')));
  assert.ok(g.reports.some((r) => r.text.includes('茶水间实验')));
});
