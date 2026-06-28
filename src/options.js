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
