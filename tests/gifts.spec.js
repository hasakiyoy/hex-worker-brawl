import { test, expect } from '@playwright/test';
for (const width of [390, 1280]) {
  test(
    'Free desk props, wall-clock cooldown, local preference and reduced effects · ' + width,
    async ({ page, context }) => {
      await context.route('https://unpkg.com/**', (r) => r.abort());
      await page.setViewportSize({ width, height: 844 });
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.goto('./');
      const result = await page.evaluate(async () => {
        const { rollSingleAugment } = await import('/src/game/cards.js');
        const { game, net } = await import('/src/session.js');
        const { buildMatchState } = await import('/src/game/match.js');
        const { enterArenaView, renderArena } = await import('/src/ui/arena.js');
        const { gifts } = await import('/src/game/gifts.js');
        const { deskAction } = await import('/src/game/hand.js');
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
        game.size = 2;
        game.coop = false;
        net.mode = 'bot';
        net.myId = 'qa0';
        net.isSpectator = false;
        const seats = ['飞鱼', '清晨', '西米', '小狐狸'].map((name, i) => ({
          name,
          id: 'qa' + i,
          role: 'data',
        }));
        const g = (game.match = buildMatchState(seats, 'p_rain'));
        const [p, q] = g.players;
        g.activeIdx = 1;
        p.gold = 0;
        p.augments = [rollSingleAugment([])];
        p.augments.push(rollSingleAugment([p.augments[0].id]));
        enterArenaView();
        const mobile = has('#moFloor');
        const toggle = one('#giftToggle');
        if (!toggle.checked) toggle.click();
        const open = () => {
          if (mobile) one('#moMore').click();
          const btn = one(mobile ? '[data-action=props]' : '#props');
          verify(btn && !btn.disabled && btn.getClientRects().length, 'button');
          btn.click();
          verify(
            has('#choiceList.giftGrid') && document.querySelectorAll('.propIcon').length === 9,
            'menu',
          );
        };
        for (const kind of Object.keys(gifts)) {
          open();
          one('.propIcon.' + kind).parentElement.click();
          verify(has('#choiceList.giftTargets'), 'targets');
          one('.giftTargets button').click();
          const n = one('.deskGift');
          verify(n && n.dataset.gift === kind && n.offsetWidth > 0, 'showing ' + kind);
          verify(n.querySelector('svg') && getComputedStyle(n).pointerEvents === 'none', kind + ' art');
          verify(one('#props').disabled && p.gold === 0 && g.gesture.kind === kind, 'free+cooldown');
          renderArena(true);
          verify(!one('.deskGift'), 'restore');
          p.giftUntil = Date.now() - 1;
          renderArena();
        }
        toggle.click();
        verify(!toggle.checked && !has('#props'), 'hidden');
        const send = () =>
          deskAction({
            action: 'award',
            playerId: p.id,
            targetId: q.id,
            round: g.roundNum,
            gen: p.generation,
            game: g.game,
          });
        send();
        verify(!has('.deskGift'), 'muted');
        toggle.click();
        renderArena();
        verify(!has('.deskGift'), 'unmute');
        p.giftUntil = Date.now() - 1;
        mode('lite');
        send();
        verify(has('.bestEmployee') && one('.deskGift').children.length === 1, 'lite');
        toggle.click();
        verify(!has('.deskGift'), 'cancel');
        toggle.click();
        p.giftUntil = Date.now() - 1;
        mode('off');
        send();
        verify(!has('.deskGift'), 'off');
        mode('full');
        p.giftUntil = Date.now() - 1;
        renderArena();
        open();

        return { mobile, passes };
      });
      expect(result).toEqual({ mobile: width === 390, passes: 71 });
    },
  );
}
