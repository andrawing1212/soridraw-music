import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { sameStagedWorkerRuntime660 } from './lib/owner-follow-general660.mjs';

// APP718 stage/inherit/activate/rollback for the already verified single TEST module.
// The writer code is deployed as-is and the three reader/shadow flags are inherited OFF.
const repo = 'andrawing1212/soridraw-music';
const branch = 'release/curated-test-writer-app718-1521';
const account = 'e1a30fc9ef497fda1d34f4ab3dc1da45';
const target = 'soridraw-explore-test';
const original = 'ddd2255a-75cc-4db9-8905-b47338558cb0';
const originalHash = 'f95ccb6225a668b8d26ea2d5e126d8269f63fca98be08b54ea092061be14de78';
const candidateHash = 'c4348a0d92225e2f580b78a70cf9e43ae4ba2d50d8aaa6aba029fa65f58dd6e3';
const product = '74cc49ce451804e71002c585783449a1c8160f56';
const audit = '982ab585ec31b63d11387dca41c093c57e7d0012';
const auditFile = 'scripts/app508-curated-authority-readonly.mjs';
const auditBlob = '094254e1a8dcdf02105af41925785e9848cea3a9';
const protectedWorkers = [
  ['soridraw-explore-preview', '46ee1e86-19a4-4ddc-966d-1f65704606ea'],
  ['soridraw-explore-api', '7597cf2c-02ff-44f9-83b3-24a9c1fa3e3e'],
];
const curatedFlags = ['SORIDRAW_CURATED_WRITER_SHADOW471', 'SORIDRAW_CURATED_SHARED_V466', 'SORIDRAW_CURATED_ALL_WRITERS_READY466'];
const trigger = '.deploy/curated-test-writer-app718-1521.trigger';
const workflow = '.github/workflows/curated-test-writer-app718-1521.yml';
const runner = 'scripts/curated-test-writer-app718-release.mjs';
const uploadPath = 'workers/workers/' + target + '/versions?deploy=false';
const deployPath = 'workers/scripts/' + target + '/deployments';
const token = process.env.CLOUDFLARE_API_TOKEN ?? '';
const hash = (value) => createHash('sha256').update(value).digest('hex');
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const need = (condition, code) => assert(condition, 'CURATED_TEST_APP718_' + code);
const git = (args) => execFileSync('git', args, { encoding: 'utf8', timeout: 30000 }).trim();

async function get(path, options) {
  const response = await fetch('https://api.cloudflare.com/client/v4/accounts/' + account + '/' + path, {
    method: options?.method ?? 'GET',
    redirect: 'error',
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/json', 'Content-Type': 'application/json' },
    ...(options ? { body: JSON.stringify(options.body) } : {}),
    signal: AbortSignal.timeout(45000),
  });
  const result = await response.json().catch(() => null);
  need(response.ok && result?.success === true, (options?.method ?? 'GET') + '_HTTP_' + response.status + '_' + (result?.errors?.[0]?.code ?? ''));
  return result.result;
}

async function mutate(path, body) {
  need([uploadPath, deployPath].includes(path), 'WRITE_PATH');
  return get(path, { method: 'POST', body });
}

async function active(name) {
  const data = await get('workers/scripts/' + name + '/deployments?per_page=1');
  const versions = data?.deployments?.[0]?.versions;
  need(versions?.length === 1 && Number(versions[0].percentage) === 100 && uuid.test(versions[0].version_id), 'ACTIVE_SPLIT_' + name);
  return versions[0].version_id;
}

function flagsOff(bindings) {
  const byName = new Map(bindings.map((binding) => [binding.name, binding]));
  return curatedFlags.every((name) => {
    const binding = byName.get(name);
    return !binding || (binding.type === 'plain_text' && /^(?:0)?$/.test(String(binding.text ?? binding.value ?? '')));
  });
}

async function versionMeta(name, id) {
  const data = await get('workers/scripts/' + name + '/versions/' + id);
  const bindings = data?.resources?.bindings;
  need(data?.id === id && Array.isArray(bindings) && bindings.length > 0, 'VERSION_METADATA_' + name);
  need(new Set(bindings.map((binding) => binding.name)).size === bindings.length, 'BINDING_DUPLICATE_' + name);
  need(flagsOff(bindings), 'READERS_AND_SHADOW_MUST_STAY_OFF_' + name);
  return { data, bindings };
}

async function protectedOff() {
  await Promise.all(protectedWorkers.map(async ([name, id]) => {
    need(await active(name) === id, 'PROTECTED_VERSION_DRIFT_' + name);
    await versionMeta(name, id);
  }));
}

async function testSnapshot(id) {
  const [meta, bundle] = await Promise.all([
    versionMeta(target, id),
    get('workers/workers/' + target + '/versions/' + id + '?include=modules'),
  ]);
  const [mod, ...otherModules] = bundle?.modules ?? [];
  need(bundle?.id === id && !otherModules.length && mod?.name === 'worker.js' && mod.content_base64, 'TEST_SINGLE_MODULE');
  const map = new Map(meta.bindings.map((binding) => [binding.name, binding]));
  need(map.get('SORIDRAW_ENVIRONMENT')?.text === 'test', 'TEST_ENVIRONMENT');
  const db = map.get('DB');
  need(db?.type === 'd1' && (db.id ?? db.database_id ?? db.uuid) === '217ef5b1-5d80-4f7c-afc7-9e07eb05c06b', 'TEST_D1');
  need(map.get('PROFILE_MEDIA')?.bucket_name === 'soridraw-profile-media' && map.get('EXPLORE_CACHE')?.bucket_name === 'soridraw-profile-media-test', 'TEST_CACHE');
  const scheduler = map.get('EXPLORE_LIKE_BATCH_SCHEDULER');
  need(scheduler?.type === 'durable_object_namespace' && (!scheduler.script_name || scheduler.script_name === target), 'TEST_SCHEDULER');
  const runtime = meta.data.resources.script_runtime;
  need(/^20\d\d-\d\d-\d\d$/.test(runtime?.compatibility_date ?? ''), 'TEST_RUNTIME');
  return { mod, runtime, bindings: [...meta.bindings].sort((a, b) => a.name.localeCompare(b.name)) };
}

function buildExact(originalModule) {
  const originalBytes = Buffer.from(originalModule.content_base64, 'base64');
  need(hash(originalBytes) === originalHash, 'ORIGINAL_SOURCE_DRIFT');
  need(git(['rev-parse', audit + ':' + auditFile]) === auditBlob, 'VERIFIED_BUILDER_DRIFT');
  const auditSource = git(['show', audit + ':' + auditFile]);
  const match = /^  writeFileSync\(patch, ("(?:\\.|[^"\\])*")\);$/m.exec(auditSource);
  need(match, 'VERIFIED_BUILDER_MISSING');
  const builder = JSON.parse(match[1]);
  const alreadyPassedChecks = builder.indexOf('\nconst { verifyCuratedDirectPublicationRouting }');
  need(alreadyPassedChecks >= 0, 'VERIFIED_BUILDER_BOUNDARY');
  const folder = mkdtempSync(join(tmpdir(), 'curated-test-app718-'));
  try {
    const input = join(folder, 'original.mjs');
    const output = join(folder, 'candidate.mjs');
    const patch = join(folder, 'apply.mjs');
    writeFileSync(input, originalBytes);
    writeFileSync(patch, builder.slice(0, alreadyPassedChecks));
    const childEnv = { ...process.env };
    delete childEnv.CLOUDFLARE_API_TOKEN;
    execFileSync(process.execPath, [patch, process.cwd(), input, output], { env: childEnv, timeout: 45000 });
    const candidate = readFileSync(output);
    need(hash(candidate) === candidateHash, 'VERIFIED_CANDIDATE_DRIFT');
    return { ...originalModule, content_base64: candidate.toString('base64') };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

async function schedules() {
  const data = await get('workers/scripts/' + target + '/schedules');
  need(Array.isArray(data?.schedules), 'TEST_SCHEDULES');
  return data.schedules.map((schedule) => schedule.cron).sort();
}

async function legacyReaderSmoke() {
  const origin = 'https://test.soridraw.com';
  const response = await fetch('https://soridraw-explore-test.andrawing1212.workers.dev/v1/curated-revision?collection=soridraw', {
    method: 'GET', redirect: 'error', headers: { Origin: origin, Accept: 'application/json' }, signal: AbortSignal.timeout(15000),
  });
  const body = await response.json().catch(() => null);
  need(response.ok && response.headers.get('access-control-allow-origin') === origin, 'TEST_READER_CORS');
  need(body?.ok === true && body.data?.exists === true && typeof body.data?.revision === 'string' && body.data.revision, 'TEST_READER_REVISION');
  need(/^(?:EDGE|R2)-CURATED-/.test(response.headers.get('x-soridraw-curated-source') ?? ''), 'TEST_LEGACY_READER');
  need(response.headers.get('x-soridraw-d1-read') === '0' && response.headers.get('x-soridraw-d1-write') === '0', 'TEST_READER_D1_COST');
}

function checkTrigger() {
  need(process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_REPOSITORY === repo
    && process.env.GITHUB_REF === 'refs/heads/' + branch && process.env.GITHUB_EVENT_NAME === 'push'
    && process.env.GITHUB_ACTOR === 'andrawing1212' && process.env.GITHUB_RUN_ATTEMPT === '1'
    && token.length >= 24, 'AUTHORIZED_ONE_SHOT');
  need(git(['rev-parse', 'HEAD']) === process.env.GITHUB_SHA, 'TRIGGER_HEAD');
  const prior = git(['rev-parse', 'HEAD^1']);
  need(git(['rev-parse', 'HEAD^1^1']) === product, 'PRODUCT_BASE_DRIFT');
  need(git(['diff', '--name-only', product, prior]).split('\n').join(',') === [workflow, runner].sort().join(','), 'RELEASE_FILES');
  need(git(['diff', '--name-only', prior, 'HEAD']) === trigger, 'SINGLE_TRIGGER_CHANGE');
  const expected = [
    'release=curated_test_writer_app718_1521', 'source_pr=1521', 'product_commit=' + product,
    'source_commit=' + prior, 'previous_version=' + original, 'candidate_sha256=' + candidateHash,
    'scope=test_worker_module_only_reader_and_shadow_off',
  ];
  need(isDeepStrictEqual(readFileSync(trigger, 'utf8').trim().split(/\r?\n/), expected), 'EXACT_TRIGGER');
}

async function main() {
  checkTrigger();
  need(await active(target) === original, 'TEST_ACTIVE_DRIFT');
  await protectedOff();
  const [before, beforeSchedules] = await Promise.all([testSnapshot(original), schedules()]);
  const module = buildExact(before.mod);
  await legacyReaderSmoke();
  need(await active(target) === original, 'BEFORE_STAGE_RACE');
  console.log('APP718_TEST_PREFLIGHT=PASS old=' + original + ' sha256=' + candidateHash);

  const staged = await mutate(uploadPath, {
    main_module: 'worker.js',
    compatibility_date: before.runtime.compatibility_date,
    compatibility_flags: before.runtime.compatibility_flags ?? [],
    annotations: { 'workers/tag': 'curated-test-writer-1521', 'workers/message': 'TEST curated compatibility, legacy reader retained' },
    bindings: before.bindings.map(({ name }) => ({ name, type: 'inherit', version_id: original })),
    modules: [module],
  });
  const fresh = staged?.id;
  need(uuid.test(fresh ?? '') && fresh !== original, 'STAGED_VERSION_ID');
  console.log('APP718_TEST_STAGED=' + fresh + ' traffic=0');
  const verifyStaged = async () => {
    const current = await testSnapshot(fresh);
    need(sameStagedWorkerRuntime660(before.runtime, current.runtime), 'STAGED_RUNTIME_DRIFT');
    need(isDeepStrictEqual(before.bindings, current.bindings), 'STAGED_BINDING_DRIFT');
    need(isDeepStrictEqual(current.mod, module), 'STAGED_MODULE_DRIFT');
  };
  await verifyStaged();
  await protectedOff();
  need(await active(target) === original, 'BEFORE_ACTIVATE_RACE');
  const deploy = (id, message) => mutate(deployPath, {
    strategy: 'percentage', versions: [{ version_id: id, percentage: 100 }], annotations: { 'workers/message': message },
  });
  try {
    await deploy(fresh, 'APP718 TEST curated compatibility; v307 reader and all flags retained');
    need(await active(target) === fresh, 'POSTFLIGHT_ACTIVE');
    await verifyStaged();
    await protectedOff();
    need(isDeepStrictEqual(await schedules(), beforeSchedules), 'TEST_SCHEDULE_DRIFT');
    await legacyReaderSmoke();
    need(await active(target) === fresh, 'POSTFLIGHT_RACE');
  } catch (error) {
    const actual = await active(target).catch(() => null);
    if (actual === fresh) {
      await protectedOff();
      await versionMeta(target, fresh);
      need(await active(target) === fresh, 'ROLLBACK_RACE');
      await deploy(original, 'APP718 TEST curated compatibility rollback');
      need(await active(target) === original, 'ROLLBACK_NOT_CONFIRMED');
      await legacyReaderSmoke();
      console.error('APP718_TEST_ROLLBACK=PASS version=' + original);
    } else if (actual !== original) {
      console.error('APP718_TEST_ROLLBACK_HOLD concurrent_or_unverified_active_version');
    }
    throw error;
  }
  console.log('APP718_TEST_COMPATIBILITY_ACTIVE=' + fresh + ' rollback=' + original);
  console.log('APP718_TEST_LEGACY_READER_AND_ALL_CURATED_FLAGS_OFF=PASS');
  console.log('APP718_TEST_BINDINGS_RUNTIME_SCHEDULES_PROTECTED_WORKERS=PASS');
}

await main();
