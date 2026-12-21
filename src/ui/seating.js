// Rotate a copy so that UI order never changes server seat numbering.
export function nearArc(list, self) {
  const index = list.indexOf(self);
  if (index < 0) return list;
  const offset = (index - Math.floor(list.length / 2) + list.length) % list.length;
  return list.slice(offset).concat(list.slice(0, offset));
}

// Night has two straight banks of monitors. Review uses the ends and sides of a boardroom table.
// Each party faces the other across the long axis. The middle entry is the local seat.
const boardroom = {
  1: [[13, 50]],
  2: [
    [13, 22],
    [13, 78],
  ],
  3: [
    [32, 18],
    [10, 50],
    [32, 82],
  ],
  4: [
    [30, 18],
    [10, 29],
    [10, 71],
    [30, 82],
  ],
  5: [
    [24, 18],
    [41, 18],
    [9, 50],
    [41, 82],
    [24, 82],
  ],
};
function positionsFor(scene, n, raid, near) {
  if (scene === 'night') {
    const step = Math.min(24, 96 / n);
    const middle = n === 1 && !raid ? (near ? 33 : 67) : 50;
    return Array.from({ length: n }, (_, i) => [middle + (i - (n - 1) / 2) * step, near ? 81 : 19]);
  }
  if (scene === 'review') {
    if (raid)
      return near
        ? [
            [10, 29],
            [11, 72],
            [50, 81],
            [89, 72],
            [90, 29],
          ]
        : [[50, 19]];
    return (boardroom[n] || []).map(([x, y]) => [near ? x : 100 - x, y]);
  }
  // Parallel banks of desks leave the whole middle third for the play receipt.
  const gap = Math.min(32, 98 / n);
  return Array.from({ length: n }, (_, i) => [50 + (i - (n - 1) / 2) * gap, near ? 83 : raid ? 19 : 17]);
}

export function seatLayout(players, me, scene = 'day') {
  const positions = [];
  const boss = players.findIndex((p) => p.boss);
  const self = players.findIndex((p) => p.id === me?.id);
  const near = [],
    far = [];
  players.forEach((p, i) => {
    const front =
      boss >= 0 ? !p.boss : p.team ? p.team === (me?.team || 1) : i % 2 === Math.max(self, 0) % 2;
    (front ? near : far).push(i);
  });
  for (const side of [far, nearArc(near, self)]) {
    const layout = positionsFor(scene, side.length, boss >= 0, side !== far);
    side.forEach((i, j) => {
      const [x, y] = layout[j];
      positions[i] = { x, y };
    });
  }
  return positions;
}
