// Positive projection only. Raw logs, chat, credentials, offers and hands never cross this boundary.
const number = (x) => (Number.isSafeInteger(x) && x >= 0 ? x : null);
const time = (x) => (number(x) && x <= 8640000000000000 ? x : null);
const str = (x) => (typeof x === 'string' && x.trim() ? x : null);

export function mode(size, coop) {
  if (size === 6) return 'BOSS 1v5' + (coop === true ? ' · 协作' : coop === false ? ' · 对抗' : '');
  if (size === 0) return '自由乱斗';
  return number(size) && size <= 5 ? size + 'v' + size : null;
}
function side(size, team) {
  if (team !== 1 && team !== 2) return null;
  if (size === 6) return team === 1 ? '挑战队' : 'BOSS';
  return size > 0 && size <= 5 ? (team === 1 ? '蓝队' : '红队') : null;
}
function describe(row, full) {
  let g;
  try {
    g = JSON.parse(row.snapshot);
  } catch {}
  const id = row.id;
  if (!g || typeof g !== 'object' || Array.isArray(g) || (g.game != null && g.game !== id))
    return { id, invalid: true };
  const players = Array.isArray(g.players) ? g.players.filter((p) => p && typeof p === 'object') : [];
  const winner = str(g.winnerId) && players.find((p) => p.id === g.winnerId);
  const win = winner && (side(g.size, winner.team) || (g.size === 0 && str(winner.name)));
  const result =
    g.winnerId === 'draw' ? '平局' : g.winnerId === null ? '未结算' : win ? win + '获胜' : null;
  const started = time(g.startedAt),
    ended = str(g.winnerId) ? time(g.endedAt) : null;
  const info = {
    id,
    mode: mode(g.size, g.coop),
    result,
    started,
    ended,
    duration: started && ended && ended >= started ? ended - started : null,
  };
  if (!full) return info;
  const plays = [];
  for (const r of Array.isArray(g.reports) ? g.reports : []) {
    const e = r?.event;
    if (e?.type !== 'card.play' || !str(e.card)) continue;
    plays.push({ round: number(r.round), actor: str(e.actor?.name), card: e.card });
  }
  return {
    ...info,
    code: str(g.code),
    round: number(g.roundNum),
    plays,
    seats: players.map((p) => ({
      name: str(p.name),
      side: side(g.size, p.team),
      hp: Number.isFinite(p.hp) ? p.hp : null,
      bot: typeof p.isBot === 'boolean' ? p.isBot : null,
    })),
  };
}
export function reports(db) {
  const single = db.prepare('SELECT id,snapshot FROM matches WHERE id=?');
  const list = db.prepare('SELECT id,snapshot FROM matches ORDER BY updated DESC,id LIMIT 21 OFFSET ?');
  return {
    page(index) {
      const rows = list.all(index * 20);
      return { rows: rows.slice(0, 20).map((r) => describe(r, false)), more: rows.length > 20 };
    },
    detail(id) {
      const row = single.get(id);
      return row && describe(row, true);
    },
  };
}
