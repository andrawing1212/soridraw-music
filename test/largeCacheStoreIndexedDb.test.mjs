import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const source = readFileSync('src/lib/largeCacheStore.ts', 'utf8').replace(/^export /gm, '');
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;

function fakeLocalStorage(initial = {}, { quota = false } = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    get length() { return map.size; },
    key(i) { return Array.from(map.keys())[i] ?? null; },
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { if (quota) { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; } map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
  };
}

function fakeIndexedDb(initial = {}, { failOpen = false, failWrites = false } = {}) {
  const data = new Map(Object.entries(initial));
  const later = (fn) => setTimeout(fn, 0);
  const request = (fn) => { const r = {}; later(() => { r.result = fn(); r.onsuccess?.(); }); return r; };
  const db = {
    objectStoreNames: { contains: () => true },
    transaction() {
      const tx = {};
      let pending = 0;
      const finish = () => later(() => { if (failWrites) tx.onerror?.(); else tx.oncomplete?.(); });
      tx.objectStore = () => ({
        getAllKeys: () => request(() => Array.from(data.keys())),
        getAll: () => request(() => Array.from(data.values())),
        get: (k) => request(() => data.get(k)),
        put: (v, k) => { pending += 1; if (!failWrites) data.set(k, v); if (pending === 1) finish(); },
        delete: (k) => { pending += 1; if (!failWrites) data.delete(k); if (pending === 1) finish(); },
      });
      return tx;
    },
  };
  return {
    data,
    open() {
      const r = {};
      later(() => { if (failOpen) { r.onerror?.(); return; } r.result = db; r.onsuccess?.(); });
      return r;
    },
  };
}

function load({ ls = fakeLocalStorage(), idb = fakeIndexedDb() } = {}) {
  const api = runInNewContext(`${compiled}\n({isLargeCacheKey, hydrateLargeCacheStore, largeCacheGetItem, largeCacheSetItem, largeCacheRemoveItem, getLargeCacheStoreMode, largeCacheAwareStorage});`, {
    localStorage: ls, indexedDB: idb, setTimeout, Promise, Map, Set, Array, String, console: { warn() {} },
  });
  return { api, ls, idb };
}

const settle = () => new Promise((r) => setTimeout(r, 10));
const FAV = 'soridraw_favorites_cache_u1';
const RECENT = 'soridraw_recent_songs_cache_u1';
const BACKUP = 'soridraw_recent_songs_cache_backup_u1';

test('only large display caches are routed; small side keys and outboxes stay in localStorage', () => {
  const { api } = load();
  for (const key of [FAV, RECENT, BACKUP]) assert.equal(api.isLargeCacheKey(key), true, key);
  for (const key of ['soridraw_favorites_cache_rev_u1', 'soridraw_favorites_cache_max_count_u1', 'soridraw_favorites_cache_', 'soridraw_cache_envelope_v1:production:u1:explore_like_outbox', 'soridraw_music_note_cache_schema_v3_u1']) {
    assert.equal(api.isLargeCacheKey(key), false, key);
  }
});

test('existing localStorage copies move to IndexedDB once, then localStorage is freed', async () => {
  const ls = fakeLocalStorage({ [FAV]: '[1,2]', [RECENT]: '{"history":[]}', 'soridraw_favorites_cache_rev_u1': '7', other: 'x' });
  const { api, idb } = load({ ls });
  assert.equal(api.largeCacheGetItem(FAV), '[1,2]', 'readable before hydration');
  await api.hydrateLargeCacheStore();
  assert.equal(api.getLargeCacheStoreMode(), 'indexeddb');
  assert.equal(idb.data.get(FAV), '[1,2]');
  assert.equal(idb.data.get(RECENT), '{"history":[]}');
  assert.equal(ls.map.has(FAV), false);
  assert.equal(ls.map.has(RECENT), false);
  assert.equal(ls.map.get('soridraw_favorites_cache_rev_u1'), '7', 'side key untouched');
  assert.equal(ls.map.get('other'), 'x');
  assert.equal(api.largeCacheGetItem(FAV), '[1,2]');
});

test('writes are visible synchronously and persisted to IndexedDB even when localStorage is full', async () => {
  const ls = fakeLocalStorage({}, { quota: true });
  const { api, idb } = load({ ls });
  await api.hydrateLargeCacheStore();
  const big = 'x'.repeat(6 * 1024 * 1024);
  api.largeCacheSetItem(FAV, big);
  assert.equal(api.largeCacheGetItem(FAV), big);
  await settle();
  assert.equal(idb.data.get(FAV), big);
  api.largeCacheRemoveItem(FAV);
  assert.equal(api.largeCacheGetItem(FAV), null);
  await settle();
  assert.equal(idb.data.has(FAV), false);
});

test('a localStorage copy left by a fallback session is newer than IndexedDB; writes before hydration win over both', async () => {
  const ls = fakeLocalStorage({ [FAV]: 'newer-ls', [RECENT]: 'ls' });
  const idb = fakeIndexedDb({ [FAV]: 'stale-idb', [RECENT]: 'idb', [BACKUP]: 'idb-only' });
  const { api } = load({ ls, idb });
  api.largeCacheSetItem(RECENT, 'early');
  await api.hydrateLargeCacheStore();
  assert.equal(api.largeCacheGetItem(FAV), 'newer-ls');
  assert.equal(api.largeCacheGetItem(RECENT), 'early');
  assert.equal(api.largeCacheGetItem(BACKUP), 'idb-only');
  await settle();
  assert.equal(idb.data.get(FAV), 'newer-ls');
  assert.equal(idb.data.get(RECENT), 'early');
  assert.equal(ls.map.has(FAV), false);
});

test('hydrate timeout leaves localStorage intact and the session keeps working on localStorage', async () => {
  const ls = fakeLocalStorage({ [FAV]: 'ls' });
  const never = { open() { return {}; } };
  const { api } = load({ ls, idb: never });
  await api.hydrateLargeCacheStore();
  assert.equal(api.getLargeCacheStoreMode(), 'localstorage');
  assert.equal(api.largeCacheGetItem(FAV), 'ls');
  api.largeCacheSetItem(FAV, 'written-in-fallback');
  assert.equal(ls.map.get(FAV), 'written-in-fallback');
});

test('without IndexedDB the store behaves exactly like localStorage and keeps early writes', async () => {
  const ls = fakeLocalStorage({ [FAV]: 'ls' });
  const { api } = load({ ls, idb: fakeIndexedDb({}, { failOpen: true }) });
  api.largeCacheSetItem(RECENT, 'early');
  await api.hydrateLargeCacheStore();
  assert.equal(api.getLargeCacheStoreMode(), 'localstorage');
  assert.equal(api.largeCacheGetItem(FAV), 'ls');
  assert.equal(ls.map.get(RECENT), 'early');
  api.largeCacheSetItem(FAV, 'new');
  assert.equal(ls.map.get(FAV), 'new');
});

test('failed migration write keeps the localStorage copy (no data dropped)', async () => {
  const ls = fakeLocalStorage({ [FAV]: 'keep' });
  const { api } = load({ ls, idb: fakeIndexedDb({}, { failWrites: true }) });
  await api.hydrateLargeCacheStore();
  assert.equal(ls.map.get(FAV), 'keep');
  assert.equal(api.largeCacheGetItem(FAV), 'keep');
});

test('no source file reads or writes the large caches through raw localStorage', () => {
  const files = [];
  const walk = (dir) => readdirSync(dir).forEach((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.(ts|tsx|js|jsx|mjs)$/.test(name) && !path.endsWith('largeCacheStore.ts')) files.push(path);
  });
  walk('src');
  const offenders = [];
  const raw = /localStorage\.(getItem|setItem|removeItem)\(\s*(`soridraw_favorites_cache_\$\{|`soridraw_recent_songs_cache_|getMusicNotePayloadCacheKey\(|getRecentSongs(Cache|Backup)Key\()/;
  for (const path of files) {
    readFileSync(path, 'utf8').split('\n').forEach((line, index) => { if (raw.test(line)) offenders.push(`${path}:${index + 1}`); });
  }
  assert.deepEqual(offenders, []);
});

test('notification helpers that read the large caches get the routed storage, not window.localStorage', () => {
  const sites = [
    ['src/App.tsx', /notificationRecentSnapshot\([^)]*window\.localStorage/],
    ['src/components/studio/NotificationPanel.tsx', /notification(RecentSnapshot|CachedNotes)\([^;]*window\.localStorage/],
  ];
  for (const [path, bad] of sites) assert.equal(bad.test(readFileSync(path, 'utf8')), false, path);
  const { api } = load({ ls: fakeLocalStorage({ other: 'ls' }) });
  assert.equal(typeof api.largeCacheAwareStorage.getItem, 'function');
});

test('migration preserves a newer fallback write during IndexedDB commit', async () => {
  const ls = fakeLocalStorage({ [FAV]: 'old', [RECENT]: 'stable' });
  const idb = fakeIndexedDb();
  const put = idb.data.set.bind(idb.data);
  idb.data.set = (key, value) => {
    if (key === FAV) ls.setItem(key, 'newer');
    return put(key, value);
  };
  await load({ ls, idb }).api.hydrateLargeCacheStore();
  assert.equal(ls.getItem(RECENT), null);
  assert.equal(ls.getItem(FAV), 'newer');
  const next = load({ ls, idb }).api;
  await next.hydrateLargeCacheStore();
  assert.equal(next.largeCacheGetItem(FAV), 'newer');
  assert.equal(ls.getItem(FAV), null);
});

test('an unreadable legacy entry is never removed as if migrated', async () => {
  const ls = fakeLocalStorage({ [FAV]: 'keep' });
  ls.getItem = () => { throw new Error('blocked'); };
  await load({ ls }).api.hydrateLargeCacheStore();
  assert.equal(ls.map.get(FAV), 'keep');
});

test('after failed migration a committed update or removal survives reload', async () => {
  const ls = fakeLocalStorage({ [FAV]: 'old', [RECENT]: 'old', [BACKUP]: 'old' });
  const idb = fakeIndexedDb({ [FAV]: 'old' });
  const put = idb.data.set.bind(idb.data);
  let aborted = false;
  idb.data.set = (key, value) => {
    if (!aborted) { aborted = true; throw new Error('migration failed'); }
    return put(key, value);
  };
  const { api } = load({ ls, idb });
  await api.hydrateLargeCacheStore();
  assert.equal(ls.getItem(FAV), 'old');
  ls.setItem(BACKUP, 'other tab');
  api.largeCacheSetItem(FAV, 'latest');
  api.largeCacheRemoveItem(RECENT);
  api.largeCacheSetItem(BACKUP, 'local');
  await settle();
  assert.equal(ls.getItem(BACKUP), 'other tab');
  const next = load({ ls, idb }).api;
  await next.hydrateLargeCacheStore();
  assert.equal(next.largeCacheGetItem(FAV), 'latest');
  assert.equal(next.largeCacheGetItem(RECENT), null);
});
