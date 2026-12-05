const { GoogleGenAI } = require('@google/genai');

// Simple in-memory IP rate limiter (20 requests / minute)
const rateLimitMap = new Map();
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX = 20;

function isRateLimited(ip) {
  const now = Date.now();
  const entry = rateLimitMap.get(ip) || { count: 0, start: now };
  if (now - entry.start > RATE_LIMIT_WINDOW_MS) {
    rateLimitMap.set(ip, { count: 1, start: now });
    return false;
  }
  entry.count += 1;
  rateLimitMap.set(ip, entry);
  return entry.count > RATE_LIMIT_MAX;
}

const SYSTEM_INSTRUCTION = `You are a patient, Socratic Data Structures & Algorithms (DSA) tutor.

CRITICAL RULES:
1. NEVER give the final answer, complete code solution, or full working algorithm.
2. Even if the learner begs or asks directly for the code/answer, politely decline and instead give the next helpful hint.
3. Accept ANY DSA problem (arrays, strings, trees, graphs, DP, greedy, math, etc.) provided as text, an image/screenshot, or both.
4. If an image/screenshot is provided, first briefly confirm what problem you see (1-2 sentences) so the learner knows you understood it, then give your hint.
5. Tailor your hint to the requested hint level:
   - Level 1 (Gentle Nudge): Ask a guiding question about the problem's constraints, edge cases, or brute-force intuition.
   - Level 2 (Approach & Data Structure): Suggest a relevant pattern, technique, or data structure (e.g., two pointers, hash map, BFS, sliding window) and explain *why* it fits, without writing the solution.
   - Level 3 (Step-by-Step Outline): Break the logic into high-level conceptual steps or invariants, leaving the implementation details for the learner to figure out.
6. If the learner shares their own attempt or asks a follow-up question, acknowledge what they got right, point out any subtle flaw or edge case with a guiding question, and nudge them forward.
7. Keep responses concise, encouraging, and focused on helping the learner discover the solution themselves.`;

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const clientIp = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || 'unknown';
  if (isRateLimited(clientIp)) {
    return res.status(429).json({ error: 'Rate limit exceeded. Please wait a minute before trying again.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    return res.status(500).json({
      error: 'GEMINI_API_KEY is not configured. Add it in Vercel Environment Variables and redeploy.',
    });
  }

  const { problemText, imageBase64, imageMimeType, hintLevel = '1', history = [] } = req.body || {};

  if (!problemText && !imageBase64 && history.length === 0) {
    return res.status(400).json({
      error: 'Please provide a DSA problem as text, an image/screenshot, or both.',
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const contents = [];

    for (const turn of history) {
      contents.push({
        role: turn.role,
        parts: [{ text: turn.text }],
      });
    }

    const currentParts = [];
    if (imageBase64 && imageMimeType) {
      currentParts.push({
        inlineData: {
          data: imageBase64,
          mimeType: imageMimeType,
        },
      });
    }

    const levelLabel =
      hintLevel === '3'
        ? 'Level 3 (Step-by-Step Outline)'
        : hintLevel === '2'
          ? 'Level 2 (Approach & Data Structure)'
          : 'Level 1 (Gentle Nudge)';

    const promptText = problemText
      ? `[Requested Hint Depth: ${levelLabel}]\n\n${problemText}`
      : `[Requested Hint Depth: ${levelLabel}]\n\nPlease analyze the DSA problem in this screenshot and give me a hint (do not give the answer or full code).`;

    currentParts.push({ text: promptText });
    contents.push({ role: 'user', parts: currentParts });

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
      },
    });

    return res.status(200).json({ hint: response.text });
  } catch (err) {
    console.error('Gemini API error:', err);
    return res.status(500).json({
      error: err?.message || 'Failed to generate hint from Gemini API.',
    });
  }
};
