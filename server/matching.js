// Queue membership belongs to the connection. A ticket is consumed before a match starts.
export const waitMs = 120000;
export function partySize(size) {
  return size === 0 ? 10 : size === 6 ? 6 : size * 2;
}
export function matchmaking({ notify, launch, eligible, clock = Date.now }) {
  const pending = new Map();
  function remove(ws, reason) {
    const ticket = pending.get(ws);
    if (!ticket) return;
    pending.delete(ws);
    clearTimeout(ticket.timer);
    if (reason) notify(ws, { type: 'unqueue', reason });
    return ticket;
  }
  function update(size) {
    const now = clock(),
      waiting = [];
    for (const [ws, ticket] of pending) {
      if (ticket.until <= now) remove(ws, 'timeout');
      else if (!eligible(ws)) remove(ws, 'offline');
      else if (ticket.msg.size === size) waiting.push(ticket);
    }
    const needed = partySize(size);
    if (waiting.length === needed) {
      for (const { ws } of waiting) remove(ws);
      launch(waiting, size);
      return;
    }
    for (const { ws, until } of waiting)
      notify(ws, { type: 'queued', size, needed, count: waiting.length, remaining: until - now });
  }
  function cancel(ws, reason = 'cancel') {
    const ticket = remove(ws, reason);
    if (ticket) update(ticket.msg.size);
  }
  function join(ws, msg) {
    if (pending.has(ws)) return;
    const { size } = msg;
    if (!Number.isInteger(size) || size < 0 || size > 6)
      return notify(ws, { type: 'unqueue', reason: 'invalid' });
    const now = clock();
    for (const [other, t] of pending) {
      if (t.until <= now || !eligible(other)) remove(other, t.until <= now ? 'timeout' : 'offline');
      else if (ws.session?.id && other.session?.id === ws.session.id)
        return notify(ws, { type: 'unqueue', reason: 'duplicate' });
    }
    const timer = setTimeout(() => cancel(ws, 'timeout'), waitMs);
    timer.unref?.();
    pending.set(ws, { ws, msg, until: now + waitMs, timer });
    update(size);
  }
  return { join, cancel, has: (ws) => pending.has(ws) };
}
