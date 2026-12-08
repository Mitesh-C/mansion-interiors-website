import assert from 'node:assert/strict';
import {randomBytes,scryptSync} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createApp} from '../netlify/runtime/app.mjs';

const stored=new Map();
const images=[];
const quotes=[];
const sessions=new Map();
let attempts=0;
let quoteAttempts=0;
let lastWindow;
const secret='test-backend-key';
const storageOrigin='https://example.supabase.co';
const photo=await readFile('assets/kitchen.webp');

function sqlFilter(rows,parent) {
  return rows.filter(row=>[...parent].every(([key,rule])=>{
    if (['select','order','limit','offset'].includes(key)) return true;
    if (rule.startsWith('eq.')) return String(row[key])===rule.slice(3);
    if (rule.startsWith('neq.')) return String(row[key])!==rule.slice(4);
    if (rule.startsWith('gt.')) return row[key]>rule.slice(3);
    if (rule.startsWith('lt.')) return row[key]<rule.slice(3);
    if (rule.startsWith('lte.')) return row[key]<=rule.slice(4);
    return false;
  }));
}

async function upstream(url,options) {
  assert.equal(options.headers.apikey,secret);
  const path=url.pathname;
  const {method='GET'}=options;
  const id=path.split('/').at(-1);
  if (path.startsWith('/storage/v1/object/')) {
    if (path.includes('/upload/sign/')) return Response.json({url:'/object/upload/sign/manstone-gallery/'+id+'?token=test-upload'});
    if (method==='DELETE') {
      for(const key of JSON.parse(options.body).prefixes) stored.delete(key);
      return Response.json([]);
    }
    const image=stored.get(id);
    if (!image) return new Response(null,{status:404});
    return new Response(image,{headers:{'Content-Type':'image/webp','Content-Length':String(image.length)}});
  }
  if(path.endsWith('/rpc/manstone_use_limit')) {
    const body=JSON.parse(options.body);
    if (body.attempt_id.startsWith('quote:')) { lastWindow=body.window_seconds; return Response.json(++quoteAttempts<=body.max_count); }
    return Response.json(body.attempt_id.startsWith('login:') ? ++attempts<=8 : true);
  }
  if (id==='manstone_sessions') {
    if (method==='POST') {
      const row=JSON.parse(options.body);
      sessions.set(row.id,row);
      return new Response(null,{status:201});
    }
    const matches=sqlFilter([...sessions.values()],url.searchParams);
    if (method==='GET') return Response.json(matches);
    for (const row of matches) sessions.delete(row.id);
    return new Response(null,{status:204});
  }
  const table={manstone_gallery:images,manstone_quotes:quotes,manstone_hidden_seed:[]}[id] ?? [];
  if (method==='GET') return Response.json(sqlFilter(table,url.searchParams));
  if (method==='POST') {
    const values=JSON.parse(options.body);
    for(const row of Array.isArray(values)?values:[values]) table.push({
      created_at:new Date().toISOString(),published:false,email_status:'pending',...row
    });
    return new Response(null,{status:201});
  }
  const matches=sqlFilter(table,url.searchParams);
  if (method==='PATCH') for(const row of matches) Object.assign(row,JSON.parse(options.body));
  if (method==='DELETE') for(const row of matches) table.splice(table.indexOf(row),1);
  return new Response(null,{status:204});
}

const salt=randomBytes(16);
const password='Test-only unique password';
const digest=scryptSync(password,salt,64);
const app=createApp({
  CONTEXT:'deploy-preview',SUPABASE_URL:storageOrigin,SUPABASE_SECRET_KEY:secret,
  MANSTONE_ADMIN_USER:'test_owner',MANSTONE_ADMIN_PASSWORD_HASH:salt.toString('hex')+':'+digest.toString('hex')
},{request:upstream});
const host='https://preview.example.test';
const signup={username:'test_owner',password};
const request=(path,{body,cookie,origin=host,form=false,headers={}}={})=>app(new Request(host+path,{
  method:body===undefined?'GET':'POST',
  headers:{...headers,...(cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{Origin:origin,'Content-Type':form?'application/x-www-form-urlencoded':'application/json'})},
  body:body===undefined?undefined:form?new URLSearchParams(body):JSON.stringify(body)
}),{ip:'192.0.2.1'});
const get=async(path,cookie)=>(await request(path,{cookie})).text();
const post=(path,body,cookie)=>request(path,{body,cookie});

assert.match(await get('/'),/A home that feels/);
assert.match(await get('/ar'),/dir="rtl"/);
assert.match(await get('/'),/static\.cloudflareinsights\.com\/beacon\.min\.js.*801a6ec2c2ea4856adad33f3cf50345e/);
assert.match(await get('/gallery'),/cloudflareinsights/);
{
  const csp=(await request('/')).headers.get('Content-Security-Policy');
  assert.match(csp,/script-src 'self' https:\/\/static\.cloudflareinsights\.com/);
  assert.match(csp,/connect-src 'self' https:\/\/cloudflareinsights\.com/);
}
assert.match(await get('/admin'),/autocomplete="current-password"/);
assert.match(await get('/ar/admin'),/كلمة المرور/);
assert.equal((await request('/')).headers.get('X-Robots-Tag'),'noindex, nofollow');
assert.equal((await post('/api/admin/images/prepare',{})).status,403);
assert.equal((await request('/api/admin/images/prepare',{body:{},headers:{'oai-authenticated-user-id':'fake','oai-authenticated-user-email':'netlify-owner@manstone.invalid'}})).status,403);
assert.equal((await request('/admin/login',{body:signup,form:true,origin:'https://wrong.example'})).status,403);
assert.equal((await request('/admin/login',{form:true,body:{...signup,password:'wrong'}})).status,401);
const login=await request('/admin/login',{form:true,body:signup});
assert.equal(login.status,303);
const setCookie=login.headers.get('Set-Cookie');
assert.match(setCookie,/^__Host-manstone_admin=[a-f0-9]{64};.*HttpOnly; SameSite=Strict; Secure/);
const cookie=setCookie.split(';')[0];
assert.match(await get('/admin',cookie),/data-direct-upload/);
assert.doesNotMatch(await get('/admin',cookie),/cloudflareinsights/);
assert.doesNotMatch(await get('/admin'),/cloudflareinsights/);
assert.doesNotMatch((await request('/admin',{cookie})).headers.get('Content-Security-Policy'),/cloudflareinsights/);
assert.match((await request('/admin',{cookie})).headers.get('Content-Security-Policy'),/connect-src 'self' https:\/\/example\.supabase\.co/);
assert(![...sessions.keys()][0].includes(cookie.split('=')[1]));

const fullSize=Buffer.alloc(8*1024*1024);
photo.copy(fullSize);
const sizes=[photo.length,photo.length,fullSize.length,photo.length,photo.length];
const entries=sizes.map((size_bytes,i)=>({title_en:'Preview project '+i,title_ar:'مشروع تجريبي',mime:'image/webp',size_bytes}));
const prepare=await post('/api/admin/images/prepare',{category:'manstone-projects',images:entries},cookie);
assert.equal(prepare.status,200);
const batch=await prepare.json();
assert.equal(batch.urls.length,5);
assert(batch.urls.every(url=>url.startsWith(storageOrigin+'/storage/v1/object/upload/sign/')));
assert(batch.urls.every(url=>!url.includes(secret)));
assert.equal((await post('/api/admin/images/finish',{batchId:batch.batchId},cookie)).status,422);
assert.doesNotMatch(await get('/gallery/manstone-projects'),/Preview project 0/);
for(const [i,url] of batch.urls.entries()) stored.set(new URL(url).pathname.split('/').at(-1),i===2?fullSize:photo);
assert.equal((await post('/api/admin/images/finish',{batchId:batch.batchId},cookie)).status,200);
assert.equal((await post('/api/admin/images/finish',{batchId:batch.batchId},cookie)).status,200);
assert.match(await get('/gallery/manstone-projects'),/Preview project 4/);
const fullId=new URL(batch.urls[2]).pathname.split('/').at(-1);
const media=await request('/media/'+fullId);
assert.equal(media.status,200);
assert.equal((await media.arrayBuffer()).byteLength,fullSize.length);
assert.equal(media.headers.get('Cache-Control'),'public, max-age=3600');
assert.equal((await post('/api/admin/images/'+fullId+'/remove',{},cookie)).status,303);
assert.equal((await request('/media/'+fullId)).status,404);
assert.equal((await post('/api/admin/images/prepare',{category:'manstone-projects',images:[{...entries[0],size_bytes:8*1024*1024+1}]},cookie)).status,400);

const quote=await request('/api/quotes',{form:true,body:{name:'Netlify Preview Test',address:'Fictitious address',phone:'90000000',email:'test@example.com',description:'Fictitious quote'}});
assert.equal(quote.status,303);
assert.match(await get('/admin',cookie),/Netlify Preview Test/);
assert.equal(quotes[0].email_status,'unavailable');
assert.equal(lastWindow,3600);
for(let i=0;i<4;i++) assert.equal((await request('/api/quotes',{form:true,body:{name:'Spam '+i,address:'x',phone:'90000000',email:'a@example.com',description:'x'}})).status,303);
assert.equal((await request('/api/quotes',{form:true,body:{name:'Spam',address:'x',phone:'90000000',email:'a@example.com',description:'x'}})).status,429);
assert.equal(quotes.length,5);
assert.equal((await post('/admin/logout',{},cookie)).status,303);
assert.match(await get('/admin',cookie),/autocomplete="current-password"/);
for(let i=0;i<6;i++) assert.equal((await request('/admin/login',{form:true,body:{...signup,password:'wrong'}})).status,401);
assert.equal((await request('/admin/login',{form:true,body:signup})).status,429);

const unconfigured=createApp({});
assert.equal((await unconfigured(new Request(host+'/admin'))).status,503);
assert.equal((await unconfigured(new Request(host+'/gallery'))).status,200);
console.log('Netlify adapter passed bilingual pages, owner login and rate limiting, protected actions, a five-image batch including 8 MiB, retries, image removal, quote persistence, and logout.');
