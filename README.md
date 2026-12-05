# Teach, Don't Tell — AI Binary Search Companion

A Socratic AI Learning Companion that guides learners through tracing **Binary Search** on `[3, 8, 12, 17, 23, 31, 38, 42, 56]` (target `31`) without spoiling the answer.

## Features
- **Prescribed 3-Turn Flow**: Maximum 3 learner turns, 2 progressive hints, and 1 neutral clarifying question enforced in application state.
- **Show Solution**: Explicit **Show Solution** button or plain request reveals the worked solution and ends the run.
- **Understanding Summary**: Assigns `Demonstrated Understanding`, `Developing`, or `Getting Started` with an evidence-based explanation and personalised next step.
- **Prompt-Injection & Off-Topic Resistance**: Redirects off-topic, empty, or injection attempts without leaking system instructions.
- **Start New Run**: Resets turn count, hint count, clarification flag, and conversation context.

## Tech Stack
- **Frontend**: Plain HTML, CSS, JavaScript (Gen-Z Neo-Brutalist Hacker Theme)
- **Backend**: Vercel Serverless Function (`api/hint.js`) + Express (`server.js`)
- **AI**: Google Gemini API (`gemini-3.5-flash-lite`) with structured JSON output

## Setup
```bash
npm install
cp .env.example .env
# Add GEMINI_API_KEY to .env
npm start
```
