import { game, net } from '../session.js';
import { emit } from '../game/events.js';
import { chatLimit, chatSeats, validateText } from '../data/chatRules.js';
import { broadcastToGuests, safeSend, sendToHost } from './transport.js';
import { openCopy, seal, validPublicKey } from './teamChat.js';

let limitLocal, limitHost, limitReceived;
export function resetChatLimits() {
  limitLocal = chatLimit();
  limitHost = chatLimit();
  limitReceived = chatLimit();
}
resetChatLimits();

export function audience(id = net.myId) {
  const all = chatSeats(net.lobbyMembers, game);
  const me = all.find((p) => p.id === id);
  const team = me?.team && !(id === net.myId && net.isSpectator) ? me.team : 0;
  const members = team ? all.filter((p) => p.team === team) : [];
  const scope = JSON.stringify([net.currentRoomCode, game.match?.game ?? 'lobby', team]);
  const reason = !team
    ? '观战或个人战仅开放所有人频道'
    : members.length < 2
      ? '暂无在线队友'
      : members.some((p) => !validPublicKey(p.key))
        ? '小队加密暂不可用，请使用新版浏览器和安全连接'
        : '';
  return { all, me, members, scope, reason, team };
}

// BroadcastChannel is shared by every tab in a room. Use a separate addressed
// inbox for encrypted packets so spectators don't receive the room's team traffic.
export function openChatInbox(onRequest, onReply) {
  if (!net.bc) return;
  net.chatInbox = new BroadcastChannel(net.bc.name + ':chat:' + net.myId);
  net.chatInbox.onmessage = ({ data }) => {
    if (data?.targetId !== net.myId) return;
    if (net.mode === 'join' && data._from === net.leader) onReply(data);
    else if (net.mode !== 'join' && data.type === 'REQ_TEAM_CHAT') onRequest(data);
  };
}
function direct(id, packet) {
  const msg = { ...packet, _from: net.myId, targetId: id };
  const conn = net.mode === 'join' ? net.guestConn : net.hostConns.find((c) => c.id === id)?.conn;
  if (safeSend(conn, msg)) return true;
  if (!net.bc) return false;
  const inbox = new BroadcastChannel(net.bc.name + ':chat:' + id);
  inbox.postMessage(msg);
  inbox.close();
  return true;
}

function reject(id, reason) {
  if (id === net.myId) emit('toast', reason);
  else direct(id, { type: 'CHAT_ERROR', reason });
}
function validMention(people, mention) {
  return !mention || people.some((p) => p.id === mention);
}

export function receivePublic(msg) {
  if (validateText(msg.text)) return;
  emit('chat', { ...msg, channel: 'all' });
}

export async function receiveTeam(msg) {
  const { me, scope, members, reason } = audience();
  const from = members.find((m) => m.id === msg.senderId);
  if (reason || !from || msg.scope !== scope || msg.copy?.to !== me.id) return;
  try {
    const { text, mention, quick } = await openCopy(scope, from, msg.copy);
    const current = audience();
    if (
      current.reason ||
      current.scope !== scope ||
      !current.members.some((p) => p.id === from.id && p.key === from.key)
    )
      return;
    if (validateText(text) || !validMention(current.members, mention) || limitReceived(from.id, text))
      return;
    emit('chat', { channel: 'team', senderId: from.id, sender: from.name, text, mention, quick });
  } catch {
    /* Invalid or stale ciphertext must never fall back to the public channel. */
  }
}

// The room host assigns identities and recipients. The sender cannot supply a
// team number or ask the host to include an arbitrary spectator.
export function routeChat(msg, id) {
  const { me, all, members, scope, reason } = audience(id);
  if (!me) return;
  if (msg.type === 'REQ_CHAT') {
    if (msg.channel && msg.channel !== 'all') return;
    const error = validateText(msg.text) || limitHost(id, msg.text);
    if (error) return reject(id, error);
    if (!validMention(all, msg.mention)) return reject(id, '提及的玩家已离开');
    const packet = {
      type: 'CHAT',
      senderId: id,
      sender: me.name,
      isSpec: me.spectator,
      text: msg.text.trim(),
      quick: msg.quick === true,
      mention: msg.mention || null,
    };
    receivePublic(packet);
    broadcastToGuests(packet);
    return;
  }
  if (msg.type !== 'REQ_TEAM_CHAT') return;
  if (reason || scope !== msg.scope) return reject(id, reason || '队伍已变化，请重新发送');
  const copies = msg.copies;
  if (
    !Array.isArray(copies) ||
    copies.length !== members.length ||
    !members.every((p) =>
      copies.some(
        (c) =>
          c?.to === p.id &&
          typeof c.iv === 'string' &&
          c.iv.length === 16 &&
          typeof c.data === 'string' &&
          c.data.length <= 2048,
      ),
    )
  )
    return reject(id, '队伍已变化，请重新发送');
  const error = limitHost(id);
  if (error) return reject(id, error);
  for (const { to, iv, data } of copies) {
    const packet = { type: 'TEAM_CHAT', scope, senderId: id, copy: { to, iv, data } };
    if (to === net.myId) receiveTeam(packet);
    else direct(to, packet);
  }
}

export async function postChat(raw, channel, mention, quick = false) {
  const text = raw.trim();
  const { me, all, members, scope, reason } = audience();
  const team = channel === 'team';
  if (net.offlineSince || net.recovery || (!me && net.mode !== 'bot')) return '连接暂不可用，请稍后再试';
  if (team && reason) return reason;
  if (!validMention(team ? members : all, mention)) return '提及的玩家已离开';
  const error = validateText(text) || limitLocal(net.myId, text);
  if (error) return error;
  if (net.mode === 'bot' && !me) {
    receivePublic({ senderId: net.myId, sender: game.match.players[0].name, text, quick });
    return '';
  }
  let msg = { type: 'REQ_CHAT', channel: 'all', text, mention, quick };
  if (team) {
    try {
      const copies = await Promise.all(
        members.map((m) => seal(scope, net.myId, m, { text, mention, quick })),
      );
      if (audience().scope !== scope || net.offlineSince || net.recovery)
        return '队伍已变化，请重新发送';
      msg = { type: 'REQ_TEAM_CHAT', scope, copies };
    } catch {
      return '小队加密失败，消息未发送';
    }
  }
  if (net.cloudSend) net.cloudSend(msg);
  else if (net.mode !== 'join') routeChat(msg, net.myId);
  else if (!team) sendToHost(msg);
  else if (!direct(net.leader, msg)) return '小队连接中断，消息未发送';
  return '';
}
