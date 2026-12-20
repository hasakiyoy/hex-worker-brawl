import { randomBytes } from 'node:crypto';
export function testProvider() {
  const tickets = new Map(
    ['A', 'B'].map((slot) => [
      randomBytes(32).toString('hex'),
      { provider: 'test', subject: slot, name: 'Player ' + slot },
    ]),
  );
  return {
    verify: (key) => tickets.get(key),
    print(port) {
      for (const [key, user] of tickets)
        console.log('TEST ' + user.subject + ' http://127.0.0.1:' + port + '/#login=' + key);
    },
  };
}
