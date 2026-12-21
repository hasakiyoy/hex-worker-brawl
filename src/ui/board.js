import { portrait } from './art.js';
import { titleLabel } from '../data/identities.js';
import { roleOf } from '../data/roles.js';
import { el, escapeHtml } from './dom.js';
import { game } from '../session.js';
import { themes } from '../data/decks.js';

let seenTurn = '';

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
  const turn = game.match.game + '-' + game.match.roundNum + '-' + game.match.activeIdx;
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
      b.dataset.seat = i;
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
}
export { drawField };
