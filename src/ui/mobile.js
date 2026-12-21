import { deskPad } from './deskPad.js';
import { effectTags } from './effectTags.js';
import { seatStats } from './seatStats.js';
import { syncGiftPicker } from './giftPicker.js';
import { cup } from './props.js';
import { openingPrompt, playedCard } from './played.js';
import { estimate } from './battle.js';
import { nearArc } from './seating.js';
import { sourceText } from '../i18n/index.js';
import { faceArt, frame, portrait } from './art.js';
import { renderFlow } from './flow.js';
import { linked, statusOf, shiftOf, dayText } from '../data/day.js';
import { game, net, ui } from '../session.js';
import { enemy, getMe, isObservingMode, side } from '../game/match.js';
import { getEffectiveCost } from '../game/cards.js';
import { roleOf } from '../data/roles.js';
import { titleLabel } from '../data/identities.js';
import { bonusReady, themes, workday } from '../data/decks.js';
import { el, escapeHtml as esc } from './dom.js';

import { playOwn } from './choices.js';
import { toggleChat } from './chat.js';

const phone = matchMedia(
  '(max-width:760px), (pointer:coarse) and (max-width:960px) and (max-height:500px)',
);
let selected, attack, aid, turnKey, focusKey;
function reset(uid = null) {
  selected = uid;
  attack = aid = null;
}
const cardTitle = (c) => (c.star === 2 ? c.upName : c.name);
const svg = (path) =>
  '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">' +
  path +
  '</svg>';
const emblems = [
  svg('<path d="M12 2 22 12 12 22 2 12Z"/><circle cx="12" cy="12" r="3"/>'),
  svg('<path d="M12 2 21 6V12Q20 18 12 22Q4 18 3 12V6Z"/><path d="m8 11 3 3 5-5"/>'),
  svg('<path d="m3 3 5 1 13 17m-6-2 5-5M21 3l-5 1-5 6M8 14l-5 7m1-7 5 5"/>'),
];
const monitor = svg(
  '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M12 17v4m-5 0h10M7 8l2 2-2 2m6 0h3"/>',
);
const chatIcon = svg('<path d="M3 4h18v13H10l-6 4v-4H3Z"/><path d="M8 10h.1m4 0h.1m4 0h.1"/>');

// Only the UI describes the required clicks. Resolution remains in combat.js.
function scope(c, friends) {
  const has = (k) => (c.star === 2 ? (c['up' + k[0].toUpperCase() + k.slice(1)] ?? c[k]) : c[k]);
  const allFoes = c.isAoe || has('aoePoison') || has('aoeManaLock');
  const hit =
    (!c.isAoe && ['dmg', 'pierce', 'comboDmg', 'fullHpDmg'].some(has)) ||
    [
      'shieldBash',
      'poison',
      'manaLock',
      'steal',
      'stealShield',
      'swapShield',
      'shatterShield',
      'transferPoison',
      'discardOpp',
      'detonatePoison',
    ].some(has) ||
    c.options?.some((k) => k === 'zap' || k === 'curse');
  return {
    hit,
    heal: has('heal') && friends.length > 1,
    allFoes,
    allies:
      has('groupHeal') ||
      c.id === 'day_sync' ||
      (c.id === 'fun_1' && getMe()?.shared) ||
      (c.id === 'day_peer' && getMe()?.shield >= 3),
    random: c.options || has('chaos'),
  };
}

function current() {
  const g = game.match,
    me = getMe(),
    watching = isObservingMode(),
    actor = g.players[g.activeIdx];
  const live = g.players.filter((p) => p.hp > 0);
  const pov = watching ? live.find((p) => p.id === game.selectedTargetId) || live[0] : me;
  // A guest can receive the confirmed pick before the previous modal is hidden.
  // Read the same pending offer as the draft UI, independent of render order.
  const pendingOffer = net.cloudSend ? net.cloudDraft : me?.offer;
  const turn = !g.openingPending && !watching && !g.winnerId && !pendingOffer && actor === me && !me.auto;
  const playable = (c) => turn && me.mana >= getEffectiveCost(me, c);
  const hand = pov?.hand || [],
    c = hand.find((c) => c.uid === selected);
  const friends = live.filter((p) => !enemy(me, p)),
    foes = live.filter((p) => enemy(me, p));
  const plan = c && playable(c) ? scope(c, friends) : {};
  const victim = plan.hit && foes.find((p) => p.id === attack);
  const recipient = plan.heal && friends.find((p) => p.id === aid);
  const need = plan.hit && !victim ? 'foe' : plan.heal && !recipient ? 'friend' : '';
  const legal = (p) =>
    !!(
      p.hp > 0 &&
      !watching &&
      (need === 'friend'
        ? friends.includes(p)
        : need === 'foe'
          ? foes.includes(p)
          : (plan.hit && foes.includes(p)) || (plan.heal && friends.includes(p)))
    );
  const marked = (p) =>
    p.hp > 0 &&
    (p === victim ||
      p === recipient ||
      (plan.allFoes && foes.includes(p)) ||
      (plan.allies && friends.includes(p)));
  return {
    g,
    me,
    watching,
    actor,
    pov,
    turn,
    hand,
    c,
    playable,
    plan,
    need,
    legal,
    marked,
    victim,
    recipient,
  };
}

function desk(p, s) {
  const idx = s.g.players.indexOf(p),
    alive = p.hp > 0,
    active = s.actor === p && !s.g.winnerId;
  const mine = p === s.me,
    marked = s.marked(p),
    legal = s.legal(p);
  const focused =
    !s.watching &&
    alive &&
    !mine &&
    (s.victim ? p === s.victim : !s.c && game.selectedTargetId === p.id && enemy(s.me, p));
  const badge = !alive
    ? '已淘汰'
    : marked
      ? legal
        ? '✓ 已选'
        : '范围内'
      : legal
        ? '◎ 可选'
        : active
          ? mine
            ? ''
            : '行动中'
          : s.watching && p === s.pov
            ? '观战中'
            : p.auto
              ? 'AI 托管'
              : mine
                ? '我'
                : p.boss
                  ? 'BOSS'
                  : '';
  const status = [
    ...statusOf(p),
    p.rage ? '增伤 30% · 减伤 20%' : '',
    p.poisonStacks ? '加班 ' + p.poisonStacks : '',
    p.nextManaLoss ? '蓝屏 ' + p.nextManaLoss : '',
    p.trapDmg ? '陷阱' : '',
  ].filter(Boolean);
  return `<button ${p.boss ? 'data-chief' : ''} data-desk="${idx}" class="moDesk ${focused ? 'inScope' : ''} ${mine && !s.watching ? 'myStation' : ''} ${p.rage ? 'rage' : ''} ${active ? 'onTurn' : ''} ${marked ? 'marked' : ''} ${legal ? 'legal' : ''} ${alive ? '' : 'out'}" ${legal || (s.watching && alive) ? '' : 'disabled'}>
 <span class="moName">${p.boss ? '♛ BOSS · ' : ''}${mine && !s.watching ? '<b class="myTag">我</b> ' : ''}${esc(p.name)}</span>
 <span class="moScene"><span class="moAvatar">${portrait(p)}</span><i></i><b>${badge}</b></span>
 <span class="moId">${p.rage ? '🔥 狂暴 · ' : p.boss ? '♛ ' : ''}${titleLabel(p.title) || roleOf(p).name}</span>
 <span class="moStats seatStats">${seatStats(p)}</span>
 <span class="moBar"><i style="width:${(100 * p.hp) / p.maxHp}%"></i></span>
 ${status.length ? '<small class="moStatus">' + status.join(' · ') + '</small>' : ''}</button>`;
}
function team(list, s, t) {
  const mine = s.me?.team === t && !s.watching;
  if (t && s.me?.team === t && list.length === 5) list = nearArc(list, s.me);
  return `<section class="moTeam team-${t}"><div class="moTeamTitle">${emblems[t]}${t ? side(t) : '自由乱斗'}${mine && t ? ' · 我方' : ''}<i></i><small>${list.filter((p) => p.hp > 0).length} / ${list.length}</small></div>
 <div class="moDesks" style="--count:${Math.min(3, list.length)}">${list.map((p) => desk(p, s)).join('')}</div></section>`;
}
function drawFloor(s) {
  const { g, me, actor, turn, watching } = s;
  el('moRound').textContent = '第 ' + g.roundNum + ' 轮';
  el('moActor').textContent = g.winnerId ? '对局结束' : turn ? '你的回合' : actor.name + ' 行动中';
  el('moTurn').classList.toggle('myMove', turn);
  el('moMode').textContent = watching
    ? '观战模式'
    : me.auto
      ? 'AI 托管'
      : shiftOf(me)?.title || workday.name;
  const own = g.players.some((p) => p.boss) ? 1 : me?.team || 1;
  const choosing = s.c && s.playable(s.c);
  const focus = choosing
    ? esc(cardTitle(s.c)) + ' → ' + esc(describe(s))
    : watching
      ? '点选工位查看手牌'
      : actor === me
        ? '轮到你行动'
        : esc(actor.name) + ' 行动中';
  const banner = openingPrompt(g, turn) || (
    !choosing && g.lastCard
      ? playedCard(g, true)
      : '<div class="moLast"><span>' + focus + '</span></div>');
  const field = el('moFloor');
  field.classList.toggle('picking', !!s.need);
  field.innerHTML = game.size
    ? [3 - own, own]
        .map((t) =>
          team(
            g.players.filter((p) => p.team === t),
            s,
            t,
          ),
        )
        .join(banner)
    : team(g.players, s, 0) + banner;
  field.classList.toggle('busy', g.players.length > 6 || game.size === 6 || !game.size);
  const nextFocus = [turnKey, selected, s.need].join('/');
  if (focusKey !== nextFocus) {
    focusKey = nextFocus;
    const target = field.querySelector(s.need ? '.legal' : s.c ? '.marked' : '.onTurn');
    if (target) target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

function button(id) {
  const node = el(id);
  if (!node || node.hidden || node.classList.contains('hidden')) return '';
  return (
    '<button data-action="' +
    id +
    '" ' +
    (node.disabled ? 'disabled' : '') +
    '>' +
    esc(id === 'props' && !node.disabled ? '互动' : sourceText(node)) +
    '</button>'
  );
}
function describe(s) {
  const { watching, turn, c, hand, playable, plan, need, victim, recipient } = s;
  if (watching) return '观战 · ' + (s.pov?.name ?? '对局结束');
  if (!turn && s.me.auto && el('autoPlay').disabled) return '超时托管中';
  if (!turn) return s.me.auto ? '托管中 · 更多可收回' : '等待行动';
  if (!c) return hand.some(playable) ? '请选择手牌' : '暂无可出的手牌';
  if (!playable(c)) return '咖啡因不足';
  if (need)
    return (
      (need === 'foe' ? '请选择对手' : '请选择治疗对象') +
      ' · ' +
      s.g.players.filter(s.legal).length +
      ' 可选'
    );
  if (victim || recipient)
    return (
      '目标 · ' +
      [victim, recipient]
        .filter(Boolean)
        .map((p) => p.name)
        .join(' / ')
    );
  return plan.allFoes && plan.allies
    ? '双方全体'
    : plan.allFoes
      ? '敌方全体'
      : plan.allies
        ? '我方全体'
        : plan.random
          ? '随机效果'
          : '自己';
}
function drawHand(s) {
  const { pov, hand, c, watching, turn, playable } = s;
  const row = el('moCards'),
    offset = row.scrollLeft;
  el('moWallet').innerHTML = pov
    ? `<b>◈ ${pov.gold} 金</b><b class="sanity">♥ ${pov.hp}</b><b class="armor">◇ ${pov.shield}</b><b class="energy">☕ ${pov.mana}/${pov.maxMana}</b><span>${roleOf(pov).skill}</span>${pov.augments.map((a) => '<span>' + esc(a.name) + '</span>').join('')}`
    : '';
  el('moActions').innerHTML = watching
    ? '点击工位切换视角'
    : ['props', 'shuffle', 'swap', 'btnForgeCard'].map(button).join('');
  row.innerHTML =
    hand
      .map((x, i) => {
        const can = playable(x),
          star = x.star === 2;
        const kind =
          x.heal || x.groupHeal
            ? 'heal'
            : x.isAoe || x.dmg || x.pierce
              ? 'hit'
              : x.shield
                ? 'guard'
                : 'other';
        return `<button data-frame="${frame(x)}" data-hand="${i}" aria-pressed="${x === c}" data-fee="${getEffectiveCost(pov,x)}" class="moCard ${kind} ${can ? 'playable' : ''} ${star ? 'star' : ''}">
    <b>${getEffectiveCost(pov, x)}</b><em>${can ? '可出' : star ? '★' : ''}</em><i>${faceArt(x)}</i><strong>${bonusReady(pov, x) || linked(pov, x) ? '✦ ' : ''}${esc(cardTitle(x))}</strong></button>`;
      })
      .join('') || (pov?.handCount != null ? '<span>手牌仅本人可见</span>' : '<span>暂无手牌</span>');
  row.scrollLeft = offset;
  const count = hand.filter(playable).length;
  const prediction =
    c && playable(c) && s.need !== 'foe'
      ? estimate(s.g, s.me, c, s.victim || s.g.players.find((p) => p.id === game.selectedTargetId))
      : '';
  el('moDetails').classList.toggle('predicted', !!prediction);
  el('moDetails').innerHTML = c
    ? '<span class="ruleText">' +
      effectTags(dayText(pov, c)) +
      '</span>' +
      (prediction ? ' ｜ ' + esc(prediction) : '') +
      (c.bonus ? ' ' + esc(themes[c.deck ?? game.deck].tip) : '') +
      ' · <span class="ruleName">' +
      esc(cardTitle(c)) +
      '</span>'
    : '手牌 ' +
      (pov?.handCount ?? hand.length) +
      (s.pov?.boss ? '/9' : '') +
      ' 张' +
      (turn ? '　·　可出 ' + count + ' 张' : '') +
      (row.scrollWidth > row.clientWidth + 7 ? '　·　左右滑动查看' : '');
  el('moDetails').scrollTop = 0;
  el('moHint').textContent = describe(s);
  el('moPlay').hidden = el('moEnd').hidden = watching;
  el('moPlay').disabled = s.g.afterTutorial === 'waiting' || !c || !playable(c) || !!s.need;
  el('moEnd').textContent = '交接工作';
  el('moEnd').disabled = !turn || s.g.afterTutorial === 'waiting';
}
function drawMenu(s) {
  const ids = [
    'returnSeat',
    'retryRoom',
    'buyDraw',
    'autoPlay',
    'records',
    'btnOpenCodex',
    'watchInvite',
    'concede',
    s.watching ? 'btnSpecLeave' : 'quit',
  ];
  const language = el('language').closest('.languagePicker').cloneNode(true);
  language.querySelector('select').id = 'moLanguage';
  el('moMenu').innerHTML = ids.map(button).join('');
  el('moMenu').append(language);
}

export function syncMobile() {
  if (!phone.matches || !game.match) return;
  let s = current();
  const key = [s.g.game, s.g.roundNum, s.g.activeIdx, s.pov?.id, s.turn].join('/');
  if (key !== turnKey || (!s.c && selected != null)) {
    reset();
    if (turnKey !== key) {
      el('moCards').scrollLeft = 0;
      if (!turnKey?.startsWith(s.g.game + '/')) el('moMenu').hidden = true;
    }
    turnKey = key;
    s = current();
  }
  drawHand(s);
  drawFloor(s);
  syncGiftPicker();
  renderFlow(el('mobileFlow'), s);
  if (s.turn && !s.c && el('moCards').scrollLeft === 0) {
    const first = el('moCards').querySelector('.playable');
    if (first && first.getBoundingClientRect().right > el('moCards').getBoundingClientRect().right)
      first.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  if (!el('moMenu').hidden) drawMenu(s);
}
function interact(e) {
  const btn = e.target.closest('button');
  if (!btn || btn.disabled || !game.match || btn.closest('#chatDock')) return;
  if (btn.matches('[data-start-turn]') || btn.closest('#mobileFlow') || btn.classList.contains('playedCard')) return;
  const s = current(),
    menu = el('moMenu');
  if (btn.id === 'mobileChat') {
    menu.hidden = true;
    toggleChat(!ui.chatOpen);
    return;
  }
  if (ui.chatOpen) toggleChat(false);
  if (btn.id === 'moMore') {
    menu.hidden = !menu.hidden;
    if (!menu.hidden) drawMenu(s);
    return;
  }
  menu.hidden = true;
  if (btn.dataset.action) {
    el(btn.dataset.action).click();
    return;
  }
  if (btn.id === 'moEnd' && s.turn) {
    reset();
    el('btnEndTurn').click();
    return;
  }
  if (btn.dataset.hand != null) {
    const card = s.hand[+btn.dataset.hand];
    reset(s.c === card ? null : card.uid);
  } else if (btn.dataset.desk != null) {
    const p = s.g.players[+btn.dataset.desk];
    if (s.watching) {
      reset();
      el('arenaView')
        .querySelector('.opp-seat[data-pos="' + btn.dataset.desk + '"]')
        .click();
      return;
    } else if (s.legal(p)) {
      if (enemy(s.me, p)) attack = p.id;
      else aid = p.id;
    }
  } else if (btn.id === 'moPlay' && s.c && s.playable(s.c) && !s.need) {
    if (s.victim) game.selectedTargetId = s.victim.id;
    reset();
    const previousFx = s.g.fx;
    playOwn(s.c.uid, s.recipient?.id ?? s.me.id);
    // Local play renders synchronously. A second repaint would remove the new hit animation.
    if (s.g.fx !== previousFx) return;
  }
  syncMobile();
  if (btn.dataset.hand != null && selected != null)
    el('moCards').children[+btn.dataset.hand]?.scrollIntoView({
      block: 'nearest',
      inline: 'nearest',
    });
}
export function initMobile() {
  document.addEventListener('language-updated', () => {
    if (!el('moMenu').hidden) el('moMenu').hidden = true;
    if (game.match && phone.matches) syncMobile();
  });
  const arena = el('arenaView');
  arena.insertAdjacentHTML(
    'beforeend',
    `<div id="openOffice">
 <div class="moTop"><strong>${monitor}<span id="moSceneTitle">开放工位</span></strong><select class="battleSpeed" id="moPace" aria-label="战斗倍速"></select><button data-action="effects">状态</button><button id="mobileChat" aria-controls="chatDock">${chatIcon}公屏<b></b></button><button data-action="btnMute" id="moSound" aria-label="影音设置">⚙</button><button id="moMore">更多</button></div>
 <div class="flowHead"><div id="moTurn"><small id="moRound"></small><b id="moActor" aria-live="polite"></b><span id="moMode"></span></div><div id="mobileFlow" hidden></div></div>
 <div id="moSpace"><div aria-hidden="true" class="conference"><div class="felt"><div class="inlay"></div></div>${deskPad}${cup}</div><div id="moFloor"></div><div id="moMenu" hidden></div></div>
 <div id="moDock"><div class="moTools"><span id="moWallet"></span><div id="moActions"></div></div>
 <div id="moCards"></div><div id="moDetails"></div><div class="moCommands"><strong id="moHint" aria-live="polite"></strong><button id="moPlay">出牌</button><button id="moEnd">交接工作</button></div></div>
 </div>`,
  );
  el('openOffice').addEventListener('click', interact);
  const layout = () => {
    reset();
    focusKey = null;
    el('moMenu').hidden = true;
    arena.toggleAttribute('data-phone', phone.matches);
    if (phone.matches) el('moSpace').append(el('chatDock'));
    else arena.insertBefore(el('chatDock'), el('spectatorBar'));
    if (game.match) {
      toggleChat(false);
      syncMobile();
    }
  };
  phone.addEventListener('change', layout);
  layout();
}
