import { broadcastState, playing, sendToHost } from './transport.js';
import { game, net } from '../session.js';
import { broadcastRoster } from './messages.js';
import { broadcastLog } from '../game/reports.js';
import { renderArena } from '../ui/arena.js';
import { el, showToast } from '../ui/dom.js';

let publicKey = '',
  privateKey;

const algorithm = { name: 'ECDSA', namedCurve: 'P-256' },
  signing = { name: 'ECDSA', hash: 'SHA-256' };

const keyReady = (async () => {
  try {
    const api = crypto.subtle;
    let saved;
    try {
      saved = JSON.parse(sessionStorage.getItem('hex-seat-v1'));
    } catch {}
    if (saved) privateKey = await api.importKey('jwk', saved, algorithm, true, ['sign']);
    else {
      privateKey = (await api.generateKey(algorithm, true, ['sign', 'verify'])).privateKey;
      saved = await api.exportKey('jwk', privateKey);
      try {
        sessionStorage.setItem('hex-seat-v1', JSON.stringify(saved));
      } catch {}
    }
    publicKey = JSON.stringify({ kty: 'EC', crv: 'P-256', x: saved.x, y: saved.y });
  } catch {}
})();

function managedMine() {
  return (
    playing() &&
    game.match.players.find(
      (p) => p.managed && p.hp > 0 && (p.owner ? p.owner === publicKey : p.id === net.myId),
    )
  );
}

const claimBytes = (p, id) =>
  new TextEncoder().encode(JSON.stringify([game.match.game, p.id, id, p.generation]));

async function claimSeat(msg, id) {
  const p = game.match?.players.find((x) => x.id === msg.id),
    m = net.lobbyMembers.find((x) => x.id === id);
  if (
    !playing() ||
    !m ||
    !p?.managed ||
    p.hp <= 0 ||
    game.match.players.some((x) => x !== p && x.id === id)
  )
    return;
  const data = claimBytes(p, id),
    generation = p.generation;
  try {
    if (p.owner) {
      const key = await crypto.subtle.importKey('jwk', JSON.parse(p.owner), algorithm, false, [
        'verify',
      ]);
      if (!(await crypto.subtle.verify(signing, key, new Uint8Array(msg.proof), data))) return;
    } else if (id !== p.id) return;
  } catch {
    return;
  }
  if (
    !playing() ||
    !game.match.players.includes(p) ||
    !net.lobbyMembers.includes(m) ||
    !p.managed ||
    p.hp <= 0 ||
    generation !== p.generation
  )
    return;
  const ballot = game.match.votes?.[p.team];
  if (ballot)
    for (const list of [ballot.ids, ballot.yes, ballot.no]) {
      const index = list.indexOf(p.id);
      if (index !== -1) list[index] = id;
    }
  p.id = id;
  p.isBot = p.managed = false;
  p.generation++;
  m.name = p.name;
  m.owner = p.owner;
  m.isSpectator = false;
  if (id === net.myId) net.isSpectator = false;
  broadcastRoster();
  broadcastLog(p.name + ' 已接回操作，AI 托管结束', 'net');
  broadcastState();
  renderArena();
}

function initIdentity() {
  el('returnSeat').onclick = async () => {
    const p = managedMine();
    if (net.offlineSince || !p || net.recovery) return showToast('等待连接恢复后再接回');
    try {
      const proof = p.owner
        ? Array.from(
            new Uint8Array(await crypto.subtle.sign(signing, privateKey, claimBytes(p, net.myId))),
          )
        : [];
      const msg = { type: 'CLAIM', id: p.id, proof };
      if (net.mode === 'join') sendToHost(msg);
      else await claimSeat(msg, net.myId);
    } catch {
      showToast('身份校验失败，请在原标签页接回');
    }
  };
}
export { claimSeat, initIdentity, keyReady, managedMine, publicKey };
