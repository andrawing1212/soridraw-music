import { rememberLibraryColorReceipts } from '../lib/libraryColorReceipts';
import { readColorPending } from '../lib/colorPendingOutbox';
import { onAuthStateChanged } from 'firebase/auth';
import { onValue, ref, runTransaction, set, type Unsubscribe } from 'firebase/database';
import { auth, realtimeDb } from '../firebase';
import { hasRecentSongsCacheRecoveryFence } from '../lib/recentSongsSyncGate';
import { projectCatalogItemForSync, readCatalogSnapshotFromLocalCache, rememberMusicNoteMediaPreview, scheduleCatalogSnapshotPublishIfDirty } from '../lib/userDataEngine';
import {
  addV1MutationPostSuccessHook,
  type V1MutationBoundaryContext,
} from '../data/v1MutationBoundary';
import { appendBoundedMusicNoteMediaFallback452 } from '../lib/musicNoteCompactMediaSync452';
import { isMusicNoteTitleEvidenceOperation, MUSIC_NOTE_TITLE_REVISION_FIELD } from '../lib/musicNoteTitleRevision';
import { buildStudioHeartPreviewItem } from '../lib/studioHeartPreviewPayload.js';
import { isUnconfirmedStudioHeartPreview, shouldApplyStudioHeartSignalOnAttach } from '../lib/studioHeartConflictRecovery';

export type UserDomainSyncKind = 'musicNote' | 'recentSongs';

export type ExplorePublicationSyncSignal = {
  version: number;
  at: number;
  originDeviceId: string;
  sourceId: string;
  trackId: string;
  status: 'public' | 'private';
  allowNextSongApply: boolean;
  allowFollowerSave: boolean;
  profilePinned: boolean;
  snapshotJson?: string;
};

export const EXPLORE_PUBLICATION_SYNC_EVENT = 'soridraw:explore-publication-sync';

export type UserDomainSyncSignal = {
  version: number;
  at: number;
  originDeviceId: string;
  operation: string;
  affectedCount: number;
  documentIds: string[];
  truncated: boolean;
  itemJson?: string;
  removed?: boolean;
};

const GENERIC_DEVICE_STORAGE_KEY = 'soridraw_user_domain_sync_device_v1';
const MUSIC_NOTE_DEVICE_STORAGE_KEY = 'soridraw_music_note_device_id_v1';
const MUSIC_NOTE_REMOTE_VERSION_BASE = 'soridraw_music_note_remote_sync_version_v1';
const MUSIC_NOTE_LOCAL_VERSION_BASE = 'soridraw_music_note_local_sync_version_v1';
const MUSIC_NOTE_PENDING_SIGNAL_BASE = 'soridraw_music_note_pending_signal_v2';
const RECENT_LOCAL_VERSION_BASE = 'soridraw_recent_songs_local_sync_version_v2';
// Separate RTDB delivery timestamps from the authoritative Firestore document
// version. Persist both signal and acknowledgement across Studio navigation.
const RECENT_PENDING_SIGNAL_BASE = 'soridraw_recent_songs_pending_signal_v3';
const RECENT_ACKNOWLEDGED_SIGNAL_BASE = 'soridraw_recent_songs_acknowledged_signal_v3';
// A retained live draft can mask earlier canonical row changes on a closed device.
// This is a one-time *gap verification* token, never a Firestore document version.
const RECENT_RETAINED_DRAFT_GAP_BASE_460 = 'soridraw_recent_retained_draft_gap_460';
const RECENT_RETAINED_DRAFT_VERIFIED_BASE_460 = 'soridraw_recent_retained_draft_verified_460';
export const MUSIC_NOTE_SYNC_EVENT = 'soridraw:music-note-sync-version';
// This is a UI-only receipt for the existing UID-owned RTDB listener's first
// server snapshot. No additional RTDB subscription/read/write is created.
// A cached Catalog is not a fresh cross-device membership proof until that
// initial snapshot has been processed.
export const MUSIC_NOTE_INITIAL_LIVE_READY_EVENT = 'soridraw:music-note-initial-live-ready';
let initialMusicNoteLiveReadyUid = '';
let initialMusicNoteLiveUnavailableUid = '';
export const isMusicNoteInitialLiveReady = (uid: string): boolean =>
  Boolean(uid && initialMusicNoteLiveReadyUid === uid);
export const isMusicNoteInitialLiveUnavailable = (uid: string): boolean =>
  Boolean(uid && initialMusicNoteLiveUnavailableUid === uid);
export const COLOR_SELECTION_SYNC_EVENT = 'soridraw:color-selection-live-v1';
export const MUSIC_NOTE_COLOR_PREVIEW_GAP_OPERATION = 'color-preview-gap';

// Only exact user-clicked color fields travel in the already-authorized
// UID-owned Music Note RTDB signal. This is visual preview, never a
// canonical Firestore write or Catalog revision.
export type ColorSelectionPreview = {
  scope: 'musicNote' | 'workspace' | 'playlist';
  key: string;
  color: 'gray' | 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple';
};
const COLOR_SELECTION_VALUES = new Set(['gray','red','orange','yellow','green','blue','purple']);
const validColorPreview = (v: any): v is ColorSelectionPreview =>
  !!v && typeof v === 'object'
  && ['musicNote','workspace','playlist'].includes(v.scope)
  && typeof v.key === 'string' && v.key.length > 0 && v.key.length <= 350
  && COLOR_SELECTION_VALUES.has(v.color);

// One RTDB update per explicit click batch, no polling or Firestore read.
// A closed browser may not finish network IO; canonical recovery uses the
// independently durable per-UID color pending outbox.
export const publishColorSelectionPreview = async (
  uid: string, changes: ColorSelectionPreview[],
): Promise<void> => {
  const safeUid = String(uid || '').trim();
  if (!safeUid || auth.currentUser?.uid !== safeUid || !Array.isArray(changes) || changes.length === 0) return;
  const valid = changes.filter(validColorPreview);
  if (!valid.length) return;
  const location = ref(realtimeDb, 'userSync/' + safeUid + '/musicNote');
  for (let offset = 0; offset < valid.length; offset += 30) {
    if (auth.currentUser?.uid !== safeUid) return;
    const batch = valid.slice(offset, offset + 30);
    const payload = { __colorSelectionPreviewV1: true, changes: batch };
    if (JSON.stringify({ ...payload, musicNoteSignal: null }).length > MAX_SYNC_ITEM_JSON_CHARS) continue;
    await runTransaction(location, current => {
      const now = Date.now();
      const version = Math.max(now, Math.floor(Number(current?.version || 0)) + 1);
      const previous = normalizeSignal(current);
      const retained = previous?.operation === 'color-preview' ? readCoveredMusicNoteSignal(previous) : null;
      const covered = previous?.operation === 'color-preview'
        ? retained === undefined ? toMusicNoteColorGap(previous) : retained
        : previous;
      let itemJson = JSON.stringify({ ...payload, musicNoteSignal: covered });
      if (covered && itemJson.length > MAX_SYNC_ITEM_JSON_CHARS) {
        // Keep the actual predecessor version when its full payload cannot fit.
        itemJson = JSON.stringify({ ...payload, musicNoteSignal: toMusicNoteColorGap(covered) });
      }
      if (itemJson.length > MAX_SYNC_ITEM_JSON_CHARS) return undefined;
      return {
        version, at: now, originDeviceId: getDeviceId('musicNote'),
        operation: 'color-preview', affectedCount: batch.length, documentIds: [],
        truncated: false, itemJson,
      };
    }, { applyLocally: true });
  }
};
const RECENT_SONGS_SYNC_EVENT = 'soridraw:recent-songs-sync-version-v2';
const MAX_DOCUMENT_IDS = 10;
const MAX_SYNC_ITEM_JSON_CHARS = 24000;
const EXPLORE_PUBLICATION_MAX_SNAPSHOT_JSON_CHARS = 24000;
const latestExplorePublicationSignalByUid = new Map<string, ExplorePublicationSyncSignal>();
// app357 — PREVIEW/TEST/PRODUCTION are separate browser origins. Persist only the
// latest tiny RTDB publication signal locally so an older origin-specific public
// profile cache can prove whether it has seen the newest publication change.
const EXPLORE_PUBLICATION_LAST_SIGNAL_STORAGE_BASE_357 = 'soridraw:explore:publication-last-signal:357';
const explorePublicationLastSignalStorageKey357 = (uid: string) =>
  `${EXPLORE_PUBLICATION_LAST_SIGNAL_STORAGE_BASE_357}:${encodeURIComponent(String(uid || '').trim())}`;


const getStoredDeviceId = (storageKey: string, prefix: string): string => {
  if (typeof window === 'undefined') return 'server';
  try {
    const existing = String(window.localStorage.getItem(storageKey) || '').trim();
    if (existing) return existing;
    const next = `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(storageKey, next);
    return next;
  } catch {
    return `${prefix}_mem_${Math.random().toString(36).slice(2, 10)}`;
  }
};

const getDeviceId = (kind: UserDomainSyncKind): string => kind === 'musicNote'
  ? getStoredDeviceId(MUSIC_NOTE_DEVICE_STORAGE_KEY, 'mn')
  : getStoredDeviceId(GENERIC_DEVICE_STORAGE_KEY, 'd');

export const getMusicNoteSyncOriginDeviceId = () => getDeviceId('musicNote');

const scopedVersionKey = (base: string, uid: string) => `${base}_${uid}`;

const readLocalNumber = (key: string): number => {
  if (typeof window === 'undefined') return 0;
  try {
    const value = Number(window.localStorage.getItem(key) || 0);
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
};

const writeLocalNumberMax = (key: string, value: number): void => {
  if (typeof window === 'undefined' || !Number.isFinite(value) || value <= 0) return;
  try {
    window.localStorage.setItem(key, String(Math.max(readLocalNumber(key), Math.floor(value))));
  } catch {}
};

const rememberMusicNotePendingSignal = (uid: string, signal: UserDomainSyncSignal): void => {
  if (!uid || typeof window === 'undefined' || !signal?.version) return;
  try {
    const key = scopedVersionKey(MUSIC_NOTE_PENDING_SIGNAL_BASE, uid);
    const currentRaw = window.localStorage.getItem(key);
    const current = currentRaw ? JSON.parse(currentRaw) : null;
    if (Number(current?.version || 0) > signal.version) return;
    window.localStorage.setItem(key, JSON.stringify(signal));
  } catch {}
};

export const readPendingMusicNoteSyncSignal = (uid: string): UserDomainSyncSignal | null => {
  if (!uid || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(scopedVersionKey(MUSIC_NOTE_PENDING_SIGNAL_BASE, uid));
    return raw ? normalizeSignal(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
};

export const readRecentSongsRetainedDraftGap460 = (uid: string): number =>
  readLocalNumber(scopedVersionKey(RECENT_RETAINED_DRAFT_GAP_BASE_460, uid));

export const readRecentSongsVerifiedRetainedDraftGap460 = (uid: string): number =>
  readLocalNumber(scopedVersionKey(RECENT_RETAINED_DRAFT_VERIFIED_BASE_460, uid));

export const rememberRecentSongsRetainedDraftGap460 = (uid: string, signalVersion: number): void => {
  if (!uid) return;
  writeLocalNumberMax(scopedVersionKey(RECENT_RETAINED_DRAFT_GAP_BASE_460, uid), signalVersion);
};

export const verifyRecentSongsRetainedDraftGap460 = (uid: string, verifiedVersion: number): void => {
  if (!uid) return;
  writeLocalNumberMax(scopedVersionKey(RECENT_RETAINED_DRAFT_VERIFIED_BASE_460, uid), verifiedVersion);
};

export const readRecentSongsPendingSignalVersion = (uid: string): number =>
  readLocalNumber(scopedVersionKey(RECENT_PENDING_SIGNAL_BASE, uid));

export const readRecentSongsAcknowledgedSignalVersion = (uid: string): number =>
  readLocalNumber(scopedVersionKey(RECENT_ACKNOWLEDGED_SIGNAL_BASE, uid));

export const rememberRecentSongsPendingSignalVersion = (uid: string, version: number): void => {
  if (!uid) return;
  writeLocalNumberMax(scopedVersionKey(RECENT_PENDING_SIGNAL_BASE, uid), version);
};

export const acknowledgeRecentSongsSignalVersion = (uid: string, version: number): void => {
  if (!uid) return;
  writeLocalNumberMax(scopedVersionKey(RECENT_ACKNOWLEDGED_SIGNAL_BASE, uid), version);
};

const resultDocumentId = (result: unknown): string => {
  if (!result || typeof result !== 'object') return '';
  return String((result as { id?: unknown }).id || '').trim();
};

const projectRemovedMusicNoteIdentityForSync = (
  raw: unknown,
  preferredId = '',
): Record<string, unknown> | null => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const source = raw as Record<string, any>;
  const id = String(preferredId || source.id || source.firestoreId || '').trim();
  if (!id) return null;

  const applied = source.appliedKeywords && typeof source.appliedKeywords === 'object'
    ? source.appliedKeywords as Record<string, any>
    : {};
  const generationBatchId = String(applied.generationBatchId || '').trim();
  const generationIndex = Math.floor(Number(applied.generationIndex || 0));
  const recentLegacySourceId = String(source.recentLegacySourceId || '').trim();
  const soridrawSongId = String(source.soridrawSongId || '').trim();
  const recentSongSyncKey = String(source.recentSongSyncKey || '').trim();
  const hasGenerationIdentity = Boolean(generationBatchId && Number.isFinite(generationIndex) && generationIndex > 0);

  // app285 — removed rows still need enough song identity for the receiving
  // device to keep Recent Songs linked to the same exact Music Note document.
  // This is the same already-existing RTDB signal; no extra mutation/read.
  if (!recentLegacySourceId && !soridrawSongId && !recentSongSyncKey && !hasGenerationIdentity) return null;

  return {
    __musicNoteRemovalIdentity: true,
    id,
    firestoreId: id,
    soridrawSongId: soridrawSongId || null,
    recentSongSyncKey: recentSongSyncKey || null,
    appliedKeywords: hasGenerationIdentity ? {
      generationBatchId,
      generationIndex,
    } : null,
    recentLegacySourceId: recentLegacySourceId || null,
    recentLegacyCreatedAtMs: toSyncTimestamp(source.recentLegacyCreatedAtMs),
    favoriteRemoved: true,
    saved: false,
    favoriteRemovedAt: toSyncTimestamp(source.favoriteRemovedAt || source.unsavedAt || source.updatedAtMs),
    unsavedAt: toSyncTimestamp(source.unsavedAt || source.favoriteRemovedAt || source.updatedAtMs),
  };
};

const toSyncTimestamp = (value: unknown): number => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value && typeof value === 'object' && typeof (value as { toMillis?: unknown }).toMillis === 'function') {
    try {
      const resolved = Number((value as { toMillis: () => number }).toMillis());
      return Number.isFinite(resolved) ? resolved : 0;
    } catch {}
  }
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) ? parsed : 0;
};


const projectMusicNoteItemForSignal = (
  raw: unknown,
  preferredId = '',
): Record<string, unknown> | null => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const source = raw as Record<string, any>;
  const id = String(preferredId || source.id || source.firestoreId || '').trim();
  if (!id) return null;

  if (source.__studioHeartRemotePreview === true) {
    return buildStudioHeartPreviewItem(source, id, projectMusicNoteItemForSignal, MAX_SYNC_ITEM_JSON_CHARS);
  }

  // A committed Trash move travels as a hidden row so receivers can show it
  // in Trash; the Catalog projector itself only accepts active rows.
  const isTrash = source.__musicNoteTrashSync === true && source.hidden === true;
  const trashState = isTrash ? {
    __musicNoteTrashSync: true, hidden: true, favoriteHidden: true,
    trashedAt: toSyncTimestamp(source.trashedAt || source.updatedAtMs),
    deletedAt: toSyncTimestamp(source.trashedAt || source.updatedAtMs),
    isPublic: false,
  } : {};
  const projected = projectCatalogItemForSync('musicNote', {
    ...source,
    ...(isTrash ? { hidden: false, favoriteHidden: false, deletedAt: null, trashedAt: null, favoriteRemoved: false, saved: true } : {}),
    id,
    firestoreId: id,
  });
  if (projected && isTrash) Object.assign(projected, trashState);
  if (!projected) return null;
  // An unconfirmed title preview names the keys the sender really changed, so receivers never paint the
  // sender's unchanged (possibly older) title parts over their own.
  if (Array.isArray(source.__musicNoteTitlePreviewKeys)) {
    projected.__musicNoteTitlePreviewKeys = source.__musicNoteTitlePreviewKeys
      .filter((key: unknown) => key === 'title' || key === 'koreanTitle' || key === 'englishTitle' || key === 'displayGenre');
  }
  // The values the sender edited FROM (only for the changed keys). Receivers use them to tell this sender's own
  // unsaved edit apart from another device's later change by value, with no read of the server.
  const previewBase = source.__musicNoteTitlePreviewBase;
  if (previewBase && typeof previewBase === 'object' && !Array.isArray(previewBase)) {
    const cleanBase: Record<string, string> = {};
    for (const key of ['title', 'koreanTitle', 'englishTitle', 'displayGenre']) {
      if (typeof previewBase[key] === 'string') cleanBase[key] = previewBase[key].slice(0, 300);
    }
    if (Object.keys(cleanBase).length) projected.__musicNoteTitlePreviewBase = cleanBase;
  }

  try {
    if (JSON.stringify(projected).length <= MAX_SYNC_ITEM_JSON_CHARS) return projected;
  } catch {}

  // app289 — Oversized active Music Note summaries used to lose itemJson entirely.
  // Reuse the same RTDB mutation but shrink only appliedKeywords to immutable song
  // identity so SAVE/RESTORE can still update the remote Studio heart.
  const applied = source.appliedKeywords && typeof source.appliedKeywords === 'object'
    ? source.appliedKeywords as Record<string, any>
    : {};
  const generationBatchId = String(applied.generationBatchId || '').trim();
  const generationIndex = Math.floor(Number(applied.generationIndex || 0));
  const hasGenerationIdentity = Boolean(
    generationBatchId && Number.isFinite(generationIndex) && generationIndex > 0
  );
  const compactProjected: Record<string, unknown> = {
    ...projected,
    __musicNoteCompactActiveSync: true,
    appliedKeywords: hasGenerationIdentity ? {
      generationBatchId,
      generationIndex,
    } : null,
  };

  try {
    if (JSON.stringify(compactProjected).length <= MAX_SYNC_ITEM_JSON_CHARS) return compactProjected;
  } catch {}

  // Extreme fallback. The canonical Firestore document is untouched; this only
  // bounds the transient changed-item signal and keeps receiver Firestore reads at 0.
  // APP452: keep exact Suno URL/artwork fields whole within the same budget.
  return appendBoundedMusicNoteMediaFallback452({
    __catalogSummary: true,
    __musicNoteCompactActiveSync: true,
    id,
    firestoreId: id,
    title: String(source.title || ''),
    koreanTitle: String(source.koreanTitle || ''),
    englishTitle: String(source.englishTitle || ''),
    genre: source.genre ?? null,
    soridrawSongId: String(source.soridrawSongId || '').trim() || null,
    recentSongSyncKey: String(source.recentSongSyncKey || '').trim() || null,
    recentLegacySourceId: String(source.recentLegacySourceId || '').trim() || null,
    recentLegacyCreatedAtMs: toSyncTimestamp(source.recentLegacyCreatedAtMs),
    appliedKeywords: hasGenerationIdentity ? {
      generationBatchId,
      generationIndex,
    } : null,
    isLocked: source.isLocked === true,
    isPublic: source.isPublic === true,
    hidden: false,
    favoriteHidden: false,
    favoriteRemoved: false,
    saved: true,
    ...trashState,
    createdAtMs: toSyncTimestamp(source.createdAtMs || source.createdAt),
    updatedAtMs: toSyncTimestamp(source.updatedAtMs || source.updatedAt),
  }, projected);
};

const projectRecentSongForSync = (raw: unknown): Record<string, unknown> | null => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const source = raw as Record<string, any>;
  const applied = source.appliedKeywords && typeof source.appliedKeywords === 'object'
    ? source.appliedKeywords as Record<string, any>
    : {};

  // app290 — live Recent text preview must not carry the large generation payload.
  // Send only immutable identity + user-visible edited fields so PC/mobile can update
  // immediately while the canonical Firestore aggregate waits for the trailing batch.
  if (source.__recentSongEditPreview === true) {
    const preview: Record<string, unknown> = {
      __recentSongSync: true,
      __recentSongPartial: false,
      __recentSongEditPreview: true,
      id: source.id ?? null,
      taskId: source.taskId ?? null,
      sourceId: source.sourceId ?? null,
      soridrawSongId: source.soridrawSongId ?? null,
      recentSongSyncKey: source.recentSongSyncKey ?? null,
      title: source.title ?? '',
      koreanTitle: source.koreanTitle ?? '',
      englishTitle: source.englishTitle ?? '',
      displayGenre: source.displayGenre ?? null,
      genre: source.genre ?? null,
      prompt: source.prompt ?? '',
      lyrics: source.lyrics ?? null,
      ...(source.lyricGenerationHistoryV1 ? { lyricGenerationHistoryV1: source.lyricGenerationHistoryV1 } : {}),
      favoriteFirestoreId: source.favoriteFirestoreId ?? null,
      musicNoteFavoriteId: source.musicNoteFavoriteId ?? null,
      recentFavoriteDetachedAt: source.recentFavoriteDetachedAt ?? null,
      recentFavoriteExplicitlyUnsavedAt: source.recentFavoriteExplicitlyUnsavedAt ?? null,
      recentFavoriteIdentityHealedAt: source.recentFavoriteIdentityHealedAt ?? null,
      createdAtMs: toSyncTimestamp(source.createdAtMs || source.createdAt),
      updatedAtMs: toSyncTimestamp(source.updatedAtMs || source.updatedAt) || Date.now(),
      appliedKeywords: {
        generationBatchId: applied.generationBatchId ?? null,
        generationIndex: applied.generationIndex ?? null,
        lyricsByLanguage: Object.fromEntries(Object.entries(applied.lyricsByLanguage || {}).filter(([key, value]) =>
          (key !== 'ko' && key !== applied.secondaryLanguage) || (value !== source.lyrics?.korean && value !== source.lyrics?.english))),
        secondaryLanguage: applied.secondaryLanguage ?? null,
        lyricLanguages: applied.lyricLanguages ?? null,
        hasAddedLyricsLanguage: applied.hasAddedLyricsLanguage ?? null,
        addedLyricsLanguage: applied.addedLyricsLanguage ?? null,
        addedLyricsLanguageAt: applied.addedLyricsLanguageAt ?? null,
        isNoLyrics: applied.isNoLyrics ?? null,
        titleLanguages: applied.titleLanguages ?? null,
        titlesByLanguage: applied.titlesByLanguage ?? null,
        editedInStudio: applied.editedInStudio ?? null,
        editedInStudioAt: applied.editedInStudioAt ?? null,
      },
    };
    try {
      if (JSON.stringify(preview).length <= MAX_SYNC_ITEM_JSON_CHARS) return preview;
      if (source.lyricGenerationHistoryV1) {
        delete preview.lyricGenerationHistoryV1;
        preview.__recentSongPartial = true;
        preview.__recentSongHistoryIncomplete = true;
        if (JSON.stringify(preview).length <= MAX_SYNC_ITEM_JSON_CHARS) return preview;
      }
    } catch {}
    return {
      __recentSongSync: true,
      __recentSongPartial: true,
      __recentSongEditPreview: true,
      ...(source.lyricGenerationHistoryV1 ? { __recentSongHistoryIncomplete:true } : {}),
      id: source.id ?? null,
      taskId: source.taskId ?? null,
      sourceId: source.sourceId ?? null,
      soridrawSongId: source.soridrawSongId ?? null,
      recentSongSyncKey: source.recentSongSyncKey ?? null,
      title: source.title ?? '',
      koreanTitle: source.koreanTitle ?? '',
      englishTitle: source.englishTitle ?? '',
      displayGenre: source.displayGenre ?? null,
      genre: source.genre ?? null,
      favoriteFirestoreId: source.favoriteFirestoreId ?? null,
      musicNoteFavoriteId: source.musicNoteFavoriteId ?? null,
      appliedKeywords: {
        generationBatchId: applied.generationBatchId ?? null,
        generationIndex: applied.generationIndex ?? null,
        // Preserve ordering even when an oversized edit-preview falls back
        // to this compact payload. A missing revision must never override a
        // newer canonical title or lyric on another device.
        editedInStudioAt: applied.editedInStudioAt ?? null,
      },
      updatedAtMs: toSyncTimestamp(source.updatedAtMs || source.updatedAt) || Date.now(),
    };
  }
  const full: Record<string, unknown> = {
    __recentSongSync: true,
    __recentSongPartial: false,
    id: source.id ?? null,
    taskId: source.taskId ?? null,
    sourceId: source.sourceId ?? null,
    soridrawSongId: source.soridrawSongId ?? null,
    recentSongSyncKey: source.recentSongSyncKey ?? null,
    title: source.title ?? '',
    koreanTitle: source.koreanTitle ?? '',
    englishTitle: source.englishTitle ?? '',
    displayGenre: source.displayGenre ?? null,
    genre: source.genre ?? null,
    prompt: source.prompt ?? '',
    lyrics: source.lyrics ?? null,
    ...(source.lyricGenerationHistoryV1 ? { lyricGenerationHistoryV1: source.lyricGenerationHistoryV1 } : {}),
    appliedKeywords: source.appliedKeywords ?? null,
    userInput: source.userInput ?? null,
    situationSummary: source.situationSummary ?? null,
    favoriteFirestoreId: source.favoriteFirestoreId ?? null,
    musicNoteFavoriteId: source.musicNoteFavoriteId ?? null,
    recentFavoriteDetachedAt: source.recentFavoriteDetachedAt ?? null,
    recentFavoriteExplicitlyUnsavedAt: source.recentFavoriteExplicitlyUnsavedAt ?? null,
    recentFavoriteIdentityHealedAt: source.recentFavoriteIdentityHealedAt ?? null,
    createdAtMs: toSyncTimestamp(source.createdAtMs || source.createdAt),
    updatedAtMs: toSyncTimestamp(source.updatedAtMs || source.updatedAt),
  };
  try {
    if (JSON.stringify(full).length <= 24000) return full;
  } catch {}

  return {
    __recentSongSync: true,
    __recentSongPartial: true,
    ...(source.lyricGenerationHistoryV1 ? { __recentSongHistoryIncomplete:true } : {}),
    id: source.id ?? null,
    taskId: source.taskId ?? null,
    sourceId: source.sourceId ?? null,
    soridrawSongId: source.soridrawSongId ?? null,
    recentSongSyncKey: source.recentSongSyncKey ?? null,
    title: source.title ?? '',
    koreanTitle: source.koreanTitle ?? '',
    englishTitle: source.englishTitle ?? '',
    displayGenre: source.displayGenre ?? null,
    genre: source.genre ?? null,
    favoriteFirestoreId: source.favoriteFirestoreId ?? null,
    musicNoteFavoriteId: source.musicNoteFavoriteId ?? null,
    recentFavoriteDetachedAt: source.recentFavoriteDetachedAt ?? null,
    recentFavoriteExplicitlyUnsavedAt: source.recentFavoriteExplicitlyUnsavedAt ?? null,
    recentFavoriteIdentityHealedAt: source.recentFavoriteIdentityHealedAt ?? null,
    createdAtMs: toSyncTimestamp(source.createdAtMs || source.createdAt),
    updatedAtMs: toSyncTimestamp(source.updatedAtMs || source.updatedAt),
    appliedKeywords: {
      generationBatchId: applied.generationBatchId ?? null,
      generationIndex: applied.generationIndex ?? null,
      secondaryLanguage: applied.secondaryLanguage ?? null,
        lyricLanguages: applied.lyricLanguages ?? null,
        hasAddedLyricsLanguage: applied.hasAddedLyricsLanguage ?? null,
        addedLyricsLanguage: applied.addedLyricsLanguage ?? null,
        addedLyricsLanguageAt: applied.addedLyricsLanguageAt ?? null,
        isNoLyrics: applied.isNoLyrics ?? null,
      titleLanguages: applied.titleLanguages ?? null,
      titlesByLanguage: applied.titlesByLanguage ?? null,
      editedInStudio: applied.editedInStudio ?? null,
      editedInStudioAt: applied.editedInStudioAt ?? null,
    },
  };
};

const buildSignal = (
  context: Readonly<V1MutationBoundaryContext>,
  result: unknown,
): UserDomainSyncSignal => {
  const rawIds = [
    ...(context.documentIds || []),
    ...(context.domain === 'musicNote' && context.operation === 'save' ? [resultDocumentId(result)] : []),
  ]
    .map((value) => String(value || '').trim())
    .filter(Boolean);
  const uniqueIds = [...new Set(rawIds)];
  const now = Date.now();
  const kind: UserDomainSyncKind = context.domain === 'musicNote' ? 'musicNote' : 'recentSongs';
  const persistedRecentVersion = kind === 'recentSongs' && typeof result === 'number'
    && Number.isFinite(result) && result > 0 ? Math.floor(result) : 0;

  let itemJson = '';
  let removed = kind === 'musicNote' && context.trashCatalogChanged === true;
  if (kind === 'musicNote') {
    try {
      if (context.syncStructure && typeof context.syncStructure === 'object') {
        const encoded = JSON.stringify({
          __musicNoteStructureSync: true,
          data: context.syncStructure,
        });
        // Reuse the already-approved bounded itemJson field so no RTDB rule or
        // schema expansion is needed for folder/card-state live sync.
        if (encoded.length <= MAX_SYNC_ITEM_JSON_CHARS) itemJson = encoded;
      } else {
        const rawSyncItems = Array.isArray(context.syncItems)
          ? context.syncItems.slice(0, MAX_DOCUMENT_IDS)
          : context.syncItem && typeof context.syncItem === 'object'
            ? [context.syncItem]
            : [];
        const projectedItems = rawSyncItems
          .map((rawItem, index) => {
            if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) return null;
            const preferredId = uniqueIds[index] || uniqueIds[0] || resultDocumentId(result);
            const projectedItem = projectMusicNoteItemForSignal(rawItem, preferredId);
            // #1603: 서버 승인 revision 증거는 쓰기가 확정된 뒤의 신호에만 싣는다. 미확정 미리보기(detail-preview,
            // heart/suno 미리보기 등)의 제목은 승인된 값이 아니므로 revision 을 함께 보내지 않는다.
            if (projectedItem && !isMusicNoteTitleEvidenceOperation(context.operation)) delete projectedItem[MUSIC_NOTE_TITLE_REVISION_FIELD];
            return projectedItem;
          })
          .filter(Boolean);
        if (projectedItems.length > 0) {
          const payload = projectedItems.length === 1 ? projectedItems[0] : projectedItems;
          const encoded = JSON.stringify(payload);
          // Keep the account-level signal tiny and bounded. Oversized detail never
          // rides RTDB; only catalog summaries are eligible.
          if (encoded.length <= MAX_SYNC_ITEM_JSON_CHARS) itemJson = encoded;
        } else if (rawSyncItems.length > 0) {
          removed = true;
          const removalItems = rawSyncItems
            .map((rawItem, index) => projectRemovedMusicNoteIdentityForSync(
              rawItem,
              uniqueIds[index] || uniqueIds[0] || '',
            ))
            .filter(Boolean);
          if (removalItems.length > 0) {
            const payload = removalItems.length === 1 ? removalItems[0] : removalItems;
            const encoded = JSON.stringify(payload);
            if (encoded.length <= MAX_SYNC_ITEM_JSON_CHARS) itemJson = encoded;
          }
        }
      }
    } catch {}
  } else if (kind === 'recentSongs') {
    try {
      const projected = projectRecentSongForSync(context.syncItem);
      if (projected) {
        // #1604: 같은 정산에 반영된 다른 곡도 같은 신호에 싣는다. 크기를 넘으면 partial 로 표시해
        // 수신 기기가 기존 경로로 정본을 1회 확인하게 한다(곡 누락 방지).
        const others = (context.syncItems || [])
          .filter((item) => item !== context.syncItem)
          .map(projectRecentSongForSync)
          .filter(Boolean);
        let encoded = JSON.stringify(others.length ? { ...projected, __recentSongAlsoSettled: others } : projected);
        if (others.length && encoded.length > MAX_SYNC_ITEM_JSON_CHARS) {
          encoded = JSON.stringify({ ...projected, __recentSongPartial: true });
        }
        if (encoded.length <= MAX_SYNC_ITEM_JSON_CHARS) itemJson = encoded;
      }
    } catch {}
  }

  return {
    version: persistedRecentVersion || now,
    at: now,
    originDeviceId: getDeviceId(kind),
    operation: kind === 'musicNote' && context.lyricHistoryChanged === true ? 'lyric-history-update' : String(context.operation || '').slice(0, 48),
    affectedCount: Math.max(0, Math.min(1_000_000, Number(context.affectedCount || uniqueIds.length || 1) || 1)),
    documentIds: uniqueIds.slice(0, MAX_DOCUMENT_IDS),
    truncated: uniqueIds.length > MAX_DOCUMENT_IDS,
    ...(itemJson ? { itemJson } : {}),
    ...(removed ? { removed: true } : {}),
  };
};

const publishSignal = async (
  context: Readonly<V1MutationBoundaryContext>,
  result: unknown,
): Promise<number> => {
  const uid = String(context.uid || '').trim();
  if (!uid) return 0;
  const kind: UserDomainSyncKind = context.domain === 'musicNote' ? 'musicNote' : 'recentSongs';
  if (kind === 'recentSongs' && result == null) return 0; // Mutation epoch skip is not a write.

  if (kind === 'musicNote') {
    // app276 — Music Note signals used each device's Date.now() as a global
    // ordering token. If one phone clock was ahead of a PC, the later PC signal
    // could be numerically older forever and the phone would ignore it.
    // Keep the existing one tiny RTDB mutation, but allocate a UID-wide
    // monotonic version inside that same node.
    const signalRef = ref(realtimeDb, `userSync/${uid}/musicNote`);
    const transaction = await runTransaction(signalRef, (current) => {
      const currentVersion = Math.max(0, Math.floor(Number(current?.version || 0)));
      const signal = buildSignal(context, result);
      signal.version = Math.max(Date.now(), currentVersion + 1);
      return signal;
    }, { applyLocally: true });
    return Math.max(0, Math.floor(Number(transaction.snapshot.val()?.version || 0)));
  }

  const signal = buildSignal(context, result);
  await set(ref(realtimeDb, `userSync/${uid}/${kind}`), signal);
  return Math.max(0, Math.floor(Number(signal.version || 0)));
};

// app290 — Studio heart clicks use this RTDB-only preview immediately, while
// the canonical favorites write waits for the 30-second trailing client batch.
// The returned monotonic version lets two devices resolve overlapping pending
// intents without relying on their local clocks.
export const publishMusicNoteHeartPreviewDelta = async (
  uid: string,
  documentId: string,
  syncItem: unknown,
  desiredSaved: boolean,
): Promise<number> => {
  const safeUid = String(uid || '').trim();
  const safeDocumentId = String(documentId || '').trim();
  if (!safeUid || !safeDocumentId || !syncItem || typeof syncItem !== 'object' || Array.isArray(syncItem)) return 0;
  const now = Date.now();
  const source = syncItem as Record<string, any>;
  // The signal builder projects this through buildStudioHeartPreviewItem,
  // which keeps the full song for immediate cross-device display.
  const projected = {
    ...source,
    id: safeDocumentId,
    firestoreId: safeDocumentId,
  };
  const item = desiredSaved
    ? {
        ...projected,
        __studioHeartRemotePreview: true,
        saved: true,
        hidden: false,
        favoriteHidden: false,
        favoriteRemoved: false,
        favoriteRemovedAt: null,
        unsavedAt: null,
        unlikedAt: null,
      }
    : {
        ...projected,
        __studioHeartRemotePreview: true,
        saved: false,
        hidden: false,
        favoriteHidden: false,
        favoriteRemoved: true,
        favoriteRemovedAt: now,
        unsavedAt: now,
        unlikedAt: now,
      };
  return publishSignal({
    domain: 'musicNote',
    operation: desiredSaved ? 'heart-preview-save' : 'heart-preview-unsave',
    uid: safeUid,
    documentIds: [safeDocumentId],
    affectedCount: 1,
    syncItem: item,
  }, null);
};

// app287 — An empty-heart SAVE can be idempotent when the canonical favorite
// row is already active locally. In that case there is no Firestore write to
// trigger the mutation boundary, but the other device still needs the same
// bounded changed-item signal. Publish only the existing UID-scoped RTDB event.
export const publishRecentSongEditPreviewDelta = async (
  uid: string,
  syncItem: unknown,
): Promise<void> => {
  const safeUid = String(uid || '').trim();
  if (!safeUid || !syncItem || typeof syncItem !== 'object' || Array.isArray(syncItem)) return;
  await publishSignal({
    domain: 'recent',
    operation: 'edit-preview',
    uid: safeUid,
    affectedCount: 1,
    syncItem: { ...(syncItem as Record<string, unknown>), __recentSongEditPreview: true },
  }, Date.now());
};

export const publishMusicNoteSaveStateDelta = async (
  uid: string,
  documentId: string,
  syncItem: unknown,
): Promise<void> => {
  const safeUid = String(uid || '').trim();
  const safeDocumentId = String(documentId || '').trim();
  if (!safeUid || !safeDocumentId || !syncItem || typeof syncItem !== 'object' || Array.isArray(syncItem)) return;
  await publishSignal({
    domain: 'musicNote',
    operation: 'save',
    uid: safeUid,
    documentIds: [safeDocumentId],
    affectedCount: 1,
    syncItem,
  }, null);
};

export const publishMusicNoteStructureDelta = async (
  uid: string,
  syncStructure: unknown,
): Promise<number> => {
  const safeUid = String(uid || '').trim();
  if (!safeUid || !syncStructure || typeof syncStructure !== 'object') return 0;
  return publishSignal({
    domain: 'musicNote',
    operation: 'structure-update',
    uid: safeUid,
    affectedCount: 1,
    syncStructure,
  }, null);
};

// URL Save inside Detail & Edit stays on the existing local draft / page-exit
// Firestore batch. This tiny RTDB-only preview makes the changed Suno artwork
// visible on the user's other devices immediately without adding a Firestore read/write.
export const publishMusicNoteSunoMediaDelta = async (
  uid: string,
  documentId: string,
  syncItem: unknown,
): Promise<void> => {
  const safeUid = String(uid || '').trim();
  const safeDocumentId = String(documentId || '').trim();
  if (!safeUid || !safeDocumentId || !syncItem || typeof syncItem !== 'object' || Array.isArray(syncItem)) return;
  await publishSignal({
    domain: 'musicNote',
    operation: 'suno-media-preview',
    uid: safeUid,
    documentIds: [safeDocumentId],
    affectedCount: 1,
    syncItem,
  }, null);
};

// Returns the UID-wide monotonic RTDB version of this preview (0 when nothing was published). Two devices'
// confirmations of the same title are ordered by it, never by their clocks.
export const publishMusicNoteDetailPreviewDelta = async (
  uid: string,
  documentId: string,
  syncItem: unknown,
): Promise<number> => {
  const safeUid = String(uid || '').trim();
  const safeDocumentId = String(documentId || '').trim();
  if (!safeUid || !safeDocumentId || !syncItem || typeof syncItem !== 'object' || Array.isArray(syncItem)) return 0;
  return publishSignal({
    domain: 'musicNote',
    operation: 'detail-preview',
    uid: safeUid,
    documentIds: [safeDocumentId],
    affectedCount: 1,
    syncItem,
  }, null);
};

const normalizeExplorePublicationSignal = (raw: unknown): ExplorePublicationSyncSignal | null => {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const version = Math.max(0, Math.floor(Number(value.version || 0)));
  const at = Math.max(0, Math.floor(Number(value.at || 0)));
  const originDeviceId = String(value.originDeviceId || '').trim();
  const sourceId = String(value.sourceId || '').trim();
  const trackId = String(value.trackId || '').trim();
  const status = value.status === 'public' ? 'public' : value.status === 'private' ? 'private' : '';
  const snapshotJsonRaw = typeof value.snapshotJson === 'string' ? value.snapshotJson : '';
  const snapshotJson = snapshotJsonRaw.length <= EXPLORE_PUBLICATION_MAX_SNAPSHOT_JSON_CHARS ? snapshotJsonRaw : '';
  if (!version || !at || !originDeviceId || !sourceId || !trackId || !status) return null;
  return {
    version,
    at,
    originDeviceId,
    sourceId,
    trackId,
    status,
    allowNextSongApply: value.allowNextSongApply === true,
    allowFollowerSave: value.allowFollowerSave === true,
    profilePinned: value.profilePinned === true,
    ...(snapshotJson ? { snapshotJson } : {}),
  };
};

export const readLatestExplorePublicationSyncSignal = (uid: string): ExplorePublicationSyncSignal | null => {
  const safeUid = String(uid || '').trim();
  if (!safeUid) return null;
  const memorySignal = latestExplorePublicationSignalByUid.get(safeUid);
  if (memorySignal) return { ...memorySignal };
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(explorePublicationLastSignalStorageKey357(safeUid));
    const stored = raw ? normalizeExplorePublicationSignal(JSON.parse(raw)) : null;
    if (!stored) return null;
    latestExplorePublicationSignalByUid.set(safeUid, { ...stored });
    return { ...stored };
  } catch {
    return null;
  }
};

const persistLatestExplorePublicationSignal357 = (
  uid: string,
  signal: ExplorePublicationSyncSignal,
): void => {
  const safeUid = String(uid || '').trim();
  if (!safeUid) return;
  latestExplorePublicationSignalByUid.set(safeUid, { ...signal });
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      explorePublicationLastSignalStorageKey357(safeUid),
      JSON.stringify(signal),
    );
  } catch {}
};

export const publishExplorePublicationSyncSignal = async (
  uid: string,
  signal: Omit<ExplorePublicationSyncSignal, 'version' | 'at' | 'originDeviceId'>,
): Promise<number> => {
  const safeUid = String(uid || '').trim();
  const sourceId = String(signal?.sourceId || '').trim();
  const trackId = String(signal?.trackId || '').trim();
  if (!safeUid || !sourceId || !trackId) return 0;
  const status = signal.status === 'public' ? 'public' : 'private';
  const snapshotJsonRaw = String(signal.snapshotJson || '');
  const snapshotJson = snapshotJsonRaw.length <= EXPLORE_PUBLICATION_MAX_SNAPSHOT_JSON_CHARS ? snapshotJsonRaw : '';
  const originDeviceId = getStoredDeviceId(GENERIC_DEVICE_STORAGE_KEY, 'd');
  const signalRef = ref(realtimeDb, `userSync/${safeUid}/explorePublication`);
  const transaction = await runTransaction(signalRef, (current) => {
    const currentVersion = Math.max(0, Math.floor(Number(current?.version || 0)));
    const now = Date.now();
    return {
      version: Math.max(now, currentVersion + 1),
      at: now,
      originDeviceId,
      sourceId,
      trackId,
      status,
      allowNextSongApply: signal.allowNextSongApply === true,
      allowFollowerSave: signal.allowFollowerSave === true,
      profilePinned: signal.profilePinned === true,
      ...(snapshotJson ? { snapshotJson } : {}),
    };
  }, { applyLocally: true });
  const localSignal = normalizeExplorePublicationSignal(transaction.snapshot.val());
  if (localSignal) {
    persistLatestExplorePublicationSignal357(safeUid, localSignal);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(EXPLORE_PUBLICATION_SYNC_EVENT, {
        detail: { uid: safeUid, ...localSignal },
      }));
    }
  }
  return Math.max(0, Math.floor(Number(localSignal?.version || transaction.snapshot.val()?.version || 0)));
};

const normalizeSignal = (raw: unknown): UserDomainSyncSignal | null => {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const version = Number(value.version || 0);
  const at = Number(value.at || 0);
  const originDeviceId = String(value.originDeviceId || '').trim();
  const operation = String(value.operation || '').trim().slice(0, 48);
  if (!Number.isFinite(version) || version <= 0 || !originDeviceId || !operation) return null;
  const documentIds = Array.isArray(value.documentIds)
    ? value.documentIds.map((id) => String(id || '').trim()).filter(Boolean).slice(0, MAX_DOCUMENT_IDS)
    : [];
  const itemJsonRaw = typeof value.itemJson === 'string' ? value.itemJson : '';
  const itemJson = itemJsonRaw.length <= 24000 ? itemJsonRaw : '';
  const removed = value.removed === true;
  return {
    version,
    at: Number.isFinite(at) && at > 0 ? at : version,
    originDeviceId,
    operation,
    affectedCount: Math.max(0, Math.min(1_000_000, Number(value.affectedCount || 0) || 0)),
    documentIds,
    truncated: value.truncated === true,
    ...(itemJson ? { itemJson } : {}),
    ...(removed ? { removed: true } : {}),
  };
};

const toMusicNoteColorGap = (signal: UserDomainSyncSignal): UserDomainSyncSignal => ({
  version: signal.version, at: signal.at, originDeviceId: signal.originDeviceId,
  operation: MUSIC_NOTE_COLOR_PREVIEW_GAP_OPERATION, affectedCount: 0, documentIds: [], truncated: true,
});

const readCoveredMusicNoteSignal = (preview: UserDomainSyncSignal): UserDomainSyncSignal | null | undefined => {
  try {
    const payload = JSON.parse(preview.itemJson || '');
    if (payload?.__colorSelectionPreviewV1 !== true) return;
    if (payload.musicNoteSignal === null) return null;
    const covered = normalizeSignal(payload.musicNoteSignal);
    if (covered && covered.operation !== 'color-preview' && covered.version < preview.version) return covered;
  } catch {}
};

const dispatchSignal = (uid: string, kind: UserDomainSyncKind, signal: UserDomainSyncSignal, initialRetained = false): void => {
  if (typeof window === 'undefined') return;

  if (kind === 'musicNote') {
    // An offline recipient may receive a retained preview from a browser
    // that closed before Firestore commit. Keep live previews immediate.
    if (!shouldApplyStudioHeartSignalOnAttach(signal.operation, initialRetained)) return;
    if (signal.operation === 'color-preview') {
      // Replay the original signal before handling the color payload. A later
      // color batch carries it forward without advancing its version.
      const covered = readCoveredMusicNoteSignal(signal);
      const previousVersion = readLocalNumber(scopedVersionKey(MUSIC_NOTE_REMOTE_VERSION_BASE, uid));
      if (covered && covered.version > previousVersion) {
        dispatchSignal(uid, kind, covered, initialRetained);
      } else if (covered === undefined && initialRetained && signal.version > previousVersion) {
        // Older clients retain only the preview. Use the existing bounded
        // catch-up path, with no color payload or exact document ids.
        dispatchSignal(uid, kind, toMusicNoteColorGap(signal), true);
      }
      if (signal.originDeviceId === getDeviceId('musicNote')) return;
      try {
        const raw = signal.itemJson ? JSON.parse(signal.itemJson) : null;
        if (raw?.__colorSelectionPreviewV1 !== true || !Array.isArray(raw.changes)
          || raw.changes.length < 1 || raw.changes.length > 30
          || !raw.changes.every(validColorPreview)) return;
        const libraryChanges=raw.changes.filter(
          (change:ColorSelectionPreview)=>change.scope==='workspace'||change.scope==='playlist'
        );
        if(initialRetained){
          // A retained signal is NOT automatically a fresh click. Only accept
          // unseen Library changes when no unsaved local click conflicts and
          // the already-cached canonical Catalog cannot prove a newer state.
          const eligible=libraryChanges.filter(
            (change:ColorSelectionPreview)=>!readColorPending(uid,change.scope as 'workspace'|'playlist',change.key)
          );
          if(!eligible.length)return;
          void readCatalogSnapshotFromLocalCache('library',uid).then(cached=>{
            if(cached && cached.revision>=signal.version)return;
            const accepted=rememberLibraryColorReceipts(uid,signal.version,eligible,'remote');
            if(accepted.length && typeof window!=='undefined')
              window.dispatchEvent(new CustomEvent(COLOR_SELECTION_SYNC_EVENT,
                {detail:{uid,version:signal.version,changes:accepted}}));
          }).catch(()=>{});
          return;
        }
        if(libraryChanges.length)
          rememberLibraryColorReceipts(uid,signal.version,libraryChanges,'remote',true);
        window.dispatchEvent(new CustomEvent(COLOR_SELECTION_SYNC_EVENT, {
          detail:{uid,version:signal.version,changes:raw.changes},
        }));
      } catch {}
      return;
    }
    // app350 — persist only bounded media fields before the UI event. This is
    // device-local cache state (no Firestore/D1/RTDB write) and survives a PC
    // reload while the canonical Catalog catches up with the Detail draft.
    if (signal.itemJson) {
      try {
        const parsed = JSON.parse(signal.itemJson);
        const items = Array.isArray(parsed) ? parsed : [parsed];
        for (const item of items) {
          if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
          const mediaVersion = Math.max(
            Number((item as any)?.sunoShareUrlUpdatedAt || 0),
            Number((item as any)?.sunoCoverFetchedAt || 0),
          );
          if (signal.operation === 'suno-media-preview' || mediaVersion > 0) {
            rememberMusicNoteMediaPreview(uid, item, Math.max(Number(signal.at || 0), Number(signal.version || 0)));
          }
        }
      } catch {}
    }
    writeLocalNumberMax(scopedVersionKey(MUSIC_NOTE_REMOTE_VERSION_BASE, uid), signal.version);
    // Replayable local signals must be canonical (or another established
    // domain operation), never an unconfirmed heart-preview from a closed tab.
    if (!isUnconfirmedStudioHeartPreview(signal.operation)) {
      rememberMusicNotePendingSignal(uid, signal);
    }
    if (
      signal.originDeviceId === getDeviceId('musicNote')
      && signal.operation !== 'heart-preview-save'
      && signal.operation !== 'heart-preview-unsave'
      && signal.operation !== MUSIC_NOTE_COLOR_PREVIEW_GAP_OPERATION
    ) {
      // A canonical local mutation already patched Music Note cache/state.
      // Heart preview is intentionally non-canonical and must not advance the
      // Firestore/catalog document version before the trailing batch commits.
      writeLocalNumberMax(scopedVersionKey(MUSIC_NOTE_LOCAL_VERSION_BASE, uid), signal.version);
    }
    window.dispatchEvent(new CustomEvent(MUSIC_NOTE_SYNC_EVENT, {
      detail: {
        uid,
        version: signal.version,
        originDeviceId: signal.originDeviceId,
        operation: signal.operation,
        documentIds: signal.documentIds,
        truncated: signal.truncated,
        itemJson: signal.itemJson || '',
        removed: signal.removed === true,
      },
    }));
    return;
  }

  // 'edit-preview' is a live draft, not a successful Firestore aggregate
  // mutation. Never publish its timestamp as the canonical document revision
  // or mark it settled. The first retained draft on a newly attached device
  // may have overwritten older canonical RTDB notifications, so preserve an
  // unresolved catch-up fence only for that initial replay.
  if (signal.operation === 'edit-preview') {
    // A live edit is always RTDB-only. Only the *first retained* preview
    // after attaching an origin may hide older canonical changes to other songs.
    // Save a distinct bounded gap token, not a canonical version or ACK.
    if (initialRetained) rememberRecentSongsRetainedDraftGap460(uid, signal.version);
  } else if (signal.originDeviceId === getDeviceId('recentSongs') && !initialRetained && !hasRecentSongsCacheRecoveryFence(uid)) {
    // A live ACK of our own confirmed write is safe. A retained old own-device
    // signal is not proof of complete membership after offline changes.
    // Recent-song writes save the aggregate document before this mirror fires.
    // Advance the local gate so the existing event consumer does not reread that
    // same document on the device that just wrote it.
    writeLocalNumberMax(scopedVersionKey(RECENT_LOCAL_VERSION_BASE, uid), signal.version);
    acknowledgeRecentSongsSignalVersion(uid, signal.version);
  } else {
    rememberRecentSongsPendingSignalVersion(uid, signal.version);
  }
  window.dispatchEvent(new CustomEvent(RECENT_SONGS_SYNC_EVENT, {
    detail: {
      uid,
      version: signal.version,
      originDeviceId: signal.originDeviceId,
      operation: signal.operation,
      itemJson: signal.itemJson || '',
      initialRetained,
    },
  }));
};

let activeUid = '';
let unsubscribeMusicNote: Unsubscribe | null = null;
let unsubscribeRecentSongs: Unsubscribe | null = null;
let unsubscribeExplorePublication: Unsubscribe | null = null;

const stopDomainSubscriptions = () => {
  unsubscribeMusicNote?.();
  unsubscribeRecentSongs?.();
  unsubscribeExplorePublication?.();
  unsubscribeMusicNote = null;
  unsubscribeRecentSongs = null;
  unsubscribeExplorePublication = null;
  initialMusicNoteLiveReadyUid = '';
  initialMusicNoteLiveUnavailableUid = '';
  activeUid = '';
};

const startDomainSubscriptions = (uid: string) => {
  const safeUid = String(uid || '').trim();
  if (!safeUid || activeUid === safeUid) return;
  stopDomainSubscriptions();
  activeUid = safeUid;

  let firstMusicNoteSnapshot = true;
  unsubscribeMusicNote = onValue(ref(realtimeDb, `userSync/${safeUid}/musicNote`), (snapshot) => {
    const initialRetained = firstMusicNoteSnapshot;
    firstMusicNoteSnapshot = false;
    const signal = normalizeSignal(snapshot.val());
    if (signal) dispatchSignal(safeUid, 'musicNote', signal, initialRetained);
    if (initialRetained && activeUid === safeUid) {
      // Dispatch after the changed-item event, so the UI first-paint gate
      // releases only after the current canonical delta was delivered.
      initialMusicNoteLiveReadyUid = safeUid;
      initialMusicNoteLiveUnavailableUid = '';
      window.dispatchEvent(new CustomEvent(MUSIC_NOTE_INITIAL_LIVE_READY_EVENT, { detail: { uid: safeUid } }));
    }
  }, (error) => {
    // A denied/unavailable listener must not trap an otherwise verified
    // same-UID Catalog behind a permanent loader.
    if (activeUid === safeUid && !isMusicNoteInitialLiveReady(safeUid)) {
      initialMusicNoteLiveUnavailableUid = safeUid;
      window.dispatchEvent(new CustomEvent(MUSIC_NOTE_INITIAL_LIVE_READY_EVENT,
        { detail: { uid: safeUid, unavailable: true } }));
    }
    console.warn('Music Note RTDB sync signal unavailable; Firestore fallback remains active.', error);
  });

  // A new subscriber receives only the latest retained RTDB item. It cannot
  // prove that other songs changed while this origin was offline or closed.
  let firstRecentSnapshot = true;
  unsubscribeRecentSongs = onValue(ref(realtimeDb, `userSync/${safeUid}/recentSongs`), (snapshot) => {
    const initialRetained = firstRecentSnapshot;
    firstRecentSnapshot = false;
    const signal = normalizeSignal(snapshot.val());
    if (signal) dispatchSignal(safeUid, 'recentSongs', signal, initialRetained);
  }, (error) => {
    console.warn('Recent-song RTDB sync signal unavailable; Firestore fallback remains active.', error);
  });

  // app355: publication changes reuse a dedicated UID-scoped RTDB signal.
  // A reload only replays this tiny state; it never performs a Cloudflare request.
  unsubscribeExplorePublication = onValue(ref(realtimeDb, `userSync/${safeUid}/explorePublication`), (snapshot) => {
    const signal = normalizeExplorePublicationSignal(snapshot.val());
    if (!signal) return;
    persistLatestExplorePublicationSignal357(safeUid, signal);
    if (signal.originDeviceId === getStoredDeviceId(GENERIC_DEVICE_STORAGE_KEY, 'd')) return;
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(EXPLORE_PUBLICATION_SYNC_EVENT, {
        detail: { uid: safeUid, ...signal },
      }));
    }
  }, (error) => {
    console.warn('Explore publication RTDB sync signal unavailable; existing R2 revision recovery remains active.', error);
  });

  // App 119: Explore likes no longer subscribe to historical RTDB replay state.
};

// SORIDRAW_USER_DOMAIN_SYNC_STAGE2A_20260905
// Mutation-only publisher: app entry, reload, cache hydration and ordinary reads never call set().
// The payload is fixed-size and contains at most 10 document IDs.
// PREVIEW stageCommittedMusicNoteMembershipDelta (folder branch only).
// Folder membership is canonical per favorite. After a successful Firestore
// folder batch, stage exactly the committed rows for the shared R2 Catalog so a
// stale Catalog cannot keep showing the old folder. Never a list rebuild.
export const stageCommittedMusicNoteMembershipDelta = (
  context: Readonly<V1MutationBoundaryContext>,
): void => {
  if (context.domain !== 'musicNote'
    || (context.operation !== 'folder-update' && context.operation !== 'folder-delete')
    || !context.uid || !Array.isArray(context.syncItems)) return;
  const confirmedIds = new Set((context.documentIds || []).map(id => String(id || '').trim()).filter(Boolean));
  const exactItems: Record<string, unknown>[] = [];
  for (const value of context.syncItems) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const source = value as Record<string, any>;
    const id = String(source.firestoreId || source.id || '').trim();
    if (!id || !confirmedIds.has(id) || String(source.uid || context.uid) !== context.uid) continue;
    const item = projectCatalogItemForSync('musicNote', { ...source, uid: context.uid, id, firestoreId: id });
    if (item) exactItems.push(item);
  }
  if (exactItems.length) {
    scheduleCatalogSnapshotPublishIfDirty('musicNote', context.uid, exactItems, {
      confirmedChangedIds: exactItems.map(item => String(item.id || '')),
      confirmedFolderStamps: context.folderStampsWritten,
    });
  }
};

const stageCommittedMusicNoteColor = (context: Readonly<V1MutationBoundaryContext>): void => {
  const id = context.documentIds?.[0];
  if (context.domain !== 'musicNote' || context.operation !== 'update'
    || !context.colorCatalogChanged || !context.uid || auth.currentUser?.uid !== context.uid
    || !id || context.documentIds?.length !== 1) return;
  const source = context.syncItem as Record<string, unknown> | undefined;
  if (!source || source.uid !== context.uid || String(source.firestoreId || source.id) !== id) return;
  const item = projectCatalogItemForSync('musicNote', source);
  if (item) scheduleCatalogSnapshotPublishIfDirty('musicNote', context.uid, [item], { committedRowIds: [id] });
};

// A canonical save/restore has ONE exact changed document; a committed Trash
// move has ONE exact deletion for the active Catalog. Never inferred from a
// browser list. Runs only after the Firestore write resolved successfully.
const stageCommittedMusicNoteExactItem = (
  context: Readonly<V1MutationBoundaryContext>,
  result: unknown,
): void => {
  if (context.domain !== 'musicNote' || !context.uid || auth.currentUser?.uid !== context.uid) return;
  const source = context.syncItem && typeof context.syncItem === 'object' && !Array.isArray(context.syncItem)
    ? context.syncItem as Record<string, any> : null;
  if (!source || String(source.uid || context.uid) !== context.uid) return;
  const documentIds = (context.documentIds || []).map((id) => String(id || '').trim()).filter(Boolean);
  if (documentIds.length > 1) return;
  if (context.operation === 'update' && context.trashCatalogChanged === true) {
    const id = documentIds[0] || '';
    if (id && String(source.firestoreId || source.id || '') === id && source.hidden === true
      && source.favoriteHidden === true && Number(source.trashedAt || 0) > 0) {
      scheduleCatalogSnapshotPublishIfDirty('musicNote', context.uid, [], { deletedIds: [id] });
    }
    return;
  }
  // A committed Suno link/cover edit publishes only those fields of this one row.
  if (context.operation === 'update' && context.mediaCatalogChanged === true && context.titleCatalogChanged !== true) {
    const id = documentIds[0] || '';
    const row = id && String(source.firestoreId || source.id || '') === id
      ? projectCatalogItemForSync('musicNote', { ...source, uid: context.uid }) : null;
    if (row) scheduleCatalogSnapshotPublishIfDirty('musicNote', context.uid, [], { repairs: [{ insert: false, row, media: true }] });
    return;
  }
  if (context.operation !== 'save' && context.operation !== 'restore'
    && !(context.operation === 'update' && context.titleCatalogChanged === true)) return;
  const documentId = documentIds[0] || resultDocumentId(result);
  if (!documentId) return;
  const item = projectCatalogItemForSync('musicNote', { ...source, id: documentId, firestoreId: documentId, uid: context.uid });
  if (item) scheduleCatalogSnapshotPublishIfDirty('musicNote', context.uid, [item], {
    confirmedChangedIds: [documentId], confirmedInflatedTitleRevision: context.inflatedTitleRevision,
  });
};

addV1MutationPostSuccessHook(async (context, result) => {
  // Stage the exact confirmed rows synchronously, before RTDB awaits.
  // RTDB delivery failure must not suppress R2 canonical delivery.
  try {
    stageCommittedMusicNoteMembershipDelta(context);
    stageCommittedMusicNoteColor(context);
    stageCommittedMusicNoteExactItem(context, result);
  }
  catch (error) { console.warn('Music Note exact Catalog stage deferred.', error); }
  await publishSignal(context, result);
});

// SORIDRAW_USER_DOMAIN_SYNC_STAGE2B_20260905
// Read-only UID-scoped RTDB subscribers feed the existing version-event consumers.
// Stage2 keeps the Firestore users/{uid} listener as fallback, so this cannot remove
// role/security or cross-device behavior before deployment/runtime validation.
onAuthStateChanged(auth, (user) => {
  if (user?.uid) startDomainSubscriptions(user.uid);
  else stopDomainSubscriptions();
});
