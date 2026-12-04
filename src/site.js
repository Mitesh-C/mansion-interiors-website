const lightbox = document.querySelector('.lightbox');
if (lightbox) {
  const preview = lightbox.querySelector('img');
  for (const trigger of document.querySelectorAll('[data-full]')) {
    trigger.addEventListener('click', () => {
      preview.src = trigger.dataset.full;
      preview.alt = trigger.dataset.title;
      lightbox.showModal();
    });
  }
  lightbox.querySelector('.close').addEventListener('click', () => lightbox.close());
  lightbox.addEventListener('click', event => {
    if (event.target === lightbox) lightbox.close();
  });
}
for (const form of document.querySelectorAll('[data-confirm]')) {
  form.addEventListener('submit', event => {
    if (!window.confirm(form.dataset.confirm)) event.preventDefault();
  });
}
const uploadForm = document.querySelector('.admin-upload');
if (uploadForm) {
  const picker = uploadForm.querySelector('input[type="file"]');
  const list = uploadForm.querySelector('.upload-title-list');
  const template = uploadForm.querySelector('#upload-titles-template');
  const hint = uploadForm.querySelector('#upload-hint');
  const maxFiles = Number(picker.dataset.maxFiles);
  const maxBytes = Number(picker.dataset.maxBytes);
  picker.addEventListener('change', () => {
    const files = Array.from(picker.files);
    const invalid = files.length > maxFiles || files.some(file => file.size > maxBytes || file.size === 0);
    picker.setCustomValidity(invalid ? hint.textContent.trim() : '');
    if (invalid) {
      picker.reportValidity();
      return;
    }
    list.replaceChildren();
    for (const file of files.length ? files : [null]) {
      const fields = template.content.cloneNode(true);
      if (file) fields.querySelector('legend').textContent = file.name;
      list.append(fields);
    }
  });
}
