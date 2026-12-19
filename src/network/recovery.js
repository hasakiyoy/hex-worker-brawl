import { chatKey } from './teamChat.js';
import { game, net } from '../session.js';
import {
  PEER_ICE_CONFIG,
  ROOM_PREFIX,
  broadcastState,
  broadcastToGuests,
  cleanupNetwork,
  now,
  playing,
  safeSend,
  seen,
  sendToHost,
} from './transport.js';
import { applyInstantAugBonus, rollSingleAugment } from '../game/cards.js';
import { broadcastLog } from '../game/reports.js';
import { renderArena } from '../ui/arena.js';
import { runBotStep } from '../game/bots.js';
import { broadcastRoster, handleGuestIncoming, handleHostIncoming } from './messages.js';
import { el, setConnStatus, showToast } from '../ui/dom.js';
import { archive } from '../ui/history.js';
import { triggerRoundDraftIfNeeded } from '../ui/augments.js';
import { closeChoice } from '../ui/choices.js';
import { toggleChat } from '../ui/chat.js';
import { joinMultiplayerRoom } from './rooms.js';

function takeOver(id) {
  const p = game.match?.players.find((x) => x.id === id);
  if (!playing() || !p || p.isBot || p.hp <= 0) return;
  p.isBot = true;
  p.auto = false;
  p.generation++;
  p.managed = true;
  if (!p.augments.length || (game.match.roundNum >= 4 && p.augments.length < 2)) {
    const aug = rollSingleAugment(p.augments.map((a) => a.id));
    p.augments.push(aug);
    applyInstantAugBonus(p, aug);
  }
  broadcastLog(p.name + ' 离线，AI 暂时代管，重连后可接回');
  broadcastState();
  renderArena();
  if (game.match.players[game.match.activeIdx] === p) runBotStep(id);
}

function dropMember(id) {
  if (!id || id === net.myId) return;
  seen.delete(id);
  net.hostConns = net.hostConns.filter((c) => c.id !== id);
  net.lobbyMembers = net.lobbyMembers.filter((m) => m.id !== id);
  takeOver(id);
  broadcastRoster();
  if (game.match) renderArena();
}

function hostChannel() {
  if (net.bc)
    net.bc.onmessage = (e) => {
      const d = e.data;
      if (d?._toHost && (!d.dest || d.dest === net.myId)) handleHostIncoming(d);
    };
}

function listen(link) {
  link.on('data', (d) => {
    if (net.mode !== 'join' && net.currentRoomCode) handleHostIncoming(d, link);
  });
  const gone = () => {
    const prev = net.hostConns.find((x) => x.conn === link);
    if (!prev) return;
    net.hostConns = net.hostConns.filter((x) => x.conn !== link);
    if (playing()) seen.set(prev.id, now() - 6000);
    else dropMember(prev.id);
  };
  link.on('close', gone);
  link.on('error', gone);
}

function keepRoomAddress() {
  if (
    !net.changedHost ||
    net.mode !== 'host' ||
    !playing() ||
    typeof Peer === 'undefined' ||
    net.roomAlias
  )
    return;
  const alias = (net.roomAlias = new Peer(ROOM_PREFIX + net.currentRoomCode, {
    ...PEER_ICE_CONFIG,
    debug: 0,
  }));
  alias.on('connection', listen);
  alias.on('open', () => {
    net.aliasRetry = 0;
  });
  alias.on('disconnected', () => {
    if (net.roomAlias === alias && !alias.destroyed) {
      try {
        alias.reconnect();
      } catch {}
    }
  });
  alias.on('error', (e) => {
    if (net.roomAlias !== alias || alias.open) return;
    alias.destroy();
    net.roomAlias = null;
    net.aliasRetry++;
    setTimeout(keepRoomAddress, Math.min(10000, 2000 + 1000 * net.aliasRetry));
  });
}

function becomeHost() {
  net.changedHost = true;
  net.mode = 'host';
  net.leader = net.myId;
  net.recovery = 0;
  const old = net.guestConn;
  net.guestConn = null;
  old?.close();
  hostChannel();
  keepRoomAddress();
  net.lobbyMembers.forEach((m) => {
    m.isHost = m.id === net.myId;
    seen.set(m.id, now());
  });
  setConnStatus(true, '已接任房主');
  broadcastRoster();
  broadcastLog('房主已切换，按最近同步的进度继续');
  const active = game.match.players[game.match.activeIdx];
  game.match.reports = archive.find((g) => g.id === game.match.game)?.rows.slice() || game.match.reports;
  if (active.isBot || active.auto) runBotStep(active.id);
  game.match.players
    .filter((p) => !net.lobbyMembers.some((m) => m.id === p.id))
    .forEach((p) => takeOver(p.id));
  broadcastState();
  renderArena();
  triggerRoundDraftIfNeeded();
}

function migrate() {
  if (!playing() || net.mode !== 'join') return;
  net.changedHost = true;
  net.lobbyMembers = net.lobbyMembers.filter((m) => m.id !== net.leader);
  const next = net.lobbyMembers.find((m) => !m.isSpectator) || net.lobbyMembers[0];
  if (!next || next.id === net.myId) {
    becomeHost();
    return;
  }
  net.leader = next.id;
  net.recovery = now();
  net.retryAt = 0;
  setConnStatus(false, '正在切换房主');
  reconnect();
}

function reconnect() {
  const dest = net.leader,
    matchId = game.match.game;
  net.retryAt = now() + 4500;
  const msg = { type: 'RESUME', chatKey, id: net.myId, game: matchId, dest };
  if (net.bc) net.bc.postMessage({ ...msg, _from: net.myId, _toHost: true });
  if (!net.peer?.open) {
    if (net.peer?.disconnected && !net.peer.destroyed) {
      try {
        net.peer.reconnect();
      } catch {}
    }
    return;
  }
  const addr = ROOM_PREFIX + net.currentRoomCode + (net.changedHost ? '-' + dest : '');
  try {
    const link = net.peer.connect(addr, { reliable: true, serialization: 'binary' });
    net.dialing?.close();
    net.dialing = link;
    link.on('open', () => {
      if (link === net.dialing && net.recovery && dest === net.leader) safeSend(link, msg);
      else link.close();
    });
    link.on('data', (d) => {
      if (link === net.dialing && net.recovery && net.leader === dest && d.type === 'RESTORE') {
        const old = net.guestConn;
        net.guestConn = link;
        net.dialing = null;
        old?.close();
      }
      if (link === net.guestConn) handleGuestIncoming(d);
    });
    link.on('error', () => {});
  } catch {}
}

function pulse() {
  if (net.offlineSince || !playing()) return;
  if (net.mode !== 'join') {
    for (const m of [...net.lobbyMembers]) {
      if (m.id === net.myId) continue;
      if (!seen.has(m.id)) seen.set(m.id, now());
      if (now() - seen.get(m.id) > 16000) dropMember(m.id);
    }
    broadcastToGuests({ type: 'BEAT', game: game.match.game });
  } else if (net.joinHandshakeDone) {
    if (!net.recovery && now() - net.lastHost > 10000) {
      net.recovery = now();
      net.retryAt = 0;
      setConnStatus(false, '正在恢复连接');
    }
    if (net.recovery) {
      el('retryRoom').classList.remove('hidden');
      if (net.peer && !net.peer.open) {
        if (now() >= net.retryAt) reconnect();
        return;
      }
      if (now() - net.recovery > 10500) migrate();
      else if (now() >= net.retryAt) reconnect();
    } else sendToHost({ type: 'PULSE', chatKey, game: game.match.game });
  }
}

function initRecovery() {
  el('retryRoom').onclick = () => {
    if (net.offlineSince) return showToast('网络尚未恢复');
    if (playing() && net.mode === 'join') {
      net.recovery = now();
      net.retryAt = 0;
      reconnect();
    }
  };
  window.addEventListener('offline', () => {
    net.offlineSince = Date.now();
    if (playing() && net.mode === 'join') {
      net.recovery = now();
      setConnStatus(false, '已断网 · 等待重连');
      el('retryRoom').classList.remove('hidden');
      closeChoice();
    }
  });
  window.addEventListener('online', () => {
    const elapsed = net.offlineSince ? Date.now() - net.offlineSince : 0;
    net.offlineSince = 0;
    if (!playing()) return;
    if (
      net.mode === 'host' &&
      elapsed > 21500 &&
      net.lobbyMembers.some((m) => m.id !== net.myId && !m.isSpectator)
    ) {
      const code = net.currentRoomCode;
      cleanupNetwork();
      game.match = null;
      net.currentRoomCode = '';
      net.lobbyMembers = [];
      closeChoice();
      toggleChat(false);
      for (const id of ['arenaView', 'hexModal', 'endModal']) el(id).classList.add('hidden');
      el('lobbyView').classList.remove('hidden');
      document.querySelector('[data-mode="join"]').click();
      el('joinCodeInput').value = code;
      joinMultiplayerRoom(true);
      return;
    }
    if (net.mode === 'join') {
      net.recovery = now();
      net.retryAt = 0;
      reconnect();
    }
  });
  setInterval(pulse, 2000);
}
export { dropMember, hostChannel, initRecovery, listen, migrate };
