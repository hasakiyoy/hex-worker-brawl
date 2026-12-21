import { test, expect } from '@playwright/test';

for (const [width, height, size] of [
  [1366, 768, 3],
  [1920, 1080, 5],
  [1366, 768, 6],
  [390, 844, 5],
]) {
  test(
    '开放工位 · 出牌后座位与战报回执不重叠 · ' + width + '×' + height + ' · ' + size,
    async ({ page }) => {
      await page.route('https://unpkg.com/**', (route) => route.abort());
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('./');
      await page.click('[data-mode="bot"]');
      await page.click('[data-size="' + size + '"]');
      await page.click('[data-shift="clock"]');
      await page.click('#btnStartBot');
      await page.click('[data-pick="0"]');
      const mobile = width < 760;
      const hand = page.locator(mobile ? '.moCard.playable' : '#handRow .card-item:not(.disabled)');
      await hand.filter({ hasText: '准点下班' }).first().click();
      if (mobile) await page.click('#moPlay');
      const table = page.locator(mobile ? '#moFloor' : '#field');
      const played = table.locator('button.playedCard');
      await expect(played.locator('.comicPanel')).toBeVisible();
      await expect(played.locator('.playOutcome')).toContainText('实际');
      const slots = table.locator(mobile ? '.moDesk' : '.pawn');
      await expect(slots).toHaveCount(size === 6 ? 6 : size * 2);
      const bounds = await table.boundingBox();
      const card = await played.boundingBox();
      for (const slot of await slots.all()) {
        const box = await slot.boundingBox();
        expect(box.y).toBeGreaterThanOrEqual(bounds.y - 1);
        expect(box.y + box.height).toBeLessThanOrEqual(bounds.y + bounds.height + 1);
        expect(box.y + box.height <= card.y + 1 || box.y >= card.y + card.height - 1).toBeTruthy();
      }
      if (!mobile) {
        await expect(page.locator('#equippedGems svg')).toHaveCount(1);
        await expect(page.locator('.ranking .wing:visible .opp-seat.mine')).toBeVisible();
        await expect(page.locator('#battleLog .playReport').last()).toContainText('准点下班');
      }
    },
  );
}
