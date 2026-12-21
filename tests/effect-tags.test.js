import test from 'node:test';
import assert from 'node:assert/strict';
import { categories } from '../src/data/decks.js';
import { shifts } from '../src/data/day.js';
import { effectTags, tagParts } from '../src/ui/effectTags.js';
import { enText } from '../src/i18n/messages.js';

test('卡牌标签保留对象、触发条件和上限', () => {
  assert.deepEqual(tagParts('敌方全体 无视护盾，目标心态 −2'), ['敌全体穿盾 · 心态 −2']);
  const [off, gym, delay, clear] = shifts.clock.cards;
  assert.deepEqual(tagParts(off.desc), ['护盾 +1', '免疫下一次蓝屏']);
  assert.deepEqual(tagParts(gym.desc), ['护盾 +2', '本回合下班后 +3 盾']);
  assert.deepEqual(tagParts(delay.desc), ['单体心态 −3', '下次受击延后 ≤3', '免打扰上限 +2']);
  assert.deepEqual(tagParts(clear.desc), ['护盾 +1', '延后压力 −3']);
  assert.equal(tagParts('随机一项：无视护盾，目标心态 −5 / 抽牌2 / 目标加班+1').length, 4);
  assert.doesNotMatch(effectTags('"><img src=x>'), /<img/);
});
test('全牌池与开局牌普通和星级标签保留中英文数字顺序', () => {
  const pool = categories.workday.cards.concat(...Object.values(shifts).map((s) => s.cards));
  for (const c of pool)
    for (const d of [c.desc, c.upDesc].filter(Boolean))
      for (const source of [d, enText(d)]) {
        const labels = tagParts(source);
        assert.ok(labels.length);
        assert.deepEqual(labels.join(' ').match(/\d+/g), source.match(/\d+/g), source);
      }
});
