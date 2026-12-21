import { emit } from './events.js';
import { game } from '../session.js';
import { broadcastLog } from './reports.js';
import { applyInstantAugBonus, drawBase, makeCard, rollSingleAugment } from './cards.js';
import { runBotStep } from './bots.js';

function deskAction(m) {
  if (!game.match || game.match.winnerId || game.match.game !== m.game) return;
  const p = game.match.players.find((x) => x.id === m.playerId);
  if (!p || p.hp <= 0 || p.isBot || p.generation !== m.gen) return;
  const active = p === game.match.players[game.match.activeIdx];
  if (m.action === 'auto') {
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
    if (!active || p.auto || !p.hand.length || game.match.roundNum !== m.round) return;
    const ids = p.hand.map((c) => c.id);
    if (m.action === 'shuffle' && p.gold >= 2) {
      p.gold -= 2;
      p.hand = p.hand.map(() => {
        const c = drawBase(ids, p.deck, p.maxMana);
        ids.push(c.id);
        return makeCard(c);
      });
      broadcastLog(p.name + ' 花 2 金重抽 ' + p.hand.length + ' 张牌');
    } else if (m.action === 'swap' && !p.swapped) {
      const i = p.hand.findIndex((c) => c.uid === m.uid);
      if (i < 0) return;
      p.swapped = true;
      broadcastLog(p.name + ' 弃掉 ' + p.hand[i].name + '，随机补 1 张');
      p.hand[i] = makeCard(drawBase(ids, p.deck, p.maxMana));
    } else return;
  }
  emit('change');
}
export { deskAction };
