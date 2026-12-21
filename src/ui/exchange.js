import { battleTime } from '../game/speed.js';
import { el } from './dom.js';

// Animate disposable backs above the hand. Clicks, hand scrolling and selection stay live.
let overlay;
export function clearExchange() {
  if (!overlay) return;
  for (const a of overlay.getAnimations({ subtree: true })) a.cancel();
  overlay.remove();
  overlay = null;
}
export function exchangeHand(row, slots, kind, full) {
  clearExchange();
  const mobile = row.id === 'moCards';
  const layer = document.createElement('div');
  overlay = layer;
  layer.className = 'battleFx handExchange ' + kind;
  layer.setAttribute('aria-hidden', 'true');
  el(mobile ? 'openOffice' : 'arenaView').append(layer);
  const box = layer.getBoundingClientRect(),
    area = row.getBoundingClientRect();
  const center = area.left + area.width / 2;
  const pile = kind === 'shuffle';
  const jobs = [];
  function motion(node, frames, ms, wait = 0) {
    jobs.push(
      node.animate(frames, {
        duration: battleTime(ms),
        delay: battleTime(wait),
        fill: 'both',
        id: 'battle',
        easing: 'ease-in-out',
      }).finished,
    );
  }
  const pose = (x, y, angle, scale = 1, opacity = 1, flip = 0) => ({
    transform: `perspective(600px) translate3d(${x}px,${y}px,0) rotate(${angle}deg) scale(${scale}) rotateY(${flip}deg)`,
    opacity,
  });
  slots.forEach((index, j) => {
    const rect = row.children[index]?.getBoundingClientRect();
    if (!rect || rect.right <= area.left || rect.left >= area.right || !rect.width) return;
    const back = () => {
      const node = document.createElement('div');
      node.className = 'battleFx cardReverse';
      node.style.cssText = `left:${rect.left - box.left}px;top:${rect.top - box.top}px;width:${rect.width}px;height:${rect.height}px`;
      layer.append(node);
      return node;
    };
    const home = pose(0, 0, 0),
      flip = pose(0, 0, 0, 1, 0, 90);
    if (!full) {
      motion(back(), [{ opacity: 0.48 }, { opacity: 0 }], 165);
    } else if (pile) {
      const dx = center - rect.left - rect.width / 2;
      const dir = j % 2 ? 1 : -1;
      motion(
        back(),
        [
          home,
          { ...pose(dx, -18, dir * 5, 0.82), offset: 0.32 },
          { ...pose(dx + dir * rect.width * 0.47, -30, dir * 13, 0.82), offset: 0.48 },
          { ...pose(dx, -18, -dir * 4, 0.82), offset: 0.6 },
          { ...home, offset: 0.84 },
          flip,
        ],
        740,
        18 * j,
      );
    } else {
      motion(
        back(),
        [home, pose(-6, -16, -8), pose(-rect.width * 0.48, -rect.height * 0.75, -27, 0.66, 0)],
        295,
      );
      motion(
        back(),
        [pose(rect.width * 0.34, -rect.height * 0.57, 16, 0.65, 0), { ...home, offset: 0.64 }, flip],
        410,
        205,
      );
    }
  });
  const caption = document.createElement('strong');
  caption.textContent = pile ? '洗牌' : '弃 1 补 1';
  caption.style.left = center - box.left + 'px';
  caption.style.top = area.top - box.top - 24 + 'px';
  layer.append(caption);
  motion(
    caption,
    [{ opacity: 0 }, { opacity: 1, offset: 0.13 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }],
    full ? 740 : 400,
  );
  Promise.allSettled(jobs).then(() => {
    if (overlay === layer) clearExchange();
  });
}
