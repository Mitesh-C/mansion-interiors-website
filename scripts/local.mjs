import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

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
const server = createServer(async (incoming, outgoing) => {
  const authority = incoming.headers.host;
  if (!allowedHosts.has(authority) || !incoming.url?.startsWith('/')) {
    outgoing.writeHead(400).end('Open the local address printed in the terminal.');
    return;
  }
  const headers = new Headers(incoming.headers);
  headers.set('oai-authenticated-user-id', 'manstone-local-owner');
  headers.set('oai-authenticated-user-email', owner);
  const options = { method: incoming.method, headers };
  if (incoming.method !== 'GET' && incoming.method !== 'HEAD') {
    options.body = Readable.toWeb(incoming);
    options.duplex = 'half';
  }
  try {
    const request = new Request('http://' + authority + incoming.url, options);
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
