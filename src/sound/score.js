// Original eight-bar theme “电梯还在一楼”. Generate the same PCM for playback,
// offline listening and tests. No network requests or gameplay random numbers.
export const rate = 24000;
export const tracks = {
  day: { name: '开放工位 · 电钢琴与贝斯', bpm: 106 },
  night: { name: '午夜加班 · 低保真慢拍', bpm: 78 },
  review: { name: '年终述职 · 低音拨弦', bpm: 96 },
};
// Bass, chord voicing, melody (eighth notes, zero = rest).
const score = [
  [36, [52, 55, 59, 62], [0, 64, 67, 0, 71, 69, 67, 0]],
  [33, [48, 52, 55, 59], [64, 0, 60, 62, 0, 64, 0, 0]],
  [38, [53, 57, 60, 64], [0, 65, 69, 0, 72, 71, 69, 0]],
  [31, [53, 57, 59, 64], [67, 0, 62, 0, 0, 59, 62, 0]],
  [36, [52, 55, 59, 62], [0, 64, 67, 0, 71, 69, 67, 0]],
  [40, [50, 55, 59, 64], [71, 0, 74, 0, 0, 71, 67, 0]],
  [41, [52, 55, 57, 60], [69, 0, 72, 71, 0, 69, 65, 0]],
  [31, [53, 55, 59, 62], [62, 0, 59, 0, 60, 0, 0, 0]],
];

const tau = 2 * Math.PI;
const hz = (note) => 440 * 2 ** ((note - 69) / 12);
function clip(seconds, fn) {
  const data = new Float32Array(Math.round(seconds * rate));
  for (let i = 0; i < data.length; i++)
    data[i] = fn(i / rate) * Math.min(1, i / 36, (data.length - 1 - i) / 160);
  return data;
}
function tone(midi, seconds, voice) {
  const w = tau * hz(midi);
  return clip(seconds, (t) => {
    const x = w * t;
    if (voice === 'pluck')
      return (
        (Math.sin(x) +
          0.62 * Math.sin(2 * x) +
          0.3 * Math.sin(3 * x) +
          0.23 * Math.sin(5 * x) * Math.exp(-42 * t)) *
        Math.exp(-9 * t)
      );
    if (voice === 'bass')
      return (Math.sin(x) + 0.38 * Math.sin(2 * x) + 0.1 * Math.sin(3 * x)) * Math.exp(-4 * t);
    if (voice === 'felt')
      return (
        Math.min(1, t * 48) *
        (Math.sin(x + 0.055 * Math.sin(t * 23)) + 0.18 * Math.sin(2.002 * x)) *
        Math.exp(-2.7 * t)
      );
    return (
      (Math.sin(x + 0.7 * Math.exp(-10 * t) * Math.sin(x * 2.001)) + 0.26 * Math.sin(x * 1.003)) *
      Math.exp(-3.8 * t)
    );
  });
}
// Locally seeded, band-limited noise for keycaps, taps and the drum kit.
function noise(seconds, decay, band) {
  let seed = 53,
    low = 0,
    mid = 0;
  return clip(seconds, (t) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    low += band * (seed / 2147483648 - 1 - low);
    mid += 0.09 * (low - mid);
    return (low - mid) * Math.exp(-decay * t);
  });
}
function mix(out, time, sample, gain) {
  const start = Math.round(time * rate);
  for (let i = 0; i < sample.length; i++) out[(start + i) % out.length] += gain * sample[i];
}
export function music(scene) {
  const beat = 60 / tracks[scene].bpm;
  const out = new Float32Array(Math.round(32 * beat * rate));
  const night = scene === 'night',
    meeting = scene === 'review';
  const voice = night ? 'felt' : meeting ? 'pluck' : 'keys';
  const kick = clip(
    0.22,
    (t) => Math.sin(tau * (54 * t + 1.6 * (1 - Math.exp(-52 * t)))) * Math.exp(-18 * t),
  );
  const snare = noise(0.18, 24, 0.42),
    hat = noise(0.085, 54, 0.83);
  const bank = new Map();
  function play(t, n, v, amp) {
    const id = v + n;
    if (!bank.has(id)) bank.set(id, tone(n, v === 'felt' ? 1.35 : v === 'keys' ? 0.96 : 0.66, v));
    mix(out, t, bank.get(id), amp);
  }
  score.forEach(([root, chord, melody], bar) => {
    const at = (i) => (bar * 4 + i / 2 + (i % 2 ? (night ? 0.105 : 0.045) : 0)) * beat;
    melody.forEach((n, i) => {
      if (!n) return;
      play(at(i), n - (meeting ? 12 : 0), voice, i % 2 ? 0.32 : 0.39);
      if (!meeting) play(at(i) + beat * 0.75, n, voice, night ? 0.069 : 0.031);
    });
    if (meeting) {
      // Short staccato answers with a pause before the last bar's punch line.
      play(at(0), root, 'pluck', 0.54);
      play(at(3), root + 7, 'pluck', 0.38);
      if (bar !== 7) play(at(6), root + 12, 'pluck', 0.32);
      for (const i of [2, bar === 7 ? 7 : 5])
        chord.slice(1).forEach((n, j) => play(at(i) + j * 0.018, n, 'pluck', 0.14));
      mix(out, at(4), snare, 0.1);
    } else {
      for (const i of night ? [0, 5] : [0, 3, 6])
        play(at(i), root + (i === 3 ? 7 : i ? 12 : 0), 'bass', i ? 0.22 : 0.34);
      for (const i of night ? [0, 4] : [0, 5])
        chord.forEach((n, j) => play(at(i) + j * 0.009, n, voice, 0.112));
      for (const i of [0, bar % 2 ? 5 : 4]) mix(out, at(i), kick, night ? 0.29 : 0.2);
      for (const i of [2, 6]) mix(out, at(i), snare, night ? 0.36 : 0.23);
      for (let i = 0; i < 8; i++) mix(out, at(i), hat, i % 2 ? 0.066 : 0.039);
    }
  });
  // Tails wrap into bar one. Leave headroom for other feedback at full volume.
  let peak = 0;
  for (const x of out) peak = Math.max(peak, Math.abs(x));
  return out.map((x) => (x * 0.52) / peak);
}

export function effect(id) {
  const out = new Float32Array(rate * (id === 'link' ? 1 : 0.6));
  const note = (at, midi, amp, length = 0.18) => mix(out, at, tone(midi, length, 'felt'), amp);
  const click = (at, f, amp) => {
    mix(out, at, noise(0.075, 85, 0.66), amp);
    mix(
      out,
      at,
      clip(0.08, (t) => Math.sin(tau * f * t) * Math.exp(-72 * t)),
      amp * 0.54,
    );
  };
  switch (id) {
    case 'punch':
      click(0, 156, 0.47);
      click(0.067, 332, 0.38);
      note(0.104, 78, 0.3, 0.14);
      note(0.27, 83, 0.26, 0.26);
      break;
    case 'tap':
      click(0, 540, 0.23);
      break;
    case 'card':
      click(0, 378, 0.5);
      click(0.055, 295, 0.38);
      click(0.103, 485, 0.25);
      break;
    case 'hit':
      mix(
        out,
        0,
        clip(0.18, (t) => Math.sin(tau * (76 * t + 1.15 * (1 - Math.exp(-56 * t)))) * Math.exp(-20 * t)),
        0.43,
      );
      mix(out, 0, noise(0.12, 34, 0.39), 0.33);
      break;
    case 'merge':
      click(0, 232, 0.62);
      click(0.071, 405, 0.47);
      note(0.132, 83, 0.29, 0.35);
      break;
    case 'turn':
      click(0, 285, 0.35);
      note(0.035, 72, 0.24, 0.095);
      note(0.127, 79, 0.22, 0.145);
      break;
    case 'link':
      note(0, 83, 0.32, 0.105);
      [67, 71, 76].forEach((pitch, i) => note(0.19 + 0.142 * i, pitch, 0.31, 0.38));
      break;
    case 'rage':
      click(0, 152, 0.4);
      [51, 46, 39].forEach((n, i) => note(0.025 + i * 0.115, n, 0.33, 0.28));
      break;
    case 'sweep':
      mix(out, 0, noise(0.32, 93, 0.84), 0.28);
      [0.04, 0.12, 0.2].forEach((at, i) => click(at, 300 - 60 * i, 0.34));
      note(0.24, 47, 0.25);
      break;
    case 'ko':
      click(0, 195, 0.29);
      note(0.05, 53, 0.25);
      note(0.17, 41, 0.25);
      break;
    case 'curse':
      [67, 64, 60].forEach((n, i) => note(i * 0.08, n, 0.21, 0.105));
      break;
    case 'heal':
      note(0, 65, 0.2);
      note(0.13, 72, 0.2, 0.25);
      break;
    case 'guard':
      click(0, 320, 0.26);
      note(0.04, 57, 0.21);
      note(0.04, 64, 0.17);
      break;
    case 'win':
    case 'lose':
      (id === 'win' ? [60, 64, 67, 72] : [64, 60, 57, 53]).forEach((n, i) =>
        note(i * 0.095, n, 0.23, 0.258),
      );
      break;
    case 'finish':
      note(0, 60, 0.26, 0.34);
      note(0.08, 67, 0.21, 0.32);
      break;
    case 'chat':
      note(0, 76, 0.145, 0.1);
      break;
    case 'hex':
      note(0, 69, 0.21);
      note(0.08, 74, 0.17);
      break;
    default:
      throw new Error('Unknown audio cue ' + id);
  }
  return out;
}
