import { test } from 'node:test';
import assert from 'node:assert/strict';
import { themes } from '../src/data/decks.js';
import { shifts, dayText } from '../src/data/day.js';
import { names } from '../src/i18n/cardNames.js';
import { english } from '../src/i18n/en.js';
import { describe } from '../src/i18n/cards.js';
import { enText, playLabel } from '../src/i18n/messages.js';
import { resolveLocale } from '../src/i18n/index.js';

const check = (s) => {
  const english = enText(s);
  assert.ok(english?.trim(), s);
  assert.doesNotMatch(english, /\p{Script=Han}|undefined|NaN/u, s);
};
test('Office, Wellness, Off Duty, Food & Flush and Commute retain both tiers, including embedded tips', () => {
  const cards = Object.values(themes).flatMap((t) => t.cards);
  assert.equal(cards.length, 200);
  for (const c of cards) {
    const [base, up = base + '★'] = names[c.id];
    assert.equal(enText(c.name), base);
    assert.equal(enText(c.upName), up);
    assert.equal(enText(c.desc), describe(c, false));
    assert.equal(enText(c.upDesc), describe(c, true));
    for (const s of [
      c.name,
      c.upName,
      c.type,
      c.desc,
      c.upDesc,
      c.desc + '　★ ' + c.upDesc,
      '★ ' + c.upName.replace('★', '') + ' · ' + c.upDesc,
    ])
      check(s);
  }
});
test('Both tiers of each shift include active combo previews', () => {
  for (const { cards } of Object.values(shifts))
    for (const c of cards)
      for (const star of [1, 2]) {
        for (const p of [{}, { quiet: true, debt: 3, todo: 3, offDuty: true }]) {
          const name = star === 1 ? c.name : c.upName;
          check(name + ' · ' + dayText(p, { ...c, star }));
        }
      }
  for (const key of Object.keys(english)) check('A · ' + key + ' · B');
  assert.equal(enText('R1 伤害'), 'R1 Damage');
  assert.equal(enText('乱流快递'), 'Chaos Express');
  assert.match(
    enText(
      '每回合打出第一张牌时，随机一名敌人获得 1 层加班，自己获得 2 点护盾。加班最多 5 层，回合开始每层扣 1 心态，再减 1 层。',
    ),
    /1 Overtime and gain 2 Shield/,
  );
});
test('Manual override takes priority. Structured plays preserve both real names', () => {
  assert.equal(resolveLocale('auto', 'zh-Hans'), 'zh-CN');
  assert.equal(resolveLocale('auto', 'en-US'), 'en');
  assert.equal(resolveLocale('zh-CN', 'en-GB'), 'zh-CN');
  assert.equal(resolveLocale('en', 'zh-CN'), 'en');
  const actor = { id: '1', name: '准点下班' };
  const targets = [actor, { id: '2', name: '张三' }, { id: '3', name: 'AI 同事2', bot: true }];
  assert.equal(
    playLabel({ actor, targets, side: '蓝队', card: '拆分需求', scope: 'multi', cost: 1 }),
    'Blue 准点下班 · Break It Down → Multiple targets · Self, 张三, AI Colleague 2 (1 Caffeine)',
  );
});

test('All printed effects describe Sanity loss on both card tiers', () => {
  for (const {cards} of [...Object.values(themes), ...Object.values(shifts)]) {
    for (const card of cards) for (const desc of [card.desc,card.upDesc]) {
      assert.doesNotMatch(desc,/伤|扣血|回血/,card.name);
      assert.doesNotMatch(enText(desc),/\bdamage\b/i,card.name);
    }
  }
});
