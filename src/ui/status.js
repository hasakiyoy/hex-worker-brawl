import { game } from '../session.js';
import { el } from './dom.js';
import { statusOf } from '../data/day.js';
import { roleOf } from '../data/roles.js';
import { identityLabel } from '../data/identities.js';
import { themes } from '../data/decks.js';

export function initStatus() {
  el('effects').onclick = () => {
    if (!game.match) return;
    el('statusDialog').showModal();
    renderStatus();
  };
}
export function renderStatus() {
  if (!el('statusDialog').open) return;
  el('statusList').replaceChildren(
    ...game.match.players.map((p) => {
      const row = document.createElement('article');
      const title = document.createElement('strong');
      title.textContent = [
        p.name,
        identityLabel(p.identity),
        themes[p.deck ?? game.match.deck].name,
      ].join(' · ');
      const r = roleOf(p);
      const effects = [
        p.hp + ' 心态',
        p.shield + ' 盾',
        p.poisonStacks && '加班 × ' + p.poisonStacks,
        p.nextManaLoss && '蓝屏 −' + p.nextManaLoss,
        p.trapDmg && '反击 ' + p.trapDmg,
        ...statusOf(p),
        ...p.augments.map((a) => a.name),
      ];
      row.append(
        title,
        document.createElement('br'),
        r.name + ' · ' + r.skill + ' · ' + r.desc,
        document.createElement('br'),
        effects.filter(Boolean).join(' / '),
      );
      return row;
    }),
  );
}
