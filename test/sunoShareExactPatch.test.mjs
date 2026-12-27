// 정확 패치 스크립트의 안전 조건. 운영 번들 없이 anchor 만 가진 대역 원본을 쓴다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODULE_SHA256, insertions, patch, sha256 } from '../scripts/media-worker-suno-share-exact-patch.mjs';

const script = fileURLToPath(new URL('../scripts/media-worker-suno-share-exact-patch.mjs', import.meta.url));
const moduleSource = readFileSync(new URL('../cloudflare/media-worker/src/sunoShareResolve.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const fixture = [
  '// ../../src/index.js',
  'var index_default = {',
  '  async fetch(request, env) {',
  '    if (request.method === "POST" && url.pathname === "/v1/archive/resolve") {',
  '    }',
  '  }',
  '};',
  '',
].join('\n');

test('pinned module SHA matches the repository module', () => {
  assert.equal(sha256(Buffer.from(moduleSource)), MODULE_SHA256);
});

test('patch only inserts three blocks', () => {
  const out = patch(fixture, moduleSource);
  assert.equal(insertions(moduleSource).reduce((s, { text }) => s.replace(text, () => ''), out), fixture);
  assert.equal(out.length, fixture.length + insertions(moduleSource).reduce((n, { text }) => n + text.length, 0));
});

test('patch refuses a second run and a missing or duplicated anchor', () => {
  assert.throws(() => patch(patch(fixture, moduleSource), moduleSource));
  assert.throws(() => patch(fixture.replace('var index_default = {', 'var other = {'), moduleSource));
  assert.throws(() => patch(fixture + '// ../../src/index.js\n', moduleSource));
});

test('CLI stops without writing when the active module SHA differs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'suno-patch-'));
  try {
    writeFileSync(join(dir, 'active.js'), fixture);
    writeFileSync(join(dir, 'module.js'), moduleSource);
    const run = spawnSync(process.execPath, [script, join(dir, 'active.js'), join(dir, 'module.js'), join(dir, 'out.js')], { encoding: 'utf8' });
    assert.notEqual(run.status, 0);
    assert.match(run.stderr, /SHA-256/);
    assert.throws(() => readFileSync(join(dir, 'out.js')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
