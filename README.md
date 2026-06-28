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
