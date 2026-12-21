import { test, expect } from '@playwright/test';

test.use({ hasTouch: true });
test.beforeEach(async ({ page }) => {
  await page.route('https://unpkg.com/**', (r) => r.abort());
  await page.goto('./');
});
test('基础说明不启动对局，退出后可以重新进入并查阅所有名词', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.click('#quickHire');
  const dialog = page.locator('#tutorialBasics');
  await expect(dialog).toBeVisible();
  await expect(page.locator('#arenaView')).toBeHidden();
  await expect(page.locator('.shiftTour')).toHaveCount(0);
  await expect(dialog.locator('.briefStats dt')).toHaveCount(4);
  await dialog.locator('summary').click();
  await expect(dialog.locator('.briefExtra dt')).toHaveText([
    '待办',
    '合成',
    '联动',
    '天赋',
    '加班',
    '蓝屏',
    '海克斯',
  ]);
  await expect(dialog.locator('#practiceStart')).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(async () => (await import('/src/session.js')).game.match)).toBeNull();
  await page.click('#quickHire');
  await page.click('#practiceStart');
  await expect(page.locator('.shiftTour')).toContainText('拆分需求');
  await page.click('#deskFlow .reviewBasics');
  await dialog.locator('.briefClose').click();
  await expect(page.locator('.shiftTour')).toContainText('拆分需求');
});
test('手机试算护盾，选好手牌和目标后查阅说明仍能接着打', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.tap('#quickHire');
  const dialog = page.locator('#tutorialBasics');
  await expect(dialog.locator('output strong')).toHaveText('心态 42 → 39');
  for (const [shield, left] of [
    [0, 37],
    [5, 42],
    [2, 39],
  ]) {
    await dialog.locator('[data-shield="' + shield + '"]').tap();
    await expect(dialog.locator('output strong')).toHaveText('心态 42 → ' + left);
    await expect(dialog.locator('output b')).toHaveText('护盾抵挡 ' + shield);
  }
  await page.tap('#practiceStart');
  await page.tap('.moCard.playable');
  await page.tap('.moDesk.legal');
  await expect(page.locator('#moPlay')).toBeEnabled();
  await page.tap('#mobileFlow .reviewBasics');
  await expect(page.locator('.shiftTour')).toHaveCount(0);
  await expect(dialog.locator('#practiceStart')).toContainText('返回练习');
  await page.tap('#practiceStart');
  await expect(page.locator('.shiftTour')).toContainText('确认');
  await page.tap('#moPlay');
  await expect(page.locator('.shiftTour')).toContainText('交接工作');
  await page.tap('#moEnd');
  await expect(page.locator('.shiftTour')).toContainText('合成');
});
test.describe('English', () => {
  test.use({ locale: 'en' });
  test('narrow screens keep the practice button accessible and all terms translated', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.tap('#quickHire');
    const dialog = page.locator('#tutorialBasics');
    await expect(dialog.locator('h2')).toHaveText('Know your desk');
    await dialog.locator('summary').tap();
    await expect(dialog.locator('.briefExtra')).toContainText('Augments');
    expect(await dialog.innerText()).not.toMatch(/[\u4e00-\u9fff]/);
    expect(
      await dialog
        .locator('.briefScroll,.briefStats dt,.briefFoot')
        .evaluateAll((nodes) => nodes.every((el) => el.scrollWidth <= el.clientWidth)),
    ).toBe(true);
    await expect(page.locator('#practiceStart')).toBeInViewport();
    await page.tap('#practiceStart');
    await expect(page.locator('.shiftTour')).toContainText('Practice');
  });
});
