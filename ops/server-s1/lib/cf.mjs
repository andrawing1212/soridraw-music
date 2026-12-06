// SORIDRAW 서버 연결 S1 공통 Cloudflare 헬퍼.
// 기본은 GET 전용이다. 쓰기(POST)는 호출자가 명시한 승인 문구가 환경변수와
// 정확히 일치할 때만 허용한다. 비밀 값(secret_text)은 절대 출력하지 않는다.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

export const ACCOUNT_ID = String(process.env.CLOUDFLARE_ACCOUNT_ID || 'e1a30fc9ef497fda1d34f4ab3dc1da45').trim();
export const API_ROOT = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/workers`;
export const WORKERS_DEV = 'andrawing1212.workers.dev';

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function token() {
  const value = String(process.env.CLOUDFLARE_API_TOKEN || process.env.CF_TOKEN || '').trim();
  if (!value) throw new Error('CLOUDFLARE_API_TOKEN(또는 CF_TOKEN)이 필요합니다. 읽기 단계는 Workers Scripts:Read 권한만으로 충분합니다.');
  return value;
}

export function outDir(label) {
  const dir = process.env.S1_OUT_DIR || join(tmpdir(), 'soridraw-s1', `${label}-${new Date().toISOString().replace(/[:.]/g, '-')}`);
  mkdirSync(dir, {recursive: true});
  return dir;
}

export function save(dir, name, value) {
  const path = join(dir, name);
  writeFileSync(path, typeof value === 'string' || Buffer.isBuffer(value) ? value : `${JSON.stringify(value, null, 2)}\n`);
  return path;
}

let writeApproval = null;
// 쓰기를 허용하려면 스크립트가 requireApproval()을 먼저 통과해야 한다.
export function requireApproval(expected) {
  const actual = String(process.env.S1_APPROVAL || '');
  assert.equal(actual, expected, `쓰기 단계 승인 문구 불일치: S1_APPROVAL=${expected} 가 필요합니다.`);
  writeApproval = expected;
}

export async function cf(path, body) {
  if (body !== undefined) assert(writeApproval, 'CF_WRITE_WITHOUT_APPROVAL');
  const response = await fetch(API_ROOT + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json', Accept: 'application/json'},
    redirect: 'error',
    signal: AbortSignal.timeout(45_000),
    ...(body === undefined ? {} : {body: JSON.stringify(body)}),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || json?.success !== true) {
    throw new Error(`CF_HTTP_${response.status} ${path} ${JSON.stringify(json?.errors?.map((x) => x.code) || [])}`);
  }
  return json.result;
}

export const sortTraffic = (versions) => (versions || [])
  .map((x) => ({version_id: x.version_id, percentage: Number(x.percentage)}))
  .sort((a, b) => a.version_id.localeCompare(b.version_id));
export const single = (id) => [{version_id: id, percentage: 100}];

export async function deployment(worker) {
  const row = (await cf(`/scripts/${worker}/deployments?per_page=1`)).deployments?.[0];
  assert(row && typeof row.id === 'string', `${worker}: 활성 deployment 없음`);
  return row;
}

export async function activeVersionId(worker) {
  const traffic = sortTraffic((await deployment(worker)).versions);
  assert(traffic.length === 1 && traffic[0].percentage === 100,
    `${worker}: 단일 100% 활성 버전이 아님(점진 배포 진행 중?) ${JSON.stringify(traffic)}`);
  return traffic[0].version_id;
}

// 활성 버전의 모듈 바이트와 bindings를 그대로 가져온다(= 라이브 기준).
export async function snapshot(worker, versionId) {
  const [meta, bundle] = await Promise.all([
    cf(`/scripts/${worker}/versions/${versionId}`),
    cf(`/workers/${worker}/versions/${versionId}?include=modules`),
  ]);
  assert.equal(meta.id, versionId);
  assert.equal(bundle.id, versionId);
  const bindings = meta.resources?.bindings;
  const runtime = meta.resources?.script_runtime;
  const modules = bundle.modules;
  assert(Array.isArray(bindings) && Array.isArray(modules) && runtime, `${worker}: 버전 스냅샷 불완전`);
  assert.equal(new Set(bindings.map((x) => x.name)).size, bindings.length, 'BINDING_NAME_DUPLICATE');
  assert.equal(new Set(modules.map((x) => x.name)).size, modules.length, 'MODULE_NAME_DUPLICATE');
  return {versionId, bindings, runtime, modules, mainModule: bundle.main_module || meta.main_module || runtime.main_module};
}

export const moduleBytes = (module) => Buffer.from(String(module?.content_base64 || ''), 'base64');
export const moduleInventory = (modules) => modules.map((m) => [m.name, sha256(moduleBytes(m))]).sort();

// 비밀 값은 제거하고 이름·종류·비밀이 아닌 값만 남긴다.
export function redactBindings(bindings) {
  return bindings.map((b) => {
    const row = {name: b.name, type: b.type};
    if (b.type === 'plain_text') row.text = b.text ?? b.value;
    if (b.type === 'json') row.json = b.json;
    if (b.type === 'r2_bucket') row.bucket_name = b.bucket_name;
    if (b.type === 'd1') row.id = b.id || b.database_id || b.uuid;
    if (b.type === 'durable_object_namespace') row.class_name = b.class_name;
    return row;
  }).sort((a, b) => a.name.localeCompare(b.name));
}

export const binding = (bindings, name) => bindings.find((x) => x.name === name);
export const plainValue = (bindings, name) => {
  const row = binding(bindings, name);
  return row ? String(row.text ?? row.value ?? '') : undefined;
};
