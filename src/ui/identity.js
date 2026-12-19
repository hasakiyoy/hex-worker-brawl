import { game, net } from '../session.js';
import { identityLabel } from '../data/identities.js';
import { el } from './dom.js';
import { sendToHost } from '../network/transport.js';
import { broadcastRoster } from '../network/messages.js';
import { showDeck } from './lobby.js';

const art = {
  ppt: [
    '#cdabff',
    '<path fill="currentColor" d="M9 9h30v22H9z"/><path fill="#fff" d="M6 6h36v5H6z"/><path d="M24 31v6m-10 5 10-6 10 6M14 25l6-6 5 4 9-9m-6 0h6v6"/>',
  ],
  fire: [
    '#ff9d78',
    '<path fill="currentColor" d="M23 4c2 10-9 11-7 21-3-1-4-5-5-7C1 40 24 48 35 37c7-7 4-18-1-22 0 4-1 6-3 7 1-8-2-13-8-18Z"/><path fill="#ffe89b" d="M24 23c1 6-7 7-6 13s12 6 13-1c0-4-2-7-7-12Z"/>',
  ],
  clock: [
    '#75edcf',
    '<path d="M3 15h10M1 23h9M5 31h7"/><circle cx="26" cy="24" r="17" fill="currentColor"/><circle cx="26" cy="24" r="13" fill="#f7ffec"/><path d="M26 14v11l7 3"/>',
  ],
  random: [
    '#efda88',
    '<rect x="7" y="7" width="34" height="34" rx="8" fill="currentColor"/><path d="M16 16h1m14 0h1m-9 8h1m-8 8h1m14 0h1" stroke-width="5"/>',
  ],
};
export function initIdentities() {
  const box = el('identityChoices');
  for (const [key, [tint, path]] of Object.entries(art)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.identity = key;
    b.style.setProperty('--tint', tint);
    b.innerHTML =
      '<svg viewBox="0 0 48 48" stroke="#241b36" stroke-linejoin="round" stroke-linecap="round" fill="none" stroke-width="2.6" aria-hidden="true">' +
      path +
      '</svg><span>' +
      identityLabel(key) +
      '</span>';
    b.onclick = () => select('identity', key);
    box.append(b);
  }
}

function request(type, fields) {
  if (net.cloudSend || net.mode === 'join') {
    if (net.joinHandshakeDone) sendToHost({ type, ...fields });
    return;
  }
  const member = net.lobbyMembers.find((m) => m.id === net.myId);
  if (!member || member.isSpectator || game.match) return;
  if (type === 'REQ_READY') member.ready = fields.ready;
  else if (member[fields.field] !== fields.value) {
    member[fields.field] = fields.value;
    game[fields.field] = fields.value;
    member.ready = false;
  }
  broadcastRoster();
}

export function select(field, value) {
  if (game.match || net.isSpectator || game[field] === value) return;
  if (net.currentRoomCode) return request('REQ_SELECT', { field, value });
  game[field] = value;
  showDeck();
}

export function paintIdentities() {
  const mine = net.lobbyMembers.find((m) => m.id === net.myId);
  const inRoom = !!mine && !game.match && net.mode !== 'bot';
  for (const b of el('identityChoices').children) {
    b.disabled = !!game.match || net.isSpectator;
    b.setAttribute('aria-pressed', b.dataset.identity === game.identity);
  }
  el('identityHint').textContent =
    game.identity === 'random' ? '开局随机揭晓 · 允许重复' : '允许重复 · 不影响牌组和天赋';
  for (const id of ['identityBox', 'deckRule', 'deckTabs'])
    el(id).classList.toggle('hidden', net.isSpectator);
  el('preparation').classList.toggle('hidden', !inRoom || net.isSpectator);
  const ready = el('ready');
  ready.disabled = !inRoom || net.isSpectator;
  ready.textContent = mine?.ready ? '取消准备' : '准备';
  ready.setAttribute('aria-pressed', !!mine?.ready);
  ready.onclick = () => request('REQ_READY', { ready: !mine.ready });
  el('readyNote').textContent = mine?.ready
    ? '已准备 · 改选后需重新准备'
    : '选好后点击准备 · 每人独立选择';
}
