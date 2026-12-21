import { enrage, handLimit } from './chief.js';
import { applyDay, lock } from './day.js';
import { dealDamageWithTrap } from './actions.js';
import { emit } from './events.js';
import { game } from '../session.js';
import { enemy } from './match.js';
import {
  drawCardIntoHand,
  getEffectiveCost,
  hasAug,
  limitDebuffs,
  makeCard,
  randomPick,
} from './cards.js';
import { luckEffects } from '../data/effects.js';
import { broadcastLog, logCard } from './reports.js';
import { recordTitle } from '../data/identities.js';
import { roleOf } from '../data/roles.js';
import { bonusReady, themes } from '../data/decks.js';
import { checkBattleEnd, executeEndTurn } from './turns.js';

// Keep the most recent increase only. Depletion must not leave stale attribution.
const sourceKeys = ['shield', 'trapDmg', 'nextManaLoss', 'poisonStacks'];
function recordSources(before, source) {
  game.match.players.forEach((p, i) => {
    p.sources ??= {};
    for (const key of sourceKeys) {
      if (!p[key]) delete p.sources[key];
      else if (p[key] > before[i][key]) p.sources[key] = source;
    }
  });
}
function resolveLuck(p, card, first, target, before, cardSource) {
  const notes = [],
    enemies = () => game.match.players.filter((t) => t.hp > 0 && enemy(p, t)),
    friends = () => game.match.players.filter((t) => t.hp > 0 && !enemy(p, t));
  function apply(key, n) {
    if (key === 'wave' || key === 'lock') game.match.lastCard.isAoe = true;
    if (key === 'squad') game.match.lastCard.groupHeal = true;
    const foes = enemies(),
      aim = target?.hp > 0 && foes.includes(target) ? target : randomPick(foes),
      rand = randomPick(foes);
    let detail = '';
    if (key === 'draw') {
      for (let i = 0; i < n; i++) drawCardIntoHand(p);
    } else if (key === 'ward') p.shield += n;
    else if (key === 'coffee') p.mana += n;
    else if (key === 'mirror') p.trapDmg = Math.max(p.trapDmg, n);
    else if (key === 'squad') friends().forEach((t) => (t.hp = Math.min(t.maxHp, t.hp + n)));
    else if (key === 'star') {
      const choices = p.hand.filter((c) => c.star === 1);
      if (!choices.length) {
        apply('ward', 4 * n);
        return;
      }
      n = Math.min(n, choices.length);
      for (let j = 0; j < n; j++)
        choices.splice(Math.floor(Math.random() * choices.length), 1)[0].star = 2;
    } else if (!foes.length) return;
    else if (key === 'wave') foes.forEach((t) => dealDamageWithTrap(p, t, n));
    else if (key === 'lock') foes.forEach((t) => lock(t, n));
    else if (key === 'curse') {
      aim.poisonStacks += n;
      detail = aim.name;
    } else {
      const victim = key === 'zap' ? aim : rand;
      dealDamageWithTrap(p, victim, n, key !== 'blast');
      detail = victim.name;
    }
    notes.push(luckEffects[key][0] + n + (detail ? ' · ' + detail : ''));
  }
  if (card.options) {
    const options = card.options.slice();
    for (let j = 0; j < (card.rarity === 'prism' ? 2 : 1); j++) {
      const key = options.splice(Math.floor(Math.random() * options.length), 1)[0];
      apply(key, luckEffects[key][card.star === 2 ? 2 : 1]);
    }
  }
  game.match.players.forEach(limitDebuffs);
  recordSources(before, cardSource);
  const priorRole = game.match.players.map((t) => ({ ...t }));
  if (first && p.hp > 0) {
    if (p.role === 'p_rain') {
      const [k, n] = randomPick([
        ['ward', 4],
        ['draw', 1],
        ['coffee', 1],
      ]);
      apply(k, n);
    }
    if (p.role === 'p_arc') apply('spark', 4);
    if (p.role === 'c_die') apply('ward', 1 + Math.floor(Math.random() * 8));
    if (p.role === 'c_storm') {
      const t = randomPick(enemies());
      if (t) {
        const prior = t.poisonStacks;
        t.poisonStacks++;
        limitDebuffs(t);
        const gained = Math.round((t.poisonStacks - prior) * 10) / 10;
        notes.push(t.name + (gained ? ' 加班+' + gained : ' 加班已满'));
      }
      apply('ward', 2);
    }
    if (p.role === 'c_shift') apply('draw', randomPick([1, 2]));
    if (p.role === 'c_heal') {
      const t = randomPick(friends().filter((f) => f.hp < f.maxHp));
      if (t) {
        t.hp = Math.min(t.maxHp, t.hp + 6);
        notes.push(t.name + ' 回复心态');
      } else apply('ward', 3);
    }
  }
  game.match.players.forEach(limitDebuffs);
  recordSources(priorRole, p.name + ' · ' + roleOf(p).skill);
  if (notes.length)
    broadcastLog(
      p.name + ' · ' + (card.options ? '随机效果' : roleOf(p).skill),
      'aug',
      notes.join(' ｜ '),
    );
}

function executeCardPlay(actorId, cardUid, targetId, healId) {
  if (!game.match || game.match.winnerId) return;
  const activePlayer = game.match.players[game.match.activeIdx];
  if (!activePlayer || activePlayer.id !== actorId || activePlayer.hp <= 0) return;

  const cardIdx = activePlayer.hand.findIndex((c) => c.uid === cardUid);
  if (cardIdx === -1) return;
  const card = activePlayer.hand[cardIdx];
  const effCost = getEffectiveCost(activePlayer, card);
  if (activePlayer.mana < effCost) return;

  const recipient = healId == null ? activePlayer : game.match.players.find((p) => p.id === healId);
  if (!recipient || recipient.hp <= 0 || enemy(activePlayer, recipient)) return;
  const before = game.match.players.map((p) => ({ ...p, handCount: p.hand.length }));
  activePlayer.mana -= effCost;
  activePlayer.hand.splice(cardIdx, 1);

  const boosted = bonusReady(activePlayer, card, true);
  const isFirst = activePlayer.cardsPlayedThisTurn === 0;
  activePlayer.cardsPlayedThisTurn++;

  const isStar = card.star === 2;
  const cName =
    (isStar ? card.upName : card.name) +
    (boosted ? '【' + themes[card.deck ?? activePlayer.deck ?? game.deck].tag + '】' : '');
  const priorLinks = activePlayer.shiftNotes?.links;
  recordTitle(activePlayer, card);
  const day = applyDay(activePlayer, card);
  let baseDmg = isStar ? (card.upDmg !== undefined ? card.upDmg : card.dmg || 0) : card.dmg || 0;
  baseDmg += day.damage;
  const basePierce = isStar ? card.upPierce || card.pierce || 0 : card.pierce || 0;
  const baseShield = isStar
    ? card.upShield !== undefined
      ? card.upShield
      : card.shield || 0
    : card.shield || 0;
  const baseHeal = isStar ? (card.upHeal !== undefined ? card.upHeal : card.heal || 0) : card.heal || 0;
  const baseDraw =
    day.draw +
    (isStar ? (card.upDraw !== undefined ? card.upDraw : card.draw || 0) : card.draw || 0) +
    (hasAug(activePlayer, 'ppt_storm') && isFirst ? 1 : 0);
  const baseTempMana = isStar
    ? card.upTempMana !== undefined
      ? card.upTempMana
      : card.tempMana || 0
    : card.tempMana || 0;

  const extraHit = boosted && card.bonus === 'attack' ? (card.isAoe ? 1 : 2) : 0;
  if (boosted && card.bonus === 'ward') activePlayer.shield += 3;
  game.match.lastCard = { ...card, paid: effCost };
  if (activePlayer.shiftNotes?.links > priorLinks) game.match.lastCard.gymLink = true;
  game.match.lastActor = activePlayer.name;

  let totalDmgDone = 0;
  let logStr = `${activePlayer.name} 打出【${cName}】`;

  const aliveEnemies = game.match.players.filter((p) => enemy(activePlayer, p) && p.hp > 0);
  const primaryTarget = aliveEnemies.find((p) => p.id === targetId) || aliveEnemies[0];
  const targets = card.isAoe ? aliveEnemies : primaryTarget ? [primaryTarget] : [];

  if (!isFirst && (card.comboDmg || card.upComboDmg)) {
    baseDmg = isStar ? card.upComboDmg || card.comboDmg : card.comboDmg;
  }
  if (
    primaryTarget &&
    primaryTarget.hp === primaryTarget.maxHp &&
    (card.fullHpDmg || card.upFullHpDmg)
  ) {
    baseDmg = isStar ? card.upFullHpDmg || card.fullHpDmg : card.fullHpDmg;
  }

  const selfCost = isStar ? card.upSelfHpCost || card.selfHpCost || 0 : card.selfHpCost || 0;
  if (selfCost > 0) {
    activePlayer.hp = Math.max(1, activePlayer.hp - selfCost);
    enrage(activePlayer);
    logStr += `，透支 ${selfCost} 心态`;
  }

  if ((isStar && card.upCleanse) || card.cleanse) {
    activePlayer.poisonStacks = 0;
    activePlayer.nextManaLoss = 0;
    logStr += `，净化全部负面状态`;
  }

  if ((isStar && card.upSwapShield) || card.swapShield) {
    if (primaryTarget) {
      const tmp = activePlayer.shield;
      activePlayer.shield = primaryTarget.shield;
      primaryTarget.shield = tmp;
      logStr += `，与 ${primaryTarget.name} 互换护盾(${activePlayer.shield}⇄${primaryTarget.shield})`;
    }
  }

  if ((isStar && card.upTransferPoison) || card.transferPoison) {
    if (primaryTarget && activePlayer.poisonStacks > 0) {
      primaryTarget.poisonStacks += activePlayer.poisonStacks;
      logStr += `，把 ${activePlayer.poisonStacks} 层加班甩给了 ${primaryTarget.name}`;
      activePlayer.poisonStacks = 0;
    }
  }

  if ((isStar && card.upMulligan) || card.mulligan) {
    const count = activePlayer.hand.length + 1;
    activePlayer.hand = [];
    for (let m = 0; m < count; m++) drawCardIntoHand(activePlayer);
    if (isStar && card.upMulliganStar && activePlayer.hand.length > 0) {
      activePlayer.hand[0].star = 2;
    }
    logStr += `，重抽 ${count} 张新牌`;
  }

  const cloneCnt = isStar ? card.upCloneHand || card.cloneHand || 0 : card.cloneHand || 0;
  for (
    let z = 0;
    z < cloneCnt && activePlayer.hand.length > 0 && activePlayer.hand.length < handLimit(activePlayer);
    z++
  ) {
    const src = activePlayer.hand[Math.floor(Math.random() * activePlayer.hand.length)];
    const copy = makeCard(src, isStar && card.upCloneStar ? 2 : src.star, src.discount || 0);
    activePlayer.hand.push(copy);
    logStr += game.privateHands
      ? '，复制了 1 张手牌'
      : `，复制了【${copy.star === 2 ? copy.upName : copy.name}】`;
  }

  if (card.shatterShield && primaryTarget) {
    const broken = primaryTarget.shield;
    primaryTarget.shield = 0;
    if (broken > 0) logStr += `，击碎 ${primaryTarget.name} ${broken} 点护盾`;
  }

  const stealSh = isStar ? card.upStealShield || card.stealShield || 0 : card.stealShield || 0;
  if (stealSh > 0 && primaryTarget) {
    const taken = Math.min(primaryTarget.shield, stealSh);
    primaryTarget.shield -= taken;
    activePlayer.shield += taken;
    logStr += `，抢走 ${primaryTarget.name} ${taken} 点护盾`;
  }

  const stealCnt = isStar ? card.upSteal || card.steal || 0 : card.steal || 0;
  if (stealCnt > 0 && primaryTarget) {
    if (primaryTarget.hand.length > 0 && activePlayer.hand.length < handLimit(activePlayer)) {
      const rIdx = Math.floor(Math.random() * primaryTarget.hand.length);
      const stolen = primaryTarget.hand.splice(rIdx, 1)[0];
      if (isStar && card.upStealDiscount) stolen.discount = (stolen.discount || 0) + 1;
      activePlayer.hand.push(stolen);
      logStr += game.privateHands
        ? '，顺走了 1 张手牌'
        : `，从 ${primaryTarget.name} 顺走了【${stolen.star === 2 ? stolen.upName : stolen.name}】`;
    } else {
      drawCardIntoHand(activePlayer);
      logStr += `，对手空手转而摸 1 张牌`;
    }
  }

  const discCnt = isStar ? card.upDiscardOpp || card.discardOpp || 0 : card.discardOpp || 0;
  if (discCnt > 0 && primaryTarget?.boss)
    broadcastLog(primaryTarget.name + ' · 总监特权免疫强制弃牌', 'gain');
  else if (discCnt > 0 && primaryTarget && primaryTarget.hand.length > 0) {
    let actualDisc = 0;
    for (let d = 0; d < discCnt && primaryTarget.hand.length > 0; d++) {
      const rIdx = Math.floor(Math.random() * primaryTarget.hand.length);
      primaryTarget.hand.splice(rIdx, 1);
      actualDisc++;
    }
    logStr += `，打掉了 ${primaryTarget.name} ${actualDisc} 张手牌`;
  }

  const lockAmt = isStar ? card.upManaLock || card.manaLock || 0 : card.manaLock || 0;
  if (lockAmt > 0 && primaryTarget) {
    if (lock(primaryTarget, lockAmt))
      logStr += `，锁定 ${primaryTarget.name} 下回合 ${lockAmt} 点咖啡因`;
  }
  const aoeLock = isStar ? card.upAoeManaLock || card.aoeManaLock || 0 : card.aoeManaLock || 0;
  if (aoeLock > 0) {
    const affected = aliveEnemies.filter((t) => lock(t, aoeLock));
    if (affected.length) logStr += `，${affected.length} 人下回合咖啡因 -${aoeLock}`;
  }

  const poisonAmt = isStar ? card.upPoison || card.poison || 0 : card.poison || 0;
  if (poisonAmt > 0 && primaryTarget) {
    primaryTarget.poisonStacks += poisonAmt;
    logStr += `，给 ${primaryTarget.name} 施加 ${poisonAmt} 层加班`;
  }
  const aoePoisonAmt = isStar ? card.upAoePoison || card.aoePoison || 0 : card.aoePoison || 0;
  if (aoePoisonAmt > 0) {
    aliveEnemies.forEach((t) => {
      t.poisonStacks += aoePoisonAmt;
    });
    logStr += `，敌方全体施加 ${aoePoisonAmt} 层加班`;
  }

  const detMult = isStar ? card.upDetonatePoison || card.detonatePoison || 0 : card.detonatePoison || 0;
  if (detMult > 0 && primaryTarget && primaryTarget.poisonStacks > 0) {
    const detDmg = Math.min(5, Math.floor(primaryTarget.poisonStacks * detMult));
    totalDmgDone += dealDamageWithTrap(activePlayer, primaryTarget, detDmg, true);
    logStr += `，引爆加班造成 ${detDmg} 点真实伤害`;
  }

  const trapVal = isStar ? card.upTrap || card.trap || 0 : card.trap || 0;
  if (trapVal > 0) {
    activePlayer.trapDmg = Math.max(activePlayer.trapDmg, trapVal);
    logStr += `，布置 ${trapVal} 伤反击陷阱`;
  }

  if (card.shieldBash && primaryTarget) {
    const curShield = activePlayer.shield;
    const bashDmg = curShield * card.shieldBash;
    activePlayer.shield = isStar && card.upKeepHalfShield ? Math.floor(curShield * 0.5) : 0;
    if (bashDmg > 0) {
      totalDmgDone += dealDamageWithTrap(activePlayer, primaryTarget, bashDmg, false);
      logStr += `，盾猛暴击 ${primaryTarget.name} ${bashDmg} 点伤害`;
    } else {
      logStr += `，但身上没有护盾可砸`;
    }
  }

  if (basePierce > 0 && targets.length > 0) {
    let pDmg = basePierce + (hasAug(activePlayer, 'ot_king') ? 2 : 0);
    if (hasAug(activePlayer, 'deadline_boom') && card.cost >= 3) pDmg = Math.ceil(pDmg * 1.65);
    pDmg += extraHit;
    targets.forEach((t) => {
      totalDmgDone += dealDamageWithTrap(activePlayer, t, pDmg, true);
    });
    logStr += card.isAoe ? `，敌方全体穿透 ${pDmg} 伤` : `，对 ${targets[0].name} 穿透 ${pDmg} 伤`;
  }

  if (baseDmg > 0 && targets.length > 0) {
    const hits = isStar ? card.upMultiHit || card.multiHit || 1 : card.multiHit || 1;
    let dmg = baseDmg + (hasAug(activePlayer, 'ot_king') ? 2 : 0);
    if (hasAug(activePlayer, 'deadline_boom') && card.cost >= 3) dmg = Math.ceil(dmg * 1.65);

    const execThreshold = isStar ? card.upExecHp || card.execHp || 0 : card.execHp || 0;
    targets.forEach((t) => {
      for (let h = 0; h < hits; h++) {
        let finalDmg = dmg + (h === 0 ? extraHit : 0);
        if (execThreshold > 0 && t.hp <= execThreshold) finalDmg *= 2;
        totalDmgDone += dealDamageWithTrap(activePlayer, t, finalDmg, false);
      }
    });

    if (card.isAoe) {
      logStr += `，对敌方全体造成 ${dmg} 点群伤`;
      const vampEach = isStar
        ? card.upVampPerTarget || card.vampPerTarget || 0
        : card.vampPerTarget || 0;
      if (vampEach > 0) {
        const totalVamp = vampEach * targets.length;
        activePlayer.hp = Math.min(activePlayer.maxHp, activePlayer.hp + totalVamp);
        logStr += `，吸取 ${totalVamp} 点心态`;
      }
    } else {
      logStr +=
        hits > 1
          ? `，对 ${targets[0].name} ${hits}连击共造成 ${totalDmgDone} 点伤害`
          : `，对 ${targets[0].name} 造成 ${totalDmgDone} 点伤害`;
    }
  }

  const chaosTimes = isStar ? card.upChaos || card.chaos || 0 : card.chaos || 0;
  for (let k = 0; k < chaosTimes; k++) {
    const roll = Math.floor(Math.random() * 4);
    if (roll === 0) {
      activePlayer.hp = Math.min(activePlayer.maxHp, activePlayer.hp + 8);
      logStr += ` [盲盒:回8血!]`;
    } else if (roll === 1) {
      for (const t of aliveEnemies) totalDmgDone += dealDamageWithTrap(activePlayer, t, 4);
      logStr += ` [盲盒:敌方全体4伤!]`;
    } else if (roll === 2) {
      for (let d = 0; d < 3; d++) drawCardIntoHand(activePlayer);
      logStr += ` [盲盒:连抽3牌!]`;
    } else {
      activePlayer.mana += 2;
      logStr += ` [盲盒:+2咖啡因!]`;
    }
  }

  if (baseShield > 0) {
    activePlayer.shield += baseShield;
    logStr += `，+${baseShield} 甩锅盾`;
  }
  if (baseHeal > 0 && recipient.hp > 0) {
    recipient.hp = Math.min(recipient.maxHp, recipient.hp + baseHeal);
    logStr += `，恢复 ${baseHeal} 心态`;
  }
  if (card.groupHeal) {
    const amount = isStar ? card.upGroupHeal : card.groupHeal;
    for (const mate of game.match.players)
      if (mate.hp > 0 && !enemy(activePlayer, mate)) mate.hp = Math.min(mate.maxHp, mate.hp + amount);
  }
  if (baseTempMana > 0) {
    activePlayer.mana += baseTempMana;
    logStr += `，+${baseTempMana} 咖啡因`;
  }

  const cardSource = activePlayer.name + ' · ' + cName;
  recordSources(before, cardSource);
  if (hasAug(activePlayer, 'fish_master')) {
    activePlayer.sources.shield = activePlayer.name + ' · 带薪摸鱼大师';
    activePlayer.shield += 3;
    logStr += ` [摸鱼+3盾]`;
  }
  if (hasAug(activePlayer, 'coffee_iv')) {
    activePlayer.hp = Math.min(activePlayer.maxHp, activePlayer.hp + 1);
  }
  if (
    hasAug(activePlayer, 'salary_thief') &&
    effCost <= 1 &&
    primaryTarget &&
    primaryTarget.shield > 0 &&
    Math.random() < 0.5
  ) {
    const st = Math.min(2, primaryTarget.shield);
    primaryTarget.shield -= st;
    if (st) activePlayer.sources.shield = activePlayer.name + ' · 需求劫掠者';
    activePlayer.shield += st;
    logStr += ` [劫掠+${st}盾]`;
  }
  if (hasAug(activePlayer, 'kpi_vampire') && totalDmgDone > 0) {
    const vamp = Math.ceil(totalDmgDone * 0.4);
    activePlayer.hp = Math.min(activePlayer.maxHp, activePlayer.hp + vamp);
    logStr += ` [KPI吸血+${vamp}]`;
  }

  game.match.players.forEach(limitDebuffs);
  resolveLuck(
    activePlayer,
    card,
    isFirst,
    primaryTarget,
    game.match.players.map((t) => ({ ...t })),
    cardSource,
  );
  game.match.players.forEach(enrage);
  for (let i = 0; i < baseDraw; i++) drawCardIntoHand(activePlayer);

  logCard(before, activePlayer, cName, effCost, logStr, game.match.lastCard, recipient, primaryTarget);
  checkBattleEnd();
  if (!game.match.winnerId && activePlayer.hp <= 0) return executeEndTurn(actorId);
  emit('change');
}

export { executeCardPlay };
