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
    };
    const old = previous;
    if (old?.game === g.game && old.id === state.id && (state.seq < old.seq || state.round < old.round))
      return [];
    previous = state;
    if (restore) return [];
    if (!old || old.game !== state.game || state.id !== old.id)
      return turn && !state.seq && state.round === 1 ? ['turn'] : [];
    const cues = [];
    if (state.seq > old.seq) cues.push('card');
    if (state.hp < old.hp) cues.push('hit');
    if (state.merges > old.merges) cues.push('merge');
    if (
      state.seq > old.seq &&
      state.links > old.links &&
      g.players[g.fx.from]?.id === me?.id &&
      g.lastCard?.gymLink
    )
      cues.push('link');
    if (turn && !old.turn) cues.push('turn');
    if (!old.done && state.done && !cues.includes('link')) cues.push('finish');
    return cues;
  };
}
