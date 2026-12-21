import { test, expect } from '@playwright/test';

test('图鉴按屏幕宽度排版，切换升星不重复展示或重置浏览位置', async ({ page }) => {
  await page.route('https://unpkg.com/**', (route) => route.abort());
  await page.goto('/');
  await page.click('#btnOpenCodex');
  const grid = page.locator('#codexGrid');
  const grade = (name) => page.locator('#codexGrade [data-grade=' + name + ']');
  for (const [width, height, expected] of [
    [390, 844, 372],
    [1366, 768, 1024],
    [2560, 1440, 1707],
    [1920, 1080, 1280],
  ]) {
    await page.setViewportSize({ width, height });
    const dialog = page.locator('#codexModal .codex-modal');
    expect(await dialog.evaluate((el) => el.offsetWidth)).toBe(expected);
    expect(await grid.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  }
  const tags = grid.locator('.card-top .card-tag');
  await expect(tags).toHaveCount(200);
  expect(
    await tags.evaluateAll((nodes) =>
      nodes.every((node) => {
        const style = getComputedStyle(node);
        return (
          style.color === 'rgb(255, 255, 255)' &&
          style.backgroundColor === 'rgb(16, 21, 43)' &&
          node.scrollWidth <= node.clientWidth + 1
        );
      }),
    ),
  ).toBe(true);
  await expect(grade('base')).toHaveAttribute('aria-pressed', 'true');
  await page.fill('#findCard', '夺命连环Call');
  await expect(grid.locator('.card-name')).toHaveText('工位夺命呼叫');
  await grade('star').click();
  await expect(grid.locator('.card-name')).toHaveText('夺命连环Call★');
  await expect(page.locator('#findCard')).toHaveValue('夺命连环Call');
  await page.click('#codexDeck [data-deck="commute"]');
  await expect(grid.locator('.card-item')).toHaveCount(28);
  const bike = grid.locator('.card-item').filter({ hasText: '通勤单车最后一辆' });
  await expect(bike.locator('.card-name')).toHaveText('通勤单车最后一辆★');
  await expect(bike.locator('.effectList')).toContainText('护盾 +2');
  await grid.evaluate((el) => (el.scrollTop = 180));
  await grade('base').click();
  expect(await grid.evaluate((el) => el.scrollTop)).toBe(180);
  await expect(bike.locator('.card-name')).toHaveText('通勤单车最后一辆');
  await expect(bike.locator('.effectList')).toContainText('护盾 +1');
  await expect(bike.locator('.effectList')).not.toContainText('护盾 +2');
  await page.click('#codexFilters [data-cat="ATK"]');
  const filtered = await grid.locator('.card-item').count();
  expect(filtered).toBeGreaterThan(0);
  expect(filtered).toBeLessThan(28);
  await grade('star').click();
  await expect(grid.locator('.card-item')).toHaveCount(filtered);
  await page.click('#btnCloseCodex');
  await page.click('#btnOpenCodex');
  await expect(grade('base')).toHaveAttribute('aria-pressed', 'true');
});
