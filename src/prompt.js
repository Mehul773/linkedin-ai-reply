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
