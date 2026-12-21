import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workday, themes } from '../src/data/decks.js';
import { roles } from '../src/data/roles.js';
import { makeCard } from '../src/game/cards.js';
import { game, net } from '../src/session.js';
import { buildMatchState } from '../src/game/match.js';
import { executeCardPlay } from '../src/game/combat.js';
import { scorePlay, spotlight } from '../src/game/highlights.js';
import { cardArt, portrait } from '../src/ui/art.js';
import { demoIds, sceneFor } from '../src/ui/cinematics.js';
import { visualTracker } from '../src/ui/visualEvents.js';
import { cueTracker } from '../src/sound/events.js';
import { effect } from '../src/sound/score.js';
import { enText } from '../src/i18n/messages.js';

test('Four signature scenes plus buses, subways, and every high-cost card', () => {
  const find = (id) => workday.cards.find((c) => c.id === id);
  assert.deepEqual(
    demoIds.slice(0, -1).map((id) => sceneFor(find(id))),
    ['saucer', 'rail', 'airport', 'closing', 'metro', 'bus'],
  );
  for (const c of workday.cards.filter((c) => c.cost >= 6)) assert.ok(sceneFor(c), c.name);
  assert.equal(
    new Set(themes.commute.cards.map((c) => cardArt(c)).filter((s) => s.includes('transit'))).size,
    16,
  );
  assert.equal(sceneFor(find('office_1')), null);
  for (const s of [
    '▶ 演出预览',
    '延误至周一',
    'BOSS 登场',
    '吸收',
    '输出',
    '连出',
    '重播',
    '定格',
    '仅供预览，不消耗卡牌',
  ])
    assert.doesNotMatch(enText(s), /\p{Script=Han}/u, s);
});
test('All 12 portraits have three distinct reactions and valid anchor coordinates', () => {
  for (const { id: role } of roles) {
    const faces = ['hit', 'win', 'loss'].map((m) => portrait({ role }, m));
    assert.equal(new Set(faces).size, 3);
    for (const svg of faces) {
      assert.match(svg, /faceMood/);
      assert.doesNotMatch(svg, /NaN|undefined/);
    }
  }
});
test('Only new cards in own hand flip, never on restore, promotion or replay', () => {
  const me = { id: 'a', hand: [] };
  const g = {
    game: 1,
    roundNum: 1,
    players: [
      me,
      {
        id: 'b',
        get hand() {
          throw Error('private');
        },
      },
    ],
  };
  const observe = visualTracker();
  observe(g, me);
  me.hand.push(makeCard(themes.commute.cards[0]));
  assert.deepEqual(observe(g, me).draws, [0]);
  assert.equal(observe(g, me), null);
  me.hand[0].star = 2;
  assert.deepEqual(observe(g, me).draws, []);
  me.hand.push(makeCard(themes.commute.cards[1]));
  assert.equal(observe(g, me, true), null);
  assert.equal(observe(g, me), null);
});
test('MVP excludes rivals, self damage, overkill, draws and surrender', () => {
  const a = { team: 1, hp: 6 },
    b = { team: 2, hp: -5, absorbed: 60 },
    c = { team: 1, hp: 18, absorbed: 8 };
  const seats = [a, b, c];
  scorePlay(a, seats, [{ hp: 11 }, { hp: 3 }, { hp: 14 }]);
  assert.deepEqual(a.highlights, { damage: 3, healing: 4 });
  assert.equal(spotlight(seats, a).seat, c);
  c.surrendered = true;
  assert.equal(spotlight(seats, a).seat, a);
  assert.equal(spotlight(seats, null), null);
  assert.equal(spotlight([{ id: 'a' }], a), null);
});
test('2v2 actual target, first-play talent and public chain count survive a snapshot', () => {
  game.size = 2;
  net.myId = 'a';
  const g = (game.match = buildMatchState(
    ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id, role: 'product' })),
    'product',
  ));
  const [actor, , , target] = g.players;
  actor.mana = 10;
  actor.hand = [makeCard(themes.commute.cards[11]), makeCard(themes.commute.cards[2])];
  executeCardPlay('a', actor.hand[0].uid, 'd', 'a');
  const fx = structuredClone(g.fx);
  assert.equal(fx.aim, 3);
  assert.equal(fx.chain, 1);
  assert.equal(fx.talent, true);
  assert.equal(target.hp, 30);
  assert.equal(actor.highlights.damage, 12);
  executeCardPlay('a', actor.hand[0].uid, 'd', 'a');
  assert.equal(g.fx.chain, 2);
  assert.equal(g.fx.talent, false);
  assert.equal(actor.highlights.damage, 15);
  actor.hand = [makeCard(themes.commute.cards[3])];
  actor.mana = 1;
  executeCardPlay('a', actor.hand[0].uid, 'd', 'c');
  assert.equal(g.fx.aim, 2, 'the bus goes to the passenger receiving healing');
});
test('Time clock sound plays once per office finisher, even across reconnect', () => {
  const g = { game: 42, roundNum: 1, players: [] },
    cues = cueTracker();
  cues(g, null, false);
  g.fx = { seq: 1 };
  g.lastCard = themes.office.cards.at(-1);
  assert.deepEqual(cues(g, null, false), ['punch']);
  assert.deepEqual(cues(g, null, false), []);
  g.fx.seq++;
  assert.deepEqual(cues(g, null, false, true), []);
  assert.deepEqual(cues(g, null, false), []);
  assert.ok(effect('punch').some((x) => x > 0.01));
});
