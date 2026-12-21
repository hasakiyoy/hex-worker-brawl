// Public, cosmetic counters only. Ignore self-costs, overkill and overheal.
export function scorePlay(actor, players, before) {
  const line = (actor.highlights ??= { damage: 0, healing: 0 });
  players.forEach((p, i) => {
    const change = Math.max(0, p.hp) - Math.max(0, before[i].hp);
    if (p === actor || (actor.team && p.team === actor.team)) line.healing += Math.max(0, change);
    else line.damage += Math.max(0, -change);
  });
}
export function spotlight(players, champ) {
  if (!champ) return null;
  let best = null;
  for (const seat of players) {
    if (seat.surrendered || (seat !== champ && (!champ.team || seat.team !== champ.team))) continue;
    const { damage = 0, healing = 0 } = seat.highlights ?? {};
    const blocked = seat.absorbed || 0,
      total = damage + healing + blocked;
    if (total > (best?.total ?? 0)) best = { seat, damage, healing, blocked, total };
  }
  return best;
}
