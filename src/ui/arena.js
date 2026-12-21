import { effectTags } from './effectTags.js';
import { initReview } from './played.js';
import { estimate, initBattleControls, renderBattleControls } from './battle.js';
import { cardThumb, faceArt, frame, portrait } from './art.js';
import { renderEffects } from './effects.js';
import { bossRules, sweepDamage } from '../game/chief.js';
import { initSpeed, renderSpeed } from './speed.js';
import { initMobile, syncMobile } from './mobile.js';
import { renderFlow } from './flow.js';
import { initStatus, renderStatus } from './status.js';
import { linked, statusOf, dayText } from '../data/day.js';
import { collectTitles } from './identity.js';
import { showDeck } from './lobby.js';
import { roleOf } from '../data/roles.js';
import { game, net, ui } from '../session.js';
import { hideTip } from './tooltips.js';
import {
  enemy,
  ensureValidTarget,
  getMe,
  isObservingMode,
  label,
  raid,
  side,
  slot,
} from '../game/match.js';
import { el, escapeHtml } from './dom.js';
import { chooseAid, closeChoice, playOwn } from './choices.js';
import { toggleChat, updateAudience } from './chat.js';
import { drawPool, triggerRoundDraftIfNeeded } from './augments.js';
import { playChanges } from './sound.js';
import { managedMine } from '../network/identity.js';
import { forgePlan, getEffectiveCost, promotion } from '../game/cards.js';
import { bonusReady, themes, deckId } from '../data/decks.js';
import { drawField } from './board.js';
import { now, seen } from '../network/transport.js';
import { restoreLog, archive } from './history.js';

const roleTag = (p) =>
  '<span class="aug-badge" data-tip="' +
  roleOf(p).skill +
  '｜' +
  roleOf(p).desc +
  '">' +
  roleOf(p).icon +
  ' ' +
  roleOf(p).name +
  '</span>';

function renderStatusBadges(p) {
  let html = '';
  if (p.trapDmg > 0) html += `<span class="buff-badge">🙈 反击陷阱(${p.trapDmg})</span>`;
  if (p.poisonStacks > 0) html += `<span class="debuff-badge">🌙 加班x${p.poisonStacks}</span>`;
  if (p.nextManaLoss > 0) html += `<span class="debuff-badge">🧊 蓝屏-${p.nextManaLoss}费</span>`;
  for (const text of statusOf(p)) html += '<span class="buff-badge">' + text + '</span>';
  return html;
}

function buildCardElement(card, canPlay, effCost) {
  const isStar = card.star === 2;
  const tagCls = card.isAoe ? 'aoe' : card.cat === 'TRICK' ? 'trick' : card.cat === 'CTRL' ? 'ctrl' : '';
  const div = document.createElement('div');
  div.className =
    'card-item' +
    (isStar ? ' upgraded' : '') +
    (tagCls === 'trick' ? ' chaotic' : '') +
    (canPlay ? '' : ' disabled');
  div.dataset.fee = effCost;
  div.dataset.frame = frame(card);
  if (card.rarity) div.dataset.rare = card.rarity;
  div.dataset.tip =
    (isStar ? card.upName : card.name) +
    '｜' +
    (isStar ? card.upDesc : card.desc + '　★ ' + card.upDesc);
  if (card.heal || card.upHeal || card.groupHeal) div.classList.add('healing');
  div.innerHTML = `
      <div class="card-top">
        <span class="cost-orb">${effCost}</span>${effCost < card.cost ? '<s class="was">' + card.cost + '</s>' : ''}
        <span class="card-tag ${tagCls}">${card.type}</span>
      </div>
      <div class="card-art">${faceArt(card)}</div>
      <div class="card-desc">${effectTags(isStar ? card.upDesc : card.desc)}</div>
      <div class="card-name ${isStar ? 'gold-txt' : ''}">${isStar ? card.upName.replace(/★/g, '') : card.name}</div>
    `;
  return div;
}

function renderArena(restoreAudio = false) {
  if (!game.match) return;
  renderSpeed();
  if (game.match.winnerId) {
    el('cardReview').close();
    el('reel').close();
  }
  renderBattleControls();
  hideTip();
  const me = getMe();
  collectTitles(me);
  const observing = isObservingMode();
  el('waitAug').hidden = !game.match.openingPending || observing || !!(net.cloudSend ? net.cloudDraft : me?.offer) || !!game.match.winnerId;
  const isMyTurn =
    !game.match.openingPending &&
    !me?.auto &&
    !observing &&
    game.match.players[game.match.activeIdx]?.id === net.myId &&
    !game.match.winnerId;
  playChanges(game.match, net.isSpectator ? null : me, isMyTurn, restoreAudio === true);
  let hasPlayable = false;
  const targetObj = ensureValidTarget(managedMine());
  const live = game.match.players.filter((p) => p.hp > 0);
  el('score').innerHTML =
    '<strong>' +
    label() +
    '</strong><span>第 ' +
    game.match.roundNum +
    ' 轮</span>' +
    (game.size
      ? [1, 2]
          .map(
            (t) =>
              '<b class="team' +
              t +
              '">' +
              side(t) +
              (me?.team === t ? ' · 我方' : '') +
              '　' +
              live.filter((p) => p.team === t).length +
              ' / ' +
              (raid() ? (t === 1 ? 5 : 1) : game.size) +
              '</b>',
          )
          .join('')
      : '<b>存活 ' + live.length + ' / ' + game.match.players.length + '</b>');
  if (!isMyTurn) closeChoice(!observing && !game.match.winnerId);
  if (observing || me?.auto) el('hexModal').classList.add('hidden');
  updateAudience();
  drawPool();
  el('leftTitle').textContent = game.size
    ? side(1) + (me?.team === 1 ? ' · 我方' : '')
    : '自由乱斗 · 左席';
  el('rightTitle').textContent = game.size
    ? side(2) + (me?.team === 2 ? ' · 我方' : '')
    : '自由乱斗 · 右席';
  const offsets = ['leftSeats', 'rightSeats'].map((id) => el(id).scrollTop);
  el('leftSeats').innerHTML = el('rightSeats').innerHTML = '';
  game.match.players.forEach((p, idx) => {
    const self = p.id === net.myId && !net.isSpectator;
    const isTarget = targetObj && targetObj.id === p.id && p.hp > 0;
    const isActive = game.match.activeIdx === idx && p.hp > 0;
    const seat = document.createElement('div');
    seat.dataset.pos = idx;
    seat.className =
      'opp-seat' +
      (p.hp <= 0 ? ' dead' : '') +
      (isTarget ? ' targeted' : '') +
      (isActive ? ' active-turn' : '');
    const ally = !observing && !enemy(me, p);
    seat.classList.add('team' + p.team);
    if (ally) seat.classList.add('ally');
    if (p.boss) seat.classList.add('chief');
    if (self) seat.classList.add('mine');
    if (p.hp / p.maxHp < 0.3) seat.classList.add('critical');
    const augHtml =
      roleTag(p) +
      p.augments
        .map(
          (a) =>
            `<span class="aug-badge" data-tier="${a.tier}" tabindex="0" data-tip="${a.tierName} · ${a.name}｜${a.desc}">${a.icon}${a.name}</span>`,
        )
        .join('');
    const stHtml = renderStatusBadges(p);
    const badgeLabel = observing ? '观战中' : '目标';
    seat.innerHTML = `
        <div class="badgePortrait">${portrait(p)}</div>
        <div class="seat-top">
          <div class="seat-name"><span class="seatNo">${slot(p)
            .replace(/^(蓝队|红队) /, '')
            .replace(
              ' 号位',
              '号位',
            )}</span>${self ? '<b class="myTag">我</b>' : ''}${escapeHtml(p.name)}${p.managed || p.auto ? ' · AI 托管' : ''}</div>
          <div>
            ${isTarget ? `<span class="target-tag">${badgeLabel}</span>` : ''}
            ${isActive ? '<span class="turn-tag">行动中</span>' : ''}
            ${p.hp <= 0 ? '<span class="card-tag">已淘汰</span>' : ''}
          </div>
        </div>
        <div class="vital"><strong>♥ ${p.hp}<small> / ${p.maxHp}</small></strong><div class="meter"><i style="width:${(100 * p.hp) / p.maxHp}%"></i></div></div><div class="seat-stats">

          <span class="mini-pill" style="color:var(--blue)">盾 ${p.shield}</span>
          <span class="mini-pill" style="color:var(--purple)">☕ ${p.mana}/${p.maxMana}</span>
          <span class="mini-pill handPill">手牌 ${p.handCount ?? p.hand.length}</span>
        </div>
        ${stHtml ? `<div class="status-strip">${stHtml}</div>` : ''}
        <div class="augments-strip">${augHtml}</div>
      `;
    if (p.boss) {
      const enraged = p.rage;
      seat.classList.toggle('rage', !!enraged);
      seat.innerHTML =
        '<div class="bossArt"><span>♛</span><strong>' +
        (enraged ? '狂暴 · 终审总监' : '终审总监') +
        '</strong></div>' +
        seat.innerHTML +
        '<div class="bossRules"><b>全员述职</b>　交接时对所有敌人造成 ' +
        sweepDamage(game.coop, p, game.match.roundNum) +
        ` 点伤害<br><b>总监特权</b>　免疫蓝屏与强制弃牌，每回合抽 3 张、+${bossRules(game.coop).budget} 盾<br><b>${enraged ? '已狂暴' : '心态减半狂暴'}</b>　永久增伤 30% · 减伤 20%</div>`;
    }
    if (p.hp > 0 && !ally) {
      seat.addEventListener('click', () => {
        game.selectedTargetId = p.id;
        renderArena();
      });
    }
    el((game.size ? p.team === 1 : idx % 2 === 0) ? 'leftSeats' : 'rightSeats').appendChild(seat);
  });

  ['leftSeats', 'rightSeats'].forEach((id, i) => (el(id).scrollTop = offsets[i]));
  const waiting = managedMine();
  el('returnSeat').classList.toggle('hidden', !waiting);
  el('retryRoom').classList.toggle('hidden', !net.recovery || net.mode !== 'join');
  if (waiting) el('returnSeat').textContent = slot(waiting) + ' · 接回操作';
  // Show/Hide Spectator Inspector vs Player Hand
  document.getElementById('spectatorBar').classList.toggle('hidden', !observing);
  document.getElementById('meBar').classList.toggle('hidden', net.isSpectator);
  document.getElementById('selfHandArea').classList.toggle('hidden', observing);

  if (observing) {
    const specHandRow = document.getElementById('specHandRow');
    specHandRow.innerHTML = '';
    if (targetObj) {
      document.getElementById('specTargetTitle').textContent =
        `正在观战【${targetObj.name}】的手牌 (${targetObj.handCount ?? targetObj.hand.length}张)`;
      if (net.cloudSend) specHandRow.textContent = '手牌仅本人可见';
      targetObj.hand.forEach((c) => {
        const el = buildCardElement(c, true, getEffectiveCost(targetObj, c));
        el.style.cursor = 'default';
        specHandRow.appendChild(el);
      });
    } else {
      document.getElementById('specTargetTitle').textContent = '对局已结束';
    }
  }

  if (me && !net.isSpectator) {
    document.getElementById('meName').textContent = `${slot(me)} · ${me.name}（我）`;
    document.getElementById('meHp').textContent = me.hp;
    document.getElementById('meShield').textContent = me.shield;
    document.getElementById('meMana').textContent = `${me.mana}/${me.maxMana}`;
    document.getElementById('meStatusStrip').innerHTML = renderStatusBadges(me);
    document.getElementById('meAugmentsStrip').innerHTML =
      `<span class="aug-badge myTalent" tabindex="0" data-tip="${roleOf(me).name} · ${roleOf(me).skill}｜${roleOf(me).desc}">${roleOf(me).icon} ${roleOf(me).skill}</span>` +
      me.augments
        .map(
          (a) =>
            `<span class="aug-badge" data-tier="${a.tier}" tabindex="0" data-tip="${a.tierName} · ${a.name}｜${a.desc}">${a.icon} ${a.name}</span>`,
        )
        .join('');

    document.getElementById('meBar').classList.toggle('active-turn', isMyTurn);
    const waitingForStart = game.match.afterTutorial === 'waiting';
    document.getElementById('btnEndTurn').disabled = !isMyTurn || waitingForStart;

    const plan = forgePlan(me),
      forgeBtn = el('btnForgeCard');
    forgeBtn.textContent = !plan ? '本回合已升星' : plan.cost ? '升星 · 1 ☕' : '★ 免费升星';
    forgeBtn.disabled =
      !isMyTurn || waitingForStart || !plan || me.mana < plan.cost || !me.hand.some((c) => c.star === 1 || promotion(c));

    const handRow = document.getElementById('handRow');
    handRow.innerHTML = '';
    me.hand.forEach((card) => {
      const effCost = getEffectiveCost(me, card);
      const canPlay = isMyTurn && me.mana >= effCost;
      hasPlayable ||= canPlay;
      const div = buildCardElement(card, canPlay, effCost);
      if (linked(me, card)) {
        div.classList.add('ready');
        div.dataset.tip = (card.star === 2 ? card.upName : card.name) + '｜' + dayText(me, card);
        div.querySelector('.card-desc').innerHTML = effectTags(dayText(me, card));
        div.querySelector('.card-tag').prepend('联动 ');
      }
      if (card.bonus) {
        div.dataset.tip += ' ' + themes[card.deck ?? game.deck].tip;
        if (bonusReady(me, card)) {
          div.classList.add('ready');
          div.querySelector('.card-tag').prepend('✦ ');
        }
      }
      div.addEventListener('click', () => {
        if (!canPlay || waitingForStart) return;
        const heal = card.star === 2 ? (card.upHeal ?? card.heal) : card.heal;
        if (heal && game.match.players.some((p) => p.hp > 0 && p.id !== net.myId && !enemy(me, p)))
          chooseAid(card, heal);
        else playOwn(card.uid, net.myId);
      });
      div.tabIndex = 0;
      div.setAttribute('role', 'button');
      div.setAttribute('aria-disabled', String(!canPlay || waitingForStart));
      if (canPlay) div.dataset.estimate = estimate(game.match, me, card, targetObj);
      div.onkeydown = (e) => {
        if (!e.repeat && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          div.click();
        }
      };
      handRow.appendChild(div);
    });
  }

  drawField(me, isMyTurn, observing, targetObj);
  const activeP = game.match.players[game.match.activeIdx];
  const banner = document.getElementById('turnBanner');
  banner.classList.remove('enemy', 'spec');
  if (net.isSpectator) {
    banner.textContent = `👁️ 观战模式 · 第 ${game.match.roundNum} 轮【${activeP ? activeP.name : ''}】出牌中`;
    banner.classList.add('spec');
  } else if (me && me.hp <= 0) {
    banner.textContent = '💀 你已心态崩盘 · 已切换上帝视角观战';
    banner.classList.add('spec');
  } else if (isMyTurn) {
    banner.textContent = `⚡ 你的回合 · 当前锁定【${targetObj ? targetObj.name : '无'}】`;
  } else {
    banner.textContent = `⏳ 等待【${activeP ? activeP.name : ''}】出牌...`;
    banner.classList.add('enemy');
  }

  const stage = document.getElementById('lastPlayedWrap');
  const c = game.match.lastCard;
  stage.textContent = c
    ? '上次出牌  ·  ' +
      game.match.lastActor +
      '　' +
      (c.star === 2 ? c.upName : c.name) +
      '　' +
      (c.paid ?? c.cost) +
      ' 费 → ' +
      (game.match.fx?.route || '')
    : observing
      ? net.cloudSend
        ? '点击存活玩家查看状态 · 手牌仅本人可见'
        : '点击任意存活玩家查看手牌'
      : '点击对手切换集火目标';
  if (game.match.fx?.sweep)
    stage.textContent = `♛ ${game.match.lastActor} · ${c.name} → 全体打工人 · 群伤 ${game.match.fx.amount}`;
  stage.classList.toggle('sweep', !!game.match.fx?.sweep);
  if (c?.combo) stage.textContent = '连招成功 · ' + c.combo + ' ｜ ' + stage.textContent;
  if (c?.gymLink) stage.textContent += ' · 额外 +3 护盾';
  if (c && !game.match.fx?.sweep)
    stage.insertAdjacentHTML('afterbegin', cardThumb(c));
  stage.classList.toggle('linkedGym', !!c?.combo || !!c?.gymLink);
  renderFlow(el('deskFlow'), {
    g: game.match,
    me,
    watching: observing,
    targetObj,
    turn: isMyTurn,
    hasPlayable,
  });
  renderStatus();
  syncMobile();
  renderEffects(game.match, observing ? null : me, restoreAudio === true);
}

function enterArenaView(restoring = false) {
  game.deck = deckId;
  showDeck();
  const team = getMe()?.team || 1;
  showTeam(team === 2 ? 'rightTitle' : 'leftTitle');
  document.querySelector('.perks').open = false;
  (game.match.training ? el('guideSlot') : document.querySelector('#arenaView .tools')).append(
    el('deskFlow'),
  );
  el('watchInvite').classList.toggle('hidden', !!game.match.training);
  el('watchInvite').textContent = '房号 ' + net.currentRoomCode + ' · 邀观战';
  net.lastHost = now();
  seen.clear();
  net.lobbyMembers.forEach((m) => seen.set(m.id, net.lastHost));
  document.getElementById('lobbyView').classList.add('hidden');
  document.getElementById('endModal').classList.add('hidden');
  document.getElementById('arenaView').classList.remove('hidden');
  ui.restoring = archive.some((g) => g.id === game.match.game);
  ui.focusedAug = '';
  toggleChat(false);
  restoreLog(game.match.reports || []);
  ui.restoring = false;
  game.selectedTargetId = null;
  el('hexModal').classList.add('hidden');
  renderArena(restoring);
  triggerRoundDraftIfNeeded();
}

function showTeam(id) {
  for (const tab of document.querySelectorAll('.teamTabs button')) {
    const selected = tab.id === id;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    el(tab.getAttribute('aria-controls')).hidden = !selected;
  }
}

function initArena() {
  initMobile();
  initReview();
  initBattleControls();
  initSpeed();
  initStatus();
  const tabs = [...document.querySelectorAll('.teamTabs button')];
  for (const tab of tabs) {
    tab.onclick = () => showTeam(tab.id);
    tab.onkeydown = (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const target =
        e.key === 'Home' ? tabs[0] : e.key === 'End' ? tabs[1] : tabs.find((t) => t !== tab);
      target.focus();
      showTeam(target.id);
    };
  }
}
export { enterArenaView, initArena, renderArena };
