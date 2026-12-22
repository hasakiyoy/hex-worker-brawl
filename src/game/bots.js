import { canExecute } from './reflect.js';
import { waitForBot } from './speed.js';
import { game, net } from '../session.js';
import { forgePlan, getEffectiveCost } from './cards.js';
import { enemy } from './match.js';
import { executeCardPlay } from './combat.js';
import { executeForgeCard } from './actions.js';
import { executeEndTurn } from './turns.js';
export function runBotStep(botId, first = true) {
  if (game.match?.openingPending) return;
  const scheduledMatch = game.match,
    generation = game.match.players[game.match.activeIdx]?.generation;
  waitForBot(
    () => {
      if (
        scheduledMatch !== game.match ||
        game.match?.players[game.match.activeIdx]?.generation !== generation
      )
        return;
      if (!game.match || game.match.winnerId || net.mode === 'join') return;
      const bot = game.match.players[game.match.activeIdx];
      if (!bot || !(bot.isBot || bot.auto) || bot.id !== botId || bot.hp <= 0) return;

      // Spend the shield before forging or playing anything that might use it.
      const finisher = bot.hand.find(
        (c) =>
          c.executeShield &&
          getEffectiveCost(bot, c) <= bot.mana &&
          game.match.players.some((p) => enemy(bot, p) && canExecute(bot, c, p)),
      );
      const fCost = forgePlan(bot)?.cost ?? Infinity;
      if (
        !finisher &&
        !game.match.training &&
        bot.mana >= fCost &&
        bot.hand.some((c) => c.star === 1) &&
        (!fCost || Math.random() < 0.35)
      ) {
        executeForgeCard(botId);
        runBotStep(botId, false);
        return;
      }

      const playable = bot.hand.filter((c) => getEffectiveCost(bot, c) <= bot.mana);
      if (playable.length > 0) {
        playable.sort((a, b) => b.cost - a.cost);
        const card = finisher ?? playable[0];
        const aliveOpps = game.match.players.filter((p) => enemy(bot, p) && p.hp > 0);
        aliveOpps.sort((a, b) => a.hp - b.hp);
        const target = finisher ? aliveOpps.at(-1) : aliveOpps[0];
        const aid = game.match.players
          .filter((p) => p.hp > 0 && !enemy(bot, p))
          .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        executeCardPlay(botId, card.uid, target?.id, aid?.id);
        if (!game.match.winnerId && game.match.players[game.match.activeIdx] === bot)
          runBotStep(botId, false);
      } else {
        executeEndTurn(botId);
      }
    },
    scheduledMatch.training ? 800 : game.size === 6 ? (first ? 3000 : 2100) : 1400,
  );
}
