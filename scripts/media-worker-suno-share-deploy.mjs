// #1604 운영 soridraw-media 전용 최소 패치 배포 절차. DOCS/SUNO_SHARE_PATCH_DEPLOY.md
// 실행은 .github/workflows/media-worker-suno-share-exact-patch.yml (workflow_dispatch 전용)에서만 한다.
// secret binding 값은 조회·출력하지 않는다. 불일치 출력에도 binding 값은 넣지 않고 이름만 쓴다.
//
// 사용: node scripts/media-worker-suno-share-deploy.mjs <guard|preflight|apply|preflight-reuse|activate|restore-if-needed> [상태 폴더]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { ACTIVE_SHA256, MODULE_SHA256, PATCHED_SHA256, patch, sha256 } from './media-worker-suno-share-exact-patch.mjs';

export const OLD_VERSION = '8d75386b-83fa-4256-9335-347bcce99b2e';
// Run 52183510891 이 올리고 활성화하지 않은 버전. 재사용 경로는 이 버전만 활성화한다.
export const CANDIDATE_VERSION = '014c0c06-8bae-484b-8854-92047f5d1a13';
export const PINS = {
  oldVersion: OLD_VERSION, candidateVersion: CANDIDATE_VERSION,
  activeSha: ACTIVE_SHA256, moduleSha: MODULE_SHA256, patchedSha: PATCHED_SHA256,
};
export const WORKER = 'soridraw-media';
export const ENVIRONMENT = 'production-media-worker';
export const APPROVAL_ISSUE = 1604;
export const APPROVER = 'andrawing1212';
export const CONFIRM = {
  'dry-run': `DRYRUN-SUNO-SHARE-${OLD_VERSION}`,
  apply: `APPLY-SUNO-SHARE-${OLD_VERSION}`,
  'reuse-dry-run': `DRYRUN-ACTIVATE-SUNO-SHARE-${CANDIDATE_VERSION}`,
  activate: `ACTIVATE-SUNO-SHARE-${CANDIDATE_VERSION}`,
};
export const APPROVAL_PREFIX = 'MEDIA-WORKER-APPROVAL: ';
export const UPLOAD_MESSAGE = '#1604 suno-share exact patch';

const BASE = 'https://soridraw-media.andrawing1212.workers.dev';
const PROD_ORIGIN = 'https://soridraw.com';
const HEALTH_EXPECTED = {
  ok: true, r2Binding: true, catalogBinding: true,
  catalogSchemaVersion: 4, catalogAuthorityMode: 'shared-catalog',
  sourceInstalled: true, canonicalEnabled: false,
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export class Stop extends Error {}
const must = (condition, message) => { if (!condition) throw new Stop(message); };

export const loadManifest = () => JSON.parse(readFileSync(new URL('./media-worker-suno-share.expected.json', import.meta.url), 'utf8'));

/** 매니페스트에 비어 있는 값이 있으면 '미확인'으로 즉시 중단한다. */
export function assertManifestComplete(manifest) {
  for (const key of ['worker', 'main_module', 'modules', 'compatibility_date', 'compatibility_flags', 'bindings']) {
    must(manifest[key] !== undefined && manifest[key] !== null && manifest[key] !== '', `미확인: 매니페스트 ${key}`);
  }
  must(manifest.worker === WORKER, '매니페스트 대상 Worker 불일치');
  must(manifest.modules.length > 0 && manifest.bindings.length > 0, '미확인: 매니페스트 modules/bindings 비어 있음');
  for (const b of manifest.bindings) {
    const value = b.type === 'plain_text' ? b.text : b.type === 'r2_bucket' ? b.bucket_name : b.type === 'secret_text' ? 'name-only' : null;
    must(b.name && value, `미확인: 매니페스트 binding ${b.name || '(이름 없음)'}`);
  }
}

// ---------------------------------------------------------------------------
// 대조 (순수 함수)
// ---------------------------------------------------------------------------
/** API 응답 binding 전체를 매니페스트와 대조한다. 추가·누락·타입·값·알 수 없는 속성 모두 중단. */
export function assertBindings(actual, manifest, where) {
  must(Array.isArray(actual), `미확인: ${where} binding 목록 없음`);
  const names = (list) => list.map((b) => String(b?.name)).sort();
  must(isDeepStrictEqual(names(actual), names(manifest.bindings)),
    `${where} binding 이름 목록 불일치: 실제=[${names(actual)}]`);
  for (const expected of manifest.bindings) {
    const found = actual.find((b) => b.name === expected.name);
    must(found.type === expected.type, `${where} binding ${expected.name} 타입 불일치`);
    const allowed = expected.type === 'plain_text' ? ['name', 'type', 'text']
      : expected.type === 'r2_bucket' ? ['name', 'type', 'bucket_name'] : ['name', 'type'];
    const extra = Object.keys(found).filter((k) => !allowed.includes(k));
    must(extra.length === 0, `미확인: ${where} binding ${expected.name} 예상 밖 속성 [${extra}]`);
    for (const key of allowed.slice(2)) {
      must(typeof found[key] === 'string', `미확인: ${where} binding ${expected.name} ${key} 값 없음`);
      must(found[key] === expected[key], `${where} binding ${expected.name} ${key} 불일치`);
    }
  }
}

export function assertSettings(settings, manifest) {
  must(settings && typeof settings === 'object', '미확인: settings 응답 없음');
  must(typeof settings.compatibility_date === 'string', '미확인: settings compatibility_date 없음');
  must(settings.compatibility_date === manifest.compatibility_date, 'settings compatibility_date 불일치');
  must(Array.isArray(settings.compatibility_flags), '미확인: settings compatibility_flags 없음');
  must(isDeepStrictEqual([...settings.compatibility_flags].sort(), manifest.compatibility_flags), 'settings compatibility_flags 불일치');
  assertBindings(settings.bindings, manifest, 'settings');
  const invalid = annotationFormatErrors(settings.annotations);
  must(invalid.length === 0, `미확인: settings annotations 형식 오류: [${invalid}]`);
}

/** 설정 보존 비교용. secret binding 은 이름·타입만 남긴다. */
export function normalizeSettings(settings) {
  const bindings = (settings.bindings || [])
    .map((b) => (b.type === 'secret_text' || b.type === 'secret_key' ? { name: b.name, type: b.type } : b))
    .sort((a, b) => String(a.name).localeCompare(String(b.name), 'en'));
  return JSON.parse(JSON.stringify({ ...settings, bindings }));
}

/**
 * 업로드 뒤 settings.annotations 에서 인정하는 변화(DOCS/SUNO_SHARE_PATCH_DEPLOY.md '설정 보존').
 * annotations 는 버전 설명 값이고 설정 갱신 사이에 상속되지 않는다. 아래 세 키 밖의 변화는 모두 중단한다.
 */
const UPLOAD_ANNOTATIONS = {
  // 이 실행이 --message 로 보낸 값
  'workers/message': (value) => value === UPLOAD_MESSAGE,
  // --tag 를 보내지 않으므로 사라지는 것만 인정(추가·변경은 중단)
  'workers/tag': (value) => value === undefined,
  // 서버가 정하는 읽기 전용 값. 문서에 값 목록이 없어 값은 제한하지 않는다(형식은 아래에서 확인)
  'workers/triggered_by': (value) => value !== undefined,
};

/**
 * annotations 형식 검사(변화 판정과 별개, 바뀌지 않은 값에도 적용). 생략은 허용하고,
 * 있으면 객체여야 하며 아는 세 키는 문자열이어야 한다. 잘못된 항목의 이름만 돌려준다.
 */
function annotationFormatErrors(annotations) {
  if (annotations === undefined) return [];
  if (annotations === null || typeof annotations !== 'object' || Array.isArray(annotations)) return ['annotations'];
  return Object.keys(UPLOAD_ANNOTATIONS)
    .filter((k) => Object.hasOwn(annotations, k)
      && (typeof annotations[k] !== 'string' || (k === 'workers/triggered_by' && annotations[k].trim() === '')))
    .map((k) => `annotations.${k}`);
}

/** 인정하지 않는 annotations 변화의 이름 목록. 값은 돌려주지 않는다. */
function annotationViolations(before = {}, after = {}) {
  const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((k) => !isDeepStrictEqual(before[k], after[k]));
  const bad = changed.filter((k) => !Object.hasOwn(UPLOAD_ANNOTATIONS, k) || !UPLOAD_ANNOTATIONS[k](after[k]));
  // 어떤 변화든 이 업로드의 기록일 때만 인정한다.
  if (after['workers/message'] !== UPLOAD_MESSAGE && !bad.includes('workers/message')) bad.push('workers/message');
  return bad.map((k) => `annotations.${k}`);
}

/** afterUpload: 이 실행이 버전을 올린 뒤의 대조. 그때만 위의 annotations 변화를 인정한다. */
export function assertSettingsPreserved(before, after, { afterUpload = false, log } = {}) {
  const now = normalizeSettings(after);
  const invalid = [...new Set([before, now].flatMap((s) => annotationFormatErrors(s.annotations)))];
  must(invalid.length === 0, `설정 annotations 형식 오류: [${invalid}]`);
  const changed = [...new Set([...Object.keys(before), ...Object.keys(now)])]
    .filter((k) => !isDeepStrictEqual(before[k], now[k]));
  const rejected = changed.flatMap((k) => (k === 'annotations' && afterUpload
    ? annotationViolations(before[k], now[k]) : [k]));
  must(rejected.length === 0, `설정이 보존되지 않음: [${rejected}]`);
  if (changed.includes('annotations')) log?.('SETTINGS_ANNOTATIONS_ACCEPTED (이 실행의 업로드 기록)');
}

// ---------------------------------------------------------------------------
// 의존성 (시험에서는 fetch·wrangler 를 대역으로 주입)
// ---------------------------------------------------------------------------
export function context({ env = process.env, fetchImpl = fetch, wrangler, sleep, log = console.log,
  pins = PINS, manifest = loadManifest(), stateDir, moduleSource } = {}) {
  return {
    env, fetchImpl, log, pins, manifest, stateDir, moduleSource,
    sleep: sleep || ((ms) => new Promise((r) => setTimeout(r, ms))),
    wrangler: wrangler || ((args, cwd) => {
      must(env.WRANGLER_BIN, 'WRANGLER_BIN 필요');
      const r = spawnSync(process.execPath, [env.WRANGLER_BIN, ...args], { cwd, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 180_000 });
      // wrangler 출력에는 평문 변수 값이 표로 섞일 수 있어 그대로 내보내지 않는다.
      return { status: r.status, output: `${r.stdout || ''}\n${r.stderr || ''}` };
    }),
  };
}

function cloudflare(ctx) {
  const token = String(ctx.env.CLOUDFLARE_API_TOKEN || '').trim();
  const account = String(ctx.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  must(token, 'CLOUDFLARE_API_TOKEN 필요');
  must(/^[0-9a-f]{32}$/.test(account), 'CLOUDFLARE_ACCOUNT_ID 형식 오류');
  const api = `https://api.cloudflare.com/client/v4/accounts/${account}`;
  const get = async (path) => {
    const label = path.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, '<id>');
    const response = await ctx.fetchImpl(api + path, { method: 'GET', redirect: 'error', headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
    must(response.ok, `Cloudflare GET ${label} -> HTTP ${response.status}`);
    const json = await response.json();
    must(json?.success === true && json.result, `Cloudflare GET ${label} 결과 없음`);
    return json.result;
  };
  return {
    active: async () => {
      const result = await get(`/workers/scripts/${WORKER}/deployments`);
      const list = result.deployments?.[0]?.versions;
      must(Array.isArray(list) && list.length > 0, '미확인: 활성 배포 정보 없음');
      return list;
    },
    modules: async (id) => {
      const v = await get(`/workers/workers/${WORKER}/versions/${id}?include=modules`);
      must(v.id === id, '버전 ID 불일치');
      must(typeof v.main_module === 'string' && Array.isArray(v.modules), '미확인: 모듈 목록 없음');
      return v;
    },
    version: async (id) => {
      const v = await get(`/workers/scripts/${WORKER}/versions/${id}`);
      // 요청한 버전의 근거인지 확인한다. ID 누락도 불일치로 중단한다.
      must(v.id === id, '버전 응답 ID 불일치');
      return { resources: v.resources || {}, annotations: v.annotations };
    },
    settings: () => get(`/workers/scripts/${WORKER}/settings`),
    // 공식 문서: 목록의 첫 항목이 최신 업로드다. 첫 페이지만 읽는다.
    uploads: async () => {
      const list = (await get(`/workers/scripts/${WORKER}/versions`)).items;
      must(Array.isArray(list) && list.length > 0 && list.every((v) => typeof v?.id === 'string' && Number.isInteger(v.number)),
        '미확인: 버전 목록 없음 또는 형식 오류');
      return list;
    },
  };
}

export async function assertSoleActive(cf, id) {
  const list = await cf.active();
  must(list.length === 1 && list[0].version_id === id && list[0].percentage === 100,
    `활성 배포가 ${id} 단일 100% 가 아님: ${list.map((v) => `${v.version_id}@${v.percentage}`).join(',')}`);
}

/** 있는 flags 값은 문자열 배열이고 매니페스트와 같아야 한다. null·타입 오류·불일치는 중단. */
function sortedFlags(value, manifest, where) {
  const kind = value === null ? 'null' : Array.isArray(value) ? '문자열 아닌 항목' : typeof value;
  must(Array.isArray(value) && value.every((f) => typeof f === 'string'), `미확인: ${where} compatibility_flags 타입 오류(${kind})`);
  const flags = [...value].sort();
  must(isDeepStrictEqual(flags, manifest.compatibility_flags), `${where} compatibility_flags 불일치`);
  return flags;
}

/**
 * 버전의 compatibility_flags 확정.
 * Cloudflare 버전 조회는 목록이 비면 필드를 생략한다(공식 문서, DOCS/SUNO_SHARE_PATCH_DEPLOY.md).
 * 생략만으로 [] 로 보지 않는다: 매니페스트가 [] 이고 settings 응답이 [] 를 명시할 때만 인정한다.
 */
async function resolveFlags(ctx, cf, versionMeta, runtime) {
  const { manifest } = ctx;
  if (Object.hasOwn(versionMeta, 'compatibility_flags')) sortedFlags(versionMeta.compatibility_flags, manifest, 'version 모듈 메타');
  if (Object.hasOwn(runtime, 'compatibility_flags')) return sortedFlags(runtime.compatibility_flags, manifest, 'version');
  must(manifest.compatibility_flags.length === 0, 'version compatibility_flags 불일치: 생략(0개)인데 매니페스트는 비어 있지 않음');
  const settings = await cf.settings();
  must(Object.hasOwn(settings, 'compatibility_flags'), '미확인: version compatibility_flags 생략 + settings 근거 없음');
  const flags = sortedFlags(settings.compatibility_flags, manifest, 'settings');
  must(settings.compatibility_date === runtime.compatibility_date, '미확인: settings 와 version 의 compatibility_date 불일치');
  ctx.log('COMPAT_FLAGS_EVIDENCE version=생략 settings=[] manifest=[]');
  return flags;
}

/** 버전의 모듈 목록·SHA·binding·runtime 을 대조하고 모듈 바이트와 runtime 호환성 값을 돌려준다. */
async function inspectVersion(ctx, cf, id, expectedSha) {
  const { manifest } = ctx;
  const v = await cf.modules(id);
  must(v.main_module === manifest.main_module, '모듈 목록 불일치: main_module');
  must(isDeepStrictEqual(v.modules.map((m) => m.name).sort(), manifest.modules), `모듈 목록 불일치: [${v.modules.map((m) => m.name)}]`);
  const main = v.modules.find((m) => m.name === manifest.main_module);
  must(typeof main?.content_base64 === 'string' && main.content_base64, '미확인: 모듈 내용 없음');
  const bytes = Buffer.from(main.content_base64, 'base64');
  must(sha256(bytes) === expectedSha, `모듈 SHA-256 불일치: 실제=${sha256(bytes)}`);
  const { resources, annotations: versionAnnotations } = await cf.version(id);
  assertBindings(resources.bindings, manifest, 'version');
  const runtime = resources.script_runtime;
  must(typeof runtime?.compatibility_date === 'string', '미확인: version compatibility_date 없음');
  must(runtime.compatibility_date === manifest.compatibility_date, 'version compatibility_date 불일치');
  // 모듈 메타에 date 가 명시되면 같은 값이어야 한다(runtime 은 위에서 매니페스트와 대조).
  if (Object.hasOwn(v, 'compatibility_date')) {
    must(typeof v.compatibility_date === 'string', '미확인: version 모듈 메타 compatibility_date 타입 오류');
    must(v.compatibility_date === runtime.compatibility_date, 'version 모듈 메타 compatibility_date 불일치');
  }
  const compatibility = { compatibility_date: runtime.compatibility_date, compatibility_flags: await resolveFlags(ctx, cf, v, runtime) };
  return { bytes, compatibility, annotations: v.annotations, versionAnnotations, number: v.number, bindings: v.bindings };
}

// ---------------------------------------------------------------------------
// 비인증 공개 확인
// ---------------------------------------------------------------------------
async function probe(ctx, path, headers = {}) {
  const response = await ctx.fetchImpl(`${BASE}${path}`, { redirect: 'error', headers: { 'Cache-Control': 'no-cache, no-store', ...headers } });
  const body = await response.json().catch(() => null);
  return { status: response.status, body };
}

async function smoke(ctx, patched) {
  const health = await probe(ctx, `/health?suno_share_probe=${Date.now()}`);
  must(health.status === 200 && health.body, `/health HTTP ${health.status}`);
  const fields = {};
  for (const key of Object.keys(HEALTH_EXPECTED)) {
    fields[key] = key === 'sourceInstalled' || key === 'canonicalEnabled' ? health.body.catalogWriterFence518?.[key] : health.body[key];
  }
  must(isDeepStrictEqual(fields, HEALTH_EXPECTED), `/health 기대값 불일치: ${JSON.stringify(fields)}`);
  const catalog = await probe(ctx, '/v1/catalog/musicNote');
  must(catalog.status === 401, `비인증 Catalog GET 이 401 이 아님(${catalog.status})`);
  const share = await probe(ctx, '/v1/suno-share/x', { Origin: PROD_ORIGIN });
  if (patched) must(share.status === 401 && share.body?.code === 'APP_CHECK_REQUIRED', `App Check 없는 suno-share 가 401 이 아님(${share.status})`);
  else must(share.status === 404, `패치 전 suno-share 가 404 가 아님(${share.status})`);
  return { fields, keys: Object.keys(health.body).sort() };
}

async function retry(ctx, attempts, fn) {
  for (let i = 1; ; i += 1) {
    try { return await fn(); } catch (error) {
      if (i >= attempts) throw error;
      await ctx.sleep(2_000);
    }
  }
}

const statePath = (ctx) => join(ctx.stateDir, 'state.json');
const readState = (ctx) => JSON.parse(readFileSync(statePath(ctx), 'utf8'));
const writeState = (ctx, state) => writeFileSync(statePath(ctx), `${JSON.stringify(state, null, 2)}\n`);

// ---------------------------------------------------------------------------
// preflight: 읽기 전용. 하나라도 불일치·미확인이면 throw.
// ---------------------------------------------------------------------------
export async function preflight(ctx) {
  const { pins, manifest } = ctx;
  assertManifestComplete(manifest);
  const cf = cloudflare(ctx);
  await assertSoleActive(cf, pins.oldVersion);
  const { bytes: active, compatibility } = await inspectVersion(ctx, cf, pins.oldVersion, pins.activeSha);
  const settings = await cf.settings();
  assertSettings(settings, manifest);
  const health = await smoke(ctx, false);

  must(Buffer.from(active.toString('utf8'), 'utf8').equals(active), '활성 모듈 UTF-8 왕복 불가');
  const moduleSource = ctx.moduleSource ?? readFileSync(new URL('../cloudflare/media-worker/src/sunoShareResolve.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  must(sha256(Buffer.from(moduleSource)) === pins.moduleSha, '삽입 모듈 SHA-256 불일치');
  const patched = Buffer.from(patch(active.toString('utf8'), moduleSource), 'utf8');
  must(sha256(patched) === pins.patchedSha, `패치 결과 SHA-256 불일치: 실제=${sha256(patched)}`);
  await assertSoleActive(cf, pins.oldVersion);

  mkdirSync(join(ctx.stateDir, 'upload'), { recursive: true });
  writeFileSync(join(ctx.stateDir, 'active.js'), active);
  writeFileSync(join(ctx.stateDir, 'patched.js'), patched);
  writeState(ctx, { old: pins.oldVersion, compatibility, settings: normalizeSettings(settings), health, activating: false, done: false, newVersion: null });
  ctx.log(`PREFLIGHT=PASS active=${pins.oldVersion} module=${pins.activeSha} patched=${pins.patchedSha} bindings=${manifest.bindings.length}`);
}

/** wrangler 실패 시에만 오류 줄을 남긴다. */
async function run(ctx, args, cwd) {
  const result = await ctx.wrangler(args, cwd);
  if (result.status !== 0) {
    for (const line of String(result.output).split(/\r?\n/).filter((l) => /ERROR|✘|\[code:/.test(l)).slice(0, 8)) ctx.log(`WRANGLER ${line.trim().slice(0, 200)}`);
  }
  return result;
}

/** upload 전용 config 와 단일 모듈만 있는 폴더(--no-bundle 이 다른 파일을 끌어오지 않게). */
function writeUploadDir(ctx) {
  const dir = join(ctx.stateDir, 'upload');
  const { manifest } = ctx;
  writeFileSync(join(dir, manifest.main_module), readFileSync(join(ctx.stateDir, 'patched.js')));
  const pick = (type) => manifest.bindings.filter((b) => b.type === type);
  writeFileSync(join(dir, 'wrangler.json'), `${JSON.stringify({
    name: WORKER,
    main: manifest.main_module,
    compatibility_date: manifest.compatibility_date,
    compatibility_flags: manifest.compatibility_flags,
    keep_vars: true,
    vars: Object.fromEntries(pick('plain_text').map((b) => [b.name, b.text])),
    r2_buckets: pick('r2_bucket').map((b) => ({ binding: b.name, bucket_name: b.bucket_name })),
  }, null, 2)}\n`);
  return dir;
}

// ---------------------------------------------------------------------------
// apply: 0% 업로드 → 확인 → 100% 활성화 → 사후 확인. 활성화 시작 뒤 실패하면 복원.
// ---------------------------------------------------------------------------
export async function apply(ctx) {
  const { pins } = ctx;
  const cf = cloudflare(ctx);
  const state = readState(ctx);
  must(state.old === pins.oldVersion && !state.activating && !state.done && !state.reuse, '상태 파일이 preflight 직후가 아님');
  must(sha256(readFileSync(join(ctx.stateDir, 'patched.js'))) === pins.patchedSha, '패치 파일 SHA-256 불일치');
  await assertSoleActive(cf, pins.oldVersion);
  assertSettingsPreserved(state.settings, await cf.settings());

  const dir = writeUploadDir(ctx);
  const uploaded = await run(ctx, ['versions', 'upload', '--no-bundle', '--config', 'wrangler.json', '--message', UPLOAD_MESSAGE], dir);
  must(uploaded.status === 0, `versions upload 실패(exit ${uploaded.status}) — 트래픽 변경 없음`);
  const newVersion = /Worker Version ID:\s*([0-9a-f-]{36})/i.exec(uploaded.output)?.[1];
  must(newVersion && UUID.test(newVersion) && newVersion !== pins.oldVersion, '업로드 버전 ID 미확인 — 활성화 안 함');
  writeState(ctx, { ...state, newVersion });
  ctx.log(`UPLOADED_INACTIVE_VERSION=${newVersion}`);

  await assertSoleActive(cf, pins.oldVersion);
  const uploadedVersion = await inspectVersion(ctx, cf, newVersion, pins.patchedSha);
  must(isDeepStrictEqual(uploadedVersion.compatibility, state.compatibility), '업로드 버전의 compatibility date/flags 가 기존 활성 버전과 다름 — 활성화 안 함');
  const settings = await cf.settings();
  assertSettings(settings, ctx.manifest);
  assertSettingsPreserved(state.settings, settings, { afterUpload: true, log: ctx.log });
  await assertSoleActive(cf, pins.oldVersion);
  ctx.log('UPLOAD_VERIFIED=PASS (모듈 SHA·binding·compatibility·설정 보존, 트래픽 0%)');

  await activateAndVerify(ctx, cf, { ...state, newVersion }, dir);
  ctx.log(`APPLY=PASS OLD=${pins.oldVersion} NEW=${newVersion}`);
}

/** newVersion@100% 배포 → 사후 확인. 배포 명령을 시작한 뒤 실패하면 OLD 로 복원한다. */
async function activateAndVerify(ctx, cf, state, dir) {
  const { pins } = ctx;
  const { newVersion } = state;
  writeState(ctx, { ...state, activating: true });
  try {
    const deployed = await run(ctx, ['versions', 'deploy', `${newVersion}@100%`, '--name', WORKER, '--config', 'wrangler.json', '--yes'], dir);
    must(deployed.status === 0, `versions deploy 실패(exit ${deployed.status})`);
    await retry(ctx, 12, () => assertSoleActive(cf, newVersion));
    await inspectVersion(ctx, cf, newVersion, pins.patchedSha);
    // 재사용 경로의 기준 settings 는 이미 후보를 반영하므로 annotations 변화도 인정하지 않는다.
    assertSettingsPreserved(state.settings, await cf.settings(), { afterUpload: !state.reuse });
    const health = await retry(ctx, 12, () => smoke(ctx, true));
    must(isDeepStrictEqual(health, state.health), '/health 가 배포 전과 다름');
    await assertSoleActive(cf, newVersion);
  } catch (error) {
    ctx.log(`POSTCHECK_FAIL: ${error.message}`);
    await restoreIfNeeded(ctx);
    throw error;
  }
  writeState(ctx, { ...state, activating: true, done: true });
}

// ---------------------------------------------------------------------------
// 기존 비활성 후보 재사용: 업로드 없이 확인 → 100% 활성화. 확인은 읽기 전용.
// ---------------------------------------------------------------------------
async function assertLatestUpload(cf, id) {
  const [first, ...rest] = await cf.uploads();
  must(first.id === id && rest.every((v) => v.id !== id && v.number < first.number),
    `후보가 최신 업로드가 아님(최신=${first.id}) — settings 가 어느 버전의 값인지 불명확`);
  return first.number;
}

/**
 * 후보의 모듈 응답에 명시된 number·bindings 는 버전 목록·매니페스트와 모순되지 않아야 한다(생략은 허용).
 * DOCS/SUNO_SHARE_PATCH_DEPLOY.md, 읽기 전용 확인(#2360)과 같은 기준. binding 값은 출력하지 않는다.
 */
function assertModuleMetaConsistent({ number, bindings }, listNumber, manifest) {
  must(number === undefined || number === listNumber, '후보 모듈 응답의 number 가 버전 목록과 모순');
  if (bindings === undefined) return;
  must(Array.isArray(bindings), '미확인: 후보 모듈 응답 binding 목록 형식 오류');
  const pairs = (list) => list.map((b) => `${b?.name}:${b?.type}`).sort();
  must(isDeepStrictEqual(pairs(bindings), pairs(manifest.bindings)), '후보 모듈 응답의 binding 이름·타입 모순');
  for (const expected of manifest.bindings) {
    const found = bindings.find((b) => b.name === expected.name);
    for (const key of ['text', 'bucket_name']) {
      must(found[key] === undefined || found[key] === expected[key], `후보 모듈 응답의 binding ${expected.name} ${key} 모순`);
    }
  }
}

/**
 * 같은 버전의 두 조회 응답(모듈·버전)의 annotations 를 합친다. 생략은 허용하되,
 * 있는 값의 형식이 틀리거나 양쪽에 있는 키의 값이 다르면 중단한다.
 */
function mergeAnnotations(where, { annotations, versionAnnotations }) {
  const invalid = [...new Set([annotations, versionAnnotations].flatMap((a) => annotationFormatErrors(a)))];
  must(invalid.length === 0, `미확인: ${where} annotations 형식 오류: [${invalid}]`);
  const conflicts = Object.keys(annotations ?? {}).filter((k) => Object.hasOwn(versionAnnotations ?? {}, k)
    && !isDeepStrictEqual(annotations[k], versionAnnotations[k]));
  must(conflicts.length === 0, `${where} 버전 응답끼리 annotations 모순: [${conflicts.map((k) => (Object.hasOwn(UPLOAD_ANNOTATIONS, k) ? k : '(그 밖의 키)'))}]`);
  return { ...versionAnnotations, ...annotations };
}

/**
 * settings 응답에는 버전 ID 가 없다. 후보가 최신 업로드이고, 후보의 annotations 가 승인 업로드 문구를 가지며,
 * settings.annotations 가 그것과 완전히 같을 때만 후보의 값으로 본다. 그 밖에는 모두 중단. 값은 출력하지 않는다.
 */
function assertSettingsBoundTo(settings, annotations) {
  for (const [where, value] of [['후보 버전', annotations], ['settings', settings.annotations]]) {
    must(value !== undefined, `미확인: ${where} annotations 없음`);
    const invalid = annotationFormatErrors(value);
    must(invalid.length === 0, `미확인: ${where} annotations 형식 오류: [${invalid}]`);
    const unknown = Object.keys(value).filter((k) => !Object.hasOwn(UPLOAD_ANNOTATIONS, k));
    must(unknown.length === 0, `미확인: ${where} annotations 예상 밖 키: [${unknown}]`);
    must(value['workers/message'] === UPLOAD_MESSAGE, `${where} annotations.workers/message 가 승인 업로드 문구가 아님`);
  }
  const differs = Object.keys(UPLOAD_ANNOTATIONS).filter((k) => !isDeepStrictEqual(annotations[k], settings.annotations[k]));
  must(differs.length === 0, `settings 와 후보 버전의 annotations 불일치: [${differs}]`);
}

export async function preflightReuse(ctx) {
  const { pins, manifest } = ctx;
  const candidate = pins.candidateVersion;
  assertManifestComplete(manifest);
  must(UUID.test(candidate) && candidate !== pins.oldVersion, '후보 버전 ID 형식 오류');
  const cf = cloudflare(ctx);
  await assertSoleActive(cf, pins.oldVersion);
  const old = await inspectVersion(ctx, cf, pins.oldVersion, pins.activeSha);
  const listNumber = await assertLatestUpload(cf, candidate);
  const next = await inspectVersion(ctx, cf, candidate, pins.patchedSha);
  assertModuleMetaConsistent(next, listNumber, manifest);
  must(isDeepStrictEqual(next.compatibility, old.compatibility), '후보 버전의 compatibility date/flags 가 활성 버전과 다름');
  const settings = await cf.settings();
  assertSettings(settings, manifest);
  const oldNotes = mergeAnnotations('OLD', old);
  const candidateNotes = mergeAnnotations('후보', next);
  // 업로드 문구는 버전 고유 값이 아니다. OLD 에도 있으면 settings 가 어느 버전의 값인지 가릴 수 없다.
  must(oldNotes['workers/message'] !== UPLOAD_MESSAGE, '귀속 불명확: OLD 버전에도 승인 업로드 문구가 있음');
  // 업로드 문구와 settings 일치는 모듈 응답만으로 성립해야 하고, 버전 응답에만 있는 키도 모순이 없어야 한다.
  assertSettingsBoundTo(settings, next.annotations);
  assertSettingsBoundTo(settings, candidateNotes);
  const health = await smoke(ctx, false);
  await assertLatestUpload(cf, candidate);
  await assertSoleActive(cf, pins.oldVersion);

  mkdirSync(join(ctx.stateDir, 'upload'), { recursive: true });
  writeFileSync(join(ctx.stateDir, 'active.js'), old.bytes);
  // 다음 단계의 동작 비교가 후보의 실제 바이트를 보도록 그대로 저장한다.
  writeFileSync(join(ctx.stateDir, 'patched.js'), next.bytes);
  writeState(ctx, {
    old: pins.oldVersion, reuse: true, newVersion: candidate, compatibility: old.compatibility,
    settings: normalizeSettings(settings), health, activating: false, done: false,
  });
  ctx.log(`PREFLIGHT_REUSE=PASS active=${pins.oldVersion} candidate=${candidate} patched=${pins.patchedSha} bindings=${manifest.bindings.length}`);
}

export async function activate(ctx) {
  const { pins } = ctx;
  const cf = cloudflare(ctx);
  const state = readState(ctx);
  must(state.old === pins.oldVersion && state.reuse === true && state.newVersion === pins.candidateVersion
    && !state.activating && !state.done, '상태 파일이 preflight-reuse 직후가 아님');
  must(sha256(readFileSync(join(ctx.stateDir, 'patched.js'))) === pins.patchedSha, '패치 파일 SHA-256 불일치');
  // 배포 명령에 필요한 config 만 만든다. 업로드는 하지 않는다.
  const dir = writeUploadDir(ctx);
  // 쓰기 직전 재확인.
  await assertLatestUpload(cf, state.newVersion);
  assertSettingsPreserved(state.settings, await cf.settings());
  await assertSoleActive(cf, pins.oldVersion);

  await activateAndVerify(ctx, cf, state, dir);
  ctx.log(`ACTIVATE=PASS OLD=${pins.oldVersion} NEW=${state.newVersion}`);
}

/**
 * 롤백 쓰기 직전 확인. 활성 상태가 이 실행의 NEW 또는 OLD 단일 100% 일 때만 통과한다.
 * 조회 실패는 제한적으로 다시 읽고, 끝내 미확인이거나 예상 밖 상태면 쓰지 않는다.
 */
async function assertRestorable(ctx, cf, newVersion) {
  let list;
  try {
    list = await retry(ctx, 12, () => cf.active());
  } catch (error) {
    throw new Stop(`미확인: 활성 버전 조회 실패(${error instanceof Stop ? error.message : error?.name || 'Error'}) — 덮어쓰지 않음, 수동 복원 필요`);
  }
  const expected = list.length === 1 && list[0].percentage === 100
    && [ctx.pins.oldVersion, newVersion].includes(list[0].version_id);
  must(expected, `다른 배포 또는 분할 트래픽이 활성: ${list.map((v) => `${v.version_id}@${v.percentage}`).join(',')} — 덮어쓰지 않음, 수동 복원 필요`);
}

/** 활성화를 시작했고 성공 표시가 없을 때만 OLD 100% 로 복원하고 SHA·설정·health 를 다시 확인한다. */
export async function restoreIfNeeded(ctx) {
  if (!existsSync(statePath(ctx))) return 'not-needed';
  const state = readState(ctx);
  if (!state.activating || state.done || state.restored) return 'not-needed';
  const { pins } = ctx;
  const cf = cloudflare(ctx);
  try {
    ctx.log(`AUTO_RESTORE_OLD start -> ${pins.oldVersion}`);
    // 조회와 쓰기 사이에 다른 단계를 넣지 않는다.
    await assertRestorable(ctx, cf, state.newVersion);
    const result = await run(ctx, ['versions', 'deploy', `${pins.oldVersion}@100%`, '--name', WORKER, '--config', 'wrangler.json', '--yes'], join(ctx.stateDir, 'upload'));
    must(result.status === 0, `복원 deploy 실패(exit ${result.status})`);
    await retry(ctx, 12, () => assertSoleActive(cf, pins.oldVersion));
    await inspectVersion(ctx, cf, pins.oldVersion, pins.activeSha);
    assertSettingsPreserved(state.settings, await cf.settings(), { afterUpload: !state.reuse });
    await retry(ctx, 12, () => smoke(ctx, false));
  } catch (error) {
    ctx.log(`AUTO_RESTORE_OLD=FAILED_MANUAL_RESTORE_REQUIRED: ${error.message}`);
    throw error;
  }
  writeState(ctx, { ...state, restored: true });
  ctx.log(`AUTO_RESTORE_OLD=PASS version=${pins.oldVersion} module=${pins.activeSha}`);
  return 'restored';
}

// ---------------------------------------------------------------------------
// guard: Cloudflare 토큰 없이 실행 조건 확인 (GitHub API GET 만)
// ---------------------------------------------------------------------------
export async function guard({ env = process.env, fetchImpl = fetch, log = console.log } = {}) {
  must(env.GITHUB_REF === 'refs/heads/main', `main 이 아닌 ref 에서는 실행 불가: ${env.GITHUB_REF}`);
  const phrase = CONFIRM[env.MODE];
  must(Object.hasOwn(CONFIRM, env.MODE ?? ''), `MODE 는 ${Object.keys(CONFIRM).join('|')}`);
  must(env.CONFIRM === phrase, '확인 문구 불일치');
  const id = String(env.APPROVAL_COMMENT_ID || '');
  must(/^\d{6,20}$/.test(id), '승인 댓글 번호 형식 오류');
  const repo = String(env.GITHUB_REPOSITORY || '');
  must(/^[\w.-]+\/[\w.-]+$/.test(repo) && env.GITHUB_TOKEN, 'GITHUB_REPOSITORY/GITHUB_TOKEN 필요');
  const get = async (path) => {
    const response = await fetchImpl(`https://api.github.com/repos/${repo}${path}`, { redirect: 'error', headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json' } });
    must(response.ok, `GitHub GET ${path} -> HTTP ${response.status}`);
    return response.json();
  };
  const comment = await get(`/issues/comments/${id}`);
  must(String(comment.issue_url).endsWith(`/issues/${APPROVAL_ISSUE}`), `승인 댓글이 #${APPROVAL_ISSUE} 의 것이 아님`);
  must(comment.user?.login === APPROVER, '승인 댓글 작성자 불일치');
  must(String(comment.body).split(/\r?\n/).includes(APPROVAL_PREFIX + phrase), '승인 댓글에 승인 줄이 없음');
  // environment 는 없으면 보호 없이 자동 생성되므로 보호 설정이 실제로 있는지 확인한다.
  const environment = await get(`/environments/${ENVIRONMENT}`);
  must(environment.protection_rules?.some((r) => r.type === 'required_reviewers' && r.reviewers?.length > 0), 'environment 에 필수 승인자가 없음');
  must(environment.deployment_branch_policy?.custom_branch_policies === true, 'environment 배포 브랜치가 지정 방식이 아님');
  const policies = await get(`/environments/${ENVIRONMENT}/deployment-branch-policies`);
  // 전체 건수와 목록이 일치하고 type 이 명시된 branch:main 1건일 때만 통과한다(누락·미확인은 중단).
  must(policies.total_count === 1 && Array.isArray(policies.branch_policies) && policies.branch_policies.length === 1
    && policies.branch_policies[0]?.type === 'branch' && policies.branch_policies[0].name === 'main',
  'environment 배포 브랜치가 main 단독이 아니거나 type·전체 건수 미확인');
  log(`GUARD=PASS mode=${env.MODE} approvalComment=${id}`);
}

async function main() {
  const [command, dir] = process.argv.slice(2);
  if (command === 'guard') return guard();
  must(dir, '상태 폴더 필요');
  must(process.env.GITHUB_REF === 'refs/heads/main', 'main 이 아닌 ref 에서는 실행 불가');
  const ctx = context({ stateDir: resolve(dir) });
  if (command === 'preflight') return preflight(ctx);
  if (command === 'apply') { must(process.env.MODE === 'apply', 'MODE=apply 아님'); return apply(ctx); }
  if (command === 'preflight-reuse') return preflightReuse(ctx);
  if (command === 'activate') { must(process.env.MODE === 'activate', 'MODE=activate 아님'); return activate(ctx); }
  if (command === 'restore-if-needed') return restoreIfNeeded(ctx);
  throw new Stop('usage: <guard|preflight|apply|preflight-reuse|activate|restore-if-needed> [상태 폴더]');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    // Stop 메시지에는 토큰·binding 값이 없다. 그 밖의 예외는 종류만 출력한다.
    console.error(`FAIL: ${error instanceof Stop ? error.message : error?.name || 'Error'}`);
    process.exit(1);
  });
}
