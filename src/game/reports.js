import { cardScope } from './cardScope.js';
import { scorePlay } from './highlights.js';
import { game } from '../session.js';
import { enemy, side } from '../game/match.js';
import { emit } from './events.js';

// Public readout only. The snapshots stay in the resolver, never on the wire.
export function logTalent(actor, skill, before, capped) {
  const lines = [];
  game.match.players.forEach((p, i) => {
    const old = before[i],
      effects = [];
    if (p === capped) effects.push('加班已满');
    for (const [key, label] of [
      ['poisonStacks', '加班'],
      ['shield', '护盾'],
      ['hp', '心态'],
      ['mana', '咖啡因'],
      ['gold', '金币'],
      ['trapDmg', '反击陷阱'],
    ]) {
      const n = Math.round((p[key] - old[key]) * 10) / 10;
      if (n) effects.push(label + (n > 0 ? ' +' : ' ') + n);
    }
    const drawn = p.hand.length - old.handCount + (p.shiftNotes?.merges ?? 0) - old.merges;
    if (drawn) effects.push('抽 ' + drawn + ' 张');
    if (effects.length) lines.push((p === actor ? '自己' : p.name) + ' · ' + effects.join('、'));
  });
  const details = lines.join(' ｜ ') || '未产生变化';
  broadcastLog(actor.name + ' · 天赋 · ' + skill, 'aug', details);
  return { skill, details };
}

function logCard(before, actor, cardName, cost, summary, card, recipient, primary, report = {}) {
  const { players } = game.match;
  const result = report.priorRole ?? players;
  const changes = [],
    impacts = [];
  let hit = false,
    gain = false,
    ko = false;
  result.forEach((p, i) => {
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
    const handCount = p.handCount ?? p.hand.length;
    if (p.id === actor.id && report.priorRole) {
      // Show the amount restored, not the net after paying for the card.
      const refund = p.mana - old.mana + cost;
      if (refund > 0) {
        delta.mana = refund;
        effects.push('咖啡因 +' + refund);
      }
      if (report.draws) {
        delta.draw = report.draws;
        effects.push('抽 ' + report.draws + ' 张');
      }
    }
    if (old.handCount !== handCount && !delta.draw)
      effects.push('手牌 ' + old.handCount + '→' + handCount);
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
  // Route a play by its own recipients. Collateral effects (cover, traps,
  // stolen shields from Augments, etc.) can still have separate impact lines.
  const targets = new Set(report.randomTargets);
  const friends = before.filter((p) => p.hp > 0 && !enemy(actor, p));
  const { hit: aimed, allFoes, allies } = cardScope(card, before[players.indexOf(actor)], friends);
  // Random options can require a focus without actually rolling the aimed effect.
  if (primary && aimed && !card.options) targets.add(primary);
  if ((card.heal || (card.star === 2 && card.upHeal)) && recipient) targets.add(recipient);
  before.forEach((old, i) => {
    if (old.hp <= 0) return;
    if (enemy(actor, old) ? allFoes : allies) targets.add(players[i]);
    // Older callers without a settlement snapshot only supply before/after values.
    if (
      !report.priorRole &&
      players[i] !== actor &&
      (result[i].hp !== old.hp || result[i].shield !== old.shield)
    )
      targets.add(players[i]);
  });
  if (!targets.size) targets.add(actor);
  const affected = [...targets];
  const route =
    (card.groupHeal && allFoes
      ? '群攻＋群疗 · '
      : card.groupHeal
        ? '群疗 · '
        : allFoes
          ? '群攻 · '
          : affected.length > 1
            ? '多目标 · '
            : '') + affected.map((p) => (p === actor ? '自己' : p.name)).join('、');
  scorePlay(actor, game.match.players, before);
  game.match.fx = {
    ...(report.talent ? { talentDetail: report.talent } : {}),
    aim:
      affected.length === 1
        ? players.indexOf(affected[0])
        : game.match.players.indexOf(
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
      ? allFoes
        ? 'both'
        : 'heal'
      : allFoes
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
