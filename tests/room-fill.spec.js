import { test, expect } from '@playwright/test';

test.beforeEach(async ({ context, page }) => {
  await context.route('https://unpkg.com/**', (r) => r.abort());
  await page.goto('./');
  await page.fill('#nickInput', '房主甲');
});

test('5v5 单人建房补 9 位 AI，首位能行动，交接后顺序保持折叠', async ({ page }) => {
  await page.click('[data-size="5"]');
  await page.click('#btnCreateRoom');
  const start = page.locator('#btnHostStartGame');
  await expect(start).toBeDisabled();
  await page.click('#ready');
  await expect(start).toHaveText('开始对局 · 补 9 位 AI');
  await start.click();
  await page.click('[data-pick="0"]');
  await expect(page.locator('#bluePanel')).toBeVisible();
  await expect(page.locator('#redPanel')).toBeHidden();
  await page.click('#rightTitle');
  await expect(page.locator('#rightSeats .opp-seat')).toHaveCount(5);
  await expect(page.locator('#redPanel')).toBeVisible();
  await expect(page.locator('#bluePanel')).toBeHidden();
  const board = await page.locator('.tableau').boundingBox();
  const log = await page.locator('.log-box').boundingBox();
  const roster = await page.locator('.ranking').boundingBox();
  expect(roster.x + roster.width).toBeLessThan(board.x);
  expect(board.x + board.width).toBeLessThan(log.x);
  expect(Math.abs(board.y + board.height - roster.y - roster.height)).toBeLessThan(2);
  const order = page.locator('#deskFlow');
  await expect(order.locator('ol')).toBeHidden();
  await order.locator('button').click();
  await expect(order.locator('li')).toHaveCount(10);
  await expect(order.locator('[data-team="1"]')).toHaveCount(5);
  await expect(order.locator('[data-team="2"]')).toHaveCount(5);
  await expect(order.locator('li[aria-current]')).toHaveCount(1);
  await expect(order).toContainText('AI 卷王总监');
  await page.selectOption('#pace', '3');
  await expect(page.locator('#btnEndTurn')).toBeEnabled({ timeout: 15000 });
  await expect(order.locator('li[aria-current]')).toContainText('房主甲');
  await order.locator('button').click();
  await expect(order.locator('ol')).toBeHidden();
  await page.click('#btnEndTurn');
  await expect(order.locator('li[aria-current]')).toContainText('AI ');
  await expect(order.locator('ol')).toBeHidden();
  await order.locator('button').click();
  await expect(order.locator('ol')).toBeVisible();
});

test('2v2 房主、好友和观众，等待真人准备且观众不占位，三端顺序一致', async ({ page, context }) => {
  await page.click('[data-size="2"]');
  await page.click('#btnCreateRoom');
  await page.click('#ready');
  const code = await page.innerText('#roomCodeText');
  async function join(name, button) {
    const tab = await context.newPage();
    await tab.goto('./');
    await tab.fill('#nickInput', name);
    await tab.click('[data-mode=join]');
    await tab.fill('#joinCodeInput', code);
    await tab.click(button);
    await expect(page.locator('#hostRosterList')).toContainText(name);
    return tab;
  }
  const guest = await join('同事乙', '#btnJoinRoom');
  const viewer = await join('观众丙', '#btnSpecRoom');
  const start = page.locator('#btnHostStartGame');
  await expect(start).toBeDisabled();
  await guest.click('#ready');
  await expect(start).toHaveText('开始对局 · 补 2 位 AI');
  await guest.click('[data-shift=team]');
  await expect(start).toBeDisabled();
  await guest.click('#ready');
  await start.click();
  for (const tab of [page, guest]) await tab.click('[data-pick="0"]');
  const names = '#deskFlow li span';
  await expect(page.locator(names)).toHaveCount(4);
  const queue = await page.locator(names).allTextContents();
  expect(queue.slice(0, 2).sort()).toEqual(['同事乙', '房主甲'].sort());
  expect(queue.slice(2).sort()).toEqual(['AI 卷王总监', 'AI 需求产品经理'].sort());
  for (const tab of [guest, viewer]) await expect(tab.locator(names)).toHaveText(queue);
  await expect(viewer.locator('#spectatorBar')).toBeVisible();
});

test('手机普通 AI 局可横向查看并收起行动顺序，中英文切换保留操作', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.selectOption('#language', 'en');
  await page.click('[data-mode=bot]');
  await page.click('[data-size="5"]');
  await page.click('#btnStartBot');
  await page.click('[data-pick="0"]');
  const flow = page.locator('#mobileFlow');
  await expect(flow.locator('ol')).toBeHidden();
  await flow.locator('button').click();
  await expect(flow.locator('li')).toHaveCount(10);
  await expect(flow).toContainText('AI Overachiever');
  await expect(flow.locator('button')).toContainText('Turn order');
  expect(
    await flow.locator('ol').evaluate((e) => {
      e.scrollLeft = e.scrollWidth;
      return e.scrollLeft;
    }),
  ).toBeGreaterThan(0);
  const space = page.locator('#moSpace');
  const height = await space.evaluate((e) => e.clientHeight);
  await flow.locator('button').click();
  await expect(flow.locator('ol')).toBeHidden();
  expect(await space.evaluate((e) => e.clientHeight)).toBeGreaterThan(height);
  await page.click('#moMore');
  await page.selectOption('#moLanguage', 'zh-CN');
  await expect(page.locator('#moMenu')).toBeHidden();
  await expect(flow.locator('button')).toContainText('展开');
  await flow.locator('button').click();
  await expect(flow.locator('ol')).toBeVisible();
  await expect(page.locator('#moEnd')).toBeInViewport();
  await expect(page.locator('#moEnd')).toBeEnabled();
  await page.setViewportSize({ width: 360, height: 690 });
  await expect(page.locator('#moFloor .moStats').last()).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#moEnd')).toBeInViewport({ ratio: 1 });
});

test('单挑空席显示单数，准备后可直接补位', async ({ page }) => {
  await page.selectOption('#language', 'en');
  await page.click('[data-size="1"]');
  await page.click('#btnCreateRoom');
  await page.click('#ready');
  await expect(page.locator('#btnHostStartGame')).toHaveText('Start · Add 1 bot');
  await page.click('#btnHostStartGame');
  await page.click('[data-pick="0"]');
  await expect(page.locator('#deskFlow li')).toHaveCount(2);
  await expect(page.locator('#deskFlow')).toContainText('AI Overachiever');
});
