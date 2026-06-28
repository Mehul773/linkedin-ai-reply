# LinkedIn AI Reply — Chrome Extension (MVP) — Design Spec

- **Date:** 2026-06-29
- **Owner:** Mehul
- **Status:** Approved design → ready for implementation plan
- **Type:** Personal Chrome extension (Manifest V3), Gemini-powered

---

## 1. Problem & Overview

Writing good LinkedIn comments is slow: read post → think → type → second-guess. Today the loop involves screenshots / copy-paste into a chatbot. This extension removes that: an inline **✨ AI Reply** button on each post generates 3 warm, concise comments from the post's own content, one click drops the chosen one into LinkedIn's real comment box.

Goal beyond convenience: more thoughtful comments = more reach = inbound for the LinkedIn comeback / income goal.

**Personal tool.** Loaded unpacked for MVP. If ever published, each user supplies their **own** Gemini API key — no proxy, no shared quota.

---

## 2. Goals / Non-Goals

**Goals**
- Kill screenshots + copy-paste. Read post from DOM directly.
- Generate 3 replies that sound human, warm, and concise (quality > quantity).
- Let user steer with **Intent** + an optional **own rough thought** seed.
- One-click insert into LinkedIn's native comment box.
- Minimal Gemini token cost (single call returns all 3 replies).

**Non-Goals (MVP)**
- No auto-posting. Human always reviews and clicks Post.
- No replying to *other people's comments* (top-level post comments only). → v2.
- No Chrome Web Store publish. → later.
- No tone selector. **Tone is always Warm** (locked).
- No length selector. Always short/concise (locked).
- No backend, no proxy, no analytics, no account.

---

## 3. User Flow

1. User scrolls LinkedIn feed or opens a post.
2. A **✨ AI Reply** button is injected into each post's action bar.
3. Click → inline panel expands in place.
4. Panel:
   - **Intent chips:** Insightful · Agree & Expand · Congratulate · Ask Question · **Auto** (default selected).
   - **Optional textarea:** "Your rough thought (optional)".
   - **Generate** button.
5. On Generate: content script grabs post text, sends `{postText, intent, seed}` to the service worker.
6. Service worker calls Gemini once → returns 3 replies.
7. Panel renders **3 reply cards** (each: text + **Insert** + **Copy**).
8. Click **Insert** → text is placed into LinkedIn's comment box (contenteditable), box focused, caret at end. User edits if wanted and clicks **Post** themselves.

### Seed behavior (the "write it in your own way" rule)
- **Seed empty** → AI writes the comment purely from the post content, per chosen intent.
- **Seed filled** → AI treats the seed as the user's actual point/opinion and shapes it into a warm, well-phrased comment matching the chosen intent. It expresses *the user's* idea better — it does not replace it with its own take.

---

## 4. UI Spec

**Injected button**
- Small pill/icon "✨ AI Reply" added once per post, near the Like/Comment/Repost action row.
- Idempotent: a `data-air-injected` marker prevents duplicate buttons on re-render.

**Inline panel** (one open at a time)
- Expands directly under the clicked post's action row (or above the comment box).
- Compact: intent chips row, optional textarea (2 lines, autoexpand), Generate button.
- States: idle → loading (spinner on Generate) → results (3 cards) → error (inline message + Retry).
- Close: ✕ button or clicking the ✨ button again.

**Reply cards**
- 3 cards, each shows the reply text, an **Insert** primary button, a **Copy** secondary button.
- Optional small **Regenerate** link re-runs the same request (counts as a new Gemini call — labeled so cost is visible).

**Options page** (extension options, opened from toolbar icon / `chrome://extensions` → Details → Extension options)
- **Gemini API key** input (password field) + Save. Stored in `chrome.storage.local`.
- **Default intent** dropdown (defaults to Auto).
- Link to Google AI Studio to get a key.
- "Test key" button → fires a tiny ping to verify the key works.

---

## 5. Architecture — Manifest V3

Files:

```
linkedin-ai-reply/
  manifest.json          # MV3 manifest
  src/
    content.js           # inject button + panel, read post, insert reply
    content.css           # panel + button styles (scoped, prefixed .air-*)
    background.js        # service worker: holds key, calls Gemini
    options.html
    options.js
    selectors.js          # ALL LinkedIn DOM selectors in one object (one-edit fixes)
    prompt.js             # system prompt + intent→instruction map + JSON schema
  icons/                  # 16/48/128 px ✨ icons
  docs/superpowers/specs/ # this spec
  README.md
```

**`manifest.json`**
- `manifest_version: 3`
- `permissions`: `["storage"]`
- `host_permissions`: `["https://*.linkedin.com/*", "https://generativelanguage.googleapis.com/*"]`
- `content_scripts`: match `https://*.linkedin.com/*`, inject `content.js` + `content.css`.
- `background.service_worker: src/background.js`
- `options_page: src/options.html`
- `action`: toolbar icon (opens options or a tiny menu).

**Content script (`content.js`)** — the fragile, DOM-heavy part.
- On load + via `MutationObserver` (LinkedIn is an SPA with infinite scroll), find post containers and inject the ✨ button once each.
- Read post text using `selectors.js`; truncate to ~1500 chars; strip "…see more" duplication.
- Render/destroy the inline panel; manage state.
- On Generate: `chrome.runtime.sendMessage({type:'generate', postText, intent, seed})`.
- On Insert: locate this post's comment box, focus it, set its text (contenteditable — dispatch proper `input` events so LinkedIn registers it), caret to end.

**Service worker (`background.js`)** — keeps key + network off the page.
- Listens for `generate` messages.
- Reads API key from `chrome.storage.local`; if missing → returns `{error:'no_key'}`.
- Builds the prompt (`prompt.js`), calls Gemini once, parses JSON `{replies:[3]}`, returns to content script.
- Centralized error mapping (no key / bad key / rate limit / network / parse fail).

**`selectors.js`** — single source of truth for every LinkedIn selector (post container, action bar, post text node, comment box). When LinkedIn changes its DOM, this is the only file to edit.

**Storage** — `chrome.storage.local`: `{ geminiApiKey, defaultIntent }`. Local only, never synced, never in code.

---

## 6. Gemini Integration

- **Model:** Gemini **Flash-Lite** tier (cheapest). Pin the exact current id at implementation — likely `gemini-2.5-flash-lite` — and **verify on the Google AI for Developers models page first** (model ids get retired; this has bitten us before).
- **Endpoint:** `POST https://generativelanguage.googleapis.com/v1beta/models/<id>:generateContent?key=<KEY>` (or current stable path — verify at build).
- **One call → 3 replies.** Ask for a strict JSON array of 3 strings (use `responseMimeType: application/json` + a response schema if supported on the chosen model). Parse and render. No 3 separate calls.
- **What we send:** truncated post text + intent instruction + optional seed + fixed system rules. Nothing else (no images, author name, reactions).
- **Token discipline:** short system prompt; cap post text ~1500 chars; cap each reply (e.g. ≤ ~50 words); `maxOutputTokens` set tight.

**System prompt (intent of it, finalized at build):**
- You write LinkedIn comments. Voice: warm, human, genuine. Concise — quality over quantity. No hashtags, no emoji spam, no "Great post!" filler, no corporate buzzwords, no "As an AI". Vary sentence openings. Return exactly 3 distinct replies as JSON.

**Intent → instruction map (`prompt.js`):**
- *Insightful* — add a non-obvious angle or takeaway.
- *Agree & Expand* — affirm, then build on it with one concrete addition.
- *Congratulate* — warm, specific congratulations (not generic).
- *Ask Question* — one thoughtful, genuine question that invites reply.
- *Auto* — pick whichever fits the post best.

**Cost:** ≈ ₹0.01–0.03 per generate. ₹1,000 budget ≈ tens of thousands of generations. Effectively free for personal use. (Standing paid Gemini budget already approved at account level.)

---

## 7. Error Handling

| Case | Behavior |
|---|---|
| No API key saved | Panel shows "Add your Gemini key in settings" + link to options page. |
| Invalid key (401/403) | "Key rejected — check it in settings." |
| Rate limit / 429 | "Gemini busy, try again in a moment." + Retry. |
| Network fail | "No response — check connection." + Retry. |
| JSON parse fail / <3 replies | Fallback: show whatever text came back as 1 card; log raw for debugging. |
| Post text not found | Button still shows; on Generate → "Couldn't read this post." (selector likely changed → `selectors.js`). |
| Comment box not found on Insert | "Couldn't find the comment box — paste manually" + auto-Copy the reply. |

---

## 8. Security & Privacy

- API key in `chrome.storage.local` only (Chrome-encrypted at rest). Never in source, never synced, never logged.
- Network calls + key live in the **service worker**, not the page — LinkedIn page JS can't read the key.
- Only public post text leaves the browser (to Google), and only on explicit Generate. No background scraping, no telemetry.
- **Never auto-posts.** Human reviews and posts. Keeps it assistive (not automation), lowers ToS risk, zero spam potential.
- Minimal permissions: `storage` + two host origins. No `tabs`, no broad host access.

---

## 9. Risks

- **LinkedIn DOM drift (highest).** Undocumented, changes without notice. Mitigation: all selectors isolated in `selectors.js`; graceful "couldn't read/insert" fallbacks; MutationObserver for SPA re-renders.
- **Contenteditable insert.** LinkedIn's comment box needs real `input`/`beforeinput` events to register typed text, not just `.textContent =`. Mitigation: dispatch proper synthetic events; fallback to auto-Copy if insert fails.
- **Model id retirement.** Mitigation: verify current id at build; keep id in one constant; surface raw API error in a debug path.

---

## 10. Testing / Acceptance

- Load unpacked in Chrome (Developer mode), open LinkedIn feed.
- ✨ button appears once per post; survives scroll + SPA navigation (no dupes, no missing).
- Each intent produces sensibly different replies; Auto works.
- Seed empty → reply from post; seed filled → reply expresses the seed's point, warm tone.
- Insert lands text in the correct post's comment box, editable, not posted.
- No key → friendly prompt to add one; bad key → clear error.
- One Gemini call per Generate (verify in network panel).

**Done = real proof:** walk the full path on a live LinkedIn post (button → generate → insert → manually post a test comment), not just "it loads".

---

## 11. Open items to finalize at build (not blockers)

- Exact Gemini model id + endpoint path (verify current).
- Whether Flash-Lite supports JSON response schema; if not, parse a fenced JSON array from text.
- Final selector strings for current LinkedIn DOM.
- Icon art for ✨.
