const $ = (s) => document.querySelector(s),
  root = $('#root');
const tabs = ['实时房间', '历史战报'],
  icons = ['⚑', '≡'];
const unknown = '未知';
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (k) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[k],
  );
const date = (n) =>
  new Date(n).toLocaleString('zh-CN', {
    timeZone: 'Asia/Shanghai',
    hour12: false,
  });
const empty = (t) => '<div class="empty">' + t + '</div>';
const section = (t, c) => '<section><h2>' + t + '</h2>' + c + '</section>';
const fields = (data) =>
  Object.entries(data)
    .map(([k, v]) => `<div><small>${k}</small><span>${esc(v ?? unknown)}</span></div>`)
    .join('');
const phase = { waiting: '等待中', playing: '对局中', finished: '已结算' };
const stamp = (n) => (n ? `<time>${date(n)}</time>` : unknown);
const duration = (ms) =>
  ms == null
    ? unknown
    : ms < 1000
      ? '不足 1 秒'
      : [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60]
          .map((n) => String(n).padStart(2, '0'))
          .join(':');
const link = (id, label) => `<a class="jump" href="#match/${encodeURIComponent(id)}">${esc(label)}</a>`;
function table(heads, rows) {
  return `<div class="table"><table><thead><tr>${heads.map((h) => '<th scope="col">' + h + '</th>').join('')}</tr></thead>
    <tbody>${rows.map((row) => '<tr>' + row.map((v, i) => `<td data-label="${heads[i]}">${v}</td>`).join('') + '</tr>').join('')}</tbody></table></div>`;
}
function rooms(rows) {
  const stats = [
    ['当前房间', rows.length],
    ['等待开局', rows.filter((r) => r.phase === 'waiting').length],
    ['对局中', rows.filter((r) => r.phase === 'playing').length],
    ['在线参战', rows.reduce((n, r) => n + r.joined, 0)],
  ];
  const list = rows.length
    ? table(
        ['房号', '模式', '状态', '已加入', '观战', '创建时间', '客户端版本', '渠道', '战报'],
        rows
          .sort((a, b) => b.createdAt - a.createdAt)
          .map((r) => [
            '<code>' + esc(r.code) + '</code>',
            esc(r.mode ?? unknown),
            `<span class="pill ${r.phase}">${phase[r.phase]}</span>`,
            r.joined + ' / ' + r.capacity + (!r.joined && !r.watching ? ' · 暂时无人' : ''),
            r.watching,
            stamp(r.createdAt),
            esc(r.version ?? unknown),
            esc(r.channel ?? unknown),
            r.matchId ? link(r.matchId, '详情') : '—',
          ]),
      )
    : empty('暂无房间 · 有人建房后将在这里显示');
  return (
    '<div class="stats">' +
    stats.map(([k, v]) => `<div class="stat">${k}<strong>${v}</strong></div>`).join('') +
    '</div><section><div class="row"><h2>房间列表</h2><small class="signal">实时连接 · 每 2 秒刷新</small></div>' +
    list +
    '<p class="muted">已加入为在线参战人数 / 真人席位上限，不含 AI 和观战者。</p></section>'
  );
}
function matches(data, page) {
  const search =
    '<form class="search"><input aria-label="对局 ID" placeholder="粘贴结算页的完整对局 ID" maxlength="160" required><button class="primary">查找对局</button></form>';
  const list = data.rows.length
    ? table(
        ['对局 ID', '模式', '开始时间', '结束时间', '胜负', '时长'],
        data.rows.map((r) => [
          '<code>' + link(r.id, r.id) + '</code>',
          esc(r.mode ?? unknown),
          stamp(r.started),
          stamp(r.ended),
          esc(r.invalid ? '记录异常' : (r.result ?? unknown)),
          duration(r.duration),
        ]),
      )
    : empty(page ? '本页没有战报' : '暂无战报');
  const pager = `<div class="row pager"><button data-index="${page - 1}" ${!page ? 'disabled' : ''}>上一页</button><span>第 ${page + 1} 页</span><button data-index="${page + 1}" ${!data.more ? 'disabled' : ''}>下一页</button></div>`;
  return (
    '<section>' +
    search +
    list +
    pager +
    '</section><small>按战报最近更新时间排序，每页 20 条。未结算的记录可能仍在对局中，也可能已中断。旧记录缺少的时间显示为未知。</small>'
  );
}
let lastPage = 0;
const back = () => `<a class="jump" href="#matches/${lastPage}">← 返回历史战报</a>`;
function detail(d) {
  if (d.invalid) return section('记录异常', '无法核对战报与对局 ID。<p>' + back() + '</p>');
  const info = fields({
    房号: d.code,
    模式: d.mode,
    胜负: d.result,
    轮数: d.round,
    开始时间: d.started ? date(d.started) : null,
    结束时间: d.ended ? date(d.ended) : null,
    时长: duration(d.duration),
  });
  const seats = d.seats.length
    ? table(
        ['参战昵称', '阵营', '席位', '剩余心态'],
        d.seats.map((p) => [
          esc(p.name ?? unknown),
          esc(p.side ?? (d.mode === '自由乱斗' ? '个人' : unknown)),
          p.bot == null ? unknown : p.bot ? 'AI' : '玩家',
          p.hp ?? unknown,
        ]),
      )
    : empty('没有参战记录');
  const plays = d.plays.length
    ? table(
        ['轮次', '出牌者', '公开出牌'],
        d.plays.map((p) => [p.round ?? unknown, esc(p.actor ?? unknown), esc(p.card)]),
      )
    : empty('未记录结构化出牌事件');
  return (
    `<section><div class="row"><h2>对局详情</h2>${back()}</div><small>对局 ID　</small><code class="receipt">${esc(d.id)}</code><div class="meta">${info}</div></section>` +
    section('参战席位', seats) +
    section('出牌记录', '<div id="plays">' + plays + '</div>')
  );
}
let timer, active, lastView;
async function load() {
  clearTimeout(timer);
  active?.abort();
  const controller = (active = new AbortController());
  const [route, value] = location.hash.slice(1).split('/');
  const one = route === 'match',
    history = route === 'matches',
    page = one || history ? 1 : 0;
  if (history) lastPage = /^\d{1,6}$/.test(value) ? Number(value) : 0;
  $('h1').textContent = one ? '战报详情' : tabs[page];
  $('nav').innerHTML = tabs
    .map(
      (t, i) =>
        `<button class="${i === page ? 'active' : ''}" data-page="${i}"><b>${icons[i]}</b>${t}</button>`,
    )
    .join('');
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const path = one
      ? 'match?id=' + encodeURIComponent(decodeURIComponent(value || ''))
      : history
        ? 'matches?page=' + lastPage
        : 'rooms';
    const response = await fetch('/admin/api/' + path, { cache: 'no-store', signal: controller.signal });
    if (active !== controller) return;
    if (response.status === 401 || response.status === 403) {
      root.replaceChildren();
      location.replace('/admin/login');
      return;
    }
    if (one && response.status === 404) {
      root.innerHTML = section('未找到该对局', '请核对结算页中的完整 ID。<p>' + back() + '</p>');
      $('footer').textContent = '';
      return;
    }
    if (!response.ok) throw Error();
    const d = await response.json();
    if (active !== controller) return;
    const html = one ? detail(d) : history ? matches(d, lastPage) : rooms(d);
    if (lastView !== html) {
      root.innerHTML = html;
      lastView = html;
    }
    $('footer').textContent = '管理员　·　只读　·　北京时间 ' + date(Date.now());
  } catch {
    if (active !== controller) return;
    root.innerHTML = section(
      '服务暂不可用',
      empty(page ? '无法读取战报，请检查服务后刷新。' : '无法连接联机服务，正在自动重试。'),
    );
    lastView = null;
    $('footer').textContent = '';
  } finally {
    clearTimeout(timeout);
    if (!page && active === controller) timer = setTimeout(load, 2000);
  }
}
$('nav').onclick = (e) => {
  const b = e.target.closest('button');
  if (b) location.hash = b.dataset.page === '1' ? 'matches/0' : 'rooms';
};
root.onclick = (e) => {
  const b = e.target.closest('[data-index]');
  if (b) location.hash = 'matches/' + b.dataset.index;
};
root.onsubmit = (e) => {
  e.preventDefault();
  const id = e.target.querySelector('input').value.trim();
  if (id) location.hash = 'match/' + encodeURIComponent(id);
};
$('#refresh').onclick = load;
window.onhashchange = () => {
  root.textContent = '正在读取…';
  lastView = null;
  scrollTo(0, 0);
  load();
};
window.onpageshow = (e) => {
  if (e.persisted) location.reload();
};
load();
