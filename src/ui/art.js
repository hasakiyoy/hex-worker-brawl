import { expression } from './expressions.js';
import { roleOf, roles } from '../data/roles.js';
import { escapeHtml } from './dom.js';

const crew = new URL('../../assets/crew12.webp', import.meta.url).href;

export function portrait(player, mood = player.hp <= 0 ? 'loss' : '') {
  const i = roles.indexOf(roleOf(player));
  const x = -(i % 4) * 100,
    y = -Math.floor(i / 4) * 100;
  const crown = player.boss
    ? '<path d="M27 6l12 7 11-11 11 11 12-7-5 17H32Z" fill="#ffda53" stroke="#381c28" stroke-width="3" stroke-linejoin="round"/>'
    : '';
  return `<svg class="crewCut" data-role="${roles[i].id}" data-index="${i}" viewBox="0 0 100 100" aria-hidden="true"><g class="crewBody"><image href="${crew}" x="${x}" y="${y}" width="400" height="300"/>${mood ? expression(i, mood) : ''}${crown}</g></svg>`;
}

// Cell order in stickers.webp. Preserve original art in match data and reports.
const icons = [
  '🔕',
  '🏋️',
  '📆',
  '🪴',
  '📥',
  '📋',
  '🧯',
  '🛡️',
  '📡',
  '📝',
  '🎧',
  '☕',
  '🚪',
  '🏅',
  '🏆',
  '🍽️',
  // special.webp, 6 × 6.
  '💎',
  '🌌',
  '🪩',
  '🔮',
  '🌠',
  '🪽',
  '🎲',
  '🎪',
  '🃏',
  '🌀',
  '🧿',
  '🌪️',
  '🌈',
  '☀️',
  '🎡',
  '🧪',
  '🎯',
  '🎁',
  '💫',
  '🪐',
  '🎟️',
  '🎰',
  '📦',
  '🪄',
  '🛸',
  '🎳',
  '🌟',
  '🚀',
  '🥠',
  '🥫',
  '🍄',
  '🍿',
  '🚾',
  '📱',
  '📢',
  '🔥',
];
// Row-major cells of transit.webp, one-based commute card numbers.
const transit = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 11, 2, 5, 2, 10, 11, 13, 3, 9, -1, 4, 13, 14, 2, 15,
];
export function stickerIndex(card) {
  if (card.deck === 'commute') {
    const cell = transit[Number(card.id?.split('_')[1]) - 1];
    if (cell >= 0) return icons.length + cell;
  }
  return card.id === 'fit_1' ? 1 : icons.indexOf(card.art);
}
// The full-bleed comic panels are for faces only. Action effects keep their transparent sprites.
export const panels = [
  'day_off',
  'fit_1',
  'day_push',
  'day_clear',
  'day_task',
  'day_in',
  'combo_jab',
  'friday_req',
  'commute_12',
  'commute_20',
  'commute_28',
  'office_127',
];
export function faceArt(card) {
  const i = panels.indexOf(card.id);
  if (i < 0) return cardArt(card);
  return (
    '<span class="comicPanel" aria-hidden="true" style="background-position:' +
    (i % 3) * 50 +
    '% ' +
    (Math.floor(i / 3) * 100) / 3 +
    '%"></span>'
  );
}
export function cardArt(card) {
  const i = stickerIndex(card);
  if (i >= icons.length) {
    const n = i - icons.length;
    return `<span aria-hidden="true" class="inkSticker transit" style="background-position:${((n % 4) * 100) / 3}% ${(Math.floor(n / 4) * 100) / 3}%"></span>`;
  }
  const side = i < 16 ? 4 : 6,
    slot = i < 16 ? i : i - 16;
  return i < 0
    ? escapeHtml(card.art || '✦')
    : `<span aria-hidden="true" class="inkSticker${i >= 16 ? ' special' : ''}" style="background-position:${((slot % side) * 100) / (side - 1)}% ${(Math.floor(slot / side) * 100) / (side - 1)}%"></span>`;
}
export function frame(card) {
  return ['prism', 'chaos'].includes(card.rarity)
    ? card.rarity
    : card.cost === 10
      ? 'ultimate'
      : 'standard';
}
