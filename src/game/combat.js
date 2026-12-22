import { reflectCard } from './reflect.js';
import { enrage, handLimit } from './chief.js';
import { applyDay, lock } from './day.js';
import { dealDamageWithTrap } from './actions.js';
import { prepareAttack } from './attack.js';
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
import { broadcastLog, logCard, logTalent } from './reports.js';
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
    randomTargets = new Set(),
    enemies = () => game.match.players.filter((t) => t.hp > 0 && enemy(p, t)),
    friends = () => game.match.players.filter((t) => t.hp > 0 && !enemy(p, t));
  let resolvingCard = true;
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
      if (resolvingCard) randomTargets.add(aim);
      detail = aim.name;
    } else {
      const victim = key === 'zap' ? aim : rand;
      dealDamageWithTrap(p, victim, n, key !== 'blast');
      if (resolvingCard) randomTargets.add(victim);
      detail = victim.name;
    }
    if (resolvingCard) notes.push(luckEffects[key][0] + n + (detail ? ' · ' + detail : ''));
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
  // Keep the card result independent of the job proc, including same-seat effects.
  resolvingCard = false;
  const priorRole = game.match.players.map((t) => ({
    ...t,
    handCount: t.hand.length,
    merges: t.shiftNotes?.merges ?? 0,
  }));
  let capped;
  const triggered = first && p.hp > 0;
  if (triggered) {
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
        if (!gained) capped = t;
      }
      apply('ward', 2);
    }
    if (p.role === 'product') {
      p.gold++;
      apply('ward', 1);
    }
    if (p.role === 'backend') {
      apply('mirror', 3);
      apply('ward', 1);
    }
    if (p.role === 'data') {
      apply('coffee', 1);
      apply('ward', 1);
    }
    if (p.role === 'qa') {
      const cleared = Math.min(p.poisonStacks, 2);
      p.poisonStacks -= cleared;
      apply('ward', 2);
    }
    if (p.role === 'growth') {
      const ally = friends()
        .filter((f) => f !== p)
        .sort((a, b) => a.hp - b.hp)[0];
      if (ally) {
        ally.shield += 3;
      }
      apply('ward', ally ? 1 : 4);
    }
    if (p.role === 'sre') apply('ward', p.hp * 2 <= p.maxHp ? 6 : 3);
    if (p.role === 'c_shift') apply('draw', randomPick([1, 2]));
    if (p.role === 'c_heal') {
      const t = randomPick(friends().filter((f) => f.hp < f.maxHp));
      if (t) {
        t.hp = Math.min(t.maxHp, t.hp + 6);
      } else apply('ward', 3);
    }
  }
  game.match.players.forEach(limitDebuffs);
  recordSources(priorRole, p.name + ' · ' + roleOf(p).skill);
  if (notes.length) broadcastLog(p.name + ' · 随机效果', 'aug', notes.join(' ｜ '));
  const talent = triggered ? logTalent(p, roleOf(p).skill, priorRole, capped) : null;
  return { priorRole, randomTargets, talent };
}

function executeCardPlay(actorId, cardUid, targetId, healId) {
  if (!game.match || game.match.winnerId || game.match.afterTutorial === 'waiting') return;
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
  activePlayer.lastPlayedDeck = card.deck ?? 'office';

  const isStar = card.star === 2;
  const cName =
    (isStar ? card.upName : card.name) +
    (boosted ? '【' + themes[card.deck ?? activePlayer.deck ?? game.deck].tag + '】' : '');
  const priorLinks = activePlayer.shiftNotes?.links;
  recordTitle(activePlayer, card);
  const day = applyDay(activePlayer, card);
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

  if (boosted && card.bonus === 'ward') activePlayer.shield += 3;
  game.match.lastCard = { ...card, paid: effCost };
  if (day.combo) game.match.lastCard.combo = day.combo;
  else if (boosted) game.match.lastCard.combo = themes[card.deck ?? activePlayer.deck ?? game.deck].tag;
  else if (!isFirst && card.comboDmg) game.match.lastCard.combo = '连续出牌';
  if (activePlayer.shiftNotes?.links > priorLinks) game.match.lastCard.gymLink = true;
  game.match.lastActor = activePlayer.name;

  let logStr = `${activePlayer.name} 打出【${cName}】`;

  const aliveEnemies = game.match.players.filter((p) => enemy(activePlayer, p) && p.hp > 0);
  const primaryTarget = aliveEnemies.find((p) => p.id === targetId) || aliveEnemies[0];
  const attack = prepareAttack(
    activePlayer,
    card,
    primaryTarget,
    aliveEnemies,
    boosted,
    isFirst,
    day.damage,
  );
  logStr += attack.summary;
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
    // A stolen original can change hands, but a clone gets ordinary shield bash.
    const chosen = activePlayer.hand[Math.floor(Math.random() * activePlayer.hand.length)];
    const src = chosen.id === reflectCard.id
      ? themes.office.cards.find((c) => c.id === 'blame_bash')
      : chosen;
    const copy = makeCard(src, isStar && card.upCloneStar ? 2 : chosen.star, chosen.discount || 0);
    activePlayer.hand.push(copy);
    logStr += game.privateHands
      ? '，复制了 1 张手牌'
      : `，复制了【${copy.star === 2 ? copy.upName : copy.name}】`;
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

  const result = attack.resolve();
  if (result.executed) game.match.lastCard.combo = '反甲秒杀';
  let totalDmgDone = result.totalDmgDone;
  logStr += result.summary;
  const chaosTimes = isStar ? card.upChaos || card.chaos || 0 : card.chaos || 0;
  let chaosWave = false;
  for (let k = 0; k < chaosTimes; k++) {
    const roll = Math.floor(Math.random() * 4);
    if (roll === 0) {
      activePlayer.hp = Math.min(activePlayer.maxHp, activePlayer.hp + 8);
      logStr += ` [盲盒:回8心态!]`;
    } else if (roll === 1) {
      chaosWave = true;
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
    logStr += ` [KPI吸取心态+${vamp}]`;
  }

  game.match.players.forEach(limitDebuffs);
  const report = resolveLuck(
    activePlayer,
    card,
    isFirst,
    primaryTarget,
    game.match.players.map((t) => ({ ...t })),
    cardSource,
  );
  game.match.players.forEach((p) => enrage(p));
  // A merge counts as a draw. An attempt at the hand limit does not.
  const countDraws = () => activePlayer.hand.length + (activePlayer.shiftNotes?.merges ?? 0);
  const priorDraws = countDraws();
  for (let i = 0; i < baseDraw; i++) drawCardIntoHand(activePlayer);
  report.draws = countDraws() - priorDraws;
  if (chaosWave) for (const foe of aliveEnemies) report.randomTargets.add(foe);

  logCard(
    before,
    activePlayer,
    result.executed ? cName + '【反甲秒杀】' : cName,
    effCost,
    logStr,
    game.match.lastCard,
    recipient,
    primaryTarget,
    report,
  );
  checkBattleEnd();
  if (!game.match.winnerId && activePlayer.hp <= 0) return executeEndTurn(actorId);
  emit('change');
}

export { executeCardPlay };
