// #1604 읽기 전용 확인의 모의 시험. Cloudflare·GitHub 는 대역이며 외부 호출 0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sha256 } from '../scripts/media-worker-suno-share-exact-patch.mjs';
import { OLD_VERSION, PINS as DEPLOY_PINS, UPLOAD_MESSAGE, loadManifest } from '../scripts/media-worker-suno-share-deploy.mjs';
import {
  CANDIDATE_SHA256, CANDIDATE_VERSION, OLD_SHA256, PATHS, check, getOnlyFetch, guard, safeText,
} from '../scripts/media-worker-suno-share-readonly-check.mjs';

const TOKEN = 'token-must-never-appear';
const ACCOUNT = 'a'.repeat(32);
const API = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}`;
const OLD_CODE = 'export default "old-module-source"';
const NEW_CODE = 'export default "candidate-module-source"';
const pins = { oldSha: sha256(OLD_CODE), candidateSha: sha256(NEW_CODE) };
const OTHER = '99999999-2222-4333-8444-555555555555';
const clone = (v) => JSON.parse(JSON.stringify(v));

function world() {
  const manifest = loadManifest();
  const modules = (id, code, message) => ({
    id, main_module: 'index.js', compatibility_date: '2026-09-01',
    bindings: clone(manifest.bindings), author_email: 'author-must-never-appear@example.com',
    annotations: { 'workers/message': message, 'workers/triggered_by': 'upload' },
    modules: [{ name: 'index.js', content_base64: Buffer.from(code).toString('base64') }],
  });
  return {
    results: [
      { deployments: [{ versions: [{ version_id: OLD_VERSION, percentage: 100 }] }] },
      { items: [{ id: CANDIDATE_VERSION, number: 8 }, { id: OLD_VERSION, number: 7 }] },
      modules(CANDIDATE_VERSION, NEW_CODE, UPLOAD_MESSAGE),
      modules(OLD_VERSION, OLD_CODE, 'previous'),
      { id: CANDIDATE_VERSION, resources: { bindings: clone(manifest.bindings), script_runtime: { compatibility_date: '2026-09-01' } } },
      {
        compatibility_date: '2026-09-01', compatibility_flags: [], bindings: clone(manifest.bindings),
        annotations: { 'workers/message': UPLOAD_MESSAGE, 'workers/triggered_by': 'upload' },
      },
    ],
    requests: [], logs: [],
  };
}

async function run(w, extra = {}) {
  const fetchImpl = async (url, init) => {
    w.requests.push({ url, method: init.method, body: init.body, redirect: init.redirect });
    return w.respond?.(w.requests.length - 1) ?? Response.json({ success: true, result: w.results[w.requests.length - 1] });
  };
  let error;
  try {
    await check({ env: { CLOUDFLARE_API_TOKEN: TOKEN, CLOUDFLARE_ACCOUNT_ID: ACCOUNT }, fetchImpl, log: (l) => w.logs.push(l), pins, ...extra });
  } catch (e) { error = e; }
  return { error, out: w.logs.join('\n') + (error ? `\n${error.message}` : '') };
}

const noLeak = (out) => {
  for (const value of [TOKEN, ACCOUNT, 'module-source', 'must-never-appear', 
    ...loadManifest().bindings.flatMap((b) => [b.text, b.bucket_name]).filter((v) => v && v.length > 4 && v !== 'soridraw-media')]) { // 마지막은 Worker 이름과 같은 bucket 이름
    assert(!out.includes(value), `로그에 노출: ${value}`);
  }
};

test('고정값: 승인된 ID·SHA·6개 경로', () => {
  assert.equal(OLD_VERSION, '8d75386b-83fa-4256-9335-347bcce99b2e');
  assert.equal(CANDIDATE_VERSION, '014c0c06-8bae-484b-8854-92047f5d1a13');
  assert.equal(OLD_SHA256, DEPLOY_PINS.activeSha);
  assert.equal(CANDIDATE_SHA256, DEPLOY_PINS.patchedSha);
  assert.deepEqual(PATHS, [
    '/workers/scripts/soridraw-media/deployments',
    '/workers/scripts/soridraw-media/versions',
    '/workers/workers/soridraw-media/versions/014c0c06-8bae-484b-8854-92047f5d1a13?include=modules',
    '/workers/workers/soridraw-media/versions/8d75386b-83fa-4256-9335-347bcce99b2e?include=modules',
    '/workers/scripts/soridraw-media/versions/014c0c06-8bae-484b-8854-92047f5d1a13',
    '/workers/scripts/soridraw-media/settings',
  ]);
});

test('정상: GET 6건 각 1회, 승인된 근거만 출력', async () => {
  const w = world();
  const { error, out } = await run(w);
  assert.equal(error, undefined);
  assert.deepEqual(w.requests, PATHS.map((p) => ({ url: API + p, method: 'GET', body: undefined, redirect: 'error' })));
  for (const line of ['OLD_SOLE_ACTIVE=PASS CANDIDATE_INACTIVE=PASS', 'CANDIDATE_LATEST=PASS', 'CANDIDATE_SHA=PASS', 'OLD_SHA=PASS',
    'CANDIDATE_BINDINGS=PASS CANDIDATE_RUNTIME=PASS', 'SETTINGS_BINDINGS_RUNTIME=PASS',
    'COLLECTION=COMPLETE calls=6', 'SETTINGS_ANNOTATIONS_MATCH=CANDIDATE SETTINGS_UNKNOWN_KEYS=NO', 'REUSE_ELIGIBLE=YES', 'READONLY_CHECK=PASS calls=6',
    'ANNOTATIONS settings keys=[workers/message,workers/triggered_by]',
    `ANNOTATIONS settings workers/message="${UPLOAD_MESSAGE}"`]) assert(out.includes(line), line);
  noLeak(out);
});

const stops = [
  ['분할 트래픽', 1, (w) => { w.results[0].deployments[0].versions = [{ version_id: OLD_VERSION, percentage: 90 }, { version_id: CANDIDATE_VERSION, percentage: 10 }]; }],
  ['후보가 활성', 1, (w) => { w.results[0].deployments[0].versions[0].version_id = CANDIDATE_VERSION; }],
  ['활성 정보 없음', 1, (w) => { w.results[0] = {}; }],
  ['더 새 업로드', 2, (w) => { w.results[1].items.unshift({ id: OTHER, number: 9 }); }],
  ['number 순서 불일치', 2, (w) => { w.results[1].items.push({ id: OTHER, number: 9 }); }],
  ['number 없음', 2, (w) => { delete w.results[1].items[0].number; }],
  ['최신 번호 동률', 2, (w) => { w.results[1].items.push({ id: OTHER, number: 8 }); }],
  ['후보 ID 중복', 2, (w) => { w.results[1].items.push({ id: CANDIDATE_VERSION, number: 6 }); }],
  ['후보 message 타입', 3, (w) => { w.results[2].annotations['workers/message'] = 42; }],
  ['후보 message 다름', 3, (w) => { w.results[2].annotations['workers/message'] = 'other'; }],
  ['후보 message 가 두 응답 모두 없음', 5, (w) => { delete w.results[2].annotations['workers/message']; }],
  ['message 가 버전 응답·settings 에만 있음', 6, (w) => { delete w.results[2].annotations['workers/message']; w.results[4].annotations = { 'workers/message': UPLOAD_MESSAGE }; }],
  ['tag 가 버전 응답·settings 에만 있음', 6, (w) => { w.results[4].annotations = { 'workers/tag': 'v1' }; w.results[5].annotations['workers/tag'] = 'v1'; }],
  ['OLD 에도 승인 업로드 문구', 4, (w) => { w.results[3].annotations = { 'workers/message': UPLOAD_MESSAGE }; }],
  ['버전 응답에만 있는 tag 가 settings 에 없음', 6, (w) => { w.results[4].annotations = { 'workers/tag': 'tag1' }; }],
  ['모듈 응답에만 있는 tag 가 settings 에 없음', 6, (w) => { w.results[2].annotations['workers/tag'] = 'tag1'; }],
  ['후보 annotations 없음', 3, (w) => { delete w.results[2].annotations; }],
  ['후보 triggered_by 타입', 3, (w) => { w.results[2].annotations['workers/triggered_by'] = 1; }],
  ['후보 tag 타입', 3, (w) => { w.results[2].annotations['workers/tag'] = {}; }],
  ['후보 모르는 키', 3, (w) => { w.results[2].annotations['workers/alias'] = 'x'; }],
  ['후보 number 모순', 3, (w) => { w.results[2].number = 7; }],
  ['후보 binding 모순', 3, (w) => { w.results[2].bindings[0].text = 'other-must-never-appear'; }],
  ['OLD annotations 타입', 4, (w) => { w.results[3].annotations['workers/message'] = 42; }],
  ['버전 응답 message 모순', 5, (w) => { w.results[4].annotations = { 'workers/message': 'other' }; }],
  ['버전 응답 triggered_by 모순', 5, (w) => { w.results[4].annotations = { 'workers/triggered_by': 'deployment' }; }],
  ['버전 응답 message 타입', 5, (w) => { w.results[4].annotations = { 'workers/message': 42 }; }],
  ['settings annotations 없음', 6, (w) => { delete w.results[5].annotations; }],
  ['settings message 다름', 6, (w) => { w.results[5].annotations['workers/message'] = 'other'; }],
  ['settings message 타입', 6, (w) => { w.results[5].annotations['workers/message'] = 42; }],
  ['settings triggered_by 다름', 6, (w) => { w.results[5].annotations['workers/triggered_by'] = 'deployment'; }],
  ['settings 에만 tag', 6, (w) => { w.results[5].annotations['workers/tag'] = 'v1'; }],
  ['settings 모르는 키', 6, (w) => { w.results[5].annotations['workers/alias'] = 'x'; }],
  ['OLD·후보 기록 동일(BOTH)', 4, (w) => { w.results[3].annotations = clone(w.results[2].annotations); }],
  ['후보 ID 불일치', 3, (w) => { w.results[2].id = OTHER; }],
  ['후보 SHA 불일치', 3, (w) => { w.results[2].modules[0].content_base64 = Buffer.from('x').toString('base64'); }],
  ['추가 모듈', 3, (w) => { w.results[2].modules.push({ name: 'extra.js' }); }],
  ['annotations 형식', 3, (w) => { w.results[2].annotations = []; }],
  ['OLD SHA 불일치', 4, (w) => { w.results[3].modules[0].content_base64 = Buffer.from('x').toString('base64'); }],
  ['binding 값 불일치', 5, (w) => { w.results[4].resources.bindings[0].text = 'other-must-never-appear'; }],
  ['runtime date 없음', 5, (w) => { w.results[4].resources.script_runtime = {}; }],
  ['flags 불일치', 5, (w) => { w.results[4].resources.script_runtime.compatibility_flags = ['nodejs_compat']; }],
  ['settings flags 생략', 6, (w) => { delete w.results[5].compatibility_flags; }],
  ['settings binding 추가', 6, (w) => { w.results[5].bindings.push({ name: 'EXTRA', type: 'plain_text', text: 'x-must-never-appear' }); }],
  ['settings annotations 형식', 6, (w) => { w.results[5].annotations = null; }],
];

for (const [name, calls, mutate] of stops) {
  test(`중단: ${name} → ${calls}건에서 멈춤`, async () => {
    const w = world();
    mutate(w);
    const { error, out } = await run(w);
    assert(error, '중단해야 함');
    assert.equal(w.requests.length, calls);
    assert(out.includes(`READONLY_CHECK=STOP calls=${calls}`));
    assert(!out.includes('READONLY_CHECK=PASS'));
    noLeak(out);
  });
}

test('정상: 버전 응답의 annotations 일부 명시(같은 값)는 모순이 아님', async () => {
  const w = world();
  w.results[4].annotations = { 'workers/message': UPLOAD_MESSAGE };
  const { error, out } = await run(w);
  assert.equal(error, undefined);
  assert(out.includes('REUSE_ELIGIBLE=YES'));
});

for (const [name, mutate] of [
  ['tag 가 두 후보 응답과 settings 에 동일', (w) => { for (const i of [2, 5]) w.results[i].annotations['workers/tag'] = 'tag1'; w.results[4].annotations = { 'workers/tag': 'tag1' }; }],
]) {
  test(`정상: ${name}`, async () => {
    const w = world();
    mutate(w);
    const { error, out } = await run(w);
    assert.equal(error, undefined);
    assert(out.includes('REUSE_ELIGIBLE=YES'));
  });
}

test('HTTP 오류·깨진 응답: 재시도 없이 중단, 본문 미출력', async () => {
  for (const response of [Response.json({ errors: ['body-must-never-appear'] }, { status: 403 }), new Response('body-must-never-appear')]) {
    const w = world();
    w.respond = () => response.clone();
    const { error, out } = await run(w);
    assert(error);
    assert.equal(w.requests.length, 1);
    assert(!w.logs.join('\n').includes('must-never-appear'));
    assert(out.includes('calls=1'));
  }
});

test('GET 외 메서드·본문·목록 밖·순서·중복은 네트워크 전에 차단', async () => {
  let sent = 0;
  const guarded = getOnlyFetch(async () => { sent += 1; return Response.json({}); }, ACCOUNT);
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', undefined]) {
    await assert.rejects(guarded(API + PATHS[0], { method }), /GET 외/);
  }
  await assert.rejects(guarded(API + PATHS[0], { method: 'GET', body: '{}' }), /본문/);
  await assert.rejects(guarded(`${API}/workers/scripts/soridraw-media/secrets`, { method: 'GET' }), /승인 목록/);
  await assert.rejects(guarded(API + PATHS[1], { method: 'GET' }), /승인 목록/);
  assert.equal(sent, 0);
  await guarded(API + PATHS[0], { method: 'GET' });
  await assert.rejects(guarded(API + PATHS[0], { method: 'GET' }), /승인 목록/);
  assert.equal(sent, 1);
});

test('출력 정리: 비밀·이메일·URL·긴 토큰·워크플로 명령 제거', () => {
  const out = safeText(`::error::x ${TOKEN}\nuser@example.com https://a.example/x?k=1 Bearer abc ${'f'.repeat(40)} ${CANDIDATE_VERSION}`, [TOKEN]);
  assert(!/::|token-must|user@|a\.example|abc|ffff|\n/.test(out), out);
  assert(out.includes(CANDIDATE_VERSION));
  assert.equal(safeText(5), '(number 타입 — 출력 안 함)');
});

test('guard: main·첫 실행·사람 승인 gate·main 단독 브랜치', async () => {
  const env = { GITHUB_REF: 'refs/heads/main', GITHUB_RUN_ATTEMPT: '1', GITHUB_REPOSITORY: 'o/r', GITHUB_TOKEN: 't' };
  const gh = (reviewers, branch) => async (url, init) => {
    assert.equal(init.method, 'GET');
    return Response.json(url.endsWith('deployment-branch-policies')
      ? { total_count: 1, branch_policies: [{ type: 'branch', name: branch }] }
      : { protection_rules: [{ type: 'required_reviewers', reviewers }], deployment_branch_policy: { custom_branch_policies: true } });
  };
  const log = () => {};
  await guard({ env, fetchImpl: gh([{}], 'main'), log });
  await assert.rejects(guard({ env: { ...env, GITHUB_REF: 'refs/heads/x' }, log }), /main/);
  await assert.rejects(guard({ env: { ...env, GITHUB_RUN_ATTEMPT: '2' }, log }), /재실행/);
  await assert.rejects(guard({ env, fetchImpl: gh([], 'main'), log }), /승인자/);
  await assert.rejects(guard({ env, fetchImpl: gh([{}], 'dev'), log }), /main 단독/);
});

test('workflow: dispatch 전용·승인 environment·전용 토큰·쓰기 도구 없음', () => {
  const yml = readFileSync(new URL('../.github/workflows/media-worker-suno-share-readonly-check.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const code = yml.split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');
  assert.match(code, /\non:\n {2}workflow_dispatch:\n\npermissions:/);
  assert.match(code, /environment: production-media-worker/);
  assert.match(code, /secrets\.CLOUDFLARE_MEDIA_WORKER_TOKEN/);
  assert.equal(code.match(/secrets\./g).length, 1);
  assert(!/wrangler|curl|\bnpm\b|: write/.test(code));
});
