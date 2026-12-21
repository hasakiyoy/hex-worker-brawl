import { test, expect } from '@playwright/test';
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
test('2v2 公屏、队内密送、定向提及和观战隔离', async ({ context, page: host }) => {
  test.setTimeout(90000);
  await context.route('https://unpkg.com/**', (r) => r.abort());
  context.on('weberror', (err) => {
    throw err.error();
  });
  await context.addInitScript(() => {
    const send = BroadcastChannel.prototype.postMessage;
    window.teamPackets = [];
    BroadcastChannel.prototype.postMessage = function (msg) {
      if (msg.type?.includes('TEAM_CHAT')) window.teamPackets.push([this.name, msg]);
      return send.call(this, msg);
    };
  });
  const pages = [host];
  await host.goto('./');
  await host.fill('#nickInput', '蓝甲');
  await host.click('[data-size="2"]');
  await host.click('#btnCreateRoom');
  const code = await host.innerText('#roomCodeText');
  for (const name of ['红甲', '蓝乙', '红乙', '观众']) {
    const p = await context.newPage();
    await p.goto('./');
    await p.click('[data-mode=join]');
    await p.fill('#nickInput', name);
    await p.fill('#joinCodeInput', code);
    await p.click(name === '观众' ? '#btnSpecRoom' : '#btnJoinRoom');
    await expect(p.locator('#guestRosterBox')).toBeVisible();
    pages.push(p);
  }
  const [, red, blue, ally, viewer] = pages;
  const team = '#lobbyChatBox [data-channel=team]';
  for (const p of pages) {
    await expect(p.locator('#lobbyChatPanel')).toBeHidden();
    await expect(p.locator('#exitRoom')).toBeVisible();
  }
  for (const p of [red, viewer]) await p.tap('#lobbyChatSwitch');
  await expect(viewer.locator(team)).toBeHidden();
  await red.click(team);
  await red.fill('#lobbyChatInput', '小队密文测试');
  await red.click('#btnLobbyChatSend');
  await expect(ally.locator(team + ' b')).toHaveText('1');
  await expect(ally.locator('#lobbyChatSwitch b')).toHaveText('1');
  await ally.tap('#lobbyChatSwitch');
  await ally.click(team);
  await expect(ally.locator('#lobbyChatSwitch b')).toBeEmpty();
  await expect(ally.locator('#lobbyChatMsgs')).toContainText('小队密文测试');
  for (const other of [host, blue, viewer]) {
    await expect(other.locator('#lobbyChatMsgs')).not.toContainText('小队密文测试');
    await expect(other.locator(team + ' b')).toBeEmpty();
  }
  await red.fill('#lobbyChatInput', '傻。Ｂ');
  await red.click('#btnLobbyChatSend');
  await expect(red.locator('#toast')).toContainText('敏感词');
  await expect(ally.locator('#lobbyChatMsgs')).not.toContainText('傻。Ｂ');
  await red.click('#lobbyChatBox [data-channel=all]');
  await expect(red.locator('#lobbyChatInput')).toBeEmpty();
  await red.fill('#lobbyChatInput', '小队密文测试');
  await red.click('#btnLobbyChatSend');
  await expect(red.locator('#toast')).toContainText('请勿重复');
  await viewer.fill('#lobbyChatInput', '@蓝乙 准备好了吗');
  await viewer.press('#lobbyChatInput', 'Enter');
  await expect(blue.locator('#lobbyChatMsgs .mentioned')).toContainText('@蓝乙 准备好了吗');
  await expect(host.locator('#lobbyChatMsgs .mentioned')).toHaveCount(0);
  await expect(blue.locator('#lobbyChatSwitch b')).toHaveText('@1');
  for (const p of [red, viewer, ally]) await p.tap('#hideLobbyChat');
  await host.click('#startSelection');
  for (const p of pages.slice(0, 4)) await p.click('#ready');
  for (const p of pages.slice(0, 4)) await p.click('[data-pick="0"]');
  for (const p of pages) {
    await expect(p.locator('#mobileChat')).toBeVisible();
    await expect(p.locator('#chatDock')).toBeHidden();
    await p.tap('#mobileChat');
    await p.tap('#hideChat');
  }
  const squad = '#chatDock [data-channel=team]';
  await red.tap('#mobileChat');
  await red.tap(squad);
  await red.tap('#chatDock .chatAt');
  const options = red.locator('#chatDock .chatPicker button');
  await expect(options).toHaveCount(1);
  await expect(options).toContainText('红乙');
  await options.tap();
  await red.fill('#arenaChatInput', '先上护盾');
  await red.tap('#btnArenaChatSend');
  await expect(ally.locator('#mobileChat b')).toHaveText('@1');
  await ally.tap('#mobileChat');
  await expect(ally.locator(squad + ' b')).toHaveText('@1');
  await ally.tap(squad);
  await expect(ally.locator('#arenaChatMsgs .mentioned')).toContainText('红甲：@红乙 先上护盾');
  await expect(ally.locator('#mobileChat b')).toBeEmpty();
  await red.locator('#chatDock .emote-btn').first().tap();
  await expect(ally.locator('#arenaChatMsgs')).toContainText('别打我');
  for (const outsider of [host, blue, viewer]) {
    await expect(outsider.locator('#mobileChat b')).toBeEmpty();
    await outsider.tap('#mobileChat');
    if (outsider !== viewer) await outsider.tap(squad);
    else await expect(viewer.locator(squad)).toBeHidden();
    await expect(outsider.locator('#arenaChatMsgs')).not.toContainText(/先上护盾|别打我|小队密文测试/);
  }
  const requests = await red.evaluate(() => window.teamPackets);
  expect(requests).toHaveLength(3);
  expect(JSON.stringify(requests)).not.toMatch(/先上护盾|别打我|小队密文测试/);
  const deliveries = await host.evaluate(() => window.teamPackets);
  expect(deliveries).toHaveLength(6);
  const targets = requests[0][1].copies.map((c) => c.to);
  for (const [inbox, packet] of deliveries) {
    expect(targets).toContain(packet.targetId);
    expect(inbox.endsWith(':chat:' + packet.targetId)).toBeTruthy();
  }
  await blue.evaluate(() => window.dispatchEvent(new Event('offline')));
  await expect(blue.locator('#retryRoom')).not.toHaveClass(/hidden/);
  await blue.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(blue.locator('#retryRoom')).toHaveClass(/hidden/);
  if (!(await blue.isVisible('#chatDock'))) await blue.tap('#mobileChat');
  await blue.tap(squad);
  await blue.fill('#arenaChatInput', '重连成功');
  await blue.tap('#btnArenaChatSend');
  await expect(host.locator('#arenaChatMsgs')).toContainText('重连成功');
  await viewer.fill('#arenaChatInput', '观战可以发公屏');
  await viewer.tap('#btnArenaChatSend');
  await expect(host.locator('#chatDock [data-channel=all] b')).toHaveText('1');
  await host.tap('#chatDock [data-channel=all]');
  await expect(host.locator('#arenaChatMsgs')).toContainText('观战可以发公屏');
  await expect(host.locator('#arenaChatMsgs')).not.toContainText('重连成功');
});
