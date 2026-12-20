// Reserved server-side adapters. A platform verifier must validate a ticket with
// the platform and return {subject, name}. Do not use a client-supplied subject.
export function verifiedLogin({ steam, taptap, test } = {}) {
  const adapters = new Map([
    ['steam', steam],
    ['taptap', taptap],
    ['test', test],
  ]);
  return async (provider, ticket) => {
    const verify = adapters.get(provider);
    if (!verify || typeof ticket !== 'string' || !ticket) return null;
    const result = await verify(ticket);
    const subject = result?.subject;
    if (typeof subject !== 'string' || !subject.trim() || subject.length > 256) return null;
    if (provider === 'steam' && !/^[0-9]{17}$/.test(subject)) return null;
    const name =
      typeof result.name === 'string' &&
      result.name.trim().length <= 10 &&
      !/[<>\p{Cc}\p{Cs}\p{Cf}]/u.test(result.name)
        ? result.name.trim()
        : '';
    return { provider, subject, name: name || 'Player' };
  };
}
