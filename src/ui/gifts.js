import { isGift, gifts } from '../game/gifts.js';
import { giftArt, flower, coin, sheet, yolk } from './props.js';
import { el } from './dom.js';

let active;
export function clearGift() {
  if (active) {
    for (const a of active.getAnimations({ subtree: true })) a.cancel();
    active.remove();
  }
  active = null;
}

// Use screen coordinates so a seat rerender or the next card can't clip the effect.
// The overlay is local, disposable and never changes a pawn's transform or hit area.
export function interact(field, seats, event, full, freeze = false) {
  const { kind, from, to } = event;
  if (!isGift(kind) || !el('giftToggle').checked || from === to) return;
  const face = (i) => seats[i]?.querySelector('.crewCut')?.getBoundingClientRect();
  const a = face(from),
    b = face(to);
  if (!a?.width || !b?.width) return;
  clearGift();
  const layer = document.createElement('div');
  active = layer;
  layer.className = 'battleFx deskGift';
  layer.dataset.gift = kind;
  layer.setAttribute('aria-hidden', 'true');
  const preview = field.id === 'reelStage';
  (preview ? field : el(field.id === 'moFloor' ? 'openOffice' : 'arenaView')).append(layer);
  const box = layer.getBoundingClientRect();
  const size = Math.max(38, Math.min(b.width, preview ? 115 : 80));
  const x = b.left + b.width / 2 - box.left,
    y = b.top + b.height / 2 - box.top;
  const dx = a.left + a.width / 2 - box.left - x,
    dy = a.top + a.height / 2 - box.top - y;
  const clamp = (n, min, max) => Math.min(Math.max(n, min), max);
  const frame = (u, v, s = 1, angle = 0, opacity = 1) => ({
    transform: 'translate3d(' + u + 'px,' + v + 'px,0) rotate(' + angle + 'deg) scale(' + s + ')',
    opacity,
  });
  const items = [];
  function animate(art, width, frames, ms, delay = 0, cls = '') {
    const node = document.createElement('div');
    node.className = cls;
    node.innerHTML = art;
    node.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + width + 'px';
    layer.append(node);
    const a = node.animate(frames, { id: 'battle', duration: ms, delay, fill: 'both' });
    items.push(a);
    return node;
  }
  const icon = giftArt[kind];
  function ribbon(title, award = false) {
    const node = animate(
      icon + '<span>' + title + '</span>',
      0,
      full
        ? [
            frame(0, 12, 0.6, 0, 0),
            { ...frame(0, 0, 1.12), offset: 0.08 },
            { ...frame(0, 0), offset: 0.15 },
            { ...frame(0, 0), offset: 0.91 },
            frame(0, -7, 1, 0, 0),
          ]
        : [{ opacity: 1 }, { opacity: 1, offset: 0.86 }, { opacity: 0 }],
      award ? 3100 : 1150,
      award && full ? 460 : 0,
      'deskRibbon' + (award ? ' bestEmployee' : ''),
    );
    node.style.width = 'max-content';
    node.style.top = clamp(y - size * 0.63, 20, box.height - 20) + 'px';
    const pad = node.offsetWidth / 2 + 4;
    node.style.left = clamp(x, pad, box.width - pad) + 'px';
  }
  const arch = Math.min(105, Math.max(12, Math.min(y, y + dy) - size * 0.6));
  function toss(endY = 0, land = false) {
    const frames = [
      frame(dx, dy, 0.54, -18, 0),
      { ...frame(dx * 0.68, dy * 0.68 - arch * 0.84, 1.05, land ? -30 : 115), offset: 0.18 },
      { ...frame(dx * 0.32, dy * 0.32 - arch, 1.25, land ? 16 : 243), offset: 0.34 },
      { ...frame(0, endY, 1, land ? 0 : 360), offset: 0.55 },
    ];
    if (land)
      frames.push(
        { ...frame(0, endY - 8, 1.08, -8), offset: 0.63 },
        { ...frame(0, endY, 1, 5), offset: 0.9 },
      );
    frames.push(frame(0, endY + 4, 0.75, land ? 5 : 375, 0));
    animate(icon, kind === 'pan' ? size * 1.14 : size * 0.82, frames, land ? 1160 : 638);
  }
  if (!full) ribbon(kind === 'award' ? '优秀员工' : gifts[kind], kind === 'award');
  else if (kind === 'coffee') {
    const edge = (x > box.width / 2 ? -1 : 1) * size * 0.48;
    animate(
      icon,
      size * 0.72,
      [
        frame(dx, dy, 0.65, -8, 0),
        { ...frame(dx * 0.74, dy * 0.74, 1, 10), offset: 0.14 },
        { ...frame(edge * 1.15, size * 0.24, 1, -12), offset: 0.43 },
        { ...frame(edge, size * 0.24, 1, 0), offset: 0.51 },
        { ...frame(edge, size * 0.24), offset: 0.86 },
        frame(edge, size * 0.17, 0.75, 0, 0),
      ],
      1480,
    );
  } else if (kind === 'fish') {
    const dir = dx > 0 ? -1 : 1;
    const path = Array.from({ length: 21 }, (_, i) => {
      const t = i / 20,
        u =
          t < 0.55
            ? dx * (1 - t / 0.55) - (dir * size * t) / 0.55
            : dir * size * (((t - 0.55) / 0.45) * 2.5 - 1);
      return frame(
        u,
        dy * Math.max(0, 1 - t / 0.55) + size * 0.24 * Math.sin(t * 19),
        1,
        dir * 15 * Math.sin(t * 19 + 1.5),
        Math.min(1, i, 20 - i),
      );
    });
    animate(icon, size * 0.92, path, 1760, 0, dir === -1 ? 'fishLeft' : '');
  } else if (kind === 'pan') {
    toss(-size * 0.39, true);
  } else if (kind === 'egg') {
    toss();
    animate(
      yolk,
      size * 1.08,
      [
        frame(0, 0, 0.12, 0, 0),
        { ...frame(0, 0, 1.1), offset: 0.12 },
        { ...frame(0, 6, 1), offset: 0.8 },
        frame(0, 16, 0.97, 0, 0),
      ],
      1170,
      337,
    );
  } else if (kind === 'brief' || kind === 'paper') {
    toss();
    for (let i = 0; i < 6; i++) {
      const s = i % 2 ? 1 : -1;
      animate(
        kind === 'brief' ? sheet : icon,
        size * (kind === 'brief' ? 0.46 : 0.19),
        [
          frame(0, 0, 0.1, 0, 0),
          { ...frame(s * size * (0.25 + 0.1 * i), -size * (0.42 + 0.06 * i), 1, i * 47), offset: 0.32 },
          frame(s * size * (0.4 + 0.16 * i), size * 0.78, 0.8, i * 94, 0),
        ],
        770,
        340 + 25 * i,
      );
    }
  } else if (kind === 'award') {
    toss();
    ribbon('优秀员工', true);
  } else {
    toss();
    const flowers = kind === 'flowers';
    for (let i = 0; i < (flowers ? 8 : 13); i++) {
      const u = size * (((i * 5) % 13) / 12 - 0.5) * 1.9;
      const angle = (i * Math.PI) / 4;
      const px = Math.sin(angle) * size * 0.68,
        py = Math.cos(angle) * size * 0.49;
      if (flowers)
        animate(
          flower(['#ff7194', '#ffdc61', '#ab91ff', '#fff1e6'][i % 4]),
          size * 0.49,
          [
            frame(px, py + 13, 0, -25, 0),
            { ...frame(px, py, 1.12, 12), offset: 0.21 },
            { ...frame(px, py - 4, 1, -8), offset: 0.76 },
            frame(px, py - 12, 0.46, 16, 0),
          ],
          1050,
          360 + 60 * i,
        );
      else
        animate(
          coin,
          size * 0.39,
          [
            frame(u, -Math.min(y, size * 1.85), 0.72, 0, 0),
            { ...frame(u, -size * 0.88, 1, 90), offset: 0.25 },
            { ...frame(u, size * 0.4, 0.9, 210), offset: 0.6 },
            { ...frame(u + 6, size * 0.11, 1, 300), offset: 0.76 },
            frame(u + 10, size * 0.69, 0.7, 400, 0),
          ],
          870,
          330 + i * 57,
        );
    }
  }
  if (preview && freeze) {
    for (const a of items) {
      a.pause();
      a.currentTime = {
        coffee: 870,
        pan: 862,
        brief: 586,
        paper: 558,
        flowers: 985,
        egg: 770,
        envelope: 936,
        fish: 1200,
        award: 1240,
      }[kind];
    }
  }
  // Cancellation covers reduced-motion changes, and a newer delivery can supersede this one.
  Promise.allSettled(items.map((a) => a.finished)).then(() => {
    if (active === layer) clearGift();
  });
}
