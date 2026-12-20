import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { spawn, spawnSync } from 'node:child_process';
import { DatabaseSync } from './storage.js';
import { profiles } from './profiles.js';
function file(t) {
  const temp = mkdtempSync(join(tmpdir(), 'profiles-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  return join(temp, 'db.sqlite');
}
test('existing snapshots, durable identities, team win, draw, idempotence, titles beyond last ten', (t) => {
  const db = new DatabaseSync(file(t));
  db.exec('CREATE TABLE matches(id TEXT PRIMARY KEY, updated INTEGER, snapshot TEXT)');
  db.prepare('INSERT INTO matches VALUES(?,?,?)').run('old', 1, '{}');
  const store = profiles(db);
  const id = store.forVerifiedIdentity('test', 'a', 'same');
  const other = store.forVerifiedIdentity('test', 'b', 'same');
  assert.notEqual(id, other);
  assert.equal(profiles(db).forVerifiedIdentity('test', 'a', 'new'), id);
  const owners = new Map([
    ['seat', id],
    ['enemy', other],
  ]);
  const g = {
    game: '1',
    roundNum: 4,
    winnerId: null,
    players: [
      { id: 'bot', isBot: true, team: 1 },
      { id: 'seat', team: 1, hp: 0, earnedTitles: ['ppt', 'invalid'] },
      { id: 'enemy', team: 2 },
    ],
  };
  const save = (i) => {
    g.game = String(i);
    store.settle(g, owners, 2, [g.game, i, '{}']);
  };
  save(1);
  assert.equal(store.read(id).recent.length, 0);
  g.winnerId = 'bot';
  save(1);
  g.players[1].earnedTitles = ['fire'];
  save(1);
  assert.deepEqual(store.read(id).titles, ['ppt']);
  assert.equal(store.read(id).recent.length, 1);
  assert.equal(store.read(id).recent[0].outcome, 'win');
  assert.equal(store.read(other).recent[0].outcome, 'loss');
  g.winnerId = 'draw';
  for (let i = 2; i <= 12; i++) save(i);
  assert.equal(store.read(id).recent.length, 10);
  assert.equal(store.read(id).recent[0].outcome, 'draw');
  assert.equal(store.read(id).recent[0].finished, 12);
  assert.equal(store.update(id, { worn: 'ppt' }), true);
  assert.equal(store.update(id, { worn: 'clock' }), false);
  assert.equal(store.update(other, { worn: 'ppt' }), false);
  assert.equal(store.update(id, { nickname: '  ' }), false);
  assert.equal(store.update(id, { nickname: '<abc>' }), false);
  assert.equal(db.prepare("SELECT updated FROM matches WHERE id='old'").get().updated, 1);
  db.exec(
    "CREATE TRIGGER simulate_failure BEFORE INSERT ON player_results BEGIN SELECT RAISE(ABORT,'rollback'); END",
  );
  assert.throws(() => save(13));
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM matches WHERE id='13'").get().n, 0);
  db.close();
});
test('production bundle has no test provider, production entry and flags alone cannot enable login', async (t) => {
  assert.doesNotMatch(readFileSync('dist/index.html', 'utf8'), /profile-test|testLogin/);
  for (const f of readdirSync('dist/assets').filter((s) => s.endsWith('.js')))
    assert.doesNotMatch(readFileSync('dist/assets/' + f, 'utf8'), /api\/test-login|#login=/);
  const env = {
    ...process.env,
    HEX_DB: file(t),
    HEX_PORT: '0',
    HEX_TEST_LOGIN: '1',
    NODE_ENV: 'production',
  };
  assert.notEqual(
    spawnSync(process.execPath, ['server/profile-preview.js'], { env, timeout: 4000 }).status,
    0,
  );
  for (const mode of ['production', 'test']) {
    const child = spawn(process.execPath, ['server/app.js'], {
      env: { ...env, NODE_ENV: mode },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    try {
      const line = String((await once(child.stdout, 'data'))[0]);
      assert.match(line, /^READY \d+\s*$/);
      const origin = 'http://127.0.0.1:' + line.trim().split(' ')[1];
      assert.doesNotMatch(await (await fetch(origin)).text(), /name="hex-preview"/);
      const r = await fetch(origin + '/api/test-login', {
        method: 'POST',
        headers: { origin, 'Content-Type': 'application/json' },
        body: '{"ticket":"A"}',
      });
      assert.equal(r.status, 404);
      assert.equal(r.headers.get('set-cookie'), null);
      assert.equal((await fetch(origin + '/api/me')).status, 401);
    } finally {
      if (child.kill()) await once(child, 'exit');
    }
  }
});
