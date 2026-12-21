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
          const btn = one(mobile ? '[data-action=props]' : '#props');
          verify(btn && !btn.disabled && btn.getClientRects().length, 'button');
          btn.click();
          verify(
            has('#giftPicker .giftGrid') && document.querySelectorAll('.propIcon').length === 9,
            'menu',
          );
        };
        for (const kind of Object.keys(gifts)) {
          open();
          one('.propIcon.' + kind).parentElement.click();
          verify(has('#giftPicker.aiming'), 'targets');
          one(mobile ? '[data-desk="1"]' : '[data-seat="1"]').click();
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

for (const mobile of [false, true]) {
  test('拖放道具只命中其他工位，取消不计冷却 · ' + (mobile ? '触屏' : '鼠标'), async ({ browser }) => {
    const page = await browser.newPage({
      viewport: { width: mobile ? 390 : 1366, height: 844 },
      hasTouch: mobile,
      isMobile: mobile,
      locale: 'zh-CN',
    });
    try {
      await page.route('https://unpkg.com/**', (r) => r.abort());
      await page.goto('/');
      await page.click('[data-mode=bot]');
      await page.click('[data-size="2"]');
      await page.click('#btnStartBot');
      await page.click('#ready');
      await page.click('[data-pick="0"]');
      const trigger = page.locator(mobile ? '#moActions [data-action=props]' : '#props');
      const state = () =>
        page.evaluate(async () => {
          const { game } = await import('/src/session.js');
          const { clock, gesture, players, activeIdx } = game.match;
          return {
            gesture,
            activeIdx,
            until: clock.until,
            gold: players[0].gold,
            target: game.selectedTargetId,
          };
        });
      const center = async (selector) => {
        const b = await page.locator(selector).boundingBox();
        return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      };
      const cdp = mobile && (await page.context().newCDPSession(page));
      const touch = (type, point) =>
        cdp.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: point ? [point] : [],
        });
      const before = await state();
      for (const index of [0, 2]) {
        await trigger.click();
        await expect(page.locator('#choiceModal')).toBeHidden();
        const start = await center('[data-give="coffee"]');
        const end = await center(
          mobile ? '[data-desk="' + index + '"]' : '#field [data-seat="' + index + '"]',
        );
        if (mobile) {
          await touch('touchStart', start);
          await touch('touchMove', { x: start.x - 20, y: start.y });
          await touch('touchMove', end);
          await touch('touchEnd');
        } else {
          await page.mouse.move(start.x, start.y);
          await page.mouse.down();
          await page.mouse.move(end.x, end.y, { steps: 10 });
          await page.mouse.up();
        }
        await expect(page.locator('#giftPicker')).toBeHidden();
        if (index === 0) {
          await expect(trigger).toBeEnabled();
          expect(await state()).toEqual(before);
        }
      }
      await expect(trigger).toBeDisabled();
      if (mobile) {
        await page.tap('#mobileChat');
        await expect(page.locator('#chatDock')).toBeVisible();
        await page.tap('#hideChat');
      }
      expect(await state()).toEqual({ ...before, gesture: { kind: 'coffee', seq: 1, from: 0, to: 2 } });
    } finally {
      await page.close();
    }
  });
}
