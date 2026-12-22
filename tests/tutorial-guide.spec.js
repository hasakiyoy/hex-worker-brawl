import { test, expect } from '@playwright/test';

for (const mobile of [false, true]) {
  const device = mobile ? '手机' : '桌面';
  test.describe(device + '三轮教学', () => {
    test.use({
      viewport: mobile ? { width: 360, height: 800 } : { width: 1440, height: 900 },
      hasTouch: mobile,
      isMobile: mobile,
    });

    test('区分攻击与实扣，联动可继续或明确跳过', async ({ page }) => {
      test.setTimeout(60000);
      await page.route('https://unpkg.com/**', (r) => r.abort());
      await page.goto(process.env.TEST_URL?.startsWith('file:') ? process.env.TEST_URL : './');
      const act = (sel) => (mobile ? page.tap(sel) : page.click(sel));
      const end = mobile ? '#moEnd' : '#btnEndTurn';
      const hint = page.locator(mobile ? '#mobileFlow .coachBody' : '#deskFlow .coachBody');
      const tip = page.locator('.shiftTour .driver-popover-description');
      const pick = page.locator(mobile ? '#moCards .coachPick' : '#handRow .coachPick');
      const shot = async (name) => {
        if (!process.env.TUTORIAL_SHOTS) return;
        await page.mouse.move(1, 1);
        await page.waitForTimeout(550);
        await page.screenshot({ path: process.env.TUTORIAL_SHOTS + '/' + device + '-' + name + '.png' });
      };
      const play = async (name) => {
        const card = page
          .locator(mobile ? '.moCard.playable' : '#handRow .card-name', { hasText: name })
          .first();
        if (mobile) {
          await card.tap();
          if (name === '拆分需求') await act('.moDesk.legal');
          await act('#moPlay');
        } else await card.click();
      };
      const advance = async () => {
        await act(end);
        await expect(page.locator(end)).toBeEnabled({ timeout: 8000 });
      };
      const check = async (text) => {
        await expect(hint).toContainText(text);
        await expect(tip).toContainText(text);
      };
      await act('#quickHire');
      const basics = page.locator('#tutorialBasics');
      await expect(basics).toContainText(
        '花 1 点咖啡因，对目标攻击 5 点，自己攒 2 件待办。先扣护盾，剩下的扣心态。',
      );
      await expect(basics).toContainText('金币');
      await act('[data-shield="5"]');
      await expect(basics.locator('output')).toContainText('实际扣 0 点心态');
      await act('[data-shield="2"]');
      const result = '护盾挡住 2 点，实际扣 3 点心态';
      await expect(basics.locator('output')).toContainText(result);
      await shot('教学基础');
      await act('#practiceStart');
      await play('拆分需求');
      await check('交接工作');
      await advance();
      const merge = '攻击从 3 点升到 5 点';
      await check(merge);
      await expect(page.locator('#battleLog')).toContainText(
        '合成成功 · 两张拆分需求自动合成拆分需求★，' + merge,
      );
      await shot('教学合成');
      await play('拆分需求');
      await check(result);
      await shot('教学实扣');
      await advance();
      await check('先打『准点下班』，再在同一回合打『去健身』');
      await expect(pick).toContainText('准点下班');
      await play('准点下班');
      const next = '现在打『去健身』，额外获得 3 点护盾';
      await check(next);
      await expect(hint).not.toContainText('交接工作');
      await expect(tip).toHaveText(next);
      await expect(pick).toContainText('去健身');
      await shot('教学去健身');
      await act(end);
      await expect(page.locator('#skipLinkTitle')).toHaveText('本轮联动还没完成');
      await expect(tip).toBeHidden();
      await shot('教学提前交接');
      await act('#skipLinkDialog [value=continue]');
      await expect(tip).toBeVisible();
      await check(next);
      await play('去健身');
      await check('联动成功，额外 +3 护盾。现在点『交接工作』');
      await expect(
        page.locator(mobile ? '#moFloor .moLast.linkedGym' : '#lastPlayedWrap.linkedGym'),
      ).toContainText('额外 +3 护盾');
      if (mobile) await expect(page.locator('[data-desk="0"] .moStats .seatShield')).toHaveText('8');
      await shot('教学联动');
      await act(end);
      const desc = page.locator('#endDesc');
      await expect(desc).toContainText('38 比 33');
      await expect(desc).toContainText('联动成功');
      await act('#btnRematch');
      await advance();
      await advance();
      await expect(pick).toContainText('准点下班');
      await act(end);
      await act('#skipLinkDialog [value=skip]');
      await expect(desc).toContainText('本轮已跳过联动');
      await expect(desc).not.toContainText('联动成功');
      await expect(page.locator('#continueWithDeck')).toBeVisible();
      await shot('教学跳过');
    });
  });
}
