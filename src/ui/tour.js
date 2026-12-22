import { comboStep, practiceHit } from './orientation.js';
import { driver } from '../../assets/driver/driver.js';

// These steps only describe controls. Only the normal card/target handlers can play a card.
export function lessonSteps(state, mobile, ready) {
  const { g, me, need, c, turn } = state;
  if (!g.training || g.winnerId || !turn || me.auto) return [];
  const steps = [];
  function add(element, zh, en, side = 'top') {
    steps.push({ element, zh, en, side });
  }
  const round = g.roundNum;
  const hand = mobile ? '#moCards' : '#handRow';
  const end = mobile ? '#moEnd' : '#btnEndTurn';
  if (round === 3) {
    const step = comboStep(state, mobile);
    if (step.end) add(end, step.zh, step.en);
    else if (step.play) add('#moPlay', step.zh, step.en);
    else if (step.index != null)
      add(mobile ? '#moCards [data-hand="' + step.index + '"]' : hand + ' .coachPick', step.zh, step.en);
    return steps;
  }
  if (c) {
    if (need)
      add(
        '#moFloor .moDesk.legal',
        need === 'foe' ? '点亮起的对手，锁定本次目标。' : '点亮起的队友，选择恢复对象。',
        need === 'foe' ? 'Tap the highlighted rival to aim.' : 'Tap a highlighted teammate to help.',
        'bottom',
      );
    else
      add(
        '#moPlay',
        '点「出牌」确认。出牌后仍可继续行动。',
        'Tap Play to confirm. Your turn continues.',
      );
    return steps;
  }
  if (!ready) {
    const hit = round === 2 && practiceHit(g, me);
    add(
      end,
      (hit ? hit.zh : '') + '点「交接工作」才轮到陪练。',
      (hit ? hit.en + ' ' : '') + 'Hand Off to pass to your rival.',
    );
    return steps;
  }
  const pick = hand + ' .coachPick';
  if (round === 2 && g.training.merged)
    add(
      pick,
      '同名牌已自动合成 ★，攻击从 3 点升到 5 点。试试这张星牌。',
      'Two copies merged for free. Attack goes from 3 to 5. Play the ★ card.',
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
  if (folded || document.getElementById('tutorialBasics')) return endTour();
  if (restart) endTour();
  gameId = state.g.game;
  current = [node, state, mobile, ready, folded];
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    if (!node.getClientRects().length || node.querySelector('details[open]')) return endTour();
    const english = document.documentElement.lang === 'en';
    const steps = lessonSteps(state, mobile, ready).filter(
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
          title: (english ? '02  Practice  ·  Round ' : '02  实战练习  ·  第 ') + state.g.roundNum + (english ? ' / 3' : ' / 3 轮'),
          description: english ? en : zh,
          showButtons:
            i < steps.length - 1 ? (i ? ['previous', 'next', 'close'] : ['next', 'close']) : ['close'],
        },
      })),
    });
    tour = guide;
    guide.drive(resume ?? 0);
  });
}
if (typeof document !== 'undefined')
  document.addEventListener('language-updated', () => {
    if (current) syncTour(...current);
  });
