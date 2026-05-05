import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'fs';
import https from 'https';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const publicDir = join(__dirname, '..', 'public');
const outdir = join(publicDir, 'vendor');

try {
  mkdirSync(outdir, { recursive: true });
} catch {}

// Bundle remaining vendor libs directly from package specifiers
const entriesOthers = {
  'single-spa': 'single-spa',
  'single-spa-layout': 'single-spa-layout',
};

function fetchToLocal(url, localPath) {
  return new Promise((resolve, reject) => {
    mkdirSync(dirname(localPath), { recursive: true });
    https.get(url, res => {
      if (res.statusCode !== 200) {
        reject(new Error(`Failed to download ${url}: ${res.statusCode}`));
        res.resume();
        return;
      }
      let data = '';
      res.setEncoding('utf8');
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        writeFileSync(localPath, data, 'utf8');
        resolve(data);
      });
    }).on('error', reject);
  });
}

// Download top-level entry files (these may reference absolute esm.sh paths)
const topLevel = [
  { url: 'https://esm.sh/react@18.3.1?bundle', file: join(outdir, 'react.js') },
  { url: 'https://esm.sh/react@18.3.1/jsx-runtime?bundle', file: join(outdir, 'react-jsx-runtime.js') },
  { url: 'https://esm.sh/react-dom@18.3.1/client?bundle', file: join(outdir, 'react-dom-client.js') },
  { url: 'https://esm.sh/react-dom@18.3.1?bundle', file: join(outdir, 'react-dom.js') },
  { url: 'https://esm.sh/scheduler@0.23.2?bundle', file: join(outdir, 'scheduler.js') },
];

const contents = await Promise.all(topLevel.map(({ url, file }) => fetchToLocal(url, file)));

// Mirror any absolute esm.sh-style subpaths under our own origin by downloading them into public/
// Includes react, react-dom nested paths and scheduler top-level entry with optional query
const absPathRegex = /\/(?:((?:react(?:-dom)?@[^"'\s]+\/(?:es\d{4}|production|development)[^"'\s]*))|(scheduler@[^"'\s?]+(?:\?[^"'\s]*)?))/g;
const discovered = new Set();
for (const text of contents) {
  let match;
  while ((match = absPathRegex.exec(text)) !== null) {
    const full = match[1] || match[2];
    if (full) discovered.add(full);
  }
}

await Promise.all(Array.from(discovered).map(p => {
  const url = `https://esm.sh/${p}`;
  const [pathOnly] = p.split("?");
  const local = join(publicDir, pathOnly);
  return fetchToLocal(url, local).catch(() => {});
}));

// Ensure critical nested ESM paths exist locally regardless of discovery
const nestedExplicit = [
  'react@18.3.1/es2022/react.mjs',
  'react@18.3.1/es2022/jsx-runtime.mjs',
  'react-dom@18.3.1/es2022/client.mjs',
  'react-dom@18.3.1/es2022/react-dom.mjs',
  'scheduler@^0.23.2?target=es2022',
];

await Promise.all(nestedExplicit.map(p => {
  const [pathOnly] = p.split("?");
  return fetchToLocal(`https://esm.sh/${p}`, join(publicDir, pathOnly)).catch(() => {});
}));

// Build other libs that depend on React, referencing the same specifiers
await build({
  entryPoints: entriesOthers,
  format: 'esm',
  bundle: true,
  outdir,
  external: ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime'],
  splitting: false,
  sourcemap: false,
  minify: true,
  treeShaking: true,
  logLevel: 'silent',
});

console.log('[vendor] built ESM bundles to', outdir);


