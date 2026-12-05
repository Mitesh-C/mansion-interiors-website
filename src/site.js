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

if (uploadForm?.hasAttribute('data-direct-upload')) {
  const picker=uploadForm.querySelector('input[type="file"]');
  const status=uploadForm.querySelector('[data-upload-status]');
  const submit=uploadForm.querySelector('button[type="submit"]');
  const ar=document.documentElement.lang==='ar';
  const message=(en,rtl)=>ar ? rtl : en;
  const endpoint=ar ? '/ar/api/admin/images/' : '/api/admin/images/';
  let waitingForPublish;
  // Any edit starts a new batch, while retrying an unchanged form can reuse the one already uploaded.
  uploadForm.addEventListener('input',()=>{ if (!submit.disabled) waitingForPublish=undefined; });
  uploadForm.addEventListener('change',()=>{ if (!submit.disabled) waitingForPublish=undefined; });

  async function call(path, data) {
    const response=await fetch(endpoint+path,{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)
    });
    if (!response.ok) {
      const error=new Error('Gallery operation failed');
      error.status=response.status;
      throw error;
    }
    return response.json();
  }

  uploadForm.addEventListener('submit',async event=>{
    event.preventDefault();
    if (submit.disabled) return;
    const form=new FormData(uploadForm);
    const files=Array.from(picker.files);
    const english=form.getAll('title_en');
    const arabic=form.getAll('title_ar');
    submit.disabled=true;
    const controls=uploadForm.querySelectorAll('input, select');
    for (const control of controls) control.disabled=true;
    status.hidden=false;
    status.textContent=message('Uploading images…','جارٍ رفع الصور…');
    try {
      if (!waitingForPublish) {
        const images=files.map((file,index)=>({
          mime:file.type, size_bytes:file.size, title_en:english[index], title_ar:arabic[index]
        }));
        const batch=await call('prepare',{category:form.get('category'),images});
        for (const [index,file] of files.entries()) {
          const response=await fetch(batch.urls[index],{
            method:'PUT',headers:{'Content-Type':file.type},body:file
          });
          if (!response.ok) throw new Error('Image transfer failed');
        }
        waitingForPublish=batch.batchId;
      }
      const result=await call('finish',{batchId:waitingForPublish});
      window.location.assign(result.redirect);
    } catch (error) {
      if ([404,410,422].includes(error.status)) waitingForPublish=undefined;
      status.textContent=error.status===403
        ? message('Your session expired. Sign in and try again.','انتهت جلسة الدخول. سجّل الدخول وحاول مرة أخرى.')
        : message('The images could not be published. Check the files and try again.','تعذّر نشر الصور. تحقّق من الملفات وحاول مرة أخرى.');
    } finally {
      for (const control of controls) control.disabled=false;
      submit.disabled=false;
    }
  });
}
