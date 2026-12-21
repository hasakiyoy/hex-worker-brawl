import { effectTags } from './effectTags.js';
import { cardThumb, faceArt, frame } from './art.js';
import { enText } from '../i18n/messages.js';
import { categories } from '../data/decks.js';
import { game, ui } from '../session.js';
import { el } from './dom.js';

const tabCovers = {
  workday: 'day_off',
  office: 'friday_req',
  fit: 'fit_1',
  fun: 'fun_101',
  food: 'food_1',
  commute: 'commute_12',
};

function deckTabs(target, selected, locked = false) {
  const box = document.getElementById(target);
  box.innerHTML = Object.entries(categories)
    .map(
      ([id, t]) =>
        '<button type="button" style="--tone:' +
        t.color +
        '" data-deck="' +
        id +
        '" aria-pressed="' +
        (id === selected) +
        '" ' +
        (locked ? 'disabled' : '') +
        '><i>' +
        cardThumb({ id: tabCovers[id], art: t.art }) +
        '</i><span>' +
        t.name +
        '<small>' +
        t.cards.length +
        ' 张</small></span></button>',
    )
    .join('');
}

function renderCodexGrid() {
  const grid = document.getElementById('codexGrid');
  grid.innerHTML = '';
  const group = categories[ui.catalog],
    q = el('findCard').value.trim().toLowerCase();
  deckTabs('codexDeck', ui.catalog);
  el('codexRule').textContent = group.tip;
  const list = group.cards.filter(
    (c) =>
      (ui.codexCategory === 'ALL' ||
        (ui.codexCategory === 'HEAL'
          ? c.heal || c.upHeal || c.groupHeal
          : c.cat === ui.codexCategory)) &&
      [c.name, c.upName, c.type, c.desc, c.upDesc]
        .flatMap((x) => [x, enText(x)])
        .join(' ')
        .toLowerCase()
        .includes(q),
  );
  el('catalogTitle').textContent = group.name + ' · ' + list.length + ' / ' + group.cards.length + ' 张';
  grid.scrollTop = 0;
  if (!list.length) grid.textContent = '没有匹配的卡牌';
  list.forEach((c) => {
    const div = document.createElement('div');
    div.className = 'card-item';
    div.dataset.fee = c.cost;
    div.dataset.frame = frame(c);
    if (c.rarity) div.dataset.rare = c.rarity;
    div.style.width = '100%';

    div.style.cursor = 'default';
    div.dataset.tip = c.name + '｜' + c.desc + '　★ ' + c.upDesc;
    div.innerHTML = `
        <div class="card-top"><span class="cost-orb">${c.cost}</span><span class="card-tag">${c.type}</span></div>
        <div class="card-art">${faceArt(c)}</div>
        <div class="card-name">${c.name}</div>
        <div class="card-desc">${effectTags(c.desc)}</div>
        <div class="codexUpgrade"><strong>★ ${c.upName.replace(/★/g, '')}</strong>${effectTags(c.upDesc)}</div>
      `;
    grid.appendChild(div);
  });
}

function resetCatalog(id) {
  ui.catalog = Object.hasOwn(categories, id) ? id : 'workday';
  el('findCard').value = '';
  ui.codexCategory = 'ALL';
  el('codexFilters')
    .querySelectorAll('button')
    .forEach((b) => b.classList.toggle('active', b.dataset.cat === 'ALL'));
  renderCodexGrid();
}

function openCodex() {
  resetCatalog(game.deck);
  document.getElementById('codexModal').classList.remove('hidden');
}

function initCatalog() {
  el('findCard').oninput = renderCodexGrid;
  el('codexDeck').onclick = (e) => {
    const b = e.target.closest('button');
    if (b) resetCatalog(b.dataset.deck);
  };
  document.querySelectorAll('.filter-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      ui.codexCategory = btn.dataset.cat;
      renderCodexGrid();
    });
  });
  document.getElementById('btnOpenCodex').addEventListener('click', openCodex);
  document.getElementById('btnCloseCodex').addEventListener('click', () => {
    document.getElementById('codexModal').classList.add('hidden');
  });
}
export { deckTabs, initCatalog };
