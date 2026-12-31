// #1604 — a removal mark left on one device must not hide, or delete from the
// shared Catalog, a song that another device has saved again.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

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
  id, firestoreId: id, uid: UID, createdAtMs: 1, updatedAtMs: 10, title: id, ...extra,
});

const fakeCatalogServer = (rows) => {
  const server = { revision: 100, items: new Map(rows.map((item) => [item.id, item])), gets: 0 };
  server.fetch = async (_url, init) => {
    const reply = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
    if (init.method === 'GET') {
      server.gets += 1;
      return reply(200, structuredClone({
        schemaVersion: 4, authority: 'server', kind: 'musicNote', complete: true,
        revision: server.revision, items: [...server.items.values()],
        itemCount: server.items.size, generatedAtMs: server.revision,
      }));
    }
    const delta = JSON.parse(init.body);
    if (delta.baseRevision !== server.revision) return reply(409, { revision: server.revision, itemCount: server.items.size });
    for (const item of delta.upserts) server.items.set(item.id, item);
    for (const id of delta.deletedIds) server.items.delete(id);
    server.revision += 1;
    return reply(200, { revision: server.revision, itemCount: server.items.size });
  };
  return server;
};

// One device: its own storage, removal marks and the real engine + recheck.
const createClient = (server, { canonical = new Map(), removed = new Set() } = {}) => {
  const storage = new Map();
  const localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => { storage.set(key, String(value)); },
    removeItem: (key) => { storage.delete(key); },
  };
  const user = { uid: UID, getIdToken: async () => 'token' };
  const engine = loadModule('src/lib/userDataEngine.ts', {
    firebase: { auth: { currentUser: user }, getFirebaseAppCheckToken: async () => 'app-check' },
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
    clearTimeout: () => {}, TextEncoder, URL, structuredClone,
  });
  const reads = [];
  const { createMusicNoteRemovalRecheck } = loadModule('src/lib/musicNoteRemovalRecheck.ts', { musicNoteSavedState: savedState });
  const recheck = createMusicNoteRemovalRecheck({
    readRemovedIds: () => new Set(removed),
    forgetRemovedIds: (_uid, ids) => ids.forEach((id) => removed.delete(id)),
    readCanonical: async (id) => {
      reads.push(id);
      const value = canonical.get(id);
      if (value instanceof Error) throw value;
      return typeof value === 'function' ? value() : value ?? null;
    },
  });
  engine.registerMusicNoteRemovalRecheck(recheck.recheck);
  return {
    engine, removed, reads, recheck,
    stage: (rows, options) => engine.scheduleCatalogSnapshotPublishIfDirty('musicNote', UID, rows, options),
    flush: () => engine.flushPendingCatalogPublishes(UID),
    load: () => engine.readCatalogSnapshotCacheFirst('musicNote', UID),
  };
};

// The phone unsaved 'a' earlier; the PC has since saved it again (canonical and Catalog).
const resavedOnPc = async ({ canonicalA = row('a', { saved: true, updatedAtMs: 30 }), removedOnPhone = true } = {}) => {
  const server = fakeCatalogServer([row('other')]);
  const removed = new Set();
  const canonical = new Map([['a', canonicalA]]);
  const phone = createClient(server, { canonical, removed });
  await phone.load();
  if (removedOnPhone) removed.add('a');
  const pc = createClient(server);
  await pc.load();
  pc.stage([row('a', { updatedAtMs: 30, saved: true })], { confirmedChangedIds: ['a'] });
  await pc.flush();
  assert.ok(server.items.has('a'));
  return { server, phone, pc };
};

// Any later write on the phone re-sends every removal mark with the list.
const phoneWritesSomethingElse = async (phone) => {
  phone.stage([row('other', { title: 'edited', updatedAtMs: 40 })], { deletedIds: [...phone.removed, 'a'] });
  await phone.flush(); // 409: the Catalog moved, so it is read again
  await phone.flush();
};

test('a stale removal mark does not delete the re-saved song from the shared Catalog', async () => {
  const { server, phone } = await resavedOnPc();
  await phoneWritesSomethingElse(phone);
  assert.ok(server.items.has('a'), 're-saved song was deleted from the shared Catalog');
  assert.equal(server.items.get('other').title, 'edited');
  assert.equal(phone.removed.has('a'), false);
  assert.deepEqual(phone.reads, ['a']);
});

test('reading the Catalog releases the stale mark so the song is listed again', async () => {
  const { phone } = await resavedOnPc();
  await phone.engine.refreshCatalogSnapshotAfterKnownMutation('musicNote', UID);
  assert.equal(phone.removed.has('a'), false);
  assert.deepEqual(phone.reads, ['a']);
});

for (const [name, canonicalA] of [
  ['soft-removed', row('a', { saved: false, favoriteRemoved: true })],
  ['in Trash', row('a', { hidden: true, trashedAt: 5 })],
  ['missing', null],
  ['owned by someone else', row('a', { uid: 'u2' })],
  ['unreadable', new Error('permission-denied')],
]) {
  test(`a song whose canonical document is ${name} stays removed`, async () => {
    const { server, phone } = await resavedOnPc({ canonicalA });
    await phoneWritesSomethingElse(phone);
    assert.equal(phone.removed.has('a'), true);
    assert.equal(server.items.has('a'), false);
  });
}

test('a healthy device reads no canonical document', async () => {
  const { server, phone } = await resavedOnPc({ removedOnPhone: false });
  await phone.engine.refreshCatalogSnapshotAfterKnownMutation('musicNote', UID);
  assert.deepEqual(phone.reads, []);
  assert.ok(server.items.has('a'));
});

test('the same Catalog row is checked once, a newer row is checked again, and reads are capped', async () => {
  const removed = new Set(['a']);
  const canonical = new Map();
  const phone = createClient(fakeCatalogServer([]), { canonical, removed });
  const check = (rows) => phone.recheck.recheck(UID, rows);
  await check([row('a')]);
  await check([row('a')]);
  assert.equal(phone.reads.length, 1);
  await check([row('a', { updatedAtMs: 11 })]);
  assert.equal(phone.reads.length, 2);
  const many = Array.from({ length: 50 }, (_, index) => row(`n${index}`));
  many.forEach((item) => removed.add(item.id));
  await check(many);
  await check(many);
  assert.equal(phone.reads.length, 20);
});

test('a removal made while the canonical read is running is not undone', async () => {
  const removed = new Set(['a']);
  let phone;
  const canonical = new Map([['a', () => { phone.recheck.noteRemoved(['a']); return row('a', { saved: true }); }]]);
  phone = createClient(fakeCatalogServer([]), { canonical, removed });
  assert.equal((await phone.recheck.recheck(UID, [row('a')])).length, 0);
  assert.equal(removed.has('a'), true);
});

// Lists that already diverged before this change: no write happens on the device.
const repairClient = (server, canonical) => {
  const client = createClient(server);
  const reads = [];
  const { createMusicNoteCatalogRepair } = loadModule('src/lib/musicNoteCatalogRepair.ts', {
    musicNoteSavedState: savedState, musicNoteTitleRevision: titleRevision,
  });
  const repair = createMusicNoteCatalogRepair({
    // Like the app: the device's own copy, no network.
    readCatalogRows: async () => (await client.engine.readCatalogSnapshotFromLocalCache('musicNote', UID)
      ?? await client.load())?.items ?? null,
    readCanonical: async (id) => { reads.push(id); return canonical.get(id) ?? null; },
    publish: (...args) => client.engine.publishCanonicalMusicNoteCatalogRows(...args),
  });
  const removed = (ids) => {
    repair.noteRemoved?.(ids);
    client.engine.cancelPendingMusicNoteCatalogUpserts?.(UID, ids);
  };
  return { ...client, reads, removed, repair: (rows) => repair(UID, rows) };
};

test('a stale list title is replaced from the canonical document, only its title fields', async () => {
  const server = fakeCatalogServer([row('a', { title: 'old title', genre: 'listed' })]);
  const device = repairClient(server, new Map([['a', row('a', { title: 'new title', titleRevision: 2, genre: 'canonical' })]]));
  // What the open detail shows.
  await device.repair([row('a', { title: 'new title' })]);
  await device.flush();
  assert.equal(server.items.get('a').title, 'new title');
  assert.equal(server.items.get('a').genre, 'listed');
  assert.deepEqual(device.reads, ['a']);
});

test('a saved song the Catalog never received is published from the canonical document', async () => {
  const server = fakeCatalogServer([row('other')]);
  const device = repairClient(server, new Map([['a', row('a', { saved: true, lyrics: 'private' })]]));
  await device.repair([row('a')]);
  await device.flush();
  assert.equal(server.items.has('a'), true);
  assert.equal(server.items.get('a').lyrics, undefined);
  assert.equal(server.items.has('other'), true);
});

for (const [name, canonicalA] of [['deleted', null], ['soft-removed', row('a', { saved: false, favoriteRemoved: true })],
  ['in Trash', row('a', { hidden: true, trashedAt: 5 })], ['owned by someone else', row('a', { uid: 'u2' })]]) {
  test(`a ${name} song only this device still shows is not put back`, async () => {
    const server = fakeCatalogServer([row('other')]);
    const device = repairClient(server, new Map([['a', canonicalA]]));
    assert.equal((await device.repair([row('a')])).length, 0);
    await device.flush();
    assert.equal(server.items.has('a'), false);
  });
}

test('an unconfirmed or older local title never overwrites the list; agreeing rows read nothing', async () => {
  const server = fakeCatalogServer([row('a', { title: 'kept', titleRevision: 3 })]);
  const device = repairClient(server, new Map([['a', row('a', { title: 'kept', titleRevision: 3 })]]));
  assert.equal((await device.repair([row('a', { title: 'kept' })])).length, 0);
  assert.deepEqual(device.reads, []);
  assert.equal((await device.repair([row('a', { title: 'local draft' })])).length, 0);
  assert.equal((await device.repair([row('a', { title: 'local draft' })])).length, 0);
  assert.deepEqual(device.reads, ['a']);
  await device.flush();
  assert.equal(server.items.get('a').title, 'kept');
});

test('the app repairs on detail open and on the first server Catalog', () => {
  assert.match(read('src/pages/FavoritesPage.tsx'), /repairMusicNoteCatalogRows\(ownerUid, \[\{ \.\.\.nextSong/);
  assert.match(read('src/App.tsx'), /repairMusicNoteCatalogRows\(currentUser\.uid, unlisted\)/);
});

test('a song removed while its canonical document is being read is not put back', async () => {
  const server = fakeCatalogServer([row('a'), row('b')]);
  const device = repairClient(server, new Map([
    ['a', row('a', { title: 'new a' })], ['b', row('b', { title: 'new b' })],
  ]));
  const running = device.repair([row('a', { title: 'new a' }), row('b', { title: 'new b' })]);
  // Trash on this device: the deletion is staged while the reads are running.
  device.stage([], { deletedIds: ['a'] });
  device.removed(['a']);
  await running;
  await device.flush();
  await device.flush();
  assert.equal(server.items.has('a'), false);
  assert.equal(server.items.get('b').title, 'new b');
});

test('a removal that arrives after the repair was queued cancels that row', async () => {
  const server = fakeCatalogServer([row('other')]);
  const device = repairClient(server, new Map([['a', row('a', { saved: true })]]));
  await device.repair([row('a')]);
  // Another device removed it before the queued delta was sent.
  device.removed(['a']);
  await device.flush();
  assert.equal(server.items.has('a'), false);
});

test('the app reports every removal path to the list repair', () => {
  const app = read('src/App.tsx');
  assert.match(app, /safeIds\.forEach\(\(id\) => tombstones\.add\(id\)\);\s+noteMusicNoteRemoval\(uid, safeIds\);/);
  assert.match(app, /if \(isTrashSignal\) noteMusicNoteRemoval\(uid, exactDocumentIds\);/);
  assert.match(app, /if \(isTrashMove\) \{\s+if \(user\?\.uid\) noteMusicNoteRemoval\(user\.uid, \[id\]\);/);
});

// The device's Catalog copy is behind: another device changed the same row since.
const behindDevice = async (change) => {
  const server = fakeCatalogServer([row('a', { title: 'old title', color: 'red', isLocked: false })]);
  const device = repairClient(server, new Map([['a', row('a', { title: 'new title', titleRevision: 2 })]]));
  await device.load();
  const other = createClient(server);
  await other.load();
  change(other);
  await other.flush();
  await device.repair([row('a', { title: 'new title' })]);
  await device.flush(); // 409: the Catalog moved, so it is read again
  await device.flush();
  return server;
};

test('a title repair from a behind device keeps the other fields another device changed', async () => {
  const server = await behindDevice((other) => other.stage(
    [row('a', { title: 'old title', color: 'blue', isLocked: true, updatedAtMs: 50 })], { confirmedChangedIds: ['a'] },
  ));
  assert.equal(server.items.get('a').title, 'new title');
  assert.equal(server.items.get('a').color, 'blue');
  assert.equal(server.items.get('a').isLocked, true);
});

test('a title repair never adds back a row another device removed meanwhile', async () => {
  const server = await behindDevice((other) => other.stage([], { deletedIds: ['a'] }));
  assert.equal(server.items.has('a'), false);
});

test('a title repair does not replace a higher title revision published meanwhile', async () => {
  const server = await behindDevice((other) => other.stage(
    [row('a', { title: 'newest title', titleRevision: 3, updatedAtMs: 50 })], { confirmedChangedIds: ['a'] },
  ));
  assert.equal(server.items.get('a').title, 'newest title');
});

// Another device changes the row while an unconfirmed list row for it is still queued here.
const queuedListThenRepair = async (change) => {
  const server = fakeCatalogServer([row('a', { title: 'old title', color: 'red' })]);
  const device = repairClient(server, new Map([['a', row('a', { title: 'new title', titleRevision: 2 })]]));
  await device.load();
  // A plain list write: queued, not confirmed, not sent yet.
  device.stage([row('a', { title: 'old title', color: 'red' })]);
  const other = createClient(server);
  await other.load();
  change(other);
  await other.flush();
  await device.repair([row('a', { title: 'new title' })]);
  await device.flush();
  await device.flush();
  return server;
};

test('a queued list row does not become a trusted full row because of a repair', async () => {
  const server = await queuedListThenRepair((other) => other.stage(
    [row('a', { title: 'old title', color: 'blue', updatedAtMs: 50 })], { confirmedChangedIds: ['a'] },
  ));
  assert.equal(server.items.get('a').title, 'new title');
  assert.equal(server.items.get('a').color, 'blue');
});

test('a queued list row does not add back a row removed meanwhile', async () => {
  const server = await queuedListThenRepair((other) => other.stage([], { deletedIds: ['a'] }));
  assert.equal(server.items.has('a'), false);
});

test('a colour saved while a title repair is still queued is published with it', async () => {
  const server = fakeCatalogServer([row('a', { title: 'old title', color: 'red' })]);
  const device = repairClient(server, new Map([['a', row('a', { title: 'new title', titleRevision: 2 })]]));
  await device.load();
  await device.repair([row('a', { title: 'new title' })]);
  const source = read('src/services/userDomainSyncService.ts');
  const start = source.indexOf('const stageCommittedMusicNoteColor = (');
  const end = source.indexOf('// A canonical save/restore has ONE', start);
  const stageColor = vm.runInNewContext(`${ts.transpileModule(source.slice(start, end), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText}\nstageCommittedMusicNoteColor`, {
    auth: { currentUser: { uid: UID } },
    projectCatalogItemForSync: device.engine.projectCatalogItemForSync,
    scheduleCatalogSnapshotPublishIfDirty: device.engine.scheduleCatalogSnapshotPublishIfDirty,
  });
  stageColor({
    domain: 'musicNote', operation: 'update', colorCatalogChanged: true, uid: UID, documentIds: ['a'],
    syncItem: row('a', { title: 'old title', color: 'blue', updatedAtMs: 20 }),
  });
  await device.flush();
  assert.equal(server.items.get('a').color, 'blue');
  assert.equal(server.items.get('a').title, 'new title');
});
