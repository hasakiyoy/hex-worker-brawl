import { game } from '../session.js';
import { el } from './dom.js';
import { statusOf } from '../data/day.js';
import { roleOf } from '../data/roles.js';
import { titleLabel } from '../data/identities.js';
import { themes } from '../data/decks.js';
import { bossRules, sweepDamage } from '../game/chief.js';

export function initStatus() {
  el('effects').onclick = () => {
    if (!game.match) return;
    el('statusDialog').showModal();
    renderStatus();
    el('statusDialog').scrollTop = 0;
  };
}
const effects = { shield: '护盾', poisonStacks: '加班', nextManaLoss: '蓝屏锁费', trapDmg: '反击陷阱' };
export function renderStatus() {
  if (!el('statusDialog').open) return;
  const { players, roundNum } = game.match;
  el('statusList').replaceChildren(
    ...[...players]
      .sort((a, b) => Number(b.boss) - Number(a.boss))
      .map((p) => {
        const row = document.createElement('article');
        function line(text, tag = 'div', className = '') {
          const node = document.createElement(tag);
          node.textContent = text;
          node.className = className;
          row.append(node);
        }
        const r = roleOf(p);
        if (p.boss) {
          row.className = p.rage ? 'director rage' : 'director';
          line('♛  终审总监　' + (p.hp === 0 ? '已淘汰' : p.rage ? '已狂暴' : '半血永久狂暴'), 'b');
          line(
            '总监特权  ·  免疫蓝屏和强制弃牌，手牌上限 9 张。每回合抽 3 张、护盾 +' +
              bossRules(game.coop).budget +
              '，咖啡因上限 +2，最高 12 点。',
          );
          line(
            '交接群伤 ' + sweepDamage(game.coop, p, roundNum) + ' 点　·　狂暴后增伤 30%，减伤 20%。',
            'div',
            'power',
          );
          line('第 9 轮起每轮全员护盾减半，第 21 轮起群攻基础伤害每轮 +1。', 'small');
        }
        line(
          [p.name, titleLabel(p.title), themes[p.deck ?? game.match.deck].name]
            .filter(Boolean)
            .join(' · '),
          'strong',
        );
        line([p.hp ? p.hp + '/' + p.maxHp + ' 心态' : '已淘汰', ...statusOf(p)].join(' · '));
        line(r.name + ' · ' + r.skill + '　' + r.desc, 'small');
        for (const [key, label] of Object.entries(effects)) {
          if (!p[key]) continue;
          const source = p.sources?.[key];
          line(label + ' ' + p[key] + (source ? '　← ' + source : ''), 'div', 'source');
        }
        for (const a of p.augments) line('◆ ' + a.name + '　' + a.desc, 'small', 'augmentation');
        return row;
      }),
  );
}
