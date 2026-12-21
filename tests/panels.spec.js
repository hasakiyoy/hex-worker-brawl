import { test, expect } from '@playwright/test';

for (const [width, height, locale] of [
  [1366, 768, 'zh-CN'],
  [390, 844, 'en'],
]) {
  test('插画图鉴与开局、弃补、出牌详情共用牌面 · ' + width, async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width, height }, locale, reducedMotion: 'reduce' });
    try {
      await page.route('https://unpkg.com/**', (r) => r.abort());
      await page.goto('./');
      await page.click('#btnOpenCodex');
      const faces = page.locator('#codexGrid .comicPanel');
      await expect(faces).toHaveCount(200);
      const stats = await faces.evaluateAll(async (nodes) => {
        const sheets = new Set(),
          slots = new Set();
        for (const el of nodes) {
          const style = getComputedStyle(el, '::before');
          const url = style.backgroundImage;
          if (url === 'none' || !el.clientWidth || !el.clientHeight || !parseFloat(style.width))
            continue;
          sheets.add(url);
          slots.add(url + ' ' + style.backgroundPosition);
        }
        await Promise.all(
          Array.from(sheets, async (url) => {
            const img = new Image();
            img.src = url.slice(5, -2);
            await img.decode();
          }),
        );
        return [slots.size, sheets.size];
      });
      expect(stats).toEqual([200, 11]);
      for (const grade of ['star', 'base']) {
        await page.click('#codexGrade [data-grade=' + grade + ']');
        await expect(page.locator('#codexGrid .card-name')).toHaveCount(200);
        await expect(page.locator('#codexGrid .effectList')).toHaveCount(200);
        const clipped = await page
          .locator('#codexGrid :is(.card-name, .card-desc, .effectList)')
          .evaluateAll((nodes) =>
            nodes
              .filter(
                (el) => el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2,
              )
              .map((el) => el.textContent),
          );
        expect(clipped).toEqual([]);
      }
      await page.fill('#findCard', '浓缩两份');
      await expect(faces).toHaveCount(1);
      const art = (el) => el.evaluate((node) => node.dataset.sheet + ' ' + node.getAttribute('style'));
      const coffee = await art(faces);
      await page.click('#btnCloseCodex');
      for (const sel of [
        '[data-mode=bot]',
        '[data-size="3"]',
        '[data-shift=fire]',
        '#btnStartBot',
        '#ready',
        '[data-pick="0"]',
      ])
        await page.click(sel);
      const phone = width < 760;
      const hand = page.locator(phone ? '#moCards .moCard' : '#handRow .card-item');
      await expect(hand.nth(3).locator('.comicPanel')).toBeVisible();
      expect(await art(hand.nth(1).locator('.comicPanel'))).toEqual(coffee);
      if (!phone) {
        await page.click('#swap');
        expect(await art(page.locator('#choiceList .comicPanel').nth(1))).toEqual(coffee);
        await page.click('#cancelChoice');
      }
      await hand.nth(1).click();
      if (phone) await page.click('#moPlay');
      const played = page.locator(phone ? '#moFloor .playedCard' : '#field .playedCard');
      await expect(played.locator('.comicPanel')).toBeVisible();
      expect(await art(played.locator('.comicPanel'))).toEqual(coffee);
      await played.click();
      await expect(page.locator('#cardReview')).toBeVisible();
      expect(await art(page.locator('#playedInfo .comicPanel'))).toEqual(coffee);
    } finally {
      await page.close();
    }
  });
}
