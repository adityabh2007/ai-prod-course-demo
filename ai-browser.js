const aiForm = document.getElementById('ai-form');
const aiResponse = document.getElementById('ai-response');
const aiText = document.getElementById('ai-text');
const aiFile = document.getElementById('ai-file');
const aiStatus = document.getElementById('ai-status');
const aiResult = document.getElementById('ai-result');
const aiSubmit = document.getElementById('ai-submit');

const dropCard = document.getElementById('ai-drop');
const fileName = document.getElementById('ai-file-name');
const fileHint = document.getElementById('ai-file-hint');
const removeFile = document.getElementById('ai-remove');
const fileTypes = new Map([
  ['png', 'image/png'],
  ['jpg', 'image/jpeg'],
  ['jpeg', 'image/jpeg'],
  ['webp', 'image/webp'],
  ['pdf', 'application/pdf'],
]);
let attachment;

function selectAttachment(files) {
  if (aiSubmit.disabled) return;
  const file = files[0];
  const type = file && (file.type || fileTypes.get(file.name.split('.').pop().toLowerCase()));
  const valid = [...fileTypes.values()].includes(type);
  if (files.length > 1 || (file && (!valid || file.size === 0 || file.size > 5 * 1024 * 1024))) {
    aiStatus.textContent = 'Choose one PNG, JPEG, WebP or PDF file up to 5 MiB.';
    aiFile.value = '';
    return;
  }
  attachment = file ? { file, type } : undefined;
  fileName.textContent = file ? file.name : 'Drop an image or PDF';
  fileHint.textContent = !file ? 'PNG, JPEG, WebP or PDF · Up to 5 MiB'
    : type === 'application/pdf' ? 'Poem PDF · Ready to send' : 'Weather image · Ready to send';
  removeFile.hidden = !file;
  aiText.required = !file;
  aiText.disabled = Boolean(file);
  aiResponse.disabled = Boolean(file);
  aiStatus.textContent = file ? file.name + ' attached.' : '';
  aiResult.textContent = '';
}

aiFile.addEventListener('change', () => selectAttachment(aiFile.files));
removeFile.addEventListener('click', () => {
  aiFile.value = '';
  selectAttachment([]);
  aiFile.focus();
});
dropCard.addEventListener('dragover', (event) => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = aiSubmit.disabled ? 'none' : 'copy';
  dropCard.classList.toggle('dragging', !aiSubmit.disabled);
});
dropCard.addEventListener('dragleave', (event) => {
  if (!dropCard.contains(event.relatedTarget)) dropCard.classList.remove('dragging');
});
dropCard.addEventListener('drop', (event) => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  dropCard.classList.remove('dragging');
  selectAttachment(event.dataTransfer.files);
});

aiForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (aiSubmit.disabled) return;
  let mode = aiForm.elements['ai-mode'].value;
  if (attachment) mode = attachment.type === 'application/pdf' ? 'poem' : 'image';
  aiResult.textContent = '';
  aiSubmit.disabled = true;
  aiFile.disabled = true;
  removeFile.disabled = true;
  aiText.disabled = true;
  aiResponse.disabled = true;
  aiStatus.textContent = 'Finding matches…';
  try {
    const response = await fetch('/api/ai/' + mode, {
      method: 'POST',
      headers: { 'Content-Type': attachment?.type ?? 'text/plain' },
      body: attachment?.file ?? aiText.value,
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
      best.className = 'best-match';
      const cityName = document.createElement('strong');
      cityName.textContent = bestMatch.city;
      best.append('Best match ', cityName);
      const list = document.createElement('ol');
      for (const { city, reason } of candidates) {
        const item = document.createElement('li');
        const name = document.createElement('strong');
        name.textContent = city;
        item.append(name, ' — ', reason);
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
    aiFile.disabled = false;
    removeFile.disabled = false;
    aiText.disabled = Boolean(attachment);
    aiResponse.disabled = Boolean(attachment);
  }
});
