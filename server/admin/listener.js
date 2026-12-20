import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { reports, mode } from './data.js';

// Deliberately separate origin from the game, no Vite/public assets and no proxy trust.
export function listenAdmin({ file, liveRooms, key, port = 0 }) {
  if (!/^[0-9a-f]{64}$/.test(key)) throw Error('Missing operator key');
  const files = new Map(
    [
      ['/admin/', 'html', 'admin.html'],
      ['/admin/admin.css', 'css', 'admin.css'],
      ['/admin/admin.js', 'javascript', 'admin.js'],
    ].map(([path, type, filename]) => [path, [type, readFileSync(new URL(filename, import.meta.url))]]),
  );
  const gate = readFileSync(new URL('./login.html', import.meta.url));
  const gateStyle = readFileSync(new URL('./login.css', import.meta.url));
  const sessions = new Map();
  const db = new DatabaseSync(file, { readOnly: true });
  const history = reports(db);
  const lifetime = 3600;
  const server = createServer(async (req, res) => {
    const host = '127.0.0.1:' + server.address().port;
    const origin = 'http://' + host;
    const name = 'ops_' + server.address().port;
    const cookie = (v) =>
      name + '=' + v + '; HttpOnly; Path=/admin; SameSite=Strict; Max-Age=' + (v ? lifetime : 0);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
    );
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    const send = (status, body, type = 'plain') =>
      res
        .writeHead(status, {
          'Content-Type': (type === 'json' ? 'application/json' : 'text/' + type) + '; charset=utf-8',
        })
        .end(body);
    const json = (data) => send(200, JSON.stringify(data), 'json');
    const redirect = (path) => res.writeHead(303, { Location: path }).end();
    try {
      if (
        req.headers.host !== host ||
        (req.headers.origin && req.headers.origin !== origin) ||
        (req.headers['sec-fetch-site'] &&
          !['same-origin', 'none'].includes(req.headers['sec-fetch-site']))
      )
        return send(403, '拒绝跨站访问');
      const post = req.method === 'POST';
      if (post && req.headers.origin !== origin) return send(403, '请求来源无效');
      if (req.method === 'GET' && req.url === '/admin/login.css') return send(200, gateStyle, 'css');
      if (req.url === '/admin/login') {
        if (req.method === 'GET') return send(200, gate, 'html');
        if (!post || req.headers['content-type'] !== 'application/x-www-form-urlencoded')
          return send(405, '不支持此操作');
        let body = '';
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 256) return send(413, '请求过长');
        }
        const input = new URLSearchParams(body).get('key');
        if (!/^[a-f0-9]{64}$/.test(input) || !timingSafeEqual(Buffer.from(input), Buffer.from(key)))
          return send(401, '管理员凭证无效，请返回登录页重试。');
        const token = randomBytes(32).toString('hex');
        sessions.set(token, Date.now() + lifetime * 1000);
        res.setHeader('Set-Cookie', cookie(token));
        return redirect('/admin/');
      }
      const token = req.headers.cookie
        ?.split(/;\s*/)
        .find((s) => s.startsWith(name + '='))
        ?.slice(name.length + 1);
      if (!(sessions.get(token) > Date.now())) return send(401, '需要管理员登录');
      if (req.url === '/admin/logout' && post) {
        sessions.delete(token);
        res.setHeader('Set-Cookie', cookie(''));
        return redirect('/admin/login');
      }
      if (req.method !== 'GET') return send(405, '后台仅支持查询');
      const asset = files.get(req.url);
      if (asset) return send(200, asset[1], asset[0]);
      if (req.url === '/admin') return redirect('/admin/');
      if (req.url === '/admin/api/rooms') {
        return json(liveRooms().map(({ size, coop, ...r }) => ({ ...r, mode: mode(size, coop) })));
      }
      const url = new URL(req.url, origin);
      if (url.pathname === '/admin/api/matches') {
        const page = url.searchParams.get('page') ?? '0';
        if (!/^\d{1,6}$/.test(page)) return send(400, '页码无效');
        return json(history.page(Number(page)));
      }
      if (url.pathname === '/admin/api/match') {
        const id = url.searchParams.get('id');
        if (!id || id.length > 160) return send(400, '对局 ID 无效');
        const detail = history.detail(id);
        return detail ? json(detail) : send(404, '没有找到该对局');
      }
      return send(404, '未找到');
    } catch {
      if (!res.headersSent) send(503, '服务暂不可用');
    }
  });
  const cleanup = setInterval(() => {
    for (const [id, expiry] of sessions) if (expiry <= Date.now()) sessions.delete(id);
  }, 60000).unref();
  server.on('close', () => {
    db.close();
    clearInterval(cleanup);
    sessions.clear();
  });
  return server.listen(port, '127.0.0.1', () => {
    console.log('ADMIN http://127.0.0.1:' + server.address().port + '/admin/login');
  });
}
