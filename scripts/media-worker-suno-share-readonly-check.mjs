// #1604 soridraw-media 읽기 전용 확인. DOCS/SUNO_SHARE_READONLY_CHECK.md
// 승인된 Cloudflare GET 6건을 정해진 순서로 각 1회만 보낸다. 재시도·추가 조회·쓰기 없음.
// binding 값·secret·모듈 원문·응답 원문은 출력하지 않는다.
//
// 사용: node scripts/media-worker-suno-share-readonly-check.mjs <guard|check>
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import {
  ENVIRONMENT, OLD_VERSION, Stop, UPLOAD_MESSAGE, WORKER,
  assertBindings, assertManifestComplete, assertSettings, loadManifest,
} from './media-worker-suno-share-deploy.mjs';
import { sha256 } from './media-worker-suno-share-exact-patch.mjs';

export const CANDIDATE_VERSION = '014c0c06-8bae-484b-8854-92047f5d1a13';
export const OLD_SHA256 = '8f1032cb689926b351db713cb60d7f196c5db6b9f010bf050169fe78b9c7a322';
export const CANDIDATE_SHA256 = '775f90be00e89c45a279a23eb5d1da0cae69b5f36c0bdac265a9eb2e7ada2f93';
export const PINS = { oldSha: OLD_SHA256, candidateSha: CANDIDATE_SHA256 };

/** 승인된 조회 전부. /accounts/{account_id} 뒤의 경로이며 순서대로 각 1회. */
export const PATHS = Object.freeze([
  `/workers/scripts/${WORKER}/deployments`,
  `/workers/scripts/${WORKER}/versions`,
  `/workers/workers/${WORKER}/versions/${CANDIDATE_VERSION}?include=modules`,
  `/workers/workers/${WORKER}/versions/${OLD_VERSION}?include=modules`,
  `/workers/scripts/${WORKER}/versions/${CANDIDATE_VERSION}`,
  `/workers/scripts/${WORKER}/settings`,
]);

const ANNOTATION_VALUES = ['workers/message', 'workers/tag', 'workers/triggered_by'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const must = (condition, message) => { if (!condition) throw new Stop(message); };
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const kind = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);

/**
 * Cloudflare 로 나가는 유일한 통로. GET 이 아니거나, 본문이 있거나, 승인 목록의 다음 URL 이 아니면
 * 네트워크에 닿기 전에 중단한다. 한 번 쓴 항목은 다시 쓸 수 없다.
 */
export function getOnlyFetch(fetchImpl, account) {
  const remaining = PATHS.map((path) => `https://api.cloudflare.com/client/v4/accounts/${account}${path}`);
  let count = 0;
  const call = async (url, init = {}) => {
    must(init.method === 'GET', 'GET 외 메서드 차단');
    must(init.body === undefined, '요청 본문 차단');
    must(remaining.length > 0 && url === remaining[0], '승인 목록에 없는 조회(또는 순서·횟수 위반) 차단');
    remaining.shift();
    count += 1;
    return fetchImpl(url, { ...init, redirect: 'error' });
  };
  call.count = () => count;
  return call;
}

/** 출력용 문자열 정리: 알려진 비밀·URL·이메일·긴 토큰형 문자열·제어 문자를 지우고 길이를 제한한다. */
export function safeText(value, secrets = []) {
  if (value === undefined) return '(생략)';
  if (typeof value !== 'string') return `(${kind(value)} 타입 — 출력 안 함)`;
  let text = value;
  for (const secret of secrets.filter(Boolean)) text = text.split(secret).join('[REDACTED]');
  text = text
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ')
    .replace(/[a-z][a-z0-9+.-]*:\/\/\S+/gi, '[URL]')
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[EMAIL]')
    .replace(/\bbearer\s+\S+/gi, '[REDACTED]')
    .replace(/[A-Za-z0-9+/=_.-]{24,}/g, (m) => (UUID.test(m) ? m : '[REDACTED]'))
    .replace(/::/g, ': :');
  return JSON.stringify(text.length > 200 ? `${text.slice(0, 200)}…` : text);
}

/** 키·binding 이름·모듈 이름용. 예상한 문자 밖이면 그대로 내보내지 않는다. */
const safeName = (name, secrets) => (typeof name === 'string' && /^[\w./-]{1,64}$/.test(name)
  && !secrets.some((s) => s && name.includes(s)) ? name : '[비표준 이름]');

// ---------------------------------------------------------------------------
// check: 6건 조회와 판정
// ---------------------------------------------------------------------------
export async function check({ env = process.env, fetchImpl = fetch, log = console.log, pins = PINS, manifest = loadManifest() } = {}) {
  assertManifestComplete(manifest);
  const token = String(env.CLOUDFLARE_API_TOKEN || '').trim();
  const account = String(env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  must(token, 'CLOUDFLARE_API_TOKEN 필요');
  must(/^[0-9a-f]{32}$/.test(account), 'CLOUDFLARE_ACCOUNT_ID 형식 오류');
  const secrets = [token, account];
  const guarded = getOnlyFetch(fetchImpl, account);
  const get = async (index) => {
    const label = `GET ${index + 1}/${PATHS.length}`;
    const response = await guarded(`https://api.cloudflare.com/client/v4/accounts/${account}${PATHS[index]}`,
      { method: 'GET', headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
    must(response.ok, `${label} -> HTTP ${response.status}`);
    const json = await response.json();
    must(json?.success === true && isObject(json.result), `${label} 결과 없음`);
    log(`${label} OK ${PATHS[index]}`);
    return json.result;
  };

  /**
   * annotations 키 목록과 승인된 세 값만 출력한다. 객체가 아니거나 세 키가 문자열이 아니면 중단.
   * candidate(후보 버전 응답)는 모르는 키와, 명시된 message 가 승인 업로드 문구가 아닌 것도 중단한다.
   */
  const annotations = (source, value, { candidate = false } = {}) => {
    if (value === undefined) { log(`ANNOTATIONS ${source}: (생략)`); return {}; }
    must(isObject(value), `미확인: ${source} annotations 형식 오류(${kind(value)})`);
    log(`ANNOTATIONS ${source} keys=[${Object.keys(value).map((k) => safeName(k, secrets)).sort()}]`);
    for (const key of ANNOTATION_VALUES) {
      if (Object.hasOwn(value, key)) log(`ANNOTATIONS ${source} ${key}=${safeText(value[key], secrets)}`);
    }
    for (const key of ANNOTATION_VALUES) {
      if (!Object.hasOwn(value, key)) continue;
      must(typeof value[key] === 'string' && (key !== 'workers/triggered_by' || value[key].trim() !== ''),
        `미확인: ${source} annotations.${key} 타입 오류(${kind(value[key])})`);
    }
    if (candidate) {
      must(Object.keys(value).every((k) => ANNOTATION_VALUES.includes(k)), `미확인: ${source} annotations 예상 밖 키`);
      must(!Object.hasOwn(value, 'workers/message') || value['workers/message'] === UPLOAD_MESSAGE,
        `${source} annotations.workers/message 가 승인 업로드 문구가 아님`);
    }
    return value;
  };
  const bindingEvidence = (source, list) => {
    must(Array.isArray(list), `미확인: ${source} binding 목록 없음`);
    log(`BINDINGS ${source} [${list.map((b) => `${safeName(b?.name, secrets)}:${safeName(b?.type, secrets)}`).sort()}]`);
  };
  /** 있는 값은 매니페스트와 같아야 한다. 생략은 그대로 출력만 한다(flags 는 6번 settings 의 명시 [] 로 확정). */
  const compatibility = (source, value) => {
    const { compatibility_date: date, compatibility_flags: flags } = value;
    log(`RUNTIME ${source} date=${safeText(date, secrets)} flags=${Array.isArray(flags) ? `[${flags.map((f) => safeName(f, secrets))}]` : flags === undefined ? '(생략)' : `(${kind(flags)})`}`);
    if (Object.hasOwn(value, 'compatibility_date')) must(date === manifest.compatibility_date, `${source} compatibility_date 불일치`);
    if (Object.hasOwn(value, 'compatibility_flags')) {
      must(Array.isArray(flags) && flags.every((f) => typeof f === 'string') && isDeepStrictEqual([...flags].sort(), manifest.compatibility_flags),
        `${source} compatibility_flags 불일치`);
    }
  };
  const modules = (source, v, id, expectedSha, options) => {
    must(v.id === id, `${source} 버전 응답 ID 불일치`);
    const found = annotations(source, v.annotations, options);
    must(v.main_module === manifest.main_module && Array.isArray(v.modules)
      && isDeepStrictEqual(v.modules.map((m) => m?.name).sort(), manifest.modules), `${source} 모듈 목록 불일치`);
    const content = v.modules[0].content_base64;
    must(typeof content === 'string' && content, `미확인: ${source} 모듈 내용 없음`);
    const actual = sha256(Buffer.from(content, 'base64'));
    log(`MODULE ${source} name=${manifest.main_module} sha256=${actual}`);
    must(actual === expectedSha, `${source} 모듈 SHA-256 불일치`);
    compatibility(source, v);
    return found;
  };

  try {
    // 1. 활성 배포
    const deployed = (await get(0)).deployments?.[0]?.versions;
    must(Array.isArray(deployed) && deployed.length > 0, '미확인: 활성 배포 정보 없음');
    log(`ACTIVE [${deployed.map((v) => `${safeText(v?.version_id, secrets)}@${Number(v?.percentage)}`)}]`);
    must(deployed.length === 1 && deployed[0].version_id === OLD_VERSION && deployed[0].percentage === 100, 'OLD 단일 100% 아님');
    log('VERDICT OLD_SOLE_ACTIVE=PASS CANDIDATE_INACTIVE=PASS');

    // 2. 버전 목록(1페이지). 문서상 첫 항목이 최신이며 number 로도 확인한다.
    const items = (await get(1)).items;
    must(Array.isArray(items) && items.length > 0 && items.every((v) => Number.isInteger(v?.number) && typeof v.id === 'string'), '미확인: 버전 목록 형식');
    log(`LATEST_VERSION id=${safeText(items[0].id, secrets)} number=${items[0].number}`);
    // 첫 항목이 후보이고 나머지는 다른 ID 이며 번호가 모두 더 작아야 한다(동률은 중단).
    const [first, ...rest] = items;
    must(first.id === CANDIDATE_VERSION && rest.every((v) => v.id !== CANDIDATE_VERSION && v.number < first.number),
      '후보가 유일한 최신 업로드가 아님');
    log('VERDICT CANDIDATE_LATEST=PASS');

    // 3·4. 모듈 SHA 와 버전 annotations
    const candidate = await get(2);
    const candidateNotes = modules('candidate-modules', candidate, CANDIDATE_VERSION, pins.candidateSha, { candidate: true });
    must(candidate.annotations !== undefined, '미확인: candidate-modules annotations 없음');
    // 모듈 응답에 있는 번호·binding 은 다른 응답·매니페스트와 모순되면 중단한다(생략은 허용).
    must(candidate.number === undefined || candidate.number === first.number, 'candidate-modules number 가 버전 목록과 모순');
    if (candidate.bindings !== undefined) {
      bindingEvidence('candidate-modules', candidate.bindings);
      const pairs = (list) => list.map((b) => `${b?.name}:${b?.type}`).sort();
      must(isDeepStrictEqual(pairs(candidate.bindings), pairs(manifest.bindings))
        && manifest.bindings.every((e) => {
          const b = candidate.bindings.find((x) => x.name === e.name);
          return ['text', 'bucket_name'].every((k) => b[k] === undefined || b[k] === e[k]);
        }), 'candidate-modules binding 모순');
    }
    log('VERDICT CANDIDATE_SHA=PASS');
    const oldNotes = modules('old-modules', await get(3), OLD_VERSION, pins.oldSha);
    log('VERDICT OLD_SHA=PASS');
    // 업로드 문구는 버전 고유 값이 아니다. OLD 에도 있으면 settings 가 어느 버전의 값인지 가릴 수 없다.
    must(oldNotes['workers/message'] !== UPLOAD_MESSAGE, '귀속 불명확: OLD 버전에도 승인 업로드 문구가 있음');

    // 5. 후보 binding·runtime
    const version = await get(4);
    must(version.id === CANDIDATE_VERSION, 'candidate-version 버전 응답 ID 불일치');
    const versionNotes = annotations('candidate-version', version.annotations, { candidate: true });
    // 두 후보 응답에 모두 명시된 값이 다르면 모순이다. 한쪽 생략은 모순이 아니다.
    for (const key of ANNOTATION_VALUES) {
      must(!Object.hasOwn(versionNotes, key) || !Object.hasOwn(candidateNotes, key) || versionNotes[key] === candidateNotes[key],
        `후보 응답 간 annotations.${key} 모순`);
    }
    // settings 대조에는 두 후보 응답에 명시된 키를 합쳐 쓴다(한쪽에만 있는 tag 도 포함).
    const boundNotes = { ...versionNotes, ...candidateNotes };
    must(boundNotes['workers/message'] === UPLOAD_MESSAGE, '미확인: 후보 annotations.workers/message 없음');
    const resources = version.resources || {};
    bindingEvidence('candidate-version', resources.bindings);
    assertBindings(resources.bindings, manifest, 'candidate-version');
    must(isObject(resources.script_runtime) && typeof resources.script_runtime.compatibility_date === 'string', '미확인: candidate-version runtime');
    compatibility('candidate-version', resources.script_runtime);
    log('VERDICT CANDIDATE_BINDINGS=PASS CANDIDATE_RUNTIME=PASS');

    // 6. 현재 settings
    const settings = await get(5);
    const settingsNotes = annotations('settings', settings.annotations);
    bindingEvidence('settings', settings.bindings);
    compatibility('settings', settings);
    assertSettings(settings, manifest);
    log('VERDICT SETTINGS_BINDINGS_RUNTIME=PASS');

    // 여기까지는 수집 성공. 재사용 적합은 settings 가 후보 기록에만 결속될 때만 인정한다(#2361 과 같은 기준).
    log(`COLLECTION=COMPLETE calls=${guarded.count()}`);
    const pick = (notes) => ANNOTATION_VALUES.map((k) => notes[k]);
    const same = (notes) => isDeepStrictEqual(pick(settingsNotes), pick(notes));
    // 병합만 보면 모듈 응답의 누락이 가려진다. 모듈 원본과 병합본 모두 settings 와 같아야 한다(#2361).
    const match = same(candidateNotes) && same(boundNotes) ? 'CANDIDATE' : same(oldNotes) ? 'OLD' : 'NEITHER';
    const known = Object.keys(settingsNotes).every((k) => ANNOTATION_VALUES.includes(k));
    log(`EVIDENCE SETTINGS_ANNOTATIONS_MATCH=${match} SETTINGS_UNKNOWN_KEYS=${known ? 'NO' : 'YES'}`);
    const eligible = match === 'CANDIDATE' && known;
    log(`REUSE_ELIGIBLE=${eligible ? 'YES' : 'NO'}`);
    must(eligible, 'settings 가 후보 버전에만 결속된다고 확인할 수 없음 — 재사용 차단');
    log(`READONLY_CHECK=PASS calls=${guarded.count()}`);
  } catch (error) {
    log(`READONLY_CHECK=STOP calls=${guarded.count()} (추가 호출 없음)`);
    throw error;
  }
}

// ---------------------------------------------------------------------------
// guard: Cloudflare 토큰 없이 실행 조건 확인 (GitHub API GET 만)
// ---------------------------------------------------------------------------
function assertRunContext(env) {
  must(env.GITHUB_REF === 'refs/heads/main', 'main 이 아닌 ref 에서는 실행 불가');
  must(env.GITHUB_RUN_ATTEMPT === '1', '재실행 불가(조회는 1회) — 새 승인 필요');
}

export async function guard({ env = process.env, fetchImpl = fetch, log = console.log } = {}) {
  assertRunContext(env);
  const repo = String(env.GITHUB_REPOSITORY || '');
  must(/^[\w.-]+\/[\w.-]+$/.test(repo) && env.GITHUB_TOKEN, 'GITHUB_REPOSITORY/GITHUB_TOKEN 필요');
  const get = async (path) => {
    const response = await fetchImpl(`https://api.github.com/repos/${repo}${path}`, { method: 'GET', redirect: 'error', headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json' } });
    must(response.ok, `GitHub GET ${path} -> HTTP ${response.status}`);
    return response.json();
  };
  // environment 는 없으면 보호 없이 자동 생성되므로 사람 승인 gate 가 실제로 있는지 확인한다.
  const environment = await get(`/environments/${ENVIRONMENT}`);
  must(environment.protection_rules?.some((r) => r.type === 'required_reviewers' && r.reviewers?.length > 0), 'environment 에 필수 승인자가 없음');
  must(environment.deployment_branch_policy?.custom_branch_policies === true, 'environment 배포 브랜치가 지정 방식이 아님');
  const policies = await get(`/environments/${ENVIRONMENT}/deployment-branch-policies`);
  must(policies.total_count === 1 && Array.isArray(policies.branch_policies) && policies.branch_policies.length === 1
    && policies.branch_policies[0]?.type === 'branch' && policies.branch_policies[0].name === 'main',
  'environment 배포 브랜치가 main 단독이 아니거나 type·전체 건수 미확인');
  log('GUARD=PASS');
}

async function main() {
  const [command] = process.argv.slice(2);
  if (command === 'guard') return guard();
  if (command === 'check') { assertRunContext(process.env); return check(); }
  throw new Stop('usage: <guard|check>');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    // Stop 메시지에는 토큰·binding 값이 없다. 그 밖의 예외는 종류만 출력한다.
    console.error(`FAIL: ${error instanceof Stop ? error.message : error?.name || 'Error'}`);
    process.exit(1);
  });
}
