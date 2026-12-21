import { endTour } from '../ui/tour.js';
import { newSelection, scheduleSelection } from '../game/preparation.js';
import { peerOffers } from '../game/offers.js';
import { turnLimit, armClock } from '../game/authority.js';
import { fillSeats } from '../game/seats.js';
import { cloudEnabled, openCloud, closeCloud } from './cloud.js';
import { chatReady } from './teamChat.js';
import { openChatInbox } from './chat.js';
import { startTraining } from '../game/training.js';
import { Sound } from '../audio.js';
import { game, net } from '../session.js';
import {
  PEER_ICE_CONFIG,
  ROOM_PREFIX,
  broadcastToGuests,
  cleanupNetwork,
  now,
  playing,
  safeSend,
  sendToHost,
} from './transport.js';
import { chosenRole, getMyNick, renderRosters, setMode, showDeck } from '../ui/lobby.js';
import { hostChannel, listen } from './recovery.js';
import { el, setConnStatus, showToast } from '../ui/dom.js';
import { broadcastRoster, handleGuestIncoming, handleHostIncoming } from './messages.js';
import { appendChatMessage, toggleChat, resetChat } from '../ui/chat.js';
import { buildMatchState, label, raid } from '../game/match.js';
import { keyReady, publicKey } from './identity.js';
import { enterArenaView } from '../ui/arena.js';
import { broadcastLog } from '../game/reports.js';
import { addLog } from '../ui/history.js';
import { closeChoice } from '../ui/choices.js';

function resetJoinButtons() {
  const b1 = document.getElementById('btnJoinRoom');
  const b2 = document.getElementById('btnSpecRoom');
  b1.disabled = false;
  b2.disabled = false;
  b1.textContent = '参战加入';
  b2.textContent = '👁️ 观战加入';
}

function createMultiplayerRoom(ai = false) {
  ai = ai === true;
  if (cloudEnabled && !ai) {
    if (net.currentRoomCode) leaveRoom();
    return openCloud('create');
  }
  Sound.init();
  if (net.currentRoomCode) leaveRoom();
  cleanupNetwork();

  resetChat();
  const code = String(Math.floor(1000 + Math.random() * 9000));
  net.currentRoomCode = code;
  net.mode = ai ? 'bot' : 'host';
  net.stage = ai ? null : newSelection();
  showDeck();
  net.isSpectator = false;

  if (typeof BroadcastChannel !== 'undefined') {
    net.bc = new BroadcastChannel(ROOM_PREFIX + code);
    hostChannel();
    openChatInbox(handleHostIncoming, handleGuestIncoming);
  }

  document.getElementById('roomCodeText').textContent = code;
  document.getElementById('hostHint').textContent = '正在向联机服务器注册房号...';
  document.getElementById('btnCopyRoom').disabled = false;
  document.getElementById('btnCreateRoom').disabled = false;
  el('btnCreateRoom').textContent = '重置房号';
  document.getElementById('hostRosterBox').classList.remove('hidden');
  document.getElementById('lobbyChatBox').classList.remove('hidden');
  document.getElementById('lobbyChatMsgs').innerHTML = '';
  document.getElementById('arenaChatMsgs').innerHTML = '';

  net.lobbyMembers = [
    {
      id: net.myId,
      name: getMyNick(),
      title: game.title,
      shift: game.shift,
      deck: game.deck,
      role: '',
      ready: false,
      isHost: true,
      isSpectator: false,
    },
  ];
  chatReady.then((key) => {
    const host = net.lobbyMembers.find((m) => m.id === net.myId && m.isHost);
    if (host && net.currentRoomCode === code && key) {
      host.chatKey = key;
      broadcastRoster();
    }
  });
  broadcastRoster();
  appendChatMessage('系统', '已创建 ' + label() + ' 房间，房号 ' + code, false, true);
  setConnStatus(false, `房间 ${code} · 正在上线...`);
  if (typeof Peer === 'undefined') {
    el('hostHint').textContent = '本地房间 · 可在同一浏览器另开标签页加入 · 准备后自动补 AI';
    setConnStatus(true, '本地房间 ' + code);
  }
  if (typeof Peer !== 'undefined') {
    net.peer = new Peer(ROOM_PREFIX + code, { ...PEER_ICE_CONFIG, debug: 0 });
    net.peer.on('open', () => {
      el('hostHint').textContent = '房间已上线 · ' + label() + ' · 分享房号邀请好友 · 准备后自动补 AI';
      setConnStatus(true, `房间 ${code} · 联机就绪`);
    });
    net.peer.on('disconnected', () => {
      if (net.peer && !net.peer.destroyed) {
        try {
          net.peer.reconnect();
        } catch {}
      }
    });
    net.peer.on('connection', listen);
    net.peer.on('error', (err) => {
      if (err.type === 'unavailable-id' && net.currentRoomCode === code) {
        net.currentRoomCode = '';
        createMultiplayerRoom(ai);
        el('watchInvite').textContent = '房号 ' + net.currentRoomCode + ' · 邀观战';
      } else if (!net.peer?.open) {
        el('hostHint').textContent = '联机服务暂不可用，可在同一浏览器另开标签页加入';
        setConnStatus(false, '本地房间 ' + code);
      }
    });
  }
}

async function joinMultiplayerRoom(asSpectator = false) {
  await keyReady;
  const chatKey = await chatReady;
  const code = document.getElementById('joinCodeInput').value.trim();
  if (!/^\d{4}$/.test(code)) {
    showToast('请输入 4 位数字房间号');
    return;
  }

  if (cloudEnabled) return openCloud('join', code, asSpectator);
  cleanupNetwork();
  resetChat();
  net.currentRoomCode = code;
  net.mode = 'join';
  net.isSpectator = asSpectator;
  net.joinHandshakeDone = false;
  showDeck();
  document.getElementById('lobbyChatMsgs').innerHTML = '';
  document.getElementById('arenaChatMsgs').innerHTML = '';

  const btnJoin = document.getElementById('btnJoinRoom');
  const btnSpec = document.getElementById('btnSpecRoom');
  btnJoin.disabled = true;
  btnSpec.disabled = true;

  let dialTime = 0,
    remainSec = 60;
  const actionLabel = asSpectator ? '正在进入观战' : '正在搜寻房间';
  btnJoin.textContent = `${actionLabel} (${remainSec}s)...`;
  setConnStatus(false, `正在连接 ${code} (${remainSec}s)...`);

  net.joinCountdownTimer = setInterval(() => {
    if (net.joinHandshakeDone) {
      clearInterval(net.joinCountdownTimer);
      return;
    }
    remainSec = Math.max(0, remainSec - 1);
    btnJoin.textContent = `${actionLabel} (${remainSec}s)...`;
    setConnStatus(false, `正在连接 ${code} (${remainSec}s)...`);
  }, 1000);

  const sendHelloOnce = () => {
    if (net.joinHandshakeDone) return;
    const hello = {
      type: 'HELLO',
      chatKey,
      role: chosenRole(),
      title: game.title,
      shift: game.shift,
      deck: game.deck,
      owner: publicKey,
      id: net.myId,
      name: getMyNick(),
      isSpectator: asSpectator,
    };
    if (net.guestConn?.open) safeSend(net.guestConn, hello);
    else if (net.bc) net.bc.postMessage({ ...hello, _from: net.myId, _toHost: true });
  };

  const dialHostPeer = () => {
    if (net.joinHandshakeDone || !net.peer || net.peer.destroyed || !net.peer.id) return;
    if (net.guestConn && net.guestConn.open) {
      sendHelloOnce();
      return;
    }
    if (net.guestConn && now() - dialTime < 12000) return;
    dialTime = now();
    if (net.guestConn) {
      try {
        net.guestConn.close();
      } catch {}
    }
    net.guestConn = net.peer.connect(ROOM_PREFIX + code, { reliable: true, serialization: 'binary' });
    const link = net.guestConn;
    link.on('open', () => {
      if (link === net.guestConn) sendHelloOnce();
    });
    link.on('data', (msg) => {
      if (link === net.guestConn) handleGuestIncoming(msg);
    });
    link.on('close', () => {
      if (link === net.guestConn && !net.joinHandshakeDone) {
        net.guestConn = null;
        dialTime = 0;
        return;
      }
      if (link === net.guestConn && net.joinHandshakeDone) {
        if (playing()) {
          if (!net.recovery) {
            net.recovery = now();
            net.retryAt = 0;
          }
          return;
        }
        setConnStatus(false, '与房主断开连接');
        showToast('已与房间断开连接');
        resetJoinButtons();
      }
    });
  };

  if (typeof BroadcastChannel !== 'undefined') {
    net.bc = new BroadcastChannel(ROOM_PREFIX + code);
    openChatInbox(handleHostIncoming, handleGuestIncoming);
    net.bc.onmessage = (e) => {
      if (e.data?._fromHost) {
        if (
          ['LIVE', 'ROSTER'].includes(e.data.type) &&
          e.data.members.some((m) => m.id === net.myId) &&
          !net.joinHandshakeDone
        ) {
          const old = net.guestConn;
          net.guestConn = null;
          old?.close();
        }
        handleGuestIncoming(e.data);
      }
    };
    sendHelloOnce();
  }

  if (typeof Peer !== 'undefined') {
    net.peer = new Peer(ROOM_PREFIX + code + '-' + net.myId, { ...PEER_ICE_CONFIG, debug: 0 });
    net.peer.on('connection', listen);
    net.peer.on('disconnected', () => {
      if (net.peer && !net.peer.destroyed) {
        try {
          net.peer.reconnect();
        } catch {}
      }
    });
    net.peer.on('open', () => dialHostPeer());
    net.peer.on('error', () => {});
  }

  net.joinRetryTimer = setInterval(() => {
    if (net.joinHandshakeDone) {
      clearInterval(net.joinRetryTimer);
      return;
    }
    sendHelloOnce();
    dialHostPeer();
  }, 3000);

  net.joinTimeoutTimer = setTimeout(() => {
    if (!net.joinHandshakeDone) {
      cleanupNetwork();
      leaveRoom();
      setConnStatus(false, '连接超时');
      showToast('1分钟内未找到该房间或房间已满，请核对房号后重试');
    }
  }, 60000);
}

async function startHostMatch() {
  if (net.cloudSend || !net.stage?.startsAt || Date.now() < net.stage.startsAt) return;
  const phase = net.stage;
  await keyReady;
  if (net.stage !== phase) return;
  if (net.mode !== 'host' || net.changedHost || game.match) return;
  const combatants = net.lobbyMembers.filter((m) => !m.isSpectator);
  if (!combatants.length || combatants.length > game.capacity) return;
  if (combatants.some((m) => !m.ready)) return showToast('请等待全部玩家准备');
  const seats = fillSeats(combatants, game);
  game.match = buildMatchState(
    game.size ? seats : seats.sort(() => Math.random() - 0.5),
    combatants.find((m) => m.id === net.myId).role,
    publicKey,
  );
  if (!raid() && game.size && Math.random() < 0.5) {
    const order = game.match.players.slice();
    game.match.players = order.map((p, i) => order[i ^ 1]);
  }
  if (!raid()) game.match.players.forEach((p, i) => (p.mana = p.maxMana = i ? 0 : 1));

  net.stage = null;
  game.match.jobsLocked = game.match.openingPending = true;
  // Opt in only on a local test table, never on the hosted client.
  if (
    location.protocol === 'file:' ||
    (import.meta.env?.DEV && new URLSearchParams(location.search).has('friendTrial'))
  )
    game.match.friendSwap = true;
  game.match.turnSeconds = turnLimit('friends', Number(el('turnLimit').value));
  armClock();
  peerOffers(game.match);
  broadcastToGuests({ type: 'START_GAME', state: game.match });
  enterArenaView();
  const first = game.match.players[0];
  broadcastLog(`🚀 ${label()} 开局 · 先手 ${first.name}`);
}

let trainingReturn;
export function startTrainingMatch() {
  if (net.currentRoomCode || (game.match && !game.match.training)) return;
  Sound.init();
  trainingReturn ??= {
    mode: net.mode,
    size: game.size,
    coop: game.coop,
    deck: game.deck,
    shift: game.shift,
  };
  resetChat();
  net.mode = 'bot';
  game.size = 1;
  game.coop = false;
  game.deck = 'workday';
  el('arenaChatMsgs').replaceChildren();
  game.match = buildMatchState(
    [
      { id: net.myId, name: getMyNick(), title: game.title },
      { id: 'bot-training', name: '陪练小周', isBot: true },
    ],
    'c_storm',
  );
  startTraining(game.match);
  enterArenaView();
}
export function continueWithDeck() {
  if (net.mode !== 'bot' || !game.match?.training || !game.match.winnerId) return;
  // Keep only the deck selection. The training deal and its upgrades belong to the old match.
  const [player] = game.match.players;
  game.deck = player.deck;
  game.shift = player.shift;
  game.match = null;
  startBotBrawl({ afterTutorial: true });
}

function startBotBrawl({ afterTutorial = false } = {}) {
  if (cloudEnabled) return openCloud('create', undefined, false, true, game.size, afterTutorial);
  Sound.init();
  if (!net.currentRoomCode || net.mode !== 'bot') createMultiplayerRoom(true);
  else resetChat();
  net.isSpectator = false;
  document.getElementById('arenaChatMsgs').innerHTML = '';
  const participants = [
    {
      id: net.myId,
      name: getMyNick(),
      title: game.title,
      shift: game.shift,
      deck: game.deck,
      isBot: false,
    },
  ];
  const seats = fillSeats(participants, game, net.botTotalPlayers);
  game.match = buildMatchState(seats, chosenRole(), publicKey);
  game.match.turnSeconds = turnLimit('ai');
  if (afterTutorial) game.match.afterTutorial = 'waiting';
  armClock();
  peerOffers(game.match);
  broadcastToGuests({ type: 'START_GAME', state: game.match });
  setConnStatus(true, 'AI · ' + label());
  enterArenaView();
  addLog(label() + ' · ' + seats.length + ' 人开战，点击对手切换目标。');
  appendChatMessage('系统', '已开启 AI 公屏互动，发消息试试看！', false, true);
}

export function returnToSetup() {
  el('waitAug').hidden = true;
  endTour();
  game.match = null;
  for (const id of ['arenaView', 'endModal', 'hexModal']) el(id).classList.add('hidden');
  el('lobbyView').classList.remove('hidden');
  toggleChat(false);
  closeChoice();
  setMode(game.size);
  renderRosters();
}
export function prepareRematch() {
  if (net.mode !== 'host' || !game.match?.winnerId || net.changedHost) return;
  const previous = game.match.game;
  net.stage = newSelection();
  for (const m of net.lobbyMembers) {
    m.ready = false;
    m.role = '';
  }
  returnToSetup();
  broadcastToGuests({ type: 'PREPARE', previous, members: net.lobbyMembers });
  broadcastRoster();
}
function leaveRoom() {
  scheduleSelection(net, null);
  net.stage = null;
  el('waitAug').hidden = true;
  endTour();
  if (net.cloudSend) closeCloud();
  if (net.mode === 'join' && net.joinHandshakeDone) sendToHost({ type: 'LEAVE' });
  if (net.mode === 'bot') broadcastToGuests({ type: 'CLOSED' });
  if (net.mode === 'host')
    broadcastToGuests(playing() ? { type: 'TRANSFER', state: game.match } : { type: 'CLOSED' });
  closeChoice();
  toggleChat(false);
  cleanupNetwork();
  resetChat();
  if (trainingReturn) {
    const { mode, ...saved } = trainingReturn;
    net.mode = mode;
    Object.assign(game, saved);
    trainingReturn = null;
  }
  game.match = null;
  net.currentRoomCode = '';
  net.lobbyMembers = [];
  net.isSpectator = false;
  net.joinHandshakeDone = false;
  for (const id of [
    'hostRosterBox',
    'guestRosterBox',
    'lobbyChatBox',
    'arenaView',
    'hexModal',
    'endModal',
  ])
    el(id).classList.add('hidden');
  el('lobbyView').classList.remove('hidden');
  el('roomCodeText').textContent = '----';
  el('btnCopyRoom').disabled = true;
  el('btnCreateRoom').textContent = '创建房间';
  resetJoinButtons();
  setConnStatus(false, '准备就绪');
  setMode(game.size);
}
export { createMultiplayerRoom, joinMultiplayerRoom, leaveRoom, startBotBrawl, startHostMatch };
