import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
async function lobby(page) {
  await page.route('https://unpkg.com/**', (route) => route.abort());
  await page.goto('/');
  await page.fill('#nickInput', 'Jinx');
  await page.click('#btnCreateRoom');
  await page.tap('#lobbyChatSwitch');
  return async (text) => {
    await page.fill('#lobbyChatInput', text);
    await page.click('#btnLobbyChatSend');
    const row = page.locator('#lobbyChatMsgs .chat-msg').filter({ hasText: text }).last();
    await expect(row).toBeVisible();
    return row;
  };
}
test('Manual chat translation is local, reversible and available without language packs for game phrases', async ({
  page,
}) => {
  await page.addInitScript(() => Object.defineProperty(window, 'Translator', { value: undefined }));
  const send = await lobby(page);
  const row = await send('I need healing! 💊');
  const action = row.locator('[data-translate-to=zh]');
  await expect(action).toHaveText('译成中文');
  await expect(row.locator('.chatTranslation')).toBeHidden();
  await page.fill('#lobbyChatInput', '草稿');
  await action.tap();
  await expect(row).toContainText('I need healing! 💊');
  await expect(row.locator('.chatTranslation')).toHaveText('我需要治疗！ 💊');
  await expect(page.locator('#lobbyChatInput')).toHaveValue('草稿');
  await page.selectOption('#language', 'en');
  await expect(action).toHaveText('Hide');
  await expect(row.locator('.chatTranslation')).toHaveText('我需要治疗！ 💊');
  await action.tap();
  await expect(row.locator('.chatTranslation')).toBeHidden();
  const zh = await send('先打老板！');
  await zh.locator('[data-translate-to=en]').tap();
  await expect(zh.locator('.chatTranslation')).toHaveText('Attack the boss first!');
  const emoji = await send('🎯🎉');
  await expect(emoji.locator('button')).toHaveCount(0);
  const free = await send('An unusual line about Monday deadlines');
  await free.locator('[data-translate-to=zh]').tap();
  await expect(free.locator('.chatTranslation')).toContainText('unavailable');
  await expect(free.locator('.chatTranslation button')).toContainText('Google Translate');
  expect(page.context().pages().length).toBe(1);
  await page.locator('#lobbyChatBox .emote-btn').first().tap();
  await expect(page.locator('#lobbyChatMsgs .chat-msg').last()).toContainText('Let’s roll');
  await expect(page.locator('#lobbyChatMsgs .chat-msg').last().locator('.chatTranslate')).toHaveCount(0);
});

test('Simulated device API waits for a click, reuses a translation and renders plain text', async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.calls = [];
    Object.defineProperty(window, 'Translator', {
      value: {
        create: async ({ sourceLanguage, targetLanguage }) => ({
          async translate(text) {
            window.calls.push([sourceLanguage, targetLanguage, text]);
            return '<b>周一再开会</b>';
          },
        }),
      },
    });
  });
  const send = await lobby(page);
  const row = await send('Can we postpone the meeting until Monday?');
  const action = row.locator('[data-translate-to=zh]');
  expect(await page.evaluate(() => window.calls)).toEqual([]);
  await action.tap();
  await expect(row.locator('.chatTranslation')).toHaveText('<b>周一再开会</b>');
  await expect(row.locator('.chatTranslation b')).toHaveCount(0);
  await action.tap();
  await action.tap();
  expect(await page.evaluate(() => window.calls)).toEqual([
    ['en', 'zh', 'Can we postpone the meeting until Monday?'],
  ]);
});
