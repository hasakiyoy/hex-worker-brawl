// Original blue takeaway cup. The lightning bolt belongs to the game's title mark.
export const cup = `<svg viewBox="0 0 80 106" class="takeaway" aria-hidden="true"><path fill="#0b1f4f" d="M8 19h64l-9 79q-23 10-46 0z"/><path fill="#f4faff" d="M11 20h58l-8 76q-21 8-42 0z"/><path fill="#1755e8" d="M12 30l55 1-5 52q-22 7-45 0z"/><path fill="#6cd7ff" d="M15 48l20-16h13L16 58zm47 21L46 85h8l8-7z"/><path fill="#0a2374" opacity=".32" d="M53 21h15l-8 75-13 2z"/><circle cx="40" cy="57" r="18" fill="white"/><path fill="#1445cd" d="M38 43h11l-7 11h8L33 72l4-12h-8z"/><path fill="#103ab5" stroke="#081a55" stroke-width="2" d="M5 24V13l6-1 2-7Q39 0 67 5l2 7 6 1v11Q40 30 5 24Z"/><ellipse cx="40" cy="7" rx="25" ry="3" fill="#6ad7ff"/><path stroke="#94e8ff" fill="none" stroke-width="3" d="M8 16q31 5 64 0"/></svg>`;
export const paper = `<svg viewBox="0 0 64 64" aria-hidden="true"><path fill="#fffdf1" stroke="#19254e" stroke-width="3" d="M9 19 27 5l24 7 9 22-12 21-24 3L5 41Z"/><path fill="#b0bdd8" d="m9 39 13-7-2-15 14 20 18-14-6 18-20 15zm15-27 14 9 10-8-7 17z"/><path fill="none" stroke="#6478a9" stroke-width="2" d="m10 22 14 6 19 21m-13-9 26-6M24 54l5-13"/></svg>`;

// Desk props share the navy ink and bright highlights used by the takeaway cup.
const sticker = (drawing) =>
  '<svg viewBox="0 0 80 80" aria-hidden="true" fill="none" stroke="#19162e" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">' +
  drawing +
  '</svg>';
const petals = (color) =>
  Array.from(
    { length: 5 },
    (_, i) =>
      '<ellipse cx="40" cy="22" rx="12" ry="15" fill="' +
      color +
      '" transform="rotate(' +
      i * 72 +
      ' 40 40)"/>',
  ).join('');
export const flower = (color) =>
  sticker(
    petals(color) +
      '<circle cx="40" cy="40" r="11" fill="#ffdb52"/><path d="M35 37h3" stroke="#fffbe5"/>',
  );
export const yolk = sticker(
  '<path fill="#fff5c8" fill-opacity=".94" d="M5 35Q0 23 18 22Q28 24 31 12C36 1 46 7 49 17Q54 22 65 16C78 12 79 29 69 34Q60 36 64 51Q66 65 57 62Q52 60 52 51C48 43 41 49 42 60V69C42 79 32 77 32 69V50C31 42 22 45 21 52Q19 65 12 59Q8 55 12 46Q16 40 5 35Z" stroke="#ffc469" stroke-width="1.5"/><ellipse cx="38" cy="31" rx="15" ry="13" fill="#ffad13" stroke="#ee7b19"/><path d="M30 29Q31 24 36 24" stroke="white" stroke-width="4"/>',
);
export const coin = sticker(
  '<circle cx="40" cy="40" r="34" fill="#e78225"/><circle cx="40" cy="36" r="31" fill="#ffde62"/><circle cx="40" cy="36" r="22" stroke="#f19929" stroke-width="5"/><path fill="#fff8b3" stroke="#e99026" d="m40 18 5 13 13 5-13 5-5 13-5-13-13-5 13-5Z"/><path stroke="#fff" d="m17 24 8-9"/>',
);
export const sheet = sticker(
  '<path fill="#fffcdb" d="M17 7H51L65 21V73H17Z"/><path fill="#b5dbea" d="M51 7V21H65"/><path d="M26 25h13M26 35h29M26 43h24" stroke="#737a9b"/><path d="M39 59h17" stroke="#e04a59" stroke-width="5"/>',
);
export const giftArt = Object.freeze({
  coffee: cup,
  pan: sticker(
    '<path fill="#39394e" d="m49 37 21-25Q79 6 77 19L54 44Z"/><path d="m61 31 12-14" stroke="#c87844" stroke-width="6"/><path fill="#101120" d="M5 47Q4 33 31 31T60 47L55 62Q31 79 9 61Z"/><ellipse cx="32" cy="44" rx="28" ry="16" fill="#555970"/><ellipse cx="32" cy="45" rx="22" ry="11" fill="#1a1b28"/><path d="M14 44q4-7 17-7" stroke="#b9cfff"/><path d="M26 62h14" stroke="#6d7590"/>',
  ),
  brief: sticker(
    '<path fill="#6d99da" d="M4 19 52 6 71 61 18 76Z"/><path fill="#ffba54" d="M23 5 73 14 64 73 14 65Z"/><path fill="#fffcf0" d="M15 12H53L64 23V70H15Z"/><path fill="#a2d4ff" d="M53 12v12h11"/><path stroke="#627493" d="M24 26h17M24 36h31M24 45h21"/><circle cx="51" cy="56" r="12" fill="#f45163"/><path d="M51 50v6m0 5v.2" stroke="#fff"/>',
  ),
  flowers: sticker(
    '<path d="M39 69 8 32Q33 27 38 51Q43 27 72 33Z" fill="#53d799"/><path fill="#ffc387" d="M14 38 62 40 44 74H32Z"/><g transform="translate(0 -10) scale(.99)">' +
      petals('#ff83a5') +
      '<circle cx="40" cy="40" r="10" fill="#ffe055"/></g><path d="m38 60-13-5v13l13-6 14 7V54Z" fill="#ea416f"/>',
  ),
  egg: sticker(
    '<path fill="#ffc778" d="M40 5C53 5 66 32 66 49A26 25 0 0 1 14 49C14 32 27 5 40 5Z"/><path fill="#fff2c6" stroke="none" d="M34 11C21 19 5 60 34 65Q56 70 58 44C56 22 47 6 34 11Z"/><path d="M25 32q2-10 8-13" stroke="white" stroke-width="6"/><path d="m14 49 15-8 9 10 10-8 7 5 10-8" stroke="#b67442"/>',
  ),
  envelope: sticker(
    '<rect x="15" y="10" width="50" height="64" rx="7" fill="#dd334e"/><path fill="#ff6558" d="M15 28Q40 52 65 28V16Q65 9 58 9H22Q15 9 15 16Z"/><circle cx="40" cy="37" r="12" fill="#ffdc53"/><path fill="#fff6a6" stroke="#e48017" d="m40 29 7 8-7 8-7-8Z"/><path d="M22 17h22" stroke="#ffbea0"/>',
  ),
  fish: sticker(
    '<path fill="#3abfcb" d="M23 36 5 19Q1 40 5 61L24 46M28 33Q24 9 40 14L53 26M36 51Q29 75 56 55"/><path fill="#78ecf3" d="M16 40Q44 2 74 40Q44 78 16 40Z"/><path fill="#dcfffa" stroke="none" d="M25 45Q47 52 70 41Q51 66 25 45Z"/><path fill="#4dafc6" d="M40 43Q21 35 30 51Z"/><circle cx="56" cy="35" r="4" fill="#26213b"/><path d="M62 44q3 4 6 0M35 31l8-3" stroke="#30588a"/>',
  ),
  award: sticker(
    '<path d="M26 42 16 74l15-7 6 9 6-34M53 42 64 74l-15-7-6 9-6-34" fill="#ed4167"/><path fill="#ffb337" d="m40 3 8 6 11-1 3 10 8 7-4 10 1 11-11 3-6 9-10-3-10 3-6-9-11-3 1-11-4-10 8-7 3-10 11 1Z"/><circle cx="40" cy="30" r="19" fill="#fff07b"/><path d="m40 16 4 9 10 2-7 7 2 9-9-5-9 5 2-9-7-7 10-2Z" fill="#ff9c35" stroke-width="2"/>',
  ),
  paper,
});
