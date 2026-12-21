import { clearGift } from './gifts.js';
import { el } from './dom.js';
const key = 'hex.visuals.v1';
const levels = ['full', 'lite', 'off'];
export const motionLevel = () => document.documentElement.dataset.motion || 'full';

export function initMotion() {
  const toggle = el('giftToggle');
  const pref = 'hex.gifts.v1';
  try {
    toggle.checked = localStorage.getItem(pref) !== 'off';
  } catch {}
  function applyGifts() {
    document.documentElement.toggleAttribute('data-hide-gifts', !toggle.checked);
    if (!toggle.checked) clearGift();
  }
  toggle.onchange = () => {
    try {
      localStorage.setItem(pref, toggle.checked ? 'on' : 'off');
    } catch {}
    applyGifts();
  };
  applyGifts();
  const select = el('motionLevel'),
    system = matchMedia('(prefers-reduced-motion: reduce)');
  try {
    const saved = localStorage.getItem(key);
    if (levels.includes(saved)) select.value = saved;
  } catch {}
  const apply = () => {
    document.documentElement.dataset.motion = system.matches ? 'off' : select.value;
    el('systemMotion').hidden = !system.matches;
    select.disabled = system.matches;
    for (const a of document.getAnimations()) if (a.id === 'battle') a.cancel();
  };
  select.onchange = () => {
    try {
      localStorage.setItem(key, select.value);
    } catch {}
    apply();
  };
  system.addEventListener('change', apply);
  apply();
}
