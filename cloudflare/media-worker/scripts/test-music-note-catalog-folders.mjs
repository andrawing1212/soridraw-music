import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import { createEmptyCatalogJournal } from '../src/catalogJournal.js';

const uid = 'catalog-fixture';
const baseKey = `catalog/v5/${uid}/musicNote.json`;
const journalKey = `catalog/v5/${uid}/musicNote/journal.json`;
const clock = 1770000000000;
const original = { id: 'a', firestoreId: 'a', uid, title: 'Kept title', appliedKeywords: ['kept'], createdAtMs: 3 };
const unrelated = { id: 'b', createdAtMs: 2, title: 'Untouched legacy song', musicNoteFolderIds: ['legacy'] };
const base = {
  schemaVersion: 4, authority: 'server', kind: 'musicNote', revision: 100,
  items: [original, unrelated], itemCount: 2, complete: true, generatedAtMs: 100,
};

const authFixture = `
  export const createRemoteJWKSet = () => null;
  export const decodeProtectedHeader = () => ({ alg: 'RS256', typ: 'JWT', kid: 'fixture' });
  export const importX509 = async () => null;
  export const jwtVerify = async () => ({ payload: { sub: '${uid}' } });
`;
const authFixtureUrl = `data:text/javascript,${encodeURIComponent(authFixture)}`;
let worker;
if (typeof nodeModule.registerHooks === 'function') {
  // Node 22.15+: synchronous in-thread hooks, removed right after the import.
  const hooks = nodeModule.registerHooks({
    resolve(specifier, context, next) {
      if (specifier === 'jose') return { url: authFixtureUrl, shortCircuit: true };
      return next(specifier, context);
    },
  });
  ({ default: worker } = await import('../src/index.js').finally(() => hooks.deregister()));
} else {
  // Node 20 (release toolchain 20.20.2): the async loader API maps only `jose`.
  const loader = `export async function resolve(specifier, context, next) {
    if (specifier === 'jose') return { url: ${JSON.stringify(authFixtureUrl)}, shortCircuit: true };
    return next(specifier, context);
  }`;
  nodeModule.register(`data:text/javascript,${encodeURIComponent(loader)}`);
  ({ default: worker } = await import('../src/index.js'));
}

const operations = [];
const objects = new Map([
  [baseKey, { etag: 'base-etag', body: base }],
  [journalKey, {
    etag: 'journal-etag',
    body: createEmptyCatalogJournal({ kind: 'musicNote', baseKey, baseRevision: 100, itemCount: 2, now: 100 }),
  }],
]);
const env = {
  SORIDRAW_SHARED_CATALOG_V1: '1',
  CATALOG: {
    async get(key) {
      operations.push(['GET', key]);
      const record = objects.get(key);
      return record ? { etag: record.etag, text: async () => JSON.stringify(record.body) } : null;
    },
    async put(key, value, options) {
      operations.push(['PUT', key]);
      assert.equal(key, journalKey);
      assert.equal(options.onlyIf.etagMatches, objects.get(key).etag);
      const record = { etag: `etag-${operations.length}`, body: JSON.parse(value) };
      objects.set(key, record);
      return record;
    },
  },
};
const reads = [['GET', journalKey], ['GET', baseKey]];
const write = ['PUT', journalKey];
const expectOperations = (expected) => assert.deepEqual(operations.splice(0), expected);
const originalFetch = globalThis.fetch;
globalThis.fetch = async (url) => {
  assert.equal(url, 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com');
  return Response.json({ fixture: 'fixture-cert' });
};

const route = 'https://catalog.example/v1/catalog/musicNote';
const headers = { Authorization: 'Bearer fixture', 'X-Firebase-AppCheck': 'fixture' };
const post = (delta) => worker.fetch(new Request(`${route}/delta`, {
  method: 'POST',
  headers: { ...headers, 'Content-Type': 'application/json' },
  body: JSON.stringify(delta),
}), env);
const read = (revision) => worker.fetch(new Request(route, {
  headers: revision ? { ...headers, 'X-Soridraw-Known-Revision': String(revision) } : headers,
}), env);

try {
  const folderUpdate = {
    ...original, noteFolderId: 'new', noteFolderIds: ['new', 'other'], musicNoteFolderIds: ['new', 'other'],
    noteFolderUpdatedAt: clock, sharedNoteFolderId: 'shared', sharedNoteFolderUpdatedAt: clock + 1,
  };
  const delta = {
    schemaVersion: 4, kind: 'musicNote', mutationId: 'folder-move',
    baseRevision: 100, revision: 101, baseItemCount: 2, nextItemCount: 2,
    upserts: [folderUpdate], deletedIds: [],
  };
  const acceptedResponse = await post(delta);
  assert.equal(acceptedResponse.status, 200);
  const accepted = await acceptedResponse.json();
  assert.equal(accepted.itemCount, 2);
  assert.equal(accepted.duplicate, false);
  expectOperations([...reads, write]);

  const projected = { ...folderUpdate, __catalogSummary: true };
  const journalDelta = objects.get(journalKey).body.deltas[0];
  assert.deepEqual(journalDelta.upserts, [projected]);
  const deltaResponse = await read(100);
  const sync = await deltaResponse.json();
  assert.equal(sync.mode, 'delta');
  assert.deepEqual(sync.deltas[0].upserts, [projected]);
  expectOperations(reads);

  const duplicateResponse = await post(delta);
  assert.equal(duplicateResponse.status, 200);
  const duplicate = await duplicateResponse.json();
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.revision, accepted.revision);
  expectOperations(reads);

  const clearFolders = {
    ...folderUpdate, noteFolderId: null, noteFolderIds: [], musicNoteFolderIds: [],
    noteFolderUpdatedAt: clock + 2, sharedNoteFolderId: null, sharedNoteFolderUpdatedAt: clock + 3,
  };
  const next = { ...delta, mutationId: 'clear-folders', upserts: [clearFolders] };
  const conflictResponse = await post(next);
  assert.equal(conflictResponse.status, 409);
  const conflict = await conflictResponse.json();
  assert.equal(conflict.code, 'CATALOG_DELTA_CONFLICT');
  assert.equal(conflict.revision, accepted.revision);
  expectOperations(reads);

  const retryResponse = await post({ ...next, baseRevision: conflict.revision, revision: conflict.revision + 1 });
  assert.equal(retryResponse.status, 200);
  const retried = await retryResponse.json();
  assert.ok(retried.revision > accepted.revision);
  expectOperations([...reads, write]);

  const fullResponse = await read();
  assert.equal(fullResponse.status, 200);
  assert.equal(fullResponse.headers.get('X-Soridraw-Catalog-Revision'), String(retried.revision));
  const full = await fullResponse.json();
  assert.deepEqual(full.items, [{ ...clearFolders, __catalogSummary: true }, unrelated]);
  expectOperations(reads);
  assert.deepEqual(objects.get(baseKey).body, base);
} finally {
  globalThis.fetch = originalFetch;
}

console.log('Music Note Catalog Worker: folder fields, journal GET, ACK/409/retry, and R2 operation counts PASS');
