// Original vector desk accessories. The painted scene supplies the coffee and light.
export const deskPad = `<div class="workRail"><i class="stitches"></i>
<svg class="keypad" viewBox="0 0 132 52">
 <rect x="1" y="2" width="130" height="49" rx="6" fill="#a5bdd5" stroke="#192136" stroke-width="2"/>
 <rect x="4" y="4" width="124" height="42" rx="4" fill="#54617f"/>
 ${Array.from({ length: 4 }, (_, r) => Array.from({ length: 12 }, (_, i) => (r === 3 && i > 2 && i < 9 ? '' : '<rect x="' + (7 + i * 10) + '" y="' + (6 + r * 10) + '" width="' + (r === 3 && i === 2 ? 68 : 8) + '" height="7" rx="1.5" fill="' + (!i && !r ? '#ff8561' : i === 11 && r === 2 ? '#ffdd6f' : '#eef6f8') + '"/>')).join('')).join('')}
</svg>
<svg class="memoPad" viewBox="0 0 72 78">
 <path d="M6 11H65V74H6Z" fill="#ffaf67" stroke="#32233a" stroke-width="2"/>
 <path d="M4 7H64V54L50 69H4Z" fill="#fff095" stroke="#392743" stroke-width="2"/>
 <path d="M50 69V54H64" fill="#e2b146"/><path d="M21 2H46V13H21Z" fill="#87ddd2"/>
 <path d="M12 25l3 4 7-8m-10 18 3 4 7-8m-10 19 3 4 7-8" fill="none" stroke="#ec6353" stroke-width="3"/>
 <path d="M28 26h24M28 40h20M28 54h13" stroke="#82605b" stroke-width="3"/>
</svg></div>`;
