import { cp, mkdir, writeFile } from 'node:fs/promises';

await import('./build.mjs');
await mkdir('dist/public', {recursive:true});
await cp('assets', 'dist/public/assets', {recursive:true});
await cp('src/site.css', 'dist/public/site.css');
await cp('src/site.js', 'dist/public/site.js');
await writeFile('dist/public/robots.txt',
  process.env.CONTEXT === 'production' ? 'User-agent: *\nDisallow: /admin\nDisallow: /ar/admin\n' : 'User-agent: *\nDisallow: /\n');
