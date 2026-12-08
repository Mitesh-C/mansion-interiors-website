const phone = '+968 9123 9455';
const email = 'manstoneinteriors.mabelah@gmail.com';
const categoryNames = {
  kitchen:['Kitchens','المطابخ'], wardrobe:['Wardrobes','خزائن الملابس'],
  dressing:['Dressing tables','طاولات التسريحة'], door:['Doors','الأبواب'], window:['Windows','النوافذ'],
  'manstone-projects':['Manstone Projects','مشاريع مانستون']
};
const seed = [
  ['kitchen','Walnut & travertine kitchen','مطبخ من خشب الجوز والترافرتين'],
  ['wardrobe','Glass-front wardrobe','خزانة ملابس بواجهات زجاجية'],
  ['dressing','Floating dressing table','طاولة تسريحة معلّقة'],
  ['door','Walnut pivot door','باب محوري من خشب الجوز'],
  ['window','Full-height bronze windows','نوافذ برونزية ممتدة من الأرض إلى السقف']
].map(([category,title_en,title_ar])=>({id:'seed-'+category,category,title_en,title_ar,src:'/assets/'+category+'.webp'}));

const icons={
  phone:'<svg class="icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="currentColor" d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.02-.24c1.12.37 2.33.57 3.57.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.61 21 3 13.39 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1.02l-2.2 2.2z"/></svg>',
  instagram:'<svg class="icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="currentColor" d="M7.8 2h8.4A5.8 5.8 0 0 1 22 7.8v8.4a5.8 5.8 0 0 1-5.8 5.8H7.8A5.8 5.8 0 0 1 2 16.2V7.8A5.8 5.8 0 0 1 7.8 2zm-.2 2A3.6 3.6 0 0 0 4 7.6v8.8A3.6 3.6 0 0 0 7.6 20h8.8a3.6 3.6 0 0 0 3.6-3.6V7.6A3.6 3.6 0 0 0 16.4 4H7.6zm9.65 1.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5zM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/></svg>',
  location:'<svg class="icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>'
};
const analytics = `<!-- Cloudflare Web Analytics --><script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "801a6ec2c2ea4856adad33f3cf50345e"}'></script><!-- End Cloudflare Web Analytics -->`;
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
}
function link(path, ar) { return ar ? (path === '/' ? '/ar' : '/ar' + path) : path; }
function pick(ar, en, rtl) { return ar ? rtl : en; }
function wordmark() {
  return '<img class="brand-mark" src="/assets/manstone-logo.svg" alt="" width="42" height="42"><span class="brand-text" lang="en" dir="ltr">MANSTONE <small>INTERIORS</small></span>';
}
function layout(ar,path,title,content,{description,category}={}) {
  const l = (en,rtl)=>pick(ar,en,rtl);
  const languageUrl = link(path + (category ? '/' + category : ''),!ar);
  const nav = [['/','Home','الرئيسية'],['/gallery','Gallery','المعرض'],['/contact','Contact','تواصل معنا']];
  return `<!doctype html><html lang="${ar?'ar':'en'}" dir="${ar?'rtl':'ltr'}"><head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="description" content="${esc(description ?? l('Manstone Interiors designs kitchens, wardrobes, dressing tables, doors and windows in Oman.','مانستون للتصميم الداخلي في عُمان. نصمّم المطابخ وخزائن الملابس وطاولات التسريحة والأبواب والنوافذ.'))}">
  <meta name="theme-color" content="#f8f5ef"><title>${esc(title)} | Manstone Interiors</title>
  <link rel="icon" href="/assets/manstone-logo.svg" type="image/svg+xml"><link rel="stylesheet" href="/site.css">
  <script src="/site.js" defer></script>${path.startsWith('/admin') ? '' : analytics}</head><body>
  <a class="skip" href="#main">${l('Skip to content','تخطَّ إلى المحتوى')}</a>
  <header class="header"><div class="shell header-inner">
  <a class="brand" href="${link('/',ar)}" aria-label="Manstone Interiors">${wordmark()}</a>
  <nav class="nav" dir="${ar?'rtl':'ltr'}" aria-label="${l('Main navigation','التنقّل الرئيسي')}">${nav.map(([url,en,rtl])=>`<a href="${link(url,ar)}"${url===path?' aria-current="page"':''}>${l(en,rtl)}</a>`).join('')}</nav>
  <div class="header-actions"><a class="language" href="${esc(languageUrl)}" hreflang="${ar?'en':'ar'}" lang="${ar?'en':'ar'}" aria-label="${l('العربية','English')}">${l('العربية','EN')}</a><a class="button small header-quote" href="${link('/contact',ar)}#quote">${l('Get a quote','اطلب عرض سعر')}</a></div>
  </div></header><main id="main">${content}</main>
  <footer class="footer"><div class="shell footer-inner">
  <a class="brand" href="${link('/',ar)}" aria-label="Manstone Interiors">${wordmark()}</a>
  <div class="footer-links"><a class="footer-link" dir="ltr" href="tel:+96891239455">${icons.phone}<span>${phone}</span></a><a class="footer-link" dir="ltr" href="https://www.instagram.com/manstone.interiors/">${icons.instagram}<span>@manstone.interiors</span></a><a class="footer-link" href="https://maps.app.goo.gl/wpV5nzpyzRB8EWMC8" target="_blank" rel="noopener noreferrer">${icons.location}<span>${l('Location','الموقع')}</span></a></div></footer></body></html>`;
}

const productText={
  kitchen:['Considered layouts, warm materials and storage that works for the way you cook.','توزيع مدروس، وخامات دافئة، وتخزين يناسب طريقة استخدامك للمطبخ.'],
  wardrobe:['Storage shaped around your clothing, with finishes that feel at home in your room.','مساحات تخزين تناسب ملابسك، وتشطيبات تنسجم مع غرفتك.'],
  dressing:['A dedicated space to get ready, with room for the things you reach for every day.','مساحة مخصّصة للاستعداد، مع مكان للأغراض التي تستخدمها كل يوم.'],
  door:['A welcoming first impression, from the material and finish to the way the door opens.','مدخل يرحّب بك، بتفاصيل مدروسة من الخامة والتشطيب إلى طريقة فتح الباب.'],
  window:['Bring daylight and outdoor views into the spaces you spend the most time in.','أدخل ضوء النهار وإطلالات الخارج إلى المساحات التي تقضي فيها معظم وقتك.']
};
function home(ar) {
  const l=(en,rtl)=>pick(ar,en,rtl);
  return layout(ar,'/',l('Home','الرئيسية'),`
  <section class="hero"><img src="/assets/kitchen.webp" alt="" fetchpriority="high"><div class="hero-shade"></div>
  <div class="shell hero-content"><p class="eyebrow"><i></i>${l('Interior design in Oman','تصميم داخلي في عُمان')}</p>
  <h1>${l('A home that feels<br>like <em>yours.</em>','منزل يشبهك<br><em>في كل تفاصيله.</em>')}</h1>
  <p class="hero-description">${l('Kitchens, wardrobes, dressing tables, doors and windows designed around the way you live.','مطابخ وخزائن ملابس وطاولات تسريحة وأبواب ونوافذ مصمّمة لتلائم أسلوب حياتك.')}</p>
  <div class="hero-actions"><a class="button gold" href="${link('/gallery',ar)}">${l('Explore designs','استكشف التصاميم')}</a><a class="button outline" href="${link('/contact',ar)}#quote">${l('Get a quote','اطلب عرض سعر')}</a></div>
  </div></section>
  <section class="shell collection"><div class="section-head"><div><p class="eyebrow ink"><i></i>${l('What we design','ما نصمّمه')}</p><h2>${l('The details that make a home.','تفاصيل تصنع بيتاً.')}</h2></div>
  <p>${l('Start with one room or bring the finishes together across your home. Explore the possibilities for each space.','ابدأ بغرفة واحدة أو نسّق التشطيبات في أنحاء منزلك. استكشف الخيارات المتاحة لكل مساحة.')}</p></div>
  <div class="products">${seed.map(item=>`<article class="product"><a href="${link('/gallery/'+item.category,ar)}"><div class="product-image"><img src="${item.src}" alt="" loading="lazy"></div><h3>${categoryNames[item.category][ar?1:0]}</h3></a><p>${productText[item.category][ar?1:0]}</p></article>`).join('')}</div></section>
  <section class="callout"><div class="shell callout-inner"><h2>${l('What are you planning?','ما المشروع الذي تخطّط له؟')}</h2><a class="button gold" href="${link('/contact',ar)}#quote">${l('Tell us about your project','أخبرنا عن مشروعك')}</a></div></section>`);
}
function gallery(ar, items, category) {
  const l=(en,rtl)=>pick(ar,en,rtl);
  const filters=[['',l('All designs','جميع التصاميم')],...Object.entries(categoryNames).map(([id,names])=>[id,names[ar?1:0]])];
  const visible = category ? items.filter(item=>item.category===category) : items;
  return layout(ar,'/gallery',l('Gallery','المعرض'),`
  <section class="shell page"><p class="eyebrow ink"><i></i>${l('The collection','المجموعة')}</p><h1>${l('Design gallery.','معرض التصاميم.')}</h1>
  <p class="page-intro">${l('Explore materials, finishes and layouts for your home. Concept renders are marked in the gallery.','استكشف الخامات والتشطيبات وتوزيع المساحات لمنزلك. تحمل الصور التصوّرية علامة توضيحية في المعرض.')}</p>
  <nav class="filters" aria-label="${l('Design categories','فئات التصاميم')}">${filters.map(([id,label])=>`<a class="${id===category?'active':''}" href="${link(id ? '/gallery/'+id : '/gallery',ar)}" ${id===category?'aria-current="true"':''}>${label}</a>`).join('')}</nav>
  <div class="gallery-grid">${visible.map(item=>{const title=esc(item[ar?'title_ar':'title_en']);return `<figure><button class="image-view" type="button" data-full="${esc(item.src)}" data-title="${title}" aria-label="${l('View','عرض')} ${title}"><img src="${esc(item.src)}" alt="${title}" loading="lazy"></button><figcaption><div><span>${categoryNames[item.category][ar?1:0]}</span><h2>${title}</h2></div>${item.id.startsWith('seed-')?`<span class="render-label">${l('Design render','تصوّر تصميمي')}</span>`:''}</figcaption></figure>`;}).join('') || `<p>${l('No images in this category yet.','لا توجد صور في هذه الفئة بعد.')}</p>`}</div>
  <dialog class="lightbox"><button type="button" class="close" aria-label="${l('Close image','إغلاق الصورة')}">×</button><img alt=""></dialog>
  </section>`,{category});
}
function contact(ar, status='') {
  const l=(en,rtl)=>pick(ar,en,rtl);
  const fields = [
    ['name',l('Name','الاسم'),'text','name',120],['address',l('Project address','عنوان المشروع'),'text','street-address',250],
    ['phone',l('Phone number','رقم الهاتف'),'tel','tel',40],['email',l('Email address','البريد الإلكتروني'),'email','email',254]
  ];
  return layout(ar,'/contact',l('Contact','تواصل معنا'),`
  <section class="shell page contact"><div class="contact-copy"><p class="eyebrow ink"><i></i>${l('Contact us','تواصل معنا')}</p><h1>${l('Let’s talk interiors.','لنتحدّث عن منزلك.')}</h1>
  <p class="page-intro">${l('Manstone Interiors designs kitchens, wardrobes, dressing tables, doors and windows in Oman. Tell us about your space and what you’d like to change.','تصمّم مانستون المطابخ وخزائن الملابس وطاولات التسريحة والأبواب والنوافذ في عُمان. أخبرنا عن مساحتك وما ترغب في تغييره.')}</p>
  <dl class="contact-list"><div><dt>${l('Phone','الهاتف')}</dt><dd><a dir="ltr" href="tel:+96891239455">${phone}</a></dd></div><div><dt>${l('Email','البريد الإلكتروني')}</dt><dd><a dir="ltr" href="mailto:${email}">${email}</a></dd></div>
  <div><dt>Instagram</dt><dd><a dir="ltr" href="https://www.instagram.com/manstone.interiors/">@manstone.interiors</a></dd></div></dl></div>
  <section class="quote-panel" id="quote"><h2>${l('Get a quote','اطلب عرض سعر')}</h2><p>${l('Give us a few details so we can follow up.','شاركنا بعض التفاصيل حتى نتمكّن من التواصل معك.')}</p>
  ${status==='success'?`<p class="notice" role="status">${l('Your quote request was received.','تم استلام طلب عرض السعر.')}</p>`:''}
  <form method="post" action="${link('/api/quotes',ar)}">
  <div class="form-fields">${fields.map(([name,label,type,auto,max])=>`<label class="${name==='address'?'wide':''}">${label}<input required maxlength="${max}" name="${name}" type="${type}" autocomplete="${auto}" dir="auto"></label>`).join('')}
  <label class="wide">${l('What would you like?','ما الذي ترغب في تنفيذه؟')}<textarea required maxlength="2000" rows="5" name="description" dir="auto" placeholder="${l('For example, a U-shaped kitchen with walnut cabinets.','مثلاً، مطبخ على شكل U بخزائن من خشب الجوز.')}"></textarea></label></div>
  <p class="form-note">${l('We use these details to respond to your quote request.','نستخدم هذه التفاصيل للرد على طلب عرض السعر.')}</p>
  <button class="button" type="submit">${l('Send quote request','أرسل طلب عرض السعر')}</button></form></section></section>`);
}
function adminPage(ar, items, quotes, notice, mailEnabled, localAdmin, directUpload) {
  const l=(en,rtl)=>pick(ar,en,rtl);
  const formPath=(path)=>link(path,ar);
  const titleFields = `<fieldset class="upload-titles"><legend dir="auto">${l('Image titles','عناوين الصورة')}</legend>
  <label>${l('English title','العنوان بالإنجليزية')}<input name="title_en" required maxlength="120" lang="en" dir="ltr"></label>
  <label>${l('Arabic title','العنوان بالعربية')}<input name="title_ar" required maxlength="120" lang="ar" dir="rtl"></label></fieldset>`;
  const uploadHint = l(`Choose up to ${maxImages} JPG, PNG or WebP images, up to 8 MB per image.`, `اختر حتى ${maxImages} صور بصيغة JPG أو PNG أو WebP، بحد أقصى 8 ميغابايت لكل صورة.`);
  const states = {pending:l('Pending','قيد الانتظار'), unavailable:l('Email setup required','يلزم إعداد البريد'), failed:l('Email failed','فشل الإرسال'), sent:l('Sent','تم الإرسال')};
  const notices = {uploaded:l('Upload complete.','اكتمل رفع الصور.'), removed:l('Image removed from the gallery.','أُزيلت الصورة من المعرض.'), retried:l('Email delivery status updated.','تم تحديث حالة إرسال البريد.')};
  return layout(ar,'/admin',l('Dashboard','لوحة التحكم'),`
  <section class="shell page"><p class="eyebrow ink"><i></i>${l('Owner dashboard','لوحة تحكم المالك')}</p><h1>${l('Manage your website.','أدر موقعك.')}</h1>
  <nav class="filters" aria-label="${l('Dashboard sections','أقسام لوحة التحكم')}"><a href="#manage">${l('Gallery images','صور المعرض')}</a><a href="#requests">${l('Quote requests','طلبات عروض الأسعار')}</a>${localAdmin ? `<form method="post" action="${link('/admin/logout',ar)}"><button class="button small" type="submit">${l('Sign out','تسجيل الخروج')}</button></form>` : ''}</nav>
  ${notices[notice]?`<p class="notice" role="status">${notices[notice]}</p>`:''}
  <section class="admin-section" id="manage"><h2>${l('Gallery images','صور المعرض')}</h2>
  <form class="admin-upload"${directUpload?' data-direct-upload':''} method="post" action="${formPath('/api/admin/images')}" enctype="multipart/form-data">
  <label>${l('Category','الفئة')}<select name="category">${Object.entries(categoryNames).map(([id,values])=>`<option value="${id}">${values[ar?1:0]}</option>`).join('')}</select></label>
  <label>${l('Image files','ملفات الصور')}<input name="image" type="file" required multiple accept="image/jpeg,image/png,image/webp" aria-describedby="upload-hint" data-max-files="${maxImages}" data-max-bytes="${maxImage}"></label>
  <p class="form-note upload-hint" id="upload-hint">${uploadHint}</p>
  <div class="upload-title-list">${titleFields}</div>
  <template id="upload-titles-template">${titleFields}</template>
  <p class="form-note upload-hint" data-upload-status role="status" hidden></p>
  <button class="button" type="submit">${l('Upload images','ارفع الصور')}</button></form>
  <div class="admin-images">${items.map(item=>`<article><img src="${esc(item.src)}" alt="" loading="lazy"><div><h3>${esc(item[ar?'title_ar':'title_en'])}</h3><form method="post" action="${formPath('/api/admin/images/'+item.id+'/remove')}" data-confirm="${l('Remove this image from the gallery?','هل تريد إزالة هذه الصورة من المعرض؟')}"><button class="text-button">${l('Remove image','أزل الصورة')}</button></form></div></article>`).join('') || `<p>${l('Your gallery is empty.','المعرض فارغ.')}</p>`}</div></section>
  <section class="admin-section" id="requests"><h2>${l('Quote requests','طلبات عروض الأسعار')}</h2>
  ${mailEnabled?'':`<p class="notice">${l('Email delivery needs to be configured. Requests are saved here.','يلزم إعداد إرسال البريد الإلكتروني. تُحفَظ الطلبات هنا.')}</p>`}
  <div class="request-list">${quotes.map(q=>`<article class="request"><h3>${esc(q.name)}</h3><p class="form-note"><time datetime="${esc(q.created_at.replace(' ','T'))}Z">${esc(q.created_at)} UTC</time> · ${states[q.email_status]??states.pending}</p><p dir="auto">${esc(q.address)}</p><div class="request-links"><a dir="ltr" href="tel:${esc(q.phone.replace(/[^+0-9]/g,''))}">${esc(q.phone)}</a><a dir="ltr" href="mailto:${esc(q.email)}">${esc(q.email)}</a></div><p class="project-text" dir="auto">${esc(q.description)}</p>${mailEnabled&&q.email_status!=='sent'?`<form method="post" action="${formPath('/api/admin/quotes/'+q.id+'/email')}"><button class="text-button">${l('Retry email','أعد إرسال البريد')}</button></form>`:''}</article>`).join('') || `<p>${l('No quote requests yet.','لا توجد طلبات عروض أسعار بعد.')}</p>`}</div></section></section>`);
}
function messagePage(ar, headline, detail, path='/contact', status=400) {
  const l=(en,rtl)=>pick(ar,en,rtl);
  return html(layout(ar,path,headline,`<section class="shell page"><h1>${headline}</h1><p class="page-intro">${detail}</p><a class="button" href="${link(path,ar)}">${l('Go back','عُد إلى الصفحة')}</a></section>`),status);
}
