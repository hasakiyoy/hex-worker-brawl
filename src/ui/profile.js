import { titleLabel } from '../data/identities.js';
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
  el('profileId').textContent = account.id;
  el('profileName').value = el('nickInput').value = account.nickname;
  el('profileWorn').textContent = el('wornTitle').textContent = titleLabel(account.worn) || '未佩戴';
  const shelf = el('profileTitles');
  shelf.replaceChildren();
  for (const key of account.titles) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.title = key;
    btn.className = 'btn btn-ghost';
    const active = key === account.worn;
    btn.setAttribute('aria-pressed', active);
    btn.textContent = titleLabel(key) + ' · ' + (active ? '摘下' : '佩戴');
    btn.onclick = () => update({ worn: active ? '' : key });
    shelf.append(btn);
  }
  if (!account.titles.length) shelf.textContent = '暂无称号';
  const log = el('profileRecent');
  log.replaceChildren();
  for (const row of account.recent) {
    const entry = document.createElement('li');
    entry.dataset.result = row.outcome;
    const verdict = document.createElement('b');
    verdict.textContent = { win: '胜利', loss: '战败', draw: '平局' }[row.outcome];
    const mode = document.createElement('span');
    mode.textContent = row.size === 6 ? 'BOSS 1v5' : row.size ? row.size + 'v' + row.size : '自由乱斗';
    const time = document.createElement('time');
    const date = new Date(row.finished);
    time.dateTime = date.toISOString();
    time.textContent = date.toLocaleString(document.documentElement.lang, {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    entry.append(verdict, mode, time);
    log.append(entry);
  }
  if (!account.recent.length) log.textContent = '暂无战绩';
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
async function update(body) {
  const n = ++seq;
  const form = el('profileDetails');
  form.inert = true;
  message('');
  try {
    const profile = await request('/api/me', body ? 'PATCH' : 'GET', body);
    if (n !== seq) return;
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
    el('nickInput').readOnly = true;
    el('shuffleNick').hidden = true;
    el('titleShelf').onclick = () => el('profileOpen').click();
  }
  draw();
  el('profileOpen').onclick = () => {
    draw();
    dialog.showModal();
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
