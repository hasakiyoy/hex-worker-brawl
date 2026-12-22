import { canExecute } from './reflect.js';
import { dealDamageWithTrap } from './actions.js';
import { enrage } from './chief.js';
import { hasAug } from './cards.js';
import { dayDamage } from './day.js';
import { enemy } from './match.js';
import { bonusReady } from '../data/decks.js';

// Both paths use the same hit sequence. The live game resolves hand effects and
// blue screens between preparation and hits. A preview never draws or rolls.
export function prepareAttack(
  activePlayer,
  card,
  primaryTarget,
  aliveEnemies,
  boosted,
  isFirst,
  bonusDamage,
  context,
) {
  const isStar = card.star === 2;
  let logStr = '';
  let baseDmg = isStar ? (card.upDmg !== undefined ? card.upDmg : card.dmg || 0) : card.dmg || 0;
  baseDmg += bonusDamage;
  const basePierce = isStar ? card.upPierce || card.pierce || 0 : card.pierce || 0;
  const extraHit = boosted && card.bonus === 'attack' ? (card.isAoe ? 1 : 2) : 0;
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
    enrage(activePlayer, context?.log);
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

  return {
    summary: logStr,
    resolve() {
      logStr = '';
      let totalDmgDone = 0;
      let executed = false;
      const hit = (t, amount, pierce) =>
        dealDamageWithTrap(activePlayer, t, amount, pierce, activePlayer.rage, context);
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

      const detMult = isStar
        ? card.upDetonatePoison || card.detonatePoison || 0
        : card.detonatePoison || 0;
      if (detMult > 0 && primaryTarget && primaryTarget.poisonStacks > 0) {
        const detDmg = Math.min(5, Math.floor(primaryTarget.poisonStacks * detMult));
        totalDmgDone += hit(primaryTarget, detDmg, true);
        logStr += `，引爆加班造成 ${detDmg} 点真实伤害`;
      }

      const trapVal = isStar ? card.upTrap || card.trap || 0 : card.trap || 0;
      if (trapVal > 0) {
        activePlayer.trapDmg = Math.max(activePlayer.trapDmg, trapVal);
        logStr += `，布置 ${trapVal} 伤反击陷阱`;
      }

      if (card.shieldBash && primaryTarget) {
        const curShield = activePlayer.shield;
        executed = canExecute(activePlayer, card, primaryTarget);
        const factor = isStar ? card.upShieldBash ?? card.shieldBash : card.shieldBash;
        const bashDmg = executed ? primaryTarget.hp : curShield * factor;
        activePlayer.shield = isStar && card.upKeepHalfShield ? Math.floor(curShield * 0.5) : 0;
        if (bashDmg > 0) {
          totalDmgDone += hit(primaryTarget, bashDmg, executed);
          logStr += executed ? '，反甲秒杀' : `，盾猛暴击 ${primaryTarget.name} ${bashDmg} 点伤害`;
        } else {
          logStr += `，但身上没有护盾可砸`;
        }
      }

      if (basePierce > 0 && targets.length > 0) {
        let pDmg = basePierce + (hasAug(activePlayer, 'ot_king') ? 2 : 0);
        if (hasAug(activePlayer, 'deadline_boom') && card.cost >= 3) pDmg = Math.ceil(pDmg * 1.65);
        pDmg += extraHit;
        targets.forEach((t) => {
          totalDmgDone += hit(t, pDmg, true);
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
            totalDmgDone += hit(t, finalDmg, false);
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

      return { summary: logStr, totalDmgDone, executed };
    },
  };
}

export function forecast(g, actor, card, target) {
  if (!actor || !card || actor.hp <= 0 || g.winnerId) return null;
  // Deliberately omit other players' hands from the scratch state.
  const players = g.players.map((p) => ({
    id: p.id,
    team: p.team,
    hp: p.hp,
    maxHp: p.maxHp,
    shield: p.shield,
    cover: p.cover,
    defer: p.defer,
    debt: p.debt,
    poisonStacks: p.poisonStacks,
    trapDmg: p.trapDmg,
    rage: p.rage,
    boss: p.boss,
    absorbed: p.absorbed,
    ...(p.id === actor.id
      ? {
          cardsPlayedThisTurn: p.cardsPlayedThisTurn,
          lastPlayedDeck: p.lastPlayedDeck,
          role: p.role,
          todo: p.todo,
          augments: p.augments,
          hand: p.hand,
        }
      : {}),
  }));
  const self = players.find((p) => p.id === actor.id);
  const foes = players.filter((p) => p.hp > 0 && enemy(self, p));
  const aim = foes.find((p) => p.id === target?.id) ?? foes[0];
  if (!self || !aim) return null;
  const boosted = bonusReady(self, card);
  if (boosted && card.bonus === 'ward') self.shield += 3;
  const first = self.cardsPlayedThisTurn === 0;
  const result = prepareAttack(self, card, aim, foes, boosted, first, dayDamage(self, card), {
    players,
    log: () => {},
  }).resolve();
  const random = !!(card.options || card.chaos || (first && self.role === 'p_arc'));
  if (!result.totalDmgDone && !random && !card.shieldBash && !card.detonatePoison) return null;
  const rows = foes.map((p) => {
    const old = g.players[players.indexOf(p)];
    return {
      id: p.id,
      loss: old.hp - p.hp,
      blocked: (p.absorbed || 0) - (old.absorbed || 0),
      deferred: (p.debt || 0) - (old.debt || 0),
    };
  });
  return {
    rows,
    random,
    aim: aim.id,
    area: !!card.isAoe,
    direct: !!(result.totalDmgDone || card.shieldBash || card.detonatePoison),
  };
}
