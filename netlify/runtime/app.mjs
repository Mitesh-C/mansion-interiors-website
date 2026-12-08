import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import worker, { boundedText, categoryNames, imageMime, layout, maxImage, maxImages } from '../../dist/server/index.js';
import { createSupabase } from './supabase.mjs';

const owner = 'netlify-owner@manstone.invalid';
const cookieName = '__Host-manstone_admin';
const sessionSeconds = 8 * 60 * 60;
const validMime = new Set(['image/jpeg', 'image/png', 'image/webp']);
const validId = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const derive = promisify(scrypt);
const hashToken = token => createHash('sha256').update(token).digest('hex');
const noStore = {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};

function json(body, status = 200) {
  return Response.json(body,{status,headers:noStore});
}
function redirect(location, cookie) {
  const headers = {...noStore, Location:location};
  if (cookie) headers['Set-Cookie'] = cookie;
  return new Response(null,{status:303,headers});
}
function sessionCookie(token, age, localHttp) {
  const name = localHttp ? 'manstone_admin_dev' : cookieName;
  return name+'='+token+'; Path=/; Max-Age='+age+'; HttpOnly; SameSite=Strict'+(localHttp ? '' : '; Secure');
}
function loginPage(ar, prefix, message = '', status = 200) {
  const label = (en,rtl) => ar ? rtl : en;
  const heading = label('Owner sign-in','دخول المالك');
  const content = `<section class="shell page"><div class="quote-panel">
  <h1>${heading}</h1>
  ${message ? `<p class="notice" role="alert">${message}</p>` : ''}
  <form method="post" action="${prefix}/admin/login">
  <div class="form-fields">
    <label>${label('Username','اسم المستخدم')}<input name="username" autocomplete="username" maxlength="128" required dir="ltr"></label>
    <label>${label('Password','كلمة المرور')}<input type="password" name="password" autocomplete="current-password" maxlength="256" required dir="ltr"></label>
  </div>
  <br><button type="submit" class="button">${label('Sign in','تسجيل الدخول')}</button>
  </form></div></section>`;
  return new Response(layout(ar,'/admin',heading,content),{
    status,headers:{...noStore,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",...(status===429?{'Retry-After':'60'}:{})}
  });
}

async function readBody(request, limit) {
  if (!request.body || Number(request.headers.get('Content-Length'))>limit) return null;
  const reader=request.body.getReader();
  const chunks=[];
  let size=0;
  try {
    for (;;) {
      const {done,value}=await reader.read();
      if (done) return Buffer.concat(chunks).toString('utf8');
      size+=value.byteLength;
      if (size>limit) { await reader.cancel(); return null; }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}
async function readJson(request) {
  const body=await readBody(request,12000);
  if (body===null) return null;
  try { return JSON.parse(body); } catch { return null; }
}

function parseBatch(payload) {
  if (!payload || !Object.hasOwn(categoryNames,payload.category) || !Array.isArray(payload.images) ||
      !payload.images.length || payload.images.length>maxImages) return null;
  const batchId=crypto.randomUUID();
  const rows=[];
  for (const entry of payload.images) {
    const title_en=boundedText(entry?.title_en,120);
    const title_ar=boundedText(entry?.title_ar,120);
    if (!title_en || !title_ar || !validMime.has(entry.mime) ||
        !Number.isInteger(entry.size_bytes) || entry.size_bytes<1 || entry.size_bytes>maxImage) return null;
    rows.push({id:crypto.randomUUID(),batch_id:batchId,category:payload.category,title_en,title_ar,mime:entry.mime,size_bytes:entry.size_bytes});
  }
  return {batchId,rows};
}

async function cleanStaleUploads(storage, now) {
  // Signed upload URLs last two hours. Delete objects only after those URLs expire.
  const rows=await storage.uploads.stale(new Date(now.getTime()-3*60*60*1000));
  if (!rows.length) return;
  const ids=rows.map(row=>row.id);
  await storage.uploads.remove(ids);
  await storage.uploads.removeRecords(ids);
}

async function matchesUpload(storage, row) {
  const image=await storage.uploads.read(row.id);
  if (!image) return false;
  const expectedType=image.headers.get('Content-Type')?.split(';')[0];
  if (Number(image.headers.get('Content-Length'))!==row.size_bytes || expectedType!==row.mime || !image.body) {
    await image.body?.cancel();
    return false;
  }
  const reader=image.body.getReader();
  const firstBytes=new Uint8Array(12);
  let position=0;
  try {
    while (position<firstBytes.length) {
      const {done,value}=await reader.read();
      if (done) break;
      const sample=value.subarray(0,firstBytes.length-position);
      firstBytes.set(sample,position);
      position+=sample.length;
    }
    return imageMime(firstBytes)===row.mime;
  } finally {
    await reader.cancel();
    reader.releaseLock();
  }
}

function background(context, job) {
  const handled=job.catch(error=>console.error('Manstone background operation failed:',error.name));
  if (typeof context.waitUntil==='function') context.waitUntil(handled);
  return handled;
}

export function createApp(settings, { request = fetch } = {}) {
  const adminUser=settings.MANSTONE_ADMIN_USER?.trim();
  const verifier=settings.MANSTONE_ADMIN_PASSWORD_HASH ?? '';
  const storageReady=Boolean(settings.SUPABASE_URL && settings.SUPABASE_SECRET_KEY);
  const adminReady=Boolean(adminUser && /^[a-f0-9]{32}:[a-f0-9]{128}$/i.test(verifier));
  const storage=storageReady ? createSupabase(settings.SUPABASE_URL,settings.SUPABASE_SECRET_KEY,request) : null;
  const [salt,secret]=adminReady ? verifier.split(':').map(value=>Buffer.from(value,'hex')) : [];
  const baseline={images:async()=>[],hiddenImages:async()=>[],image:async()=>null};
  const preview=settings.MANSTONE_PREVIEW==='1' || Boolean(settings.CONTEXT && settings.CONTEXT!=='production');
  const env={
    OWNER_EMAIL:owner, LOCAL_ADMIN:true, DIRECT_UPLOAD:true,
    DATA:storage?.data ?? baseline,
    RESEND_API_KEY:settings.RESEND_API_KEY,
    QUOTE_FROM_EMAIL:settings.QUOTE_FROM_EMAIL,
    BUCKET:{
      async get(id) {
        const response=await storage.uploads.read(id);
        if (!response) return null;
        return {body:response.body,httpMetadata:{contentType:response.headers.get('Content-Type')},httpEtag:response.headers.get('ETag')};
      },
      delete:id=>storage.uploads.remove([id])
    }
  };

  async function handle(original, context) {
    const url=new URL(original.url);
    const fullPath=url.pathname.replace(/\/$/,'') || '/';
    const ar=fullPath.startsWith('/ar/');
    const prefix=ar ? '/ar' : '';
    const path=ar ? fullPath.slice(3) : fullPath;
    const adminPath=path==='/admin' || path.startsWith('/admin/') || path.startsWith('/api/admin/');
    const label=(en,rtl)=>ar ? rtl : en;
    const method=original.method;
    const localHttp=url.protocol==='http:' && ['localhost','127.0.0.1'].includes(url.hostname);
    const now=new Date();

    if (method==='POST' && original.headers.get('Origin')!==url.origin) return json({error:'Forbidden'},403);
    if (adminPath && (!storage || !adminReady)) {
      if (method==='GET' && !path.startsWith('/api/')) return loginPage(ar,prefix,label('Owner sign-in needs to be configured.','يلزم إعداد دخول المالك.'),503);
      return json({error:'Owner sign-in is unavailable'},503);
    }
    if (method==='POST' && path==='/api/quotes' && !storage) {
      return new Response(label('Quote requests are temporarily unavailable. Please contact us by phone or email.','طلبات عروض الأسعار غير متاحة مؤقتًا. يرجى التواصل معنا بالهاتف أو البريد الإلكتروني.'),{status:503,headers:{...noStore,'Content-Type':'text/plain; charset=utf-8'}});
    }
    if (method==='POST' && path==='/api/quotes') {
      // Hash the address so the table never stores raw visitor IPs.
      const visitor=createHmac('sha256',settings.SUPABASE_SECRET_KEY).update(context.ip ?? 'unknown').digest('hex');
      if (!await storage.rateLimit('quote:'+visitor,5,3600)) {
        return new Response(label('Too many quote requests. Please try again later or contact us by phone.','طلبات كثيرة. يرجى المحاولة لاحقًا أو التواصل معنا بالهاتف.'),{status:429,headers:{...noStore,'Content-Type':'text/plain; charset=utf-8','Retry-After':'3600'}});
      }
    }
    if (adminPath && url.protocol!=='https:' && !localHttp) return json({error:'HTTPS required'},403);

    const headers=new Headers(original.headers);
    headers.delete('oai-authenticated-user-id');
    headers.delete('oai-authenticated-user-email');
    let sessionId;
    if (adminPath) {
      const name=localHttp ? 'manstone_admin_dev' : cookieName;
      const cookie=headers.get('Cookie')?.split(';').map(part=>part.trim()).find(part=>part.startsWith(name+'='))?.slice(name.length+1);
      if (cookie && /^[a-f0-9]{64}$/.test(cookie)) {
        const candidate=hashToken(cookie);
        if (await storage.sessions.get(candidate,now)) sessionId=candidate;
      }
    }

    if (path==='/admin/login' && method==='POST') {
      const id=createHmac('sha256',secret).update(context.ip ?? 'unknown').digest('hex');
      if (!await storage.rateLimit('login:'+id,8)) {
        return loginPage(ar,prefix,label('Too many attempts. Try again in a minute.','محاولات كثيرة. حاول مرة أخرى بعد دقيقة.'),429);
      }
      const body=await readBody(original,4096);
      const fields=new URLSearchParams(body ?? '');
      const supplied=fields.get('password') ?? '';
      const password=supplied.length<=256 ? supplied : '';
      const candidate=await derive(password,salt,secret.length);
      if (!password || !timingSafeEqual(candidate,secret) || fields.get('username')!==adminUser) {
        return loginPage(ar,prefix,label('Incorrect username or password.','اسم المستخدم أو كلمة المرور غير صحيحة.'),401);
      }
      if (sessionId) await storage.sessions.remove(sessionId);
      const token=randomBytes(32).toString('hex');
      await storage.sessions.create(hashToken(token),new Date(now.getTime()+sessionSeconds*1000));
      const cleanup=background(context,Promise.all([storage.sessions.expire(now),storage.clearRateLimits(new Date(now.getTime()-86400000))]));
      if (!context.waitUntil) await cleanup;
      return redirect(prefix+'/admin',sessionCookie(token,sessionSeconds,localHttp));
    }
    if (path==='/admin/logout' && method==='POST') {
      if (sessionId) await storage.sessions.remove(sessionId);
      return redirect(prefix+'/admin',sessionCookie('',0,localHttp));
    }
    if (adminPath && !sessionId) {
      if (method==='GET' && !path.startsWith('/api/')) return loginPage(ar,prefix);
      return json({error:'Sign in required'},403);
    }

    if (path==='/api/admin/images' && method==='POST') {
      return json({error:'Use the direct gallery upload form'},415);
    }
    if (path==='/api/admin/images/prepare' && method==='POST') {
      const batch=parseBatch(await readJson(original));
      if (!batch) return json({error:'Choose valid images and enter both titles'},400);
      if (!await storage.rateLimit('upload:'+sessionId,12)) return json({error:'Too many upload attempts'},429);
      await storage.uploads.create(batch.rows);
      const urls=await Promise.all(batch.rows.map(row=>storage.uploads.sign(row.id)));
      const cleanup=background(context,cleanStaleUploads(storage,now));
      if (!context.waitUntil) await cleanup;
      return json({batchId:batch.batchId,urls});
    }
    if (path==='/api/admin/images/finish' && method==='POST') {
      const payload=await readJson(original);
      if (!payload || typeof payload.batchId!=='string' || !validId.test(payload.batchId)) return json({error:'Invalid batch'},400);
      const rows=await storage.uploads.batch(payload.batchId);
      if (!rows.length) return json({error:'Batch not found'},404);
      if (!rows.every(row=>row.published)) {
        if (Date.parse(rows[0].created_at)<now.getTime()-30*60*1000) return json({error:'Batch expired'},410);
        const matches=await Promise.all(rows.map(row=>matchesUpload(storage,row)));
        if (!matches.every(Boolean)) return json({error:'One or more uploads are missing or invalid'},422);
        await storage.uploads.publish(payload.batchId);
      }
      return json({redirect:prefix+'/admin/uploaded#manage'});
    }

    if (sessionId) {
      headers.set('oai-authenticated-user-id','manstone-netlify-owner');
      headers.set('oai-authenticated-user-email',owner);
    }
    const jobs=[];
    const response=await worker.fetch(new Request(original,{headers}),env,{
      waitUntil(job) { jobs.push(background(context,job)); }
    });
    if (!context.waitUntil) await Promise.all(jobs);
    if (method==='GET' && response.status===200 && /^\/media\/[0-9a-f-]{36}$/.test(path)) {
      // Image ids are random UUIDs, so a short public cache keeps views off the function.
      response.headers.set('Cache-Control','public, max-age=3600');
    }
    if (storage && adminPath && response.headers.has('Content-Security-Policy')) {
      // Admin pages upload straight to Supabase and do not load analytics, so replace the connect-src entirely.
      response.headers.set('Content-Security-Policy',response.headers.get('Content-Security-Policy')
        .replace(/connect-src [^;]*/,'connect-src \'self\' '+storage.origin)
        .replace('script-src \'self\' https://static.cloudflareinsights.com','script-src \'self\'')+'; frame-ancestors \'none\'');
    }
    return response;
  }

  return async (request,context = {}) => {
    let response;
    try {
      response=await handle(request,context);
    } catch (error) {
      console.error('Manstone request failed:',error.name,error.status ?? '');
      response=json({error:'Service temporarily unavailable'},503);
    }
    if (preview) response.headers.set('X-Robots-Tag','noindex, nofollow');
    return response;
  };
}
