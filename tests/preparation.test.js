import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newSelection, chooseJob, advanceSelection } from '../src/game/preparation.js';
import { roles } from '../src/data/roles.js';

test('Shared two-minute draft locks selected and random roles only once', () => {
  const phase = newSelection(100),
    a = {},
    b = {},
    watch = { isSpectator: true },
    bot = { isBot: true };
  const seats = [a, b, watch, bot];
  assert.equal(phase.until, 120100);
  assert(!chooseJob(watch, roles[0].id));
  assert(chooseJob(a, roles[0].id));
  assert(!advanceSelection(phase, seats, 120099));
  assert.equal(phase.startsAt, 0);
  assert(!advanceSelection(phase, seats, 120100));
  assert.equal(phase.startsAt, 123100);
  assert.equal(a.role, roles[0].id);
  assert(roles.some((r) => r.id === b.role));
  const frozen = b.role;
  assert(!advanceSelection(phase, seats, 123099));
  assert(advanceSelection(phase, seats, 123100));
  assert.equal(b.role, frozen);
  assert.equal(bot.role, undefined);
  assert.equal(watch.role, undefined);
});
test('Changing a role clears confirmation, duplicates allowed, no AI or spectator vote', () => {
  const phase = newSelection(0),
    a = { ready: true },
    b = { role: roles[1].id, ready: true };
  const seats = [a, b, { isBot: true }, { isSpectator: true }];
  chooseJob(a, b.role);
  assert(!a.ready);
  advanceSelection(phase, seats, 1000);
  assert.equal(phase.startsAt, 0);
  a.ready = true;
  advanceSelection(phase, seats, 2000);
  assert.equal(phase.startsAt, 5000);
  assert.equal(a.role, b.role);
});
