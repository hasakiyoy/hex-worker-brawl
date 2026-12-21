import test from 'node:test';
import assert from 'node:assert/strict';
import { seatLayout } from '../src/ui/seating.js';

function check(players) {
  for (const viewer of [null, ...players]) {
    const seats = seatLayout(players, viewer);
    assert.equal(seats.length, players.length);
    const width = players.length <= 4 ? 24 : 15.3;
    for (const [i, { x, y }] of seats.entries()) {
      assert.ok(x >= width / 2 && x <= 100 - width / 2 && y >= 17 && y <= 83);
      for (const other of seats.slice(i + 1))
        assert.ok(Math.abs(other.x - x) >= width || Math.abs(other.y - y) >= 34, 'seat collision');
      if (players[i].boss) assert.deepEqual(seats[i], { x: 50, y: 19 });
      else if (players[i] === viewer) assert.ok(y > 50);
    }
  }
}
test('Both teams, solo players and spectators get non-overlapping seats without changing indices', () => {
  for (let n = 2; n <= 10; n++) {
    for (const team of n % 2 ? [false] : [true, false]) {
      const players = Array.from({ length: n }, (_, i) =>
        Object.freeze({ id: String(i), team: team ? (i % 2) + 1 : 0 }),
      );
      check(Object.freeze(players));
    }
  }
});
test('The director keeps the head of the table in both BOSS arrangements', () => {
  for (const idx of [0, 5]) {
    const players = Array.from({ length: 6 }, (_, i) => ({
      id: String(i),
      team: i === idx ? 2 : 1,
      boss: i === idx,
    }));
    check(players);
  }
});
