import { test, expect } from '@playwright/test';

test.beforeEach(async ({ context, page }) => {
  await context.route('https://unpkg.com/**', (r) => r.abort());
  await page.goto('./');
});

async function start(page, boss) {
  await page.click('[data-mode=bot]');
  await page.click(boss ? '[data-size="6"]' : '[data-size="1"]');
  if (boss) await page.click('#' + boss);
  await page.click('#btnStartBot');
}

async function expectSolo(page) {
  await expect(page.locator('#selectionView.solo')).toBeVisible();
  await expect(page.locator('#arenaView, #lobbyView, #hexModal').filter({ visible: true })).toHaveCount(
    0,
  );
  await expect(page.locator('#selectionView #roomJobs button')).toHaveCount(12);
  await expect(page.locator('#selectionView #draftTime')).toBeVisible();
  await expect(
    page
      .locator('#pickCode, #lobbyChatSwitch, #selectionCount, #shiftSeconds, #startSelection, #exitRoom')
      .filter({ visible: true }),
  ).toHaveCount(0);
  await expect(page.locator('#openingRole, #crewPicker')).toHaveCount(0);
  await expect(page.locator('#ready')).toBeInViewport();
}

for (const width of [1366, 390]) {
  test.describe('独立选角 ' + width, () => {
    test.use({
      viewport: { width, height: width === 390 ? 844 : 768 },
      hasTouch: width === 390,
      isMobile: width === 390,
    });
    for (const boss of ['', 'beBoss', 'raidBoss']) {
      test(boss || '普通 AI', async ({ page }) => {
        await page.click('[data-shift=fire]');
        await start(page, boss);
        await expectSolo(page);
        await expect(page.locator('#soloShift')).toHaveText('救火流');
        const director = boss === 'beBoss';
        await expect(page.locator('#soloSide')).toHaveText(
          !boss ? '蓝队' : director ? 'BOSS' : '挑战队',
        );
        if (boss) {
          await expect(page.locator('#soloBoss')).toContainText('总监特权');
          await expect(page.locator('#soloBossHp')).toHaveText(director ? '180' : '215');
          await expect(page.locator('#soloBossBudget')).toHaveText(director ? '3' : '5');
        } else await expect(page.locator('#soloBoss')).toBeHidden();
        const act = (selector) => (width === 390 ? page.tap(selector) : page.click(selector));
        await act('[data-room-role=c_storm]');
        await expect(page.locator('#pickSkill')).toHaveText('乱流快递');
        await act('#ready');
        await expect(page.locator('#selectionView')).toBeHidden();
        await expect(page.locator('#hexGrid [data-pick]')).toHaveCount(3);
        await expect(page.locator('#hexModal #draftTime')).toBeVisible();
        await act('[data-reroll="1"]');
        await act('[data-reroll="1"]');
        const offer = () =>
          page.evaluate(async () => {
            const { getMe } = await import('/src/game/match.js');
            const { gold, offer } = getMe();
            return [gold, offer.until, offer.choices.map((a) => a.id), offer.slotUses];
          });
        const before = await offer();
        expect(before[0]).toBe(2);
        expect(before[3]).toEqual([0, 2, 0]);
        await act('#editRole');
        await expectSolo(page);
        await act('[data-room-role=qa]');
        await act('#ready');
        expect(await offer()).toEqual(before);
        await expect(page.locator('#draftRoleName')).toHaveText('测试工程师');
        await act('[data-pick="0"]');
        await expect(page.locator('#hexModal')).toBeHidden();
        await expect(page.locator(width === 390 ? '#moEnd' : '#btnEndTurn')).toBeEnabled();
        const state = await page.evaluate(async () => {
          const { game } = await import('/src/session.js');
          const { players, clock, clockNow } = game.match;
          const me = players[0];
          return [
            me.role,
            me.augments.length,
            me.boss,
            players.findIndex((p) => p.boss),
            clock.until - clockNow,
          ];
        });
        expect(state).toEqual(['qa', 1, director, !boss ? -1 : director ? 0 : 5, 15000]);
        await act(width === 390 ? '#moEnd' : '#btnEndTurn');
        await expect(page.locator(width === 390 ? '#moEnd' : '#btnEndTurn')).toBeDisabled();
      });
    }
  });
}
test('未点确认到时自动沿用已选角色与当前第一项海克斯', async ({ page }) => {
  await page.clock.install();
  await start(page);
  await page.click('[data-room-role=qa]');
  const first = await page.evaluate(
    async () => (await import('/src/game/match.js')).getMe().offer.choices[0].id,
  );
  await page.clock.fastForward(60100);
  await expect(page.locator('#selectionView')).toBeHidden();
  await expect(page.locator('#btnEndTurn')).toBeEnabled();
  expect(
    await page.evaluate(async () => {
      const me = (await import('/src/game/match.js')).getMe();
      return [me.role, me.augments[0].id];
    }),
  ).toEqual(['qa', first]);
});
test('退出单人选角后进好友房，恢复房号、倒计时和确认逻辑', async ({ page }) => {
  await start(page, 'beBoss');
  await page.click('#leaveSolo');
  await page.click('[data-mode=host]');
  await page.click('#btnCreateRoom');
  await page.click('#startSelection');
  await expect(page.locator('#pickCode')).toBeVisible();
  await expect(page.locator('#shiftSeconds')).toHaveText(/1(20|19)s/);
  await expect(page.locator('#selectionView #draftTimer')).toHaveCount(0);
  await page.click('[data-room-role=qa]');
  await page.click('#ready');
  await expect(page.locator('#workStart')).toBeVisible();
  await expect(page.locator('#hexGrid [data-pick]')).toHaveCount(3, { timeout: 8000 });
  await expect(page.locator('#editRole')).toBeHidden();
});
