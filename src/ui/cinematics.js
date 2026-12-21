import { cardArt, portrait } from './art.js';
import { enemy } from '../game/match.js';
import { battleTime } from '../game/speed.js';
import { motionLevel } from './motion.js';
import { roleOf } from '../data/roles.js';
import { escapeHtml as esc } from './dom.js';

const specials = {
  commute_28: 'saucer',
  commute_12: 'rail',
  commute_20: 'airport',
  office_127: 'closing',
  commute_3: 'metro',
  commute_15: 'metro',
  commute_27: 'metro',
  commute_4: 'bus',
  commute_21: 'bus',
  commute_25: 'jet',
  commute_14: 'rail',
  commute_19: 'rail',
};
export function sceneFor(card) {
  return specials[card?.id] || (card?.cost >= 6 ? 'power' : null);
}
export const demoIds = [
  'commute_28',
  'commute_12',
  'commute_20',
  'office_127',
  'commute_3',
  'commute_4',
  'boss',
];
const palettes = {
  saucer: ['#64ffe0', '#7741df'],
  rail: ['#60dfff', '#1d5cd4'],
  airport: ['#ffc35c', '#dc2450'],
  closing: ['#ffdb81', '#e45b27'],
  bus: ['#ffde62', '#c85a1a'],
  metro: ['#81ffed', '#086b9b'],
  boss: ['#ffda69', '#d22c56'],
  jet: ['#bcefff', '#0059dc'],
};
const train = `<svg viewBox="0 0 520 94" xmlns="http://www.w3.org/2000/svg">
<defs><linearGradient id="carriage" x2="0" y2="1"><stop stop-color="#8ba8e0"/><stop offset=".12" stop-color="white"/><stop offset=".67" stop-color="#e6faff"/><stop offset="1" stop-color="#5269ae"/></linearGradient></defs>
<g fill="#182752" stroke="#a1f3ff" stroke-width="3"><path d="M0 77H430L411 89H0Z"/>${[24, 70, 170, 216, 300, 352].map((x) => `<circle cx="${x}" cy="81" r="10"/>`).join('')}</g>
<path fill="url(#carriage)" stroke="#131e52" stroke-width="4" d="M0 7H357Q391 7 424 29L507 61Q531 80 490 82H0"/>
<path fill="#1c59ce" d="M0 50H345Q385 50 481 73L0 67Z"/>
<path d="M0 59H318L449 68H0" fill="#82e6ff"/>
<path d="M364 15Q400 13 434 35L460 46Q370 39 364 15Z" fill="#122958"/>
<path d="M382 20L399 22 427 36 403 32Z" fill="#8cefff"/>
<path d="M155 8V80M164 8V80" stroke="#344889" stroke-width="4"/>
${Array.from({ length: 14 }, (_, i) => `<rect x="${i * 21 + 5 + (i > 6 ? 19 : 0)}" y="22" rx="4" width="15" height="18" fill="${i % 4 ? '#244875' : '#ffcc62'}" stroke="#05193a" stroke-width="2"/>`).join('')}
<path d="M448 55L489 64 463 63Z" fill="white" stroke="#ffc659" stroke-width="2"/></svg>`;
const punch = `<svg viewBox="0 0 170 170"><g stroke="#271942" stroke-width="5" stroke-linejoin="round"><rect x="18" y="51" width="134" height="113" rx="17" fill="#d46022"/><rect x="11" y="45" width="137" height="110" rx="15" fill="#ffbc51"/><path d="M28 57H132" stroke-linecap="round"/><path d="M39 57V5H118V57" fill="#fff4d8"/><path d="M50 20H103M50 31H80" stroke="#d49254"/><rect x="27" y="74" width="103" height="45" rx="5" fill="#161e34"/><circle cx="116" cy="135" r="7" fill="#87ffbb"/></g><text x="78" y="106" fill="#acffc4" font-size="28" text-anchor="middle" font-family="monospace" font-weight="bold">18:00</text></svg>`;
const pos = (x, y, s = 1, r = 0) => `translate3d(${x}px,${y}px,0) rotate(${r}deg) scale(${s})`;
const key = (offset, transform, opacity = 1) => ({ offset, transform, opacity });
let current;
export function cutShot() {
  current?.stop();
  current = null;
}
// One clock for stage props, portraits and spotlights. Only the UI owns this timeline.
export function runShot({
  field,
  seats,
  players,
  card,
  play,
  changes = [],
  preview = false,
  freeze = false,
}) {
  cutShot();
  const kind = card ? sceneFor(card) : 'boss';
  if (!kind || motionLevel() !== 'full' || document.hidden || !field?.clientWidth) return;
  const overlay = document.createElement('div');
  overlay.className = 'cineLayer battleFx ' + kind + (preview ? ' sample' : '');
  overlay.setAttribute('aria-hidden', 'true');
  (preview
    ? field
    : document.getElementById(field.id === 'moFloor' ? 'openOffice' : 'arenaView')
  ).append(overlay);
  const bounds = overlay.getBoundingClientRect(),
    box = field.getBoundingClientRect();
  const w = bounds.width,
    h = bounds.height,
    cx = box.left - bounds.left + box.width / 2,
    cy = box.top - bounds.top + box.height / 2;
  const points = seats.map((seat, i) => {
    const face = seat?.querySelector('.crewCut');
    if (!face) return null;
    const r = face.getBoundingClientRect();
    if (!r.width || r.bottom <= box.top || r.top >= box.bottom) return null;
    return {
      face,
      size: r.width,
      x: r.left + r.width / 2 - bounds.left,
      y: r.top + r.height / 2 - bounds.top,
      i,
    };
  });
  const [light, accent] =
    palettes[kind] ??
    (card.cost === 10
      ? ['#ffe064', '#ed6227']
      : card.cost >= 8
        ? ['#e9a6ff', '#9439fa']
        : ['#73eaff', '#2d67e2']);
  overlay.style.setProperty('--beam', light);
  overlay.style.setProperty('--tone2', accent);
  const scale = Math.max(0.48, Math.min(1.22, box.width / 850, box.height / 385));
  overlay.style.setProperty('--unit', scale + 'px');
  const duration = preview
    ? 2600
    : battleTime(
        {
          boss: 1250,
          saucer: 1700,
          closing: 1460,
          airport: 1420,
          rail: 960,
          metro: 850,
          bus: 940,
          jet: 900,
        }[kind] || (card.cost === 10 ? 1180 : 880),
      );
  const items = [];
  function move(node, frames, start = 0, end = 1, easing = 'linear') {
    const a = node.animate(frames, {
      id: 'battle',
      duration: (end - start) * duration,
      delay: start * duration,
      fill: 'both',
      easing,
    });
    items.push(a);
    return node;
  }
  function place(cls, x = cx, y = cy, html = '') {
    const n = document.createElement('div');
    n.className = cls;
    n.style.left = x + 'px';
    n.style.top = y + 'px';
    n.innerHTML = html;
    overlay.append(n);
    return n;
  }
  const shot = (current = {
    stop() {
      overlay.remove();
      for (const a of items) a.cancel();
    },
    pause(at) {
      for (const a of items) {
        a.pause();
        a.currentTime = at * duration;
      }
    },
  });
  const clock = move(overlay, [
    { opacity: 0 },
    { opacity: 1, offset: 0.09 },
    { opacity: 1, offset: 0.81 },
    { opacity: 0 },
  ]).getAnimations()[0];
  clock.onfinish = clock.oncancel = () => {
    if (current === shot) cutShot();
  };
  const lead = players[play.from],
    aim = points[play.aim] || points[play.to?.[0]] || points[play.from] || { x: cx, y: cy };
  const title = card ? (card.star === 2 ? card.upName : card.name) : 'BOSS 登场';
  const top = Math.max(22, box.top - bounds.top + 30 * scale);
  const titleNode = place(
    'cineName' + (card?.cost >= 6 ? ' ultimateCall' : ''),
    cx,
    top,
    `<small>${card ? card.cost + ' ☕' : '♛'}　/　<span>${esc(lead.name)}</span></small><strong>${esc(title)}</strong>`,
  );
  move(titleNode, [
    key(0, pos(-80, 0), 0),
    key(0.17, pos(6, 0)),
    key(0.26, pos(0, 0)),
    key(1, pos(0, 0)),
  ]);
  const flash = (x, y, at = 0.55) => {
    move(
      place('cineStar', x, y),
      [key(0, pos(0, 0, 0.15), 0), key(0.32, pos(0, 0, 1, 16)), key(1, pos(0, 0, 1.4, 40), 0)],
      at,
      Math.min(1, at + 0.34),
    );
  };
  const rise = [
    key(0, pos(0, 34, 0.36, -16), 0),
    key(0.23, pos(0, 0, 1.1, 3)),
    key(0.4, pos(0, 0)),
    key(0.81, pos(0, -6)),
    key(1, pos(0, -30, 0.8), 0),
  ];
  if (kind === 'saucer') {
    const uy = cy - box.height * 0.15;
    const ship = place('cineShip', cx, uy, cardArt(card));
    move(ship, [
      key(0, pos(-80, -h * 0.47, 0.35, -21)),
      key(0.2, pos(0, 0)),
      key(0.46, pos(0, -9, 1, 5)),
      key(0.78, pos(0, 0, 1, -6)),
      key(1, pos(w * 0.4, -h * 0.57, 0.4, 16)),
    ]);
    const live = points.filter((p) => p && (players[p.i].hp > 0 || play.to.includes(p.i)));
    live.forEach(({ x, y, face, size }, j) => {
      const start = 0.13 + (0.29 * j) / live.length,
        dx = cx - x,
        dy = uy - y;
      const beam = place('cineBeam', cx, uy);
      beam.style.height = Math.hypot(dx, dy) + 'px';
      beam.style.rotate = Math.atan2(dx, -dy) + 'rad';
      move(
        beam,
        [
          { opacity: 0 },
          { opacity: 0.85, offset: 0.23 },
          { opacity: 0.38, offset: 0.7 },
          { opacity: 0 },
        ],
        start,
        start + 0.43,
      );
      // Move a copy in screen coordinates so seat clipping and mobile scaling don't crop the flight.
      const lift = place('cineLift', x, y);
      lift.style.width = size + 'px';
      lift.append(face.cloneNode(true));
      move(face, [{ opacity: 0 }, { opacity: 0 }]);
      move(
        lift,
        [
          key(0, pos(0, 0)),
          key(0.14, pos(0, -9, 1, 8)),
          key(0.5, pos(dx, dy, 0.08, 175), 0),
          key(0.61, pos(dx, dy, 0.09, 185), 0),
          key(0.92, pos(0, 4, 1, 360)),
          key(1, pos(0, 0, 1, 360)),
        ],
        start,
        start + 0.52,
        'ease-in-out',
      );
    });
  } else if (kind === 'rail' || kind === 'bus' || kind === 'jet') {
    const right = aim.x >= cx,
      dir = right ? 1 : -1;
    const bus = kind === 'bus',
      jet = kind === 'jet';
    const distance = (right ? aim.x : w - aim.x) + 360 * scale;
    const vehicle = place('cineVehicle ' + kind, aim.x, aim.y, kind === 'rail' ? train : cardArt(card));
    vehicle.style.setProperty('--dir', dir * (bus ? -1 : 1));
    const slope = jet ? -0.25 : 0.08;
    const approach = (t, k) =>
      key(
        t,
        pos(
          -dir * distance * k,
          -distance * k * slope + (bus ? Math.sin(t * 34) * 5 : 0),
          1,
          (jet ? -14 : 4) * dir,
        ),
      );
    move(vehicle, [
      approach(0, 1),
      approach(0.36, 0.44),
      approach(0.55, 0.14),
      approach(0.64, 0),
      approach(0.76, -0.15),
      approach(1, -1.9),
    ]);
    flash(aim.x, aim.y, 0.58);
  } else if (kind === 'metro') {
    const trainFace = place('cineMetro', aim.x, aim.y, cardArt(card));
    move(trainFace, [
      key(0, pos(cx - aim.x, cy - aim.y, 0.08)),
      key(0.5, pos(0, 0, 0.87)),
      key(0.7, pos(0, 0, 1.33)),
      key(1, pos(0, 0, 1.5), 0),
    ]);
    flash(aim.x, aim.y, 0.55);
  } else if (kind === 'airport') {
    const board = place('cineFlights', cx, cy);
    for (let j = 0; j < 3; j++) {
      const row = document.createElement('div');
      row.innerHTML = '<b>✈　HX 0' + (19 + j) + '</b><span>延误至周一</span>';
      board.append(row);
      move(
        row,
        [
          { background: '#134d52', transform: 'rotateX(0deg)' },
          { background: '#134d52', transform: 'rotateX(89deg)', offset: 0.47 },
          { background: '#b11a38', transform: 'rotateX(-88deg)', offset: 0.49 },
          { background: '#b11a38', transform: 'rotateX(0deg)' },
        ],
        0.08 + j * 0.09,
        0.34 + j * 0.09,
      );
    }
    const jet = place('cineJet', cx, cy, cardArt(card));
    move(jet, [key(0, pos(-w * 0.7, h * 0.22)), key(1, pos(w * 0.7, -h * 0.28))], 0, 0.55);
    for (const p of points)
      if (p && play.to.includes(p.i) && enemy(lead, players[p.i])) {
        const n = changes.find((c) => c.i === p.i)?.overtime;
        const tag = place('cineOT', p.x, Math.max(top + 16, p.y - 33 * scale));
        tag.textContent = n > 0 ? '加班 +' + n : players[p.i].poisonStacks >= 5 ? '加班已满' : '加班';
        move(tag, rise, 0.29, 0.98);
      }
  } else if (kind === 'closing') {
    for (let j = 0; j < 7; j++) {
      const strip = place('cineBlackout', (w * j) / 7, 0, '<i></i>');
      move(strip, [{ opacity: 0 }, { opacity: 1 }], 0.035 + j * 0.065, 0.12 + j * 0.065);
    }
    move(place('cineClock', cx, cy, punch), rise, 0.03, 1);
    for (let j = 0; j < 22; j++) {
      const p = place('cineSheet', cx, cy);
      const x = (j % 2 ? 1 : -1) * w * (0.17 + (j % 11) * 0.045);
      move(
        p,
        [
          key(0, pos(0, 0, 0.3), 0),
          key(0.4, pos(x * 0.61, -h * (0.13 + (j % 5) * 0.07), 1, j * 47)),
          key(1, pos(x, h * (0.12 + (j % 7) * 0.061), 1, j * 93), 0),
        ],
        0.11 + (j % 6) * 0.05,
        1,
      );
    }
  } else {
    const icon = place('cineMedallion', cx, cy, card ? cardArt(card) : portrait(lead));
    move(icon, rise);
    move(place('cineSeal', cx, cy), [
      key(0, pos(0, 0, 0.3, -65)),
      key(0.28, pos(0, 0, 1.1, 0)),
      key(1, pos(0, 0, 1, 80)),
    ]);
    if (!card) place('cineBossName', cx, cy + 94 * scale, esc(roleOf(lead).name));
    for (const i of play.to) if (points[i]) flash(points[i].x, points[i].y, 0.54);
  }
  if (freeze)
    shot.pause(kind === 'saucer' ? 0.395 : kind === 'rail' ? 0.45 : kind === 'closing' ? 0.63 : 0.55);
  return shot;
}
