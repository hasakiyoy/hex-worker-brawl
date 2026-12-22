import { needsAugment } from '../game/offers.js';
import { caffeineBlock, caffeinePrice, canTrade } from '../game/hand.js';
import { deskPad } from './deskPad.js';
import { seatStats } from './seatStats.js';
import { openingPrompt, playedCard } from './played.js';
import { cup } from './props.js';
import { handLimit } from '../game/chief.js';
import { seatLayout } from './seating.js';
import { portrait } from './art.js';
import { titleLabel } from '../data/identities.js';
import { roleOf } from '../data/roles.js';
import { el, escapeHtml } from './dom.js';
import { game } from '../session.js';
import { workday } from '../data/decks.js';

let seenTurn = '';

function swapReason(g, me, observing) {
  if (observing || g.winnerId || !me) return '';
  if (g.friendSwap) return me.gold < (me.swapCount ?? 0) ? '金币不足' : '';
  if (me.auto || me.managed) return '托管中';
  if (g.openingPending || g.afterTutorial === 'waiting' || (!g.training && needsAugment(g, me)))
    return '';
  if (!me.hand.length) return '没有手牌';
  if (me.swapped) return '本回合已使用';
  return g.players[g.activeIdx]?.id !== me.id ? '仅自己回合可用' : '';
}

function drawField(me, myTurn, observing, target) {
  el('autoPlay').hidden = observing || !!game.match.winnerId;
  el('autoPlay').textContent = el('autoPlay').disabled
    ? '超时托管中'
    : me?.auto
      ? '收回托管'
      : 'AI 托管';
  el('autoPlay').classList.toggle('lit', !!me?.auto);
  el('money').dataset.tip = me?.boss
    ? '总监特权 · 手牌 ' + me.hand.length + '/9'
    : '每轮 +2 金 · 手牌上限 6';
  const g = game.match;
  const prompt = openingPrompt(g, myTurn);
  if (g.afterTutorial === 'waiting') myTurn = false;
  const coffee = el('buyCaffeine');
  coffee.hidden = !!g.training || observing || me?.caffeineRound == null;
  if (!coffee.hidden) {
    const blocked = caffeineBlock(g, me);
    coffee.disabled = !myTurn || !!blocked;
    coffee.textContent = me.caffeineRound === g.roundNum ? '本回合已购买' : '买咖啡 · ' + caffeinePrice + ' 金';
    coffee.title = blocked || '本回合咖啡因 +1，每回合限一次，上限不变。';
  }
  el('buyDraw').hidden = !!g.training || observing;
  // Older hosts bill coffee and paper. Never offer a free action against a paid host.
  el('props').hidden = !g.freeProps || observing || !!me?.managed || !!g.winnerId;
  el('buyDraw').disabled =
    !myTurn || me.gold < 3 || me.drawRound === g.roundNum || me.hand.length >= handLimit(me);
  el('money').textContent = (me?.gold || 0) + ' 金';
  const cost = me?.swapCount ?? 0;
  const swap = el('swap');
  swap.textContent = g.friendSwap ? '弃一补一 · ' + (cost ? cost + ' 金' : '免费') : '弃 1 补 1';
  swap.disabled = g.friendSwap
    ? observing || !canTrade(g, me) || me.gold < cost
    : !myTurn || me.swapped || !me.hand.length;
  swap.title = swap.disabled ? swapReason(g, me, observing) : '';
  if (swap.title && !g.friendSwap) {
    const reason = document.createElement('small');
    reason.className = 'swapReason';
    reason.textContent = swap.title;
    swap.append(reason);
  }
  el('shuffle').disabled = !myTurn || me.gold < 2 || !me.hand.length;
  const field = el('field');
  const players = game.match.players,
    card = game.match.lastCard;
  const seats = seatLayout(players, me, document.documentElement.dataset.scene);
  field.classList.toggle(
    'directorTable',
    players.some((p) => p.boss),
  );
  field.dataset.count = players.length;
  field.innerHTML = `<div class="conference" aria-hidden="true">
    <div class="felt"><div class="inlay"></div></div>
    ${deskPad}<div class="tableKit"><div class="officeNotes"></div>${card || prompt ? '' : '<div class="centreDeck"><i></i></div>'}${cup}</div>
  </div>${prompt || playedCard(g)}`;
  const turn = game.match.game + '-' + game.match.roundNum + '-' + game.match.activeIdx;
  players.forEach((p, i) => {
    const r = roleOf(p),
      b = document.createElement('button');
    b.className =
      'pawn team' +
      (p.team || 1 + (i % 2)) +
      (p.hp <= 0 ? ' out' : '') +
      (p === target && p !== me ? ' aim' : '') +
      (i === game.match.activeIdx ? ' lit' : '');
    if (p === me && !observing) b.classList.add('myStation');
    if (p.rage) b.classList.add('rage');
    if (p.boss) b.setAttribute('data-chief', '');
    b.dataset.tip =
      (titleLabel(p.title) ? titleLabel(p.title) + ' · ' : '') +
      workday.name +
      ' · ' +
      r.name +
      ' · ' +
      r.skill +
      '｜' +
      r.desc;
    b.innerHTML =
      (p.boss ? '<b class="directorMark">♛ BOSS</b>' : '') +
      '<small>' +
      (p === me && !observing ? '<b class="myTag">我</b> ' : '') +
      escapeHtml(p.name) +
      '</small><strong class="seatStats">' +
      seatStats(p) +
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
    b.classList.toggle('nearDesk', seats[i].y > 50);
    b.style.left = seats[i].x + '%';
    b.style.top = seats[i].y + '%';
    field.append(b);
  });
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
