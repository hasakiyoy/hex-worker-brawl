import { roleOf, roles } from '../data/roles.js';
import { escapeHtml } from './dom.js';

const crew = new URL('../../assets/crew12.webp', import.meta.url).href;

export function portrait(player) {
  const i = roles.indexOf(roleOf(player));
  const x = -(i % 4) * 100,
    y = -Math.floor(i / 4) * 100;
  const crown = player.boss
    ? '<path d="M27 6l12 7 11-11 11 11 12-7-5 17H32Z" fill="#ffda53" stroke="#381c28" stroke-width="3" stroke-linejoin="round"/>'
    : '';
  return `<svg class="crewCut" viewBox="0 0 100 100" aria-hidden="true"><image href="${crew}" x="${x}" y="${y}" width="400" height="300"/>${crown}</svg>`;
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
export function stickerIndex(card) {
  return card.id === 'fit_1' ? 1 : icons.indexOf(card.art);
}
export function cardArt(card) {
  const i = stickerIndex(card);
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
