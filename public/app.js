const getHintBtn = document.getElementById('getHintBtn');
const showSolutionBtn = document.getElementById('showSolutionBtn');
const newProblemBtn = document.getElementById('newProblemBtn');
const chatMessages = document.getElementById('chatMessages');
const followUpForm = document.getElementById('followUpForm');
const followUpInput = document.getElementById('followUpInput');
const followUpBtn = document.getElementById('followUpBtn');
const hintCounterEl = document.getElementById('hintCounter');
const attemptCounterEl = document.getElementById('attemptCounter');
const clarifyCounterEl = document.getElementById('clarifyCounter');
const copyLastHintBtn = document.getElementById('copyLastHintBtn');
const followupChips = document.querySelectorAll('.followup-chip');
const pinnedAttemptEl = document.getElementById('pinnedAttempt');

let conversationHistory = [];
let isLoading = false;
let turnsUsed = 0;
let hintsGiven = 0;
let clarificationUsed = 0;
let runEnded = false;
let lastHintText = '';

const MAX_TURNS = 3;
const MAX_HINTS = 2;
const MAX_CLARIFY = 1;

function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function formatMarkdown(text) {
  let html = escapeHtml(text);
  html = html.replace(/```[\w]*\n?([\s\S]*?)```/g, '<pre><code>$1</code></pre>');
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  return html;
}

function appendMessage(role, text) {
  const empty = chatMessages.querySelector('.empty-state');
  if (empty) empty.remove();

  const div = document.createElement('div');
  div.className = `message ${role}`;
  if (role === 'tutor') {
    div.innerHTML = formatMarkdown(text);
  } else {
    div.textContent = text;
  }
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function updateCounters() {
  attemptCounterEl.textContent = `TURN: ${turnsUsed}/${MAX_TURNS}`;
  hintCounterEl.textContent = `HINTS: ${hintsGiven}/${MAX_HINTS}`;
  clarifyCounterEl.textContent = `CLARIFY: ${clarificationUsed}/${MAX_CLARIFY}`;
}

function setLoading(loading) {
  isLoading = loading;
  const locked = runEnded || turnsUsed >= MAX_TURNS;
  getHintBtn.disabled = loading || locked;
  showSolutionBtn.disabled = loading || locked;
  getHintBtn.textContent = loading ? 'PROCESSING...' : locked ? 'RUN ENDED' : 'Submit Attempt';
  const hasHistory = conversationHistory.length > 0;
  followUpInput.disabled = loading || !hasHistory || locked;
  followUpBtn.disabled = loading || !hasHistory || locked;
  followupChips.forEach((btn) => {
    const isNextHint = btn.dataset.prompt === 'Give me the next hint.';
    btn.disabled = loading || !hasHistory || locked || (isNextHint && hintsGiven >= MAX_HINTS);
  });
}

function renderSummary(label, reason, nextStep) {
  const summaryText = `**UNDERSTANDING SUMMARY**\n**Level:** ${label}\n**Why:** ${reason}\n**Next Step:** ${nextStep}`;
  appendMessage('tutor', summaryText);
}

async function submitTurn({ text, showSolutionRequested = false }) {
  if (isLoading || runEnded || turnsUsed >= MAX_TURNS) return;

  turnsUsed += 1;
  updateCounters();
  setLoading(true);

  const userDisplay = showSolutionRequested ? 'Show me the solution.' : text || '(empty input)';
  appendMessage('user', userDisplay);

  try {
    const res = await fetch('/api/hint', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        problemText: text,
        turn: turnsUsed,
        hintsUsed: hintsGiven,
        clarificationUsed,
        showSolutionRequested,
        history: conversationHistory,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      appendMessage('error', data.error || 'Something went wrong.');
      return;
    }

    if (data.action === 'hint' && hintsGiven < MAX_HINTS) {
      hintsGiven += 1;
    } else if (data.action === 'clarify' && clarificationUsed < MAX_CLARIFY) {
      clarificationUsed += 1;
    }

    lastHintText = data.message;
    copyLastHintBtn.disabled = false;
    conversationHistory.push({ role: 'user', text: userDisplay });
    conversationHistory.push({ role: 'model', text: data.message });
    appendMessage('tutor', data.message);

    if (data.action === 'correct') {
      runEnded = true;
      const label = hintsGiven === 0 ? 'Demonstrated Understanding' : 'Developing';
      renderSummary(label, data.understandingReason || 'You accurately traced Binary Search.', data.nextStep || 'Try tracing a search where the target is absent.');
    } else if (data.action === 'solution' || showSolutionRequested || turnsUsed >= MAX_TURNS) {
      runEnded = true;
      renderSummary('Getting Started', data.understandingReason || 'Worked solution was revealed.', data.nextStep || 'Re-trace the Binary Search boundaries step by step.');
    }

    updateCounters();
  } catch {
    appendMessage('error', 'Network error: could not reach the server.');
  } finally {
    setLoading(false);
  }
}

getHintBtn.addEventListener('click', () => {
  const text = pinnedAttemptEl.value.trim();
  submitTurn({ text, showSolutionRequested: false });
});

showSolutionBtn.addEventListener('click', () => {
  submitTurn({ text: 'Show me the answer', showSolutionRequested: true });
});

followUpForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = followUpInput.value.trim();
  followUpInput.value = '';
  submitTurn({ text, showSolutionRequested: false });
});

followupChips.forEach((btn) => {
  btn.addEventListener('click', () => {
    const prompt = btn.dataset.prompt;
    if (prompt) submitTurn({ text: prompt, showSolutionRequested: false });
  });
});

newProblemBtn.addEventListener('click', () => {
  pinnedAttemptEl.value = '';
  conversationHistory = [];
  turnsUsed = 0;
  hintsGiven = 0;
  clarificationUsed = 0;
  runEnded = false;
  lastHintText = '';
  updateCounters();
  copyLastHintBtn.disabled = true;
  chatMessages.innerHTML = `
    <div class="empty-state">
      <p class="terminal-prompt">&gt; AWAITING_INPUT...</p>
      <p>Trace Binary Search on the left to begin your 3-turn Socratic run.</p>
    </div>
  `;
  followUpInput.value = '';
  setLoading(false);
});

copyLastHintBtn.addEventListener('click', async () => {
  if (!lastHintText) return;
  try {
    await navigator.clipboard.writeText(lastHintText);
    copyLastHintBtn.textContent = 'Copied!';
    setTimeout(() => {
      copyLastHintBtn.textContent = 'Copy Last Hint';
    }, 1500);
  } catch {
    // Ignore clipboard errors
  }
});

updateCounters();
setLoading(false);
