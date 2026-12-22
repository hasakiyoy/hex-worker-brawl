import { test, expect } from '@playwright/test';
async function tutorialExit(page, touch = false) {
  const deck = () => page.evaluate(async () => {
    const me = (await import('/src/game/match.js')).getMe();
    return [me.deck, me.shift];
  });
  const previous = await deck();
  const act = (selector) => touch ? page.tap(selector) : page.click(selector);
  await act('#continueWithDeck');
  await expect(page.locator('#selectionView.solo #roomJobs button')).toHaveCount(12);
  await expect(page.locator('#hexModal')).toBeHidden();
  await expect(page.locator('#selectionCount')).toBeHidden();
  await expect(page.locator('#soloShift')).toHaveText('自由抽牌');
  expect(await deck()).toEqual(previous);
  await act('[data-room-role=qa]');
  await expect(page.locator('#pickSkill')).toHaveText('回归测试');
  await act('#ready');
  await expect(page.locator('#hexGrid [data-pick]')).toHaveCount(3);
  await expect(page.locator('#draftRoleName')).toHaveText('测试工程师');
  expect(await deck()).toEqual(previous);
}

test.beforeEach(async ({ context, page }) => {
  await context.route('https://unpkg.com/**', (route) => route.abort());
  context.on('weberror', (error) => {
    throw error.error();
  });
  await page.goto('./');
});
test('手机和桌面的好友开黑、随机匹配和新手教程同排等高', async ({ page }) => {
  for (const width of [390, 1366]) {
    await page.setViewportSize({ width, height: 844 });
    const button = page.locator('#entryActions #friends + #randomMatch');
    await expect(button).toBeInViewport();
    const friends = await page.locator('#friends').boundingBox();
    const queue = await button.boundingBox();
    const tutorial = page.locator('#entryActions #randomMatch + #quickHire');
    await expect(tutorial).toHaveText('新手教程');
    const guide = await tutorial.boundingBox();
    expect(guide.x).toBeGreaterThan(queue.x + queue.width);
    expect(guide.y).toBe(queue.y);
    expect(guide.height).toBe(queue.height);
    expect(friends.height).toBe(queue.height);
    expect(queue.x).toBeGreaterThan(friends.x + friends.width);
    expect(Math.abs(queue.y - friends.y)).toBeLessThan(2);
    await button.click();
    await expect(page.locator('#queueDialog')).toBeVisible();
    await page.locator('#cancelQueue').click();
  }
});
test('手机图鉴可搜索各主题', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('#btnOpenCodex');
  for (const key of ['office', 'commute', 'fit', 'fun', 'food']) {
    await page.click('#codexDeck [data-deck="' + key + '"]');
    await expect(page.locator('#codexGrid .card-item')).toHaveCount(
      key === 'office' ? 58 : key === 'commute' ? 28 : 38,
    );
  }
  await page.fill('#findCard', '光盘');
  await expect(page.locator('#codexGrid')).toContainText('最后一只煎饺');
});
test('AI 托管、收回、交接与对局历史', async ({ page }) => {
  await page.click('[data-mode=bot]');
  await page.click('[data-shift=team]');
  await page.click('[data-size="1"]');
  await page.click('#btnStartBot');
  await page.click('#ready');
  await page.click('[data-pick="0"]');
  await expect(page.locator('#score')).toContainText('打工人的一天');
  await page.click('#autoPlay');
  await expect(page.locator('#autoPlay')).toHaveText('收回托管');
  await page.click('#autoPlay');
  await page.click('#btnEndTurn');
  await expect(page.locator('#btnEndTurn')).toBeEnabled({ timeout: 15000 });
  await page.click('#battleMore');
  await page.click('#records');
  await expect(page.locator('#book')).toContainText('收回操作');
  await page.reload();
  await page.click('#profileOpen');
  await page.click('#past');
  await expect(page.locator('#book')).toContainText('打工人的一天');
});
test('房主、玩家及观战页同步牌组和手牌操作', async ({ page: host, context }) => {
  await expect(host.locator('#deckHeading')).toContainText('打工人的一天');
  await host.click('[data-size="1"]');
  await host.click('#btnCreateRoom');
  const code = await host.innerText('#roomCodeText');
  async function join(button) {
    const tab = await context.newPage();
    await tab.goto('./');
    await tab.click('[data-mode=join]');
    await expect(tab.locator('#deckHeading')).toContainText('打工人的一天');
    await tab.fill('#joinCodeInput', code);
    await tab.click(button);
    return tab;
  }
  const guest = await join('#btnJoinRoom');
  await expect(guest.locator('#waitingTitle')).toBeVisible();
  await host.click('#startSelection');
  await host.click('#ready');
  await guest.click('#ready');
  for (const tab of [host, guest]) await tab.click('[data-pick="0"]');
  const viewer = await join('#btnSpecRoom');
  await expect(viewer.locator('#spectatorBar')).toBeVisible();
  for (const tab of [host, guest, viewer])
    await expect(tab.locator('#score')).toContainText('打工人的一天');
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
  await expect(guest.locator('#score')).toContainText('打工人的一天');
});

test.describe('触摸屏', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('手机多人棋盘和总监主位可选目标，底部操作留在视口', async ({ page }) => {
    for (const [scene, size, n] of [
      ['day', 5, 10],
      ['night', 5, 10],
      ['review', 5, 10],
      ['review', 6, 6],
    ]) {
      await page.tap('[data-scene-choice=' + scene + ']');
      await page.tap('[data-mode=bot]');
      await page.tap('[data-size="' + size + '"]');
      await page.tap('[data-shift=fire]');
      await page.tap('#btnStartBot');
      await page.tap('#ready');
      await page.tap('[data-pick="0"]');
      await expect(page.locator('.moDesk')).toHaveCount(n);
      await expect(page.locator('.moDesk.myStation .myTag')).toHaveText('我');
      if (size === 5) {
        const widths = await page
          .locator('.moDesk')
          .evaluateAll((seats) => seats.map((s) => s.offsetWidth));
        expect(Math.min(...widths)).toBeGreaterThan(105);
        expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1);
        const me = await page.locator('.moDesk.myStation').boundingBox();
        expect(Math.abs(me.x + me.width / 2 - 195)).toBeLessThan(5);
      }
      if (size === 6) await expect(page.locator('.moDesk[data-chief]')).toHaveCount(1);
      await page.locator('.moCard.playable', { hasText: '拆分需求' }).tap();
      await expect(page.locator('.moDesk.legal')).toHaveCount(5);
      await page.locator('.moDesk.legal').first().tap();
      for (const id of ['#moPlay', '#moEnd', '#moCards'])
        await expect(page.locator(id)).toBeInViewport({ ratio: 0.95 });
      await page.tap('#moPlay');
      await expect(page.locator('#moFloor')).toContainText('待办 1/4');
      await page.tap('#moEnd');
      await expect(page.locator('#moEnd')).toBeDisabled();
      await page.tap('#moMore');
      await page.tap('#moMenu [data-action=quit]');
    }
  });
  test('手机新手教程：打牌、合成、下班健身，退出恢复原选择', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('[data-identity]')).toHaveCount(0);
    await page.tap('#profileOpen');
    await page.tap('#titleShelf');
    await expect(page.locator('[data-wear]:disabled')).toHaveCount(3);
    await page.tap('#closeTitles');
    await page.tap('#profileClose');
    await page.tap('[data-shift=team]');
    await page.tap('#showScene');
    await page.tap('[data-preview-choice=night]');
    await page.tap('#useScene');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'night');
    await page.tap('#quickHire');
    await page.tap('#practiceStart');
    const hint = page.locator('#mobileFlow');
    await expect(hint).toContainText('打出第一张牌');
    await expect(hint).not.toContainText('合成');
    await expect(page.locator('#chatDock')).toBeHidden();
    await page.tap('#mobileChat');
    await expect(page.locator('#chatDock')).toBeVisible();
    await page.tap('#mobileChat');
    // Both training seats are project managers. Each first play grants 2 Shield and applies 1 Overtime.
    for (let i = 1; i <= 2; i++) {
      if (i === 2) await expect(hint).toContainText('自动合成');
      await page.locator('.moCard.playable', { hasText: '拆分需求' }).tap();
      await expect(page.locator('#moPlay')).toBeDisabled();
      await page.tap('.moDesk.legal');
      await page.tap('#moPlay');
      await expect(page.locator('[data-desk="1"] .moStats .seatSanity')).toContainText(
        i === 1 ? '39' : '35',
      );
      await page.tap('#moEnd');
    }
    for (const name of ['准点下班', '去健身']) {
      await page.locator('.moCard.playable', { hasText: name }).tap();
      await page.tap('#moPlay');
    }
    await expect(hint).toContainText('联动成功');
    await expect(page.locator('[data-desk="0"] .moStats .seatShield')).toHaveText('8');
    await page.tap('#moEnd');
    await expect(page.locator('#endDesc')).toContainText('38 比 33');
    await expect(page.locator('#titleReward')).toContainText('准点下班侠');
    await page.tap('#btnRematch');
    await expect(hint).toContainText('打出第一张牌');
    await page.tap('#moMore');
    await page.tap('#moMenu [data-action=quit]');
    const role = () => page.evaluate(async () => (await import('/src/ui/lobby.js')).chosenRole());
    const beforeTitle = await role();
    await page.tap('#profileOpen');
    await page.tap('#titleShelf');
    await expect(page.locator('#titlesCount')).toContainText('1 / 3');
    await page.tap('[data-wear=clock]');
    await expect(page.locator('[data-wear=clock]')).toHaveText('摘下');
    await page.tap('#closeTitles');
    await page.tap('#profileClose');
    expect(await role()).toEqual(beforeTitle);
    await expect(page.locator('[data-shift=team]')).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(page.locator('#wornTitle')).toHaveText('准点下班侠');
    await page.tap('#profileOpen');
    await page.tap('#titleShelf');
    await page.tap('[data-wear=clock]');
    await page.tap('#closeTitles');
    await page.tap('#profileClose');
    await page.reload();
    await expect(page.locator('#wornTitle')).toHaveText('1 / 3');
  });

  test('教学出牌后按可出手牌提示，手动交接后才轮到陪练', async ({ page }) => {
    await page.tap('#quickHire');
    await page.tap('#practiceStart');
    const body = page.locator('#mobileFlow .coachBody');
    const end = page.locator('#moEnd');
    await expect(end).toHaveText('交接工作');
    const noCard = (mana) => `还剩 ${mana} 点咖啡因，当前没有可出的牌。点『交接工作』让对手行动。`;
    for (const remaining of [0, 1]) {
      await page.tap('.moCard.playable');
      await page.tap('.moDesk.legal');
      await page.tap('#moPlay');
      await expect(body).toContainText(noCard(remaining));
      await expect(end).toBeEnabled();
      await end.tap();
      await expect(body).toContainText('陪练行动中');
      await expect(end).toBeDisabled();
    }
    await page.locator('.moCard.playable', { hasText: '准点下班' }).tap();
    await page.tap('#moPlay');
    await expect(body).toContainText('现在打『去健身』，额外获得 3 点护盾');
    await expect(body).not.toContainText('交接工作');
    await expect(page.locator('.moCard.playable')).toHaveCount(1);
    await page.tap('.moCard.playable');
    await page.tap('#moPlay');
    await expect(body).toContainText('联动成功，额外 +3 护盾。现在点『交接工作』');
    await expect(page.locator('#moActor')).toHaveText('你的回合');
    await end.tap();
    await expect(body).toContainText('陪练行动中');
    await expect(page.locator('#endDesc')).toContainText('38 比 33');
    await page.tap('#btnBackLobby');
    await expect(page.locator('#quickHire')).toBeVisible();
  });

  test('折叠教学不自动展开，保留升星手牌结束后仅带牌组进入普通 1v1', async ({ page }) => {
    // Pick a different agenda to distinguish it from the tutorial.
    await page.tap('[data-shift=fire]');
    await page.tap('#quickHire');
    await page.tap('#practiceStart');
    await page.tap('#mobileFlow .coachLine button');
    await page.tap('.moCard.playable');
    await page.tap('.moDesk.legal');
    await page.tap('#moPlay');
    await expect(page.locator('#mobileFlow .coachBody')).toHaveCount(0);
    await page.tap('#moEnd');
    await expect(page.locator('.moCard.star.playable')).toHaveCount(1);
    await page.tap('#moEnd');
    await page.locator('.moCard.playable', { hasText: '准点下班' }).tap();
    await page.tap('#moPlay');
    await expect(page.locator('.moCard.star')).toHaveCount(1);
    await expect(page.locator('#moFloor')).toContainText('免打扰');
    await expect(page.locator('#mobileFlow .coachLine button')).toHaveText('展开提示');
    const handIds = () => page.evaluate(async () => {
      const { getMe } = await import('/src/game/match.js');
      return getMe().hand.map((c) => c.uid);
    });
    const oldIds = await handIds();
    await page.tap('#moEnd');
    await page.tap('#skipLinkDialog [value=skip]');
    const go = page.getByRole('button', { name: '用这套牌挑战 AI' });
    await expect(go).toBeInViewport();
    await tutorialExit(page, true);
    // Check the fresh deal before any ordinary augment can change HP, mana or hand.
    await expect(page.locator('#hexModal')).toBeVisible();
    await expect(page.locator('#moRound')).toHaveText('第 1 轮');
    await expect(page.locator('#moMode')).toHaveText('打工人的一天');
    await expect(page.locator('.moDesk')).toHaveCount(2);
    await expect(page.locator('[data-desk="0"] .moStats .seatSanity')).toContainText('42');
    await expect(page.locator('[data-desk="0"] .moStats .seatShield')).toHaveText('0');
    await expect(page.locator('[data-desk="0"] .moStatus')).toHaveCount(0);
    await expect(page.locator('#moWallet')).toContainText('1/1');
    await expect(page.locator('#moWallet')).toContainText('3 金');
    // A fresh deal may legitimately include the same title or 准点下班追晚霞.
    expect(oldIds.length).toBeGreaterThan(0);
    expect((await handIds()).filter((uid) => oldIds.includes(uid))).toEqual([]);
    await expect(
      page
        .locator('.moCard > b')
        .filter({ hasText: /^[01]$/ })
        .first(),
    ).toBeAttached();
    await expect(page.locator('.guideBox')).toHaveCount(0);
    await page.tap('[data-pick="0"]');
    await expect(page.locator('#moEnd')).toHaveText('交接工作');
    await expect(page.locator('#mobileFlow .orderBox li')).toHaveCount(2);
    await expect(page.locator('#moFloor')).not.toContainText('陪练小周');
    await expect(page.locator('#moFloor .openingPrompt')).toContainText('亮起的牌可以打，点对手可换目标');
    await expect(page.locator('.turnClock:visible')).toHaveCount(0);
    await expect(page.locator('#moEnd')).toBeDisabled();
    await page.tap('#moFloor [data-start-turn]');
    await expect(page.locator('#moDock .turnClock')).toHaveText('◷ 15s');
    await page.tap('#moEnd');
    await expect(page.locator('#moEnd')).toBeEnabled({ timeout: 15000 });
    await expect(page.locator('#moRound')).toHaveText('第 2 轮');
    await expect(page.locator('.openingPrompt')).toHaveCount(0);
    await expect(page.locator('.guideBox')).toHaveCount(0);
    await page.tap('#moMore');
    await page.tap('#moMenu [data-action=quit]');
    await expect(page.locator('[data-shift=fire]')).toHaveAttribute('aria-pressed', 'true');
  });

  test('手机好友开黑：独立安排、准备、佩戴称号、行动顺序、公屏与旁观', async ({
    page: host,
    context,
  }) => {
    async function seat(name, btn) {
      const tab = btn ? await context.newPage() : host;
      if (btn) await tab.goto('./');
      await tab.setViewportSize({ width: 390, height: 844 });
      await tab.fill('#nickInput', name);
      await tab.tap('#friends');
      if (btn) await tab.tap('[data-mode=join]');
      if (!btn) {
        await tab.evaluate(() => {
          for (const key of ['clock', 'ppt']) localStorage.setItem('hex.titles.v1.' + key, '1');
        });
      }
      if (btn !== '#btnSpecRoom') {
        await tab.tap('#profileOpen');
        await tab.tap('#titleShelf');
        await tab.tap(btn ? '[data-wear=ppt]' : '[data-wear=clock]');
        await tab.tap('#closeTitles');
        await tab.tap('#profileClose');
      }
      if (btn) {
        await tab.fill('#joinCodeInput', await host.innerText('#roomCodeText'));
        await tab.tap(btn);
      } else {
        await tab.tap('[data-size="1"]');
        await tab.tap('#btnCreateRoom');
      }
      return tab;
    }
    await seat('房主甲');
    const guest = await seat('队员乙', '#btnJoinRoom');
    await expect(guest.locator('#waitingTitle')).toBeVisible();
    await host.tap('#startSelection');
    const count=host.locator('#selectionCount');
    await guest.tap('#ready');
    await expect(count).toHaveText('1 / 2');
    await expect(host.locator('#hostRosterList')).toContainText('准点下班侠');
    await guest.tap('[data-shift=team]');
    await expect(count).toHaveText('0 / 2');
    await expect(host.locator('#hostRosterList')).toContainText('协作流');
    await guest.tap('#ready');
    await expect(guest.locator('#profileOpen')).toBeHidden();
    await expect(host.locator('#hostRosterList')).toContainText('PPT 战神');
    await expect(guest.locator('[data-shift=team]')).toHaveAttribute('aria-pressed', 'true');
    await host.tap('[data-shift=fire]');
    await expect(host.locator('#ready')).toHaveAttribute('aria-pressed', 'false');
    await host.tap('#ready');
    await expect(host.locator('#workStart')).toBeVisible();
    for (const tab of [host, guest]) {
      await expect(tab.locator('.dayTip')).toHaveCount(3);
      await tab.tap('[data-pick="0"]');
    }
    const viewer = await seat('旁观丙', '#btnSpecRoom');
    for (const tab of [host, guest, viewer]) {
      await expect(tab.locator('#mobileFlow li')).toHaveCount(2);
      await expect(tab.locator('.moId')).toHaveCount(2);
      await expect(tab.locator('#moFloor')).not.toContainText('随机身份');
      for (const name of ['房主甲', '队员乙']) {
        const badge = (p) => p.locator('.moDesk', { hasText: name }).locator('.moId');
        await expect(badge(tab)).toHaveText(name === '房主甲' ? '准点下班侠' : 'PPT 战神');
      }
      await tab.tap('#openOffice [data-action=effects]');
      await expect(tab.locator('#statusList article', { hasText: '队员乙' })).toContainText(
        '打工人的一天',
      );
      await expect(tab.locator('#statusList article', { hasText: '房主甲' })).toContainText(
        '打工人的一天',
      );
      await tab.tap('#statusDialog button');
    }
    await expect(viewer.locator('.moCard.playable,.moDesk.legal')).toHaveCount(0);
    await expect(viewer.locator('#moPlay')).toBeHidden();
    await viewer.tap('#mobileChat');
    await viewer.fill('#arenaChatInput', '看见工位了');
    await viewer.tap('#btnArenaChatSend');
    await expect(host.locator('#mobileChat b')).not.toBeEmpty();
    await host.tap('#mobileChat');
    await expect(host.locator('#arenaChatMsgs')).toContainText('看见工位了');
    await host.tap('#hideChat');
    if (await guest.isEnabled('#moEnd')) await guest.tap('#moEnd');
    await expect(host.locator('#moActor')).toContainText('轮到你了');
    await host.locator('.moCard.playable', { hasText: '拆分需求' }).tap();
    await host.tap('.moDesk.legal');
    await host.tap('#moPlay');
    for (const tab of [host, guest, viewer])
      await expect(tab.locator('#moFloor')).toContainText('待办 1/4');
    await host.tap('#moEnd');
    await expect(guest.locator('#moActor')).toContainText('轮到你了');
    await expect(viewer.locator('#moActor')).not.toContainText('轮到你了');
  });
});

test('桌面端三种棋盘保留目标、手牌与交接操作，含 5v5 和总监战', async ({ page }) => {
  for (const [scene, size, n] of [
    ['day', 1, 2],
    ['night', 5, 10],
    ['review', 6, 6],
  ]) {
    await page.click('[data-scene-choice=' + scene + ']');
    await page.click('[data-mode=bot]');
    await page.click('[data-size="' + size + '"]');
    await page.click('[data-shift=fire]');
    await page.click('#btnStartBot');
    await page.click('#ready');
    await page.click('[data-pick="0"]');
    await expect(page.locator('.pawn')).toHaveCount(n);
    if (size === 6) await expect(page.locator('.pawn[data-chief]')).toHaveCount(1);
    await page.locator('.pawn.aim').click();
    await page.locator('#handRow .card-item', { hasText: '拆分需求' }).click();
    await expect(page.locator('.ranking #meStatusStrip')).toContainText('待办 1/4');
    const latest = page.locator('#field button.playedCard');
    await expect(latest).toContainText('拆分需求');
    await latest.click();
    await expect(page.locator('#cardReview')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.click('#btnEndTurn');
    await expect(page.locator('#btnEndTurn')).toBeDisabled();
    await page.click('#battleMore');
    await page.click('#quit');
  }
});

test('Driver.js 只引导入职操作，允许跳过、恢复和直接操作', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('#quickHire');
  await page.click('#practiceStart');
  const tip = page.locator('.shiftTour');
  await expect(tip).toContainText('实战练习');
  await expect(tip).toContainText('拆分需求');
  await page.click('.moCard.playable');
  await expect(tip).toContainText('锁定本次目标');
  await page.click('.moDesk.legal');
  await expect(tip).toContainText('确认');
  await tip.locator('.driver-popover-close-btn').click();
  await expect(tip).toHaveCount(0);
  await page.click('#moPlay');
  await expect(tip).toHaveCount(0);
  await page.click('#mobileFlow .coachLine button');
  await expect(tip).toContainText('交接工作');
  await page.click('#moEnd');
  await expect(tip).toContainText('合成');
  await page.click('#moMore');
  await page.click('#moMenu [data-action=quit]');
  await expect(tip).toHaveCount(0);
  await expect(page.locator('#quickHire')).toBeVisible();
});

test('教程接普通 AI：关动画仍显示原文和战报实扣，点击后才开始计时', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
  await page.click('#quickHire');
  await page.click('#practiceStart');
  await page.locator('#deskFlow button').first().click();
  for (const name of ['拆分需求', '拆分需求', '准点下班', '去健身']) {
    if (name === '拆分需求') await page.click('#field .pawn.aim');
    await page.locator('#handRow .card-name', { hasText: name }).first().click();
    if (name !== '准点下班') await page.click('#btnEndTurn');
    if (name === '拆分需求') await expect(page.locator('#btnEndTurn')).toBeEnabled({ timeout: 8000 });
  }
  await tutorialExit(page);
  await expect(page.locator('#hexModal')).toBeVisible();
  await expect(page.locator('.turnClock:visible')).toHaveCount(0);
  await page.click('[data-pick="0"]');
  const start = page.locator('#field [data-start-turn]');
  await expect(start).toBeInViewport();
  await expect(page.locator('#btnEndTurn')).toBeDisabled();
  await expect(page.locator('#handRow .card-item:not(.disabled)').first()).toBeVisible();
  await page.click('#field .pawn.aim');
  await expect(page.locator('.turnClock:visible')).toHaveCount(0);
  await start.click();
  await expect(page.locator('.turnClock:visible')).toHaveText('◷ 15s');
  // Vite fixture: change only the deal, perks and shield, never the report or the displayed result.
  await page.evaluate(async () => {
    const { game } = await import('/src/session.js');
    const { shifts } = await import('/src/data/day.js');
    const { makeCard } = await import('/src/game/cards.js');
    const { renderArena } = await import('/src/ui/arena.js');
    const [me, foe] = game.match.players;
    me.hand = [makeCard(shifts.fire.cards.find((c) => c.id === 'day_task'), 2)];
    me.role = 'sre';
    me.augments = [];
    foe.augments = [];
    foe.shield = 2;
    renderArena();
  });
  await page.click('#field .pawn.aim');
  await page.click('#handRow .card-item');
  const face = page.locator('#field .playedCard');
  await expect(face.locator('.playTitle')).toHaveText('拆分需求★');
  await expect(face.locator('.playRules')).toHaveText('单体心态 −5，待办 +2');
  await expect(face.locator('.playOutcome strong')).toHaveText('护盾 −2｜心态 −3');
  await expect(face.locator('.playOutcome')).toBeInViewport();
  await expect(page.locator('#btnEndTurn')).toBeEnabled();
  await page.setViewportSize({ width: 390, height: 844 });
  const mobile = page.locator('#moFloor .playedCard');
  await expect(mobile.locator('.playRules')).toHaveText('单体心态 −5，待办 +2');
  await expect(mobile.locator('.playOutcome strong')).toHaveText('护盾 −2｜心态 −3');
  await expect(mobile.locator('.playOutcome')).toBeInViewport();
});

test('工牌昵称固定在今日安排前，随机和档案同排且不会挤出窄屏', async ({ page }) => {
  const nick = page.locator('#nickInput');
  await nick.fill('项目验收测试员');
  for (const width of [1366, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    for (const mode of ['join', 'bot', 'host']) {
      await page.click('[data-mode=' + mode + ']');
      await expect(nick).toHaveValue('项目验收测试员');
      await expect(page.locator('#deckRule + .nick-row + #shiftBox')).toBeVisible();
      const field = await nick.boundingBox();
      const roll = await page.locator('#shuffleNick').boundingBox();
      const profile = await page.locator('#profileOpen').boundingBox();
      const agenda = await page.locator('#shiftBox').boundingBox();
      expect(field.x + field.width).toBeLessThanOrEqual(roll.x);
      expect(roll.x + roll.width).toBeLessThan(profile.x);
      expect(roll.y).toBe(profile.y);
      expect(profile.x + profile.width).toBeLessThanOrEqual(width);
      expect(profile.y + profile.height).toBeLessThan(agenda.y);
    }
  }
});

test('大厅只有档案入口，进房保留昵称、准备和聊天，离开后恢复个人功能', async ({
  page: host,
  context,
}) => {
  await host.setViewportSize({ width: 390, height: 844 });
  const guest = await context.newPage();
  await guest.goto('./');
  await guest.selectOption('#language', 'en');
  for (const p of [host, guest]) {
    await expect(p.locator('#profileOpen')).toBeVisible();
    await expect(p.locator('#titleShelf')).toBeHidden();
    await expect(p.locator('#past')).toBeHidden();
  }
  await host.click('#btnCreateRoom');
  await guest.click('[data-mode=join]');
  await guest.fill('#joinCodeInput', await host.innerText('#roomCodeText'));
  await guest.click('#btnJoinRoom');
  await expect(guest.locator('#waitingTitle')).toHaveText('Waiting for the host to start');
  await host.click('#startSelection');
  for (const p of [host, guest]) {
    await expect(p.locator('#lobbyChatBox')).toBeVisible();
    await expect(p.locator('#profileOpen')).toBeHidden();
    await expect(p.locator('#myProfile')).toBeHidden();
    await expect(p.locator('.nick-row #nickInput')).toBeVisible();
    await expect(p.locator('.nick-row + #shiftBox')).toBeVisible();
    await expect(p.locator('.roster-box:visible + #preparation #ready')).toBeVisible();
    const name = await p.inputValue('#nickInput');
    await p.click('#shuffleNick');
    await expect(p.locator('#nickInput')).not.toHaveValue(name);
    if(p===guest) await p.click('#ready');
  }
  await expect(host.locator('#selectionCount')).toHaveText('1 / 2');
  await guest.click('#lobbyChatSwitch');
  await guest.fill('#lobbyChatInput', 'hello');
  await guest.click('#btnLobbyChatSend');
  await expect(host.locator('#lobbyChatSwitch b')).toHaveText('1');
  await expect(host.locator('#lobbyChatPanel')).toBeHidden();
  await host.click('#lobbyChatSwitch');
  await expect(host.locator('#lobbyChatMsgs')).toContainText('hello');
  await expect(host.locator('#lobbyChatSwitch b')).toBeEmpty();
  for (const p of [host,guest]) await p.click('#hideLobbyChat');
  for (const p of [guest, host]) {
    await p.click('#exitRoom');
    await expect(p.locator('#lobbyChatBox')).toBeHidden();
    await p.click('#profileOpen');
    await expect(p.locator('#titleShelf')).toContainText(p === host ? '成就称号' : 'Titles');
    await p.click('#titleShelf');
    await p.click('#closeTitles');
    await expect(p.locator('#past')).toHaveText(p === host ? '对局历史' : 'History');
    await p.click('#past');
    await expect(p.locator('#book')).toBeVisible();
    await p.click('#book form button');
    await p.click('#profileClose');
  }
});
