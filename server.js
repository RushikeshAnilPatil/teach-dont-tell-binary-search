const express = require('express');
const path = require('path');
const { GoogleGenAI } = require('@google/genai');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '15mb' }));
app.use(express.static(path.join(__dirname, 'public')));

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

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    hasApiKey: Boolean(process.env.GEMINI_API_KEY),
  });
});

app.post('/api/hint', async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    return res.status(500).json({
      error: 'GEMINI_API_KEY is not configured. Add it to your .env file and restart the server.',
    });
  }

  const { problemText, imageBase64, imageMimeType, hintLevel = '1', history = [] } = req.body;

  if (!problemText && !imageBase64 && history.length === 0) {
    return res.status(400).json({
      error: 'Please provide a DSA problem as text, an image/screenshot, or both.',
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });

    const contents = [];

    // Replay prior conversation turns if any
    for (const turn of history) {
      contents.push({
        role: turn.role,
        parts: [{ text: turn.text }],
      });
    }

    // Build current user turn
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

    contents.push({
      role: 'user',
      parts: currentParts,
    });

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
      },
    });

    res.json({ hint: response.text });
  } catch (err) {
    console.error('Gemini API error:', err);
    res.status(500).json({
      error: err?.message || 'Failed to generate hint from Gemini API.',
    });
  }
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`DSA Hint Tutor running at http://localhost:${PORT}`);
  });
}

module.exports = app;
