import { auth, getFirebaseAppCheckToken } from '../firebase';
import { isMusicNoteItemRemoved } from './musicNoteSavedState';
import { keepHigherMusicNoteTitleEvidence, MUSIC_NOTE_TITLE_REVISION_FIELD, MUSIC_NOTE_TITLE_REVISION_KEYS } from './musicNoteTitleRevision';
import { readUserProfileCache } from './userProfileCache';
import {
  clearAdaptiveListIndexDirtyRevision,
  readAdaptiveListIndexDirtyRevision,
} from './firestoreMeasured';
import { markCatalogRuntimeDiagnostic } from './catalogRuntimeDiagnostics';
import { canUseWarmCatalogWithoutRemote, readCatalogProfileRevision } from './catalogWarmCachePolicy';

export const SORIDRAW_USER_DATA_ENGINE_V2_20260906 = true;
export const SORIDRAW_USER_DATA_ENGINE_DELTA_SYNC_1035 = true;
export const SORIDRAW_USER_DATA_ENGINE_SERVER_AUTHORITY_V4_20260906 = true;
export const SORIDRAW_USER_DATA_ENGINE_LOCAL_CACHE_V5_20260906 = true;
export const SORIDRAW_USER_DATA_ENGINE_REMOTE_AUTHORITY_1047 = true;
export const SORIDRAW_CATALOG_BASE_DELTA_JOURNAL_1053 = true;

export type SoridrawCatalogKind = 'musicNote' | 'library';
export type SoridrawHotSetKind = 'recentSongs';
export type SoridrawUserDataKind = SoridrawCatalogKind | SoridrawHotSetKind;

export const SORIDRAW_USER_DATA_STRATEGIES = {
  musicNote: { mode: 'catalog', renderBatchSize: 20 },
  library: { mode: 'catalog', renderBatchSize: 10 },
  recentSongs: { mode: 'hotSet', renderBatchSize: 0 },
} as const;

export type SoridrawCatalogSnapshot = {
  schemaVersion: 4;
  authority: 'server';
  kind: SoridrawCatalogKind;
  revision: number;
  items: any[];
  itemCount: number;
  complete: true;
  generatedAtMs: number;
};

type CatalogPublishOptions = {
  hasMore?: boolean;
  complete?: boolean;
  expectedItemCount?: number | null;
  deletedIds?: string[];
  // PREVIEW app521: ids of rows a successful Firestore mutation actually changed.
  confirmedChangedIds?: string[];
  // Folder stamp fields that same mutation wrote on those rows.
  confirmedFolderStamps?: string[];
  // The proven-too-high title revision that same committed row replaces.
  confirmedInflatedTitleRevision?: number;
  // #1604: titles proven by a server read. `insert` also adds a row the Catalog lacks.
  repairs?: CatalogTitleRepair[];
  // Rows a write committed without confirming them (colour).
  committedRowIds?: string[];
};

// Never part of the staged rows: applied on top of whatever row is being sent.
// `media` entries carry only the Suno link/cover fields of one confirmed write.
type CatalogTitleRepair = { insert: boolean; row: any; media?: boolean };

const catalogRepairKey = (repair: CatalogTitleRepair): string => `${repair.media ? 'media' : 'title'}:${repair.row.id}`;

type CatalogDelta = {
  schemaVersion: 4;
  kind: SoridrawCatalogKind;
  mutationId: string;
  baseRevision: number;
  baseItemCount: number;
  revision: number;
  nextItemCount: number;
  upserts: any[];
  deletedIds: string[];
};

type CatalogSyncResponse = {
  schemaVersion: 4;
  authority: 'server';
  kind: SoridrawCatalogKind;
  mode: 'delta' | 'unchanged';
  baseRevision: number;
  revision: number;
  itemCount: number;
  deltas: CatalogDelta[];
  generatedAtMs: number;
};

const CATALOG_ENDPOINTS = {
  preview: 'https://soridraw-media-preview.andrawing1212.workers.dev',
  test: 'https://soridraw-media-test.andrawing1212.workers.dev',
  production: 'https://soridraw-media.andrawing1212.workers.dev',
} as const;
const resolveCatalogEndpoint = (): string => {
  if (typeof window === 'undefined') return CATALOG_ENDPOINTS.preview;
  const host = window.location.hostname.toLowerCase();
  if (host === 'test.soridraw.com' || host === 'soridraw-test.web.app' || host === 'soridraw-test.firebaseapp.com') {
    return CATALOG_ENDPOINTS.test;
  }
  if (
    host === 'soridraw.com' || host === 'www.soridraw.com'
    || host === 'soridraw.web.app' || host === 'soridraw.firebaseapp.com'
    || host === 'soridraw-app-866a5.web.app' || host === 'soridraw-app-866a5.firebaseapp.com'
  ) return CATALOG_ENDPOINTS.production;
  return CATALOG_ENDPOINTS.preview;
};
const CATALOG_SCHEMA_VERSION = 4 as const;
const CATALOG_MAX_ITEMS = 100_000;
const CATALOG_MAX_BYTES = 24 * 1024 * 1024;
const CATALOG_DELTA_MAX_CHANGES = 5_000;
const CATALOG_LOCAL_CACHE_GENERATION = 5 as const;
const MUSIC_NOTE_LOCAL_CACHE_GENERATION_050 = 6 as const;
const CATALOG_DB_NAME = 'soridraw_user_data_engine_v5';
const LEGACY_CATALOG_DB_NAMES = ['soridraw_user_data_engine_v4', 'soridraw_user_data_engine_v3', 'soridraw_user_data_engine_v2', 'soridraw_user_data_engine_v1'];
const CATALOG_DB_STORE = 'catalogs';
const CATALOG_PREVIEW_HOSTS = new Set([
  'preview.soridraw.com',
  'soridraw-preview.web.app',
  'soridraw-preview.firebaseapp.com',
  'test.soridraw.com',
  'soridraw-test.web.app',
  'soridraw-test.firebaseapp.com',
  'soridraw.com',
  'www.soridraw.com',
  'soridraw.web.app',
  'soridraw.firebaseapp.com',
  'soridraw-app-866a5.web.app',
  'soridraw-app-866a5.firebaseapp.com',
]);

const MUSIC_NOTE_SUMMARY_KEYS = new Set([
  'uid', 'soridrawSongId', 'favoriteKey', 'recentSongSyncKey', 'recentLegacySourceId', 'recentLegacyCreatedAtMs',
  'title', 'koreanTitle', 'englishTitle', 'genre', 'appliedKeywords', 'searchTokens',
  // #1603: 서버가 승인한 제목 revision. 제목 키와 한 쌍으로만 해석된다(src/lib/musicNoteTitleRevision.ts).
  'titleRevision',
  'isLocked', 'liked', 'isLiked', 'personalLiked', 'favoriteLiked', 'isFavorite',
  'isPublic', 'exploreTrackId', 'explorePublicationId',
  'hidden', 'favoriteHidden', 'favoriteRemoved', 'favoriteRemovedAt', 'saved', 'deletedAt', 'trashedAt',
  'color', 'favoriteColor', 'noteColor', 'favoriteColorTag', 'colorTag', 'folderId', 'folderIds', 'musicNoteFolderIds', 'noteFolderIds',
  'noteFolderId', 'noteFolderTitle', 'noteFolderUpdatedAt', 'myNoteFolderId', 'favoriteFolderId',
  'sharedNoteFolderId', 'sharedNoteFolderTitle', 'sharedNoteFolderUpdatedAt', 'sharedNoteFolder', 'noteSharedFolderId',
  'sharedNoteShareId', 'isSharedMusicNote', 'sharedReadOnly', 'sourceType', 'originalFavoriteId',
  'createdAtMs', 'createdAt', 'updatedAtMs', 'updatedAt',
  'sunoLinks', 'sunoShareLinks', 'mainSunoIndex',
  'sunoShareUrl', 'sunoUrl', 'sunoSongUrl', 'sunoTitle',
  'sunoCoverUrl', 'sunoImageUrl', 'sunoArtworkUrl',
  'sunoDurationSeconds', 'sunoDurationText', 'sunoShareUrlUpdatedAt', 'sunoCoverFetchedAt',
  'audioUrl', 'audio_url', 'streamAudioUrl', 'stream_audio_url', 'sourceAudioUrl', 'sourceStreamAudioUrl',
  'imageUrl', 'image_url', 'coverUrl', 'thumbnailUrl', 'sunoAudioUrl',
  'creatorNickname', 'ownerNickname', 'ownerUid', 'nickname',
]);

const LIBRARY_SUMMARY_KEYS = new Set([
  'uid', 'taskId', 'sourceTrackId', 'sourceTaskId', 'status', 'model', 'modelVersion',
  'title', 'koreanTitle', 'englishTitle', 'genre', 'style', 'tags', 'prompt', 'appliedKeywords',
  'createdAtMs', 'createdAt', 'updatedAtMs', 'updatedAt',
  'audioUrl', 'audio_url', 'streamAudioUrl', 'stream_audio_url', 'sourceAudioUrl', 'sourceStreamAudioUrl',
  'imageUrl', 'image_url', 'coverUrl', 'thumbnailUrl', 'audioUrls', 'duration', 'durationSeconds',
  'sunoData', 'isPublic', 'hidden', 'deletedAt', 'trashedAt', 'favoriteColor', 'color',
  'colorTags', 'favoriteColorTags',
]);

const catalogMemory = new Map<string, SoridrawCatalogSnapshot>();
const catalogReadInFlight = new Map<string, Promise<SoridrawCatalogSnapshot | null>>();
type CatalogReadSource = 'cache' | 'remote' | 'none';
const catalogLastReadSources = new Map<string, CatalogReadSource>();

export const readLastCatalogReadSource = (
  kind: SoridrawCatalogKind,
  uid: string,
): CatalogReadSource => catalogLastReadSources.get(catalogKey(kind, uid)) || 'none';
// Local IndexedDB is instant paint only until this browser session has actually
// received a server-authoritative Catalog response for the UID/kind.
const catalogRemoteValidatedSessionKeys = new Set<string>();
const catalogPublishTimers = new Map<string, ReturnType<typeof setTimeout>>();
const catalogPublishInFlight521 = new Map<string, Promise<void>>();
const catalogPublishRetryCount521 = new Map<string, number>();
// PREVIEW app521: one publish per committed changed-item batch, two bounded retries.
const MUSIC_NOTE_CATALOG_AFTER_COMMIT_MS_521 = 1_200;
const MUSIC_NOTE_CATALOG_RETRY_DELAYS_521 = [3_000, 12_000] as const;
type CatalogPendingPublish519 = {
  kind: SoridrawCatalogKind;
  uid: string;
  sourceItems: any[];
  options: CatalogPublishOptions;
  dirtyRevision: number;
  // Only exact committed rows may replay an upsert even when this browser's
  // local Catalog already matches while the shared R2 Catalog missed it.
  confirmedChangedIds?: string[];
  // `${folder stamp field}:${id}` for folders a commit actually wrote.
  confirmedFolders?: string[];
  // `${proven inflated title revision}:${id}`
  confirmedInflated?: string[];
  repairs?: CatalogTitleRepair[];
  committedRowIds?: string[];
};
const catalogPendingPublishes = new Map<string, CatalogPendingPublish519>();
// app519: Keep only compact Catalog summaries/tombstones so a committed
// Firestore mutation survives reload before its R2 delta receives an ACK.
const CATALOG_PENDING_KEY_519 = 'soridraw_catalog_pending_v1:';
const CATALOG_PENDING_MAX_BYTES_519 = 1024 * 1024;
const pendingStorageKey519 = (kind: SoridrawCatalogKind, uid: string) =>
  CATALOG_PENDING_KEY_519 + encodeURIComponent(uid) + ':' + kind;
const persistCatalogPending519 = (pending: CatalogPendingPublish519): boolean => {
  if (typeof localStorage === 'undefined') return false;
  try {
    let payload = JSON.stringify(pending);
    if (utf8Size(payload) > CATALOG_PENDING_MAX_BYTES_519) {
      // A whole-list stage can exceed the cap. Keep at least the exact committed
      // rows and deletions durable; the rest is re-staged by a later list write.
      const confirmed = new Set(pending.confirmedChangedIds || []);
      if (confirmed.size === 0 && !(pending.options.deletedIds || []).length && !pending.repairs?.length) return false;
      payload = JSON.stringify({ ...pending, sourceItems: pending.sourceItems.filter((item) => confirmed.has(String(item.id))) });
      if (utf8Size(payload) > CATALOG_PENDING_MAX_BYTES_519) return false;
    }
    localStorage.setItem(pendingStorageKey519(pending.kind, pending.uid), payload);
    return true;
  } catch { return false; }
};
const restoreCatalogPending519 = (kind: SoridrawCatalogKind, uid: string): CatalogPendingPublish519 | null => {
  const key = catalogKey(kind, uid);
  const existing = catalogPendingPublishes.get(key);
  if (existing) return existing;
  if (typeof localStorage === 'undefined' || !uid || !isPreviewCatalogEnabled()) return null;
  try {
    const raw = localStorage.getItem(pendingStorageKey519(kind, uid));
    if (!raw || utf8Size(raw) > CATALOG_PENDING_MAX_BYTES_519) return null;
    const stored = JSON.parse(raw);
    if (stored?.kind !== kind || stored.uid !== uid
      || !Number.isSafeInteger(stored.dirtyRevision) || stored.dirtyRevision <= 0
      || !Array.isArray(stored.sourceItems) || stored.sourceItems.length > CATALOG_DELTA_MAX_CHANGES
      || !Array.isArray(stored.options?.deletedIds)) return null;
    const sourceItems = normalizeCatalogItems(kind, stored.sourceItems);
    if (sourceItems.length !== stored.sourceItems.length) return null;
    const confirmedChangedIds: unknown[] = Array.isArray(stored.confirmedChangedIds)
      ? stored.confirmedChangedIds : [];
    if (confirmedChangedIds.length > CATALOG_DELTA_MAX_CHANGES
      || confirmedChangedIds.some(id => typeof id !== 'string' || !id || id.length > 240
        || !sourceItems.some(item => String(item.id) === id))) return null;
    const deletedIds = stored.options.deletedIds;
    if (deletedIds.length > CATALOG_DELTA_MAX_CHANGES
      || deletedIds.some((id: unknown) => typeof id !== 'string' || !id || id.length > 240)) return null;
    const pending: CatalogPendingPublish519 = {
      kind, uid, sourceItems,
      options: { deletedIds: [...deletedIds] },
      dirtyRevision: stored.dirtyRevision,
      confirmedChangedIds: confirmedChangedIds as string[],
      confirmedFolders: (Array.isArray(stored.confirmedFolders) ? stored.confirmedFolders : [])
        .filter((entry: unknown) => typeof entry === 'string'),
      confirmedInflated: (Array.isArray(stored.confirmedInflated) ? stored.confirmedInflated : [])
        .filter((entry: unknown) => typeof entry === 'string'),
      repairs: (Array.isArray(stored.repairs) ? stored.repairs.slice(0, CATALOG_DELTA_MAX_CHANGES) : [])
        .flatMap((repair: any) => normalizeCatalogItems(kind, [repair?.row]).map((row) => ({ insert: repair.insert === true, row, ...(repair.media === true ? { media: true } : {}) }))),
      committedRowIds: (Array.isArray(stored.committedRowIds) ? stored.committedRowIds : [])
        .filter((id: unknown) => typeof id === 'string'),
    };
    catalogPendingPublishes.set(key, pending);
    // A committed mutation survives tab close; normal visits without pending
    // data still schedule nothing and issue no additional Catalog requests.
    if (kind === 'musicNote') scheduleCommittedMusicNoteCatalogFlush521(key);
    return pending;
  } catch { return null; }
};
let catalogDbPromise: Promise<IDBDatabase | null> | null = null;
let legacyDbCleanupRequested = false;

const isPreviewCatalogEnabled = () => {
  if (typeof window === 'undefined') return false;
  return CATALOG_PREVIEW_HOSTS.has(window.location.hostname.toLowerCase());
};

const catalogKey = (kind: SoridrawCatalogKind, uid: string) => `${uid}:${kind}`;

const toTimestampMs = (value: any): number => {
  if (!value) return 0;
  if (typeof value === 'number' && Number.isFinite(value)) return Math.floor(value);
  if (value instanceof Date) return value.getTime();
  if (typeof value?.toMillis === 'function') {
    const result = Number(value.toMillis());
    return Number.isFinite(result) ? Math.floor(result) : 0;
  }
  if (typeof value?.seconds === 'number') {
    const result = Number(value.seconds) * 1000 + Math.floor(Number(value.nanoseconds || 0) / 1_000_000);
    return Number.isFinite(result) ? Math.floor(result) : 0;
  }
  const result = new Date(value).getTime();
  return Number.isFinite(result) ? result : 0;
};

const itemCreatedAtMs = (item: any): number => (
  Number(item?.createdAtMs || 0)
  || toTimestampMs(item?.createdAt)
  || Number(item?.updatedAtMs || 0)
  || toTimestampMs(item?.updatedAt)
  || 1
);

const cleanValue = (value: any, depth = 0): any => {
  if (value === null) return null;
  if (value === undefined) return undefined;
  if (typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (value instanceof Date) return value.getTime();
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (Array.isArray(value)) {
    return value.map((entry) => cleanValue(entry, depth + 1)).filter((entry) => entry !== undefined);
  }
  if (typeof value !== 'object' || depth > 10) return undefined;
  const next: Record<string, any> = {};
  Object.entries(value).forEach(([key, entry]) => {
    const cleaned = cleanValue(entry, depth + 1);
    if (cleaned !== undefined) next[key] = cleaned;
  });
  return next;
};

const isMusicNoteCatalogItem = (item: any) => (
  !isMusicNoteItemRemoved(item)
  // Live heart overlays are *not* Firestore-confirmed favorites. A different
  // canonical mutation may be dirty while these temporary rows are visible.
  && item?.__studioHeartPendingLocal !== true
  && item?.__studioHeartRemotePreviewLocal !== true
  && item?.__studioHeartRemotePreview !== true
);

export const projectCatalogItemForSync = (kind: SoridrawCatalogKind, sourceItem: any): any | null => {
  if (!sourceItem || typeof sourceItem !== 'object' || Array.isArray(sourceItem)) return null;
  if (kind === 'musicNote' && !isMusicNoteCatalogItem(sourceItem)) return null;
  const id = String(sourceItem?.id || sourceItem?.firestoreId || '').trim();
  if (!id) return null;
  const allowed = kind === 'musicNote' ? MUSIC_NOTE_SUMMARY_KEYS : LIBRARY_SUMMARY_KEYS;
  const projected: Record<string, any> = {
    id,
    firestoreId: String(sourceItem?.firestoreId || id),
    createdAtMs: itemCreatedAtMs(sourceItem),
    __catalogSummary: true,
  };
  for (const key of allowed) {
    if (!(key in sourceItem)) continue;
    const cleaned = cleanValue(sourceItem[key]);
    if (cleaned !== undefined) projected[key] = cleaned;
  }
  projected.createdAtMs = itemCreatedAtMs(projected);
  return projected;
};

const MUSIC_NOTE_MEDIA_OVERLAY_STORAGE_BASE = 'soridraw_music_note_media_overlay_v1';
const MUSIC_NOTE_MEDIA_OVERLAY_MAX_ITEMS = 256;
const MUSIC_NOTE_MEDIA_OVERLAY_KEYS = [
  'sunoLinks', 'sunoShareLinks', 'mainSunoIndex', 'sunoLinkCount',
  'sunoShareUrl', 'sunoUrl', 'sunoSongUrl', 'sunoTitle',
  'sunoCoverUrl', 'sunoImageUrl', 'sunoArtworkUrl',
  'imageUrl', 'image_url', 'coverUrl', 'thumbnailUrl',
  'sunoDurationSeconds', 'sunoDurationText', 'sunoShareUrlUpdatedAt', 'sunoCoverFetchedAt',
] as const;

type MusicNoteMediaOverlayRecord = {
  version: number;
  mediaVersion: number;
  patch: Record<string, any>;
  // The cover a server Catalog response or an accepted publish last showed for this row.
  publishedCover?: string;
};

const getMusicNoteMediaOverlayStorageKey = (uid: string) =>
  `${MUSIC_NOTE_MEDIA_OVERLAY_STORAGE_BASE}_${String(uid || '').trim()}`;

const getMusicNoteMediaVersion = (source: any): number => Math.max(
  Math.max(0, Math.floor(Number(source?.sunoShareUrlUpdatedAt || 0))),
  Math.max(0, Math.floor(Number(source?.sunoCoverFetchedAt || 0))),
);

const projectMusicNoteMediaPatch = (source: any): Record<string, any> => {
  if (!source || typeof source !== 'object' || Array.isArray(source)) return {};
  const patch: Record<string, any> = {};
  for (const key of MUSIC_NOTE_MEDIA_OVERLAY_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(source, key)) continue;
    const cleaned = cleanValue(source[key]);
    if (cleaned !== undefined) patch[key] = cleaned;
  }
  return patch;
};

const readMusicNoteMediaOverlays = (uid: string): Record<string, MusicNoteMediaOverlayRecord> => {
  const safeUid = String(uid || '').trim();
  if (!safeUid || typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(getMusicNoteMediaOverlayStorageKey(safeUid));
    const parsed = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: Record<string, MusicNoteMediaOverlayRecord> = {};
    for (const [id, value] of Object.entries(parsed as Record<string, any>)) {
      const safeId = String(id || '').trim();
      const patch = projectMusicNoteMediaPatch(value?.patch);
      const version = Math.max(0, Math.floor(Number(value?.version || 0)));
      const mediaVersion = Math.max(0, Math.floor(Number(value?.mediaVersion || 0)));
      if (!safeId || !version || Object.keys(patch).length === 0) continue;
      const publishedCover = typeof value?.publishedCover === 'string' ? value.publishedCover : '';
      result[safeId] = { version, mediaVersion, patch, ...(publishedCover ? { publishedCover } : {}) };
    }
    return result;
  } catch {
    return {};
  }
};

const writeMusicNoteMediaOverlays = (
  uid: string,
  records: Record<string, MusicNoteMediaOverlayRecord>,
): void => {
  const safeUid = String(uid || '').trim();
  if (!safeUid || typeof localStorage === 'undefined') return;
  try {
    const entries = Object.entries(records)
      .filter(([id, value]) => Boolean(String(id || '').trim()) && Number(value?.version || 0) > 0)
      .sort((left, right) => Number(right[1].version || 0) - Number(left[1].version || 0))
      .slice(0, MUSIC_NOTE_MEDIA_OVERLAY_MAX_ITEMS);
    localStorage.setItem(getMusicNoteMediaOverlayStorageKey(safeUid), JSON.stringify(Object.fromEntries(entries)));
  } catch {}
};

// A cover this device holds that the shared Catalog has not been seen to carry. It is kept
// with the overlay record: the cached snapshot is stored with overlays merged in, so after a
// reload that copy cannot tell what the server has.
export const isMusicNoteCoverOnlyOnThisDevice = (uid: string, id: string): boolean => {
  const record = readMusicNoteMediaOverlays(uid)[id];
  return Boolean(record?.patch.sunoCoverUrl) && record.patch.sunoCoverUrl !== record.publishedCover;
};

// `serverRows` must be rows as the server holds them, never a locally merged snapshot.
const noteServerMusicNoteCovers = (uid: string, serverRows: any[]): void => {
  const records = readMusicNoteMediaOverlays(uid);
  let changed = false;
  for (const row of serverRows) {
    const record = records[String(row?.firestoreId || row?.id || '').trim()];
    const cover = record?.patch.sunoCoverUrl;
    if (!cover) continue;
    const publishedCover = row.sunoCoverUrl === cover ? cover : undefined;
    if (record.publishedCover === publishedCover) continue;
    record.publishedCover = publishedCover;
    changed = true;
  }
  if (changed) writeMusicNoteMediaOverlays(uid, records);
};

const applyMusicNoteMediaOverlaysToSnapshot = (
  uid: string,
  snapshot: SoridrawCatalogSnapshot,
): SoridrawCatalogSnapshot => {
  if (!uid || snapshot.kind !== 'musicNote' || !Array.isArray(snapshot.items) || snapshot.items.length === 0) return snapshot;
  const records = readMusicNoteMediaOverlays(uid);
  if (Object.keys(records).length === 0) return snapshot;

  let changed = false;
  let recordsChanged = false;
  const items = snapshot.items.map((item) => {
    const id = String(item?.firestoreId || item?.id || '').trim();
    const record = id ? records[id] : null;
    if (!record) return item;

    const currentMediaVersion = getMusicNoteMediaVersion(item);
    if (
      (currentMediaVersion > 0 && record.mediaVersion > 0 && currentMediaVersion > record.mediaVersion)
      || (currentMediaVersion > 0 && record.mediaVersion <= 0)
    ) {
      delete records[id];
      recordsChanged = true;
      return item;
    }

    const covered = Object.entries(record.patch).every(([key, value]) => (
      JSON.stringify(item?.[key] ?? null) === JSON.stringify(value ?? null)
    ));
    if (covered) {
      // app351 — matching the local visible row is not proof that the server
      // Catalog has caught up. Keep the bounded overlay until a strictly newer
      // canonical media version arrives, otherwise the next stale Catalog GET
      // can erase the thumbnail again after a PC reload/restart.
      return item;
    }

    changed = true;
    return { ...item, ...record.patch };
  });

  if (recordsChanged) writeMusicNoteMediaOverlays(uid, records);
  return changed ? { ...snapshot, items } : snapshot;
};

// app350 — RTDB Suno/card media is a durable device-local overlay, not a
// canonical write intent. This lets a receiving PC survive reload/restart even
// when the server Catalog has not incorporated the Detail draft yet.
// Explicit Studio re-save only: the exact media a Trash move preserved locally.
export const readPreservedMusicNoteMedia = (uid: string, documentId: string): Record<string, any> => {
  const record = readMusicNoteMediaOverlays(uid)[String(documentId || '').trim()];
  return record ? { ...record.patch } : {};
};

export const rememberMusicNoteMediaPreview = (
  uid: string,
  sourceItem: unknown,
  signalVersion = Date.now(),
): boolean => {
  const safeUid = String(uid || '').trim();
  if (!safeUid || !sourceItem || typeof sourceItem !== 'object' || Array.isArray(sourceItem)) return false;
  const projected = projectCatalogItemForSync('musicNote', sourceItem);
  const id = String(projected?.firestoreId || projected?.id || '').trim();
  if (!projected || !id) return false;
  const patch = projectMusicNoteMediaPatch(projected);
  if (Object.keys(patch).length === 0) return false;

  const records = readMusicNoteMediaOverlays(safeUid);
  const existing = records[id];
  const mediaVersion = getMusicNoteMediaVersion(patch);
  const version = Math.max(
    1,
    Math.floor(Number(signalVersion || 0)),
    mediaVersion,
  );
  if (existing) {
    if (existing.mediaVersion > 0 && mediaVersion > 0 && existing.mediaVersion > mediaVersion) return false;
    if (existing.mediaVersion > 0 && mediaVersion <= 0) return false;
    if (existing.mediaVersion === mediaVersion && existing.version > version) return false;
  }

  const key = catalogKey('musicNote', safeUid);
  const current = catalogMemory.get(key);
  // With no record yet, nothing was merged into this row: a cover it carries came from the server.
  const listedCover = existing ? '' : current?.items.find((row) => String(row?.firestoreId || row?.id || '') === id)?.sunoCoverUrl;
  const publishedCover = existing?.publishedCover || (listedCover && listedCover === patch.sunoCoverUrl ? listedCover : '');

  records[id] = { version, mediaVersion, patch, ...(publishedCover ? { publishedCover } : {}) };
  writeMusicNoteMediaOverlays(safeUid, records);
  if (current) catalogMemory.set(key, applyMusicNoteMediaOverlaysToSnapshot(safeUid, current));
  return true;
};

const normalizeCatalogItems = (kind: SoridrawCatalogKind, sourceItems: any[]): any[] => {
  const seen = new Set<string>();
  const normalized: any[] = [];
  for (const sourceItem of Array.isArray(sourceItems) ? sourceItems : []) {
    if (normalized.length >= CATALOG_MAX_ITEMS) break;
    const projected = projectCatalogItemForSync(kind, sourceItem);
    if (!projected || seen.has(projected.id)) continue;
    seen.add(projected.id);
    normalized.push(projected);
  }
  normalized.sort((left, right) => {
    const timeDiff = Number(right.createdAtMs || 1) - Number(left.createdAtMs || 1);
    if (timeDiff !== 0) return timeDiff;
    return String(left.id).localeCompare(String(right.id));
  });
  return normalized;
};

const utf8Size = (text: string): number => {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text).length;
  return text.length * 2;
};

const isValidSnapshot = (kind: SoridrawCatalogKind, value: unknown): value is SoridrawCatalogSnapshot => {
  if (!value || typeof value !== 'object') return false;
  const data = value as Record<string, any>;
  if (data.schemaVersion !== CATALOG_SCHEMA_VERSION || data.authority !== 'server' || data.kind !== kind || data.complete !== true) return false;
  if (!Number.isInteger(data.revision) || data.revision <= 0) return false;
  if (!Array.isArray(data.items) || data.items.length > CATALOG_MAX_ITEMS) return false;
  if (!Number.isInteger(data.itemCount) || data.itemCount !== data.items.length) return false;
  if (!Number.isInteger(data.generatedAtMs) || data.generatedAtMs <= 0) return false;
  const ids = new Set<string>();
  let previousTime = Number.MAX_SAFE_INTEGER;
  for (const item of data.items) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
    const id = String(item.id || '').trim();
    const createdAtMs = Number(item.createdAtMs || 0);
    if (!id || ids.has(id) || !Number.isFinite(createdAtMs) || createdAtMs <= 0 || createdAtMs > previousTime) return false;
    ids.add(id);
    previousTime = createdAtMs;
  }
  return utf8Size(JSON.stringify(data)) <= CATALOG_MAX_BYTES;
};

const requestLegacyDbCleanup = () => {
  if (legacyDbCleanupRequested || typeof indexedDB === 'undefined') return;
  legacyDbCleanupRequested = true;
  for (const databaseName of LEGACY_CATALOG_DB_NAMES) {
    try {
      indexedDB.deleteDatabase(databaseName);
    } catch {
      // Best-effort cleanup only. Old catalog DBs are never read by the current cache generation.
    }
  }
};

const openCatalogDb = (): Promise<IDBDatabase | null> => {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  requestLegacyDbCleanup();
  if (catalogDbPromise) return catalogDbPromise;
  catalogDbPromise = new Promise((resolve) => {
    let settled = false;
    const request = indexedDB.open(CATALOG_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(CATALOG_DB_STORE)) {
        database.createObjectStore(CATALOG_DB_STORE, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => {
      settled = true;
      const database = request.result;
      database.onversionchange = () => {
        database.close();
        catalogDbPromise = null;
      };
      resolve(database);
    };
    request.onerror = () => { if (!settled) resolve(null); };
    request.onblocked = () => { if (!settled) resolve(null); };
  });
  return catalogDbPromise;
};

const readCatalogFromIndexedDb = async (
  kind: SoridrawCatalogKind,
  uid: string,
): Promise<SoridrawCatalogSnapshot | null> => {
  const database = await openCatalogDb();
  if (!database) return null;
  try {
    return await new Promise((resolve) => {
      const transaction = database.transaction(CATALOG_DB_STORE, 'readonly');
      const request = transaction.objectStore(CATALOG_DB_STORE).get(catalogKey(kind, uid));
      request.onsuccess = () => {
        const record = request.result;
        if (record?.cacheGeneration !== (kind === 'musicNote' ? MUSIC_NOTE_LOCAL_CACHE_GENERATION_050 : CATALOG_LOCAL_CACHE_GENERATION)) {
          resolve(null);
          return;
        }
        const snapshot = record?.snapshot;
        resolve(isValidSnapshot(kind, snapshot) ? snapshot : null);
      };
      request.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
};

export const writeCatalogSnapshotToLocalCache = async (
  kind: SoridrawCatalogKind,
  uid: string,
  snapshot: SoridrawCatalogSnapshot,
): Promise<boolean> => {
  if (!uid || !isValidSnapshot(kind, snapshot)) return false;
  const key = catalogKey(kind, uid);
  const visibleSnapshot = kind === 'musicNote'
    ? applyMusicNoteMediaOverlaysToSnapshot(uid, snapshot)
    : snapshot;
  const current = catalogMemory.get(key);
  if (current && current.revision > visibleSnapshot.revision) return false;
  catalogMemory.set(key, visibleSnapshot);
  const database = await openCatalogDb();
  if (!database || catalogMemory.get(key) !== visibleSnapshot) return false;
  try {
    return await new Promise((resolve) => {
      const transaction = database.transaction(CATALOG_DB_STORE, 'readwrite');
      transaction.oncomplete = () => resolve(true);
      transaction.onerror = () => resolve(false);
      transaction.onabort = () => resolve(false);
      transaction.objectStore(CATALOG_DB_STORE).put({
        key, uid, kind, cacheGeneration: kind === 'musicNote' ? MUSIC_NOTE_LOCAL_CACHE_GENERATION_050 : CATALOG_LOCAL_CACHE_GENERATION, snapshot: visibleSnapshot,
      });
    });
  } catch {
    return false;
  }
};

export const readCatalogSnapshotFromLocalCache = async (
  kind: SoridrawCatalogKind,
  uid: string,
): Promise<SoridrawCatalogSnapshot | null> => {
  if (!uid) return null;
  const key = catalogKey(kind, uid);
  const memorySnapshot = catalogMemory.get(key);
  if (memorySnapshot && isValidSnapshot(kind, memorySnapshot)) {
    const visibleMemory = kind === 'musicNote'
      ? applyMusicNoteMediaOverlaysToSnapshot(uid, memorySnapshot)
      : memorySnapshot;
    if (visibleMemory !== memorySnapshot) catalogMemory.set(key, visibleMemory);
    return visibleMemory;
  }
  const indexedSnapshot = await readCatalogFromIndexedDb(kind, uid);
  const current = catalogMemory.get(key);
  if (current && isValidSnapshot(kind, current) && (!indexedSnapshot || current.revision >= indexedSnapshot.revision)) {
    return current;
  }
  if (!indexedSnapshot) return null;
  const visibleIndexed = kind === 'musicNote'
    ? applyMusicNoteMediaOverlaysToSnapshot(uid, indexedSnapshot)
    : indexedSnapshot;
  catalogMemory.set(key, visibleIndexed);
  return visibleIndexed;
};

const readKnownRemoteCatalogRevision = (kind: SoridrawCatalogKind, uid: string): number => (
  readCatalogProfileRevision(kind, readUserProfileCache(uid))
);

const catalogWait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const authenticatedHeaders = async (
  requireAppCheck = true,
): Promise<Record<string, string> | null> => {
  const user = auth.currentUser;
  if (!user) return null;
  const retryDelays = requireAppCheck ? [0, 250, 800, 1600] : [0, 250, 800];
  let lastError: unknown = null;
  for (let attempt = 0; attempt < retryDelays.length; attempt += 1) {
    if (retryDelays[attempt] > 0) await catalogWait(retryDelays[attempt]);
    try {
      const idToken = await user.getIdToken(attempt >= 2);
      if (!idToken) throw new Error('CATALOG_ID_TOKEN_MISSING');
      const appCheckToken = await getFirebaseAppCheckToken();
      if (requireAppCheck && !appCheckToken) throw new Error('CATALOG_APP_CHECK_NOT_READY');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${idToken}`,
      };
      if (appCheckToken) headers['X-Firebase-AppCheck'] = appCheckToken;
      return headers;
    } catch (error) {
      lastError = error;
    }
  }
  console.warn('[userDataEngine] catalog auth headers unavailable after retry.', lastError);
  return null;
};

const makeCatalogMutationId = (): string => {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch {}
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
};

const isCatalogSyncResponse = (kind: SoridrawCatalogKind, value: any): value is CatalogSyncResponse => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (value.schemaVersion !== CATALOG_SCHEMA_VERSION || value.authority !== 'server' || value.kind !== kind) return false;
  if (value.mode !== 'delta' && value.mode !== 'unchanged') return false;
  if (!Number.isInteger(value.baseRevision) || value.baseRevision <= 0) return false;
  if (!Number.isInteger(value.revision) || value.revision < value.baseRevision) return false;
  if (!Number.isInteger(value.itemCount) || value.itemCount < 0) return false;
  if (!Number.isInteger(value.generatedAtMs) || value.generatedAtMs <= 0) return false;
  if (!Array.isArray(value.deltas)) return false;
  if (value.mode === 'unchanged' && value.deltas.length !== 0) return false;
  return value.deltas.every((entry: any) => (
    entry && typeof entry === 'object' && !Array.isArray(entry)
    && typeof entry.mutationId === 'string' && entry.mutationId.trim()
    && Number.isInteger(entry.baseRevision) && entry.baseRevision > 0
    && Number.isInteger(entry.revision) && entry.revision > entry.baseRevision
    && Number.isInteger(entry.baseItemCount) && entry.baseItemCount >= 0
    && Number.isInteger(entry.nextItemCount) && entry.nextItemCount >= 0
    && Array.isArray(entry.upserts) && Array.isArray(entry.deletedIds)
  ));
};

const applyCatalogSyncResponse = (
  kind: SoridrawCatalogKind,
  local: SoridrawCatalogSnapshot | null,
  payload: CatalogSyncResponse,
): SoridrawCatalogSnapshot | null => {
  if (!local || !isValidSnapshot(kind, local) || !isCatalogSyncResponse(kind, payload)) return null;
  if (payload.baseRevision !== local.revision) return null;
  if (payload.mode === 'unchanged') {
    return payload.revision === local.revision && payload.itemCount === local.itemCount ? local : null;
  }
  const byId = new Map(local.items.map((item) => [String(item.id), item]));
  let cursorRevision = local.revision;
  let cursorCount = local.itemCount;
  for (const entry of payload.deltas) {
    if (entry.baseRevision !== cursorRevision || entry.baseItemCount !== cursorCount) return null;
    entry.deletedIds.forEach((id) => byId.delete(String(id || '').trim()));
    for (const rawItem of entry.upserts) {
      const id = String(rawItem?.id || rawItem?.firestoreId || '').trim();
      if (!id) return null;
      const projected = projectCatalogItemForSync(kind, rawItem);
      if (!projected) byId.delete(id);
      else byId.set(id, projected);
    }
    if (byId.size !== entry.nextItemCount) return null;
    cursorRevision = entry.revision;
    cursorCount = entry.nextItemCount;
  }
  if (cursorRevision !== payload.revision || cursorCount !== payload.itemCount) return null;
  const items = normalizeCatalogItems(kind, Array.from(byId.values()));
  const next: SoridrawCatalogSnapshot = {
    schemaVersion: CATALOG_SCHEMA_VERSION,
    authority: 'server',
    kind,
    revision: payload.revision,
    items,
    itemCount: items.length,
    complete: true,
    generatedAtMs: payload.generatedAtMs,
  };
  return isValidSnapshot(kind, next) && next.itemCount === payload.itemCount ? next : null;
};

// The app owns the device's removal marks and the canonical read.
let musicNoteRemovalRecheck: ((uid: string, catalogRows: any[]) => Promise<string[]>) | null = null;
export const registerMusicNoteRemovalRecheck = (recheck: typeof musicNoteRemovalRecheck): void => {
  musicNoteRemovalRecheck = recheck;
};

// A released mark must also leave the unpublished deletions, or the retry after
// this read would still delete the re-saved row.
const releaseRevivedMusicNoteRemovals = async (uid: string, catalogRows: any[]): Promise<void> => {
  const revived = new Set(await musicNoteRemovalRecheck?.(uid, catalogRows));
  if (revived.size === 0) return;
  const pending = restoreCatalogPending519('musicNote', uid);
  const deletedIds = pending?.options.deletedIds || [];
  if (!pending || !deletedIds.some((id) => revived.has(String(id)))) return;
  pending.options = { ...pending.options, deletedIds: deletedIds.filter((id) => !revived.has(String(id))) };
  if (!persistCatalogPending519(pending) && typeof localStorage !== 'undefined') {
    try { localStorage.removeItem(pendingStorageKey519('musicNote', uid)); } catch {}
  }
};

// A locally high revision is not evidence that this browser has the other
// browsers' Music Note membership (folder moves keep updatedAtMs, and the
// profile hint may not carry syncVersions.musicNote). PREVIEW validates R2 once
// per tab session; later entries within 5 minutes reuse the validated cache.
const MUSIC_NOTE_SESSION_VERIFY_TTL_MS = 5 * 60_000;
const musicNoteCatalogVerifiedKey = (key: string) => `soridraw_catalog_verified_v1:${key}`;
const markMusicNoteCatalogSessionVerified = (key: string, revision: number) => {
  if (typeof sessionStorage === 'undefined') return;
  try { sessionStorage.setItem(musicNoteCatalogVerifiedKey(key), `${revision}:${Date.now()}`); } catch { /* optional */ }
};
const isMusicNoteCatalogSessionVerified = (key: string, localRevision: number, knownRemoteRevision: number) => {
  if (typeof sessionStorage === 'undefined') return false;
  try {
    const [revision, at] = String(sessionStorage.getItem(musicNoteCatalogVerifiedKey(key)) || '').split(':').map(Number);
    return revision === localRevision && Date.now() - at < MUSIC_NOTE_SESSION_VERIFY_TTL_MS && knownRemoteRevision <= localRevision;
  } catch {
    return false;
  }
};

const readRemoteCatalogSnapshot = async (
  kind: SoridrawCatalogKind,
  uid: string,
  minimumRevision = 0,
  localSnapshot: SoridrawCatalogSnapshot | null = null,
  manualRead = false,
  // PREVIEW parity: first Music Note entry of a tab session. Full snapshot only
  // (a divergent local base cannot anchor a delta), never bootstrap/rebuild.
  verifyOnly = false,
): Promise<SoridrawCatalogSnapshot | null> => {
  if (!uid || !isPreviewCatalogEnabled()) return null;
  const user = auth.currentUser;
  if (!user || user.uid !== uid) {
    markCatalogRuntimeDiagnostic(kind, { stage: 'ERROR', errorCode: 'AUTH_USER_NOT_READY' });
    return null;
  }

  markCatalogRuntimeDiagnostic(kind, { stage: 'START', attempt: 0, httpStatus: 0, remoteItemCount: 0, revision: 0, errorCode: '' });
  const retryDelays = manualRead ? [0] : [0, 350, 1000];
  let lastError: unknown = null;
  let allowDeltaSync = !manualRead && !verifyOnly && Boolean(localSnapshot && minimumRevision <= 0);
  let sharedBootstrapAttempted = false;
  for (let attempt = 0; attempt < retryDelays.length; attempt += 1) {
    if (retryDelays[attempt] > 0) await catalogWait(retryDelays[attempt]);
    try {
      markCatalogRuntimeDiagnostic(kind, { stage: 'AUTH', attempt: attempt + 1, errorCode: '' });
      // Catalog GET is owner-authorized by Firebase Auth. App Check is attached
      // when available, but a transient attestation failure cannot downgrade PREVIEW
      // into the old partial-list path.
      const headers = await authenticatedHeaders(false);
      if (!headers) throw new Error('CATALOG_AUTH_NOT_READY');
      // The shared Firebase profile revision is an invalidation fence only.
      // Healthy warm cache still returns before this request. When a remote read is
      // genuinely required, pass the fence so the Worker cannot accept an older
      // environment-local legacy Catalog as the new shared authority.
      const hardMinimumRevision = Math.max(0, Math.floor(Number(minimumRevision || 0)));
      if (hardMinimumRevision > 0) headers['X-Soridraw-Require-Revision'] = String(hardMinimumRevision);
      if (allowDeltaSync && localSnapshot) headers['X-Soridraw-Known-Revision'] = String(localSnapshot.revision);
      const requestCatalog = () => fetch(`${resolveCatalogEndpoint()}/v1/catalog/${kind}`, {
        method: 'GET',
        headers,
        cache: 'no-store',
      });
      markCatalogRuntimeDiagnostic(kind, { stage: 'REQUEST', attempt: attempt + 1 });
      let response = await requestCatalog();

      // Shared-Catalog cutover repair is explicit and bounded. The Worker returns
      // 409 only when its shared R2 state cannot satisfy the already-known profile
      // revision. Only then may this user/kind perform one authenticated canonical
      // bootstrap. App-version changes and healthy warm entry never reach this path.
      if (response.status === 409 && !manualRead && !verifyOnly && !sharedBootstrapAttempted) {
        const repair = await response.json().catch(() => ({}));
        if (String(repair?.code || '') === 'CATALOG_REPAIR_REQUIRED') {
          sharedBootstrapAttempted = true;
          const bootstrapHeaders = await authenticatedHeaders(true);
          if (!bootstrapHeaders) throw new Error('CATALOG_BOOTSTRAP_AUTH_NOT_READY');
          if (hardMinimumRevision > 0) bootstrapHeaders['X-Soridraw-Require-Revision'] = String(hardMinimumRevision);
          const bootstrapResponse = await fetch(`${resolveCatalogEndpoint()}/v1/catalog/${kind}/bootstrap`, {
            method: 'POST',
            headers: bootstrapHeaders,
            body: JSON.stringify({ requiredRevision: hardMinimumRevision }),
            cache: 'no-store',
          });
          if (!bootstrapResponse.ok) {
            let detail = '';
            try { detail = String(await bootstrapResponse.text()).slice(0, 180); } catch {}
            throw new Error(`CATALOG_BOOTSTRAP_${bootstrapResponse.status}${detail ? `:${detail}` : ''}`);
          }
          // Read the server-authored snapshot back through the normal path so the
          // client never treats its own local list as complete server authority.
          response = await requestCatalog();
        } else {
          throw new Error(`CATALOG_READ_409:${String(repair?.code || 'UNKNOWN')}`);
        }
      }

      markCatalogRuntimeDiagnostic(kind, { stage: 'HTTP', attempt: attempt + 1, httpStatus: response.status });
      if (response.status === 404) throw new Error('CATALOG_NOT_MATERIALIZED');
      if (!response.ok) {
        let detail = '';
        try { detail = String(await response.text()).slice(0, 180); } catch {}
        throw new Error(`CATALOG_READ_${response.status}${detail ? `:${detail}` : ''}`);
      }
      const payload = await response.json();
      let resolved: SoridrawCatalogSnapshot | null = null;
      if (isValidSnapshot(kind, payload)) resolved = payload;
      else if (allowDeltaSync && localSnapshot && isCatalogSyncResponse(kind, payload)) {
        resolved = applyCatalogSyncResponse(kind, localSnapshot, payload);
        if (!resolved) {
          allowDeltaSync = false;
          throw new Error('CATALOG_SYNC_INVALID');
        }
      } else {
        throw new Error('CATALOG_PAYLOAD_INVALID');
      }
      // Only what this response itself carries: a delta leaves other rows to the local copy.
      if (kind === 'musicNote') {
        noteServerMusicNoteCovers(uid, isValidSnapshot(kind, payload)
          ? payload.items
          : (payload as CatalogSyncResponse).deltas.flatMap((entry) => entry.upserts));
      }
      markCatalogRuntimeDiagnostic(kind, { stage: 'SNAPSHOT', attempt: attempt + 1, httpStatus: response.status, remoteItemCount: Number(resolved.itemCount || 0), revision: Number(resolved.revision || 0), errorCode: '' });
      if (kind === 'musicNote') await releaseRevivedMusicNoteRemovals(uid, resolved.items);
      if (auth.currentUser?.uid !== uid) return null;
      const key = catalogKey(kind, uid);
      const current = catalogMemory.get(key) ?? localSnapshot;
      // #1604: verification only asks whether this device is behind the Catalog. A
      // profile token ahead of the Catalog must not discard the server's newer rows.
      const requiredRevision = verifyOnly ? 0 : Math.max(minimumRevision, readKnownRemoteCatalogRevision(kind, uid));
      // A profile signal or local settlement may have advanced while the GET was in flight.
      if (resolved.revision < Math.max(requiredRevision, current?.revision ?? 0)) {
        // Verification proved the local Catalog is not behind R2: keep it as is.
        if (verifyOnly && current && resolved.revision <= current.revision && requiredRevision <= current.revision) {
          markMusicNoteCatalogSessionVerified(key, current.revision);
          markCatalogRuntimeDiagnostic(kind, { stage: 'ACCEPTED', attempt: attempt + 1, httpStatus: response.status, remoteItemCount: Number(current.itemCount || 0), revision: Number(current.revision || 0), errorCode: 'REMOTE_OLDER_THAN_LOCAL' });
          return current;
        }
        markCatalogRuntimeDiagnostic(kind, { stage: "ERROR", errorCode: "REMOTE_OLDER_THAN_CURRENT" });
        return null;
      }
      // A manual check returns a view to merge without replacing the durable Catalog.
      if (manualRead) return applyMusicNoteMediaOverlaysToSnapshot(uid, resolved);
      const visibleResolved = kind === 'musicNote'
        ? applyMusicNoteMediaOverlaysToSnapshot(uid, resolved)
        : resolved;
      await writeCatalogSnapshotToLocalCache(kind, uid, visibleResolved);
      if (auth.currentUser?.uid !== uid) return null;
      const latest = catalogMemory.get(key) ?? visibleResolved;
      const behindProfile = latest.revision < readKnownRemoteCatalogRevision(kind, uid);
      if (behindProfile && !verifyOnly) return null;
      // Still behind the token: stay unverified, so the next read verifies again
      // instead of demanding that revision (which would rebuild the Catalog).
      if (!behindProfile) catalogRemoteValidatedSessionKeys.add(key);
      if (kind === 'musicNote') markMusicNoteCatalogSessionVerified(key, latest.revision);
      markCatalogRuntimeDiagnostic(kind, { stage: 'ACCEPTED', attempt: attempt + 1, httpStatus: response.status, remoteItemCount: Number(latest.itemCount || 0), revision: Number(latest.revision || 0), errorCode: '' });
      return latest;
    } catch (error) {
      lastError = error;
      const errorCode = String((error as any)?.message || error || 'CATALOG_UNKNOWN_ERROR');
      markCatalogRuntimeDiagnostic(kind, { stage: 'ERROR', attempt: attempt + 1, errorCode });
      if (errorCode.includes('CATALOG_NOT_MATERIALIZED')) break;
    }
  }
  console.warn(`[userDataEngine] ${kind} catalog snapshot read unavailable after retry.`, lastError);
  return null;
};

// Only the Music Note Sync button uses this GET-only path.
const manualMusicNoteReads = new Map<string, Promise<SoridrawCatalogSnapshot | null>>();
export const readMusicNoteCatalogForManualSync = async (uid: string) => {
  if (!uid || auth.currentUser?.uid !== uid || !isPreviewCatalogEnabled()) return null;
  const existing = manualMusicNoteReads.get(uid);
  if (existing) return existing;
  const request = (async () => {
    const local = await readCatalogSnapshotFromLocalCache("musicNote", uid);
    const minimumRevision = readKnownRemoteCatalogRevision("musicNote", uid);
    return readRemoteCatalogSnapshot("musicNote", uid, minimumRevision, local, true);
  })().finally(() => manualMusicNoteReads.delete(uid));
  manualMusicNoteReads.set(uid, request);
  return request;
};

export const readCatalogSnapshotCacheFirst = async (
  kind: SoridrawCatalogKind,
  uid: string,
): Promise<SoridrawCatalogSnapshot | null> => {
  if (!uid) return null;
  const key = catalogKey(kind, uid);
  const existingRead = catalogReadInFlight.get(key);
  if (existingRead) return existingRead;
  const promise = (async () => {
    const local = await readCatalogSnapshotFromLocalCache(kind, uid);
    const knownRemoteRevision = readKnownRemoteCatalogRevision(kind, uid);
    const sessionValidated = catalogRemoteValidatedSessionKeys.has(key)
      || (kind === 'musicNote' && !!local && isMusicNoteCatalogSessionVerified(key, local.revision, knownRemoteRevision));

    // 1054: a V5 Catalog is server-authored and may survive app restarts without
    // a redundant Worker GET when the already-paid users profile invalidation token
    // proves it is current. Unknown profile state remains fail-safe and validates remotely.
    if (local && (kind !== 'musicNote' || sessionValidated) && canUseWarmCatalogWithoutRemote({
      localRevision: local.revision,
      profileRevision: knownRemoteRevision,
      sessionValidated,
    })) {
      catalogLastReadSources.set(key, 'cache');
      return local;
    }

    // The profile revision is only an invalidation hint. A healthy warm Catalog
    // above already returned with zero Worker/Firestore work. A cold/missing/stale
    // device passes this revision fence; only an explicit shared-Catalog 409 may
    // trigger one bounded canonical bootstrap for this user/kind.
    // Verification needs a local Catalog to verify. A device with no local copy
    // keeps the existing first-load path so its Music Note is not left empty.
    const verifyOnly = kind === 'musicNote' && !sessionValidated && !!local;
    // The old profile hint must not turn this validation into a 409 failure.
    const remote = await readRemoteCatalogSnapshot(kind, uid, verifyOnly ? 0 : knownRemoteRevision, local, false, verifyOnly);
    if (remote) {
      catalogLastReadSources.set(key, 'remote');
      return remote;
    }

    // A server-unvalidated local snapshot must not masquerade as complete Catalog.
    // The caller can keep its legacy localStorage list as provisional paint/error fallback.
    const latestLocal = catalogMemory.get(key) ?? local;
    const latestKnownRevision = readKnownRemoteCatalogRevision(kind, uid);
    if (!catalogRemoteValidatedSessionKeys.has(key) || auth.currentUser?.uid !== uid
        || (latestLocal && latestKnownRevision > latestLocal.revision)) {
      catalogLastReadSources.set(key, 'none');
      return null;
    }
    catalogLastReadSources.set(key, latestLocal ? 'cache' : 'none');
    return latestLocal;
  })().finally(() => catalogReadInFlight.delete(key));
  catalogReadInFlight.set(key, promise);
  return promise;
};

const stableItemHash = (item: any): string => JSON.stringify(item);

// Each group is every field one folder save writes; they only move together.
const MUSIC_NOTE_FOLDER_STAMP_GROUPS = [
  ['noteFolderUpdatedAt', 'noteFolderId', 'noteFolderIds', 'musicNoteFolderIds', 'noteFolderTitle'],
  ['sharedNoteFolderUpdatedAt', 'sharedNoteFolderId', 'sharedNoteFolderTitle'],
] as const;

const committedFolderStamps = (entries: string[] | undefined, id: string): string[] => (
  MUSIC_NOTE_FOLDER_STAMP_GROUPS.map(([stamp]) => stamp).filter((stamp) => entries?.includes(`${stamp}:${id}`))
);

// A list row is only as new as the device that holds it. It must not roll back a
// Catalog row another write already moved forward. `trustContent` is for rows a
// Firestore write just committed: device clocks must not veto those. A folder the
// commit wrote (on either side) wins regardless of its stamp.
const resolveMusicNoteCatalogRow = (
  prior: any,
  item: any,
  trustContent: boolean,
  itemFolders: string[] = [],
  priorFolders: string[] = [],
  inflatedTitleRevisions: string[] = [],
): any => {
  if (!prior) return item;
  const older = !trustContent && Number(item.updatedAtMs || 0) > 0
    && Number(prior.updatedAtMs || 0) > Number(item.updatedAtMs || 0);
  // Only the exact revision the server disproved loses its precedence.
  const priorInflated = trustContent && inflatedTitleRevisions.includes(`${prior.titleRevision}:${item.id}`);
  const base = priorInflated ? item : keepHigherMusicNoteTitleEvidence(prior, older ? prior : item);
  // Folder moves keep updatedAtMs, so each folder follows its own stamp.
  let next = base;
  // The title revision is clock-free: a higher one wins even on an "older" row
  // (a folder publish stamps its row later than the canonical document).
  if (older && Number(item.titleRevision || 0) > Number(prior.titleRevision || 0)
    && !inflatedTitleRevisions.includes(`${item.titleRevision}:${item.id}`)) {
    next = { ...next };
    for (const key of [MUSIC_NOTE_TITLE_REVISION_FIELD, ...MUSIC_NOTE_TITLE_REVISION_KEYS]) {
      if (key in item) next[key] = item[key];
      else delete next[key];
    }
  }
  for (const [stamp, ...fields] of MUSIC_NOTE_FOLDER_STAMP_GROUPS) {
    const priorStamp = Number(prior[stamp] || 0);
    const itemStamp = Number(item[stamp] || 0);
    const source = itemFolders.includes(stamp) ? item
      : priorFolders.includes(stamp) || priorStamp > itemStamp ? prior
        : older && itemStamp > priorStamp ? item : null;
    if (!source || source === base) continue;
    next = { ...next };
    for (const key of [stamp, ...fields]) {
      if (key in source) next[key] = source[key];
      else delete next[key];
    }
  }
  return next;
};

// A server read proves the title, not the rest of any copy of the row.
const applyCanonicalTitle = (current: any, repaired: any): any => {
  if (Number(current.titleRevision || 0) > Number(repaired.titleRevision || 0)) return current;
  const next = { ...current };
  for (const key of [MUSIC_NOTE_TITLE_REVISION_FIELD, ...MUSIC_NOTE_TITLE_REVISION_KEYS]) {
    if (key === 'displayGenre') continue;
    if (key in repaired) next[key] = repaired[key];
    else delete next[key];
  }
  next.updatedAtMs = Math.max(Number(current.updatedAtMs || 0), Number(repaired.updatedAtMs || 0));
  return next;
};

// Only the media fields move; the rest of the Catalog row is left to its own writers.
const applyCommittedMedia = (current: any, media: any): any => {
  if (getMusicNoteMediaVersion(current) > getMusicNoteMediaVersion(media)) return current;
  const next = { ...current };
  for (const key of MUSIC_NOTE_MEDIA_OVERLAY_KEYS) {
    if (key in media) next[key] = media[key];
  }
  next.updatedAtMs = Math.max(Number(current.updatedAtMs || 0), Number(media.updatedAtMs || 0));
  return next;
};

const buildCatalogDelta = (
  kind: SoridrawCatalogKind,
  previous: SoridrawCatalogSnapshot,
  sourceItems: any[],
  revision: number,
  explicitDeletedIds: string[] = [],
  confirmedChangedIds: string[] = [],
  confirmedFolders: string[] = [],
  confirmedInflated: string[] = [],
  repairs: CatalogTitleRepair[] = [],
  committedRowIds: string[] = [],
): { delta: CatalogDelta; nextSnapshot: SoridrawCatalogSnapshot } | null => {
  const projectedItems = normalizeCatalogItems(kind, sourceItems);
  if (projectedItems.length > CATALOG_MAX_ITEMS) return null;
  const confirmed = kind === 'musicNote' ? new Set(confirmedChangedIds) : new Set<string>();
  const previousById = new Map(previous.items.map((item) => [String(item.id), item]));
  const nextById = new Map(previous.items.map((item) => [String(item.id), item]));
  const upserts: any[] = [];
  const repairedIds = new Set(repairs.filter((repair) => !repair.media).map((repair) => String(repair.row.id)));
  const committed = new Set(committedRowIds);

  // A UI/cache list is never deletion authority. It may be partial. Only explicit
  // mutation tombstones may remove rows from the full server-proven catalog.
  for (const projected of projectedItems) {
    const id = String(projected.id);
    const prior = previousById.get(id);
    // While a title repair waits, only a written row may replace this Catalog row:
    // a plain list copy would undo other devices' changes or restore a removal.
    if (repairedIds.has(id) && !confirmed.has(id) && !committed.has(id)) continue;
    const item = kind === 'musicNote' ? resolveMusicNoteCatalogRow(prior, projected, confirmed.has(id), committedFolderStamps(confirmedFolders, id), [], confirmedInflated) : projected;
    // A successful exact-item canonical mutation must not vanish because
    // local IndexedDB already had the same row while shared R2 missed it.
    if (!prior || stableItemHash(prior) !== stableItemHash(item) || confirmed.has(id)) {
      upserts.push(item);
      nextById.set(id, item);
    }
  }

  for (const { insert, row, media } of repairs) {
    const id = String(row.id);
    const current = nextById.get(id);
    // A listed row that is gone was removed by another device.
    if (!current && !insert) continue;
    const item = current ? (media ? applyCommittedMedia(current, row) : applyCanonicalTitle(current, row)) : row;
    // This device's cached row may already show the media the shared Catalog never received.
    if (current && (media ? item === current : stableItemHash(current) === stableItemHash(item))) continue;
    const staged = upserts.findIndex((upsert) => String(upsert.id) === id);
    if (staged >= 0) upserts[staged] = item;
    else upserts.push(item);
    nextById.set(id, item);
  }

  const deletedIds = Array.from(new Set(
    (Array.isArray(explicitDeletedIds) ? explicitDeletedIds : [])
      .map((id) => String(id || '').trim())
      .filter((id) => id && previousById.has(id))
  ));
  deletedIds.forEach((id) => nextById.delete(id));

  if (upserts.length + deletedIds.length > CATALOG_DELTA_MAX_CHANGES) return null;
  const items = normalizeCatalogItems(kind, Array.from(nextById.values()));
  const nextRevision = Math.max(Date.now(), Math.floor(revision || 0), previous.revision + 1);
  const nextSnapshot: SoridrawCatalogSnapshot = {
    schemaVersion: CATALOG_SCHEMA_VERSION,
    authority: 'server',
    kind,
    revision: nextRevision,
    items,
    itemCount: items.length,
    complete: true,
    generatedAtMs: Date.now(),
  };
  if (!isValidSnapshot(kind, nextSnapshot)) return null;
  return {
    delta: {
      schemaVersion: CATALOG_SCHEMA_VERSION,
      kind,
      mutationId: makeCatalogMutationId(),
      baseRevision: previous.revision,
      baseItemCount: previous.itemCount,
      revision: nextRevision,
      nextItemCount: nextSnapshot.itemCount,
      upserts,
      deletedIds,
    },
    nextSnapshot,
  };
};

const publishRemoteCatalogDelta = async (
  uid: string,
  delta: CatalogDelta,
): Promise<{ revision: number; itemCount: number; conflict?: boolean } | null> => {
  if (!isPreviewCatalogEnabled()) return null;
  const user = auth.currentUser;
  if (!user || user.uid !== uid) return null;
  try {
    const headers = await authenticatedHeaders();
    if (!headers) return null;
    const response = await fetch(`${resolveCatalogEndpoint()}/v1/catalog/${delta.kind}/delta`, {
      method: 'POST',
      headers,
      body: JSON.stringify(delta),
      cache: 'no-store',
    });
    if (response.status === 409) {
      const conflictPayload = await response.json().catch(() => ({}));
      return {
        revision: Math.floor(Number(conflictPayload?.revision || 0)),
        itemCount: Math.max(0, Math.floor(Number(conflictPayload?.itemCount || 0))),
        conflict: true,
      };
    }
    if (!response.ok) throw new Error(`CATALOG_DELTA_${response.status}`);
    const payload = await response.json();
    const revision = Math.floor(Number(payload?.revision || 0));
    const itemCount = Math.floor(Number(payload?.itemCount));
    if (!Number.isFinite(revision) || revision <= 0 || !Number.isFinite(itemCount) || itemCount < 0) {
      throw new Error('CATALOG_DELTA_ACK_INVALID');
    }
    return { revision, itemCount };
  } catch (error) {
    console.warn(`[userDataEngine] ${delta.kind} catalog delta publish failed.`, error);
    return null;
  }
};

const flushCatalogPendingPublishOnce521 = async (key: string): Promise<void> => {
  const pending = catalogPendingPublishes.get(key);
  if (!pending) return;
  const { kind, uid, sourceItems, options } = pending;
  const currentDirtyRevision = readAdaptiveListIndexDirtyRevision(kind);
  // The Firestore dirty counter is memory-only; after reload the persisted
  // committed intent's revision remains the valid delta revision.
  const pendingRevision = Math.max(currentDirtyRevision, pending.dirtyRevision);
  if (pendingRevision <= 0) return;

  let previous = await readCatalogSnapshotFromLocalCache(kind, uid);

  // Missing local state is repaired only from the already-materialized R2 Catalog.
  // Never convert a missing/stale local cache into a Firestore collection rebuild.
  if (!previous) {
    const refreshed = await readRemoteCatalogSnapshot(kind, uid, readKnownRemoteCatalogRevision(kind, uid), null);
    if (!refreshed) {
      console.warn(`[userDataEngine] ${kind} catalog publish deferred: server catalog not materialized.`);
      return;
    }
    previous = refreshed;
  }

  const explicitDeletedIds = Array.from(new Set(
    (Array.isArray(options.deletedIds) ? options.deletedIds : [])
      .map((id) => String(id || '').trim())
      .filter(Boolean)
  ));

  // Partial UI lists are safe delta sources because absence is never interpreted as a
  // deletion. Only explicit tombstones remove items from the canonical Catalog.
  const built = buildCatalogDelta(
    kind,
    previous,
    sourceItems,
    pendingRevision,
    explicitDeletedIds,
    pending.confirmedChangedIds || [],
    pending.confirmedFolders || [],
    pending.confirmedInflated || [],
    pending.repairs || [],
    pending.committedRowIds || [],
  );
  if (!built) {
    console.warn(`[userDataEngine] ${kind} catalog delta deferred: change set is not safely representable.`);
    return;
  }

  if (built.delta.upserts.length === 0 && built.delta.deletedIds.length === 0) {
    clearCatalogPending521(key, pending, pendingRevision);
    return;
  }

  const published = await publishRemoteCatalogDelta(uid, built.delta);
  if (!published) throw new Error(`catalog ${kind} delta publish failed`);
  if (published.conflict) {
    await readRemoteCatalogSnapshot(kind, uid, readKnownRemoteCatalogRevision(kind, uid), previous);
    return;
  }
  if (published.itemCount !== built.nextSnapshot.itemCount) {
    await readRemoteCatalogSnapshot(kind, uid, readKnownRemoteCatalogRevision(kind, uid), previous);
    return;
  }

  if (kind === 'musicNote') noteServerMusicNoteCovers(uid, built.delta.upserts);

  const confirmedSnapshot: SoridrawCatalogSnapshot = {
    ...built.nextSnapshot,
    revision: published.revision,
  };
  await writeCatalogSnapshotToLocalCache(kind, uid, confirmedSnapshot);
  clearCatalogPending521(key, pending, currentDirtyRevision);
};

// An older HTTP ACK may never erase a newer staged mutation or clear its dirty marker.
const clearCatalogPending521 = (key: string, pending: CatalogPendingPublish519, dirtyRevision: number): void => {
  if (catalogPendingPublishes.get(key) !== pending) return;
  clearAdaptiveListIndexDirtyRevision(pending.kind, dirtyRevision);
  catalogPendingPublishes.delete(key);
  if (typeof localStorage !== 'undefined') {
    try { localStorage.removeItem(pendingStorageKey519(pending.kind, pending.uid)); } catch {}
  }
};

const flushCatalogPendingPublish = (key: string): Promise<void> => {
  const active = catalogPublishInFlight521.get(key);
  if (active) return active;
  const job = flushCatalogPendingPublishOnce521(key).finally(() => {
    catalogPublishInFlight521.delete(key);
  });
  catalogPublishInFlight521.set(key, job);
  return job;
};

// PREVIEW app521 retry path: committed Music Note rows publish ~1.2s after the
// Firestore commit, retry twice (3s, 12s) and never send competing CAS deltas.
// A still-failing intent stays queued for the existing page-exit flush.
const scheduleCommittedMusicNoteCatalogFlush521 = (key: string, delayMs = MUSIC_NOTE_CATALOG_AFTER_COMMIT_MS_521): void => {
  const existing = catalogPublishTimers.get(key);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(() => {
    catalogPublishTimers.delete(key);
    const active = catalogPublishInFlight521.get(key);
    if (active) {
      void active.then(
        () => { if (catalogPendingPublishes.has(key)) scheduleCommittedMusicNoteCatalogFlush521(key); },
        () => { if (catalogPendingPublishes.has(key)) scheduleCommittedMusicNoteCatalogFlush521(key); },
      );
      return;
    }
    if (!catalogPendingPublishes.has(key)) return;
    const before = catalogPendingPublishes.get(key);
    void flushCatalogPendingPublish(key).catch((error) => {
      console.warn('[userDataEngine] committed Music Note Catalog auto publish deferred.', error);
    }).finally(() => {
      const stillPending = catalogPendingPublishes.get(key);
      if (!stillPending) {
        catalogPublishRetryCount521.delete(key);
        return;
      }
      if (stillPending !== before) {
        catalogPublishRetryCount521.delete(key);
        scheduleCommittedMusicNoteCatalogFlush521(key);
        return;
      }
      const attempt = catalogPublishRetryCount521.get(key) || 0;
      if (attempt < MUSIC_NOTE_CATALOG_RETRY_DELAYS_521.length) {
        catalogPublishRetryCount521.set(key, attempt + 1);
        scheduleCommittedMusicNoteCatalogFlush521(key, MUSIC_NOTE_CATALOG_RETRY_DELAYS_521[attempt]);
      }
    });
  }, delayMs);
  catalogPublishTimers.set(key, timer);
};

export const scheduleCatalogSnapshotPublishIfDirty = (
  kind: SoridrawCatalogKind,
  uid: string,
  sourceItems: any[],
  options: CatalogPublishOptions = {},
): void => {
  if (!uid || !Array.isArray(sourceItems) || !isPreviewCatalogEnabled()) return;
  const dirtyRevision = readAdaptiveListIndexDirtyRevision(kind) || (options.repairs?.length ? 1 : 0);
  if (dirtyRevision <= 0) return;
  const key = catalogKey(kind, uid);
  const previous = restoreCatalogPending519(kind, uid);
  // Consecutive writes may each report only their own rows. Merge pending rows
  // instead of letting a later list overwrite an unpublished committed change.
  const byId = new Map<string, any>(
    normalizeCatalogItems(kind, previous?.sourceItems || []).map((item) => [String(item.id), item]),
  );
  const deleted = new Set<string>(previous?.options.deletedIds || []);
  const confirmed = new Set<string>(previous?.confirmedChangedIds || []);
  const normalizedIncoming = normalizeCatalogItems(kind, sourceItems);
  const incomingIds = new Set(normalizedIncoming.map((item) => String(item.id)));
  let stagedConfirmed = false;
  if (kind === 'musicNote' && !(options.deletedIds || []).length) {
    for (const id of options.confirmedChangedIds || []) {
      if (incomingIds.has(id)) { confirmed.add(id); stagedConfirmed = true; }
    }
  }
  const incomingConfirmed = new Set(options.confirmedChangedIds || []);
  const folders = new Set<string>(previous?.confirmedFolders || []);
  const inflated = new Set<string>(previous?.confirmedInflated || []);
  if (options.confirmedInflatedTitleRevision !== undefined) {
    for (const id of incomingConfirmed) inflated.add(`${options.confirmedInflatedTitleRevision}:${id}`);
  }
  for (const item of normalizedIncoming) {
    const id = String(item.id);
    // A later list write must not replace a newer row still waiting to publish.
    const written = incomingConfirmed.has(id) ? options.confirmedFolderStamps || [] : [];
    byId.set(id, kind === 'musicNote'
      ? resolveMusicNoteCatalogRow(byId.get(id), item, incomingConfirmed.has(id), written,
        committedFolderStamps([...folders], id).filter((stamp) => !written.includes(stamp)), [...inflated])
      : item);
    for (const stamp of written) folders.add(`${stamp}:${id}`);
    deleted.delete(id);
  }
  const repairs = new Map((previous?.repairs || []).map((repair) => [catalogRepairKey(repair), repair]));
  // A write of the same row that is newer than the server read replaces the repair.
  for (const item of normalizedIncoming) {
    const id = String(item.id);
    if (!incomingConfirmed.has(id)) continue;
    for (const key of [`title:${id}`, `media:${id}`]) {
      const repair = repairs.get(key);
      if (repair && Number(item.updatedAtMs || 0) > Number(repair.row.updatedAtMs || 0)) repairs.delete(key);
    }
  }
  for (const { insert, row, media } of options.repairs || []) {
    for (const item of normalizeCatalogItems(kind, [row])) {
      const repair = { insert, row: item, ...(media ? { media } : {}) };
      repairs.set(catalogRepairKey(repair), repair);
      stagedConfirmed = true;
    }
  }
  const committedRows = new Set([...(previous?.committedRowIds || []), ...(options.committedRowIds || [])]);
  for (const id of options.deletedIds || []) {
    const safeId = String(id || '').trim();
    if (!safeId) continue;
    deleted.add(safeId);
    byId.delete(safeId);
    confirmed.delete(safeId);
    repairs.delete(`title:${safeId}`);
    repairs.delete(`media:${safeId}`);
  }
  const pending: CatalogPendingPublish519 = {
    kind,
    uid,
    sourceItems: Array.from(byId.values()),
    options: { ...(previous?.options || {}), ...options, deletedIds: Array.from(deleted) },
    dirtyRevision: Math.max(dirtyRevision, previous?.dirtyRevision || 0),
    confirmedChangedIds: [...confirmed].filter((id) => byId.has(id)),
    confirmedFolders: [...folders].filter((entry) => byId.has(entry.slice(entry.indexOf(':') + 1))),
    confirmedInflated: [...inflated].filter((entry) => byId.has(entry.slice(entry.indexOf(':') + 1))),
    repairs: [...repairs.values()],
    committedRowIds: [...committedRows].filter((id) => byId.has(id)),
  };
  catalogPendingPublishes.set(key, pending);
  if (!persistCatalogPending519(pending)) {
    console.warn('[userDataEngine] Catalog pending intent could not be persisted; in-memory retry remains active.');
  }
  // Only an exact committed Music Note mutation starts automatic delivery.
  // Other callers keep the existing page-exit cadence (no extra Worker calls).
  if (stagedConfirmed) {
    catalogPublishRetryCount521.delete(key);
    scheduleCommittedMusicNoteCatalogFlush521(key);
  }
};

// #1604: publish exact rows a server read proved; same queue as a committed save.
export const publishCanonicalMusicNoteCatalogRows = (uid: string, rows: any[], listedIds: string[] = [], mediaRows: any[] = []): void => {
  scheduleCatalogSnapshotPublishIfDirty('musicNote', uid, [], {
    repairs: [
      ...rows.map((row) => ({ insert: !listedIds.includes(String(row?.firestoreId || row?.id || '').trim()), row })),
      ...mediaRows.map((row) => ({ insert: false, row, media: true })),
    ],
  });
};

// #1604: a removal outranks an upsert of the same row that was not sent yet.
export const cancelPendingMusicNoteCatalogUpserts = (uid: string, ids: string[]): void => {
  const pending = restoreCatalogPending519('musicNote', uid);
  const removed = new Set(ids);
  if (!pending || !(pending.sourceItems.some((item) => removed.has(String(item.id)))
    || pending.repairs?.some((repair) => removed.has(String(repair.row.id))))) return;
  pending.repairs = pending.repairs?.filter((repair) => !removed.has(String(repair.row.id)));
  pending.sourceItems = pending.sourceItems.filter((item) => !removed.has(String(item.id)));
  pending.confirmedChangedIds = pending.confirmedChangedIds?.filter((id) => !removed.has(id));
  if (!persistCatalogPending519(pending) && typeof localStorage !== 'undefined') {
    try { localStorage.removeItem(pendingStorageKey519('musicNote', uid)); } catch {}
  }
};

export const getPendingCatalogPublishCount = (uid: string): number => {
  if (!uid) return 0;
  restoreCatalogPending519('musicNote', uid);
  restoreCatalogPending519('library', uid);
  return [...catalogPendingPublishes.values()]
    .filter((pending) => pending.uid === uid && pending.dirtyRevision > 0)
    .length;
};

export const flushPendingCatalogPublishes = async (uid: string): Promise<void> => {
  if (!uid) return;
  restoreCatalogPending519('musicNote', uid);
  restoreCatalogPending519('library', uid);
  const keys = [...catalogPendingPublishes.entries()]
    .filter(([, pending]) => pending.uid === uid)
    .map(([key]) => key);
  for (const key of keys) await flushCatalogPendingPublish(key);
};

export const getCatalogRenderBatchSize = (kind: SoridrawCatalogKind): number => (
  SORIDRAW_USER_DATA_STRATEGIES[kind].renderBatchSize
);

// app426: reached only after a real remote canonical Music Note mutation.
// Bypasses the warm-cache short-circuit so a device that missed retained RTDB
// item signals can catch up from R2. Full snapshot only, never a bootstrap,
// Firestore scan or publish; a missing shared Catalog is simply deferred.
const catalogKnownMutationRefreshInFlight = new Map<string, Promise<SoridrawCatalogSnapshot | null>>();
export const refreshCatalogSnapshotAfterKnownMutation = async (
  kind: SoridrawCatalogKind,
  uid: string,
): Promise<SoridrawCatalogSnapshot | null> => {
  if (!uid || auth.currentUser?.uid !== uid || !isPreviewCatalogEnabled()) return null;
  const key = catalogKey(kind, uid);
  const existing = catalogKnownMutationRefreshInFlight.get(key);
  if (existing) return existing;
  const promise = (async () => {
    const local = await readCatalogSnapshotFromLocalCache(kind, uid);
    const remote = await readRemoteCatalogSnapshot(kind, uid, 0, local, false, true);
    if (!remote) return null;
    catalogLastReadSources.set(key, 'remote');
    return remote;
  })().finally(() => catalogKnownMutationRefreshInFlight.delete(key));
  catalogKnownMutationRefreshInFlight.set(key, promise);
  return promise;
};
