import { isGift } from '../game/gifts.js';
import { surrender, expireTurn } from '../game/authority.js';
import { routeChat, receiveTeam, receivePublic } from './chat.js';
import { validPublicKey } from './teamChat.js';
import { shiftKeys } from '../data/day.js';
import { validTitle } from '../data/identities.js';
import { renderRosters, setMode } from '../ui/lobby.js';
import {
  ROOM_PREFIX,
  broadcastState,
  broadcastToGuests,
  now,
  playing,
  safeSend,
  seen,
  sendToHost,
} from './transport.js';
import { game, net } from '../session.js';
import { appendChatMessage, updateAudience } from '../ui/chat.js';
import { claimSeat } from './identity.js';
import { deskAction } from '../game/hand.js';
import { dropMember, migrate } from './recovery.js';
import { el, setConnStatus, showToast } from '../ui/dom.js';
import { executeForgeCard } from '../game/actions.js';
import { executeCardPlay } from '../game/combat.js';
import { checkBattleEnd, executeEndTurn } from '../game/turns.js';
import { resolveOffer } from '../game/offers.js';
import { enterArenaView, renderArena } from '../ui/arena.js';
import { addLog, archive } from '../ui/history.js';
import { getMe, label } from '../game/match.js';
import { triggerRoundDraftIfNeeded } from '../ui/augments.js';
import { chooseJob, advanceSelection, scheduleSelection } from '../game/preparation.js';
import { startHostMatch, leaveRoom, returnToSetup } from './rooms.js';
import { deckId } from '../data/decks.js';

const validShift = (value) => value === 'free' || shiftKeys.includes(value);

function broadcastRoster() {
  if (net.stage && !game.match && net.mode === 'host' && !net.cloudSend) {
    if (advanceSelection(net.stage, net.lobbyMembers)) return startHostMatch();
    scheduleSelection(net, net.stage, broadcastRoster);
  }
  renderRosters();
  broadcastToGuests({
    type: 'ROSTER',
    stage: net.stage && { ...net.stage, now: Date.now() },
    members: net.lobbyMembers,
    size: game.size,
    coop: game.coop,
    deck: game.deck,
    game: game.match?.game,
  });
  updateAudience();
}

function sendLive(id, link) {
  const packet = {
    type: 'LIVE',
    _from: net.myId,
    targetId: id,
    members: net.lobbyMembers,
    size: game.size,
    coop: game.coop,
    deck: game.deck,
    state: game.match,
    changedHost: net.changedHost,
  };
  if (link) safeSend(link, packet);
  else net.bc?.postMessage({ ...packet, _fromHost: true });
}

function handleHostIncoming(msg, incomingConn = null) {
  if (!msg || typeof msg !== 'object') return;
  const senderId = incomingConn ? net.hostConns.find((x) => x.conn === incomingConn)?.id : msg._from;
  const reject = (reason) => broadcastToGuests({ type: 'ACTION_ERROR', targetId: senderId, reason });
  if (msg.type === 'CLAIM') {
    claimSeat(msg, senderId);
    return;
  }
  if (msg.type === 'RESUME') {
    if (!game.match || msg.game !== game.match.game) return;
    if (incomingConn && incomingConn.peer !== ROOM_PREFIX + net.currentRoomCode + '-' + msg.id) return;
    if (!incomingConn && msg._from !== msg.id) return;
    if (!net.lobbyMembers.some((m) => m.id === msg.id)) {
      const former = game.match.players.find((p) => p.id === msg.id && (p.managed || p.hp <= 0));
      if (!former && game.match.players.some((p) => p.id === msg.id)) return;
      net.lobbyMembers.push({
        id: msg.id,
        name: former?.name || '观众',
        chatKey: validPublicKey(msg.chatKey) ? msg.chatKey : null,
        isSpectator: true,
        isHost: false,
      });
      broadcastRoster();
    }
    seen.set(msg.id, now());
    net.hostConns = net.hostConns.filter((c) => c.id !== msg.id);
    if (incomingConn) net.hostConns.push({ id: msg.id, conn: incomingConn });
    const response = {
      type: 'RESTORE',
      state: game.match,
      members: net.lobbyMembers,
      targetId: msg.id,
      _from: net.myId,
    };
    if (incomingConn) safeSend(incomingConn, response);
    else net.bc?.postMessage({ ...response, _fromHost: true });
    return;
  }
  if (senderId && net.lobbyMembers.some((m) => m.id === senderId)) seen.set(senderId, now());
  if (msg.type === 'PULSE') {
    if (
      game.match &&
      senderId &&
      !net.lobbyMembers.some((m) => m.id === senderId) &&
      game.match.players.some((p) => p.id === senderId && p.managed)
    ) {
      handleHostIncoming({ ...msg, type: 'RESUME', id: senderId }, incomingConn);
      sendLive(senderId, incomingConn);
    }
    return;
  }
  if (msg.type === 'SNAPSHOT' && game.match && net.lobbyMembers.some((m) => m.id === senderId)) {
    sendLive(senderId, incomingConn);
    return;
  }
  if (typeof msg.type !== 'string') return;
  if (msg.type.startsWith('REQ_')) {
    const member = net.lobbyMembers.find((m) => m.id === senderId);
    if (!member) return;
    if (!net.stage && (msg.type === 'REQ_JOB' || msg.type === 'REQ_READY')) return;
    if (
      !game.match &&
      net.stage &&
      ['REQ_SELECT', 'REQ_READY', 'REQ_JOB'].includes(msg.type) &&
      (net.stage.startsAt || Date.now() >= net.stage.until)
    )
      return;
    if (
      game.match?.openingPending &&
      ['REQ_PLAY', 'REQ_END', 'REQ_FORGE', 'REQ_DESK'].includes(msg.type) &&
      !(msg.type === 'REQ_DESK' && (isGift(msg.action) || msg.action === 'auto'))
    )
      return;
    if (msg.type === 'REQ_SELECT' || msg.type === 'REQ_READY') {
      if (game.match || member.isSpectator) return;
      if (msg.type === 'REQ_READY') member.ready = msg.ready === true;
      else {
        const { field, value } = msg;
        if (
          !(
            (field === 'shift' && validShift(value)) ||
            (field === 'title' && (value === '' || validTitle(value)))
          )
        )
          return;
        if (member[field] !== value) {
          member[field] = value;
          if (field !== 'title') member.ready = false;
        }
      }
      broadcastRoster();
      return;
    }
    if (msg.type === 'REQ_JOB' && !game.match) {
      if (chooseJob(member, msg.role)) broadcastRoster();
      return;
    }
    if (msg.type === 'REQ_SURRENDER') {
      if (!member.isSpectator && msg.playerId === senderId) surrender(senderId, msg);
      return;
    }
    if (game.match?.players[game.match.activeIdx].id === senderId && expireTurn()) return;
    if (
      ['REQ_DESK', 'REQ_PLAY', 'REQ_FORGE', 'REQ_END'].includes(msg.type) &&
      game.match?.players.find((x) => x.id === senderId)?.offer &&
      !(msg.type === 'REQ_DESK' && (msg.action === 'auto' || isGift(msg.action)))
    )
      return;
    if (msg.type === 'REQ_DESK') {
      if (!member.isSpectator && senderId === msg.playerId) deskAction(msg, Date.now(), reject);
      return;
    }
    if (
      ['REQ_PLAY', 'REQ_END', 'REQ_FORGE', 'REQ_AUG'].includes(msg.type) &&
      game.match?.players.find((p) => p.id === senderId)?.auto
    )
      return;
    if (msg.type === 'REQ_NICK' && !game.match) {
      member.name =
        String(msg.name || '')
          .trim()
          .slice(0, 10) || '无名打工人';
      broadcastRoster();
      return;
    }
    if (msg.type === 'REQ_CHAT' || msg.type === 'REQ_TEAM_CHAT') return routeChat(msg, senderId);
    if (member.isSpectator || msg.playerId !== senderId) return;
  }
  if (msg.type === 'LEAVE') {
    dropMember(senderId);
    return;
  }
  if (msg.type === 'HELLO') {
    if (msg.id === net.myId || !msg.id) return;
    if (
      incomingConn
        ? incomingConn.peer !== ROOM_PREFIX + net.currentRoomCode + '-' + msg.id
        : msg._from !== msg.id
    )
      return;
    const existing = net.lobbyMembers.find((m) => m.id === msg.id);
    if (existing) {
      if (incomingConn && incomingConn.peer === ROOM_PREFIX + net.currentRoomCode + '-' + msg.id) {
        net.hostConns = net.hostConns.filter((x) => x.id !== msg.id);
        net.hostConns.push({ conn: incomingConn, id: msg.id });
      }
      if (game.match) sendLive(msg.id, incomingConn);
      else broadcastRoster();
      return;
    }
    if (game.match?.winnerId) {
      const reject = { type: 'REJECT', reason: '该场对局已结束，请等待下一局', targetId: msg.id };
      if (incomingConn) safeSend(incomingConn, reject);
      else net.bc?.postMessage({ ...reject, _fromHost: true });
      return;
    }
    const wantSpec = !!msg.isSpectator || !!game.match || !!net.stage;
    const combatants = net.lobbyMembers.filter((m) => !m.isSpectator);

    // If joining as player, check if full (10) or match already started
    if (!wantSpec && (combatants.length >= game.capacity || game.match)) {
      const reason = game.match
        ? '对局已开始，请点击【👁️ 观战加入】'
        : `参战席已满(${game.capacity}人)，可选择【👁️ 观战加入】`;
      if (incomingConn) {
        incomingConn.send({ type: 'REJECT', reason });
        setTimeout(() => incomingConn.close(), 200);
      } else if (net.bc) {
        net.bc.postMessage({ type: 'REJECT', targetId: msg.id, reason, _fromHost: true });
      }
      return;
    }

    if (!net.lobbyMembers.some((m) => m.id === msg.id)) {
      if (incomingConn)
        net.hostConns.push({ conn: incomingConn, id: msg.id, name: msg.name, isSpectator: wantSpec });
      net.lobbyMembers.push({
        id: msg.id,
        role: '',
        title: validTitle(msg.title) ? msg.title : '',
        deck: deckId,
        shift: validShift(msg.shift) ? msg.shift : 'free',
        ready: false,
        owner: msg.owner || '',
        chatKey: validPublicKey(msg.chatKey) ? msg.chatKey : null,
        name: msg.name,
        isHost: false,
        isSpectator: wantSpec,
      });
      const joinText = `${msg.name} ${wantSpec ? '进入观战席 👁️' : '加入了工位房间！'}`;
      showToast(joinText);
      appendChatMessage('系统', joinText, false, true);
      broadcastToGuests({ type: 'CHAT', sender: '系统', text: joinText, isSys: true });
    }
    seen.set(msg.id, now());
    if (game.match) sendLive(msg.id, incomingConn);
    broadcastRoster();
  } else if (msg.type === 'REQ_PLAY') {
    executeCardPlay(msg.playerId, msg.cardUid, msg.targetId, msg.healId);
  } else if (msg.type === 'REQ_FORGE') {
    executeForgeCard(msg.playerId, msg.uid, false, msg.promote === true);
  } else if (msg.type === 'REQ_END') {
    executeEndTurn(msg.playerId);
  } else if (msg.type === 'REQ_AUG' || msg.type === 'REQ_REROLL') {
    const g = game.match,
      p = g?.players.find((x) => x.id === senderId);
    if (
      !p ||
      p.auto ||
      p.isBot ||
      p.hp <= 0 ||
      g.winnerId ||
      g.game !== msg.game ||
      p.generation !== msg.gen
    )
      return;
    if (g.jobsLocked && msg.role !== undefined) return;
    if (resolveOffer(p, p.offer, msg, reject)) {
      broadcastState();
      renderArena();
    }
  }
}

function handleGuestIncoming(msg, snapshot = false) {
  if (net.offlineSince) return;
  if (!msg || typeof msg !== 'object') return;
  if (msg.targetId && msg.targetId !== net.myId) return;

  if (net.mode !== 'join' || !net.currentRoomCode) return;
  if (net.leader && msg._from && net.leader !== msg._from) return;
  if (msg._fromHost && !net.joinHandshakeDone && !['LIVE', 'ROSTER', 'REJECT'].includes(msg.type))
    return;
  if (msg.type === 'ACTION_ERROR') return showToast(msg.reason);
  if (msg.type === 'LIVE') {
    const entry = archive.find((g) => g.id === msg.state?.game);
    if (entry && msg.state.reports?.length) entry.rows = msg.state.reports.slice();
    const mine = msg.members.find((m) => m.id === net.myId);
    if (!mine || !msg.state) return;
    net.isSpectator = mine.isSpectator;
    net.changedHost = !!msg.changedHost;
    handleGuestIncoming({
      type: 'ROSTER',
      members: msg.members,
      size: msg.size,
      coop: msg.coop,
      deck: msg.state.deck,
    });
    handleGuestIncoming(
      {
        type: game.match?.game === msg.state.game ? 'SYNC_STATE' : 'START_GAME',
        state: msg.state,
      },
      true,
    );
    return;
  }
  if (msg.type === 'RESTORE') {
    if (!game.match || game.match.game !== msg.state.game || !net.recovery) return;
    net.isSpectator = !!msg.members.find((m) => m.id === net.myId)?.isSpectator;
    if (msg._fromHost) {
      const old = net.guestConn;
      net.guestConn = null;
      old?.close();
    }
    net.recovery = 0;
    net.lastHost = now();
    net.lobbyMembers = msg.members;
    game.match = msg.state;
    if (getMe()?.managed) {
      net.isSpectator = true;
      showToast('AI 正在托管，点击「接回操作」恢复出牌');
    }
    setConnStatus(true, '已恢复对局');
    renderArena(true);
    checkBattleEnd();
    triggerRoundDraftIfNeeded();
    return;
  }
  if (msg.type === 'TRANSFER' && playing() && msg.state.game === game.match.game) {
    game.match = msg.state;
    migrate();
    return;
  }
  if (msg.type === 'BEAT' && game.match?.game !== msg.game) {
    if (net.joinHandshakeDone) sendToHost({ type: 'SNAPSHOT' });
    return;
  }
  if (msg.type === 'BEAT' && net.recovery && msg._fromHost)
    sendToHost({ type: 'PULSE', game: game.match.game });
  const restoring = snapshot === true || !!net.recovery;
  if (msg.type === 'BEAT' || msg.type === 'SYNC_STATE' || msg.type === 'START_GAME') {
    net.lastHost = now();
    if (net.recovery) {
      net.recovery = 0;
      el('retryRoom').classList.add('hidden');
      setConnStatus(true, '连接已恢复');
    }
    if (msg.type === 'BEAT') return;
  }
  if (msg.type === 'REJECT') {
    net.joinHandshakeDone = true;
    if (net.joinTimeoutTimer) clearTimeout(net.joinTimeoutTimer);
    if (net.joinRetryTimer) clearInterval(net.joinRetryTimer);
    if (net.joinCountdownTimer) clearInterval(net.joinCountdownTimer);
    leaveRoom();
    setConnStatus(false, '加入受限');
    showToast(msg.reason || '无法加入该房间');
    return;
  }
  if (msg.type === 'ROSTER' && !msg.members.some((m) => m.id === net.myId)) return;
  if (msg.type === 'PREPARE' && game.match?.game === msg.previous) {
    net.stage = null;
    net.lobbyMembers = msg.members;
    returnToSetup();
    return;
  }
  if (msg.type === 'CLOSED') {
    leaveRoom();
    showToast('房主已解散房间');
    return;
  }
  if (msg.type === 'ROSTER') {
    net.stage = msg.stage && { ...msg.stage, offset: Date.now() - msg.stage.now };
    net.isSpectator = !!msg.members.find((m) => m.id === net.myId)?.isSpectator;
    if (!net.joinHandshakeDone) {
      net.joinHandshakeDone = true;
      if (net.joinTimeoutTimer) clearTimeout(net.joinTimeoutTimer);
      if (net.joinRetryTimer) clearInterval(net.joinRetryTimer);
      if (net.joinCountdownTimer) clearInterval(net.joinCountdownTimer);
      setConnStatus(
        true,
        net.isSpectator ? `观战中 · 房间 ${net.currentRoomCode}` : `已加入房间 ${net.currentRoomCode}`,
      );
      document.getElementById('btnJoinRoom').disabled = true;
      document.getElementById('btnSpecRoom').disabled = true;
      document.getElementById('btnJoinRoom').textContent = net.isSpectator
        ? '观战模式已连接 ✓'
        : '已成功入座 ✓';
      document.getElementById('guestRosterBox').classList.remove('hidden');
      document.getElementById('lobbyChatBox').classList.remove('hidden');
      showToast(
        net.isSpectator
          ? `已进入房间 ${net.currentRoomCode} 观战席！`
          : `成功进入房间 ${net.currentRoomCode}！`,
      );
    }
    net.leader = msg.members.find((m) => m.isHost)?.id || net.leader;
    net.lobbyMembers = msg.members;
    game.coop = !!msg.coop;
    const self = msg.members.find((m) => m.id === net.myId);
    game.deck = deckId;
    game.shift = self.shift ?? 'free';
    game.title = validTitle(self.title) ? self.title : '';
    setMode(msg.size);
    el('guide').textContent = '房间模式 · ' + label().split(' · ').at(-1);
    renderRosters();
    updateAudience();
    if (msg.game && msg.game !== game.match?.game) sendToHost({ type: 'SNAPSHOT' });
  } else if (msg.type === 'CHAT') {
    receivePublic(msg);
  } else if (msg.type === 'TEAM_CHAT') {
    receiveTeam(msg);
  } else if (msg.type === 'CHAT_ERROR') {
    showToast(msg.reason);
  } else if (msg.type === 'START_GAME') {
    game.match = msg.state;
    enterArenaView();
    checkBattleEnd();
    addLog(net.isSpectator ? '👁️ 你已进入上帝视角观战席！' : '🚀 房主已发车，对局正式开始！');
  } else if (msg.type === 'SYNC_STATE') {
    if (!game.match || game.match.game !== msg.state.game) {
      game.match = msg.state;
      enterArenaView();
      checkBattleEnd();
      return;
    }
    game.match = msg.state;
    checkBattleEnd();
    renderArena(restoring);
    triggerRoundDraftIfNeeded();
  } else if (msg.type === 'LOG') {
    addLog(msg.text, msg.kind, msg.round, msg.details, msg.event);
  }
}
export { broadcastRoster, handleGuestIncoming, handleHostIncoming };
