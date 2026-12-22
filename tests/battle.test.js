import test from 'node:test';
import assert from 'node:assert/strict';
import { game, net } from '../src/session.js';
import { themes } from '../src/data/decks.js';
import { shifts } from '../src/data/day.js';
import { buildMatchState } from '../src/game/match.js';
import { makeCard } from '../src/game/cards.js';
import { executeEndTurn } from '../src/game/turns.js';
import { draftFor, resolveOffer } from '../src/game/offers.js';
import { executeCardPlay } from '../src/game/combat.js';
import { forecast } from '../src/game/attack.js';
import { playedCard } from '../src/ui/played.js';
import { visualTracker } from '../src/ui/visualEvents.js';
import { surrender, turnLimit, armClock, expireTurn } from '../src/game/authority.js';
import { deskAction } from '../src/game/hand.js';
import { on } from '../src/game/events.js';
import { enText } from '../src/i18n/messages.js';

function setup(size = 2, count = size * 2) {
  game.size = size;
  game.coop = false;
  game.match = buildMatchState(
    Array.from({ length: count }, (_, i) => ({
      id: 'seat' + i,
      name: 'P' + i,
      role: 'c_storm',
      shift: 'fire',
    })),
  );
  return game.match;
}

test('预估不抽随机、不触发反击或日志，顶班、延后、护盾、狂暴和多段结算逐人相符', () => {
  const g = setup(),
    [me, foe, , guard] = g.players;
  const c = makeCard({ id: 'fixed', cost: 1, dmg: 9, multiHit: 3, name: 'test' });
  Object.assign(me, { hand: [c], hp: 24, boss: true, maxHp: 42 });
  Object.assign(foe, { cover: 0, defer: 1, shield: 4, trapDmg: 6, hp: 23, boss: true });
  Object.assign(guard, { cover: 2, shield: 2, sources: { shield: 'test' } });
  const old = structuredClone(g);
  const random = Math.random;
  let preview;
  try {
    Math.random = () => assert.fail('forecast rolled RNG');
    preview = forecast(g, me, c, foe);
  } finally {
    Math.random = random;
  }
  assert.deepEqual(g, old);
  assert.equal(preview.rows[0].deferred, 1);
  assert.equal(preview.rows[1].blocked, 2);
  executeCardPlay(me.id, c.uid, foe.id);
  assert.ok(me.rage && foe.rage);
  for (const row of preview.rows) {
    const prev = old.players.find((x) => x.id === row.id),
      now = g.players.find((x) => x.id === row.id);
    assert.equal(prev.hp - now.hp, row.loss);
    assert.equal(now.absorbed, row.blocked);
  }
});

test('所有牌组及职场开局牌普通、升星版的确定伤害逐一比对', () => {
  const cards = [...Object.values(themes), ...Object.values(shifts)].flatMap((d) => d.cards);
  let n = 0;
  for (const card of cards)
    for (const star of [1, 2]) {
      if (card.options || card.chaos || card.upChaos) continue;
      const g = setup(),
        [me, foe, , other] = g.players;
      const c = makeCard(card, star);
      Object.assign(me, {
        mana: 20,
        hand: [c],
        todo: 4,
        shield: 6,
        cardsPlayedThisTurn: 1,
        augments: [{ id: 'deadline_boom' }, { id: 'ot_king' }],
      });
      Object.assign(foe, { shield: 4, poisonStacks: 3 });
      Object.assign(other, { shield: 2, defer: 2 });
      const info = forecast(g, me, c, foe);
      executeCardPlay(me.id, c.uid, foe.id);
      for (const p of [foe, other]) {
        const row = info?.rows.find((r) => r.id === p.id);
        assert.equal(row?.loss ?? 0, 42 - p.hp, card.id + ' ' + star);
        assert.equal(row?.blocked ?? 0, p.absorbed ?? 0, card.id + ' ' + star);
      }
      n++;
    }
  assert.equal(n, 398); // 199 deterministic cards and opening variants, both stars.
});
test('破盾和偷盾不算吸收，加班增减各一次，恢复快照不重播', () => {
  const g = setup(),
    [me, foe] = g.players;
  foe.shield = 5;
  const track = visualTracker();
  track(g, me);
  foe.shield = 0;
  foe.poisonStacks = 2;
  const event = track(g, me).changes[0];
  assert.equal(event.overtime, 2);
  assert.equal(event.absorbed, undefined);
  foe.poisonStacks--;
  assert.equal(track(g, me).changes[0].overtime, -1);
  foe.absorbed = 2;
  assert.equal(track(g, me, true), null);
  assert.equal(track(g, me), null);
});
test('实际连招触发后才显示，下一张普通牌不沿用', () => {
  const g = setup(),
    [me, foe] = g.players;
  me.mana = 20;
  me.todo = 3;
  const c = me.hand.find((c) => c.id === 'day_fire');
  executeCardPlay(me.id, c.uid, foe.id);
  assert.equal(g.lastCard.combo, '集中救火');
  executeCardPlay(me.id, me.hand.find((c) => c.id === 'day_task').uid, foe.id);
  assert.equal(g.lastCard.combo, undefined);
});
function vote(g, i, ballot, yes = true, when = 1000) {
  const p = g.players[i];
  surrender(p.id, { gen: p.generation, game: g.game, turn: g.roundNum, ballot, yes }, when);
}
test('投降按真人严格过半，反对、过期、重复请求和每轮限次', () => {
  const g = setup(3);
  g.players[4].isBot = true;
  vote(g, 0);
  assert.equal(g.votes[1].needed, 2);
  vote(g, 2, 1, false);
  vote(g, 2);
  assert.equal(g.votes[1], undefined);
  g.roundNum++;
  vote(g, 0);
  vote(g, 2, 2, true, 31000);
  armClock(31000);
  assert.equal(g.votes[1], undefined);
  g.roundNum++;
  vote(g, 0);
  vote(g, 2, 2);
  assert.equal(g.winnerId, null);
  let finished = 0;
  const off = on('finished', () => finished++);
  vote(g, 2, 3);
  vote(g, 2, 3);
  off();
  assert.equal(finished, 1);
  assert.equal(g.winnerId, g.players[1].id);
  assert.equal(g.players[4].surrendered, true);
});
test('单挑投降、乱斗仅本人离场、教学关闭投降', () => {
  const duel = setup(1);
  vote(duel, 1);
  assert.equal(duel.winnerId, duel.players[0].id);
  const ffa = setup(0, 4);
  vote(ffa, 0);
  assert.equal(ffa.activeIdx, 1);
  assert.equal(ffa.winnerId, null);
  assert.equal(ffa.players.filter((p) => p.hp > 0).length, 3);
  const lesson = setup(1);
  lesson.training = {};
  vote(lesson, 0);
  assert.equal(lesson.winnerId, null);
});
test('选完海克斯、每张合法出牌和换人都获得完整 15 秒，重发和无效操作不续时', (t) => {
  const g = setup(1);
  const [p, next] = g.players;
  g.turnSeconds = turnLimit('friends', 15);
  const start = Date.now();
  t.after(() => clearTimeout(net.alarm));
  armClock(start);
  const choose = (player) => {
    const draft = draftFor(g, player);
    assert.ok(resolveOffer(player, draft, { type: 'REQ_AUG', aug: draft.choices[0] }));
  };
  choose(next);
  armClock(start + 3000);
  assert.equal(g.clock,undefined);
  choose(p);
  armClock(start + 9000);
  assert.equal(g.clock.until, start + 24000);

  const [first, second] = shifts.clock.cards.slice(0, 2).map((card) => makeCard(card));
  p.hand = [first, second];
  executeCardPlay(p.id, first.uid, next.id);
  armClock(start + 23000);
  assert.equal(g.clock.until, start + 38000);
  assert.equal(expireTurn(start + 24000), false);
  executeCardPlay(p.id, first.uid, next.id);
  executeCardPlay(next.id, second.uid, p.id);
  armClock(start + 32000);
  assert.equal(g.clock.until, start + 38000);

  executeCardPlay(p.id, second.uid, next.id);
  armClock(start + 37000);
  assert.equal(g.clock.until, start + 52000);
  assert.equal(g.activeIdx, 0);
  assert.equal(p.cardsPlayedThisTurn, 2);
  assert.equal(expireTurn(start + 38000), false);
  executeEndTurn(p.id);
  armClock(start + 41000);
  assert.equal(g.activeIdx, 1);
  assert.equal(g.clock.until, start + 56000);
});
test('计时只由模式和房主设置决定，重复同步不续时，过期只托管一次', () => {
  assert.equal(turnLimit('friends'), 60);
  assert.equal(turnLimit('friends', 0), 0);
  assert.equal(turnLimit('friends', 2), 60);
  assert.equal(turnLimit('matchmaking', 0), 15);
  assert.equal(turnLimit('ai', 60), 15);
  const g = setup(1);
  const p = g.players[0];
  const offer=draftFor(g,p);
  assert(resolveOffer(p,offer,{type:"REQ_AUG",aug:offer.choices[0]}));
  g.turnSeconds = turnLimit('friends', 30);
  const start = Date.now() - 30000;
  armClock(start);
  armClock(start + 20000);
  assert.equal(g.clock.until, start + 30000);
  assert.equal(expireTurn(start + 29999), false);
  assert.equal(expireTurn(start + 30000), true);
  assert.equal(expireTurn(start + 30001), false);
  assert.ok(p.auto);
  assert.equal(p.augments.length, 1);
  p.hand = [makeCard(shifts.clock.cards[0])];
  executeCardPlay(p.id, p.hand[0].uid, g.players[1].id);
  armClock(start + 31000);
  assert.equal(g.clock.until, start + 30000);
  assert.equal(g.activeIdx, 0);
  deskAction({ playerId: p.id, game: g.game, gen: p.generation, action: 'auto' });
  assert.ok(p.auto);
  clearTimeout(net.pending.timer);
  clearTimeout(net.alarm);
});
test('新增战斗提示英文覆盖', () => {
  for (const str of [
    '预估目标 · 心态 −3 · 护盾吸收 2',
    '加班 +1',
    '每次出牌限时',
    '每次出牌限时 15 秒，成功出牌后重新计时。超时由 AI 接管，排队满 2 分钟自动取消。',
    '小队投降 · 1/2',
    '请选择对手 · 2 可选',
    '连招成功 · 集中救火',
    '连招成功 · 下班去健身',
    '连招成功 · 免打扰联动',
    '超时由 AI 托管',
    '预估全体合计 · 心态 −9 · 延后压力 2',
    '随机效果另计',
    '出牌超时，AI 接管',
    '投降投票未通过',
  ])
    assert.doesNotMatch(enText(str), /\p{Script=Han}/u, str);
});

test('2/3/4/5 真人队伍严格过半才结算，发起者和重复投票只计一次', () => {
  for (const [size, needed] of [
    [2, 2],
    [3, 2],
    [4, 3],
    [5, 3],
  ]) {
    const g = setup(size);
    vote(g, 0);
    assert.equal(g.votes[1].needed, needed);
    vote(g, 0, 1);
    vote(g, 1, 1);
    assert.equal(g.votes[1].yes.length, 1);
    for (let j = 1; j < needed; j++) {
      assert.equal(g.winnerId, null);
      vote(g, j * 2, 1);
    }
    assert.equal(g.winnerId, g.players[1].id);
    assert(g.players.every((p) => (p.team === 1 ? p.surrendered : p.hp > 0)));
  }
});

test('教程后首局等确认才计时，战报里的目标护盾和心态变化与原文并列', (t) => {
  const g = setup(1);
  const [me, foe] = g.players;
  g.afterTutorial = 'waiting';
  g.turnSeconds = 15;
  const start = { action: 'startTurn', game: g.game, round: 1, gen: 0, playerId: me.id };
  const now = Date.now();
  t.after(() => clearTimeout(net.alarm));
  armClock(now);
  deskAction(start);
  assert.equal(g.afterTutorial, 'waiting');
  assert.equal(g.clock, undefined);
  const draft = draftFor(g, me);
  assert.ok(resolveOffer(me, draft, { type: 'REQ_AUG', aug: draft.choices[0] }));
  // Fixed combat fixture, independent of the randomly offered perk.
  foe.augments = [{ id: 'fixture' }];
  me.augments = [{ id: 'fixture' }];
  me.role = 'sre';
  const card = makeCard(shifts.fire.cards.find((c) => c.id === 'day_task'), 2);
  me.hand = [card];
  foe.shield = 2;
  const hp = foe.hp;
  armClock(now + 20000);
  assert.equal(expireTurn(now + 60000), false);
  executeCardPlay(me.id, card.uid, foe.id, me.id);
  executeEndTurn(me.id);
  assert.equal(g.activeIdx, 0);
  assert.equal(g.lastCard, null);
  deskAction(start);
  armClock(now + 60000);
  assert.equal(g.clock.until, now + 75000);
  deskAction(start);
  executeCardPlay(me.id, 'invalid', foe.id, me.id);
  armClock(now + 71000);
  assert.equal(g.clock.until, now + 75000);
  executeCardPlay(me.id, card.uid, foe.id, me.id);
  armClock(now + 72000);
  assert.equal(g.clock.until, now + 87000);
  assert.equal(foe.shield, 0);
  assert.equal(foe.hp, hp - 3);
  const event = g.reports[g.lastCard.reportIndex].event;
  assert.equal(event.impacts.find((x) => x.id === foe.id).delta.absorbed, 2);
  g.reports.push({ text: 'later log' });
  foe.shield = 9;
  for (const mobile of [false, true]) {
    const html = playedCard(g, mobile);
    assert.ok(html.includes(card.upDesc));
    assert.match(html.replace(/<[^>]*>/g, ''), /护盾 −2｜心态 −3/);
  }
  assert.doesNotMatch(playedCard({ ...g, afterTutorial: undefined }), /playOutcome/);
  assert.doesNotMatch(playedCard({ ...g, reports: [] }), /playOutcome/);
  const resources = { ...event, impacts: [], remaining: { hand: 4, mana: 1 } };
  const utility = { ...g, lastCard: { ...card, reportIndex: 0 }, reports: [{ event: resources }] };
  assert.match(playedCard(utility).replace(/<[^>]*>/g, ''), /手牌 4 张｜咖啡因 1/);
});
