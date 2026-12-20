import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mode, reports } from './data.js';
import { spawnSync } from 'node:child_process';
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'ops-test-'));
  const path = join(dir, 'test.sqlite');
  const writer = new DatabaseSync(path);
  writer.exec('CREATE TABLE matches(id TEXT PRIMARY KEY, updated INTEGER, snapshot TEXT)');
  const reader = new DatabaseSync(path, { readOnly: true });
  t.after(() => {
    reader.close();
    writer.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const put = (id, g) =>
    writer
      .prepare('INSERT INTO matches VALUES(?,?,?)')
      .run(id, 1780000000000, typeof g === 'string' ? g : JSON.stringify(g));
  return { put, reader, history: reports(reader) };
}
test('legacy snapshot never uses updated or digits in ID as a clock, sensitive and free-form fields excluded', (t) => {
  const { put, reader, history } = fixture(t);
  assert.throws(() => reader.exec("INSERT INTO matches VALUES('x',1,'{}')"), /readonly/);
  const id = 'server-1770000000000-0.42';
  put(id, {
    size: 2,
    winnerId: 'secret-id',
    chat: 'secret',
    players: [
      {
        id: 'secret-id',
        team: 2,
        name: '小张',
        hand: ['secret'],
        key: 'secret',
        owner: 'secret',
        chatKey: 'secret',
      },
    ],
    reports: [
      { text: 'secret', details: 'secret' },
      { event: { type: 'private', card: 'secret' } },
      {
        round: 1,
        event: {
          type: 'card.play',
          actor: { name: '小张', key: 'secret' },
          card: '接下急单',
          targets: ['secret'],
        },
      },
    ],
  });
  const a = history.detail(id);
  assert.equal(a.result, '红队获胜');
  assert.deepEqual([a.started, a.ended, a.duration], [null, null, null]);
  assert.deepEqual(a.plays, [{ round: 1, actor: '小张', card: '接下急单' }]);
  assert.doesNotMatch(JSON.stringify([a, history.page(0)]), /secret/);
  assert.equal(history.detail('wrong'), undefined);
});
test('mode, verdict, pagination, broken records and missing winners', (t) => {
  const { put, history } = fixture(t);
  assert.equal(mode(undefined), null);
  assert.equal(mode(5), '5v5');
  for (const [id, sz, team, result] of [
    ['raid', 6, 2, 'BOSS获胜'],
    ['coop', 6, 1, '挑战队获胜'],
    ['ffa', 0, 0, '小A获胜'],
    ['missing', 3, undefined, null],
  ]) {
    put(id, { size: sz, winnerId: 'o', players: [{ id: 'o', team, name: '小A' }] });
    assert.equal(history.detail(id).result, result);
  }
  put('damaged', 'not-json');
  put('wrong-id', { game: 'other' });
  for (const id of ['damaged', 'wrong-id']) assert.equal(history.detail(id).invalid, true);
  put('unknown', { winnerId: 'missing' });
  assert.equal(history.detail('unknown').result, null);
  for (let i = 0; i < 25; i++) put('tie-' + i, { winnerId: 'draw', startedAt: 1001, endedAt: 9425 });
  assert.equal(history.detail('tie-0').duration, 8424);
  assert.equal(history.detail('tie-0').result, '平局');
  assert.equal(history.page(0).more, true);
  assert.equal(history.page(1).more, false);
  assert.equal(new Set([...history.page(0).rows, ...history.page(1).rows].map((r) => r.id)).size, 32);
});
test('preview refuses production and externally directed databases', () => {
  for (const env of [
    { NODE_ENV: 'production' },
    { HEX_DB: 'matches.sqlite' },
    { HEX_ORIGIN: 'https://example.invalid' },
  ]) {
    const p = spawnSync(process.execPath, ['server/admin/preview.js'], {
      env: { ...process.env, ...env },
      timeout: 4000,
    });
    assert.equal(p.status, 1);
    assert.match(p.stderr.toString(), /Local preview only/);
  }
});
