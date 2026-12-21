import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { WebSocket } from 'ws';
import { DatabaseSync } from './storage.js';

test('真人排队、取消、分模式、手牌隔离、投降票数和战报一致', { timeout: 65000 }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'day-queue-'));
  const dbPath = join(dir, 'day.sqlite');
  const child = spawn(process.execPath, ['server/app.js'], {
    env: { ...process.env, HEX_PORT: '0', HEX_DB: dbPath },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const sockets = [];
  t.after(async () => {
    for (const w of sockets) w.terminate();
    if (child.exitCode === null && child.kill()) await once(child, 'exit');
    rmSync(dir, { recursive: true, force: true });
  });
  const port = String((await once(child.stdout, 'data'))[0])
    .trim()
    .split(' ')[1];
  async function wait(fn) {
    for (let i = 0; i < 700; i++) {
      if (fn()) return;
      await delay(10);
    }
    assert.fail(String(fn));
  }
  async function joinQueue(size) {
    const address = '127.0.0.1:' + port;
    const w = new WebSocket('ws://' + address + '/ws', { origin: 'http://' + address });
    sockets.push(w);
    w.on('message', (data) => {
      w.msg = JSON.parse(data);
      if (w.msg.type === 'state') w.state = w.msg;
    });
    w.tx = (type, more = {}) => w.send(JSON.stringify({ type, ...more }));
    await once(w, 'open');
    w.tx('queue', { size, name: 'Test' + sockets.length, shift: 'free', role: 'qa' });
    await wait(() => w.msg);
    return w;
  }
  const a = await joinQueue(1),
    b = await joinQueue(2);
  assert.equal(a.msg.type, 'queued');
  assert.equal(b.msg.count, 1);
  a.tx('cancelQueue');
  await wait(() => a.msg.reason === 'cancel');
  const c = await joinQueue(1);
  assert.equal(c.msg.count, 1);
  c.close();
  b.close();
  await Promise.all([once(b, 'close'), once(c, 'close')]);
  const games = new Set();
  for (const [size, total, threshold] of [
    [1, 2, 1],
    [2, 4, 2],
    [3, 6, 2],
    [4, 8, 3],
    [5, 10, 3],
    [6, 6, 3],
    [0, 10, 1],
  ]) {
    const peers = [];
    for (let i = 0; i < total; i++) {
      const w = await joinQueue(size);
      peers.push(w);
      if (i + 1 < total) assert.equal(w.msg.count, i + 1);
    }
    await wait(() => peers.every(w=>w.state?.stage));
    for (const w of peers) w.tx("REQ_READY",{ready:true});
    await wait(() => peers.every((w) => w.state?.match));
    const g = peers[0].state.match;
    assert.equal(g.turnSeconds, 15);
    assert(g.matched);
    assert.equal(g.players.length, total);
    assert.equal(g.players.filter((p) => p.boss).length, Number(size === 6));
    assert(g.players.every((p) => !p.isBot && p.deck === 'workday'));
    for (const w of peers) {
      assert.equal(w.state.match.game, g.game);
      assert(w.state.match.players.find((p) => p.id === w.state.id).hand.some((c) => c.cost <= 1));
      assert.equal(w.state.match.players.filter((p) => p.hand.length).length, 1);
      assert.equal(w.state.match.players.find((p) => p.hand.length).id, w.state.id);
      w.p = g.players.find((p) => p.id === w.state.id);
      w.vote = (ballot) =>
        w.tx('REQ_SURRENDER', { game: g.game, turn: 1, yes: true, gen: w.p.generation, ballot });
    }
    const team = size ? peers.filter((w) => w.p.team === 1) : peers.slice(0, 1);
    team[0].vote();
    if (!size) {
      await wait(() => peers.every((w) => w.state.match.players.some((p) => p.surrendered)));
      assert(!peers[0].state.match.winnerId);
      for (const w of peers.slice(1, -1)) w.vote();
    }
    for (let i = 1; i < threshold; i++) {
      await wait(() => team[i].state.match.votes?.[1]?.yes.length === i);
      const vote = team[i].state.match.votes[1];
      assert.equal(vote.needed, threshold);
      assert(!team[i].state.match.winnerId);
      const enemy = peers.find((w) => w.p.team === 2);
      assert(!enemy.state.match.votes);
      team[i].vote(vote.id);
    }
    await wait(() => peers.every((w) => w.state.match.winnerId));
    const id = peers[0].state.match.winnerId;
    assert(peers.every((w) => w.state.match.winnerId === id));
    if (size) assert.equal(g.players.find((p) => p.id === id).team, 2);
    games.add(g.game);
    for (const w of peers) w.close();
  }
  const db = new DatabaseSync(dbPath);
  try {
    const rows = db.prepare('SELECT id,snapshot FROM matches').all();
    assert.equal(rows.length, games.size);
    assert(rows.every((row) => games.has(row.id) && JSON.parse(row.snapshot).winnerId));
  } finally {
    db.close();
  }
});
