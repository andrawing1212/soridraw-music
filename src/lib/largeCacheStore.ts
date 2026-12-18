/*
 * Large display caches kept out of localStorage.
 *
 * localStorage is capped by the browser (~10MB per site). The Music Note list copy
 * and the recent-songs copies alone can fill most of it, after which small but
 * important writes (like outbox, settings, API key status) fail with QuotaExceededError.
 *
 * Only regenerable display copies whose source of truth is the server live here.
 * Pending outboxes, auth and settings stay in localStorage on purpose: those must be
 * written synchronously before a page exits.
 *
 * The API is synchronous (same shape as localStorage) and is served from an in-memory
 * mirror. main.tsx awaits hydrateLargeCacheStore() before the first render, which loads
 * IndexedDB into the mirror and moves any existing localStorage copies over once.
 * Writes update the mirror immediately and are persisted to IndexedDB in the background.
 * If IndexedDB is unavailable, every call falls through to localStorage as before.
 */

const DB_NAME = 'soridraw_large_cache_v1';
const DB_STORE = 'kv';
const DB_VERSION = 1;
const HYDRATE_TIMEOUT_MS = 1500;
const CHANNEL_NAME = 'soridraw_large_cache_v1';

const FAVORITES_PREFIX = 'soridraw_favorites_cache_';
const FAVORITES_SMALL_SIDE_KEYS = ['soridraw_favorites_cache_rev_', 'soridraw_favorites_cache_max_count_'];
const RECENT_SONGS_PREFIX = 'soridraw_recent_songs_cache_';

export const isLargeCacheKey = (key: string): boolean => {
  const value = String(key || '');
  if (value.startsWith(RECENT_SONGS_PREFIX)) return value.length > RECENT_SONGS_PREFIX.length;
  if (!value.startsWith(FAVORITES_PREFIX)) return false;
  if (FAVORITES_SMALL_SIDE_KEYS.some((prefix) => value.startsWith(prefix))) return false;
  return value.length > FAVORITES_PREFIX.length;
};

type Mode = 'pending' | 'indexeddb' | 'localstorage';

let mode: Mode = 'pending';
let database: IDBDatabase | null = null;
let hydratePromise: Promise<void> | null = null;
let channel: BroadcastChannel | null = null;
const memory = new Map<string, string>();
// Keys written or removed before hydration finished; they win over what IndexedDB held.
const earlyTouched = new Set<string>();
const queuedWrites = new Map<string, string | null>();
let flushScheduled = false;

const getLocalStorage = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

const openDb = (): Promise<IDBDatabase | null> => new Promise((resolve) => {
  try {
    if (typeof indexedDB === 'undefined' || !indexedDB) { resolve(null); return; }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE);
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { try { db.close(); } catch { /* ignore */ } };
      resolve(db);
    };
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  } catch {
    resolve(null);
  }
});

const readAll = (db: IDBDatabase): Promise<Map<string, string> | null> => new Promise((resolve) => {
  try {
    const store = db.transaction(DB_STORE, 'readonly').objectStore(DB_STORE);
    const keysRequest = store.getAllKeys();
    const valuesRequest = store.getAll();
    let keys: IDBValidKey[] | null = null;
    let values: unknown[] | null = null;
    const done = () => {
      if (!keys || !values) return;
      const result = new Map<string, string>();
      keys.forEach((key, index) => {
        const value = values![index];
        if (typeof key === 'string' && typeof value === 'string') result.set(key, value);
      });
      resolve(result);
    };
    keysRequest.onsuccess = () => { keys = keysRequest.result; done(); };
    valuesRequest.onsuccess = () => { values = valuesRequest.result; done(); };
    keysRequest.onerror = () => resolve(null);
    valuesRequest.onerror = () => resolve(null);
  } catch {
    resolve(null);
  }
});

const readOne = (db: IDBDatabase, key: string): Promise<string | null | undefined> => new Promise((resolve) => {
  try {
    const request = db.transaction(DB_STORE, 'readonly').objectStore(DB_STORE).get(key);
    request.onsuccess = () => resolve(typeof request.result === 'string' ? request.result : null);
    request.onerror = () => resolve(undefined);
  } catch {
    resolve(undefined);
  }
});

const writeMany = (db: IDBDatabase, entries: Array<[string, string | null]>): Promise<boolean> => new Promise((resolve) => {
  try {
    const transaction = db.transaction(DB_STORE, 'readwrite');
    const store = transaction.objectStore(DB_STORE);
    entries.forEach(([key, value]) => {
      if (value === null) store.delete(key);
      else store.put(value, key);
    });
    transaction.oncomplete = () => resolve(true);
    transaction.onerror = () => resolve(false);
    transaction.onabort = () => resolve(false);
  } catch {
    resolve(false);
  }
});

const notifyOtherTabs = (keys: string[]) => {
  try { channel?.postMessage({ keys }); } catch { /* ignore */ }
};

// Keep only failed migration snapshots. A later successful write supersedes
// the legacy copy, unless another tab has changed it in the meantime.
const failedMigration = new Map<string, string>();
const clearSupersededCopy = (storage: Storage, key: string, snapshot: string) => {
  try {
    if (storage.getItem(key) === snapshot) storage.removeItem(key);
    failedMigration.delete(key);
  } catch { failedMigration.set(key, snapshot); }
};

const flushQueuedWrites = async () => {
  flushScheduled = false;
  if (mode !== 'indexeddb' || !database || queuedWrites.size === 0) return;
  const entries = Array.from(queuedWrites.entries());
  queuedWrites.clear();
  const ok = await writeMany(database, entries);
  if (ok) {
    if (failedMigration.size) {
      const storage = getLocalStorage();
      if (storage) entries.forEach(([key]) => {
        const old = failedMigration.get(key);
        if (old !== undefined) clearSupersededCopy(storage, key, old);
      });
    }
    notifyOtherTabs(entries.map(([key]) => key));
  }
  else console.warn('[SORIDRAW large cache] IndexedDB write skipped; in-memory copy kept for this session');
};

const queueWrite = (key: string, value: string | null) => {
  queuedWrites.set(key, value);
  if (flushScheduled || mode !== 'indexeddb') return;
  flushScheduled = true;
  Promise.resolve().then(flushQueuedWrites);
};

const listLocalStorageLargeKeys = (storage: Storage): string[] => {
  const keys: string[] = [];
  try {
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key && isLargeCacheKey(key)) keys.push(key);
    }
  } catch { /* ignore */ }
  return keys;
};

const fallBackToLocalStorage = () => {
  if (mode !== 'pending') return;
  mode = 'localstorage';
  const storage = getLocalStorage();
  earlyTouched.forEach((key) => {
    const value = memory.get(key);
    try {
      if (value === undefined) storage?.removeItem(key);
      else storage?.setItem(key, value);
    } catch { /* storage full: same as before this module existed */ }
  });
  memory.clear();
  earlyTouched.clear();
  queuedWrites.clear();
};

const runHydrate = async () => {
  const db = await openDb();
  if (!db || mode !== 'pending') { fallBackToLocalStorage(); return; }
  const stored = await readAll(db);
  if (!stored || mode !== 'pending') { fallBackToLocalStorage(); return; }

  database = db;
  stored.forEach((value, key) => {
    if (!earlyTouched.has(key) && isLargeCacheKey(key)) memory.set(key, value);
  });

  // Move localStorage copies into IndexedDB. A successful move deletes the localStorage copy,
  // so a copy still present there was written later (an earlier session fell back to
  // localStorage after a slow/failed hydrate) and is newer than IndexedDB: it wins.
  const storage = getLocalStorage();
  const legacyKeys = storage ? listLocalStorageLargeKeys(storage) : [];
  const toPersist: Array<[string, string | null]> = [];
  const snapshots = new Map<string, string>();
  legacyKeys.forEach((key) => {
    try {
      const value = storage!.getItem(key);
      if (value === null) return;
      snapshots.set(key, value);
      if (!earlyTouched.has(key)) {
        memory.set(key, value);
        toPersist.push([key, value]);
      }
    } catch { /* ignore */ }
  });
  earlyTouched.forEach((key) => toPersist.push([key, memory.get(key) ?? null]));
  earlyTouched.clear();
  queuedWrites.clear();

  mode = 'indexeddb';
  const persisted = toPersist.length === 0 ? true : await writeMany(db, toPersist);
  // Remove localStorage copies only after IndexedDB has committed them.
  if (persisted && storage) {
    // A fallback tab may have written a newer copy while the transaction was pending.
    snapshots.forEach((snapshot, key) => clearSupersededCopy(storage, key, snapshot));
  } else if (!persisted) {
    snapshots.forEach((snapshot, key) => failedMigration.set(key, snapshot));
  }

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = async (event) => {
        const keys: unknown = event?.data?.keys;
        if (!Array.isArray(keys) || !database) return;
        for (const key of keys) {
          if (typeof key !== 'string' || !isLargeCacheKey(key) || queuedWrites.has(key)) continue;
          const value = await readOne(database, key);
          if (value === undefined || queuedWrites.has(key)) continue;
          if (value === null) memory.delete(key);
          else memory.set(key, value);
        }
      };
    }
  } catch { /* cross-tab refresh is optional */ }
};

/** Loads IndexedDB into memory and migrates old localStorage copies. Never rejects. */
export const hydrateLargeCacheStore = (): Promise<void> => {
  if (hydratePromise) return hydratePromise;
  const timeout = new Promise<void>((resolve) => {
    setTimeout(() => { fallBackToLocalStorage(); resolve(); }, HYDRATE_TIMEOUT_MS);
  });
  hydratePromise = Promise.race([runHydrate().catch(() => fallBackToLocalStorage()), timeout]);
  return hydratePromise;
};

export const largeCacheGetItem = (key: string): string | null => {
  if (mode === 'indexeddb') return memory.get(key) ?? null;
  if (mode === 'pending') {
    if (earlyTouched.has(key)) return memory.get(key) ?? null;
    if (memory.has(key)) return memory.get(key) ?? null;
  }
  const storage = getLocalStorage();
  return storage ? storage.getItem(key) : null;
};

/** Same contract as localStorage.setItem: may throw only in localStorage fallback mode. */
export const largeCacheSetItem = (key: string, value: string): void => {
  const text = String(value);
  if (mode === 'localstorage') { getLocalStorage()?.setItem(key, text); return; }
  memory.set(key, text);
  if (mode === 'pending') { earlyTouched.add(key); return; }
  queueWrite(key, text);
};

export const largeCacheRemoveItem = (key: string): void => {
  if (mode === 'localstorage') { getLocalStorage()?.removeItem(key); return; }
  memory.delete(key);
  if (mode === 'pending') { earlyTouched.add(key); return; }
  queueWrite(key, null);
};

export const getLargeCacheStoreMode = (): Mode => mode;

/** Read-only Storage-like view for helpers that take a storage argument: large cache keys come from this store. */
export const largeCacheAwareStorage = {
  getItem: (key: string): string | null => {
    if (isLargeCacheKey(key)) return largeCacheGetItem(key);
    const storage = getLocalStorage();
    return storage ? storage.getItem(key) : null;
  },
};
