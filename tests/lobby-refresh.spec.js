import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://unpkg.com/**', (route) => route.abort());
  await page.goto('./');
});

test('首页随窗口切换布局，场景和房间控件不横向溢出', async ({ page }) => {
  for (const width of [320, 390, 768, 1023, 1024, 1343, 1920]) {
    await page.setViewportSize({ width, height: 850 });
    const lobby = await page.locator('#lobbyView').boundingBox();
    expect(lobby.width).toBeGreaterThan(width * 0.91);
    const scenes = await page.locator('.sceneSelect').boundingBox();
    const setup = await page.locator('.setup').boundingBox();
    if (width >= 1024) {
      expect(setup.x).toBeGreaterThanOrEqual(scenes.x + scenes.width - 1);
      expect(setup.y).toBe(scenes.y);
    } else {
      expect(setup.y).toBeGreaterThanOrEqual(scenes.y + scenes.height - 1);
    }
    for (const selector of ['#lobbyView', '.sceneSelect', '.setup', '#entryActions']) {
      expect(
        await page.locator(selector).evaluate((e) => e.scrollWidth - e.clientWidth),
      ).toBeLessThanOrEqual(1);
    }
  }
});

test('单格免费再付费，其余保持免费，换语言保留次数', async ({ page }) => {
  await page.click('[data-mode=bot]');
  await page.click('[data-size="1"]');
  await page.click('#btnStartBot');
  await page.click('#ready');
  const buttons = page.locator('[data-reroll]');
  const names = page.locator('#hexGrid .hex-name');
  await expect(buttons).toHaveText(['免费刷新', '免费刷新', '免费刷新']);
  const before = await names.allTextContents();
  await buttons.nth(1).click();
  await expect(buttons).toHaveText(['免费刷新', '刷新 · 1 金', '免费刷新']);
  await expect(names.nth(0)).toHaveText(before[0]);
  await expect(names.nth(1)).not.toHaveText(before[1]);
  await expect(names.nth(2)).toHaveText(before[2]);
  await buttons.nth(1).click();
  await expect(buttons.nth(1)).toBeDisabled();
  await expect(page.locator('#hexModalSub')).toContainText('2 金');
  await page.selectOption('#language', 'en', { force: true });
  await expect(buttons).toHaveText(['Reroll free', 'No rerolls left', 'Reroll free']);
  await buttons.nth(0).click();
  await expect(buttons).toHaveText(['Reroll · 1 gold', 'No rerolls left', 'Reroll free']);
});
