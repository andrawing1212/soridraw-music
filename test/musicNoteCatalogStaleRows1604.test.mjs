// #1604 — Music Note list (shared Catalog) vs canonical detail. Two isolated
// clients run the real userDataEngine against one fake compare-and-swap Catalog.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const read = (path) => readFileSync(`${process.env.SOURCE_ROOT || '.'}/${path}`, 'utf8');
const toJs = (code, module = ts.ModuleKind.CommonJS) => ts.transpileModule(code, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module },
}).outputText;

const loadModule = (path, stubs, globals) => {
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

const titleRevision = loadModule('src/lib/musicNoteTitleRevision.ts', {}, {});

const UID = 'u1';

const fakeCatalogServer = (rows) => {
  const server = { revision: 100, items: new Map(rows.map((row) => [row.id, row])), posts: 0 };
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
    for (const row of delta.upserts) server.items.set(row.id, row);
    for (const id of delta.deletedIds) server.items.delete(id);
    server.revision += 1;
    return reply(200, { revision: server.revision, itemCount: server.items.size });
  };
  return server;
};

const createClient = (server, storage = new Map()) => {
  const localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => { storage.set(key, String(value)); },
    removeItem: (key) => { storage.delete(key); },
  };
  const user = { uid: UID, getIdToken: async () => 'token' };
  const engine = loadModule('src/lib/userDataEngine.ts', {
    firebase: { auth: { currentUser: user }, getFirebaseAppCheckToken: async () => 'app-check' },
    musicNoteSavedState: { isMusicNoteItemRemoved: (item) => item?.hidden === true },
    musicNoteTitleRevision: titleRevision,
    userProfileCache: { readUserProfileCache: () => null },
    firestoreMeasured: { readAdaptiveListIndexDirtyRevision: () => 1, clearAdaptiveListIndexDirtyRevision: () => {} },
    catalogRuntimeDiagnostics: { markCatalogRuntimeDiagnostic: () => {} },
    catalogWarmCachePolicy: { canUseWarmCatalogWithoutRemote: () => false, readCatalogProfileRevision: () => 0 },
  }, {
    window: { location: { hostname: 'soridraw.com' } },
    localStorage, fetch: server.fetch, console: { ...console, warn: () => {} },
    // Automatic timers are not run: each test drives the existing flush itself.
    setTimeout: (fn, ms) => (ms === 0 || ms === 250 || ms === 350 ? setTimeout(fn, 0) : 1),
    clearTimeout: () => {}, TextEncoder, URL, structuredClone,
  });
  return {
    engine, storage,
    stage: (rows, options) => engine.scheduleCatalogSnapshotPublishIfDirty('musicNote', UID, rows, options),
    flush: () => engine.flushPendingCatalogPublishes(UID),
    load: () => engine.readCatalogSnapshotCacheFirst('musicNote', UID),
  };
};

const row = (id, extra = {}) => ({ id, firestoreId: id, uid: UID, createdAtMs: 1, updatedAtMs: 10, title: 'old', ...extra });

const stageCommitted = (client, context, result) => {
  const source = read('src/services/userDomainSyncService.ts');
  const start = source.indexOf('const stageCommittedMusicNoteExactItem = (');
  const end = source.indexOf('addV1MutationPostSuccessHook(async', start);
  const stage = vm.runInNewContext(`${toJs(source.slice(start, end), ts.ModuleKind.None)}\nstageCommittedMusicNoteExactItem`, {
    auth: { currentUser: { uid: UID } },
    resultDocumentId: () => '',
    projectCatalogItemForSync: client.engine.projectCatalogItemForSync,
    scheduleCatalogSnapshotPublishIfDirty: client.engine.scheduleCatalogSnapshotPublishIfDirty,
  });
  stage(context, result);
};

test('a committed title edit reaches the shared Catalog that other devices list from', async () => {
  const server = fakeCatalogServer([row('a')]);
  const pc = createClient(server);
  await pc.load();
  stageCommitted(pc, {
    domain: 'musicNote', operation: 'update', uid: UID, documentIds: ['a'], titleCatalogChanged: true,
    syncItem: row('a', { title: 'new', titleRevision: 1, updatedAtMs: 20 }),
  });
  assert.equal(pc.engine.getPendingCatalogPublishCount(UID), 1);
  await pc.flush();
  const phone = createClient(server);
  assert.equal((await phone.load()).items[0].title, 'new');
  const app = read('src/App.tsx');
  assert.match(app, /titleCatalogChanged: Boolean\(currentFavorite\) && hasMusicNoteTitleRevisionKeys\(updates\)/);
});

test('a non-title update is still not staged as a committed exact row', () => {
  const client = createClient(fakeCatalogServer([row('a')]));
  stageCommitted(client, {
    domain: 'musicNote', operation: 'update', uid: UID, documentIds: ['a'], syncItem: row('a', { updatedAtMs: 20 }),
  });
  assert.equal(client.engine.getPendingCatalogPublishCount(UID), 0);
});

test('a stale whole list does not roll back another device title or folder, even after a 409', async () => {
  const server = fakeCatalogServer([row('a'), row('b')]);
  const pc = createClient(server);
  await pc.load();
  const phone = createClient(server);
  await phone.load();
  phone.stage([row('a', { title: 'new', titleRevision: 1, updatedAtMs: 20, noteFolderId: 'f', noteFolderUpdatedAt: 20 })]);
  await phone.flush();
  const staleList = [row('a'), row('b', { title: 'pc edit', updatedAtMs: 30 })];
  pc.stage(staleList);
  await pc.flush(); // base revision conflict: refreshes, keeps the intent
  await pc.flush();
  assert.equal(server.items.get('a').title, 'new');
  assert.equal(server.items.get('a').noteFolderId, 'f');
  assert.equal(server.items.get('b').title, 'pc edit');
});

test('a newer non-title write from a stale row keeps the newer approved title', async () => {
  const server = fakeCatalogServer([row('a', { title: 'new', titleRevision: 2, updatedAtMs: 20 })]);
  const pc = createClient(server);
  await pc.load();
  pc.stage([row('a', { titleRevision: 1, favoriteColor: 'red', updatedAtMs: 30 })]);
  await pc.flush();
  assert.equal(server.items.get('a').title, 'new');
  assert.equal(server.items.get('a').titleRevision, 2);
  assert.equal(server.items.get('a').favoriteColor, 'red');
});

test('a folder move held by an older row publishes only the folder', async () => {
  const server = fakeCatalogServer([row('a', { title: 'new', updatedAtMs: 20 })]);
  const pc = createClient(server);
  await pc.load();
  pc.stage([row('a', { noteFolderId: 'f', noteFolderUpdatedAt: 40 })], { confirmedChangedIds: [] });
  await pc.flush();
  assert.equal(server.items.get('a').title, 'new');
  assert.equal(server.items.get('a').noteFolderId, 'f');
});

test('a committed row is not vetoed by a slower device clock', async () => {
  const server = fakeCatalogServer([row('a', { updatedAtMs: 999, titleRevision: 1 })]);
  const pc = createClient(server);
  await pc.load();
  pc.stage([row('a', { title: 'committed', titleRevision: 2, updatedAtMs: 20 })], { confirmedChangedIds: ['a'] });
  await pc.flush();
  assert.equal(server.items.get('a').title, 'committed');
});

test('a later stale list does not replace a newer row still waiting to publish', async () => {
  const server = fakeCatalogServer([row('a')]);
  const pc = createClient(server);
  await pc.load();
  pc.stage([row('a', { title: 'new', updatedAtMs: 20 })], { confirmedChangedIds: ['a'] });
  pc.stage([row('a')]);
  await pc.flush();
  assert.equal(server.items.get('a').title, 'new');
});

test('a committed save survives reload when the whole list exceeds the pending cap', async () => {
  const server = fakeCatalogServer([row('a')]);
  const pc = createClient(server);
  await pc.load();
  const big = Array.from({ length: 400 }, (_, index) => row(`x${index}`, { genre: 'g'.repeat(4000) }));
  pc.stage([...big, row('saved', { title: 'saved' })], { confirmedChangedIds: ['saved'] });
  const reloaded = createClient(server, pc.storage);
  assert.equal(reloaded.engine.getPendingCatalogPublishCount(UID), 1);
  await reloaded.load();
  await reloaded.flush();
  assert.equal(server.items.get('saved').title, 'saved');
});
