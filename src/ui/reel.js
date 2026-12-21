import { gifts } from '../game/gifts.js';
import { giftArt } from './props.js';
import { interact, clearGift } from './gifts.js';
import { workday } from '../data/decks.js';
import { roles } from '../data/roles.js';
import { Sound } from '../audio.js';
import { el } from './dom.js';
import { cardArt, portrait } from './art.js';
import { runShot, cutShot, demoIds } from './cinematics.js';
import { motionLevel } from './motion.js';

// Display-only rehearsal. Never write to game.match or send a game action.
export function initReel() {
  const modal = el('reel'),
    field = el('reelStage'),
    strip = el('reelCards');
  const cards = demoIds.map((id) => workday.cards.find((c) => c.id === id));
  let selected = 0;
  const giftTab = el('giftReel');
  const giftIds = Object.keys(gifts);
  let showingGifts = false;
  function play(freeze = false) {
    clearGift();
    cutShot();
    const card = showingGifts ? null : cards[selected],
      full = motionLevel() === 'full';
    const positions = showingGifts
      ? [
          [23, 63],
          [72, 45],
        ]
      : card
        ? [
            [50, 77],
            [18, 30],
            [17, 71],
            [82, 30],
            [83, 71],
            [50, 28],
          ]
        : [
            [50, 35],
            [14, 58],
            [32, 75],
            [50, 80],
            [68, 75],
            [86, 58],
          ];
    const players = positions.map((_, i) => {
      const r = roles[[3, 4, 11, 8, 10, 6][i]];
      return {
        role: r.id,
        id: i,
        name: r.name,
        hp: 42,
        team: card || showingGifts ? 1 + (i % 2) : i ? 2 : 1,
        boss: !showingGifts && !card && !i,
      };
    });
    field.replaceChildren();
    const seats = positions.map(([x, y], i) => {
      const node = document.createElement('div');
      node.className = 'reelSeat' + (players[i].team === 2 ? ' foe' : '');
      node.style.left = x + '%';
      node.style.top = y + '%';
      node.innerHTML = portrait(players[i]) + '<span>' + players[i].name + '</span>';
      field.append(node);
      return node;
    });
    [...strip.children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === selected)));
    el('freezeReel').disabled = el('playReel').disabled = !full;
    el('reelHint').textContent = full ? '仅供预览，不消耗卡牌' : '请在影音设置开启完整演出';
    if (!full) return;
    if (showingGifts) {
      el('reelHint').textContent = '仅供预览，不占用回合次数';
      interact(field, seats, { kind: giftIds[selected], from: 0, to: 1 }, true, freeze);
      return;
    }
    if (!freeze) Sound.play(!card ? 'rage' : card.id === 'office_127' ? 'punch' : 'card');
    runShot({
      preview: true,
      freeze,
      field,
      seats,
      players,
      card,
      play: {
        from: 0,
        aim: card?.heal ? 2 : 3,
        to: card?.groupHeal ? [0, 1, 2, 3, 4, 5] : card?.heal ? [2] : [1, 3, 5],
      },
      changes: card?.aoePoison ? [1, 3, 5].map((i) => ({ i, overtime: 1 })) : [],
    });
  }
  function buildStrip(show) {
    showingGifts = show;
    selected = 0;
    strip.replaceChildren();
    giftTab.setAttribute('aria-pressed', String(show));
    giftTab.textContent = show ? '卡牌演出' : '互动道具';
    strip.classList.toggle('giftStrip', show);
    field.classList.toggle('giftStage', show);
    (show ? giftIds : cards).forEach((c, i) => {
      const b = document.createElement('button');
      b.innerHTML = show
        ? giftArt[c] + '<span>' + gifts[c] + '</span>'
        : (c ? cardArt(c) : portrait({ role: 'c_storm', boss: true })) +
          '<span>' +
          (c?.name || 'BOSS 登场') +
          '</span>';
      b.onclick = () => {
        selected = i;
        play();
      };
      strip.append(b);
    });
  }
  giftTab.onclick = () => {
    buildStrip(!showingGifts);
    play();
  };
  el('showReel').onclick = () => {
    giftTab.hidden = !el('giftToggle').checked;
    buildStrip(false);
    modal.showModal();
    play();
  };
  el('closeReel').onclick = () => modal.close();
  modal.onclose = () => {
    clearGift();
    cutShot();
    field.replaceChildren();
  };
  el('playReel').onclick = () => play();
  el('freezeReel').onclick = () => play(true);
}
