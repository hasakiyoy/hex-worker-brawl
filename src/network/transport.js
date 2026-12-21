import { peerOffers } from '../game/offers.js';
import { armClock } from '../game/authority.js';
import { game, net } from '../session.js';

const ROOM_PREFIX = 'hexworker-squad-v11-';

const PEER_ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:global.stun.twilio.com:3478' },
  ],
};

function cleanupNetwork() {
  clearTimeout(net.alarm);
  const oldAlias = net.roomAlias;
  net.roomAlias = null;
  net.aliasRetry = 0;
  oldAlias?.destroy();
  net.lastHost = net.recovery = net.retryAt = 0;
  net.leader = '';
  net.changedHost = false;
  seen.clear();
  net.dialing?.close();
  net.dialing = null;
  const closing = net.hostConns;
  net.hostConns = [];
  net.joinHandshakeDone = false;
  if (net.joinTimeoutTimer) {
    clearTimeout(net.joinTimeoutTimer);
    net.joinTimeoutTimer = null;
  }
  if (net.joinRetryTimer) {
    clearInterval(net.joinRetryTimer);
    net.joinRetryTimer = null;
  }
  if (net.joinCountdownTimer) {
    clearInterval(net.joinCountdownTimer);
    net.joinCountdownTimer = null;
  }
  net.chatInbox?.close();
  net.chatInbox = null;
  if (net.bc) {
    try {
      net.bc.close();
    } catch {}
    net.bc = null;
  }
  if (net.guestConn) {
    try {
      net.guestConn.close();
    } catch {}
    net.guestConn = null;
  }
  closing.forEach((c) => {
    try {
      c.conn.close();
    } catch {}
  });
  net.hostConns = [];
  if (net.peer) {
    try {
      net.peer.destroy();
    } catch {}
    net.peer = null;
  }
}

function sendToHost(payload) {
  if (net.cloudSend) return net.cloudSend(payload);
  if (net.offlineSince) return;
  if (safeSend(net.guestConn, payload)) return;
  if (net.bc) net.bc.postMessage({ ...payload, _from: net.myId, _toHost: true, dest: net.leader });
}

function broadcastToGuests(payload) {
  net.hostConns.forEach((c) => {
    safeSend(c.conn, { ...payload, _from: net.myId });
  });
  if (net.bc) net.bc.postMessage({ ...payload, _from: net.myId, _fromHost: true });
}

function broadcastState() {
  if (net.mode !== 'join' && !net.cloudSend) peerOffers(game.match);
  armClock();
  if (net.mode !== 'join')
    broadcastToGuests({
      type: 'SYNC_STATE',
      state: { ...game.match, reports: game.match.reports?.slice(-18) },
    });
}

const seen = new Map(),
  now = () => Date.now();

const playing = () => game.match && !game.match.winnerId;

function safeSend(link, msg) {
  try {
    if (link?.open) {
      link.send(msg);
      return true;
    }
  } catch {}
  return false;
}
export {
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
};
