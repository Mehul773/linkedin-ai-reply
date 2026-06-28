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
