import { battleTime } from '../game/speed.js';
import { el } from './dom.js';
import { cardArt } from './art.js';
import { motionLevel } from './motion.js';
import { visualTracker } from './visualEvents.js';

const changesSince = visualTracker();
function animate(node, keys, ms, delay = 0, remove = false) {
  const a = node.animate(keys, {
    id: 'battle',
    duration: battleTime(ms),
    delay: battleTime(delay),
    fill: 'backwards',
    easing: 'ease-out',
  });
  if (remove) a.onfinish = a.oncancel = () => node.remove();
}
function piece(parent, cls, tag = 'div') {
  const node = document.createElement(tag);
  node.className = 'battleFx ' + cls;
  node.setAttribute('aria-hidden', 'true');
  parent.append(node);
  return node;
}
function center(node) {
  const r = node.getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2];
}
function launch(field, actor, target, card, sweep, mobile) {
  if (!actor || !target) return;
  const [x, y] = center(actor),
    [u, v] = center(target);
  const box = field.getBoundingClientRect();
  const tile = piece(
    field,
    'flight' + (sweep ? ' sweep' : '') + (card.cost === 10 ? ' goldFlight' : ''),
    'em',
  );
  tile.innerHTML = cardArt(card);
  tile.style.left = x - box.left + field.scrollLeft + 'px';
  tile.style.top = y - box.top + field.scrollTop + 'px';
  const dx = u - x,
    dy = v - y;
  const arc = actor === target ? 45 : Math.min(65, Math.abs(dx) * 0.12 + 22);
  const frame = (x, y, r, s, opacity) => ({
    transform: `translate(${x}px,${y}px) rotate(${r}deg) scale(${s})`,
    opacity,
  });
  animate(
    tile,
    [
      frame(0, 0, -24, 0.48, 0),
      { ...frame(dx * 0.46, dy * 0.46 - arc, 4, 1.12, 1), offset: 0.45 },
      { ...frame(dx, dy, 15, 0.94, 1), offset: 0.8 },
      frame(dx, dy, 24, 0.65, 0),
    ],
    sweep ? 980 : 620,
    0,
    true,
  );
  if (sweep && mobile) {
    const stamp = piece(target, 'sweepStamp', 'i');
    stamp.textContent = '♛';
    animate(
      stamp,
      [{ opacity: 0, transform: 'scale(1.8)' }, { opacity: 1 }, { opacity: 0, transform: 'scale(.7)' }],
      920,
      270,
      true,
    );
  }
}
function burst(target, color, count, delay) {
  for (let j = 0; j < count; j++) {
    const a = (j * Math.PI * 2) / count;
    const bit = piece(target, 'spark');
    bit.style.background = color;
    animate(
      bit,
      [
        { transform: 'scale(.5)', opacity: 0 },
        { opacity: 1, offset: 0.2 },
        {
          transform: `translate(${Math.cos(a) * 42}px,${Math.sin(a) * 38}px) rotate(${180 + j * 45}deg) scale(.5)`,
          opacity: 0,
        },
      ],
      490,
      delay,
      true,
    );
  }
}
function stamp(target, label, cls, delay) {
  const tag = piece(target, 'fxStamp ' + cls);
  tag.textContent = label;
  animate(
    tag,
    [
      { transform: 'translate(-50%,-50%) rotate(-12deg) scale(1.3)', opacity: 0 },
      { transform: 'translate(-50%,-50%) rotate(-4deg) scale(1)', opacity: 1, offset: 0.18 },
      { opacity: 1, offset: 0.72 },
      { transform: 'translate(-50%,-70%) rotate(-4deg)', opacity: 0 },
    ],
    980,
    delay,
    true,
  );
}
function impact(node, change, full, delay, mobile, sweep) {
  const { hp, shield, broken, rage } = change;
  if (rage) {
    stamp(node, '终审狂暴', 'rageStamp', delay + 110);
    if (full) burst(node, '#ff7947', 10, delay);
  }
  if (!hp && !shield) return;
  const color = hp < 0 ? '#ff8293' : hp > 0 ? '#7dffca' : '#96dbff';
  if (full) {
    const sprite = node.querySelector('.crewCut');
    if (sprite && (hp < 0 || shield < 0))
      animate(
        sprite,
        [0, -5, 4, -2, 0].map((x) => ({ transform: 'translateX(' + x + 'px)' })),
        265,
        delay,
      );
    const ring = piece(node, 'pulse');
    ring.style.color = color;
    animate(
      ring,
      [
        { transform: 'scale(.55)', opacity: 0.95 },
        { transform: 'scale(1.4)', opacity: 0 },
      ],
      400,
      delay,
      true,
    );
    if (broken) burst(node, '#9eeaff', 7, delay);
    if (hp > 0)
      for (const side of [-1, 1]) {
        const plus = piece(node, 'healPlus');
        plus.textContent = '+';
        animate(
          plus,
          [
            { transform: 'translate(' + side * 19 + 'px,12px)' },
            { transform: 'translate(' + side * 26 + 'px,-28px)', opacity: 0 },
          ],
          620,
          delay,
          true,
        );
      }
  }
  if (broken && !rage) stamp(node, '护盾破碎', 'breakStamp', delay);
  const delta = piece(node, mobile ? 'moDelta deltaPop' : 'deltaPop', 'strong');
  delta.style.color = color;
  delta.textContent = hp ? (hp > 0 ? '+' : '') + hp : '◇ ' + (shield > 0 ? '+' : '') + shield;
  animate(
    delta,
    [
      { opacity: 0, transform: 'translateY(4px)' },
      { opacity: 1, offset: 0.12 },
      { opacity: 1, offset: 0.58 },
      { opacity: 0, transform: 'translateY(-22px)' },
    ],
    sweep ? 1550 : 1100,
    delay,
    true,
  );
}
export function renderEffects(g, me, restore) {
  const events = changesSince(g, me, restore);
  const level = motionLevel();
  if (!events || level === 'off' || document.hidden) return;
  const { play, changes, stars } = events;
  const mobile = !!el('moFloor')?.getClientRects().length,
    field = el(mobile ? 'moFloor' : 'field');
  const seats = g.players.map((_, i) =>
    field.querySelector(mobile ? `[data-desk="${i}"]` : `[data-seat="${i}"]`),
  );
  const full = level === 'full';
  if (full && changes.some((c) => c.rage)) {
    const curtain = piece(field, 'rageCurtain');
    curtain.style.top = field.scrollTop + 'px';
    animate(
      curtain,
      [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }],
      840,
      play ? 300 : 0,
      true,
    );
  }
  if (play && g.lastCard) {
    if (full)
      for (const i of play.to) launch(field, seats[play.from], seats[i], g.lastCard, play.sweep, mobile);
    if (g.lastCard.cost === 10) {
      const banner = piece(field, 'ultimateCall');
      banner.innerHTML = cardArt(g.lastCard);
      const text = document.createElement('strong');
      text.textContent = g.lastCard.star === 2 ? g.lastCard.upName : g.lastCard.name;
      banner.append(text);
      banner.style.top = field.scrollTop + field.clientHeight / 2 + 'px';
      animate(
        banner,
        [
          { opacity: 0, transform: 'translate(-50%,-50%) scale(.8)' },
          { opacity: 1, offset: 0.2 },
          { opacity: 1, offset: 0.7 },
          { opacity: 0, transform: 'translate(-50%,-50%) scale(1.08)' },
        ],
        1050,
        0,
        true,
      );
      if (full) burst(banner, '#ffde71', 10, 100);
    }
  }
  for (const c of changes)
    if (seats[c.i]) impact(seats[c.i], c, full, play && full ? 300 : 0, mobile, play?.sweep);
  for (const i of stars) {
    const card = el(mobile ? 'moCards' : 'handRow').children[i];
    if (!card) continue;
    stamp(card, '升星成功', 'starStamp', 0);
    if (full) {
      burst(card, '#ffdf69', 9, 190);
      for (const dir of [-1, 1]) {
        const half = piece(card, 'fuse');
        animate(
          half,
          [
            { opacity: 0, transform: `translateX(${dir * 60}%) rotate(${dir * 15}deg)` },
            { opacity: 0.85, offset: 0.45 },
            { opacity: 0, transform: 'scale(.92)' },
          ],
          390,
          0,
          true,
        );
      }
    }
  }
}
