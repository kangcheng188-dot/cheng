// Bundles src/ plus Three.js into one offline HTML file at the repository root.
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(resolve(here, p), 'utf8');

const result = await build({
  entryPoints: [resolve(here, 'src/main.js')],
  bundle: true,
  write: false,
  format: 'iife',
  minify: !process.argv.includes('--dev'),
  target: 'es2020',
  legalComments: 'none',
  charset: 'utf8',
});

const threeLicense = read('node_modules/three/LICENSE').trim();
const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = read('src/template.html')
  .replace('/*__CSS__*/', () => read('src/styles.css'))
  .replace('/*__LICENSE__*/', () => `Includes Three.js (bundled locally).\n${threeLicense}`)
  .replace('/*__JS__*/', () => js);

const out = resolve(here, '..', 'singapore-in-a-box.html');
writeFileSync(out, html);
console.log(`wrote ${out} (${(Buffer.byteLength(html) / 1024).toFixed(0)} KB)`);
