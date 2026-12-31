// #1604 — a discarded title edit must not bring an older list title back, and a
// confirmed Suno cover must reach the shared Catalog. Synthetic rows only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const read = (path) => readFileSync(`${process.env.SOURCE_ROOT || '.'}/${path}`, 'utf8');
const toJs = (code, module = ts.ModuleKind.CommonJS) => ts.transpileModule(code, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module },
}).outputText;

const loadModule = (path, stubs, globals = {}) => {
  const module = { exports: {} };
  vm.runInNewContext(toJs(read(path)), {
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

const UID = 'u1';
const titleRevision = loadModule('src/lib/musicNoteTitleRevision.ts', {});
const savedState = { isMusicNoteItemRemoved: (item) => item?.hidden === true };

const row = (id, extra = {}) => ({ id, firestoreId: id, uid: UID, createdAtMs: 1, updatedAtMs: 10, title: 'A', ...extra });
const plain = (value) => JSON.parse(JSON.stringify(value));

// ── title ────────────────────────────────────────────────────────────────────
const createStore = () => loadModule('src/hooks/useFavoritesStore.ts', {
  react: { useState: () => [], useEffect: () => {} },
  musicNoteSavedState: savedState,
  musicNoteDetailCache: { getMusicNoteDetailSourceVersion: (value) => Number(value?.updatedAtMs || 0) },
  musicNoteTitleRevision: titleRevision,
});

// The list row the detail is opened from, and the newer document the detail loaded.
const listedA = () => row('s', { lyrics: { korean: 'ko', english: 'en' } });
const detailB = () => ({ ...listedA(), title: 'B', titleRevision: 1, updatedAtMs: 20 });

const openDetail = () => {
  const module = createStore();
  const store = module.favoritesStore;
  store.setFavorites([listedA()]);
  store.rememberConfirmedMusicNoteTitle?.(UID, 's', listedA(), detailB());
  return { module, store, shown: () => store.getFavorites()[0] };
};

// B → B1 → B while nothing was sent: the draft appears, then is discarded as "no change".
const editAndRevert = (store) => {
  store.rememberMusicNoteTitleDraft(UID, 's', 30, { title: 'B1' });
  assert.equal(store.getFavorites()[0].title, 'B1');
  store.clearMusicNoteTitleDraft(UID, 's', 40);
};

test('discarding B -> B1 -> B shows B again, not the older list title A', () => {
  const { store, shown } = openDetail();
  editAndRevert(store);
  assert.equal(shown().title, 'B');
  editAndRevert({ ...store, rememberMusicNoteTitleDraft: (u, s, _v, p) => store.rememberMusicNoteTitleDraft(u, s, 50, p), getFavorites: () => store.getFavorites(), clearMusicNoteTitleDraft: (u, s) => store.clearMusicNoteTitleDraft(u, s, 60) });
  assert.equal(shown().title, 'B');
  assert.deepEqual(plain(shown().lyrics), { korean: 'ko', english: 'en' });
  // The hydration source stays the untouched list row.
  assert.equal(store.getMusicNoteTitleSource(shown()).title, 'A');
});

test('a reloaded stale list, or a stale row stamped later with a known lower revision, keeps B', () => {
  const { store, shown } = openDetail();
  store.setFavorites([listedA()]);
  assert.equal(shown().title, 'B');
  store.setFavorites([{ ...listedA(), titleRevision: 0, updatedAtMs: 99, favoriteColorTag: 'red' }]);
  assert.equal(shown().title, 'B');
  assert.equal(shown().favoriteColorTag, 'red');
});

test('a newer remote title always wins over what the detail loaded', () => {
  for (const remote of [
    { title: 'C', titleRevision: 2, updatedAtMs: 25 },
    { title: 'C', titleRevision: 2, updatedAtMs: 5 }, // slow device clock
    { title: 'C', updatedAtMs: 25 }, // old client without a revision
    { title: 'A', titleRevision: 2, updatedAtMs: 25 }, // renamed back on purpose
    { title: 'A', updatedAtMs: 25 },
    { title: 'C', updatedAtMs: 5 }, // not the row title the detail proved older
  ]) {
    const { store, shown } = openDetail();
    store.setFavorites([row('s', remote)]);
    assert.equal(shown().title, remote.title, JSON.stringify(remote));
  }
});

test('a detail that is not provably newer changes nothing in the list', () => {
  for (const [listed, detail] of [
    [row('s'), row('s', { title: 'B' })],
    [row('s', { titleRevision: 3 }), row('s', { title: 'B', updatedAtMs: 20 })],
    [row('s', { titleRevision: 3, updatedAtMs: 10 }), row('s', { title: 'B', titleRevision: 2, updatedAtMs: 20 })],
  ]) {
    const store = createStore().favoritesStore;
    store.setFavorites([listed]);
    store.rememberConfirmedMusicNoteTitle?.(UID, 's', listed, detail);
    assert.equal(store.getFavorites()[0].title, 'A');
  }
});

// The real prune function of the page, against the real store.
const prune = (baseline, listRow, updates) => {
  const { favoritesStore, isOlderMusicNoteTitleRow } = createStore();
  favoritesStore.setFavorites([listRow]);
  const source = read('src/pages/FavoritesPage.tsx');
  const start = source.indexOf('const pruneFavoriteDetailPatchAgainstBaseline = ');
  const end = source.indexOf('// Coexisting rollback/new-version drafts', start);
  const run = vm.runInNewContext(`${toJs(source.slice(start, end), ts.ModuleKind.None)}\npruneFavoriteDetailPatchAgainstBaseline`, {
    favoriteDetailServerBaselineRef: { current: { songId: 's', data: baseline } },
    favoritesStore, isOlderMusicNoteTitleRow,
    mergeMusicNoteDetailDraft: (a, b) => ({ ...a, ...b }),
    mergeMusicNoteDetailPatch: (a, b) => ({ ...a, ...b }),
    getEditableFavoriteTitleGenre: () => '', cleanEditableTitleGenre: (value) => value,
    cleanTitlePart: (value) => String(value || ''),
    getNormalizedTitles: (song) => ({ korean: song.title, english: '' }),
  });
  return plain(run('s', updates));
};

test('typing the opening title back is dropped only while no newer title exists', () => {
  assert.deepEqual(prune(detailB(), listedA(), { title: 'B' }), {});
  assert.deepEqual(prune(detailB(), detailB(), { title: 'B' }), {});
  const remoteC = { ...detailB(), title: 'C', titleRevision: 2, updatedAtMs: 30 };
  assert.deepEqual(prune(detailB(), remoteC, { title: 'B' }), { title: 'B' });
  assert.deepEqual(prune(detailB(), remoteC, { title: 'C' }), {});
});

test('the page records the loaded document title when a detail opens', () => {
  assert.match(read('src/pages/FavoritesPage.tsx'), /hydrated !== listed && hydrated\?\.__catalogSummary !== true\) \{\s*favoritesStore\.rememberConfirmedMusicNoteTitle\(user\.uid, sourceId, listed, hydrated\);/);
});

// ── cover ────────────────────────────────────────────────────────────────────
const fakeCatalogServer = (rows) => {
  const server = { revision: 100, items: new Map(rows.map((item) => [item.id, item])), posts: 0 };
  const snapshot = () => ({
    schemaVersion: 4, authority: 'server', kind: 'musicNote', complete: true,
    revision: server.revision, items: [...server.items.values()],
    itemCount: server.items.size, generatedAtMs: server.revision,
  });
  server.fetch = async (_url, init) => {
    const reply = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
    if (init.method === 'GET') return reply(200, structuredClone(snapshot()));
    server.posts += 1;
    const delta = JSON.parse(init.body);
    if (delta.baseRevision !== server.revision) return reply(409, { revision: server.revision, itemCount: server.items.size });
    for (const item of delta.upserts) server.items.set(item.id, item);
    for (const id of delta.deletedIds) server.items.delete(id);
    server.revision += 1;
    return reply(200, { revision: server.revision, itemCount: server.items.size });
  };
  return server;
};

// Just the get/put surface the Catalog cache uses, kept across page reloads.
const fakeIndexedDb = (records) => {
  const later = (target, name, result) => queueMicrotask(() => { target.result = result; target[name]?.(); });
  const database = {
    objectStoreNames: { contains: () => true }, close: () => {},
    transaction: () => {
      const transaction = { objectStore: () => ({
        get: (key) => { const request = {}; later(request, 'onsuccess', structuredClone(records.get(key))); return request; },
        put: (value) => { records.set(value.key, structuredClone(value)); queueMicrotask(() => transaction.oncomplete?.()); },
      }) };
      return transaction;
    },
  };
  return { open: () => { const request = {}; later(request, 'onsuccess', database); return request; }, deleteDatabase: () => {} };
};

const createClient = (server, storage = new Map(), database = new Map()) => {
  const localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => { storage.set(key, String(value)); },
    removeItem: (key) => { storage.delete(key); },
  };
  const engine = loadModule('src/lib/userDataEngine.ts', {
    firebase: { auth: { currentUser: { uid: UID, getIdToken: async () => 'token' } }, getFirebaseAppCheckToken: async () => 'app-check' },
    musicNoteSavedState: savedState,
    musicNoteTitleRevision: titleRevision,
    userProfileCache: { readUserProfileCache: () => null },
    firestoreMeasured: { readAdaptiveListIndexDirtyRevision: () => 1, clearAdaptiveListIndexDirtyRevision: () => {} },
    catalogRuntimeDiagnostics: { markCatalogRuntimeDiagnostic: () => {} },
    catalogWarmCachePolicy: { canUseWarmCatalogWithoutRemote: () => false, readCatalogProfileRevision: () => 0 },
  }, {
    window: { location: { hostname: 'soridraw.com' } },
    localStorage, fetch: server.fetch, console: { ...console, warn: () => {} },
    setTimeout: (fn, ms) => (ms === 0 || ms === 250 || ms === 350 ? setTimeout(fn, 0) : 1),
    clearTimeout: () => {}, TextEncoder, URL, structuredClone, indexedDB: fakeIndexedDb(database),
  });
  return {
    engine, storage, database,
    stage: (rows, options) => engine.scheduleCatalogSnapshotPublishIfDirty('musicNote', UID, rows, options),
    flush: () => engine.flushPendingCatalogPublishes(UID),
    load: () => engine.readCatalogSnapshotCacheFirst('musicNote', UID),
  };
};

// The real post-commit hook for one exact Music Note write.
const commit = (client, syncItem, flags) => {
  const source = read('src/services/userDomainSyncService.ts');
  const start = source.indexOf('const stageCommittedMusicNoteExactItem = (');
  const end = source.indexOf('addV1MutationPostSuccessHook(async', start);
  const stage = vm.runInNewContext(`${toJs(source.slice(start, end), ts.ModuleKind.None)}\nstageCommittedMusicNoteExactItem`, {
    auth: { currentUser: { uid: UID } },
    resultDocumentId: () => '',
    projectCatalogItemForSync: client.engine.projectCatalogItemForSync,
    scheduleCatalogSnapshotPublishIfDirty: client.engine.scheduleCatalogSnapshotPublishIfDirty,
  });
  stage({ domain: 'musicNote', operation: 'update', uid: UID, documentIds: [syncItem.id], syncItem, ...flags }, undefined);
};

const cover = (stamp, url = 'https://img.test/c.png') => ({ sunoCoverUrl: url, sunoShareUrl: 'https://suno.test/s', sunoShareUrlUpdatedAt: stamp, sunoCoverFetchedAt: stamp });
const bigList = () => Array.from({ length: 400 }, (_, index) => row(`x${index}`, { genre: 'g'.repeat(4000) }));

test('a saved cover reaches other devices even if the tab closes with a large list pending', async () => {
  const server = fakeCatalogServer([row('a')]);
  const pc = createClient(server);
  await pc.load();
  const saved = row('a', { ...cover(20), updatedAtMs: 20 });
  commit(pc, saved, { mediaCatalogChanged: true });
  pc.stage([...bigList(), saved]); // the page's own whole-list stage
  const reopened = createClient(server, pc.storage);
  await reopened.load();
  await reopened.flush();
  const phone = createClient(server);
  assert.equal((await phone.load()).items.find((item) => item.id === 'a').sunoCoverUrl, cover(20).sunoCoverUrl);
});

test('a cover this device already previews in its cached Catalog is still published', async () => {
  const server = fakeCatalogServer([row('a')]);
  const pc = createClient(server);
  await pc.load();
  const saved = row('a', { ...cover(20), updatedAtMs: 20 });
  pc.engine.rememberMusicNoteMediaPreview(UID, saved, 20);
  commit(pc, saved, { mediaCatalogChanged: true });
  await pc.flush();
  assert.equal(server.items.get('a').sunoCoverUrl, cover(20).sunoCoverUrl);
  const app = read('src/App.tsx');
  assert.match(app, /mediaCatalogChanged: Boolean\(currentFavorite\)\s*&& \['sunoShareUrl', 'sunoCoverUrl', 'sunoLinks'\]/);
});

test('a cover write from a stale list row moves only the media fields', async () => {
  const server = fakeCatalogServer([row('a', { title: 'B', titleRevision: 2, updatedAtMs: 30, favoriteColorTag: 'red' })]);
  const pc = createClient(server);
  await pc.load();
  commit(pc, row('a', { ...cover(40), updatedAtMs: 40 }), { mediaCatalogChanged: true });
  await pc.flush();
  const published = server.items.get('a');
  assert.equal(published.title, 'B');
  assert.equal(published.titleRevision, 2);
  assert.equal(published.favoriteColorTag, 'red');
  assert.equal(published.sunoCoverUrl, cover(40).sunoCoverUrl);
});

test('an explicit cover removal is published, and an older write never replaces a newer cover', async () => {
  const server = fakeCatalogServer([row('a', { ...cover(20), updatedAtMs: 20 })]);
  const pc = createClient(server);
  await pc.load();
  commit(pc, row('a', { sunoCoverUrl: null, sunoShareUrl: null, sunoShareUrlUpdatedAt: 30, sunoCoverFetchedAt: null, updatedAtMs: 30 }), { mediaCatalogChanged: true });
  await pc.flush();
  assert.equal(server.items.get('a').sunoCoverUrl, null);
  commit(pc, row('a', { ...cover(10), updatedAtMs: 10 }), { mediaCatalogChanged: true });
  await pc.flush();
  assert.equal(server.items.get('a').sunoCoverUrl, null);
});

test('a write that does not touch the cover stages nothing', () => {
  const pc = createClient(fakeCatalogServer([row('a')]));
  commit(pc, row('a', { updatedAtMs: 20 }), {});
  assert.equal(pc.engine.getPendingCatalogPublishCount(UID), 0);
});

// Songs whose cover was already missing: opening the detail repairs that row.
const createRepair = (listed, canonical, unpublished = false) => {
  const calls = { reads: 0, published: [] };
  const { createMusicNoteCatalogRepair } = loadModule('src/lib/musicNoteCatalogRepair.ts', {
    musicNoteSavedState: savedState, musicNoteTitleRevision: titleRevision,
  });
  const repair = createMusicNoteCatalogRepair({
    readCatalogRows: async () => [listed],
    readCanonical: async () => { calls.reads += 1; return canonical; },
    publish: (_uid, rows, _ids, media = []) => { calls.published.push(...media.map((item) => item.sunoCoverUrl), ...rows.map((item) => item.title)); },
    isCoverUnpublished: () => unpublished,
  });
  return { calls, run: (visible) => repair(UID, [visible]) };
};

test('an existing row without its cover is repaired from the confirmed document', async () => {
  const canonical = row('a', cover(20));
  const missing = createRepair(row('a'), canonical);
  await missing.run(canonical);
  await missing.run(canonical);
  assert.deepEqual(missing.calls, { reads: 1, published: [canonical.sunoCoverUrl] });

  const previewOnly = createRepair(row('a', cover(20)), canonical, true); // this device's own overlay
  await previewOnly.run(canonical);
  assert.deepEqual(previewOnly.calls.published, [canonical.sunoCoverUrl]);
});

// The real repair against the real engine, as the page runs it on detail open.
const openForRepair = async (client, canonical) => {
  const calls = { reads: 0 };
  const { createMusicNoteCatalogRepair } = loadModule('src/lib/musicNoteCatalogRepair.ts', {
    musicNoteSavedState: savedState, musicNoteTitleRevision: titleRevision,
  });
  await createMusicNoteCatalogRepair({
    readCatalogRows: async () => (await client.engine.readCatalogSnapshotFromLocalCache('musicNote', UID)).items,
    readCanonical: async () => { calls.reads += 1; return canonical; },
    publish: client.engine.publishCanonicalMusicNoteCatalogRows,
    isCoverUnpublished: client.engine.isMusicNoteCoverOnlyOnThisDevice,
  })(UID, [canonical]);
  return calls;
};
// A new page over the same device storage. No full server read follows: the saved
// revision is current, so the page works from its cached Catalog.
const reload = (server, client) => createClient(server, client.storage, client.database);

test('a cover only this PC shows is still repaired after its cached Catalog was saved and the page reloaded', async () => {
  const server = fakeCatalogServer([row('a'), row('b')]);
  const pc = createClient(server);
  await pc.load();
  const canonical = row('a', cover(20));
  pc.engine.rememberMusicNoteMediaPreview(UID, canonical, 20);
  // An unrelated publish stores the overlay-merged snapshot on this device.
  pc.stage([row('b', { title: 'B', updatedAtMs: 30 })]);
  await pc.flush();
  assert.equal(server.items.get('a').sunoCoverUrl, undefined);
  const reloaded = reload(server, pc);
  reloaded.engine.rememberMusicNoteMediaPreview(UID, canonical, 20); // opening the detail records it again
  assert.equal((await openForRepair(reloaded, canonical)).reads, 1);
  await reloaded.flush();
  assert.equal(server.items.get('a').sunoCoverUrl, canonical.sunoCoverUrl);
  // Confirmed in the Catalog: later visits read nothing.
  const after = reload(server, reloaded);
  after.engine.rememberMusicNoteMediaPreview(UID, canonical, 20);
  assert.equal((await openForRepair(after, canonical)).reads, 0);
});

// The page's order: the list loads first, opening a detail records the overlay afterwards.
test('a cover the server Catalog already returns is not treated as unpublished', async () => {
  const canonical = row('a', cover(20));
  const server = fakeCatalogServer([canonical]);
  const phone = createClient(server);
  await phone.load();
  phone.engine.rememberMusicNoteMediaPreview(UID, canonical, 20);
  assert.equal((await openForRepair(phone, canonical)).reads, 0);
  // A device with no overlay record yet that lists from its cached Catalog only.
  const reloaded = createClient(server, new Map(), phone.database);
  await reloaded.engine.readCatalogSnapshotFromLocalCache('musicNote', UID);
  reloaded.engine.rememberMusicNoteMediaPreview(UID, canonical, 20);
  assert.equal((await openForRepair(reloaded, canonical)).reads, 0);
  assert.equal(server.posts, 0);
});

test('a healthy row, a removed cover or an unsaved cover publishes nothing', async () => {
  const canonical = row('a', cover(20));
  const healthy = createRepair(row('a', cover(20)), canonical);
  await healthy.run(canonical);
  const removed = createRepair(row('a', { sunoCoverUrl: null, sunoShareUrlUpdatedAt: 30 }), canonical);
  await removed.run(canonical);
  assert.deepEqual([healthy.calls.reads, removed.calls.reads], [0, 0]);

  const unsaved = createRepair(row('a'), row('a')); // the document has no cover yet
  await unsaved.run(canonical);
  assert.deepEqual(unsaved.calls.published, []);
});
