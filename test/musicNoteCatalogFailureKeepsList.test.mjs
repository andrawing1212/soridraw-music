// #1643 — execute the actual App Catalog failure callbacks and their bootstrap
// guard. A failed read is not authority to replace a newer local list.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const app = readFileSync('src/App.tsx', 'utf8');
const toJs = (code) => ts.transpileModule(code, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;

const extractHandlers = () => {
  const helperStart = app.indexOf('          const bootstrapFavorites = favoritesStore.getFavorites();');
  const helperEnd = app.indexOf("          unsubMusicNoteBundle = subscribeListBundle('musicNote'", helperStart);
  const start = app.indexOf('            onMissing: (meta) => {', helperEnd);
  const errorStart = app.indexOf('            onError: (error) => {', start);
  const end = app.indexOf('\n            },\n', errorStart);
  assert.ok(helperStart >= 0 && helperEnd > helperStart && start > helperEnd && errorStart > start && end > errorStart);
  // Exercise the real onData merge callback, not a copy of its source selection.
  const dataStart = app.indexOf('            onData: (bundle, meta) => {', helperEnd);
  const mergeStart = app.indexOf('              setFavorites((prev) => {', dataStart);
  const mergeEnd = app.indexOf('\n              });', mergeStart);
  assert.ok(dataStart > helperEnd && mergeStart > dataStart && mergeEnd > mergeStart && mergeEnd < start);
  const merge = app.slice(mergeStart, mergeEnd + '\n              });'.length);
  return app.slice(helperStart, helperEnd) + '\n({\n'
    + app.slice(start, end + '\n            },\n'.length)
    + '\nmergeCatalog: (bundle, catalogFavorites, localDeletedIds, confirmedSaveId, isFullMusicNoteCatalog) => {'
    + merge + '}})';
};

const fixture = ({ initial = [], cachedFavs = [], preferVerifiedCatalog = true, deletedIds = [] } = {}) => {
  let favorites = initial;
  const currentUser = { uid: 'u1' };
  const gate = { uid: 'u1', catalogReceived: false, catalogSourceVerified: true };
  const writes = [], loading = [];
  const sandbox = {
    favoritesStore: { getFavorites: () => favorites },
    setFavorites: (next) => { favorites = typeof next === 'function' ? next(favorites) : next; writes.push(favorites); },
    isStudioHeartOptimisticFavorite: (favorite) => favorite?.__studioHeartPendingLocal === true,
    getTimestampMs: (value) => Number(value || 0),
    mergeFavoritePages: (remote, local) => [...remote, ...local.filter(row => !remote.some(r => r.id === row.id))],
    mergeFavoriteFirstPageWithCache: (remote, local) => [...remote, ...local.filter(row => !remote.some(r => r.id === row.id))],
    writeFavoritesCache: (_uid, _list, options) => assert.equal(options.publishDerived, false),
    cachedFavs, currentUser, auth: { currentUser },
    musicNoteFirstPaintGateRef: { current: gate },
    hasCachedMusicNote: true,
    musicNoteBundleMissingHandled: false,
    musicNoteFullCatalogReadyUids: new Set(['u1']),
    preferVerifiedCatalog,
    filterDeletedFavoriteTombstones: (uid, list) => {
      assert.equal(uid, 'u1');
      return list.filter((favorite) => !deletedIds.includes(favorite.id));
    },
    sortFavoriteList: (list) => [...list],
    isFavoriteSoftRemoved: (favorite) => favorite?.hidden === true,
    setHasMoreFavorites: () => {},
    setIsFavoritesLoading: (value) => loading.push(value),
    markCacheDiagnostic: () => {},
    console: { warn: () => {}, log: () => {} },
  };
  vm.createContext(sandbox);
  const handlers = vm.runInContext(toJs(extractHandlers()), sandbox);
  return { handlers, sandbox, gate, writes, loading, get: () => favorites,
    replace: (next) => { favorites = next; },
    fail: () => { handlers.onMissing({ fromCache: false }); handlers.onError(new Error('catalog unavailable')); } };
};

const kept = { id: 'kept', saved: true };
const newHeart = { id: 'heart-new', saved: true };
const trashed = { id: 'trashed', hidden: true };

test('Catalog failure preserves newer Studio heart and does not reinsert trash', () => {
  const f = fixture({ initial: [kept], cachedFavs: [kept, trashed] });
  const visible = [newHeart, kept]; f.replace(visible); f.fail();
  assert.equal(f.get(), visible); assert.equal(f.writes.length, 0);
  assert.equal(f.gate.catalogSourceVerified, false); assert.deepEqual(f.loading, [false, false]);
});
test('last song removed after bootstrap cannot be restored from login snapshot', () => {
  const f = fixture({ initial: [kept], cachedFavs: [kept] });
  const empty = []; f.replace(empty); f.fail();
  assert.equal(f.get(), empty); assert.equal(f.writes.length, 0);
});
test('untouched bootstrap uses existing local fallback only once, filtered', () => {
  const markedTrash = { id: 'marked-trash', hidden: true, __musicNoteTrashSync: true };
  const f = fixture({ cachedFavs: [kept, trashed, markedTrash, { id: 'deleted' }], deletedIds: ['deleted'] });
  f.fail();
  assert.deepEqual(f.get(), [kept, markedTrash]); assert.equal(f.writes.length, 1);
  const newer = [newHeart]; f.replace(newer); f.fail();
  assert.equal(f.get(), newer); assert.equal(f.writes.length, 1);
});
test('successful Catalog prevents any later login fallback even without list identity change', () => {
  const f = fixture({ cachedFavs: [kept] });
  f.gate.catalogReceived = true; f.fail();
  assert.equal(f.writes.length, 0); assert.deepEqual(f.get(), []);
});
test('stale account or replaced same-UID bootstrap cannot affect current loading/list', () => {
  for (const change of [
    (f) => { f.sandbox.auth.currentUser = { uid: 'u2' }; },
    (f) => { f.sandbox.musicNoteFirstPaintGateRef.current = { ...f.gate }; },
  ]) {
    const f = fixture({ cachedFavs: [kept] }); change(f); f.fail();
    assert.equal(f.writes.length, 0); assert.deepEqual(f.loading, []);
    assert.equal(f.gate.catalogSourceVerified, true);
  }
});
test('cache-only missing signal does not consume fallback and ordinary cache mode stays unchanged', () => {
  const f = fixture({ cachedFavs: [kept] });
  f.handlers.onMissing({ fromCache: true });
  assert.equal(f.writes.length, 0); assert.deepEqual(f.loading, []);
  f.handlers.onError(new Error('remote failed')); assert.deepEqual(f.get(), [kept]);
  const g = fixture({ initial: [newHeart], cachedFavs: [kept], preferVerifiedCatalog: false });
  g.fail(); assert.equal(g.writes.length, 0); assert.deepEqual(g.get(), [newHeart]);
});

test('later successful Catalog cannot reinsert a newer-timestamp login row after the list became empty', () => {
  const stale = { id: 'removed-since-login', updatedAtMs: 200 };
  const f = fixture({ initial: [stale], cachedFavs: [stale] });
  f.gate.catalogReceived = true;
  f.replace([]);
  f.handlers.mergeCatalog({ updatedAtMs: 100 }, [], new Set(), '', true);
  assert.deepEqual(Array.from(f.get()), []);
});
test('first Catalog still uses the withheld login seed and its existing local-newer rule', () => {
  const newer = { id: 'newer', updatedAtMs: 200 };
  const older = { id: 'older', updatedAtMs: 50 };
  const f = fixture({ cachedFavs: [newer, older] });
  f.handlers.mergeCatalog({ updatedAtMs: 100 }, [], new Set(), '', true);
  assert.deepEqual(Array.from(f.get()), [newer]);
});
test('later Catalog still accepts current newer rows and remote rows, but not old login rows', () => {
  const current = { id: 'current', updatedAtMs: 200 };
  const remote = { id: 'remote', updatedAtMs: 100 };
  const f = fixture({ initial: [current], cachedFavs: [{ id: 'old-login', updatedAtMs: 300 }] });
  f.gate.catalogReceived = true;
  f.handlers.mergeCatalog({ updatedAtMs: 100 }, [remote], new Set(), '', true);
  assert.deepEqual(Array.from(f.get()), [remote, current]);
});


test('Music Note first paint waits for Catalog even with nonempty warm legacy cache',()=>{
  const start=app.indexOf('    const releaseFirstPaint = () => {');
  const end=app.indexOf('    const onInitialLiveReady',start);
  assert.ok(start>=0&&end>start);
  const loading=[];
  const gate={uid:'u1',warmVerified:true,catalogReceived:false};
  const sandbox={uid:'u1',musicNoteFirstPaintGateRef:{current:gate},
    isMusicNoteInitialLiveReady:()=>true,isMusicNoteInitialLiveUnavailable:()=>false,
    setIsFavoritesLoading:v=>loading.push(v)};
  const release=vm.runInNewContext(toJs(app.slice(start,end)+'\nreleaseFirstPaint;'),sandbox);
  release();
  assert.deepEqual(loading,[],'RTDB ready alone cannot reveal older list');
  gate.catalogReceived=true;release();
  assert.deepEqual(loading,[false]);
  const page=readFileSync('src/pages/FavoritesPage.tsx','utf8');
  const preparing=page.match(/const musicNotePreparing = ([^;]+);/);
  assert.ok(preparing);
  assert.equal(vm.runInNewContext(preparing[1],{isMusicNoteSharedView:false,isFavoritesLoading:true,sharedMusicNoteLoading:false,activeFavoriteSource:[{id:'old'}]}),true);
  assert.equal(vm.runInNewContext(preparing[1],{isMusicNoteSharedView:true,isFavoritesLoading:true,sharedMusicNoteLoading:false,activeFavoriteSource:[{id:'shared'}]}),false);
  assert.match(app,/const hasVerifiedWarmMusicNoteList =\s*!musicNoteCacheNeedsFullBootstrap\s*&& !preferVerifiedCatalog/);
});

test('manual Music Note Sync keeps only the newer exact confirmed save before its Catalog delta',async()=>{
  const start=app.indexOf('  const refreshFavoritesFromServerFirstPage = useCallback');
  const end=app.indexOf('\n  const showToast = useCallback',start);
  assert.ok(start>=0&&end>start);
  const fn=toJs(app.slice(start,end)+'\nrefreshFavoritesFromServerFirstPage;');
  const newest={id:'new',updatedAtMs:90},old={id:'old',updatedAtMs:80},optimistic={id:'optimistic',updatedAtMs:200,__studioHeartPendingLocal:true},remote={id:'remote',updatedAtMs:100};
  for(const scenario of ['newer','caught-up','removed','wrong-operation','tombstone']){
    const user={uid:'u1'},writes=[];
    const signal={version:110,operation:scenario==='wrong-operation'?'heart-preview-save':'save',removed:scenario==='removed',documentIds:['new']};
    const bundle={items:[remote],deletedIds:scenario==='tombstone'?['new']:[],updatedAtMs:120,catalogRevision:scenario==='caught-up'?110:100,cursorCreatedAtMs:0,hasMore:false};
    const noop=()=>{};
    const sandbox={user,auth:{currentUser:user},useCallback:x=>x,
      window:{setTimeout:()=>1,clearTimeout:noop},readListBundleFromServerOnce:async()=>bundle,
      readMusicNoteSyncVersion:()=>0,MUSIC_NOTE_LOCAL_SYNC_VERSION_STORAGE_BASE:'local',
      getFavoriteDeletedTombstoneIds:()=>new Set(),rememberFavoriteDeletedTombstones:noop,
      isFavoriteSoftRemoved:()=>false,isStudioHeartOptimisticFavorite:x=>x.__studioHeartPendingLocal===true,
      stripStudioHeartPendingLayerFromFavorites:(_u,x)=>x,stripStudioHeartRemotePreviewLayerFromFavorites:(_u,x)=>x,
      favoritesStore:{getFavorites:()=>[newest,old,optimistic]},readPendingMusicNoteSyncSignal:()=>signal,
      getTimestampMs:()=>0,mergeFavoritePages:(a,b)=>[...a,...b],mergeFavoriteFirstPageWithCache:a=>a,
      setFavorites:x=>writes.push(x),writeFavoritesCache:(_uid,_rows,options)=>assert.equal(options.publishDerived,false),
      favoritePaginationCursorRef:{current:null},favoritePaginationExhaustedRef:{current:false},favoritePaginationFallbackModeRef:{current:false},
      setHasMoreFavorites:noop,writeMusicNoteSyncVersion:noop,markCacheDiagnostic:noop,console};
    const run=vm.runInNewContext(fn,sandbox);
    assert.equal((await run()).ok,true);
    assert.deepEqual(Array.from(writes[0],x=>x.id),scenario==='newer'?['remote','new']:['remote']);
  }
});
