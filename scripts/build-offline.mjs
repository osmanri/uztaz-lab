// Builds the list of files the service worker (/sw.js) keeps for work without internet.
// It reads every site page and every tool, follows their styles, scripts, module imports and icons,
// and writes the list and a content hash into sw.js between the GENERATED markers.
//   node scripts/build-offline.mjs          update sw.js
//   node scripts/build-offline.mjs --check  exit 1 if sw.js is out of date (used by the tests)
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_DIRS = new Set(['admin', 'api', 'docs', 'i18n-work', 'node_modules', 'scripts', 'tests', 'app', 'assets', 'images', 'lesson']);

// Site pages: every index.html outside the skipped folders, plus the lesson screen and the 404/offline pages.
function sitePages() {
  const out = ['/', '/lesson/', '/404.html', '/offline.html', '/student-screen.html'];
  (function walk(rel) {
    for (const name of readdirSync(join(ROOT, rel))) {
      const r = rel ? rel + '/' + name : name;
      if (!rel && (SKIP_DIRS.has(name) || name.startsWith('.'))) continue;
      const st = statSync(join(ROOT, r));
      if (st.isDirectory()) walk(r);
      else if (name === 'index.html' && rel) out.push('/' + rel + '/');
    }
  })('');
  return [...new Set(out)].sort();
}
const tools = () => readdirSync(join(ROOT, 'app')).filter(f => f.endsWith('.html')).sort().map(f => '/app/' + f);

const fileOf = url => join(ROOT, decodeURIComponent(url.split(/[?#]/)[0]).replace(/\/$/, '/index.html'));
const read = url => readFileSync(fileOf(url), 'utf8');

const files = new Set(), remote = new Set(), missing = new Set();
function add(ref, base) {
  if (!ref || ref.includes('${') || /^(data:|mailto:|tel:|#|javascript:)/.test(ref)) return;
  if (/^https?:\/\//.test(ref)) {
    if (/^https:\/\/(fonts\.googleapis\.com\/css|cdnjs\.cloudflare\.com\/|cdn\.jsdelivr\.net\/)/.test(ref)) remote.add(ref);
    return;
  }
  const url = new URL(ref, 'https://x' + base);
  const path = url.pathname + url.search;
  if (/\.(eot|ttf|woff)$|\/fonts\/[^/]+\.svg$/.test(url.pathname)) return; // old font formats: every browser in use takes woff2
  if (!existsSync(fileOf(url.pathname))) { missing.add(url.pathname); return; }
  if (files.has(path)) return;
  files.add(path);
  if (url.pathname.endsWith('.css')) scanCss(url.pathname);
  if (/\.(m?js)$/.test(url.pathname)) scanJs(url.pathname);
}
function scanHtml(page) {
  const html = read(page);
  for (const tag of html.match(/<(link|script|img|source)\b[^>]*>/gi) || []) {
    if (/^<link/i.test(tag) && !/rel="(stylesheet|icon|preload|apple-touch-icon|manifest|modulepreload)"/i.test(tag)) continue;
    const m = /\s(?:src|href)="([^"]+)"/i.exec(tag);
    if (m) add(m[1], page);
  }
  // inline module scripts import their own files
  for (const m of html.matchAll(/(?:from\s*|import\s*\(\s*)['"](\.{0,2}\/[^'"]+)['"]/g)) add(m[1], page);
}
function scanCss(path) {
  for (const m of read(path).matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) add(m[1].split('#')[0], path);
}
function scanJs(path) {
  const src = read(path);
  for (const m of src.matchAll(/(?:from\s*|import\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) add(m[1], path);
  for (const m of src.matchAll(/['"](\/(?:assets|images|lesson)\/[^'"\s]+\.(?:m?js|css|svg|png|json))(\?v=\d+)?['"]/g)) add(m[1] + (m[2] || ''), path);
  // i18n.js writes the dictionary tag with a version: '/assets/js/' + (... 'kk-app' : 'kk') + '.js?v=N'
  const kk = /'kk-app' : 'kk'\) \+ '\.js(\?v=\d+)/.exec(src);
  if (kk) { add('/assets/js/kk.js' + kk[1], path); add('/assets/js/kk-app.js' + kk[1], path); }
}

const PAGES = sitePages(), TOOLS = tools();
for (const p of [...PAGES, ...TOOLS]) scanHtml(p);
['/manifest.webmanifest', '/images/icon-192.png', '/images/icon-512.png', '/images/icon-maskable-512.png'].forEach(f => add(f, '/'));

const FILES = [...files].sort(), REMOTE = [...remote].sort();
const hash = createHash('sha256');
// Text files are hashed without CR, so a Windows checkout (CRLF) and the deployed copy (LF) give the same version.
const bytesOf = u => {
  const b = readFileSync(fileOf(u));
  return /\.(html|css|m?js|svg|json|webmanifest)$/.test(u.split('?')[0]) ? b.toString('latin1').replace(/\r/g, '') : b;
};
for (const u of [...PAGES, ...TOOLS, ...FILES]) hash.update(u + '\0').update(bytesOf(u), 'latin1').update('\0');
hash.update(REMOTE.join('\n'));
const VERSION = hash.digest('hex').slice(0, 12);
// A worker only serves its own HTML and executable/style assets together. As
// with VERSION, CRLF or LF copies of the same text must be interchangeable.
const textAsset=u=>PAGES.includes(u)||TOOLS.includes(u)||/\.(?:html?|css|m?js|json|webmanifest|svg)$/i.test(u.split('?')[0]);
const RELEASE_HASHES = Object.fromEntries([...PAGES, ...TOOLS, ...FILES].map(u=>{
  const bytes=readFileSync(fileOf(u)),h=createHash('sha256');
  if(textAsset(u))h.update(bytes.toString('latin1').replace(/\r/g,''),'latin1');else h.update(bytes);
  return [u,h.digest('hex')];
}));

const block = '// BEGIN GENERATED by scripts/build-offline.mjs — do not edit by hand\n' +
  'const VERSION = ' + JSON.stringify(VERSION) + ';\n' +
  'const PAGES = ' + JSON.stringify(PAGES) + ';\n' +
  'const TOOLS = ' + JSON.stringify(TOOLS) + ';\n' +
  'const FILES = ' + JSON.stringify(FILES) + ';\n' +
  'const REMOTE = ' + JSON.stringify(REMOTE) + ';\n' +
  'const RELEASE_HASHES = ' + JSON.stringify(RELEASE_HASHES) + ';\n' +
  '// END GENERATED';
const swPath = join(ROOT, 'sw.js');
const sw = readFileSync(swPath, 'utf8');
const next = sw.replace(/\/\/ BEGIN GENERATED[\s\S]*?\/\/ END GENERATED/, block);
if (process.argv.includes('--check')) {
  if (next !== sw) { console.error('sw.js is out of date: run node scripts/build-offline.mjs'); process.exit(1); }
} else {
  writeFileSync(swPath, next);
  const bytes = [...PAGES, ...TOOLS, ...FILES].reduce((s, u) => s + statSync(fileOf(u)).size, 0);
  console.log(`version ${VERSION}: ${PAGES.length} pages, ${TOOLS.length} tools, ${FILES.length} files, ${REMOTE.length} remote, ${(bytes / 1048576).toFixed(1)} MB`);
  if (missing.size) console.log('not found (skipped):', [...missing].join(', '));
}
