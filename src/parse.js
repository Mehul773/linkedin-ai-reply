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
