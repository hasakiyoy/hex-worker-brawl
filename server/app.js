import { applyInstantAugBonus, rollSingleAugment } from '../src/game/cards.js';
import {
  newSelection,
  chooseJob,
  advanceSelection,
  scheduleSelection,
} from '../src/game/preparation.js';
import { isGift } from '../src/game/gifts.js';
import { matchmaking } from './matching.js';
import { turnLimit, armClock, surrender, expireTurn } from '../src/game/authority.js';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { randomBytes, randomInt } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { readFile } from 'node:fs/promises';
import { profiles, snapshotSQL } from './profiles.js';
import { sessions } from './sessions.js';
import { DatabaseSync } from './storage.js';
import { WebSocketServer } from 'ws';
import { bindSessions } from '../src/session.js';
import { deckId } from '../src/data/decks.js';
import { roleOf } from '../src/data/roles.js';
import { validTitle } from '../src/data/identities.js';
import { shiftKeys } from '../src/data/day.js';
import { chatLimit } from '../src/data/chatRules.js';
import { validPublicKey } from '../src/network/teamChat.js';
import { relay } from './chat.js';
import { setBattleSpeed } from '../src/game/speed.js';
import { on } from '../src/game/events.js';
import { buildMatchState, enemy } from '../src/game/match.js';
import { fillSeats } from '../src/game/seats.js';
import { runBotStep } from '../src/game/bots.js';
import { deskAction } from '../src/game/hand.js';
import { executeCardPlay } from '../src/game/combat.js';
import { executeEndTurn } from '../src/game/turns.js';
import { executeForgeCard } from '../src/game/actions.js';
import { resolveOffer } from '../src/game/offers.js';
import { broadcastLog } from '../src/game/reports.js';
const scope = new AsyncLocalStorage();
// Callbacks scheduled by the shared combat engine inherit the originating room.
const context = bindSessions(() => scope.getStore());
process.umask(0o077);
const db = new DatabaseSync(process.env.HEX_DB || 'matches.sqlite');
db.exec('CREATE TABLE IF NOT EXISTS matches(id TEXT PRIMARY KEY, updated INTEGER, snapshot TEXT)');
const save = db.prepare(snapshotSQL);
const store = profiles(db);
const preview =
  process.argv[1] === fileURLToPath(new URL('./profile-preview.js', import.meta.url)) &&
  process.env.NODE_ENV === 'test' &&
  process.env.HEX_TEST_LOGIN === '1' &&
  !process.env.HEX_ORIGIN;

const provider = preview ? (await import('./test-login.js')).testProvider() : null;
const owners = new WeakMap();
const auth = sessions(store, { test: provider?.verify }, (id) => {
  const profile = store.basic(id);
  for (const room of rooms.values()) {
    if (room.game.match) continue;
    const m = room.members.find((x) => owners.get(x) === id && !x.isSpectator);
    if (m) {
      m.name = profile.nickname;
      m.title = profile.worn;
      scope.run(room, () => sync(room));
    }
  }
});

const disconnectTimers = new WeakMap();
const rooms = new Map(),
  token = () => randomBytes(24).toString('hex');
const clean = (s, n = 12) =>
  typeof s === 'string'
    ? s
        .replace(/[<>\x00-\x1F]/g, '')
        .trim()
        .slice(0, n)
    : '';
const send = (ws, data) => {
  if (ws?.readyState === 1) ws.send(JSON.stringify(data));
};
const fail = (ws, text) => send(ws, { type: 'error', text });
const active = (r) => r.members.filter((m) => !m.isSpectator);
// Keep hidden cards out of the wire format and SQLite. Never serialize sockets,
// recovery credentials, private offers, or team chat with the public roster.
function project(g, id) {
  // Keep ongoing team ballots out of the public report and rival/spectator snapshots.
  const { votes, votedAt, ...state } = g;
  const team = g.players.find((p) => p.id === id && p.hp > 0)?.team;
  return {
    ...state,
    ...(votes?.[team] ? { votes: { [team]: votes[team] } } : {}),
    ...(votedAt?.[team] ? { votedAt: { [team]: votedAt[team] } } : {}),
    players: g.players.map((p) => {
      if (p.id === id && p.hp > 0) return p;
      const { earnedTitles, hand, ...visible } = p;
      if (p.id === id) visible.earnedTitles = earnedTitles;
      return { ...visible, handCount: hand.length, hand: [] };
    }),
  };
}
function sync(r) {
  if (r.stage && !r.game.match) {
    scheduleSelection(r, null);
    if (active(r).some((m) => m.ws)) {
      if (advanceSelection(r.stage, r.members)) return start(r, r.turnSeconds);
      const phase = r.stage;
      scheduleSelection(r, phase, () => {
        if (rooms.get(r.code) === r && r.stage === phase && !r.game.match) sync(r);
      });
    }
  }
  armClock(Date.now(), r.drafts);
  const { match: g, size, coop, capacity } = r.game;
  if (g?.winnerId && !active(r).some((x) => x.isHost && x.ws)) {
    const next = active(r).find((x) => x.ws);
    if (next) for (const member of r.members) member.isHost = member === next;
  }
  if (g) {
    const now = Date.now();
    // A later sync (reload, seat changes) must not extend a completed match.
    if (g.winnerId) r.endedAt ??= now;
    const snapshot = [
      g.game,
      r.endedAt ?? now,
      JSON.stringify({
        ...project(g),
        size,
        coop,
        code: r.code,
        startedAt: r.startedAt,
        endedAt: r.endedAt,
      }),
    ];
    if (g.winnerId && r.seats.size) store.settle(g, r.seats, size, snapshot, r.startedAt);
    else save.run(...snapshot);
  }
  const members = r.members.map(({ key, ws, ...publicInfo }) => ({ ...publicInfo, online: !!ws }));
  for (const m of r.members) {
    if (!m.ws) continue;
    const p = g?.players.find((x) => x.id === m.id);
    send(m.ws, {
      type: 'state',
      quick: r.quick,
      stage: r.stage && { ...r.stage, now: Date.now(), matched: !!r.matched },
      code: r.code,
      key: m.key,
      id: m.id,
      members,
      size,
      coop,
      capacity,
      match: g && project(g, m.id),
      draft: p && !g.winnerId ? r.drafts[p.id] ?? null : null,
    });
  }
}
on('bot', runBotStep);
on('change', () => sync(scope.getStore()));
function start(r, seconds, afterTutorial = false) {
  if (r.game.match) return;
  r.stage = null;
  scheduleSelection(r, null);
  const { size } = r.game;
  // Freeze the private account mapping at kickoff, including seats later taken over by AI.
  r.seats = new Map(
    active(r)
      .filter((m) => owners.has(m))
      .map((m) => [m.id, owners.get(m)]),
  );
  const humans = active(r).map(({ id, name, role, title, shift, deck }) => ({
    id,
    name,
    role,
    title,
    shift,
    deck,
  }));
  r.game.deck = humans[0].deck;
  const list = fillSeats(humans, r.game, r.total);
  const g = (r.game.match = buildMatchState(
    size || r.quick ? list : list.sort(() => Math.random() - 0.5),
  ));
  if (!r.quick && size && size !== 6 && Math.random() < 0.5)
    g.players = g.players.map((_, i, all) => all[i ^ 1]);
  if (size !== 6) g.players.forEach((p, i) => (p.mana = p.maxMana = i ? 0 : 1));
  if (!r.quick) {
    g.jobsLocked = true;
    g.openingPending = true;
    for (const p of g.players) {
      if (p.isBot || active(r).some((m) => m.id === p.id && m.ws)) continue;
      p.auto = true;
      const bonus = rollSingleAugment([]);
      p.augments.push(bonus);
      applyInstantAugBonus(p, bonus);
    }
  }
  if (r.matched) g.matched = true;
  if (
    !r.matched &&
    !r.quick &&
    process.env.HEX_FRIEND_TRIAL === '1' &&
    process.env.NODE_ENV !== 'production' &&
    !process.env.HEX_ORIGIN
  )
    g.friendSwap = true;
  // Single-use option on quick creation only. Rematches never inherit the pause.
  if (afterTutorial && r.quick && !r.matched && size === 1) g.afterTutorial = 'waiting';
  g.turnSeconds = turnLimit(r.matched ? 'matchmaking' : r.quick ? 'ai' : 'friends', seconds);
  r.startedAt = Date.now();
  r.endedAt = null;
  const first = g.players[0];
  broadcastLog('云端对局开始，轮到 ' + first.name + ' 出牌', 'turn');
  sync(r);
  if (first.isBot && !g.openingPending) runBotStep(first.id);
}
function bind(ws, r, m, msg, defer = false) {
  clearTimeout(disconnectTimers.get(m));
  const old = m.ws;
  m.chatKey = validPublicKey(msg.chatKey) ? msg.chatKey : null;
  ws.r = r;
  ws.m = m;
  m.ws = ws;
  old?.close(4001);
  if (!defer) scope.run(r, () => sync(r));
}
const queue = matchmaking({
  notify: send,
  eligible: (ws) => ws.readyState === 1 && !ws.r && auth.valid(ws.session),
  launch(tickets, size) {
    if (rooms.size >= 16) {
      for (const { ws } of tickets) send(ws, { type: 'unqueue', reason: 'full' });
      return;
    }
    // Shuffle seats on the server. In a six-seat game the first seat is the BOSS.
    for (let i = tickets.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [tickets[i], tickets[j]] = [tickets[j], tickets[i]];
    }
    let room;
    for (const { ws, msg } of tickets) {
      enter(
        ws,
        {
          ...msg,
          type: room ? 'join' : 'create',
          code: room?.code,
          quick: false,
          watch: false,
          coop: false,
          total: tickets.length,
          size,
        },
        true,
      );
      room = ws.r;
      ws.m.ready = false;
    }
    room.matched = true;
    room.stage = newSelection();
    scope.run(room, () => sync(room));
  },
});
function enter(ws, msg, matching = false) {
  const id = ws.session?.id;
  if ((msg.profileSession || undefined) !== ws.session?.tab) return send(ws, { type: 'expired' });
  if (!matching) {
    if (msg.type === 'cancelQueue') return queue.cancel(ws);
    if (queue.has(ws)) return;
    if (msg.type === 'queue') return queue.join(ws, msg);
  }
  let r = rooms.get(msg.code);
  if (msg.type === 'resume') {
    const m = r?.members.find((x) => x.key === msg.key);
    if (!m || !m.key || owners.get(m) !== id) return send(ws, { type: 'expired' });
    return bind(ws, r, m, msg);
  }
  const host = msg.type === 'create';
  if (host) {
    if (rooms.size >= 16) return fail(ws, '测试房间已满');
    let code;
    do {
      code = String(randomInt(1000, 10000));
    } while (rooms.has(code));
    const size = Number.isInteger(msg.size) && msg.size >= 0 && msg.size <= 6 ? msg.size : 3;
    const coop = size === 6 && msg.coop === true;
    r = {
      ...context(),
      createdAt: Date.now(),
      quick: msg.quick === true,
      stage: null,
      turnSeconds: turnLimit('friends', msg.turnSeconds),
      limit: chatLimit(),
      members: [],
      code,
      drafts: {},
      total: Number.isInteger(msg.total) ? Math.min(10, Math.max(2, msg.total)) : 2,
    };
    r.net.myId = 'server';
    Object.assign(r.game, {
      privateHands: true,
      size,
      coop,
      capacity: size === 6 ? (coop ? 5 : 6) : size * 2 || 10,
      deck: deckId,
    });
    rooms.set(code, r);
  } else if (msg.type !== 'join' || !r) return fail(ws, '房号不存在');
  const isSpectator =
    !host &&
    (!!msg.watch || !!r.game.match || !!r.stage || !!r.matched);
  if (r.members.length >= 24 || (!isSpectator && active(r).length >= r.game.capacity))
    return fail(ws, '席位已满');
  if (id && !isSpectator && active(r).some((m) => owners.get(m) === id)) return fail(ws, '席位已满');
  const profile = id ? store.basic(id) : null;
  const m = {
    id: token().slice(0, 16),
    key: token(),
    isHost: host,
    isSpectator,
    name: profile?.nickname || clean(msg.name) || '打工人',
    ready: false,
    title: profile ? profile.worn : validTitle(msg.title) ? msg.title : '',
    shift: shiftKeys.includes(msg.shift) ? msg.shift : 'free',
    deck: deckId,
    role: r.quick ? roleOf({ role: clean(msg.role) }).id : '',
  };
  if (id) owners.set(m, id);
  r.members.push(m);
  bind(ws, r, m, msg, matching);
  if (host && r.quick) startQuick(r, m, msg.afterTutorial === true);
}
function startQuick(r, m, afterTutorial = false) {
  m.ready = true;
  scope.run(r, () => start(r, undefined, afterTutorial));
}
function lobby(r, m, a) {
  if (m.isSpectator || r.stage?.startsAt) return;
  if (a.type === 'start') {
    if (!m.isHost || r.quick || r.matched || r.stage) return;
    r.stage = newSelection();
    return sync(r);
  }
  if (!r.stage && (a.type === 'REQ_JOB' || a.type === 'REQ_READY')) return;
  if (r.stage && Date.now() >= r.stage.until) return sync(r);
  if (a.type === 'REQ_LIMIT' && m.isHost && !r.matched) {
    r.turnSeconds = turnLimit('friends', a.turnSeconds);
    return sync(r);
  }
  if (owners.has(m) && (a.type === 'REQ_NICK' || (a.type === 'REQ_SELECT' && a.field === 'title')))
    return;
  if (a.type === 'REQ_NICK') m.name = clean(a.name) || m.name;
  else if (a.type === 'REQ_READY') m.ready = a.ready === true;
  else if (a.type === 'REQ_JOB') {
    if (!chooseJob(m, a.role)) return;
  } else if (a.type === 'REQ_SELECT') {
    const { field, value } = a;
    if (
      typeof value !== 'string' ||
      !(
        (field === 'title' && (value === '' || validTitle(value))) ||
        (field === 'shift' && (value === 'free' || shiftKeys.includes(value)))
      )
    )
      return;
    if (m[field] !== value) {
      m[field] = value;
      if (field !== 'title') m.ready = false;
    }
  } else return;
  sync(r);
}
function act(ws, a) {
  const { r, m } = ws,
    g = r.game.match;
  if (m.ws !== ws || rooms.get(r.code) !== r) return;
  if (a.type === 'LEAVE') {
    disconnect(ws, true);
    ws.close();
    return;
  }
  if (['REQ_CHAT', 'REQ_TEAM_CHAT'].includes(a.type)) return relay(r, m, a, send);
  if (!g) return lobby(r, m, a);
  if (m.isSpectator || a.game !== g.game) return;
  if (a.type === 'rematch' && !r.matched && m.isHost && g.winnerId) {
    r.game.match = null;
    r.drafts = {};
    r.members = r.members.filter((x) => x.ws);
    for (const x of r.members)
      if (owners.has(x)) {
        const profile = store.basic(owners.get(x));
        x.title = profile.worn;
        x.name = profile.nickname;
      }
    if (r.quick) return startQuick(r, m);
    r.stage = null;
    for (const x of r.members) {
      x.ready = false;
      x.role = '';
    }
    return sync(r);
  }
  if (a.type === 'speed' && m.isHost && setBattleSpeed(a.value)) return sync(r);
  const p = g.players.find((x) => x.id === m.id);
  if (!p || p.hp <= 0 || g.winnerId || a.gen !== p.generation) return;
  if (a.type === 'REQ_SURRENDER') return surrender(m.id, a);
  if (p === g.players[g.activeIdx] && expireTurn()) return;
  const d = r.drafts[p.id];
  const reject = (reason) => fail(ws, reason);
  if (['reroll', 'REQ_REROLL', 'REQ_AUG', 'REQ_DRAFT_ROLE'].includes(a.type)) {
    if (a.type === 'REQ_DRAFT_ROLE' && !r.quick) return;
    if (g.jobsLocked && a.role !== undefined) return;
    if (resolveOffer(p, d, a, reject)) sync(r);
    return;
  }
  if (a.type === 'REQ_DESK' && a.action === 'swap' && g.friendSwap)
    return deskAction({ ...a, playerId: p.id }, Date.now(), reject);
  if (a.type === 'REQ_DESK' && (a.action === 'auto' || isGift(a.action)))
    return deskAction({ ...a, playerId: p.id });
  if (g.openingPending || d || p.auto || p !== g.players[g.activeIdx] || a.turn !== g.roundNum) return;
  if (a.type === 'REQ_DESK') deskAction({ ...a, playerId: p.id }, Date.now(), reject);
  if (a.type === 'REQ_PLAY' && g.players.some((x) => x.id === a.targetId && x.hp > 0 && enemy(p, x)))
    executeCardPlay(p.id, a.cardUid, a.targetId, a.healId);
  if (a.type === 'REQ_END') executeEndTurn(p.id);
  if (a.type === 'REQ_FORGE') executeForgeCard(p.id, a.uid, false, a.promote === true);
}
function disconnect(ws, leaving = false) {
  const { m, r } = ws;
  if (!m || m.ws !== ws) return;
  m.ws = null;
  if (!r.members.some((x) => x.ws)) r.empty = Date.now();
  if (leaving) m.key = null;
  function expire() {
    if (m.ws || rooms.get(r.code) !== r || !r.members.includes(m)) return;
    const g = r.game.match;
    if (!g || m.isSpectator || leaving || g.winnerId) {
      const next = active(r).find((x) => x.ws);
      if (m.isHost && next) {
        m.isHost = false;
        next.isHost = true;
      }
      if (!g || m.isSpectator || leaving || next) r.members = r.members.filter((x) => x !== m);
      if (!active(r).length) {
        scheduleSelection(r, null);
        rooms.delete(r.code);
        clearTimeout(r.net.pending?.timer);
        clearTimeout(r.net.alarm);
        r.game.match = null;
        for (const x of r.members) send(x.ws, { type: 'expired' });
        return;
      }
    }
    const p = g?.players.find((x) => x.id === m.id);
    if (leaving && p && !g.winnerId) p.left = true;
    if (p && p.hp > 0 && !p.auto && !g.winnerId)
      return deskAction({ playerId: m.id, action: 'auto', gen: p.generation, game: g.game });
    sync(r);
  }
  scope.run(r, () => {
    if (leaving) return expire();
    sync(r);
    disconnectTimers.set(m, setTimeout(expire, 5000).unref());
  });
}
// In-process projection for the optional operator listener. Never expose the Map or a socket.
export function liveRooms() {
  if (!server.listening) throw Error('Game unavailable');
  return Array.from(rooms.values(), (r) => {
    const { match, size, coop, capacity } = r.game;
    const online = r.members.filter((m) => m.ws?.readyState === 1);
    const watching = online.filter((m) => m.isSpectator).length;
    return {
      code: r.code,
      size,
      coop,
      capacity,
      createdAt: r.createdAt,
      phase: !match ? 'waiting' : match.winnerId ? 'finished' : 'playing',
      joined: online.length - watching,
      watching,
      matchId: match?.game ?? null,
      version: null,
      channel: null,
    };
  });
}
const local = (h) => /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(h);
// No forwarded-host guessing. An HTTPS reverse proxy must pass the configured Host.
const external = process.env.HEX_ORIGIN ? new URL(process.env.HEX_ORIGIN) : null;
if (external && external.protocol !== 'https:') throw new Error('HEX_ORIGIN requires HTTPS');
const allowedHost = (h) => local(h) || (!!external && h === external.host);
const server = http.createServer(async (req, res) => {
  if (!allowedHost(req.headers.host)) return res.writeHead(403).end();
  const path = req.url.split('?')[0];
  if (path.startsWith('/api/'))
    return auth.api(req, res).catch((err) => {
      console.error(err.message);
      res.writeHead(500).end();
    });
  if (path === '/health') {
    res.setHeader('Content-Type', 'application/json');
    try {
      db.prepare('SELECT 1 FROM matches LIMIT 1').get();
      return res.end(JSON.stringify({ ok: true, version: 'cloud-1' }));
    } catch {
      return res.writeHead(503).end(JSON.stringify({ ok: false }));
    }
  }
  const file = path === '/' ? '/index.html' : path;
  if (file !== '/index.html' && !/^\/assets\/[\w.-]+\.(css|js|webp|png|svg)$/.test(file))
    return res.writeHead(404).end();
  try {
    let body = await readFile(
      new URL((preview ? '../dist-profile-test' : '../dist') + file, import.meta.url),
    );
    if (file === '/index.html') {
      body = body
        .toString()
        .replace(/<script [^>]*peerjs[^>]*><\/script>/, '')
        .replace('<head>', '<head><meta name="hex-cloud" content="/ws">');
      const session = auth.lookup(req);
      if (preview) body = body.replace('<head>', '<head><meta name="hex-preview">');
      if (session) {
        const initial = encodeURIComponent(
          JSON.stringify({ tab: session.tab, ...store.read(session.id) }),
        );
        body = body.replace('<head>', '<head><meta name="hex-profile" content="' + initial + '">');
      }
      res.setHeader('Cache-Control', 'no-store');
    }
    res
      .writeHead(200, {
        'Content-Type':
          {
            webp: 'image/webp',
            png: 'image/png',
            svg: 'image/svg+xml',
            css: 'text/css',
            js: 'text/javascript',
            html: 'text/html',
          }[file.split('.').pop()] + '; charset=utf-8',
      })
      .end(body);
  } catch {
    res.writeHead(404).end();
  }
});
const wss = new WebSocketServer({
  server,
  path: '/ws',
  maxPayload: 8192,
  verifyClient: ({ origin, req }) =>
    (local(req.headers.host) && origin === 'http://' + req.headers.host) ||
    (!!external && req.headers.host === external.host && origin === external.origin),
});
wss.on('connection', (ws, req) => {
  ws.session = auth.lookup(req);
  ws.session?.sockets.add(ws);
  ws.on('close', () => ws.session?.sockets.delete(ws));
  ws.alive = true;
  ws.on('pong', () => (ws.alive = true));
  ws.on('error', () => ws.terminate());
  ws.on('close', () => {
    queue.cancel(ws, null);
    disconnect(ws);
  });
  let t = 0,
    n = 0;
  ws.on('message', (buf) => {
    if (!auth.valid(ws.session)) return ws.close(4003);
    if (Date.now() - t > 1000) {
      t = Date.now();
      n = 0;
    }
    if (++n > 32) return ws.close();
    try {
      const a = JSON.parse(buf);
      if (!ws.r) enter(ws, a);
      else scope.run(ws.r, () => act(ws, a));
    } catch (e) {
      console.error(e.message);
      fail(ws, '操作失败');
    }
  });
});
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) ws.terminate();
    else {
      ws.alive = false;
      ws.ping();
    }
  }
  for (const r of rooms.values())
    if (!r.members.some((x) => x.ws) && Date.now() - r.empty > 600000) {
      clearTimeout(r.net.alarm);
      r.game.match = null;
      rooms.delete(r.code);
    }
}, 15000).unref();
export function gamePort() {
  return server.address()?.port;
}
server.listen(Number(process.env.HEX_PORT || 3000), '127.0.0.1', () => {
  console.log('READY', gamePort());
  provider?.print(gamePort());
});
