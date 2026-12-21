// Start the production bundle and observe actual WebSocket frames. No injected game state.
import { chromium, firefox, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from './storage.js';
import assert from 'node:assert/strict';
const dir = mkdtempSync(join(tmpdir(), 'hex-'));
const file = join(dir, 'test.sqlite');
const server = spawn(process.execPath, ['server/app.js'], {
  env: { ...process.env, HEX_DB: file, HEX_PORT: '0' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
const browsers = [],
  errors = [],
  pages = [];
try {
  const url =
    'http://127.0.0.1:' +
    String((await once(server.stdout, 'data'))[0])
      .trim()
      .split(' ')[1] +
    '/';
  for (const engine of [chromium, firefox]) {
    const b = await engine.launch(
      engine === chromium && process.env.CHROMIUM_PATH
        ? { executablePath: process.env.CHROMIUM_PATH }
        : {},
    );
    browsers.push(b);
    console.log(engine.name(), b.version());
  }
  const make = async (i, phone, name) => {
    const p = await browsers[i].newPage({
      locale: 'zh-CN',
      viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 850 },
      hasTouch: phone,
    });
    pages.push(p);
    p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e);
    });
    p.team = 0;
    p.public = [];
    p.on('websocket', (socket) =>
      socket.on('framereceived', ({ payload }) => {
        // Playwright Firefox can expose text frames as Latin-1 byte strings.
        const msg = JSON.parse(
          i === 1 && typeof payload === 'string' && !/[^\x00-\xff]/u.test(payload)
            ? Buffer.from(payload, 'latin1').toString()
            : payload,
        );
        if (msg.type === 'TEAM_CHAT') p.team++;
        if (msg.type === 'CHAT') p.public.push(msg.text);
        if (msg.type === 'error') console.log(name, msg.text);
        if (msg.type !== 'state') return;
        p.state = msg;
        if (msg.match) {
          for (const x of msg.match.players)
            if ((x.id !== msg.id || x.hp <= 0) && x.hand.length) errors.push('hand leak');
          if (!msg.match.players.some((x) => x.id === msg.id) && msg.draft) errors.push('draft leak');
        }
      }),
    );
    await p.goto(url);
    await p.fill('#nickInput', name);
    return p;
  };
  const until = (fn, timeout = 8000) =>
    expect.poll(fn, { timeout, intervals: [60, 120, 250] }).toBeTruthy();
  const host = await make(0, true, '总监甲');
  await host.click('[data-size="6"]');
  await host.click('#beBoss');
  // This room waits on the ally while a separate duel plays to completion.
  await host.selectOption('#turnLimit', '0');
  await host.click('[data-shift=fire]');
  await host.click('#btnCreateRoom');
  await until(() => host.state?.code);
  let code = host.state.code;
  console.log('room', code);
  const joinRoom = async (p, spec = false) => {
    await p.click('[data-mode=join]');
    await p.fill('#joinCodeInput', code);
    await p.click(spec ? '#btnSpecRoom' : '#btnJoinRoom');
    await until(() => p.state?.id);
  };
  const guest = await make(1, false, '挑战乙'),
    ally = await make(0, true, '挑战丙'),
    viewer = await make(1, true, '观战丁');
  await guest.selectOption('#language', 'en');
  await viewer.selectOption('#language', 'en');
  // Seed browser-local awards only. All lobby updates use the actual room protocol.
  async function wear(page, key) {
    await page.evaluate((k) => localStorage.setItem('hex.titles.v1.' + k, '1'), key);
    await page.click('#profileOpen');
    await page.click('#titleShelf');
    await page.click('[data-wear=' + key + ']');
    await expect(page.locator('[data-wear=' + key + ']')).toHaveText(page === ally ? '摘下' : 'Remove');
    await page.click('#closeTitles');
    await page.click('#profileClose');
  }
  await wear(guest, 'ppt');
  await wear(ally, 'ppt');
  await joinRoom(guest);
  await joinRoom(ally);
  await host.click('#startSelection');
  await guest.click('#ready');
  await expect(guest.locator('#ready')).toHaveText('Undo pick');
  for (const p of [host, guest, ally]) {
    await expect(p.locator('#profileOpen')).toBeHidden();
    await expect(p.locator('#shuffleNick')).toBeVisible();
  }
  await guest.click('[data-shift=team]');
  await expect(guest.locator('#ready')).toHaveText('Confirm pick');
  await Promise.all([host, guest, ally].map((p) => p.click('#ready')));
  await expect(host.locator('#workStart')).toBeVisible();
  await until(() => host.state.match);
  assert.equal(host.state.match.players[0].maxHp, 180);
  await expect(host.locator('[data-reroll]')).toHaveText(['免费刷新', '免费刷新', '免费刷新']);
  await host.click('[data-reroll="0"]');
  await expect(host.locator('[data-reroll="0"]')).toContainText('1 金');
  await host.click('[data-reroll="0"]');
  await expect(host.locator('#hexModalSub')).toContainText('2 金');
  await Promise.all([host, guest, ally].map((p) => p.click('[data-pick="0"]')));
  await joinRoom(viewer, true);
  const g = (p) => p.state.match;
  const me = (p) => g(p).players.find((x) => x.id === p.state.id);
  await until(() =>
    pages.every(
      (p) =>
        g(p)?.players.filter((x) => x.isBot).length === 3 &&
        g(p).players.every((x) => typeof x.title === 'string' && x.augments.length),
    ),
  );
  await expect(viewer.locator('#moCards')).toContainText('Hands are private');
  assert.equal(me(ally).title, 'ppt');
  assert.equal(me(guest).title, 'ppt');
  assert.equal(me(guest).deck, 'workday');
  assert.equal(g(viewer).players.filter((p) => p.title === 'ppt').length, 2);
  assert.equal(await viewer.evaluate(() => localStorage.getItem('hex.titles.v1.ppt')), null);
  for (const p of [host, guest, ally]) assert(me(p).hand.length > 0);
  console.log('PASS BOSS, selections, reroll, AI fill, spectator');
  await host.selectOption('#moPace', '3');
  await expect(guest.locator('#pace')).toHaveValue('3');
  await expect(guest.locator('#pace')).toBeDisabled();
  await ally.click('#mobileChat');
  await ally.click('#chatDock [data-channel=team]');
  await ally.fill('#arenaChatInput', '@挑战乙 帮我顶一下');
  await ally.click('#btnArenaChatSend');
  await until(() => guest.team === 1);
  if (!(await guest.isVisible('#chatDock'))) await guest.click('#chatSwitch');
  await guest.click('#chatDock [data-channel=team]');
  const privateMessage = guest.locator('#arenaChatMsgs .mentioned');
  await expect(privateMessage).toContainText('帮我顶一下');
  await privateMessage.locator('[data-translate-to=en]').click();
  await expect(privateMessage).toContainText('Cover for me');
  await expect(privateMessage.locator('mark')).toHaveText('@挑战乙');
  assert.equal(viewer.team + host.team, 0);
  await ally.click('#chatDock [data-channel=all]');
  await ally.fill('#arenaChatInput', '准点下班！Clock out!');
  await ally.click('#btnArenaChatSend');
  await until(() => pages.every((p) => p.public.includes('准点下班！Clock out!')));
  await expect(viewer.locator('#mobileChat b')).toHaveText('1');
  await viewer.click('#mobileChat');
  await expect(viewer.locator('#arenaChatMsgs')).toContainText('准点下班！Clock out!');
  const publicLine = viewer
    .locator('#arenaChatMsgs .chat-msg')
    .filter({ hasText: '准点下班！Clock out!' });
  await expect(publicLine.locator('.chatTranslation')).toBeHidden();
  const packets = pages.map((p) => p.public.length);
  await publicLine.locator('[data-translate-to=en]').click();
  await expect(publicLine.locator('.chatTranslation')).toContainText('Out at Five! Clock out!');
  await publicLine.locator('[data-translate-to=zh]').click();
  await expect(publicLine.locator('.chatTranslation')).toContainText('准点下班！下班！');
  await expect(ally.locator('#arenaChatMsgs .chatTranslation')).toBeHidden();
  assert.deepEqual(
    pages.map((p) => p.public.length),
    packets,
  );
  console.log('PASS local manual translation, both directions, private mention, no rebroadcast');
  await guest.locator('#chatDock .emote-btn').first().click();
  await expect(guest.locator('#arenaChatMsgs')).toContainText(
    'Spare me! Go for whoever has the most Sanity! 🎯',
  );
  await ally.click('#chatDock [data-channel=team]');
  await expect(ally.locator('#arenaChatMsgs')).toContainText('别打我！去打心态最高的！🎯');
  assert.equal(viewer.team + host.team, 0);
  await guest.click('#chatDock [data-channel=all]');
  await ally.click('#chatDock [data-channel=all]');
  await guest.locator('#chatDock .emote-btn').nth(1).click();
  await expect(ally.locator('#arenaChatMsgs')).toContainText('好牌！直接带走🔥');
  await expect(viewer.locator('#arenaChatMsgs')).toContainText('Nice play! That’s a wrap! 🔥');
  await ally.locator('#chatDock .emote-btn').nth(2).click();
  await expect(guest.locator('#arenaChatMsgs')).toContainText(
    'Help! I’m one email away from a meltdown! 💀',
  );
  await expect(ally.locator('#arenaChatMsgs')).toContainText('救命，心态要崩了💀');
  await ally.fill('#arenaChatInput', '好牌！直接带走🔥');
  await ally.click('#btnArenaChatSend');
  await expect(guest.locator('#arenaChatMsgs')).toContainText('好牌！直接带走🔥');
  console.log('PASS bilingual quick chat both ways, private team relay and identical typed text');
  await host.locator('.moCard').filter({ hasText: '拆分需求' }).first().click();
  await host.locator('.moDesk.legal').first().click();
  await host.click('#moPlay');
  await until(() => pages.every((p) => g(p).lastCard?.id === 'day_task'));
  for (const p of pages)
    assert.deepEqual(
      g(p).players.map((x) => x.hp),
      g(host).players.map((x) => x.hp),
    );
  await expect(host.locator('#battleLog')).toContainText('拆分需求');
  for (const p of [guest, viewer]) await expect(p.locator('#battleLog')).toContainText('Break It Down');
  const handBefore = me(guest).hand;
  await guest.selectOption('#language', 'zh-CN');
  await expect(guest.locator('#battleLog')).toContainText('拆分需求');
  await guest.selectOption('#language', 'en');
  await expect(guest.locator('#battleLog')).toContainText('Break It Down');
  assert.deepEqual(handBefore, me(guest).hand);
  assert.deepEqual(g(host).reports, g(guest).reports);
  console.log('PASS bilingual play, live switch, unchanged hand and event log');
  // Earn a new title through actual plays. Observers see the cards, never receive the award.
  await host.locator('.moCard.playable').filter({ hasText: '接下急单' }).first().click();
  await host.click('#moPlay');
  await until(() => me(host).todo >= 2);
  await host.locator('.moCard.playable').filter({ hasText: '集中救火' }).first().click();
  await host.locator('.moDesk.legal').first().click();
  await host.click('#moPlay');
  await until(() => pages.every((p) => g(p).lastCard?.id === 'day_fire'));
  const hasFire = (page) => page.evaluate(() => localStorage.getItem('hex.titles.v1.fire'));
  await expect.poll(() => hasFire(host)).toBe('1');
  for (const p of [guest, ally, viewer]) assert.equal(await hasFire(p), null);
  console.log('PASS manual fire title, no spectator or teammate credit');
  await host.click('#moEnd');
  await until(() => pages.every((p) => g(p).activeIdx === 1 && g(p).fx.sweep));
  console.log('PASS mobile target, play, sweep, same hp');
  const oldId = host.state.id;
  const hostOnline = () => guest.state.members.find((m) => m.id === oldId)?.online;
  await host.context().setOffline(true);
  await until(() => !hostOnline());
  await host.context().setOffline(false);
  await until(hostOnline);
  await expect(host.locator('#connText')).toContainText('云端 · 房间');
  assert.equal(host.state.id, oldId);
  assert(!me(host).auto);
  console.log('PASS brief network loss, automatic host reconnect');
  const id = guest.state.id;
  await guest.goto('about:blank');
  await until(() => g(host).players[1].auto, 12000);
  await until(() => g(host).activeIdx === 2, 15000);
  await guest.goto(url);
  await expect(guest.locator('#autoPlay')).toHaveText('Take over');
  await guest.click('#autoPlay');
  await until(() => !g(host).players[1].auto);
  assert.equal(guest.state.id, id);
  await guest.reload();
  await expect(guest.locator('#arenaView')).toBeVisible();
  assert.equal(guest.state.id, id);
  await expect(guest.locator('html')).toHaveAttribute('lang', 'en');
  await expect(guest.locator('#battleLog')).toContainText('Fire Drill');
  const db = new DatabaseSync(file);
  const saved = () =>
    JSON.parse(db.prepare('select snapshot from matches where id=?').get(g(host).game).snapshot);
  assert.deepEqual(saved().reports, g(host).reports);
  assert(saved().players.every((p) => !p.hand.length));
  console.log('PASS 5s disconnect, AI plays, seat reclaim, reload, SQLite', saved().reports.length);
  // A separate table plays to its real verdict while the BOSS room remains open.
  const x = await make(0, true, '夜班甲'),
    y = await make(1, false, '夜班乙');
  await x.click('[data-size="1"]');
  await x.click('[data-shift=fire]');
  await x.click('#btnCreateRoom');
  await until(() => x.state?.code);
  code = x.state.code;
  await y.selectOption('#language', 'en');
  await joinRoom(y);
  await x.click('#startSelection');
  for (const p of [x, y]) await p.click('#ready');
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
  assert.deepEqual(g(x).reports, g(y).reports);
  assert.equal(g(host).activeIdx, 2);
  const final = JSON.parse(
    db.prepare('select snapshot from matches where id=?').get(g(x).game).snapshot,
  );
  assert.equal(final.winnerId, g(x).winnerId);
  assert.deepEqual(final.reports, g(y).reports);
  console.log('PASS two live rooms, matching winner + SQLite', final.roundNum, final.reports.length, final.endedAt-final.startedAt, "ms");
  await x.click('#btnRematch');
  await expect(x.locator('#startSelection')).toBeVisible();
  await expect(y.locator('#waitingTitle')).toHaveText('Waiting for the host to start');
  await expect(y.locator('#ready')).toBeHidden();
  await expect(y.locator('#profileOpen')).toBeHidden();
  await y.click('#exitRoom');
  await expect(y.locator('#profileOpen')).toBeVisible();
  await wear(y, 'clock');
  await joinRoom(y);
  await until(() => x.state.members.find((m) => m.id === y.state.id)?.title === 'clock');
  console.log('PASS rematch + wear title');
  const solo = await make(1, false, '联合演练');
  await solo.click('[data-mode=bot]');
  await solo.click('[data-size="6"]');
  await solo.click('#raidBoss');
  await solo.click('#btnStartBot');
  await solo.click('#ready');
  await solo.click('[data-pick="0"]');
  await until(() => g(solo)?.players[5].boss);
  assert(g(solo).players[5].isBot);
  assert.equal(g(solo).players[5].team, 2);
  console.log('PASS cloud quick AI boss');
  db.close();
  assert.deepEqual(errors, []);
} finally {
  await Promise.all(browsers.map((b) => b.close()));
  server.kill();
  await once(server, 'exit');
  rmSync(dir, { recursive: true, force: true });
}
