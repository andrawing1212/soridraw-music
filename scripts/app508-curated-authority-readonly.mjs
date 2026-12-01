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


const version = await get('/workers/workers/' + worker + '/versions/' + pinnedVersion + '?include=modules');
assert(version.id === pinnedVersion && version.modules?.length === 1 && version.modules[0].name === 'worker.js');
const bytes = Buffer.from(version.modules[0].content_base64, 'base64');
const digest = createHash('sha256').update(bytes).digest('hex');
assert.equal(digest, 'f95ccb6225a668b8d26ea2d5e126d8269f63fca98be08b54ea092061be14de78', 'TEST source does not match the previously verified active file');
const source = bytes.toString('utf8');
const bindings = version.resources?.bindings ?? version.bindings;
assert(Array.isArray(bindings), 'TEST bindings unavailable');
const hasBinding = (name, type) => bindings.some(binding => binding.name === name && binding.type === type);
const functions = new Map();
for (const match of source.matchAll(/^(\s*)(?:async\s+)?function\s+([$A-Za-z_][$\w]*)\s*\([^)]*\)\s*\{/gm)) {
  const end = source.indexOf('\n' + match[1].split('\n').at(-1) + '}', match.index + match[0].length);
  if (end > 0) functions.set(match[2], source.slice(match.index, end + 2));
}
const ddl = /\b(?:(INSERT\s+(?:OR\s+\w+\s+)?INTO)|(UPDATE)|(DELETE\s+FROM))\s+(tracks|curated_picks)\b/ig;
const writeFunctions = new Map();
for (const [name, body] of functions) {
  const matches = [...body.matchAll(ddl)].map(match => (match[1] ? 'INSERT ' : match[2] ? 'UPDATE ' : 'DELETE ') + match[4].toLowerCase());
  if (matches.length) writeFunctions.set(name, [...new Set(matches)]);
}
const canonicalCollection = functions.get('normalizeCollectionKey') ?? '';
const explicitCuration = /decodeURIComponent\(segments307\[2\]\)\.toLowerCase\(\)\s*===\s*SORIDRAW_CURATED_COLLECTION_307/;
const directBase = functions.get('resolvePublicationSource') ?? '';
const legacy = functions.get('handlePublicationR2CoreLegacy016') ?? '';
const schedulerClass = /(?:\bclass\s+ExploreLikeBatchScheduler103\b|\bExploreLikeBatchScheduler103\s*=\s*class)/.test(source);
console.log(JSON.stringify({
  exactWorkerVersion: pinnedVersion, sha256: digest,
  writerFunctions: Object.fromEntries(writeFunctions),
  wrapperCollectionChecksWithoutTrim: explicitCuration.test(source),
  baseCollectionTrims: /trim\(\)\.toLowerCase\(\)/.test(canonicalCollection),
  basePublicationAcceptsLibrary: directBase.includes('suno_library'),
  basePublicationAcceptsLegacySourceId: directBase.includes('body?.firebaseTrackId'),
  legacyPublicationRewritesTitle: /title\s*=\s*excluded\.title/.test(legacy),
  legacyPublicationReturnsTrackId: /trackId:\s*source\.id/.test(legacy),
  likeSchedulerClass: schedulerClass, likeSchedulerBinding: hasBinding('EXPLORE_LIKE_BATCH_SCHEDULER','durable_object_namespace'),
  app468JournalPresent: source.includes('/curated-repair-468/'),
  app1470DirectPublicationPresent: source.includes('isDirectMusicNotePublication20261128'),
  cloudflareWorkerGets: 1, d1Queries: 0, runtimeMutations: 0
}));
assert(writeFunctions.get('handleCurationMutation307')?.length && writeFunctions.get('handleCurationWrite')?.length, 'actual TEST curation SQL function census incomplete');
