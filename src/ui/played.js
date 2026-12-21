import { needsAugment } from '../game/offers.js';
import { playOutcome } from './liveReport.js';
import { effectTags } from './effectTags.js';
import { el, escapeHtml as esc } from './dom.js';
import { game } from '../session.js';
import { cardArt, frame } from './art.js';

export function openingPrompt(g, myTurn) {
  if (!myTurn || g.afterTutorial !== 'waiting' || needsAugment(g, g.players[g.activeIdx])) return '';
  return '<div class="openingPrompt"><span>亮起的牌可以打，点对手可换目标</span>' +
    '<button type="button" class="btn btn-primary" data-start-turn>开始回合</button></div>';
}

export function playedCard(g, mobile = false, detail = false) {
  const c = g.lastCard;
  if (!c) return '';
  const up = c.star === 2,
    sweep = g.fx?.sweep;
  const desc = sweep ? '敌方全体心态 −' + g.fx.amount : up ? c.upDesc : c.desc;
  const title = up ? c.upName : c.name;
  const combo = c.gymLink ? '下班去健身 · 额外 +3 护盾' : c.combo;
  const cls =
    'playedCard ' +
    frame(c) +
    (mobile ? ' moLast' : '') +
    (combo ? ' linkedGym' : '') +
    (sweep ? ' sweep' : '');
  const tag = detail ? 'article' : 'button';
  const fee = sweep ? 10 : (c.paid ?? c.cost);
  const palette = Number.isInteger(fee) ? ' data-fee="' + fee + '"' : '';
  return (
    '<' +
    tag +
    palette +
    ' class="' +
    cls +
    '"><div class="playArt"><span class="playIcon">' +
    cardArt(c) +
    '</span><b>' +
    (sweep ? '♛' : (c.paid ?? c.cost)) +
    '</b></div>' +
    '<div class="playCopy"><div class="byline"><b>' +
    esc(g.lastActor) +
    '</b> · ' +
    esc(sweep ? 'BOSS' : c.type || '出牌') +
    (g.fx?.to?.length === 1 && g.players?.[g.fx.to[0]] && g.fx.from !== g.fx.to[0]
      ? ' → ' + esc(g.players[g.fx.to[0]].name)
      : '') +
    '</div>' +
    '<div class="playRules">' +
    (detail || g.afterTutorial ? esc(desc || c.desc || '') : effectTags(desc || c.desc)) +
    '</div>' +
    (g.afterTutorial ? playOutcome(g.reports?.[c.reportIndex]?.event, c) : '') +
    '<div class="playTitle">' +
    (up && !title?.includes('★') ? '★ ' : '') +
    esc(title || c.name) +
    '</div>' +
    (combo ? '<div class="playCombo">' + esc(combo) + '</div>' : '') +
    (detail
      ? '<hr>' +
        (sweep ? '' : '<div>咖啡因 · ' + c.cost + ' / 实付 ' + (c.paid ?? c.cost) + '</div>') +
        '<div>→ ' +
        esc(g.fx?.route || '') +
        '</div>' +
        (!up && c.upDesc ? '<p>★ ' + esc(c.upName || c.name) + ' · ' + esc(c.upDesc) + '</p>' : '')
      : '') +
    '</div></' +
    tag +
    '>'
  );
}

export function initReview() {
  el('arenaView').addEventListener('click', (e) => {
    if (!e.target.closest('button.playedCard') || !game.match?.lastCard) return;
    el('playedInfo').innerHTML = playedCard(game.match, false, true);
    el('cardReview').showModal();
  });
}
