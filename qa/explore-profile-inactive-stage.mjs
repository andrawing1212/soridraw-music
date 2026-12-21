// #1603. 12/15 stage 54ef6cf34 + activation inventory c52e2b961.
// Only the production core may change. Never execute downloaded JS.
import { spawnSync, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual as equal } from 'node:util';
import { ACTIVE_466_PROFILES } from './server-466-like-count-stage-pins.mjs';
import { rewriteActive } from './explore-profile-active-anchors.mjs';

const profile = ACTIVE_466_PROFILES.production;
const plan = JSON.parse(readFileSync('scripts/app511-pinned-release-plan.json', 'utf8')).plan.production;
const deployment = '0490582f-b454-4133-ab39-4b3644ff3925';
const version = '227e329c-a1e2-40fb-b7c9-116a490ab3c2';
const coreHash = '4155a8afc7dba4293faa3c40f9e35aba382add0f391374214a8288c09e62e4ed';
const inventoryHash = '0634f388aea960f2a992f84ab2fbdd8cd005e1127e1471c4251e7892345663fd';
const worker = 'soridraw-explore-api';
const script = '/scripts/' + worker;
const versions = '/workers/' + worker + '/versions';
const inactive = versions + '?deploy=false';
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const byName = (a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
class Hold extends Error {}
function check(ok, code) { if (!ok) throw new Hold(code); }

// Read the reviewed Git blobs, never a mutable branch or an operator-supplied patch.
// #2144 and #2146 must be reproduced exactly, including everything outside the edits.
function reference(id) {
  const bytes = execFileSync('git', ['cat-file', 'blob', id], {
    maxBuffer: 4000000, env: { ...process.env, CLOUDFLARE_API_TOKEN: undefined }, stdio: ['ignore', 'pipe', 'ignore'],
  });
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}
const nickname = '// SORIDRAW_PROFILE_NICKNAME_ONLY_097_20261222';
const media = '// SORIDRAW_PROFILE_MEDIA_PRIVATE_SAFE_098_20261222';
const update = 'async function handleMyProfileUpdate(';
const upload = 'async function handleProfileMediaUpload(';
const batch = 'async function handleProfileMediaBatchUpload248(';
const get = 'async function handleProfileMediaGet(';
const endUpdate = '  if (!nickname || nickname.length > 40) {';
const endUpload = '__name(handleProfileMediaUpload, "handleProfileMediaUpload");';

function unique(text, anchor) {
  const index = text.indexOf(anchor);
  check(index >= 0 && index === text.lastIndexOf(anchor), 'ANCHOR_MISSING_OR_AMBIGUOUS');
  return index;
}
function span(text, start, end) {
  const from = unique(text, start);
  const to = unique(text, end);
  check(from < to, 'ANCHOR_ORDER');
  return text.slice(from, to);
}
function replaceOnce(text, before, after) {
  unique(text, before);
  return text.replace(before, () => after);
}

function reviewedDeltas() {
  const base = reference('8f800e685b30a035dfc50dabe11db131bf638a22');
  const v97 = reference('e0503a4ec5ee28602e0a1b2b030e2b166f454562');
  const v98 = reference('95f2d4d774fce2a7ea349fdbda52302e7e673881');
  const nickStart = '\n' + nickname + '\n';
  const mediaStart = '\n' + media + '\n';
  const step97 = text => replaceOnce(text, span(base, '\n' + update, endUpdate), span(v97, nickStart, endUpdate));
  function step98(text) {
    text = replaceOnce(text, span(v97, nickStart, update), span(v98, nickStart, update));
    text = replaceOnce(text, span(v97, '\n' + upload, endUpload), span(v98, mediaStart, endUpload));
    return replaceOnce(text, span(v97, batch, get), span(v98, batch, get));
  }
  check(step97(base) === v97 && step98(v97) === v98, 'REFERENCE_DELTA');
  return { step97, step98, v98 };
}

function checkUnpatched(source) {
  for (const marker of [nickname.slice(3), media.slice(3), 'handleMyProfileNicknameOnly097', 'ensureOwnProfileRowForMedia098']) {
    check(!source.includes(marker), 'ALREADY_PATCHED');
  }
  for (const anchor of [update, endUpdate, upload, endUpload, batch, get]) unique(source, anchor);
}

function checkedModule(patched) {
  const syntax = spawnSync(process.execPath, ['--input-type=module', '--check'], {
    input: patched, env: {}, stdio: ['pipe', 'ignore', 'ignore'], timeout: 15000,
  });
  check(syntax.status === 0, 'CORE_SYNTAX');
  return patched;
}

export function patchCore(source) {
  const { step97, step98 } = reviewedDeltas();
  checkUnpatched(source);
  return checkedModule(step98(step97(source)));
}

export function patchActiveCore(source) {
  checkUnpatched(source);
  const curated = 'const serverCuratedLike466 = (() => {';
  unique(source, curated);
  const { v98 } = reviewedDeltas();
  const patched = rewriteActive(source, v98, check);
  unique(patched, curated);
  return checkedModule(patched);
}

export function compose(modules) {
  const inventory = modules.map(m => ({ name: m.name, sha256: sha(Buffer.from(m.content_base64, 'base64')) })).sort(byName);
  const expected = profile.inventory.map(m => m.name === profile.coreModule ? { ...m, sha256: coreHash } : m);
  check(equal(inventory, expected) && sha(JSON.stringify(inventory)) === inventoryHash, 'ACTIVE_INVENTORY');
  return modules.map(m => {
    if (m.name !== profile.coreModule) return m;
    const bytes = Buffer.from(m.content_base64, 'base64');
    const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    check(bytes.length === 2472603 && bytes.equals(Buffer.from(source)), 'CORE_466');
    const output = Buffer.from(patchActiveCore(source));
    console.log('PROFILE_CORE_SHA256', coreHash, sha(output));
    return { ...m, content_base64: output.toString('base64') };
  });
}

function normalize(bindings) {
  check(Array.isArray(bindings) && bindings.length === plan.inheritedBindings, 'BINDING_COUNT');
  const sorted = bindings.map(b => {
    const item = { ...b };
    if (item.type === 'd1') {
      const ids = [item.id, item.database_id, item.uuid].filter(x => x !== undefined);
      check(ids.length && ids.every(id => id === ids[0]), 'D1_BINDING');
      item.id = ids[0];
      delete item.database_id;
      delete item.uuid;
    }
    if (item.type === 'plain_text' && item.value !== undefined) {
      check(item.text === undefined || item.text === item.value, 'TEXT_BINDING');
      item.text = item.value;
      delete item.value;
    }
    return item;
  }).sort(byName);
  const names = plan.proposedBindings.filter(b => b.type === 'inherit').map(b => b.name).sort();
  check(equal(sorted.map(b => b.name), names), 'BINDING_NAMES');
  for (const name of ['SORIDRAW_CURATED_SHARED_V466', 'SORIDRAW_CURATED_ALL_WRITERS_READY466']) {
    const flag = sorted.find(b => b.name === name);
    check(flag?.type === 'plain_text' && ['0', '1'].includes(flag.text), 'FLAG_METADATA');
  }
  return sorted;
}

async function active(get) {
  const list = await get(script + '/deployments?per_page=1');
  const row = list.deployments?.[0];
  function verify(item) {
    check(item?.id === deployment && Array.isArray(item.versions) && item.versions.length === 1 &&
      item.versions[0]?.version_id === version && item.versions[0].percentage === 100, 'ACTIVE_DRIFT');
  }
  verify(row);
  const detail = await get(script + '/deployments/' + deployment);
  verify(detail);
  check(equal(row.annotations ?? {}, detail.annotations ?? {}), 'DEPLOYMENT_ANNOTATIONS');
}

async function snapshot(get, id) {
  const meta = await get(script + '/versions/' + id);
  const bundle = await get(versions + '/' + id + '?include=modules');
  check(meta.id === id && bundle.id === id && bundle.main_module === profile.mainModule, 'SNAPSHOT_ID_OR_MAIN');
  const { bindings, script_runtime: runtime, script: handlers } = meta.resources;
  check(runtime.compatibility_date === plan.compatibilityDate &&
    equal(runtime.compatibility_flags ?? [], plan.compatibilityFlags), 'COMPATIBILITY');
  check(Array.isArray(handlers.named_handlers) && Object.hasOwn(handlers, 'handlers'), 'HANDLERS');
  check(Array.isArray(bundle.modules) && bundle.modules.length === profile.totalModules, 'MODULE_COUNT');
  const modules = bundle.modules.map(({ name, content_type, content_base64 }) => {
    check(content_type === 'application/javascript+module' && typeof content_base64 === 'string' &&
      content_base64.length > 0 && content_base64.length <= 28 * 1024 * 1024 &&
      Buffer.from(content_base64, 'base64').toString('base64') === content_base64, 'MODULE_ENCODING');
    return { name, content_type, content_base64 };
  }).sort(byName);
  check(equal(modules.map(m => m.name), profile.inventory.map(m => m.name)), 'MODULE_NAMES');
  return { modules, runtime, bindings: normalize(bindings), named: handlers.named_handlers, handlers: handlers.handlers };
}

async function verifySettings(get, original) {
  check(equal(normalize((await get(script + '/settings')).bindings), original.bindings), 'LIVE_BINDINGS');
  const schedules = await get(script + '/schedules');
  const rows = Array.isArray(schedules) ? schedules : schedules.schedules;
  check(Array.isArray(rows) && equal(rows.map(s => typeof s === 'string' ? s : s.cron).sort(), plan.schedules), 'SCHEDULES');
  const listed = await get(script + '/versions?per_page=100');
  const items = Array.isArray(listed) ? listed : listed.items ?? listed.versions;
  const index = items.findIndex(x => x.id === version);
  check(index >= 0 && index < 99, 'RESTORE_RETENTION');
}

async function verifyUrlsDisabled(get) {
  // https://developers.cloudflare.com/api/workers/methods/get/
  // Version URL(previews)은 명시적 false여야 한다. workers.dev 서브도메인(enabled)은 명시적 true만 허용한다.
  // 이름 불일치, previews_enabled !== false, enabled !== true(false·누락·타입 오류)는 모두 HOLD.
  const info = await get('/workers/' + worker);
  check(info?.name === worker, 'WORKER_NAME');
  check(info.subdomain?.previews_enabled === false, 'PREVIEWS_ENABLED_OR_UNKNOWN');
  check(info.subdomain.enabled === true, 'SUBDOMAIN_STATE_UNKNOWN');
}

async function verifyMain(token, sha) {
  const response = await fetch('https://api.github.com/repos/andrawing1212/soridraw-music/git/ref/heads/main', {
    headers: { Authorization: 'Bearer ' + token }, redirect: 'error', signal: AbortSignal.timeout(15000),
  });
  check(response.ok && (await response.json()).object?.sha === sha, 'MAIN_CHANGED_OR_UNKNOWN');
}

const reason = error => error instanceof Hold ? error.message : 'UNEXPECTED';

// The transport is injected for offline tests. Only the CLI below can access credentials.
export async function stage({ get, register, checkMain, runId }, transform) {
  check(plan.worker === worker, 'WORKER');
  check(typeof runId === 'string' && /^[1-9][0-9]{0,19}$/.test(runId), 'RUN_ID');
  await active(get);
  const original = await snapshot(get, version);
  const modules = transform(structuredClone(original.modules));
  check(modules.length === original.modules.length && modules.every((m, i) => {
    const before = original.modules[i];
    return before.name === profile.coreModule
      ? m.name === before.name && m.content_type === before.content_type && m.content_base64 !== before.content_base64
      : equal(m, before);
  }), 'COMPANION_DRIFT');
  await verifySettings(get, original);
  await active(get);
  await verifyUrlsDisabled(get);
  await checkMain();
  await active(get);
  let id, failed = false, mainChecked = false;
  async function checkMainAfterPost() {
    mainChecked = true;
    try {
      await checkMain();
    } catch {
      console.error('PROFILE_POST_MAIN_CHANGED_OR_UNKNOWN', runId,
        id ? 'CANDIDATE_UNVERIFIED' : 'REGISTRATION_UNCONFIRMED', id ?? 'UNKNOWN');
      throw new Hold('POST_MAIN_CHANGED_OR_UNKNOWN');
    }
  }
  try {
    console.log('PROFILE_REGISTER_RUN', runId);
    const result = await register({
      main_module: profile.mainModule, modules,
      compatibility_date: original.runtime.compatibility_date,
      compatibility_flags: original.runtime.compatibility_flags ?? [],
      bindings: original.bindings.map(b => ({ name: b.name, type: 'inherit', version_id: version })),
      annotations: { 'workers/message': '#1603 profile 097 + 098 inactive run=' + runId },
    });
    if (typeof result?.id === 'string' && uuid.test(result.id) && result.id !== version) {
      id = result.id;
      console.log('PROFILE_INACTIVE_ID', id);
    }
    check(Array.isArray(result?.urls) && result.urls.length === 0, 'VERSION_URL_EXPOSED_OR_UNKNOWN');
    check(id, 'CANDIDATE_ID');
    await checkMainAfterPost();
    await active(get);
    await verifyUrlsDisabled(get);
    const candidate = await snapshot(get, id);
    // 12/15 precedent: an inactive version may omit an existing migration tag.
    const runtime = { ...original.runtime };
    if (!Object.hasOwn(candidate.runtime, 'migration_tag') && typeof runtime.migration_tag === 'string' && runtime.migration_tag) {
      delete runtime.migration_tag;
    }
    check(equal(candidate, { ...original, modules, runtime }), 'CANDIDATE_DRIFT');
    check(equal(await snapshot(get, version), original), 'ORIGINAL_DRIFT');
    await verifySettings(get, original);
  } catch (error) {
    failed = true;
    if (!id) console.error('PROFILE_REGISTRATION_UNCONFIRMED_RUN', runId);
    throw error;
  } finally {
    // A lost/invalid response still requires both checks. Keep the first failure.
    if (!mainChecked) {
      try { await checkMainAfterPost(); } catch { /* Already reported, registration failed first. */ }
    }
    try {
      await active(get);
      console.log('PROFILE_ACTIVE_UNCHANGED', deployment, version, '100%');
    } catch (error) {
      console.error('PROFILE_FINAL_READ_FAILED', reason(error));
      if (!failed) throw error;
    }
  }
  return id;
}

function cloudflare(token) {
  const root = 'https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers';
  let attempted = false;
  async function request(path, body) {
    if (body !== undefined) {
      check(path === inactive && !attempted, 'WRITE_SCOPE');
      attempted = true;
    }
    const response = await fetch(root + path, {
      method: body === undefined ? 'GET' : 'POST', redirect: 'error', signal: AbortSignal.timeout(45000),
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    check(response.ok, 'HTTP_' + response.status);
    const data = await response.json();
    check(data?.success === true && data.result && typeof data.result === 'object', 'API_RESPONSE');
    return data.result;
  }
  return { get: path => request(path), register: body => request(inactive, body) };
}

if (import.meta.main) {
  try {
    const env = process.env;
    check(process.argv.length === 3 && process.argv[2] === '--stage-only' &&
      env.GITHUB_EVENT_NAME === 'workflow_dispatch' && env.GITHUB_REPOSITORY === 'andrawing1212/soridraw-music' &&
      env.GITHUB_REF === 'refs/heads/main' && env.GITHUB_ACTOR_ID === '268937716' && env.GITHUB_RUN_ATTEMPT === '1' &&
      env.APPROVAL === 'STAGE_EXPLORE_PROFILE_097_098_INACTIVE_ONLY' &&
      /^[0-9a-f]{40}$/.test(env.GITHUB_SHA) && env.REVIEWED_MAIN_SHA === env.GITHUB_SHA, 'STAGE_CONTEXT');
    check(env.CLOUDFLARE_API_TOKEN, 'AUTH_UNAVAILABLE');
    const api = cloudflare(env.CLOUDFLARE_API_TOKEN);
    delete env.CLOUDFLARE_API_TOKEN;
    const githubToken = env.GH_TOKEN;
    delete env.GH_TOKEN;
    check(githubToken, 'GITHUB_AUTH_UNAVAILABLE');
    const candidate = await stage({
      ...api, runId: env.GITHUB_RUN_ID, checkMain: () => verifyMain(githubToken, env.REVIEWED_MAIN_SHA),
    }, compose);
    console.log('PROFILE_INACTIVE_READBACK_PASS', candidate);
  } catch (error) {
    console.error('PROFILE_STAGE_HOLD', reason(error));
    process.exitCode = 1;
  }
}
