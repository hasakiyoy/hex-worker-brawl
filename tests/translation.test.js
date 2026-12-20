import test from 'node:test';
import assert from 'node:assert/strict';
import { chatTargets, phraseTranslation } from '../src/i18n/chatTranslation.js';
test('Translation targets are selected from the actual message', () => {
  assert.deepEqual(chatTargets('Ready?'), ['zh']);
  assert.deepEqual(chatTargets('快出牌'), ['en']);
  assert.deepEqual(chatTargets('一起打 Boss'), ['en', 'zh']);
  assert.deepEqual(chatTargets('🎲 123'), []);
});
test('The offline glossary translates full phrases, never a misleading fragment', () => {
  assert.equal(phraseTranslation('先上护盾，再打陌生牌', 'en'), undefined);
  assert.equal(phraseTranslation('I need healing!', 'zh'), '我需要治疗！');
  assert.equal(phraseTranslation('先打BOSS', 'en'), 'Attack the boss first');
  assert.equal(phraseTranslation('准点下班', 'en'), 'Out at Five');
  assert.equal(phraseTranslation('Hit the Gym', 'zh'), '去健身');
  assert.equal(phraseTranslation('Synergy Slides', 'zh'), '底层逻辑对齐PPT');
  assert.equal(phraseTranslation('hello, everyone I need help', 'zh'), undefined);
});
