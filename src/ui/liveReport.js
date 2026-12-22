import { escapeHtml as esc } from './dom.js';
import { enText } from '../i18n/messages.js';

const labels = {
  hp: ['心态', 'Sanity'],
  shield: ['盾', 'Shield'],
  absorbed: ['吸收', 'Blocked'],
  poisonStacks: ['加班', 'OT'],
  nextManaLoss: ['锁费', 'Locked'],
  todo: ['待办', 'Tasks'],
  cover: ['顶班', 'Cover'],
  debt: ['压力', 'Stress'],
  defer: ['可延后', 'Delay'],
  quiet: ['免打扰', 'DND'],
  mana: ['咖啡因', 'Caffeine'],
  draw: ['抽', 'Draw'],
};
const scopes = {
  aoe: ['群攻', 'AoE'],
  heal: ['群疗', 'Team heal'],
  both: ['群攻＋群疗', 'AoE + heal'],
  multi: ['多目标', 'Multi'],
};

function bilingual(zh, en) {
  return '<span data-en="' + esc(en).replaceAll('"', '&quot;') + '">' + esc(zh) + '</span>';
}
// The 1v1 readout follows the affected seat, not incidental perks on the caster.
// Shield already includes absorption. Never subtract blocked damage a second time.
export function playOutcome(event, card) {
  if (event?.type !== 'card.play' || event.cardId !== card.id || !Array.isArray(event.impacts) || !event.targets?.length) return '';
  const target = event.targets.find((p) => p.id !== event.actor.id) ?? event.targets[0];
  const delta = event.impacts.find((part) => part.id === target?.id)?.delta ?? {};
  const parts = [];
  for (const key of ['shield', 'hp', 'poisonStacks', 'nextManaLoss', 'todo', 'cover', 'debt', 'defer', 'quiet']) {
    const n = delta[key];
    if (!Number.isFinite(n) || !n) continue;
    const [zh, en] = labels[key];
    const value = (n < 0 ? ' −' : ' +') + Math.abs(n);
    parts.push(bilingual((key === 'shield' ? '护盾' : zh) + value, en + value));
  }
  if (delta.mana > 0) parts.push(bilingual('咖啡因 +' + delta.mana, 'Caffeine +' + delta.mana));
  if (delta.draw > 0) parts.push(bilingual('抽 ' + delta.draw + ' 张', 'Draw ' + delta.draw));
  if (!parts.length) {
    const { hand, mana } = event.remaining ?? {};
    if (!Number.isFinite(hand) || !Number.isFinite(mana)) return '';
    parts.push(bilingual('手牌 ' + hand + ' 张', 'Hand ' + hand), bilingual('咖啡因 ' + mana, 'Caffeine ' + mana));
  }
  return '<div class="playOutcome"><small>' + bilingual('实际', 'Actual') +
    '</small><strong>' + parts.join('｜') + '</strong></div>';
}

export function livePlay(event, players, details) {
  if (
    event?.type !== 'card.play' ||
    !Array.isArray(event.impacts) ||
    !Array.isArray(event.targets) ||
    !event.targets.length ||
    typeof event.card !== 'string' ||
    !Number.isFinite(event.cost)
  )
    return '';
  const byId = (id) => players.find((p) => p.id === id);
  const actor = byId(event.actor?.id);
  const targets = event.targets.map((p) => byId(p?.id));
  if (!actor || targets.some((t) => !t)) return '';
  const name = (p) => {
    const team = p.team === 1 ? 'blue' : p.team === 2 ? 'red' : p === actor ? 'blue' : 'red';
    return (
      '<strong class="who ' +
      team +
      '">' +
      (p.isBot ? bilingual(p.name, enText(p.name)) : '<span translate="no">' + esc(p.name) + '</span>') +
      '</strong>'
    );
  };
  const single = targets.length === 1;
  const route = single
    ? targets[0] === actor
      ? bilingual('对自己', 'Self')
      : name(targets[0])
    : bilingual(...(scopes[event.scope] || scopes.multi)) + ' ×' + targets.length;
  const lines = [];
  for (const part of event.impacts) {
    const p = byId(part?.id);
    if (!p || !part.delta) continue;
    const chips = [];
    for (const [key, label] of Object.entries(labels)) {
      const n = part.delta[key];
      if (!Number.isFinite(n) || !n) continue;
      const tone =
        key === 'hp'
          ? n < 0
            ? 'loss'
            : 'heal'
          : key === 'shield' || key === 'absorbed'
            ? 'guard'
            : 'status';
      const value = key === 'draw'
        ? bilingual(' ' + n + ' 张', ' ' + n)
        : (key === 'absorbed' ? ' ' : n > 0 ? '+' : '') + n;
      chips.push('<em class="' + tone + '">' + bilingual(...label) + value + '</em>');
    }
    if (!chips.length) continue;
    const owner =
      single && p === targets[0]
        ? ''
        : p === actor
          ? '<small>' + bilingual('自身', 'Self') + '</small>'
          : name(p);
    lines.push('<span class="impactLine">' + owner + '<span>' + chips.join('') + '</span></span>');
  }
  // Non-numeric events (such as drawing cards) must keep their visible log text.
  if (!lines.length) return '';
  const header =
    '<span class="playRoute">' +
    name(actor) +
    '<i aria-hidden="true">⟶</i><span>' +
    route +
    '</span></span>';
  const title =
    '<span class="liveCard">' +
    bilingual(event.card, enText(event.card)) +
    ' <small>☕ ' +
    event.cost +
    '</small></span>';
  const body =
    header +
    '<span class="liveMain">' +
    title +
    (single && lines.length === 1 ? lines.pop() : '') +
    '</span>' +
    lines.join('');
  return details
    ? '<details class="livePlay"><summary>' +
        body +
        '</summary><span class="reportDetail">' +
        esc(details) +
        '</span></details>'
    : '<div class="livePlay">' + body + '</div>';
}
