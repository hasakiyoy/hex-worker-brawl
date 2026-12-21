import { test, expect } from '@playwright/test';

const names = { day: '开放工位', night: '午夜加班', review: '年终述职' };
for (const [width, height, size, scene = 'day'] of [
  [1366, 768, 3],
  [1920, 1080, 5],
  [2560, 1440, 5],
  [2560, 1080, 1, 'night'],
  [3440, 1440, 5, 'night'],
  [3840, 2160, 6, 'review'],
  [1366, 768, 6],
  [390, 844, 5],
  [1366, 768, 1, 'review'],
  [1366, 768, 5, 'review'],
  [1366, 768, 6, 'review'],
  [1366, 768, 5, 'night'],
  [360, 740, 5, 'night'],
  [360, 740, 6, 'review'],
]) {
  test(
    names[scene] + ' · 出牌后座位与战报回执不重叠 · ' + width + '×' + height + ' · ' + size,
    async ({ page }) => {
      await page.route('https://unpkg.com/**', (route) => route.abort());
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('./');
      if (scene !== 'day') {
        await page.click('#showScene');
        await page.click('[data-preview-choice="' + scene + '"]');
        await expect(page.locator('#scenePanorama .sampleSeat')).toHaveCount(10);
        await expect(page.locator('html')).toHaveAttribute('data-scene', 'day');
        await page.click('#useScene');
        await expect(page.locator('html')).toHaveAttribute('data-scene', scene);
      }
      await page.click('[data-mode="bot"]');
      await page.click('[data-size="' + size + '"]');
      await page.click('[data-shift="clock"]');
      await page.click('#btnStartBot');
      await page.click('#ready');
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
      const separated = (a, b) =>
        a.y + a.height <= b.y + 1 ||
        b.y + b.height <= a.y + 1 ||
        a.x + a.width <= b.x + 1 ||
        b.x + b.width <= a.x + 1;
      const occupied = [card];
      if (mobile) await expect(page.locator('#moEnd')).toBeInViewport({ ratio: 0.95 });
      for (const slot of await slots.all()) {
        const box = await slot.boundingBox();
        expect(box.y).toBeGreaterThanOrEqual(bounds.y - 1);
        expect(box.y + box.height).toBeLessThanOrEqual(bounds.y + bounds.height + 1);
        expect(box.x).toBeGreaterThanOrEqual(bounds.x - 1);
        expect(box.x + box.width).toBeLessThanOrEqual(bounds.x + bounds.width + 1);
        for (const other of occupied) expect(separated(box, other)).toBeTruthy();
        occupied.push(box);
      }
      if (!mobile) {
        if (width >= 1920) {
          const left = await page.locator('.ranking').boundingBox();
          const right = await page.locator('.battleSide').boundingBox();
          expect(left.x).toBeLessThanOrEqual(16);
          expect(width - right.x - right.width).toBeLessThanOrEqual(16);
          expect(bounds.width).toBeGreaterThan(width * 0.6);
          expect(bounds.x).toBeGreaterThanOrEqual(left.x + left.width);
          expect(bounds.x + bounds.width).toBeLessThanOrEqual(right.x);
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
          await expect(page.locator('#btnEndTurn')).toBeInViewport({ ratio: 1 });
          await expect(page.locator('#handRow')).toBeInViewport({ ratio: 0.99 });
        }
        await expect(page.locator('#equippedGems svg')).toHaveCount(1);
        await expect(page.locator('.ranking .wing:visible .opp-seat.mine')).toBeVisible();
        await expect(page.locator('#battleLog .playReport').last()).toContainText('准点下班');
      }
    },
  );
}

test('手机先手的海克斯确认先于弹窗关闭时也能交接', async ({ page }) => {
  await page.route('https://unpkg.com/**', (route) => route.abort());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  await page.click('[data-scene-choice="night"]');
  await page.click('[data-mode="bot"]');
  await page.click('[data-size="1"]');
  await page.click('#btnStartBot');
  await page.click('#ready');
  await expect(page.locator('[data-pick="0"]')).toBeVisible();
  await expect(page.locator('#moEnd')).toBeDisabled();
  await page.click('[data-pick="0"]');
  // Reproduce the guest's render order without changing the match or its first player.
  await page.evaluate(async () => {
    const { syncMobile } = await import('/src/ui/mobile.js');
    const modal = document.getElementById('hexModal');
    modal.classList.remove('hidden');
    syncMobile();
    modal.classList.add('hidden');
  });
  await expect(page.locator('#moActor')).toContainText('轮到你了');
  await expect(page.locator('#moEnd')).toBeEnabled();
  await page.click('#moEnd');
  await expect(page.locator('#moEnd')).toBeDisabled();
});
