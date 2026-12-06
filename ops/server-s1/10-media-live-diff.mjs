#!/usr/bin/env node
// 1단계(읽기 전용): 정식 media Worker(soridraw-media) 라이브 번들과 main 소스 번들을 비교한다.
// - main 번들: wrangler dry-run(로컬, Cloudflare 인증 불필요)
// - 라이브 번들: Cloudflare 활성 버전의 모듈 원문(GET)
// 판정: 라이브에만 있는 함수/문자열/설정이 0개면 PASS(exit 0), 하나라도 있으면 HOLD(exit 3).
// HOLD면 main 배포 금지. 라이브 전용 코드를 main 소스로 먼저 옮기는(보존) PR이 필요하다.
//
// 사용:
//   npm --prefix cloudflare/media-worker install --no-audit --no-fund --no-package-lock
//   CLOUDFLARE_API_TOKEN=<읽기> node ops/server-s1/10-media-live-diff.mjs
//   (오프라인) node ops/server-s1/10-media-live-diff.mjs --live-file <라이브 번들.js> [--main-file <main 번들.js>]
//   (자체 시험) node ops/server-s1/10-media-live-diff.mjs --self-test
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {activeVersionId, moduleBytes, outDir, redactBindings, save, sha256, snapshot} from './lib/cf.mjs';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const WORKER_DIR = join(ROOT, 'cloudflare', 'media-worker');
const WORKER = 'soridraw-media';
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : '';
};

// 번들 지문: 선언된 함수/클래스 이름 + 의미 있는 문자열(경로·오류 코드·헤더·키 접두사).
export function fingerprint(source) {
  const names = new Set();
  for (const m of source.matchAll(/(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(|class\s+([A-Za-z_$][\w$]*)/g)) {
    names.add(m[1] || m[2]);
  }
  const strings = new Set();
  for (const m of source.matchAll(/(['"`])((?:\\.|(?!\1)[^\\\n])*)\1/g)) {
    const s = m[2];
    if (s.length < 4 || s.length > 160 || s.includes('${')) continue;
    if (/^\/[A-Za-z0-9_\-/.:]+$/.test(s) || /^[A-Z][A-Z0-9_]{5,}$/.test(s) ||
        /^x-soridraw-/i.test(s) || /^[a-z0-9-]+\/[A-Za-z0-9_\-/.]+\/$/.test(s) || /^SORIDRAW_/.test(s)) strings.add(s);
  }
  return {names, strings};
}

// esbuild가 이름 충돌 시 붙이는 숫자 접미사(fetch2 등)는 같은 이름으로 본다.
const stripSuffix = (n) => n.replace(/\d+$/, '');
export function liveOnly(liveSource, mainSource) {
  const live = fingerprint(liveSource);
  const main = fingerprint(mainSource);
  const mainNames = new Set([...main.names, ...[...main.names].map(stripSuffix)]);
  const names = [...live.names].filter((n) => !mainNames.has(n) && !mainNames.has(stripSuffix(n))).sort();
  const strings = [...live.strings].filter((s) => !main.strings.has(s)).sort();
  const mainOnlyNames = [...main.names].filter((n) => !live.names.has(n) && ![...live.names].some((x) => stripSuffix(x) === stripSuffix(n))).sort();
  const mainOnlyStrings = [...main.strings].filter((s) => !live.strings.has(s)).sort();
  return {names, strings, mainOnlyNames, mainOnlyStrings};
}

// 라이브 전용 함수의 본문을 추출해 보존 PR 작성에 쓰도록 저장한다.
export function extractFunction(source, name) {
  const start = source.search(new RegExp(`(?:async\\s+)?function\\s*\\*?\\s*${name.replace(/\$/g, '\\$')}\\s*\\(`));
  if (start < 0) return '';
  const brace = source.indexOf('{', start);
  let depth = 0;
  for (let i = brace; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    if (source[i] === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  return '';
}

function buildMain() {
  const wrangler = join(WORKER_DIR, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
  assert(existsSync(wrangler), 'media Worker 도구가 없습니다: npm --prefix cloudflare/media-worker install --no-audit --no-fund --no-package-lock 를 먼저 실행하세요.');
  const dir = outDir('media-main-bundle');
  const result = spawnSync(process.execPath, [wrangler, 'deploy', '--dry-run', '--env', 'production', '--outdir', dir],
    {cwd: WORKER_DIR, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024});
  if (result.status !== 0) {
    process.stderr.write(result.stderr || '');
    throw new Error('main 번들 dry-run 실패');
  }
  const files = readdirSync(dir).filter((f) => /\.m?js$/.test(f));
  assert(files.length >= 1, 'dry-run 번들 산출물 없음');
  return files.map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');
}

function mainConfigBindings() {
  const config = JSON.parse(readFileSync(join(WORKER_DIR, 'wrangler.jsonc'), 'utf8')).env.production;
  return {
    vars: config.vars || {},
    r2: Object.fromEntries((config.r2_buckets || []).map((x) => [x.binding, x.bucket_name])),
  };
}

export function bindingDrift(liveBindings, config) {
  const drift = [];
  for (const b of liveBindings) {
    if (b.type === 'plain_text') {
      if (!(b.name in config.vars)) drift.push({name: b.name, kind: 'live-only-var', live: b.text, note: 'keep_vars=true 로 보존됨. 의도 확인 필요'});
      else if (String(config.vars[b.name]) !== String(b.text)) drift.push({name: b.name, kind: 'var-value-differs', live: b.text, main: config.vars[b.name]});
    } else if (b.type === 'r2_bucket') {
      if (config.r2[b.name] !== b.bucket_name) drift.push({name: b.name, kind: 'r2-differs', live: b.bucket_name, main: config.r2[b.name] || null});
    } else if (b.type !== 'secret_text') {
      drift.push({name: b.name, kind: `live-only-${b.type}`, note: 'wrangler.jsonc에 없음 → main 배포 시 사라질 수 있음'});
    }
  }
  const liveNames = new Set(liveBindings.map((b) => b.name));
  for (const name of Object.keys(config.vars)) if (!liveNames.has(name)) drift.push({name, kind: 'main-only-var', main: config.vars[name]});
  for (const name of Object.keys(config.r2)) if (!liveNames.has(name)) drift.push({name, kind: 'main-only-r2', main: config.r2[name]});
  return drift;
}

function selfTest() {
  const main = `async function handleCatalog(req){return '/v1/catalog/'} function fetch2(){return 'AUTH_TOKEN_MISSING'}`;
  const liveSame = `async function handleCatalog(r){return '/v1/catalog/'} function fetch(){return 'AUTH_TOKEN_MISSING'}`;
  const liveExtra = `${liveSame} async function inspectExact(){return '/v1/catalog/inspect-exact'} const x='LIVE_ONLY_CODE';`;
  const a = liveOnly(liveSame, main);
  assert.deepEqual([a.names, a.strings], [[], []]);
  const b = liveOnly(liveExtra, main);
  assert.deepEqual(b.names, ['inspectExact']);
  assert.deepEqual(b.strings, ['/v1/catalog/inspect-exact', 'LIVE_ONLY_CODE']);
  assert.match(extractFunction(liveExtra, 'inspectExact'), /inspect-exact/);
  const drift = bindingDrift([{name: 'MEDIA', type: 'r2_bucket', bucket_name: 'soridraw-media'}, {name: 'X', type: 'secret_text'},
    {name: 'NEW', type: 'kv_namespace'}], {vars: {A: '1'}, r2: {MEDIA: 'soridraw-media'}});
  assert.deepEqual(drift.map((d) => d.kind), ['live-only-kv_namespace', 'main-only-var']);
  console.log('S1_MEDIA_DIFF_SELF_TEST=PASS');
}

if (process.argv.includes('--self-test')) {
  selfTest();
  process.exit(0);
}

const dir = outDir('media-diff');
let liveSource;
let liveBindings = null;
let versionId = '(offline)';
if (arg('--live-file')) {
  liveSource = readFileSync(arg('--live-file'), 'utf8');
} else {
  versionId = await activeVersionId(WORKER);
  const snap = await snapshot(WORKER, versionId);
  liveSource = snap.modules.filter((m) => /\.(m?js|cjs)$/.test(m.name)).map((m) => moduleBytes(m).toString('utf8')).join('\n');
  liveBindings = redactBindings(snap.bindings);
  save(dir, 'live-bundle.js', liveSource);
  save(dir, 'live-bindings.json', liveBindings);
}
const mainSource = arg('--main-file') ? readFileSync(arg('--main-file'), 'utf8') : buildMain();
save(dir, 'main-bundle.js', mainSource);

const diff = liveOnly(liveSource, mainSource);
const drift = liveBindings ? bindingDrift(liveBindings, mainConfigBindings()) : [];
for (const name of diff.names) save(dir, `live-only-fn__${name}.js`, extractFunction(liveSource, name));
const blocking = diff.names.length + diff.strings.length + drift.filter((d) => !['main-only-var', 'main-only-r2', 'live-only-var'].includes(d.kind)).length;
const report = {
  worker: WORKER, liveVersion: versionId,
  liveSha256: sha256(liveSource), mainSha256: sha256(mainSource),
  liveOnlyFunctions: diff.names, liveOnlyStrings: diff.strings,
  mainOnlyFunctions: diff.mainOnlyNames, mainOnlyStrings: diff.mainOnlyStrings,
  bindingDrift: drift,
  verdict: blocking === 0 ? 'PASS' : 'HOLD',
};
save(dir, 'media-diff-report.json', report);
console.log(JSON.stringify({...report, mainOnlyFunctions: report.mainOnlyFunctions.length, mainOnlyStrings: report.mainOnlyStrings.length}, null, 1));
console.log(`[S1 media] 보고서: ${dir}`);
console.log(blocking === 0
  ? 'S1_MEDIA_LIVE_SUBSET_OF_MAIN=PASS (main 배포 시 라이브 코드 손실 없음 — main 전용 항목이 이번에 새로 반영됨)'
  : 'S1_MEDIA_LIVE_ONLY_CODE=HOLD (main 배포 금지. live-only-fn__*.js 를 cloudflare/media-worker/src 로 옮기는 보존 PR 후 재실행)');
process.exit(blocking === 0 ? 0 : 3);
