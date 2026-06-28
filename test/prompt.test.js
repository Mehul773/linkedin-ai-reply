// test/prompt.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GEMINI_MODEL, GEMINI_URL, INTENT_INSTRUCTIONS,
  truncatePostText, buildGeminiRequest,
} from '../src/prompt.js';

test('model id is the verified budget flash-lite constant', () => {
  assert.equal(GEMINI_MODEL, 'gemini-2.5-flash-lite');
  assert.ok(GEMINI_URL.includes(GEMINI_MODEL));
  assert.ok(GEMINI_URL.endsWith(':generateContent'));
});

test('truncatePostText collapses whitespace and caps length', () => {
  assert.equal(truncatePostText('  a\n\n  b  '), 'a b');
  const long = 'x'.repeat(2000);
  const out = truncatePostText(long, 1500);
  assert.ok(out.length <= 1501);          // 1500 + ellipsis
  assert.ok(out.endsWith('…'));
});

test('all five intents have instructions', () => {
  for (const k of ['auto', 'insightful', 'agree_expand', 'congratulate', 'ask_question']) {
    assert.equal(typeof INTENT_INSTRUCTIONS[k], 'string');
    assert.ok(INTENT_INSTRUCTIONS[k].length > 0);
  }
});

test('buildGeminiRequest assembles a valid generateContent body', () => {
  const body = buildGeminiRequest({ postText: 'Hello world', intent: 'insightful', seed: '' });
  assert.ok(body.systemInstruction.parts[0].text.length > 0);
  const userText = body.contents[0].parts[0].text;
  assert.ok(userText.includes('Hello world'));
  assert.ok(userText.includes(INTENT_INSTRUCTIONS.insightful));
  assert.equal(body.generationConfig.responseMimeType, 'application/json');
  assert.equal(body.generationConfig.responseSchema.type, 'ARRAY');
  assert.equal(body.generationConfig.responseSchema.items.type, 'STRING');
});

test("seed, when present, is included and framed as the user's own point", () => {
  const withSeed = buildGeminiRequest({ postText: 'P', intent: 'auto', seed: 'I think remote work wins' });
  const t = withSeed.contents[0].parts[0].text;
  assert.ok(t.includes('I think remote work wins'));
  assert.ok(/express|my point|my take|improve/i.test(t));

  const noSeed = buildGeminiRequest({ postText: 'P', intent: 'auto', seed: '' });
  assert.ok(!/rough thought/i.test(noSeed.contents[0].parts[0].text));
});

test('unknown intent falls back to auto', () => {
  const body = buildGeminiRequest({ postText: 'P', intent: 'nonsense', seed: '' });
  assert.ok(body.contents[0].parts[0].text.includes(INTENT_INSTRUCTIONS.auto));
});
