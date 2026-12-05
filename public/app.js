const problemTextEl = document.getElementById('problemText');
const dropZone = document.getElementById('dropZone');
const imageInput = document.getElementById('imageInput');
const dropPlaceholder = document.getElementById('dropPlaceholder');
const imagePreviewWrap = document.getElementById('imagePreviewWrap');
const imagePreview = document.getElementById('imagePreview');
const removeImageBtn = document.getElementById('removeImageBtn');
const hintLevelEl = document.getElementById('hintLevel');
const getHintBtn = document.getElementById('getHintBtn');
const newProblemBtn = document.getElementById('newProblemBtn');
const chatMessages = document.getElementById('chatMessages');
const followUpForm = document.getElementById('followUpForm');
const followUpInput = document.getElementById('followUpInput');
const followUpBtn = document.getElementById('followUpBtn');
const hintCounterEl = document.getElementById('hintCounter');
const attemptCounterEl = document.getElementById('attemptCounter');
const copyLastHintBtn = document.getElementById('copyLastHintBtn');
const sampleBtns = document.querySelectorAll('.chip-btn[data-sample]');
const followupChips = document.querySelectorAll('.followup-chip');
const tabCustom = document.getElementById('tabCustom');
const tabPinned = document.getElementById('tabPinned');
const customSection = document.getElementById('customSection');
const pinnedSection = document.getElementById('pinnedSection');
const pinnedAttemptEl = document.getElementById('pinnedAttempt');
const historyBtn = document.getElementById('historyBtn');
const sharePinnedBtn = document.getElementById('sharePinnedBtn');
const pinnedTitleEl = document.getElementById('pinnedTitle');
const pinnedTargetTagEl = document.getElementById('pinnedTargetTag');
const pinnedDefaultBodyEl = document.getElementById('pinnedDefaultBody');
const pinnedCustomBodyEl = document.getElementById('pinnedCustomBody');

let activeMode = 'custom';
let PINNED_PROBLEM_TEXT =
  'Pinned Problem: Trace Binary Search on sorted 0-indexed array [3, 8, 12, 17, 23, 31, 38, 42, 56] to find target 31.';
const HISTORY_KEY = 'dsa_hint_tutor_history_v1';

let currentImageBase64 = null;
let currentImageMimeType = null;
let conversationHistory = [];
let isLoading = false;
let hintsGiven = 0;
let attemptsUsed = 0;
const MAX_HINTS = 2;
const MAX_ATTEMPTS = 3;
let lastHintText = '';

function setImage(file) {
  if (!file || !file.type.startsWith('image/')) return;
  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = reader.result;
    const [meta, base64] = dataUrl.split(',');
    const mimeMatch = meta.match(/data:(.*);base64/);
    currentImageBase64 = base64;
    currentImageMimeType = mimeMatch ? mimeMatch[1] : file.type;
    imagePreview.src = dataUrl;
    dropPlaceholder.classList.add('hidden');
    imagePreviewWrap.classList.remove('hidden');
  };
  reader.readAsDataURL(file);
}

function clearImage() {
  currentImageBase64 = null;
  currentImageMimeType = null;
  imagePreview.src = '';
  imageInput.value = '';
  imagePreviewWrap.classList.add('hidden');
  dropPlaceholder.classList.remove('hidden');
}

dropZone.addEventListener('click', (e) => {
  if (e.target === removeImageBtn) return;
  imageInput.click();
});

imageInput.addEventListener('change', (e) => {
  if (e.target.files[0]) setImage(e.target.files[0]);
});

removeImageBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  clearImage();
});

dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('drag-over');
});

dropZone.addEventListener('dragleave', () => {
  dropZone.classList.remove('drag-over');
});

dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  if (e.dataTransfer.files[0]) setImage(e.dataTransfer.files[0]);
});

// Support pasting screenshots anywhere on the page
window.addEventListener('paste', (e) => {
  const items = e.clipboardData?.items;
  if (!items) return;
  for (const item of items) {
    if (item.type.startsWith('image/')) {
      const file = item.getAsFile();
      if (file) setImage(file);
      break;
    }
  }
});

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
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

function isLimitReached() {
  return attemptsUsed >= MAX_ATTEMPTS;
}

function setLoading(loading) {
  isLoading = loading;
  const locked = isLimitReached();
  const hintsExhausted = hintsGiven >= MAX_HINTS;
  getHintBtn.disabled = loading || locked;
  getHintBtn.textContent = loading ? 'PROCESSING...' : locked ? 'LIMIT REACHED' : 'Execute Hint';
  const hasHistory = conversationHistory.length > 0;
  followUpInput.disabled = loading || !hasHistory || locked;
  followUpBtn.disabled = loading || !hasHistory || locked;
  followupChips.forEach((btn) => {
    const isNextHint = btn.dataset.prompt === 'Give me the next hint.';
    btn.disabled = loading || !hasHistory || locked || (isNextHint && hintsExhausted);
  });
}

async function requestHint({ text, includeImage }) {
  if (isLoading || isLimitReached()) return;
  attemptsUsed += 1;
  attemptCounterEl.textContent = `ATTEMPTS: ${attemptsUsed}/${MAX_ATTEMPTS}`;
  setLoading(true);

  const userDisplay = text || '[Uploaded DSA problem screenshot]';
  appendMessage('user', userDisplay);

  try {
    const res = await fetch('/api/hint', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        problemText: text,
        imageBase64: includeImage ? currentImageBase64 : null,
        imageMimeType: includeImage ? currentImageMimeType : null,
        hintLevel: hintLevelEl.value,
        history: conversationHistory,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      appendMessage('error', data.error || 'Something went wrong.');
      return;
    }

    conversationHistory.push({ role: 'user', text: userDisplay });
    conversationHistory.push({ role: 'model', text: data.hint });
    if (hintsGiven < MAX_HINTS) {
      hintsGiven += 1;
      hintCounterEl.textContent = `HINTS: ${hintsGiven}/${MAX_HINTS}`;
    }
    lastHintText = data.hint;
    copyLastHintBtn.disabled = false;
    appendMessage('tutor', data.hint);
    saveToHistory(userDisplay, data.hint);

    if (isLimitReached()) {
      appendMessage('error', `[SESSION_LIMIT_REACHED] All ${MAX_ATTEMPTS} attempts used. Click "Reset Session" to start a new problem.`);
    } else if (hintsGiven >= MAX_HINTS) {
      appendMessage('error', `[HINTS_EXHAUSTED] 2/2 hints used. Submit your final answer/trace on your last attempt!`);
    }
  } catch (err) {
    appendMessage('error', 'Network error: could not reach the server.');
  } finally {
    setLoading(false);
    if (conversationHistory.length > 0) {
      followUpInput.disabled = false;
      followUpBtn.disabled = false;
    }
  }
}

function switchMode(mode) {
  activeMode = mode;
  const isPinned = mode === 'pinned';
  tabPinned.classList.toggle('active', isPinned);
  tabCustom.classList.toggle('active', !isPinned);
  tabPinned.setAttribute('aria-selected', String(isPinned));
  tabCustom.setAttribute('aria-selected', String(!isPinned));
  pinnedSection.classList.toggle('hidden', !isPinned);
  customSection.classList.toggle('hidden', isPinned);
}

tabCustom.addEventListener('click', () => switchMode('custom'));
tabPinned.addEventListener('click', () => switchMode('pinned'));

getHintBtn.addEventListener('click', () => {
  if (activeMode === 'pinned') {
    const attempt = pinnedAttemptEl.value.trim();
    const combined = attempt
      ? `${PINNED_PROBLEM_TEXT}\n\nLearner's attempt/question: ${attempt}`
      : PINNED_PROBLEM_TEXT;
    requestHint({ text: combined, includeImage: false });
    return;
  }

  const text = problemTextEl.value.trim();
  if (!text && !currentImageBase64) {
    appendMessage('error', 'Please enter a DSA problem or upload/paste a screenshot first.');
    return;
  }
  requestHint({ text, includeImage: Boolean(currentImageBase64) });
});

followUpForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = followUpInput.value.trim();
  if (!text) return;
  followUpInput.value = '';
  requestHint({ text, includeImage: false });
});

newProblemBtn.addEventListener('click', () => {
  problemTextEl.value = '';
  clearImage();
  conversationHistory = [];
  hintsGiven = 0;
  attemptsUsed = 0;
  lastHintText = '';
  attemptCounterEl.textContent = `ATTEMPTS: 0/${MAX_ATTEMPTS}`;
  hintCounterEl.textContent = `HINTS: 0/${MAX_HINTS}`;
  getHintBtn.disabled = false;
  getHintBtn.textContent = 'Execute Hint';
  copyLastHintBtn.disabled = true;
  chatMessages.innerHTML = `
    <div class="empty-state">
      <p class="terminal-prompt">&gt; AWAITING_INPUT...</p>
      <p>Submit any DSA problem on the left (text, screenshot, or both) to get your first hint.</p>
      <p class="muted">You'll never get the full code solution — only the right nudge to help you solve it yourself.</p>
    </div>
  `;
  followUpInput.value = '';
  followUpInput.disabled = true;
  followUpBtn.disabled = true;
  followupChips.forEach((btn) => {
    btn.disabled = true;
  });
});

sampleBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    problemTextEl.value = btn.dataset.sample || '';
    problemTextEl.focus();
  });
});

followupChips.forEach((btn) => {
  btn.addEventListener('click', () => {
    const prompt = btn.dataset.prompt;
    if (prompt) requestHint({ text: prompt, includeImage: false });
  });
});

function getHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
  } catch {
    return [];
  }
}

function updateHistoryBadge() {
  historyBtn.textContent = `History (${getHistory().length})`;
}

function saveToHistory(problem, hint) {
  const items = getHistory();
  items.unshift({
    problem: problem.slice(0, 140),
    hint: hint.slice(0, 240),
    at: new Date().toLocaleTimeString(),
  });
  localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 20)));
  updateHistoryBadge();

copyLastHintBtn.addEventListener('click', async () => {
}

historyBtn.addEventListener('click', () => {
  const items = getHistory();
  if (items.length === 0) {
    appendMessage('tutor', '**Session History:** No saved problems yet.');
    return;
  }
  const summary = items
    .slice(0, 5)
    .map((item, i) => `**${i + 1}. [${item.at}]** ${item.problem}`)
    .join('\n');
  appendMessage('tutor', `**Recent Session History (last 5):**\n${summary}`);
});

sharePinnedBtn.addEventListener('click', async () => {
  const url = `${window.location.origin}/?problem=${encodeURIComponent(PINNED_PROBLEM_TEXT)}`;
  try {
    await navigator.clipboard.writeText(url);
    sharePinnedBtn.textContent = 'Copied!';
    setTimeout(() => {
      sharePinnedBtn.textContent = 'Share Link';
    }, 1500);
  } catch {
    // Ignore clipboard errors
  }
});

// Check for shareable ?problem= query param on load
const urlParams = new URLSearchParams(window.location.search);
const sharedProblem = urlParams.get('problem');
if (sharedProblem) {
  PINNED_PROBLEM_TEXT = sharedProblem;
  pinnedTitleEl.textContent = 'Shared Pinned Problem';
  pinnedTargetTagEl.textContent = 'CUSTOM_PIN';
  pinnedDefaultBodyEl.classList.add('hidden');
  pinnedCustomBodyEl.textContent = sharedProblem;
  pinnedCustomBodyEl.classList.remove('hidden');
  switchMode('pinned');
}

updateHistoryBadge();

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
