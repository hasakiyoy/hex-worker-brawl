import { verifiedLogin } from './providers.js';
import { avatarLength } from '../src/data/avatars.js';
import { randomBytes } from 'node:crypto';
const token = () => randomBytes(32).toString('hex');
const lifetime = 8 * 3600;
const cookie = (value) =>
  'hex_profile=' + value + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + (value ? lifetime : 0);

export function sessions(store, providers, onChange) {
  const verify = verifiedLogin(providers);
  const active = new Map();
  function lookup(req) {
    const key = req.headers.cookie?.match(/(?:^|;\s*)hex_profile=([a-f0-9]{64})(?:;|$)/)?.[1];
    const s = active.get(key);
    if (s && s.expires > Date.now()) return s;
  }
  function revoke(s) {
    active.delete(s.key);
    for (const ws of s.sockets) ws.close(4003);
  }
  setInterval(() => {
    for (const s of active.values()) if (s.expires <= Date.now()) revoke(s);
  }, 30000).unref();
  async function api(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json');
    const reply = (code, data) => res.writeHead(code).end(JSON.stringify(data));
    const login = req.url === '/api/test-login' && providers.test && req.method === 'POST';
    const history = req.method === 'GET' && /^\/api\/me\/matches\?before=(\d{1,15})$/.exec(req.url);
    const me = req.url === '/api/me';
    const logout = req.url === '/api/logout' && req.method === 'POST';
    if (!login && !me && !logout && !history) return reply(404, null);
    if (
      req.method !== 'GET' &&
      (req.headers.origin !== 'http://' + req.headers.host ||
        req.headers['content-type'] !== 'application/json')
    )
      return reply(403, null);
    let body = {};
    if (req.method !== 'GET') {
      try {
        const limit = me && req.method === 'PATCH' ? avatarLength + 128 : 1024;
        let raw = '';
        req.setEncoding('utf8');
        for await (const chunk of req) {
          raw += chunk;
          if (raw.length > limit) return reply(413, null);
        }
        body = JSON.parse(raw);
      } catch {
        return reply(400, null);
      }
    }
    const s = lookup(req);
    if (login) {
      if (s) return reply(409, null);
      const identity = await verify('test', body?.ticket);
      if (!identity) return reply(401, null);
      const id = store.forVerifiedIdentity(identity.provider, identity.subject, identity.name);
      const key = token();
      active.set(key, {
        id,
        key,
        tab: token(),
        expires: Date.now() + lifetime * 1000,
        sockets: new Set(),
      });
      res.setHeader('Set-Cookie', cookie(key));
      return reply(200, true);
    }
    // Per-login nonce also prevents a stale tab from changing another login's profile.
    if (!s || req.headers['x-profile-session'] !== s.tab) return reply(401, null);
    if (history) return reply(200, store.history(s.id, Number(history[1])));
    if (logout) {
      revoke(s);
      res.setHeader('Set-Cookie', cookie(''));
      return reply(200, true);
    }
    if (req.method === 'PATCH') {
      if (!store.update(s.id, body)) return reply(403, null);
      onChange(s.id);
    } else if (req.method !== 'GET') return reply(405, null);
    return reply(200, store.read(s.id));
  }
  return { lookup, api, valid: (s) => !s || (active.has(s.key) && s.expires > Date.now()) };
}
