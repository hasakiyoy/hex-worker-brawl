import { game, net } from '../session.js';
import { enemy, getMe, slot } from '../game/match.js';
import { sendToHost } from '../network/transport.js';
import { deskAction } from '../game/hand.js';
import { executeForgeCard } from '../game/actions.js';
import { executeCardPlay } from '../game/combat.js';
import { el, escapeHtml } from './dom.js';
import { forgePlan, getEffectiveCost } from '../game/cards.js';
import { Sound } from '../audio.js';
import { executeEndTurn } from '../game/turns.js';

function requestDesk(action, uid) {
  const m = {
    type: 'REQ_DESK',
    playerId: net.myId,
    action,
    uid,
    round: game.match.roundNum,
    game: game.match.game,
    gen: getMe().generation,
  };
  if (net.mode === 'join') sendToHost(m);
  else deskAction(m);
}

function playOwn(uid, healId) {
  if (net.mode === 'join')
    sendToHost({
      type: 'REQ_PLAY',
      playerId: net.myId,
      cardUid: uid,
      targetId: game.selectedTargetId,
      healId,
    });
  else executeCardPlay(net.myId, uid, game.selectedTargetId, healId);
}

function closeChoice() {
  el('choiceModal').classList.add('hidden');
}

function choose(title, hint, options) {
  el('choiceTitle').textContent = title;
  el('choiceHint').textContent = hint;
  const list = el('choiceList');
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
}

function chooseAid(card, amount) {
  const me = getMe();
  const targets = game.match.players.filter((p) => p.hp > 0 && !enemy(me, p));
  choose(
    '选择治疗对象 · +' + amount + ' 心态',
    '只转移回血效果，护盾、抽牌和其他增益仍归出牌者。',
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
  el('autoPlay').onclick = () => requestDesk('auto');
  el('shuffle').onclick = () =>
    choose('整手重抽 · 2 金', '包括升星牌在内，全部换成同样数量的新普通牌。', [
      { label: '确认洗牌', go: () => requestDesk('shuffle') },
    ]);
  el('swap').onclick = () =>
    choose(
      '免费弃 1 补 1',
      '每回合一次，点选要弃掉的牌，新牌不继承星级。',
      getMe().hand.map((c) => ({
        label:
          c.art +
          ' ' +
          (c.star === 2 ? c.upName : c.name) +
          ' · ' +
          getEffectiveCost(getMe(), c) +
          ' 费',
        go: () => requestDesk('swap', c.uid),
      })),
    );
  el('cancelChoice').onclick = closeChoice;
  el('btnForgeCard').onclick = () => {
    const me = getMe(),
      plan = forgePlan(me);
    if (!plan || el('btnForgeCard').disabled) return;
    const forge = (uid) => {
      Sound.play('hex');
      if (net.mode === 'join') sendToHost({ type: 'REQ_FORGE', playerId: net.myId, uid });
      else executeForgeCard(net.myId, uid);
    };
    const opts = me.hand
      .filter((c) => c.star === 1)
      .map((c) => ({
        label:
          '<span>' +
          c.art +
          ' ' +
          c.name +
          ' <small>' +
          getEffectiveCost(me, c) +
          ' 费</small><br><small>★ ' +
          c.upDesc +
          '</small></span><b>升星</b>',
        go: () => forge(c.uid),
      }));
    opts.push({
      label: '<b>🎲 随机升星</b><small>从以上 ' + opts.length + ' 张中随机选择</small>',
      go: () => forge(null),
    });
    choose(
      plan.cost ? '升星手牌 · 1 ☕' : '免费升星',
      '点击一张自己的普通手牌指定升星，或选择随机升星。',
      opts,
    );
  };
  document.getElementById('btnEndTurn').addEventListener('click', () => {
    Sound.init();
    Sound.play('card');
    if (net.mode === 'join') {
      sendToHost({ type: 'REQ_END', playerId: net.myId });
    } else {
      executeEndTurn(net.myId);
    }
  });
  document.getElementById('btnMute').addEventListener('click', () => {
    Sound.init();
    Sound.muted = !Sound.muted;
    document.getElementById('btnMute').textContent = Sound.muted ? '🔇 静音' : '🔊 音效';
  });
}
export { chooseAid, closeChoice, initChoices, playOwn };
