import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const worker = 'soridraw-explore-test';
const pinnedVersion = 'ddd2255a-75cc-4db9-8905-b47338558cb0';
const canonicalDb = '217ef5b1-5d80-4f7c-afc7-9e07eb05c06b';
const account = 'https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45';
const token = process.env.CF_TOKEN;
assert(token, 'existing read credential unavailable');

async function get(path) {
  const response = await fetch(account + path, {
    method: 'GET',
    redirect: 'error',
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
    signal: AbortSignal.timeout(20000),
  });
  assert(response.ok, 'Cloudflare Worker GET HTTP ' + response.status);
  const payload = await response.json();
  assert(payload.success === true, 'Cloudflare Worker metadata unavailable');
  return payload.result;
}

const deployments = await get('/workers/scripts/' + worker + '/deployments');
const active = (deployments?.deployments ?? deployments)?.[0]?.versions;
assert(active?.length === 1 && active[0].version_id === pinnedVersion
  && Number(active[0].percentage) === 100, 'TEST active version differs from the exact pin');
const version = await get('/workers/workers/' + worker + '/versions/' + pinnedVersion + '?include=modules');
assert(version.id === pinnedVersion, 'immutable Worker version ID mismatch');
const bindings = [version.resources?.bindings, version.bindings, version.metadata?.bindings, version.settings?.bindings].find(Array.isArray);
assert(bindings?.length, 'active binding metadata missing');
const find = name => bindings.find(binding => binding.name === name);
const db = find('DB');
assert(db?.type === 'd1' && Boolean(db.id ?? db.database_id ?? db.uuid), 'active D1 binding unavailable');
const sharedD1 = (db.id ?? db.database_id ?? db.uuid) === canonicalDb;
const explicitReadOnly = db.read_only === true || db.readOnly === true;
const flags = Object.fromEntries([
  'SORIDRAW_CURATED_WRITER_SHADOW471',
  'SORIDRAW_CURATED_SHARED_V466',
  'SORIDRAW_CURATED_ALL_WRITERS_READY466',
].map(name => {
  const binding = find(name);
  return [name, !binding ? 'ABSENT' : binding.type === 'plain_text'
    ? (String(binding.text ?? binding.value ?? '') === '1' ? 'ON' : 'OFF')
    : 'UNKNOWN'];
}));

assert(Array.isArray(version.modules) && version.modules.length, 'active module contents missing');
const modules = version.modules.filter(module => /\.[cm]?js$/.test(module.name)).map(module => {
  assert(typeof module.content_base64 === 'string' && module.content_base64.length > 0, 'active JS module bytes missing');
  const bytes = Buffer.from(module.content_base64, 'base64');
  return { name: module.name, bytes, source: bytes.toString('utf8') };
});
assert(modules.length, 'no active JavaScript module');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const allSource = modules.map(module => module.source).join('\n');

const dispatchPattern = /if\s*\(\s*\(\s*request\.method\s*===\s*["']PUT["']\s*\|\|\s*request\.method\s*===\s*["']DELETE["']\s*\)[\s\S]{0,440}?\[\s*1\s*\]\s*===\s*["']curation["'][\s\S]{0,320}?\)\s*\{\s*return\s+handleCurationMutation307\s*\(/;
const dispatch = modules.find(module => dispatchPattern.test(module.source));
const declaration = /(^[ \t]*)async\s+function\s+handleCurationMutation307\s*\([^)]*\)\s*\{/m;
const implementation = modules.find(module => declaration.test(module.source));
let authGuard = false;
let insert = false;
let remove = false;
let testSpecificGuard = null;
if (implementation) {
  const match = declaration.exec(implementation.source);
  const rest = implementation.source.slice(match.index + match[0].length);
  const end = rest.search(new RegExp('^' + match[1] + '\\}', 'm'));
  assert(end > 0 && end < 16000, 'curation handler boundary unverified');
  const body = rest.slice(0, end);
  authGuard = /resolveExploreManagementAccess307\s*\(/.test(body) && /(?:!\s*access\.canCurate|canCurate\s*!==?\s*true)/.test(body);
  insert = /env\.DB\.prepare\s*\(\s*[\x60"']\s*INSERT\s+INTO\s+curated_picks\b[\s\S]{0,1300}?\.run\s*\(/i.test(body);
  remove = /env\.DB\.prepare\s*\(\s*[\x60"']\s*DELETE\s+FROM\s+curated_picks\b[\s\S]{0,500}?\.run\s*\(/i.test(body);
  testSpecificGuard = /SORIDRAW_ENVIRONMENT|(?:===|!==)\s*["']test["']/.test(body);
}
const explicitWriter = Boolean(dispatch && implementation && authGuard && insert && remove && testSpecificGuard === false);

console.log(JSON.stringify({
  worker, activeVersion: pinnedVersion, trafficPercent: 100,
  modules: modules.map(module => ({ name: module.name, sha256: hash(module.bytes) })),
  environmentIsTest: find('SORIDRAW_ENVIRONMENT')?.text === 'test',
  sharedD1, explicitReadOnly, dispatchModule: dispatch?.name ?? null,
  handlerModule: implementation?.name ?? null, authGuard, insert, remove, testSpecificGuard,
  sharedD1CurationWriteCapable: !sharedD1 || explicitReadOnly ? 'NO' : explicitWriter ? 'YES' : 'UNVERIFIED',
  app112SharedFeedKey: allSource.includes('internal/explore/shared-feed-v112/'),
  app069BatchMarker: /explore_like_batches_069|legacy-queued/.test(allSource),
  legacyCuratedKey: allSource.includes('internal/explore/curated-v307/soridraw-40.json'),
  sharedCuratedKey: allSource.includes('internal/explore/shared-curated-v466/soridraw-40.json'),
  legacyCuratedCacheBucket: find('EXPLORE_CACHE')?.bucket_name ?? find('PROFILE_MEDIA')?.bucket_name ?? null,
  flags,
  cloudflareWorkerGets: 2, d1Queries: 0, workerEndpointCalls: 0, runtimeMutations: 0,
}));
assert(!sharedD1 || explicitReadOnly || explicitWriter, 'shared D1 operation reachability unverified from active source');
