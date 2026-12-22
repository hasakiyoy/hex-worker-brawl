import { test, expect } from '@playwright/test';

for (const width of [1440, 360]) {
  const mobile = width === 360;
  test.describe('普通 3v3 · ' + width, () => {
    test.use({ viewport: { width, height: mobile ? 800 : 900 }, hasTouch: mobile, isMobile: mobile });
    test('外卖与乱流快递分开，交接后说明弃补限制，下一轮可再用', async ({ page }) => {
      test.setTimeout(60000);
      await page.route('https://unpkg.com/**', (r) => r.abort());
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('./');
      const act = (selector) => (mobile ? page.tap(selector) : page.click(selector));
      await act('[data-mode=bot]');
      await act('[data-size="3"]');
      await act('[data-shift=free]');
      // Reproducible deal from the ordinary deck. Do not change hands or reports.
      await page.evaluate(() => {
        let x = 42;
        Math.random = () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296;
      });
      await act('#btnStartBot');
      await act('[data-room-role=c_storm]');
      await act('#ready');
      await act('[data-pick="0"]');
      const name = '外卖提前到工位';
      const supply = page
        .locator(mobile ? '.moCard.playable' : '#handRow .card-item:not(.disabled)')
        .filter({ hasText: name })
        .first();
      if (mobile) {
        await supply.tap();
        await act('#moPlay');
      } else await supply.click();
      const center = page.locator(mobile ? '#moFloor .playedCard' : '#field .playedCard');
      await expect(center.locator('.byline')).toContainText('→ 自己');
      await expect(center.locator('.playOutcome')).toContainText('咖啡因 +1｜抽 1 张');
      await expect(page.locator('#lastPlayedWrap')).toContainText('→ 自己');
      const play = page.locator('#battleLog .playReport').last();
      await expect(play.locator('.playRoute')).toContainText('对自己');
      await expect(play.locator('.impactLine')).toContainText(/咖啡因\s*\+1.*抽 1 张/);
      await expect(play).not.toContainText(/加班|护盾/);
      const talent = page.locator('#battleLog .aug').last();
      await expect(talent).toContainText(/乱流快递.*自己 · 护盾 \+2.*AI .*加班 \+1/);
      const swap = mobile ? '#moActions [data-action=swap]' : '#swap';
      const hint = page.locator(swap + ' .swapReason');
      await expect(page.locator(swap)).toBeEnabled();
      await act(mobile ? '#moEnd' : '#btnEndTurn');
      await expect(page.locator(swap)).toBeDisabled();
      await expect(hint).toHaveText('仅自己回合可用');
      await expect(hint).toBeInViewport({ ratio: 1 });
      expect(
        await hint.evaluate((el) => {
          const a = el.getBoundingClientRect(),
            b = el.parentElement.getBoundingClientRect();
          return a.left >= b.left && a.right <= b.right && a.bottom <= b.bottom;
        }),
      ).toBeTruthy();
      await expect(page.locator(swap)).toBeEnabled({ timeout: 42000 });
      await expect(hint).toHaveCount(0);
      await act(swap);
      await act('#choiceList button:first-child');
      await expect(hint).toHaveText('本回合已使用');
      await act(mobile ? '#moEnd' : '#btnEndTurn');
      await expect(hint).toHaveText('本回合已使用');
    });
  });
}
