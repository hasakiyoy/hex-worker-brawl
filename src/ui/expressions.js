// Eye centres and mouth positions in each 100-unit portrait cell, in role order.
const anchors = [
  [48, 49, 71, 55, 58, 64],
  [40, 52, 63, 47, 54, 65],
  [39, 55, 62, 49, 51, 62],
  [39, 42, 61, 37, 55, 53],
  [47, 48, 71, 44, 61, 58],
  [40, 46, 64, 40, 55, 54],
  [44, 44, 64, 51, 54, 59],
  [35, 46, 55, 37, 47, 52],
  [38, 49, 64, 41, 55, 57],
  [45, 47, 67, 43, 59, 56],
  [48, 41, 70, 46, 57, 55],
  [36, 51, 56, 44, 48, 58],
];
const star =
  '<path fill="#ffe54b" stroke="#6c3516" stroke-width="1.6" d="M0-10 3-3 10-2 5 3 6 10 0 6-6 10-5 3-10-2-3-3Z"/>';
export function expression(i, mood) {
  const [a, b, c, d, x, y] = anchors[i];
  const eye = (l, r, dir) =>
    `<g transform="translate(${l} ${r}) scale(${dir} 1)">${
      mood === 'win'
        ? star
        : mood === 'loss'
          ? '<path d="M-3 0v13" stroke="#6de4ff" stroke-width="5"/><path d="M-7 -1Q0 4 7 -2"/>'
          : '<path d="M-5 -5L5 0 -5 5" stroke="#fff1cd" stroke-width="8"/><path d="M-5 -5L5 0 -5 5"/>'
    }</g>`;
  const mouth =
    mood === 'win' ? 'M-8 -3H8Q1 12-8 -3Z' : mood === 'loss' ? 'M-6 3Q0-6 6 3' : 'M-7 2l4-4 4 4 4-4 3 3';
  return `<g class="faceMood" fill="none" stroke="#271731" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round">${eye(a, b, 1)}${eye(c, d, -1)}<g transform="translate(${x} ${y})"><ellipse rx="9.6" ry="6.8" fill="#ffd8bc" stroke="none"/><path d="${mouth}" stroke-width="2.2" fill="${mood === 'win' ? '#f35968' : 'none'}"/></g></g>`;
}
