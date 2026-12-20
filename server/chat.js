import { chatSeats, validateText } from '../src/data/chatRules.js';

// Team packets stay encrypted. Derive the allowed addressees from this room,
// even for the host, and relay only the copy for each live recipient.
export function relay(r, m, a, send) {
  const seats = chatSeats(r.members, r.game);
  const from = seats.find((x) => x.id === m.id);
  const reject = (reason) => send(m.ws, { type: 'error', text: reason });
  if (a.type === 'REQ_CHAT') {
    if (a.channel !== 'all') return;
    const error = validateText(a.text) || r.limit(m.id, a.text);
    if (error) return reject(error);
    if (a.mention && !seats.some((s) => s.id === a.mention)) return reject('提及的玩家已离开');
    for (const x of r.members)
      send(x.ws, {
        type: 'CHAT',
        senderId: m.id,
        sender: from.name,
        isSpec: from.spectator,
        text: a.text.trim(),
        quick: a.quick === true,
        mention: a.mention || null,
      });
    return;
  }
  const team = seats.filter((s) => s.team === from.team);
  const scope = JSON.stringify([r.code, r.game.match?.game ?? 'lobby', from.team]);
  if (
    !from.team ||
    scope !== a.scope ||
    team.length < 2 ||
    !Array.isArray(a.copies) ||
    team.length !== a.copies.length
  )
    return reject('小队已变化，请重新发送');
  const copies = team.map((s) => a.copies.find((c) => c?.to === s.id));
  if (
    copies.some(
      (c) =>
        !c ||
        typeof c.iv !== 'string' ||
        c.iv.length !== 16 ||
        typeof c.data !== 'string' ||
        c.data.length > 2048,
    )
  )
    return reject('小队消息无效');
  const error = r.limit(m.id);
  if (error) return reject(error);
  for (const { to, iv, data } of copies)
    send(r.members.find((x) => x.id === to).ws, {
      type: 'TEAM_CHAT',
      scope,
      senderId: m.id,
      copy: { to, iv, data },
    });
}
