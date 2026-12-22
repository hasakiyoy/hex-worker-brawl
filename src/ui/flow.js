import { openBasics } from './basics.js';
import { endTour, syncTour } from './tour.js';
import { coachingNote, comboStep, example } from './orientation.js';
import { motionLevel } from './motion.js';
import { net } from '../session.js';
import { el, escapeHtml as esc } from './dom.js';

let folded = false,
  currentGame;
function advice({ g, me, turn, c, need, playable }, mobile, ready) {
  const r = g.roundNum,
    lesson = g.training;
  const find = (id) => me.hand.find((x) => x.id === id);
  if (me.auto) return ['托管中', '随时收回托管，继续亲自出牌。'];
  if (!turn)
    return [
      '陪练行动中',
      r === 3 ? '本轮结束后，剩余心态更高的一方获胜。' : '等对手出完牌，就会轮到你。',
    ];
  if (mobile && c && playable(c)) {
    if (need)
      return [
        '选择目标',
        need === 'foe' ? '点上方带虚线框的对手，再点「出牌」。' : '点亮起的治疗对象，再点「出牌」。',
      ];
    return ['确认出牌', '点右下方「出牌」打出这张牌。'];
  }
  if (me.cardsPlayedThisTurn || !ready) {
    const title = ready ? '可以继续出牌' : '可以交接工作了';
    return [
      title,
      ready
        ? `还剩 ${me.mana} 点咖啡因，可以再出一张。想结束就点『交接工作』。`
        : `还剩 ${me.mana} 点咖啡因，当前没有可出的牌。点『交接工作』让对手行动。`,
    ];
  }
  if (r === 2 && lesson.merged && me.hand.some((x) => x.id === 'day_task' && x.star === 2))
    return ['同名牌自动合成', '两张「拆分需求」合成一张★，攻击从 3 点升到 5 点。点这张牌试试。'];
  if (r === 1 && find('day_task'))
    return [
      '打出第一张牌',
      mobile
        ? '点下方「拆分需求」，选对手，再点「出牌」。'
        : '已锁定对手。点击底部「拆分需求」，对目标攻击 3 点。',
    ];
  return [
    r === 2 ? '自动合成' : '自由出牌',
    r === 2
      ? '摸到同名的一星牌会自动合成。你可以继续出牌或点「交接工作」。'
      : '点亮起的手牌即可出牌，也可以点「交接工作」。',
  ];
}
function guide(node, s, mobile, restart = false) {
  const { g, me, turn } = s;
  const r = g.roundNum;
  // Use the same decision as the active hand, including discounts and turn restrictions.
  const ready = mobile ? me.hand.some(s.playable) : s.hasPlayable;
  const combo = r === 3 && turn && !me.auto ? comboStep(s, mobile) : null;
  const [title, msg] = combo ? ['职场 × 生活', combo.zh] : advice(s, mobile, ready);
  const step = ['出牌', '合成', '联动'][r - 1];
  const icon = r === 1 ? '📋' : r === 2 ? '★' : '✦';
  const idx = combo ? combo.index : me.hand.findIndex((c) => c.id === 'day_task');
  const cards = el(mobile ? 'moCards' : 'handRow');
  for (const [i, card] of Array.from(cards.children).entries()) {
    card.classList.toggle(
      'coachPick',
      !folded &&
        turn &&
        i === idx &&
        (combo || !s.c) &&
        !card.classList.contains('disabled') &&
        (!mobile || card.classList.contains('playable')),
    );
  }
  const finish = mobile ? 'moEnd' : 'btnEndTurn';
  el(finish).classList.toggle('coachPick', !folded && turn && !me.auto && (combo ? !!combo.end : !ready));
  if (mobile) el('moMode').textContent = '入职短局 · 3 轮';
  const guideActive = !folded && turn && !me.auto;
  if (mobile) {
    for (const target of el('moFloor').querySelectorAll('.moDesk')) {
      target.classList.toggle(
        'coachPick',
        !!(guideActive && !combo && s.need && target.classList.contains('legal')),
      );
    }
    el('moPlay').classList.toggle(
      'coachPick',
      !!(guideActive && (combo ? combo.play : s.c && !s.need && s.playable(s.c))),
    );
  }
  const note = coachingNote(s, mobile);
  node.innerHTML =
    '<section class="guideBox"><div class="coachLine"><strong>' +
    '<span class="lessonIcon" aria-hidden="true">' +
    icon +
    '</span>' +
    r +
    ' / 3 · ' +
    step +
    '</strong><button type="button" aria-expanded="' +
    !folded +
    '">' +
    (folded ? '展开提示' : '收起提示') +
    '</button></div>' +
    (folded
      ? ''
      : '<div class="coachBody" aria-live="polite">' +
        '<b>' +
        title +
        '</b> <span' +
        (combo ? ' data-en="' + esc(combo.en) + '"' : '') +
        '>' +
        msg +
        '</span>' +
        (note ? '<div class="coachNote">' + note + '</div>' : '') +
        (turn && !me.auto ? '<button type="button" class="reviewBasics" data-en="Review basics">查阅基础说明</button>' : '') +
        '</div>' +
        example(r, mobile)) +
    '</section>';
  const review = node.querySelector('.reviewBasics');
  if (review) review.onclick = () => {
    endTour();
    openBasics({
      resume: () => {
        if (review.isConnected) syncTour(node, s, mobile, ready, folded);
      },
    });
  };
  const demo = node.querySelector('details');
  if (demo)
    demo.ontoggle = () => {
      if (demo.open) {
        endTour();
        demo.querySelector('.demoSheet').scrollTop = 0;
      } else if (demo.isConnected) syncTour(node, s, mobile, ready, folded);
      if (!mobile) el('guideSlot').scrollTop = 0;
    };
  node.querySelector('.coachLine button').onclick = () => {
    folded = !folded;
    guide(node, s, mobile, !folded);
  };
  syncTour(node, s, mobile, ready, folded, restart);
}
export function renderFlow(node, s) {
  const { g, watching, turn } = s,
    mobile = node.id === 'mobileFlow';
  if (currentGame !== g.game) {
    folded = false;
    currentGame = g.game;
  }
  const guideOn = g.training && !watching && !g.winnerId;
  if (!mobile) el('arenaView').toggleAttribute('data-training', !!g.training);
  node.hidden = !!g.winnerId || (!!g.training && !guideOn);
  if (!guideOn) {
    endTour();
    el(mobile ? 'moEnd' : 'btnEndTurn').classList.remove('coachPick');
    if (mobile) el('moPlay').classList.remove('coachPick');
  }
  if (node.hidden) {
    node.replaceChildren();
    return;
  }
  if (guideOn) {
    guide(node, s, mobile);
    return;
  }
  const banner = el(mobile ? 'moActor' : 'turnBanner');
  if (turn) {
    banner.textContent = mobile
      ? '轮到你了'
      : '⚡ 轮到你了 · 当前锁定【' + (s.targetObj?.name || '无') + '】';
    const id = g.game + '/' + g.roundNum + '/' + g.activeIdx;
    if (banner.dataset.lastCue !== id) {
      banner.dataset.lastCue = id;
      if (motionLevel() === 'full')
        banner.animate([{ filter: 'brightness(1.8)' }, { filter: 'brightness(1)' }], {
          id: 'battle',
          duration: 800,
          iterations: 2,
        });
    }
  }
  const queue = [...g.players.slice(g.activeIdx), ...g.players.slice(0, g.activeIdx)].filter(
    (p) => p.hp > 0,
  );
  let list = node.querySelector('.orderBox ol');
  if (!list || node.dataset.match !== g.game) {
    node.dataset.match = g.game;
    node.innerHTML =
      '<section class="orderBox"><button type="button" class="orderToggle" aria-expanded="false" aria-controls="' +
      node.id +
      'List"><strong>行动顺序</strong><span>展开</span></button>' +
      '<ol id="' +
      node.id +
      'List" hidden tabindex="0" aria-label="从当前玩家开始的行动顺序"></ol></section>';
    list = node.querySelector('ol');
    const toggle = node.querySelector('.orderToggle');
    node.onkeydown = (e) => {
      if (e.key === 'Escape' && !list.hidden) {
        toggle.click();
        toggle.focus();
      }
    };
    toggle.onclick = () => {
      list.hidden = !list.hidden;
      toggle.setAttribute('aria-expanded', String(!list.hidden));
      toggle.querySelector('span').textContent = list.hidden ? '展开' : '收起';
    };
    delete node.dataset.order;
  }
  const key = JSON.stringify(queue.map((p) => [p.id, p.name, p.auto, p.team]));
  if (node.dataset.order === key) return;
  node.dataset.order = key;
  list.innerHTML = queue
    .map(
      (p, i) =>
        '<li data-team="' +
        p.team +
        '" ' +
        (i === 0 ? 'aria-current="step"' : '') +
        '><b>' +
        (i === 0 ? '▶' : i + 1) +
        '</b><span>' +
        esc(p.name) +
        '</span>' +
        (p.id === net.myId ? '<em>我</em>' : '') +
        (p.auto ? '<em>托管</em>' : '') +
        '</li>',
    )
    .join('');
  list.scrollTop = list.scrollLeft = 0;
}
