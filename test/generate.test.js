// test/generate.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runGenerate } from '../src/generate.js';

const okResp = (text) => ({
  ok: true, status: 200,
  json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }),
});
const errResp = (status) => ({ ok: false, status, json: async () => ({}) });
const args = { postText: 'A LinkedIn post about hiring.', intent: 'auto', seed: '' };

test('no key returns no_key error without calling fetch', async () => {
  let called = false;
  const out = await runGenerate(args, {
    getApiKey: async () => '',
    fetchFn: async () => { called = true; return okResp('[]'); },
  });
  assert.equal(out.error, 'no_key');
  assert.equal(called, false);
});

test('happy path returns 3 replies', async () => {
  const out = await runGenerate(args, {
    getApiKey: async () => 'KEY',
    fetchFn: async () => okResp('["r1","r2","r3"]'),
  });
  assert.deepEqual(out.replies, ['r1', 'r2', 'r3']);
});

test('sends key in x-goog-api-key header, not the URL', async () => {
  let seenUrl, seenHeaders;
  await runGenerate(args, {
    getApiKey: async () => 'SECRET',
    fetchFn: async (url, opts) => { seenUrl = url; seenHeaders = opts.headers; return okResp('["a"]'); },
  });
  assert.ok(!String(seenUrl).includes('SECRET'));
  assert.equal(seenHeaders['x-goog-api-key'], 'SECRET');
});

test('401 maps to bad_key', async () => {
  const out = await runGenerate(args, { getApiKey: async () => 'K', fetchFn: async () => errResp(401) });
  assert.equal(out.error, 'bad_key');
});

test('429 maps to rate_limit', async () => {
  const out = await runGenerate(args, { getApiKey: async () => 'K', fetchFn: async () => errResp(429) });
  assert.equal(out.error, 'rate_limit');
});

test('network throw maps to network error', async () => {
  const out = await runGenerate(args, {
    getApiKey: async () => 'K',
    fetchFn: async () => { throw new Error('offline'); },
  });
  assert.equal(out.error, 'network');
});

test('unparseable-but-present text degrades to a single card', async () => {
  const out = await runGenerate(args, {
    getApiKey: async () => 'K',
    fetchFn: async () => okResp('here is a nice comment'),
  });
  assert.deepEqual(out.replies, ['here is a nice comment']);
  assert.equal(out.degraded, true);
});
