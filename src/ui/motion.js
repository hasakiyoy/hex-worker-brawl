import { el } from './dom.js';
const key = 'hex.visuals.v1';
const levels = ['full', 'lite', 'off'];
export const motionLevel = () => document.documentElement.dataset.motion || 'full';

export function initMotion() {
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
