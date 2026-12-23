// media-worker-title-revision-exact-patch.mjs 로컬 시험. 네트워크·운영 접근 없음(fetch 모킹).
// 실행: node .deploy/test-media-worker-title-revision-exact-patch.mjs
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  CATALOG_URL, HEALTH_URL, patchCatalogFields, postcheck, prepare, sha256, verifyBuild, verifyVersion,
} from './media-worker-title-revision-exact-patch.mjs';

let passed = 0;
const test = async (name, fn) => { await fn(); passed += 1; console.log(`PASS ${name}`); };
const throwsMsg = (fn, rx) => assert.throws(fn, (e) => rx.test(String(e.message)));

// ---- 순수 패치 -------------------------------------------------------------
const bundleDouble = `var a = 1;\nvar MUSIC_NOTE_CATALOG_FIELDS = [\n  "uid",\n  "title",\n  "searchTokens",\n  "isLocked"\n];\nvar LIBRARY_CATALOG_FIELDS = ["searchTokens"];\n`;
const bundleSingle = `const MUSIC_NOTE_CATALOG_FIELDS = [\n  'uid', 'searchTokens',\n  'isLocked',\n];\nconst z = ['searchTokens'];\n`;

await test('큰따옴표 번들: searchTokens 뒤 1개 삽입, 삽입 외 바이트 동일', () => {
  const { patched, insertion } = patchCatalogFields(bundleDouble);
  assert.equal(insertion, ', "titleRevision"');
  assert.equal(patched, bundleDouble.replace('"searchTokens",\n  "isLocked"', '"searchTokens", "titleRevision",\n  "isLocked"'));
  assert.equal(patched.length - bundleDouble.length, insertion.length);
  assert.equal((patched.match(/titleRevision/g) || []).length, 1);
  assert(patched.includes('var LIBRARY_CATALOG_FIELDS = ["searchTokens"];'), 'Library 허용목록은 불변');
});
await test('작은따옴표 번들(main 소스 형식)', () => {
  const { patched } = patchCatalogFields(bundleSingle);
  assert(patched.includes(`'searchTokens', 'titleRevision',`));
  assert(patched.includes(`const z = ['searchTokens'];`));
});
await test('searchTokens가 마지막 항목(후행 쉼표 없음)', () => {
  const { patched } = patchCatalogFields(`const MUSIC_NOTE_CATALOG_FIELDS = ["uid", "searchTokens"];`);
  assert.equal(patched, `const MUSIC_NOTE_CATALOG_FIELDS = ["uid", "searchTokens", "titleRevision"];`);
});
await test('이미 titleRevision 있으면 실패', () => {
  throwsMsg(() => patchCatalogFields(`const MUSIC_NOTE_CATALOG_FIELDS = ["searchTokens", "titleRevision"];`), /이미 있음/);
});
await test('허용목록이 0개/2개면 실패', () => {
  throwsMsg(() => patchCatalogFields('const X = ["searchTokens"];'), /고유하지 않음\(0개\)/);
  throwsMsg(() => patchCatalogFields(`${bundleSingle}\n${bundleSingle}`), /고유하지 않음\(2개\)/);
});
await test('anchor 없음/중복이면 실패', () => {
  throwsMsg(() => patchCatalogFields('const MUSIC_NOTE_CATALOG_FIELDS = ["uid"];'), /searchTokens 항목이 고유하지 않음\(0개\)/);
  throwsMsg(() => patchCatalogFields(`const MUSIC_NOTE_CATALOG_FIELDS = ["searchTokens", 'searchTokens'];`), /\(2개\)/);
});
await test('PR #2208 소스와 일치: 패치(main 소스) == #2208 허용목록(주석 줄 제외)', async () => {
  const main = readFileSync(new URL('../cloudflare/media-worker/src/index.js', import.meta.url), 'utf8');
  if (/'titleRevision'/.test(main.split('const LIBRARY_CATALOG_FIELDS')[0].split('const MUSIC_NOTE_CATALOG_FIELDS')[1] || '')) {
    console.log('  (main에 이미 titleRevision 반영됨 — 이 항목은 건너뜀)');
    return;
  }
  const { patched } = patchCatalogFields(main);
  const list = (s) => [...s.split('const MUSIC_NOTE_CATALOG_FIELDS = [')[1].split('];')[0].matchAll(/'([A-Za-z_]+)'/g)].map((m) => m[1]);
  const before = list(main);
  const after = list(patched);
  assert.equal(after.length, before.length + 1);
  assert.equal(after[after.indexOf('searchTokens') + 1], 'titleRevision', '#2208과 같은 위치(searchTokens 직후)');
  assert.deepEqual(after.filter((x) => x !== 'titleRevision'), before);
});

// ---- 모킹된 Cloudflare/health 로 prepare·postcheck ------------------------------
const OLD = '230aa3c1-d0c2-4b84-a8e8-f50f476098e2';
const NEW = '11111111-2222-3333-4444-555555555555';
const liveSource = Buffer.from(bundleDouble, 'utf8');
const patchedSource = Buffer.from(patchCatalogFields(bundleDouble).patched, 'utf8');
const wrangler = {
  compatibility_date: '2026-09-01',
  env: { production: {
    vars: { FIREBASE_PROJECT_ID: 'p', SORIDRAW_SHARED_CATALOG_V1: '1' },
    r2_buckets: [{ binding: 'MEDIA', bucket_name: 'soridraw-media' }, { binding: 'CATALOG', bucket_name: 'soridraw-user-catalog' }],
  } },
};
const bindings = [
  { name: 'FIREBASE_PROJECT_ID', type: 'plain_text', text: 'p' },
  { name: 'SORIDRAW_SHARED_CATALOG_V1', type: 'plain_text', text: '1' },
  { name: 'MEDIA', type: 'r2_bucket', bucket_name: 'soridraw-media' },
  { name: 'CATALOG', type: 'r2_bucket', bucket_name: 'soridraw-user-catalog' },
  { name: 'MEDIA_SIGNING_SECRET', type: 'secret_text' },
];
const healthOk = { ok: true, catalogSchemaVersion: 4, catalogAuthorityMode: 'shared-catalog', catalogWriterFence518: { sourceInstalled: true, canonicalEnabled: false } };
const env = { CLOUDFLARE_API_TOKEN: 'test-token-not-real', CLOUDFLARE_ACCOUNT_ID: 'e1a30fc9ef497fda1d34f4ab3dc1da45' };

function mockFetch(state) {
  const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body, arrayBuffer: async () => new ArrayBuffer(0) });
  globalThis.fetch = async (url, options = {}) => {
    const u = String(url);
    state.calls.push({ url: u.replace(/\?.*$/, ''), method: options.method || 'GET' });
    assert(!options.method || options.method === 'GET', '쓰기 요청 금지');
    if (u.startsWith(HEALTH_URL)) return json(state.health);
    if (u === CATALOG_URL) return json({}, state.catalogStatus);
    if (u.endsWith('/deployments')) return json({ success: true, result: { deployments: [{ versions: [{ version_id: state.active, percentage: 100 }] }] } });
    if (u.endsWith('/settings')) return json({ success: true, result: { bindings: state.bindings } });
    let m = u.match(/\/workers\/workers\/soridraw-media\/versions\/([0-9a-f-]{36})\?include=modules$/);
    if (m) return json({ success: true, result: { id: m[1], modules: [{ content_base64: state.modules[m[1]].toString('base64') }] } });
    m = u.match(/\/workers\/scripts\/soridraw-media\/versions\/([0-9a-f-]{36})$/);
    if (m) return json({ success: true, result: { resources: { script_runtime: state.runtime } } });
    throw new Error(`unexpected fetch ${u}`);
  };
}
const fresh = () => {
  const toolingDir = mkdtempSync(join(tmpdir(), 'tr-tooling-'));
  const stateDir = mkdtempSync(join(tmpdir(), 'tr-state-'));
  mkdirSync(join(toolingDir, 'cloudflare/media-worker/src'), { recursive: true });
  writeFileSync(join(toolingDir, 'cloudflare/media-worker/wrangler.jsonc'), JSON.stringify(wrangler));
  const state = {
    calls: [], active: OLD, health: healthOk, catalogStatus: 401, bindings,
    runtime: { compatibility_date: '2026-09-01', compatibility_flags: [] },
    modules: { [OLD]: liveSource, [NEW]: patchedSource },
  };
  mockFetch(state);
  return { toolingDir, stateDir, state };
};
const base = { MODE: 'dry-run', ...env };

await test('dry-run prepare: 핀 없이도 OLD·SHA 기록, expected/src 작성, GET만 사용', async () => {
  const { toolingDir, stateDir, state } = fresh();
  await prepare({ toolingDir, stateDir, env: base });
  assert.equal(sha256(readFileSync(join(stateDir, 'expected.js'))), sha256(patchedSource));
  assert.equal(sha256(readFileSync(join(toolingDir, 'cloudflare/media-worker/src/index.js'))), sha256(patchedSource));
  assert(state.calls.every((c) => c.method === 'GET'));
  await postcheck({ stateDir, expectVersion: OLD, expectModule: 'old', label: 'BASELINE', env });
});
await test('apply: 핀 3개 모두 필요', async () => {
  const { toolingDir, stateDir } = fresh();
  await assert.rejects(prepare({ toolingDir, stateDir, env: { ...base, MODE: 'apply', OLD_VERSION_ID: OLD } }), /고정이 모두 필요/);
});
await test('apply: 정확한 핀이면 통과, 어긋나면 중단(OLD/모듈 SHA/패치 SHA)', async () => {
  const pins = { OLD_VERSION_ID: OLD, OLD_MODULE_SHA256: sha256(liveSource), EXPECTED_PATCHED_SHA256: sha256(patchedSource) };
  let f = fresh();
  await prepare({ toolingDir: f.toolingDir, stateDir: f.stateDir, env: { ...base, MODE: 'apply', ...pins } });
  f = fresh();
  await assert.rejects(prepare({ toolingDir: f.toolingDir, stateDir: f.stateDir, env: { ...base, MODE: 'apply', ...pins, OLD_VERSION_ID: NEW } }), /활성 버전이 고정값과 다름/);
  f = fresh();
  await assert.rejects(prepare({ toolingDir: f.toolingDir, stateDir: f.stateDir, env: { ...base, MODE: 'apply', ...pins, OLD_MODULE_SHA256: 'a'.repeat(64) } }), /모듈 SHA-256이 고정값과 다름/);
  f = fresh();
  await assert.rejects(prepare({ toolingDir: f.toolingDir, stateDir: f.stateDir, env: { ...base, MODE: 'apply', ...pins, EXPECTED_PATCHED_SHA256: 'b'.repeat(64) } }), /패치 결과 SHA-256이 고정값과 다름/);
});
await test('활성 모듈이 이미 패치됨/바인딩 불일치/health 이상/runtime 불일치면 prepare 실패', async () => {
  let f = fresh(); f.state.modules[OLD] = patchedSource;
  await assert.rejects(prepare({ toolingDir: f.toolingDir, stateDir: f.stateDir, env: base }), /이미 있음/);
  f = fresh(); f.state.bindings = bindings.filter((b) => b.name !== 'MEDIA_SIGNING_SECRET');
  await assert.rejects(prepare({ toolingDir: f.toolingDir, stateDir: f.stateDir, env: base }), /MEDIA_SIGNING_SECRET/);
  f = fresh(); f.state.health = { ...healthOk, catalogWriterFence518: { sourceInstalled: true, canonicalEnabled: true } };
  await assert.rejects(prepare({ toolingDir: f.toolingDir, stateDir: f.stateDir, env: base }), /health 기대값 불일치/);
  f = fresh(); f.state.runtime = { compatibility_date: '2026-01-01', compatibility_flags: [] };
  await assert.rejects(prepare({ toolingDir: f.toolingDir, stateDir: f.stateDir, env: base }), /compatibility_date/);
});
await test('postcheck(POST): 신규 버전·패치 모듈 통과, 모듈 불일치/바인딩 변경/health 변화/Catalog≠401이면 실패', async () => {
  let f = fresh();
  await prepare({ toolingDir: f.toolingDir, stateDir: f.stateDir, env: base });
  f.state.active = NEW;
  await verifyVersion({ stateDir: f.stateDir, versionId: NEW, env });
  await postcheck({ stateDir: f.stateDir, expectVersion: NEW, expectModule: 'new', label: 'POST', env });
  f.state.modules[NEW] = Buffer.concat([patchedSource, Buffer.from(' ')]);
  await assert.rejects(postcheck({ stateDir: f.stateDir, expectVersion: NEW, expectModule: 'new', label: 'POST', env }), /SHA-256이 기대와 다름/);
  await assert.rejects(verifyVersion({ stateDir: f.stateDir, versionId: NEW, env }), /승인된 패치와 다름/);
  f.state.modules[NEW] = patchedSource;
  f.state.bindings = [...bindings, { name: 'X', type: 'plain_text', text: '1' }];
  await assert.rejects(postcheck({ stateDir: f.stateDir, expectVersion: NEW, expectModule: 'new', label: 'POST', env }), /바인딩이 배포 전과 다름/);
  f.state.bindings = bindings; f.state.health = { ...healthOk, catalogSchemaVersion: 5 };
  await assert.rejects(postcheck({ stateDir: f.stateDir, expectVersion: NEW, expectModule: 'new', label: 'POST', env }), /health 기대값 불일치/);
  f.state.health = healthOk; f.state.catalogStatus = 200;
  await assert.rejects(postcheck({ stateDir: f.stateDir, expectVersion: NEW, expectModule: 'new', label: 'POST', env }), /401이 아님/);
  f.state.catalogStatus = 401; f.state.active = OLD;
  await assert.rejects(postcheck({ stateDir: f.stateDir, expectVersion: NEW, expectModule: 'new', label: 'POST', env }), /활성 버전이 기대와 다름/);
});
await test('verify-build: 산출물 바이트 비교', async () => {
  const { toolingDir, stateDir } = fresh();
  await prepare({ toolingDir, stateDir, env: base });
  const out = join(toolingDir, 'cloudflare/media-worker/.release-system/production/bundle');
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'index.js'), patchedSource);
  verifyBuild({ toolingDir, stateDir });
  writeFileSync(join(out, 'index.js'), liveSource);
  assert.throws(() => verifyBuild({ toolingDir, stateDir }), /승인된 패치와 다름/);
});

console.log(`ALL_PASS ${passed} tests`);
