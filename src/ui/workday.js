import { cardArt } from './art.js';
import { shifts, shiftOf } from '../data/day.js';
import { game, net } from '../session.js';
import { el, escapeHtml } from './dom.js';

export function renderShifts(select) {
  const box = el('shiftBox');
  box.hidden = !!game.match || game.deck !== 'office' || net.isSpectator;
  if (box.hidden) return;
  const current = shiftOf(game);
  const options = {
    ...shifts,
    free: { title: '自由抽牌', time: '原牌池', icon: '🎲', tone: '#c9c6da' },
  };
  const expanded = box.querySelector('details')?.open;
  box.innerHTML = `<div class="pickTitle">今日安排<small>只影响职场起手和偶数轮摸牌</small></div>
 <div class="dayOptions">${Object.entries(options)
   .map(
     ([k, s]) =>
       `<button type="button" data-shift="${k}" style="--tone:${s.tone}" aria-pressed="${game.shift === k}"><small>${s.time}</small><span>${s.icon}</span>${s.title}</button>`,
   )
   .join('')}</div>
 ${
   current
     ? `<details style="--tone:${current.tone}" ${expanded ? 'open' : ''}><summary><span>${current.cue}</span> <b>牌效</b></summary>
 <p>${current.brief} 开局发下列 4 张，每个偶数轮的常规摸牌按顺序轮到其中一张。洗牌、弃补和其他摸牌仍走职场原池。</p>
 ${current.cards.map((c) => `<div><strong>${cardArt(c)} ${c.name} · ${c.cost} 费</strong> ${c.desc}</div>`).join('')}
 <p>顶班、免打扰、延后机会到自己下回合开始失效。顶班和延后只处理普通攻击伤害，每次最多生效一次。</p></details>`
     : '<p>按原职场牌池随机起手和摸牌。</p>'
 }`;
  box.onclick = (e) => {
    const b = e.target.closest('[data-shift]');
    if (b) select(b.dataset.shift);
  };
}
const hit = (c) => c.dmg || c.pierce || c.comboDmg;
const shield = (c) =>
  c.shield || ['day_cover', 'day_sync', 'day_clear', 'day_in', 'day_off'].includes(c.id);
const styleHints = {
  ot_king: ['救火流', hit, '补费并增伤'],
  fish_master: ['协作流', (c) => c.cost === 0, '低费叠盾'],
  kpi_vampire: ['救火流', hit, '用伤害回复'],
  blame_reflect: ['协作流', shield, '留盾反击'],
  coffee_iv: ['准点下班流', (c) => c.cost <= 1, '出牌回血'],
  ppt_storm: ['救火流', (c) => c.cost > 0, '首张减费'],
  auto_star: ['协作流', (c) => c.star === 1, '免费升星'],
  deadline_boom: ['救火流', (c) => hit(c) && c.cost >= 3, '高费增伤'],
  intern_luck: ['准点下班流', (c) => shield(c) || c.id === 'day_push', '交接补盾和手牌'],
  salary_thief: ['救火流', (c) => c.cost <= 1, '低费尝试偷盾'],
  cleanse_zen: ['准点下班流', shield, '净化配合防守'],
  big_pie: ['协作流', (c) => c.star === 1, '保留费用升星'],
  reserve: ['救火流', (c) => c.cost >= 2, '可用金币换掉高费牌'],
  vest: [
    '协作流',
    (c) => c.id === 'day_peer' || c.id === 'day_cover' || c.shieldBash || (c.deck === 'fit' && c.bonus),
    '用护盾支撑起手',
  ],
  stock: ['救火流', (c) => c.cost <= 1, '补牌后可先出低费'],
  health: ['准点下班流', (c) => c.selfHpCost || c.id === 'day_push', '提高心态容错'],
};
export function suggest(aug, p) {
  const [style, match, why] = styleHints[aug.id] || ['通用', () => false, '自由搭配'];
  const card = p.hand.find(match);
  const text = card
    ? '「' + escapeHtml(card.star === 2 ? card.upName : card.name) + '」' + why
    : '当前手牌无直接配合';
  return `<b>${style} · 建议</b><span>${text}</span>`;
}
