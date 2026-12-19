import { effect, music, rate } from './sound/score.js';
import Renderer from './sound/render.worker.js?worker&inline';

const storageKey = 'hex.mixer.v1';
function preferences() {
  const settings = { music: 34, effects: 78, musicMute: false, effectsMute: false };
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    for (const k of Object.keys(settings)) {
      const value = saved?.[k];
      if (typeof value === 'boolean' && k.endsWith('Mute')) settings[k] = value;
      if (!k.endsWith('Mute') && Number.isInteger(value) && value >= 0 && value <= 100)
        settings[k] = value;
    }
  } catch {
    /* Private windows may restrict storage. */
  }
  return settings;
}

const settings = preferences();
const bank = new Map(),
  last = new Map(),
  buses = {};
let ctx,
  paused = false,
  scene = 'day',
  current,
  pending;
function level(bus) {
  return settings[bus + 'Mute'] ? 0 : (settings[bus] / 100) * (bus === 'music' ? 0.5 : 0.78);
}
function buffer(name, data) {
  const b = ctx.createBuffer(1, data.length, rate);
  b.copyToChannel(data, 0);
  bank.set(name, b);
  return b;
}
function switchMusic() {
  if (!ctx || current?.name === scene || paused) return;
  if (!bank.has(scene)) {
    if (pending?.name === scene) return;
    pending?.worker.terminate();
    const name = scene;
    const fallback = () => {
      pending?.worker.terminate();
      pending = null;
      if (scene !== name) return;
      buffer(name, music(name));
      switchMusic();
    };
    try {
      const worker = new Renderer();
      pending = { worker, name };
      worker.onmessage = ({ data }) => {
        if (pending?.worker !== worker) return;
        worker.terminate();
        pending = null;
        buffer(name, data);
        switchMusic();
      };
      worker.onerror = () => {
        if (pending?.worker === worker) fallback();
      };
      worker.postMessage(name);
    } catch {
      fallback();
    }
    return;
  }
  const node = ctx.createBufferSource(),
    env = ctx.createGain();
  node.buffer = bank.get(scene);
  node.loop = true;
  node.connect(env).connect(buses.music);
  const now = ctx.currentTime;
  let start = now;
  if (current) {
    const { source, fade, at } = current;
    // Cancel even a queued fade-in. The next loop starts exactly when the old one stops.
    const gain = Math.min(1, Math.max(0, (now - at) / 0.32));
    fade.gain.cancelScheduledValues(now);
    fade.gain.setValueAtTime(gain, now);
    start = now + 0.2;
    fade.gain.linearRampToValueAtTime(0, start);
    source.stop(start);
  }
  env.gain.setValueAtTime(0, now);
  env.gain.setValueAtTime(0, start);
  env.gain.linearRampToValueAtTime(1, start + 0.32);
  node.start(start);
  current = { name: scene, source: node, fade: env, at: start };
}
export const Sound = {
  settings,
  init() {
    if (paused) return;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        ctx = new AC();
      } catch {
        return;
      }
      const guard = ctx.createDynamicsCompressor();
      guard.threshold.value = -9;
      guard.ratio.value = 7;
      guard.knee.value = 6;
      guard.connect(ctx.destination);
      for (const id of ['music', 'effects']) {
        buses[id] = ctx.createGain();
        buses[id].gain.value = level(id);
        buses[id].connect(guard);
      }
      switchMusic();
    }
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') ctx.resume().catch(() => {});
  },
  pause(value) {
    paused = value;
    if (!ctx) return;
    if (value) ctx.suspend().catch(() => {});
    else {
      this.init();
      switchMusic();
    }
  },
  setScene(name) {
    scene = name;
    if (pending && pending.name !== name) {
      pending.worker.terminate();
      pending = null;
    }
    switchMusic();
  },
  update(bus, volume, mute) {
    settings[bus] = volume;
    settings[bus + 'Mute'] = mute;
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings));
    } catch {
      /* In-memory preferences still work. */
    }
    if (ctx) buses[bus].gain.setTargetAtTime(level(bus), ctx.currentTime, 0.013);
  },
  play(id) {
    if (!ctx || paused || !level('effects')) return;
    const now = ctx.currentTime;
    if (now - (last.get(id) ?? -1) < (id === 'tap' ? 0.07 : 0.09)) return;
    last.set(id, now);
    const node = ctx.createBufferSource();
    node.buffer = bank.get(id) ?? buffer(id, effect(id));
    node.connect(buses.effects);
    node.start(
      now +
        ({ hit: 0.073, link: 0.105, merge: 0.08, finish: 0.21, win: 0.27, lose: 0.27, rage: 0.13 }[id] ||
          0),
    );
  },
};
