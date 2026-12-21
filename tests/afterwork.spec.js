import { test, expect } from '@playwright/test';
test.beforeEach(async ({ page }) => {
  await page.route('https://unpkg.com/**', (route) => route.abort());
  page.on('pageerror', (err) => {
    throw err;
  });
  // Inspect the real Web Audio sources without replacing the graph.
  await page.addInitScript(() => {
    const sources = (window.sources = []);
    const { start, stop } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (...args) {
      const result = start.apply(this, args);
      sources.push({ node: this, at: args[0] ?? this.context.currentTime, end: Infinity });
      return result;
    };
    AudioBufferSourceNode.prototype.stop = function (...args) {
      const result = stop.apply(this, args);
      const row = sources.find((x) => x.node === this);
      if (row) row.end = args[0] ?? this.context.currentTime;
      return result;
    };
  });
  await page.goto('./');
});
test('切换三种编曲不叠播，音量和静音独立且刷新保留', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const [key, seconds] of [
    ['day', 18],
    ['night', 25],
    ['review', 20],
    ['night', 25],
    ['day', 18],
  ]) {
    await page.click('[data-scene-choice=' + key + ']');
    await expect
      .poll(() =>
        page.evaluate(() =>
          Math.round(window.sources.filter((s) => s.node.loop).at(-1)?.node.buffer.duration || 0),
        ),
      )
      .toBe(seconds);
  }
  expect(
    await page.evaluate(() => {
      const loops = window.sources.filter((s) => s.node.loop);
      return loops.every((s, i) => !i || loops[i - 1].end <= s.at);
    }),
  ).toBe(true);
  await page.click('#soundSettings');
  for (const [id, value] of [
    ['music', 44],
    ['effects', 66],
  ])
    await page.locator('#' + id + 'Vol').fill(String(value));
  await page.click('#musicMute');
  await page.reload();
  await page.click('#soundSettings');
  await expect(page.locator('#musicVol')).toHaveValue('44');
  await expect(page.locator('#effectsVol')).toHaveValue('66');
  await expect(page.locator('#musicMute')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#effectsMute')).toHaveAttribute('aria-pressed', 'false');
  const count = () => page.evaluate(() => window.sources.filter((s) => !s.node.loop).length);
  const before = await count();
  await page.click('#trySound');
  expect(await count()).toBe(before + 1);
  await page.click('#effectsMute');
  await page.click('#trySound');
  expect(await count()).toBe(before + 1);
  await page.click('#musicMute');
  await page.reload();
  await page.click('#soundSettings');
  await expect(page.locator('#musicMute')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#effectsMute')).toHaveAttribute('aria-pressed', 'true');
});
for (const phone of [true, false])
  test(
    phone ? '手机三轮教学，联动仅提示一次' : '桌面三轮教学，输掉对局也保留下班彩蛋',
    async ({ page }) => {
      await page.setViewportSize(phone ? { width: 390, height: 844 } : { width: 1440, height: 900 });
      await page.click('#quickHire');
      await page.click('#practiceStart');
      const end = phone ? '#moEnd' : '#btnEndTurn';
      const links = () =>
        page.evaluate(
          () => window.sources.filter((s) => !s.node.loop && s.node.buffer.duration === 1).length,
        );
      for (let i = 0; i < 2; i++) {
        if (phone) {
          await page.click('.moCard.playable');
          await page.click('.moDesk.legal');
          await page.click('#moPlay');
        }
        await page.click(end);
        await expect(page.locator(end)).toBeEnabled({ timeout: 8000 });
      }
      for (const name of ['准点下班', '去健身']) {
        await page
          .locator(phone ? '.moCard.playable' : '#handRow .card-name', { hasText: name })
          .click();
        if (phone) await page.click('#moPlay');
        expect(await links()).toBe(name === '去健身' ? 1 : 0);
      }
      await expect(
        page.locator(phone ? '#moFloor .moLast.linkedGym' : '#lastPlayedWrap.linkedGym'),
      ).toContainText('额外 +3 护盾');
      await page.click(end);
      await expect(page.locator('#endLine')).toHaveText(
        phone ? '项目拿下了，健身房也赶上了。' : '这局没赢，但今天没加班。',
        { timeout: 8000 },
      );
      await expect(page.locator('#endFacts')).toContainText('下班去健身 × 1');
      await expect(page.locator('#endTitle')).toHaveText(phone ? '入职成功！' : '下次再战！');
      expect(await links()).toBe(1);
      await expect(page.locator('#continueWithDeck')).toHaveText('用这套牌挑战 AI');
      await expect(page.locator('#btnRematch')).toHaveText('重玩教学');
      await page.click('#btnBackLobby');
      await expect(page.locator('#quickHire')).toBeVisible();
    },
  );
