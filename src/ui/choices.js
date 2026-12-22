import { initGiftPicker } from './giftPicker.js';
import { cardThumb } from './art.js';
import { game, net } from '../session.js';
import { enemy, getMe, slot } from '../game/match.js';
import { sendToHost } from '../network/transport.js';
import { caffeinePrice, deskAction } from '../game/hand.js';
import { executeForgeCard } from '../game/actions.js';
import { expireTurn } from '../game/authority.js';
import { executeCardPlay } from '../game/combat.js';
import { el, escapeHtml, showToast } from './dom.js';
import { forgePlan, getEffectiveCost, promotion } from '../game/cards.js';
import { Sound } from '../audio.js';
import { executeEndTurn } from '../game/turns.js';

export function needsComboPrompt(g) {
  return g?.training && g.roundNum === 3 && !g.training.linked && !g.winnerId &&
    g.players[g.activeIdx]?.id === net.myId;
}

function requestDesk(action, uid, targetId, swapCount) {
  const m = {
    type: 'REQ_DESK',
    playerId: net.myId,
    action,
    swapCount,
    uid,
    targetId,
    round: game.match.roundNum,
    game: game.match.game,
    gen: getMe().generation,
  };
  if (net.cloudSend || net.mode === 'join') sendToHost(m);
  else deskAction(m, Date.now(), showToast);
}

function playOwn(uid, healId) {
  if (net.cloudSend || net.mode === 'join')
    sendToHost({
      type: 'REQ_PLAY',
      playerId: net.myId,
      cardUid: uid,
      targetId: game.selectedTargetId,
      healId,
    });
  else if (!getMe()?.auto && !expireTurn())
    executeCardPlay(net.myId, uid, game.selectedTargetId, healId);
}

function closeChoice(keepSwap = false) {
  if (keepSwap === true && el('choiceList').matches('.trialSwap')) return;
  el('choiceModal').classList.add('hidden');
}

function choose(title, hint, options, layout = '') {
  el('choiceTitle').textContent = title;
  el('choiceHint').textContent = hint;
  const list = el('choiceList');
  list.className = layout;
  list.innerHTML = '';
  for (const o of options) {
    const btn = document.createElement('button');
    btn.innerHTML = o.label;
    btn.disabled = !!o.disabled;
    btn.onclick = () => {
      closeChoice();
      o.go();
    };
    list.appendChild(btn);
  }
  el('choiceModal').classList.remove('hidden');
  list.closest('.choiceBox').scrollTop = 0;
}

function chooseAid(card, amount) {
  const me = getMe();
  const targets = game.match.players.filter((p) => p.hp > 0 && !enemy(me, p));
  choose(
    '选择治疗对象 · +' + amount + ' 心态',
    '只转移心态恢复效果，护盾、抽牌和其他增益仍归出牌者。',
    targets.map((p) => ({
      label:
        '<span>' +
        slot(p) +
        ' · ' +
        escapeHtml(p.name) +
        (p.id === net.myId ? '（我）' : '') +
        '</span><b>' +
        p.hp +
        '/' +
        p.maxHp +
        '　+' +
        Math.min(amount, p.maxHp - p.hp) +
        '</b>',
      go: () => playOwn(card.uid, p.id),
    })),
  );
}

function initChoices() {
  el('arenaView').addEventListener('click', (e) => {
    if (e.target.closest('[data-start-turn]') && game.match?.afterTutorial === 'waiting')
      requestDesk('startTurn');
  });
  el('buyCaffeine').onclick = () => {
    const { game: matchId, roundNum } = game.match;
    const me = getMe();
    choose('买咖啡 · ' + caffeinePrice + ' 金', '本回合咖啡因 +1，每回合限一次，上限不变。', [
      {
        label: '确认购买 · ' + me.gold + ' → ' + (me.gold - caffeinePrice) + ' 金',
        go: () => {
          if (game.match?.game !== matchId || game.match.roundNum !== roundNum ||
              el('buyCaffeine').disabled) return;
          requestDesk('buyCaffeine');
        },
      },
    ]);
  };
  el('buyDraw').onclick = () =>
    choose('加抽 · 3 金', '每回合限一次，同名普通牌自动合成。', [
      { label: '确认加抽', go: () => requestDesk('draw') },
    ]);
  initGiftPicker((kind, id) => requestDesk(kind, null, id));
  el('autoPlay').onclick = () => requestDesk('auto');
  el('shuffle').onclick = () =>
    choose('整手重抽 · 2 金', '包括升星牌在内，全部换成同样数量的新普通牌。', [
      { label: '确认洗牌', go: () => requestDesk('shuffle') },
    ]);
  el('swap').onclick = () => {
    const trial = game.match.friendSwap;
    const price = getMe().swapCount ?? 0;
    choose(
      trial ? '弃一补一 · ' + (price ? price + ' 金' : '免费') : '免费弃 1 补 1',
      trial
        ? '点选手牌立即弃补。随机补一张普通牌，每次多花 1 金。'
        : '每回合一次，点选要弃掉的牌，新牌不继承星级。',
      getMe().hand.map((c) => ({
        label:
          cardThumb(c) +
          ' ' +
          (c.star === 2 ? c.upName : c.name) +
          ' · ' +
          getEffectiveCost(getMe(), c) +
          ' 费',
        go: () => requestDesk('swap', c.uid, undefined, price),
      })),
      trial ? 'trialSwap' : '',
    );
  };
  el('cancelChoice').onclick = closeChoice;
  el('btnForgeCard').onclick = () => {
    const me = getMe(),
      plan = forgePlan(me);
    if (!plan || el('btnForgeCard').disabled) return;
    const forge = (uid, promote = false) => {
      Sound.play('hex');
      if (net.cloudSend || net.mode === 'join')
        sendToHost({ type: 'REQ_FORGE', playerId: net.myId, uid, promote });
      else executeForgeCard(net.myId, uid, false, promote);
    };
    const opts = me.hand
      .filter((c) => c.star === 1)
      .map((c) => ({
        label:
          '<span>' +
          cardThumb(c) +
          ' ' +
          c.name +
          ' <small>' +
          getEffectiveCost(me, c) +
          ' 费</small><br><small>★ ' +
          c.upDesc +
          '</small></span><b>升星</b>',
        go: () => forge(c.uid),
      }));
    if (opts.length)
      opts.push({
        label: '<b>🎲 随机升星</b><small>从以上 ' + opts.length + ' 张中随机选择</small>',
        go: () => forge(null),
      });
    const baseCount = opts.length;
    for (const c of me.hand) {
      const next = promotion(c);
      if (!next) continue;
      opts.push({
        label: `<span>${c.star === 2 ? c.upName : c.name} <small>${c.cost} 费</small> → ${cardThumb(next)} ${next.upName} <small>${next.cost} 费</small><br><small>${next.upDesc}</small></span><b>升费升星</b>`,
        go: () => forge(c.uid, true),
      });
    }
    choose(
      plan.cost ? '升星手牌 · 1 ☕' : '免费升星',
      opts.length > baseCount
        ? '升费升星会换成下一档的星级牌，与普通升星共用次数。'
        : '点击一张自己的普通手牌指定升星，或选择随机升星。',
      opts,
    );
  };
  document.getElementById('btnEndTurn').addEventListener('click', () => {
    const g = game.match;
    if (needsComboPrompt(g)) {
      const dialog = el('skipLinkDialog');
      if (dialog.open) return;
      dialog.returnValue = 'continue';
      dialog.onclose = () => {
        dialog.onclose = null;
        if (dialog.returnValue !== 'skip' || game.match !== g || !needsComboPrompt(g)) return;
        g.training.skipped = true;
        executeEndTurn(net.myId);
      };
      dialog.showModal();
      return;
    }
    if (net.cloudSend || net.mode === 'join') {
      sendToHost({ type: 'REQ_END', playerId: net.myId });
    } else {
      executeEndTurn(net.myId);
    }
  });
}
export { chooseAid, closeChoice, initChoices, playOwn };
