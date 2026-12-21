import { scorePlay } from './highlights.js';
import { game } from '../session.js';
import { enemy, side } from '../game/match.js';
import { emit } from './events.js';

function logCard(before, actor, cardName, cost, summary, card, recipient, primary) {
  const changes = [],
    impacts = [];
  let hit = false,
    gain = false,
    ko = false;
  game.match.players.forEach((p, i) => {
    const old = before[i],
      effects = [],
      delta = {};
    const diff = (key, name) => {
      const d = Math.round((p[key] - old[key]) * 10) / 10;
      if (d) delta[key] = d;
      if (d) effects.push(name + (d > 0 ? '+' : '') + d);
    };
    if (p.hp !== old.hp) delta.hp = p.hp - old.hp;
    if (p.hp !== old.hp)
      effects.push(
        '心态 ' + old.hp + '→' + p.hp + '（' + (p.hp > old.hp ? '+' : '') + (p.hp - old.hp) + '）',
      );
    diff('shield', '盾');
    const blocked = (p.absorbed || 0) - (old.absorbed || 0);
    if (blocked) delta.absorbed = blocked;
    if (blocked) effects.push('护盾吸收 ' + blocked);
    diff('poisonStacks', '加班');
    diff('todo', '待办');
    diff('cover', '顶班');
    diff('defer', '可延后');
    diff('debt', '压力');
    if (p.quiet !== old.quiet) delta.quiet = p.quiet ? 1 : -1;
    if (p.quiet !== old.quiet) effects.push(p.quiet ? '开启免打扰' : '免打扰消耗');
    diff('nextManaLoss', '锁费');
    if (old.handCount !== p.hand.length) effects.push('手牌 ' + old.handCount + '→' + p.hand.length);
    if (p.hp < old.hp || p.shield < old.shield) hit = true;
    if (p.hp > old.hp || p.shield > old.shield) gain = true;
    if (old.hp > 0 && p.hp <= 0) {
      ko = true;
      effects.push('已淘汰');
    }
    if (Object.keys(delta).length) impacts.push({ id: p.id, delta });
    if (effects.length)
      changes.push((game.size ? side(p.team) + ' ' : '') + p.name + ' ' + effects.join(' '));
  });
  const affected = game.match.players.filter(
    (p, i) =>
      [
        'hp',
        'shield',
        'poisonStacks',
        'nextManaLoss',
        'trapDmg',
        'debt',
        'defer',
        'quiet',
        'cover',
      ].some((k) => p[k] !== before[i][k]) && p !== actor,
  );
  if (
    primary &&
    !affected.includes(primary) &&
    (primary.hand.length !== before[game.match.players.indexOf(primary)].handCount ||
      card.poison ||
      card.manaLock ||
      card.discardOpp ||
      card.steal ||
      card.swapShield ||
      card.shatterShield ||
      card.shieldBash ||
      card.transferPoison)
  )
    affected.push(primary);
  if (card.isAoe)
    before.forEach((p, i) => {
      if (p.hp > 0 && enemy(actor, p) && !affected.includes(game.match.players[i]))
        affected.push(game.match.players[i]);
    });
  if ((card.heal || card.upHeal) && !affected.includes(recipient)) affected.push(recipient);
  if (!affected.length && !card.groupHeal) affected.push(actor);
  if (card.groupHeal)
    before.forEach((p, i) => {
      if (p.hp > 0 && !enemy(actor, p) && !affected.includes(game.match.players[i]))
        affected.push(game.match.players[i]);
    });
  const route =
    (card.groupHeal && card.isAoe
      ? '群攻＋群疗 · '
      : card.groupHeal
        ? '群疗 · '
        : card.isAoe
          ? '群攻 · '
          : affected.length > 1
            ? '多目标 · '
            : '') + affected.map((p) => (p === actor ? '自己' : p.name)).join('、');
  scorePlay(actor, game.match.players, before);
  game.match.fx = {
    aim: game.match.players.indexOf(
      card.groupHeal && !card.isAoe ? actor : card.heal && !card.dmg ? recipient : primary,
    ),
    chain: actor.cardsPlayedThisTurn,
    talent: actor.cardsPlayedThisTurn === 1 && actor.hp > 0,
    seq: (game.match.fx?.seq || 0) + 1,
    from: game.match.players.indexOf(actor),
    to: affected.map((p) => game.match.players.indexOf(p)),
    route,
    delta: game.match.players.map((p, i) => p.hp - before[i].hp),
  };
  // Optional public metadata lets clients render the same play in different languages.
  // Never serialize a player or hand in the event.
  const person = (p) => ({ id: p.id, name: p.name, bot: !!p.isBot });
  const event = {
    type: 'card.play',
    actor: person(actor),
    impacts,
    side: game.size ? side(actor.team) : '',
    cardId: card.id,
    card: cardName,
    star: card.star,
    cost,
    targets: affected.map(person),
    scope: card.groupHeal
      ? card.isAoe
        ? 'both'
        : 'heal'
      : card.isAoe
        ? 'aoe'
        : affected.length > 1
          ? 'multi'
          : 'single',
  };
  // Pin the exact report row even when further status/turn logs arrive.
  if (game.match.afterTutorial) {
    game.match.lastCard.reportIndex = game.match.reports?.length ?? 0;
    // Utility cards can draw and refund their cost with no net stat changes.
    event.remaining = { hand: actor.hand.length, mana: actor.mana };
  }
  cardName += ' → ' + route;
  broadcastLog(
    (game.size ? side(actor.team) + ' ' : '') + actor.name + ' · ' + cardName + '（' + cost + ' 费）',
    ko ? 'ko' : hit ? 'hit' : gain ? 'gain' : 'play',
    changes.join(' ｜ ') || summary.split('】').slice(1).join('】').replace(/^，/, ''),
    event,
  );
}

function broadcastLog(text, kind, details = '', event) {
  if (!game.match) return;
  kind =
    kind ||
    (/淘汰|出局/.test(text)
      ? 'ko'
      : /离线|房主/.test(text)
        ? 'net'
        : /激活|升星/.test(text)
          ? 'aug'
          : /轮到/.test(text)
            ? 'turn'
            : /扣除|伤害/.test(text)
              ? 'hit'
              : 'note');
  const round = game.match.roundNum;
  const row = { text, kind, round, details, ...(event ? { event } : {}) };
  (game.match.reports ??= []).push(row);
  emit('report', row);
}
export { broadcastLog, logCard };
