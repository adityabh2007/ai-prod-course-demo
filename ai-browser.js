const aiForm = document.getElementById('ai-form');
const aiMode = document.getElementById('ai-mode');
const aiText = document.getElementById('ai-text');
const aiFile = document.getElementById('ai-file');
const aiStatus = document.getElementById('ai-status');
const aiResult = document.getElementById('ai-result');
const aiSubmit = document.getElementById('ai-submit');

function showAiInput() {
  const useFile = ['image', 'poem'].includes(aiMode.value);
  aiText.closest('div').hidden = useFile;
  aiText.disabled = useFile;
  aiFile.closest('div').hidden = !useFile;
  aiFile.disabled = !useFile;
  aiFile.accept = aiMode.value === 'image' ? 'image/jpeg,image/png,image/webp' : 'application/pdf';
  document.getElementById('ai-file-label').textContent =
    aiMode.value === 'image' ? 'Weather photo (JPEG, PNG or WebP)' : 'Poem (PDF)';
  aiFile.value = '';
  aiStatus.textContent = '';
  aiResult.textContent = '';
}

aiMode.addEventListener('change', showAiInput);
showAiInput();

aiForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const mode = aiMode.value;
  const file = aiFile.files[0];
  aiResult.textContent = '';
  if (file && file.size > 5 * 1024 * 1024) {
    aiStatus.textContent = 'Choose a file up to 5 MiB.';
    return;
  }
  aiSubmit.disabled = true;
  aiMode.disabled = true;
  aiStatus.textContent = 'Finding matches…';
  try {
    const response = await fetch('/api/ai/' + mode, {
      method: 'POST',
      headers: { 'Content-Type': file ? file.type || 'application/octet-stream' : 'text/plain' },
      body: file ?? aiText.value,
    });
    if (!response.ok) throw new Error((await response.json()).error);
    if (mode === 'stream') {
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          aiResult.append(value);
        }
      } finally {
        reader.releaseLock();
      }
    } else {
      const { bestMatch, candidates } = await response.json();
      const best = document.createElement('p');
      best.textContent = 'Best match: ' + bestMatch.city;
      const list = document.createElement('ol');
      for (const { city, reason } of candidates) {
        const item = document.createElement('li');
        item.textContent = city + ' — ' + reason;
        list.append(item);
      }
      aiResult.append(best, list);
    }
    aiStatus.textContent = 'Matches ready.';
  } catch (error) {
    aiStatus.textContent = mode === 'stream' && aiResult.textContent
      ? 'The response was interrupted. Try again for the full answer.'
      : error.message || 'Could not find matches.';
  } finally {
    aiSubmit.disabled = false;
    aiMode.disabled = false;
  }
});
