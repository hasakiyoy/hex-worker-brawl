import { gifts } from '../game/gifts.js';
import { game, net } from '../session.js';
import { getMe, isObservingMode } from '../game/match.js';
import { giftArt } from './props.js';
import { el } from './dom.js';

const seats = '#field .pawn[data-seat], #moFloor .moDesk[data-desk]';
const triggers = '#props, [data-action="props"]';
let picker, ghost, matchId, selected, pointer, hovered;

function available() {
  const g = game.match;
  return (
    g?.freeProps &&
    g.game === matchId &&
    !g.winnerId &&
    !isObservingMode() &&
    !getMe()?.managed &&
    !el('props').disabled &&
    el('giftToggle').checked &&
    !el('arenaView').classList.contains('hidden') &&
    el('hexModal').classList.contains('hidden')
  );
}

function recipient(seat) {
  if (!seat || !game.match) return;
  const player = game.match.players[Number(seat.dataset.seat ?? seat.dataset.desk)];
  if (player?.hp > 0 && player.id !== net.myId) return player;
}

function highlight(seat) {
  if (hovered === seat) return;
  hovered?.classList.remove('giftAim');
  hovered = seat;
  hovered?.classList.add('giftAim');
}

function close() {
  const drag = pointer;
  pointer = selected = matchId = undefined;
  if (drag?.button.hasPointerCapture(drag.id)) drag.button.releasePointerCapture(drag.id);
  highlight(null);
  ghost.hidden = picker.hidden = true;
  picker.classList.remove('dragging', 'aiming');
  el('arenaView').classList.remove('giving');
  for (const button of document.querySelectorAll(triggers))
    button.setAttribute('aria-expanded', 'false');
  for (const seat of document.querySelectorAll('[data-gift-enabled]')) {
    seat.disabled = true;
    delete seat.dataset.giftEnabled;
  }
}

// Mobile desks normally disable seats that cannot receive the selected card.
// Re-apply the override after a board repaint, only while choosing a recipient.
export function syncGiftPicker() {
  if (!picker || picker.hidden) return;
  if (!available()) return close();
  if (selected) {
    for (const seat of document.querySelectorAll('#moFloor .moDesk:disabled')) {
      if (!recipient(seat)) continue;
      seat.dataset.giftEnabled = '';
      seat.disabled = false;
    }
  }
}

function seatAt(e) {
  const seat = document.elementFromPoint(e.clientX, e.clientY)?.closest(seats);
  return recipient(seat) ? seat : null;
}

export function initGiftPicker(send) {
  el('arenaView').insertAdjacentHTML(
    'beforeend',
    `
    <aside id="giftPicker" hidden aria-labelledby="giftTitle">
      <header><strong id="giftTitle">工位互动</strong><small>免费 · 冷却 5 秒</small>
        <span class="giftPrompt"><i></i><b>点击角色送出</b></span>
        <button type="button" class="cancelGift">取消</button>
      </header>
      <div class="giftGrid">${Object.entries(gifts)
        .map(
          ([kind, title]) =>
            '<button type="button" data-give="' +
            kind +
            '"><span class="propIcon ' +
            kind +
            '">' +
            giftArt[kind] +
            '<span>' +
            title +
            '</span></span></button>',
        )
        .join('')}</div>
      <footer>拖到角色上，或点道具再点角色</footer>
    </aside>
    <div id="dragGift" hidden aria-hidden="true"></div>`,
  );
  picker = el('giftPicker');
  ghost = el('dragGift');
  function deliver(kind, seat) {
    const target = available() && recipient(seat);
    close();
    if (target) send(kind, target.id);
  }
  el('props').onclick = () => {
    if (!picker.hidden) return close();
    matchId = game.match?.game;
    if (!available()) return;
    picker.hidden = false;
    const button = [...document.querySelectorAll(triggers)].find((b) => b.getClientRects().length);
    const rect = (button || el('props')).getBoundingClientRect();
    const left = rect.left + (rect.width - picker.offsetWidth) / 2;
    picker.style.left = Math.max(8, Math.min(left, innerWidth - picker.offsetWidth - 8)) + 'px';
    picker.style.top = Math.max(8, rect.top - picker.offsetHeight - 8) + 'px';
    button?.setAttribute('aria-expanded', 'true');
  };

  picker.querySelector('.cancelGift').onclick = close;
  picker.addEventListener('pointerdown', (e) => {
    const button = e.target.closest('[data-give]');
    if (!button || !e.isPrimary || e.button !== 0 || pointer) return;
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, button, kind: button.dataset.give };
    button.setPointerCapture(e.pointerId);
  });
  // Consume the native pan as soon as the drag starts. A fling must not eat the next tap.
  picker.addEventListener(
    'touchmove',
    (e) => {
      if (pointer?.dragging && e.cancelable) e.preventDefault();
    },
    { passive: false },
  );
  picker.addEventListener('pointermove', (e) => {
    if (pointer?.id !== e.pointerId) return;
    if (!pointer.dragging) {
      if (Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) < 6) return;
      pointer.dragging = true;
      picker.classList.add('dragging');
      ghost.innerHTML = giftArt[pointer.kind];
      ghost.hidden = false;
      el('arenaView').classList.add('giving');
    }
    ghost.style.left = e.clientX + 'px';
    ghost.style.top = e.clientY + 'px';
    highlight(seatAt(e));
  });
  picker.addEventListener('pointerup', (e) => {
    if (pointer?.id !== e.pointerId) return;
    const drag = pointer;
    pointer = undefined;
    // Pointer capture keeps the compatibility click on the prop, away from card controls.
    if (drag.dragging) deliver(drag.kind, seatAt(e));
  });
  for (const type of ['pointercancel', 'lostpointercapture'])
    picker.addEventListener(type, (e) => {
      if (pointer?.id === e.pointerId) close();
    });
  picker.addEventListener('click', (e) => {
    const button = e.target.closest('[data-give]');
    if (picker.hidden || !button || pointer) return;
    selected = button.dataset.give;
    picker.querySelector('.giftPrompt i').innerHTML = giftArt[selected];
    picker.classList.add('aiming');
    // Anchor the tap hint over the hand, leaving both rows of desks tappable.
    const hand = el('arenaView').hasAttribute('data-phone') ? el('moCards') : el('props');
    picker.style.top =
      Math.max(
        8,
        Math.min(
          innerHeight - picker.offsetHeight - 8,
          hand.getBoundingClientRect().bottom - picker.offsetHeight,
        ),
      ) + 'px';
    picker.style.left = Math.max(8, (innerWidth - picker.offsetWidth) / 2) + 'px';
    el('arenaView').classList.add('giving');
    syncGiftPicker();
  });
  document.addEventListener(
    'click',
    (e) => {
      if (picker.hidden || picker.contains(e.target) || e.target.closest(triggers)) return;
      const seat = e.target.closest(seats);
      if (selected && seat) {
        e.preventDefault();
        e.stopPropagation();
        deliver(selected, seat);
      } else close();
    },
    true,
  );
  document.addEventListener('keydown', (e) => {
    if (!picker.hidden && e.key === 'Escape') close();
  });
  el('giftToggle').addEventListener('change', close);
  window.addEventListener('blur', close);
  window.addEventListener('resize', close);
}
