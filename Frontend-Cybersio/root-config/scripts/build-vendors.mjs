import { build } from 'esbuild';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const rootDir = join(__dirname, '..');
const publicDir = join(rootDir, 'public');
const outdir = join(publicDir, 'vendor');

function readSchedulerVersion() {
  const pkgPath = join(rootDir, 'node_modules', 'scheduler', 'package.json');
  return JSON.parse(readFileSync(pkgPath, 'utf8')).version;
}

function requireShimReactScheduler() {
  return `
import * as __ext_react from 'react';
import * as __ext_scheduler from 'scheduler';
function require(id) {
  if (id === 'react') return __ext_react.default ?? __ext_react;
  if (id === 'scheduler') return __ext_scheduler.default ?? __ext_scheduler;
  throw new Error('Dynamic require of "' + id + '" is not supported');
}
`;
}

function requireShimReact() {
  return `
import * as __ext_react from 'react';
function require(id) {
  if (id === 'react') return __ext_react.default ?? __ext_react;
  throw new Error('Dynamic require of "' + id + '" is not supported');
}
`;
}

function requireShimReactDom() {
  return `
import * as __ext_react from 'react';
import * as __ext_react_dom from 'react-dom';
function require(id) {
  if (id === 'react') return __ext_react.default ?? __ext_react;
  if (id === 'react-dom') return __ext_react_dom.default ?? __ext_react_dom;
  throw new Error('Dynamic require of "' + id + '" is not supported');
}
`;
}

const base = {
  bundle: true,
  format: 'esm',
  platform: 'browser',
  minify: true,
  sourcemap: false,
  logLevel: 'silent',
  define: { 'process.env.NODE_ENV': '"production"' },
};

try {
  mkdirSync(outdir, { recursive: true });
} catch {}

// Remove stale esm.sh-era trees so webpack does not copy obsolete .bundle.mjs files
for (const rel of ['react@18.3.1', 'react-dom@18.3.1']) {
  try {
    rmSync(join(publicDir, rel), { recursive: true });
  } catch {}
}

const schedVer = readSchedulerVersion();
try {
  rmSync(join(publicDir, `scheduler@${schedVer}`), { recursive: true });
} catch {}

await build({
  ...base,
  entryPoints: ['react'],
  outfile: join(publicDir, 'react@18.3.1/es2022/react.mjs'),
});

await build({
  ...base,
  entryPoints: ['react/jsx-runtime'],
  outfile: join(publicDir, 'react@18.3.1/es2022/jsx-runtime.mjs'),
  external: ['react'],
  banner: { js: requireShimReact() },
});

await build({
  ...base,
  entryPoints: ['react-dom'],
  outfile: join(publicDir, 'react-dom@18.3.1/es2022/react-dom.mjs'),
  external: ['react', 'scheduler'],
  banner: { js: requireShimReactScheduler() },
});

await build({
  ...base,
  entryPoints: ['react-dom/client'],
  outfile: join(publicDir, 'react-dom@18.3.1/es2022/client.mjs'),
  external: ['react', 'react-dom'],
  banner: { js: requireShimReactDom() },
});

const schedulerBundleDir = join(publicDir, `scheduler@${schedVer}`, 'es2022');
mkdirSync(schedulerBundleDir, { recursive: true });
await build({
  ...base,
  entryPoints: ['scheduler'],
  outfile: join(schedulerBundleDir, 'scheduler.bundle.mjs'),
});

writeFileSync(
  join(outdir, 'scheduler.js'),
  `/* vendor scheduler — re-exports local bundle (no network) */
export * from "/scheduler@${schedVer}/es2022/scheduler.bundle.mjs";
export { default } from "/scheduler@${schedVer}/es2022/scheduler.bundle.mjs";
`,
  'utf8',
);

const entriesOthers = {
  'single-spa': 'single-spa',
  'single-spa-layout': 'single-spa-layout',
};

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

// Clean up local test dir if present
try {
  rmSync(join(publicDir, '_esbuild_test'), { recursive: true });
} catch {}

console.log('[vendor] built ESM bundles to', outdir);
