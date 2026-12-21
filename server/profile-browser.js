import { roles } from '../src/data/roles.js';
import { chromium, firefox, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { DatabaseSync } from './storage.js';
const dir = mkdtempSync(join(tmpdir(), 'profile-browser-')),
  file = join(dir, 'test.sqlite');
const browsers = [],
  errors = [];
let server, url, links, db;
async function boot() {
  server = spawn(process.execPath, ['server/profile-preview.js'], {
    env: { ...process.env, HEX_PORT: '0', HEX_PREVIEW_DB: file },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  links = {};
  for await (const line of createInterface({ input: server.stdout })) {
    const [tag, slot, link] = line.split(' ');
    if (tag === 'READY') url = 'http://127.0.0.1:' + slot;
    if (tag === 'TEST') links[slot] = link;
    if (links.A && links.B) break;
  }
  assert.ok(links.B);
}
async function stop() {
  if (server?.kill()) await once(server, 'exit');
}
const until = (fn) => expect.poll(fn, { timeout: 18000, intervals: [80, 120, 200] }).toBeTruthy();
async function open(page) {
  await page.click('#profileOpen');
  await expect(page.locator('#profileDetails')).toBeVisible();
  await expect(page.locator('#profileDetails')).not.toHaveAttribute('inert', '');
}
async function login(page, slot) {
  await page.goto('about:blank');
  page.tab = null;
  await page.goto(links[slot], { waitUntil: 'commit' });
  await expect(page.locator('#nickInput[readonly]')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('#shuffleNick')).toBeHidden();
  await open(page);
  return page.textContent('#profileId');
}
async function logout(page) {
  await page.click('#profileExit');
  await expect(page.locator('#nickInput:not([readonly])')).toBeVisible();
}
async function client(browser, mobile) {
  const p = await browser.newPage({
    locale: mobile ? 'zh-CN' : 'en-US',
    viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 860 },
    hasTouch: mobile,
  });
  p.setDefaultTimeout(9000);
  p.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e);
  });
  p.on('request', (r) => {
    if (r.url().endsWith('/api/me')) p.tab ??= r.headers()['x-profile-session'];
  });
  p.on('websocket', (socket) =>
    socket.on('framereceived', ({ payload }) => {
      const m = JSON.parse(payload);
      if (m.type === 'state') {
        p.state = m;
        if (p.secretId && payload.includes(p.secretId)) errors.push('account ID leak');
      }
    }),
  );
  return p;
}
const api = (p, method = 'GET', body = undefined, path = '/api/me', session = p.tab) =>
  p.evaluate(
    async ({ path, method, body, session }) => {
      const r = await fetch(path, {
        method,
        headers: { 'Content-Type': 'application/json', 'X-Profile-Session': session },
        body: JSON.stringify(body),
      });
      return { status: r.status, data: await r.json() };
    },
    { method, body, path, session },
  );
try {
  await boot();
  browsers.push(
    await chromium.launch(
      process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
    ),
  );
  browsers.push(await firefox.launch());
  const a = await client(browsers[0], true),
    b = await client(browsers[1], false);
  await a.goto(url);
  await a.evaluate(() => {
    localStorage.setItem('hex.titles.v1.ppt', '1');
    localStorage.setItem('hex.titles.v1.wear', 'ppt');
  });
  const id = await login(a, 'A'),
    other = await login(b, 'B');
  assert.ok(id && other && id !== other);
  await expect(a.locator('#careerGames')).toHaveText('0');
  await expect(a.locator('#careerRate')).toHaveText('—');
  await expect(a.locator('#roleRows tr')).toHaveCount(roles.length);
  await a.click('#avatarEdit');
  await a.click('[data-avatar=c_storm]');
  await expect(a.locator('[data-avatar=c_storm]')).toHaveAttribute('aria-pressed', 'true');
  assert.equal((await api(a)).data.avatar, 'c_storm');
  const photo = await a.locator('#profileAvatar').screenshot();
  await a.setInputFiles('#avatarFile', { name: 'test.png', mimeType: 'image/png', buffer: photo });
  await expect(a.locator('#profileAvatar canvas')).toBeVisible();
  const avatar = (await api(a)).data.avatar;
  assert.equal(avatar.length, 96 * 96 * 4);
  assert.equal((await api(b)).data.avatar, 'p_rain');
  assert.equal((await api(b, 'GET', undefined, '/api/me/matches?before=100', a.tab)).status, 401);
  assert.equal((await api(b, 'PATCH', { avatar: 'https://example.invalid/icon.png' })).status, 403);
  console.log('PASS empty stats, portrait, photo upload, private history and avatar');
  a.secretId = other;
  b.secretId = id;
  await expect(b.locator('#profileHeading')).toHaveText('My Profile');
  assert.deepEqual((await api(a)).data.titles, []);
  assert.equal((await api(b, 'GET', undefined, '/api/me?playerId=' + id)).status, 404);
  assert.equal((await api(b, 'GET', undefined, '/api/me', a.tab)).status, 401);
  for (const body of [
    { playerId: id, nickname: 'X' },
    { worn: 'ppt' },
    { earned: ['fire'] },
    { outcome: 'win' },
  ])
    assert.equal((await api(b, 'PATCH', body)).status, 403);
  assert.equal((await api(b, 'POST', { playerId: id }, '/api/test-login')).status, 409);
  assert.equal((await api(a)).data.nickname, 'Player A');
  console.log('PASS distinct accounts, foreign read/write, invented title and verdict rejected');
  for (const p of [a, b]) await p.click('#profileClose');
  await a.click('[data-size="1"]');
  await a.click('[data-shift=fire]');
  await a.click('#btnCreateRoom');
  await until(() => a.state?.code);
  const { code, key, id: seat } = a.state;
  assert.equal(a.state.members[0].title, '');
  const stolen = await b.evaluate(
    ({ code, key, profileSession }) =>
      new Promise((resolve) => {
        const ws = new WebSocket('ws://' + location.host + '/ws');
        ws.onopen = () => ws.send(JSON.stringify({ type: 'resume', code, key, profileSession }));
        ws.onmessage = (e) => {
          resolve(JSON.parse(e.data).type);
          ws.close();
        };
      }),
    { code, key, profileSession: b.tab },
  );
  assert.equal(stolen, 'expired');
  await b.click('[data-mode=join]');
  await b.fill('#joinCodeInput', code);
  await b.click('#btnJoinRoom');
  await until(() => b.state?.id);
  await a.click('#startSelection');
  for (const p of [a, b]) {
    await expect(p.locator('#profileOpen')).toBeHidden();
    await expect(p.locator('#nickInput[readonly]')).toBeVisible();
    await p.click(p===a?'[data-room-role=c_storm]':'[data-room-role=p_rain]');
    await p.click('#ready');
  }
  for (const p of [a, b]) await p.click('[data-pick="0"]');
  const match = () => a.state.match;
  const aTurn = () => match().players[match().activeIdx].id === seat;
  await a.selectOption('#moPace', '3');
  if (!aTurn()) await b.click('#btnEndTurn');
  await until(aTurn);
  await a.locator('.moCard.playable', { hasText: '接下急单' }).first().click();
  await a.click('#moPlay');
  await until(() => match().lastCard?.id === 'day_in');
  await a.locator('.moCard.playable', { hasText: '集中救火' }).first().click();
  await a.locator('.moDesk.legal').first().click();
  await a.click('#moPlay');
  await until(() => match().lastCard?.id === 'day_fire');
  assert.deepEqual((await api(a)).data.titles, []);
  assert.equal((await api(a)).data.recent.length, 0);
  const online = () => b.state.members.find((x) => x.id === seat)?.online;
  await a.context().setOffline(true);
  await until(() => !online());
  await a.context().setOffline(false);
  await until(online);
  assert.equal(a.state.id, seat);
  console.log(
    'PASS earned fire manually, no early award, foreign resume denied, original seat recovered',
  );
  await a.click('#moMore');
  await a.click('#moMenu [data-action=autoPlay]');
  await until(() => match().players.find((p) => p.id === seat).auto);
  for (let i = 0; i < 60 && !b.state.match.winnerId; i++) {
    const turn = () => b.state.match.players[b.state.match.activeIdx].id === b.state.id;
    await until(() => b.state.match.winnerId || turn());
    if (b.state.match.winnerId) break;
    if (b.state.draft) await b.click('[data-pick="0"]');
    const round = b.state.match.roundNum;
    await b.click('#btnEndTurn');
    await until(() => b.state.match.winnerId || !turn() || round !== b.state.match.roundNum);
  }
  await until(() => match().winnerId && match().winnerId === b.state.match.winnerId);
  const winner = match().winnerId;
  await a.reload();
  await expect(a.locator('#endTitle')).toBeVisible();
  assert.equal(a.state.id, seat);
  db = new DatabaseSync(file);
  assert.equal(db.prepare('SELECT count(*) AS n FROM player_results').get().n, 2);
  const snapshot = JSON.parse(
    db.prepare('SELECT snapshot FROM matches WHERE id=?').get(match().game).snapshot,
  );
  const elapsed = snapshot.endedAt - snapshot.startedAt;
  assert.ok(elapsed > 0);
  assert.ok(!JSON.stringify(snapshot).includes(avatar));
  for (const p of [a, b]) {
    const profile = (await api(p)).data;
    assert.equal(profile.recent.length, 1);
    assert.equal(profile.recent[0].matchId, match().game);
    assert.equal(profile.recent[0].durationMs, elapsed);
    assert.equal(profile.stats.length, 1);
    assert.equal(profile.stats[0].games, 1);
    assert.equal(profile.stats[0].wins, Number(winner === p.state.id));
    assert.equal(profile.stats[0].durationMs, elapsed);
    assert.equal(profile.stats[0].role, p === a ? 'c_storm' : 'p_rain');
    assert.equal(
      profile.recent[0].outcome,
      winner === 'draw' ? 'draw' : winner === p.state.id ? 'win' : 'loss',
    );
    assert.deepEqual(profile.titles, p === a ? ['fire'] : []);
    console.log('PASS verdict', p === a ? 'A' : 'B', profile.recent[0].outcome, profile.titles);
  }
  assert.equal((await api(b, 'PATCH', { worn: 'fire' })).status, 403);
  const matchId = match().game;
  await b.click('#btnBackLobby');
  await a.click('#btnBackLobby');
  await open(a);
  await expect(a.locator('#careerGames')).toHaveText('1');
  await expect(a.locator('#roleRows [data-role=c_storm] td').first()).toHaveText('1');
  await expect(a.locator('#careerTime')).not.toHaveText('00:00:00');
  await expect(a.locator('#historyTab')).toHaveText('对局历史');
  await a.click('#historyTab');
  await a.click('#sessionReports');
  await expect(a.locator('#book')).toBeVisible();
  await a.click('#book form button');
  await a.click('#profileRecent summary');
  await expect(a.locator('#profileRecent code')).toHaveText(matchId);
  await a.click('#rolesTab');
  await a.fill('#profileName', '新工牌');
  await a.click('#profileNameForm button');
  await expect(a.locator('#nickInput')).toHaveValue('新工牌');
  await a.click('#profileTitles [data-title=fire]');
  await expect(a.locator('#profileWorn')).toHaveText('救火队长');
  await expect(a.locator('#profileRecent li')).toHaveCount(1);
  assert.equal(await a.evaluate(() => localStorage.getItem('hex.titles.v1.fire')), null);
  assert.equal(await a.evaluate(() => localStorage.getItem('worker.logs.1')), null);
  const old = a.tab;
  await logout(a);
  await expect(a.locator('#wornTitle')).toHaveText('PPT 战神');
  assert.equal((await api(a, 'GET', undefined, '/api/me', old)).status, 401);
  assert.equal(await login(a, 'A'), id);
  await expect(a.locator('#profileWorn')).toHaveText('救火队长');
  await logout(a);
  await open(b);
  await logout(b);
  assert.equal(await login(b, 'A'), id);
  await expect(b.locator('#profileWorn')).toHaveText('Fire Captain');
  await expect(b.locator('#profileName')).toHaveValue('新工牌');
  await expect(b.locator('#rolesTab')).toHaveText('Role stats');
  await expect(b.locator('#profileAvatar canvas')).toBeVisible();
  assert.equal((await api(b)).data.avatar, avatar);
  await b.click('#historyTab');
  await expect(b.locator('#profileRecent summary')).toContainText('Project Manager');
  await expect(b.locator('#profileRecent li')).toHaveCount(1);
  console.log(
    'PASS replay idempotence, rename, equip, guest preservation, sign-out, Chromium to Firefox',
  );
  db.close();
  db = null;
  await stop();
  await boot();
  assert.equal(await login(a, 'A'), id);
  await expect(a.locator('#profileWorn')).toHaveText('救火队长');
  await expect(a.locator('#profileRecent li')).toHaveCount(1);
  assert.equal((await api(a)).data.avatar, avatar);
  assert.equal((await api(a)).data.stats[0].durationMs, elapsed);
  assert.equal(await login(b, 'B'), other);
  assert.deepEqual((await api(b)).data.titles, []);
  assert.equal((await api(b)).data.recent.length, 1);
  assert.deepEqual(errors, []);
  console.log('PASS real service restart, both profiles recovered');
} finally {
  db?.close();
  await Promise.all(browsers.map((b) => b.close()));
  await stop();
  rmSync(dir, { recursive: true, force: true });
}
