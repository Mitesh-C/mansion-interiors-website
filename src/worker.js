const security = {
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'same-origin',
  'Content-Security-Policy':"default-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; object-src 'none'"
};
const privateCache = {'Cache-Control':'no-store'};
const publicCache = {'Cache-Control':'public, max-age=3600'};
const maxImage = 8 * 1024 * 1024;
const maxImages = 5;
const uuidPattern = '[0-9a-f-]{36}';

function textResponse(body, contentType, status=200, headers={}) {
  return new Response(body,{status,headers:{...security,...headers,'Content-Type':contentType}});
}
function html(body,status=200) {return textResponse(body,'text/html; charset=utf-8',status,privateCache);}
function missing() {return textResponse('Not found','text/plain; charset=utf-8',404,privateCache);}
function redirect(path) {return new Response(null,{status:303,headers:{Location:path,...privateCache}});}
function isOwner(request,env) {
  const identity = request.headers.get('oai-authenticated-user-id');
  const address = request.headers.get('oai-authenticated-user-email')?.trim().toLowerCase();
  return Boolean(identity && address && address===env.OWNER_EMAIL?.trim().toLowerCase());
}
function field(data,name,max) {
  return boundedText(data.get(name),max);
}
function boundedText(value,max) {
  const trimmed=typeof value==='string' ? value.trim() : '';
  return trimmed.length<=max ? trimmed : '';
}
function isMailEnabled(env) {return Boolean(env.RESEND_API_KEY && env.QUOTE_FROM_EMAIL);}
async function getGallery(env) {
  const [{results:custom}, {results:hidden}] = await Promise.all([
    env.DB.prepare('SELECT id, category, title_en, title_ar FROM gallery ORDER BY created_at DESC, id').all(),
    env.DB.prepare('SELECT id FROM hidden_seed').all()
  ]);
  const hiddenIds=new Set(hidden.map(item=>item.id));
  return [...custom.map(item=>({...item,src:'/media/'+item.id})),...seed.filter(item=>!hiddenIds.has(item.id))];
}
async function sendQuote(env,quote) {
  if (quote.email_status==='sent') return;
  let state='unavailable';
  if (isMailEnabled(env)) {
    state='failed';
    try {
      const response = await fetch('https://api.resend.com/emails',{
        method:'POST',signal:AbortSignal.timeout(8000),
        headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'manstone-quote/'+quote.id},
        body:JSON.stringify({from:env.QUOTE_FROM_EMAIL,to:[email],reply_to:quote.email,
          subject:'New Manstone Interiors quote request',
          text:['New quote request','Name: '+quote.name,'Project address: '+quote.address,'Phone: '+quote.phone,
            'Email: '+quote.email,'Project description:',quote.description].join('\n')})
      });
      if (response.ok) state='sent';
    } catch (error) {
      console.error('Quote notification request failed',error.name);
    }
  }
  await env.DB.prepare("UPDATE quotes SET email_status=? WHERE id=? AND email_status!='sent'").bind(state,quote.id).run();
}
function imageMime(bytes) {
  if (bytes[0]===255 && bytes[1]===216 && bytes[2]===255) return 'image/jpeg';
  const header = new TextDecoder('latin1').decode(bytes.subarray(0,12));
  if (header.startsWith('‰PNG\r\n\x1a\n')) return 'image/png';
  if (header.startsWith('RIFF') && header.slice(8)==='WEBP') return 'image/webp';
  return null;
}
async function upload(request,env,ar) {
  const l=(en,rtl)=>pick(ar,en,rtl);
  const invalid=()=>messagePage(ar,l('Check the images and their details.','تحقّق من الصور وبياناتها.'),l(`Choose up to ${maxImages} JPG, PNG or WebP images, up to 8 MB each. Select a category and enter both titles for each image.`,`اختر حتى ${maxImages} صور بصيغة JPG أو PNG أو WebP، بحد أقصى 8 ميغابايت لكل صورة. اختر فئة وأدخل العنوانين لكل صورة.`),'/admin');
  if (Number(request.headers.get('Content-Length'))>maxImages*maxImage+65536) return invalid();
  let data;
  try {data=await request.formData();} catch {return invalid();}
  const files=data.getAll('image');
  const titlesEn=data.getAll('title_en');
  const titlesAr=data.getAll('title_ar');
  const category=field(data,'category',20);
  if (!Object.hasOwn(categoryNames,category) || !files.length || files.length>maxImages ||
      files.length!==titlesEn.length || files.length!==titlesAr.length) return invalid();

  const images=[];
  for (const [index,file] of files.entries()) {
    const en=boundedText(titlesEn[index],120);
    const rtl=boundedText(titlesAr[index],120);
    if (!(file instanceof File) || !file.size || file.size>maxImage || !en || !rtl) return invalid();
    const contentType=imageMime(new Uint8Array(await file.slice(0,12).arrayBuffer()));
    if (!contentType) return invalid();
    images.push({id:crypto.randomUUID(),file,en,rtl,contentType});
  }

  const staged=[];
  try {
    for (const image of images) {
      staged.push(image.id);
      await env.BUCKET.put(image.id,await image.file.arrayBuffer(),{httpMetadata:{contentType:image.contentType}});
    }
    await env.DB.batch(images.map(({id,en,rtl})=>
      env.DB.prepare('INSERT INTO gallery (id, category, title_en, title_ar) VALUES (?, ?, ?, ?)').bind(id,category,en,rtl)
    ));
  } catch(error) {
    const cleanup=await Promise.allSettled(staged.map(id=>env.BUCKET.delete(id)));
    if (cleanup.some(result=>result.status==='rejected')) console.error('Gallery upload cleanup failed');
    throw error;
  }
  return redirect(link('/admin/uploaded',ar)+'#manage');
}
async function storeQuote(request,env,ar,ctx) {
  const l=(en,rtl)=>pick(ar,en,rtl);
  const invalid=()=>messagePage(ar,l('Check your quote details.','تحقّق من تفاصيل الطلب.'),l('Enter your name, project address, phone, email and a short project description.','أدخل اسمك وعنوان المشروع ورقم الهاتف والبريد الإلكتروني ووصفاً موجزاً للمشروع.'));
  if (Number(request.headers.get('Content-Length'))>25000) return invalid();
  let data;
  try {data=await request.formData();} catch {return invalid();}
  const quote={id:crypto.randomUUID(),name:field(data,'name',120),address:field(data,'address',250),
    phone:field(data,'phone',40),email:field(data,'email',254),description:field(data,'description',2000)};
  if (!quote.name || !quote.address || !quote.description ||
      !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(quote.email) ||
      quote.phone.replace(/\D/g,'').length<7) return invalid();
  await env.DB.prepare('INSERT INTO quotes (id, name, address, phone, email, description) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(quote.id,quote.name,quote.address,quote.phone,quote.email,quote.description).run();
  ctx.waitUntil(sendQuote(env,quote).catch(()=>console.error('Unable to update quote notification status')));
  return redirect(link('/contact/received',ar)+'#quote');
}
async function handle(request,env,ctx) {
  const url=new URL(request.url);
  const normalized=url.pathname.replace(/\/$/,'') || '/';
  const arabicPath=normalized==='/ar' || normalized.startsWith('/ar/');
  const path=arabicPath ? normalized.slice(3) || '/' : normalized;
  const ar=arabicPath || url.searchParams.get('lang')==='ar';
  const l=(en,rtl)=>pick(ar,en,rtl);
  const method=request.method;
  if (method==='POST' && request.headers.get('Origin')!==url.origin) {
    return textResponse('Forbidden','text/plain; charset=utf-8',403,privateCache);
  }
  if (method==='GET') {
    if (path==='/') return html(home(ar));
    if (path==='/gallery' || path.startsWith('/gallery/')) {
      const choice=path.slice(9) || url.searchParams.get('category') || '';
      return html(gallery(ar,await getGallery(env),Object.hasOwn(categoryNames,choice)?choice:''));
    }
    if (path==='/contact' || path==='/contact/received') return html(contact(ar,path.endsWith('/received')?'success':url.searchParams.get('status')));
    if (path==='/site.css') return textResponse(CSS,'text/css; charset=utf-8',200,publicCache);
    if (path==='/site.js') return textResponse(JS,'text/javascript; charset=utf-8',200,publicCache);
    if (path==='/favicon.svg') return redirect('/assets/manstone-logo.svg');
    if (path.startsWith('/assets/')) {
      const file=path.slice(8);
      if (Object.hasOwn(ASSETS,file)) {
        const contentType = file.endsWith('.svg') ? 'image/svg+xml' : 'image/webp';
        return textResponse(Uint8Array.from(atob(ASSETS[file]), ch=>ch.charCodeAt(0)),contentType,200,publicCache);
      }
    }
    if (new RegExp('^/media/'+uuidPattern+'$').test(path)) {
      const id=path.slice(7);
      const entry=await env.DB.prepare('SELECT id FROM gallery WHERE id=?').bind(id).first();
      if (!entry) return missing();
      const image=await env.BUCKET.get(id);
      if (image) return textResponse(image.body,image.httpMetadata.contentType,200,{'Cache-Control':'no-cache',etag:image.httpEtag});
    }
    if (path==='/admin' || /^\/admin\/(uploaded|removed|retried)$/.test(path)) {
      if (!request.headers.get('oai-authenticated-user-id')) {
        return html(layout(ar,path,l('Owner sign-in','دخول المالك'),`<section class="shell page"><h1>${l('Owner sign-in','دخول المالك')}</h1><a class="button" target="_top" href="/signin-with-chatgpt?return_to=${encodeURIComponent(link('/admin',ar))}">${l('Sign in with ChatGPT','سجّل الدخول باستخدام ChatGPT')}</a></section>`));
      }
      if (!isOwner(request,env)) return messagePage(ar,l('Owner access only.','الدخول للمالك فقط.'),l('Sign in with the site owner’s account to access the dashboard.','سجّل الدخول بحساب مالك الموقع للوصول إلى لوحة التحكم.'),'/',403);
      const [items,{results:quotes}]=await Promise.all([getGallery(env),env.DB.prepare('SELECT * FROM quotes ORDER BY created_at DESC, id DESC').all()]);
      return html(adminPage(ar,items,quotes,path.slice(7) || url.searchParams.get('notice'),isMailEnabled(env),env.LOCAL_ADMIN));
    }
  }
  if (method==='POST' && path==='/api/quotes') return storeQuote(request,env,ar,ctx);
  if (method==='POST' && path.startsWith('/api/admin/')) {
    if (!isOwner(request,env)) return textResponse('Forbidden','text/plain; charset=utf-8',403,privateCache);
    if (path==='/api/admin/images') return upload(request,env,ar);
    const removal=new RegExp('^/api/admin/images/(seed-[a-z]+|'+uuidPattern+')/remove$').exec(path);
    if (removal) {
      const id=removal[1];
      if (seed.some(item=>item.id===id)) {
        await env.DB.prepare('INSERT OR IGNORE INTO hidden_seed (id) VALUES (?)').bind(id).run();
      } else if (!id.startsWith('seed-')) {
        await env.BUCKET.delete(id);
        await env.DB.prepare('DELETE FROM gallery WHERE id=?').bind(id).run();
      }
      return redirect(link('/admin/removed',ar)+'#manage');
    }
    const retry=new RegExp('^/api/admin/quotes/('+uuidPattern+')/email$').exec(path);
    if (retry) {
      const quote=await env.DB.prepare('SELECT * FROM quotes WHERE id=?').bind(retry[1]).first();
      if (!quote) return missing();
      await sendQuote(env,quote);
      return redirect(link('/admin/retried',ar)+'#requests');
    }
  }
  return messagePage(ar,l('Page not found.','الصفحة غير موجودة.'),l('Find the gallery and contact details from the home page.','يمكنك الوصول إلى المعرض وبيانات التواصل من الصفحة الرئيسية.'),'/',404);
}
export default {
  async fetch(request,env,ctx) {
    try {return await handle(request,env,ctx);} catch(error) {
      console.error('Manstone request failed',error.name,error.message);
      const url=new URL(request.url);
      const ar=/^\/ar(\/|$)/.test(url.pathname) || url.searchParams.get('lang')==='ar';
      return messagePage(ar,pick(ar,'Something went wrong.','حدث خطأ.'),pick(ar,'Please try again in a moment.','يرجى المحاولة مرة أخرى بعد قليل.'),'/',503);
    }
  }
};
