import { net, game } from '../session.js';
import { roles, roleOf } from '../data/roles.js';
import { portrait } from './art.js';
import { el } from './dom.js';
import { botsNeeded } from '../game/seats.js';
import { label } from '../game/match.js';

// Move the live controls only on transitions. Their handlers, chat draft and input
// state stay attached. Markers also restore the correct host/guest panel on exit.
const homes = new Map();
function switchSelection(active, mine) {
  const view = el('selectionView');
  if (!active) {
    if (view.hidden) return;
    for (const [node, home] of homes) home.replaceWith(node);
    homes.clear();
    view.hidden = true;
    if (!game.match) el('lobbyView').classList.remove('hidden');
    return;
  }
  const roster = el(mine.isHost ? 'hostRosterBox' : 'guestRosterBox');
  const layout = el('pickLayout');
  if (view.hidden || roster.parentElement !== layout) {
    for (const [node, home] of homes) home.replaceWith(node);
    homes.clear();
    for (const node of [
      roster,
      el('preparation'),
      el('nickInput').closest('.nick-row'),
      el('shiftBox'),
      el('lobbyChatBox'),
    ]) {
      const marker = document.createComment(node.id || 'badge');
      node.before(marker);
      homes.set(node, marker);
      layout.append(node);
    }
    el('lobbyView').classList.add('hidden');
    view.hidden = false;
    el('pickTitle').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  view.classList.toggle('watching', !!mine.isSpectator);
  el('pickCode').textContent = net.currentRoomCode;
  el('pickMode').textContent = label().split(' · ').at(-1);
  el('pickTitle').textContent = mine.isSpectator ? '观战' : '选择本局角色';
}

function showRole(mine) {
  const r = mine.role && roleOf(mine);
  const panel = el('pickSpotlight');
  if (panel.dataset.pick === (mine.role || '')) return;
  panel.dataset.pick = mine.role || '';
  el('pickArt').innerHTML = r ? portrait(mine) : '<span aria-hidden="true">?</span>';
  el('pickName').textContent = r ? r.name : '随机角色';
  el('pickSkill').textContent = r ? r.skill : '';
  el('jobDesc').textContent = r ? r.desc : '未选角色将随机分配';
}

let ticker;
export function renderSelection(mine, request) {
  clearInterval(ticker);
  const stage = net.stage;
  const active = mine && stage && !game.match && net.mode !== 'bot';
  const starting = active && !!stage.startsAt;
  const splash = el('workStart');
  splash.hidden = !starting;
  el('turnLimit').disabled = !!starting || !!stage?.matched;
  el('turnLimit').onchange = () =>
    net.cloudSend?.({ type: 'REQ_LIMIT', turnSeconds: Number(el('turnLimit').value) });
  const waiting = el('roomWaiting');
  switchSelection(active, mine);
  waiting.hidden = !mine || !!stage || !!game.match || net.mode === 'bot' || mine.isSpectator;
  el('roleSelection').hidden = !active || mine.isSpectator;
  const people = net.lobbyMembers.filter((m) => !m.isSpectator && !m.isBot);
  const fill = botsNeeded(game.size, people.length);
  if (!waiting.hidden) {
    el('waitingTitle').textContent = mine.isHost ? '邀请好友 · 等人不限时' : '等待房主开始对局';
    el('waitingFill').textContent = fill ? '+ ' + fill + ' AI' : '';
    el('startSelection').hidden = !mine.isHost;
    el('startSelection').onclick = () => request('start');
    el('shiftSeconds').textContent = '';
  }
  if (!active) return;
  el('selectionCount').textContent = people.filter((m) => m.ready).length + ' / ' + people.length;
  el('fillCount').textContent = fill ? '+ ' + fill + ' AI' : '';
  el('pickLayout').inert = starting;
  const offset = stage.offset || 0;
  const tick = () => {
    const n = Math.max(0, Math.ceil(((stage.startsAt || stage.until) - Date.now() + offset) / 1000));
    const clock = el('shiftSeconds');
    clock.textContent = n + 's';
    clock.style.setProperty('--left', Math.min(100, (100 * n) / (starting ? 3 : 120)) + '%');
    clock.classList.toggle('urgent', n <= 10);
    el('workSeconds').textContent = n || '…';
  };
  tick();
  ticker = setInterval(tick, 250);
  if (starting) {
    el('workPortrait').innerHTML = mine.role ? portrait(mine) : '';
    el('workRole').textContent = mine.role ? roleOf(mine).name : '观战';
    return;
  }
  if (mine.isSpectator) return;
  const grid = el('roomJobs');
  if (!grid.childElementCount) {
    grid.innerHTML = roles
      .map(
        (r) =>
          '<button type="button" data-room-role="' +
          r.id +
          '">' +
          portrait({ role: r.id }) +
          '<span>' +
          r.name +
          '</span><small>' +
          r.skill +
          '</small></button>',
      )
      .join('');
    grid.onclick = (e) => {
      const btn = e.target.closest('button');
      if (btn) request('REQ_JOB', { role: btn.dataset.roomRole });
    };
    el('randomJob').onclick = () => request('REQ_JOB', { role: '' });
  }
  for (const b of grid.children) b.setAttribute('aria-pressed', b.dataset.roomRole === mine.role);
  el('randomJob').setAttribute('aria-pressed', !mine.role);
  showRole(mine);
  el('readyNote').textContent = mine.ready
    ? '等待其他同事确认'
    : people.length === 1
      ? '确认后立即开场，空位由 AI 补齐'
      : '全员确认后立即开场';
}
