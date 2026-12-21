// Run after npm run build. FULL_TIMEOUT=1 exercises the real two-minute timeout.
import { chromium, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const dir = mkdtempSync(join(tmpdir(), 'office-'));
const server = spawn(process.execPath, ['server/app.js'], {
  env: {
    ...process.env,
    NODE_ENV: 'test',
    HEX_ORIGIN: '',
    HEX_PORT: '0',
    HEX_FRIEND_TRIAL: '1',
    HEX_DB: join(dir, 'test.sqlite'),
  },
  stdio: ['ignore', 'pipe', 'inherit'],
});
let browser;
try {
  const url =
    'http://127.0.0.1:' +
    String((await once(server.stdout, 'data'))[0])
      .trim()
      .split(' ')[1];
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const errors = [];
  const pages = await Promise.all(
    [390, 1366, 380].map(async (width) => {
      const p = await browser.newPage({
        locale: 'zh-CN',
        viewport: { width, height: width < 500 ? 844 : 768 },
      });
      p.mobile = width < 500;
      p.setDefaultTimeout(9000);
      p.games = new Set();
      p.rejects = [];
      p.on('pageerror', (e) => errors.push(e.message));
      p.on('websocket', (w) =>
        w.on('framereceived', (f) => {
          const v = JSON.parse(f.payload);
          if (v.type === 'error') p.rejects.push(v.text);
          if (v.type === 'state') {
            p.st = v;
            if (v.match) p.games.add(v.match.game);
          }
        }),
      );
      await p.addInitScript(() => {
        const send = WebSocket.prototype.send;
        WebSocket.prototype.send = function (data) {
          window.testSend = (msg) => send.call(this, JSON.stringify(msg));
          send.call(this, data);
          const m = JSON.parse(data);
          if (m.action === 'swap' || m.type === 'REQ_REROLL') send.call(this, data);
        };
      });
      await p.route('https://unpkg.com/**', (r) => r.abort());
      await p.goto(url);
      return p;
    }),
  );
  const [h, g, v] = pages;
  const me = (p) => p.st.match.players.find((x) => x.id === p.st.id);
  const ready = (p) => p.click('#ready');
  await h.click('[data-size="1"]');
  await h.click('#btnCreateRoom');
  await h.waitForSelector('#startSelection');
  for (const p of [g, v]) {
    await p.click('[data-mode=join]');
    await p.fill('#joinCodeInput', h.st.code);
    await p.click(p === g ? '#btnJoinRoom' : '#btnSpecRoom');
    await p.waitForSelector('#lobbyChatBox');
  }
  for (const p of [h, g]) await p.click('[data-shift=fire]');
  await expect(g.locator('#startSelection')).toBeHidden();
  await expect(g.locator('#waitingTitle')).toBeVisible();
  for (const p of pages) expect(p.st.stage).toBeNull();
  const t = Date.now();
  await h.click('#startSelection');
  for (const p of [h, g]) await p.waitForSelector('#roomJobs button');
  expect(h.st.stage.until).toBe(g.st.stage.until);
  expect(h.st.stage.until - t).toBeGreaterThanOrEqual(120000);
  await h.click('[data-room-role=c_storm]');
  await expect(h.locator('[data-room-role=c_storm]')).toHaveAttribute('aria-pressed', 'true');
  await expect(h.locator('#selectionCount')).toHaveText('0 / 2');
  if (!process.env.FULL_TIMEOUT) {
    await g.click('[data-room-role=c_storm]');
    await ready(h);
  }
  await ready(g);
  await h.waitForSelector('#workStart', { timeout: 125000 });
  const started = Date.now(),
    elapsed = started - t;
  if (process.env.FULL_TIMEOUT) expect(elapsed).toBeGreaterThan(117000);
  else expect(elapsed).toBeLessThan(20000);
  for (const p of [h, g]) await p.waitForSelector('[data-pick="0"]');
  expect(Date.now() - started).toBeGreaterThan(2600);
  expect(h.st.match.players.every((x) => x.role)).toBeTruthy();
  expect(me(h).role).toBe('c_storm');
  expect(g.st.match.players.map((x) => x.role)).toEqual(h.st.match.players.map((x) => x.role));
  expect(h.st.match.friendSwap).toBe(true);
  const [first, other] = me(h).id === h.st.match.players[0].id ? [h, g] : [g, h];
  console.log(
    'Start ms',
    elapsed,
    Date.now() - started,
    'roles',
    h.st.match.players.map((x) => x.role),
  );
  const send = (p, m) =>
    p.evaluate((m) => window.testSend(m), {
      game: p.st.match.game,
      gen: me(p).generation,
      round: p.st.match.roundNum,
      turn: p.st.match.roundNum,
      ...m,
    });
  const ids = (p) => p.st.draft.choices.map((x) => x.id);
  async function roll(p, level, single) {
    await expect.poll(() => p.st.draft?.level).toBe(level);
    const deadline = p.st.draft.until;
    const windowMs = deadline - p.st.match.clockNow;
    expect(windowMs).toBeGreaterThan(50000);
    expect(windowMs).toBeLessThanOrEqual(60000);
    const before = ids(p),
      gold = me(p).gold;
    expect(p.st.draft.revision).toBe(0);
    await expect(p.locator('[data-reroll]')).toHaveText(['免费刷新', '免费刷新', '免费刷新']);
    await p.click('[data-reroll="1"]');
    await expect.poll(() => p.st.draft.revision).toBe(1);
    expect(p.st.draft.until).toBe(deadline);
    const group = ids(p);
    expect(group[0]).toBe(before[0]);
    expect(group[2]).toBe(before[2]);
    expect(before.includes(group[1])).toBe(false);
    expect(p.st.draft.slotUses).toEqual([0, 1, 0]);
    expect(me(p).gold).toBe(gold);
    if (single) {
      await p.click('[data-reroll="1"]');
      await expect.poll(() => p.st.draft.revision).toBe(2);
      expect(ids(p)[0]).toBe(group[0]);
      expect(ids(p)[2]).toBe(group[2]);
      expect(group.includes(ids(p)[1])).toBe(false);
      expect(me(p).gold).toBe(gold - 1);
      await expect(p.locator('[data-reroll="1"]')).toBeDisabled();
    } else if (!gold) {
      await expect(p.locator('[data-reroll="1"]')).toHaveText('金币不足');
      await send(p, { type: 'REQ_REROLL', level, slotRevision: 1, i: 1 });
      await expect.poll(() => p.rejects.at(-1)).toBe('金币不足');
      expect(ids(p)).toEqual(group);
      expect(p.st.draft.revision).toBe(1);
    }
    await expect(p.locator('[data-reroll="2"]')).toHaveText('免费刷新');
    const next = ids(p);
    const balance = me(p).gold;
    await p.click('[data-reroll="2"]');
    await expect.poll(() => p.st.draft.slotUses[2]).toBe(1);
    expect(ids(p).slice(0, 2)).toEqual(next.slice(0, 2));
    expect(next.includes(ids(p)[2])).toBe(false);
    expect(me(p).gold).toBe(balance);
    const i = ids(p).findIndex((id) => id !== 'reserve');
    await p.click('[data-pick="' + i + '"]');
    await expect.poll(() => !!p.st.draft).toBe(false);
    const remaining = me(p).gold;
    const n = p.rejects.length;
    await send(p, { type: 'REQ_REROLL', level, slotRevision: 0, i: 0 });
    await expect.poll(() => p.rejects.length).toBeGreaterThan(n);
    expect(p.rejects.at(-1)).toBe('海克斯已锁定');
    expect(me(p).gold).toBe(remaining);
  }
  await roll(first, 0, true);
  expect(first.st.match.clock).toBeUndefined();
  await roll(other, 0, false);
  await expect.poll(() => !!first.st.match.clock).toBe(true);
  expect(first.st.match.clock.until - first.st.match.clockNow).toBe(15000);
  const deadline = first.st.match.clock.until;
  const action = (p, name) =>
    p.locator(p.mobile ? '#moActions [data-action="' + name + '"]' : '#' + name);
  await send(other, {
    type: 'REQ_DESK',
    playerId: first.st.id,
    action: 'swap',
    uid: me(first).hand[0].uid,
    swapCount: 0,
  });
  await expect.poll(() => other.rejects.at(-1)).toBe('手牌已变化，请重新选择');
  for (const price of [0, 1, 2]) {
    const swap = action(other, 'swap');
    await expect(swap).toContainText(price ? price + ' 金' : '免费');
    const gold = me(other).gold,
      uid = me(other).hand[0].uid;
    await swap.click();
    const submit = () => other.locator('#choiceList button').first().click();
    if (price === 2) {
      if (first.mobile)
        await first.locator('.moCard.playable').filter({ hasText: '接下急单' }).first().click();
      await Promise.all([
        submit(),
        first.mobile
          ? first.click('#moPlay')
          : first.locator('#handRow > [role=button]').filter({ hasText: '接下急单' }).first().click(),
      ]);
      await expect.poll(() => me(first).cardsPlayedThisTurn).toBe(1);
    } else await submit();
    await expect.poll(() => me(other).swapCount).toBe(price + 1);
    expect(me(other).gold).toBe(gold - price);
    expect(me(other).hand[0].uid).not.toBe(uid);
    if (price < 2) expect(other.st.match.clock.until).toBe(deadline);
    console.log('Off-turn trade', price, gold, me(other).gold);
  }
  await expect.poll(() => first.st.match.players[1].swapCount).toBe(3);
  await expect.poll(() => other.st.match.players[0].cardsPlayedThisTurn).toBe(1);
  expect(first.st.match.clock.until).toBeGreaterThan(deadline);
  expect(first.st.match.clock.until).toBe(other.st.match.clock.until);
  expect(first.st.match.reports).toEqual(other.st.match.reports);
  expect(v.st.match.players.every((p) => !p.hand.length)).toBeTruthy();
  for (let i = 0; i < 6; i++) {
    const p = i % 2 ? other : first;
    await expect.poll(() => p.st.match.activeIdx).toBe(i % 2);
    if (p === other && i > 1) {
      await action(p, 'shuffle').click();
      await p.locator('#choiceList button').first().click();
      await expect.poll(() => me(p).gold).toBe(0);
    }
    const end = p.locator(p.mobile ? '#moEnd' : '#btnEndTurn');
    await expect(end).toHaveText('交接工作');
    await end.click();
    await expect.poll(() => p.st.match.activeIdx).not.toBe(i % 2);
  }
  expect(me(other).gold).toBe(0);
  await roll(other, 1, false);
  await roll(first, 1, true);
  for (const p of pages) expect(p.games.size).toBe(1);
  expect(me(other).swapCount).toBe(3);
  expect(errors).toEqual([]);
  console.log(
    'PASS concurrent play, replay, privacy, 6 handoffs, both drafts and lock, insufficient gold, one game',
  );
} finally {
  await browser?.close();
  if (server.kill()) await once(server, 'exit');
  rmSync(dir, { recursive: true, force: true });
}
