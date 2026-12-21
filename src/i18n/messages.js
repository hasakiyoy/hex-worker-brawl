import { english } from './en.js';
import { cardText } from './cards.js';

const words = Object.assign(Object.create(null), cardText, english, {
  '每条消息最多 80 字': '80 characters per message, please.',
  '消息含敏感词，请修改后再发送': 'Please rephrase that message.',
  '请勿重复发送，5 秒后再试': 'No double-posting. Try again in 5 seconds.',
  '发送太快，': 'Slow down. Try again in',
  秒后再试: 'seconds.',
  '1 费随机升星': 'Random upgrade (1 Caffeine)',
  免费随机升星: 'Free random upgrade',
  '1 费指定升星': 'Targeted upgrade (1 Caffeine)',
  免费指定升星: 'Free targeted upgrade',
  '，下次受击延后最多': ', defer up to',
  下次受击延后最多: 'defer up to',
  席位: 'Seat',
  参加: 'Join',
  行动: 'Acting',
  偏好: 'Preferences',
  观战: 'Watching',
  我方: 'Us',
  白银: 'Silver',
  黄金: 'Gold',
  自己: 'Self',
  海克斯: 'Augment',
  全体: 'Everyone',
  敌方: 'Rivals',
  己方: 'Allies',
  单体: 'Single',
  同事: 'Colleague',
  手牌上限: 'Hand limit',
  群伤: 'AoE',
  轮到: 'Up next',
  双人对战: 'Duel',
});
const han = /\p{Script=Han}/u;
const quote = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Legacy log rows, aria labels and tips contain several messages separated by
// numbers and icons. Prefer complete messages over their shorter components.
// A leading separator belongs to the container, not to the next label.
for (const [key, value] of Object.entries(words)) {
  if (key.startsWith('· ')) words[key.slice(2)] ??= value.replace(/^· /, '');
}
const pattern = new RegExp(
  Object.keys(words)
    .filter((k) => han.test(k) && !k.startsWith('· '))
    .sort((a, b) => b.length - a.length)
    .map((k) => quote(k) + (/^\d+ (伤|人|费|盾)$/.test(k) ? '(?!\\p{Script=Han})' : ''))
    .join('|'),
  'gu',
);
function fragment(text) {
  if (!han.test(text)) return text;
  const s = text.trim().replace(/\s+/gu, ' ');
  if (Object.hasOwn(words, s)) return text.replace(text.trim(), () => words[s]);
  const hand = s.match(/^手牌 (\d+(?:\/9)?) 张(?: · 可出 (\d+) 张)?( · 左右滑动查看)?$/);
  if (hand)
    return ['Hand: ' + hand[1], hand[2] && 'Playable: ' + hand[2], hand[3] && 'Swipe for more']
      .filter(Boolean)
      .join(' · ');
  const result = s

    .replace(
      /免打扰联动 · 单体心态 −(\d+)，下次受击延后最多 (\d+) 点心态损失/g,
      'DND combo · −$1 Sanity. Defer up to $2 on the next hit.',
    )
    .replace(/(\d+)\s*号位/g, 'Seat $1')
    .replace(/（(\d+) 费）/g, ' ($1 Caffeine)')
    .replace(pattern, (key, index, source) => {
      const en = words[key];
      const left = source[index - 1],
        right = source[index + key.length];
      return (
        (left && !/[\s（【「(\[]/.test(left) && !/^[,.!?\]]/.test(en) ? ' ' : '') +
        en +
        (right && !/[\s，。！？】」）)\]]/.test(right) && !/[\[(+−]$/.test(en) ? ' ' : '')
      );
    })
    .replace(/Round (\d+) round\b/g, 'Round $1')
    .replace(/\b1 cards\b/g, '1 card')
    .replace(/\b(\d+) cost →/g, '$1 Caffeine →')
    .replaceAll('、', ', ')
    .replaceAll('：', ': ')
    .replaceAll('，', ', ')
    .replaceAll('。', '. ')
    .replace(/[【「]/g, '[')
    .replace(/[】」]/g, ']')
    .replaceAll('（', '(')
    .replaceAll('）', ')')
    .replaceAll('！', '!')
    .replaceAll('？', '?')
    .replace(/\s+([,.!?)\]])/g, '$1')
    .replace(/ +/g, ' ')
    .trim();
  return text.replace(text.trim(), () => result);
}
export function enText(text, names = []) {
  if (!text || !han.test(text)) return text;
  const trade = /^弃一补一 · (免费|\d+ 金)$/.exec(text);
  if (trade) return 'Swap · ' + (trade[1] === '免费' ? 'Free' : parseInt(trade[1],10)+' gold');
  const threshold = /^发起投降投票？本队存活真人 (\d+) 人，30 秒内至少 (\d+) 票同意，全队判负。$/.exec(
    text,
  );
  if (threshold)
    return (
      'Start a vote? If ' +
      threshold[2] +
      ' of ' +
      threshold[1] +
      ' active teammates agree within 30 seconds, your team loses.'
    );
  const protect = names
    .filter((n) => n && han.test(n) && text.includes(n))
    .sort((a, b) => b.length - a.length);
  if (!protect.length) return fragment(text);
  return text
    .split(new RegExp('(' + protect.map(quote).join('|') + ')', 'gu'))
    .map((s, i) => (i % 2 ? s : fragment(s)))
    .join('');
}

export function playLabel(e) {
  const display = (p) => (p.bot ? enText(p.name) : p.name);
  const scope = { both: 'AoE + team heal', heal: 'Team heal', aoe: 'AoE', multi: 'Multiple targets' }[
    e.scope
  ];
  return [
    enText(e.side),
    display(e.actor),
    '·',
    enText(e.card),
    '→',
    scope && scope + ' ·',
    e.targets.map((p) => (p.id === e.actor.id ? 'Self' : display(p))).join(', '),
    '(' + e.cost + ' Caffeine)',
  ]
    .filter(Boolean)
    .join(' ');
}
