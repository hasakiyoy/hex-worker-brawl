import { chromium, firefox, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { mkdtempSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const dir = mkdtempSync(join(tmpdir(), 'ops-'));
const browsers = [],
  errors = [];
let server, url, gate, key, ops;
async function boot() {
  server = spawn(
    process.execPath,
    [process.env.OPS_TEST_ENTRY || fileURLToPath(new URL('./preview.js', import.meta.url))],
    {
      cwd: dir,
      env: { ...process.env, HEX_PORT: '0' },
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  );
  url = gate = key = null;
  for await (const line of createInterface({ input: server.stdout })) {
    const [tag, v] = line.split(' ');
    if (tag === 'KEY') key = v;
    if (tag === 'READY') url = 'http://127.0.0.1:' + v + '/';
    if (tag === 'ADMIN') gate = v;
    if (url && key && gate) break;
  }
  assert(url && gate && key);
  ops = new URL(gate).origin + '/admin/';
}
async function stop() {
  if (server?.kill()) await once(server, 'exit');
}
async function signIn(admin) {
  await admin.goto(gate);
  await admin.fill('[name=key]', key);
  await admin.click('form button');
  await expect(admin.locator('h1')).toHaveText('实时房间');
  await expect(admin.locator('#root')).toContainText('暂无房间');
}
async function denied(client, secret) {
  for (const path of ['', 'admin.js', 'admin.css', 'api/rooms', 'api/matches', 'api/match?id=123']) {
    const r = await client.get(ops + path, {
      headers: secret
        ? { Cookie: 'player=' + secret, 'X-Role': 'admin', Authorization: 'Bearer ' + secret }
        : {},
    });
    assert.equal(r.status(), 401);
  }
}
async function get(admin, path) {
  const res = await admin.request.get(ops + 'api/' + path);
  assert.equal(res.status(), 200);
  const text = await res.text();
  assert.doesNotMatch(
    text,
    /"(key|owner|hand|handCount|reports|chat|chatKey|snapshot|draft|uid|token|winnerId|generation)"\s*:/,
  );
  return JSON.parse(text);
}
try {
  await boot();
  browsers.push(
    await chromium.launch(
      process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
    ),
  );
  browsers.push(await firefox.launch());
  const admin = await browsers[0].newPage({ viewport: { width: 1440, height: 900 } });
  admin.on('pageerror', (e) => errors.push(e.message));
  await denied(admin.request);
  assert.equal(
    (
      await admin.request.post(gate, {
        form: { key: '1'.repeat(64) },
        headers: { origin: new URL(gate).origin },
      })
    ).status(),
    401,
  );
  await signIn(admin);
  assert.equal(
    (
      await admin.request.post(ops + 'api/rooms', { headers: { origin: new URL(gate).origin } })
    ).status(),
    405,
  );
  for (const path of ['matches.sqlite', '.ops-preview/test.sqlite', 'admin/', 'admin/api/rooms'])
    assert.equal((await admin.request.get(url + path)).status(), 404);
  assert.equal((await admin.request.get(ops + 'test.sqlite')).status(), 404);
  console.log('PASS login gate, unauthenticated requests, no writes, no raw DB, empty rooms');
  const until = (fn, timeout = 9000) =>
    expect.poll(fn, { timeout, intervals: [80, 100, 200] }).toBeTruthy();
  const make = async (i, phone, name) => {
    const p = await browsers[i].newPage({
      locale: 'zh-CN',
      viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 850 },
      hasTouch: phone,
    });
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('websocket', (ws) =>
      ws.on('framereceived', ({ payload }) => {
        const m = JSON.parse(payload);
        if (m.type === 'state') p.state = m;
      }),
    );
    await p.goto(url);
    await p.fill('#nickInput', name);
    return p;
  };
  const g = (p) => p.state.match,
    me = (p) => g(p).players.find((t) => t.id === p.state.id);
  const x = await make(0, true, '夜班甲'),
    y = await make(1, false, '夜班乙');
  await x.click('[data-size="1"]');
  await x.click('[data-shift=fire]');
  await x.click('#btnCreateRoom');
  await until(() => x.state?.code);
  const code = x.state.code;
  const row = admin.locator('tbody tr').filter({ hasText: code });
  await expect(row).toContainText('1 / 2');
  await expect(row).toContainText('等待中');
  const [first] = await get(admin, 'rooms');
  assert.ok(first.createdAt && first.joined === 1 && first.version === null && first.channel === null);
  await y.selectOption('#language', 'en');
  await y.click('[data-mode=join]');
  await y.fill('#joinCodeInput', code);
  await y.click('#btnJoinRoom');
  await until(() => y.state?.id);
  await expect(row).toContainText('2 / 2');
  await denied(y.request);
  await denied(y.request, y.state.key);
  assert.deepEqual(await (await y.request.get(url + 'health')).json(), { ok: true, version: 'cloud-1' });
  console.log('PASS live one to two, joined player with actual seat key denied');
  for (const p of [x, y]) await p.click('#ready');
  await x.click('#btnHostStartGame');
  await expect(row).toContainText('对局中');
  const match = g(x).game;
  const detail = 'match?id=' + encodeURIComponent(match);
  const ongoing = await get(admin, detail);
  assert.ok(ongoing.started >= first.createdAt && ongoing.ended === null && ongoing.duration === null);
  assert.equal(ongoing.result, '未结算');
  const spectator = await make(0, false, '观众');
  await spectator.click('[data-mode=join]');
  await spectator.fill('#joinCodeInput', code);
  await spectator.click('#btnSpecRoom');
  await expect(row.locator('[data-label="观战"]')).toHaveText('1');
  await expect(row.locator('[data-label="已加入"]')).toHaveText('2 / 2');
  await spectator.close();
  await admin.context().setOffline(true);
  await expect(admin.locator('#root')).toContainText('服务暂不可用', { timeout: 9000 });
  await admin.context().setOffline(false);
  await expect(row).toContainText('对局中', { timeout: 9000 });
  console.log('PASS spectator count, offline admin display and automatic recovery');
  for (const p of [x, y]) await p.click('[data-pick="0"]');
  await x.selectOption('#moPace', '3');
  await x.click('#moMore');
  await x.click('#moMenu [data-action=autoPlay]');
  await until(() => me(x).auto);
  // One player uses auto, the other explicitly passes. No injected damage or fake clocks.
  console.log('1v1 running', code);
  for (let turn = 0; turn < 60 && !g(y).winnerId; turn++) {
    await until(() => g(y).winnerId || g(y).players[g(y).activeIdx].id === y.state.id, 20000);
    if (g(y).winnerId) break;
    if (y.state.draft) await y.click('[data-pick="0"]');
    const round = g(y).roundNum;
    await y.click('#btnEndTurn');
    await until(
      () => g(y).winnerId || g(y).roundNum !== round || g(y).players[g(y).activeIdx].id !== y.state.id,
    );
  }
  await until(() => g(x).winnerId && g(y).winnerId);
  await expect(x.locator('#endTitle')).toBeVisible();
  const localized = { '蓝队获胜！': 'Blue wins!', '红队获胜！': 'Red wins!', 本局平局: 'Draw' };
  const expected = localized[await x.innerText('#endTitle')];
  assert(expected);
  await expect(y.locator('#endTitle')).toHaveText(expected);
  console.log('PASS localized verdicts', await x.innerText('#endTitle'), await y.innerText('#endTitle'));
  assert.equal(g(x).winnerId, g(y).winnerId);
  for (const p of [x, y]) {
    assert.equal(g(p).game, match);
    await expect(p.locator('#endModal')).not.toContainText(match);
    await expect(p.locator('#endModal')).not.toContainText(/对局 ID|Match ID/);
  }
  await expect(row).toContainText('已结算');
  const final = await get(admin, detail);
  assert.equal(final.id, match);
  assert.equal(final.result, (await x.innerText('#endTitle')).replace('！', ''));
  assert.ok(
    final.ended > final.started &&
      final.started === ongoing.started &&
      final.duration === final.ended - final.started,
  );
  assert.equal(final.seats.length, 2);
  assert.ok(final.plays.length > 0);
  await x.reload();
  await expect(x.locator('#endTitle')).toBeVisible();
  await expect(x.locator('#endModal')).not.toContainText(match);
  assert.deepEqual(await get(admin, detail), final);
  await admin.click('[data-page="1"]');
  await admin.getByText(match, { exact: true }).click();
  await expect(admin.locator('.receipt')).toHaveText(match);
  await admin.setViewportSize({ width: 390, height: 844 });
  assert(await admin.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await admin.reload();
  await expect(admin.locator('.receipt')).toHaveText(match);
  await expect(admin.locator('.meta')).toContainText(final.result);
  assert.equal((await get(admin, 'matches')).rows.length, 1);
  console.log(
    'PASS receipt and timestamps across both clients, list, detail and reload',
    match,
    final.result,
    final.duration,
  );
  await admin.click('.exit button');
  await expect(admin.locator('input[name=key]')).toBeVisible();
  await denied(admin.request);
  await Promise.all([x.close(), y.close()]);
  await stop();
  await boot();
  await signIn(admin);
  await admin.click('[data-page="1"]');
  await admin.fill('.search input', match);
  await admin.click('.search button');
  await expect(admin.locator('.receipt')).toHaveText(match);
  assert.deepEqual(await get(admin, detail), final);
  assert.deepEqual(errors, []);
  console.log('PASS logout, real restart, exact ID lookup, no duplicate');
} finally {
  await Promise.all(browsers.map((b) => b.close()));
  await stop();
  rmSync(dir, { recursive: true, force: true });
}
