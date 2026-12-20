import { battleTime } from '../game/speed.js';
import { titleLabel } from '../data/identities.js';
import { roleOf, roles } from '../data/roles.js';
import { el, escapeHtml } from './dom.js';
import { game } from '../session.js';
import { themes } from '../data/decks.js';

function portrait(p) {
  const i = roles.indexOf(roleOf(p));
  const hair = ['#794373', '#263452', '#bf573c', '#39294a', '#6748bb', '#1e5459'][i];
  const coat = ['#f0a4ae', '#61bfff', '#eaa55a', '#ac91ff', '#f58ad7', '#72ebd0'][i];
  const fringe = [
    'M12 27Q10 5 32 6Q57 6 52 31L42 18Q31 30 12 27',
    'M10 28L6 14L19 16L14 5L34 10L51 4L49 16L58 17L51 31L43 20L33 25L34 20Z',
    'M10 28Q3 13 18 12Q17 0 34 8Q51 1 51 15Q63 18 52 31L45 22Q34 29 28 21Q21 28 10 28',
    'M10 30Q6 15 18 10Q29 0 48 11L59 9L52 17L56 28L45 19L30 27L31 20Z',
    'M8 27Q4 6 32 6Q60 6 54 31L44 21L43 27L26 23L25 17L20 25Z',
    'M9 31Q6 8 24 10Q32 1 47 10Q58 14 53 32L42 20L38 24L35 17Q25 29 9 31',
  ][i];
  const glasses =
    i === 1 || i === 5
      ? '<path d="M17 29h12v4q-6 7-12 0zm18 0h12v4q-6 7-12 0zM29 31h6" fill="none" stroke="#403555" stroke-width="1.6"/>'
      : '';
  return (
    '<svg viewBox="0 0 64 68" aria-hidden="true"><path fill="#17152b" d="M19 56h26v10H34l-2-6-2 6H19Z"/><path fill="' +
    coat +
    '" stroke="#181931" stroke-width="2" d="M12 56Q14 42 32 42T52 56L42 59H22Z"/><path fill="#fff" d="M24 45h16l-8 12Z"/><path fill="#473957" d="M30 49h4l1 7-3 3-3-3Z"/><rect x="9" y="10" width="46" height="37" rx="17" fill="' +
    hair +
    '"/><rect x="13" y="15" width="38" height="30" rx="13" fill="#ffdab5"/><path fill="' +
    hair +
    '" d="' +
    fringe +
    '"/><path d="M23 30v3m18-3v3" stroke-linecap="round" stroke-width="3.7" stroke="#251e36"/><path d="M29 37q3 3 6 0" fill="none" stroke="#9d5343" stroke-width="1.6"/>' +
    glasses +
    '<path fill="#ff8d8877" d="M16 35h6v3h-6zm26 0h6v3h-6z"/><circle cx="49" cy="53" r="10" fill="#1c1d35"/><text x="49" y="58" font-size="13" text-anchor="middle">' +
    roleOf(p).icon +
    '</text>' +
    (p.boss ? '<path fill="#ffd35a" d="M18 2l10 6 5-8 6 8 9-6-3 12H21Z"/>' : '') +
    '</svg>'
  );
}

let seenPlay = '',
  seenTurn = '';

function drawField(me, myTurn, observing, target) {
  el('autoPlay').hidden = observing || !!game.match.winnerId;
  el('autoPlay').textContent = me?.auto ? '收回托管' : 'AI 托管';
  el('autoPlay').classList.toggle('lit', !!me?.auto);
  el('handTip').textContent = me?.boss
    ? '总监特权 · 手牌 ' + me.hand.length + '/9'
    : game.deck === 'office'
      ? '每轮 +2 金 · 手牌上限 6'
      : themes[game.deck].tip;
  el('money').textContent = '◈ ' + (me?.gold || 0) + ' 金';
  el('swap').disabled = !myTurn || me.swapped || !me.hand.length;
  el('shuffle').disabled = !myTurn || me.gold < 2 || !me.hand.length;
  const field = el('field');
  field.innerHTML = '';
  const nodes = [],
    turn = game.match.game + '-' + game.match.roundNum + '-' + game.match.activeIdx;
  for (const half of [1, 0]) {
    const line = document.createElement('div');
    line.className = 'line';
    game.match.players.forEach((p, i) => {
      if ((game.size ? p.team - 1 : i % 2) !== half) return;
      const r = roleOf(p),
        b = document.createElement('button');
      b.className =
        'pawn team' +
        (half + 1) +
        (p.hp <= 0 ? ' out' : '') +
        (p === target ? ' aim' : '') +
        (i === game.match.activeIdx ? ' lit' : '');
      if (p.rage) b.classList.add('rage');
      if (p.boss) b.setAttribute('data-chief', '');
      b.dataset.tip =
        (titleLabel(p.title) ? titleLabel(p.title) + ' · ' : '') +
        themes[p.deck ?? game.match.deck].name +
        ' · ' +
        r.name +
        ' · ' +
        r.skill +
        '｜' +
        r.desc;
      b.innerHTML =
        '<small>' +
        (p === me ? '我 · ' : '') +
        escapeHtml(p.name) +
        '</small><strong>' +
        p.hp +
        ' ♥' +
        (p.shield ? '　' + p.shield + ' ◇' : '') +
        '</strong><meter min="0" max="' +
        p.maxHp +
        '" value="' +
        p.hp +
        '"></meter><i>' +
        portrait(p) +
        '</i><span>' +
        (p.hp <= 0 ? '淘汰' : p.rage ? '🔥 狂暴' : titleLabel(p.title) || r.name) +
        (p.nextManaLoss ? ' 🧊' + p.nextManaLoss : '') +
        (p.trapDmg ? ' ↩' + p.trapDmg : '') +
        (p.poisonStacks ? ' 🌙' + p.poisonStacks : '') +
        '</span>';
      b.onclick = () => document.querySelector('.opp-seat[data-pos="' + i + '"]').click();
      nodes[i] = b;
      line.append(b);
    });
    field.append(line);
  }
  if (turn !== seenTurn) {
    seenTurn = turn;
    const seat = document.querySelector('.opp-seat.active-turn');
    if (seat && innerWidth >= 760) {
      const box = seat.parentElement;
      box.scrollTop += seat.getBoundingClientRect().top - box.getBoundingClientRect().top;
    }
  }
  const f = game.match.fx;
  if (!f || seenPlay === game.match.game + f.seq) return;
  seenPlay = game.match.game + f.seq;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const raid = game.size === 6;
  const rect = (i) => nodes[i].querySelector('i').getBoundingClientRect(),
    a = rect(f.from),
    base = field.getBoundingClientRect();
  f.to.forEach((i) => {
    const b = rect(i),
      tile = document.createElement('em');
    if (f.sweep) tile.className = 'sweep';
    tile.textContent = game.match.lastCard.art;
    field.append(tile);
    tile.style.left = a.left + a.width / 2 - base.left - 17 + 'px';
    tile.style.top = a.top + a.height / 2 - base.top - 21 + 'px';
    tile.animate(
      [
        { transform: 'scale(.5) rotate(-20deg)' },
        { transform: 'translate(' + (b.left - a.left) + 'px,' + (b.top - a.top) + 'px) scale(1.3)' },
        { transform: 'translate(' + (b.left - a.left) + 'px,' + (b.top - a.top) + 'px)', opacity: 0 },
      ],
      { duration: battleTime(raid ? 980 : 760), easing: 'ease-in-out' },
    ).onfinish = () => tile.remove();
    nodes[i].animate([{ filter: 'brightness(2.8)' }, { filter: 'brightness(1)' }], {
      delay: battleTime(raid ? 400 : 360),
      duration: battleTime(raid ? 650 : 500),
    });
  });
  f.delta.forEach((n, i) => {
    if (n) {
      const d = document.createElement('b');
      d.textContent = n > 0 ? '+' + n : n;
      d.style.color = n > 0 ? '#65ffca' : '#ff838b';
      nodes[i].append(d);
      d.animate([{ transform: 'translateY(12px)' }, { transform: 'translateY(-32px)', opacity: 0 }], {
        duration: battleTime(raid ? 1550 : 1150),
      }).onfinish = () => d.remove();
    }
  });
}
export { drawField, portrait };
