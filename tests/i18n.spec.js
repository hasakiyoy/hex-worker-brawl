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
  await expect(at('language')).toHaveAccessibleName('语言 / Language');
  await expect(at('language')).toHaveValue('auto');
  await expect(at('quickHire')).toHaveText('Tutorial');
  await at('btnOpenCodex').click();
  for (const deck of ['office', 'commute', 'fit', 'food', 'fun']) {
    await page.click('#codexDeck [data-deck=' + deck + ']');
    await expect(at('codexGrid').locator('.card-item')).toHaveCount(
      deck === 'office' ? 58 : deck === 'commute' ? 28 : 38,
    );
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
  await at('practiceStart').tap();
  const play = async (name) => page.locator('.moCard.playable').filter({ hasText: name }).first().tap();
  await play('Break It Down');
  await page.tap('.moDesk.legal');
  for (const [lang, text] of [
    ['zh-CN', '拆分需求'],
    ['en', 'Break It Down'],
  ]) {
    await at('moMore').tap();
    await expect(at('moLanguage')).toHaveAccessibleName('语言 / Language');
    await at('moLanguage').selectOption(lang);
    const label = lang === 'en' ? 'English' : '简体中文';
    await expect(page.locator('#moMenu .languagePicker span')).toHaveText(label);
    await expect(page.locator('header .languagePicker span')).toHaveText(label);
    await expect(page.locator('.moCard[aria-pressed=true]')).toContainText(text);
    await expect(at('moFloor')).toContainText('张三');
    await expect(at('moPlay')).toBeEnabled();
  }
  await at('moPlay').tap();
  await expect(at('mobileFlow')).toContainText('Hand Off');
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
  await expect(at('endDesc')).toContainText('Combo!', {timeout:12000});
  await at('reviewMatch').tap();
  await at('queryLog').fill('break it down');
  await expect(page.locator('#book section')).toContainText('Break It Down');
  await page.reload();
  await expect(at('language')).toHaveValue('en');
  await expect(page.locator('header .languagePicker span')).toHaveText('English');
  await at('language').selectOption('zh-CN');
  await page.reload();
  await expect(at('quickHire')).toHaveText('新手教程');
  await expect(page.locator('header .languagePicker span')).toHaveText('简体中文');
  expect(errors).toEqual([]);
});

test('Desktop picker shows the selected language and restores its bilingual prompt on Auto', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1360, height: 840 });
  await page.route('https://unpkg.com/**', (route) => route.abort());
  await page.goto('/');
  const label = page.locator('header .languagePicker span');
  await expect(label).toHaveText('语言 / Language');
  for (const [lang, name] of [
    ['zh-CN', '简体中文'],
    ['en', 'English'],
    ['auto', '语言 / Language'],
  ]) {
    await page.selectOption('#language', lang);
    await expect(label).toBeVisible();
    await expect(label).toHaveText(name);
    await expect(page.locator('html')).toHaveAttribute('lang', lang === 'auto' ? 'en' : lang);
  }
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

test('All seven quick chats use full English lines, relocalize and leave typed text alone', async ({
  page,
}) => {
  await page.route('https://unpkg.com/**', (r) => r.abort());
  await page.goto('/');
  await page.fill('#nickInput', 'Jinx');
  await page.click('#btnCreateRoom');
  await page.tap('#lobbyChatSwitch');
  const chat = page.locator('#lobbyChatMsgs');
  const buttons = page.locator('#lobbyChatBox .emote-btn');
  await expect(buttons).toHaveText([
    'Let’s go! 🚀',
    'Tea’s on me 🧋',
    'Don’t dogpile me 😭',
    'Bravo! 👏',
  ]);
  for (const [i, line] of [
    'Let’s roll before someone books a meeting! 🚀',
    'First one out buys bubble tea! 🧋',
    'Don’t gang up on me. I’m just the intern! 😭',
    'That play deserves a raise! 👏',
  ].entries()) {
    await buttons.nth(i).click();
    await expect(chat.locator('.chat-msg').last()).toContainText(line);
  }
  await expect(chat).not.toContainText(/\p{Script=Han}/u);
  // Start a fresh AI match, just like the English 5v5 chat.
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await page.click('[data-mode=bot]');
  await page.click('[data-size="5"]');
  await page.click('#btnStartBot');
  await page.click('#ready');
  await page.click('[data-pick="0"]');
  await page.tap('#mobileChat');
  const plays = page.locator('#chatDock .emote-btn');
  const expected = [
    'Spare me! Go for whoever has the most Sanity! 🎯',
    'Nice play! That’s a wrap! 🔥',
    'Help! I’m one email away from a meltdown! 💀',
  ];
  for (const [i, line] of expected.entries()) {
    await plays.nth(i).tap();
    await expect(page.locator('#arenaChatMsgs')).toContainText(line);
  }
  await expect(page.locator('#arenaChatMsgs')).not.toContainText(/\p{Script=Han}/u);
  await page.tap('#hideChat');
  await page.tap('#moMore');
  await page.selectOption('#moLanguage', 'zh-CN');
  await page.tap('#mobileChat');
  await expect(page.locator('#arenaChatMsgs')).toContainText('好牌！直接带走🔥');
  await page.fill('#arenaChatInput', '快发车快发车！🚀');
  await page.tap('#btnArenaChatSend');
  await page.tap('#hideChat');
  await page.tap('#moMore');
  await page.selectOption('#moLanguage', 'en');
  await page.tap('#mobileChat');
  await expect(page.locator('#arenaChatMsgs')).toContainText('快发车快发车！🚀');
  for (const line of expected) await expect(page.locator('#arenaChatMsgs')).toContainText(line);
});
