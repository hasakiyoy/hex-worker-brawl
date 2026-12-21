import { test, expect } from '@playwright/test';

for (const width of [390, 1280]) {
  test('美术演出和低配设置 · ' + width, async ({ page, context }) => {
    await context.route('https://unpkg.com/**', (r) => r.abort());
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('./');
    for (const selector of [
      '[data-mode=bot]',
      '[data-size="6"]',
      '#beBoss',
      '#btnStartBot',
      '#ready',
      '[data-pick="0"]',
    ])
      await page.click(selector);
    await expect(page.locator('#roomJobs .crewCut')).toHaveCount(12);
    // Check immediately after each real render so animation speed does not affect assertions.
    const effects = await page.evaluate(async () => {
      const { game } = await import('/src/session.js');
      const { dealDamageWithTrap } = await import('/src/game/actions.js');
      const { executeCardPlay } = await import('/src/game/combat.js');
      const { makeCard, drawCardIntoHand } = await import('/src/game/cards.js');
      const { themes } = await import('/src/data/decks.js');
      const { renderArena } = await import('/src/ui/arena.js');
      const [b, t] = game.match.players;
      b.mana = b.maxMana = 10;
      b.shield = 0;
      b.hp = Math.floor(b.maxHp / 2) + 1;
      t.shield = 2;
      t.hp = 42;
      const card = themes.office.cards.at(-1);
      b.hand = [makeCard(card), makeCard(themes.office.cards[1])];
      renderArena(true);
      const has = (s) => !!document.querySelector(s);
      dealDamageWithTrap(t, b, 1);
      renderArena();
      const rage = has('.rageStamp') && has('.rageCurtain');
      drawCardIntoHand(b, card);
      renderArena();
      const merge = has('.starStamp');
      executeCardPlay(b.id, b.hand[0].uid, t.id, b.id);
      const ten = has('.ultimateCall') && document.querySelectorAll('.flight').length === 5;
      const hit = has('.breakStamp') && has('.deltaPop');
      const pass = Array.from(document.querySelectorAll('.battleFx')).every(
        (e) => getComputedStyle(e).pointerEvents === 'none',
      );
      renderArena(true);
      const replay = has('.battleFx');
      b.hp += 2;
      renderArena();
      const heal = has('.healPlus');
      const select = document.getElementById('motionLevel');
      function change(value) {
        select.value = value;
        select.dispatchEvent(new Event('change'));
        b.hp += 1;
        renderArena();
      }
      change('lite');
      const lite = has('.deltaPop') && !has('.healPlus');
      change('off');
      const off = !has('.battleFx');
      return { rage, merge, ten, hit, pass, replay, heal, lite, off };
    });
    expect(effects).toEqual({
      rage: true,
      merge: true,
      ten: true,
      hit: true,
      pass: true,
      replay: false,
      heal: true,
      lite: true,
      off: true,
    });
    await page.reload();
    await expect(page.locator('#motionLevel')).toHaveValue('off');
  });
}
