import { defaultAvatar, validAvatar } from '../src/data/avatars.js';
import { roles } from '../src/data/roles.js';
import { randomUUID } from 'node:crypto';
import { validTitle } from '../src/data/identities.js';
import { enemy } from '../src/game/match.js';
import { transaction } from './storage.js';

export const snapshotSQL = 'INSERT OR REPLACE INTO matches VALUES(?,?,?)';

export function profiles(db) {
  transaction(db, [
    [
      `CREATE TABLE IF NOT EXISTS players (
      id TEXT PRIMARY KEY NOT NULL, provider TEXT NOT NULL, subject TEXT NOT NULL,
      nickname TEXT NOT NULL, worn TEXT NOT NULL DEFAULT '', UNIQUE(provider,subject))`,
      [],
    ],
    [
      `CREATE TABLE IF NOT EXISTS player_results (
      player TEXT NOT NULL REFERENCES players(id), match_id TEXT NOT NULL, finished INTEGER NOT NULL,
      size INTEGER NOT NULL, rounds INTEGER NOT NULL, outcome TEXT NOT NULL CHECK(outcome IN ('win','loss','draw')),
      earned TEXT NOT NULL, PRIMARY KEY(player,match_id))`,
      [],
    ],
    ['CREATE INDEX IF NOT EXISTS player_recent ON player_results(player,finished DESC)', []],
  ]);
  // Upgrade both an empty installation and an existing PR #8 test database.
  const changes = [];
  for (const [table, cols] of [
    ['players', [['avatar', "TEXT NOT NULL DEFAULT '" + defaultAvatar + "'"]]],
    [
      'player_results',
      [
        ['role', 'TEXT'],
        ['duration_ms', 'INTEGER'],
      ],
    ],
  ]) {
    const known = db
      .prepare('PRAGMA table_info(' + table + ')')
      .all()
      .map((c) => c.name);
    for (const [name, type] of cols)
      if (!known.includes(name))
        changes.push(['ALTER TABLE ' + table + ' ADD COLUMN ' + name + ' ' + type, []]);
  }
  if (changes.length) transaction(db, changes);
  const basic = db.prepare('SELECT id,nickname,worn FROM players WHERE id=?');
  function history(id, before = Number.MAX_SAFE_INTEGER) {
    const rows = db
      .prepare(
        `SELECT rowid AS cursor, match_id AS matchId, finished,size,rounds,outcome,role,duration_ms AS durationMs
       FROM player_results WHERE player=? AND rowid<? ORDER BY rowid DESC LIMIT 11`,
      )
      .all(id, before);
    return {
      recent: rows.slice(0, 10).map(({ cursor, ...entry }) => entry),
      next: rows.length > 10 ? rows[9].cursor : null,
    };
  }
  function read(id) {
    const titles = db
      .prepare(
        `SELECT DISTINCT j.value AS key FROM player_results r,
      json_each(r.earned) j WHERE r.player=?`,
      )
      .all(id)
      .map((x) => x.key)
      .filter(validTitle);
    const stats = db
      .prepare(
        `SELECT role,COUNT(*) AS games,SUM(outcome='win') AS wins,
      SUM(outcome='draw') AS draws, SUM(duration_ms) AS durationMs,COUNT(duration_ms) AS timed
      FROM player_results WHERE player=? GROUP BY role`,
      )
      .all(id);
    const avatar = db.prepare('SELECT avatar FROM players WHERE id=?').get(id).avatar;
    return { ...basic.get(id), avatar, titles, stats, ...history(id) };
  }
  return {
    basic: (id) => basic.get(id),
    history,
    // Only call after provider verification. Future Steam adapters supply a verified
    // SteamID as a decimal string, never a JS number or a client-supplied player ID.
    forVerifiedIdentity(provider, subject, nickname) {
      db.prepare(
        'INSERT INTO players(id,provider,subject,nickname) VALUES(?,?,?,?) ON CONFLICT(provider,subject) DO NOTHING',
      ).run(randomUUID(), provider, subject, nickname);
      return db.prepare('SELECT id FROM players WHERE provider=? AND subject=?').get(provider, subject)
        .id;
    },
    read,
    update(id, body) {
      if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== 1)
        return false;
      if (validAvatar(body.avatar)) {
        db.prepare('UPDATE players SET avatar=? WHERE id=?').run(body.avatar, id);
      } else if (typeof body.nickname === 'string') {
        const name = body.nickname.trim();
        if (!name || name.length > 10 || /[<>\p{Cc}\p{Cs}\p{Cf}]/u.test(name)) return false;
        db.prepare('UPDATE players SET nickname=? WHERE id=?').run(name, id);
      } else if (body.worn === '' || read(id).titles.includes(body.worn)) {
        db.prepare('UPDATE players SET worn=? WHERE id=?').run(body.worn, id);
      } else return false;
      return true;
    },
    settle(g, owners, size, snapshot, startedAt) {
      if (!g.winnerId) return;
      const winner = g.players.find((p) => p.id === g.winnerId);
      if (!winner && g.winnerId !== 'draw') throw Error('Invalid verdict');
      const duration =
        Number.isSafeInteger(startedAt) && startedAt <= snapshot[1] ? snapshot[1] - startedAt : null;
      const rows = [[snapshotSQL, snapshot]];
      for (const p of g.players) {
        const owner = owners.get(p.id);
        if (!owner || p.isBot) continue;
        const outcome = !winner ? 'draw' : enemy(p, winner) ? 'loss' : 'win';
        rows.push([
          `INSERT INTO player_results(player,match_id,finished,size,rounds,outcome,earned,role,duration_ms)
          VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(player,match_id) DO NOTHING`,
          [
            owner,
            g.game,
            snapshot[1],
            size,
            g.roundNum,
            outcome,
            JSON.stringify((p.earnedTitles || []).filter(validTitle)),
            roles.some((r) => r.id === p.role) ? p.role : null,
            duration,
          ],
        ]);
      }
      transaction(db, rows);
    },
  };
}
