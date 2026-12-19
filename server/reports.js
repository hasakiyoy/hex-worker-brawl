// Local administrator tool only. No public history endpoint or seat credentials.
import { existsSync } from 'node:fs';
import { DatabaseSync } from './storage.js';

const path = process.env.HEX_DB || 'matches.sqlite';
if (!existsSync(path)) {
  console.log('还没有战报，请先完成一次开局。');
} else {
  const db = new DatabaseSync(path);
  try {
    const id = process.argv[2];
    if (!id) {
      for (const { id, updated } of db
        .prepare('SELECT id, updated FROM matches ORDER BY updated DESC LIMIT 20')
        .all()) {
        console.log(new Date(updated).toLocaleString('zh-CN'), id);
      }
    } else {
      const row = db.prepare('SELECT snapshot FROM matches WHERE id=?').get(id);
      if (!row) console.log('未找到该对局');
      else {
        const match = JSON.parse(row.snapshot);
        const winner = match.players.find((p) => p.id === match.winnerId);
        console.log(
          '第',
          match.roundNum,
          '轮',
          winner
            ? winner.team
              ? '获胜阵营 ' + winner.team
              : '获胜玩家 ' + winner.name
            : match.winnerId
              ? '平局'
              : '未结算',
        );
        for (const r of match.reports || []) console.log('R' + r.round, r.text, r.details || '');
      }
    }
  } finally {
    db.close();
  }
}
