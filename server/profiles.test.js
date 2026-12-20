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
  const cursor = store.read(id).next;
  save(14);
  const older = store.history(id, cursor);
  assert.deepEqual(
    older.recent.map((x) => x.matchId),
    ['2', '1'],
  );
  assert.equal(older.next, null);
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
  for (const blocked of [
    { NODE_ENV: 'production' },
    { HEX_DB: env.HEX_DB },
    { HEX_ORIGIN: 'https://example.invalid' },
  ]) {
    const run = spawnSync(process.execPath, ['server/profile-preview.js'], {
      env: { ...process.env, ...blocked },
      encoding: 'utf8',
      timeout: 4000,
    });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /Local preview only/);
  }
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

test('upgrade PR #8 in place, keep unknown fields null and count only settled roles once', (t) => {
  const path = file(t);
  const db = new DatabaseSync(path);
  db.exec('CREATE TABLE matches(id TEXT PRIMARY KEY, updated INTEGER, snapshot TEXT)');
  db.exec(
    "CREATE TABLE players(id TEXT PRIMARY KEY, provider TEXT, subject TEXT, nickname TEXT, worn TEXT DEFAULT '', UNIQUE(provider,subject))",
  );
  db.exec(
    'CREATE TABLE player_results(player TEXT, match_id TEXT, finished INTEGER, size INTEGER, rounds INTEGER, outcome TEXT, earned TEXT, PRIMARY KEY(player,match_id))',
  );
  db.prepare('INSERT INTO players VALUES(?,?,?,?,?)').run('one', 'test', 'A', 'Jinx', 'clock');
  db.prepare('INSERT INTO player_results VALUES(?,?,?,?,?,?,?)').run(
    'one',
    'legacy',
    100,
    1,
    4,
    'win',
    '["clock"]',
  );
  const store = profiles(db);
  const prior = store.read('one');
  assert.equal(prior.avatar, 'p_rain');
  assert.equal(prior.worn, 'clock');
  assert.equal(prior.recent[0].durationMs, null);
  assert.equal(prior.recent[0].role, null);
  assert.equal(store.update('one', { avatar: 'c_heal' }), true);
  for (const body of [
    { avatar: 'c_missing' },
    { avatar: 'data:text/plain,X' },
    { role: 'p_arc' },
    { durationMs: 1000 },
    { avatar: 'p_arc', worn: 'ppt' },
  ])
    assert.equal(store.update('one', body), false);
  const owners = new Map([
    ['first', 'one'],
    ['spectator', 'two'],
  ]);
  const g = {
    game: 'match',
    winnerId: 'first',
    roundNum: 2,
    players: [
      { id: 'first', role: 'c_storm' },
      { id: 'ai', isBot: true },
    ],
  };
  store.settle(g, owners, 0, ['match', 7000, '{}'], 1000);
  store.settle(g, owners, 0, ['match', 99000, '{}'], 1000);
  g.game = 'draw';
  g.winnerId = 'draw';
  store.settle(g, owners, 0, ['draw', 11000, '{}'], 8000);
  g.game = 'loss';
  g.winnerId = 'ai';
  g.players[0].role = 'p_arc';
  store.settle(g, owners, 0, ['loss', 16000, '{}'], 12000);
  const now = profiles(db).read('one');
  assert.equal(now.avatar, 'c_heal');
  assert.deepEqual(
    { ...now.stats.find((r) => r.role === 'c_storm') },
    { role: 'c_storm', games: 2, wins: 1, draws: 1, timed: 2, durationMs: 9000 },
  );
  assert.equal(now.stats.find((r) => r.role === 'p_arc').wins, 0);
  assert.equal(now.recent.length, 4);
  assert.equal(store.history('two').recent.length, 0);
  db.close();
  const result = spawnSync(process.execPath, ['server/profile-backup.js', path, path + '.bak'], {
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  const restored = new DatabaseSync(path + '.bak');
  assert.deepEqual(profiles(restored).read('one'), now);
  restored.close();
});
test('Steam and TapTap verification are disabled unless injected and IDs stay provider-specific', async (t) => {
  const { verifiedLogin } = await import('./providers.js');
  const subject = '76561198000000001';
  const fake = async (ticket) => (ticket === 'valid' ? { subject, name: 'Same' } : null);
  assert.equal(await verifiedLogin()('steam', subject), null);
  const verify = verifiedLogin({ steam: fake, taptap: fake });
  assert.equal(await verify('steam', subject), null);
  assert.equal(await verify('taptap', 'invalid'), null);
  assert.equal(await verify('unknown', 'valid'), null);
  const db = new DatabaseSync(file(t)),
    store = profiles(db);
  async function login(provider) {
    const user = await verify(provider, 'valid');
    assert.equal(user.subject, subject);
    return store.forVerifiedIdentity(user.provider, user.subject, user.name);
  }
  const steam = await login('steam');
  assert.notEqual(steam, await login('taptap'));
  assert.equal(steam, await login('steam'));
  db.close();
});
