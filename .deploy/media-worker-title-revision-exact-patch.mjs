// #1603 운영 media Worker(soridraw-media) titleRevision 허용목록 1필드 "정확 패치" 보조 스크립트.
// 선례: app380(.github/workflows app380-production-worker-source-readonly.yml @ diag/app380-worker-active-source).
// 활성 번들 바이트를 그대로 두고 MUSIC_NOTE_CATALOG_FIELDS에 searchTokens 뒤 'titleRevision' 정확히 1개만 삽입한다.
// 이 스크립트는 Cloudflare API GET과 비인증 공개 GET만 한다(쓰기 없음). 업로드/활성화/복원은 워크플로가
// 기존 .deploy/release-media-worker-runtime.mjs 로 수행한다. 시크릿 값은 출력하지 않는다.
//
// 사용: node media-worker-title-revision-exact-patch.mjs <prepare|verify-build|verify-version|postcheck|active> ...
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const WORKER = 'soridraw-media';
export const HEALTH_URL = 'https://soridraw-media.andrawing1212.workers.dev/health';
export const CATALOG_URL = 'https://soridraw-media.andrawing1212.workers.dev/v1/catalog/musicNote';
export const FIELD = 'titleRevision';
export const ANCHOR = 'searchTokens';

export const sha256 = (value) => createHash('sha256').update(value).digest('hex');

// ---------------------------------------------------------------------------
// 패치 (순수 함수 — 네트워크 없음)
// ---------------------------------------------------------------------------
const ALLOWLIST_RX = /\b(?:const|var|let)\s+MUSIC_NOTE_CATALOG_FIELDS\s*=\s*\[[\s\S]*?\];/g;

/** 활성 번들 소스에서 허용목록에 FIELD를 ANCHOR 바로 뒤에 정확히 1개 삽입한다. 조건이 하나라도 어긋나면 throw. */
export function patchCatalogFields(source) {
  assert.equal(typeof source, 'string', 'source must be string');
  const matches = [...source.matchAll(ALLOWLIST_RX)];
  assert.equal(matches.length, 1, `MUSIC_NOTE_CATALOG_FIELDS 허용목록이 고유하지 않음(${matches.length}개)`);
  const original = matches[0][0];
  assert(!/(['"`])titleRevision\1/.test(original), `허용목록에 ${FIELD}가 이미 있음`);
  const anchorRx = /(['"])searchTokens\1/g;
  const hits = [...original.matchAll(anchorRx)];
  assert.equal(hits.length, 1, `허용목록의 ${ANCHOR} 항목이 고유하지 않음(${hits.length}개)`);
  const quote = hits[0][1];
  const insertion = `, ${quote}${FIELD}${quote}`;
  const at = hits[0].index + hits[0][0].length;
  const patchedList = original.slice(0, at) + insertion + original.slice(at);
  const start = matches[0].index;
  const patched = source.slice(0, start) + patchedList + source.slice(start + original.length);
  // 사후 단언: 길이 차이가 삽입분과 같고, 삽입분만 제거하면 원본과 바이트 동일.
  assert.equal(patched.length - source.length, insertion.length, '삽입 길이 불일치');
  assert.equal(patched.slice(0, start + at) + patched.slice(start + at + insertion.length), source, '삽입 외 변경 발생');
  const finalMatches = [...patched.matchAll(ALLOWLIST_RX)];
  assert.equal(finalMatches.length, 1);
  assert.equal((finalMatches[0][0].match(/(['"])titleRevision\1/g) || []).length, 1, `${FIELD}가 정확히 1개가 아님`);
  return { patched, insertion, offset: start + at };
}

// ---------------------------------------------------------------------------
// Cloudflare 읽기 전용 클라이언트
// ---------------------------------------------------------------------------
function client(env = process.env) {
  const token = String(env.CLOUDFLARE_API_TOKEN || '').trim();
  const account = String(env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  assert(token, 'CLOUDFLARE_API_TOKEN 필요');
  assert(/^[0-9a-f]{32}$/.test(account), 'CLOUDFLARE_ACCOUNT_ID 형식 오류');
  const api = `https://api.cloudflare.com/client/v4/accounts/${account}`;
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json' };
  const get = async (path) => {
    const response = await fetch(api + path, { headers, redirect: 'error' });
    assert(response.ok, `Cloudflare GET ${path.replace(/[0-9a-f-]{36}/g, '<id>')} -> HTTP ${response.status}`);
    const json = await response.json();
    assert(json.success !== false, `Cloudflare GET ${path.replace(/[0-9a-f-]{36}/g, '<id>')} success=false`);
    return json.result;
  };
  const active = async () => {
    const deployments = await get(`/workers/scripts/${WORKER}/deployments`);
    const versions = ((deployments.deployments || deployments)[0] || {}).versions || [];
    assert.equal(versions.length, 1, '활성 배포가 단일 버전이 아님');
    assert.equal(versions[0].percentage, 100, '활성 버전이 100%가 아님');
    return String(versions[0].version_id);
  };
  const moduleBytes = async (id) => {
    const version = await get(`/workers/workers/${WORKER}/versions/${id}?include=modules`);
    assert.equal(version.id, id, '버전 ID 불일치');
    assert.equal((version.modules || []).length, 1, '모듈이 1개가 아님');
    return Buffer.from(version.modules[0].content_base64, 'base64');
  };
  const runtime = async (id) => {
    try {
      const version = await get(`/workers/scripts/${WORKER}/versions/${id}`);
      const rt = version?.resources?.script_runtime;
      if (!rt || !rt.compatibility_date) return null;
      return { compatibility_date: String(rt.compatibility_date), compatibility_flags: [...(rt.compatibility_flags || [])].sort() };
    } catch {
      return null;
    }
  };
  // 업로드된(아직 비활성) 버전의 binding. API가 주지 않으면 null(미검증).
  const versionBindings = async (id) => {
    try {
      const version = await get(`/workers/scripts/${WORKER}/versions/${id}`);
      const list = version?.resources?.bindings;
      return Array.isArray(list) ? list : null;
    } catch {
      return null;
    }
  };
  const bindings = async () => {
    const settings = await get(`/workers/scripts/${WORKER}/settings`);
    return settings.bindings || [];
  };
  return { active, moduleBytes, runtime, versionBindings, bindings };
}

/** 값이 시크릿일 수 있는 binding은 이름·종류만, 평문/R2만 값까지 스냅샷한다. */
export function bindingSnapshot(bindings) {
  return bindings
    .map((b) => {
      const item = { name: String(b.name), type: String(b.type) };
      if (b.type === 'plain_text') item.value = String(b.text ?? b.value ?? '');
      if (b.type === 'r2_bucket') item.bucket = String(b.bucket_name ?? b.bucket ?? '');
      return item;
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

export function assertBindingsMatchConfig(bindings, productionConfig) {
  const vars = productionConfig.vars || {};
  for (const [name, value] of Object.entries(vars)) {
    const found = bindings.find((x) => x.name === name && x.type === 'plain_text');
    assert.equal(found?.text ?? found?.value, value, `binding ${name} 불일치`);
  }
  assert.equal(bindings.filter((x) => x.type === 'plain_text').length, Object.keys(vars).length, 'plain_text binding 개수 불일치');
  for (const r2 of productionConfig.r2_buckets || []) {
    const found = bindings.find((x) => x.name === r2.binding && x.type === 'r2_bucket');
    assert.equal(found?.bucket_name ?? found?.bucket, r2.bucket_name, `R2 binding ${r2.binding} 불일치`);
  }
  assert.equal(bindings.filter((x) => x.type === 'r2_bucket').length, (productionConfig.r2_buckets || []).length, 'R2 binding 개수 불일치');
  assert(bindings.some((x) => x.name === 'MEDIA_SIGNING_SECRET' && x.type === 'secret_text'), 'MEDIA_SIGNING_SECRET 없음');
}

async function readHealth() {
  const response = await fetch(`${HEALTH_URL}?title_revision_probe=${Date.now()}`, {
    headers: { 'Cache-Control': 'no-cache, no-store', Pragma: 'no-cache' },
    redirect: 'error',
  });
  assert(response.ok, `/health HTTP ${response.status}`);
  return response.json();
}

/** PR #2208 점검 B: 배포 전후 동일해야 하는 /health 필드. */
export function healthFields(health) {
  return {
    ok: health?.ok,
    catalogSchemaVersion: health?.catalogSchemaVersion,
    catalogAuthorityMode: health?.catalogAuthorityMode,
    sourceInstalled: health?.catalogWriterFence518?.sourceInstalled,
    canonicalEnabled: health?.catalogWriterFence518?.canonicalEnabled,
  };
}
export function assertHealthExpected(fields) {
  assert.deepEqual(fields, {
    ok: true,
    catalogSchemaVersion: 4,
    catalogAuthorityMode: 'shared-catalog',
    sourceInstalled: true,
    canonicalEnabled: false,
  }, `/health 기대값 불일치: ${JSON.stringify(fields)}`);
}

const summary = (lines) => {
  for (const line of lines) console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.map((l) => `- \`${l}\``).join('\n')}\n`);
};

// ---------------------------------------------------------------------------
// 명령
// ---------------------------------------------------------------------------
/** 활성 OLD 고정 → 모듈 SHA 고정 → 바인딩/런타임 확인 → 패치 → expected 저장. 업로드 없음. */
export async function prepare({ toolingDir, stateDir, env = process.env }) {
  const mode = String(env.MODE || '');
  assert(['dry-run', 'apply'].includes(mode), 'MODE는 dry-run|apply');
  const pinOld = String(env.OLD_VERSION_ID || '').trim();
  const pinSha = String(env.OLD_MODULE_SHA256 || '').trim().toLowerCase();
  const pinPatched = String(env.EXPECTED_PATCHED_SHA256 || '').trim().toLowerCase();
  if (pinOld) assert(/^[0-9a-f-]{36}$/.test(pinOld), 'OLD_VERSION_ID 형식 오류');
  if (pinSha) assert(/^[0-9a-f]{64}$/.test(pinSha), 'OLD_MODULE_SHA256 형식 오류');
  if (pinPatched) assert(/^[0-9a-f]{64}$/.test(pinPatched), 'EXPECTED_PATCHED_SHA256 형식 오류');
  if (mode === 'apply') assert(pinOld && pinSha && pinPatched, 'apply는 OLD 버전 ID·OLD 모듈 SHA-256·패치 후 SHA-256 고정이 모두 필요');

  const cf = client(env);
  const old = await cf.active();
  if (pinOld) assert.equal(old, pinOld, `활성 버전이 고정값과 다름(활성=${old})`);
  const live = await cf.moduleBytes(old);
  const liveSha = sha256(live);
  if (pinSha) assert.equal(liveSha, pinSha, `활성 모듈 SHA-256이 고정값과 다름(실제=${liveSha})`);

  const config = JSON.parse(readFileSync(join(toolingDir, 'cloudflare/media-worker/wrangler.jsonc'), 'utf8'));
  const production = config.env.production;
  const bindings = await cf.bindings();
  assertBindingsMatchConfig(bindings, production);

  const runtime = await cf.runtime(old);
  if (runtime) {
    assert.equal(runtime.compatibility_date, String(config.compatibility_date).slice(0, 10), '활성 compatibility_date가 업로드 설정과 다름');
    assert.deepEqual(runtime.compatibility_flags, [], '활성 compatibility_flags가 비어 있지 않음');
  }

  const health = await readHealth();
  assertHealthExpected(healthFields(health));

  assert(Buffer.from(live.toString('utf8'), 'utf8').equals(live), '활성 모듈이 유효한 UTF-8 왕복이 아님(바이트 보존 불가)');
  const { patched, insertion } = patchCatalogFields(live.toString('utf8'));
  const patchedBytes = Buffer.from(patched, 'utf8');
  const patchedSha = sha256(patchedBytes);
  if (pinPatched) assert.equal(patchedSha, pinPatched, `패치 결과 SHA-256이 고정값과 다름(실제=${patchedSha})`);

  mkdirSync(stateDir, { recursive: true });
  writeFileSync(join(stateDir, 'expected.js'), patchedBytes);
  writeFileSync(join(toolingDir, 'cloudflare/media-worker/src/index.js'), patchedBytes);
  writeFileSync(join(stateDir, 'baseline.json'), `${JSON.stringify({
    old, liveSha, patchedSha, bindings: bindingSnapshot(bindings), health: healthFields(health), runtime,
    healthKeys: Object.keys(health).sort(),
  }, null, 2)}\n`);

  summary([
    `MODE=${mode}`,
    `OLD_ACTIVE_VERSION=${old}`,
    `OLD_MODULE_SHA256=${liveSha}`,
    `OLD_MODULE_BYTES=${live.length}`,
    `PATCH_INSERTION=${insertion}`,
    `EXPECTED_PATCHED_SHA256=${patchedSha}`,
    `EXPECTED_PATCHED_BYTES=${patchedBytes.length}`,
    `RUNTIME_COMPAT=${runtime ? `${runtime.compatibility_date} flags=${runtime.compatibility_flags.length}` : 'UNVERIFIED(API 미제공)'}`,
    `PINS=${pinOld ? 'old ' : ''}${pinSha ? 'oldSha ' : ''}${pinPatched ? 'patchedSha' : ''}`.trim(),
    'PINNED_ACTIVE_SOURCE_AND_TITLE_REVISION_PATCH=PASS',
  ]);
}

/** wrangler --no-bundle dry-run 산출물이 expected 와 바이트 동일한지. */
export function verifyBuild({ toolingDir, stateDir }) {
  const expected = readFileSync(join(stateDir, 'expected.js'));
  const actual = readFileSync(join(toolingDir, 'cloudflare/media-worker/.release-system/production/bundle/index.js'));
  assert.equal(sha256(actual), sha256(expected), '빌드 산출물이 승인된 패치와 다름');
  console.log(`EXACT_PATCH=PASS build sha256=${sha256(actual)}`);
}

/** 업로드(또는 활성) 버전의 모듈이 expected 와 바이트 동일한지. */
export async function verifyVersion({ stateDir, versionId, env = process.env }) {
  assert(/^[0-9a-f-]{36}$/.test(versionId), '버전 ID 형식 오류');
  const expected = readFileSync(join(stateDir, 'expected.js'));
  const actual = await client(env).moduleBytes(versionId);
  assert.equal(sha256(actual), sha256(expected), '버전 모듈이 승인된 패치와 다름');
  console.log(`EXACT_PATCH=PASS version sha256=${sha256(actual)}`);
  // 활성화 전에 업로드 버전의 비시크릿 바인딩(평문·R2)이 배포 전 활성 바인딩과 같은지 확인한다.
  const baseline = JSON.parse(readFileSync(join(stateDir, 'baseline.json'), 'utf8'));
  const list = await client(env).versionBindings(versionId);
  if (!list) {
    console.log('VERSION_BINDINGS=UNVERIFIED(API 미제공 — 활성화 후 점검 A에서 확인)');
    return;
  }
  const keep = (items) => items.filter((b) => b.type === 'plain_text' || b.type === 'r2_bucket');
  assert.deepEqual(keep(bindingSnapshot(list)), keep(baseline.bindings), '업로드 버전의 바인딩이 활성 버전과 다름(활성화 전 중단)');
  console.log('VERSION_BINDINGS=PASS(plain_text,r2_bucket)');
}

/** PR #2208 읽기 전용 점검 A·B·C. label=BASELINE(dry-run) | POST(apply). */
export async function postcheck({ stateDir, expectVersion, expectModule, label, env = process.env }) {
  assert(/^[0-9a-f-]{36}$/.test(expectVersion), '기대 버전 ID 형식 오류');
  const baseline = JSON.parse(readFileSync(join(stateDir, 'baseline.json'), 'utf8'));
  const cf = client(env);
  // A: 활성 버전·모듈 바이트·바인딩 불변
  assert.equal(await cf.active(), expectVersion, 'A: 활성 버전이 기대와 다름');
  const bytes = await cf.moduleBytes(expectVersion);
  const expectedSha = expectModule === 'old' ? baseline.liveSha : baseline.patchedSha;
  assert.equal(sha256(bytes), expectedSha, 'A: 활성 모듈 SHA-256이 기대와 다름');
  assert.deepEqual(bindingSnapshot(await cf.bindings()), baseline.bindings, 'A: 바인딩이 배포 전과 다름');
  const runtime = await cf.runtime(expectVersion);
  if (runtime && baseline.runtime) assert.deepEqual(runtime, baseline.runtime, 'A: script_runtime이 배포 전과 다름');
  console.log(`CHECK_A_${label}=PASS version=${expectVersion} module=${expectModule} sha256=${sha256(bytes)}`);
  // B: /health 배포 전과 동일
  const health = await readHealth();
  const fields = healthFields(health);
  assertHealthExpected(fields);
  assert.deepEqual(fields, baseline.health, 'B: /health 필드가 배포 전과 다름');
  const keys = Object.keys(health).sort();
  const same = JSON.stringify(keys) === JSON.stringify(baseline.healthKeys);
  console.log(`CHECK_B_${label}=PASS healthTopLevelKeys=${same ? 'same' : 'CHANGED(참고)'}`);
  // C: 비인증 Catalog GET = 401
  const response = await fetch(CATALOG_URL, { headers: { 'Cache-Control': 'no-cache, no-store' }, redirect: 'error' });
  await response.arrayBuffer();
  assert.equal(response.status, 401, `C: 비인증 Catalog GET이 401이 아님(${response.status})`);
  console.log(`CHECK_C_${label}=PASS unauthenticatedCatalogGet=401`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `- \`CHECK_A/B/C_${label}=PASS version=${expectVersion} module=${expectModule}\`\n`);
  }
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  const [a, b, c, d] = args;
  if (command === 'prepare') await prepare({ toolingDir: a, stateDir: b });
  else if (command === 'verify-build') verifyBuild({ toolingDir: a, stateDir: b });
  else if (command === 'verify-version') await verifyVersion({ stateDir: a, versionId: b });
  else if (command === 'postcheck') await postcheck({ stateDir: a, expectVersion: b, expectModule: c, label: d });
  else if (command === 'active') console.log(await client().active());
  else throw new Error('usage: prepare <tooling> <state> | verify-build <tooling> <state> | verify-version <state> <id> | postcheck <state> <id> <old|new> <label> | active');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    // 메시지에는 토큰이 들어가지 않는다(헤더로만 사용). 스택은 출력하지 않는다.
    console.error(`FAIL: ${String(error?.message || error)}`);
    process.exit(1);
  });
}
