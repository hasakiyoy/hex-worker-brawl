import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { DatabaseSync } from './storage.js';

test('房主与参战者权限、补位、隔离、托管计时及持久化', { timeout: 30000 }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'hex-protocol-'));
  const file = join(dir, 'game.sqlite');
  const child = spawn(process.execPath, ['server/app.js'], {
    env: { ...process.env, HEX_PORT: '0', HEX_DB: file },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  t.after(async () => {
    if (child.exitCode === null && !child.signalCode && child.kill()) await once(child, 'exit');
    rmSync(dir, { recursive: true, force: true });
  });
  const addr =
    '127.0.0.1:' +
    String((await once(child.stdout, 'data'))[0])
      .trim()
      .split(' ')[1];
  const origin = 'http://' + addr;
  const html = await (await fetch(origin)).text();
  assert.match(html, /name="hex-cloud"/);
  assert.equal((await fetch(origin + '/matches.sqlite')).status, 404);
  async function client(packet) {
    const w = new WebSocket('ws://' + addr + '/ws', { origin });
    w.messages = [];
    w.on('message', (data) => {
      const msg = JSON.parse(data);
      w.messages.push(msg);
      if (msg.type === 'state') w.s = msg;
    });
    w.tx = (type, props = {}) => {
      const g = w.s?.match;
      w.send(
        JSON.stringify({
          type,
          game: g?.game,
          turn: g?.roundNum,
          round: g?.roundNum,
          gen: g?.players.find((x) => x.id === w.s.id)?.generation,
          ...props,
        }),
      );
    };
    w.until = async (fn) => {
      for (let i = 0; i < 400; i++) {
        if (fn(w.s)) return;
        await delay(20);
      }
      assert.fail(String(fn));
    };
    await once(w, 'open');
    w.tx(packet.type, packet);
    await w.until(() => w.messages.length > 0);
    return w;
  }
  const a = await client({ type: 'create', size: 6, shift: 'fire', name: '总监' });
  const code = a.s.code;
  const b = await client({ type: 'join', code, deck: 'fit', name: '挑战者' });
  const bad = await client({ type: 'resume', code, key: 'invalid' });
  assert.equal(bad.messages[0].type, 'expired');
  assert.equal(a.s.stage, null);
  b.tx('start');
  b.tx('REQ_JOB', { role: 'qa' });
  b.tx('REQ_READY', { ready: true });
  b.tx('REQ_NICK', { name: '已入座' });
  await a.until((s) => s.members.some((x) => x.name === '已入座'));
  assert.equal(a.s.stage, null);
  assert(a.s.members.every((x) => !x.ready && !x.role));
  a.tx('start');
  await Promise.all([a, b].map((w) => w.until((s) => s.stage)));
  const selectionDeadline = a.s.stage.until;
  assert.equal(selectionDeadline, b.s.stage.until);
  assert(selectionDeadline - a.s.stage.now > 119000);
  a.tx('start');
  a.tx('REQ_JOB', { role: 'c_storm' });
  a.tx('REQ_READY', { ready: true });
  await a.until((s) => s.members.some((x) => x.ready));
  assert.equal(a.s.stage.until, selectionDeadline);
  assert.equal(a.s.match, null);
  b.tx('REQ_READY', { ready: true });
  await a.until((s) => s.members.every((x) => x.ready));
  await b.until((s) => s.match);
  const v = await client({ type: 'join', code });
  const me = (w) => w.s.match.players.find((p) => p.id === w.s.id);
  assert.equal(a.s.match.players.filter((x) => x.isBot).length, 4);
  assert.equal(me(b).deck, 'workday');
  assert(!v.s.draft);
  assert(v.s.match.players.every((x) => !x.hand.length));
  const card = me(a).hand.find((c) => c.id === 'day_task');
  for (const w of [v, b]) {
    assert(!JSON.stringify(w.s).includes(card.uid));
    assert(!JSON.stringify(w.s).includes(a.s.key));
  }
  a.tx('REQ_AUG', { aug: { id: 'invalid' }, role:'qa' });
  a.tx('REQ_PLAY', { cardUid: card.uid, targetId: b.s.id });
  a.tx('REQ_AUG', { aug: { ...a.s.draft.choices[0], name: 'fake' } });
  await a.until((s) => !s.draft);
  assert.notEqual(me(a).augments[0].name, 'fake');
  assert.equal(me(a).role, 'c_storm');
  await b.until(s=>s.match.players.find(p=>p.id===a.s.id).role==='c_storm');
  assert.equal(me(a).cardsPlayedThisTurn, 0);
  assert.equal(a.s.match.clock,undefined);
  b.tx('REQ_AUG', { aug: b.s.draft.choices[0] });
  await b.until((s) => !s.draft);
  await a.until(s=>s.match.clock);
  const firstDeadline = a.s.match.clock.until;
  assert.equal(firstDeadline - a.s.match.clockNow, 60000);
  for (const w of [b, v]) {
    w.tx('REQ_DESK', { action: 'egg', targetId: b.s.id, playerId: a.s.id, gen: 0 });
    w.tx('REQ_END', { playerId: a.s.id, gen: 0 });
    w.tx('speed', { value: 3 });
    w.tx('REQ_PLAY', { playerId: a.s.id, cardUid: card.uid, targetId: b.s.id, gen: 0 });
    w.tx('REQ_CHAT', { channel: 'all', text: 'check-' + w.s.id });
    await w.until(() => w.messages.some((m) => m.type === 'CHAT' && m.senderId === w.s.id));
  }
  a.tx('REQ_PLAY', { cardUid: card.uid, targetId: a.s.id });
  a.tx('REQ_PLAY', { cardUid: card.uid, targetId: b.s.id, turn: 99 });
  a.tx('REQ_PLAY', { cardUid: card.uid, targetId: b.s.id, game: 'old' });
  a.tx('REQ_DESK', { action: 'swap', uid: me(a).hand[0].uid });
  await a.until(() => me(a).swapped);
  assert.equal(a.s.match.clock.until, firstDeadline);
  assert.equal(a.s.match.speed, 1);
  assert.equal(a.s.match.activeIdx, 0);
  assert.equal(me(a).cardsPlayedThisTurn, 0);
  for (let i = 0; i < 2; i++) a.tx('REQ_PLAY', { cardUid: card.uid, targetId: b.s.id });
  const gold = me(a).gold;
  a.tx('REQ_DESK', { action: 'shuffle' });
  await a.until(() => me(a).gold === gold - 2);
  assert.equal(me(a).cardsPlayedThisTurn, 1);
  const played = a.messages.find((msg) => msg.match?.players[0].cardsPlayedThisTurn === 1).match;
  assert.ok(played.clock.until > firstDeadline);
  assert.equal(played.clock.until, played.clockNow + 60000);
  assert.equal(a.s.match.clock.until, played.clock.until);
  assert.equal(a.s.match.freeProps, true);
  assert.equal(a.s.match.gesture, undefined);
  a.tx('REQ_DESK', { action: 'coffee', targetId: b.s.id });
  a.tx('REQ_DESK', { action: 'award', targetId: b.s.id });
  await b.until((s) => s.match.gesture?.kind === 'coffee');
  await a.until((s) => s.match.gesture?.seq === 1);
  for (const w of [a, b, v]) assert.equal(w.s.match.clock.until, played.clock.until);
  assert.equal(me(a).gold, gold - 2);
  assert.deepEqual(a.s.match.gesture, b.s.match.gesture);
  const games = [];
  for (const [size, coop, n] of [
    [5, false, 10],
    [6, true, 6],
    [0, false, 4],
  ]) {
    const c = await client({ type: 'create', quick: true, size, coop, total: 4 });
    await c.until((s) => s.match);
    assert.equal(c.s.match.turnSeconds, 15);
    assert.equal(c.s.match.players.length, n);
    if (coop) {
      const chief = c.s.match.players[5];
      assert.equal(chief.maxHp, 215 + (chief.augments.some((a) => a.id === 'health') ? 6 : 0));
    }
    c.tx('REQ_AUG', { aug: c.s.draft.choices[0] });
    await c.until((s) => !s.draft);
    c.tx('speed', { value: 3 });
    c.tx('REQ_END');
    games.push(c);
  }
  await Promise.all(games.map((c) => c.until((s) => s.match.activeIdx >= 2)));
  a.tx('speed', { value: 2 });
  await Promise.all([a, b, v].map((w) => w.until((s) => s.match.speed === 2)));
  for (const w of [a, b, v])
    assert.deepEqual(w.s.match.gesture, { seq: 1, from: 0, to: 1, kind: 'coffee' });
  assert.equal(a.s.match.activeIdx, 0);
  assert.equal(a.s.match.roundNum, 1);
  assert.equal(a.s.match.turnSeconds, 60);
  const deadline = a.s.match.clock.until;
  const wallet = me(b).gold;
  b.tx('REQ_DESK', { action: 'flowers', targetId: a.s.id, playerId: a.s.id });
  b.tx('REQ_DESK', { action: 'egg', targetId: a.s.id });
  b.tx('REQ_DESK', { action: 'shuffle' });
  await Promise.all([a,b,v].map(w => w.until(s => s.match.gesture?.seq === 2)));
  assert.deepEqual(a.s.match.gesture, {seq:2, from:1, to:0, kind:'flowers'});
  assert.equal(a.s.match.clock.until, deadline);
  assert.equal(me(b).gold,wallet);
  assert.equal(a.s.match.activeIdx,0);
  const id = a.s.match.game;
  const rows = a.s.match.reports;

  const h = await client({ type: 'create', size: 2 });
  const enter = () => client({ type: 'join', code: h.s.code });
  const rival = await enter(),
    mate = await enter();
  h.tx('REQ_LIMIT',{turnSeconds:30});
  h.tx('start');
  await Promise.all([h, rival, mate].map((w) => w.until((s) => s.stage)));
  for (const w of [h, rival, mate]) w.tx('REQ_READY', { ready: true });
  await h.until((s) => s.members.length === 3 && s.members.every((x) => x.ready));
  mate.tx('start', { turnSeconds: 90 });
  h.tx('start', { turnSeconds: 30 });
  await mate.until((s) => s.match);
  const spectator = await enter();
  assert(!spectator.s.draft);
  const opening = me(mate).gold;
  const reroll = { level: 0, i: 1, playerId: h.s.id };
  mate.tx('REQ_REROLL', { ...reroll, slotRevision: 0 });
  await mate.until((s) => s.draft.revision === 1);
  assert.equal(me(mate).gold, opening);
  for (let i = 0; i < 2; i++) mate.tx('REQ_REROLL', { ...reroll, slotRevision: 1 });
  mate.tx('REQ_REROLL', { ...reroll, slotRevision: 0, i: 2 });
  mate.tx('REQ_REROLL', { ...reroll, slotRevision: 1, i: 2 });
  await mate.until((s) => s.draft.revision === 4);
  assert.deepEqual(mate.s.draft.slotUses, [0, 2, 2]);
  assert.equal(me(mate).gold, opening - 2);
  assert.equal(me(h).gold, opening);
  assert.equal(h.s.draft.revision, 0);
  assert.equal(h.s.match.turnSeconds, 30);
  for (const w of [h,rival,mate]) w.tx('REQ_AUG',{aug:w.s.draft.choices[0]});
  await h.until(s=>s.match.clock);
  const until = h.s.match.clock.until;
  const team = me(h).team;
  assert.equal(team, me(mate).team);
  assert.notEqual(team, me(rival).team);
  h.tx('REQ_SURRENDER', { yes: true });
  await mate.until((s) => s.match.votes?.[team]);
  const ballot = mate.s.match.votes[team].id;
  for (const w of [h, spectator, rival]) {
    w.tx('REQ_SURRENDER', { playerId: mate.s.id, gen: 0, yes: true, ballot });
  }
  mate.tx('REQ_SURRENDER', { yes: true, ballot, game: 'old' });
  mate.tx('REQ_SURRENDER', { yes: true, ballot, gen: 7 });
  h.tx('speed', { value: 2 });
  await Promise.all([mate, rival, spectator].map((w) => w.until((s) => s.match.speed === 2)));
  assert.equal(rival.s.match.votes, undefined);
  assert.equal(spectator.s.match.votes, undefined);
  assert.deepEqual(mate.s.match.votes[team].yes, [h.s.id]);
  assert.equal(mate.s.match.clock.until, until);
  mate.tx('REQ_SURRENDER', { yes: true, ballot });
  await Promise.all([h, rival, mate, spectator].map((w) => w.until((s) => s.match.winnerId)));
  for (const w of [h, rival, mate, spectator]) {
    assert.equal(w.s.match.winnerId, h.s.match.winnerId);
    assert.ok(w.s.match.players.filter((p) => p.team === team).every((p) => p.surrendered));
  }
  const intro = await client({ type: 'create', quick: true, size: 1, shift: 'fire', afterTutorial: true });
  await intro.until((s) => s.draft);
  assert.equal(intro.s.match.clock, undefined);
  intro.tx('REQ_DESK', { action: 'startTurn' });
  intro.tx('REQ_AUG', { aug: intro.s.draft.choices[0] });
  await intro.until((s) => !s.draft);
  assert.equal(intro.s.match.clock, undefined);
  const play = {
    cardUid: me(intro).hand.find((c) => c.id === 'day_task').uid,
    targetId: intro.s.match.players[1].id,
    healId: intro.s.id,
  };
  intro.tx('REQ_PLAY', play);
  intro.tx('REQ_END');
  intro.tx('REQ_DESK', { action: 'startTurn' });
  await intro.until((s) => s.match.clock);
  const first = intro.s.match;
  assert.equal(first.lastCard, null);
  assert.equal(first.clock.until - first.clockNow, 15000);
  const walletBefore = me(intro).gold;
  const manaBefore = me(intro).mana;
  for (let n = 0; n < 2; n++)
    intro.tx('REQ_DESK', { action: 'buyCaffeine', price: 0, amount: 99 });
  intro.tx('REQ_DESK', { action: 'startTurn' });
  intro.tx('speed', { value: 2 });
  await intro.until((s) => s.match.speed === 2);
  assert.equal(intro.s.match.clock.until, first.clock.until);
  assert.equal(me(intro).gold, walletBefore - 3);
  assert.equal(me(intro).mana, manaBefore + 1);
  assert.equal(me(intro).maxMana, 1);
  assert.equal(me(intro).caffeineRound, 1);
  intro.tx('REQ_PLAY', play);
  await intro.until((s) => s.match.lastCard);
  const introPlay = intro.s.match;
  assert.equal(introPlay.clock.until - introPlay.clockNow, 15000);
  assert.equal(introPlay.reports[introPlay.lastCard.reportIndex].event.cardId, 'day_task');
  intro.tx('REQ_SURRENDER', { yes: true });
  await intro.until((s) => s.match.winnerId);
  intro.tx('rematch');
  await intro.until((s) => s.match?.game !== first.game && s.draft);
  assert.equal(intro.s.match.afterTutorial, undefined);
  assert.equal(intro.s.match.clock, undefined);
  intro.tx('REQ_AUG', { aug: intro.s.draft.choices[0] });
  await intro.until(s=>s.match.clock);
  const exit = once(child, 'exit');
  child.kill();
  await exit;
  const db = new DatabaseSync(file);
  try {
    assert.equal(db.prepare('select count(*) n from matches').get().n, 7);
    const entry = JSON.parse(db.prepare('select snapshot from matches where id=?').get(id).snapshot);
    assert.deepEqual(entry.reports, rows);
    assert(entry.players.every((p) => !p.hand.length));
    assert(!JSON.stringify(entry).includes(a.s.key));
  } finally {
    db.close();
  }
});
