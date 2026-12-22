import { suggest } from './workday.js';
import { el, escapeHtml, showToast } from './dom.js';
import { HEX_AUGMENTS } from '../data/augments.js';
import { game, net, ui } from '../session.js';
import { getMe } from '../game/match.js';
import { hideTip } from './tooltips.js';
import { Sound } from '../audio.js';
import { expireTurn } from '../game/authority.js';
import { refreshCost, resolveOffer } from '../game/offers.js';
import { broadcastState, sendToHost } from '../network/transport.js';

import { endSoloSelection, showSoloSelection } from './preparation.js';
import { roleOf } from '../data/roles.js';
import { chosenRole, rememberRole } from './lobby.js';
import { renderArena } from './arena.js';

const sigils = {
  ot_king: 'M14 2 4 14h7l-1 8 10-13h-7z',
  fish_master: 'M3 12Q10 2 18 11l4-4v10l-4-4Q10 22 3 12ZM8 11h1',
  kpi_vampire: 'M3 6l7 3 2-5 2 5 7-3-3 10-6 5-6-5z M8 12l1 4 2-4m2 0 2 4 1-4',
  blame_reflect: 'M12 2 3 6v6q1 6 9 10 8-4 9-10V6zM7 12h10m-5-5 5 5-5 5',
  coffee_iv: 'M5 9h12v5a6 6 0 0 1-12 0zM17 10h2a3 3 0 0 1 0 6h-2M8 3v3m4-3v3',
  ppt_storm: 'M3 4h18v13H3zM8 21l4-4 4 4M7 13l4-4 3 2 3-4',
  auto_star: 'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
  deadline_boom: 'M12 3v5m0 8v5M3 12h5m8 0h5M6 6l3 3m6 6 3 3M6 18l3-3m6-6 3-3M10 12l2-2 2 2-2 2z',
  intern_luck: 'M12 12C-5 10 7-4 12 9c5-13 17 1 0 3 16 2 6 15 0 3-6 12-16-1 0-3zM12 14v8',
  salary_thief: 'M2 12q10-14 20 0-10 14-20 0zM8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  cleanse_zen: 'M12 3q-8 9 0 16 8-7 0-16ZM8 11 2 8q0 12 10 12 10 0 10-12l-6 3',
  big_pie: 'M5 12a7 7 0 1 0 14 0 7 7 0 1 0-14 0M6 11Q-6 23 12 15T18 9',
  p_rain: 'M2 17a10 10 0 0 1 20 0M6 17a6 6 0 0 1 12 0M10 17a2 2 0 0 1 4 0',
  p_arc: 'M3 20 11 12M8 21l5-5M3 15l4-4M15 2l2 5 5 2-5 2-2 5-2-5-5-2 5-2z',
  c_die: 'M4 4h16v16H4zM8 8h.5M12 12h.5M16 16h.5M8 16h.5M16 8h.5',
  c_storm: 'M2 4h20M4 8h14M7 12h13M6 16h9m-5 4h4',
  c_shift: 'M20 6v6h-6M4 18v-6h6M20 12A8 8 0 0 0 6 7M4 12a8 8 0 0 0 14 5',
  c_heal: 'M8 3h8m-6 0v6L4 19q0 2 2 2h12q2 0 2-2L14 9V3M8 14h8',
};

function gem(a) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 40 44"><path d="M20 1 38 11v22L20 43 2 33V11Z" fill="currentColor" opacity=".18"/><path d="M20 1 38 11v22L20 43 2 33V11Z" stroke="currentColor" stroke-width="1.4" fill="none"/><path d="M2 11 20 1 38 11 20 7ZM2 11l5 3v16l-5 3Zm36 0-5 3v16l5 3Z" fill="currentColor" opacity=".55"/><path transform="translate(8 10)" stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="' +
    (sigils[a.id] ||
      {
        reserve: 'M12 2L21 12 12 22 3 12Z M12 8V16',
        vest: 'M4 4H20V13L12 21 4 13Z',
        stock: 'M3 5H11V20H3ZM13 5H21V20H13Z',
        health: 'M12 3V21M3 12H21',
      }[a.id]) +
    '"/></svg>'
  );
}

function drawPool() {
  el('equippedGems').innerHTML = (getMe()?.augments ?? [])
    .map(
      (a) =>
        '<span data-tier="' +
        a.tier +
        '" data-tip="' +
        a.name +
        '｜' +
        a.desc +
        '">' +
        gem(a) +
        '</span>',
    )
    .join('');
  const pool = el('pool'),
    list = HEX_AUGMENTS;
  const owners = (a) => game.match.players.filter((p) => p.augments.some((x) => x.id === a.id));
  const focus =
    list.find((a) => a.id === ui.focusedAug) ||
    getMe()?.augments[0] ||
    list.find((a) => owners(a).length) ||
    list[0];
  pool.innerHTML = ['silver', 'gold', 'prism']
    .map((t) => {
      const group = list.filter((a) => a.tier === t);
      return (
        '<div class="band" data-tier="' +
        t +
        '"><span>' +
        group[0].tierName.slice(0, 2) +
        '</span>' +
        group
          .map((a) => {
            const count = owners(a).length;
            return (
              '<button data-aug="' +
              a.id +
              '" data-tip="' +
              a.tierName +
              ' · ' +
              a.name +
              '｜' +
              a.desc +
              '" aria-label="' +
              a.name +
              '" aria-pressed="' +
              (focus.id === a.id) +
              '">' +
              gem(a) +
              (count ? '<b>' + count + '</b>' : '') +
              '</button>'
            );
          })
          .join('') +
        '</div>'
      );
    })
    .join('');
  pool.onclick = (e) => {
    const btn = e.target.closest('[data-aug]');
    if (btn) {
      ui.focusedAug = btn.dataset.aug;
      hideTip();
      drawPool();
    }
  };
  const group = owners(focus).map((p) => escapeHtml(p.name) + (p.hp <= 0 ? '（淘汰）' : ''));
  el('poolInfo').innerHTML =
    '<strong data-tier="' +
    focus.tier +
    '">' +
    focus.tierName.slice(0, 2) +
    ' · ' +
    focus.name +
    '</strong> ' +
    focus.desc +
    '<div>' +
    (group.length ? '持有者：' + group.join('、') : '暂无持有者') +
    '</div>';
}

let lastOffer, pickingGame, roleConfirmed;
function pickOpeningRole(g, d, me) {
  if (pickingGame !== g.game) {
    pickingGame = g.game;
    roleConfirmed = false;
    rememberRole(d.role ?? me.role);
  }
  const modal = el('hexModal');
  if (!roleConfirmed) {
    modal.classList.add('hidden');
    showSoloSelection(
      me,
      chosenRole(),
      (role) => {
        if (role === chosenRole()) return;
        rememberRole(role);
        // Persist the highlighted job immediately for the existing timeout fallback.
        if (net.cloudSend) triggerRoundDraftIfNeeded();
        sendOffer(d, me, { type: 'REQ_DRAFT_ROLE', role });
      },
      () => {
        roleConfirmed = true;
        triggerRoundDraftIfNeeded();
      },
    );
    return true;
  }
  el('draftRoleName').textContent = roleOf({ role: chosenRole() }).name;
  el('editRole').onclick = () => {
    roleConfirmed = false;
    triggerRoundDraftIfNeeded();
  };
  return false;
}

function triggerRoundDraftIfNeeded() {
  const g = game.match,
    me = getMe(),
    modal = el('hexModal');
  const d = net.cloudSend ? net.cloudDraft : me?.offer;
  if (!g || g.training || g.winnerId || net.isSpectator || !me || me.hp <= 0 || me.auto || !d) {
    modal.classList.add('hidden');
    endSoloSelection();
    lastOffer = null;
    return;
  }
  const pickJob = d.level === 0 && !g.jobsLocked && net.mode === 'bot';
  if (pickJob && pickOpeningRole(g, d, me)) return;
  endSoloSelection();
  el('editRole').hidden = !pickJob;
  const key = [g.game, d.level, d.revision, me.gold, d.choices.map((a) => a.id)].join('/');
  if (!modal.classList.contains('hidden') && lastOffer === key) return;
  lastOffer = key;
  if (modal.classList.contains('hidden')) {
    modal.querySelector('.hex-modal').scrollTop = 0;
    Sound.play('hex');
  }
  el('hexModalTitle').textContent =
    '✨ 海克斯强化 · ' + (d.level ? '第 4 轮进阶海克斯' : '开局海克斯三选一');
  const wallet = document.createElement('strong');
  wallet.textContent = '◈ ' + me.gold + ' 金';
  const tip = document.createElement('span');
  tip.textContent = d.slotUses
    ? '每格独立刷新，首次免费，第二次花 1 金'
    : '房间版本较旧，请直接选择海克斯';
  el('hexModalSub').replaceChildren(wallet, tip);
  renderHexGrid(d, me);
  modal.classList.remove('hidden');
}
function sendOffer(d, me, payload) {
  const msg = {
    ...payload,
    playerId: net.myId,
    game: game.match.game,
    gen: me.generation,
    level: d.level,
    ...(payload.type === 'REQ_AUG' ? { revision: d.revision } : {}),
  };
  if (net.cloudSend || net.mode === 'join') return sendToHost(msg);
  if (game.match.players[game.match.activeIdx] === me && expireTurn()) return;
  if (resolveOffer(me, me.offer, msg, showToast)) {
    broadcastState();
    triggerRoundDraftIfNeeded();
    renderArena();
  }
}
function renderHexGrid(d, me) {
  const grid = el('hexGrid');
  grid.innerHTML = '';
  d.choices.forEach((aug, idx) => {
    const price = refreshCost(d, idx);
    const slotRevision = d.slotUses?.[idx];
    const card = document.createElement('div');
    card.className = 'hex-card';
    card.dataset.tier = aug.tier;
    const tierCls = 'tier-' + aug.tier;
    card.innerHTML = `
        <span class="hex-tier ${tierCls}">${{ silver: '◆', gold: '◆◆', prism: '◆◆◆', chaos: '✦ ✦' }[aug.tier]} ${aug.tierName}</span>
        <div class="hex-icon">${aug.icon}</div>
        <div class="hex-name">${aug.name}</div>
        <div class="hex-desc">${aug.desc}</div>
        <div class="dayTip">${suggest(aug, me)}</div>
        <div class="hex-actions">
          <button class="btn btn-primary" data-pick="${idx}">选择此海克斯</button>
          <button class="btn btn-ghost" data-reroll="${idx}" data-price="${price}"
            ${!d.slotUses ? 'hidden' : ''} ${me.gold < price ? 'disabled' : ''}>
            ${price === 0 ? '免费刷新' : !Number.isFinite(price) ? '刷新次数已用完' : me.gold < price ? '金币不足' : '刷新 · 1 金'}
          </button>
        </div>
      `;
    card.querySelector(`[data-pick="${idx}"]`).addEventListener('click', () => {
      Sound.play('hex');
      sendOffer(d, me, {
        type: 'REQ_AUG',
        aug: { id: aug.id },
        ...(d.level === 0 && !game.match.jobsLocked && net.mode === 'bot' ? { role: chosenRole() } : {}),
      });
    });
    card.querySelector('[data-reroll]').onclick = () =>
      sendOffer(d, me, { type: 'REQ_REROLL', i: idx, slotRevision });
    grid.appendChild(card);
  });
}
export { drawPool, triggerRoundDraftIfNeeded };
