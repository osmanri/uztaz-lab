import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

test('sw.js lists the current files: run node scripts/build-offline.mjs after changing the site', () => {
  execFileSync(process.execPath, ['scripts/build-offline.mjs', '--check'], { cwd: root, stdio: 'pipe' });
});

test('every page and file kept for work without internet exists, and the main pages are in the list', () => {
  const sw = readFileSync(root + 'sw.js', 'utf8');
  const list = (name) => JSON.parse(new RegExp('const ' + name + ' = (.*);').exec(sw)[1]);
  const pages = list('PAGES'), tools = list('TOOLS'), files = list('FILES');
  for (const p of ['/', '/my/', '/lesson/', '/for-teachers/app/', '/offline.html']) assert.ok(pages.includes(p), p);
  assert.equal(tools.length, 47);
  const typography = files.find(u => u.startsWith('/assets/css/typography.css?'));
  assert.ok(typography);
  assert.ok(files.includes('/assets/fonts/golos-text.woff2'));
  assert.equal(readFileSync(root + 'assets/fonts/golos-text.woff2').toString('ascii', 0, 4), 'wOF2');
  for (const u of [...pages, ...tools, ...files]) {
    const path = root + decodeURIComponent(u.split('?')[0]).replace(/\/$/, '/index.html').slice(1);
    assert.ok(existsSync(path), u);
    if (path.endsWith('.html')) {
      assert.ok(readFileSync(path, 'utf8').includes('href="' + typography + '"'), u);
    }
  }
  assert.ok(!files.some((u) => u.startsWith('/api/')), 'the AI and forms always go to the network');
});

test('the app manifest names the site and points at icons that exist', () => {
  const m = JSON.parse(readFileSync(root + 'manifest.webmanifest', 'utf8'));
  assert.equal(m.display, 'standalone');
  assert.equal(m.scope, '/');
  for (const i of m.icons) assert.ok(existsSync(root + i.src.slice(1)), i.src);
  assert.ok(m.icons.some((i) => i.purpose === 'maskable'));
});
