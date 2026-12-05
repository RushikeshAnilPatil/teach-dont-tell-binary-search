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

let currentImageBase64 = null;
let currentImageMimeType = null;
let conversationHistory = [];
let isLoading = false;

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

function appendMessage(role, text) {
  const empty = chatMessages.querySelector('.empty-state');
  if (empty) empty.remove();

  const div = document.createElement('div');
  div.className = `message ${role}`;
  div.textContent = text;
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function setLoading(loading) {
  isLoading = loading;
  getHintBtn.disabled = loading;
  getHintBtn.textContent = loading ? 'Thinking...' : 'Get Hint';
  followUpInput.disabled = loading || conversationHistory.length === 0;
  followUpBtn.disabled = loading || conversationHistory.length === 0;
}

async function requestHint({ text, includeImage }) {
  if (isLoading) return;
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
    appendMessage('tutor', data.hint);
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

getHintBtn.addEventListener('click', () => {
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
  chatMessages.innerHTML = `
    <div class="empty-state">
      <p>Submit any DSA problem on the left (text, screenshot, or both) to get your first hint.</p>
      <p class="muted">You'll never get the full code solution — only the right nudge to help you solve it yourself.</p>
    </div>
  `;
  followUpInput.value = '';
  followUpInput.disabled = true;
  followUpBtn.disabled = true;
});
