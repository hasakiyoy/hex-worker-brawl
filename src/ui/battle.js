import { endSoloSelection } from './preparation.js';
import { syncGiftPicker } from './giftPicker.js';
import { sourceText } from '../i18n/index.js';
import { game, net } from '../session.js';
import { getMe, isObservingMode } from '../game/match.js';
import { electorate, surrender, requiredVotes } from '../game/authority.js';
import { sendToHost } from '../network/transport.js';
import { el } from './dom.js';
import { forecast } from '../game/attack.js';

export function estimate(g, actor, card, target) {
  const info = forecast(g, actor, card, target);
  if (!info) return '';
  const rows = info.rows.filter((x) => info.area || x.id === info.aim);
  const sum = (k) => rows.reduce((n, x) => n + x[k], 0);
  const guarded =
    !info.area && info.rows.filter((x) => x.id !== info.aim).reduce((n, x) => n + x.loss + x.blocked, 0);
  return [
    info.direct && (info.area ? '预估全体合计' : '预估目标') + ' · 心态 −' + sum('loss'),
    sum('blocked') && '护盾吸收 ' + sum('blocked'),
    guarded && '队友代挡 ' + guarded,
    sum('deferred') && '延后压力 ' + sum('deferred'),
    info.random && '随机效果另计',
  ]
    .filter(Boolean)
    .join(' · ');
}

let alarm,
  offset = 0,
  lastClock;
function updateClock() {
  const g = game.match;
  clearTimeout(alarm);
  if (!g || g.winnerId) {
    for (const node of document.querySelectorAll('.turnClock')) node.hidden = true;
    return;
  }
  const remaining = (until) => Math.max(0, Math.ceil((until - Date.now() + offset) / 1000));
  const draft = net.cloudSend ? net.cloudDraft : getMe()?.offer;
  const timer = el('draftTimer');
  timer.hidden = !draft?.until;
  if (!draft) {
    el('hexModal').classList.add('hidden');
    // A local timeout settles the offer without a click or a network message.
    endSoloSelection();
  }
  if (draft?.until) {
    const seconds = remaining(draft.until);
    const label = seconds + 's';
    if (el('draftTime').textContent !== label) el('draftTime').textContent = label;
    timer.classList.toggle('urgent', seconds <= 5);
  }
  const active = g.players[g.activeIdx];
  const on = !!g.clock && !active.auto;
  el('arenaView').toggleAttribute('data-timed', !!g.turnSeconds && !g.training);
  for (const node of document.querySelectorAll('.turnClock')) {
    node.hidden = !on;
    if (on) {
      const n = remaining(g.clock.until);
      const text = '◷ ' + n + 's';
      if (node.textContent !== text) node.textContent = text;
      node.style.setProperty('--remaining', Math.min(1, n / g.turnSeconds));
      node.classList.toggle('urgent', n <= 5);
    }
  }
  const cooldown = remaining(getMe()?.giftUntil || 0);
  for (const button of document.querySelectorAll('#props, [data-action="props"]')) {
    button.disabled = cooldown > 0;
    const label = cooldown ? '互动 · ' + cooldown + 's' : button.id === 'props' ? '互动 · 免费' : '互动';
    if (sourceText(button) !== label) button.textContent = label;
  }
  syncGiftPicker();
  const ballot = g.votes?.[getMe()?.team];
  if (ballot)
    for (const span of document.querySelectorAll('.voteTime'))
      span.textContent = remaining(ballot.until) + 's';
  if (draft?.until || on || ballot || cooldown) alarm = setTimeout(updateClock, 250);
}

function sendVote(g, yes, ballot) {
  if (game.match?.game !== g.game || isObservingMode()) return;
  const req = {
    type: 'REQ_SURRENDER',
    game: g.game,
    turn: g.roundNum,
    playerId: net.myId,
    gen: getMe().generation,
    yes,
    ballot,
  };
  if (net.cloudSend || net.mode === 'join') sendToHost(req);
  else surrender(net.myId, req);
}

export function renderBattleControls() {
  const g = game.match,
    me = getMe();
  const enabled = !g.winnerId && !g.training && !isObservingMode() && !me?.managed;
  const vote = enabled && g.votes?.[me.team];
  if (g.winnerId) el('battleMenu').hidePopover();
  const btn = el('concede');
  const auto = el('autoPlay');
  auto.disabled = !!(
    me?.auto &&
    g.players[g.activeIdx] === me &&
    g.clock &&
    g.clock.until <= g.clockNow
  );
  btn.hidden = !enabled || !!vote;
  btn.disabled = !!me?.team && g.votedAt?.[me.team] === g.roundNum;
  btn.textContent = btn.disabled ? '本轮已投票' : '投降';
  const dialog = el('concedeDialog');
  if (dialog.open && (btn.hidden || btn.disabled || dialog.dataset.game !== g.game)) dialog.close();
  btn.onclick = () => {
    const count = electorate(g, me).length;
    const group = count > 1;
    el('concedeHint').textContent = group
      ? '发起投降投票？本队存活真人 ' +
        count +
        ' 人，30 秒内至少 ' +
        requiredVotes(count) +
        ' 票同意，全队判负。'
      : !me.team
        ? '确认投降？仅你本人出局，其他人继续对战。'
        : '确认投降？你将退出战斗，本方判负。';
    el('confirmConcede').textContent = group ? '发起投票' : '确认投降';
    dialog.dataset.game = g.game;
    dialog.showModal();
  };
  for (const panel of document.querySelectorAll('.votePanel')) {
    panel.hidden = !vote;
    if (!vote) continue;
    panel.querySelector('strong').textContent =
      '小队投降 · ' +
      vote.yes.length +
      '/' +
      vote.needed +
      ' · 还差 ' +
      (vote.needed - vote.yes.length) +
      ' 票';
    const voted = vote.yes.includes(me.id) || vote.no.includes(me.id) || !vote.ids.includes(me.id);
    for (const b of panel.querySelectorAll('button')) {
      b.hidden = voted;
      b.onclick = () => sendVote(g, b.value === 'yes', vote.id);
    }
  }
  if (g.clockNow !== lastClock) {
    lastClock = g.clockNow;
    offset = net.cloudSend || net.mode === 'join' ? Date.now() - (g.clockNow || Date.now()) : 0;
  }
  if (me?.auto || g.winnerId || me?.hp <= 0) {
    el('hexModal').classList.add('hidden');
    el('choiceModal').classList.add('hidden');
  }
  updateClock();
}

export function initBattleControls() {
  const menu = el('battleMenu');
  menu.addEventListener('beforetoggle', (e) => {
    if (e.newState !== 'open') return;
    const bounds = el('battleMore').getBoundingClientRect();
    menu.style.top = bounds.bottom + 6 + 'px';
    menu.style.right = Math.max(8, innerWidth - bounds.right) + 'px';
  });
  menu.addEventListener(
    'click',
    (e) => {
      if (e.target.closest('button')) menu.hidePopover();
    },
    true,
  );
  window.addEventListener('resize', () => menu.hidePopover());
  el('confirmConcede').onclick = () => {
    el('concedeDialog').close();
    if (game.match && game.match.game === el('concedeDialog').dataset.game) sendVote(game.match, true);
  };
  const clock = '<span class="turnClock" role="timer" hidden title="超时由 AI 托管"></span>';
  const slot = '<div class="playTimer">' + clock + '</div>';
  el('arenaView').querySelector('.hand-buttons').insertAdjacentHTML('beforebegin', slot);
  el('moCards').insertAdjacentHTML('beforebegin', slot);
  el('specHandRow').insertAdjacentHTML('beforebegin', slot);
  el('hexModalTitle').parentElement.insertAdjacentHTML('afterbegin', clock);
  for (const row of [
    el('arenaView').querySelector('.tools'),
    el('openOffice').querySelector('.flowHead'),
    el('hexModalTitle').parentElement,
  ]) {
    row.insertAdjacentHTML(
      'beforeend',
      '<div class="votePanel" role="status" hidden><strong></strong><span class="voteTime"></span><button value="yes">同意</button><button value="no">反对</button></div>',
    );
  }
}
