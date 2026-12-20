import { test, expect } from '@playwright/test';
test.use({ locale: 'en-US', viewport: { width: 390, height: 844 }, hasTouch: true });
test('Bilingual catalog, mobile switch with a selected target, persisted locale and English orientation', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://unpkg.com/**', (r) => r.abort());
  await page.goto('/');
  const at = (id) => page.locator('#' + id);
  await expect(at('quickHire')).toContainText('Get Hired');
  await at('btnOpenCodex').click();
  for (const deck of ['office', 'fit', 'food', 'fun']) {
    await page.click('#codexDeck [data-deck=' + deck + ']');
    await expect(at('codexGrid').locator('.card-item')).toHaveCount(deck === 'office' ? 112 : 100);
    await expect(at('codexGrid')).not.toContainText(/\p{Script=Han}/u);
  }
  await page.click('#codexDeck [data-deck=office]');
  for (const query of ['Synergy Slides', '底层逻辑对齐PPT']) {
    await at('findCard').fill(query);
    await expect(at('codexGrid')).toContainText('Synergy Slides');
  }
  await at('btnCloseCodex').click();
  await at('nickInput').fill('张三');
  await at('quickHire').tap();
  const play = async (name) => page.locator('.moCard.playable').filter({ hasText: name }).first().tap();
  await play('Break It Down');
  await page.tap('.moDesk.legal');
  for (const [lang, text] of [
    ['zh-CN', '拆分需求'],
    ['en', 'Break It Down'],
  ]) {
    await at('moMore').tap();
    await at('moLanguage').selectOption(lang);
    await expect(page.locator('.moCard[aria-pressed=true]')).toContainText(text);
    await expect(at('moFloor')).toContainText('张三');
    await expect(at('moPlay')).toBeEnabled();
  }
  await at('moPlay').tap();
  await expect(at('mobileFlow')).toContainText('Clock Out');
  await at('moEnd').tap();
  await play('Break It Down');
  await page.tap('.moDesk.legal');
  await at('moPlay').tap();
  await at('moEnd').tap();
  for (const card of ['Out at Five', 'Hit the Gym']) {
    await play(card);
    await at('moPlay').tap();
  }
  await expect(at('mobileFlow')).toContainText('+3');
  await at('moEnd').tap();
  await expect(at('endDesc')).toContainText('Combo!');
  await at('reviewMatch').tap();
  await at('queryLog').fill('break it down');
  await expect(page.locator('#book section')).toContainText('Break It Down');
  await page.reload();
  await expect(at('language')).toHaveValue('en');
  await at('language').selectOption('zh-CN');
  await page.reload();
  await expect(at('quickHire')).toContainText('一键入职');
  expect(errors).toEqual([]);
});

test('Game title follows the selected language and survives Boss Key and reload', async ({ page }) => {
  await page.route('https://unpkg.com/**', (route) => route.abort());
  await page.goto('/');
  const brand = page.locator('header .brand');
  await expect(brand).toHaveText('ϟ Hex Office Brawl');
  await expect(page).toHaveTitle('Hex Office Brawl · Team Battle');
  await page.selectOption('#language', 'zh-CN');
  await expect(brand).toHaveText('ϟ 打工人大乱斗');
  await expect(page).toHaveTitle('打工人大乱斗 · 组队对战');
  await page.keyboard.press('F8');
  await expect(page).toHaveTitle('迭代进度跟踪表 · 协作空间');
  await page.keyboard.press('F8');
  await expect(page).toHaveTitle('打工人大乱斗 · 组队对战');
  await page.reload();
  await expect(brand).toHaveText('ϟ 打工人大乱斗');
  await page.selectOption('#language', 'en');
  await expect(brand).toHaveText('ϟ Hex Office Brawl');
  await expect(page).toHaveTitle('Hex Office Brawl · Team Battle');
});
