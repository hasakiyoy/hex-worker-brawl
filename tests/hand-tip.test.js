import test from 'node:test';
import assert from 'node:assert/strict';
import { handTipBounds } from '../src/ui/tooltips.js';

test('手牌浮窗优先靠右，空间略紧时缩窄，边缘翻到左侧', () => {
  for (const [left, expectedSide, width] of [
    [400, 'right', 340],
    [825, 'right', 275],
    [1102, 'left', 340],
  ]) {
    const card = { left, right: left + 160, top: 532, bottom: 712 };
    const b = handTipBounds(card, 1280, 720, 145);
    assert.equal(b.width, width);
    assert.equal(b.left, expectedSide === 'right' ? card.right + 12 : card.left - 12 - width);
    assert.ok(b.top >= card.top && b.top + 145 <= card.bottom);
  }
});

test('不同屏幕下浮窗始终与手牌横向分离，不挤出可视区域', () => {
  for (const w of [761, 900, 1024, 1280, 1440, 1920]) {
    for (let left = 0; left <= w - 180; left += 15) {
      const card = { left, right: left + 180, top: 530, bottom: 720 };
      for (const h of [75, 120, 184]) {
        const b = handTipBounds(card, w, 720, h);
        assert.ok(b.left >= 8 && b.left + b.width <= w - 8);
        assert.ok(b.left >= card.right + 11 || b.left + b.width <= card.left - 11);
        assert.ok(b.top >= card.top - 2 && b.top + h <= 712);
      }
    }
  }
});
