# LinkedIn AI Reply — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Manifest V3 Chrome extension that injects an inline ✨ AI Reply button onto LinkedIn posts and generates 3 warm, concise comments via the Gemini API, one-click inserted into the native comment box.

**Architecture:** Two-side split. A **service worker** holds the API key and runs all business logic (prompt building, Gemini call, response parsing) — fully unit-tested pure modules. A **content script** does only DOM glue (inject button/panel, read post text, insert reply) — verified by live acceptance. They talk over `chrome.runtime` messages.

**Tech Stack:** Vanilla JS (no framework, no build step — load unpacked). ES modules on the worker side. Node built-in test runner (`node --test`) for pure logic — **zero runtime dependencies**. Gemini `generateContent` REST API.

## Global Constraints

Every task implicitly inherits these (verbatim from the spec):

- **Manifest V3** only. `permissions: ["storage"]`; `host_permissions`: `https://*.linkedin.com/*` + `https://generativelanguage.googleapis.com/*`. No `tabs`, no broad host access.
- **Never auto-post.** Human reviews and clicks Post. Insert only.
- **Tone is always Warm.** No tone selector.
- **Length always short/concise.** Quality over quantity. No length selector.
- **One Gemini call per Generate** returns all 3 replies (cost discipline).
- **Model id lives in ONE constant** `GEMINI_MODEL = "gemini-2.5-flash-lite"`. Verified current 2026-06-29. Upgrade path: `gemini-3.1-flash-lite`.
- **API key:** `chrome.storage.local` only. Never in source, never synced, never logged. Network call + key live in the service worker, never the page.
- **No backend, no proxy, no analytics, no account.** Personal tool, loaded unpacked.
- **Canonical intent keys:** `auto` | `insightful` | `agree_expand` | `congratulate` | `ask_question`.
- **Message protocol:** content → worker `{type:'generate', postText, intent, seed}`; worker → content `{replies: string[]}` OR `{error: string, message: string}` (plus optional `{degraded: true}`).
- **Zero runtime npm dependencies.** Tests use only `node:test` + `node:assert`.

---

## File Structure

```
linkedin-ai-reply/
  manifest.json            # MV3 manifest
  package.json             # type:module, "test":"node --test", no deps
  src/
    prompt.js              # PURE: GEMINI_MODEL, GEMINI_URL, SYSTEM_PROMPT,
                           #       INTENT_INSTRUCTIONS, truncatePostText, buildGeminiRequest
    parse.js               # PURE: parseReplies, mapApiError, ParseError
    generate.js            # PURE-ish: runGenerate({...}, {getApiKey, fetchFn}) — orchestrator
    background.js          # service worker: chrome adapter wiring generate.js to chrome APIs
    selectors.js           # ALL LinkedIn DOM selectors + finders (classic script, global AIR)
    content.js             # DOM glue: inject button+panel, read post, insert reply (classic)
    content.css            # panel + button styles, all classes prefixed .air-
    options.html
    options.js             # API key entry + default intent + "Test key" (module)
  test/
    prompt.test.js
    parse.test.js
    generate.test.js
  icons/
    icon-16.png  icon-48.png  icon-128.png
  docs/superpowers/{specs,plans}/
  README.md
```

**Responsibility boundaries:**
- `prompt.js` / `parse.js` / `generate.js` — pure, Node-testable, no chrome/DOM. The tested core.
- `background.js` / `content.js` / `selectors.js` / `options.js` — environment glue, live-verified.
- Content-side files (`selectors.js`, `content.js`) are **classic scripts** (no `import`/`export`; use a global `AIR` namespace). Worker-side files are **ES modules**.

---

## Task 1: Scaffold, manifest, tooling

**Files:**
- Create: `package.json`, `manifest.json`, `icons/icon-16.png`, `icons/icon-48.png`, `icons/icon-128.png`
- Create: `src/background.js` (stub), `src/content.js` (stub), `src/content.css` (empty)

**Interfaces:**
- Produces: a loadable unpacked extension; `npm test` wired to `node --test`.

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "linkedin-ai-reply",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "node --test"
  }
}
```

- [ ] **Step 2: Create `manifest.json`**

```json
{
  "manifest_version": 3,
  "name": "LinkedIn AI Reply",
  "version": "0.1.0",
  "description": "Generate warm, concise LinkedIn comments inline with Gemini. Your own API key, nothing leaves your browser except the post text.",
  "permissions": ["storage"],
  "host_permissions": [
    "https://*.linkedin.com/*",
    "https://generativelanguage.googleapis.com/*"
  ],
  "background": {
    "service_worker": "src/background.js",
    "type": "module"
  },
  "content_scripts": [
    {
      "matches": ["https://*.linkedin.com/*"],
      "js": ["src/selectors.js", "src/content.js"],
      "css": ["src/content.css"],
      "run_at": "document_idle"
    }
  ],
  "options_page": "src/options.html",
  "action": {
    "default_title": "LinkedIn AI Reply settings",
    "default_icon": {
      "16": "icons/icon-16.png",
      "48": "icons/icon-48.png",
      "128": "icons/icon-128.png"
    }
  },
  "icons": {
    "16": "icons/icon-16.png",
    "48": "icons/icon-48.png",
    "128": "icons/icon-128.png"
  }
}
```

- [ ] **Step 3: Create placeholder icons**

Generate three solid ✨ PNG icons (16/48/128 px) with Pillow. Run:

```bash
python -c "
from PIL import Image, ImageDraw
for s in (16,48,128):
    img=Image.new('RGBA',(s,s),(10,102,194,255))  # LinkedIn blue
    d=ImageDraw.Draw(img); f=int(s*0.62)
    d.text((s*0.27,s*0.12),'✨',fill=(255,255,255,255))
    img.save(f'icons/icon-{s}.png')
print('icons written')
"
```
Expected: `icons written`, three files exist. (Real icon art is a v2 nicety — placeholder is fine for unpacked.)

- [ ] **Step 4: Create stub `src/content.js`**

```js
// content.js — DOM glue (classic script). Filled in Task 8.
(() => {
  console.debug('[AI Reply] content script loaded');
})();
```

- [ ] **Step 5: Create stub `src/background.js`**

```js
// background.js — service worker (ES module). Filled in Task 5.
console.debug('[AI Reply] service worker loaded');
```

- [ ] **Step 6: Create empty `src/content.css`**

```css
/* Styles added in Task 7. */
```

- [ ] **Step 7: Verify it loads**

Manual: open `chrome://extensions`, enable Developer mode, "Load unpacked" → select the project folder. Expected: extension card appears, **no errors**. Open linkedin.com, DevTools console shows `[AI Reply] content script loaded`. Service worker console (Details → "service worker" link) shows `[AI Reply] service worker loaded`.

- [ ] **Step 8: Commit**

```bash
git add manifest.json package.json icons src
git commit -m "feat: scaffold MV3 extension shell (loads unpacked)"
```

---

## Task 2: `prompt.js` — request builder (TDD)

**Files:**
- Create: `src/prompt.js`
- Test: `test/prompt.test.js`

**Interfaces:**
- Produces:
  - `GEMINI_MODEL: string` (`"gemini-2.5-flash-lite"`)
  - `GEMINI_URL: string` (full `generateContent` URL for the model)
  - `INTENT_INSTRUCTIONS: Record<intentKey, string>`
  - `truncatePostText(text: string, max=1500): string`
  - `buildGeminiRequest({postText, intent, seed}): object` — the JSON body for `generateContent`. Returns an object with `systemInstruction`, `contents`, `generationConfig` (incl. `responseMimeType:"application/json"` and a 3-string array `responseSchema`).
- Consumes: nothing.

- [ ] **Step 1: Write the failing test**

```js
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
  for (const k of ['auto','insightful','agree_expand','congratulate','ask_question']) {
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

test('seed, when present, is included and framed as the user\'s own point', () => {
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/prompt.test.js`
Expected: FAIL — `Cannot find module '../src/prompt.js'`.

- [ ] **Step 3: Write minimal implementation**

```js
// src/prompt.js — PURE. No chrome, no DOM, no fetch.
export const GEMINI_MODEL = 'gemini-2.5-flash-lite'; // verified 2026-06-29; upgrade: gemini-3.1-flash-lite
export const GEMINI_URL =
  `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

export const SYSTEM_PROMPT = [
  'You write LinkedIn comments that sound like a real, warm, thoughtful person — never like an AI or a marketer.',
  '',
  'Rules:',
  '- Warm and genuine. Write as if you respect the author and actually read the post.',
  '- Concise. Quality over quantity. 1 to 3 short sentences. Cut every filler word.',
  '- No "Great post", no generic praise, no hashtags, no emoji spam (at most one tasteful emoji, usually none).',
  '- No corporate buzzwords (synergy, leverage, game-changer, unlock, dive deep, circle back).',
  '- Never say you are an AI. Vary how each of the three replies opens.',
  '- Sound like natural spoken English, not an essay.',
  '',
  'Return ONLY a JSON array of exactly 3 distinct comment strings. No prose, no keys, no markdown.',
].join('\n');

export const INTENT_INSTRUCTIONS = {
  auto: 'Respond in whatever way is most natural for this post and adds real value.',
  insightful: 'Add one non-obvious insight, angle, or implication the post did not state.',
  agree_expand: 'Genuinely agree, then build on it with one specific addition from your own perspective.',
  congratulate: 'Offer warm, specific congratulations that reference what they actually achieved.',
  ask_question: 'Ask one thoughtful, genuine question that invites the author to share more.',
};

export function truncatePostText(text, max = 1500) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  return clean.length > max ? clean.slice(0, max) + '…' : clean;
}

export function buildGeminiRequest({ postText, intent, seed }) {
  const intentInstruction = INTENT_INSTRUCTIONS[intent] || INTENT_INSTRUCTIONS.auto;
  const post = truncatePostText(postText);
  const trimmedSeed = String(seed || '').trim();

  const parts = [`Intent: ${intentInstruction}`];
  if (trimmedSeed) {
    parts.push(
      'My rough thought — express THIS as my point, improved and well-phrased. ' +
      'Do not replace my opinion with your own:\n"' + trimmedSeed + '"'
    );
  }
  parts.push(`The LinkedIn post:\n"""${post}"""`);

  return {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ role: 'user', parts: [{ text: parts.join('\n\n') }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: { type: 'ARRAY', items: { type: 'STRING' } },
      temperature: 0.9,
      maxOutputTokens: 400,
    },
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/prompt.test.js`
Expected: PASS — all 6 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/prompt.js test/prompt.test.js
git commit -m "feat: pure Gemini request builder with intent + seed (TDD)"
```

---

## Task 3: `parse.js` — response parser + error mapping (TDD)

**Files:**
- Create: `src/parse.js`
- Test: `test/parse.test.js`

**Interfaces:**
- Produces:
  - `class ParseError extends Error` with a `.raw` (string|null) property.
  - `parseReplies(geminiResponse: object): string[]` — digs `candidates[0].content.parts[0].text`, strips ```` ```json ```` fences, `JSON.parse`s a string array, returns up to 3 non-empty trimmed strings. Throws `ParseError` (with `.raw` = the text when available) on failure.
  - `mapApiError(status: number): {error: string, message: string}`.
- Consumes: nothing.

- [ ] **Step 1: Write the failing test**

```js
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/parse.test.js`
Expected: FAIL — `Cannot find module '../src/parse.js'`.

- [ ] **Step 3: Write minimal implementation**

```js
// src/parse.js — PURE.
export class ParseError extends Error {
  constructor(message, raw = null) {
    super(message);
    this.name = 'ParseError';
    this.raw = raw;
  }
}

function extractText(resp) {
  const text = resp?.candidates?.[0]?.content?.parts?.[0]?.text;
  return typeof text === 'string' ? text : null;
}

function stripFences(text) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  return (fenced ? fenced[1] : text).trim();
}

export function parseReplies(resp) {
  const text = extractText(resp);
  if (!text) throw new ParseError('empty response', null);

  let data;
  try {
    data = JSON.parse(stripFences(text));
  } catch {
    throw new ParseError('not JSON', text);
  }
  if (!Array.isArray(data)) throw new ParseError('not an array', text);

  const replies = data
    .filter((s) => typeof s === 'string')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);

  if (replies.length === 0) throw new ParseError('no usable replies', text);
  return replies;
}

export function mapApiError(status) {
  if (status === 401 || status === 403) {
    return { error: 'bad_key', message: 'Key rejected — check it in settings.' };
  }
  if (status === 429) {
    return { error: 'rate_limit', message: 'Gemini is busy — try again in a moment.' };
  }
  return { error: 'api', message: `Gemini error (${status}). Try again.` };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/parse.test.js`
Expected: PASS — all 7 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/parse.js test/parse.test.js
git commit -m "feat: defensive Gemini response parser + error mapping (TDD)"
```

---

## Task 4: `generate.js` — orchestrator (TDD)

**Files:**
- Create: `src/generate.js`
- Test: `test/generate.test.js`

**Interfaces:**
- Consumes: `buildGeminiRequest`, `GEMINI_URL` (Task 2); `parseReplies`, `mapApiError`, `ParseError` (Task 3).
- Produces: `runGenerate({postText, intent, seed}, {getApiKey, fetchFn}): Promise<{replies}|{error,message}|{replies,degraded}>`.
  - `getApiKey: () => Promise<string>` — injected so it's testable (real one reads `chrome.storage.local`).
  - `fetchFn: typeof fetch` — injected (real one is global `fetch`).
  - No key → `{error:'no_key', message}`. Network throw → `{error:'network', message}`. `!res.ok` → `mapApiError(status)`. Parse fail **with** raw text → `{replies:[raw], degraded:true}`. Parse fail without raw → `{error:'parse', message}`.

- [ ] **Step 1: Write the failing test**

```js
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/generate.test.js`
Expected: FAIL — `Cannot find module '../src/generate.js'`.

- [ ] **Step 3: Write minimal implementation**

```js
// src/generate.js — orchestrator. Pure given injected getApiKey + fetchFn.
import { buildGeminiRequest, GEMINI_URL } from './prompt.js';
import { parseReplies, mapApiError, ParseError } from './parse.js';

export async function runGenerate({ postText, intent, seed }, { getApiKey, fetchFn }) {
  const key = await getApiKey();
  if (!key) {
    return { error: 'no_key', message: 'Add your Gemini API key in the extension settings.' };
  }

  const body = buildGeminiRequest({ postText, intent, seed });

  let res;
  try {
    res = await fetchFn(GEMINI_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
    });
  } catch {
    return { error: 'network', message: 'No response — check your connection.' };
  }

  if (!res.ok) return mapApiError(res.status);

  let json;
  try {
    json = await res.json();
  } catch {
    return { error: 'parse', message: 'Got an unexpected response — try again.' };
  }

  try {
    return { replies: parseReplies(json) };
  } catch (e) {
    if (e instanceof ParseError && e.raw) {
      return { replies: [e.raw.trim()], degraded: true };
    }
    return { error: 'parse', message: 'Got an unexpected response — try again.' };
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/generate.test.js`
Expected: PASS — all 7 tests pass.

- [ ] **Step 5: Run the full suite**

Run: `npm test`
Expected: PASS — all 20 tests across the three files green.

- [ ] **Step 6: Commit**

```bash
git add src/generate.js test/generate.test.js
git commit -m "feat: generate orchestrator with injected deps (TDD)"
```

---

## Task 5: `background.js` — chrome adapter

**Files:**
- Modify: `src/background.js` (replace stub)

**Interfaces:**
- Consumes: `runGenerate` (Task 4).
- Produces: a `chrome.runtime.onMessage` handler for `{type:'generate', postText, intent, seed}` that responds with `{replies}|{error,message}`. Real `getApiKey` reads `chrome.storage.local.geminiApiKey`; real `fetchFn` is global `fetch`.

- [ ] **Step 1: Implement the adapter**

```js
// background.js — service worker (ES module). Thin wiring around runGenerate.
import { runGenerate } from './generate.js';

const getApiKey = () =>
  new Promise((resolve) =>
    chrome.storage.local.get('geminiApiKey', (r) => resolve(r.geminiApiKey || ''))
  );

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type !== 'generate') return false;
  runGenerate(
    { postText: msg.postText, intent: msg.intent, seed: msg.seed },
    { getApiKey, fetchFn: (...a) => fetch(...a) }
  )
    .then(sendResponse)
    .catch((e) => sendResponse({ error: 'unknown', message: String(e?.message || e) }));
  return true; // keep the message channel open for the async response
});
```

- [ ] **Step 2: Reload + verify wiring**

Manual: `chrome://extensions` → reload the extension. Open the service worker console. Save a key first (Task 9) OR temporarily run in the SW console:
```js
chrome.runtime.sendMessage({type:'generate', postText:'We are hiring two engineers.', intent:'auto', seed:''}, console.log);
```
Expected (no key yet): `{error:'no_key', message:'Add your Gemini API key…'}`. No exceptions. (Full happy-path verified in Task 9/10 once a key exists.)

- [ ] **Step 3: Commit**

```bash
git add src/background.js
git commit -m "feat: service worker wires generate to chrome storage + fetch"
```

---

## Task 6: `selectors.js` — LinkedIn DOM config + finders

**Files:**
- Create: `src/selectors.js`

**Interfaces:**
- Produces a global `window.AIR` with:
  - `AIR.SELECTORS` — the selector strings (one edit point).
  - `AIR.findPosts(): Element[]` — post containers currently in the DOM.
  - `AIR.findActionBar(postEl): Element|null` — where to inject the button.
  - `AIR.findPostText(postEl): string` — the post's visible text.
  - `AIR.findCommentButton(postEl): Element|null` — opens the comment editor.
  - `AIR.findCommentBox(postEl): Element|null` — the contenteditable to insert into.
- Consumes: nothing (classic script, runs before `content.js`).

> ⚠ **These selectors are LinkedIn's undocumented DOM as best known on 2026-06-29 and MUST be confirmed live in Step 2.** This file is the *only* place to fix selector drift.

- [ ] **Step 1: Create the config + finders**

```js
// selectors.js — classic script. The ONLY file to edit when LinkedIn changes its DOM.
(() => {
  const AIR = (window.AIR = window.AIR || {});

  AIR.SELECTORS = {
    // A feed post container. Multiple fallbacks, tried in order.
    post: ['div.feed-shared-update-v2', 'div[data-id^="urn:li:activity"]', 'div.fie-impression-container'],
    // The like/comment/repost action row inside a post.
    actionBar: ['.feed-shared-social-action-bar', '.social-actions-buttons', '.feed-shared-social-actions'],
    // The post's main text body.
    postText: ['.update-components-text', '.feed-shared-update-v2__description', '.update-components-update-v2__commentary'],
    // The "Comment" button that reveals the editor.
    commentButton: ['button[aria-label*="Comment" i]', 'button.comment-button'],
    // The contenteditable comment box (Quill editor).
    commentBox: ['.comments-comment-box .ql-editor[contenteditable="true"]', 'div.ql-editor[contenteditable="true"]'],
  };

  const firstMatch = (root, list) => {
    for (const sel of list) { const el = root.querySelector(sel); if (el) return el; }
    return null;
  };

  AIR.findPosts = () => {
    const out = new Set();
    for (const sel of AIR.SELECTORS.post) document.querySelectorAll(sel).forEach((el) => out.add(el));
    return [...out];
  };
  AIR.findActionBar = (postEl) => firstMatch(postEl, AIR.SELECTORS.actionBar);
  AIR.findPostText = (postEl) => {
    const el = firstMatch(postEl, AIR.SELECTORS.postText);
    return el ? el.innerText.replace(/\s*…\s*more\s*$/i, '').trim() : '';
  };
  AIR.findCommentButton = (postEl) => firstMatch(postEl, AIR.SELECTORS.commentButton);
  AIR.findCommentBox = (postEl) => firstMatch(postEl, AIR.SELECTORS.commentBox);
})();
```

- [ ] **Step 2: Verify selectors against live LinkedIn**

Manual: open a LinkedIn feed, DevTools console (page context), paste and run:
```js
const posts = AIR.findPosts();
console.log('posts found:', posts.length);
console.log('first post text:', AIR.findPostText(posts[0]));
console.log('action bar:', AIR.findActionBar(posts[0]));
```
Expected: `posts found` > 0, real post text printed, action bar element found. **If any are null/empty, inspect the live DOM and update the matching array in `AIR.SELECTORS` — only this file.** Re-run until all resolve.

- [ ] **Step 3: Commit**

```bash
git add src/selectors.js
git commit -m "feat: isolated LinkedIn selector config + finders (verified live)"
```

---

## Task 7: `content.css` — button + panel styles

**Files:**
- Modify: `src/content.css`

**Interfaces:**
- Produces CSS for classes used by `content.js`: `.air-btn`, `.air-panel`, `.air-chips`, `.air-chip`, `.air-chip--active`, `.air-seed`, `.air-go`, `.air-cards`, `.air-card`, `.air-card__text`, `.air-card__actions`, `.air-insert`, `.air-copy`, `.air-msg`, `.air-spin`, `.air-close`.
- Consumes: nothing.

- [ ] **Step 1: Write the styles**

```css
/* content.css — all classes prefixed .air- to avoid clashing with LinkedIn. */
.air-btn{display:inline-flex;align-items:center;gap:4px;font:600 13px/1 system-ui,sans-serif;
  color:#0a66c2;background:transparent;border:0;cursor:pointer;padding:8px 10px;border-radius:6px}
.air-btn:hover{background:#eaf3fb}
.air-panel{margin:8px 0;padding:12px;border:1px solid #d6dadf;border-radius:10px;background:#fff;
  font:14px/1.45 system-ui,sans-serif;color:#1d2226;position:relative}
.air-close{position:absolute;top:8px;right:8px;border:0;background:transparent;font-size:16px;cursor:pointer;color:#6a7178}
.air-chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;padding-right:20px}
.air-chip{font:500 12px/1 system-ui;padding:6px 10px;border:1px solid #c3c9cf;border-radius:999px;
  background:#fff;cursor:pointer;color:#3d4146}
.air-chip--active{background:#0a66c2;border-color:#0a66c2;color:#fff}
.air-seed{width:100%;box-sizing:border-box;min-height:38px;resize:vertical;padding:8px;
  border:1px solid #c3c9cf;border-radius:8px;font:14px/1.4 system-ui;margin-bottom:10px}
.air-go{font:600 13px/1 system-ui;background:#0a66c2;color:#fff;border:0;border-radius:999px;
  padding:9px 16px;cursor:pointer}
.air-go:disabled{opacity:.55;cursor:default}
.air-cards{display:flex;flex-direction:column;gap:8px;margin-top:12px}
.air-card{border:1px solid #e3e6e9;border-radius:8px;padding:10px;background:#f7f9fb}
.air-card__text{white-space:pre-wrap;margin-bottom:8px}
.air-card__actions{display:flex;gap:8px}
.air-insert{font:600 12px/1 system-ui;background:#0a66c2;color:#fff;border:0;border-radius:6px;padding:7px 12px;cursor:pointer}
.air-copy{font:600 12px/1 system-ui;background:#eaf3fb;color:#0a66c2;border:0;border-radius:6px;padding:7px 12px;cursor:pointer}
.air-msg{color:#915907;background:#fdf3e3;border-radius:8px;padding:8px 10px;margin-top:8px;font-size:13px}
.air-spin{display:inline-block;width:14px;height:14px;border:2px solid #fff;border-top-color:transparent;
  border-radius:50%;animation:air-rot .7s linear infinite;vertical-align:-2px}
@keyframes air-rot{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.air-spin{animation:none}}
```

- [ ] **Step 2: Commit**

```bash
git add src/content.css
git commit -m "feat: scoped styles for AI Reply button + panel"
```

---

## Task 8: `content.js` — injection, panel, insert

**Files:**
- Modify: `src/content.js` (replace stub)

**Interfaces:**
- Consumes: global `AIR` finders (Task 6); message protocol to `background.js` (Task 5); CSS classes (Task 7).
- Produces: the full inline experience — one ✨ button per post (idempotent), a panel with intent chips + seed box + Generate, 3 reply cards, insert-into-comment-box with copy fallback. Default intent read from `chrome.storage.local.defaultIntent` (fallback `auto`).

- [ ] **Step 1: Implement the content script**

```js
// content.js — DOM glue (classic script). Depends on global AIR (selectors.js).
(() => {
  const MARK = 'data-air-injected';
  const INTENTS = [
    ['auto', 'Auto'], ['insightful', 'Insightful'], ['agree_expand', 'Agree & Expand'],
    ['congratulate', 'Congratulate'], ['ask_question', 'Ask Question'],
  ];
  let defaultIntent = 'auto';
  chrome.storage.local.get('defaultIntent', (r) => { if (r.defaultIntent) defaultIntent = r.defaultIntent; });

  const el = (tag, cls, txt) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  };

  function injectButtons() {
    for (const post of AIR.findPosts()) {
      const bar = AIR.findActionBar(post);
      if (!bar || bar.hasAttribute(MARK)) continue;
      bar.setAttribute(MARK, '1');
      const btn = el('button', 'air-btn', '✨ AI Reply');
      btn.addEventListener('click', (e) => { e.preventDefault(); togglePanel(post, bar, btn); });
      bar.appendChild(btn);
    }
  }

  function togglePanel(post, bar, btn) {
    const existing = bar.parentElement.querySelector(':scope > .air-panel');
    if (existing) { existing.remove(); return; }
    document.querySelectorAll('.air-panel').forEach((p) => p.remove()); // one open at a time
    bar.parentElement.insertBefore(buildPanel(post), bar.nextSibling);
  }

  function buildPanel(post) {
    const panel = el('div', 'air-panel');
    let intent = defaultIntent;

    const close = el('button', 'air-close', '✕');
    close.addEventListener('click', () => panel.remove());

    const chips = el('div', 'air-chips');
    INTENTS.forEach(([key, label]) => {
      const chip = el('button', 'air-chip' + (key === intent ? ' air-chip--active' : ''), label);
      chip.addEventListener('click', () => {
        intent = key;
        chips.querySelectorAll('.air-chip').forEach((c) => c.classList.remove('air-chip--active'));
        chip.classList.add('air-chip--active');
      });
      chips.appendChild(chip);
    });

    const seed = el('textarea', 'air-seed');
    seed.placeholder = 'Your rough thought (optional)…';

    const go = el('button', 'air-go', 'Generate');
    const cards = el('div', 'air-cards');

    go.addEventListener('click', async () => {
      const postText = AIR.findPostText(post);
      cards.innerHTML = '';
      if (!postText) { showMsg(cards, "Couldn't read this post."); return; }
      go.disabled = true; go.innerHTML = '<span class="air-spin"></span> Generating…';
      let resp;
      try {
        resp = await chrome.runtime.sendMessage({ type: 'generate', postText, intent, seed: seed.value });
      } catch (e) { resp = { error: 'unknown', message: String(e?.message || e) }; }
      go.disabled = false; go.textContent = 'Generate';
      renderResult(cards, post, resp);
    });

    panel.append(close, chips, seed, go, cards);
    return panel;
  }

  function showMsg(cards, text) {
    cards.innerHTML = '';
    cards.appendChild(el('div', 'air-msg', text));
  }

  function renderResult(cards, post, resp) {
    cards.innerHTML = '';
    if (!resp || resp.error) {
      const m = resp?.message || 'Something went wrong.';
      const box = el('div', 'air-msg', m);
      if (resp?.error === 'no_key') {
        const link = el('a', null, ' Open settings');
        link.href = '#'; link.style.color = '#0a66c2';
        link.addEventListener('click', (e) => { e.preventDefault(); chrome.runtime.openOptionsPage?.(); });
        box.appendChild(link);
      }
      cards.appendChild(box);
      return;
    }
    if (resp.degraded) cards.appendChild(el('div', 'air-msg', 'Response was unstructured — showing best effort.'));
    resp.replies.forEach((text) => cards.appendChild(buildCard(text, post)));
  }

  function buildCard(text, post) {
    const card = el('div', 'air-card');
    card.appendChild(el('div', 'air-card__text', text));
    const actions = el('div', 'air-card__actions');
    const insert = el('button', 'air-insert', 'Insert');
    const copy = el('button', 'air-copy', 'Copy');
    insert.addEventListener('click', () => insertReply(post, text, card));
    copy.addEventListener('click', async () => {
      await navigator.clipboard.writeText(text); copy.textContent = 'Copied ✓';
      setTimeout(() => (copy.textContent = 'Copy'), 1500);
    });
    actions.append(insert, copy);
    card.appendChild(actions);
    return card;
  }

  async function insertReply(post, text, card) {
    // Open the comment editor if needed, then insert.
    let box = AIR.findCommentBox(post);
    if (!box) {
      AIR.findCommentButton(post)?.click();
      box = await waitFor(() => AIR.findCommentBox(post), 1500);
    }
    if (!box) {
      await navigator.clipboard.writeText(text);
      showMsg(card.parentElement, "Couldn't find the comment box — copied it instead, paste manually.");
      return;
    }
    box.focus();
    // execCommand insertText fires the input events LinkedIn's Quill editor listens for.
    const ok = document.execCommand && document.execCommand('insertText', false, text);
    if (!ok) {
      box.textContent = text;
      box.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
    }
    box.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function waitFor(fn, ms) {
    return new Promise((resolve) => {
      const t0 = Date.now();
      (function poll() {
        const v = fn();
        if (v) return resolve(v);
        if (Date.now() - t0 > ms) return resolve(null);
        setTimeout(poll, 100);
      })();
    });
  }

  // Inject now + on SPA mutations (debounced).
  let pending = null;
  const observer = new MutationObserver(() => {
    if (pending) return;
    pending = setTimeout(() => { pending = null; injectButtons(); }, 400);
  });
  observer.observe(document.body, { childList: true, subtree: true });
  injectButtons();
})();
```

- [ ] **Step 2: Live test — button injection + generation**

Manual (needs a saved key — do Task 9 first, then return here): reload extension, open LinkedIn feed.
- ✨ AI Reply appears once per post; scroll → new posts get it, no duplicates.
- Click → panel opens; only one panel open at a time; ✕ closes it.
- Pick an intent, click Generate → spinner → 3 cards within a few seconds.
- Empty seed → replies from the post. Filled seed (e.g. "I think hybrid beats fully remote") → replies clearly express that point, warm tone.

- [ ] **Step 3: Live test — insert**

Manual: on a real post, click **Insert** on one card. Expected: comment editor opens (if closed), the reply text lands in it, editable, **not posted**. Click **Copy** on another → clipboard holds it. (Then optionally post a real test comment to fully confirm — see Task 10.)

- [ ] **Step 4: Commit**

```bash
git add src/content.js
git commit -m "feat: inline button, panel, 3-reply cards, comment-box insert"
```

---

## Task 9: `options.html` + `options.js` — key entry

**Files:**
- Create: `src/options.html`, `src/options.js`

**Interfaces:**
- Consumes: `GEMINI_URL` (Task 2) for the "Test key" ping.
- Produces: a settings page storing `geminiApiKey` + `defaultIntent` in `chrome.storage.local`, with a "Test key" button that pings Gemini.

- [ ] **Step 1: Create `options.html`**

```html
<!doctype html>
<html><head><meta charset="utf-8"><title>LinkedIn AI Reply — Settings</title>
<style>
  body{font:15px/1.5 system-ui,sans-serif;max-width:440px;margin:32px auto;padding:0 16px;color:#1d2226}
  h1{font-size:18px} label{display:block;font-weight:600;margin:16px 0 6px}
  input,select{width:100%;box-sizing:border-box;padding:9px;border:1px solid #c3c9cf;border-radius:8px;font:15px system-ui}
  button{margin-top:16px;background:#0a66c2;color:#fff;border:0;border-radius:999px;padding:10px 18px;font:600 14px system-ui;cursor:pointer}
  #status{margin-top:12px;font-size:13px} a{color:#0a66c2}
</style></head>
<body>
  <h1>✨ LinkedIn AI Reply — Settings</h1>
  <label for="key">Gemini API key</label>
  <input id="key" type="password" placeholder="AIza…" autocomplete="off">
  <div style="font-size:12px;margin-top:6px">Get a free key at
    <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio</a>.
    Stored only in this browser.</div>
  <label for="intent">Default intent</label>
  <select id="intent">
    <option value="auto">Auto</option><option value="insightful">Insightful</option>
    <option value="agree_expand">Agree &amp; Expand</option>
    <option value="congratulate">Congratulate</option><option value="ask_question">Ask Question</option>
  </select>
  <button id="save">Save</button>
  <button id="testkey" style="background:#eaf3fb;color:#0a66c2">Test key</button>
  <div id="status"></div>
  <script type="module" src="options.js"></script>
</body></html>
```

- [ ] **Step 2: Create `options.js`**

```js
// options.js — module. Saves settings + tests the key.
import { GEMINI_URL } from './prompt.js';

const $ = (id) => document.getElementById(id);
const status = (msg, ok) => { $('status').textContent = msg; $('status').style.color = ok ? '#0a7a36' : '#915907'; };

chrome.storage.local.get(['geminiApiKey', 'defaultIntent'], (r) => {
  if (r.geminiApiKey) $('key').value = r.geminiApiKey;
  if (r.defaultIntent) $('intent').value = r.defaultIntent;
});

$('save').addEventListener('click', () => {
  chrome.storage.local.set({ geminiApiKey: $('key').value.trim(), defaultIntent: $('intent').value },
    () => status('Saved ✓', true));
});

$('testkey').addEventListener('click', async () => {
  const key = $('key').value.trim();
  if (!key) return status('Enter a key first.', false);
  status('Testing…', true);
  try {
    const res = await fetch(GEMINI_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ parts: [{ text: 'ping' }] }],
        generationConfig: { maxOutputTokens: 1 } }),
    });
    status(res.ok ? 'Key works ✓' : `Key rejected (${res.status}).`, res.ok);
  } catch { status('Network error.', false); }
});
```

- [ ] **Step 3: Live test**

Manual: `chrome://extensions` → Details → **Extension options**. Paste your Gemini key (from `aistudio.google.com/apikey`), click **Test key** → "Key works ✓". Click **Save** → "Saved ✓". Reopen options → key + intent persist.

- [ ] **Step 4: Commit**

```bash
git add src/options.html src/options.js
git commit -m "feat: options page for API key + default intent with key test"
```

---

## Task 10: README + full live acceptance

**Files:**
- Create: `README.md`

**Interfaces:**
- Produces: user-facing setup/usage docs and the signed-off end-to-end test.

- [ ] **Step 1: Write `README.md`** (Caveman Lite — full sentences, no fluff)

```markdown
# LinkedIn AI Reply

Inline ✨ button on every LinkedIn post that writes 3 warm, concise comments with Gemini, then drops the one you pick into the comment box. You always edit and post it yourself — it never posts for you.

## Install (unpacked)
1. Get a free Gemini API key at https://aistudio.google.com/apikey
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, select this folder.
3. Open the extension's **Options**, paste your key, **Test key**, **Save**.

## Use
1. On any LinkedIn post, click **✨ AI Reply**.
2. Pick an intent (or leave Auto). Optionally type your own rough thought.
3. **Generate** → pick a reply → **Insert** → edit if you want → **Post** yourself.

## Privacy
Your API key lives only in this browser (`chrome.storage.local`). Only the post's text is sent to Google, only when you click Generate. No backend, no tracking.

## Cost
~₹0.01–0.03 per generate on `gemini-2.5-flash-lite`. To switch models, change `GEMINI_MODEL` in `src/prompt.js`.

## Develop
`npm test` runs the pure-logic unit tests (Node built-in runner, no dependencies). Browser parts are verified live. LinkedIn DOM changes? Fix only `src/selectors.js`.
```

- [ ] **Step 2: Full end-to-end acceptance (real proof)**

Manual walk on a **live LinkedIn post**, key saved:
1. ✨ button present, dedup-clean after scrolling.
2. Auto + each of the 4 intents → 3 sensible, distinct, warm, short replies.
3. Seed empty vs filled behaves per spec (filled = your point, improved).
4. One Gemini call per Generate — confirm in DevTools Network (filter `generativelanguage`): exactly one request.
5. Insert lands text in the right post's box, editable, not posted.
6. No-key and bad-key paths show the friendly messages.
7. **Post one real test comment** end-to-end to confirm the inserted text actually submits through LinkedIn. Delete it after.

- [ ] **Step 3: Final commit**

```bash
git add README.md
git commit -m "docs: README + signed-off live acceptance"
```

---

## Self-Review (completed by plan author)

**Spec coverage:** Inline button/panel/3-cards/insert → Tasks 6–8. Intent chips + seed → Tasks 2, 8. Warm/concise locked → Task 2 system prompt. Service worker holds key + one Gemini call → Tasks 4, 5. Model id in one constant, verified → Task 2. Options/key storage → Task 9. Error matrix (no_key/bad_key/rate_limit/network/parse/no-text/no-box) → Tasks 3, 4, 8. Security (key off page, never auto-post, min permissions) → Tasks 1, 5, 8. Selector isolation → Task 6. Token discipline (truncate, single call, maxOutputTokens) → Tasks 2, 4. README + live proof → Task 10. **No gaps.**

**Placeholder scan:** No TBD/TODO; every code step has complete code; manual steps name exact selectors/commands/expected output. The two genuinely runtime-unknowable items (live LinkedIn selector strings; whether the model honors `responseSchema`) are handled by explicit live-verification steps + the defensive parser — not placeholders.

**Type consistency:** `buildGeminiRequest`, `GEMINI_URL`, `GEMINI_MODEL` (Task 2) used identically in Tasks 4, 9. `parseReplies`/`mapApiError`/`ParseError` (Task 3) used in Task 4. `runGenerate({postText,intent,seed},{getApiKey,fetchFn})` (Task 4) used in Task 5. Message shape `{type:'generate',postText,intent,seed}` → `{replies}|{error,message}|{degraded}` consistent across Tasks 5, 8. Intent keys `auto|insightful|agree_expand|congratulate|ask_question` consistent across Tasks 2, 8, 9. `AIR.*` finder names consistent across Tasks 6, 8. Consistent.
```
