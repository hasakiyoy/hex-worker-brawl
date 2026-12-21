import { test, expect } from '@playwright/test';
test.beforeEach(async ({ page, context }) => {
  await context.route('https://unpkg.com/**', (r) => r.abort());
  await page.goto('./');
});
test('房主开始后全员切入独立选角页，保留聊天和房间状态，观战者只看进度', async ({
  page: host,
  context,
}) => {
  await host.setViewportSize({ width: 1366, height: 768 });
  await host.click('#btnCreateRoom');
  const code = await host.innerText('#roomCodeText');
  const join = async (watch) => {
    const p = await context.newPage();
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto('./');
    await p.click('[data-mode=join]');
    await p.fill('#joinCodeInput', code);
    await p.click(watch ? '#btnSpecRoom' : '#btnJoinRoom');
    await expect(p.locator('#guestRosterBox')).toBeVisible();
    return p;
  };
  const guest = await join(false),
    viewer = await join(true);
  await guest.selectOption('#language', 'en');
  await guest.click('#lobbyChatSwitch');
  await guest.fill('#lobbyChatInput', 'Ready for work!');
  await guest.click('#hideLobbyChat');
  await expect(host.locator('#selectionView')).toBeHidden();
  await host.click('#startSelection');
  for (const p of [host, guest, viewer]) {
    await expect(p.locator('#lobbyView')).toBeHidden();
    await expect(p.locator('#selectionView')).toBeVisible();
    await expect(p.locator('#pickCode')).toHaveText(code);
    await expect(p.locator('#selectionCount')).toHaveText('0 / 2');
    await expect(p.locator('#selectionView #exitRoom')).toBeVisible();
  }
  await expect(viewer.locator('#ready')).toBeHidden();
  await expect(viewer.locator('#watchPicks')).toBeVisible();
  await expect(viewer.locator('#roomJobs button')).toHaveCount(0);
  await expect(guest.locator('#pickTitle')).toHaveText('Pick your role');
  await guest.click('#lobbyChatSwitch');
  await expect(guest.locator('#lobbyChatInput')).toHaveValue('Ready for work!');
  await guest.click('#btnLobbyChatSend');
  await guest.click('#hideLobbyChat');
  await expect(host.locator('#lobbyChatMsgs')).toContainText('Ready for work!');
  await guest.click('[data-room-role=c_storm]');
  await expect(guest.locator('#pickName')).toHaveText('Project Manager');
  await guest.click('#ready');
  await expect(viewer.locator('#selectionCount')).toHaveText('1 / 2');
  await expect(host.locator('#hostRosterList')).toContainText('项目经理');
  await guest.click('[data-room-role=qa]');
  await expect(host.locator('#selectionCount')).toHaveText('0 / 2');
  await guest.click('#ready');
  await host.click('[data-room-role=qa]');
  await host.click('#ready');
  for (const p of [host, guest, viewer]) {
    await expect(p.locator('#arenaView')).toBeVisible({ timeout: 9000 });
    await expect(p.locator('#selectionView')).toBeHidden();
  }
});
test('选角页在窄屏也能确认，退出、重新建房时控件只出现一次', async ({ page }) => {
  for (const width of [320, 390, 1366]) {
    await page.setViewportSize({ width, height: width === 320 ? 640 : 768 });
    await page.click('#btnCreateRoom');
    await page.click('#startSelection');
    await expect(page.locator('#roomJobs button')).toHaveCount(12);
    await expect(page.locator('#randomJob')).toHaveAttribute('aria-pressed', 'true');
    await page.click('[data-room-role=c_storm]');
    await expect(page.locator('#pickSkill')).toHaveText('乱流快递');
    await expect(page.locator('#pickArt svg')).toBeVisible();
    await expect(page.locator('#jobDesc')).toContainText('每回合');
    await expect(page.locator('#ready')).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.click('#randomJob');
    await expect(page.locator('#pickSpotlight #pickName')).toHaveText('随机角色');
    await page.click('#exitRoom');
    await expect(page.locator('#selectionView')).toBeHidden();
    await expect(page.locator('#lobbyView .nick-row + #shiftBox')).toBeVisible();
    await expect(page.locator('#lobbyView #profileOpen')).toBeVisible();
    await expect(page.locator('#lobbyView #lobbyChatBox')).toHaveCount(1);
  }
});
