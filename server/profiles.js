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
  const basic = db.prepare('SELECT id,nickname,worn FROM players WHERE id=?');
  function read(id) {
    const titles = db
      .prepare(
        `SELECT DISTINCT j.value AS key FROM player_results r,
      json_each(r.earned) j WHERE r.player=?`,
      )
      .all(id)
      .map((x) => x.key)
      .filter(validTitle);
    const recent = db
      .prepare(
        `SELECT finished,size,rounds,outcome FROM player_results
      WHERE player=? ORDER BY finished DESC,rowid DESC LIMIT 10`,
      )
      .all(id);
    return { ...basic.get(id), titles, recent };
  }
  return {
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
      if (!body || Object.keys(body).length !== 1) return false;
      if (typeof body.nickname === 'string') {
        const name = body.nickname.trim();
        if (!name || name.length > 10 || /[<>\p{Cc}\p{Cs}\p{Cf}]/u.test(name)) return false;
        db.prepare('UPDATE players SET nickname=? WHERE id=?').run(name, id);
      } else if (body.worn === '' || read(id).titles.includes(body.worn)) {
        db.prepare('UPDATE players SET worn=? WHERE id=?').run(body.worn, id);
      } else return false;
      return true;
    },
    settle(g, owners, size, snapshot) {
      if (!g.winnerId) return;
      const winner = g.players.find((p) => p.id === g.winnerId);
      if (!winner && g.winnerId !== 'draw') throw Error('Invalid verdict');
      const rows = [[snapshotSQL, snapshot]];
      for (const p of g.players) {
        const owner = owners.get(p.id);
        if (!owner || p.isBot) continue;
        const outcome = !winner ? 'draw' : enemy(p, winner) ? 'loss' : 'win';
        rows.push([
          `INSERT INTO player_results(player,match_id,finished,size,rounds,outcome,earned)
          VALUES(?,?,?,?,?,?,?) ON CONFLICT(player,match_id) DO NOTHING`,
          [
            owner,
            g.game,
            snapshot[1],
            size,
            g.roundNum,
            outcome,
            JSON.stringify((p.earnedTitles || []).filter(validTitle)),
          ],
        ]);
      }
      transaction(db, rows);
    },
  };
}
