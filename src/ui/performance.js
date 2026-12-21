import { net } from '../session.js';
import { roleOf } from '../data/roles.js';
import { expression } from './expressions.js';
import { battleTime } from '../game/speed.js';
import { el } from './dom.js';
import { motionLevel } from './motion.js';
import { cutShot, runShot } from './cinematics.js';

const skills = {
  p_rain: ['#7cffe0', '🌈', 'fan'],
  p_arc: ['#87deff', '✦', 'orbit'],
  c_die: ['#ffdc85', '⚄', 'roll'],
  c_storm: ['#e1a2ff', '🌀', 'orbit'],
  c_shift: ['#f9a6f0', '◷', 'roll'],
  c_heal: ['#95ffb4', '✚', 'fan'],
  product: ['#ffd34a', '◈', 'fan'],
  backend: ['#8cafff', '⟨/⟩', 'orbit'],
  data: ['#6dfaff', '▥', 'fan'],
  qa: ['#9cff83', '✓', 'roll'],
  growth: ['#ff97bb', '♥', 'fan'],
  sre: ['#7ae7ff', '⚙', 'orbit'],
};
function once(node, frames, duration, delay = 0, remove = false) {
  const a = node.animate(frames, {
    id: 'battle',
    duration: battleTime(duration),
    delay: battleTime(delay),
    fill: 'backwards',
    easing: 'ease-out',
  });
  if (remove) a.onfinish = a.oncancel = () => node.remove();
}
export function react(sprite, delay) {
  const group = sprite.querySelector('.crewBody');
  if (!group || group.querySelector('.faceMood')) return;
  group.insertAdjacentHTML('beforeend', expression(+sprite.dataset.index, 'hit'));
  once(
    group.lastElementChild,
    [{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.78 }, { opacity: 0 }],
    540,
    delay,
    true,
  );
}
export function callouts(play, seats, players, full) {
  const seat = seats[play.from],
    actor = players[play.from];
  if (!seat || !actor || play.sweep) return;
  const chain = play.chain ?? actor.cardsPlayedThisTurn;
  const talent = play.talent ?? (chain === 1 && actor.hp > 0);
  if (!talent && !(chain > 1)) return;
  const [tint, symbol, action] = skills[actor.role] ?? skills.p_rain;
  const cue = document.createElement('div');
  cue.setAttribute('aria-hidden', 'true');
  cue.className = 'battleFx jobCue ' + (talent ? action : 'chain');
  cue.style.setProperty('--skill', talent ? tint : '#ffe068');
  cue.innerHTML = talent
    ? '<b>' + symbol + '</b><span>' + roleOf(actor).skill + '</span>'
    : '<b>×' + chain + '</b><span>连出</span>';
  seat.append(cue);
  if (full && talent) {
    for (let i = 0; i < 3; i++) {
      const n = document.createElement('div');
      n.textContent = symbol;
      n.className = 'jobGlyph';
      cue.append(n);
      const dir = i - 1;
      const frames =
        action === 'orbit'
          ? [0, 1, 2, 3, 4].map((k) => {
              const angle = 2.09 * i + k * 1.45;
              return {
                transform:
                  'translate(' + Math.cos(angle) * 40 + 'px,' + (Math.sin(angle) * 18 - 23) + 'px)',
                opacity: k === 4 ? 0 : 1,
              };
            })
          : [
              { transform: 'translateY(0) scale(.3)' },
              { opacity: 1, offset: 0.4 },
              {
                transform:
                  'translate(' +
                  dir * 32 +
                  'px,' +
                  (-42 - 18 * (1 - Math.abs(dir))) +
                  'px) rotate(' +
                  (action === 'roll' ? 450 : dir * 36) +
                  'deg)',
                opacity: 0,
              },
            ];
      once(n, frames, 630, 60 + i * 45);
    }
  }
  once(
    cue,
    full
      ? [
          { opacity: 0, scale: '.6' },
          { opacity: 1, scale: '1.12', offset: 0.12 },
          { scale: '1', offset: 0.24 },
          { opacity: 1, offset: 0.75 },
          { opacity: 0 },
        ]
      : [{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }],
    1050,
    0,
    true,
  );
}
export function drawHand(row, draws) {
  draws.forEach((index, i) => {
    const node = row?.children[index];
    if (!node) return;
    // An independent back flips away; never transform the clickable card.
    const back = document.createElement('div');
    back.className = 'battleFx cardReverse';
    back.setAttribute('aria-hidden', 'true');
    node.append(back);
    once(
      back,
      [
        { transform: 'perspective(440px) translateY(-46px) rotateZ(-9deg) rotateY(0)', opacity: 0.2 },
        {
          transform: 'perspective(440px) translateY(-8px) rotateZ(0) rotateY(0)',
          opacity: 1,
          offset: 0.37,
        },
        { transform: 'perspective(440px) rotateY(95deg)', opacity: 1 },
      ],
      370,
      i * 48,
      true,
    );
    for (const child of node.children)
      if (child !== back)
        once(child, [{ opacity: 0 }, { opacity: 0, offset: 0.42 }, { opacity: 1 }], 450, i * 48);
  });
}
let entry;
export function opening(g, me, field, seats, restore) {
  if (entry?.id !== g.game) {
    cutShot();
    entry = { id: g.game, pending: !restore && !g.fx?.seq && g.roundNum === 1 };
  }
  if (restore || g.fx?.seq || g.winnerId) {
    entry.pending = false;
    if (restore) cutShot();
    return;
  }
  if (!entry.pending || !field.clientWidth) return;
  // Let the opening Augment picker finish before we reveal the BOSS.
  if ((net.cloudSend ? net.cloudDraft : me?.offer) || !el('hexModal').classList.contains('hidden'))
    return;
  entry.pending = false;
  const from = g.players.findIndex((p) => p.boss);
  if (from >= 0) runShot({ field, seats, players: g.players, play: { from, to: [] } });
  if (me?.hand)
    drawHand(
      el(field.id === 'field' ? 'handRow' : 'moCards'),
      me.hand.map((_, i) => i),
    );
}
export function shake(field, changes, delay) {
  if (motionLevel() !== 'full' || !changes.some((c) => c.hp <= -5 || c.broken)) return;
  once(
    field,
    [0, -2, 2, -1, 1, 0].map((x, i) => ({
      translate: x + 'px ' + (i === 1 ? 1 : i === 2 ? -1 : 0) + 'px',
    })),
    190,
    delay,
  );
}
