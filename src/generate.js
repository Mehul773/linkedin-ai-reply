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
