import { db, realtimeDb } from '../firebase';
import { onValue, ref, runTransaction as runRealtimeTransaction, type Unsubscribe } from 'firebase/database';
import { collection, doc, writeBatch, serverTimestamp, getDocFromServer, getDocs, query, where, orderBy, limit } from '../lib/firestoreMeasured';
import { Playlist, PlaylistItem } from '../types';
import { v1UserDataReadAdapter } from './v1UserDataReadAdapter';
import { readUserProfileCache } from '../lib/userProfileCache';
import {
  markLibraryPlaylistRevisionCommitted,
  noteLibraryPlaylistRevisionSignal,
  queueLibraryPlaylistRevisionBatch,
} from './libraryPlaylistRevisionBatch';
import {
  deleteLibraryPlaylistItemsCache,
  nextLibraryPlaylistSyncVersion,
  type LibraryPlaylistCacheSnapshot,
  patchLibraryPlaylistItemsCache,
  patchLibraryPlaylistListCache,
  readLibraryPlaylistItemsCache,
  readLibraryPlaylistListCache,
  writeLibraryPlaylistItemsCache,
  writeLibraryPlaylistListCache,
} from '../lib/libraryPlaylistCache';

const normalizeKeyPart = (value: any) => {
  if (value === undefined || value === null) return '';
  return String(value).trim();
};

const readRemotePlaylistVersion = (uid: string): number => Number(
  (readUserProfileCache(uid) as any)?.syncVersions?.playlists || 0
);

const playlistCacheIsCurrent = (uid: string, cachedVersion: number): boolean => {
  const remoteVersion = readRemotePlaylistVersion(uid);
  return remoteVersion <= 0 || cachedVersion >= remoteVersion;
};

const LIBRARY_PLAYLIST_SYNC_DEVICE_STORAGE_KEY = 'soridraw_library_playlist_sync_device_v1';
const MAX_LIBRARY_PLAYLIST_SYNC_PAYLOAD_CHARS = 24000;

export type LibraryPlaylistSyncSignal = {
  version: number;
  at: number;
  originDeviceId: string;
  operation: string;
  syncVersion: number;
  previousSyncVersion: number;
  payloadJson: string;
  truncated: boolean;
};

export const getLibraryPlaylistSyncDeviceId = (): string => {
  if (typeof window === 'undefined') return 'server';
  try {
    const existing = String(window.localStorage.getItem(LIBRARY_PLAYLIST_SYNC_DEVICE_STORAGE_KEY) || '').trim();
    if (existing) return existing;
    const created = `lib_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(LIBRARY_PLAYLIST_SYNC_DEVICE_STORAGE_KEY, created);
    return created;
  } catch {
    return `lib_mem_${Math.random().toString(36).slice(2, 10)}`;
  }
};

const encodeLibraryPlaylistSyncPayload = (payload: Record<string, unknown>): { payloadJson: string; truncated: boolean } => {
  try {
    const encoded = JSON.stringify(payload || {});
    if (encoded.length <= MAX_LIBRARY_PLAYLIST_SYNC_PAYLOAD_CHARS) {
      return { payloadJson: encoded, truncated: false };
    }
  } catch {}
  return { payloadJson: '', truncated: true };
};

const normalizeLibraryPlaylistSyncSignal = (raw: unknown): LibraryPlaylistSyncSignal | null => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const value = raw as Record<string, unknown>;
  const version = Math.floor(Number(value.version || 0));
  const syncVersion = Math.floor(Number(value.syncVersion || 0));
  const previousSyncVersion = Math.max(0, Math.floor(Number(value.previousSyncVersion || 0)));
  const at = Math.floor(Number(value.at || 0));
  const originDeviceId = String(value.originDeviceId || '').trim();
  const operation = String(value.operation || '').trim().slice(0, 48);
  const payloadJson = typeof value.payloadJson === 'string' && value.payloadJson.length <= MAX_LIBRARY_PLAYLIST_SYNC_PAYLOAD_CHARS
    ? value.payloadJson
    : '';
  if (version <= 0 || syncVersion <= 0 || at <= 0 || !originDeviceId || !operation) return null;
  return { version, syncVersion, previousSyncVersion, at, originDeviceId, operation, payloadJson, truncated: value.truncated === true };
};

const publishLibraryPlaylistSyncSignal = async (
  uid: string,
  operation: string,
  syncVersion: number,
  payload: Record<string, unknown>,
): Promise<void> => {
  const safeUid = String(uid || '').trim();
  if (!safeUid || !Number.isFinite(syncVersion) || syncVersion <= 0) return;
  const encoded = encodeLibraryPlaylistSyncPayload(payload);
  const signalRef = ref(realtimeDb, `userSync/${safeUid}/libraryPlaylist`);
  try {
    await runRealtimeTransaction(signalRef, (current) => {
      const currentVersion = Math.max(0, Math.floor(Number(current?.version || 0)));
      const previousSyncVersion = Math.max(0, Math.floor(Number(current?.syncVersion || 0)));
      return {
        version: Math.max(Date.now(), currentVersion + 1),
        at: Date.now(),
        originDeviceId: getLibraryPlaylistSyncDeviceId(),
        operation: String(operation || '').slice(0, 48),
        syncVersion: Math.floor(syncVersion),
        previousSyncVersion,
        payloadJson: encoded.payloadJson,
        truncated: encoded.truncated,
      };
    }, { applyLocally: true });
    noteLibraryPlaylistRevisionSignal(safeUid, syncVersion);
  } catch (error) {
    console.warn('[Library playlist sync] delta publish unavailable; version fallback remains active.', error);
  }
};

export const subscribeLibraryPlaylistSync = (
  uid: string,
  listener: (signal: LibraryPlaylistSyncSignal) => void,
): Unsubscribe => {
  const safeUid = String(uid || '').trim();
  if (!safeUid) return () => {};
  return onValue(ref(realtimeDb, `userSync/${safeUid}/libraryPlaylist`), (snapshot) => {
    const signal = normalizeLibraryPlaylistSyncSignal(snapshot.val());
    if (signal) listener(signal);
  }, (error) => {
    console.warn('[Library playlist sync] delta subscription unavailable; version fallback remains active.', error);
  });
};


const LIBRARY_PLAYLIST_RENAME_BATCH_MS = 60_000;
const LIBRARY_PLAYLIST_RENAME_STORAGE_PREFIX = 'soridraw.library.playlistRenameBatch.v1';

type PendingPlaylistRenameEntry = {
  title: string;
  version: number;
  updatedAt: number;
};

type PendingPlaylistRenameBatch = {
  entries: Record<string, PendingPlaylistRenameEntry>;
  updatedAt: number;
};

const playlistRenameTimers = new Map<string, number>();
const playlistRenameInflight = new Map<string, Promise<void>>();
const playlistRenameMemory = new Map<string, PendingPlaylistRenameBatch>();

const playlistRenameStorageKey = (uid: string) => `${LIBRARY_PLAYLIST_RENAME_STORAGE_PREFIX}.${String(uid || '').trim()}`;

const readPendingPlaylistRenameBatch = (uid: string): PendingPlaylistRenameBatch | null => {
  const safeUid = String(uid || '').trim();
  if (!safeUid) return null;
  const memory = playlistRenameMemory.get(safeUid);
  if (memory) return memory;
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = JSON.parse(localStorage.getItem(playlistRenameStorageKey(safeUid)) || 'null');
    if (!raw || typeof raw !== 'object' || !raw.entries || typeof raw.entries !== 'object') return null;
    const entries: Record<string, PendingPlaylistRenameEntry> = {};
    Object.entries(raw.entries as Record<string, any>).forEach(([playlistId, value]) => {
      const id = String(playlistId || '').trim();
      const title = String(value?.title || '').trim();
      const version = Math.max(0, Math.floor(Number(value?.version || 0)));
      const updatedAt = Math.max(0, Math.floor(Number(value?.updatedAt || 0)));
      if (id && title && version > 0 && updatedAt > 0) entries[id] = { title, version, updatedAt };
    });
    if (Object.keys(entries).length === 0) return null;
    const pending = { entries, updatedAt: Math.max(0, Math.floor(Number(raw.updatedAt || 0))) };
    playlistRenameMemory.set(safeUid, pending);
    return pending;
  } catch {
    return null;
  }
};

const writePendingPlaylistRenameBatch = (uid: string, pending: PendingPlaylistRenameBatch): void => {
  const safeUid = String(uid || '').trim();
  if (!safeUid) return;
  playlistRenameMemory.set(safeUid, pending);
  if (typeof localStorage !== 'undefined') {
    try { localStorage.setItem(playlistRenameStorageKey(safeUid), JSON.stringify(pending)); } catch {}
  }
};

const clearPendingPlaylistRenameBatch = (uid: string): void => {
  const safeUid = String(uid || '').trim();
  if (!safeUid) return;
  const timer = playlistRenameTimers.get(safeUid);
  if (timer !== undefined && typeof window !== 'undefined') window.clearTimeout(timer);
  playlistRenameTimers.delete(safeUid);
  playlistRenameMemory.delete(safeUid);
  if (typeof localStorage !== 'undefined') {
    try { localStorage.removeItem(playlistRenameStorageKey(safeUid)); } catch {}
  }
};

const schedulePlaylistRenameBatch = (uid: string, delayMs = LIBRARY_PLAYLIST_RENAME_BATCH_MS): void => {
  const safeUid = String(uid || '').trim();
  if (!safeUid || typeof window === 'undefined') return;
  const previous = playlistRenameTimers.get(safeUid);
  if (previous !== undefined) window.clearTimeout(previous);
  const timer = window.setTimeout(() => {
    playlistRenameTimers.delete(safeUid);
    void flushLibraryPlaylistRenameBatch(safeUid);
  }, Math.max(0, delayMs));
  playlistRenameTimers.set(safeUid, timer);
};

const queueLibraryPlaylistRenameBatch = (
  uid: string,
  playlistId: string,
  title: string,
  version: number,
): void => {
  const safeUid = String(uid || '').trim();
  const safePlaylistId = String(playlistId || '').trim();
  const safeTitle = String(title || '').trim();
  const safeVersion = Math.max(0, Math.floor(Number(version || 0)));
  if (!safeUid || !safePlaylistId || !safeTitle || safeVersion <= 0) return;
  const current = readPendingPlaylistRenameBatch(safeUid) || { entries: {}, updatedAt: 0 };
  const now = Date.now();
  writePendingPlaylistRenameBatch(safeUid, {
    entries: {
      ...current.entries,
      [safePlaylistId]: { title: safeTitle, version: safeVersion, updatedAt: now },
    },
    updatedAt: now,
  });
  schedulePlaylistRenameBatch(safeUid);
};

export const cancelLibraryPlaylistRenameBatch = (uid: string, playlistId: string, floorVersion = Number.MAX_SAFE_INTEGER): void => {
  const safeUid = String(uid || '').trim();
  const safePlaylistId = String(playlistId || '').trim();
  const pending = readPendingPlaylistRenameBatch(safeUid);
  const target = pending?.entries?.[safePlaylistId];
  if (!safeUid || !safePlaylistId || !pending || !target || target.version > floorVersion) return;
  const nextEntries = { ...pending.entries };
  delete nextEntries[safePlaylistId];
  if (Object.keys(nextEntries).length === 0) {
    clearPendingPlaylistRenameBatch(safeUid);
    return;
  }
  writePendingPlaylistRenameBatch(safeUid, { entries: nextEntries, updatedAt: Date.now() });
  schedulePlaylistRenameBatch(safeUid);
};

export const flushLibraryPlaylistRenameBatch = async (uid: string): Promise<void> => {
  const safeUid = String(uid || '').trim();
  if (!safeUid) return;
  const existing = playlistRenameInflight.get(safeUid);
  if (existing) return existing;

  const task = (async () => {
    const pending = readPendingPlaylistRenameBatch(safeUid);
    if (!pending) return;
    const entries = Object.entries(pending.entries);
    if (entries.length === 0) {
      clearPendingPlaylistRenameBatch(safeUid);
      return;
    }

    const floor = Math.max(
      readRemotePlaylistVersion(safeUid),
      ...entries.map(([, value]) => Number(value.version || 0)),
    );
    const syncVersion = nextLibraryPlaylistSyncVersion(safeUid, floor);
    const batch = writeBatch(db);
    entries.forEach(([playlistId, value]) => {
      batch.update(doc(db, 'user_playlists', safeUid, 'lists', playlistId), {
        title: value.title,
        updatedAt: serverTimestamp(),
      });
    });
    batch.update(doc(db, 'users', safeUid), { 'syncVersions.playlists': syncVersion });
    await batch.commit();
    markLibraryPlaylistRevisionCommitted(safeUid, syncVersion);

    const titleById = new Map(entries.map(([playlistId, value]) => [playlistId, value.title]));
    await patchLibraryPlaylistListCache(safeUid, (items) => items.map((playlist) => (
      playlist.id && titleById.has(playlist.id)
        ? { ...playlist, title: titleById.get(playlist.id)! }
        : playlist
    )), syncVersion);
    await publishLibraryPlaylistSyncSignal(safeUid, 'playlist-rename-batch', syncVersion, {
      renames: entries.map(([playlistId, value]) => ({ playlistId, title: value.title })),
    });

    const latest = readPendingPlaylistRenameBatch(safeUid);
    if (!latest) return;
    const nextEntries = { ...latest.entries };
    entries.forEach(([playlistId, captured]) => {
      const current = nextEntries[playlistId];
      if (current && current.version <= captured.version && current.updatedAt <= captured.updatedAt) {
        delete nextEntries[playlistId];
      }
    });
    if (Object.keys(nextEntries).length === 0) {
      clearPendingPlaylistRenameBatch(safeUid);
      return;
    }
    writePendingPlaylistRenameBatch(safeUid, { entries: nextEntries, updatedAt: latest.updatedAt });
    schedulePlaylistRenameBatch(safeUid);
  })().catch((error) => {
    console.warn('[Library playlist rename batch] canonical flush deferred; pending final titles kept.', error);
    schedulePlaylistRenameBatch(safeUid);
  }).finally(() => {
    playlistRenameInflight.delete(safeUid);
  });

  playlistRenameInflight.set(safeUid, task);
  return task;
};

export const resumeLibraryPlaylistRenameBatch = (uid: string): void => {
  const safeUid = String(uid || '').trim();
  const pending = readPendingPlaylistRenameBatch(safeUid);
  if (!safeUid || !pending) return;
  const elapsed = Math.max(0, Date.now() - Number(pending.updatedAt || 0));
  schedulePlaylistRenameBatch(safeUid, Math.max(0, LIBRARY_PLAYLIST_RENAME_BATCH_MS - elapsed));
};

const LIBRARY_PLAYLIST_ORDER_BATCH_MS = 60_000;
const LIBRARY_PLAYLIST_ORDER_STORAGE_PREFIX = 'soridraw.library.playlistOrderBatch.v1';

type PendingPlaylistOrderEntry = {
  order: number;
  baseOrder: number;
  version: number;
  updatedAt: number;
};

type PendingPlaylistOrderBatch = {
  entries: Record<string, PendingPlaylistOrderEntry>;
  updatedAt: number;
};

const playlistOrderTimers = new Map<string, number>();
const playlistOrderInflight = new Map<string, Promise<void>>();
const playlistOrderMemory = new Map<string, PendingPlaylistOrderBatch>();

const playlistOrderStorageKey = (uid: string) => `${LIBRARY_PLAYLIST_ORDER_STORAGE_PREFIX}.${String(uid || '').trim()}`;

const readPendingPlaylistOrderBatch = (uid: string): PendingPlaylistOrderBatch | null => {
  const safeUid = String(uid || '').trim();
  if (!safeUid) return null;
  const memory = playlistOrderMemory.get(safeUid);
  if (memory) return memory;
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = JSON.parse(localStorage.getItem(playlistOrderStorageKey(safeUid)) || 'null');
    if (!raw || typeof raw !== 'object' || !raw.entries || typeof raw.entries !== 'object') return null;
    const entries: Record<string, PendingPlaylistOrderEntry> = {};
    Object.entries(raw.entries as Record<string, any>).forEach(([playlistId, value]) => {
      const id = String(playlistId || '').trim();
      const order = Number(value?.order);
      const baseOrder = Number(value?.baseOrder);
      const version = Math.max(0, Math.floor(Number(value?.version || 0)));
      const updatedAt = Math.max(0, Math.floor(Number(value?.updatedAt || 0)));
      if (id && Number.isFinite(order) && Number.isFinite(baseOrder) && version > 0 && updatedAt > 0) {
        entries[id] = { order, baseOrder, version, updatedAt };
      }
    });
    if (Object.keys(entries).length === 0) return null;
    const pending = { entries, updatedAt: Math.max(0, Math.floor(Number(raw.updatedAt || 0))) };
    playlistOrderMemory.set(safeUid, pending);
    return pending;
  } catch {
    return null;
  }
};

const writePendingPlaylistOrderBatch = (uid: string, pending: PendingPlaylistOrderBatch): void => {
  const safeUid = String(uid || '').trim();
  if (!safeUid) return;
  playlistOrderMemory.set(safeUid, pending);
  if (typeof localStorage !== 'undefined') {
    try { localStorage.setItem(playlistOrderStorageKey(safeUid), JSON.stringify(pending)); } catch {}
  }
};

const clearPendingPlaylistOrderBatch = (uid: string): void => {
  const safeUid = String(uid || '').trim();
  if (!safeUid) return;
  const timer = playlistOrderTimers.get(safeUid);
  if (timer !== undefined && typeof window !== 'undefined') window.clearTimeout(timer);
  playlistOrderTimers.delete(safeUid);
  playlistOrderMemory.delete(safeUid);
  if (typeof localStorage !== 'undefined') {
    try { localStorage.removeItem(playlistOrderStorageKey(safeUid)); } catch {}
  }
};

const schedulePlaylistOrderBatch = (uid: string, delayMs = LIBRARY_PLAYLIST_ORDER_BATCH_MS): void => {
  const safeUid = String(uid || '').trim();
  if (!safeUid || typeof window === 'undefined') return;
  const previous = playlistOrderTimers.get(safeUid);
  if (previous !== undefined) window.clearTimeout(previous);
  const timer = window.setTimeout(() => {
    playlistOrderTimers.delete(safeUid);
    void flushLibraryPlaylistOrderBatch(safeUid);
  }, Math.max(0, delayMs));
  playlistOrderTimers.set(safeUid, timer);
};

const queueLibraryPlaylistOrderBatch = (
  uid: string,
  playlistId: string,
  order: number,
  previousOrder: number,
  version: number,
): void => {
  const safeUid = String(uid || '').trim();
  const safePlaylistId = String(playlistId || '').trim();
  const safeOrder = Number(order);
  const safePreviousOrder = Number(previousOrder);
  const safeVersion = Math.max(0, Math.floor(Number(version || 0)));
  if (!safeUid || !safePlaylistId || !Number.isFinite(safeOrder) || !Number.isFinite(safePreviousOrder) || safeVersion <= 0) return;

  const current = readPendingPlaylistOrderBatch(safeUid) || { entries: {}, updatedAt: 0 };
  const existing = current.entries[safePlaylistId];
  const baseOrder = existing && Number.isFinite(existing.baseOrder) ? existing.baseOrder : safePreviousOrder;
  const nextEntries = { ...current.entries };
  const now = Date.now();

  // If repeated drags return to the canonical starting order inside the window,
  // there is no server mutation to settle at all.
  if (Math.abs(safeOrder - baseOrder) < 1e-9) {
    delete nextEntries[safePlaylistId];
    if (Object.keys(nextEntries).length === 0) {
      clearPendingPlaylistOrderBatch(safeUid);
      return;
    }
    writePendingPlaylistOrderBatch(safeUid, { entries: nextEntries, updatedAt: now });
    schedulePlaylistOrderBatch(safeUid);
    return;
  }

  nextEntries[safePlaylistId] = {
    order: safeOrder,
    baseOrder,
    version: safeVersion,
    updatedAt: now,
  };
  writePendingPlaylistOrderBatch(safeUid, { entries: nextEntries, updatedAt: now });
  schedulePlaylistOrderBatch(safeUid);
};

export const cancelLibraryPlaylistOrderBatch = (
  uid: string,
  playlistId: string,
  floorVersion = Number.MAX_SAFE_INTEGER,
): void => {
  const safeUid = String(uid || '').trim();
  const safePlaylistId = String(playlistId || '').trim();
  const pending = readPendingPlaylistOrderBatch(safeUid);
  const target = pending?.entries?.[safePlaylistId];
  if (!safeUid || !safePlaylistId || !pending || !target || target.version > floorVersion) return;
  const nextEntries = { ...pending.entries };
  delete nextEntries[safePlaylistId];
  if (Object.keys(nextEntries).length === 0) {
    clearPendingPlaylistOrderBatch(safeUid);
    return;
  }
  writePendingPlaylistOrderBatch(safeUid, { entries: nextEntries, updatedAt: Date.now() });
  schedulePlaylistOrderBatch(safeUid);
};

export const flushLibraryPlaylistOrderBatch = async (uid: string): Promise<void> => {
  const safeUid = String(uid || '').trim();
  if (!safeUid) return;
  const existing = playlistOrderInflight.get(safeUid);
  if (existing) return existing;

  const task = (async () => {
    const pending = readPendingPlaylistOrderBatch(safeUid);
    if (!pending) return;
    const entries = Object.entries(pending.entries);
    if (entries.length === 0) {
      clearPendingPlaylistOrderBatch(safeUid);
      return;
    }

    const floor = Math.max(
      readRemotePlaylistVersion(safeUid),
      ...entries.map(([, value]) => Number(value.version || 0)),
    );
    const syncVersion = nextLibraryPlaylistSyncVersion(safeUid, floor);
    const batch = writeBatch(db);
    entries.forEach(([playlistId, value]) => {
      batch.update(doc(db, 'user_playlists', safeUid, 'lists', playlistId), {
        order: value.order,
        updatedAt: serverTimestamp(),
      });
    });
    batch.update(doc(db, 'users', safeUid), { 'syncVersions.playlists': syncVersion });
    await batch.commit();
    markLibraryPlaylistRevisionCommitted(safeUid, syncVersion);

    const latest = readPendingPlaylistOrderBatch(safeUid);
    const supersededIds = new Set(
      entries
        .filter(([playlistId, captured]) => {
          const current = latest?.entries?.[playlistId];
          return Boolean(current && (current.version > captured.version || current.updatedAt > captured.updatedAt));
        })
        .map(([playlistId]) => playlistId),
    );
    const newestPendingVersion = latest
      ? Math.max(0, ...Object.values(latest.entries).map((entry) => Number(entry.version || 0)))
      : 0;

    // Local cache already received every drag immediately. Only advance its
    // version here; do not overwrite a newer pending local order with the
    // captured canonical settlement.
    await patchLibraryPlaylistListCache(
      safeUid,
      (items) => items,
      Math.max(syncVersion, newestPendingVersion),
    );

    const settledOrders = entries
      .filter(([playlistId]) => !supersededIds.has(playlistId))
      .map(([playlistId, value]) => ({ playlistId, order: value.order }));
    if (settledOrders.length > 0) {
      await publishLibraryPlaylistSyncSignal(safeUid, 'playlist-order-batch', syncVersion, {
        orders: settledOrders,
      });
    }

    const afterPublish = readPendingPlaylistOrderBatch(safeUid);
    if (!afterPublish) return;
    const nextEntries = { ...afterPublish.entries };
    entries.forEach(([playlistId, captured]) => {
      const current = nextEntries[playlistId];
      if (current && current.version <= captured.version && current.updatedAt <= captured.updatedAt) {
        delete nextEntries[playlistId];
      }
    });
    if (Object.keys(nextEntries).length === 0) {
      clearPendingPlaylistOrderBatch(safeUid);
      return;
    }
    writePendingPlaylistOrderBatch(safeUid, { entries: nextEntries, updatedAt: afterPublish.updatedAt });
    schedulePlaylistOrderBatch(safeUid);
  })().catch((error) => {
    console.warn('[Library playlist order batch] canonical flush deferred; pending final orders kept.', error);
    if (readPendingPlaylistOrderBatch(safeUid)) schedulePlaylistOrderBatch(safeUid);
  }).finally(() => {
    playlistOrderInflight.delete(safeUid);
  });

  playlistOrderInflight.set(safeUid, task);
  return task;
};

export const resumeLibraryPlaylistOrderBatch = (uid: string): void => {
  const safeUid = String(uid || '').trim();
  const pending = readPendingPlaylistOrderBatch(safeUid);
  if (!safeUid || !pending) return;
  const elapsed = Math.max(0, Date.now() - Number(pending.updatedAt || 0));
  schedulePlaylistOrderBatch(safeUid, Math.max(0, LIBRARY_PLAYLIST_ORDER_BATCH_MS - elapsed));
};

const getPlaylistItemUniqueKey = (item: Partial<PlaylistItem> | any) => {
  const sourceType = normalizeKeyPart(item?.sourceType);
  const sourceId = normalizeKeyPart(item?.sourceId || item?.trackId);
  const subTrackIndex = normalizeKeyPart(item?.sourceSubTrackIndex ?? item?.subTrackIndex ?? item?.itemIndex);
  const subTrackId = normalizeKeyPart(item?.sourceSubTrackId || item?.audioId || item?.subTrackId);
  const audioUrl = normalizeKeyPart(item?.audioUrl || item?.streamAudioUrl || item?.audio_url);

  if (item?.playlistUniqueKey) return normalizeKeyPart(item.playlistUniqueKey);
  if (sourceId && subTrackIndex) return `${sourceType}:${sourceId}:idx:${subTrackIndex}`;
  if (sourceId && subTrackId) return `${sourceType}:${sourceId}:sub:${subTrackId}`;
  if (sourceId && audioUrl) return `${sourceType}:${sourceId}:url:${audioUrl}`;
  return `${sourceType}:${sourceId}`;
};

// app513: only reconcile an already-committed exact document when the most
// recent RTDB delta cannot safely be replayed. No collection scan, no page
// entry read, and no automatic fallback for the +60s delayed rename/order.
const exactGapRecoveryInflight = new Map<string, Promise<boolean>>();
const exactGapRecoveryCompleted = new Map<string, string>();
const exactGapRecoverySeenPrefix = 'soridraw.library.exactGapRepairSeen.v1.';
const readExactGapMarker = (uid: string): string => {
  try { return localStorage.getItem(exactGapRecoverySeenPrefix + uid) || ''; } catch { return ''; }
};
const markExactGapRecovered = (uid: string, signature: string): void => {
  exactGapRecoveryCompleted.set(uid, signature);
  try { localStorage.setItem(exactGapRecoverySeenPrefix + uid, signature); } catch {
    // Quota-full devices retain dedupe in the current app session only.
  }
};
export const recoverLibraryPlaylistGapExactDocument = async (
  uid: string,
  signal: LibraryPlaylistSyncSignal,
): Promise<boolean> => {
  const safeUid = String(uid || '').trim();
  if (!safeUid || !signal || signal.truncated || !signal.payloadJson
    || signal.originDeviceId === getLibraryPlaylistSyncDeviceId()
    || !['item-add', 'item-delete', 'playlist-delete'].includes(signal.operation)) return false;

  let payload: Record<string, unknown>;
  try {
    const raw = JSON.parse(signal.payloadJson);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
    payload = raw as Record<string, unknown>;
  } catch { return false; }

  const playlistId = String(payload.playlistId || '').trim();
  const itemId = String(signal.operation === 'item-add'
    ? (payload.item as any)?.id || ''
    : payload.itemId || '').trim();
  // Firestore IDs must be one path segment; never accept arbitrary paths from
  // a user-supplied or malformed RTDB payload.
  const isDocSegment = (value: string): boolean =>
    value.length > 0 && value.length <= 1500 && value !== '.' && value !== '..' && !value.includes('/');
  if (!isDocSegment(playlistId) || (signal.operation !== 'playlist-delete' && !isDocSegment(itemId))) return false;

  const listBefore = await readLibraryPlaylistListCache(safeUid);
  if (!listBefore) return false;
  const itemBefore = signal.operation === 'playlist-delete'
    ? null
    : await readLibraryPlaylistItemsCache(safeUid, playlistId);
  if (signal.operation !== 'playlist-delete'
    && (!itemBefore || !listBefore.items.some((item) => item.id === playlistId))) return false;

  const signature = `${safeUid}:${signal.version}:${signal.operation}:${playlistId}:${itemId}`;
  // A saved success marker is not evidence that the item/folder is STILL in
  // the expected cache state. Another local edit or cache eviction may have
  // changed it since the previous gap repair; never report a false recovery.
  const alreadyRepairedInCache = signal.operation === 'playlist-delete'
    ? !listBefore.items.some((entry) => entry.id === playlistId)
    : signal.operation === 'item-add'
      ? itemBefore!.items.some((entry) => entry.id === itemId)
      : !itemBefore!.items.some((entry) => entry.id === itemId);
  if (alreadyRepairedInCache
    && (exactGapRecoveryCompleted.get(safeUid) === signature
      || readExactGapMarker(safeUid) === signature)) return true;
  const running = exactGapRecoveryInflight.get(signature);
  if (running) return running;
  const attempt = (async (): Promise<boolean> => {
    try {
      const reference = signal.operation === 'playlist-delete'
        ? doc(db, 'user_playlists', safeUid, 'lists', playlistId)
        : doc(db, 'user_playlists', safeUid, 'lists', playlistId, 'items', itemId);
      const document = await getDocFromServer(reference); // One exact canonical read.
      // app513 final audit: an in-flight exact lookup must not resurrect a
      // deleted playlist or apply an item mutation to a changed parent folder.
      // No server IO: both snapshots are already available in local cache.
      const currentList = await readLibraryPlaylistListCache(safeUid);
      const originalFolder = listBefore.items.find((item) => item.id === playlistId);
      const currentFolder = currentList?.items.find((item) => item.id === playlistId);
      if (!currentList || currentList.version !== listBefore.version
        || JSON.stringify(currentFolder ?? null) !== JSON.stringify(originalFolder ?? null)) return false;
      if (signal.operation === 'item-add') {
        if (!document.exists()) return false;
        const canonical = { ...(document.data() as Record<string, unknown>), id: itemId } as PlaylistItem;
        const current = await readLibraryPlaylistItemsCache(safeUid, playlistId);
        if (!current || current.version !== itemBefore!.version) return false;
        if (current.items.some((item) => item.id === itemId)) return false; // Avoid overwriting newer local content.
        await patchLibraryPlaylistItemsCache(safeUid, playlistId,
          (items) => items.some((item) => item.id === itemId) ? items : [...items, canonical],
        );
        return true;
      }
      if (document.exists()) return false; // Deletion not confirmed, fail closed.
      if (signal.operation === 'item-delete') {
        const current = await readLibraryPlaylistItemsCache(safeUid, playlistId);
        if (!current || current.version !== itemBefore!.version) return false;
        const oldItem = itemBefore!.items.find((item) => item.id === itemId);
        const nowItem = current.items.find((item) => item.id === itemId);
        if (JSON.stringify(nowItem ?? null) !== JSON.stringify(oldItem ?? null)) return false;
        if (!nowItem) return true;
        let removed = false;
        await patchLibraryPlaylistItemsCache(safeUid, playlistId, (items) => {
          const item = items.find((entry) => entry.id === itemId);
          if (!item || JSON.stringify(item) !== JSON.stringify(oldItem)) return items;
          removed = true;
          return items.filter((entry) => entry.id !== itemId);
        });
        return removed;
      }
      const listCurrent = await readLibraryPlaylistListCache(safeUid);
      if (!listCurrent || listCurrent.version !== listBefore.version) return false;
      const oldFolder = listBefore.items.find((folder) => folder.id === playlistId);
      const nowFolder = listCurrent.items.find((folder) => folder.id === playlistId);
      if (JSON.stringify(nowFolder ?? null) !== JSON.stringify(oldFolder ?? null)) return false;
      if (!nowFolder) return true;
      let removed = false;
      await patchLibraryPlaylistListCache(safeUid, (items) => {
        const folder = items.find((entry) => entry.id === playlistId);
        if (!folder || JSON.stringify(folder) !== JSON.stringify(oldFolder)) return items;
        removed = true;
        return items.filter((entry) => entry.id !== playlistId);
      });
      if (removed) {
        const latest = await readLibraryPlaylistListCache(safeUid);
        if (latest && !latest.items.some((item) => item.id === playlistId)) {
          await deleteLibraryPlaylistItemsCache(safeUid, playlistId);
        }
      }
      return removed;
    } catch (error) {
      console.warn('[Library gap exact repair] one-document lookup unavailable:', error);
      return false;
    }
  })();
  exactGapRecoveryInflight.set(signature, attempt);
  try {
    const repaired = await attempt;
    if (repaired) markExactGapRecovered(safeUid, signature);
    return repaired;
  } finally {
    exactGapRecoveryInflight.delete(signature);
  }
};

const isSamePlaylistSourceItem = (a: Partial<PlaylistItem> | any, b: Partial<PlaylistItem> | any) => {
  const keyA = getPlaylistItemUniqueKey(a);
  const keyB = getPlaylistItemUniqueKey(b);
  return Boolean(keyA && keyB && keyA === keyB);
};

const sortPlaylists = (items: Playlist[]) => [...items].sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
const sortPlaylistItems = (items: PlaylistItem[]) => [...items].sort((a, b) => Number(a.order || 0) - Number(b.order || 0));

export const applyLibraryPlaylistSyncSignalToCache = async (
  uid: string,
  signal: LibraryPlaylistSyncSignal,
): Promise<boolean> => {
  const safeUid = String(uid || '').trim();
  if (!safeUid || !signal || signal.syncVersion <= 0 || signal.truncated || !signal.payloadJson) return false;

  let payload: Record<string, any>;
  try {
    const parsed = JSON.parse(signal.payloadJson);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
    payload = parsed;
  } catch {
    return false;
  }

  if (signal.originDeviceId !== getLibraryPlaylistSyncDeviceId()) {
    if (signal.operation === 'playlist-rename') {
      cancelLibraryPlaylistRenameBatch(safeUid, String(payload.playlistId || '').trim(), signal.syncVersion);
    } else if (signal.operation === 'playlist-rename-batch' && Array.isArray(payload.renames)) {
      payload.renames.forEach((entry: any) => {
        cancelLibraryPlaylistRenameBatch(safeUid, String(entry?.playlistId || '').trim(), signal.syncVersion);
      });
    } else if (signal.operation === 'playlist-order') {
      cancelLibraryPlaylistOrderBatch(safeUid, String(payload.playlistId || '').trim(), signal.syncVersion);
    } else if (signal.operation === 'playlist-order-batch' && Array.isArray(payload.orders)) {
      payload.orders.forEach((entry: any) => {
        cancelLibraryPlaylistOrderBatch(safeUid, String(entry?.playlistId || '').trim(), signal.syncVersion);
      });
    } else if (signal.operation === 'playlist-delete') {
      const playlistId = String(payload.playlistId || '').trim();
      cancelLibraryPlaylistRenameBatch(safeUid, playlistId, signal.syncVersion);
      cancelLibraryPlaylistOrderBatch(safeUid, playlistId, signal.syncVersion);
    }
  }

  const listSnapshot = await readLibraryPlaylistListCache(safeUid);
  if (!listSnapshot) return false;

  // app512: older clients still publish a real canonical change after their
  // absolute users.syncVersions.playlists update, even if their revision is
  // lower than the preceding RTDB delta. Never silently discard that change
  // solely because the new device has a higher cached numeric revision.
  //
  // Apply ONLY if this device holds the exact preceding RTDB snapshot. If an
  // intermediate mutation is missing OR this device is further ahead, do not
  // overwrite its cache with a possibly obsolete partial delta.
  const isLegacyRevisionRegression = signal.previousSyncVersion > signal.syncVersion;
  if (isLegacyRevisionRegression) {
    if (listSnapshot.version !== signal.previousSyncVersion) return false;
  } else if (listSnapshot.version >= signal.syncVersion) {
    return true;
  }

  // app293 continuity fence: RTDB stores only the newest delta. If this device
  // was offline long enough to miss an earlier signal, never advance its cache
  // revision using only the newest patch. Returning false preserves the existing
  // users.syncVersions fallback, which refreshes canonical Firestore once.
  if (signal.previousSyncVersion > 0 && listSnapshot.version < signal.previousSyncVersion) return false;

  // A lower legacy revision is a transport ordering defect, not permission to
  // lower the local cache's monotonic watermark. The incoming *payload* is
  // still the newest delta, so apply it only at the exact continuity fence.
  const version = Math.max(signal.syncVersion, listSnapshot.version);

  const previousList = listSnapshot.items;
  const playlistRevision = (playlistId: string): number => Number(
    previousList.find((playlist) => playlist.id === playlistId)?.itemsRevision || 0
  );
  const loadCurrentItems = async (playlistId: string): Promise<LibraryPlaylistCacheSnapshot<PlaylistItem> | null> => {
    const cached = await readLibraryPlaylistItemsCache(safeUid, playlistId);
    if (!cached) return null;
    const expectedRevision = playlistRevision(playlistId);
    if (expectedRevision > 0 && cached.version < expectedRevision) return null;
    return cached;
  };
  const withTouchedRevisions = (items: Playlist[], playlistIds: string[]): Playlist[] => {
    const idSet = new Set(playlistIds.filter(Boolean));
    return sortPlaylists(items.map((playlist) => (
      playlist.id && idSet.has(playlist.id)
        ? { ...playlist, itemsRevision: Math.max(Number(playlist.itemsRevision || 0), version) }
        : playlist
    )));
  };

  if (signal.operation === 'playlist-create') {
    const playlist = payload.playlist as Playlist | undefined;
    if (!playlist?.id) return false;
    const next = previousList.some((item) => item.id === playlist.id)
      ? previousList.map((item) => item.id === playlist.id ? { ...item, ...playlist } : item)
      : [...previousList, playlist];
    await writeLibraryPlaylistListCache(safeUid, sortPlaylists(next), version);
    return true;
  }

  if (signal.operation === 'playlist-rename') {
    const playlistId = String(payload.playlistId || '').trim();
    const title = String(payload.title || '').trim();
    if (!playlistId || !title) return false;
    await writeLibraryPlaylistListCache(safeUid, sortPlaylists(previousList.map((playlist) => (
      playlist.id === playlistId ? { ...playlist, title } : playlist
    ))), version);
    return true;
  }

  if (signal.operation === 'playlist-rename-batch') {
    const renames = Array.isArray(payload.renames) ? payload.renames : [];
    const titleById = new Map<string, string>();
    renames.slice(0, 20).forEach((entry: any) => {
      const playlistId = String(entry?.playlistId || '').trim();
      const title = String(entry?.title || '').trim();
      if (playlistId && title) titleById.set(playlistId, title);
    });
    if (titleById.size === 0) return false;
    await writeLibraryPlaylistListCache(safeUid, sortPlaylists(previousList.map((playlist) => (
      playlist.id && titleById.has(playlist.id)
        ? { ...playlist, title: titleById.get(playlist.id)! }
        : playlist
    ))), version);
    return true;
  }

  if (signal.operation === 'playlist-order') {
    const playlistId = String(payload.playlistId || '').trim();
    const order = Number(payload.order);
    if (!playlistId || !Number.isFinite(order)) return false;
    await writeLibraryPlaylistListCache(safeUid, sortPlaylists(previousList.map((playlist) => (
      playlist.id === playlistId ? { ...playlist, order } : playlist
    ))), version);
    return true;
  }

  if (signal.operation === 'playlist-order-batch') {
    const orders = Array.isArray(payload.orders) ? payload.orders : [];
    const orderById = new Map<string, number>();
    orders.forEach((entry: any) => {
      const playlistId = String(entry?.playlistId || '').trim();
      const order = Number(entry?.order);
      if (playlistId && Number.isFinite(order)) orderById.set(playlistId, order);
    });
    if (orderById.size === 0) return false;
    await writeLibraryPlaylistListCache(safeUid, sortPlaylists(previousList.map((playlist) => (
      playlist.id && orderById.has(playlist.id)
        ? { ...playlist, order: orderById.get(playlist.id)! }
        : playlist
    ))), version);
    return true;
  }

  if (signal.operation === 'playlist-delete') {
    const playlistId = String(payload.playlistId || '').trim();
    if (!playlistId) return false;
    await writeLibraryPlaylistListCache(safeUid, sortPlaylists(previousList.filter((playlist) => playlist.id !== playlistId)), version);
    await deleteLibraryPlaylistItemsCache(safeUid, playlistId);
    return true;
  }

  if (signal.operation === 'item-add') {
    const playlistId = String(payload.playlistId || '').trim();
    const item = payload.item as PlaylistItem | undefined;
    if (!playlistId || !item?.id) return false;
    const currentItems = await loadCurrentItems(playlistId);
    if (!currentItems) return false;
    const nextItems = currentItems.items.some((entry) => entry.id === item.id)
      ? currentItems.items.map((entry) => entry.id === item.id ? { ...entry, ...item } : entry)
      : [...currentItems.items, item];
    await Promise.all([
      writeLibraryPlaylistItemsCache(safeUid, playlistId, sortPlaylistItems(nextItems), version),
      writeLibraryPlaylistListCache(safeUid, withTouchedRevisions(previousList, [playlistId]), version),
    ]);
    return true;
  }

  if (signal.operation === 'item-delete') {
    const playlistId = String(payload.playlistId || '').trim();
    const itemId = String(payload.itemId || '').trim();
    if (!playlistId || !itemId) return false;
    const currentItems = await loadCurrentItems(playlistId);
    if (!currentItems) return false;
    await Promise.all([
      writeLibraryPlaylistItemsCache(safeUid, playlistId, sortPlaylistItems(currentItems.items.filter((item) => item.id !== itemId)), version),
      writeLibraryPlaylistListCache(safeUid, withTouchedRevisions(previousList, [playlistId]), version),
    ]);
    return true;
  }

  if (signal.operation === 'item-move') {
    const fromPlaylistId = String(payload.fromPlaylistId || '').trim();
    const toPlaylistId = String(payload.toPlaylistId || '').trim();
    const oldItemId = String(payload.oldItemId || '').trim();
    const item = payload.item as PlaylistItem | undefined;
    if (!fromPlaylistId || !toPlaylistId || !oldItemId || !item?.id) return false;
    const [fromItems, toItems] = await Promise.all([
      loadCurrentItems(fromPlaylistId),
      loadCurrentItems(toPlaylistId),
    ]);
    if (!fromItems || !toItems) return false;
    const nextTo = toItems.items.some((entry) => entry.id === item.id)
      ? toItems.items.map((entry) => entry.id === item.id ? { ...entry, ...item } : entry)
      : [...toItems.items, item];
    await Promise.all([
      writeLibraryPlaylistItemsCache(safeUid, fromPlaylistId, sortPlaylistItems(fromItems.items.filter((entry) => entry.id !== oldItemId)), version),
      writeLibraryPlaylistItemsCache(safeUid, toPlaylistId, sortPlaylistItems(nextTo), version),
      writeLibraryPlaylistListCache(safeUid, withTouchedRevisions(previousList, [fromPlaylistId, toPlaylistId]), version),
    ]);
    return true;
  }

  if (signal.operation === 'item-color') {
    const playlistId = String(payload.playlistId || '').trim();
    const itemId = String(payload.itemId || '').trim();
    if (!playlistId || !itemId) return false;
    const currentItems = await loadCurrentItems(playlistId);
    if (!currentItems) return false;
    const colorTag = payload.colorTag === null ? null : String(payload.colorTag || '').trim() || null;
    await Promise.all([
      writeLibraryPlaylistItemsCache(safeUid, playlistId, sortPlaylistItems(currentItems.items.map((item) => (
        item.id === itemId ? { ...item, colorTag, colorUpdatedAtMs: version } : item
      ))), version),
      writeLibraryPlaylistListCache(safeUid, withTouchedRevisions(previousList, [playlistId]), version),
    ]);
    return true;
  }

  if (signal.operation === 'item-swap') {
    const playlistId = String(payload.playlistId || '').trim();
    const itemAId = String(payload.itemAId || '').trim();
    const itemBId = String(payload.itemBId || '').trim();
    const itemAOrder = Number(payload.itemAOrder);
    const itemBOrder = Number(payload.itemBOrder);
    if (!playlistId || !itemAId || !itemBId || !Number.isFinite(itemAOrder) || !Number.isFinite(itemBOrder)) return false;
    const currentItems = await loadCurrentItems(playlistId);
    if (!currentItems) return false;
    const nextItems = currentItems.items.map((item) => {
      if (item.id === itemAId) return { ...item, order: itemAOrder };
      if (item.id === itemBId) return { ...item, order: itemBOrder };
      return item;
    });
    await Promise.all([
      writeLibraryPlaylistItemsCache(safeUid, playlistId, sortPlaylistItems(nextItems), version),
      writeLibraryPlaylistListCache(safeUid, withTouchedRevisions(previousList, [playlistId]), version),
    ]);
    return true;
  }

  return false;
};

// 1006 — A playlist insert must stay O(1) as a folder grows. The old path read
// every item in the destination collection just to detect a duplicate and find
// max order, so saving one song could cost hundreds/thousands of reads. Query
// only the same source family (bounded) plus the single highest-order row.
const resolvePlaylistInsertOrder = async (
  uid: string,
  playlistId: string,
  itemsRef: any,
  itemData: Partial<PlaylistItem> | any,
): Promise<number> => {
  const [listCache, itemsCache] = await Promise.all([
    readLibraryPlaylistListCache(uid),
    readLibraryPlaylistItemsCache(uid, playlistId),
  ]);
  const playlist = listCache?.items.find((entry) => entry.id === playlistId);
  const expectedItemsRevision = Number(playlist?.itemsRevision || 0);
  const canTrustWarmItems = Boolean(
    listCache
    && playlistCacheIsCurrent(uid, listCache.version)
    && itemsCache
    && (expectedItemsRevision <= 0 || itemsCache.version >= expectedItemsRevision)
  );
  if (canTrustWarmItems && itemsCache) {
    if (itemsCache.items.some((entry) => isSamePlaylistSourceItem(entry, itemData))) throw new Error('DUPLICATE');
    const highestOrder = itemsCache.items.reduce((highest, entry) => {
      const order = Number(entry?.order || 0);
      return Number.isFinite(order) ? Math.max(highest, order) : highest;
    }, 0);
    return highestOrder + 1;
  }

  const sourceId = normalizeKeyPart(itemData?.sourceId || itemData?.trackId);
  const uniqueKey = getPlaylistItemUniqueKey(itemData);
  const duplicateSnap = sourceId
    ? await getDocs(query(itemsRef, where('sourceId', '==', sourceId), limit(8)))
    : await getDocs(query(itemsRef, where('playlistUniqueKey', '==', uniqueKey), limit(1)));
  let duplicate = false;
  duplicateSnap.forEach((entry) => {
    if (isSamePlaylistSourceItem(entry.data() as PlaylistItem, itemData)) duplicate = true;
  });
  if (duplicate) throw new Error('DUPLICATE');
  const tailSnap = await getDocs(query(itemsRef, orderBy('order', 'desc'), limit(1)));
  const highestOrder = tailSnap.empty ? 0 : Number((tailSnap.docs[0]?.data() as any)?.order || 0);
  return (Number.isFinite(highestOrder) ? highestOrder : 0) + 1;
};

// Saving from the global player only needs the fixed first Normal playlist.
// Resolve that one document directly instead of loading every Normal playlist.
export const getPrimaryNormalPlaylist = async (uid: string): Promise<Playlist | null> => {
  if (!uid) return null;
  const cached = await readLibraryPlaylistListCache(uid);
  if (cached && playlistCacheIsCurrent(uid, cached.version)) {
    return cached.items
      .filter((playlist) => playlist.type === 'normal')
      .sort((a, b) => a.order - b.order)[0] || null;
  }
  const listsRef = collection(db, 'user_playlists', uid, 'lists');
  try {
    const snap = await getDocs(query(
      listsRef,
      where('type', '==', 'normal'),
      where('order', '==', 1),
      limit(1),
    ));
    const first = snap.docs[0];
    if (first) return { id: first.id, ...first.data() } as Playlist;
  } catch (error) {
    console.warn('[Playlist] Primary Normal lookup fell back to typed list query.', error);
  }
  const lists = await getPlaylistsByType(uid, 'normal');
  return lists[0] || null;
};

// 2-A3-R: default-playlist existence is a session bootstrap, not a tab-switch query.
// Keep one successful promise per uid so My List <-> Shared List navigation cannot
// re-scan the same V1 list collection over and over. Failures are removed so retry stays possible.
const defaultPlaylistEnsurePromises = new Map<string, Promise<Playlist[]>>();

const getPlaylistsByTypeDirectV1 = async (uid: string, type: "normal" | "shared"): Promise<Playlist[]> => {
  const listsRef = collection(db, 'user_playlists', uid, 'lists');
  const q = query(listsRef, where('type', '==', type));
  const snap = await getDocs(q);
  const lists: Playlist[] = [];
  snap.forEach(doc => {
    lists.push({ id: doc.id, ...doc.data() } as Playlist);
  });
  return lists.sort((a, b) => a.order - b.order);
};

export const getPlaylistsByType = async (uid: string, type: "normal" | "shared"): Promise<Playlist[]> => {
  if (!uid) return [];

  const cached = await readLibraryPlaylistListCache(uid);
  if (cached && playlistCacheIsCurrent(uid, cached.version)) {
    return cached.items.filter((playlist) => playlist.type === type).sort((a, b) => a.order - b.order);
  }

  // Backend V2 Step 2-A3: lowest-risk read-only activation.
  // One adapter query replaces the old one direct query, so normal successful reads do not double Firestore cost.
  // The direct V1 helper remains an immediate fallback if the adapter boundary itself rejects/fails.
  try {
    const docs = await v1UserDataReadAdapter.loadPlaylistsByType(uid, type);
    const typed = docs.map((entry) => ({ id: entry.id, ...entry.data } as Playlist));
    return typed;
  } catch (error) {
    console.warn('[Backend V2 Step 2-A3] playlist read adapter unavailable; using direct V1 fallback.', error);
    return getPlaylistsByTypeDirectV1(uid, type);
  }
};

/**
 * Ensures the default playlists exist for the user.
 * Normal: "1", "2", "3"
 * Shared: "1", "2", "3"
 */
const ensureDefaultPlaylistsInternal = async (uid: string, expectedVersion = 0): Promise<Playlist[]> => {
  const listsRef = collection(db, 'user_playlists', uid, 'lists');
  const listsSnap = await getDocs(listsRef);

  let normalCount = 0;
  let sharedCount = 0;

  const currentLists: Playlist[] = [];
  listsSnap.forEach((doc) => {
    const data = doc.data() as Playlist;
    currentLists.push({ id: doc.id, ...data });
    if (data.type === 'normal') normalCount++;
    if (data.type === 'shared') sharedCount++;
  });

  const batch = writeBatch(db);
  let hasBatchOperations = false;
  let syncVersion = 0;

  const defaultNormals = [
    { title: '기본', order: 1 },
    { title: '1', order: 2 },
    { title: '2', order: 3 },
    { title: '3', order: 4 }
  ];

  if (normalCount === 0) {
    defaultNormals.forEach((def) => {
      const newDocRef = doc(listsRef);
      const created = {
        title: def.title,
        type: 'normal',
        order: def.order,
        isDefault: true,
        itemsRevision: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };
      batch.set(newDocRef, created);
      currentLists.push({ id: newDocRef.id, ...created } as Playlist);
    });
    hasBatchOperations = true;
  }

  const defaultShared = [
    { title: '기본', order: 1 },
    { title: '1', order: 2 },
    { title: '2', order: 3 }
  ];

  if (sharedCount === 0) {
    defaultShared.forEach((def) => {
      const newDocRef = doc(listsRef);
      const created = {
        title: def.title,
        type: 'shared',
        order: def.order,
        isDefault: true,
        itemsRevision: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };
      batch.set(newDocRef, created);
      currentLists.push({ id: newDocRef.id, ...created } as Playlist);
    });
    hasBatchOperations = true;
  }

  if (hasBatchOperations) {
    syncVersion = nextLibraryPlaylistSyncVersion(uid, readRemotePlaylistVersion(uid));
    batch.update(doc(db, 'users', uid), { 'syncVersions.playlists': syncVersion });
    await batch.commit();
    markLibraryPlaylistRevisionCommitted(uid, syncVersion);
  }
  await writeLibraryPlaylistListCache(uid, currentLists, syncVersion || expectedVersion);
  return currentLists;
};

export const ensureDefaultPlaylists = async (uid: string, expectedVersion = 0): Promise<Playlist[]> => {
  if (!uid) return [];

  const authoritativeVersion = Math.max(expectedVersion, readRemotePlaylistVersion(uid));

  const cached = await readLibraryPlaylistListCache(uid);
  if (cached && (authoritativeVersion <= 0 || cached.version >= authoritativeVersion)) return cached.items;

  const existing = defaultPlaylistEnsurePromises.get(uid);
  if (existing) return existing;

  const task = ensureDefaultPlaylistsInternal(uid, authoritativeVersion)
    .catch((error) => {
      console.error("[Playlist] Failed to ensure default playlists:", error);
      throw error;
    })
    .finally(() => defaultPlaylistEnsurePromises.delete(uid));
  defaultPlaylistEnsurePromises.set(uid, task);
  return task;
};

export const refreshPlaylistsFromServer = async (uid: string, expectedVersion = 0): Promise<Playlist[]> => {
  if (!uid) return [];
  const snapshot = await getDocs(collection(db, 'user_playlists', uid, 'lists'));
  const playlists = snapshot.docs
    .map((entry) => ({ id: entry.id, ...entry.data() } as Playlist))
    .sort((a, b) => a.order - b.order);
  await writeLibraryPlaylistListCache(uid, playlists, expectedVersion);
  return playlists;
};

export const createPlaylist = async (uid: string, type: 'normal' | 'shared', title: string, order: number) => {
  const newDocRef = doc(collection(db, 'user_playlists', uid, 'lists'));
  const syncVersion = nextLibraryPlaylistSyncVersion(uid, readRemotePlaylistVersion(uid));
  const created = {
    title,
    type,
    order,
    isDefault: false,
    itemsRevision: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };
  const batch = writeBatch(db);
  batch.set(newDocRef, created);
  await batch.commit();
  queueLibraryPlaylistRevisionBatch(uid, syncVersion);
  const createdForCache = {
    id: newDocRef.id,
    title,
    type,
    order,
    isDefault: false,
    itemsRevision: 0,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  } as Playlist;
  await Promise.all([
    patchLibraryPlaylistListCache(uid, (items) => [...items, createdForCache], syncVersion),
    // app294: a freshly created playlist is canonically empty. Seed the empty
    // items cache at the same sync version before the UI selects it, so opening
    // that new folder does not issue a redundant Firestore getDocs().
    writeLibraryPlaylistItemsCache(uid, newDocRef.id, [], syncVersion),
  ]);
  await publishLibraryPlaylistSyncSignal(uid, 'playlist-create', syncVersion, { playlist: createdForCache });
  return newDocRef.id;
};

export const renamePlaylist = async (uid: string, playlistId: string, title: string) => {
  const syncVersion = nextLibraryPlaylistSyncVersion(uid, readRemotePlaylistVersion(uid));
  await patchLibraryPlaylistListCache(uid, (items) => items.map((playlist) => (
    playlist.id === playlistId ? { ...playlist, title } : playlist
  )), syncVersion);
  queueLibraryPlaylistRenameBatch(uid, playlistId, title, syncVersion);
  await publishLibraryPlaylistSyncSignal(uid, 'playlist-rename', syncVersion, { playlistId, title });
};

export const reorderPlaylist = async (
  uid: string,
  playlistId: string,
  order: number,
  previousOrder: number,
): Promise<number> => {
  const safeOrder = Number(order);
  const safePreviousOrder = Number(previousOrder);
  if (!uid || !playlistId || !Number.isFinite(safeOrder) || !Number.isFinite(safePreviousOrder)) {
    throw new Error('INVALID_PLAYLIST_ORDER');
  }

  const syncVersion = nextLibraryPlaylistSyncVersion(uid, readRemotePlaylistVersion(uid));

  // app299: match Music Note's visible-now/canonical-later behavior. The local
  // cache and the other signed-in device receive every drag immediately, while
  // repeated drags of the same folder collapse to its final canonical order
  // after 60 seconds of quiet.
  await patchLibraryPlaylistListCache(uid, (items) => items.map((playlist) => (
    playlist.id === playlistId ? { ...playlist, order: safeOrder } : playlist
  )), syncVersion);
  queueLibraryPlaylistOrderBatch(uid, playlistId, safeOrder, safePreviousOrder, syncVersion);
  await publishLibraryPlaylistSyncSignal(uid, 'playlist-order', syncVersion, { playlistId, order: safeOrder });
  return syncVersion;
};

export const addPlaylistItem = async (uid: string, playlistId: string, itemData: Omit<PlaylistItem, 'id' | 'addedAt' | 'updatedAt'>) => {
  const itemsRef = collection(db, 'user_playlists', uid, 'lists', playlistId, 'items');
  const newOrder = await resolvePlaylistInsertOrder(uid, playlistId, itemsRef, itemData);
  const newItemRef = doc(itemsRef);

  const syncVersion = nextLibraryPlaylistSyncVersion(uid, readRemotePlaylistVersion(uid));
  const created = {
    ...itemData,
    playlistUniqueKey: getPlaylistItemUniqueKey(itemData),
    order: newOrder,
    addedAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };
  const batch = writeBatch(db);
  batch.set(newItemRef, created);
  batch.set(doc(db, 'user_playlists', uid, 'lists', playlistId), {
    itemsRevision: syncVersion,
    updatedAt: serverTimestamp(),
  }, { merge: true });
  batch.update(doc(db, 'users', uid), { 'syncVersions.playlists': syncVersion });
  await batch.commit();
  markLibraryPlaylistRevisionCommitted(uid, syncVersion);
  const createdForCache = {
    ...itemData,
    id: newItemRef.id,
    playlistUniqueKey: getPlaylistItemUniqueKey(itemData),
    order: newOrder,
    addedAt: Date.now(),
    updatedAt: Date.now(),
  } as PlaylistItem;
  await Promise.all([
    patchLibraryPlaylistItemsCache(uid, playlistId, (items) => [...items, createdForCache], syncVersion),
    patchLibraryPlaylistListCache(uid, (items) => items.map((playlist) => (
      playlist.id === playlistId ? { ...playlist, itemsRevision: syncVersion } as Playlist : playlist
    )), syncVersion),
  ]);
  await publishLibraryPlaylistSyncSignal(uid, 'item-add', syncVersion, { playlistId, item: createdForCache });

  return newItemRef.id;
};

export const deletePlaylistItem = async (uid: string, playlistId: string, itemId: string) => {
  const itemRef = doc(db, 'user_playlists', uid, 'lists', playlistId, 'items', itemId);
  const syncVersion = nextLibraryPlaylistSyncVersion(uid, readRemotePlaylistVersion(uid));
  const batch = writeBatch(db);
  batch.delete(itemRef);
  batch.set(doc(db, 'user_playlists', uid, 'lists', playlistId), {
    itemsRevision: syncVersion,
    updatedAt: serverTimestamp(),
  }, { merge: true });
  batch.update(doc(db, 'users', uid), { 'syncVersions.playlists': syncVersion });
  await batch.commit();
  markLibraryPlaylistRevisionCommitted(uid, syncVersion);
  await Promise.all([
    patchLibraryPlaylistItemsCache(uid, playlistId, (items) => items.filter((item) => item.id !== itemId), syncVersion),
    patchLibraryPlaylistListCache(uid, (items) => items.map((playlist) => (
      playlist.id === playlistId ? { ...playlist, itemsRevision: syncVersion } as Playlist : playlist
    )), syncVersion),
  ]);
  await publishLibraryPlaylistSyncSignal(uid, 'item-delete', syncVersion, { playlistId, itemId });
};

export const movePlaylistItem = async (uid: string, fromPlaylistId: string, toPlaylistId: string, item: PlaylistItem) => {
  const toItemsRef = collection(db, 'user_playlists', uid, 'lists', toPlaylistId, 'items');
  const newOrder = await resolvePlaylistInsertOrder(uid, toPlaylistId, toItemsRef, item);
  const batch = writeBatch(db);
  const syncVersion = nextLibraryPlaylistSyncVersion(uid, readRemotePlaylistVersion(uid));

  // Add to new playlist
  const newItemRef = doc(toItemsRef);

  if (!item.id) {
    throw new Error("MISSING_ITEM_ID");
  }

  const { id, ...itemWithoutId } = item;
  const newItemData = {
    ...itemWithoutId,
    playlistUniqueKey: getPlaylistItemUniqueKey(itemWithoutId),
    order: newOrder,
    addedAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };
  batch.set(newItemRef, newItemData);

  // Delete from old playlist
  const oldItemRef = doc(db, 'user_playlists', uid, 'lists', fromPlaylistId, 'items', item.id);
  batch.delete(oldItemRef);
  batch.set(doc(db, 'user_playlists', uid, 'lists', fromPlaylistId), {
    itemsRevision: syncVersion,
    updatedAt: serverTimestamp(),
  }, { merge: true });
  batch.set(doc(db, 'user_playlists', uid, 'lists', toPlaylistId), {
    itemsRevision: syncVersion,
    updatedAt: serverTimestamp(),
  }, { merge: true });
  batch.update(doc(db, 'users', uid), { 'syncVersions.playlists': syncVersion });

  await batch.commit();
  markLibraryPlaylistRevisionCommitted(uid, syncVersion);
  const movedForCache = {
    ...itemWithoutId,
    id: newItemRef.id,
    playlistUniqueKey: getPlaylistItemUniqueKey(itemWithoutId),
    order: newOrder,
    addedAt: Date.now(),
    updatedAt: Date.now(),
  } as PlaylistItem;
  await Promise.all([
    patchLibraryPlaylistItemsCache(uid, fromPlaylistId, (items) => items.filter((entry) => entry.id !== item.id), syncVersion),
    patchLibraryPlaylistItemsCache(uid, toPlaylistId, (items) => [...items, movedForCache], syncVersion),
    patchLibraryPlaylistListCache(uid, (items) => items.map((playlist) => (
      playlist.id === fromPlaylistId || playlist.id === toPlaylistId
        ? { ...playlist, itemsRevision: syncVersion } as Playlist
        : playlist
    )), syncVersion),
  ]);
  await publishLibraryPlaylistSyncSignal(uid, 'item-move', syncVersion, {
    fromPlaylistId,
    toPlaylistId,
    oldItemId: item.id,
    item: movedForCache,
  });
};

export const updatePlaylistItemColor = async (uid: string, playlistId: string, itemId: string, colorTag: string | null) => {
  const itemRef = doc(db, 'user_playlists', uid, 'lists', playlistId, 'items', itemId);
  const syncVersion = nextLibraryPlaylistSyncVersion(uid, readRemotePlaylistVersion(uid));
  const batch = writeBatch(db);
  batch.update(itemRef, {
    colorTag,
    updatedAt: serverTimestamp()
  });
  batch.set(doc(db, 'user_playlists', uid, 'lists', playlistId), { itemsRevision: syncVersion }, { merge: true });
  batch.update(doc(db, 'users', uid), { 'syncVersions.playlists': syncVersion });
  await batch.commit();
  markLibraryPlaylistRevisionCommitted(uid, syncVersion);
  await Promise.all([
    patchLibraryPlaylistItemsCache(uid, playlistId, (items) => items.map((item) => (
      item.id === itemId ? { ...item, colorTag, colorUpdatedAtMs: syncVersion } : item
    )), syncVersion),
    patchLibraryPlaylistListCache(uid, (items) => items.map((playlist) => (
      playlist.id === playlistId ? { ...playlist, itemsRevision: syncVersion } as Playlist : playlist
    )), syncVersion),
  ]);
  await publishLibraryPlaylistSyncSignal(uid, 'item-color', syncVersion, { playlistId, itemId, colorTag });
};

export const swapPlaylistItemOrder = async (uid: string, playlistId: string, itemA: PlaylistItem, itemB: PlaylistItem) => {
  const itemARef = doc(db, 'user_playlists', uid, 'lists', playlistId, 'items', itemA.id!);
  const itemBRef = doc(db, 'user_playlists', uid, 'lists', playlistId, 'items', itemB.id!);

  const batch = writeBatch(db);
  const syncVersion = nextLibraryPlaylistSyncVersion(uid, readRemotePlaylistVersion(uid));
  
  batch.update(itemARef, { order: itemB.order, updatedAt: serverTimestamp() });
  batch.update(itemBRef, { order: itemA.order, updatedAt: serverTimestamp() });
  batch.set(doc(db, 'user_playlists', uid, 'lists', playlistId), { itemsRevision: syncVersion }, { merge: true });
  batch.update(doc(db, 'users', uid), { 'syncVersions.playlists': syncVersion });

  await batch.commit();
  markLibraryPlaylistRevisionCommitted(uid, syncVersion);
  await Promise.all([
    patchLibraryPlaylistItemsCache(uid, playlistId, (items) => items.map((item) => {
      if (item.id === itemA.id) return { ...item, order: itemB.order };
      if (item.id === itemB.id) return { ...item, order: itemA.order };
      return item;
    }).sort((a, b) => a.order - b.order), syncVersion),
    patchLibraryPlaylistListCache(uid, (items) => items.map((playlist) => (
      playlist.id === playlistId ? { ...playlist, itemsRevision: syncVersion } as Playlist : playlist
    )), syncVersion),
  ]);
  await publishLibraryPlaylistSyncSignal(uid, 'item-swap', syncVersion, {
    playlistId,
    itemAId: itemA.id,
    itemBId: itemB.id,
    itemAOrder: itemB.order,
    itemBOrder: itemA.order,
  });
};

export const deletePlaylist = async (
  uid: string,
  playlistId: string,
  knownItemIds?: string[],
): Promise<number> => {
  cancelLibraryPlaylistRenameBatch(uid, playlistId);
  cancelLibraryPlaylistOrderBatch(uid, playlistId);
  const itemsRef = collection(db, 'user_playlists', uid, 'lists', playlistId, 'items');

  // app298/app300: when the page has a completed active-playlist snapshot,
  // deleting that folder must not reread its items from Firestore.
  let itemIds: string[] = [];
  if (Array.isArray(knownItemIds)) {
    itemIds = Array.from(new Set(
      knownItemIds.map((itemId) => String(itemId || '').trim()).filter(Boolean),
    ));
  } else {
    const [listCache, itemCache] = await Promise.all([
      readLibraryPlaylistListCache(uid),
      readLibraryPlaylistItemsCache(uid, playlistId),
    ]);
    const playlist = listCache?.items.find((entry) => entry.id === playlistId);
    const expectedItemsRevision = Number(playlist?.itemsRevision || 0);
    const canUseWarmItemIds = Boolean(
      listCache
      && playlistCacheIsCurrent(uid, listCache.version)
      && itemCache
      && (expectedItemsRevision <= 0 || itemCache.version >= expectedItemsRevision)
    );

    if (canUseWarmItemIds && itemCache) {
      itemIds = itemCache.items.map((item) => String(item.id || '').trim()).filter(Boolean);
    } else {
      const itemsSnap = await getDocs(itemsRef);
      itemIds = itemsSnap.docs.map((itemDoc) => itemDoc.id);
    }
  }

  const syncVersion = nextLibraryPlaylistSyncVersion(uid, readRemotePlaylistVersion(uid));

  // app300: advance the durable local list cache before the canonical delete.
  // The users.syncVersions write can otherwise arrive first and make the page
  // briefly believe its list cache is stale, causing a redundant getDocs().
  // This is local-only optimism; a failed commit restores the removed playlist
  // without discarding any newer cross-device cache version.
  const previousListCache = await readLibraryPlaylistListCache(uid);
  const deletedPlaylistSnapshot = previousListCache?.items.find((entry) => entry.id === playlistId);
  if (previousListCache && deletedPlaylistSnapshot) {
    await writeLibraryPlaylistListCache(
      uid,
      sortPlaylists(previousListCache.items.filter((entry) => entry.id !== playlistId)),
      syncVersion,
    );
  }

  const batch = writeBatch(db);
  itemIds.forEach((itemId) => {
    batch.delete(doc(itemsRef, itemId));
  });
  const playlistRef = doc(db, 'user_playlists', uid, 'lists', playlistId);
  batch.delete(playlistRef);

  try {
    await batch.commit();
  } catch (error) {
    if (deletedPlaylistSnapshot) {
      const latestCache = await readLibraryPlaylistListCache(uid);
      if (latestCache && !latestCache.items.some((entry) => entry.id === playlistId)) {
        const rollbackVersion = latestCache.version > syncVersion
          ? latestCache.version
          : Number(previousListCache?.version || 0);
        await writeLibraryPlaylistListCache(
          uid,
          sortPlaylists([...latestCache.items, deletedPlaylistSnapshot]),
          rollbackVersion,
        );
      }
    }
    throw error;
  }

  // app301: deletion follows the same compatibility-cost rule already used by
  // create/reorder/rename. The playlist/item documents are canonical immediately,
  // while users.syncVersions.playlists is only a legacy compatibility signal and
  // can collapse to one UID-wide write after 60 seconds of quiet.
  queueLibraryPlaylistRevisionBatch(uid, syncVersion);
  await Promise.all([
    previousListCache
      ? Promise.resolve()
      : patchLibraryPlaylistListCache(uid, (items) => items.filter((playlist) => playlist.id !== playlistId), syncVersion),
    deleteLibraryPlaylistItemsCache(uid, playlistId),
  ]);
  await publishLibraryPlaylistSyncSignal(uid, 'playlist-delete', syncVersion, { playlistId });
  return syncVersion;
};

export const getTrackGlobalId = (item: PlaylistItem | any) => {
  const ownerUid = item.ownerUid || 'unknown';
  const subKey = normalizeKeyPart(item?.sourceSubTrackIndex ?? item?.subTrackIndex ?? item?.sourceSubTrackId ?? item?.playlistUniqueKey);
  if (item.sourceType === 'shared_track') {
    return `shared_${ownerUid}_${item.sourceId}${subKey ? `_${subKey}` : ''}`;
  }
  return `suno_${ownerUid}_${item.sourceId}${subKey ? `_${subKey}` : ''}`;
};

export const toggleTrackLike = async (globalId: string, uid: string, desiredLiked: boolean): Promise<{ likeCount: number, likedByMe: boolean }> => {
  const { runTransaction } = await import('../lib/firestoreMeasured');
  const countRef = doc(db, 'playlist_like_counts', globalId);
  const likeRef = doc(db, `playlist_likes/${globalId}/users`, uid);

  let newCount = 0;
  let likedByMe = false;

  await runTransaction(db, async (transaction) => {
    const [countDoc, likeDoc] = await Promise.all([
      transaction.get(countRef),
      transaction.get(likeRef),
    ]);
    let currentCount = countDoc.exists() ? (countDoc.data().likeCount || 0) : 0;

    const currentlyLiked = likeDoc.exists();
    if (currentlyLiked === desiredLiked) {
      likedByMe = currentlyLiked;
      newCount = currentCount;
      return;
    }

    if (currentlyLiked) {
      // Unlike
      transaction.delete(likeRef);
      currentCount = Math.max(0, currentCount - 1);
      likedByMe = false;
    } else {
      // Like
      transaction.set(likeRef, { uid, createdAt: serverTimestamp() });
      currentCount += 1;
      likedByMe = true;
    }

    if (!countDoc.exists()) {
      transaction.set(countRef, { likeCount: currentCount, updatedAt: serverTimestamp() });
    } else {
      transaction.update(countRef, { likeCount: currentCount, updatedAt: serverTimestamp() });
    }

    newCount = currentCount;
  });

  return { likeCount: newCount, likedByMe };
};
