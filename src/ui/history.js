import { account } from '../ui/profile.js';
import { enText, playLabel } from '../i18n/messages.js';
import { el, escapeHtml } from './dom.js';
import { game, ui } from '../session.js';
import { label } from '../game/match.js';

// Escape both versions. The event may contain user-supplied nicknames.
function dual(text, en) {
  return (
    '<span data-en="' + escapeHtml(en).replaceAll('"', '&quot;') + '">' + escapeHtml(text) + '</span>'
  );
}
function reportTitle(text, event, players) {
  if (
    event?.type !== 'card.play' ||
    !Array.isArray(event.targets) ||
    typeof event.actor?.name !== 'string' ||
    typeof event.side !== 'string' ||
    typeof event.card !== 'string' ||
    event.targets.some((p) => typeof p?.name !== 'string')
  )
    return players ? dual(text, enText(text, players)) : escapeHtml(text);
  return dual(text, playLabel(event));
}
const book = el('book');

let archive = [],
  storageError = false;

const historyKey = 'worker.logs.1';

function saveReport(row) {
  if (ui.restoring || !game.match) return;
  let g = archive.find((x) => x.id === game.match.game);
  if (!g) {
    g = {
      id: game.match.game,
      names: game.match.players.filter((p) => !p.isBot).map((p) => p.name),
      title:
        new Date().toLocaleString('zh-CN') + ' · ' + label() + ' · ' + game.match.players.length + ' 人',
      rows: [],
    };
    archive.unshift(g);
    archive.length = Math.min(archive.length, 10);
  }
  g.rows.push(row);
  try {
    if (!account) localStorage.setItem(historyKey, JSON.stringify(archive));
  } catch {
    storageError = true;
  }
}

export function replaceReport(match) {
  const entry = archive.find((x) => x.id === match.game);
  if (!entry) return;
  entry.rows = match.reports.slice();
  try {
    if (!account) localStorage.setItem(historyKey, JSON.stringify(archive));
  } catch {
    storageError = true;
  }
}
function listRows() {
  const item = archive[+el('games').value];
  const rows = item?.rows || [],
    q = el('queryLog').value.trim();
  const pane = book.querySelector('section');
  pane.innerHTML =
    rows
      .filter(
        (r) =>
          (!el('rounds').value || r.round == el('rounds').value) &&
          [r.text, r.details || ''].some((x) =>
            (x + ' ' + enText(x)).toLowerCase().includes(q.toLowerCase()),
          ),
      )
      .map(
        (r) =>
          '<div class="report ' +
          r.kind +
          '"><b>第 ' +
          (r.round || 1) +
          ' 轮</b>' +
          reportTitle(r.text, r.event, item.names) +
          '<div>' +
          dual(r.details || '', enText(r.details || '', item.names)) +
          '</div></div>',
      )
      .join('') || '暂无记录';
  pane.scrollTop = 0;
}

let importantOnly = false;

function addLog(text, kind = 'note', round = game.match?.roundNum, details = '', event) {
  saveReport({ text, kind, round, details, event });
  const log = el('battleLog'),
    row = document.createElement('div');
  row.className = 'report ' + kind;
  const tag =
    {
      ko: '淘汰',
      hit: '伤害',
      gain: '恢复',
      play: '出牌',
      aug: '强化',
      turn: '回合',
      note: '提示',
      net: '托管',
    }[kind] || '提示';
  row.innerHTML =
    '<b>R' +
    (round || 1) +
    ' ' +
    tag +
    '</b> ' +
    reportTitle(text, event) +
    (details ? '<div>' + escapeHtml(details) + '</div>' : '');
  log.prepend(row);
  if (log.childElementCount > 80) log.lastElementChild.remove();
  log.scrollTop = 0;
}

function initHistory() {
  try {
    if (!account) archive = JSON.parse(localStorage.getItem(historyKey) || '[]');
  } catch {}
  el('games').onchange = () => {
    const rs = el('rounds');
    rs.innerHTML = '<option value="">全部轮次</option>';
    for (const n of new Set(archive[+el('games').value]?.rows.map((r) => r.round) || []))
      rs.add(new Option('第 ' + n + ' 轮', n));
    listRows();
  };
  el('rounds').onchange = el('queryLog').oninput = listRows;
  el('records').onclick = el('past').onclick = () => {
    if (storageError)
      book.querySelector('small').textContent = '本机存储不可用，本次记录仅在当前页面保留';
    el('games').innerHTML = '';
    archive.forEach((g, i) => el('games').add(new Option(g.title, i)));
    el('queryLog').value = '';
    el('games').onchange();
    book.showModal();
  };
  el('filterLog').onclick = () => {
    importantOnly = !importantOnly;
    el('filterLog').setAttribute('aria-pressed', importantOnly);
    el('battleLog').classList.toggle('keyOnly', importantOnly);
  };
  el('reviewMatch').onclick = () => el('records').click();
}
export { addLog, archive, initHistory };
