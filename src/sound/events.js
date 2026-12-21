// Observe authoritative changes, not CSS effects, log strings or card clicks.
// A snapshot advances the cursor silently. Old frames cannot retrigger a link.
export function cueTracker() {
  let previous;
  return (g, me, turn, restore = false) => {
    const state = {
      game: g.game,
      id: me?.id,
      seq: g.fx?.seq ?? 0,
      hp: me?.hp,
      links: me?.shiftNotes?.links ?? 0,
      merges: me?.shiftNotes?.merges ?? 0,
      turn,
      done: !!g.winnerId,
      round: g.roundNum,
      raid: g.players.some((p) => p.boss)
        ? g.players.map((p) => ({
            hp: p.hp,
            shield: p.shield,
            poison: p.poisonStacks,
            lock: p.nextManaLoss,
            rage: p.rage,
          }))
        : null,
    };
    const old = previous;
    if (old?.game === g.game && old.id === state.id && (state.seq < old.seq || state.round < old.round))
      return [];
    previous = state;
    if (restore) return [];
    if (!old || old.game !== state.game || state.id !== old.id)
      return turn && !state.seq && state.round === 1 ? ['turn'] : [];
    const cues = [];
    if (state.seq > old.seq)
      cues.push(g.fx.sweep ? 'sweep' : g.lastCard?.id === 'office_127' ? 'punch' : 'card');
    if (state.hp < old.hp) cues.push('hit');
    if (state.merges > old.merges) cues.push('merge');
    if (
      state.seq > old.seq &&
      state.links > old.links &&
      g.players[g.fx.from]?.id === me?.id &&
      g.lastCard?.gymLink
    )
      cues.push('link');
    if (state.raid && old.raid) {
      const changed = (fn) => state.raid.some((p, i) => fn(p, old.raid[i]));
      if (changed((p, q) => p.rage && !q.rage)) cues.push('rage');
      else if (!state.done && !cues.includes('sweep') && !cues.includes('link')) {
        if (changed((p, q) => !p.hp && q.hp)) cues.push('ko');
        else if (changed((p, q) => p.lock > q.lock || p.poison > q.poison)) cues.push('curse');
        else if (changed((p, q) => p.hp > q.hp)) cues.push('heal');
        else if (changed((p, q) => p.shield > q.shield)) cues.push('guard');
      }
    }
    if (turn && !old.turn) cues.push('turn');
    if (!old.done && state.done && !cues.includes('link')) {
      const winner = g.players.find((p) => p.id === g.winnerId);
      cues.push(!state.raid || !me || !winner ? 'finish' : winner.team === me.team ? 'win' : 'lose');
    }
    return cues;
  };
}
