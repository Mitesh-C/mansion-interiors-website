import {mkdir,readFile,readdir,writeFile,copyFile} from 'node:fs/promises';

const bundledAssets = {};
for (const file of await readdir('assets')) {
  if (file.endsWith('.webp') || file === 'manstone-logo.svg') bundledAssets[file] = (await readFile('assets/' + file)).toString('base64');
}
for (const name of ['kitchen','wardrobe','dressing','door','window']) {
  if (!bundledAssets[name + '.webp']) throw new Error('Missing design render: ' + name);
}
if (!bundledAssets['manstone-logo.svg']) throw new Error('Missing Manstone logo');
const style = await readFile('src/site.css', 'utf8');
const client = await readFile('src/site.js', 'utf8');
const worker = await readFile('src/worker.js', 'utf8');
const data = await readFile('src/data.js', 'utf8');
const template = await readFile('src/pages.js', 'utf8');
await mkdir('dist/server', {recursive:true});
await mkdir('dist/.openai', {recursive:true});
await copyFile('.openai/hosting.json','dist/.openai/hosting.json');
await writeFile('dist/server/index.js', 'const ASSETS=' + JSON.stringify(bundledAssets) + ';\n' +
  'const CSS=' + JSON.stringify(style) + ';\nconst JS=' + JSON.stringify(client) + ';\n' +
  template + '\n' + data + '\n' + worker);
