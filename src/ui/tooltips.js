import { el, escapeHtml } from './dom.js';
import { ui } from '../session.js';

let tipTimer = 0,
  tipNode = null;

function hideTip() {
  clearTimeout(tipTimer);
  tipNode = null;
  el('fastTip').classList.add('hidden');
}

function showTip(node) {
  if (tipNode === node) return;
  hideTip();
  tipNode = node;
  tipTimer = setTimeout(
    () => {
      if (!node.isConnected || ui.covered) return;
      const box = el('fastTip'),
        rect = node.getBoundingClientRect();
      const [heading, body] = node.dataset.tip.split('｜');
      box.innerHTML =
        '<strong>' +
        escapeHtml(heading) +
        '</strong>' +
        (body ? '<div>' + escapeHtml(body) + '</div>' : '');
      const hand = node.parentElement?.id === 'handRow';
      box.classList.toggle('inspectCard', hand);
      if (hand) {
        const preview = node.querySelector('.card-art').cloneNode(true);
        box.prepend(preview);
        if (node.dataset.estimate) {
          const line = document.createElement('p');
          line.textContent = node.dataset.estimate;
          box.append(line);
        }
      }
      box.classList.remove('hidden');
      const top = rect.top - box.offsetHeight - (hand ? 30 : 10);
      box.style.left =
        Math.max(
          8,
          Math.min(innerWidth - box.offsetWidth - 12, rect.left + rect.width / 2 - box.offsetWidth / 2),
        ) + 'px';
      box.style.top =
        Math.max(
          6,
          hand || top >= 6 ? top : Math.min(innerHeight - box.offsetHeight - 8, rect.bottom + 10),
        ) + 'px';
    },
    node.parentElement?.id === 'handRow' ? 110 : 230,
  );
}

function initTooltips() {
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
