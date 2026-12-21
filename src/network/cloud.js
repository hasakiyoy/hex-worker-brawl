import { account } from '../ui/profile.js';
import { game, net } from '../session.js';
import { getMe } from '../game/match.js';
import { el, setConnStatus, showToast } from '../ui/dom.js';
import { chosenRole, getMyNick, renderRosters, setMode, jobTip } from '../ui/lobby.js';
import { enterArenaView, renderArena } from '../ui/arena.js';
import { showResults } from '../ui/results.js';
import { triggerRoundDraftIfNeeded } from '../ui/augments.js';
import { addLog, replaceReport } from '../ui/history.js';
import { updateAudience, resetChat } from '../ui/chat.js';
import { closeChoice } from '../ui/choices.js';
import { leaveRoom, returnToSetup } from './rooms.js';
import { receivePublic, receiveTeam } from './chat.js';
import { chatReady } from './teamChat.js';

// Only HTML served by our game server opts in. Static hosting still runs PeerJS.
export const cloudEnabled = !!document.querySelector('meta[name="hex-cloud"]');
const seat = 'hex.cloud.seat';
let connection;
function remember(data) {
  try {
    if (data) sessionStorage.setItem(seat, JSON.stringify(data));
    else sessionStorage.removeItem(seat);
  } catch {
    /* In-memory reconnect still works in a restricted tab. */
  }
}

const queueReasons = {
  timeout: '匹配已超时，已自动取消。',
  duplicate: '此账号已在匹配中。',
  full: '测试房间已满',
  invalid: '请选择对战模式',
  offline: '云端连接失败，请重试',
};
let queueTick;
function waiting(active, reason = '') {
  clearInterval(queueTick);
  el('queueSetup').hidden = el('joinQueue').hidden = active;
  el('queueProgress').hidden = !active;
  el('cancelQueue').textContent = active ? '取消匹配' : '返回大厅';
  el('queueHint').textContent = reason;
}
function canceled(reason) {
  closeCloud();
  waiting(false, queueReasons[reason] || '');
  setConnStatus(false, '准备就绪');
  if (reason === 'cancel') el('queueDialog').close();
}
function cancelSearch() {
  if (connection?.hello.type !== 'queue') return el('queueDialog').close();
  const c = connection;
  if (!c.queued && c.ws?.readyState !== WebSocket.OPEN) return canceled('cancel');
  if (c.canceling || c.ws.readyState !== WebSocket.OPEN) return;
  c.canceling = true;
  el('queueHint').textContent = '正在取消匹配';
  c.ws.send(JSON.stringify({ type: 'cancelQueue', profileSession: account?.tab }));
}
function queued(c, msg) {
  c.queued = true;
  setConnStatus(true, '随机匹配');
  c.until = Math.min(c.until, Date.now() + msg.remaining);
  el('queueCount').textContent = msg.count + ' / ' + msg.needed;
  el('queueHint').textContent = '正在寻找对手，到时自动取消';
}
export function initMatchmaking() {
  const dialog = el('queueDialog');
  el('randomMatch').disabled = false;
  el('randomMatch').onclick = () => {
    if (game.match || net.currentRoomCode || connection) return showToast('请先退出当前房间');
    waiting(false, cloudEnabled ? '' : '随机匹配需要联机服务，请从联机版进入。');
    el('joinQueue').disabled = !cloudEnabled;
    dialog.showModal();
  };
  dialog.oncancel = (e) => {
    e.preventDefault();
    cancelSearch();
  };
  el('cancelQueue').onclick = cancelSearch;
  el('joinQueue').onclick = () => {
    if (!cloudEnabled || net.currentRoomCode || game.match || connection) return;
    waiting(true, '正在连接云端房间…');
    el('queueCount').textContent = '';
    el('queueTime').textContent = '2:00';
    openCloud('queue', undefined, false, false, Number(el('queueMode').value));
    const c = connection;
    c.until = Date.now() + 120000;
    queueTick = setInterval(() => {
      const s = Math.max(0, Math.ceil((c.until - Date.now()) / 1000));
      el('queueTime').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
      if (!s && !c.queued) canceled('timeout');
      // An already matched ticket always wins the race with cancel.
      else if (!s && Date.now() > c.until + 4000) canceled('timeout');
    }, 250);
  };
}
function state(msg, restoring) {
  const previous = game.match;
  const priorMode = net.mode;
  const mine = msg.members.find((x) => x.id === msg.id);
  const mode = mine.isHost ? (msg.quick ? 'bot' : 'host') : 'join';
  if (net.mode !== mode) {
    net.mode = mode;
    document.querySelector('[data-mode="' + mode + '"]').click();
  }
  Object.assign(net, {
    myId: msg.id,
    currentRoomCode: msg.code,
    lobbyMembers: msg.members,
    isSpectator: mine.isSpectator,
    joinHandshakeDone: true,
    recovery: 0,
    cloudDraft: msg.draft,
    stage: msg.stage && { ...msg.stage, offset: Date.now() - msg.stage.now },
  });
  Object.assign(game, {
    size: msg.size,
    coop: msg.coop,
    capacity: msg.capacity,
    deck: mine.deck,
    title: mine.title,
    shift: mine.shift,
  });
  el('retryRoom').classList.add('hidden');
  setConnStatus(true, '云端 · ' + (mine.isSpectator ? '观战 ' : '房间 ') + msg.code);
  if (restoring) closeChoice();
  if (!msg.match) {
    if (previous) returnToSetup();
    el('roomCodeText').textContent = el('joinCodeInput').value = msg.code;
    if (document.activeElement !== el('nickInput')) el('nickInput').value = mine.name;
    if (mine.role) {
      el('job').value = mine.role;
      jobTip();
    }
    el('btnCopyRoom').disabled = false;
    el('btnCreateRoom').textContent = '重置房号';
    el('hostHint').textContent = '云端房间 · 全员准备后，空位由 AI 补齐';
    el('guestRosterBox').classList.toggle('hidden', mine.isHost);
    el('btnSpecRoom').disabled = el('btnJoinRoom').disabled = true;
    for (const id of ['hostRosterBox']) el(id).classList.toggle('hidden', !mine.isHost);
    el('lobbyChatBox').classList.remove('hidden');
    setMode(msg.size);
    renderRosters();
  } else {
    const g = (game.match = msg.match);
    const fresh = previous?.game !== g.game;
    if (fresh) {
      replaceReport(g);
      enterArenaView(restoring || mine.isSpectator);
    } else {
      for (const row of g.reports.slice(previous.reports.length))
        addLog(row.text, row.kind, row.round, row.details, row.event);
      triggerRoundDraftIfNeeded();
      renderArena(restoring);
    }
    if (g.winnerId && (fresh || !previous.winnerId || restoring || priorMode !== mode))
      showResults(g.players.filter((p) => p.hp > 0));
    if (restoring && getMe()?.auto) showToast('已回到原工位，点击「收回托管」继续出牌');
  }
  updateAudience();
}

export function closeCloud() {
  const c = connection;
  if (!c) return;
  connection = null;
  clearInterval(queueTick);
  clearTimeout(c.retry);
  if (c.ws?.readyState === 1) c.ws.send(JSON.stringify({ type: 'LEAVE' }));
  c.ws?.close();
  remember(null);
  net.cloudSend = null;
  net.cloudDraft = null;
  net.joinHandshakeDone = false;
}
function connect(hello) {
  closeCloud();
  resetChat();
  const c = (connection = { hello, attempt: 0 });
  net.cloudSend = (data) => {
    if (c !== connection || c.ws?.readyState !== 1 || !c.ready) return showToast('正在连接，请稍后再试');
    c.ws.send(
      JSON.stringify({
        game: game.match?.game,
        turn: game.match?.roundNum,
        gen: getMe()?.generation,
        ...data,
      }),
    );
  };
  async function dial() {
    const chatKey = await chatReady;
    if (c !== connection) return;
    clearTimeout(c.retry);
    const url = new URL('/ws', location.href);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = (c.ws = new WebSocket(url));
    const current = () => connection === c && c.ws === ws;
    ws.onopen = () => {
      if (current()) ws.send(JSON.stringify({ ...c.hello, chatKey, profileSession: account?.tab }));
    };
    ws.onmessage = ({ data }) => {
      if (!current()) return;
      const msg = JSON.parse(data);
      if (c.hello.type === 'queue') {
        if (msg.type === 'queued') return queued(c, msg);
        if (msg.type === 'unqueue') return canceled(msg.reason);
        if (msg.type === 'error' || msg.type === 'expired') return canceled('offline');
        if (msg.type === 'state') {
          clearInterval(queueTick);
          el('queueDialog').close();
        }
      }
      if (msg.type === 'state') {
        const restoring = !c.ready && c.hello.type === 'resume';
        c.ready = true;
        c.attempt = 0;
        c.hello = { type: 'resume', code: msg.code, key: msg.key };
        remember(c.hello);
        state(msg, restoring);
      } else if (msg.type === 'CHAT') receivePublic(msg);
      else if (msg.type === 'TEAM_CHAT') receiveTeam(msg);
      else if (msg.type === 'expired' || msg.type === 'error') {
        if (!c.ready || msg.type === 'expired') leaveRoom();
        showToast(msg.text || '房间已结束或原座位已失效');
      }
    };
    ws.onclose = ({ code }) => {
      if (!current()) return;
      if (code === 4003) {
        remember(null);
        location.reload();
        return;
      }
      if (c.hello.type === 'queue') return canceled('offline');
      c.ready = false;
      if (code === 4001 || c.hello.type !== 'resume') {
        leaveRoom();
        showToast(code === 4001 ? '工位已在另一页面接回' : '云端连接失败，请重试');
        return;
      }
      net.recovery = Date.now();
      closeChoice();
      setConnStatus(false, '云端连接中断 · 正在重连');
      el('retryRoom').classList.remove('hidden');
      c.retry = setTimeout(dial, Math.min(5000, 500 * 2 ** c.attempt++));
    };
  }
  c.dial = dial;
  setConnStatus(false, '正在连接云端房间…');
  dial();
}
export function openCloud(
  type,
  code,
  watch = false,
  quick = false,
  size = game.size,
  afterTutorial = false,
) {
  connect({
    type,
    code,
    watch,
    quick,
    ...(afterTutorial ? { afterTutorial: true } : {}),
    name: getMyNick(),
    turnSeconds: Number(el('turnLimit').value),
    role: chosenRole(),
    deck: game.deck,
    shift: game.shift,
    title: game.title,
    size,
    coop: game.coop,
    total: quick ? net.botTotalPlayers : 2,
  });
}
export function initCloud() {
  el('continuity').textContent = '云端统一结算 · 掉线 5 秒后 AI 托管 · 回到本页可收回托管';
  const retry = () => {
    if (connection?.ws?.readyState === WebSocket.CLOSED) connection.dial();
  };
  el('retryRoom').onclick = retry;
  window.addEventListener('online', retry);
  window.addEventListener('offline', () => connection?.ws?.close());
  window.addEventListener('pageshow', retry);
  window.addEventListener('pagehide', () => connection?.ws?.close());
  if (!new URL(location.href).searchParams.has('watch')) {
    let hello;
    try {
      hello = JSON.parse(sessionStorage.getItem(seat));
    } catch {}
    if (hello?.type === 'resume') connect(hello);
  }
}
