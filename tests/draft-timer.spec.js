import { test, expect } from '@playwright/test';

test('手机 AI 选角后超时保留角色，自动选择刷新后的首项，交还完整出牌时间', async ({ page }) => {
  await page.route('https://unpkg.com/**', (r) => r.abort());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  await page.goto('./');
  await page.click('[data-mode=bot]');
  await page.click('[data-size="1"]');
  await page.click('#btnStartBot');
  const time = page.locator('#draftTime');
  await expect(time).toBeVisible();
  await expect(page.locator('.turnClock:visible')).toHaveCount(0);
  await page.click('[data-room-role=qa]');
  await page.clock.fastForward(10000);
  await page.click('#ready');
  await page.click('[data-reroll="0"]');
  const first = await page.locator('#hexGrid .hex-name').first().innerText();
  expect(parseInt(await time.innerText())).toBeLessThanOrEqual(50);
  await page.clock.fastForward(45100);
  await expect(page.locator('#draftTimer')).toHaveClass(/urgent/);
  await page.clock.fastForward(5000);
  await expect(page.locator('#hexModal')).toBeHidden();
  await expect(page.locator('#moEnd')).toBeEnabled();
  const state = await page.evaluate(async () => {
    const { game } = await import('/src/session.js');
    const g = game.match;
    const me = g.players[0];
    return [me.role, me.augments.map((a) => a.name), me.auto, g.clock.until - g.clockNow];
  });
  expect(state).toEqual(['qa', [first], false, 15000]);
});
