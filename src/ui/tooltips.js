import { el, escapeHtml } from './dom.js';
import { ui } from '../session.js';

let tipTimer = 0,
  tipNode = null,
  tipObserver;
const gap = 12;
const margin = 8;

function hideTip() {
  clearTimeout(tipTimer);
  tipObserver?.disconnect();
  tipNode = null;
  el('fastTip').classList.add('hidden');
}

// Allow a slightly narrower panel before switching sides near the right edge.
// The y coordinate always follows the hand, even on a short screen.
export function handTipBounds(rect, width, height, panelHeight) {
  const right = width - rect.right - gap - margin;
  const left = rect.left - gap - margin;
  const onRight = right >= 260 || right >= left;
  const panelWidth = Math.min(340, Math.max(0, Math.floor(onRight ? right : left)));
  const x = onRight ? rect.right + gap : rect.left - gap - panelWidth;
  const y = (rect.top + rect.bottom - panelHeight) / 2;
  return {
    width: panelWidth,
    left: Math.round(x),
    top: Math.max(margin, Math.round(Math.min(y, height - margin - panelHeight))),
  };
}

function positionHandTip() {
  if (!tipNode?.isConnected) return hideTip();
  const box = el('fastTip');
  const rect = tipNode.getBoundingClientRect();
  const bounds = handTipBounds(rect, innerWidth, innerHeight, box.offsetHeight);
  box.style.width = bounds.width + 'px';
  box.style.left = bounds.left + 'px';
  box.style.top = bounds.top + 'px';
}

function showTip(node) {
  if (tipNode === node) return;
  hideTip();
  tipNode = node;
  const hand = node.matches('#handRow .card-item, #specHandRow .card-item');
  tipTimer = setTimeout(
    () => {
      if (!node.isConnected || ui.covered) return;
      const box = el('fastTip');
      const [heading, body] = node.dataset.tip.split('｜');
      box.innerHTML =
        '<strong>' +
        escapeHtml(heading) +
        '</strong>' +
        (body ? '<div>' + escapeHtml(body) + '</div>' : '');
      box.style.removeProperty('width');
      box.classList.toggle('inspectCard', hand);
      if (hand && node.dataset.estimate) {
        const line = document.createElement('p');
        line.textContent = node.dataset.estimate;
        box.append(line);
      }
      box.classList.remove('hidden');
      if (hand) {
        positionHandTip();
        // English localization and wrapping may change the panel height after paint.
        tipObserver ??= new ResizeObserver(() => {
          if (tipNode && box.classList.contains('inspectCard')) positionHandTip();
        });
        tipObserver.observe(box);
        return;
      }
      const rect = node.getBoundingClientRect();
      const top = rect.top - box.offsetHeight - 10;
      box.style.left =
        Math.max(
          8,
          Math.min(innerWidth - box.offsetWidth - 12, rect.left + rect.width / 2 - box.offsetWidth / 2),
        ) + 'px';
      box.style.top =
        Math.max(6, top >= 6 ? top : Math.min(innerHeight - box.offsetHeight - 8, rect.bottom + 10)) +
        'px';
    },
    hand ? 110 : 230,
  );
}

function initTooltips() {
  window.addEventListener('transitionend', (e) => {
    if (
      e.target === tipNode &&
      e.propertyName === 'transform' &&
      el('fastTip').matches('.inspectCard:not(.hidden)')
    )
      positionHandTip();
  });
  window.addEventListener('pointerover', (e) => {
    const node = e.target.closest?.('[data-tip]');
    if (node && e.pointerType !== 'touch') showTip(node);
    else hideTip();
  });
  window.addEventListener('pointerout', (e) => {
    if (tipNode && !tipNode.contains(e.relatedTarget)) hideTip();
  });
  window.addEventListener('focusin', (e) => {
    if (e.target.dataset?.tip) showTip(e.target);
  });
  for (const ev of ['scroll', 'resize', 'blur', 'focusout', 'pointerdown'])
    window.addEventListener(ev, hideTip, true);
}
export { hideTip, initTooltips };
