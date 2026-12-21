import { portrait } from './art.js';
import { botsNeeded } from '../game/seats.js';
import { account } from '../ui/profile.js';
import { t } from '../i18n/index.js';
import { bossRules } from '../game/chief.js';
import { renderShifts } from './workday.js';
import { shiftOf } from '../data/day.js';
import { initTitles, paintSetup, select } from './identity.js';
import { titleLabel } from '../data/identities.js';
import { game, net } from '../session.js';

import { el, escapeHtml, showToast } from './dom.js';
import { workday } from '../data/decks.js';
import { roleOf, roles } from '../data/roles.js';
import { label, raid, side } from '../game/match.js';
import { broadcastRoster } from '../network/messages.js';
import { sendToHost } from '../network/transport.js';
import { leaveRoom } from '../network/rooms.js';

const DEFAULT_NICKS = [
  '工位大魔王',
  '甲方克星',
  '带薪发呆员',
  '文件传输侠',
  '会议潜水员',
  '下班倒计时',
  '工位钉子户',
  '周五常驻民',
  '绩效守门员',
  '反内卷队长',
  '摸鱼先锋',
  '带薪拉屎王',
  'PPT战神',
  '准点下班侠',
  '冰美式续命',
  '划水冠军',
  '工位隐身人',
  '需求粉碎机',
  '周报艺术家',
  '咖啡因依赖',
];

function showDeck() {
  const inRoom = !!net.currentRoomCode;
  const profile = el('profileOpen');
  profile.classList.toggle('hidden', inRoom);
  if (inRoom && el('myProfile').open) {
    for (const id of ['book', 'titlesDialog', 'myProfile']) el(id).close();
  }
  // Keep the name editable, with the roster, ready and start controls together below it.
  const nick = el('nickInput').closest('.nick-row');
  const anchor = inRoom ? el('panelHost') : profile;
  if (nick.nextElementSibling !== anchor) anchor.before(nick);
  if (inRoom) {
    const roster = el(net.mode === 'host' ? 'hostRosterBox' : 'guestRosterBox');
    if (roster.nextElementSibling !== el('preparation')) roster.after(el('preparation'));
  }
  el('entryActions').hidden = inRoom;
  el('randomMatch').hidden = inRoom;
  renderShifts((value) => select('shift', value));
  paintSetup();
  el('deckRule').textContent = workday.tip;
}

const chosenRole = () => el('job').value;

export function jobTip() {
  const r = roleOf({ role: chosenRole() });
  for (const button of el('crewPicker').children)
    button.setAttribute('aria-pressed', String(button.dataset.jobId === r.id));
  el('talent').textContent = '天赋 · ' + r.skill + ' · ' + r.desc;
}

function setMode(n) {
  showDeck();
  game.size = n;
  game.capacity = raid() ? (game.coop ? 5 : 6) : n * 2 || 10;
  el('bossSetup').classList.toggle('hidden', !raid() || net.mode === 'join');
  el('beBoss').setAttribute('aria-pressed', !game.coop);
  el('raidBoss').setAttribute('aria-pressed', game.coop);
  document
    .querySelectorAll('[data-size]')
    .forEach((b) => b.setAttribute('aria-pressed', +b.dataset.size === n));
  el('counts').classList.toggle('hidden', !!n);
  el('guide').textContent =
    net.mode === 'join'
      ? '加入后自动同步房主的模式和阵营'
      : n
        ? n === 1
          ? '单人对决，率先耗尽对手心态即可获胜'
          : '蓝红两队交替入座，击败全部敌方成员即可获胜'
        : '各自为战，最后一位保持心态的玩家获胜';
  if (raid() && net.mode !== 'join')
    el('guide').textContent =
      (game.coop ? '五人一队，挑战 AI 总监' : '你是总监，独自迎战五人') +
      ` · ${bossRules(game.coop).hp} 心态 · 4 费起步 · 每轮抽 3 张 · 免疫蓝屏和强制弃牌 · 心态减半永久狂暴`;
  el('btnStartBot').textContent = '开始 ' + label() + '   →';
  if (!net.currentRoomCode) el('hostHint').textContent = label() + '  ·  准备后自动补 AI，观战不限席位';
}

const nickBox = el('nickInput');

function syncName() {
  if (!net.currentRoomCode || game.match) return;
  if (net.cloudSend) return net.cloudSend({ type: 'REQ_NICK', name: getMyNick() });
  if (net.mode === 'host') {
    const self = net.lobbyMembers.find((m) => m.id === net.myId);
    if (self) {
      self.name = getMyNick();
      broadcastRoster();
    }
  } else if (net.joinHandshakeDone) sendToHost({ type: 'REQ_NICK', name: getMyNick() });
}

function getMyNick() {
  return (document.getElementById('nickInput').value || '').trim() || '无名打工人';
}

function renderRosters() {
  showDeck();
  const badge = (m) =>
    (titleLabel(m.title) ? ' · ' + titleLabel(m.title) : '') +
    ' · ' +
    (shiftOf(m)?.title ?? workday.name) +
    ' <b class="' +
    (m.ready ? 'done' : '') +
    '">' +
    (m.ready ? '已准备' : '未准备') +
    '</b>';
  const combatants = net.lobbyMembers.filter((m) => !m.isSpectator);
  const specs = net.lobbyMembers.filter((m) => m.isSpectator);

  const html = net.lobbyMembers
    .map((m) => {
      if (m.isSpectator) return `<span class="player-chip spec">👁️ ${escapeHtml(m.name)} (观战)</span>`;
      if (raid())
        return (
          '<span class="player-chip team' +
          (!game.coop && m.isHost ? 2 : 1) +
          '">' +
          (!game.coop && m.isHost
            ? '♛ BOSS'
            : '挑战队 ' + (combatants.indexOf(m) + (game.coop ? 1 : 0)) + ' 号') +
          ' · ' +
          escapeHtml(m.name) +
          (m.id === net.myId ? ' (我)' : '') +
          badge(m) +
          '</span>'
        );
      const team =
        game.match?.players.find((x) => x.id === m.id)?.team || 1 + (combatants.indexOf(m) % 2);
      return (
        '<span class="player-chip team' +
        (game.size ? team : 0) +
        '">' +
        (game.size ? side(team) + ' ' + (Math.floor(combatants.indexOf(m) / 2) + 1) + ' 号 · ' : '') +
        (m.isHost ? '👑 ' : '') +
        escapeHtml(m.name) +
        (m.id === net.myId ? ' (我)' : '') +
        badge(m) +
        '</span>'
      );
    })
    .join('');

  document.getElementById('hostRosterList').innerHTML = html;
  document.getElementById('hostCountLabel').textContent =
    `参战 ${combatants.length}/${game.capacity} 人` + (specs.length ? ` · 观战 ${specs.length} 人` : '');
  const pending = combatants.filter((m) => !m.ready).length;
  const offline = net.cloudSend && combatants.some((m) => !m.online);
  const fill = botsNeeded(game.size, combatants.length);
  const start = el('btnHostStartGame');
  start.disabled = !combatants.length || !!offline || pending > 0;
  start.textContent = offline
    ? '等待重连'
    : pending
      ? '等待准备 · ' + pending + ' 人'
      : fill > 0
        ? '开始对局 · 补 ' + fill + ' 位 AI'
        : '开始对局';
  document.getElementById('guestRosterList').innerHTML = html;
  document.getElementById('guestCountLabel').textContent =
    `参战 ${combatants.length}/${game.capacity} 人` + (specs.length ? ` · 观战 ${specs.length} 人` : '');
}

function bossRole(v) {
  if (net.currentRoomCode) return showToast('房间角色已锁定，退出房间后可更换');
  game.coop = v;
  setMode(6);
}

function initLobby() {
  initTitles();
  let suggested = account ? null : DEFAULT_NICKS[Math.floor(Math.random() * DEFAULT_NICKS.length)];
  nickBox.value = account?.nickname ?? t(suggested);
  nickBox.addEventListener('input', () => {
    suggested = null;
  });
  document.addEventListener('language-updated', () => {
    if (suggested && !net.currentRoomCode && !game.match) nickBox.value = t(suggested);
  });
  roles.forEach((r) => el('job').add(new Option(r.icon + ' ' + r.name, r.id)));
  el('crewPicker').innerHTML = roles
    .map(
      (r) =>
        `<button type="button" data-job-id="${r.id}">${portrait({ role: r.id })}<span>${r.name}</span></button>`,
    )
    .join('');
  el('crewPicker').onclick = (e) => {
    const role = e.target.closest('button')?.dataset.jobId;
    if (!role || el('job').disabled || role === chosenRole()) return;
    el('job').value = role;
    el('job').dispatchEvent(new Event('change', { bubbles: true }));
  };
  jobTip();
  // An opening pick is provisional until the authority accepts the first Augment.
  el('job').onchange = jobTip;
  el('shuffleNick').onclick = () => {
    if (account) return;
    const alternatives = DEFAULT_NICKS.filter((n) => t(n) !== getMyNick());
    suggested = alternatives[Math.floor(Math.random() * alternatives.length)];
    nickBox.value = t(suggested);
    syncName();
  };
  nickBox.addEventListener('change', syncName);
  document.querySelectorAll('[data-size]').forEach(
    (b) =>
      (b.onclick = () => {
        if (net.currentRoomCode) return showToast('房间模式已锁定，请先退出房间');
        setMode(+b.dataset.size);
      }),
  );
  el('beBoss').onclick = () => bossRole(false);
  el('raidBoss').onclick = () => bossRole(true);
  el('exitRoom').onclick = leaveRoom;
  setMode(game.size);
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      if (net.mode !== btn.dataset.mode && (net.currentRoomCode || net.cloudSend)) leaveRoom();
      net.mode = btn.dataset.mode;
      el('continuity').classList.toggle('hidden', net.mode === 'bot');
      el('modes').classList.toggle('hidden', net.mode === 'join');
      setMode(game.size);
      document.getElementById('panelHost').classList.toggle('hidden', net.mode !== 'host');
      document.getElementById('panelJoin').classList.toggle('hidden', net.mode !== 'join');
      document.getElementById('panelBot').classList.toggle('hidden', net.mode !== 'bot');
    });
  });
  document.querySelectorAll('.count-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.count-btn').forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
      net.botTotalPlayers = parseInt(btn.dataset.total, 10);
    });
  });
}
export { chosenRole, getMyNick, initLobby, renderRosters, setMode, showDeck };
