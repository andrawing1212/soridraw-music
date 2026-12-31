// #1604 — the shared Catalog already holds the change (publish, remove, publish
// again; title change) but a device still shows the old list. The fake server is
// the Worker's own journal module; the client is the real userDataEngine.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import {
  appendCatalogJournalDelta, buildCatalogJournalSyncResponse, materializeCatalogJournal,
} from '../cloudflare/media-worker/src/catalogJournal.js';

const read = (path) => readFileSync(`${process.env.SOURCE_ROOT || '.'}/${path}`, 'utf8');
const loadModule = (path, stubs, globals = {}) => {
  const module = { exports: {} };
  const js = ts.transpileModule(read(path), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  vm.runInNewContext(js, {
    module, exports: module.exports,
    require: (name) => {
      const key = name.split('/').pop();
      assert.ok(stubs[key], `missing stub: ${name}`);
      return stubs[key];
    },
    ...globals,
  });
  return module.exports;
};
const titleRevision = loadModule('src/lib/musicNoteTitleRevision.ts', {});
const savedState = loadModule('src/lib/musicNoteSavedState.ts', {});
const UID = 'u1';
const row = (id, extra = {}) => ({
  id, firestoreId: id, uid: UID, createdAtMs: 1, updatedAtMs: 10, title: id, saved: true, ...extra,
});
const sortItems = (items) => items.sort((a, b) => b.createdAtMs - a.createdAtMs || a.id.localeCompare(b.id));

const journalServer = (rows) => {
  const base = {
    schemaVersion: 4, authority: 'server', kind: 'musicNote', complete: true,
    revision: 100, items: sortItems([...rows]), itemCount: rows.length, generatedAtMs: 100,
  };
  let head = {
    kind: 'musicNote', baseRevision: 100, baseItemCount: rows.length, headRevision: 100,
    itemCount: rows.length, deltas: [], recentMutations: [], updatedAtMs: 100,
  };
  const materialized = () => materializeCatalogJournal({ baseSnapshot: base, head, projectItem: (item) => item, sortItems });
  let mutation = 0;
  const write = ({ upserts = [], deletedIds = [] }) => {
    const ids = new Set(materialized().items.map((item) => item.id));
    const next = new Set(ids);
    deletedIds.forEach((id) => next.delete(id));
    upserts.forEach((item) => next.add(item.id));
    mutation += 1;
    const result = appendCatalogJournalDelta({
      head, serverRevision: head.headRevision + 1, now: head.headRevision + 1,
      delta: {
        mutationId: `m${mutation}`, baseRevision: head.headRevision, baseItemCount: ids.size,
        nextItemCount: next.size, upserts, deletedIds,
      },
    });
    assert.equal(result.ok, true);
    head = result.head;
  };
  const gets = [];
  const fetch = async (url, init) => {
    const reply = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
    assert.equal(init.method, 'GET');
    gets.push(init.headers);
    // The Worker answers 409 when the client demands a revision it does not have.
    if (Number(init.headers['X-Soridraw-Require-Revision'] || 0) > head.headRevision) return reply(409, { code: 'CATALOG_REPAIR_REQUIRED' });
    const sync = buildCatalogJournalSyncResponse({ head, knownRevision: init.headers['X-Soridraw-Known-Revision'] });
    return reply(200, structuredClone(sync || materialized()));
  };
  return { write, fetch, gets, rows: () => materialized().items, revision: () => head.headRevision };
};

// One device. `reload()` is a new app start: storage and IndexedDB copy survive.
const device = (server, { removed = new Set(), canonical = new Map(), profile = {} } = {}) => {
  const storage = new Map();
  const indexed = new Map();
  const localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => { storage.set(key, String(value)); },
    removeItem: (key) => { storage.delete(key); },
  };
  const request = (result) => {
    const pending = { result };
    setTimeout(() => pending.onsuccess?.(), 0);
    return pending;
  };
  const database = {
    objectStoreNames: { contains: () => true },
    transaction: () => {
      const transaction = {
        objectStore: () => ({
          get: (key) => request(indexed.get(key)),
          put: (value) => { indexed.set(value.key, structuredClone(value)); setTimeout(() => transaction.oncomplete?.(), 0); },
        }),
      };
      return transaction;
    },
  };
  const start = () => {
    const user = { uid: UID, getIdToken: async () => 'token' };
    const engine = loadModule('src/lib/userDataEngine.ts', {
      firebase: { auth: { currentUser: user }, getFirebaseAppCheckToken: async () => 'app-check' },
      musicNoteSavedState: savedState,
      musicNoteTitleRevision: titleRevision,
      userProfileCache: { readUserProfileCache: () => profile },
      firestoreMeasured: { readAdaptiveListIndexDirtyRevision: () => 0, clearAdaptiveListIndexDirtyRevision: () => {} },
      catalogRuntimeDiagnostics: { markCatalogRuntimeDiagnostic: () => {} },
      catalogWarmCachePolicy: loadModule('src/lib/catalogWarmCachePolicy.ts', {}),
    }, {
      window: { location: { hostname: 'soridraw.com' } },
      indexedDB: { open: () => request(database), deleteDatabase: () => {} },
      localStorage, fetch: server.fetch, console: { ...console, warn: () => {} },
      setTimeout: (fn) => setTimeout(fn, 0), clearTimeout, TextEncoder, URL, structuredClone,
    });
    const { createMusicNoteRemovalRecheck } = loadModule('src/lib/musicNoteRemovalRecheck.ts', { musicNoteSavedState: savedState });
    engine.registerMusicNoteRemovalRecheck(createMusicNoteRemovalRecheck({
      readRemovedIds: () => new Set(removed),
      forgetRemovedIds: (_uid, ids) => ids.forEach((id) => removed.delete(id)),
      readCanonical: async (id) => canonical.get(id) ?? null,
    }).recheck);
    return engine;
  };
  let engine = start();
  return {
    removed,
    reload: () => { engine = start(); },
    // What the list shows: the Catalog the engine returns, minus removal marks.
    list: async () => {
      const snapshot = await engine.readCatalogSnapshotCacheFirst('musicNote', UID);
      return snapshot ? snapshot.items.filter((item) => !removed.has(item.id)) : null;
    },
    catchUp: () => engine.refreshCatalogSnapshotAfterKnownMutation('musicNote', UID),
  };
};

const republished = (server) => {
  server.write({ upserts: [row('a', { createdAtMs: 2, updatedAtMs: 20 })] });
  server.write({ deletedIds: ['a'] });
  server.write({ upserts: [row('a', { createdAtMs: 2, updatedAtMs: 30 })] });
};
const ids = (list) => list.map((item) => item.id).join();
const title = (list, id) => list.find((item) => item.id === id).title;

test('a device that cached the list before publish, remove, publish shows the latest row', async () => {
  const server = journalServer([row('other')]);
  const phone = device(server);
  assert.equal(ids(await phone.list()), 'other');
  republished(server);
  phone.reload();
  assert.equal(ids(await phone.list()), 'a,other');
});

test('a running app that catches up gets the same rows', async () => {
  const server = journalServer([row('other')]);
  const phone = device(server);
  await phone.list();
  republished(server);
  await phone.catchUp();
  assert.equal(ids(await phone.list()), 'a,other');
});

test('a phone holding the old removal mark shows the row once canonical confirms it', async () => {
  const server = journalServer([row('other')]);
  const phone = device(server, { canonical: new Map([['a', row('a')]]) });
  await phone.list();
  republished(server);
  phone.removed.add('a');
  phone.reload();
  assert.equal(ids(await phone.list()), 'a,other');
});

// The profile token can be ahead of the Catalog: a server bulk action stamps it
// whether or not any device publishes the Catalog afterwards.
const aheadProfile = () => ({ syncVersions: { musicNote: 10_000 } });

for (const [name, expectation] of [
  ['the removed and re-published row', (list) => assert.equal(ids(list), 'a,other')],
  ['the changed title', (list) => assert.equal(title(list, 'other'), 'new title')],
]) {
  test(`a profile token ahead of the Catalog does not hide ${name}`, async () => {
    const server = journalServer([row('other', { title: 'old title' })]);
    const profile = {};
    const client = device(server, { profile });
    await client.list();
    republished(server);
    server.write({ upserts: [row('other', { title: 'new title', updatedAtMs: 40 })] });
    Object.assign(profile, aheadProfile());
    client.reload();
    const list = await client.list();
    assert.ok(list, 'the server Catalog was discarded');
    expectation(list);
    // No demand the Catalog cannot meet, so no canonical rebuild is requested.
    assert.equal(server.gets.filter((headers) => headers['X-Soridraw-Require-Revision']).length, 0);
    await client.list();
    assert.equal(server.gets.filter((headers) => headers['X-Soridraw-Require-Revision']).length, 0);
  });
}

test('a server Catalog older than the device copy still does not replace it', async () => {
  const server = journalServer([row('other')]);
  const client = device(server);
  await client.list();
  republished(server);
  client.reload();
  await client.list();
  const stale = journalServer([row('other')]);
  server.fetch = stale.fetch;
  client.reload();
  assert.equal(ids(await client.list()), 'a,other');
});
