import { damage, enrage } from './chief.js';
import { intercept } from './day.js';
import { game } from '../session.js';
import { forgePlan, makeCard, promotion } from './cards.js';
import { emit } from './events.js';
import { enemy } from './match.js';
import { broadcastLog } from './reports.js';
function dealDamageWithTrap(attacker, target, rawDmg, ignoreShield = false, rage = attacker?.rage) {
  if (!target || !enemy(attacker, target) || target.hp <= 0 || rawDmg <= 0) return 0;
  rawDmg = damage({ rage }, target, rawDmg);
  let rem = ignoreShield ? rawDmg : intercept(target, rawDmg);
  if (!ignoreShield && target.shield > 0) {
    const blk = Math.min(target.shield, rem);
    target.shield -= blk;
    rem -= blk;
  }
  target.hp = Math.max(0, target.hp - rem);

  enrage(target);
  if (target.trapDmg > 0 && attacker && attacker.id !== target.id && attacker.hp > 0) {
    const counter = damage(target, attacker, target.trapDmg);
    target.trapDmg = 0;
    let cRem = counter;
    if (attacker.shield > 0) {
      const blk = Math.min(attacker.shield, cRem);
      attacker.shield -= blk;
      cRem -= blk;
    }
    attacker.hp = Math.max(0, attacker.hp - cRem);
    enrage(attacker);
    broadcastLog(`🙈 触发【已读不回陷阱】！${target.name} 反震了 ${attacker.name} ${counter} 点伤害！`);
  }
  return rawDmg;
}

function executeForgeCard(actorId, uid = null, auto = false, promote = false) {
  if (!game.match || game.match.winnerId) return;
  const p = game.match.players[game.match.activeIdx],
    plan = forgePlan(p);
  if (!plan || p.id !== actorId || p.hp <= 0 || p.mana < plan.cost) return;
  const pool = p.hand.filter((c) => c.star === 1);
  const pick =
    uid == null ? pool[Math.floor(Math.random() * pool.length)] : p.hand.find((c) => c.uid === uid);
  if (!pick) return;
  const next = promote && uid != null ? promotion(pick) : null;
  if (promote ? !next : pick.star !== 1) return;
  p.mana -= plan.cost;
  if (plan.bonus) p.bonusUsed = true;
  else p.forgedThisTurn = true;
  if (next) p.hand[p.hand.indexOf(pick)] = makeCard(next, 2, pick.discount);
  else pick.star = 2;
  broadcastLog(
    p.name +
      ' · ' +
      (plan.cost ? '1 费' : '免费') +
      (uid == null ? '随机' : '指定') +
      (next ? '升费升星 · ' : '升星 · ') +
      (game.privateHands ? '一张手牌' : (next ?? pick).upName),
    'aug',
  );
  if (!auto) {
    emit('change');
  }
}
export { dealDamageWithTrap, executeForgeCard };
