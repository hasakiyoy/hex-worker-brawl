import { driver } from '../../assets/driver/driver.js';

// These steps only describe controls. Only the normal card/target handlers can play a card.
export function lessonSteps({ g, me, need, c, turn }, mobile, ready, intro) {
  if (!g.training || g.winnerId || !turn || me.auto) return [];
  const steps = [];
  function add(element, zh, en, side = 'top') {
    steps.push({ element, zh, en, side });
  }
  const round = g.roundNum;
  const hand = mobile ? '#moCards' : '#handRow';
  const end = mobile ? '#moEnd' : '#btnEndTurn';
  if (c) {
    if (need)
      add(
        '#moFloor .moDesk.legal',
        need === 'foe' ? '点亮起的对手，锁定本次目标。' : '点亮起的队友，选择恢复对象。',
        need === 'foe' ? 'Tap the highlighted rival to aim.' : 'Tap a highlighted teammate to help.',
        'bottom',
      );
    else if (c.id === 'fit_1' && !me.offDuty && me.hand.some((x) => x.id === 'day_off'))
      add(
        '#moCards [data-hand="' + me.hand.findIndex((x) => x.id === 'day_off') + '"]',
        '先改选「准点下班」，再健身才能多得 3 盾。',
        'Switch to Out at Five first for 3 extra Shield.',
      );
    else
      add(
        '#moPlay',
        '点「出牌」确认。出牌后仍可继续行动。',
        'Tap Play to confirm. Your turn continues.',
      );
    return steps;
  }
  if (!ready || (round === 3 && g.training.linked)) {
    add(
      end,
      (g.training.linked ? '联动成功，额外 +3 护盾！' : '') +
        (ready ? '还可以出牌，准备好再交接。' : '点「交接工作」才轮到陪练。'),
      (g.training.linked ? 'Combo! +3 extra Shield. ' : '') +
        (ready ? 'Play on or Hand Off when ready.' : 'Hand Off to pass to your rival.'),
    );
    return steps;
  }
  if (intro && round === 1 && !me.cardsPlayedThisTurn) {
    add(
      mobile ? '#moWallet .energy' : '.energy:has(#meMana)',
      '咖啡因决定能出哪些牌。你有 1 点，够出一张 1 费牌。',
      'You have 1 Caffeine. That pays for a card marked 1.',
    );
    add(
      mobile ? '#moFloor .moDesk:not(.myStation)' : '#field .pawn.aim',
      '三轮后心态高的一方获胜。护盾会先抵消心态损失。',
      'Higher Sanity wins after three rounds. Shield takes the hit first.',
      'bottom',
    );
  }
  const pick = hand + ' .coachPick';
  if (round === 3 && me.offDuty)
    add(
      pick,
      '同一回合再打「去健身」，多得 3 点护盾。',
      'Now play Hit the Gym this turn for 3 extra Shield.',
    );
  else if (round === 3)
    add(pick, '先打出下面的『准点下班』和『去健身』，再点『交接工作』。', 'Play Out at Five and Hit the Gym below, then tap Hand Off.');
  else if (round === 2 && g.training.merged)
    add(
      pick,
      '同名牌已自动合成 ★，心态扣减从 3 提升到 5。试试这张星牌。',
      'Two copies merged for free. Play the ★ card for −5 Sanity instead of −3.',
    );
  else
    add(
      pick,
      mobile ? '点「拆分需求」，下一步选择目标。' : '对手已锁定。点击「拆分需求」直接出牌。',
      mobile
        ? 'Tap Break It Down, then pick a target.'
        : 'Target locked. Click Break It Down to play it.',
    );
  return steps;
}

let tour,
  frame,
  gameId,
  intro = true,
  current,
  lastKey;
export function endTour() {
  cancelAnimationFrame(frame);
  current = null;
  releaseDriver();
}
function releaseDriver() {
  const old = tour;
  tour = null;
  old?.destroy();
}
export function syncTour(node, state, mobile, ready, folded, restart = false) {
  // The desktop render runs before the mobile one. Only attach to the visible guide.
  if (!node.getClientRects().length) return;
  if (folded) return endTour();
  if (gameId !== state.g.game || restart) {
    gameId = state.g.game;
    intro = true;
  }
  current = [node, state, mobile, ready, folded];
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    if (!node.getClientRects().length || node.querySelector('details[open]')) return endTour();
    const english = document.documentElement.lang === 'en';
    const steps = lessonSteps(state, mobile, ready, intro).filter(
      (step) => document.querySelector(step.element)?.getClientRects().length,
    );
    if (!steps.length) return endTour();
    const key = [gameId, mobile, english, state.g.roundNum, ...steps.map((step) => step.zh)].join('|');
    if (tour && key === lastKey && tour.getActiveElement()?.isConnected) return tour.refresh();
    const resume = lastKey === key ? tour?.getActiveIndex() : 0;
    releaseDriver();
    lastKey = key;
    const guide = driver({
      animate: false,
      allowPageInteraction: true,
      allowScroll: true,
      focus: 'none',
      scrollIntoView: false,
      overlayColor: '#0a0d22',
      overlayOpacity: 0.32,
      overlayClickBehavior: 'none',
      stagePadding: 4,
      stageRadius: 10,
      popoverClass: 'shiftTour',
      popoverOffset: 10,
      closeBtnLabel: english ? 'Hide tips' : '收起提示',
      nextBtnText: english ? 'Next →' : '下一步 →',
      prevBtnText: english ? 'Back' : '上一步',
      onPopoverPositioned: ({ wrapper, arrow }, { driver }) => {
        // Keep the entire action row available, including reroll and upgrade.
        arrow.style.removeProperty('display');
        if (!mobile || !driver.getActiveElement()?.closest('#moCards')) return;
        const tools = document.querySelector('#moDock .moTools').getBoundingClientRect();
        const box = wrapper.getBoundingClientRect();
        if (box.bottom > tools.top && box.top < tools.bottom && tools.top > box.height + 16) {
          wrapper.style.top = tools.top - box.height - 8 + 'px';
          arrow.style.display = 'none';
        }
      },
      onDestroyed: () => {
        if (tour !== guide) return;
        tour = null;
        node.querySelector('.coachLine button[aria-expanded=true]')?.click();
      },
      steps: steps.map(({ element, zh, en, side }, i) => ({
        element,
        popover: {
          side,
          title: (english ? 'Day one  ·  ' : '入职实习  ·  ') + state.g.roundNum + ' / 3',
          description: english ? en : zh,
          showButtons:
            i < steps.length - 1 ? (i ? ['previous', 'next', 'close'] : ['next', 'close']) : ['close'],
        },
      })),
    });
    tour = guide;
    guide.drive(resume ?? 0);
    if (state.c || state.me.cardsPlayedThisTurn || state.g.roundNum > 1) intro = false;
  });
}
if (typeof document !== 'undefined')
  document.addEventListener('language-updated', () => {
    if (current) syncTour(...current);
  });
