import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const source = (path) => readFileSync(path, 'utf8');
const transpile = (code) => ts.transpileModule(code, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;

test('Music Note sync fences stale responses for manual and background reads', async () => {
  const engine = source('src/lib/userDataEngine.ts');
  const start = engine.indexOf('const readRemoteCatalogSnapshot =');
  const end = engine.indexOf('export const readCatalogSnapshotCacheFirst', start);
  assert.ok(start >= 0 && end > start);
  const auth = { currentUser: { uid: 'owner' } };
  const calls = [];
  let status = 200;
  let revision = 6;
  let knownRevision = 6;
  let localRevision = 5;
  let responseGate = null;
  const [getManual, getBackground] = runInNewContext(transpile(engine.slice(start, end).replace('export const', 'const'))
    + '\n[readMusicNoteCatalogForManualSync, readRemoteCatalogSnapshot];', {
    auth,
    console: { warn() {} },
    isPreviewCatalogEnabled: () => true,
    catalogKey: (kind, uid) => uid + ':' + kind,
    catalogMemory: new Map(),
    readKnownRemoteCatalogRevision: () => knownRevision,
    readCatalogSnapshotFromLocalCache: async () => ({ revision: localRevision }),
    authenticatedHeaders: async () => ({}),
    resolveCatalogEndpoint: () => 'https://fixture.invalid',
    markCatalogRuntimeDiagnostic() {},
    isValidSnapshot: () => true,
    applyMusicNoteMediaOverlaysToSnapshot: (_uid, snapshot) => snapshot,
    writeCatalogSnapshotToLocalCache: () => assert.fail('manual check must not replace the durable Catalog'),
    fetch: async (url, init) => {
      calls.push({ url, init });
      if (responseGate) await responseGate;
      return { status, ok: status === 200, json: async () => ({ revision }), text: async () => '' };
    },
  });

  const [first, second] = await Promise.all([getManual('owner'), getManual('owner')]);
  assert.equal(first, second);
  assert.equal(first.revision, 6);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].init.method, 'GET');
  assert.equal(calls[0].init.headers['X-Soridraw-Require-Revision'], '6');
  assert.equal(calls[0].init.headers['X-Soridraw-Known-Revision'], undefined);

  localRevision = 7;
  assert.equal(await getManual('owner'), null, 'older content cannot replace a newer local view');
  localRevision = 5;
  status = 409;
  assert.equal(await getManual('owner'), null, 'repair-required must remain read-only');
  assert.equal(calls.length, 3, 'no retry or bootstrap POST');
  assert.equal(await getManual('another-owner'), null);
  assert.equal(calls.length, 3);

  let release;
  status = 200;
  responseGate = new Promise((resolve) => { release = resolve; });
  const inFlight = getManual('owner');
  await new Promise((resolve) => setImmediate(resolve));
  knownRevision = 7;
  release();
  assert.equal(await inFlight, null, 'a newer revision during the request fences its response');

  knownRevision = 6;
  responseGate = new Promise((resolve) => { release = resolve; });
  const staleBackground = getBackground('musicNote', 'owner', 6, { revision: 5 });
  await new Promise((resolve) => setImmediate(resolve));
  knownRevision = 7;
  release();
  assert.equal(await staleBackground, null, 'late background response must not commit or start a repair');
  assert.equal(calls.filter((call) => call.init.method !== 'GET').length, 0);
});

test('latest Explore cache inserts an older publication in time order and leaves popular membership alone', () => {
  const service = source('src/services/exploreSessionCache.ts');
  const start = service.indexOf('export const upsertExploreFeedSessionCacheRow');
  const end = service.indexOf('export const removeExploreFeedSessionCacheRow', start);
  assert.ok(start >= 0 && end > start);
  const newest = { id: 'newest', publishedAt: 300 };
  const middle = { id: 'middle', published_at: 200 };
  const oldest = { id: 'oldest', publishedAt: 100 };
  const latest = '/v1/feed?sort=latest';
  const popular = '/v1/feed?sort=popular';
  const caches = new Map([[latest, [newest, oldest]], [popular, [oldest, newest]]]);
  const upsert = runInNewContext(transpile(service.slice(start, end).replace('export const', 'const'))
    + '\nupsertExploreFeedSessionCacheRow;', {
    URL,
    window: { location: { origin: 'https://fixture.invalid' } },
    rewriteLoadedFeedRows075(transform) {
      for (const [url, rows] of caches) {
        const updated = transform(url, rows);
        if (updated) caches.set(url, updated);
      }
    },
  });
  upsert(middle.id, middle);
  assert.equal(caches.get(latest).map((row) => row.id).join(','), 'newest,middle');
  assert.deepEqual(caches.get(popular), [oldest, newest]);
  upsert(newest.id, { ...newest, title: 'Confirmed title' });
  assert.equal(caches.get(latest)[0].title, 'Confirmed title');
  assert.equal(caches.get(popular)[1].title, 'Confirmed title');
});

test('admin settings save handlers refuse to replace settings after a failed read', async () => {
  const settings = source('src/pages/AdminAppSettingsPage.tsx');
  const start = settings.indexOf('  const saveNavigationSettings = async');
  const cliche = settings.indexOf('  const saveClicheGuard = async', start);
  const boundary = /(?:^|\n)  (?:const |return )/g;
  boundary.lastIndex = cliche + '  const saveClicheGuard'.length;
  const end = boundary.exec(settings)?.index ?? -1;
  assert.ok(start >= 0 && cliche > start && end > cliche);
  const [saveNavigation, saveCliche] = runInNewContext(transpile(settings.slice(start, end))
    + '\n[saveNavigationSettings, saveClicheGuard];', {
    isLoading: false, navigationLoadFailed: true, hasUnsavedNavigationChanges: true,
    isClicheLoading: false, clicheLoadFailed: true,
    setIsSavingSettings: () => assert.fail('navigation write handler ran after load failure'),
    setIsSavingCliche: () => assert.fail('lyric setting write handler ran after load failure'),
  });
  await saveNavigation();
  await saveCliche();
});


test('Studio language selection invokes generation only on the explicit button', () => {
  const code = source('src/components/music/LyricLanguageAddCard.tsx')
    .replace(/^import .*;\r?$/gm, '')
    .replace('export default function', 'function');
  const generated = [];
  let selected = '';
  const Card = runInNewContext(ts.transpileModule(code, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React },
  }).outputText + '\nLyricLanguageAddCard;', {
    React: { createElement: (type, props, ...children) => ({ type, props, children }) },
    useState: () => [selected, (value) => { selected = value; }],
    Languages: 'icon',
  });
  const props = {
    options: [{ value: 'en', label: '영어' }, { value: 'ja', label: '일본어' }],
    sourceLabel: '현재 곡', disabled: false, onGenerate: (lang) => generated.push(lang),
  };
  const tree = Card(props);
  tree.children[0].props.onChange({ target: { value: 'ja' } });
  assert.deepEqual(generated, []);
  Card({ ...props, disabled: true }).children[1].children[2].props.onClick();
  assert.deepEqual(generated, []);
  Card(props).children[1].children[2].props.onClick();
  assert.deepEqual(generated, ['ja']);
});


test('creation notices read the current account cache only on demand', () => {
  const app = source('src/App.tsx');
  const start = app.indexOf('  const readStudioCreationNotices =');
  const end = app.indexOf('  const openStudioCreationNotice =', start);
  assert.ok(start >= 0 && end > start);
  const reads = [];
  const auth = { currentUser: { uid: 'account' } };
  const songs = [
    { id: 'first', createdAt: 100, title: 'First', uid: 'account' },
    { id: 'other', createdAt: 300, title: 'Other account', ownerUid: 'another' },
    { id: 'second', createdAt: 200, title: 'Second' },
  ];
  const read = runInNewContext(transpile(app.slice(start, end)) + '\nreadStudioCreationNotices;', {
    auth,
    user: { uid: 'account' },
    loadRecentSongsCache: (uid) => { reads.push(uid); return { history: songs }; },
    buildRecentSongSyncKey: (song) => song.id,
    getTimestampMs: (value) => value,
    formatTitleWithoutGenre: (song) => song.title,
    projectRecentLinkedNoteTitle: (song) => song,
    recentLinkedNoteTitleIndex: new Map(),
    formatStudioDashboardTime: String,
  });
  assert.deepEqual(reads, []);
  assert.equal(Array.from(read(), (notice) => notice.title).join(','), 'Second,First');
  auth.currentUser.uid = 'different';
  assert.equal(read().length, 0);
  assert.deepEqual(reads, ['account']);
});

const sliceBetween = (code, startMarker, endMarker) => {
  const start = code.indexOf(startMarker);
  const end = code.indexOf(endMarker, start + startMarker.length);
  assert.ok(start >= 0 && end > start, `missing ${startMarker}`);
  return code.slice(start, end);
};

test('A-batch notification panel opens account-local creation history with remote reads and writes off', () => {
  const trigger = source('src/components/studio/StudioCreationNotifications.tsx');
  const panel = source('src/components/studio/NotificationPanel.tsx');
  const inbox = source('src/services/notifications/notificationInbox004.ts');
  const accounts = source('src/services/notifications/notificationAccountSyncCore003.ts');
  assert.match(trigger, /setNotices\(open \? null : readNotices\(\)\)/);
  assert.match(panel, /creationNotices\.filter\(\(notice\) => notice\.uid === uid\)/);
  assert.match(inbox, /NOTIFICATION_INBOX_ENABLED_004: boolean = false/);
  assert.match(accounts, /NOTIFICATION_ACCOUNT_SYNC_ENABLED_003 = false/);
  assert.doesNotMatch(panel, /setExploreFollow/);
});

test('Studio split uses 50/50 when no split preference is stored', () => {
  const code = source('src/components/studio/LiteStudioSplitWorkspace.tsx');
  const consts = sliceBetween(code, 'const WIDE_STORAGE_KEY', '\nconst getSplitProfile');
  const fns = sliceBetween(code, 'const getStorageKey =', '\nconst getSplitBounds')
    + sliceBetween(code, 'const clampToBounds =', '\nconst readStoredCollapse');
  const store = new Map();
  const window = { localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null) } };
  const read = runInNewContext(`${transpile(consts + fns)}\nreadStoredPercent;`, { window });
  assert.equal(read('wide'), 50);
  store.set('soridraw_lite_studio_split_percent_v2', '60');
  assert.equal(read('wide'), 60);
});

test('Music Note validates a warm Catalog once per tab session, Library stays cache-first', async () => {
  const engine = source('src/lib/userDataEngine.ts');
  const helpers = sliceBetween(engine, 'const MUSIC_NOTE_SESSION_VERIFY_TTL_MS', '\nconst readRemoteCatalogSnapshot');
  const cacheFirst = sliceBetween(engine, 'export const readCatalogSnapshotCacheFirst', '\nconst stableItemHash')
    .replace('export const', 'const');
  const policy = source('src/lib/catalogWarmCachePolicy.ts').replace(/^export /gm, '');
  const store = new Map();
  const sessionStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
  // Real failure state: stale local Catalog revision above an old profile hint.
  const local = { revision: 1791243318076, items: [] };
  const remote = { revision: 1796472063465, items: [] };
  const calls = [];
  const validated = new Set();
  const context = {
    sessionStorage, Date,
    catalogKey: (kind, uid) => `${uid}:${kind}`,
    catalogReadInFlight: new Map(),
    catalogLastReadSources: new Map(),
    catalogRemoteValidatedSessionKeys: validated,
    auth: { currentUser: { uid: 'owner' } },
    readCatalogSnapshotFromLocalCache: async () => local,
    readKnownRemoteCatalogRevision: () => 1790812720087,
    readRemoteCatalogSnapshot: async (kind, uid, minimum, localSnapshot, manual, verifyOnly) => {
      calls.push({ kind, minimum, manual, verifyOnly });
      validated.add(`${uid}:${kind}`);
      context.markMusicNoteCatalogSessionVerified(`${uid}:${kind}`, remote.revision);
      return remote;
    },
  };
  runInNewContext(`${transpile(policy + helpers + cacheFirst)}
    this.readCatalogSnapshotCacheFirst = readCatalogSnapshotCacheFirst;
    this.markMusicNoteCatalogSessionVerified = markMusicNoteCatalogSessionVerified;`, context);
  const read = context.readCatalogSnapshotCacheFirst;

  assert.equal(await read('musicNote', 'owner'), remote, 'stale warm cache must be validated on first entry');
  assert.deepEqual(calls, [{ kind: 'musicNote', minimum: 0, manual: false, verifyOnly: true }]);
  assert.equal(await read('library', 'owner'), local, 'Library keeps warm cache without a request');
  assert.equal(calls.length, 1);

  // A new tab within 5 minutes reuses the validated revision with zero reads.
  validated.clear();
  local.revision = remote.revision;
  assert.equal(await read('musicNote', 'owner'), local);
  assert.equal(calls.length, 1);
});

test('PR1563 review fixes: no revival on Sync, first load on empty devices, curated without revision', () => {
  const app = source('src/App.tsx');
  const sync = app.slice(app.indexOf('const refreshFavoritesFromServerFirstPage'), app.indexOf('const refreshFavoritesFromServerFirstPage') + 6000);
  assert.ok(!/!incomingIds\.has\(/.test(sync), 'Sync must not keep every row missing from the Catalog');
  assert.match(sync, /favoriteVersion > bundleVersion/);
  assert.match(source('src/lib/userDataEngine.ts'), /const verifyOnly = kind === 'musicNote' && !sessionValidated && !!local;/);
  const curated = source('src/services/exploreCurationService.ts');
  assert.ok(!curated.includes("throw new Error('Curated body revision unavailable.')"));
  assert.match(curated, /expectedRevision && revision && revision !== expectedRevision/);
});

test('My Note folders read multi-folder membership like PREVIEW', () => {
  const page = source('src/pages/FavoritesPage.tsx');
  const fn = sliceBetween(page, 'const getMyNoteFolderIdsFromSong =', '\nconst isFavoriteSoftRemoved');
  const read = runInNewContext(`${transpile(fn)}\ngetMyNoteFolderIdsFromSong;`, {});
  // Real PREVIEW shape: catalog keeps only the alias, primary is the first folder.
  assert.deepEqual(Array.from(read({ noteFolderId: '3', musicNoteFolderIds: ['3', 'ain'] })), ['3', 'ain']);
  assert.deepEqual(Array.from(read({ noteFolderIds: ['a'], noteFolderId: 'b' })), ['a', 'b']);
  assert.deepEqual(Array.from(read({ noteFolderIds: [] })), []);
  assert.deepEqual(Array.from(read({ noteFolderId: 'legacy' })), ['legacy']);
  assert.deepEqual(Array.from(read({})), []);
  assert.match(page, /getMyNoteFolderIdsFromSong\(song\)\.includes\(selectedMyNoteFolderId\)/);
  assert.match(source('src/lib/userDataEngine.ts'), /'musicNoteFolderIds', 'noteFolderIds'/);
});

test('committed folder changes publish exact Catalog rows with PREVIEW retry path', async () => {
  const engine = source('src/lib/userDataEngine.ts');
  const consts = sliceBetween(engine, 'const catalogPublishTimers =', '\nlet catalogDbPromise');
  const delta = sliceBetween(engine, 'const stableItemHash', '\nconst publishRemoteCatalogDelta');
  const queue = sliceBetween(engine, 'const flushCatalogPendingPublishOnce521', '\nexport const getPendingCatalogPublishCount')
    .replace(/export const/g, 'const');
  const timers = [];
  let dirty = 1;
  let local = { revision: 10, itemCount: 2, items: [
    { id: 'A', createdAtMs: 2, noteFolderIds: ['default'] },
    { id: 'B', createdAtMs: 1, noteFolderIds: ['x'] },
  ] };
  const published = [];
  const replies = [];
  const remoteReads = [];
  const context = {
    console: { warn() {} },
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
    Date,
    CATALOG_MAX_ITEMS: 5000, CATALOG_DELTA_MAX_CHANGES: 5000, CATALOG_SCHEMA_VERSION: 4,
    normalizeCatalogItems: (_kind, items) => items.map((item) => ({ ...item })),
    isValidSnapshot: () => true,
    makeCatalogMutationId: () => 'm',
    isPreviewCatalogEnabled: () => true,
    catalogKey: (kind, uid) => `${uid}:${kind}`,
    catalogPendingPublishes: new Map(),
    catalogPublishTimers: new Map(),
    readAdaptiveListIndexDirtyRevision: () => dirty,
    clearAdaptiveListIndexDirtyRevision: (_kind, revision) => { if (dirty === revision) dirty = 0; },
    readCatalogSnapshotFromLocalCache: async () => local,
    readKnownRemoteCatalogRevision: () => 0,
    readRemoteCatalogSnapshot: async () => { remoteReads.push(1); local = { ...local, revision: 20 }; return local; },
    publishRemoteCatalogDelta: async (_uid, body) => { published.push(body); return replies.shift(); },
    writeCatalogSnapshotToLocalCache: async (_k, _u, snap) => { local = snap; },
  };
  runInNewContext(`${transpile(consts + delta + queue)}
    this.schedule = scheduleCatalogSnapshotPublishIfDirty;
    this.pending = catalogPendingPublishes;`, context);
  const runTimer = async () => { const t = timers.shift(); t.fn(); for (let i = 0; i < 20; i++) await null; return t.ms; };

  // Local IndexedDB already shows A in 'default' while shared R2 missed it.
  context.schedule('musicNote', 'u', [{ id: 'A', createdAtMs: 2, noteFolderIds: ['default'] }], { confirmedChangedIds: ['A'] });
  // A later App full-list write merges instead of overwriting the committed row.
  context.schedule('musicNote', 'u', [{ id: 'B', createdAtMs: 1, noteFolderIds: ['x'] }], { deletedIds: [] });
  assert.equal(timers.length, 1, 'only the committed stage starts automatic delivery');
  assert.deepEqual([...context.pending.get('u:musicNote').confirmedChangedIds], ['A']);

  replies.push({ conflict: true, revision: 20, itemCount: 2 });
  assert.equal(await runTimer(), 1200);
  assert.equal(published.length, 1);
  assert.deepEqual([...published[0].upserts.map((item) => item.id)], ['A'], 'unchanged-looking committed row is still sent');
  assert.equal(remoteReads.length, 1, '409 refreshes the shared revision');
  assert.ok(context.pending.has('u:musicNote'), 'conflict keeps the intent');

  replies.push({ revision: 21, itemCount: 2 });
  assert.equal(await runTimer(), 3000, 'bounded PREVIEW retry delay');
  assert.equal(published[1].baseRevision, 20);
  assert.equal(context.pending.has('u:musicNote'), false, 'ACK clears the intent');
  assert.equal(timers.length, 0);
});

test('folder commit hook stages only confirmed rows; shared folder delete patches locally', () => {
  const sync = source('src/services/userDomainSyncService.ts');
  const stage = sliceBetween(sync, 'export const stageCommittedMusicNoteMembershipDelta', '\naddV1MutationPostSuccessHook')
    .replace('export const', 'const');
  const calls = [];
  const context = {
    projectCatalogItemForSync: (_kind, item) => item,
    scheduleCatalogSnapshotPublishIfDirty: (...args) => calls.push(args),
  };
  runInNewContext(`${transpile(stage)}\nthis.stage = stageCommittedMusicNoteMembershipDelta;`, context);
  context.stage({ domain: 'musicNote', operation: 'folder-update', uid: 'u', documentIds: ['A'],
    syncItems: [{ id: 'A', uid: 'u' }, { id: 'Z', uid: 'u' }, { id: 'B', uid: 'other' }] });
  context.stage({ domain: 'musicNote', operation: 'save', uid: 'u', documentIds: ['C'], syncItems: [{ id: 'C' }] });
  assert.equal(calls.length, 1);
  assert.deepEqual([...calls[0][3].confirmedChangedIds], ['A']);

  const page = source('src/pages/FavoritesPage.tsx');
  assert.match(page, /commitMusicNoteFolderUpdates\(affectedIds, fallbackUpdates, 'folder-delete'\);\s*\/\/[^\n]*\n\s*patchMusicNoteFolderMoveLocally\(affectedIds, fallbackUpdates\);/);
  assert.doesNotMatch(page, /const syncItems = chunk\.slice\(0, 10\)/);
});

test('committed Music Note Catalog pending intent survives reload until server ACK', async () => {
  const engine = source('src/lib/userDataEngine.ts');
  const state = sliceBetween(engine, 'const catalogPublishTimers =', '\nlet catalogDbPromise');
  const delta = sliceBetween(engine, 'const stableItemHash', '\nconst publishRemoteCatalogDelta');
  const queue = sliceBetween(engine, 'const flushCatalogPendingPublishOnce521', '\nexport const getCatalogRenderBatchSize')
    .replace(/export const/g, 'const');
  const storage = new Map();
  const published = [];
  const makeContext = (dirty) => {
    let local = {
      schemaVersion: 4, authority: 'server', kind: 'musicNote', revision: 10,
      items: [{ id: 'A', firestoreId: 'A', createdAtMs: 2, noteFolderIds: ['old'] }],
      itemCount: 1, complete: true, generatedAtMs: 10,
    };
    const context = {
      console: { warn() {} }, Date, TextEncoder,
      setTimeout: () => 1,
      clearTimeout: () => {},
      localStorage: {
        getItem: (key) => storage.has(key) ? storage.get(key) : null,
        setItem: (key, value) => storage.set(key, String(value)),
        removeItem: (key) => storage.delete(key),
      },
      utf8Size: (value) => new TextEncoder().encode(value).length,
      CATALOG_MAX_ITEMS: 5000, CATALOG_DELTA_MAX_CHANGES: 5000, CATALOG_SCHEMA_VERSION: 4,
      normalizeCatalogItems: (_kind, items) => items.map((item) => ({
        id: item.id, firestoreId: item.firestoreId || item.id, createdAtMs: item.createdAtMs || 1,
        ...(item.noteFolderIds ? { noteFolderIds: [...item.noteFolderIds] } : {}),
      })),
      isValidSnapshot: (_kind, snapshot) => snapshot.itemCount === snapshot.items.length,
      makeCatalogMutationId: () => 'pending-recovery-test',
      isPreviewCatalogEnabled: () => true,
      catalogKey: (kind, uid) => `${uid}:${kind}`,
      readAdaptiveListIndexDirtyRevision: () => dirty,
      clearAdaptiveListIndexDirtyRevision: (_kind, revision) => { if (dirty === revision) dirty = 0; },
      readCatalogSnapshotFromLocalCache: async () => local,
      readKnownRemoteCatalogRevision: () => 0,
      readRemoteCatalogSnapshot: async () => local,
      publishRemoteCatalogDelta: async (_uid, body) => {
        published.push(body);
        return { revision: body.revision, itemCount: body.nextItemCount };
      },
      writeCatalogSnapshotToLocalCache: async (_kind, _uid, snapshot) => { local = snapshot; },
    };
    runInNewContext(`${transpile(state + delta + queue)}
      this.schedule = scheduleCatalogSnapshotPublishIfDirty;
      this.pendingCount = getPendingCatalogPublishCount;
      this.flush = flushPendingCatalogPublishes;`, context);
    return context;
  };

  const firstTab = makeContext(1);
  firstTab.schedule('musicNote', 'owner', [
    { id: 'A', createdAtMs: 2, noteFolderIds: ['new'], rawLyrics: 'must-not-be-persisted' },
  ], { confirmedChangedIds: ['A'] });
  assert.equal(storage.size, 1, 'one compact pending record is persisted for the account/catalog');
  const [storageKey, raw] = [...storage.entries()][0];
  assert.equal(storageKey, 'soridraw_catalog_pending_v1:owner:musicNote');
  const saved = JSON.parse(raw);
  assert.equal(saved.dirtyRevision, 1);
  assert.deepEqual(Array.from(saved.confirmedChangedIds), ['A']);
  assert.equal(saved.sourceItems[0].rawLyrics, undefined, 'raw lyric content is not persisted');

  // Simulate a browser reload: in-memory maps and Firestore dirty counter reset,
  // while localStorage remains available to the new tab.
  const reloadedTab = makeContext(0);
  assert.equal(reloadedTab.pendingCount('owner'), 1, 'startup restores the durable intent');
  await reloadedTab.flush('owner');
  assert.equal(published.length, 1, 'restored intent publishes exactly one delta');
  assert.deepEqual(Array.from(published[0].upserts, (item) => item.id), ['A']);
  assert.deepEqual(Array.from(published[0].upserts[0].noteFolderIds), ['new']);
  assert.equal(storage.size, 0, 'successful ACK removes the persisted pending record');
  assert.equal(reloadedTab.pendingCount('owner'), 0);
});

// Fields this branch adds to the soridraw-media Worker projection. Removing them
// reproduces the currently deployed (pre-B) Worker until it is redeployed.
const B_BATCH_WORKER_FIELDS = ['noteFolderIds', 'noteFolderUpdatedAt', 'sharedNoteFolderUpdatedAt'];
const readWorkerMusicNoteFields = () => {
  const worker = source('cloudflare/media-worker/src/index.js');
  const list = sliceBetween(worker, 'const MUSIC_NOTE_CATALOG_FIELDS = [', '\n];');
  return [...list.matchAll(/'([^']+)'/g)].map((match) => match[1]);
};
// Same rule as the Worker's projectCatalogItem and its Firestore bootstrap select.
const projectLikeWorker = (fields, row) => Object.fromEntries(fields
  .filter((key) => row[key] !== undefined).map((key) => [key, row[key]]));

test('old soridraw-media Worker projection keeps My Note multi-folder membership and legacy single folders', () => {
  const newFields = readWorkerMusicNoteFields();
  for (const key of B_BATCH_WORKER_FIELDS) assert.ok(newFields.includes(key), `new Worker keeps ${key}`);
  const oldFields = newFields.filter((key) => !B_BATCH_WORKER_FIELDS.includes(key));
  assert.ok(oldFields.includes('musicNoteFolderIds') && oldFields.includes('noteFolderId'));

  const page = source('src/pages/FavoritesPage.tsx');
  const read = runInNewContext(`${transpile(sliceBetween(page, 'const getMyNoteFolderIdsFromSong =', '\nconst isFavoriteSoftRemoved'))}
    getMyNoteFolderIdsFromSong;`, {});
  const buildPatch = runInNewContext(`${transpile(sliceBetween(page, 'const buildMyNoteFolderMembershipPatch =', '\n  // Adds one My Note'))}
    buildMyNoteFolderMembershipPatch;`, { Date });
  const folders = [{ id: 'legacy', title: 'Legacy' }, { id: 'x', title: 'X' }];
  const ids = (row) => Array.from(read(row));

  // Existing single-folder song: adding a shortcut keeps the original folder as
  // primary, so app379 single-folder clients still show it where it was.
  const legacy = { id: 'A', uid: 'u', title: 'kept', noteFolderId: 'legacy', noteFolderTitle: 'Legacy' };
  assert.deepEqual(ids(legacy), ['legacy']);
  const added = { ...legacy, ...buildPatch([...ids(legacy), 'x'], folders) };
  assert.equal(added.noteFolderId, 'legacy');
  assert.equal(added.noteFolderTitle, 'Legacy');
  assert.deepEqual(Array.from(added.musicNoteFolderIds), Array.from(added.noteFolderIds));
  assert.deepEqual(ids(projectLikeWorker(oldFields, added)), ['legacy', 'x'], 'old Worker row keeps both folders via the alias');
  assert.deepEqual(ids(projectLikeWorker(newFields, added)), ['legacy', 'x']);

  // Removing the last shortcut stays unassigned on the old Worker; the legacy
  // primary is cleared too, so it is not resurrected.
  const cleared = { ...added, ...buildPatch([], folders) };
  assert.equal(cleared.noteFolderId, null);
  assert.deepEqual(ids(projectLikeWorker(oldFields, cleared)), []);

  // Legacy Catalog rows written before this change keep their single folder.
  assert.deepEqual(ids(projectLikeWorker(oldFields, { id: 'L', noteFolderId: 'legacy' })), ['legacy']);
  // An app379 client that later moves only noteFolderId never loses membership.
  assert.deepEqual(ids(projectLikeWorker(oldFields, { ...added, noteFolderId: 'y' })), ['legacy', 'x', 'y']);
});

test('folder delete keeps songs: default fallback only when the last My Note shortcut is removed', () => {
  const page = source('src/pages/FavoritesPage.tsx');
  const block = sliceBetween(page, "await persistMusicNoteFolders(mode, nextFolders, { immediate: true });", "setMusicNoteFolderDeleteArgs(null);");
  assert.match(block, /const nextIds = remaining\.length > 0 \? remaining : \['default'\];/);
  assert.match(block, /if \(!existing\.includes\(folder\.id\)\) return \[\];/, 'unrelated songs are not rewritten');
  assert.doesNotMatch(block, /deleteDoc|batch\.delete/, 'folder delete never deletes songs');
});

test('folder Catalog commit resolves rows from server-search/page sources outside favoritesStore', () => {
  const page = source('src/pages/FavoritesPage.tsx');
  const commit = sliceBetween(page, 'const commitMusicNoteIndividualFolderPatches =', '\n  // Adds one My Note');
  assert.match(commit, /exactById\.get\(id\)/);
  assert.match(commit, /activeFavoriteSource\.find/);
  assert.match(commit, /favorites\.find/);
});
test('committed Catalog intent survives Worker failure and settles on an old-Worker ACK', async () => {
  const engine = source('src/lib/userDataEngine.ts');
  const state = sliceBetween(engine, 'const catalogPublishTimers =', '\nlet catalogDbPromise');
  const delta = sliceBetween(engine, 'const stableItemHash', '\nconst publishRemoteCatalogDelta');
  const queue = sliceBetween(engine, 'const flushCatalogPendingPublishOnce521', '\nexport const getCatalogRenderBatchSize')
    .replace(/export const/g, 'const');
  const storage = new Map();
  let failures = 1;
  const published = [];
  let local = {
    schemaVersion: 4, authority: 'server', kind: 'musicNote', revision: 10,
    items: [{ id: 'A', firestoreId: 'A', createdAtMs: 2, musicNoteFolderIds: ['old'] }],
    itemCount: 1, complete: true, generatedAtMs: 10,
  };
  const context = {
    console: { warn() {} }, Date, TextEncoder,
    setTimeout: () => 1, clearTimeout: () => {},
    localStorage: {
      getItem: (key) => storage.has(key) ? storage.get(key) : null,
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: (key) => storage.delete(key),
    },
    utf8Size: (value) => new TextEncoder().encode(value).length,
    CATALOG_MAX_ITEMS: 5000, CATALOG_DELTA_MAX_CHANGES: 5000, CATALOG_SCHEMA_VERSION: 4,
    normalizeCatalogItems: (_kind, items) => items.map((item) => ({ ...item })),
    isValidSnapshot: (_kind, snapshot) => snapshot.itemCount === snapshot.items.length,
    makeCatalogMutationId: () => 'old-worker-ack',
    isPreviewCatalogEnabled: () => true,
    catalogKey: (kind, uid) => `${uid}:${kind}`,
    readAdaptiveListIndexDirtyRevision: () => 0,
    clearAdaptiveListIndexDirtyRevision: () => {},
    readCatalogSnapshotFromLocalCache: async () => local,
    readKnownRemoteCatalogRevision: () => 0,
    readRemoteCatalogSnapshot: async () => local,
    publishRemoteCatalogDelta: async (_uid, body) => {
      published.push(body);
      if (failures-- > 0) throw new Error('worker unavailable');
      // The deployed Worker's ACK shape is unchanged: revision + itemCount.
      return { revision: body.revision, itemCount: body.nextItemCount, duplicate: false };
    },
    writeCatalogSnapshotToLocalCache: async (_kind, _uid, snapshot) => { local = snapshot; },
  };
  runInNewContext(`${transpile(state + delta + queue)}
    this.schedule = scheduleCatalogSnapshotPublishIfDirty;
    this.pendingCount = getPendingCatalogPublishCount;
    this.flush = flushPendingCatalogPublishes;`, context);

  // Dirty counter is 0 (memory reset); stage through the persisted path directly.
  storage.set('soridraw_catalog_pending_v1:owner:musicNote', JSON.stringify({
    kind: 'musicNote', uid: 'owner', dirtyRevision: 3, confirmedChangedIds: ['A'],
    sourceItems: [{ id: 'A', firestoreId: 'A', createdAtMs: 2, noteFolderIds: ['new', 'x'], musicNoteFolderIds: ['new', 'x'] }],
    options: { deletedIds: [] },
  }));
  await context.flush('owner').catch(() => {});
  assert.equal(published.length, 1);
  assert.equal(storage.size, 1, 'a failed Worker call keeps the committed local change');
  assert.equal(context.pendingCount('owner'), 1);

  await context.flush('owner');
  assert.equal(published.length, 2);
  assert.deepEqual(Array.from(published[1].upserts[0].musicNoteFolderIds), ['new', 'x']);
  assert.equal(storage.size, 0, 'ACK clears the persisted intent');
  assert.deepEqual(Array.from(local.items[0].musicNoteFolderIds), ['new', 'x']);
});

test('Color outbox and receipts preserve reset, account scope and the newest click', () => {
  const saved = new Map();
  const localStorage = {
    get length() { return saved.size; },
    key: (i) => [...saved.keys()][i] ?? null,
    getItem: (key) => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: (key) => saved.delete(key),
  };
  const load = (name, extra = {}) => {
    const exports = {};
    const script = ts.transpileModule(source('src/lib/' + name + '.ts'), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    }).outputText;
    runInNewContext(script, { exports, localStorage, console, ...extra });
    return exports;
  };

  const outbox = load('colorPendingOutbox');
  const first = outbox.stageColorPending('owner', 'musicNote', 'note-a', 'red');
  const reset = outbox.stageColorPending('owner', 'musicNote', 'note-a', 'gray');
  const newest = outbox.stageColorPending('owner', 'musicNote', 'note-a', 'red');
  assert.equal(outbox.acknowledgeColorPending('owner', 'musicNote', first), false);
  assert.equal(outbox.acknowledgeColorPending('owner', 'musicNote', reset), false);
  assert.equal(load('colorPendingOutbox').readColorPending('owner', 'musicNote', 'note-a').token, newest.token);
  assert.equal(outbox.readColorPending('other', 'musicNote', 'note-a'), null);
  assert.equal(outbox.acknowledgeColorPending('owner', 'musicNote', newest), true);
  assert.equal(outbox.listColorPending('owner', 'musicNote').length, 0);

  const receipts = load('libraryColorReceipts');
  const key = 'workspace:colorTags:track-a:0';
  receipts.rememberLibraryColorReceipts('owner', 20, [{ key, scope: 'workspace', color: 'gray' }], 'remote');
  receipts.rememberLibraryColorReceipts('owner', 19, [{ key, scope: 'workspace', color: 'red' }], 'remote');
  assert.equal(receipts.confirmMatchingLibraryWorkspaceReceipts('owner', [{ id: 'track-a' }]).length, 0);
  assert.equal(receipts.readLibraryColorReceipts('owner')[key].color, 'gray');
  assert.equal(receipts.readLibraryColorReceipts('other')[key], undefined);
  assert.equal(receipts.confirmMatchingLibraryWorkspaceReceipts('owner', [{ id: 'track-a', colorTags: { 0: null } }])[0], key);
  assert.equal(receipts.readLibraryColorReceipts('owner')[key], undefined);


  const playlistKey = 'playlist:folder-a:item-a';
  receipts.rememberLibraryColorReceipts('owner', 100, [
    { key, scope: 'workspace', color: 'red' },
    { key: playlistKey, scope: 'playlist', color: 'red' },
  ], 'local');
  assert.equal(receipts.confirmMatchingLibraryWorkspaceReceipts('owner', [
    { id: 'track-a', colorTags: { 0: 'blue' }, updatedAt: 99 },
  ]).length, 0);
  assert.equal(receipts.confirmMatchingLibraryWorkspaceReceipts('owner', [
    { id: 'track-a', updatedAt: 101 },
  ]).length, 0);
  assert.equal(receipts.confirmMatchingLibraryWorkspaceReceipts('owner', [
    { id: 'track-a', colorTags: { 0: 'blue' }, updatedAt: 101 },
  ], new Set([key])).length, 0);
  assert.equal(receipts.confirmMatchingLibraryWorkspaceReceipts('owner', [
    { id: 'track-a', colorTags: { 0: 'blue' }, updatedAt: { toMillis: () => 101 } },
  ])[0], key);
  assert.equal(receipts.confirmMatchingLibraryPlaylistReceipts('owner', 'folder-b', [
    { id: 'item-a', colorTag: 'blue', updatedAt: 101 },
  ]).length, 0);
  assert.equal(receipts.confirmMatchingLibraryPlaylistReceipts('owner', 'folder-a', [
    { id: 'item-a', updatedAt: 101 },
  ]).length, 0);
  assert.equal(receipts.confirmMatchingLibraryPlaylistReceipts('owner', 'folder-a', [
    { id: 'item-a', colorTag: 'blue', colorUpdatedAtMs: 101 },
  ], new Set([playlistKey])).length, 0);
  assert.equal(receipts.confirmMatchingLibraryPlaylistReceipts('owner', 'folder-a', [
    { id: 'item-a', colorTag: 'blue', colorUpdatedAtMs: 101 },
  ])[0], playlistKey);
  receipts.rememberLibraryColorReceipts('owner', 102, [
    { key: playlistKey, scope: 'playlist', color: 'gray' },
  ], 'remote');
  assert.equal(receipts.confirmMatchingLibraryPlaylistReceipts('owner', 'folder-a', [
    { id: 'item-a', colorTag: null },
  ])[0], playlistKey);

  const events = [];
  const recovery = load('colorLocalRecovery', {
    window: { dispatchEvent: (event) => events.push(event) },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init.detail; } },
  });
  localStorage.setItem('soridraw.favoriteColorTags.owner', JSON.stringify({ 'note-a': 'gray' }));
  assert.equal(recovery.applyInspectedColorsToDevice('owner', 'soridraw.favoriteColorTags', {
    'note-a': 'red', 'note-b': 'blue', rejected: 'invalid',
  }), 1);
  assert.deepEqual(JSON.parse(localStorage.getItem('soridraw.favoriteColorTags.owner')), {
    'note-a': 'gray', 'note-b': 'blue',
  });
  assert.equal(events[0].detail.uid, 'owner');
  assert.equal(localStorage.getItem('soridraw.favoriteColorTags.other'), null);
});

test('Music Note and Library preserve device colors when an old Catalog omits color fields', () => {
  const favorite = source('src/pages/FavoritesPage.tsx');
  const library = source('src/pages/SunoLibraryPage.tsx');
  const getNote = runInNewContext(transpile(favorite.slice(
    favorite.indexOf('  const getFavoriteColorValue'),
    favorite.indexOf('  const getFavoriteColorHex'),
  )) + '\ngetFavoriteColorValue;', {
    favoriteColorMap: { 'note-a': 'blue' },
    FAVORITE_COLOR_OPTIONS: ['gray', 'blue', 'red'].map((value) => ({ value })),
    favoriteLocalColorHoldRef: { current: new Map() },
    favoriteRemoteColorRef: { current: new Map() },
    pendingFavoriteColorIdsRef: { current: new Set() },
  });
  assert.equal(getNote({ id: 'note-a' }), 'blue');
  assert.equal(getNote({ id: 'note-a', favoriteColorTag: null, colorTag: 'red' }), 'gray');
  assert.equal(getNote({ id: 'note-a', colorTag: 'red' }), 'red');

  const getWorkspace = runInNewContext(transpile(library.slice(
    library.indexOf('  const getWorkspaceItemColor'),
    library.indexOf('  const isWorkspaceItemVisible'),
  )) + '\ngetWorkspaceItemColor;', {
    getWorkspaceColorField: () => 'colorTags',
    getWorkspaceColorKey: () => 'workspace:colorTags:track-a:0',
    workspaceLocalColorMap: { 'workspace:colorTags:track-a:0': 'blue' },
    workspaceLocalColorHoldRef: { current: new Map() },
    remoteWorkspaceColorRef: { current: new Map() },
    pendingWorkspaceColorKeysRef: { current: new Set() },
  });
  assert.equal(getWorkspace({ id: 'track-a' }, 0), 'blue');
  assert.equal(getWorkspace({ id: 'track-a', colorTags: { 0: null } }, 0), 'gray');
  assert.equal(getWorkspace({ id: 'track-a', colorTags: { 0: 'red' } }, 0), 'red');
});

test('Color preview batches changed rows on the existing account path without leaking another account', async () => {
  const service = source('src/services/userDomainSyncService.ts');
  const block = service.slice(service.indexOf('export const COLOR_SELECTION_SYNC_EVENT'),
    service.indexOf('const RECENT_SONGS_SYNC_EVENT')).replaceAll('export ', '');
  const signals = [];
  const auth = { currentUser: { uid: 'owner' } };
  const publish = runInNewContext(transpile(block) + '\npublishColorSelectionPreview;', {
    auth, realtimeDb: {}, MAX_SYNC_ITEM_JSON_CHARS: 24_000,
    ref: (_db, path) => path,
    getDeviceId: () => 'fixture-device',
    runTransaction: async (path, mutate) => {
      assert.equal(path, 'userSync/owner/musicNote');
      signals.push(mutate(signals.at(-1)));
    },
  });
  const changes = Array.from({ length: 32 }, (_, i) => ({ scope: 'musicNote', key: 'note-' + i, color: 'purple' }));
  await publish('other', changes);
  assert.equal(signals.length, 0);
  await publish('owner', [...changes, { scope: 'invalid', key: 'bad', color: 'red' }]);
  assert.deepEqual(signals.map((signal) => signal.affectedCount), [30, 2]);
  assert.ok(signals[1].version > signals[0].version);
  assert.deepEqual(signals.flatMap((signal) => JSON.parse(signal.itemJson).changes), changes);
});
