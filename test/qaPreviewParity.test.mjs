import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const source = (path) => readFileSync(path, 'utf8');
const transpile = (code) => ts.transpileModule(code, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;

test('Music Note manual sync reads once and preserves newer local/remote state', async () => {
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
  const getManual = runInNewContext(transpile(engine.slice(start, end).replace('export const', 'const'))
    + '\nreadMusicNoteCatalogForManualSync;', {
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
});

test('Next Song keeps the current result only in a desktop Studio Black split', () => {
  const script = source('src/lib/nextSongPendingBridge.ts');
  const start = script.indexOf('export const resolveNextSongApplyRoute');
  assert.ok(start >= 0);
  const location = { pathname: '/studio', search: '?view=music-note&filter=mine' };
  let desktop = true;
  const resolveRoute = runInNewContext(transpile(script.slice(start).replace('export const', 'const'))
    + '\nresolveNextSongApplyRoute;', {
    window: { location, matchMedia: () => ({ matches: desktop }) },
    document: { documentElement: { dataset: { soridrawTheme: 'studio-black' } } },
    URLSearchParams,
  });
  assert.equal(resolveRoute(123), '/studio?view=music-note&filter=mine&applyPending=1&t=123');
  location.search = '?view=library';
  assert.equal(resolveRoute(124), '/studio?view=library&applyPending=1&t=124');
  desktop = false;
  assert.equal(resolveRoute(125), '/studio?applyPending=1&t=125');
  assert.match(source('src/pages/FavoritesPage.tsx'), /navigate\(resolveNextSongApplyRoute\(Date.now\(\)\)\)/);
  assert.match(source('src/pages/SunoLibraryPage.tsx'), /navigate\(resolveNextSongApplyRoute\(Date.now\(\)\)\)/);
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
