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
