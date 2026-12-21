import { initMotion } from './motion.js';
import { Sound } from '../audio.js';
import { tracks } from '../sound/score.js';
import { cueTracker } from '../sound/events.js';
import { ui } from '../session.js';
import { el, showToast } from './dom.js';

const cues = cueTracker();
export function playChanges(g, me, turn, restore) {
  for (const cue of cues(g, me, turn, restore)) {
    if (cue === 'rage') showToast('🔥 终审狂暴 · 永久增伤 30% · 减伤 20%', 'rage');
    Sound.play(cue);
  }
}
export function initSound() {
  initMotion();
  const modal = el('soundDialog');
  const settings = Sound.settings;
  document.addEventListener(
    'click',
    (e) => {
      if (!e.isTrusted || ui.covered) return;
      Sound.init();
      if (e.target.closest('button:not(:disabled)') && !e.target.closest('#soundDialog'))
        Sound.play('tap');
    },
    true,
  );
  const open = () => {
    el('trackName').textContent = tracks[document.documentElement.dataset.scene].name;
    modal.showModal();
  };
  el('soundSettings').onclick = el('btnMute').onclick = open;
  el('closeSound').onclick = el('doneSound').onclick = () => modal.close();
  el('trySound').onclick = () => Sound.play('merge');
  for (const id of ['music', 'effects']) {
    const slider = el(id + 'Vol'),
      toggle = el(id + 'Mute'),
      output = el(id + 'Level');
    function render() {
      slider.value = settings[id];
      const muted = settings[id + 'Mute'] || !settings[id];
      output.textContent = slider.value + '%';
      toggle.textContent = muted ? '取消静音' : '静音';
      toggle.setAttribute('aria-pressed', String(muted));
      slider.setAttribute('aria-valuetext', output.textContent + (muted ? ' · 静音' : ''));
    }
    slider.oninput = () => {
      Sound.init();
      Sound.update(id, slider.valueAsNumber, false);
      render();
    };
    toggle.onclick = () => {
      Sound.update(
        id,
        settings[id] || (id === 'music' ? 34 : 78),
        !!settings[id] && !settings[id + 'Mute'],
      );
      render();
    };
    render();
  }
  document.addEventListener('visibilitychange', () => Sound.pause(document.hidden || ui.covered));
}
