import { drawCareer, showHistory } from './career.js';
import { drawAvatar, initAvatar } from './avatars.js';
import { titleLabel, titleKeys, titles } from '../data/identities.js';
import { game, net } from '../session.js';
import { el } from './dom.js';
const initial = document.querySelector('meta[name=hex-profile]');
export const account = initial ? JSON.parse(decodeURIComponent(initial.content)) : null;
initial?.remove();
const preview = !!document.querySelector('meta[name=hex-preview]');
const dialog = el('myProfile');
const message = (text) => (el('profileStatus').textContent = text);
function draw() {
  el('profileGuest').hidden = !!account;
  el('profileDetails').hidden = !account;
  el('profileHelp').hidden = !preview || !!account;
  if (!account) return;
  drawAvatar(account.avatar);
  el('profileId').textContent = account.id;
  el('profileName').value = el('nickInput').value = account.nickname;
  el('profileWorn').textContent = el('wornTitle').textContent = titleLabel(account.worn) || '未佩戴';
  const shelf = el('profileTitles');
  shelf.replaceChildren();
  for (const key of titleKeys) {
    const owned = account.titles.includes(key);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.title = key;
    btn.className = 'btn btn-ghost';
    const active = key === account.worn;
    btn.setAttribute('aria-pressed', active);
    btn.disabled = !owned;
    const name = document.createElement('span');
    name.textContent = titleLabel(key);
    const state = document.createElement('small');
    state.textContent = active ? '摘下' : owned ? '佩戴' : '未解锁';
    btn.append(name, state);
    btn.onclick = () => update({ worn: active ? '' : key });
    shelf.append(btn);
  }
  const goals = el('titleGoals');
  goals.replaceChildren();
  for (const key of titleKeys) {
    const goal = document.createElement('p');
    const label = document.createElement('b');
    label.textContent = titleLabel(key);
    const desc = document.createElement('span');
    desc.textContent = key === 'clock' ? '同回合依次打出「准点下班」和「去健身」。' : titles[key].goal;
    goal.append(label, ' · ', desc);
    goals.append(goal);
  }
  drawCareer(account);
  el('profileExit').disabled = !!net.currentRoomCode;
  el('exitHint').hidden = !net.currentRoomCode;
}
let seq = 0;
async function request(path, method, body) {
  const res = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Profile-Session': account.tab },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  if (res.status === 401) {
    sessionStorage.removeItem('hex.cloud.seat');
    location.reload();
  }
  if (!res.ok) throw Error();
  return res.json();
}
async function update(body, older = false) {
  const n = ++seq;
  const form = el('profileDetails');
  form.inert = true;
  message('');
  try {
    const path = older ? '/api/me/matches?before=' + account.next : '/api/me';
    const profile = await request(path, body ? 'PATCH' : 'GET', body);
    if (n !== seq) return;
    if (older) {
      account.next = profile.next;
      account.recent.push(...profile.recent);
      drawCareer(account);
      return;
    }
    Object.assign(account, profile);
    if (!game.match) game.title = account.worn;
    draw();
    if (body) message('档案已保存');
  } catch {
    message('无法保存或读取档案，请检查昵称和连接。');
  } finally {
    if (n === seq) form.inert = false;
  }
}
export function initProfile() {
  if (account) {
    initAvatar(update, message);
    el('rolesTab').onclick = () => showHistory(false);
    el('historyTab').onclick = () => showHistory(true);
    el('olderMatches').onclick = () => update(null, true);
    el('nickInput').readOnly = true;
    el('shuffleNick').hidden = true;
    el('titleShelf').onclick = () => el('profileOpen').click();
  }
  draw();
  el('profileOpen').onclick = () => {
    showHistory(false);
    message('');
    el('avatarPicker').hidden = true;
    el('avatarEdit').setAttribute('aria-expanded', false);
    draw();
    dialog.showModal();
    dialog.scrollTop = 0;
    if (account) update();
  };
  el('profileNameForm').onsubmit = (e) => {
    e.preventDefault();
    update({ nickname: el('profileName').value });
  };
  el('profileExit').onclick = async () => {
    if (net.currentRoomCode) return;
    try {
      await request('/api/logout', 'POST', {});
      try {
        localStorage.setItem('hex.profile.changed', String(Date.now()));
      } catch {}
      sessionStorage.removeItem('hex.cloud.seat');
      location.reload();
    } catch {
      message('退出失败，请重试');
    }
  };
  el('profileClose').onclick = () => dialog.close();
  document.addEventListener('language-updated', () => {
    if (dialog.open) draw();
  });
  if (account)
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) location.reload();
    });
  if (preview)
    window.addEventListener('storage', (e) => {
      if (e.key === 'hex.profile.changed') location.reload();
    });
}
