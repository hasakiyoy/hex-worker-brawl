// Remote seats expose only a count. Never look at another player's card data.
const shield =
  '<svg aria-hidden="true" viewBox="0 0 16 16"><path fill="currentColor" d="M8 0 15 3v4q0 5-7 9Q1 12 1 7V3Z"/><path fill="#276897" d="M8 2.5 13 4.4V7q0 3.6-5 6.5Z"/></svg>';
const cards =
  '<svg aria-hidden="true" viewBox="0 0 18 16" fill="currentColor"><rect x="2" y="3" width="9" height="12" rx="1.5" transform="rotate(-16 6 9)"/><rect x="7" y="1" width="10" height="13" rx="2" stroke="#302139" stroke-width="1.5"/><path d="m12 4 2.5 3.5L12 11 9.5 7.5Z" fill="#664224"/></svg>';
export function seatStats(p) {
  const count = p.handCount ?? p.hand?.length ?? 0;
  return `<span class="seatSanity" title="心态">♥${p.hp}</span><span class="seatShield" title="护盾">${shield}${p.shield ?? 0}</span><span class="seatHand" title="手牌">${cards}${count}</span>`;
}
