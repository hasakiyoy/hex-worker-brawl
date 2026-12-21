import { net, game } from '../session.js';
import { roles, roleOf } from '../data/roles.js';
import { portrait } from './art.js';
import { el } from './dom.js';
import { botsNeeded } from '../game/seats.js';
import { bossRules } from '../game/chief.js';
import { shiftOf } from '../data/day.js';
import { label, side, raid } from '../game/match.js';

// Move the live controls only on transitions. Their handlers, chat draft and input
// state stay attached. Markers also restore the correct host/guest panel on exit.
const homes = new Map();
function move(node, target) {
  const marker = document.createComment(node.id || 'badge');
  node.before(marker);
  homes.set(node, marker);
  target.append(node);
}

function closeSelection() {
  const view = el('selectionView');
  if (view.hidden) return;
  for (const [node, home] of homes) home.replaceWith(node);
  homes.clear();
  view.hidden = true;
  if (view.classList.contains('solo') && game.match) el('arenaView').classList.remove('hidden');
  view.classList.remove('watching', 'solo');
  if (!game.match) el('lobbyView').classList.remove('hidden');
}

function openSelection(nodes, solo, watching = false) {
  const view = el('selectionView');
  const layout = el('pickLayout');
  if (view.hidden || nodes[0].parentElement !== layout) {
    closeSelection();
    for (const node of nodes) move(node, layout);
    if (solo) {
      move(el('draftTimer'), view.querySelector('.pickMeter'));
      el('arenaView').classList.add('hidden');
    }
    el('lobbyView').classList.add('hidden');
    view.classList.toggle('solo', solo);
    view.hidden = false;
    el('pickTitle').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  view.classList.toggle('watching', watching);
  el('pickMode').textContent = label().split(' · ').at(-1);
  el('pickTitle').textContent = watching ? '观战' : '选择本局角色';
}

function showRole(mine) {
  const r = mine.role && roleOf(mine);
  const panel = el('pickSpotlight');
  const key = (mine.boss ? 'boss:' : '') + (mine.role || '');
  if (panel.dataset.pick === key) return;
  panel.dataset.pick = key;
  el('pickArt').innerHTML = r ? portrait(mine) : '<span aria-hidden="true">?</span>';
  el('pickName').textContent = r ? r.name : '随机角色';
  el('pickSkill').textContent = r ? r.skill : '';
  el('jobDesc').textContent = r ? r.desc : '未选角色将随机分配';
}

function renderJobs(mine, choose) {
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
  }
  grid.onclick = (e) => {
    const btn = e.target.closest('button');
    if (btn) choose(btn.dataset.roomRole);
  };
  el('randomJob').onclick = () => choose('');
  for (const b of grid.children) b.setAttribute('aria-pressed', b.dataset.roomRole === mine.role);
  el('randomJob').setAttribute('aria-pressed', !mine.role);
  showRole(mine);
}

export function endSoloSelection() {
  if (el('selectionView').classList.contains('solo')) closeSelection();
}

// A quick match already owns its opening offer. Reuse its live timer, never
// create a room stage, a new deal or a second countdown.
export function showSoloSelection(me, role, choose, confirm) {
  openSelection([el('roleSelection')], true);
  el('pickLayout').inert = false;
  el('roleSelection').hidden = false;
  el('soloSide').textContent = me.team ? side(me.team) : '自由乱斗';
  el('soloShift').textContent = shiftOf(me)?.title ?? '自由抽牌';
  el('soloBoss').hidden = !raid();
  if (raid()) {
    const rules = bossRules(game.coop);
    el('soloBossLabel').textContent = me.boss ? '你是总监，独自迎战五人' : '五人一队，挑战 AI 总监';
    el('soloBossHp').textContent = rules.hp;
    el('soloBossBudget').textContent = rules.budget;
  }
  const ready = el('ready');
  ready.disabled = false;
  ready.removeAttribute('aria-pressed');
  ready.textContent = '确认选择';
  ready.onclick = confirm;
  el('readyNote').textContent = '选角与海克斯共用倒计时';
  renderJobs({ role, boss: me.boss }, (id) =>
    choose(id || roles[Math.floor(Math.random() * roles.length)].id),
  );
}

let ticker;
export function renderSelection(mine, request) {
  if (game.match && el('selectionView').classList.contains('solo')) return;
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
  if (active) {
    openSelection(
      [
        el(mine.isHost ? 'hostRosterBox' : 'guestRosterBox'),
        el('preparation'),
        el('nickInput').closest('.nick-row'),
        el('shiftBox'),
        el('lobbyChatBox'),
      ],
      false,
      mine.isSpectator,
    );
    el('pickCode').textContent = net.currentRoomCode;
  } else closeSelection();
  el('preparation').classList.toggle(
    'hidden',
    !mine || !!game.match || net.mode === 'bot' || net.isSpectator,
  );
  const ready = el('ready');
  ready.disabled = !active || mine.isSpectator || starting;
  ready.textContent = mine?.ready ? '取消确认' : '确认选择';
  ready.setAttribute('aria-pressed', !!mine?.ready);
  ready.onclick = () => request('REQ_READY', { ready: !mine.ready });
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
  renderJobs(mine, (role) => request('REQ_JOB', { role }));
  el('readyNote').textContent = mine.ready
    ? '等待其他同事确认'
    : people.length === 1
      ? '确认后立即开场，空位由 AI 补齐'
      : '全员确认后立即开场';
}
