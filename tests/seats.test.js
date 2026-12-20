import assert from 'node:assert/strict';
import test from 'node:test';
import { fillSeats, botsNeeded } from '../src/game/seats.js';

const people = Array.from({ length: 10 }, (_, i) => ({ id: 'p-' + i, deck: 'fit' }));

test('各人数的真人席位不变，房间按钮和实际 AI 数一致，补位不写回大厅', () => {
  for (const size of [1, 2, 3, 4, 5, 6]) {
    const capacity = size === 6 ? 6 : size * 2;
    for (let n = 1; n <= capacity; n++) {
      const humans = Object.freeze(people.slice(0, n));
      const seats = fillSeats(humans, { size, coop: false });
      assert.deepEqual(seats.slice(0, n), humans);
      assert.equal(seats.length, capacity);
      assert.equal(seats.filter((p) => p.isBot).length, botsNeeded(size, n));
      assert.equal(new Set(seats.map((p) => p.id)).size, capacity);
      assert.equal(new Set(seats.slice(n).map((p) => p.name)).size, capacity - n);
      assert.ok(seats.slice(n).every((p) => p.name.startsWith('AI ') && p.name !== 'AI 终审总监'));
    }
  }
});

test('挑战 AI BOSS 保留主位，切换到普通模式不残留总监', () => {
  for (const n of [1, 3, 5]) {
    const seats = fillSeats(people.slice(0, n), { size: 6, coop: true });
    assert.equal(seats.length, 6);
    assert.equal(seats[5].name, 'AI 终审总监');
    assert.equal(seats.filter((p) => p.isBot).length, 6 - n);
  }
  const players = people.slice(0, 1);
  assert.deepEqual(fillSeats(players, { size: 3, coop: true }), fillSeats(players, { size: 3 }));
});

test('自由乱斗房单人补一个对手，多人不补，快速 AI 局保留自选人数', () => {
  const room = { size: 0 };
  assert.equal(fillSeats(people.slice(0, 1), room).length, 2);
  assert.deepEqual(fillSeats(people.slice(0, 3), room), people.slice(0, 3));
  assert.equal(fillSeats(people.slice(0, 1), room, 8).length, 8);
});
