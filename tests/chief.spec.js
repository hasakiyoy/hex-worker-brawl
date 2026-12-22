import { test, expect } from '@playwright/test';

for (const phone of [true, false]) {
  test(
    (phone ? '手机' : '桌面') + '总监战 · 静音仍可见狂暴与群攻，九张手牌可操作',
    async ({ page, context }) => {
      await context.route('https://unpkg.com/**', (r) => r.abort());
      await page.setViewportSize(phone ? { width: 390, height: 844 } : { width: 1280, height: 800 });
      await page.goto('./');
      await page.click('#soundSettings');
      await page.click('#effectsMute');
      await page.click('#doneSound');
      await page.click('[data-scene-choice=review]');
      await page.click('[data-mode=bot]');
      await page.click('[data-size="6"]');
      await page.click('#beBoss');
      await page.click('#btnStartBot');
      await page.click('#ready');
      await page.click('[data-pick="0"]');
      // Seed only the boundary case, then let the real engine, controls and animations resolve.
      const ninth = await page.evaluate(async () => {
        const { game } = await import('/src/session.js');
        const { dealDamageWithTrap } = await import('/src/game/actions.js');
        const { renderArena } = await import('/src/ui/arena.js');
        const { makeCard } = await import('/src/game/cards.js');
        const { themes } = await import('/src/data/decks.js');
        const [b, p] = game.match.players;
        b.hand = themes.office.cards.slice(0, 9).map((c) => makeCard(c));
        b.hand[8] = makeCard(themes.office.cards.find((c) => c.id === 'ping'));
        b.hp = Math.floor(b.maxHp / 2) + 1;
        b.shield = 0;
        dealDamageWithTrap(p, b, 1);
        renderArena();
        return b.hand[8].uid;
      });
      await expect(page.locator('#toast')).toContainText('永久增伤');
      await expect(page.locator(phone ? '.moDesk.rage' : '#field .pawn.rage')).toBeVisible();
      const cards = page.locator(phone ? '.moCard' : '#handRow .card-item');
      await expect(cards).toHaveCount(9);
      await cards.last().click();
      if (phone) {
        await page.locator('.moDesk.legal').first().click();
        await page.click('#moPlay');
      }
      // First-play talents can draw a replacement. Check the actual card, not hand size.
      await expect(page.locator(phone ? '.moLast' : '#lastPlayedWrap')).toContainText('工位夺命呼叫');
      expect(
        await page.evaluate(async (uid) => {
          const { game } = await import('/src/session.js');
          const b = game.match.players[0];
          return b.hand.length <= 9 && !b.hand.some((c) => c.uid === uid) && b.cardsPlayedThisTurn === 1;
        }, ninth),
      ).toBe(true);
      await expect(page.locator('#toast.rageNotice')).toBeVisible();
      await page.click(phone ? '.moTop [data-action=effects]' : '#effects');
      await expect(page.locator('#statusList .director')).toContainText('已狂暴');
      await page.click('#statusDialog button');
      await page.click(phone ? '#moEnd' : '#btnEndTurn');
      await expect(page.locator(phone ? '.moLast.sweep' : '#lastPlayedWrap.sweep')).toContainText(
        '狂暴清场',
      );
      await expect(page.locator(phone ? '.sweepStamp' : '#field em.sweep')).toHaveCount(5);
    },
  );
}
