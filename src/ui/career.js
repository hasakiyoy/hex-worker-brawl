import { portrait } from './art.js';
import { roles } from '../data/roles.js';
import { el } from './dom.js';

function rate(wins, games) {
  return games ? ((100 * wins) / games).toFixed(1).replace(/\.0$/, '') + '%' : '—';
}
function duration(ms) {
  if (ms == null) return '—';
  const seconds = Math.floor(ms / 1000);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}
function cell(tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}
export function drawCareer({ stats, recent, next }) {
  const sum = (key) => stats.reduce((n, s) => n + (s[key] ?? 0), 0);
  const games = sum('games');
  el('careerGames').textContent = games;
  el('careerRate').textContent = rate(sum('wins'), games);
  el('careerTime').textContent = duration(games && !sum('timed') ? null : sum('durationMs'));
  el('legacyStats').hidden = stats.every((s) => s.role && s.timed === s.games);
  const body = el('roleRows');
  body.replaceChildren();
  for (const role of roles) {
    const row = body.insertRow();
    const { wins, games } = stats.find((s) => s.role === role.id) ?? { wins: 0, games: 0 };
    row.dataset.role = role.id;
    const label = cell('th', '');
    label.scope = 'row';
    const icon = cell('span', '');
    icon.innerHTML = portrait({ role: role.id });
    label.append(icon, cell('span', role.name));
    row.append(label, cell('td', games), cell('td', wins), cell('td', rate(wins, games)));
  }
  const log = el('profileRecent');
  log.replaceChildren();
  for (const row of recent) {
    const entry = cell('li', '');
    entry.dataset.result = row.outcome;
    const verdict = cell('b', { win: '胜利', loss: '战败', draw: '平局' }[row.outcome]);
    const mode = cell(
      'span',
      row.size === 6 ? 'BOSS 1v5' : row.size ? row.size + 'v' + row.size : '自由乱斗',
    );
    const date = new Date(row.finished);
    const time = cell(
      'time',
      date.toLocaleString(document.documentElement.lang, {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }),
    );
    time.dateTime = date.toISOString();
    const details = cell('details', '');
    const summary = cell('summary', '');
    summary.append(
      verdict,
      mode,
      cell('span', roles.find((r) => r.id === row.role)?.name ?? '—'),
      cell('span', duration(row.durationMs)),
    );
    details.append(summary, time, cell('small', '对局编号'), cell('code', row.matchId));
    entry.append(details);
    log.append(entry);
  }
  if (!recent.length) log.textContent = '暂无战绩';
  el('olderMatches').hidden = !next;
}
export function showHistory(visible) {
  el('rolesTab').setAttribute('aria-pressed', !visible);
  el('historyTab').setAttribute('aria-pressed', visible);
  el('profileHistory').hidden = !visible;
  el('roleStats').hidden = visible;
}
