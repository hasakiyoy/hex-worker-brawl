import { test, expect } from '@playwright/test';

test.beforeEach(async ({ context, page }) => {
  await context.route('https://unpkg.com/**', (route) => route.abort());
  await page.goto('./');
});

test('手机切倍速保留选牌和目标，等待中切档按剩余时间行动', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  await page.click('#quickHire');
  await page.click('#practiceStart');
  const pace = page.getByRole('combobox', { name: '战斗倍速' });
  await expect(pace).toHaveValue('1');
  await page.click('.moCard.playable');
  await page.click('.moDesk.legal');
  for (const speed of ['3', '1.5', '1', '2', '0.5']) {
    await pace.selectOption(speed);
    await expect(page.locator('#moPlay')).toBeEnabled();
  }
  await page.click('#moPlay');
  await expect(page.locator('#moEnd')).toBeEnabled();
  expect(
    await page
      .locator('[data-desk="1"] .moDelta')
      .evaluate((el) => el.getAnimations()[0].effect.getTiming().duration),
  ).toBe(2200);
  await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 2000));
  await page.locator('#moEnd').evaluate((b) => b.click());
  await page.clock.runFor(800);
  const hp = page.locator('[data-desk="0"] .moStats .seatSanity');
  await expect(hp).toContainText('42');
  await pace.selectOption('2');
  await page.clock.runFor(190);
  await expect(hp).toContainText('42');
  await page.clock.runFor(20);
  await expect(hp).not.toContainText('42');
  await page.clock.runFor(400);
  await expect(page.locator('#moEnd')).toBeEnabled();
  await expect(page.locator('#moRound')).toContainText('第 2 轮');
});

test('桌面房主设置倍速，队员和中途加入的观众跟随，不能自行改速', async ({ context, page: host }) => {
  await host.click('[data-size="1"]');
  await host.click('#btnCreateRoom');
  const code = await host.innerText('#roomCodeText');
  async function join(button) {
    const tab = await context.newPage();
    await tab.goto('./');
    await tab.click('[data-mode=join]');
    await tab.fill('#joinCodeInput', code);
    await tab.click(button);
    return tab;
  }
  const player = await join('#btnJoinRoom');
  await expect(player.locator('#waitingTitle')).toBeVisible();
  await host.click('#startSelection');
  await host.click('#ready');
  await player.click('#ready');
  for (const tab of [host, player]) await tab.click('[data-pick="0"]');
  await host.selectOption('#pace', '1.5');
  await expect(player.locator('#pace')).toHaveValue('1.5');
  const viewer = await join('#btnSpecRoom');
  await expect(viewer.locator('#spectatorBar')).toBeVisible();
  await viewer.setViewportSize({ width: 375, height: 812 });
  await expect(viewer.locator('#moPace')).toHaveValue('1.5');
  await host.selectOption('#pace', '3');
  for (const tab of [player, viewer]) {
    const control = tab.getByRole('combobox', { name: '战斗倍速' });
    await expect(control).toHaveValue('3');
    await expect(control).toBeDisabled();
  }
});
