import { handLimit } from './chief.js';
import { emit } from './events.js';
import { game } from '../session.js';
import { broadcastLog } from './reports.js';
import {
  applyInstantAugBonus,
  drawCardIntoHand,
  drawBase,
  makeCard,
  rollSingleAugment,
} from './cards.js';
import { runBotStep } from './bots.js';

function deskAction(m) {
  if (!game.match || game.match.winnerId || game.match.game !== m.game) return;
  const p = game.match.players.find((x) => x.id === m.playerId);
  if (!p || p.hp <= 0 || p.isBot || p.generation !== m.gen) return;
  const active = p === game.match.players[game.match.activeIdx];
  if (m.action === 'auto') {
    // Once expired the AI completes this turn. Reclaim control on the next seat.
    if (active && p.auto && game.match.clock?.until <= Date.now()) return;
    p.auto = !p.auto;
    p.generation++;
    broadcastLog(p.name + (p.auto ? ' 开启 AI 托管' : ' 收回操作'), 'net');
    if (p.auto && !game.match.training && p.augments.length < (game.match.roundNum >= 4 ? 2 : 1)) {
      const a = rollSingleAugment(p.augments.map((x) => x.id));
      p.augments.push(a);
      applyInstantAugBonus(p, a);
      broadcastLog(p.name + ' 自动选择 ' + a.name, 'aug');
    }
    if (active && p.auto) runBotStep(p.id);
  } else {
    const g = game.match;
    if (!active || p.auto || g.roundNum !== m.round) return;
    if (m.action === 'draw' || m.action === 'coffee' || m.action === 'paper') {
      if (g.training || p.offer || p.augments.length < (g.roundNum >= 4 ? 2 : 1)) return;
      if (m.action === 'draw') {
        if (p.drawRound === g.roundNum || p.gold < 3 || p.hand.length >= handLimit(p)) return;
        drawCardIntoHand(p);
        p.gold -= 3;
        p.drawRound = g.roundNum;
        broadcastLog(p.name + ' · 花 3 金加抽 1 张', 'gain');
      } else {
        const target = g.players.find((x) => x.id === m.targetId && x.hp > 0 && x !== p);
        if (!target || p.propRound === g.roundNum || p.gold < 1) return;
        p.gold--;
        p.propRound = g.roundNum;
        g.gesture = {
          seq: (g.gesture?.seq || 0) + 1,
          from: g.activeIdx,
          to: g.players.indexOf(target),
          kind: m.action,
        };
        broadcastLog(
          p.name + (m.action === 'coffee' ? ' 送咖啡给 ' : ' 扔纸团给 ') + target.name + ' · −1 金',
          'note',
        );
      }
      return emit('change');
    }
    if (!p.hand.length) return;
    const ids = p.hand.map((c) => c.id);
    if (m.action === 'shuffle' && p.gold >= 2) {
      p.gold -= 2;
      p.hand = p.hand.map(() => {
        const c = drawBase(ids, p.maxMana);
        ids.push(c.id);
        return makeCard(c);
      });
      broadcastLog(p.name + ' 花 2 金重抽 ' + p.hand.length + ' 张牌');
    } else if (m.action === 'swap' && !p.swapped) {
      const i = p.hand.findIndex((c) => c.uid === m.uid);
      if (i < 0) return;
      p.swapped = true;
      broadcastLog(p.name + ' 弃掉 ' + p.hand[i].name + '，随机补 1 张');
      p.hand[i] = makeCard(drawBase(ids, p.maxMana));
    } else return;
  }
  emit('change');
}
export { deskAction };
