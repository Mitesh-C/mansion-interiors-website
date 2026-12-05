import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { adminUsername, passwordSalt, passwordHash } from './admin-verifier.mjs';

const host = '127.0.0.1';
const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be between 1 and 65535.');
}

await import('./build.mjs');
const { default: worker } = await import('../dist/server/index.js');
await mkdir('.local-data', { recursive: true, mode: 0o700 });
const database = new DatabaseSync('.local-data/manstone.sqlite');
database.exec('PRAGMA busy_timeout=5000;');
if (database.prepare('PRAGMA user_version').get().user_version === 0) {
  const schema = await readFile('drizzle/0000_manstone.sql', 'utf8');
  database.exec('BEGIN IMMEDIATE;');
  try {
    if (database.prepare('PRAGMA user_version').get().user_version === 0) {
      database.exec(schema);
      database.exec('PRAGMA user_version=1;');
    }
    database.exec('COMMIT;');
  } catch (error) {
    database.exec('ROLLBACK;');
    throw error;
  }
}
database.exec(`
  CREATE TABLE IF NOT EXISTS local_images (
    id TEXT PRIMARY KEY,
    body BLOB NOT NULL,
    content_type TEXT NOT NULL,
    etag TEXT NOT NULL
  );
`);

const writeImage = database.prepare('INSERT OR REPLACE INTO local_images VALUES (?, ?, ?, ?)');
const readImage = database.prepare('SELECT body, content_type, etag FROM local_images WHERE id=?');
const deleteImage = database.prepare('DELETE FROM local_images WHERE id=?');
const owner = 'local-owner@manstone.invalid';
const env = {
  OWNER_EMAIL: owner,
  LOCAL_ADMIN: true,
  RESEND_API_KEY: process.env.RESEND_API_KEY,
  QUOTE_FROM_EMAIL: process.env.QUOTE_FROM_EMAIL,
  DB: {
    prepare(sql) {
      const statement = database.prepare(sql);
      const bind = (...values) => ({
        all: () => ({ results: statement.all(...values) }),
        first: () => statement.get(...values),
        run: () => statement.run(...values)
      });
      return { ...bind(), bind };
    },
    batch(statements) {
      database.exec('BEGIN;');
      try {
        const results = statements.map(statement => statement.run());
        database.exec('COMMIT;');
        return results;
      } catch (error) {
        database.exec('ROLLBACK;');
        throw error;
      }
    }
  },
  BUCKET: {
    put(id, body, { httpMetadata }) {
      const bytes = new Uint8Array(body);
      const etag = '"' + createHash('sha256').update(bytes).digest('hex') + '"';
      writeImage.run(id, bytes, httpMetadata.contentType, etag);
    },
    get(id) {
      const file = readImage.get(id);
      if (!file) return null;
      return { body: file.body, httpMetadata: { contentType: file.content_type }, httpEtag: file.etag };
    },
    delete(id) {
      deleteImage.run(id);
    }
  }
};

const allowedHosts = new Set([host + ':' + port, 'localhost:' + port]);
const deriveKey = promisify(scrypt);
const sessionCookie = 'manstone_admin';
const sessionSeconds = 8 * 60 * 60;
const sessions = new Map();
const loginWindowMs = 60_000;
const maxLoginAttempts = 8;
let loginWindowStart = 0;
let loginAttempts = 0;

function findSession(cookie, now) {
  const token = /(?:^|;\s*)manstone_admin=([a-f0-9]{64})(?:;|$)/.exec(cookie ?? '')?.[1];
  if (token && sessions.get(token) > now) return token;
  if (token) sessions.delete(token);
}

function cookieValue(token, age) {
  // Loopback uses HTTP. The server never accepts public connections.
  return sessionCookie + '=' + token + '; Path=/; Max-Age=' + age + '; HttpOnly; SameSite=Strict';
}

function redirect(outgoing, location, cookie) {
  const headers = { Location: location, 'Cache-Control': 'no-store' };
  if (cookie) headers['Set-Cookie'] = cookie;
  outgoing.writeHead(303, headers).end();
}

function showLogin(outgoing, arabic, status = 200) {
  const language = arabic ? 'ar' : 'en';
  const prefix = arabic ? '/ar' : '';
  const label = (en, ar) => arabic ? ar : en;
  const title = label('Owner sign-in', 'دخول المالك');
  const message = status === 429
    ? label('Too many attempts. Wait a minute and try again.', 'محاولات كثيرة. انتظر دقيقة وحاول مرة أخرى.')
    : label('The username or password is incorrect.', 'اسم المستخدم أو كلمة المرور غير صحيحة.');
  const headers = {
    'Cache-Control': 'no-store',
    'Content-Type': 'text/html; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
  };
  if (status === 429) headers['Retry-After'] = '60';
  outgoing.writeHead(status, headers).end(`<!doctype html>
<html lang="${language}" dir="${arabic ? 'rtl' : 'ltr'}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | Manstone Interiors</title>
<link rel="stylesheet" href="/site.css"></head>
<body><main class="shell page"><section class="quote-panel">
  <a class="brand" href="${prefix || '/'}"><img class="brand-mark" src="/assets/manstone-logo.svg" alt="" width="42" height="42">Manstone Interiors</a>
  <h1>${title}</h1>
  ${status === 200 ? '' : `<p class="notice" role="alert">${message}</p>`}
  <form method="post" action="${prefix}/admin/login">
    <div class="form-fields">
      <label>${label('Username', 'اسم المستخدم')}<input name="username" autocomplete="username" required maxlength="128" dir="ltr"></label>
      <label>${label('Password', 'كلمة المرور')}<input type="password" name="password" autocomplete="current-password" required maxlength="256" dir="ltr"></label>
    </div>
    <br><button class="button" type="submit">${label('Sign in', 'تسجيل الدخول')}</button>
  </form>
  <p class="form-note"><a href="${arabic ? '/admin' : '/ar/admin'}" lang="${arabic ? 'en' : 'ar'}">${label('العربية', 'English')}</a></p>
</section></main></body></html>`);
}

async function login(request, outgoing, arabic, token, now) {
  if (now - loginWindowStart >= loginWindowMs) {
    loginWindowStart = now;
    loginAttempts = 0;
  }
  if (loginAttempts >= maxLoginAttempts) return showLogin(outgoing, arabic, 429);
  loginAttempts++;

  const buffer = [];
  let size = 0;
  const reader = request.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4096) return showLogin(outgoing, arabic, 400);
      buffer.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const fields = new URLSearchParams(Buffer.concat(buffer).toString('utf8'));
  const username = fields.get('username');
  const password = fields.get('password') ?? '';
  if (password.length > 256) return showLogin(outgoing, arabic, 401);
  const candidate = await deriveKey(password, passwordSalt, passwordHash.length);
  if (!timingSafeEqual(candidate, passwordHash) || username !== adminUsername) {
    return showLogin(outgoing, arabic, 401);
  }

  loginAttempts = 0;
  for (const [key, expires] of sessions) {
    if (expires <= now) sessions.delete(key);
  }
  if (token) sessions.delete(token);
  const newToken = randomBytes(32).toString('hex');
  sessions.set(newToken, now + sessionSeconds * 1000);
  redirect(outgoing, arabic ? '/ar/admin' : '/admin', cookieValue(newToken, sessionSeconds));
}

const server = createServer(async (incoming, outgoing) => {
  const authority = incoming.headers.host;
  if (!allowedHosts.has(authority) || !incoming.url?.startsWith('/')) {
    outgoing.writeHead(400).end('Open the local address printed in the terminal.');
    return;
  }
  const headers = new Headers(incoming.headers);
  headers.delete('oai-authenticated-user-id');
  headers.delete('oai-authenticated-user-email');
  const now = Date.now();
  const token = findSession(headers.get('cookie'), now);
  if (token) {
    headers.set('oai-authenticated-user-id', 'manstone-local-owner');
    headers.set('oai-authenticated-user-email', owner);
  }
  const options = { method: incoming.method, headers };
  if (incoming.method !== 'GET' && incoming.method !== 'HEAD') {
    options.body = Readable.toWeb(incoming);
    options.duplex = 'half';
  }
  try {
    const url = new URL('http://' + authority + incoming.url);
    const arabic = url.pathname.startsWith('/ar/');
    const path = (arabic ? url.pathname.slice(3) : url.pathname).replace(/\/$/, '');
    const request = new Request(url, options);
    if (path === '/admin/login' || path === '/admin/logout') {
      if (request.method !== 'POST' || headers.get('origin') !== url.origin) {
        outgoing.writeHead(403, { 'Cache-Control': 'no-store' }).end('Forbidden');
        return;
      }
      if (path === '/admin/login') {
        await login(request, outgoing, arabic, token, now);
      } else {
        if (token) sessions.delete(token);
        redirect(outgoing, arabic ? '/ar/admin' : '/admin', cookieValue('', 0));
      }
      return;
    }
    if (!token && request.method === 'GET' && /^\/admin(?:\/|$)/.test(path)) {
      showLogin(outgoing, arabic);
      return;
    }
    const response = await worker.fetch(request, env, {
      waitUntil(job) { job.catch(error => console.error('Background task failed:', error.message)); }
    });
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) {
      await pipeline(Readable.fromWeb(response.body), outgoing);
    } else {
      outgoing.end();
    }
  } catch (error) {
    console.error('Local request failed:', error.message);
    if (!outgoing.headersSent) outgoing.writeHead(500).end('Local server error.');
  }
});

server.on('error', error => {
  if (error.code === 'EADDRINUSE') {
    console.error('Port ' + port + ' is in use. Set another PORT in .env, then restart.');
  } else {
    console.error(error.message);
  }
  database.close();
  process.exitCode = 1;
});
server.listen(port, host, () => {
  console.log('Manstone Interiors: http://' + host + ':' + port);
  console.log('Owner Dashboard:    http://' + host + ':' + port + '/admin');
});
