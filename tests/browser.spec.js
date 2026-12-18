import { test, expect } from '@playwright/test';
test.beforeEach(async ({ context, page }) => {
  await context.route('https://unpkg.com/**', (route) => route.abort());
  context.on('weberror', (error) => {
    throw error.error();
  });
  await page.goto('./');
});
test('手机图鉴可搜索各主题', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('#btnOpenCodex');
  for (const key of ['office', 'fit', 'fun', 'food']) {
    await page.click('#codexDeck [data-deck="' + key + '"]');
    await expect(page.locator('#codexGrid .card-item')).toHaveCount(key === 'office' ? 112 : 100);
  }
  await page.fill('#findCard', '光盘');
  await expect(page.locator('#codexGrid')).toContainText('最后一只煎饺');
});
test('AI 托管、收回、交接与对局历史', async ({ page }) => {
  await page.click('[data-mode=bot]');
  await page.click('#deckTabs [data-deck=fit]');
  await page.click('[data-size="1"]');
  await page.click('#btnStartBot');
  await page.click('[data-pick="0"]');
  await expect(page.locator('#score')).toContainText('养生健身');
  await page.click('#autoPlay');
  await expect(page.locator('#autoPlay')).toHaveText('收回托管');
  await page.click('#autoPlay');
  await page.click('#btnEndTurn');
  await expect(page.locator('#btnEndTurn')).toBeEnabled({ timeout: 15000 });
  await page.click('#records');
  await expect(page.locator('#book')).toContainText('收回操作');
  await page.reload();
  await page.click('#past');
  await expect(page.locator('#book')).toContainText('养生健身');
});
test('房主、玩家及观战页同步牌组和手牌操作', async ({ page: host, context }) => {
  await host.click('#deckTabs [data-deck=food]');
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
  const guest = await join('#btnJoinRoom');
  await host.click('#btnHostStartGame');
  for (const tab of [host, guest]) await tab.click('[data-pick="0"]');
  const viewer = await join('#btnSpecRoom');
  await expect(viewer.locator('#spectatorBar')).toBeVisible();
  for (const tab of [host, guest, viewer]) await expect(tab.locator('#score')).toContainText('吃喝拉撒');
  const current = (await guest.isEnabled('#btnEndTurn')) ? guest : host;
  const balance = Number((await current.innerText('#money')).match(/\d+/)[0]);
  for (const id of ['swap', 'shuffle']) {
    await current.click('#' + id);
    await current.locator('#choiceList button').first().click();
    if (id === 'swap') await expect(current.locator('#swap')).toBeDisabled();
    else await expect(current.locator('#money')).toContainText(balance - 2 + ' 金');
  }

  await guest.evaluate(() => window.dispatchEvent(new Event('offline')));
  await expect(guest.locator('#retryRoom')).toBeVisible();
  await guest.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(guest.locator('#retryRoom')).toBeHidden();
  await expect(guest.locator('#score')).toContainText('吃喝拉撒');
});
