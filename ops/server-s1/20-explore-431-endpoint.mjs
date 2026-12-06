#!/usr/bin/env node
// 3단계: 정식 Explore Worker(soridraw-explore-api)에 공개 상태 실시간 반영(431/432/433)을 연결한다.
// 원칙: 라이브 활성 버전의 모듈 바이트 + bindings(inherit)를 그대로 쓰고, 승인된 차이분만 더한다.
//   - 차이분 A(항상): plain_text SORIDRAW_PUBLICATION_RELEASE431_ENDPOINT = Production 함수 URL
//   - 차이분 B(라이브에 secret이 없을 때만): secret_text SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET
//   - 차이분 C(라이브 core에 패치 101 마커가 없을 때만, --apply-101): preview 고정 SHA의 패치 101을 라이브 core에 적용
// main의 canonical 파일은 배포하지 않는다.
//
// 동작(각각 독립 실행 가능):
//   plan      (기본, 읽기 전용) 라이브 확인 + 계획 출력
//   stage     새 버전 업로드(deploy=false, 트래픽 0)           S1_APPROVAL=STAGE_EXPLORE_431_PRODUCTION
//   probe     base 100% + 후보 0% 배포 후 버전 고정 GET 비교     S1_APPROVAL=PROBE_EXPLORE_431_PRODUCTION  S1_CANDIDATE_VERSION=<id>
//   activate  후보 100%                                        S1_APPROVAL=ACTIVATE_EXPLORE_431_PRODUCTION S1_CANDIDATE_VERSION=<id>
//   rollback  base 100% 복귀                                   S1_APPROVAL=ROLLBACK_EXPLORE_431_PRODUCTION S1_ROLLBACK_VERSION=<id>
//   verify    (읽기 전용) 활성 버전 bindings·마커·공개 GET 확인
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {
  WORKERS_DEV, activeVersionId, binding, cf, deployment, moduleBytes, moduleInventory, outDir, plainValue,
  redactBindings, requireApproval, same, save, sha256, single, snapshot, sortTraffic,
} from './lib/cf.mjs';
import {scanMarkers} from './lib/markers.mjs';

const WORKER = 'soridraw-explore-api';
const PROJECT = 'soridraw-app-866a5';
const FUNCTION_URL = `https://asia-northeast3-${PROJECT}.cloudfunctions.net/publicationRelease431Production`;
const CANDIDATE_URL = `https://asia-northeast3-${PROJECT}.cloudfunctions.net/publicationRelease431Candidate`;
const ENDPOINT_VAR = 'SORIDRAW_PUBLICATION_RELEASE431_ENDPOINT';
const SECRET_VAR = 'SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET';
const PREVIEW_SOURCE_SHA = '4032e48fa7f1bdb2669f946c410cc8d440af5841';
const PATCH_101 = 'cloudflare/explore-worker/patches/101-publication-live-convergence.mjs';
const MARKER_101 = 'SORIDRAW_PUBLICATION_LIVE_CONVERGENCE_432_20261019';
const action = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'plan';
const apply101 = process.argv.includes('--apply-101');
const dir = outDir(`explore-431-${action}`);

const SMOKE_PATHS = [
  ['/v1/curated?collection=soridraw&limit=20', 'GET'],
  ['/v1/publication-cards?trackIds=s1-smoke', 'GET'],
  ['/v1/publication-live-card?trackId=s1-smoke&updatedAt=1', 'GET'],
  ['/v1/me/notifications/inbox', 'GET'],
  ['/v1/curated', 'OPTIONS'],
];

async function smoke(pin) {
  const out = {};
  for (const [path, method] of SMOKE_PATHS) {
    const headers = {Origin: 'https://soridraw.com', Accept: 'application/json'};
    if (method === 'OPTIONS') Object.assign(headers, {'Access-Control-Request-Method': 'GET'});
    if (pin) headers['Cloudflare-Workers-Version-Overrides'] = `${WORKER}="${pin}"`;
    const res = await fetch(`https://${WORKER}.${WORKERS_DEV}${path}`, {method, headers, redirect: 'manual', signal: AbortSignal.timeout(15_000)});
    out[`${method} ${path}`] = res.status;
    await res.arrayBuffer().catch(() => null);
  }
  return out;
}

async function functionProbe() {
  // GET → 405(함수 존재), 서명 0 POST → 403 BAD_SIGNATURE(서명 검사가 RTDB 접근 전에 실패하므로 데이터 변경 없음).
  const get = await fetch(FUNCTION_URL, {method: 'GET', signal: AbortSignal.timeout(15_000)});
  const post = await fetch(FUNCTION_URL, {
    method: 'POST', body: '{}', signal: AbortSignal.timeout(15_000),
    headers: {'Content-Type': 'application/json', 'X-Soridraw-431-Publication-Signature': '0'.repeat(64)},
  });
  const body = await post.json().catch(() => null);
  return {get: get.status, post: post.status, code: body?.error?.code || null,
    ok: get.status === 405 && post.status === 403 && body?.error?.code === '431_PUBLICATION_RELEASE_BAD_SIGNATURE'};
}

function coreModule(snap) {
  const name = String(snap.mainModule || '').replace(/^\.\//, '');
  const core = snap.modules.find((m) => m.name === name) || snap.modules.find((m) => moduleBytes(m).toString('utf8').includes('requireExploreAuth'));
  assert(core, 'Explore core 모듈을 찾지 못함');
  return core;
}

function patch101(coreSource) {
  const work = mkdtempSync(join(tmpdir(), 'soridraw-s1-101-'));
  const patchPath = join(work, 'patch-101.mjs');
  writeFileSync(patchPath, execFileSync('git', ['show', `${PREVIEW_SOURCE_SHA}:${PATCH_101}`], {encoding: 'utf8'}));
  writeFileSync(join(work, 'worker.js'), coreSource, 'utf8');
  execFileSync(process.execPath, [patchPath], {env: {...process.env, SORIDRAW_REMOTE_WORKER_DIR: work}, stdio: 'inherit'});
  const out = readFileSync(join(work, 'worker.js'), 'utf8');
  assert(out.includes(MARKER_101), '패치 101 적용 후 마커 없음');
  return out;
}

async function plan() {
  const versionId = await activeVersionId(WORKER);
  const snap = await snapshot(WORKER, versionId);
  const markers = scanMarkers(snap.modules);
  const env = plainValue(snap.bindings, 'SORIDRAW_ENVIRONMENT');
  const endpoint = plainValue(snap.bindings, ENDPOINT_VAR);
  const secret = binding(snap.bindings, SECRET_VAR);
  const result = {
    worker: WORKER, baseVersion: versionId, environment: env,
    has101: markers.p101_publication_live_convergence, endpointNow: endpoint ?? null,
    secretPresent: secret?.type === 'secret_text',
    needs: {
      endpoint: endpoint !== FUNCTION_URL,
      secret: secret?.type !== 'secret_text',
      patch101: !markers.p101_publication_live_convergence,
    },
    markers,
  };
  assert.equal(env, 'production', `SORIDRAW_ENVIRONMENT=${env} — 정식 Worker가 아님`);
  assert.notEqual(endpoint, CANDIDATE_URL, '정식 Worker가 Candidate 함수를 가리키고 있음 — 중단하고 원인 확인');
  save(dir, 'plan.json', {...result, bindings: redactBindings(snap.bindings), modules: moduleInventory(snap.modules)});
  console.log(JSON.stringify(result, null, 1));
  if (result.needs.patch101 && !apply101) console.log('S1_431_PATCH101_REQUIRED=HOLD (stage 시 --apply-101 필요. 패치 101 선행 조건이 라이브에 없으면 자동 중단됨)');
  if (result.needs.secret) console.log(`S1_431_SECRET_REQUIRED (stage 시 S1_HMAC_SECRET 에 Firebase Secret Manager ${SECRET_VAR} 최신 값을 넣어야 함)`);
  return {snap, result};
}

async function stage() {
  requireApproval('STAGE_EXPLORE_431_PRODUCTION');
  const fn = await functionProbe();
  assert(fn.ok, `Production 함수가 준비되지 않음(먼저 30-functions 단계): ${JSON.stringify(fn)}`);
  const {snap, result} = await plan();
  assert(result.needs.endpoint || result.needs.patch101, '이미 반영됨 — 업로드 불필요');
  if (result.needs.patch101) assert(apply101, '라이브 core에 패치 101이 없음: --apply-101 을 명시해야 함');

  const core = coreModule(snap);
  const coreSource = moduleBytes(core).toString('utf8');
  const nextCore = result.needs.patch101 ? patch101(coreSource) : coreSource;
  const modules = snap.modules.map((m) => (m.name === core.name ? {...m, content_base64: Buffer.from(nextCore).toString('base64')} : m));

  const added = [{name: ENDPOINT_VAR, type: 'plain_text', text: FUNCTION_URL}];
  if (result.needs.secret) {
    const value = String(process.env.S1_HMAC_SECRET || '');
    assert(value.length >= 32, `S1_HMAC_SECRET(${SECRET_VAR}, 32자 이상)가 필요합니다`);
    added.push({name: SECRET_VAR, type: 'secret_text', text: value});
  }
  const replaced = new Set(added.map((x) => x.name));
  const bindings = snap.bindings.filter((b) => !replaced.has(b.name))
    .map((b) => ({name: b.name, type: 'inherit', version_id: snap.versionId})).concat(added);

  const before = await deployment(WORKER);
  const staged = await cf(`/workers/${WORKER}/versions?deploy=false`, {
    main_module: String(snap.mainModule || core.name).replace(/^\.\//, ''),
    compatibility_date: snap.runtime.compatibility_date,
    compatibility_flags: snap.runtime.compatibility_flags ?? [],
    annotations: {'workers/message': `S1 431 production endpoint${result.needs.patch101 ? ' + patch101' : ''}`},
    bindings, modules,
  });
  assert(typeof staged.id === 'string' && staged.id !== snap.versionId, '업로드 결과 버전 ID 이상');
  const cand = await snapshot(WORKER, staged.id);
  assert.deepEqual(moduleInventory(cand.modules), moduleInventory(modules), '업로드 모듈 불일치');
  const expect = redactBindings(snap.bindings.filter((b) => !replaced.has(b.name)).concat(added.map((x) => ({...x, text: x.type === 'secret_text' ? undefined : x.text}))));
  assert.deepEqual(redactBindings(cand.bindings), expect, '업로드 bindings가 라이브+승인 차이분과 다름');
  assert.deepEqual(sortTraffic((await deployment(WORKER)).versions), sortTraffic(before.versions), '업로드 중 트래픽이 바뀜');
  const state = {baseVersion: snap.versionId, candidateVersion: staged.id, coreSha256Before: sha256(coreSource), coreSha256After: sha256(nextCore), added: added.map((x) => x.name)};
  save(dir, 'stage.json', state);
  console.log(`S1_431_STAGED=${JSON.stringify(state)}`);
  console.log(`다음: S1_APPROVAL=PROBE_EXPLORE_431_PRODUCTION S1_CANDIDATE_VERSION=${staged.id} node ops/server-s1/20-explore-431-endpoint.mjs probe`);
}

async function setTraffic(versions, message) {
  return cf(`/scripts/${WORKER}/deployments`, {strategy: 'percentage', versions, annotations: {'workers/message': message}});
}

async function probe() {
  requireApproval('PROBE_EXPLORE_431_PRODUCTION');
  const candidate = String(process.env.S1_CANDIDATE_VERSION || '');
  assert.match(candidate, /^[0-9a-f-]{36}$/);
  const base = await activeVersionId(WORKER);
  assert.notEqual(base, candidate);
  await setTraffic([{version_id: base, percentage: 100}, {version_id: candidate, percentage: 0}], 'S1 431 probe 0%');
  const baseline = await smoke(null);
  const pinned = await smoke(candidate);
  save(dir, 'probe.json', {base, candidate, baseline, pinned});
  console.log(JSON.stringify({baseline, pinned}, null, 1));
  assert(same(baseline, pinned), '버전 고정 GET 응답 코드가 base와 다름 — rollback 실행');
  console.log(`S1_431_PROBE=PASS base=${base}`);
}

async function activate() {
  requireApproval('ACTIVATE_EXPLORE_431_PRODUCTION');
  const candidate = String(process.env.S1_CANDIDATE_VERSION || '');
  assert.match(candidate, /^[0-9a-f-]{36}$/);
  const live = sortTraffic((await deployment(WORKER)).versions);
  const base = live.find((x) => x.version_id !== candidate)?.version_id;
  assert(live.some((x) => x.version_id === candidate) && base, `probe 상태가 아님: ${JSON.stringify(live)}`);
  await setTraffic(single(candidate), 'S1 431 activate 100%');
  assert.equal(await activeVersionId(WORKER), candidate);
  const after = await smoke(null);
  save(dir, 'activate.json', {base, candidate, after});
  console.log(JSON.stringify(after, null, 1));
  console.log(`S1_431_ACTIVE=${candidate} ROLLBACK_VERSION=${base}`);
}

async function rollback() {
  requireApproval('ROLLBACK_EXPLORE_431_PRODUCTION');
  const base = String(process.env.S1_ROLLBACK_VERSION || '');
  assert.match(base, /^[0-9a-f-]{36}$/);
  await setTraffic(single(base), 'S1 431 rollback');
  assert.equal(await activeVersionId(WORKER), base);
  console.log(`S1_431_ROLLBACK=PASS active=${base}`);
  console.log(JSON.stringify(await smoke(null), null, 1));
}

async function verify() {
  const versionId = await activeVersionId(WORKER);
  const snap = await snapshot(WORKER, versionId);
  const markers = scanMarkers(snap.modules);
  const ok = plainValue(snap.bindings, ENDPOINT_VAR) === FUNCTION_URL &&
    binding(snap.bindings, SECRET_VAR)?.type === 'secret_text' && markers.p101_publication_live_convergence;
  const fn = await functionProbe();
  const result = {versionId, endpoint: plainValue(snap.bindings, ENDPOINT_VAR) ?? null, markers, fn, smoke: await smoke(null)};
  save(dir, 'verify.json', result);
  console.log(JSON.stringify(result, null, 1));
  console.log(ok && fn.ok ? 'S1_431_WORKER_WIRING=PASS (실사용 검증은 README 3-5 참조)' : 'S1_431_WORKER_WIRING=NOT_READY');
}

const actions = {plan, stage, probe, activate, rollback, verify};
assert(actions[action], `알 수 없는 동작: ${action}`);
await actions[action]();
console.log(`[S1 431] 기록: ${dir}`);
