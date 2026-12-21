import { test, expect } from '@playwright/test';
for (const width of [390, 1280]) {
  test('V0.27 battle effects, motion settings and MVP · ' + width, async ({ page, context }) => {
    await context.route('https://unpkg.com/**', (r) => r.abort());
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('./');
    const result = await page.evaluate(async () => {
      const { game, net } = await import('/src/session.js');
      const { themes, workday } = await import('/src/data/decks.js');
      const { executeCardPlay } = await import('/src/game/combat.js');
      const { buildMatchState } = await import('/src/game/match.js');
      const { enterArenaView, renderArena } = await import('/src/ui/arena.js');

      const { makeCard } = await import('/src/game/cards.js');
      const { roles } = await import('/src/data/roles.js');

      let passes = 0;
      function verify(x, reason) {
        if (!x) throw Error(reason);
        passes++;
      }
      const one = (q) => document.querySelector(q);
      const has = (q) => !!one(q)?.getClientRects().length;
      function mode(name) {
        one('#motionLevel').value = name;
        one('#motionLevel').dispatchEvent(new Event('change'));
      }

      mode('full');
      game.size = 6;
      game.coop = false;
      net.mode = 'bot';
      net.myId = 'qa0';
      net.isSpectator = false;
      const seats = roles.slice(0, 6).map((r, i) => ({ name: r.name, id: 'qa' + i, role: r.id }));
      const g = (game.match = buildMatchState(seats, 'p_rain'));
      enterArenaView();
      const [p, q] = g.players;
      verify(has('.cineLayer.boss'), 'boss');
      verify(has('.cardReverse'), 'deal');
      const mobile = !!one('#moFloor')?.getClientRects().length;
      const field = mobile ? '#moFloor' : '#field';
      let fx;
      const play = (id) => {
        p.mana = 10;
        p.hand = [makeCard(workday.cards.find((c) => c.id === id))];
        for (const x of g.players) x.hp = x.maxHp;
        renderArena(true);
        executeCardPlay(p.id, p.hand[0].uid, q.id, p.id);
        fx = one('.cineLayer');
      };
      for (const [id, k] of [
        ['commute_28', 'saucer'],
        ['commute_12', 'rail'],
        ['commute_20', 'airport'],
        ['office_127', 'closing'],
        ['commute_3', 'metro'],
        ['commute_4', 'bus'],
        ['fun_115', 'power'],
      ]) {
        play(id);
        verify(fx?.classList.contains(k) && fx.offsetWidth > 0, k);
        verify(getComputedStyle(fx).pointerEvents === 'none', 'click through');
        verify(has(field + ' .jobCue'), k + ' skill/chain');
        if (k === 'saucer') verify(fx.querySelectorAll('.cineBeam').length === 6, 'six beams');
        if (k === 'rail') verify(has(field + ' .faceMood') && has(field + ' .deltaPop'), 'impact');
        if (k === 'airport') verify(fx.querySelectorAll('.cineOT').length === 5, 'overtime');
        renderArena(true);
        verify(!one('.cineLayer'), 'restore');
      }
      mode('lite');
      play('commute_28');
      verify(!fx && has(field + ' .deltaPop'), 'lite');
      mode('off');
      play('commute_12');
      verify(!fx && !has('.battleFx'), 'off');
      mode('full');
      p.cardsPlayedThisTurn = 0;
      p.hand = [makeCard(themes.commute.cards[2])];
      p.mana = 5;
      for (const other of g.players.slice(1)) other.hp = other === q ? 1 : 0;
      q.shield = 0;
      renderArena(true);
      executeCardPlay(p.id, p.hand[0].uid, q.id, p.id);
      verify(has('#spotlight .faceMood') && has('#endTitle'), 'MVP');

      return { mobile, passes };
    });
    expect(result).toEqual({ mobile: width === 390, passes: 36 });
  });
}
