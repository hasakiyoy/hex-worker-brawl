import { renderSelection } from './preparation.js';
import { chooseJob, newSelection } from '../game/preparation.js';
import { account } from '../ui/profile.js';
import { game, net } from '../session.js';
import { titleKeys, titleLabel, titles, validTitle } from '../data/identities.js';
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
};
function request(type, fields) {
  if (game.match || net.isSpectator || !net.currentRoomCode) return;
  if (type === 'start' && (net.mode !== 'host' || net.stage)) return;
  if (!net.stage && (type === 'REQ_JOB' || type === 'REQ_READY')) return;
  if (net.stage && (net.stage.startsAt || Date.now() >= net.stage.until + (net.stage.offset || 0)))
    return;
  if (net.cloudSend || net.mode === 'join') {
    if (net.joinHandshakeDone) sendToHost({ type, ...fields });
    return;
  }
  const member = net.lobbyMembers.find((m) => m.id === net.myId);
  if (!member || member.isSpectator || game.match) return;
  if (type === 'start') {
    if (!member.isHost) return;
    net.stage = newSelection();
  } else if (type === 'REQ_JOB') chooseJob(member, fields.role);
  else if (type === 'REQ_READY') member.ready = fields.ready;
  else if (member[fields.field] !== fields.value) {
    member[fields.field] = fields.value;
    game[fields.field] = fields.value;
    if (fields.field !== 'title') member.ready = false;
  }
  broadcastRoster();
}

export function select(field, value) {
  if (game.match || net.isSpectator || game[field] === value) return;
  if (net.currentRoomCode) return request('REQ_SELECT', { field, value });
  game[field] = value;
  showDeck();
}

export function paintSetup() {
  const mine = net.lobbyMembers.find((m) => m.id === net.myId);
  const inRoom = !!mine && !game.match && net.mode !== 'bot';
  if (!net.currentRoomCode && !game.match) game.title = savedTitle();
  el('titleShelf').hidden = net.isSpectator;
  el('wornTitle').textContent =
    titleLabel(game.title) || (account ? '未佩戴' : unlocked.size + ' / ' + titleKeys.length);
  if (game.match || net.isSpectator) el('titlesDialog').close();
  else if (el('titlesDialog').open) paintShelf();
  for (const id of ['deckHeading', 'deckRule']) el(id).classList.toggle('hidden', net.isSpectator);
  el('preparation').classList.toggle('hidden', !inRoom || net.isSpectator);
  const ready = el('ready');
  ready.disabled = !inRoom || net.isSpectator || !net.stage || !!net.stage.startsAt;
  renderSelection(mine, request);
  ready.textContent = mine?.ready ? '取消确认' : '确认选择';
  ready.setAttribute('aria-pressed', !!mine?.ready);
  ready.onclick = () => request('REQ_READY', { ready: !mine.ready });
}

// Cosmetic collection belongs to this browser. Individual flags prevent
// concurrent tabs unlocking different badges from overwriting each other.
const prefix = 'hex.titles.v1.';
const unlocked = new Set();
let sessionOnly = false,
  equipped = '',
  awardMatch = '',
  justEarned = [];
function remember(key, value) {
  try {
    localStorage.setItem(prefix + key, value);
  } catch {
    sessionOnly = true;
  }
}
function savedTitle() {
  if (account) return account.worn;
  if (!sessionOnly) {
    try {
      for (const key of titleKeys) {
        if (localStorage.getItem(prefix + key) === '1') unlocked.add(key);
        else unlocked.delete(key);
      }
      equipped = localStorage.getItem(prefix + 'wear') || '';
    } catch {
      sessionOnly = true;
    }
  }
  return unlocked.has(equipped) ? equipped : '';
}

export function collectTitles(me) {
  const match = game.match;
  if (!match) return;
  if (account) {
    const notice = el('titleReward');
    if (match.winnerId && net.cloudSend && awardMatch !== match.game) {
      awardMatch = match.game;
      justEarned = me?.earnedTitles?.filter((k) => validTitle(k) && !account.titles.includes(k)) || [];
      account.titles.push(...justEarned);
    }
    const earned = justEarned;
    notice.hidden = !net.cloudSend || !match.winnerId || net.isSpectator || !earned.length;
    if (!notice.hidden) {
      notice.textContent = '新称号 · ' + earned.map(titleLabel).join('、') + '　回大厅佩戴';
    }
    return;
  }
  if (awardMatch !== match.game) {
    awardMatch = match.game;
    justEarned = [];
  }
  if (me && !net.isSpectator && !me.isBot) {
    for (const key of me.earnedTitles || []) {
      if (!validTitle(key) || unlocked.has(key)) continue;
      unlocked.add(key);
      justEarned.push(titleLabel(key));
      remember(key, '1');
    }
  }
  const notice = el('titleReward');
  notice.hidden = !justEarned.length || net.isSpectator;
  if (!notice.hidden)
    notice.textContent =
      '新称号 · ' + justEarned.join('、') + '　' + (sessionOnly ? '仅本页有效' : '回大厅佩戴');
}

function paintShelf() {
  const focused = document.activeElement?.dataset?.wear;
  el('titlesCount').textContent = '已解锁 ' + unlocked.size + ' / ' + titleKeys.length;
  el('titleList').innerHTML = titleKeys
    .map((key) => {
      const [color, drawing] = art[key],
        owned = unlocked.has(key),
        active = owned && game.title === key;
      return `<article class="award ${active ? 'worn' : ''}" style="--tint:${color}">
    <div class="medal"><svg aria-hidden="true" viewBox="0 0 48 48" stroke="#241b36" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" fill="none">${drawing}</svg></div>
    <div><h3>${titleLabel(key)}${active ? '<small>佩戴中</small>' : ''}</h3><p>${titles[key].goal}</p></div>
    <button data-wear="${key}" aria-pressed="${active}" ${owned ? '' : 'disabled'}>${active ? '摘下' : owned ? '佩戴' : '未解锁'}</button>
  </article>`;
    })
    .join('');
  if (validTitle(focused))
    el('titleList')
      .querySelector('[data-wear="' + focused + '"]')
      .focus({ preventScroll: true });
  el('titleNotice').textContent = sessionOnly
    ? '浏览器限制了存储，记录仅在本页有效。'
    : '亲手出牌解锁 · 教学也算 · 保存在此浏览器';
}

export function initTitles() {
  game.title = savedTitle();
  el('titleShelf').onclick = () => {
    if (game.match || net.isSpectator) return;
    savedTitle();
    paintShelf();
    el('titlesDialog').showModal();
  };
  el('closeTitles').onclick = () => el('titlesDialog').close();
  el('titleList').onclick = (e) => {
    const key = e.target.closest('[data-wear]')?.dataset.wear;
    if (account || game.match || net.isSpectator || net.recovery || !unlocked.has(key)) return;
    equipped = game.title === key ? '' : key;
    remember('wear', equipped);
    select('title', equipped);
  };
  window.addEventListener('storage', (e) => {
    if (account || (e.key && !e.key.startsWith(prefix))) return;
    savedTitle();
    if (!game.match) paintSetup();
  });
}
