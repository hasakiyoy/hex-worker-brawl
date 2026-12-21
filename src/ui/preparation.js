import { net, game } from '../session.js';
import { roles, roleOf } from '../data/roles.js';
import { portrait } from './art.js';
import { el } from './dom.js';
import { botsNeeded } from '../game/seats.js';
import { t } from '../i18n/index.js';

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
  if (!active) return;
  const people = net.lobbyMembers.filter((m) => !m.isSpectator && !m.isBot);
  const offset = stage.offset || 0;
  const tick = () => {
    const n = Math.max(0, Math.ceil(((stage.startsAt || stage.until) - Date.now() + offset) / 1000));
    el('shiftSeconds').textContent = n + 's';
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
          '</span></button>',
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
  const role = roleOf(mine);
  el('jobDesc').textContent = mine.role
    ? t(role.name) + ' · ' + t(role.skill) + ' · ' + t(role.desc)
    : '未选角色将随机分配';
  el('selectionCount').textContent = people.filter((m) => m.ready).length + ' / ' + people.length;
  const fill = botsNeeded(game.size, people.length);
  el('fillCount').textContent = fill ? '+ ' + fill + ' AI' : '';
  el('readyNote').textContent = mine.ready
    ? '等待其他同事确认'
    : people.length === 1
      ? '先邀请好友，单人确认将立即开场'
      : '全员确认后立即开场';
}
