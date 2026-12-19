import { finishTraining, trainingDraw } from './training.js';
import { startDay, endDay } from './day.js';
import { shiftOf } from '../data/day.js';
import { emit } from './events.js';
import { game, net } from '../session.js';
import {
  applyInstantAugBonus,
  drawCardIntoHand,
  forgePlan,
  hasAug,
  rollSingleAugment,
} from './cards.js';
import { dealDamageWithTrap, executeForgeCard } from './actions.js';
import { enemy, side } from './match.js';
import { broadcastLog } from './reports.js';

function executeEndTurn(actorId) {
  if (!game.match || game.match.winnerId) return;
  const current = game.match.players[game.match.activeIdx];
  if (!current || current.id !== actorId) return;
  endDay(current);
  if (current.hp > 0) {
    if (forgePlan(current)?.bonus) executeForgeCard(current.id, null, true);
    if (current.boss) {
      const rage = current.hp <= current.maxHp / 2,
        dmg = rage ? 5 : 3,
        hits = [];
      for (const t of game.match.players.filter((t) => t.hp > 0 && enemy(current, t))) {
        const hp = t.hp,
          shield = t.shield;
        dealDamageWithTrap(current, t, dmg);
        hits.push(
          t.name + ' 心态−' + (hp - t.hp) + ' 盾−' + (shield - t.shield) + (t.hp <= 0 ? ' 淘汰' : ''),
        );
      }
      broadcastLog(
        'BOSS · ' + (rage ? '狂暴清场' : '全员述职') + ' · 敌方全体 ' + dmg + ' 伤',
        hits.some((x) => x.endsWith('淘汰')) ? 'ko' : 'hit',
        hits.join(' ｜ '),
      );
    }
    if (current.hp > 0 && hasAug(current, 'blame_reflect') && current.shield > 0) {
      const reflected = [];
      game.match.players.forEach((p) => {
        if (enemy(current, p) && p.hp > 0) {
          const loss = Math.min(3, p.hp);
          p.hp -= loss;
          reflected.push(p.name + ' 心态−' + loss + (p.hp === 0 ? ' 已淘汰' : ''));
        }
      });
      broadcastLog(
        current.name + ' · 闭环反甲',
        reflected.some((x) => x.endsWith('已淘汰')) ? 'ko' : 'hit',
        reflected.join(' ｜ '),
      );
    }
    if (current.hp > 0 && hasAug(current, 'intern_luck')) {
      current.shield += 4;
      drawCardIntoHand(current);
      broadcastLog(`🍀 ${current.name} 的【实习生背锅侠】触发，+4 盾并摸 1 牌！`);
    }
  }
  checkBattleEnd();
  if (game.match.winnerId) {
    emit('change');
    return;
  }

  if (finishTraining(game.match, current)) {
    emit('change');
    return;
  }
  const n = game.match.players.length;
  let nextIdx = game.match.activeIdx;
  for (let step = 1; step <= n; step++) {
    const candidate = (game.match.activeIdx + step) % n;
    if (candidate === 0) game.match.roundNum++;
    if (game.match.players[candidate].hp > 0) {
      nextIdx = candidate;
      break;
    }
  }

  game.match.activeIdx = nextIdx;
  const nextPlayer = game.match.players[nextIdx];
  startDay(nextPlayer);
  nextPlayer.cardsPlayedThisTurn = 0;
  nextPlayer.swapped = false;
  nextPlayer.gold += game.match.roundNum > 1 ? 2 : 0;
  nextPlayer.forgedThisTurn = false;
  nextPlayer.bonusUsed = false;
  nextPlayer.maxMana = Math.min(10, nextPlayer.maxMana + 1);

  const locked = nextPlayer.nextManaLoss || 0;
  nextPlayer.nextManaLoss = 0;
  const baseGain = nextPlayer.maxMana + (hasAug(nextPlayer, 'ot_king') ? 1 : 0);
  nextPlayer.mana = Math.max(1, baseGain - locked);
  if (locked > 0) {
    broadcastLog(`🧊 ${nextPlayer.name} 电脑蓝屏，本回合咖啡因减少 ${baseGain - nextPlayer.mana} 点！`);
  }

  if (hasAug(nextPlayer, 'cleanse_zen')) {
    broadcastLog(
      nextPlayer.name +
        ' · 精神免疫防线，清除 ' +
        Math.min(1, nextPlayer.poisonStacks) +
        ' 层加班，心态 +' +
        Math.min(3, nextPlayer.maxHp - nextPlayer.hp),
      'gain',
    );
    if (nextPlayer.poisonStacks > 0)
      nextPlayer.poisonStacks = Math.max(0, Math.round(nextPlayer.poisonStacks * 10 - 10) / 10);
    nextPlayer.hp = Math.min(nextPlayer.maxHp, nextPlayer.hp + 3);
  }

  if (nextPlayer.poisonStacks > 0 && nextPlayer.hp > 0) {
    const tickDmg = Math.min(nextPlayer.hp, Math.floor(nextPlayer.poisonStacks));
    nextPlayer.hp = Math.max(0, nextPlayer.hp - tickDmg);
    nextPlayer.poisonStacks = Math.max(0, Math.round(nextPlayer.poisonStacks * 10 - 10) / 10);
    broadcastLog(
      `🌙 ${nextPlayer.name} 触发【加班诅咒】，扣除 ${tickDmg} 点心态（剩余 ${nextPlayer.poisonStacks} 层）${nextPlayer.hp <= 0 ? ' · 已淘汰' : ''}`,
    );
    checkBattleEnd();
    if (game.match.winnerId) {
      emit('change');
      return;
    }
  }

  if (nextPlayer.hp <= 0) return executeEndTurn(nextPlayer.id);
  const plan = shiftOf(nextPlayer);
  const round = game.match.roundNum;
  const featured = plan && round % 2 === 0 ? plan.cards[(round / 2 - 1) % plan.cards.length] : undefined;
  const drawRes = game.match.training
    ? trainingDraw(game.match, nextPlayer)
    : drawCardIntoHand(nextPlayer, featured);
  if (nextPlayer.boss) {
    drawCardIntoHand(nextPlayer);
    nextPlayer.shield += 4;
    broadcastLog(nextPlayer.name + ' · 预算追加，护盾 +4', 'gain');
  }
  if (drawRes && drawRes.merged && nextPlayer.id === net.myId) {
    emit('toast', `✨ 两张同名卡自动合成【${drawRes.cardName}】！`);
  }

  if (
    (nextPlayer.isBot || nextPlayer.auto) &&
    game.match.roundNum === 4 &&
    nextPlayer.augments.length < 2
  ) {
    const aug = rollSingleAugment(nextPlayer.augments.map((a) => a.id));
    nextPlayer.augments.push(aug);
    applyInstantAugBonus(nextPlayer, aug);
    broadcastLog(`✨ ${nextPlayer.name} 激活了海克斯：【${aug.name}】`);
  }

  broadcastLog(`${game.size ? side(nextPlayer.team) + ' · ' : ''}${nextPlayer.name} 开始行动`);
  emit('change');
  emit('draft');

  if ((nextPlayer.isBot || nextPlayer.auto) && !game.match.winnerId) {
    emit('bot', nextPlayer.id);
  }
}

function checkBattleEnd() {
  if (!game.match) return;
  const alive = game.match.players.filter((p) => p.hp > 0);
  if (new Set(alive.map((p) => p.team || p.id)).size > 1) return;
  game.match.winnerId = alive[0]?.id || 'draw';
  emit('finished', alive);
}
export { checkBattleEnd, executeEndTurn };
