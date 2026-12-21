import { cup, paper } from './props.js';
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
function interact(field, seats, event, full) {
  const from = seats[event.from],
    to = seats[event.to];
  if (!from || !to) return;
  const coffee = event.kind === 'coffee';
  if (!full) return stamp(to, coffee ? '咖啡送达' : '纸团命中', 'giftLabel', 0);
  const face = to.querySelector('.crewCut') || to;
  const [x, y] = center(from.querySelector('.crewCut') || from),
    [u, v] = center(face);
  const bounds = field.getBoundingClientRect();
  const prop = piece(field, 'flyingGift');
  prop.innerHTML = coffee ? cup : paper;
  prop.style.left = x - bounds.left + field.scrollLeft + 'px';
  prop.style.top = y - bounds.top + field.scrollTop + 'px';
  const dx = u - x,
    dy = v - y;
  const pose = (x, y, r, k = 1) => ({
    transform: 'translate(' + x + 'px,' + y + 'px) rotate(' + r + 'deg) scale(' + k + ')',
  });
  const arc = Math.min(86, (Math.min(y, v) - bounds.top) * 0.66);
  animate(
    prop,
    [
      { ...pose(0, 0, -14, 0.5), opacity: 0 },
      { ...pose(dx * 0.5, dy * 0.5 - arc, coffee ? 12 : 185, 1.3), opacity: 1, offset: 0.29 },
      { ...pose(dx + (coffee ? 20 : 0), dy - (coffee ? 20 : 3), coffee ? -18 : 360), offset: 0.53 },
      {
        ...pose(dx + (coffee ? 19 : 0), dy - (coffee ? 20 : 3), coffee ? -99 : 365),
        opacity: 1,
        offset: 0.72,
      },
      { ...pose(dx + 18, dy + 18, coffee ? -8 : 455, 0.5), opacity: 0 },
    ],
    1150,
    0,
    true,
  );
  if (coffee) {
    for (let i = 0; i < 5; i++) {
      const drop = piece(field, 'coffeeDrop');
      drop.style.left = u - bounds.left + field.scrollLeft + 'px';
      drop.style.top = v - bounds.top + field.scrollTop - 19 + 'px';
      animate(
        drop,
        [pose(0, 0, 22), { ...pose(-6 + i, 28, 0, 0.7), opacity: 0 }],
        350,
        730 + 45 * i,
        true,
      );
    }
  } else {
    burst(to, '#fffbd9', 8, 610);
    animate(face, [pose(0, 0, 0), pose(0, 6, 15, 0.86), pose(0, -2, -8), pose(0, 0, 0)], 345, 605);
  }
  stamp(to, coffee ? '咖啡送达' : '纸团命中', 'giftLabel', 880);
}

function flare(node, hp, shield, delay) {
  const color = hp < 0 ? '#ff733b' : hp > 0 ? '#39ffab' : '#33dcff';
  const orbit = piece(node, 'orbitFx');
  orbit.style.color = color;
  animate(
    orbit,
    [
      { transform: 'scale(.4,.22) rotate(-60deg)', opacity: 0 },
      { opacity: 1, offset: 0.17 },
      { transform: 'scale(1.15,.5) rotate(100deg)', opacity: 0.98, offset: 0.64 },
      { transform: 'scale(1.32,.6) rotate(180deg)', opacity: 0 },
    ],
    820,
    delay,
    true,
  );
  for (let i = 0; i < 3; i++) {
    const strike = piece(node, hp < 0 ? 'slashFx' : hp > 0 ? 'glyphFx healPlus' : 'glyphFx');
    strike.style.color = color;
    if (hp >= 0) strike.textContent = hp ? '+' : shield < 0 ? '◇' : '⬡';
    const x = (i - 1) * 30;
    animate(
      strike,
      hp < 0
        ? [
            { transform: 'translate(-45%,25%) rotate(-43deg) scaleX(.15)', opacity: 0 },
            { transform: 'translate(0,' + x * 0.48 + 'px) rotate(-43deg)', opacity: 1, offset: 0.34 },
            { transform: 'translate(39%,-29px) rotate(-43deg) scaleX(.3)', opacity: 0 },
          ]
        : [
            { transform: 'translate(' + x + 'px,18px) scale(.45)', opacity: 0 },
            { opacity: 1, offset: 0.24 },
            { transform: 'translate(' + x + 'px,-22px) scale(1.25)', opacity: 0 },
          ],
      hp < 0 ? 355 : 710,
      delay + i * 65,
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
  const { absorbed, overtime } = change;
  if (absorbed || overtime) {
    const note = piece(node, 'impactNote');
    if (absorbed) {
      const line = document.createElement('span');
      line.textContent = '护盾吸收 ' + absorbed;
      note.append(line);
    }
    if (overtime) {
      const line = document.createElement('span');
      line.className = overtime > 0 ? 'moreOT' : 'lessOT';
      line.textContent = '加班 ' + (overtime > 0 ? '+' : '') + overtime;
      note.append(line);
    }
    animate(
      note,
      [
        { opacity: 0, translate: '0 5px' },
        { opacity: 1, translate: '0 0', offset: 0.13 },
        { opacity: 1, offset: 0.78 },
        { opacity: 0, translate: '0 -9px' },
      ],
      1550,
      delay,
      true,
    );
  }
  if (!hp && !shield) return;
  const color = hp < 0 ? '#fff1bb' : hp > 0 ? '#7dffca' : '#96dbff';
  if (full) {
    flare(node, hp, shield, delay);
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
  }
  if (broken && !rage) stamp(node, '护盾破碎', 'breakStamp', delay);
  if (!hp && absorbed) return;
  const delta = piece(node, mobile ? 'moDelta deltaPop' : 'deltaPop', 'strong');
  delta.style.color = color;
  delta.textContent = hp ? (hp > 0 ? '+' : '') + hp : '◇ ' + (shield > 0 ? '+' : '') + shield;
  animate(
    delta,
    [
      { opacity: 0, transform: 'translateY(9px) scale(1.65)' },
      { opacity: 1, transform: 'translateY(-3px) scale(1)', offset: 0.12 },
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
  if (events.gesture) interact(field, seats, events.gesture, full);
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
    if (g.lastCard.cost >= 6) {
      const ultimate = g.lastCard.cost === 10;
      const banner = piece(
        field,
        'ultimateCall' + (ultimate ? '' : g.lastCard.cost >= 8 ? ' powerCall epicCall' : ' powerCall'),
      );
      banner.innerHTML = cardArt(g.lastCard);
      const text = document.createElement('strong');
      text.textContent =
        (ultimate ? '' : g.lastCard.cost + ' ☕  ·  ') +
        (g.lastCard.star === 2 ? g.lastCard.upName : g.lastCard.name);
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
        ultimate ? 1050 : 790,
        0,
        true,
      );
      if (full) burst(banner, ultimate ? '#ffde71' : '#9ceaff', g.lastCard.cost, 100);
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
