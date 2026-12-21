import test from 'node:test';
import assert from 'node:assert/strict';
import { workday } from '../src/data/decks.js';
import { shifts } from '../src/data/day.js';
import { cardThumb, faceArt } from '../src/ui/art.js';
import { panels } from '../src/ui/cardPanels.js';

test('200 张图鉴牌和三套起手牌按稳定 ID 使用独立插画，升星和改名保留原图', () => {
  const all = [...workday.cards, ...Object.values(shifts).flatMap((s) => s.cards)];
  const ids = new Set(all.map((c) => c.id));
  assert.equal(workday.cards.length, 200);
  assert.equal(ids.size, 209);
  assert.deepEqual(new Set(panels.keys()), ids);
  assert.equal(new Set(all.map(faceArt)).size, ids.size);
  for (const card of all) {
    const face = faceArt(card);
    assert.match(face, /comicPanel/);
    assert.equal(faceArt({ ...card, star: 2, name: 'localized' }), face);
    assert.ok(cardThumb(card).includes(face));
  }
});

test('无编号的 BOSS 清场和旧战报保留兼容图标', () => {
  assert.equal(faceArt({ art: '♛' }), '♛');
  assert.equal(cardThumb({ id: 'archived', art: '<old>' }), '&lt;old&gt;');
});
