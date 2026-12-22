import { needsAugment } from '../game/offers.js';
import { playOutcome } from './liveReport.js';
import { effectTags } from './effectTags.js';
import { el, escapeHtml as esc } from './dom.js';
import { game } from '../session.js';
import { faceArt, frame } from './art.js';

export function openingPrompt(g, myTurn) {
  if (!myTurn || g.afterTutorial !== 'waiting' || needsAugment(g, g.players[g.activeIdx])) return '';
  return '<div class="openingPrompt"><span>亮起的牌可以打，点对手可换目标</span>' +
    '<button type="button" class="btn btn-primary" data-start-turn>开始回合</button></div>';
}

// Ordinary matches carry a public play event but no pinned tutorial index.
// Avoid attributing an individual player's result to an entire team.
function receipt(g, card) {
  if (g.afterTutorial) return playOutcome(g.reports?.[card.reportIndex]?.event, card);
  if (!card.id || !g.fx || g.fx.sweep || card.reportIndex != null) return '';
  const row = g.reports?.findLast(r => r.event?.type === 'card.play');
  const event = row?.event;
  if (event?.targets?.length !== 1 || event.actor?.id !== g.players[g.fx.from]?.id ||
      event.star !== card.star || event.targets[0].id !== g.players[g.fx.to?.[0]]?.id) return '';
  return playOutcome(event, card);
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
  const targets = g.fx?.to ?? [];
  const target = targets.length === 1
    ? targets[0] === g.fx.from ? '自己' : g.players?.[targets[0]]?.name
    : targets.length ? (g.fx.route?.split(' · ')[0] || '多目标') + ' ×' + targets.length : '';
  const talent = g.fx?.talentDetail;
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
    faceArt(c) +
    '</span><b>' +
    (sweep ? '♛' : (c.paid ?? c.cost)) +
    '</b></div>' +
    '<div class="playCopy"><div class="byline"><b>' +
    esc(g.lastActor) +
    '</b> · ' +
    esc(sweep ? 'BOSS' : c.type || '出牌') +
    (target && !sweep ? ' → ' + esc(target) : '') +
    '</div>' +
    '<div class="playRules">' +
    (detail || g.afterTutorial ? esc(desc || c.desc || '') : effectTags(desc || c.desc)) +
    '</div>' +
    receipt(g, c) +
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
        (talent ? '<p>天赋 · ' + esc(talent.skill) + '<br>' + esc(talent.details) + '</p>' : '') +
        (!up && c.upDesc ? '<p>★ ' + esc((c.upName || c.name).replace(/★/g, '').trim()) + ' · ' + esc(c.upDesc) + '</p>' : '')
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
