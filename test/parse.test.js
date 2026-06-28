// test/parse.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseReplies, mapApiError, ParseError } from '../src/parse.js';

const wrap = (text) => ({ candidates: [{ content: { parts: [{ text }] } }] });

test('parses a clean JSON array of 3 strings', () => {
  const out = parseReplies(wrap('["one","two","three"]'));
  assert.deepEqual(out, ['one', 'two', 'three']);
});

test('strips ```json fences before parsing', () => {
  const out = parseReplies(wrap('```json\n["a","b","c"]\n```'));
  assert.deepEqual(out, ['a', 'b', 'c']);
});

test('returns what it has when fewer than 3, dropping empties', () => {
  const out = parseReplies(wrap('["only one", "", "  "]'));
  assert.deepEqual(out, ['only one']);
});

test('caps at 3 when more than 3', () => {
  const out = parseReplies(wrap('["1","2","3","4","5"]'));
  assert.equal(out.length, 3);
});

test('throws ParseError carrying raw text on non-JSON', () => {
  try {
    parseReplies(wrap('Sorry, here is a comment: nice post!'));
    assert.fail('should have thrown');
  } catch (e) {
    assert.ok(e instanceof ParseError);
    assert.equal(e.raw, 'Sorry, here is a comment: nice post!');
  }
});

test('throws ParseError with null raw when response is empty/malformed', () => {
  try {
    parseReplies({});
    assert.fail('should have thrown');
  } catch (e) {
    assert.ok(e instanceof ParseError);
    assert.equal(e.raw, null);
  }
});

test('mapApiError maps statuses to friendly messages', () => {
  assert.equal(mapApiError(401).error, 'bad_key');
  assert.equal(mapApiError(403).error, 'bad_key');
  assert.equal(mapApiError(429).error, 'rate_limit');
  assert.equal(mapApiError(500).error, 'api');
  for (const s of [401, 403, 429, 500]) assert.ok(mapApiError(s).message.length > 0);
});
