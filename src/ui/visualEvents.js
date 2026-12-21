// Keep only public seat values and our own card identities. Snapshots may mutate in place.
export function visualTracker() {
  let previous;
  return (g, me, restore = false) => {
    const old = previous;
    const next = {
      game: g.game,
      round: g.roundNum,
      seq: g.fx?.seq ?? 0,
      gesture: g.gesture?.seq ?? 0,
      seats: g.players.map((p) => ({
        id: p.id,
        hp: p.hp,
        shield: p.shield,
        rage: p.rage,
        absorbed: p.absorbed || 0,
        ot: p.poisonStacks || 0,
        surrendered: p.surrendered,
      })),
      owner: me?.id,
      exchange: me?.exchange?.seq ?? 0,
      hand: me?.hand.map((c) => ({ uid: c.uid, star: c.star })) ?? [],
    };
    const same = old?.game === next.game && !!old;
    if (same && (next.gesture < old.gesture || next.seq < old.seq || next.round < old.round))
      return null;
    previous = next;
    if (!same || restore) return null;
    const play = next.seq > old.seq ? g.fx : null;
    const changes = [];
    next.seats.forEach((p, i) => {
      const before = old.seats[i];
      if (!before || p.id !== before.id) return;
      const hp = p.hp - before.hp,
        shield = p.shield - before.shield;
      const rage = p.rage && !before.rage;
      if (p.surrendered) return;
      const absorbed = p.absorbed - before.absorbed,
        overtime = Math.round((p.ot - before.ot) * 10) / 10;
      if (hp || shield || rage || absorbed || overtime)
        changes.push({
          i,
          ...(overtime ? { overtime } : {}),
          ...(absorbed ? { absorbed } : {}),
          hp,
          shield,
          broken: before.shield > 0 && p.shield === 0,
          rage,
        });
    });
    const stars = [],
      draws = [];
    if (me && old.owner === me.id)
      next.hand.forEach((c, i) => {
        if (c.star === 1 && !old.hand.some((x) => x.uid === c.uid)) draws.push(i);
        if (c.star === 2 && !old.hand.some((x) => x.uid === c.uid && x.star === 2)) stars.push(i);
      });
    const exchange =
      old.owner === next.owner && next.exchange > old.exchange && draws.length && !play
        ? me.exchange.kind
        : null;
    const gesture = next.gesture > old.gesture ? g.gesture : null;
    return play || gesture || changes.length || stars.length || draws.length
      ? {
          play,
          changes,
          stars,
          draws,
          ...(exchange ? { exchange } : {}),
          ...(gesture ? { gesture } : {}),
        }
      : null;
  };
}
