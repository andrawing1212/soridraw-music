import { SORIDRAW_COLOR_LOCAL_RECOVERY_EVENT } from '../lib/colorLocalRecovery';
import { readLibraryColorReceipts, rememberLibraryColorReceipts, LIBRARY_COLOR_RECEIPT_CONFIRMED_EVENT } from '../lib/libraryColorReceipts';
import { confirmMatchingLibraryWorkspaceReceipts, confirmMatchingLibraryPlaylistReceipts } from '../lib/libraryColorReceipts';
import { COLOR_SELECTION_SYNC_EVENT, publishColorSelectionPreview, type ColorSelectionPreview } from '../services/userDomainSyncService';
import { acknowledgeColorPending, listColorPending, readColorPending, stageColorPending } from '../lib/colorPendingOutbox';
import { useFolderStripMouseScroll } from '../lib/folderStripMouseScroll';
import { runV1MutationBoundary } from '../data/v1MutationBoundary';
import React, { useState, useEffect, useLayoutEffect, useMemo, useRef, useDeferredValue } from 'react';
import { useMediaQuery } from '../lib/mediaQueryStore';
import { attachSoridrawResponsiveContract } from '../lib/contentResponsive';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { useLocation, useNavigate } from 'react-router-dom';
import { 
  Settings, Zap, Music, RefreshCw, Loader2, AlertCircle, 
  Search, Filter, PlayCircle, MoreVertical, Download, 
  Share2, Star, Trash2, Info, ChevronRight, ChevronDown, X, Play,
  Pause, SkipBack, SkipForward, Shuffle, Repeat, Repeat1, Volume2, VolumeX,
  Link, Copy, Edit2, Heart, FolderOutput, Globe2, Plus, Check, CheckSquare, Square, ListChecks, Palette, Lock
} from 'lucide-react';
import { auth, db } from '../firebase';
import { collection, query, collectionGroup, where, getDocs, doc, getDoc, getDocFromServer, updateDoc, setDoc, serverTimestamp, orderBy, limit, startAfter, writeBatch } from '../lib/firestoreMeasured';
import { resolveNextSongApplyRoute, stageNextSongKeywords } from '../lib/nextSongPendingBridge';
import { stageNextSongOriginalProbeSelection } from '../lib/nextSongOriginalProbe';
import { mergeMusicNoteNextSongClickRecipe455, resolveMusicNoteNextSongRecipe } from '../lib/musicNoteNextSongRecipe';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { useGlobalPlayerControls } from '../contexts/GlobalPlayerContext';
import { applyRecoveredSunoAudioUrl, downloadSunoAudioWithRecovery, recoverSunoAudioUrl } from '../services/sunoAudioRecovery';
// SORIDRAW_SUNO_AUDIO_URL_AUTO_RECOVERY_955
import { applyLibraryPlaylistSyncSignalToCache, recoverLibraryPlaylistGapExactDocument, ensureDefaultPlaylists, refreshPlaylistsFromServer, getPlaylistsByType, createPlaylist, renamePlaylist, reorderPlaylist, deletePlaylist, addPlaylistItem, deletePlaylistItem, updatePlaylistItemColor, swapPlaylistItemOrder, getTrackGlobalId, getLibraryPlaylistSyncDeviceId, subscribeLibraryPlaylistSync, toggleTrackLike, flushLibraryPlaylistRenameBatch, resumeLibraryPlaylistRenameBatch, flushLibraryPlaylistOrderBatch, resumeLibraryPlaylistOrderBatch } from '../services/playlistService';
import {
  flushLibraryPlaylistRevisionBatch,
  markLibraryPlaylistRevisionCommitted,
  noteLibraryPlaylistRevisionSignal,
  resumeLibraryPlaylistRevisionBatch,
} from '../services/libraryPlaylistRevisionBatch';
import { Playlist, PlaylistItem } from '../types';
import { applyLibraryFolderMove } from '../lib/libraryFolderMove';
import { USER_PROFILE_CACHE_EVENT, readUserProfileCache, writeUserProfileCache } from '../lib/userProfileCache';
import SunoTrackDetailModal from '../components/SunoTrackDetailModal';
import CacheDiagnosticBadge from '../components/CacheDiagnosticBadge';
import MusicListLoadingState from '../components/music/MusicListLoadingState';
import { matchesStoredSongSearch } from '../lib/songMetadataSearch';
import { markCacheDiagnostic } from '../lib/cacheDiagnostics';
import { subscribeListBundle, readLibraryBundleLocalSyncVersion, writeLibraryBundleLocalSyncVersion } from '../lib/listBundleCache';
import { schedulePreviewAdaptiveListIndexPublishIfDirty } from '../lib/adaptiveListIndexV2';
import { flushSoridrawPageSync } from '../lib/pageSyncCoordinator';
import {
  LIBRARY_PLAYLIST_CACHE_EVENT,
  nextLibraryPlaylistSyncVersion,
  readLibraryPlaylistItemsCache,
  readLibraryPlaylistListCache,
  writeLibraryPlaylistItemsCache,
  writeLibraryPlaylistListCache,
} from '../lib/libraryPlaylistCache';

const LIBRARY_WORKSPACE_SEARCH_SESSION_KEY = 'soridraw:library:workspace-search:v1';
const LIBRARY_PLAYLIST_SEARCH_SESSION_KEY = 'soridraw:library:playlist-search:v1';

const readLibrarySearchSession = (key: string): string => {
  if (typeof window === 'undefined') return '';
  try {
    return window.sessionStorage.getItem(key) || '';
  } catch {
    return '';
  }
};

const writeLibrarySearchSession = (key: string, value: string): void => {
  if (typeof window === 'undefined') return;
  try {
    if (value) window.sessionStorage.setItem(key, value);
    else window.sessionStorage.removeItem(key);
  } catch {
    // Search persistence is best-effort UI state only.
  }
};

const SORIDRAW_ADAPTIVE_LIST_INDEX_V2_20260906 = true;

const SORIDRAW_923_FINAL_FIRESTORE_GUARD = true;
const SORIDRAW_LIBRARY_FULL_CATALOG_AUTHORITY_1051 = true;
const SORIDRAW_936_LIBRARY_VERSION_SYNC_ONLY = true;
const SORIDRAW_030_LIBRARY_WARM_CACHE_ZERO_REMOTE = true;
const SORIDRAW_930_ROUTE_USER_READ_CACHE = true;
const SORIDRAW_902_LIST_BUNDLE_CACHE = true;
const SORIDRAW_922_NO_UNBOUNDED_BOOTSTRAP_READS = true;
const SORIDRAW_921_FIRESTORE_COST_HARDENING = true;
const SORIDRAW_900_LIBRARY_SESSION_CACHE = true;
// SORIDRAW_LIBRARY_STATUS_MONOTONIC_20260904
// SORIDRAW_LIBRARY_ACTIVE_GENERATION_WINDOW_20260904
const SORIDRAW_897_CACHE_DIAGNOSTICS_READ_ACCURACY = true;
const SORIDRAW_897_CACHE_DIAGNOSTICS_OVERLAY = true;

const fallbackNormalPlaylists: Playlist[] = [
  { id: "fallback-normal-0", title: "기본", type: "normal", order: 1, isDefault: true, isFallback: true } as any,
  { id: "fallback-normal-1", title: "1", type: "normal", order: 2, isDefault: true, isFallback: true } as any,
  { id: "fallback-normal-2", title: "2", type: "normal", order: 3, isDefault: true, isFallback: true } as any,
  { id: "fallback-normal-3", title: "3", type: "normal", order: 4, isDefault: true, isFallback: true } as any,
];

const fallbackSharedPlaylists: Playlist[] = [
  { id: "fallback-shared-0", title: "기본", type: "shared", order: 1, isDefault: true, isFallback: true } as any,
  { id: "fallback-shared-1", title: "1", type: "shared", order: 2, isDefault: true, isFallback: true } as any,
  { id: "fallback-shared-2", title: "2", type: "shared", order: 3, isDefault: true, isFallback: true } as any,
];

// SORIDRAW_LIBRARY_PLAYBACK_FAILURE_RECOVERY_991
const WORKSPACE_PAGE_SIZE = 10;
const SORIDRAW_LIBRARY_MORE_VISIBILITY_1032 = true;
const SHARED_PLAYED_STORAGE_KEY = 'soridraw.suno.sharedPlaylistPlayed.v1';
const SUNO_REMAINING_CREDITS_KEY = 'soridraw_suno_remaining_credits';
const SUNO_REMAINING_CREDITS_UPDATED_AT_KEY = 'soridraw_suno_remaining_credits_updated_at';
const scopedCreditStorageKey = (base: string, uid?: string | null) => `${base}_${uid || 'guest'}`;
const libraryAppliedKeywordsSessionCache = new Map<string, any>();

const getLibraryLikeCacheKey = (uid?: string | null) => `soridraw_like_count_cache_v2_${uid || 'guest'}`;
const getLibrarySharedStatusCacheKey = (uid?: string | null) => `soridraw_shared_track_status_cache_v2_${uid || 'guest'}`;
const SHARED_PRIVATE_BLOCK_CACHE_MS = 5 * 60 * 1000;
const isFreshSharedPrivateStatus = (value?: { isPublic: boolean; checkedAt: number } | null) => Boolean(
  value?.isPublic === false && Date.now() - Number(value.checkedAt || 0) < SHARED_PRIVATE_BLOCK_CACHE_MS
);
const readLibraryLocalRecord = <T,>(key: string): T => {
  try { return JSON.parse(localStorage.getItem(key) || '{}') as T; } catch { return {} as T; }
};


// 900: Keep the workspace Firestore listener alive once per authenticated app
// session instead of recreating it on every Library page mount. Page re-entry
// reuses this in-memory snapshot; the single listener still receives true remote
// changes while the app remains open. The listener is stopped on account change.
type LibraryWorkspaceSessionView = {
  tracks: any[];
  lastDoc: any | null;
  hasMore: boolean;
  paginationFallback: boolean;
  ready: boolean;
};

type LibraryWorkspaceSession = LibraryWorkspaceSessionView & {
  uid: string;
  started: boolean;
  unsubscribe: (() => void) | null;
  unsubscribeFallback: (() => void) | null;
  unsubscribeVersionSignal: (() => void) | null;
  subscribers: Set<(state: LibraryWorkspaceSessionView) => void>;
};

let libraryWorkspaceSession: LibraryWorkspaceSession | null = null;
let libraryWorkspaceAuthGuardStarted = false;

const LIBRARY_WORKSPACE_CACHE_SCHEMA_VERSION = '3';
const LIBRARY_WORKSPACE_CACHE_SCHEMA_STORAGE_BASE = 'soridraw_library_workspace_cache_schema_v3';
const LIBRARY_WORKSPACE_CACHE_DB_NAME = 'soridraw_library_workspace_cache_v3';
const LIBRARY_WORKSPACE_CACHE_STORE = 'workspace';
const libraryWorkspaceInMemoryCache = new Map<string, any[]>();
const libraryWorkspaceCacheWriteTimers = new Map<string, ReturnType<typeof setTimeout>>();
let libraryWorkspaceCacheDbPromise: Promise<IDBDatabase | null> | null = null;

const getLibraryWorkspaceCacheSchemaKey = (uid: string) => `${LIBRARY_WORKSPACE_CACHE_SCHEMA_STORAGE_BASE}_${uid}`;
const getLegacyLibraryWorkspacePayloadCacheKey = (uid: string) => `soridraw_suno_tracks_cache_${uid}`;

const isLibraryWorkspaceCacheSchemaCurrent = (uid: string): boolean => {
  if (!uid || typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(getLibraryWorkspaceCacheSchemaKey(uid)) === LIBRARY_WORKSPACE_CACHE_SCHEMA_VERSION;
  } catch {
    return false;
  }
};

const markLibraryWorkspaceCacheSchemaCurrent = (uid: string) => {
  if (!uid || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(getLibraryWorkspaceCacheSchemaKey(uid), LIBRARY_WORKSPACE_CACHE_SCHEMA_VERSION);
  } catch {}
};

const openLibraryWorkspaceCacheDb = (): Promise<IDBDatabase | null> => {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (libraryWorkspaceCacheDbPromise) return libraryWorkspaceCacheDbPromise;
  libraryWorkspaceCacheDbPromise = new Promise((resolve) => {
    let settled = false;
    const request = indexedDB.open(LIBRARY_WORKSPACE_CACHE_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(LIBRARY_WORKSPACE_CACHE_STORE)) {
        database.createObjectStore(LIBRARY_WORKSPACE_CACHE_STORE, { keyPath: 'uid' });
      }
    };
    request.onsuccess = () => {
      settled = true;
      const database = request.result;
      database.onversionchange = () => {
        database.close();
        libraryWorkspaceCacheDbPromise = null;
      };
      resolve(database);
    };
    request.onerror = () => {
      if (!settled) resolve(null);
    };
    request.onblocked = () => {
      if (!settled) resolve(null);
    };
  });
  return libraryWorkspaceCacheDbPromise;
};

const readLibraryWorkspaceTrackCacheFromIndexedDb = async (uid: string): Promise<any[] | null> => {
  if (!uid) return null;
  const database = await openLibraryWorkspaceCacheDb();
  if (!database) return null;
  try {
    return await new Promise<any[] | null>((resolve) => {
      const transaction = database.transaction(LIBRARY_WORKSPACE_CACHE_STORE, 'readonly');
      const request = transaction.objectStore(LIBRARY_WORKSPACE_CACHE_STORE).get(uid);
      request.onsuccess = () => {
        const record = request.result;
        resolve(record && Array.isArray(record.tracks) ? record.tracks : null);
      };
      request.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
};

const persistLibraryWorkspaceTrackCacheNow = async (uid: string, list: any[]): Promise<boolean> => {
  if (!uid) return false;
  const database = await openLibraryWorkspaceCacheDb();
  if (!database) return false;
  const safeList = Array.isArray(list) ? list : [];
  try {
    return await new Promise<boolean>((resolve) => {
      const transaction = database.transaction(LIBRARY_WORKSPACE_CACHE_STORE, 'readwrite');
      transaction.oncomplete = () => resolve(true);
      transaction.onerror = () => resolve(false);
      transaction.onabort = () => resolve(false);
      transaction.objectStore(LIBRARY_WORKSPACE_CACHE_STORE).put({
        uid,
        schemaVersion: LIBRARY_WORKSPACE_CACHE_SCHEMA_VERSION,
        tracks: safeList,
        savedAtMs: Date.now(),
      });
    });
  } catch {
    return false;
  }
};

const prepareLibraryWorkspaceCacheForUser = (uid: string): boolean => {
  if (!uid) return true;
  const schemaCurrent = isLibraryWorkspaceCacheSchemaCurrent(uid);
  if (!schemaCurrent) {
    libraryWorkspaceInMemoryCache.delete(uid);
    const pendingTimer = libraryWorkspaceCacheWriteTimers.get(uid);
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      libraryWorkspaceCacheWriteTimers.delete(uid);
    }
    if (typeof localStorage !== 'undefined') {
      try {
        // Old Library payloads were large JSON blobs in localStorage. They are
        // deliberately retired so a partial/quota-failed payload cannot return.
        localStorage.removeItem(getLegacyLibraryWorkspacePayloadCacheKey(uid));
        localStorage.removeItem(`soridraw_library_local_sync_version_v1_${uid}`);
      } catch (error) {
        console.warn('Library legacy cache invalidation failed:', error);
      }
    }
  }
  return !schemaCurrent;
};

const readLibraryWorkspaceTrackCache = (uid: string): any[] => {
  const cached = libraryWorkspaceInMemoryCache.get(uid);
  return Array.isArray(cached) ? cached : [];
};

const saveLibraryWorkspaceTrackCache = (uid: string, list: any[]) => {
  if (!uid) return;
  const safeList = Array.isArray(list) ? list : [];
  libraryWorkspaceInMemoryCache.set(uid, safeList);
  const pendingTimer = libraryWorkspaceCacheWriteTimers.get(uid);
  if (pendingTimer) clearTimeout(pendingTimer);
  const timer = setTimeout(() => {
    libraryWorkspaceCacheWriteTimers.delete(uid);
    void persistLibraryWorkspaceTrackCacheNow(uid, safeList).then((persisted) => {
      if (persisted) {
        markLibraryWorkspaceCacheSchemaCurrent(uid);
      } else {
        console.warn('Library IndexedDB cache write failed; schema remains unverified.');
      }
    });
  }, 500);
  libraryWorkspaceCacheWriteTimers.set(uid, timer);
};

const getLibraryWorkspaceTrackCreatedAtMs = (track: any): number => {
  const value = track?.createdAt;
  if (!value) return 0;
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (typeof value?.seconds === 'number') return value.seconds * 1000;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
};

// Old/new playlist order is based on already stored per-item timestamps only.
const getLibraryPlaylistItemAddedAtMs = (item: any): number => {
  const raw = item?.addedAt;
  if (!raw) return 0;
  if (typeof raw?.toMillis === 'function') return raw.toMillis();
  if (typeof raw?.seconds === 'number') return raw.seconds * 1000;
  if (typeof raw?._seconds === 'number') return raw._seconds * 1000;
  if (typeof raw?.toDate === 'function') return raw.toDate().getTime();
  if (typeof raw === 'number') return raw;
  if (typeof raw === 'string') {
    const result = new Date(raw).getTime();
    return Number.isFinite(result) ? result : 0;
  }
  return 0;
};

const mergeLibraryWorkspaceSessionTracks = (incoming: any[], previous: any[] = []): any[] => {
  const map = new Map<string, any>();
  (Array.isArray(previous) ? previous : []).forEach((track: any) => {
    const id = String(track?.id || '').trim();
    if (id) map.set(id, track);
  });
  (Array.isArray(incoming) ? incoming : []).forEach((track: any) => {
    const id = String(track?.id || '').trim();
    if (id) map.set(id, { ...(map.get(id) || {}), ...track });
  });
  return Array.from(map.values()).sort(
    (a: any, b: any) => getLibraryWorkspaceTrackCreatedAtMs(b) - getLibraryWorkspaceTrackCreatedAtMs(a)
  );
};

const mergeLibraryLatestBundleWithCache = (
  incoming: any[],
  previous: any[],
  cursorCreatedAtMs: number,
  hasMore: boolean,
): any[] => {
  const incomingIds = new Set((incoming || []).map((track: any) => String(track?.id || '')).filter(Boolean));
  const retained = (previous || []).filter((track: any) => {
    const id = String(track?.id || '');
    if (!id || incomingIds.has(id)) return false;
    const createdAtMs = getLibraryWorkspaceTrackCreatedAtMs(track);
    return cursorCreatedAtMs <= 0 || createdAtMs < cursorCreatedAtMs;
  });
  return mergeLibraryWorkspaceSessionTracks(incoming, retained);
};

const snapshotLibraryWorkspaceSession = (session: LibraryWorkspaceSession): LibraryWorkspaceSessionView => ({
  tracks: session.tracks,
  lastDoc: session.lastDoc,
  hasMore: session.hasMore,
  paginationFallback: session.paginationFallback,
  ready: session.ready,
});

const emitLibraryWorkspaceSession = (session: LibraryWorkspaceSession) => {
  const snapshot = snapshotLibraryWorkspaceSession(session);
  session.subscribers.forEach((listener) => {
    try {
      listener(snapshot);
    } catch (error) {
      console.warn('Library workspace subscriber failed:', error);
    }
  });
};

const stopLibraryWorkspaceSession = () => {
  const session = libraryWorkspaceSession;
  if (!session) return;
  try { session.unsubscribe?.(); } catch {}
  try { session.unsubscribeFallback?.(); } catch {}
  try { session.unsubscribeVersionSignal?.(); } catch {}
  session.unsubscribe = null;
  session.unsubscribeFallback = null;
  session.unsubscribeVersionSignal = null;
  session.subscribers.clear();
  libraryWorkspaceSession = null;
};

const ensureLibraryWorkspaceAuthGuard = () => {
  if (libraryWorkspaceAuthGuardStarted) return;
  libraryWorkspaceAuthGuardStarted = true;
  auth.onAuthStateChanged((currentUser) => {
    if (!libraryWorkspaceSession) return;
    if (!currentUser || currentUser.uid !== libraryWorkspaceSession.uid) {
      stopLibraryWorkspaceSession();
    }
  });
};

const startLibraryWorkspaceSession = (uid: string): LibraryWorkspaceSession => {
  ensureLibraryWorkspaceAuthGuard();
  if (libraryWorkspaceSession?.uid === uid && libraryWorkspaceSession.started) {
    return libraryWorkspaceSession;
  }
  if (libraryWorkspaceSession && libraryWorkspaceSession.uid !== uid) {
    stopLibraryWorkspaceSession();
  }

  const libraryCacheNeedsFullBootstrap = prepareLibraryWorkspaceCacheForUser(uid);
  const cachedTracks = readLibraryWorkspaceTrackCache(uid);
  const session: LibraryWorkspaceSession = {
    uid,
    tracks: cachedTracks,
    lastDoc: null,
    hasMore: false,
    paginationFallback: false,
    ready: cachedTracks.length > 0,
    started: true,
    unsubscribe: null,
    unsubscribeFallback: null,
    unsubscribeVersionSignal: null,
    subscribers: new Set(),
  };
  libraryWorkspaceSession = session;

  // 1051: Library workspace no longer owns a Firestore page bootstrap.
  // The shared server-authoritative Catalog is the only list source; durable cache is instant paint only.

  let libraryBundleReadInFlight = false;

  const readRemoteLibraryVersion = () => Number(
    (readUserProfileCache(uid) as any)?.syncVersions?.library || 0
  );

  const startLibraryBundleVerification = () => {
    if (libraryBundleReadInFlight) return;
    libraryBundleReadInFlight = true;
    try { session.unsubscribe?.(); } catch {}
    session.unsubscribe = null;
    session.unsubscribe = subscribeListBundle('library', uid, {
      onData: (bundle, meta) => {
        libraryBundleReadInFlight = false;
        const remoteVersion = Number((readUserProfileCache(uid) as any)?.syncVersions?.library || 0);
        const verifiedVersion = Math.max(
          remoteVersion,
          readLibraryBundleLocalSyncVersion(uid),
          Number(bundle.updatedAtMs || 0),
          1,
        );
        writeLibraryBundleLocalSyncVersion(uid, verifiedVersion);
        const list = Array.isArray(bundle.items) ? bundle.items : [];
        const isFullCatalogSnapshot = bundle.schemaVersion === 1001;
        session.tracks = isFullCatalogSnapshot
          ? mergeLibraryWorkspaceSessionTracks(list, [])
          : mergeLibraryLatestBundleWithCache(list, session.tracks, bundle.cursorCreatedAtMs, bundle.hasMore);
        session.lastDoc = null;
        session.hasMore = isFullCatalogSnapshot ? false : Boolean(bundle.hasMore);
        session.paginationFallback = false;
        session.ready = true;
        saveLibraryWorkspaceTrackCache(uid, session.tracks);
        markCacheDiagnostic('library', meta.fromCache ? 'CACHE' : 'SYNC', meta.fromCache ? 0 : 1);
        emitLibraryWorkspaceSession(session);
      },
      onMissing: (meta) => {
        libraryBundleReadInFlight = false;
        if (meta.fromCache) return;
        session.hasMore = false;
        session.paginationFallback = false;
        session.ready = true;
        emitLibraryWorkspaceSession(session);
      },
      onError: (error) => {
        libraryBundleReadInFlight = false;
        console.warn('Library Catalog unavailable; keeping local cache without Firestore paging.', error);
        session.hasMore = false;
        session.paginationFallback = false;
        session.ready = true;
        emitLibraryWorkspaceSession(session);
      },
    });
  };

  let libraryHydrationStarted = false;
  const hydrateLibraryWorkspaceCacheThenSync = async () => {
    if (libraryHydrationStarted) return;
    libraryHydrationStarted = true;

    if (!libraryCacheNeedsFullBootstrap) {
      const durableTracks = await readLibraryWorkspaceTrackCacheFromIndexedDb(uid);
      if (libraryWorkspaceSession !== session || session.uid !== uid) return;
      // [] is a valid durable zero-track cache. null means missing/corrupt cache.
      if (durableTracks !== null) {
        libraryWorkspaceInMemoryCache.set(uid, durableTracks);
        session.tracks = mergeLibraryWorkspaceSessionTracks(durableTracks, []);
        // Durable cache never manufactures a Firestore cursor or server-more state.
        session.lastDoc = null;
        session.hasMore = false;
        session.paginationFallback = false;
        session.ready = true;
        markCacheDiagnostic('library', 'CACHE', 0);
        emitLibraryWorkspaceSession(session);

        // 030: A durable Library cache that already has a local sync version must not
        // pay a background Catalog request on every normal page entry. The already-paid
        // users authority listener carries syncVersions.library. If that token later
        // advances, handleLibraryProfileVersion performs exactly one verification.
        const localVersion = readLibraryBundleLocalSyncVersion(uid);
        const remoteVersion = readRemoteLibraryVersion();
        const warmCacheIsCurrent = localVersion > 0 && (remoteVersion <= 0 || localVersion >= remoteVersion);
        if (warmCacheIsCurrent) return;

        // Missing version proof or a known newer remote version still uses one bounded
        // Catalog verification so first bootstrap and true cross-device changes remain safe.
        startLibraryBundleVerification();
        return;
      }
    }

    startLibraryBundleVerification();
  };

  const handleLibraryProfileVersion = (event: Event) => {
    const detail = (event as CustomEvent<{ uid?: string }>).detail;
    if (!detail || detail.uid !== uid) return;
    if (!session.ready) return;
    if (readRemoteLibraryVersion() > readLibraryBundleLocalSyncVersion(uid)) {
      startLibraryBundleVerification();
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener(USER_PROFILE_CACHE_EVENT, handleLibraryProfileVersion as EventListener);
    session.unsubscribeVersionSignal = () => {
      window.removeEventListener(USER_PROFILE_CACHE_EVENT, handleLibraryProfileVersion as EventListener);
    };
  }

  // Durable cache always gets first chance. Server is used only when the
  // UID cache is missing/outdated, or later when the profile version proves it changed.
  void hydrateLibraryWorkspaceCacheThenSync();


  return session;
};

const subscribeLibraryWorkspaceSession = (
  uid: string,
  listener: (state: LibraryWorkspaceSessionView) => void,
): (() => void) => {
  const session = startLibraryWorkspaceSession(uid);
  session.subscribers.add(listener);
  listener(snapshotLibraryWorkspaceSession(session));
  return () => {
    session.subscribers.delete(listener);
  };
};

const replaceLibraryWorkspaceSessionTracks = (uid: string, tracks: any[]) => {
  if (!libraryWorkspaceSession || libraryWorkspaceSession.uid !== uid) return;
  libraryWorkspaceSession.tracks = Array.isArray(tracks) ? tracks : [];
};

const mergeLibraryWorkspaceSessionPage = (
  uid: string,
  incoming: any[],
  lastDoc: any | null,
  hasMore: boolean,
) => {
  if (!libraryWorkspaceSession || libraryWorkspaceSession.uid !== uid) return;
  libraryWorkspaceSession.tracks = mergeLibraryWorkspaceSessionTracks(incoming, libraryWorkspaceSession.tracks);
  libraryWorkspaceSession.lastDoc = lastDoc;
  libraryWorkspaceSession.hasMore = hasMore;
  libraryWorkspaceSession.ready = true;
};

const readStoredSunoCredits = (uid?: string | null): { credits: number | null; updatedAt: number | null } => {
  try {
    const creditRaw = localStorage.getItem(scopedCreditStorageKey(SUNO_REMAINING_CREDITS_KEY, uid))
      || localStorage.getItem(SUNO_REMAINING_CREDITS_KEY)
      || '';
    const updatedRaw = localStorage.getItem(scopedCreditStorageKey(SUNO_REMAINING_CREDITS_UPDATED_AT_KEY, uid))
      || localStorage.getItem(SUNO_REMAINING_CREDITS_UPDATED_AT_KEY)
      || '';
    // A missing cache entry is unknown, not zero credits.
    const creditValue = String(creditRaw).trim() === '' ? NaN : Number(creditRaw);
    const updatedValue = Number(updatedRaw);
    return {
      credits: Number.isFinite(creditValue) && creditValue >= 0 ? creditValue : null,
      updatedAt: Number.isFinite(updatedValue) && updatedValue > 0 ? updatedValue : null,
    };
  } catch {
    return { credits: null, updatedAt: null };
  }
};

const getSharedPlayedKeys = (item: any): string[] => {
  const rawKeys = [
    item?.id,
    item?.sourceId,
    item?.trackId,
    item?.originalTrackId,
    item?.parentTrackId,
    item?.audioUrl,
    item?.streamAudioUrl,
    item?.audio_url,
    item?.title ? `title:${item.title}` : ''
  ];

  return Array.from(new Set(
    rawKeys
      .filter((value) => value !== undefined && value !== null && String(value).trim().length > 0)
      .map((value) => String(value).trim())
  ));
};

// SORIDRAW_LIBRARY_COLOR_DOT_MENU_CLEANUP_970
// SORIDRAW_LIBRARY_COLOR_PALETTE_LAYER_FIX_971
const COLOR_OPTIONS = [
  { value: 'gray', color: '#6b7280', label: '회색' },
  { value: 'red', color: '#ef4444', label: '빨강' },
  { value: 'orange', color: '#f97316', label: '주황' },
  { value: 'yellow', color: '#eab308', label: '노랑' },
  { value: 'green', color: '#22c55e', label: '초록' },
  { value: 'blue', color: '#3b82f6', label: '파랑' },
  { value: 'purple', color: '#a855f7', label: '보라' }
];
// Filter UI is six colors like Music Note; original saved orange remains valid.
const COLOR_FILTER_OPTIONS = COLOR_OPTIONS.filter((color) => color.value !== 'orange');

const getColorHex = (colorTag?: string | null) => {
  const found = COLOR_OPTIONS.find(c => c.value === colorTag);
  return found?.color || '#6b7280';
};

const cleanSunoTitlePart = (value: any): string => {
  return String(value || '')
    .replace(/^\[[^\]]+\]\s*/, '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .trim();
};

const formatSunoDisplayTitle = (rawTitle: any): string => {
  const raw = String(rawTitle || '').trim();
  if (!raw) return 'Untitled';

  const genreMatch = raw.match(/^\[([^\]]+)\]\s*/);
  const genre = genreMatch?.[1]?.trim() || '';
  let body = genreMatch ? raw.slice(genreMatch[0].length).trim() : raw;

  const quotedPair = body.match(/^['"]([^'"]+)['"]\s*[|│]\s*['"]([^'"]+)['"]$/);
  if (quotedPair) {
    const first = cleanSunoTitlePart(quotedPair[1]);
    const second = cleanSunoTitlePart(quotedPair[2]);
    return `${genre ? `[${genre}] ` : ''}'${first}' | '${second}'`;
  }

  const bodyWithoutOuterQuotes = body.replace(/^['"]+|['"]+$/g, '').trim();
  const parts = bodyWithoutOuterQuotes.split(/[|│]/).map(cleanSunoTitlePart).filter(Boolean);
  if (parts.length >= 2) {
    return `${genre ? `[${genre}] ` : ''}'${parts[0]}' | '${parts[1]}'`;
  }

  return `${genre ? `[${genre}] ` : ''}'${cleanSunoTitlePart(body) || 'Untitled'}'`;
};


type SunoTitleParts = {
  genre: string;
  title: string;
};

const splitSunoDisplayTitleParts = (rawTitle: any): SunoTitleParts => {
  const formatted = formatSunoDisplayTitle(rawTitle);
  const genreMatch = formatted.match(/^\[([^\]]+)\]\s*/);
  const genre = genreMatch ? `[${genreMatch[1].trim()}]` : '';
  const title = genreMatch ? formatted.slice(genreMatch[0].length).trim() : formatted.trim();

  return {
    genre,
    title: title || 'Untitled',
  };
};


function AnimatedTrackPlayButton({
  imageUrl,
  isActive,
  isPlaying,
  onClick,
  disabled,
  durationLabel,
  unavailable = false,
}: {
  imageUrl?: string | null;
  isActive: boolean;
  isPlaying: boolean;
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void | Promise<void>;
  disabled?: boolean;
  durationLabel?: string;
  unavailable?: boolean;
}) {
  const isNowPlaying = isActive && isPlaying;
  const [imageLoadFailed, setImageLoadFailed] = React.useState(false);

  React.useEffect(() => {
    setImageLoadFailed(false);
  }, [imageUrl]);

  const shouldUseImage = Boolean(imageUrl && !imageLoadFailed);

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`relative w-12 h-12 md:w-14 md:h-14 shrink-0 rounded-full overflow-hidden flex items-center justify-center transition-all border border-black/20 ${
        unavailable
          ? 'opacity-50 cursor-not-allowed text-white/20'
          : isNowPlaying
            ? 'ring-[3px] ring-[#A98BFF]/20 shadow-[0_12px_30px_rgba(169,139,255,0.22)] scale-[1.03]'
            : isActive
              ? 'ring-2 ring-[#A98BFF]/45'
              : 'hover:ring-2 hover:ring-[#A98BFF]/35 group-hover:scale-[1.03]'
      }`}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-[#A98BFF]/10 via-[#A98BFF]/6 to-white/[0.03]" />
      {shouldUseImage ? (
        <img
          src={imageUrl || ''}
          alt=""
          className="absolute inset-0 w-full h-full object-cover"
          loading="lazy"
          onError={() => setImageLoadFailed(true)}
        />
      ) : null}

      {isNowPlaying && <div className="pointer-events-none absolute inset-0 rounded-full suno-playing-ring" />}
      {isNowPlaying && <div className="pointer-events-none absolute inset-[2px] rounded-full border border-[#A98BFF]/22 shadow-[0_0_18px_rgba(169,139,255,0.20)]" />}

      <div className={`absolute inset-0 transition-colors ${isNowPlaying ? 'bg-black/30' : 'bg-black/45 group-hover:bg-black/35'}`} />

      <div className="relative z-10 flex items-center justify-center text-white drop-shadow">
        {isNowPlaying ? (
          <span className="suno-icon-stack is-playing" aria-hidden="true">
            <span className="suno-icon-pause">
              <span className="suno-icon-pause-bar" />
              <span className="suno-icon-pause-bar" />
            </span>
            <span className="suno-icon-wave">
              {[0, 1, 2, 3].map((bar) => (
                <span
                  key={bar}
                  className="suno-icon-wave-bar"
                  style={{ animationDelay: `${bar * 0.12}s` }}
                />
              ))}
            </span>
          </span>
        ) : (
          <Play className="w-5 h-5 md:w-6 md:h-6 fill-white ml-0.5" />
        )}
      </div>

      {durationLabel && (
        <span className="absolute right-0.5 bottom-0.5 z-10 rounded-full bg-black/70 px-1.5 py-0.5 text-[9px] md:text-[10px] font-bold leading-none text-white shadow-sm border border-black/20 tabular-nums">
          {durationLabel}
        </span>
      )}
    </button>
  );
}

// SORIDRAW_EXPLORE_8C_STALE_LIBRARY_RECOVERY_950
// SORIDRAW_EXPLORE_8C_STATUS_SYNC_951
// SORIDRAW_LIBRARY_ORPHAN_STATUS_FINAL_952
// SORIDRAW_LIBRARY_PLAYBACK_DELETE_CONSISTENCY_954
// SORIDRAW_LIBRARY_PLAYED_WRITE_DEDUPE_973
export default function SunoLibraryPage({ appUser = null }: { appUser?: any } = {}) {
  useEffect(() => () => {
    void flushSoridrawPageSync(auth.currentUser, 'library-exit')
      .catch((error) => console.warn('[081] Library page sync pending:', error));
  }, []);
  const navigate = useNavigate();
  const [studioWorkspaceHeroHost, setStudioWorkspaceHeroHost] = useState<HTMLElement | null>(null);
  const isStudioDesktopViewport = useMediaQuery('(min-width: 1100px)');

  useLayoutEffect(() => {
    const syncStudioWorkspaceHeroHost = () => {
      const root = document.documentElement;
      // 462: keep the active right-page masthead in the real result-pane
      // scroller even when the builder is collapsed into result fullscreen.
      // Split and one-pane result views now share one masthead owner/geometry.
      const usePaneMasthead = isStudioDesktopViewport
        && root.dataset.soridrawTheme === 'studio-black'
        && root.dataset.soridrawResultCollapsed !== 'true';
      const paneHost = usePaneMasthead
        ? document.getElementById('soridraw-studio-result-pane-masthead-host')
        : null;
      const legacyHost = isStudioDesktopViewport
        ? document.getElementById('soridraw-studio-workspace-hero-host')
        : null;
      setStudioWorkspaceHeroHost(paneHost || legacyHost);
    };

    syncStudioWorkspaceHeroHost();
    window.addEventListener('soridraw-theme-change', syncStudioWorkspaceHeroHost as EventListener);
    window.addEventListener('soridraw-studio-pane-collapse-change', syncStudioWorkspaceHeroHost as EventListener);
    return () => {
      window.removeEventListener('soridraw-theme-change', syncStudioWorkspaceHeroHost as EventListener);
      window.removeEventListener('soridraw-studio-pane-collapse-change', syncStudioWorkspaceHeroHost as EventListener);
    };
  }, [isStudioDesktopViewport]);

  const { pathname, search } = useLocation();
  const sharedTrackId = new URLSearchParams(search).get('track');
  const isSharedView = Boolean(sharedTrackId);
  const renderedWorkspaceUidRef = useRef<string | null>(
    (auth.currentUser || appUser)?.uid || null,
  );
  const [tracks, setTracks] = useState<any[]>(() => {
    const uid = renderedWorkspaceUidRef.current;
    if (!uid || isSharedView) return [];
    return libraryWorkspaceSession?.uid === uid
      ? libraryWorkspaceSession.tracks
      : readLibraryWorkspaceTrackCache(uid);
  });
  // Local-only lookup: playlist search can reuse lyrics/keywords already loaded
  // in the user's workspace without a Firestore scan or per-result request.
  const playlistSearchTrackById = useMemo(() => {
    const index = new Map<string, any>();
    for (const track of tracks) {
      for (const raw of [track?.id, track?.trackId, track?.sourceId]) {
        const id = String(raw || '').trim();
        if (id && !index.has(id)) index.set(id, track);
      }
    }
    return index;
  }, [tracks]);
  const [loading, setLoading] = useState(() => {
    const uid = renderedWorkspaceUidRef.current;
    return isSharedView || !uid || (tracks.length === 0
      && !(libraryWorkspaceSession?.uid === uid && libraryWorkspaceSession.ready));
  });
  const [statusChecking, setStatusChecking] = useState<string | null>(null);
  const [user, setUser] = useState<any>(() => appUser || auth.currentUser);
  const [remainingCredits, setRemainingCredits] = useState<number | null>(() => readStoredSunoCredits(auth.currentUser?.uid).credits);
  const [remainingCreditsUpdatedAt, setRemainingCreditsUpdatedAt] = useState<number | null>(() => readStoredSunoCredits(auth.currentUser?.uid).updatedAt);
  const [isSharedOwner, setIsSharedOwner] = useState(false);
  const [sharedTrackLoading, setSharedTrackLoading] = useState(false);
  const [sharedError, setSharedError] = useState(false);
  const [showKakaoWarning, setShowKakaoWarning] = useState(false);
  
  const [libraryViewMode, setLibraryViewMode] = useState<"workspace" | "playlist" | "sharedPlaylist">("workspace");
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [selectedNormalPlaylistId, setSelectedNormalPlaylistId] = useState<string | null>(null);
  const [selectedSharedPlaylistId, setSelectedSharedPlaylistId] = useState<string | null>(null);
  const [activePlaylistSection, setActivePlaylistSection] = useState<'normal' | 'shared'>('normal');
  const [playlistDragging, setPlaylistDragging] = useState<{ section: 'normal' | 'shared'; playlistId: string } | null>(null);
  const playlistButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const playlistBarRefs = useRef<Record<'normal' | 'shared', HTMLDivElement | null>>({ normal: null, shared: null });
  const playlistPressTimerRef = useRef<number | null>(null);
  const playlistDragRef = useRef<{
    section: 'normal' | 'shared';
    playlistId: string;
    pointerId: number;
    startX: number;
    startY: number;
    active: boolean;
    moved: boolean;
    originalIds: string;
    originalOrders: Record<string, number>;
    target?: HTMLButtonElement | null;
    windowMoveHandler?: (event: PointerEvent) => void;
    windowEndHandler?: (event: PointerEvent) => void;
    windowTouchMoveHandler?: (event: TouchEvent) => void;
    windowTouchEndHandler?: (event: TouchEvent) => void;
  } | null>(null);
  const playlistSuppressClickRef = useRef<string | null>(null);
  const playlistsRef = useRef<Playlist[]>([]);
  const playlistListCacheVersionRef = useRef(0);
  const playlistListRefreshInFlightRef = useRef<Promise<void> | null>(null);
  const activePlaylistId = activePlaylistSection === 'normal' ? selectedNormalPlaylistId : selectedSharedPlaylistId;
  const [playlistItems, setPlaylistItems] = useState<PlaylistItem[]>([]);
  const loadedPlaylistItemsSnapshotRef = useRef<{ playlistId: string; itemIds: string[] } | null>(null);
  const [playlistVisibleCount, setPlaylistVisibleCount] = useState(WORKSPACE_PAGE_SIZE);
  const [loadingPlaylistItems, setLoadingPlaylistItems] = useState(false);
  const [playlistSortMode, setPlaylistSortMode] = useState<'added' | 'genre' | 'custom'>('added');
  const [playlistMenuFilter, setPlaylistMenuFilter] = useState<'all' | 'latest' | 'oldest' | 'favorite' | 'public'>('all');
  const [playlistVisibilityFilter, setPlaylistVisibilityFilter] = useState<'all' | 'public' | 'private'>('all');
  const [playlistColorFilter, setPlaylistColorFilter] = useState<string>('all');
  const [playlistSearchTerm, setPlaylistSearchTerm] = useState(() => readLibrarySearchSession(LIBRARY_PLAYLIST_SEARCH_SESSION_KEY));
  const deferredPlaylistSearchTerm = useDeferredValue(playlistSearchTerm);
  const [workspaceColorFilter, setWorkspaceColorFilter] = useState<string>('all');
  const [workspaceLocalColorMap, setWorkspaceLocalColorMap] = useState<Record<string, string>>({});
  const [libraryColorHydratedUid, setLibraryColorHydratedUid] = useState<string | null>(null);
  const [playlistLocalColorMap, setPlaylistLocalColorMap] = useState<Record<string, string>>({});
  const [libraryColorSyncTick, setLibraryColorSyncTick] = useState(0);
  const [isLibraryAdminUser, setIsLibraryAdminUser] = useState(false);
  const pendingWorkspaceColorKeysRef = React.useRef<Set<string>>(new Set());
  const pendingPlaylistColorKeysRef = React.useRef<Set<string>>(new Set());
  const workspaceLocalColorMapRef = React.useRef<Record<string, string>>({});
  const playlistLocalColorMapRef = React.useRef<Record<string, string>>({});
  const libraryColorsAutoSyncingRef = React.useRef(false);
  const libraryColorAutoSaveTimerRef = React.useRef<ReturnType<typeof setTimeout>|null>(null);
  const libraryColorAutoRetryRef = React.useRef(0);
  const remoteWorkspaceColorRef = React.useRef<Map<string,{color:string;version:number}>>(new Map());
  const remotePlaylistColorRef = React.useRef<Map<string,{color:string;version:number}>>(new Map());
  const workspaceLocalColorHoldRef = React.useRef<Map<string,string>>(new Map());
  const playlistLocalColorHoldRef = React.useRef<Map<string,string>>(new Map());
  const libraryUserRef = React.useRef(user);
  const libraryNextSongClickRef = useRef(0);
  useLayoutEffect(() => () => { libraryNextSongClickRef.current += 1; }, []);
  
  const [likesCache, setLikesCache] = useState<Record<string, { likeCount: number, likedByMe: boolean }>>({});
  const [sharedStatusCache, setSharedStatusCache] = useState<Record<string, { isPublic: boolean, checkedAt: number }>>({});
  const [userNameMap, setUserNameMap] = useState<Record<string, string>>({});
  const [shareCreatorNameMap, setShareCreatorNameMap] = useState<Record<string, string>>({});
  const [sharedPlayedMap, setSharedPlayedMap] = useState<Record<string, string>>({});

  useEffect(() => {
    if (appUser) {
      setUser(appUser);
    }
  }, [appUser?.uid]);

  useEffect(() => {
    const readCachedCredits = () => {
      const currentUid = (appUser || auth.currentUser || user)?.uid;
      const cached = readStoredSunoCredits(currentUid);
      setRemainingCredits(cached.credits);
      setRemainingCreditsUpdatedAt(cached.updatedAt);
    };

    const handleUpdate = (event?: Event) => {
      const customEvent = event as CustomEvent<{ remainingCredits?: number | null; updatedAt?: number | null }>;
      if (customEvent?.detail && Object.prototype.hasOwnProperty.call(customEvent.detail, 'remainingCredits')) {
        const nextCredits = customEvent.detail.remainingCredits;
        const nextUpdatedAt = customEvent.detail.updatedAt;
        setRemainingCredits(typeof nextCredits === 'number' && Number.isFinite(nextCredits) && nextCredits >= 0 ? nextCredits : null);
        setRemainingCreditsUpdatedAt(typeof nextUpdatedAt === 'number' && Number.isFinite(nextUpdatedAt) && nextUpdatedAt > 0 ? nextUpdatedAt : null);
        return;
      }
      readCachedCredits();
    };

    readCachedCredits();
    window.addEventListener('storage', handleUpdate as EventListener);
    window.addEventListener('soridraw:suno-credits-updated', handleUpdate as EventListener);
    return () => {
      window.removeEventListener('storage', handleUpdate as EventListener);
      window.removeEventListener('soridraw:suno-credits-updated', handleUpdate as EventListener);
    };
  }, [appUser, user]);

  const formatCreditCheckedAt = (value: number | null) => {
    if (!value) return '';
    try {
      return new Date(value).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  const handleCreditShortcutClick = () => {
    navigate('/my-page?section=music-api');
  };

  useEffect(() => {
    let cancelled = false;
    const loadAdminRole = async () => {
      if (!user?.uid) {
        if (!cancelled) setIsLibraryAdminUser(false);
        return;
      }
      const cachedProfile = readUserProfileCache(user.uid);
      if (cachedProfile) {
        if (!cancelled) setIsLibraryAdminUser(cachedProfile.role === 'admin');
        return;
      }
      try {
        const snap = await getDoc(doc(db, 'users', user.uid));
        if (!cancelled) {
          const data: any | null = snap.exists() ? { uid: user.uid, ...snap.data() } : null;
          if (data) writeUserProfileCache(user.uid, data);
          setIsLibraryAdminUser(Boolean(data && data.role === 'admin'));
        }
      } catch (error) {
        console.warn('library admin role check failed', error);
        if (!cancelled) setIsLibraryAdminUser(false);
      }
    };
    loadAdminRole();
    return () => { cancelled = true; };
  }, [user?.uid]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SHARED_PLAYED_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') setSharedPlayedMap(parsed);
      }
    } catch (error) {
      console.warn('load shared playlist played map failed:', error);
    }
  }, []);

  useLayoutEffect(() => {
    try {
      const loadedWorkspaceMap = readLocalColorMap('soridraw.library.workspaceColorTags');
      const loadedPlaylistMap = readLocalColorMap('soridraw.library.playlistColorTags');
      const workspaceNext = { ...loadedWorkspaceMap };
      const playlistNext = { ...loadedPlaylistMap };
      pendingWorkspaceColorKeysRef.current.clear();
      pendingPlaylistColorKeysRef.current.clear();
      remoteWorkspaceColorRef.current.clear();
      remotePlaylistColorRef.current.clear();
      workspaceLocalColorHoldRef.current.clear();
      playlistLocalColorHoldRef.current.clear();
      // Rehydrate only explicit per-UID color receipts, never a guessed gray
      // from a missing old Catalog field or the cumulative CACHE LIVE counter.
      const receipts=readLibraryColorReceipts(user?.uid||'');
      for(const [key,receipt] of Object.entries(receipts)){
        if(key.startsWith('workspace:')){
          remoteWorkspaceColorRef.current.set(key,{color:receipt.color,version:receipt.source==='local'?0:receipt.version});
          workspaceNext[key]=receipt.color;
        }else if(key.startsWith('playlist:')){
          remotePlaylistColorRef.current.set(key,{color:receipt.color,version:receipt.source==='local'?0:receipt.version});
          playlistNext[key]=receipt.color;
        }
      }
      for (const entry of user?.uid ? listColorPending(user.uid, 'workspace') : []) {
        pendingWorkspaceColorKeysRef.current.add(entry.key);
        workspaceNext[entry.key] = entry.color;
        workspaceLocalColorHoldRef.current.set(entry.key,entry.color);
      }
      for (const entry of user?.uid ? listColorPending(user.uid, 'playlist') : []) {
        pendingPlaylistColorKeysRef.current.add(entry.key);
        playlistNext[entry.key] = entry.color;
        playlistLocalColorHoldRef.current.set(entry.key,entry.color);
      }
      setWorkspaceLocalColorMap(workspaceNext);
      setPlaylistLocalColorMap(playlistNext);
      workspaceLocalColorMapRef.current = workspaceNext;
      playlistLocalColorMapRef.current = playlistNext;
      setLibraryColorHydratedUid(user?.uid || 'anonymous');
    } catch (error) {
      console.warn('load library color map failed:', error);
    }
  }, [user?.uid]);

  useEffect(() => {
    workspaceLocalColorMapRef.current = workspaceLocalColorMap;
  }, [workspaceLocalColorMap]);

  useEffect(() => {
    playlistLocalColorMapRef.current = playlistLocalColorMap;
  }, [playlistLocalColorMap]);

  useEffect(() => {
    libraryUserRef.current = user;
  }, [user]);

  // Live color is a UID-owned RTDB preview, not an additional canonical write.
  useEffect(() => {
    const onRemoteColor = (event: Event) => {
      const detail=(event as CustomEvent<{uid?:string;version?:number;changes?:Array<{scope:string;key:string;color:string}>}>).detail;
      if (!user?.uid || detail?.uid !== user.uid || !Array.isArray(detail.changes)) return;
      const version=Number(detail.version||0);
      const workspace={...workspaceLocalColorMapRef.current};
      const playlist={...playlistLocalColorMapRef.current};
      let workspaceChanged=false, playlistChanged=false;
      for (const change of detail.changes) {
        if (!change.key || !COLOR_OPTIONS.some(c=>c.value===change.color)) continue;
        if (change.scope==='workspace' && !pendingWorkspaceColorKeysRef.current.has(change.key)
          && version>Number(remoteWorkspaceColorRef.current.get(change.key)?.version||0)) {
          workspaceLocalColorHoldRef.current.delete(change.key);
          remoteWorkspaceColorRef.current.set(change.key,{color:change.color,version});
          workspace[change.key]=change.color;
          workspaceChanged=true;
        }
        if (change.scope==='playlist' && !pendingPlaylistColorKeysRef.current.has(change.key)
          && version>Number(remotePlaylistColorRef.current.get(change.key)?.version||0)) {
          playlistLocalColorHoldRef.current.delete(change.key);
          remotePlaylistColorRef.current.set(change.key,{color:change.color,version});
          playlist[change.key]=change.color;
          playlistChanged=true;
        }
      }
      if (workspaceChanged) {workspaceLocalColorMapRef.current=workspace;setWorkspaceLocalColorMap(workspace);}
      if (playlistChanged) {playlistLocalColorMapRef.current=playlist;setPlaylistLocalColorMap(playlist);}
      if (workspaceChanged || playlistChanged) setLibraryColorSyncTick(tick => tick + 1);
      // A later explicit click replaces this color. Never expire live state
      // after two minutes and accidentally show a stale cached Catalog.
    };
    window.addEventListener(COLOR_SELECTION_SYNC_EVENT,onRemoteColor as EventListener);
    return()=>window.removeEventListener(COLOR_SELECTION_SYNC_EVENT,onRemoteColor as EventListener);
  }, [user?.uid]);

  useEffect(()=>{
    const onConfirmed=(event:Event)=>{
      const detail=(event as CustomEvent<{uid?:string;keys?:string[]}>).detail;
      if(!user?.uid || detail?.uid!==user.uid || !Array.isArray(detail.keys))return;
      let workspace=false,playlist=false;
      for(const key of detail.keys){
        if (key.startsWith('workspace:') && !pendingWorkspaceColorKeysRef.current.has(key)) {
          remoteWorkspaceColorRef.current.delete(key);
          workspaceLocalColorHoldRef.current.delete(key);
          workspace = true;
        }
        if (key.startsWith('playlist:') && !pendingPlaylistColorKeysRef.current.has(key)) {
          remotePlaylistColorRef.current.delete(key);
          playlistLocalColorHoldRef.current.delete(key);
          playlist = true;
        }
      }
      if(workspace)setWorkspaceLocalColorMap(prev=>({...prev}));
      if(playlist)setPlaylistLocalColorMap(prev=>({...prev}));
    };
    window.addEventListener(LIBRARY_COLOR_RECEIPT_CONFIRMED_EVENT,onConfirmed as EventListener);
    return()=>window.removeEventListener(LIBRARY_COLOR_RECEIPT_CONFIRMED_EVENT,onConfirmed as EventListener);
  },[user?.uid]);

  // 906: route hydration/remount is cache-only. Do not mirror the visible
  // tracks state back to Firestore merely because the Library page mounted.

  useEffect(() => {
    if (libraryColorHydratedUid !== (user?.uid || 'anonymous')) return;
    writeLocalColorMap('soridraw.library.workspaceColorTags', workspaceLocalColorMap);
  }, [workspaceLocalColorMap, libraryColorHydratedUid, user?.uid]);

  useEffect(() => {
    const applyRecoveredColors = (event: Event) => {
      const detail = (event as CustomEvent<{uid?:string; baseKey?:string}>).detail;
      if (!user?.uid || detail?.uid !== user.uid ||
        detail.baseKey !== 'soridraw.library.workspaceColorTags') return;
      const recovered = readLocalColorMap('soridraw.library.workspaceColorTags');
      setWorkspaceLocalColorMap(previous => {
        let next: Record<string,string> | null = null;
        for (const [key, color] of Object.entries(recovered)) {
          if (pendingWorkspaceColorKeysRef.current.has(key) ||
            !COLOR_OPTIONS.some(option => option.value === color) ||
            Object.prototype.hasOwnProperty.call(previous, key)) continue;
          if (!next) next = { ...previous };
          next[key] = color;
        }
        return next || previous;
      });
    };
    window.addEventListener(SORIDRAW_COLOR_LOCAL_RECOVERY_EVENT, applyRecoveredColors);
    return () => window.removeEventListener(SORIDRAW_COLOR_LOCAL_RECOVERY_EVENT, applyRecoveredColors);
  }, [user?.uid]);

  useEffect(() => {
    if (libraryColorHydratedUid !== (user?.uid || 'anonymous')) return;
    writeLocalColorMap('soridraw.library.playlistColorTags', playlistLocalColorMap);
  }, [playlistLocalColorMap, libraryColorHydratedUid, user?.uid]);

  useEffect(() => {
    const uid = user?.uid;
    if (!uid || libraryColorHydratedUid !== uid || isSharedView) return;
    const confirmed = confirmMatchingLibraryWorkspaceReceipts(uid, tracks, pendingWorkspaceColorKeysRef.current);
    if (confirmed.length) window.dispatchEvent(new CustomEvent(LIBRARY_COLOR_RECEIPT_CONFIRMED_EVENT, {
      detail: { uid, keys: confirmed },
    }));
    const authoritative = new Map<string, string>();
    for (const track of tracks || []) {
      const trackId = track?.id || track?.trackId;
      if (!trackId) continue;
      for (const field of ['colorTags', 'favoriteColorTags']) {
        const source = track?.[field];
        // A Catalog version that does not project these keys does not have
        // permission to clear a previously retained local color.
        if (!source || typeof source !== 'object' || Array.isArray(source)) continue;
        for (const [idx, value] of Object.entries(source)) {
          authoritative.set(`workspace:${field}:${trackId}:${idx}`,
            value && value !== 'gray' ? String(value) : 'gray');
        }
      }
    }
    if (!authoritative.size) return;
    setWorkspaceLocalColorMap(prev => {
      let next: Record<string, string> | null = null;
      for (const [key, value] of authoritative) {
        if (pendingWorkspaceColorKeysRef.current.has(key)
          || remoteWorkspaceColorRef.current.has(key)) continue;
        if (prev[key] === value) continue;
        if (!next) next = { ...prev };
        next[key] = value;
      }
      return next || prev;
    });
  }, [tracks, libraryColorHydratedUid, user?.uid, isSharedView, libraryColorSyncTick]);

  useEffect(() => {
    const uid = user?.uid;
    if (!uid || libraryColorHydratedUid !== uid || isSharedView || !activePlaylistId
      || loadedPlaylistItemsSnapshotRef.current?.playlistId !== activePlaylistId) return;
    const confirmed = confirmMatchingLibraryPlaylistReceipts(
      uid, activePlaylistId, playlistItems, pendingPlaylistColorKeysRef.current,
    );
    if (confirmed.length) window.dispatchEvent(new CustomEvent(LIBRARY_COLOR_RECEIPT_CONFIRMED_EVENT, {
      detail: { uid, keys: confirmed },
    }));
    const authoritative = new Map<string, string>();
    const active = activePlaylistId || 'unknown';
    for (const item of playlistItems || []) {
      const playlistId = (item as any)?.playlistId || active;
      const itemId = (item as any)?.id;
      if (!itemId || playlistId === 'unknown') continue;
      // A missing colorTag is an unknown old-client summary, NOT gray.
      if (!Object.prototype.hasOwnProperty.call(item, 'colorTag')) continue;
      const color = (item as any).colorTag;
      authoritative.set(`playlist:${playlistId}:${itemId}`,
        color && color !== 'gray' ? String(color) : 'gray');
    }
    if (!authoritative.size) return;
    setPlaylistLocalColorMap(prev => {
      let next: Record<string, string> | null = null;
      for (const [key, value] of authoritative) {
        if (pendingPlaylistColorKeysRef.current.has(key)
          || remotePlaylistColorRef.current.has(key)) continue;
        if (prev[key] === value) continue;
        if (!next) next = { ...prev };
        next[key] = value;
      }
      return next || prev;
    });
  }, [playlistItems, activePlaylistId, libraryColorHydratedUid, user?.uid, isSharedView, libraryColorSyncTick]);

  const [renameModalArgs, setRenameModalArgs] = useState<{
    type: 'normal' | 'shared';
    newTitle: string;
    playlist?: Playlist;
  } | null>(null);
  const [playlistFolderDeleteReady, setPlaylistFolderDeleteReady] = useState(false);
  const [folderEditorBusy, setFolderEditorBusy] = useState(false);
  const folderEditorBusyRef = useRef(false);
  const [mobileLibraryEditKey, setMobileLibraryEditKey] = useState<string | null>(null);
  useEffect(() => {
    const onOutsideFolderTap = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest('.soridraw-library-folder-button')) return;
      setMobileLibraryEditKey(null);
    };
    document.addEventListener('pointerdown', onOutsideFolderTap, true);
    return () => document.removeEventListener('pointerdown', onOutsideFolderTap, true);
  }, []);
  const [moveModalArgs, setMoveModalArgs] = useState<{ item: PlaylistItem } | null>(null);
  type PlaylistSaveTarget = { group: any; item: any; audioUrl: string; idx: number };
  const [playlistSavePicker, setPlaylistSavePicker] = useState<{ isShared: boolean; targets: PlaylistSaveTarget[]; playlists: Playlist[] } | null>(null);
  const [playlistSaveTargetIds, setPlaylistSaveTargetIds] = useState<string[]>([]);
  const [playlistSaveBusy, setPlaylistSaveBusy] = useState(false);
  const playlistSaveBusyRef = useRef(false);
  const [playlistSaveCreateTitle, setPlaylistSaveCreateTitle] = useState<string | null>(null);

  const isKakaoInAppBrowser = /KAKAOTALK/i.test(navigator.userAgent || '');

  useEffect(() => {
    const handleGlobalClick = () => {
      setActiveMenuState(null);
      setActivePlaylistItemMenu(null);
      setActiveColorMenu(null);
      setBulkMenuState(null);
    };
    document.addEventListener('click', handleGlobalClick);
    return () => document.removeEventListener('click', handleGlobalClick);
  }, []);

  // UI States
  const [searchTerm, setSearchTerm] = useState(() => readLibrarySearchSession(LIBRARY_WORKSPACE_SEARCH_SESSION_KEY));
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [isLibrarySearchFocused, setIsLibrarySearchFocused] = useState(false);
  const [isLibrarySearchCollapsed, setIsLibrarySearchCollapsed] = useState(false);
  const librarySearchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    writeLibrarySearchSession(LIBRARY_WORKSPACE_SEARCH_SESSION_KEY, searchTerm);
  }, [searchTerm]);

  useEffect(() => {
    writeLibrarySearchSession(LIBRARY_PLAYLIST_SEARCH_SESSION_KEY, playlistSearchTerm);
  }, [playlistSearchTerm]);
  const [filter, setFilter] = useState<'all' | 'completed' | 'favorite' | 'public' | 'private' | 'trash'>('all');
  const [workspaceSortMode, setWorkspaceSortMode] = useState<'default' | 'latest' | 'oldest'>('default');
  const [showLibraryFilterPopup, setShowLibraryFilterPopup] = useState(false);
  const libraryFilterPopupRef = useRef<HTMLDivElement | null>(null);
  const libraryFilterBackArmedRef = useRef(false);
  const libraryFilterBackReleaseRef = useRef(false);
  const toggleLibraryFilterPopup = () => {
    if (showLibraryFilterPopup) {
      setShowLibraryFilterPopup(false);
      return;
    }
    if (!libraryFilterBackArmedRef.current) {
      window.history.pushState(
        { ...window.history.state, soridrawFilterPopup: 'library' },
        '', window.location.href,
      );
      libraryFilterBackArmedRef.current = true;
    }
    setShowLibraryFilterPopup(true);
  };
  useEffect(() => {
    if (showLibraryFilterPopup || !libraryFilterBackArmedRef.current) return;
    if (window.history.state?.soridrawFilterPopup === 'library') {
      libraryFilterBackReleaseRef.current = true;
      window.history.back();
    }
    libraryFilterBackArmedRef.current = false;
  }, [showLibraryFilterPopup]);
  useEffect(() => {
    const onFilterBack = (event: PopStateEvent) => {
      // A confirmation owns its exact return entry ahead of filter Back.
      if (getClosedPlaylistConfirmTraversal() || (window.history.state?.soridrawPlaylistConfirmReturnToken
        && [playlistConfirmHistoryRef.current, playlistConfirmRetiredRef.current].some(owner =>
          owner?.url === window.location.href
          && owner.returnToken === window.history.state?.soridrawPlaylistConfirmReturnToken))) return;
      if (libraryFilterBackReleaseRef.current) {
        libraryFilterBackReleaseRef.current = false;
        event.stopImmediatePropagation();
        if (librarySearchReleaseAfterFilterRef.current) releaseLibrarySearchBack();
        return;
      }
      if (!libraryFilterBackArmedRef.current
        || window.history.state?.soridrawFilterPopup === 'library') return;
      libraryFilterBackArmedRef.current = false;
      setShowLibraryFilterPopup(false);
      event.stopImmediatePropagation();
      if (librarySearchReleaseAfterFilterRef.current) releaseLibrarySearchBack();
    };
    const onFilterEscape = (event: KeyboardEvent) => {
      if (playlistConfirmClosingRef.current || (playlistConfirmHistoryRef.current?.token
        && window.history.state?.soridrawPlaylistConfirmToken === playlistConfirmHistoryRef.current.token)) return;
      if (event.key !== 'Escape' || !libraryFilterBackArmedRef.current) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setShowLibraryFilterPopup(false);
    };
    window.addEventListener('popstate', onFilterBack, true);
    window.addEventListener('keydown', onFilterEscape, true);
    return () => {
      window.removeEventListener('popstate', onFilterBack, true);
      window.removeEventListener('keydown', onFilterEscape, true);
    };
  }, []);
  const [workspaceVisibleCount, setWorkspaceVisibleCount] = useState(WORKSPACE_PAGE_SIZE);
  const [hasMoreWorkspaceServerTracks, setHasMoreWorkspaceServerTracks] = useState(false);
  const [isLoadingMoreWorkspaceTracks, setIsLoadingMoreWorkspaceTracks] = useState(false);
  const workspaceLastTrackDocRef = useRef<any>(null);
  const workspacePaginationFallbackRef = useRef(false);
  const [showWorkspaceMoreTooltip, setShowWorkspaceMoreTooltip] = useState(false);

  useEffect(() => {
    const handleLibraryFilterOutside = (event: MouseEvent) => {
      if (libraryFilterPopupRef.current && !libraryFilterPopupRef.current.contains(event.target as Node)) {
        setShowLibraryFilterPopup(false);
      }
    };
    // The menu stays open at rest; scroll, resize and click-away dismiss it.
    const closeOnMotion = (event: Event) => {
      if (event.target instanceof Node && libraryFilterPopupRef.current?.contains(event.target)) return;
      setShowLibraryFilterPopup(false);
    };
    document.addEventListener('mousedown', handleLibraryFilterOutside);
    window.addEventListener('scroll', closeOnMotion, true);
    window.addEventListener('resize', closeOnMotion);
    return () => {
      document.removeEventListener('mousedown', handleLibraryFilterOutside);
      window.removeEventListener('scroll', closeOnMotion, true);
      window.removeEventListener('resize', closeOnMotion);
    };
  }, []);

  useEffect(() => {
    setShowLibraryFilterPopup(false);
  }, [libraryViewMode]);

  useEffect(() => {
    if (libraryViewMode === 'workspace') {
      setWorkspaceVisibleCount(WORKSPACE_PAGE_SIZE);
    }
  }, [libraryViewMode, deferredSearchTerm, filter, workspaceColorFilter, workspaceSortMode]);

  useEffect(() => {
    if (libraryViewMode === 'playlist' || libraryViewMode === 'sharedPlaylist') {
      setPlaylistVisibleCount(WORKSPACE_PAGE_SIZE);
    }
  }, [libraryViewMode, activePlaylistId, deferredPlaylistSearchTerm, playlistVisibilityFilter, playlistColorFilter, playlistSortMode, playlistMenuFilter]);

  useEffect(() => {
    setMultiSelectMode(false);
    setSelectedTrackMap({});
    setBulkMenuState(null);
  }, [libraryViewMode, selectedNormalPlaylistId, selectedSharedPlaylistId, activePlaylistSection, filter]);

  const [showDetails, setShowDetails] = useState<any>(null);
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  interface MenuState {
    id: string;
    position: { top: number; left: number };
    anchorEl?: HTMLElement | null;
    group: any;
    item: any;
    idx: number;
    audioUrl: string;
  }
  const [activeMenuState, setActiveMenuState] = useState<MenuState | null>(null);
  const [activePlaylistItemMenu, setActivePlaylistItemMenu] = useState<string | null>(null);
  const [playlistItemContextMenuPosition, setPlaylistItemContextMenuPosition] = useState<{ id: string; top: number; left: number } | null>(null);
  type LibraryColorTarget =
    | { id: string; kind: 'workspace'; group: any; idx: number }
    | { id: string; kind: 'playlist'; item: PlaylistItem };
  const [colorPortalMenu, setActiveColorMenu] = useState<(LibraryColorTarget & {
    left: number;
    top: number;
    anchor: HTMLButtonElement;
  }) | null>(null);
  const activeColorMenu = colorPortalMenu?.id;
  const openLibraryColorPortal = (event: React.MouseEvent<HTMLButtonElement>, target: LibraryColorTarget) => {
    event.preventDefault();
    event.stopPropagation();
    if (activeColorMenu === target.id) {
      setActiveColorMenu(null);
      return;
    }
    const anchor = event.currentTarget;
    const bounds = anchor.getBoundingClientRect();
    const left = Math.max(8, Math.min(bounds.left, window.innerWidth - 250 - 8));
    const top = bounds.bottom + 54 > window.innerHeight ? Math.max(8, bounds.top - 54) : bounds.bottom + 8;
    setActiveColorMenu({ ...target, left, top, anchor });
    setActiveMenuState(null);
    setActivePlaylistItemMenu(null);
    setPlaylistItemContextMenuPosition(null);
    setBulkMenuState(null);
  };

  useEffect(() => {
    setActiveColorMenu(null);
  }, [user?.uid, libraryViewMode, activePlaylistId]);

  useEffect(() => {
    if (!colorPortalMenu) return;
    const close = () => setActiveColorMenu(null);
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
      colorPortalMenu.anchor.focus({ preventScroll: true });
    };
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    window.addEventListener('soridraw-split-drag-start', close);
    window.addEventListener('keydown', closeOnEscape, true);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('soridraw-split-drag-start', close);
      window.removeEventListener('keydown', closeOnEscape, true);
    };
  }, [colorPortalMenu]);
  type MultiSelectContext = 'workspace' | 'playlist' | 'sharedPlaylist';
  type MultiSelectedTrack = {
    key: string;
    context: MultiSelectContext;
    group?: any;
    item: any;
    idx: number;
    audioUrl: string;
    title: string;
  };
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedTrackMap, setSelectedTrackMap] = useState<Record<string, MultiSelectedTrack>>({});
  const [bulkMenuState, setBulkMenuState] = useState<{ top: number; right: number; anchorEl?: HTMLElement | null } | null>(null);
  const selectedTrackList = useMemo(() => Object.values(selectedTrackMap), [selectedTrackMap]);
  const selectedTrackCount = selectedTrackList.length;
  // Dismiss only transient menus. Selected tracks and selection mode survive.
  useEffect(() => {
    const onSplitDragStart = () => {
      setShowLibraryFilterPopup(false);
      setActiveMenuState(null);
      setActivePlaylistItemMenu(null);
      setPlaylistItemContextMenuPosition(null);
      setActiveColorMenu(null);
      setBulkMenuState(null);
      setLibrarySelectionMoreOpen(false);
    };
    window.addEventListener('soridraw-split-drag-start', onSplitDragStart);
    return () => window.removeEventListener('soridraw-split-drag-start', onSplitDragStart);
  }, []);

  const isLibraryTrashMode = filter === 'trash' && libraryViewMode === 'workspace';
  const libraryPageRootRef = useRef<HTMLDivElement | null>(null);
  // A synthetic same-URL history entry exists only while a typed search
  // is active. Its first browser/Android Back clears the query, not the page.
  const librarySearchBackArmedRef = useRef(false);
  const librarySearchBackReleaseRef = useRef(false);
  const librarySearchReleaseAfterFilterRef = useRef(false);
  const librarySearchBackModeRef = useRef<'workspace' | 'playlist'>('workspace');
  const libraryHistoryCleanupPendingRef = useRef(false);
  const releaseLibrarySearchBack = () => {
    if (!librarySearchBackArmedRef.current) return;
    const state = window.history.state;
    if (state?.soridrawFilterPopup === 'library') {
      librarySearchReleaseAfterFilterRef.current = true;
      return;
    }
    librarySearchReleaseAfterFilterRef.current = false;
    librarySearchBackArmedRef.current = false;
    if (state?.soridrawSearchDraft === 'library') {
      librarySearchBackReleaseRef.current = true;
      window.history.back();
    }
  };
  const armLibrarySearchBack = (mode: 'workspace' | 'playlist') => {
    librarySearchBackModeRef.current = mode;
    if (librarySearchBackArmedRef.current || librarySearchBackReleaseRef.current
      || libraryFilterBackArmedRef.current || libraryFilterBackReleaseRef.current) return;
    if (window.history.state?.soridrawSearchDraft !== 'library') {
      window.history.pushState(
        { ...window.history.state, soridrawSearchDraft: 'library' },
        '', window.location.href,
      );
    }
    librarySearchBackArmedRef.current = true;
  };
  const changeLibrarySearch = (value: string, mode: 'workspace' | 'playlist') => {
    if (mode === 'workspace') setSearchTerm(value);
    else setPlaylistSearchTerm(value);
    if (!value.trim()) {
      releaseLibrarySearchBack();
      return;
    }
    armLibrarySearchBack(mode);
  };
  const resetLibrarySearch = (mode: 'workspace' | 'playlist') => {
    if (mode === 'workspace') setSearchTerm('');
    else setPlaylistSearchTerm('');
    setIsLibrarySearchCollapsed(false);
    setIsLibrarySearchFocused(false);
    librarySearchInputRef.current?.blur();
    releaseLibrarySearchBack();
  };
  useEffect(() => {
    const onSearchBack = (event: PopStateEvent) => {
      if (getClosedPlaylistConfirmTraversal() || (window.history.state?.soridrawPlaylistConfirmReturnToken
        && [playlistConfirmHistoryRef.current, playlistConfirmRetiredRef.current].some(owner =>
          owner?.url === window.location.href
          && owner.returnToken === window.history.state?.soridrawPlaylistConfirmReturnToken))) return;
      if (librarySearchBackReleaseRef.current) {
        librarySearchBackReleaseRef.current = false;
        event.stopImmediatePropagation();
        return;
      }
      if (libraryFilterBackArmedRef.current || !librarySearchBackArmedRef.current
        || window.history.state?.soridrawSearchDraft === 'library') return;
      librarySearchBackArmedRef.current = false;
      if (librarySearchBackModeRef.current === 'workspace') setSearchTerm('');
      else setPlaylistSearchTerm('');
      setIsLibrarySearchCollapsed(false);
      setIsLibrarySearchFocused(false);
      librarySearchInputRef.current?.blur();
      event.stopImmediatePropagation();
    };
    window.addEventListener('popstate', onSearchBack, true);
    return () => window.removeEventListener('popstate', onSearchBack, true);
  }, []);

  useEffect(() => {
    const entryCount = () => Number(window.history.state?.soridrawSearchDraft === 'library')
      + Number(window.history.state?.soridrawFilterPopup === 'library');
    const enteredAt = window.location.href;
    const finishCleanup = () => {
      libraryHistoryCleanupPendingRef.current = false;
    };
    if (entryCount() && !libraryHistoryCleanupPendingRef.current) {
      // Returning from another route may land on an abandoned same-URL entry.
      libraryHistoryCleanupPendingRef.current = true;
      window.history.go(-entryCount());
    }
    window.addEventListener('popstate', finishCleanup);
    return () => {
      window.removeEventListener('popstate', finishCleanup);
      const active = librarySearchBackArmedRef.current || libraryFilterBackArmedRef.current;
      librarySearchBackArmedRef.current = false;
      libraryFilterBackArmedRef.current = false;
      librarySearchReleaseAfterFilterRef.current = false;
      if (active && window.location.href === enteredAt && entryCount()) {
        window.history.go(-entryCount());
      }
    };
  }, [pathname, search]);

  const collapseLibrarySearchAfterAction = () => {
    const term = libraryViewMode === 'workspace' ? searchTerm : playlistSearchTerm;
    if (!term.trim() || libraryPageRootRef.current?.dataset.soridrawResponsiveMode !== 'mobile') return;
    setIsLibrarySearchCollapsed(true);
    setIsLibrarySearchFocused(false);
    librarySearchInputRef.current?.blur();
  };
  const expandLibrarySearch = () => {
    setIsLibrarySearchCollapsed(false);
    window.requestAnimationFrame(() => librarySearchInputRef.current?.focus());
  };

  useLayoutEffect(() => {
    const root = libraryPageRootRef.current;
    if (!root) return;
    return attachSoridrawResponsiveContract(root);
  }, []);
  const libraryLongPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const libraryLongPressStartPointRef = useRef<{ x: number; y: number } | null>(null);
  const libraryCardClickStartPointRef = useRef<{ x: number; y: number } | null>(null);
  const libraryLastTouchAtRef = useRef(0);
  const libraryLongPressTriggeredRef = useRef(false);
  const librarySuppressNextCardClickRef = useRef(false);
  const librarySuppressNextCardClickKeyRef = useRef<string | null>(null);
  const libraryDragSelectActiveRef = useRef(false);
  const libraryDragSelectMovedRef = useRef(false);
  const libraryDragSelectStartPointRef = useRef<{ x: number; y: number } | null>(null);
  const libraryDragSelectStartSelectionRef = useRef<MultiSelectedTrack | null>(null);
  const libraryDragSelectActionRef = useRef<'select' | 'deselect'>('select');
  const libraryDragSelectVisitedKeysRef = useRef<Set<string>>(new Set());
  const libraryDragSelectSuppressClickRef = useRef(false);
  // SORIDRAW_LIBRARY_IDLE_MOUSEMOVE_982
  const [isLibraryMousePressTracking, setIsLibraryMousePressTracking] = useState(false);

  useEffect(() => {
    const stopLibraryDragSelect = () => {
      handleLibraryDragSelectEnd();
      setIsLibraryMousePressTracking(false);
    };
    window.addEventListener('mouseup', stopLibraryDragSelect);
    return () => window.removeEventListener('mouseup', stopLibraryDragSelect);
  }, []);

  useEffect(() => {
    const closeFloatingMenus = () => {
      setActiveMenuState(null);
      setActivePlaylistItemMenu(null);
      setActiveColorMenu(null);
      setBulkMenuState(null);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (playlistConfirmClosingRef.current || (playlistConfirmHistoryRef.current?.token
        && window.history.state?.soridrawPlaylistConfirmToken === playlistConfirmHistoryRef.current.token)) return;
      if (event.key !== 'Escape') return;
      event.preventDefault();
      closeFloatingMenus();
      if (multiSelectMode) {
        setMultiSelectMode(false);
        setSelectedTrackMap({});
        setBulkShareModalOpen(false);
        setBulkMoveModalOpen(false);
        setLibrarySelectionMoreOpen(false);
      }
    };

    const handlePopState = () => {
      if (getClosedPlaylistConfirmTraversal() || (window.history.state?.soridrawPlaylistConfirmReturnToken
        && [playlistConfirmHistoryRef.current, playlistConfirmRetiredRef.current].some(owner =>
          owner?.url === window.location.href
          && owner.returnToken === window.history.state?.soridrawPlaylistConfirmReturnToken))) return;
      setActiveMenuState(null);
      setActivePlaylistItemMenu(null);
      setBulkMenuState(null);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('popstate', handlePopState);
    };
  }, [multiSelectMode]);

  const computeFloatingMenuPosition = (anchorEl: HTMLElement, estimatedHeight = 280) => {
    const rect = anchorEl.getBoundingClientRect();
    const margin = 12;

    const topBelowViewport = rect.bottom + 8;
    const topAboveViewport = rect.top - estimatedHeight - 8;
    const maxTop = Math.max(margin, window.innerHeight - estimatedHeight - margin);
    const preferredTop = topBelowViewport + estimatedHeight > window.innerHeight
      ? topAboveViewport
      : topBelowViewport;
    const top = Math.min(Math.max(margin, preferredTop), maxTop);
    const right = Math.max(margin, window.innerWidth - rect.right);

    return { top, right };
  };

  const getWorkspaceMoreMenuEstimatedHeight = (group: any) => {
    const isFailed = group?.status === 'failed';
    const baseCount = 2; // 디테일, 선택
    let itemCount = baseCount;

    if (filter === 'trash') {
      if (!isSharedView) itemCount += 2; // 복구, 영구 삭제
    } else if (isFailed) {
      if (!isSharedView) itemCount += 1; // 삭제(휴지통)
    } else {
      itemCount += 4; // 다운로드, 다음곡에 적용, 공유, 플레이리스트 저장
      if (!isSharedView) itemCount += 2; // 즐겨찾기, 삭제(휴지통)
    }

    const screenType = typeof document !== 'undefined'
      ? document.documentElement.getAttribute('data-screen-type')
      : null;
    const isFhdCompact = screenType === 'fhd-desktop';

    // FHD compact CSS reduces menu button vertical padding, so the actual menu height
    // is smaller than the default px-4 py-2.5 estimate. If we keep the larger estimate,
    // menus that open upward float too far above the ... button.
    const itemHeight = isFhdCompact ? 30.5 : 36;
    const panelPadding = isFhdCompact ? 12 : 16;
    const minHeight = isFhdCompact ? 120 : 144;

    return Math.max(minHeight, itemCount * itemHeight + panelPadding);
  };

  const computeWorkspaceMoreMenuPosition = (anchorEl: HTMLElement, estimatedHeight = 300, estimatedWidth = 192) => {
    const rect = anchorEl.getBoundingClientRect();
    const rootRect = libraryPageRootRef.current?.getBoundingClientRect();
    const margin = 12;
    const anchorGap = 8;

    // 메뉴는 라이브러리 페이지 root 내부 absolute 요소로 렌더링된다.
    // 그래서 getBoundingClientRect()의 viewport 좌표를 그대로 top/left에 쓰면,
    // mx-auto 컨테이너의 left/top 오프셋만큼 위치가 밀린다.
    // 먼저 viewport 안에서 안전한 위치를 잡고, 마지막에 root 기준 좌표로 변환한다.
    const openBelowTop = rect.bottom + anchorGap;
    const openAboveTop = rect.top - estimatedHeight - anchorGap;
    const hasEnoughBelow = openBelowTop + estimatedHeight <= window.innerHeight - margin;
    const hasEnoughAbove = openAboveTop >= margin;

    let viewportTop = hasEnoughBelow || !hasEnoughAbove ? openBelowTop : openAboveTop;
    viewportTop = Math.min(
      Math.max(margin, viewportTop),
      Math.max(margin, window.innerHeight - estimatedHeight - margin)
    );

    let viewportLeft = rect.right - estimatedWidth;
    viewportLeft = Math.min(
      Math.max(margin, viewportLeft),
      Math.max(margin, window.innerWidth - estimatedWidth - margin)
    );

    const rootViewportTop = rootRect?.top ?? 0;
    const rootViewportLeft = rootRect?.left ?? 0;

    return {
      top: viewportTop - rootViewportTop,
      left: viewportLeft - rootViewportLeft,
    };
  };

  const computePointerMenuPosition = (clientX: number, clientY: number, estimatedHeight = 300, estimatedWidth = 192) => {
    const rootRect = libraryPageRootRef.current?.getBoundingClientRect();
    const margin = 12;
    const viewportLeft = Math.min(
      Math.max(margin, clientX),
      Math.max(margin, window.innerWidth - estimatedWidth - margin)
    );
    const viewportTop = Math.min(
      Math.max(margin, clientY),
      Math.max(margin, window.innerHeight - estimatedHeight - margin)
    );

    return {
      top: viewportTop - (rootRect?.top ?? 0),
      left: viewportLeft - (rootRect?.left ?? 0),
    };
  };

  const computePointerBulkMenuPosition = (clientX: number, clientY: number, estimatedHeight = 300, estimatedWidth = 224) => {
    const margin = 12;
    const viewportLeft = Math.min(
      Math.max(margin, clientX),
      Math.max(margin, window.innerWidth - estimatedWidth - margin)
    );
    const top = Math.min(
      Math.max(margin, clientY),
      Math.max(margin, window.innerHeight - estimatedHeight - margin)
    );

    return {
      top,
      right: Math.max(margin, window.innerWidth - viewportLeft - estimatedWidth),
    };
  };

  const computeInlinePointerMenuPosition = (card: HTMLElement, clientX: number, clientY: number, estimatedHeight = 340, estimatedWidth = 160) => {
    const menuButton = card.querySelector<HTMLElement>('[data-playlist-more-menu-button="true"]');
    const anchor = menuButton?.parentElement;
    if (!anchor) return null;

    const anchorRect = anchor.getBoundingClientRect();
    const margin = 12;
    const viewportLeft = Math.min(
      Math.max(margin, clientX),
      Math.max(margin, window.innerWidth - estimatedWidth - margin)
    );
    const viewportTop = Math.min(
      Math.max(margin, clientY),
      Math.max(margin, window.innerHeight - estimatedHeight - margin)
    );

    return {
      left: viewportLeft - anchorRect.left,
      top: viewportTop - anchorRect.top,
    };
  };

  interface DeleteAction {
    groupId: string;
    itemIndex: number;
    group: any;
    action: 'hide' | 'restore' | 'permanentDelete';
  }
  interface PlaylistConfirmAction {
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => Promise<void> | void;
  }
  const [playlistConfirmAction, setPlaylistConfirmAction] = useState<PlaylistConfirmAction | null>(null);
  const [isPlaylistConfirming, setIsPlaylistConfirming] = useState(false);
  const playlistConfirmBusyRef = useRef(false);
  const [isPlaylistConfirmClosing, setIsPlaylistConfirmClosing] = useState(false);
  type PlaylistConfirmNavigationEntry = { key: string; index: number; url?: string | null; sameDocument: boolean };
  type PlaylistConfirmNavigation = {
    currentEntry: PlaylistConfirmNavigationEntry | null;
    entries: () => PlaylistConfirmNavigationEntry[];
    traverseTo: (key: string) => { committed: Promise<unknown>; finished: Promise<unknown> };
  };
  const getPlaylistConfirmNavigation = () =>
    (window as unknown as { navigation?: PlaylistConfirmNavigation }).navigation;
  type PlaylistConfirmHistoryOwner = {
    token: string;
    returnToken: string;
    url: string;
    action: PlaylistConfirmAction;
    returnEntryKey?: string;
    slotEntryKey?: string;
  };
  type PlaylistConfirmPendingClose = {
    owner: PlaylistConfirmHistoryOwner;
    acknowledged: boolean;
    settled: boolean;
    finish: (confirmed: boolean) => void;
  };
  const playlistConfirmHistoryRef = useRef<PlaylistConfirmHistoryOwner | null>(null);
  const playlistConfirmRetiredRef = useRef<PlaylistConfirmHistoryOwner | null>(null);
  const playlistConfirmClosingRef = useRef<PlaylistConfirmPendingClose | null>(null);
  // Keep at most the last closed physical pair, separate from a pending
  // cancellation. Its Forward/Back must not reach background UI handlers.
  const playlistConfirmClosedPairRef = useRef<{
    owner: PlaylistConfirmHistoryOwner;
    at: 'return' | 'slot';
  } | null>(null);
  const getClosedPlaylistConfirmTraversal = () => {
    const pair = playlistConfirmClosedPairRef.current;
    if (!pair || playlistConfirmHistoryRef.current || window.location.href !== pair.owner.url) return null;
    const state = window.history.state;
    const key = getPlaylistConfirmNavigation()?.currentEntry?.key;
    const matchesKey = (expected?: string) => !expected || !key || expected === key;
    if (pair.at === 'return' && matchesKey(pair.owner.slotEntryKey)
        && (state?.soridrawPlaylistConfirmToken === pair.owner.token
          || state?.soridrawPlaylistConfirmDormantToken === pair.owner.token)) return 'slot' as const;
    if (pair.at === 'slot' && matchesKey(pair.owner.returnEntryKey)
        && state?.soridrawPlaylistConfirmReturnToken === pair.owner.returnToken) return 'return' as const;
    return null;
  };
  const [bulkShareModalOpen, setBulkShareModalOpen] = useState(false);
  const [libraryShareBusy, setLibraryShareBusy] = useState(false);
  const libraryShareBusyRef = useRef(false);
  const bulkShareLinkRef = useRef<{ selection: string; url: string } | null>(null);
  const [bulkMoveModalOpen, setBulkMoveModalOpen] = useState(false);
  const [moveSourceId, setMoveSourceId] = useState<string | null>(null);
  const [moveTargetIds, setMoveTargetIds] = useState<string[]>([]);
  const [libraryMoveBusy, setLibraryMoveBusy] = useState(false);
  const libraryMoveBusyRef = useRef(false);
  const [librarySelectionMoreOpen, setLibrarySelectionMoreOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DeleteAction | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const checkingIdsRef = React.useRef<Set<string>>(new Set());
  const autoCheckCountsRef = React.useRef<Map<string, number>>(new Map());
  const autoCheckLastRunAtRef = React.useRef<Map<string, number>>(new Map());
  const firstAudioDetectedAtRef = React.useRef<Map<string, number>>(new Map());
  const modalHistoryPushedRef = React.useRef(false);
  const multiSelectHistoryPushedRef = React.useRef(false);

  const { currentTrack, isPlaying, playTrack, togglePlayPause, setIsSharedPlayerMode } = useGlobalPlayerControls();

  // Scroll to top on page enter
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    if (isSharedView && isKakaoInAppBrowser) {
      setShowKakaoWarning(true);
    }
  }, [isSharedView, isKakaoInAppBrowser]);

  useEffect(() => {
    if ((window as any).Kakao && !(window as any).Kakao.isInitialized()) {
      (window as any).Kakao.init("YOUR_KAKAO_JAVASCRIPT_KEY");
    }
  }, []);

  useEffect(() => {
    return () => {
      setIsSharedPlayerMode(false);
    };
  }, []);


  const getTrackCreatedAtMs = (track: any): number => {
    const value = track?.createdAt;
    if (!value) return 0;
    if (typeof value?.toMillis === 'function') return value.toMillis();
    if (typeof value?.seconds === 'number') return value.seconds * 1000;
    const parsed = new Date(value).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const mergeWorkspaceTracks = (incoming: any[], previous: any[] = []): any[] => {
    const map = new Map<string, any>();
    previous.forEach((track: any) => {
      const id = String(track?.id || '').trim();
      if (id) map.set(id, track);
    });
    incoming.forEach((track: any) => {
      const id = String(track?.id || '').trim();
      if (id) map.set(id, { ...(map.get(id) || {}), ...track });
    });
    return Array.from(map.values()).sort((a: any, b: any) => getTrackCreatedAtMs(b) - getTrackCreatedAtMs(a));
  };

  const saveWorkspaceTrackCache = (uid: string, list: any[]) => {
    saveLibraryWorkspaceTrackCache(uid, list);
    const activeSession = libraryWorkspaceSession?.uid === uid ? libraryWorkspaceSession : null;
    const sessionComplete = Boolean(activeSession?.ready && activeSession?.hasMore === false);
    schedulePreviewAdaptiveListIndexPublishIfDirty('library', uid, list, {
      hasMore: activeSession ? activeSession.hasMore : true,
      complete: sessionComplete,
    });
  };

  const syncLibraryWorkspaceSessionTracks = (uid: string, nextTracks: any[]) => {
    if (!uid || libraryWorkspaceSession?.uid !== uid) return;
    libraryWorkspaceSession.tracks = nextTracks;
    saveLibraryWorkspaceTrackCache(uid, nextTracks);
    emitLibraryWorkspaceSession(libraryWorkspaceSession);
  };

  const patchWorkspaceTrackLocally = (trackId: string, updater: (track: any) => any) => {
    const safeTrackId = String(trackId || '').trim();
    if (!safeTrackId) return;
    const uid = user?.uid || appUser?.uid || auth.currentUser?.uid;
    setTracks((prev) => {
      const next = (Array.isArray(prev) ? prev : []).map((track: any) =>
        String(track?.id || '').trim() === safeTrackId ? updater(track) : track
      );
      if (uid) {
        saveWorkspaceTrackCache(uid, next);
        syncLibraryWorkspaceSessionTracks(uid, next);
      }
      return next;
    });
  };

  const removeWorkspaceTracksLocally = (trackIds: string[]) => {
    const removedIds = new Set(trackIds.map((id) => String(id || '').trim()).filter(Boolean));
    if (removedIds.size === 0) return;
    const uid = user?.uid || appUser?.uid || auth.currentUser?.uid;
    setTracks((prev) => {
      const next = (Array.isArray(prev) ? prev : []).filter(
        (track: any) => !removedIds.has(String(track?.id || '').trim())
      );
      if (uid) {
        saveWorkspaceTrackCache(uid, next);
        syncLibraryWorkspaceSessionTracks(uid, next);
      }
      return next;
    });
  };

  const workspaceScope = sharedTrackId ? `share:${sharedTrackId}` : `workspace:${appUser?.uid || auth.currentUser?.uid || ''}`;
  const previousWorkspaceScopeRef = useRef(workspaceScope);
  useLayoutEffect(() => {
    if (previousWorkspaceScopeRef.current === workspaceScope) return;
    previousWorkspaceScopeRef.current = workspaceScope;
    setTracks([]);
    setLoading(true);
    setSharedTrackLoading(isSharedView);
    setSharedError(false);
    setIsSharedOwner(false);
    setIsSharedPlayerMode(isSharedView);
    setWorkspaceVisibleCount(WORKSPACE_PAGE_SIZE);
  }, [isSharedView, workspaceScope]);

  useEffect(() => {
    const trackId = sharedTrackId;
    if (trackId) {
      setIsSharedPlayerMode(true);
      setSharedTrackLoading(true);
      let requestVersion = 0;

      const unsubAuth = auth.onAuthStateChanged(async (currentUser) => {
        const request = ++requestVersion;
        const resolvedUser = currentUser;
        setUser(resolvedUser);
        try {
          console.log("shared track search start", { trackId, isSharedView: true, hasUser: !!resolvedUser });

          if (resolvedUser) {
            const trackRef = doc(db, 'suno_tracks', resolvedUser.uid, 'tracks', trackId);
            const snap = await getDoc(trackRef);
            if (request !== requestVersion) return;
            if (snap.exists() && !snap.data().hidden) {
              setTracks([{ id: snap.id, ...snap.data() }]);
              setIsSharedOwner(true);
              setSharedTrackLoading(false);
              setLoading(false);
              return;
            }
          }

          const shareSnap = await getDoc(doc(db, 'suno_shares', trackId));
          if (request !== requestVersion) return;
          if (shareSnap.exists() && shareSnap.data().isPublic) {
            const shareData = shareSnap.data();
            let safeSunoData = shareData.sunoData || [];
            if (typeof shareData.subTrackIndex === 'number' && safeSunoData.length > shareData.subTrackIndex) {
               safeSunoData = [safeSunoData[shareData.subTrackIndex]];
            }
            
            setTracks([{ 
              ...shareData,
              id: trackId,
              trackId: shareData.trackId,
              sunoData: safeSunoData
            }]);
            setIsSharedOwner(resolvedUser?.uid === shareData.ownerUid);
            setSharedTrackLoading(false);
            setLoading(false);
            return;
          }
          
          const q = query(
            collectionGroup(db, 'tracks'),
            where('isPublic', '==', true),
        limit(50)
          );
          const querySnapshot = await getDocs(q);
          if (request !== requestVersion) return;
          console.log("public tracks count", querySnapshot.size);
          
          let publicTrack = null;
          for (const docSnap of querySnapshot.docs) {
            const data = docSnap.data();
            console.log("public track candidate", {
              docId: docSnap.id,
              isPublic: data.isPublic,
              hidden: data.hidden,
              title: data.title
            });
            
            if (docSnap.id === trackId && data.isPublic === true && data.hidden !== true) {
              publicTrack = docSnap;
              break;
            }
          }
          
          if (publicTrack) {
            setTracks([{ id: publicTrack.id, ...publicTrack.data() }]);
          } else {
            setTracks([]);
          }
        } catch (e: any) {
          if (request !== requestVersion) return;
          console.error("shared track query failed", e);
          setTracks([]);
          // Private shares are intentionally unreadable by Firestore rules.
          // Treat permission-denied as an unavailable/private track, not as a system error.
          setSharedError(e?.code && e.code !== 'permission-denied');
        } finally {
          if (request === requestVersion) {
            setSharedTrackLoading(false);
            setLoading(false);
          }
        }
      });
      return () => {
        requestVersion += 1;
        unsubAuth();
      };
    }

    let unsubscribeWorkspaceView: (() => void) | null = null;
    const unsubscribeAuth = auth.onAuthStateChanged((currentUser) => {
      const resolvedUser = currentUser;
      setUser(resolvedUser);
      const nextLibraryUiUid = resolvedUser?.uid || null;
      if (renderedWorkspaceUidRef.current !== nextLibraryUiUid) {
        // Account A/B active state must never cross even for one render.
        setTracks([]);
        setWorkspaceVisibleCount(WORKSPACE_PAGE_SIZE);
        renderedWorkspaceUidRef.current = nextLibraryUiUid;
      }

      if (unsubscribeWorkspaceView) {
        unsubscribeWorkspaceView();
        unsubscribeWorkspaceView = null;
      }

      if (!resolvedUser) {
        setLoading(false);
        setTracks([]);
        return;
      }

      workspaceLastTrackDocRef.current = null;
      workspacePaginationFallbackRef.current = false;
      setHasMoreWorkspaceServerTracks(false);
      setIsLoadingMoreWorkspaceTracks(false);

      const alreadyRunning = Boolean(
        libraryWorkspaceSession?.uid === resolvedUser.uid && libraryWorkspaceSession.started
      );
      const session = startLibraryWorkspaceSession(resolvedUser.uid);

      if (Array.isArray(session.tracks) && session.tracks.length > 0) {
        // A page re-entry never creates another Firestore listener. It simply
        // consumes the live session snapshot already held in memory.
        markCacheDiagnostic('library', 'CACHE', 0);
        setTracks(session.tracks);
        setLoading(false);
      } else {
        setTracks([]);
        setLoading(!session.ready);
      }

      const applySession = (next: LibraryWorkspaceSessionView) => {
        setTracks(next.tracks);
        setLoading(!next.ready);
        workspaceLastTrackDocRef.current = next.lastDoc;
        workspacePaginationFallbackRef.current = next.paginationFallback;
        setHasMoreWorkspaceServerTracks(next.hasMore);
      };

      unsubscribeWorkspaceView = subscribeLibraryWorkspaceSession(resolvedUser.uid, applySession);
      if (alreadyRunning) {
        // Explicitly record the no-server-read re-entry in the admin diagnostic.
        markCacheDiagnostic('library', 'CACHE', 0);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeWorkspaceView) unsubscribeWorkspaceView();
    };
  }, [appUser?.uid, sharedTrackId]);


  const loadMoreWorkspaceTracks = async () => {
    // 1051: UI pagination only. The full Library Catalog is already local.
    setWorkspaceVisibleCount((prev) => Math.min(prev + WORKSPACE_PAGE_SIZE, filteredTracks.length));
  };

  // app293 — compact changed-item sync keeps warm Library playlist devices
  // current without rereading an entire playlist collection.
  useEffect(() => {
    if (!user?.uid || isSharedView) return;
    const uid = user.uid;
    return subscribeLibraryPlaylistSync(uid, (signal) => {
      noteLibraryPlaylistRevisionSignal(uid, signal.syncVersion);
      if (['item-add', 'item-delete', 'item-move', 'item-color', 'item-swap', 'playlist-rename-batch', 'playlist-order-batch'].includes(signal.operation)) {
        markLibraryPlaylistRevisionCommitted(uid, signal.syncVersion);
      }
      if (signal.originDeviceId === getLibraryPlaylistSyncDeviceId()) return;
      void applyLibraryPlaylistSyncSignalToCache(uid, signal).then(async (applied) => {
        if (applied) {
          markCacheDiagnostic('library', 'CACHE', 0);
          return;
        }
        await recoverLibraryPlaylistGapExactDocument(uid, signal);
      }).catch((error) => {
        console.warn('[Library sync] local delta merge unavailable; cache preserved.', error);
      });
    });
  }, [user?.uid, isSharedView]);

  // app296 — keep the full 60-second trailing window across ordinary tab and
  // SPA route changes. The pending revision is durable; only a real page unload
  // asks for a best-effort early flush so compatibility state is not stranded.
  useEffect(() => {
    if (!user?.uid || isSharedView) return;
    const uid = user.uid;
    resumeLibraryPlaylistRevisionBatch(uid);
    resumeLibraryPlaylistRenameBatch(uid);
    resumeLibraryPlaylistOrderBatch(uid);

    const flushOnPageHide = () => {
      // Metadata final-state batches settle before the compatibility-only
      // revision batch. Ordinary SPA navigation still keeps the full 60-second
      // trailing window.
      void flushLibraryPlaylistRenameBatch(uid)
        .then(() => flushLibraryPlaylistOrderBatch(uid))
        .then(() => flushLibraryPlaylistRevisionBatch(uid));
    };

    window.addEventListener('pagehide', flushOnPageHide);
    return () => {
      window.removeEventListener('pagehide', flushOnPageHide);
    };
  }, [user?.uid, isSharedView]);

  const playlistLiveModeActive = libraryViewMode === 'playlist' || libraryViewMode === 'sharedPlaylist';

  useEffect(() => {
    if (!user || !playlistLiveModeActive || isSharedView) {
      if (!user) {
        setPlaylists([]);
      }
      return;
    }

    let cancelled = false;
    let profileFallbackTimer: number | null = null;
    const uid = user.uid;
    const readRemoteVersion = () => Number((readUserProfileCache(uid) as any)?.syncVersions?.playlists || 0);

    const applyCache = async () => {
      const cached = await readLibraryPlaylistListCache(uid);
      if (!cached || cancelled) return false;
      playlistListCacheVersionRef.current = cached.version;
      setPlaylists(cached.items);
      return true;
    };

    const loadPlaylists = async (forceServer = false) => {
      if (playlistListRefreshInFlightRef.current) return playlistListRefreshInFlightRef.current;
      const task = (async () => {
        const remoteVersion = readRemoteVersion();
        const cached = await readLibraryPlaylistListCache(uid);
        const cacheIsCurrent = Boolean(
          cached && !forceServer && (remoteVersion <= 0 || cached.version >= remoteVersion)
        );
        if (cacheIsCurrent && cached) {
          if (!cancelled) {
            playlistListCacheVersionRef.current = cached.version;
            setPlaylists(cached.items);
            markCacheDiagnostic('library', 'CACHE', 0);
          }
          return;
        }

        try {
          const lists = cached
            ? await refreshPlaylistsFromServer(uid, remoteVersion)
            : await ensureDefaultPlaylists(uid, remoteVersion);
          if (!cancelled) {
            playlistListCacheVersionRef.current = remoteVersion;
            setPlaylists(lists);
          }
        } catch (error) {
          console.error('playlist cache refresh failed:', error);
          if (!cancelled && cached) setPlaylists(cached.items);
        }
      })().finally(() => {
        if (playlistListRefreshInFlightRef.current === task) playlistListRefreshInFlightRef.current = null;
      });
      playlistListRefreshInFlightRef.current = task;
      return task;
    };

    const handleCacheChange = (event: Event) => {
      const detail = (event as CustomEvent<{ uid?: string; scope?: string }>).detail;
      if (detail?.uid !== uid || detail.scope !== 'lists') return;
      void applyCache();
    };
    const handleProfileChange = (event: Event) => {
      const detail = (event as CustomEvent<{ uid?: string }>).detail;
      if (detail?.uid !== uid) return;
      const remoteVersion = readRemoteVersion();
      markLibraryPlaylistRevisionCommitted(uid, remoteVersion);
      if (remoteVersion <= playlistListCacheVersionRef.current) return;

      if (profileFallbackTimer !== null) window.clearTimeout(profileFallbackTimer);
      profileFallbackTimer = window.setTimeout(() => {
        profileFallbackTimer = null;
        void readLibraryPlaylistListCache(uid).then((cached) => {
          if (cancelled) return;
          const latestRemoteVersion = readRemoteVersion();
          if (cached && cached.version >= latestRemoteVersion) {
            playlistListCacheVersionRef.current = cached.version;
            setPlaylists(cached.items);
            markCacheDiagnostic('library', 'CACHE', 0);
            return;
          }
          void loadPlaylists(true);
        });
      }, 650);
    };

    window.addEventListener(LIBRARY_PLAYLIST_CACHE_EVENT, handleCacheChange as EventListener);
    window.addEventListener(USER_PROFILE_CACHE_EVENT, handleProfileChange as EventListener);
    void loadPlaylists();

    return () => {
      cancelled = true;
      if (profileFallbackTimer !== null) window.clearTimeout(profileFallbackTimer);
      window.removeEventListener(LIBRARY_PLAYLIST_CACHE_EVENT, handleCacheChange as EventListener);
      window.removeEventListener(USER_PROFILE_CACHE_EVENT, handleProfileChange as EventListener);
    };
  }, [user?.uid, playlistLiveModeActive, isSharedView]);

  useEffect(() => {
    playlistsRef.current = playlists;
  }, [playlists]);

  useEffect(() => () => {
    if (playlistPressTimerRef.current) window.clearTimeout(playlistPressTimerRef.current);
    playlistPressTimerRef.current = null;
    // If Library unmounts while a folder long-press drag is active, remove the
    // window-level handlers too. Previously only the timer/body class was cleaned,
    // allowing a real listener leak on route changes during an active drag.
    const drag = playlistDragRef.current;
    if (drag?.windowMoveHandler) window.removeEventListener('pointermove', drag.windowMoveHandler);
    if (drag?.windowEndHandler) {
      window.removeEventListener('pointerup', drag.windowEndHandler);
      window.removeEventListener('pointercancel', drag.windowEndHandler);
    }
    if (drag?.windowTouchMoveHandler) window.removeEventListener('touchmove', drag.windowTouchMoveHandler);
    if (drag?.windowTouchEndHandler) {
      window.removeEventListener('touchend', drag.windowTouchEndHandler);
      window.removeEventListener('touchcancel', drag.windowTouchEndHandler);
    }
    playlistDragRef.current = null;
    document.body.classList.remove('soridraw-folder-dragging');
  }, []);

  const actualNormalPlaylists = useMemo(() => playlists.filter(p => p.type === 'normal').sort((a, b) => a.order - b.order), [playlists]);
  const actualSharedPlaylists = useMemo(() => playlists.filter(p => p.type === 'shared').sort((a, b) => a.order - b.order), [playlists]);

  const visibleNormalPlaylists = actualNormalPlaylists.length > 0 ? actualNormalPlaylists : fallbackNormalPlaylists;
  const visibleSharedPlaylists = actualSharedPlaylists.length > 0 ? actualSharedPlaylists : fallbackSharedPlaylists;

  useEffect(() => {
    if (libraryViewMode !== 'playlist' && libraryViewMode !== 'sharedPlaylist') return;
    
    console.log("Playlist mode data:", {
      userId: user?.uid,
      normalCount: actualNormalPlaylists.length,
      sharedCount: actualSharedPlaylists.length,
      usingNormalFallback: actualNormalPlaylists.length === 0,
      usingSharedFallback: actualSharedPlaylists.length === 0
    });

    if (visibleNormalPlaylists.length > 0 && !visibleNormalPlaylists.some(p => p.id === selectedNormalPlaylistId)) {
      setSelectedNormalPlaylistId(visibleNormalPlaylists[0].id!);
    }
    if (visibleSharedPlaylists.length > 0 && !visibleSharedPlaylists.some(p => p.id === selectedSharedPlaylistId)) {
      setSelectedSharedPlaylistId(visibleSharedPlaylists[0].id!);
    }
  }, [
    libraryViewMode, 
    user?.uid, 
    actualNormalPlaylists.length, 
    actualSharedPlaylists.length, 
    visibleNormalPlaylists, 
    visibleSharedPlaylists,
    selectedNormalPlaylistId,
    selectedSharedPlaylistId
  ]);

  const handleRenamePlaylist = (playlist: Playlist) => {
    if (!user || (playlist as any).isFallback) return;

    const isShared = playlist.type === 'shared';
    const firstPlaylist = isShared ? visibleSharedPlaylists[0] : visibleNormalPlaylists[0];
    if (firstPlaylist && firstPlaylist.id === playlist.id) {
      showToast("기본 플레이리스트 이름은 변경할 수 없습니다.");
      return;
    }

    setPlaylistFolderDeleteReady(false);
    setRenameModalArgs({ playlist, type: playlist.type, newTitle: playlist.title });
  };

  const handleDeletePlaylist = async (playlist: Playlist, fromEditor = false) => {
    if (!user || !playlist.id || (playlist as any).isFallback || folderEditorBusyRef.current || playlistConfirmBusyRef.current || playlistConfirmClosingRef.current) return;

    const isNormal = playlist.type === 'normal';
    const currentList = isNormal ? actualNormalPlaylists : actualSharedPlaylists;

    if (currentList.length > 0 && currentList[0].id === playlist.id) {
      showToast("기본 플레이리스트는 삭제할 수 없습니다.");
      return;
    }

    if (currentList.length <= 1) {
      showToast(isNormal ? '최소 1개의 플레이리스트는 남겨야 합니다.' : '최소 1개의 공유 받은 곡 플레이리스트는 남겨야 합니다.');
      return;
    }

    let deleted = false;
    const deleteAction = {
      title: '플레이리스트 삭제',
      message: '이 플레이리스트를 삭제할까요? 저장된 곡도 내 목록에서 함께 제거됩니다.',
      confirmLabel: '삭제',
      danger: true,
      onConfirm: async () => {
        try {
          const loadedSnapshot = loadedPlaylistItemsSnapshotRef.current;
          const knownItemIds = loadedSnapshot?.playlistId === playlist.id
            ? loadedSnapshot.itemIds
            : undefined;
          const syncVersion = await deletePlaylist(user.uid, playlist.id!, knownItemIds);
          playlistListCacheVersionRef.current = Math.max(playlistListCacheVersionRef.current, syncVersion);
          
          // Update selection if the deleted one was selected
          if (isNormal && selectedNormalPlaylistId === playlist.id) {
            const remaining = currentList.filter(p => p.id !== playlist.id);
            if (remaining.length > 0) {
              setSelectedNormalPlaylistId(remaining[0].id!);
            }
          } else if (!isNormal && selectedSharedPlaylistId === playlist.id) {
            const remaining = currentList.filter(p => p.id !== playlist.id);
            if (remaining.length > 0) {
              setSelectedSharedPlaylistId(remaining[0].id!);
            }
          }
          showToast('플레이리스트가 삭제되었습니다.');
          deleted = true;
        } catch (error) {
          console.error(error);
          showToast('삭제에 실패했습니다.');
        }
      }
    };
    if (!fromEditor) {
      setPlaylistConfirmAction(deleteAction);
      return;
    }
    folderEditorBusyRef.current = true;
    setFolderEditorBusy(true);
    try {
      await deleteAction.onConfirm();
    } finally {
      folderEditorBusyRef.current = false;
      setFolderEditorBusy(false);
    }
    if (deleted) closeModal();
  };

  const handleAddPlaylist = (type: 'normal' | 'shared') => {
    if (!user) return;
    const list = type === 'normal' ? actualNormalPlaylists : actualSharedPlaylists;
    if (list.length >= 10) {
      showToast('최대 개수까지 생성되었습니다.');
      return;
    }
    setPlaylistFolderDeleteReady(false);
    setRenameModalArgs({ type, newTitle: '새폴더' });
  };

  const commitLibraryFolderEditor = async () => {
    if (!user || !renameModalArgs || folderEditorBusyRef.current) return;
    const { playlist, type, newTitle } = renameModalArgs;
    const title = newTitle.trim();
    if (!title || title.length > 20) {
      showToast(!title ? '이름을 입력해주세요.' : '이름은 최대 20자까지 가능합니다.');
      return;
    }
    const isNormal = type === 'normal';
    const currentList = isNormal ? actualNormalPlaylists : actualSharedPlaylists;
    if (playlist && (!playlist.id || !currentList.some(folder => folder.id === playlist.id))) {
      showToast('폴더를 찾을 수 없습니다.');
      return;
    }
    if (!playlist && currentList.length >= 10) {
      showToast('최대 개수까지 생성되었습니다.');
      return;
    }
    if (currentList.some(folder => folder.id !== playlist?.id && folder.title === title)) {
      showToast('같은 이름의 플레이리스트가 이미 있습니다.');
      return;
    }
    folderEditorBusyRef.current = true;
    setFolderEditorBusy(true);
    let saved = false;
    try {
      if (playlist) {
        if (title !== playlist.title) await renamePlaylist(user.uid, playlist.id!, title);
        showToast('플레이리스트 이름이 변경되었습니다.');
      } else {
        const order = Math.max(0, ...currentList.map(folder => folder.order)) + 1;
        const newId = await createPlaylist(user.uid, type, title, order);
        if (isNormal) setSelectedNormalPlaylistId(newId);
        else setSelectedSharedPlaylistId(newId);
      }
      saved = true;
    } catch (error) {
      console.error(error);
      showToast(playlist ? '이름 변경에 실패했습니다.' : '플레이리스트 생성에 실패했습니다.');
    } finally {
      folderEditorBusyRef.current = false;
      setFolderEditorBusy(false);
    }
    if (saved) closeModal();
  };

  useEffect(() => {
    if (!user || (libraryViewMode !== 'playlist' && libraryViewMode !== 'sharedPlaylist') || !activePlaylistId) {
      loadedPlaylistItemsSnapshotRef.current = null;
      setPlaylistItems([]);
      return;
    }

    let cancelled = false;
    const uid = user.uid;
    const playlistId = activePlaylistId;
    loadedPlaylistItemsSnapshotRef.current = null;
    const expectedVersion = Number(playlists.find((playlist) => playlist.id === playlistId)?.itemsRevision || 0);

    const loadItems = async () => {
      setLoadingPlaylistItems(true);
      const cached = await readLibraryPlaylistItemsCache(uid, playlistId);
      const cacheIsCurrent = Boolean(cached && (expectedVersion <= 0 || cached.version >= expectedVersion));
      if (cacheIsCurrent && cached) {
        if (!cancelled) {
          const sortedItems = [...cached.items].sort((a, b) => a.order - b.order);
          loadedPlaylistItemsSnapshotRef.current = {
            playlistId,
            itemIds: sortedItems.map((item) => String(item.id || '').trim()).filter(Boolean),
          };
          setPlaylistItems(sortedItems);
          setLoadingPlaylistItems(false);
          markCacheDiagnostic('library', 'CACHE', 0);
        }
        return;
      }

      try {
        const snapshot = await getDocs(collection(db, 'user_playlists', uid, 'lists', playlistId, 'items'));
        const items = snapshot.docs
          .map((entry) => ({ id: entry.id, ...entry.data() } as PlaylistItem))
          .sort((a, b) => a.order - b.order);
        await writeLibraryPlaylistItemsCache(uid, playlistId, items, expectedVersion);
        if (!cancelled) {
          loadedPlaylistItemsSnapshotRef.current = {
            playlistId,
            itemIds: items.map((item) => String(item.id || '').trim()).filter(Boolean),
          };
          setPlaylistItems(items);
        }
      } catch (error) {
        console.error('Failed to fetch playlist items:', error);
        if (!cancelled && cached) setPlaylistItems(cached.items);
      } finally {
        if (!cancelled) setLoadingPlaylistItems(false);
      }
    };

    const handleCacheChange = (event: Event) => {
      const detail = (event as CustomEvent<{ uid?: string; scope?: string; playlistId?: string }>).detail;
      if (detail?.uid !== uid || detail.scope !== 'items' || detail.playlistId !== playlistId) return;
      void readLibraryPlaylistItemsCache(uid, playlistId).then((cached) => {
        if (!cancelled && cached) {
          const sortedItems = [...cached.items].sort((a, b) => a.order - b.order);
          const currentExpectedVersion = Number(
            playlistsRef.current.find((playlist) => playlist.id === playlistId)?.itemsRevision || 0
          );
          if (currentExpectedVersion <= 0 || cached.version >= currentExpectedVersion) {
            loadedPlaylistItemsSnapshotRef.current = {
              playlistId,
              itemIds: sortedItems.map((item) => String(item.id || '').trim()).filter(Boolean),
            };
          }
          setPlaylistItems(sortedItems);
        }
      });
    };

    window.addEventListener(LIBRARY_PLAYLIST_CACHE_EVENT, handleCacheChange as EventListener);
    void loadItems();
    return () => {
      cancelled = true;
      window.removeEventListener(LIBRARY_PLAYLIST_CACHE_EVENT, handleCacheChange as EventListener);
    };
  }, [user?.uid, libraryViewMode, activePlaylistId, playlists]);

  useEffect(() => {
    if (playlistItems.length === 0) return;
    const nextUsers: Record<string, string> = {};
    const nextShares: Record<string, string> = {};
    playlistItems.forEach((item: any) => {
      const displayName = item.creatorDisplayId || item.ownerNickname || item.creatorNickname || item.ownerEmail || item.creatorEmail || '';
      if (item.ownerUid && displayName) nextUsers[item.ownerUid] = String(displayName);
      if (item.sourceType === 'shared_track' && item.sourceId && displayName) nextShares[item.sourceId] = String(displayName);
    });
    if (Object.keys(nextUsers).length > 0) setUserNameMap((prev) => ({ ...prev, ...nextUsers }));
    if (Object.keys(nextShares).length > 0) setShareCreatorNameMap((prev) => ({ ...prev, ...nextShares }));
  }, [playlistItems]);

  // Page entry is cache-only. Likes and shared-public status are verified only
  // when the user performs the related action, never once per visible song.
  useEffect(() => {
    if (!user?.uid || (libraryViewMode !== 'playlist' && libraryViewMode !== 'sharedPlaylist')) return;
    const likeKey = getLibraryLikeCacheKey(user.uid);
    const sharedKey = getLibrarySharedStatusCacheKey(user.uid);
    const scopedLikes = readLibraryLocalRecord<Record<string, { likeCount: number, likedByMe: boolean }>>(likeKey);
    const scopedShared = readLibraryLocalRecord<Record<string, { isPublic: boolean, checkedAt: number }>>(sharedKey);

    // One-time local migration only. No server access and no app-version invalidation.
    if (Object.keys(scopedLikes).length === 0) {
      const legacy = readLibraryLocalRecord<Record<string, { likeCount: number, likedByMe: boolean }>>('soridraw_like_count_cache');
      if (Object.keys(legacy).length > 0) {
        localStorage.setItem(likeKey, JSON.stringify(legacy));
        Object.assign(scopedLikes, legacy);
      }
    }
    if (Object.keys(scopedShared).length === 0) {
      const legacy = readLibraryLocalRecord<Record<string, { isPublic: boolean, checkedAt: number }>>('soridraw_shared_track_status_cache');
      if (Object.keys(legacy).length > 0) {
        localStorage.setItem(sharedKey, JSON.stringify(legacy));
        Object.assign(scopedShared, legacy);
      }
    }

    setLikesCache(scopedLikes);
    setSharedStatusCache(scopedShared);
  }, [libraryViewMode, user?.uid]);

  const handleRemoveFromPlaylist = async (item: PlaylistItem) => {
    if (!user || !activePlaylistId || playlistConfirmBusyRef.current || playlistConfirmClosingRef.current) return;
    
    const isShared = item.sourceType === 'shared_track';
    const msg = isShared 
      ? "이 공유곡을 내 플레이리스트에서 삭제할까요? 원곡자 데이터에는 영향이 없습니다."
      : "이 곡을 현재 플레이리스트에서 삭제할까요? 원곡은 삭제되지 않습니다.";

    setPlaylistConfirmAction({
      title: '리스트에서 삭제',
      message: msg,
      confirmLabel: '삭제',
      danger: true,
      onConfirm: async () => {
        try {
          await deletePlaylistItem(user.uid, activePlaylistId, item.id!);
          showToast("곡이 삭제되었습니다.");
        } catch (e) {
          console.error(e);
          showToast("곡 삭제에 실패했습니다.");
        }
      }
    });
  };

  const handleMoveToOtherPlaylist = (item: PlaylistItem) => {
    if (!user || !activePlaylistId) return;

    const isShared = item.sourceType === 'shared_track';
    const targetLists = isShared ? actualSharedPlaylists : actualNormalPlaylists;
    const availableLists = targetLists.filter(p => !(p as any).isFallback && p.id !== activePlaylistId);

    if (availableLists.length === 0) {
      showToast("이동할 대상 플레이리스트가 없습니다.");
      return;
    }

    setMoveSourceId(activePlaylistId);
    setMoveTargetIds([activePlaylistId]);
    setMoveModalArgs({ item });
  };

  const getWorkspaceColorField = () => filter === 'favorite' ? 'favoriteColorTags' : 'colorTags';
  const getWorkspaceColorKey = (group: any, idx: number, colorField = getWorkspaceColorField()) => `workspace:${colorField}:${group?.id || group?.trackId || 'unknown'}:${idx}`;
  const getPlaylistColorKey = (playlistId: string | null, itemId?: string | null) => `playlist:${playlistId || 'unknown'}:${itemId || 'unknown'}`;

  const COLOR_SYNC_USAGE_KEY = 'soridraw.colorSyncUsage.v1';
  const getColorSyncDateKey = () => new Date().toISOString().slice(0, 10);
  const getScopedColorStorageKey = (baseKey: string) => `${baseKey}.${user?.uid || 'anonymous'}`;
  const getColorSyncUsageStorageKey = () => getScopedColorStorageKey(COLOR_SYNC_USAGE_KEY);
  const getLibraryColorSyncCount = () => {
    try {
      const raw = localStorage.getItem(getColorSyncUsageStorageKey());
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed?.date === getColorSyncDateKey() ? Number(parsed?.count || 0) : 0;
    } catch {
      return 0;
    }
  };
  const markLibraryColorSynced = () => {
    if (isLibraryAdminUser) {
      setLibraryColorSyncTick((v) => v + 1);
      return;
    }
    const next = Math.min(5, getLibraryColorSyncCount() + 1);
    localStorage.setItem(getColorSyncUsageStorageKey(), JSON.stringify({ date: getColorSyncDateKey(), count: next }));
    setLibraryColorSyncTick((v) => v + 1);
  };
  const libraryColorSyncRemaining = isLibraryAdminUser ? 5 : Math.max(0, 5 - getLibraryColorSyncCount());
  const readLocalColorMap = (key: string): Record<string, string> => {
    try {
      const scopedRaw = localStorage.getItem(getScopedColorStorageKey(key));
      const legacyRaw = localStorage.getItem(key);
      const raw = scopedRaw || legacyRaw;
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  };
  const writeLocalColorMap = (key: string, value: Record<string, string>) => {
    try {
      localStorage.setItem(getScopedColorStorageKey(key), JSON.stringify(value));
    } catch (error) {
      console.warn('library color map save failed:', error);
    }
  };
  const getUnifiedColorSyncDescription = () => `색상 선택 즉시 기기 간 알림과 자동 저장이 시작됩니다.
저장이 끝나기 전에 앱을 닫으면 다음 실행 때 미완료 변경을 다시 처리합니다.
필요하면 이 버튼으로 저장을 다시 시도할 수 있습니다.`;

  const handleChangeColor = async (item: PlaylistItem, color: string | null, skipLivePreview = false) => {
    if (!activePlaylistId || !item.id) return;
    const targetPlaylistId = (item as any)?.playlistId || activePlaylistId;
    const key = getPlaylistColorKey(targetPlaylistId, item.id);
    const nextColor = color || 'gray';
    pendingPlaylistColorKeysRef.current.add(key);
    remotePlaylistColorRef.current.delete(key);
    playlistLocalColorHoldRef.current.set(key,nextColor);
    if(user?.uid)rememberLibraryColorReceipts(user.uid,Date.now(),
      [{scope:'playlist',key,color:nextColor as 'gray'|'red'|'orange'|'yellow'|'green'|'blue'|'purple'}],'local',true);
    const next={...playlistLocalColorMapRef.current,[key]:nextColor};
    playlistLocalColorMapRef.current=next;
    setPlaylistLocalColorMap(next);
    writeLocalColorMap('soridraw.library.playlistColorTags',next);
    if(user?.uid) {
      stageColorPending(user.uid,'playlist',key,nextColor);
      if (!skipLivePreview) {
        void publishColorSelectionPreview(user.uid,[{scope:'playlist',key,color:nextColor as 'gray'|'red'|'orange'|'yellow'|'green'|'blue'|'purple'}])
          .catch(error=>console.warn('[color] Library playlist live preview deferred',error));
      }
      libraryColorAutoRetryRef.current=0;
      scheduleLibraryColorAutoSave();
    }
  };

  const getPlaylistItemColor = (item: PlaylistItem, playlistId = activePlaylistId): string => {
    const key = getPlaylistColorKey(playlistId, item?.id);
    const local = playlistLocalColorMap[key];
    const localHold=playlistLocalColorHoldRef.current.get(key);
    if(localHold) return localHold;
    const remote=remotePlaylistColorRef.current.get(key);
    if(remote) return remote.color;
    if (pendingPlaylistColorKeysRef.current.has(key)) return local || 'gray';
    if (item && Object.prototype.hasOwnProperty.call(item, 'colorTag')) return item.colorTag || 'gray';
    return local || 'gray';
  };

  const getWorkspaceItemColor = (group: any, idx: number): string => {
    const colorField = getWorkspaceColorField();
    const key = getWorkspaceColorKey(group, idx, colorField);
    const local = workspaceLocalColorMap[key];
    const localHold=workspaceLocalColorHoldRef.current.get(key);
    if(localHold) return localHold;
    const remote=remoteWorkspaceColorRef.current.get(key);
    if(remote) return remote.color;
    if (pendingWorkspaceColorKeysRef.current.has(key)) return local || 'gray';
    const source = colorField === 'favoriteColorTags' ? group?.favoriteColorTags : group?.colorTags;
    if (source && Object.prototype.hasOwnProperty.call(source, String(idx))) return source[String(idx)] || 'gray';
    return local || 'gray';
  };

  const isWorkspaceItemVisible = (group: any, item: any, idx: number): boolean => {
    if (filter === 'trash') {
      if (!item?.hidden && !group?.hidden) return false;
    } else if (item?.hidden || group?.hidden) {
      return false;
    }

    if (workspaceColorFilter === 'all') return true;

    const color = getWorkspaceItemColor(group, idx);
    return workspaceColorFilter === 'gray' ? color === 'gray' : color === workspaceColorFilter;
  };

  const handleChangeWorkspaceColor = async (group: any, idx: number, color: string | null, skipLivePreview = false) => {
    if (!group?.id) {
      showToast("색상 정보를 저장할 수 없습니다.");
      return;
    }

    const colorField = getWorkspaceColorField();
    const nextColor = color || 'gray';
    const key = getWorkspaceColorKey(group, idx, colorField);
    pendingWorkspaceColorKeysRef.current.add(key);
    remoteWorkspaceColorRef.current.delete(key);
    workspaceLocalColorHoldRef.current.set(key,nextColor);
    if(user?.uid)rememberLibraryColorReceipts(user.uid,Date.now(),
      [{scope:'workspace',key,color:nextColor as 'gray'|'red'|'orange'|'yellow'|'green'|'blue'|'purple'}],'local',true);
    const next={...workspaceLocalColorMapRef.current,[key]:nextColor};
    workspaceLocalColorMapRef.current=next;
    setWorkspaceLocalColorMap(next);
    writeLocalColorMap('soridraw.library.workspaceColorTags',next);
    if(user?.uid) {
      stageColorPending(user.uid,'workspace',key,nextColor);
      if (!skipLivePreview) {
        void publishColorSelectionPreview(user.uid,[{scope:'workspace',key,color:nextColor as 'gray'|'red'|'orange'|'yellow'|'green'|'blue'|'purple'}])
          .catch(error=>console.warn('[color] Library workspace live preview deferred',error));
      }
      libraryColorAutoRetryRef.current=0;
      scheduleLibraryColorAutoSave();
    }

  };

  // A saved local color map is not server authority. Only stage an exact
  // workspace row AFTER its Firestore color update has committed. Reuse the
  // already-loaded full Catalog row; no extra Firestore query or collection scan.
  const stageConfirmedWorkspaceColors = (
    uid: string,
    confirmed: Array<{ trackId: string; field: 'colorTags' | 'favoriteColorTags'; index: string; color: string }>,
  ): void => {
    if (!uid || confirmed.length === 0 || auth.currentUser?.uid !== uid) return;
    const byId = new Map<string, any>();
    const cacheRows = libraryWorkspaceSession?.uid === uid ? libraryWorkspaceSession.tracks : [];
    for (const { trackId, field, index, color } of confirmed) {
      const source = byId.get(trackId)
        || tracks.find((track: any) => String(track?.id || '') === trackId)
        || cacheRows.find((track: any) => String(track?.id || '') === trackId);
      if (!source) continue; // Never publish a partial item.
      byId.set(trackId, {
        ...source,
        [field]: { ...(source[field] || {}), [index]: color === 'gray' ? null : color },
      });
    }
    if (!byId.size) return;
    schedulePreviewAdaptiveListIndexPublishIfDirty('library', uid, [...byId.values()], {
      hasMore: true, complete: false,
    });
  };

  const handleSyncLibraryColors = async () => {
    if (!user) {
      showToast('로그인이 필요합니다.');
      return;
    }
    if (!isLibraryAdminUser && getLibraryColorSyncCount() >= 5) {
      showToast('오늘 색상 동기화 횟수를 모두 사용했습니다.');
      return;
    }
    if (!pendingWorkspaceColorKeysRef.current.size && !pendingPlaylistColorKeysRef.current.size) {
      showToast('동기화할 색상 변경 내역이 없습니다.');
      return;
    }
    libraryColorAutoRetryRef.current = 0;
    await syncLibraryColorsOnExit(false);
  };

  const scheduleLibraryColorAutoSave = (delayMs = 220): void => {
    if (libraryColorAutoSaveTimerRef.current) clearTimeout(libraryColorAutoSaveTimerRef.current);
    libraryColorAutoSaveTimerRef.current = setTimeout(() => {
      libraryColorAutoSaveTimerRef.current = null;
      void syncLibraryColorsOnExit();
    }, delayMs);
  };

  const syncLibraryColorsOnExit = async (silent = true) => {
    const uid = libraryUserRef.current?.uid;
    if (!uid || auth.currentUser?.uid !== uid || libraryColorsAutoSyncingRef.current) return;

    const workspace = [...pendingWorkspaceColorKeysRef.current].map(key => ({
      key,
      color: workspaceLocalColorMapRef.current[key] || 'gray',
      pending: readColorPending(uid, 'workspace', key),
    }));
    const playlist = [...pendingPlaylistColorKeysRef.current].map(key => ({
      key,
      color: playlistLocalColorMapRef.current[key] || 'gray',
      pending: readColorPending(uid, 'playlist', key),
    }));
    if (!workspace.length && !playlist.length) return;

    const attemptedKeys = new Set([...workspace, ...playlist].map(entry => entry.key));
    libraryColorsAutoSyncingRef.current = true;
    let failed = false;
    let settled = false;
    const confirmed: Array<{ trackId: string; field: 'colorTags' | 'favoriteColorTags'; index: string; color: string }> = [];
    try {
      for (const entry of workspace) {
        if (auth.currentUser?.uid !== uid) return;
        if (!pendingWorkspaceColorKeysRef.current.has(entry.key)) continue;
        const [, field, trackId, index] = entry.key.split(':');
        if (!trackId || !/^\d+$/.test(index) || (field !== 'colorTags' && field !== 'favoriteColorTags')) continue;
        const current = readColorPending(uid, 'workspace', entry.key);
        if (current?.token !== entry.pending?.token) continue;
        try {
          await updateDoc(doc(db, 'suno_tracks', uid, 'tracks', trackId), {
            [field + '.' + index]: entry.color === 'gray' ? null : entry.color,
            updatedAt: serverTimestamp(),
          });
          confirmed.push({ trackId, field, index, color: entry.color });
          if (entry.pending) acknowledgeColorPending(uid, 'workspace', entry.pending);
          if (auth.currentUser?.uid === uid && workspaceLocalColorMapRef.current[entry.key] === entry.color
            && !readColorPending(uid, 'workspace', entry.key)) {
            pendingWorkspaceColorKeysRef.current.delete(entry.key);
            settled = true;
          }
        } catch (error) {
          failed = true;
          console.warn('Library workspace color retained for retry', error);
        }
      }
      for (const entry of playlist) {
        if (auth.currentUser?.uid !== uid) return;
        if (!pendingPlaylistColorKeysRef.current.has(entry.key)) continue;
        const [, playlistId, itemId] = entry.key.split(':');
        if (!playlistId || !itemId || playlistId === 'unknown' || itemId === 'unknown') continue;
        const current = readColorPending(uid, 'playlist', entry.key);
        if (current?.token !== entry.pending?.token) continue;
        try {
          await updatePlaylistItemColor(uid, playlistId, itemId, entry.color === 'gray' ? null : entry.color);
          if (entry.pending) acknowledgeColorPending(uid, 'playlist', entry.pending);
          if (auth.currentUser?.uid === uid && playlistLocalColorMapRef.current[entry.key] === entry.color
            && !readColorPending(uid, 'playlist', entry.key)) {
            pendingPlaylistColorKeysRef.current.delete(entry.key);
            settled = true;
          }
        } catch (error) {
          failed = true;
          console.warn('Library playlist color retained for retry', error);
        }
      }
      if (auth.currentUser?.uid !== uid) return;
      try {
        stageConfirmedWorkspaceColors(uid, confirmed);
      } catch (error) {
        console.warn('Library color Catalog staging unavailable', error);
      }
      if (!silent) {
        if (!failed) markLibraryColorSynced();
        showToast(failed ? '색상 변경사항 저장에 실패했습니다.' : '색상 변경사항을 저장했습니다.');
      }
    } finally {
      libraryColorsAutoSyncingRef.current = false;
      if (auth.currentUser?.uid === uid) {
        if (settled) setLibraryColorSyncTick(tick => tick + 1);
        if (failed && libraryColorAutoRetryRef.current < 2) {
          libraryColorAutoRetryRef.current += 1;
          scheduleLibraryColorAutoSave(libraryColorAutoRetryRef.current === 1 ? 3000 : 12000);
        } else if (!failed && (workspace.some(entry => readColorPending(uid, 'workspace', entry.key)?.token !== entry.pending?.token && pendingWorkspaceColorKeysRef.current.has(entry.key))
          || playlist.some(entry => readColorPending(uid, 'playlist', entry.key)?.token !== entry.pending?.token && pendingPlaylistColorKeysRef.current.has(entry.key))
          || [...pendingWorkspaceColorKeysRef.current, ...pendingPlaylistColorKeysRef.current].some(key => !attemptedKeys.has(key)))) {
          scheduleLibraryColorAutoSave();
        } else if (!failed) {
          libraryColorAutoRetryRef.current = 0;
        }
      }
    }
  };

  useEffect(() => {
    return () => {
      if(libraryColorAutoSaveTimerRef.current) clearTimeout(libraryColorAutoSaveTimerRef.current);
      libraryColorAutoSaveTimerRef.current=null;
      void syncLibraryColorsOnExit(true);
    };
  }, [user?.uid]);

  useEffect(() => {
    if(!user?.uid ||libraryColorHydratedUid!==user.uid)return;
    if((pendingWorkspaceColorKeysRef.current.size>0 && tracks.length>0)
      ||(pendingPlaylistColorKeysRef.current.size>0 && playlistItems.length>0)){
      scheduleLibraryColorAutoSave(500);
    }
  },[user?.uid,libraryColorHydratedUid,tracks,playlistItems]);

  const handleToggleWorkspaceFavorite = async (group: any, nextValue?: boolean) => {
    if (!user) {
      showToast("로그인이 필요합니다.");
      return;
    }

    if (!group?.id) {
      showToast("즐겨찾기 정보를 저장할 수 없습니다.");
      return;
    }

    const next = typeof nextValue === 'boolean' ? nextValue : !Boolean(group.favorite);

    try {
      const trackRef = doc(db, 'suno_tracks', user.uid, 'tracks', group.id);
      await updateDoc(trackRef, {
        favorite: next,
        favoriteUpdatedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      group.favorite = next;
      setTracks((prev) => prev.map((track) => track.id === group.id ? { ...track, favorite: next } : track));
      setPlaylistItems((prev) => prev.map((playlistItem: any) => {
        const match = String(playlistItem.sourceId || playlistItem.trackId || '') === String(group.id);
        return match && playlistItem.sourceType !== 'shared_track' ? { ...playlistItem, favorite: next } : playlistItem;
      }));
      window.dispatchEvent(new CustomEvent('soridraw:suno-favorite-changed', {
        detail: { trackId: group.id, favorite: next }
      }));
      showToast(next ? "즐겨찾기에 저장되었습니다." : "즐겨찾기에서 제외되었습니다.");
    } catch (e) {
      console.error('workspace favorite update failed:', e);
      showToast("즐겨찾기 변경에 실패했습니다.");
    }
  };

  const handleTogglePlaylistItemFavorite = async (item: PlaylistItem, nextValue?: boolean) => {
    if (!user || !item) {
      showToast("즐겨찾기 정보를 저장할 수 없습니다.");
      return;
    }

    if ((item as any).sourceType === 'shared_track' || libraryViewMode === 'sharedPlaylist' || activePlaylistSection === 'shared') {
      showToast("공유 플레이리스트 곡은 즐겨찾기를 사용할 수 없습니다.");
      return;
    }

    const sourceTrack = getPlaylistItemSourceTrack(item);
    const sourceTrackId = String((sourceTrack as any)?.id || (sourceTrack as any)?.trackId || (item as any).sourceId || (item as any).trackId || '').trim();
    if (!sourceTrackId) {
      showToast("원본 곡 정보를 찾을 수 없습니다.");
      return;
    }

    const itemAudio = String((item as any).audioUrl || (item as any).streamAudioUrl || (item as any).audio_url || '').trim();
    const currentValue = Boolean((sourceTrack as any)?.favorite ?? (item as any).favorite);
    const next = typeof nextValue === 'boolean' ? nextValue : !currentValue;

    try {
      const ownerUid = String((sourceTrack as any)?.ownerUid || (item as any).ownerUid || user.uid);
      const trackRef = doc(db, 'suno_tracks', ownerUid, 'tracks', sourceTrackId);
      await updateDoc(trackRef, {
        favorite: next,
        favoriteUpdatedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      (item as any).favorite = next;
      setTracks((prev) => prev.map((track: any) => {
        const match = String(track.id) === sourceTrackId || String(track.trackId || '') === sourceTrackId;
        return match ? { ...track, favorite: next } : track;
      }));
      setPlaylistItems((prev) => prev.map((playlistItem: any) => {
        const playlistSourceId = String(playlistItem.sourceId || playlistItem.trackId || '');
        const playlistAudio = String(playlistItem.audioUrl || playlistItem.streamAudioUrl || playlistItem.audio_url || '').trim();
        const match =
          playlistItem.id === item.id ||
          playlistSourceId === sourceTrackId ||
          (itemAudio && playlistAudio === itemAudio);
        return match ? { ...playlistItem, favorite: next, sourceId: playlistItem.sourceType === 'shared_track' ? playlistItem.sourceId : sourceTrackId } : playlistItem;
      }));
      window.dispatchEvent(new CustomEvent('soridraw:suno-favorite-changed', {
        detail: { trackId: sourceTrackId, playlistItemId: item.id, favorite: next }
      }));
      showToast(next ? "즐겨찾기에 저장되었습니다." : "즐겨찾기에서 제외되었습니다.");
    } catch (e) {
      console.error('playlist source favorite update failed:', e);
      showToast("즐겨찾기 변경에 실패했습니다.");
    }
  };

  const handleCustomSort = async (itemA: PlaylistItem, itemB: PlaylistItem) => {
    if (!user || !activePlaylistId) return;
    try {
      await swapPlaylistItemOrder(user.uid, activePlaylistId, itemA, itemB);
    } catch (e) {
      console.error(e);
      showToast("순서 변경에 실패했습니다.");
    }
  };

  const handleToggleLike = async (item: PlaylistItem) => {
    if (!user) {
      showToast("로그인이 필요합니다.");
      return;
    }
    
    const globalId = getTrackGlobalId(item);
    const cached = likesCache[globalId] || { likeCount: 0, likedByMe: false };
    
    // Optimistic UI update
    const newLikedByMe = !cached.likedByMe;
    const newCount = newLikedByMe ? cached.likeCount + 1 : Math.max(0, cached.likeCount - 1);
    
    const newCacheValue = { likeCount: newCount, likedByMe: newLikedByMe };
    setLikesCache(prev => ({ ...prev, [globalId]: newCacheValue }));
    
    // Also update localStorage immediately so it doesn't revert during re-render
    const likeCacheKey = getLibraryLikeCacheKey(user.uid);
    const currentLikesCache = readLibraryLocalRecord<Record<string, { likeCount: number, likedByMe: boolean }>>(likeCacheKey);
    currentLikesCache[globalId] = newCacheValue;
    localStorage.setItem(likeCacheKey, JSON.stringify(currentLikesCache));

    try {
      const actual = await toggleTrackLike(globalId, user.uid, newLikedByMe);
      // The mutation reads the canonical relation, so a stale/new-device cache
      // self-corrects on the actual click instead of paying per-card entry reads.
      if (actual.likeCount !== newCount || actual.likedByMe !== newLikedByMe) {
        const syncedCacheValue = { likeCount: actual.likeCount, likedByMe: actual.likedByMe };
        setLikesCache(prev => ({ ...prev, [globalId]: syncedCacheValue }));
        
        const finalCache = readLibraryLocalRecord<Record<string, { likeCount: number, likedByMe: boolean }>>(likeCacheKey);
        finalCache[globalId] = syncedCacheValue;
        localStorage.setItem(likeCacheKey, JSON.stringify(finalCache));
      }
    } catch (e) {
      console.error(e);
      showToast("좋아요 변경에 실패했습니다.");
      // Rollback
      setLikesCache(prev => ({ ...prev, [globalId]: cached }));
      const rbCache = readLibraryLocalRecord<Record<string, { likeCount: number, likedByMe: boolean }>>(likeCacheKey);
      rbCache[globalId] = cached;
      localStorage.setItem(likeCacheKey, JSON.stringify(rbCache));
    }
  };

  const getCompletedSunoRescueUrl = (source: any, preferredAudioId = '') => {
    if (!source || typeof source !== 'object') return '';
    const rescueMap = source.audioRescue;
    if (!rescueMap || typeof rescueMap !== 'object') return '';

    const entries = Object.values(rescueMap).filter((entry: any) => entry && typeof entry === 'object') as any[];
    const normalizedAudioId = String(preferredAudioId || '').trim();
    const eligible = normalizedAudioId
      ? entries.filter((entry: any) => String(entry?.audioId || entry?.audio_id || '').trim() === normalizedAudioId)
      : entries.length === 1 ? entries : [];

    for (const entry of eligible) {
      const status = String(entry?.status || '').trim().toLowerCase();
      if (status && !['completed', 'success', 'complete'].includes(status)) continue;
      const url = String(entry?.audioUrl || entry?.audio_url || entry?.url || '').trim();
      if (url) return url;
    }
    return '';
  };

  const getPlayableUrlFromSource = (source: any, preferredAudioId = '') => {
    if (!source || typeof source !== 'object') return '';

    // A completed rescue is a durable file that has already been paid for and
    // stored. Prefer it over an expired provider MP3 URL when the row/audio id
    // matches. This is metadata-only reuse; no conversion/generation call occurs.
    const completedRescueUrl = getCompletedSunoRescueUrl(source, preferredAudioId);
    if (completedRescueUrl) return completedRescueUrl;

    const candidates = [
      source.audioUrl,
      source.streamAudioUrl,
      source.audio_url,
      source.stream_audio_url,
      source.url,
      source.downloadUrl,
      source.download_url,
      source.playUrl,
      source.play_url,
      source.mediaUrl,
      source.media_url,
      source.mp3Url,
      source.mp3_url,
    ];
    for (const candidate of candidates) {
      const normalized = String(candidate || '').trim();
      if (normalized) return normalized;
    }
    return '';
  };

  const getAudioUrl = (item: any, group: any) => {
    const preferredAudioId = String(item?.id || item?.audioId || item?.audio_id || '').trim();
    return getPlayableUrlFromSource(item, preferredAudioId)
      || getPlayableUrlFromSource(group, preferredAudioId)
      || '';
  };

  const getTitle = (item: any, group: any, idx: number) => {
    return item?.title || item?.name || group?.title || `Suno Track ${idx + 1}`;
  };

  const getSunoModelVersionLabel = (item: any, group: any) => {
    const raw = item?.sunoVersion || item?.model || item?.requestPayload?.sunoVersion || item?.requestPayload?.model || group?.sunoVersion || group?.model || group?.requestPayload?.sunoVersion || group?.requestPayload?.model;
    if (!raw) return '';
    const normalized = String(raw).trim().toUpperCase().replace(/-/g, '_').replace(/\./g, '_');
    if (normalized === 'V5_5' || normalized === '5_5') return 'v5.5';
    if (normalized === 'V5' || normalized === '5') return 'v5';
    if (normalized === 'V4_5' || normalized === '4_5') return 'v4.5';
    return String(raw).replace(/^v/i, 'v');
  };

  const getSunoModelVersionBadgeClass = (label: string) => {
    const normalized = String(label || '').trim().toLowerCase();
    if (normalized === 'v5.5' || normalized === '5.5') {
      return 'border-[#EC5BA6]/35 bg-[#EC5BA6]/14 text-[#FFB4D7] shadow-[0_0_14px_rgba(236,91,166,0.18)]';
    }
    if (normalized === 'v5' || normalized === '5') {
      return 'border-[#9B7AE6]/35 bg-[#9B7AE6]/14 text-[#CAB8FF] shadow-[0_0_14px_rgba(155,122,230,0.18)]';
    }
    if (normalized === 'v4.5' || normalized === '4.5') {
      return 'border-[#4CB3D8]/35 bg-[#4CB3D8]/14 text-[#A8E8FF] shadow-[0_0_14px_rgba(76,179,216,0.18)]';
    }
    return 'border-white/20 bg-white/10 text-white/70';
  };

  const getImageUrl = (item: any, group: any) => {
    return item?.imageUrl || item?.image_url || group?.imageUrl || '';
  };

  const getDuration = (item: any, group: any) => {
    const rawVal = item?.duration ?? item?.durationSeconds ?? item?.duration_seconds ?? item?.metadata?.duration ?? item?.metadata?.durationSeconds ?? item?.metadata?.duration_seconds ?? item?.metadata?.playDuration ?? item?.playDuration ?? group?.duration ?? group?.durationSeconds;
    if (rawVal === undefined || rawVal === null) return null;
    const num = Number(rawVal);
    if (Number.isFinite(num) && num > 0) return num;
    return null;
  };

  const getPlaylistItemSourceTrack = (item: any) => {
    if (!item || item.sourceType === 'shared_track') return null;

    const candidateIds = [
      item.sourceId,
      item.trackId,
      item.originalTrackId,
      item.parentTrackId
    ]
      .filter((value) => value !== undefined && value !== null && String(value).trim().length > 0)
      .map((value) => String(value));

    let found = tracks.find((track: any) => {
      const trackIds = [track.id, track.trackId, track.sourceId, track.taskId]
        .filter((value) => value !== undefined && value !== null && String(value).trim().length > 0)
        .map((value) => String(value));
      return candidateIds.some((id) => trackIds.includes(id));
    });
    if (found) return found;

    const itemAudio = String(item.audioUrl || item.streamAudioUrl || item.audio_url || '').trim();
    if (itemAudio) {
      found = tracks.find((track: any) => {
        const directAudio = String(track.audioUrl || track.streamAudioUrl || track.audio_url || '').trim();
        if (directAudio && directAudio === itemAudio) return true;
        return extractSunoData(track).some((subItem: any) => {
          const subAudio = String(subItem.audioUrl || subItem.streamAudioUrl || subItem.audio_url || subItem.url || '').trim();
          return subAudio && subAudio === itemAudio;
        });
      });
      if (found) return found;
    }

    const itemTitle = String(item.title || '').trim();
    const itemDuration = Number(item.duration || 0);
    if (itemTitle) {
      found = tracks.find((track: any) => {
        const directTitle = String(track.title || '').trim();
        if (directTitle && directTitle === itemTitle) return true;
        return extractSunoData(track).some((subItem: any) => {
          const subTitle = String(subItem.title || subItem.name || '').trim();
          const subDuration = Number(subItem.duration || subItem.durationSeconds || 0);
          return subTitle === itemTitle && (!itemDuration || !subDuration || Math.abs(subDuration - itemDuration) < 2);
        });
      });
    }

    return found || null;
  };

  const getPlaylistItemSourceTrackId = (item: any) => {
    const sourceTrack = getPlaylistItemSourceTrack(item);
    return sourceTrack?.id ? String(sourceTrack.id) : String(item?.sourceId || item?.trackId || '').trim();
  };

  const hasBeenPlayed = (target: any) => Boolean(
    target?.playedAt ||
    target?.firstPlayedAt ||
    target?.lastPlayedAt ||
    target?.hasPlayed ||
    target?.played === true
  );

  const isSharedPlaylistItem = (item: any) => Boolean(
    item?.sourceType === 'shared_track' ||
    libraryViewMode === 'sharedPlaylist' ||
    activePlaylistSection === 'shared'
  );

  const isSharedPlaylistItemPlayedLocal = (item: any) => {
    const keys = getSharedPlayedKeys(item);
    return keys.some((key) => Boolean(sharedPlayedMap[key]));
  };

  const markSharedPlaylistItemPlayedLocal = (item: any, playedAt: string) => {
    const keys = getSharedPlayedKeys(item);
    if (keys.length === 0) return;

    setSharedPlayedMap((prev) => {
      const next = { ...prev };
      keys.forEach((key) => {
        next[key] = playedAt;
      });

      try {
        localStorage.setItem(SHARED_PLAYED_STORAGE_KEY, JSON.stringify(next));
      } catch (error) {
        console.warn('save shared playlist played map failed:', error);
      }

      return next;
    });
  };

  const isWorkspaceItemUnplayed = (group: any, item: any, idx: number) => {
    const audioUrl = getAudioUrl(item, group);
    const duration = getDuration(item, group);
    const completed = Boolean(audioUrl && duration !== null && group?.status === 'completed');
    if (!completed) return false;

    const playedMap = group?.playedItemIndexes || group?.playedItems || {};
    const playedByIndex = playedMap?.[String(idx)] || playedMap?.[idx];
    return !(hasBeenPlayed(item) || hasBeenPlayed(playedByIndex));
  };

  const markWorkspaceItemPlayed = async (group: any, idx: number) => {
    if (!user || !group?.id) return;
    const sourceItem = extractSunoData(group)[idx] || group;
    if (!isWorkspaceItemUnplayed(group, sourceItem, idx)) return;
    const playedAt = new Date().toISOString();

    setTracks((prev) => prev.map((track: any) => {
      if (track.id !== group.id) return track;
      const next = { ...track, playedItemIndexes: { ...(track.playedItemIndexes || {}), [String(idx)]: { playedAt } } };
      if (Array.isArray(track.sunoData)) {
        next.sunoData = track.sunoData.map((entry: any, entryIndex: number) => entryIndex === idx ? { ...entry, playedAt, hasPlayed: true } : entry);
      }
      return next;
    }));

    try {
      const trackRef = doc(db, 'suno_tracks', user.uid, 'tracks', group.id);
      if (Array.isArray(group.sunoData) && group.sunoData.length > 0) {
        const nextSunoData = group.sunoData.map((entry: any, entryIndex: number) => entryIndex === idx ? { ...entry, playedAt, hasPlayed: true } : entry);
        await updateDoc(trackRef, {
          sunoData: nextSunoData,
          [`playedItemIndexes.${idx}`]: { playedAt },
          updatedAt: serverTimestamp()
        });
      } else {
        await updateDoc(trackRef, {
          playedAt,
          hasPlayed: true,
          [`playedItemIndexes.${idx}`]: { playedAt },
          updatedAt: serverTimestamp()
        });
      }
    } catch (e) {
      console.warn('mark workspace item played failed:', e);
    }
  };

  const isPlaylistItemUnplayed = (item: any) => {
    if (!item?.audioUrl && !item?.streamAudioUrl && !item?.audio_url) return false;
    if (formatPlaylistDuration(item.duration) === '--:--') return false;

    if (isSharedPlaylistItem(item) && isSharedPlaylistItemPlayedLocal(item)) return false;

    const sourceTrack = getPlaylistItemSourceTrack(item);
    const itemAudio = String(item?.audioUrl || item?.streamAudioUrl || item?.audio_url || '').trim();
    const sourceItems = sourceTrack ? extractSunoData(sourceTrack) : [];
    const sourceItem = sourceItems.find((entry: any) => String(getAudioUrl(entry, sourceTrack) || '').trim() === itemAudio);
    return !(hasBeenPlayed(item) || hasBeenPlayed(sourceItem));
  };

  const markPlaylistItemPlayed = async (item: any) => {
    if (!user || !item) return;
    if (!isPlaylistItemUnplayed(item)) return;
    const playedAt = new Date().toISOString();
    const itemAudio = String(item?.audioUrl || item?.streamAudioUrl || item?.audio_url || '').trim();

    if (isSharedPlaylistItem(item)) {
      markSharedPlaylistItemPlayedLocal(item, playedAt);
    }

    setPlaylistItems((prev) => prev.map((playlistItem: any) => playlistItem.id === item.id ? { ...playlistItem, playedAt, hasPlayed: true } : playlistItem));

    const sourceTrack = getPlaylistItemSourceTrack(item);
    if (sourceTrack?.id && item?.sourceType !== 'shared_track') {
      const sourceItems = extractSunoData(sourceTrack);
      const sourceIdx = sourceItems.findIndex((entry: any) => String(getAudioUrl(entry, sourceTrack) || '').trim() === itemAudio);
      setTracks((prev) => prev.map((track: any) => {
        if (String(track.id) !== String(sourceTrack.id)) return track;
        const next = { ...track };
        if (sourceIdx >= 0) {
          next.playedItemIndexes = { ...(track.playedItemIndexes || {}), [String(sourceIdx)]: { playedAt } };
          if (Array.isArray(track.sunoData)) {
            next.sunoData = track.sunoData.map((entry: any, entryIndex: number) => entryIndex === sourceIdx ? { ...entry, playedAt, hasPlayed: true } : entry);
          }
        } else {
          next.playedAt = playedAt;
          next.hasPlayed = true;
        }
        return next;
      }));

      try {
        const ownerUid = String((sourceTrack as any)?.ownerUid || (item as any)?.ownerUid || user.uid);
        const trackRef = doc(db, 'suno_tracks', ownerUid, 'tracks', sourceTrack.id);
        if (sourceIdx >= 0 && Array.isArray((sourceTrack as any).sunoData)) {
          const nextSunoData = (sourceTrack as any).sunoData.map((entry: any, entryIndex: number) => entryIndex === sourceIdx ? { ...entry, playedAt, hasPlayed: true } : entry);
          await updateDoc(trackRef, {
            sunoData: nextSunoData,
            [`playedItemIndexes.${sourceIdx}`]: { playedAt },
            updatedAt: serverTimestamp()
          });
        } else {
          await updateDoc(trackRef, { playedAt, hasPlayed: true, updatedAt: serverTimestamp() });
        }
      } catch (e) {
        console.warn('mark playlist source item played failed:', e);
      }
    }
  };


  const normalizePlayableUrl = (value: any) => String(value || '').trim();

  const getCurrentPlayableUrl = () => {
    const parent: any = currentTrack?.parent || {};
    return normalizePlayableUrl(getPlayableUrlFromSource(currentTrack as any) || getPlayableUrlFromSource(parent));
  };

  const isSamePlayableUrl = (candidateUrl: any) => {
    const currentUrl = getCurrentPlayableUrl();
    const nextUrl = normalizePlayableUrl(candidateUrl);
    return Boolean(currentUrl && nextUrl && currentUrl === nextUrl);
  };

  const isCurrentWorkspaceItem = (group: any, item: any, idx: number) => {
    if (!currentTrack) return false;
    const audioUrl = getAudioUrl(item, group);
    if (isSamePlayableUrl(audioUrl)) return true;

    const parent: any = currentTrack.parent || {};
    const groupId = String(group?.id || group?.trackId || group?.sourceId || '').trim();
    const parentIds = [parent.id, parent.trackId, parent.sourceId]
      .filter((value) => value !== undefined && value !== null && String(value).trim().length > 0)
      .map((value) => String(value));

    return Boolean(groupId && parentIds.includes(groupId) && Number((currentTrack as any).index) === idx);
  };

  const isCurrentPlaylistItem = (item: any) => {
    if (!currentTrack) return false;
    if (isSamePlayableUrl(item?.audioUrl || item?.streamAudioUrl || item?.audio_url)) return true;

    const itemId = String(item?.id || '').trim();
    const sourceId = String(getPlaylistItemSourceTrackId(item) || item?.sourceId || item?.trackId || '').trim();
    const parent: any = currentTrack.parent || {};
    const currentIds = [
      (currentTrack as any)?.trackId,
      (currentTrack as any)?.id,
      (currentTrack as any)?.sourceId,
      parent.id,
      parent.trackId,
      parent.sourceId
    ]
      .filter((value) => value !== undefined && value !== null && String(value).trim().length > 0)
      .map((value) => String(value));

    return Boolean((itemId && currentIds.includes(itemId)) || (sourceId && currentIds.includes(sourceId)));
  };

  const extractSunoData = (group: any) => {
    let sunoData = null;
    if (Array.isArray(group?.sunoData) && group.sunoData.length > 0) {
      sunoData = group.sunoData;
    } else if (Array.isArray(group?.apiStatusResponse?.data?.response?.sunoData) && group.apiStatusResponse.data.response.sunoData.length > 0) {
      sunoData = group.apiStatusResponse.data.response.sunoData;
    } else if (Array.isArray(group?.apiResponse?.response?.sunoData) && group.apiResponse.response.sunoData.length > 0) {
      sunoData = group.apiResponse.response.sunoData;
    }

    if (sunoData) {
      return sunoData;
    }

    const playableUrl = getPlayableUrlFromSource(group);
    return [{
      audioUrl: playableUrl,
      streamAudioUrl: playableUrl,
      url: playableUrl,
      title: group?.title,
      imageUrl: group?.imageUrl || group?.image_url,
      duration: getDuration(group, group),
      hidden: !!group?.hidden
    }];
  };

  const hasStableLibraryResult = (group: any) => {
    if (!group) return false;
    const normalizedStatus = String(group.status || '').trim().toLowerCase();
    if (['completed', 'success', 'complete'].includes(normalizedStatus)) return true;

    const items = extractSunoData(group);
    const hasFullyPlayableItems = items.length > 0 && items.every((item: any) => {
      const audioUrl = String(getAudioUrl(item, group) || '').trim();
      return Boolean(audioUrl) && getDuration(item, group) !== null;
    });
    if (hasFullyPlayableItems) return true;

    const rescueEntries = Object.values(group?.audioRescue || {}) as any[];
    return rescueEntries.some((entry: any) => {
      const rescueStatus = String(entry?.status || '').trim().toLowerCase();
      const rescueUrl = String(entry?.audioUrl || entry?.audio_url || entry?.url || '').trim();
      return Boolean(rescueUrl) && (!rescueStatus || ['completed', 'success', 'complete'].includes(rescueStatus));
    });
  };

  const getLibraryGenerationCreatedAtMs = (group: any): number => {
    const createdAt = group?.createdAt;
    if (!createdAt) return 0;
    try {
      if (typeof createdAt?.toMillis === 'function') return createdAt.toMillis();
      if (typeof createdAt?.seconds === 'number') return createdAt.seconds * 1000;
      if (typeof createdAt?._seconds === 'number') return createdAt._seconds * 1000;
      if (typeof createdAt?.toDate === 'function') return createdAt.toDate().getTime();
      if (typeof createdAt === 'string' || typeof createdAt === 'number') {
        const parsed = new Date(createdAt).getTime();
        return Number.isFinite(parsed) ? parsed : 0;
      }
    } catch {}
    return 0;
  };

  const hasAnyPlayableLibraryOutput = (group: any): boolean => {
    const items = extractSunoData(group);
    const hasDirectOutput = items.some((item: any) => Boolean(String(getAudioUrl(item, group) || '').trim()));
    if (hasDirectOutput) return true;
    const rescueEntries = Object.values(group?.audioRescue || {}) as any[];
    return rescueEntries.some((entry: any) => Boolean(String(entry?.audioUrl || entry?.audio_url || entry?.url || '').trim()));
  };

  // Only a genuinely recent pending task may be labelled `생성 중`.
  // Old/cache-restored pending records are historical reconciliation states,
  // not active generation. Missing timestamps are treated as non-active too.
  const isLibraryActiveGeneration = (group: any): boolean => {
    if (!group?.taskId) return false;
    const status = String(group?.status || '').trim().toLowerCase();
    if (!['processing', 'submitted', 'pending', 'generating', 'queued', 'queue', 'running', 'in_progress'].includes(status)) return false;
    const createdAtMs = getLibraryGenerationCreatedAtMs(group);
    if (!createdAtMs) return false;
    const elapsedMs = Date.now() - createdAtMs;
    return elapsedMs >= 0 && elapsedMs <= 10 * 60 * 1000;
  };

  const isTrackStuck = (group: any) => {
    if (!group || !group.id) return false;

    const statusStr = String(group.status || '').toLowerCase();
    
    // Normal completed tracks should absolutely NEVER be marked as failed
    if (statusStr === 'completed' || statusStr === 'success') {
      return false;
    }

    // Check if we already have audio or sunodata or audiurls
    const items = extractSunoData(group);
    const hasAudioUrl = items.some((item: any) => {
      const url = getAudioUrl(item, group);
      return typeof url === 'string' && url.trim().length > 0;
    });
    const hasAudioUrls = Array.isArray(group?.audioUrls) && group.audioUrls.some((entry: any) => {
      const rawUrl = typeof entry === 'string'
        ? entry
        : entry?.url || entry?.audio_url || entry?.audioUrl || '';
      return typeof rawUrl === 'string' && rawUrl.trim().length > 0;
    });

    if (hasAudioUrl || hasAudioUrls) {
      return false;
    }

    // Must be in one of these generating/pending/processing statuses, or status is empty/null/missing while loading
    const isPendingStatus = !statusStr || ['processing', 'pending', 'generating', 'submitted', 'queued', 'queue', 'running', 'in_progress', '생성', '진행', '대기'].includes(statusStr);
    if (!isPendingStatus) return false;

    // Let's get the creation time
    let createdTime = 0;
    if (group.createdAt?.seconds) {
      createdTime = group.createdAt.seconds * 1000;
    } else if (group.createdAt?.toDate) {
      createdTime = group.createdAt.toDate().getTime();
    } else if (typeof group.createdAt === 'string' || typeof group.createdAt === 'number') {
      createdTime = new Date(group.createdAt).getTime();
    }

    if (!createdTime) return false;

    const elapsedMs = Date.now() - createdTime;
    const isTimedOut = elapsedMs > 3 * 60 * 1000; // 3 minutes timeout

    return isTimedOut;
  };



  const isTrackPastAutoCheckWindow = (group: any) => {
    if (!isTrackStuck(group)) return false;

    let createdTime = 0;
    if (group?.createdAt?.seconds) {
      createdTime = group.createdAt.seconds * 1000;
    } else if (group?.createdAt?.toDate) {
      createdTime = group.createdAt.toDate().getTime();
    } else if (typeof group?.createdAt === 'string' || typeof group?.createdAt === 'number') {
      createdTime = new Date(group.createdAt).getTime();
    }

    if (!createdTime || !Number.isFinite(createdTime)) return false;
    return Date.now() - createdTime > 10 * 60 * 1000;
  };

  const collectStatusCandidates = (source: any): string[] => {
    const candidates: string[] = [];
    const pushValue = (value: any) => {
      if (value === undefined || value === null) return;
      if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
        candidates.push(String(value).trim().toLowerCase());
      }
    };

    const visit = (obj: any, depth = 0) => {
      if (!obj || depth > 5 || typeof obj !== 'object') return;
      if (Array.isArray(obj)) {
        obj.slice(0, 12).forEach((item) => visit(item, depth + 1));
        return;
      }

      Object.entries(obj).forEach(([key, value]) => {
        const normalizedKey = String(key).toLowerCase();
        if (
          normalizedKey === 'status' ||
          normalizedKey === 'state' ||
          normalizedKey === 'taskstatus' ||
          normalizedKey === 'task_status' ||
          normalizedKey === 'generationstatus' ||
          normalizedKey === 'generation_status' ||
          normalizedKey === 'code'
        ) {
          pushValue(value);
        }
        if (value && typeof value === 'object') visit(value, depth + 1);
      });
    };

    visit(source);
    return candidates;
  };

  const resolveSunoStatusFromResponse = (data: any) => {
    const candidates = collectStatusCandidates(data);
    const raw = candidates.join(' | ');
    const failed = candidates.some((value) =>
      /fail|failed|failure|error|errored|reject|rejected|cancel|cancelled|canceled|timeout|timed_out|expired|실패|취소|오류/.test(value)
    );
    if (failed) return { status: 'failed', raw };

    const completed = candidates.some((value) =>
      /complete|completed|success|succeeded|done|finished|finish|ready|generated|완료|성공/.test(value)
    );
    if (completed) return { status: 'completed', raw };

    const processing = candidates.some((value) =>
      /processing|pending|queued|queue|running|submitted|in_progress|generating|생성|진행|대기/.test(value)
    );
    if (processing) return { status: 'processing', raw };

    return { status: null, raw };
  };

  const extractStatusSunoData = (data: any) => {
    const candidates = [
      data?.sunoData,
      data?.data?.sunoData,
      data?.response?.sunoData,
      data?.data?.response?.sunoData,
      data?.result?.sunoData,
      data?.data?.result?.sunoData,
      data?.tracks,
      data?.data?.tracks,
      data?.response?.tracks,
      data?.data?.response?.tracks,
      data?.audios,
      data?.data?.audios,
    ];
    return candidates.find((value) => Array.isArray(value) && value.length > 0) || null;
  };

  const isMeaningfulSunoFailureText = (value: any) => {
    const text = String(value || '').trim();
    if (!text) return false;
    // Cloud Function wrappers often return msg/message: "success" even when the provider task itself failed.
    // Do not show that wrapper text as the failure reason in the app.
    if (/^(success|ok|complete|completed|done|true)$/i.test(text)) return false;
    return true;
  };

  const getSunoFailureReason = (data: any, rawStatus?: string | null) => {
    const candidates = [
      data?.errorMessage,
      data?.failedReason,
      data?.failureReason,
      data?.reason,
      data?.error,
      data?.data?.errorMessage,
      data?.data?.failedReason,
      data?.data?.failureReason,
      data?.data?.reason,
      data?.data?.error,
      data?.response?.errorMessage,
      data?.response?.failedReason,
      data?.response?.failureReason,
      data?.response?.reason,
      data?.response?.error,
      data?.data?.response?.errorMessage,
      data?.data?.response?.failedReason,
      data?.data?.response?.failureReason,
      data?.data?.response?.reason,
      data?.data?.response?.error,
    ];

    const found = candidates.find(isMeaningfulSunoFailureText);
    if (found) {
      const foundStr = String(found).trim();
      // Remove any internal http code or debug payload slop from the reason string if present
      if (foundStr.length > 0 && !/pending|success|completed|complete/i.test(foundStr)) {
        return foundStr;
      }
    }
    return '';
  };

  const getSunoFailureDisplayMessage = (group: any) => {
    if (!group) return '알 수 없는 오류가 발생했습니다.';

    const dbReason = String(group.failureReason || group.errorMessage || '').trim();
    
    // Check if it's a timeout (stuck error)
    const isTimeout = 
      dbReason.toLowerCase().includes('시간 초과') || 
      dbReason.toLowerCase().includes('timeout') || 
      dbReason.toLowerCase().includes('timed_out') || 
      dbReason.toLowerCase().includes('시간초과') ||
      dbReason.toLowerCase().includes('3분 경과') ||
      dbReason.toLowerCase().includes('20분 경과');

    if (isTimeout) {
      return 'Music API에서 완료 결과를 받지 못했습니다. 다시 생성해주세요.';
    }

    // Default or explicit error message
    if (dbReason && !/pending|success|completed|complete/i.test(dbReason) && dbReason.length > 2) {
      return dbReason;
    }

    return 'Suno 생성 과정에서 오류가 발생했습니다. 잠시 후 다시 생성해주세요.';
  };

  const syncStatusResponseToFirestore = async (trackId: string, taskId: string, data: any) => {
    const currentUser = auth.currentUser;
    if (!currentUser || !trackId) return { status: null as string | null, raw: '' };

    const resolved = resolveSunoStatusFromResponse(data);
    const currentTrack = tracks.find((track: any) => String(track?.id || '') === String(trackId));
    if (currentTrack && hasStableLibraryResult(currentTrack) && resolved.status !== 'completed') {
      return { status: 'completed' as string | null, raw: resolved.raw || '' };
    }

    const updatePayload: any = {
      apiStatusResponse: data || null,
      lastStatusCheckedAt: serverTimestamp(),
      lastStatusRaw: resolved.raw || null,
    };

    if (taskId) updatePayload.taskId = taskId;

    if (resolved.status === 'failed') {
      updatePayload.status = 'failed';
      updatePayload.failedAt = serverTimestamp();
      updatePayload.failureReason = getSunoFailureReason(data, resolved.raw);
    } else if (resolved.status === 'completed') {
      updatePayload.status = 'completed';
      updatePayload.completedAt = serverTimestamp();
      // Clear any stale timeout/failure metadata from older recovery paths.
      updatePayload.failedAt = null;
      updatePayload.failureReason = null;
      updatePayload.errorMessage = null;
      const nextSunoData = extractStatusSunoData(data);
      if (nextSunoData) updatePayload.sunoData = nextSunoData;
    } else if (resolved.status === 'processing') {
      updatePayload.status = 'processing';
    }

    if (resolved.status) {
      await updateDoc(doc(db, 'suno_tracks', currentUser.uid, 'tracks', trackId), updatePayload);
    } else {
      await updateDoc(doc(db, 'suno_tracks', currentUser.uid, 'tracks', trackId), updatePayload);
    }

    // Reflect confirmed status immediately in the mounted Library and its shared
    // SPA session cache. This prevents a completed response from leaving the old
    // `상태 확인 필요` badge visible until a later Firestore/cache refresh.
    if (resolved.status) {
      const localPatch: any = {
        status: resolved.status,
        apiStatusResponse: data || null,
        lastStatusRaw: resolved.raw || null,
      };
      if (resolved.status === 'completed') {
        localPatch.failedAt = null;
        localPatch.failureReason = null;
        localPatch.errorMessage = null;
        if (updatePayload.sunoData) localPatch.sunoData = updatePayload.sunoData;
      } else if (resolved.status === 'failed') {
        localPatch.failureReason = updatePayload.failureReason || null;
        localPatch.errorMessage = updatePayload.failureReason || null;
      }

      setTracks((prev) => prev.map((track: any) =>
        String(track?.id || '') === String(trackId)
          ? { ...track, ...localPatch }
          : track
      ));

      if (libraryWorkspaceSession?.uid === currentUser.uid) {
        libraryWorkspaceSession.tracks = libraryWorkspaceSession.tracks.map((track: any) =>
          String(track?.id || '') === String(trackId)
            ? { ...track, ...localPatch }
            : track
        );
        saveLibraryWorkspaceTrackCache(currentUser.uid, libraryWorkspaceSession.tracks);
        emitLibraryWorkspaceSession(libraryWorkspaceSession);
      }
    }

    return resolved;
  };


  useEffect(() => {
    const handleRecoveredAudioUrl = (event: Event) => {
      const detail = (event as CustomEvent<any>).detail || {};
      const trackId = String(detail.trackId || '').trim();
      const audioUrl = String(detail.audioUrl || '').trim();
      const index = Number(detail.index ?? 0);
      const recoveredAt = Number(detail.recoveredAt || Date.now());
      if (!trackId || !audioUrl) return;

      patchWorkspaceTrackLocally(trackId, (current) => {
        const next: any = {
          ...current,
          audioValidationStatus: 'verified',
          reportedAudioUrls: Array.from(new Set([...(Array.isArray(current?.reportedAudioUrls) ? current.reportedAudioUrls : []), audioUrl])),
          audioUrls: Array.from(new Set([...(Array.isArray(current?.audioUrls) ? current.audioUrls : []), audioUrl])),
          lastAudioUrlRecoveredAt: recoveredAt,
        };
        if (Array.isArray(current?.sunoData) && current.sunoData.length > 0) {
          next.sunoData = current.sunoData.map((entry: any, entryIndex: number) => entryIndex === index
            ? { ...entry, audioUrl, streamAudioUrl: audioUrl, url: audioUrl }
            : entry);
        }
        if (index === 0 || !Array.isArray(current?.sunoData) || current.sunoData.length <= 1) {
          next.audioUrl = audioUrl;
          next.streamAudioUrl = audioUrl;
        }
        return next;
      });

      setPlaylistItems((prev) => prev.map((item: any) => {
        const sourceId = String(item?.sourceId || item?.trackId || item?.parentTrackId || '').trim();
        const itemIndexRaw = item?.sourceSubTrackIndex ?? item?.subTrackIndex ?? 0;
        const itemIndex = Number.isFinite(Number(itemIndexRaw)) ? Number(itemIndexRaw) : 0;
        if (sourceId !== trackId || itemIndex !== index) return item;
        return { ...item, audioUrl, streamAudioUrl: audioUrl, url: audioUrl, lastAudioUrlRecoveredAt: recoveredAt };
      }));
    };

    window.addEventListener('soridraw:suno-audio-url-recovered', handleRecoveredAudioUrl as EventListener);
    return () => window.removeEventListener('soridraw:suno-audio-url-recovered', handleRecoveredAudioUrl as EventListener);
  }, [user?.uid]);

  const filteredTracks = useMemo(() => {
    const results = tracks.filter(t => {
      if (filter === 'trash') {
        const hasHiddenItem = extractSunoData(t).some((i: any) => i.hidden);
        if (!t.hidden && !hasHiddenItem) return false;
      } else {
        if (t.hidden) return false;
        const allHidden = extractSunoData(t).every((i: any) => i.hidden);
        if (allHidden) return false;
      }

      const matchesSearch = matchesStoredSongSearch(t, deferredSearchTerm);
      
      const matchesFilter = filter === 'all' || filter === 'trash' ||
                            (filter === 'completed' && t.status === 'completed') || 
                            (filter === 'favorite' && t.favorite) ||
                            (filter === 'public' && t.isPublic === true) ||
                            (filter === 'private' && t.isPublic !== true);

      const matchesColor = extractSunoData(t).some((item: any, idx: number) => isWorkspaceItemVisible(t, item, idx));

      return matchesSearch && matchesFilter && matchesColor;
    });
    if (workspaceSortMode !== 'default') {
      const direction = workspaceSortMode === 'latest' ? -1 : 1;
      return results.sort((a, b) => direction * (
        getLibraryWorkspaceTrackCreatedAtMs(a) - getLibraryWorkspaceTrackCreatedAtMs(b)
      ));
    }
    return results;
  }, [tracks, deferredSearchTerm, filter, workspaceColorFilter, workspaceSortMode]);

  const displayedWorkspaceTracks = useMemo(() => {
    if (libraryViewMode !== 'workspace') return filteredTracks;
    return filteredTracks.slice(0, workspaceVisibleCount);
  }, [filteredTracks, libraryViewMode, workspaceVisibleCount]);

  const canShowCachedWorkspaceMore = libraryViewMode === 'workspace' && workspaceVisibleCount < filteredTracks.length;
  const canRequestMoreWorkspacePage = Boolean(
    libraryViewMode === 'workspace' &&
    !isSharedView &&
    !deferredSearchTerm.trim() &&
    filter === 'all' &&
    workspaceColorFilter === 'all' &&
    hasMoreWorkspaceServerTracks
  );
  const hasMoreWorkspaceTracks = libraryViewMode === 'workspace' && (canShowCachedWorkspaceMore || canRequestMoreWorkspacePage);

  const allPlayables = useMemo(() => {
    const list: any[] = [];
    filteredTracks.forEach(group => {
      const items = extractSunoData(group);
      items.forEach((item: any, idx: number) => {
        if (!isWorkspaceItemVisible(group, item, idx)) return;

        const audioUrl = getAudioUrl(item, group);
        if (audioUrl) {
          list.push({ group, item, idx, url: audioUrl });
        }
      });
    });
    return list;
  }, [filteredTracks, filter, workspaceColorFilter]);

  // Match the last known-good Vercel behavior: when a stored URL exists, try it
  // first and let GlobalPlayer recover only after a real playback failure. This
  // preserves the failed URL so recovery can reject it and select a different
  // verified provider URL. Only URL-less rows need pre-play recovery.
  const shouldRecoverAudioUrlBeforePlay = (group: any, item: any): boolean => {
    if (isSharedView || !group?.taskId) return false;
    return !getAudioUrl(item, group);
  };

  const handlePlayTrack = async (track: any, subIndex: number = 0) => {
    let playGroup = track;
    let items = extractSunoData(playGroup);
    let item = items[subIndex] || {};
    let url = getAudioUrl(item, playGroup);

    if (shouldRecoverAudioUrlBeforePlay(playGroup, item)) {
      const recovered = await recoverSunoAudioUrl({
        url: url || '',
        audioUrl: url || '',
        parent: playGroup,
        index: subIndex,
        trackId: playGroup?.id || playGroup?.trackId || '',
        taskId: playGroup?.taskId || '',
      });
      if (recovered?.audioUrl) {
        const recoveredPlayable = applyRecoveredSunoAudioUrl({
          url: url || '',
          audioUrl: url || '',
          parent: playGroup,
          index: subIndex,
        }, recovered);
        playGroup = recoveredPlayable?.parent || playGroup;
        items = extractSunoData(playGroup);
        item = items[subIndex] || item;
        url = recovered.audioUrl;
      } else if (!url) {
        showToast('Music API에서 현재 재생 가능한 음원 링크를 찾지 못했습니다.');
        return;
      }
    }

    if (!url) return;

    const title = getTitle(item, playGroup, subIndex);
    const imageUrl = getImageUrl(item, playGroup);
    const creatorMeta = resolveCreatorSnapshot(playGroup, item, { fallbackToCurrentUser: true });
    markWorkspaceItemPlayed(playGroup, subIndex);

    let newQueue = allPlayables.map(p => {
      const queuedCreatorMeta = resolveCreatorSnapshot(p.group, p.item, { fallbackToCurrentUser: true });
      return {
        url: p.url,
        title: getTitle(p.item, p.group, p.idx),
        imageUrl: getImageUrl(p.item, p.group),
        parent: { ...p.group, ...queuedCreatorMeta, __workspaceContext: true, __libraryViewMode: 'workspace' },
        index: p.idx,
        creatorDisplayId: queuedCreatorMeta.creatorDisplayId,
        ownerNickname: queuedCreatorMeta.ownerNickname,
        creatorNickname: queuedCreatorMeta.creatorNickname,
        ownerEmail: queuedCreatorMeta.ownerEmail,
        creatorEmail: queuedCreatorMeta.creatorEmail,
        lyrics: p.item?.lyrics || p.item?.lyricsText || p.group?.lyrics || p.group?.lyricsText || null
      };
    });

    const parentId = String(playGroup?.id || playGroup?.trackId || '').trim();
    const currentQueueIndex = newQueue.findIndex((queued: any) => (
      String(queued?.parent?.id || queued?.parent?.trackId || '').trim() === parentId
      && Number(queued?.index ?? 0) === Number(subIndex)
    ));
    const currentQueueTrack = {
      url,
      title,
      imageUrl,
      parent: { ...playGroup, ...creatorMeta, __workspaceContext: true, __libraryViewMode: 'workspace' },
      index: subIndex,
      creatorDisplayId: creatorMeta.creatorDisplayId,
      ownerNickname: creatorMeta.ownerNickname,
      creatorNickname: creatorMeta.creatorNickname,
      ownerEmail: creatorMeta.ownerEmail,
      creatorEmail: creatorMeta.creatorEmail,
      lyrics: item?.lyrics || item?.lyricsText || playGroup?.lyrics || playGroup?.lyricsText || null
    };
    if (currentQueueIndex >= 0) newQueue[currentQueueIndex] = currentQueueTrack;
    else newQueue = [currentQueueTrack, ...newQueue];

    playTrack(currentQueueTrack, newQueue);
  };

  // Cost guard: old/stale Suno rows are rendered as '상태 확인 필요' only.
  // Page entry/reload must never fan out one Function call + one Firestore
  // write per stale track. The existing explicit status-check action owns
  // reconciliation; active in-progress generation polling remains separate.

  useEffect(() => {
    if (isSharedView || !user) return;

    const intervalId = setInterval(() => {
      const now = Date.now();
      
      const eligibleGroups = tracks.filter(group => {
        if (group.status === 'failed') return false;

        const count = autoCheckCountsRef.current.get(group.id) || 0;
        if (count >= 30) return false;

        const items = extractSunoData(group);
        if (hasStableLibraryResult(group)) return false;

        const normalizedStatus = String(group.status || '').trim().toLowerCase();
        const isExplicitPending = !normalizedStatus || ['processing', 'submitted', 'pending', 'generating', 'queued', 'queue', 'running', 'in_progress'].includes(normalizedStatus);
        if (!isExplicitPending) return false;

        if (!group.taskId) return false;

        let createdTime = 0;
        if (group.createdAt?.seconds) {
          createdTime = group.createdAt.seconds * 1000;
        } else if (group.createdAt?.toDate) {
          createdTime = group.createdAt.toDate().getTime();
        } else if (typeof group.createdAt === 'string' || typeof group.createdAt === 'number') {
          createdTime = new Date(group.createdAt).getTime();
        }
        
        const elapsedMs = now - createdTime;
        if (elapsedMs < 8000) return false; // Initial wait before first status check
        if (elapsedMs > 10 * 60 * 1000) return false; // Stop automatic polling after 10 minutes

        const nextIntervalMs = elapsedMs < 3 * 60 * 1000
          ? 15 * 1000
          : elapsedMs < 6 * 60 * 1000
            ? 30 * 1000
            : 60 * 1000;

        const lastRunAt = autoCheckLastRunAtRef.current.get(group.id) || 0;
        if (lastRunAt && now - lastRunAt < nextIntervalMs) return false;

        if (checkingIdsRef.current.has(group.id)) return false;

        return true;
      });

      eligibleGroups.forEach(async (group) => {
        const id = group.id;
        checkingIdsRef.current.add(id);
        autoCheckLastRunAtRef.current.set(id, Date.now());
        const currentCount = autoCheckCountsRef.current.get(id) || 0;
        autoCheckCountsRef.current.set(id, currentCount + 1);

        try {
          const token = await user.getIdToken();
          const res = await fetch('https://us-central1-soridraw-app-866a5.cloudfunctions.net/getSunoTrackStatus', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ trackId: id, taskId: group.taskId })
          });
          
          let data: any = null;
          try {
            data = await res.json();
          } catch {
            data = null;
          }

          if (!res.ok) {
            console.warn(`Auto check failed for ${id}`, data);
          }

          if (data) {
            await syncStatusResponseToFirestore(id, group.taskId, data);
          }
        } catch (e) {
          console.warn(`Auto check error for ${id}:`, e);
        } finally {
          checkingIdsRef.current.delete(id);
        }
      });
    }, 15000); // Base tick is 15s; network checks use progressive intervals: 15s -> 30s -> 60s, max 10min

    return () => clearInterval(intervalId);
  }, [tracks, user, isSharedView]);

  const checkStatus = async (trackId: string, taskId: string) => {
    const user = auth.currentUser;
    if (!user) {
      alert('로그인이 필요합니다.');
      return;
    }

    if (!taskId) {
      const group = tracks.find(t => t.id === trackId);
      if (group && isTrackStuck(group)) {
        try {
          const trackRef = doc(db, 'suno_tracks', user.uid, 'tracks', trackId);
          await updateDoc(trackRef, {
            status: 'failed',
            failedAt: serverTimestamp(),
            failureReason: '생성 시간 초과 (3분 경과)',
            errorMessage: '생성 시간 초과 (3분 경과)',
            updatedAt: serverTimestamp(),
          });
          alert('Music API에서 완료 결과를 받지 못했습니다. 다시 생성해주세요.');
        } catch (e) {
          console.error(e);
        }
      } else {
        alert('taskId가 없어 상태 확인을 할 수 없습니다.');
      }
      return;
    }

    if (checkingIdsRef.current.has(trackId)) {
      return;
    }

    try {
      checkingIdsRef.current.add(trackId);
      setStatusChecking(trackId);

      const token = await user.getIdToken();
      let res: Response | null = null;
      let data: any = null;
      let fetchFailed = false;

      try {
        res = await fetch('https://us-central1-soridraw-app-866a5.cloudfunctions.net/getSunoTrackStatus', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({ trackId, taskId })
        });
        
        try {
          data = await res.json();
        } catch {
          data = null;
        }

        if (!res.ok) {
          fetchFailed = true;
        }
      } catch (err) {
        console.error('Fetch error in checkStatus:', err);
        fetchFailed = true;
      }

      const group = tracks.find(t => t.id === trackId);

      if (fetchFailed) {
        if (group && isTrackStuck(group)) {
          const trackRef = doc(db, 'suno_tracks', user.uid, 'tracks', trackId);
          await updateDoc(trackRef, {
            status: 'failed',
            failedAt: serverTimestamp(),
            failureReason: '상태 조회 실패 및 생성 시간 초과 (3분 경과)',
            errorMessage: '상태 조회 실패 및 생성 시간 초과 (3분 경과)',
            updatedAt: serverTimestamp(),
          });
          alert('Music API에서 완료 결과를 받지 못했습니다. 다시 생성해주세요.');
          return;
        }

        alert('Suno 생성 과정에서 오류가 발생했습니다. 잠시 후 다시 생성해주세요.');
        return;
      }

      const previewResolved = data ? resolveSunoStatusFromResponse(data) : { status: null, raw: '' };
      if (group && isTrackPastAutoCheckWindow(group) && previewResolved.status === 'processing') {
        const trackRef = doc(db, 'suno_tracks', user.uid, 'tracks', trackId);
        const terminalReason = '서버 생성 상태 장기 미확정 (10분 초과)';
        await updateDoc(trackRef, {
          status: 'failed',
          failedAt: serverTimestamp(),
          failureReason: terminalReason,
          errorMessage: terminalReason,
          lastStatusRaw: previewResolved.raw || 'processing | stale_manual_check',
          lastStatusCheckedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const localPatch = {
          status: 'failed',
          failureReason: terminalReason,
          errorMessage: terminalReason,
        };
        setTracks((prev) => prev.map((track: any) =>
          String(track?.id || '') === String(trackId) ? { ...track, ...localPatch } : track
        ));
        if (libraryWorkspaceSession?.uid === user.uid) {
          libraryWorkspaceSession.tracks = libraryWorkspaceSession.tracks.map((track: any) =>
            String(track?.id || '') === String(trackId) ? { ...track, ...localPatch } : track
          );
          saveLibraryWorkspaceTrackCache(user.uid, libraryWorkspaceSession.tracks);
          emitLibraryWorkspaceSession(libraryWorkspaceSession);
        }
        alert('이 작업은 오래 전에 종료됐지만 서버에서 완료 음원 정보를 확인하지 못했습니다. 다시 생성해주세요.');
        return;
      }

      const resolved = data ? await syncStatusResponseToFirestore(trackId, taskId, data) : { status: null, raw: '' };

      if (resolved.status === 'completed') {
        const resolvedSunoData = extractStatusSunoData(data);
        const resolvedHasAudio = Array.isArray(resolvedSunoData) && resolvedSunoData.some((entry: any) =>
          Boolean(normalizePlayableUrl(entry?.audio_url || entry?.audioUrl || entry?.url || ''))
        );
        const currentHasAudio = Boolean(group && extractSunoData(group).some((entry: any) =>
          Boolean(getAudioUrl(entry, group))
        ));
        alert(resolvedHasAudio || currentHasAudio
          ? '생성 완료되었습니다.'
          : '생성 완료 상태지만 재생 음원 정보를 받지 못했습니다.');
      } else if (resolved.status === 'failed') {
        const displayMsg = getSunoFailureDisplayMessage({ ...group, failureReason: group?.failureReason, errorMessage: group?.errorMessage });
        alert(displayMsg);
      } else if (resolved.status === 'processing') {
        if (group && isTrackStuck(group)) {
          const trackRef = doc(db, 'suno_tracks', user.uid, 'tracks', trackId);
          await updateDoc(trackRef, {
            status: 'failed',
            failedAt: serverTimestamp(),
            failureReason: '생성 시간 초과 (3분 경과)',
            errorMessage: '생성 시간 초과 (3분 경과)',
            updatedAt: serverTimestamp(),
          });
          alert('Music API에서 완료 결과를 받지 못했습니다. 다시 생성해주세요.');
        } else {
          alert('아직 생성 중입니다.');
        }
      } else {
        if (group && isTrackStuck(group)) {
          const trackRef = doc(db, 'suno_tracks', user.uid, 'tracks', trackId);
          await updateDoc(trackRef, {
            status: 'failed',
            failedAt: serverTimestamp(),
            failureReason: '생성 시간 초과 (3분 경과)',
            errorMessage: '생성 시간 초과 (3분 경과)',
            updatedAt: serverTimestamp(),
          });
          alert('Music API에서 완료 결과를 받지 못했습니다. 다시 생성해주세요.');
        } else {
          alert('상태 응답을 받았지만 완료/실패 상태를 확정하지 못했습니다.');
        }
      }
    } catch (error) {
      console.error(error);
      const group = tracks.find(t => t.id === trackId);
      if (group && isTrackStuck(group)) {
        try {
          const trackRef = doc(db, 'suno_tracks', user.uid, 'tracks', trackId);
          await updateDoc(trackRef, {
            status: 'failed',
            failedAt: serverTimestamp(),
            failureReason: '생성 시간 초과 (3분 경과)',
            errorMessage: '생성 시간 초과 (3분 경과)',
            updatedAt: serverTimestamp(),
          });
          alert('Music API에서 완료 결과를 받지 못했습니다. 다시 생성해주세요.');
          return;
        } catch (dbErr) {
          console.error(dbErr);
        }
      }
      alert('Suno 생성 과정에서 오류가 발생했습니다. 잠시 후 다시 생성해주세요.');
    } finally {
      checkingIdsRef.current.delete(trackId);
      setStatusChecking(null);
    }
  };

  const getStatusBadge = (group: any) => {
    const badges = [];
    if (group.isPublic) {
      badges.push(
        <span
          key="public"
          className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-400/20 bg-emerald-500/10 px-3 md:px-3.5 text-[11px] font-semibold tracking-tight text-emerald-300 shadow-[0_8px_24px_rgba(16,185,129,0.14)]"
        >
          <Globe2 className="h-3.5 w-3.5" />
          공개
        </span>
      );
    }
    const rescueEntries = Object.values(group?.audioRescue || {}) as any[];
    const hasCompletedRescue = rescueEntries.some((entry: any) => {
      const rescueStatus = String(entry?.status || '').trim().toLowerCase();
      const rescueUrl = String(entry?.audioUrl || entry?.audio_url || entry?.url || '').trim();
      return Boolean(rescueUrl) && (!rescueStatus || ['completed', 'success', 'complete'].includes(rescueStatus));
    });
    const normalizedDisplayStatus = String(group.status || '').trim().toLowerCase();
    const isPendingDisplayStatus = ['processing', 'submitted', 'pending', 'generating', 'queued', 'queue', 'running', 'in_progress'].includes(normalizedDisplayStatus);
    const hasAnyPlayableOutput = hasAnyPlayableLibraryOutput(group);
    const displayStatus = isPendingDisplayStatus && !isLibraryActiveGeneration(group) && (hasCompletedRescue || hasAnyPlayableOutput)
      ? 'completed'
      : normalizedDisplayStatus;
    switch (displayStatus) {
      case 'failed':
      case 'cancelled':
      case 'canceled':
        badges.push(<span key="failed" className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-500/20 text-red-400 border border-red-500/30">실패</span>);
        break;
      case 'processing':
      case 'submitted':
      case 'pending':
        if (!isLibraryActiveGeneration(group)) {
          badges.push(
            <span key="stale-processing" className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/12 text-amber-300">
              <RefreshCw className="w-3 h-3" />
              상태 확인 필요
            </span>
          );
        } else {
          badges.push(
            <span key="processing" className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-blue-500/20 text-blue-400">
              <Loader2 className="w-3 h-3 animate-spin" />
              생성 중...
            </span>
          );
        }
        break;
    }
    return badges;
  };

  const formatCreatedAt = (createdAt: any) => {
    try {
      if (!createdAt) return '';
      if (typeof createdAt.toDate === 'function') {
        return new Date(createdAt.toDate()).toLocaleString();
      }
      if (createdAt.seconds) {
        return new Date(createdAt.seconds * 1000).toLocaleString();
      }
      return new Date(createdAt).toLocaleString();
    } catch (error) {
      console.error('createdAt format error:', error);
      return '';
    }
  };

  const resolveDownloadRecoveryTarget = (audioUrl?: string, title?: string) => {
    const normalizedUrl = String(audioUrl || '').trim();
    if (normalizedUrl) {
      for (const group of tracks) {
        const items = extractSunoData(group);
        const idx = items.findIndex((entry: any) => String(getAudioUrl(entry, group) || '').trim() === normalizedUrl);
        if (idx >= 0) {
          return {
            url: normalizedUrl,
            title: title || getTitle(items[idx], group, idx),
            parent: group,
            index: idx,
          };
        }
      }
    }

    if (currentTrack && (!normalizedUrl || getCurrentPlayableUrl() === normalizedUrl)) {
      return { ...currentTrack, url: normalizedUrl || currentTrack.url };
    }

    return { url: normalizedUrl, title: title || 'SORIDRAW' };
  };

  const runDownload = async (audioUrl?: string, title?: string) => {
    const target = resolveDownloadRecoveryTarget(audioUrl, title);
    if (!target?.url && !target?.parent?.taskId) {
      showToast('아직 다운로드할 음원이 없습니다.');
      return;
    }

    const result = await downloadSunoAudioWithRecovery(target, title || target.title);
    if (!result.ok) {
      showToast('Music API에서 현재 다운로드 가능한 음원 링크를 찾지 못했습니다.');
    } else if (result.directFallback) {
      showToast('브라우저에서 새 음원 링크를 열었습니다.');
    } else if (result.recovered) {
      showToast('최신 음원 링크로 갱신해 다운로드했습니다.');
    }
  };

  const handleDownload = async (url: string, title?: string) => {
    if (isSharedView) {
      const shareTrackId = new URL(window.location.href).searchParams.get('track');
      if (shareTrackId) {
        const isPublic = await ensureSharedItemIsPublic(shareTrackId, false);
        if (!isPublic) {
          showToast('원곡자가 비공개로 전환하여 다운로드할 수 없습니다.');
          return;
        }
      }
    }

    if (isSharedView && !user) {
      console.log("Login required for shared download");

      if (isKakaoInAppBrowser) {
        setShowKakaoWarning(true);
        return;
      }
      
      const shareUrl = window.location.href;
      sessionStorage.setItem("pendingSharedDownload", JSON.stringify({
        audioUrl: url,
        title,
        shareUrl
      }));
      
      showToast("다운로드하려면 로그인이 필요합니다.");
      
      const googleProvider = new GoogleAuthProvider();
      try {
        await signInWithPopup(auth, googleProvider);
        
        // 로그인 성공 후 같은 페이지에서 다운로드 실행
        const pendingStr = sessionStorage.getItem("pendingSharedDownload");
        if (pendingStr) {
          const pending = JSON.parse(pendingStr);
          sessionStorage.removeItem("pendingSharedDownload");
          await runDownload(pending.audioUrl, pending.title);
        }
      } catch (error: any) {
        console.error("Shared download login failed:", error);
        if (error?.code === 'auth/popup-blocked') {
          showToast("팝업이 차단되었습니다. 브라우저 설정에서 팝업을 허용해주세요.");
        } else {
          showToast("로그인이 취소되었거나 실패했습니다.");
        }
        sessionStorage.removeItem("pendingSharedDownload");
      }
      return;
    }

    await runDownload(url, title);
  };

  const [sharePopupInfo, setSharePopupInfo] = useState<{ group: any, item: any, idx?: number } | null>(null);
  const [shareToastInfo, setShareToastInfo] = useState<string | null>(null);

  const canManageSharePrivacy = (info: typeof sharePopupInfo) => {
    if (!info || !user) return false;

    const group = info.group || {};

    // Shared-link pages and shared playlist items are re-share only.
    // Public/private scope control belongs to the original owner only.
    if (isSharedView || group.sourceType === 'shared_track') return false;

    if (group.isPlaylistItem) {
      return group.sourceType === 'suno_track' && (!group.ownerUid || group.ownerUid === user.uid);
    }

    return !group.ownerUid || group.ownerUid === user.uid;
  };

  const getShareIdsForTarget = (group: any, item?: any, idx?: number) => {
    const ids = new Set<string>();
    const addId = (value: any) => {
      const id = String(value || '').trim();
      if (id) ids.add(id);
    };

    const baseIds = [
      group?.shareId,
      item?.shareId,
      group?.id,
      group?.trackId,
      group?.sourceId,
      item?.sourceId,
      item?.trackId,
    ].map((value) => String(value || '').trim()).filter(Boolean);

    baseIds.forEach(addId);

    const rawSubIndex = idx ?? item?.sourceSubTrackIndex ?? item?.subTrackIndex ?? group?.sourceSubTrackIndex ?? group?.subTrackIndex;
    const subIndex = Number(rawSubIndex);
    if (Number.isFinite(subIndex)) {
      baseIds.forEach((baseId) => addId(`${baseId}_${subIndex}`));
    }

    const items = group && !group.isPlaylistItem ? extractSunoData(group) : [];
    if (items.length > 0) {
      baseIds.forEach((baseId) => {
        items.forEach((_: any, itemIndex: number) => addId(`${baseId}_${itemIndex}`));
      });
    }

    return Array.from(ids);
  };

  const closeShareDocumentsForTarget = async (group: any, item?: any, idx?: number) => {
    const shareIds = getShareIdsForTarget(group, item, idx);
    let closedCount = 0;

    await Promise.all(shareIds.map(async (shareId) => {
      try {
        const shareRef = doc(db, 'suno_shares', shareId);
        const shareSnap = await getDoc(shareRef);
        if (!shareSnap.exists()) return;
        const shareData = shareSnap.data();
        if (shareData.ownerUid && user && shareData.ownerUid !== user.uid) return;

        await updateDoc(shareRef, {
          isPublic: false,
          shareType: 'private',
          privateUpdatedAt: serverTimestamp()
        });
        closedCount += 1;
      } catch (error) {
        console.warn('share document private update skipped:', shareId, error);
      }
    }));

    return closedCount;
  };

  const ensureSharedItemIsPublic = async (sourceId?: string | null, showMessage = true) => {
    const safeSourceId = String(sourceId || '').trim();
    if (!safeSourceId) return false;

    try {
      const shareSnap = await getDoc(doc(db, 'suno_shares', safeSourceId));
      const isPublic = shareSnap.exists() && shareSnap.data().isPublic === true;
      const nextStatus = { isPublic, checkedAt: Date.now() };
      setSharedStatusCache(prev => {
        const next = { ...prev, [safeSourceId]: nextStatus };
        if (user?.uid) {
          try { localStorage.setItem(getLibrarySharedStatusCacheKey(user.uid), JSON.stringify(next)); } catch {}
        }
        return next;
      });

      if (!isPublic && showMessage) {
        showToast('원곡자가 비공개로 전환하여 사용할 수 없습니다.');
      }

      return isPublic;
    } catch (error) {
      console.error('shared track status check failed:', error);
      if (showMessage) showToast('공유곡 상태를 확인할 수 없습니다.');
      return false;
    }
  };

  const showToast = (msg: string) => {
    setShareToastInfo(msg);
    setTimeout(() => setShareToastInfo(null), 3000);
  };

  const getWorkspaceSelectionKey = (group: any, idx: number, audioUrl?: string) => {
    const item = extractSunoData(group)[idx] || {};
    const subId = item?.id || item?.audioId || item?.taskId || idx;
    return `workspace:${group?.id || group?.trackId || 'unknown'}:${idx}:${subId}:${audioUrl || ''}`;
  };

  const getPlaylistSelectionKey = (item: any) => {
    return `${libraryViewMode}:${activePlaylistId || 'none'}:${item?.playlistUniqueKey || item?.id || item?.sourceSubTrackId || item?.sourceId || item?.audioUrl || ''}`;
  };

  const buildWorkspaceSelection = (group: any, item: any, idx: number): MultiSelectedTrack => {
    const audioUrl = getAudioUrl(item, group);
    return {
      key: getWorkspaceSelectionKey(group, idx, audioUrl),
      context: 'workspace',
      group,
      item,
      idx,
      audioUrl,
      title: getTitle(item, group, idx),
    };
  };

  const buildPlaylistSelection = (item: any): MultiSelectedTrack => ({
    key: getPlaylistSelectionKey(item),
    context: libraryViewMode === 'sharedPlaylist' || activePlaylistSection === 'shared' ? 'sharedPlaylist' : 'playlist',
    group: item,
    item,
    idx: Number.isFinite(Number(item?.sourceSubTrackIndex)) ? Number(item.sourceSubTrackIndex) : 0,
    audioUrl: item?.audioUrl || item?.streamAudioUrl || item?.audio_url || '',
    title: item?.title || 'Untitled',
  });

  const isTrackSelected = (key: string) => Boolean(selectedTrackMap[key]);

  const clearLibrarySelectionClickGuards = () => {
    clearLibraryLongPressTimer();
    libraryLongPressTriggeredRef.current = false;
    librarySuppressNextCardClickRef.current = false;
    librarySuppressNextCardClickKeyRef.current = null;
    libraryDragSelectSuppressClickRef.current = false;
    libraryCardClickStartPointRef.current = null;
  };

  const toggleSelectedTrack = (selection: MultiSelectedTrack, force?: boolean) => {
    setSelectedTrackMap((prev) => {
      const exists = Boolean(prev[selection.key]);
      const shouldSelect = typeof force === 'boolean' ? force : !exists;
      if (!shouldSelect) {
        const next = { ...prev };
        delete next[selection.key];
        return next;
      }
      return { ...prev, [selection.key]: selection };
    });
  };

  const setLibraryTrackSelection = (selection: MultiSelectedTrack | null, shouldSelect: boolean) => {
    if (!selection) return;
    setSelectedTrackMap((prev) => {
      const exists = Boolean(prev[selection.key]);
      if (shouldSelect) return exists ? prev : { ...prev, [selection.key]: selection };
      if (!exists) return prev;
      const next = { ...prev };
      delete next[selection.key];
      return next;
    });
  };

  const applyLibraryTrackDragSelection = (selection: MultiSelectedTrack | null) => {
    if (!selection || libraryDragSelectVisitedKeysRef.current.has(selection.key)) return;
    libraryDragSelectVisitedKeysRef.current.add(selection.key);
    setLibraryTrackSelection(selection, libraryDragSelectActionRef.current === 'select');
  };

  const resetLibraryDragSelectState = () => {
    libraryDragSelectActiveRef.current = false;
    libraryDragSelectMovedRef.current = false;
    libraryDragSelectStartPointRef.current = null;
    libraryDragSelectStartSelectionRef.current = null;
    libraryDragSelectActionRef.current = 'select';
    libraryDragSelectVisitedKeysRef.current.clear();
  };

  const handleLibraryDragSelectStart = (event: React.MouseEvent, selection: MultiSelectedTrack) => {
    if (!multiSelectMode || event.button !== 0) return;

    const target = event.target as HTMLElement | null;
    const isSelectionCheckbox = Boolean(target?.closest('[data-selection-checkbox="true"]'));
    if (!isSelectionCheckbox && target?.closest('button, a, input, textarea, select, [contenteditable="true"], [data-floating-menu="true"], [data-no-card-long-press="true"]')) {
      return;
    }

    event.preventDefault();
    libraryDragSelectActiveRef.current = true;
    libraryDragSelectMovedRef.current = false;
    libraryDragSelectStartPointRef.current = { x: event.clientX, y: event.clientY };
    libraryDragSelectStartSelectionRef.current = selection;
    libraryDragSelectActionRef.current = selectedTrackMap[selection.key] ? 'deselect' : 'select';
    libraryDragSelectVisitedKeysRef.current.clear();
  };

  const handleLibraryDragSelectMove = (event: React.MouseEvent, selection: MultiSelectedTrack) => {
    if (!multiSelectMode || !libraryDragSelectActiveRef.current || !libraryDragSelectStartPointRef.current) return;

    event.preventDefault();
    const dx = event.clientX - libraryDragSelectStartPointRef.current.x;
    const dy = event.clientY - libraryDragSelectStartPointRef.current.y;
    const movedDistance = Math.sqrt(dx * dx + dy * dy);

    if (movedDistance <= 5 && !libraryDragSelectMovedRef.current) return;

    libraryDragSelectMovedRef.current = true;
    applyLibraryTrackDragSelection(libraryDragSelectStartSelectionRef.current);
    applyLibraryTrackDragSelection(selection);
  };

  const handleLibraryDragSelectEnter = (event: React.MouseEvent, selection: MultiSelectedTrack) => {
    if (!multiSelectMode || !libraryDragSelectActiveRef.current) return;

    event.preventDefault();
    libraryDragSelectMovedRef.current = true;
    applyLibraryTrackDragSelection(libraryDragSelectStartSelectionRef.current);
    applyLibraryTrackDragSelection(selection);
  };

  const handleLibraryDragSelectEnd = () => {
    if (libraryDragSelectActiveRef.current && libraryDragSelectMovedRef.current) {
      libraryDragSelectSuppressClickRef.current = true;
    }
    resetLibraryDragSelectState();
  };

  const consumeLibraryDragSelectClick = (event: React.MouseEvent) => {
    if (!libraryDragSelectSuppressClickRef.current) return false;

    event.preventDefault();
    event.stopPropagation();
    (event.nativeEvent as any)?.stopImmediatePropagation?.();
    libraryDragSelectSuppressClickRef.current = false;
    return true;
  };

  const enterMultiSelectWith = (selection: MultiSelectedTrack) => {
    setMultiSelectMode(true);
    setBulkMenuState(null);
    setBulkShareModalOpen(false);
    setBulkMoveModalOpen(false);
    setActiveMenuState(null);
    setActivePlaylistItemMenu(null);
    setActiveColorMenu(null);
    toggleSelectedTrack(selection, true);
  };

  const clearMultiSelect = () => {
    setMultiSelectMode(false);
    setSelectedTrackMap({});
    setBulkMenuState(null);
    setBulkShareModalOpen(false);
    setBulkMoveModalOpen(false);
    setLibrarySelectionMoreOpen(false);
    librarySuppressNextCardClickKeyRef.current = null;
  };

  const clearLibraryLongPressTimer = () => {
    if (libraryLongPressTimerRef.current) {
      clearTimeout(libraryLongPressTimerRef.current);
      libraryLongPressTimerRef.current = null;
    }
    libraryLongPressStartPointRef.current = null;
  };

  const getLibraryLongPressPoint = (event: any) => {
    if ('touches' in event) {
      const touch = event.touches?.[0] || event.changedTouches?.[0];
      return touch ? { x: touch.clientX, y: touch.clientY } : null;
    }

    return { x: event.clientX, y: event.clientY };
  };

  const handleLibraryCardLongPressStart = (event: any, selection: MultiSelectedTrack) => {
    if ('touches' in event) libraryLastTouchAtRef.current = Date.now();
    clearLibraryLongPressTimer();
    if (typeof event?.button === 'number' && event.button !== 0) return;
    if (multiSelectMode) return;

    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, input, textarea, select, [contenteditable="true"], [data-floating-menu="true"], [data-no-card-long-press="true"]')) {
      return;
    }

    const startPoint = getLibraryLongPressPoint(event);
    if (!startPoint) return;
    const shouldStartDragSelectAfterLongPress = !('touches' in event);
    libraryLongPressStartPointRef.current = startPoint;
    libraryCardClickStartPointRef.current = startPoint;

    libraryLongPressTimerRef.current = setTimeout(() => {
      libraryLongPressTriggeredRef.current = true;
      librarySuppressNextCardClickRef.current = true;
      librarySuppressNextCardClickKeyRef.current = selection.key;

      if (multiSelectMode) {
        clearMultiSelect();
      } else {
        enterMultiSelectWith(selection);
        if (shouldStartDragSelectAfterLongPress) {
          libraryDragSelectActiveRef.current = true;
          libraryDragSelectMovedRef.current = false;
          libraryDragSelectStartPointRef.current = startPoint;
          libraryDragSelectStartSelectionRef.current = selection;
          libraryDragSelectActionRef.current = 'select';
          libraryDragSelectVisitedKeysRef.current = new Set([selection.key]);
        }
      }
    }, 500);
  };

  const handleLibraryCardLongPressMove = (event: any) => {
    if (!libraryLongPressTimerRef.current || !libraryLongPressStartPointRef.current) return;

    const point = getLibraryLongPressPoint(event);
    if (!point) {
      clearLibraryLongPressTimer();
      return;
    }

    const dx = point.x - libraryLongPressStartPointRef.current.x;
    const dy = point.y - libraryLongPressStartPointRef.current.y;
    const movedDistance = Math.sqrt(dx * dx + dy * dy);

    if (movedDistance > 10) {
      clearLibraryLongPressTimer();
    }
  };

  const handleLibraryCardLongPressEnd = () => {
    clearLibraryLongPressTimer();
  };

  // Android long-press can emit a native contextmenu event immediately after
  // (or just before) the 500ms selection timer. It is not a second user action.
  // Keep genuine desktop right-click menus available.
  const suppressLibraryTouchContextMenu = (event: React.MouseEvent, selection: MultiSelectedTrack) => {
    const native = event.nativeEvent as MouseEvent & {
      sourceCapabilities?: { firesTouchEvents?: boolean };
      pointerType?: string;
    };
    const touchGenerated = native.sourceCapabilities?.firesTouchEvents === true || native.pointerType === 'touch';
    const alreadyEntered = libraryLongPressTriggeredRef.current || librarySuppressNextCardClickRef.current;
    const pendingLongPress = libraryLongPressTimerRef.current !== null;
    const mouseGenerated = !touchGenerated && (native.pointerType === 'mouse' || native.sourceCapabilities?.firesTouchEvents === false);
    const recentTouch = libraryLastTouchAtRef.current > 0 && Date.now() - libraryLastTouchAtRef.current < 1500;
    // Unconsumed mouse drag click guards are not evidence of a touch gesture.
    if (!touchGenerated && (mouseGenerated || !recentTouch || (!alreadyEntered && !pendingLongPress))) return false;

    // Some devices dispatch contextmenu before the long-press timer callback.
    // Complete the intended selection, never open the bulk more-menu.
    if (!multiSelectMode && pendingLongPress && !alreadyEntered) {
      libraryLongPressTriggeredRef.current = true;
      librarySuppressNextCardClickRef.current = true;
      librarySuppressNextCardClickKeyRef.current = selection.key;
      enterMultiSelectWith(selection);
    }
    clearLibraryLongPressTimer();
    setActiveMenuState(null);
    setActivePlaylistItemMenu(null);
    setPlaylistItemContextMenuPosition(null);
    setBulkMenuState(null);
    return true;
  };

  const consumeLibrarySuppressedClick = (event: any, selectionKey?: string) => {
    if (!libraryLongPressTriggeredRef.current && !librarySuppressNextCardClickRef.current) return false;

    const suppressKey = librarySuppressNextCardClickKeyRef.current;
    if (suppressKey && selectionKey && suppressKey !== selectionKey) {
      libraryLongPressTriggeredRef.current = false;
      librarySuppressNextCardClickRef.current = false;
      librarySuppressNextCardClickKeyRef.current = null;
      libraryCardClickStartPointRef.current = null;
      return false;
    }

    event.preventDefault?.();
    event.stopPropagation?.();
    event.nativeEvent?.stopImmediatePropagation?.();
    libraryLongPressTriggeredRef.current = false;
    librarySuppressNextCardClickRef.current = false;
    librarySuppressNextCardClickKeyRef.current = null;
    libraryCardClickStartPointRef.current = null;
    return true;
  };

  const shouldIgnoreLibraryCardClickFromPointerTravel = (event: any) => {
    if (!libraryCardClickStartPointRef.current) return false;
    if (typeof event.clientX !== 'number' || typeof event.clientY !== 'number') {
      libraryCardClickStartPointRef.current = null;
      return false;
    }

    const dx = event.clientX - libraryCardClickStartPointRef.current.x;
    const dy = event.clientY - libraryCardClickStartPointRef.current.y;
    const movedDistance = Math.sqrt(dx * dx + dy * dy);
    libraryCardClickStartPointRef.current = null;

    return movedDistance > 10;
  };

  const getPlaylistItemVisibilityState = (item: any): 'public' | 'private' => {
    if (item?.sourceType === 'shared_track') {
      const sourceId = String(item?.sourceId || '').trim();
      const cached = sourceId ? sharedStatusCache[sourceId] : null;
      return isFreshSharedPrivateStatus(cached) ? 'private' : 'public';
    }

    const sourceTrack = getPlaylistItemSourceTrack(item);
    const isPublicValue = ((sourceTrack as any)?.isPublic ?? item?.isPublic);
    return isPublicValue === false ? 'private' : 'public';
  };

  const isUnavailableSharedSelection = (selection: MultiSelectedTrack) => {
    const item = selection.item as any;
    if (selection.context !== 'sharedPlaylist' && item?.sourceType !== 'shared_track') return false;
    const sourceId = String(item?.sourceId || '').trim();
    if (!sourceId) return false;
    return isFreshSharedPrivateStatus(sharedStatusCache[sourceId]);
  };

  const hasUnavailableSharedSelection = selectedTrackList.some(isUnavailableSharedSelection);
  const blockedBulkActionClass = "w-full flex items-center gap-3 px-4 py-2.5 text-xs text-left transition-all text-white/25 cursor-not-allowed";
  const normalBulkActionClass = "w-full flex items-center gap-3 px-4 py-2.5 text-xs text-left hover:bg-white/5 transition-all";

  const matchesPlaylistVisibilityFilter = (item: any) => {
    if (playlistVisibilityFilter === 'all') return true;
    return getPlaylistItemVisibilityState(item) === playlistVisibilityFilter;
  };

  const playlistItemMatchesStoredSearch = (item: any, query: string): boolean => {
    const searchableMeta = [
      formatSunoDisplayTitle(item?.title || ''),
      getPlaylistItemCreatorName(item),
      item?.ownerNickname, item?.creatorNickname, item?.ownerEmail, item?.creatorEmail,
      item?.ownerUid, item?.sourceId, item?.genreLabels,
    ];
    if (matchesStoredSongSearch(item, query, searchableMeta)) return true;
    if (item?.sourceType === 'shared_track') return false;
    const candidateIds = [item?.sourceId, item?.trackId, item?.originalTrackId, item?.parentTrackId];
    for (const raw of candidateIds) {
      const track = playlistSearchTrackById.get(String(raw || '').trim());
      if (track) return matchesStoredSongSearch(track, query);
    }
    return false;
  };

  const getVisiblePlaylistItemsForSelection = () => {
    const normalizedPlaylistSearch = deferredPlaylistSearchTerm.trim().toLowerCase();
    let items = playlistItems.filter((item) => {
      if (!matchesPlaylistVisibilityFilter(item)) return false;
      if (playlistMenuFilter === 'favorite') {
        if (item?.sourceType === 'shared_track') return false;
        const id = String(item?.sourceId || (item as any)?.trackId || (item as any)?.parentTrackId || '');
        const source = playlistSearchTrackById.get(id);
        if (!Boolean(source?.favorite ?? (item as any)?.favorite)) return false;
      }
      if (playlistColorFilter === 'all') return true;
      const itemColor = getPlaylistItemColor(item);
      if (playlistColorFilter === 'gray') return itemColor === 'gray';
      return itemColor === playlistColorFilter;
    });

    if (normalizedPlaylistSearch) {
      items = items.filter((item) => {
        return playlistItemMatchesStoredSearch(item, normalizedPlaylistSearch);
      });
    }

    if (playlistMenuFilter === 'latest' || playlistMenuFilter === 'oldest') {
      const direction = playlistMenuFilter === 'latest' ? -1 : 1;
      items.sort((a, b) => direction * (
        getLibraryPlaylistItemAddedAtMs(a) - getLibraryPlaylistItemAddedAtMs(b)
      ) || a.order - b.order);
    } else if (playlistSortMode === 'added') {
      items = [...items].sort((a, b) => {
        if (a.order !== b.order) return a.order - b.order;
        const timeA = a.addedAt ? (typeof a.addedAt.toMillis === 'function' ? a.addedAt.toMillis() : 0) : 0;
        const timeB = b.addedAt ? (typeof b.addedAt.toMillis === 'function' ? b.addedAt.toMillis() : 0) : 0;
        return timeA - timeB;
      });
    } else if (playlistSortMode === 'genre') {
      items = [...items].sort((a, b) => {
        const genreA = (a.genreLabels && a.genreLabels[0]) || '';
        const genreB = (b.genreLabels && b.genreLabels[0]) || '';
        return genreA.localeCompare(genreB);
      });
    } else if (playlistSortMode === 'custom') {
      items = [...items].sort((a, b) => a.order - b.order);
    }

    return items;
  };

  const getVisibleMultiSelections = () => {
    if (libraryViewMode === 'playlist' || libraryViewMode === 'sharedPlaylist') {
      return getVisiblePlaylistItemsForSelection().map((item) => buildPlaylistSelection(item));
    }

    const selections: MultiSelectedTrack[] = [];
    displayedWorkspaceTracks.forEach((group) => {
      const dataItems = extractSunoData(group);
      const items = (dataItems.length > 0 ? dataItems : [{}])
        .map((item: any, idx: number) => ({ item, idx }))
        .filter(({ item, idx }: { item: any; idx: number }) => isWorkspaceItemVisible(group, item, idx));

      items.forEach(({ item, idx }: { item: any; idx: number }) => {
        selections.push(buildWorkspaceSelection(group, item, idx));
      });
    });

    return selections;
  };

  const selectAllVisibleTracks = () => {
    const selections = getVisibleMultiSelections();
    if (selections.length === 0) {
      showToast('선택할 곡이 없습니다.');
      return;
    }

    const nextMap: Record<string, MultiSelectedTrack> = {};
    selections.forEach((selection) => {
      nextMap[selection.key] = selection;
    });

    setMultiSelectMode(true);
    setSelectedTrackMap(nextMap);
    setBulkMenuState(null);
  };

  useEffect(() => {
    if (!multiSelectMode) {
      multiSelectHistoryPushedRef.current = false;
      return;
    }

    if (!multiSelectHistoryPushedRef.current) {
      window.history.pushState({ soridrawMultiSelect: true }, '', window.location.href);
      multiSelectHistoryPushedRef.current = true;
    }

    const handlePopState = () => {
      if (getClosedPlaylistConfirmTraversal() || (window.history.state?.soridrawPlaylistConfirmReturnToken
        && [playlistConfirmHistoryRef.current, playlistConfirmRetiredRef.current].some(owner =>
          owner?.url === window.location.href
          && owner.returnToken === window.history.state?.soridrawPlaylistConfirmReturnToken))) return;
      if (modalHistoryPushedRef.current) return; // Back dismisses the top popup, not selection.
      clearMultiSelect();
      multiSelectHistoryPushedRef.current = false;
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [multiSelectMode]);


  const normalizeCreatorName = (value: any, ownerUid?: string | null) => {
    const text = typeof value === 'string' ? value.trim() : '';
    if (!text) return '';
    if (ownerUid && text === ownerUid) return '';
    // Firebase UID-like values should not be treated as display names.
    if (!text.includes('@') && /^[A-Za-z0-9_-]{20,}$/.test(text)) return '';
    return text;
  };

  const resolveCreatorSnapshot = (group: any, item: any, options?: { fallbackToCurrentUser?: boolean }) => {
    const ownerUid = group?.ownerUid || item?.ownerUid || group?.uid || item?.uid || user?.uid || '';
    const currentUserName = options?.fallbackToCurrentUser
      ? (userNameMap[user?.uid || ''] || user?.displayName || user?.email || '')
      : '';

    const creatorName =
      normalizeCreatorName(group?.artist, ownerUid) ||
      normalizeCreatorName(group?.artistName, ownerUid) ||
      normalizeCreatorName(group?.author, ownerUid) ||
      normalizeCreatorName(group?.uploaderName, ownerUid) ||
      normalizeCreatorName(group?.ownerNickname, ownerUid) ||
      normalizeCreatorName(group?.creatorNickname, ownerUid) ||
      normalizeCreatorName(group?.creatorDisplayId, ownerUid) ||
      normalizeCreatorName(group?.ownerName, ownerUid) ||
      normalizeCreatorName(group?.nickname, ownerUid) ||
      normalizeCreatorName(group?.displayName, ownerUid) ||
      normalizeCreatorName(group?.shareData?.ownerNickname, ownerUid) ||
      normalizeCreatorName(group?.shareData?.creatorNickname, ownerUid) ||
      normalizeCreatorName(group?.shareData?.creatorDisplayId, ownerUid) ||
      normalizeCreatorName(group?.shareData?.ownerName, ownerUid) ||
      normalizeCreatorName(item?.artist, ownerUid) ||
      normalizeCreatorName(item?.artistName, ownerUid) ||
      normalizeCreatorName(item?.author, ownerUid) ||
      normalizeCreatorName(item?.uploaderName, ownerUid) ||
      normalizeCreatorName(item?.ownerNickname, ownerUid) ||
      normalizeCreatorName(item?.creatorNickname, ownerUid) ||
      normalizeCreatorName(item?.creatorDisplayId, ownerUid) ||
      normalizeCreatorName(item?.ownerName, ownerUid) ||
      normalizeCreatorName(currentUserName, ownerUid) ||
      '';

    const ownerEmail =
      group?.ownerEmail ||
      group?.creatorEmail ||
      group?.shareData?.ownerEmail ||
      group?.shareData?.creatorEmail ||
      item?.ownerEmail ||
      item?.creatorEmail ||
      (options?.fallbackToCurrentUser ? user?.email : null) ||
      null;

    const creatorEmail =
      group?.creatorEmail ||
      group?.ownerEmail ||
      group?.shareData?.creatorEmail ||
      group?.shareData?.ownerEmail ||
      item?.creatorEmail ||
      item?.ownerEmail ||
      (options?.fallbackToCurrentUser ? user?.email : null) ||
      null;

    return {
      creatorDisplayId: creatorName || null,
      ownerNickname: creatorName || null,
      creatorNickname: creatorName || null,
      ownerEmail,
      creatorEmail,
    };
  };

  const handleShare = (group: any, item: any, idx: number) => {
    setSharePopupInfo({ group, item, idx });
  };

  const getSharePageUrl = (group?: any, idx?: number) => {
    if (isSharedView) return window.location.href;

    const appOrigin = window.location.hostname.includes("run.app") || window.location.hostname.includes("aistudio.google.com")
      ? "https://soridraw-music.vercel.app"
      : window.location.origin;

    const shareId = idx !== undefined && group ? `${group.id}_${idx}` : group?.id || '';
    return `${appOrigin}/suno-library?track=${shareId}`;
  };

  const handleShareCurrentPage = async () => {
    const shareUrl = window.location.href;

    console.log("Shared page share action:", {
      shareUrl,
      canUseNativeShare: !!navigator.share,
    });

    try {
      if (navigator.share) {
        await navigator.share({
          title: "SORIDRAW Music 공유 음악",
          text: "SORIDRAW에서 공유된 음악입니다.",
          url: shareUrl,
        });
        return;
      }

      await navigator.clipboard.writeText(shareUrl);
      showToast("공유 링크가 복사되었습니다.");
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      console.error("Shared page share failed:", e);
      try {
        await navigator.clipboard.writeText(shareUrl);
        showToast("공유 링크가 복사되었습니다.");
      } catch {
        showToast("공유에 실패했습니다.");
      }
    }
  };

  const openCurrentShareInChrome = () => {
    const currentUrl = window.location.href.replace(/^https?:\/\//, '');
    window.location.href = `intent://${currentUrl}#Intent;scheme=https;package=com.android.chrome;end`;
  };

  const handleKakaoModalShare = async () => {
    await handleShareCurrentPage();
  };

  const handleCopyShareLink = async (group: any) => {
    if (isSharedView) {
      await handleShareCurrentPage();
      return;
    }

    const shareUrl = getSharePageUrl(group);
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast("링크가 복사되었습니다");
    } catch (e) {
      showToast("링크 복사에 실패했습니다.");
    }
  };

  const deliverLibraryShareLink = async (method: 'copy' | 'share', title: string, url: string, text?: string) => {
    if (method === 'share' && navigator.share) {
      try {
        await navigator.share({ title, url, ...(text ? { text } : {}) });
        return true;
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return false;
      }
    }
    await navigator.clipboard.writeText(url);
    showToast('공유 링크가 복사되었습니다.');
    return true;
  };

  const runLibraryShareAction = async (action: () => Promise<boolean | void>) => {
    if (libraryShareBusyRef.current) return;
    libraryShareBusyRef.current = true;
    setLibraryShareBusy(true);
    let close = false;
    try {
      close = await action() === true;
    } catch (error) {
      console.error('Library share action failed:', error);
      showToast('공유 처리 중 오류가 발생했습니다.');
    } finally {
      libraryShareBusyRef.current = false;
      setLibraryShareBusy(false);
    }
    if (close) closeModal();
  };

  const handlePublicShare = async (method: 'copy' | 'share') => {
    if (!sharePopupInfo) return;
    const { group, item, idx } = sharePopupInfo;
    await runLibraryShareAction(async () => {
      if (user) {
        if (!group.isPlaylistItem) {
          const trackRef = doc(db, 'suno_tracks', user.uid, 'tracks', group.id);
          await updateDoc(trackRef, {
            isPublic: true,
            hidden: false,
            shareType: 'public',
            publicSharedAt: serverTimestamp()
          });
        }

        const creatorMeta = resolveCreatorSnapshot(group, item, { fallbackToCurrentUser: !group?.isPlaylistItem });
        const shareId = idx !== undefined ? `${group.id}_${idx}` : group.id;
        const shareRef = doc(db, 'suno_shares', shareId);
        await setDoc(shareRef, {
          trackId: group.id,
          subTrackIndex: idx ?? null,
          taskId: group.taskId || '',
          title: item?.title || item?.name || group.title || 'Untitled',
          audioUrl: item?.audio_url || item?.url || '',
          imageUrl: item?.image_url || item?.imageUrl || group.imageUrl || '',
          duration: item?.duration || group.duration || null,
          status: group.status || 'completed',
          prompt: group.prompt || group?.requestPayload?.prompt || group?.appliedKeywords?.prompt || '',
          style: group.style || group?.appliedKeywords?.style || '',
          lyrics: group.lyrics || group.lyricsText || item?.lyrics || item?.lyricsText || group?.requestPayload?.lyrics || group?.requestPayload?.lyricsText || null,
          lyricsText: group.lyricsText || group.lyrics || item?.lyricsText || item?.lyrics || group?.requestPayload?.lyricsText || group?.requestPayload?.lyrics || null,
          koreanLyrics: group.koreanLyrics || item?.koreanLyrics || group?.requestPayload?.koreanLyrics || null,
          englishLyrics: group.englishLyrics || item?.englishLyrics || group?.requestPayload?.englishLyrics || null,
          requestPayload: group.requestPayload || group.appliedKeywords || null,
          sunoData: group.sunoData || null,
          apiResponse: group.apiResponse || null,
          apiStatusResponse: group.apiStatusResponse || null,
          appliedKeywords: group.appliedKeywords || {},
          createdAt: group.createdAt || serverTimestamp(),
          ownerUid: user.uid,
          creatorDisplayId: creatorMeta.creatorDisplayId,
          ownerNickname: creatorMeta.ownerNickname,
          creatorNickname: creatorMeta.creatorNickname,
          ownerEmail: creatorMeta.ownerEmail,
          creatorEmail: creatorMeta.creatorEmail,
          isPublic: true
        });

        setSharePopupInfo(prev => prev ? { ...prev, group: { ...prev.group, isPublic: true } } : null);
      }
      
      const shareUrl = getSharePageUrl(group, idx);
      const title = item?.title || item?.name || group.title || 'SORIDRAW Music';

      return deliverLibraryShareLink(method, title, shareUrl, '공유 음악 재생하기🎵');
    });
  };

  const handlePublicStatus = async () => {
    if (!sharePopupInfo) return;
    if (!canManageSharePrivacy(sharePopupInfo)) {
      showToast('공개 범위 설정은 원제작자만 변경할 수 있습니다.');
      return;
    }
    const { group, item, idx } = sharePopupInfo;
    try {
      if (user) {
        if (!group.isPlaylistItem) {
          const trackRef = doc(db, 'suno_tracks', user.uid, 'tracks', group.id);
          await updateDoc(trackRef, {
            isPublic: true,
            hidden: false,
            shareType: 'public',
            publicSharedAt: serverTimestamp()
          });
        }

        const creatorMeta = resolveCreatorSnapshot(group, item, { fallbackToCurrentUser: !group?.isPlaylistItem });
        const shareId = idx !== undefined ? `${group.id}_${idx}` : group.id;
        const shareRef = doc(db, 'suno_shares', shareId);
        await setDoc(shareRef, {
          trackId: group.id,
          subTrackIndex: idx ?? null,
          taskId: group.taskId || '',
          title: item?.title || item?.name || group.title || 'Untitled',
          audioUrl: item?.audio_url || item?.url || '',
          imageUrl: item?.image_url || item?.imageUrl || group.imageUrl || '',
          duration: item?.duration || group.duration || null,
          status: group.status || 'completed',
          prompt: group.prompt || group?.requestPayload?.prompt || group?.appliedKeywords?.prompt || '',
          style: group.style || group?.appliedKeywords?.style || '',
          lyrics: group.lyrics || group.lyricsText || item?.lyrics || item?.lyricsText || group?.requestPayload?.lyrics || group?.requestPayload?.lyricsText || null,
          lyricsText: group.lyricsText || group.lyrics || item?.lyricsText || item?.lyrics || group?.requestPayload?.lyricsText || group?.requestPayload?.lyrics || null,
          koreanLyrics: group.koreanLyrics || item?.koreanLyrics || group?.requestPayload?.koreanLyrics || null,
          englishLyrics: group.englishLyrics || item?.englishLyrics || group?.requestPayload?.englishLyrics || null,
          requestPayload: group.requestPayload || group.appliedKeywords || null,
          sunoData: group.sunoData || null,
          apiResponse: group.apiResponse || null,
          apiStatusResponse: group.apiStatusResponse || null,
          appliedKeywords: group.appliedKeywords || {},
          createdAt: group.createdAt || serverTimestamp(),
          ownerUid: user.uid,
          creatorDisplayId: creatorMeta.creatorDisplayId,
          ownerNickname: creatorMeta.ownerNickname,
          creatorNickname: creatorMeta.creatorNickname,
          ownerEmail: creatorMeta.ownerEmail,
          creatorEmail: creatorMeta.creatorEmail,
          isPublic: true
        });

        setSharePopupInfo(prev => prev ? { ...prev, group: { ...prev.group, isPublic: true } } : null);
        showToast('공개 상태로 전환되었습니다');
      }
    } catch (e) {
      console.error(e);
      showToast('공개 전환 중 오류가 발생했습니다.');
    }
  };

  const handlePrivateShare = async () => {
    if (!sharePopupInfo) return;
    if (!canManageSharePrivacy(sharePopupInfo)) {
      showToast('공개 범위 설정은 원제작자만 변경할 수 있습니다.');
      return;
    }
    const { group, item, idx } = sharePopupInfo;
    try {
      if (user) {
        if (!group.isPlaylistItem) {
          const trackRef = doc(db, 'suno_tracks', user.uid, 'tracks', group.id);
          await updateDoc(trackRef, {
            isPublic: false,
            shareType: 'private',
            privateUpdatedAt: serverTimestamp()
          });
        }

        await closeShareDocumentsForTarget(group, item, idx);

        setSharePopupInfo(prev => prev ? { ...prev, group: { ...prev.group, isPublic: false } } : null);
        showToast('비공개 상태로 전환되었습니다');
      }
    } catch (e) {
      console.error(e);
      showToast('비공개 전환 중 오류가 발생했습니다.');
    }
  };

  const resolveSunoAppliedKeywords = (...sources: any[]) => {
    for (const source of sources) {
      if (!source) continue;

      const keywords =
        source?.appliedKeywords ||
        source?.requestPayload?.appliedKeywords ||
        source?.shareData?.appliedKeywords ||
        source?.shareData?.requestPayload?.appliedKeywords ||
        source?.track?.appliedKeywords ||
        source?.track?.requestPayload?.appliedKeywords ||
        source?.group?.appliedKeywords ||
        source?.group?.requestPayload?.appliedKeywords ||
        source?.tracks?.[0]?.appliedKeywords ||
        source?.tracks?.[0]?.requestPayload?.appliedKeywords ||
        null;

      if (
        keywords &&
        typeof keywords === "object" &&
        !Array.isArray(keywords) &&
        Object.keys(keywords).length > 0
      ) {
        return keywords;
      }
    }

    return null;
  };

  const handleApplyNext = async (group: any, item: any) => {
    const clickSequence = ++libraryNextSongClickRef.current;
    if (!group && !item) return;
    const clickUser = auth.currentUser;
    const isCurrentClick = () => libraryNextSongClickRef.current === clickSequence && auth.currentUser === clickUser;

    const listApplied = resolveSunoAppliedKeywords(
      item, group, group?.item, group?.track, group?.shareData, group?.tracks?.[0]
    );
    // A catalog row with some genre/style keys can still lack a real older
    // command, menu custom value or user-authored lyric draft in requestPayload.
    const clickedSource = {
      ...(group || {}),
      ...(item || {}),
      appliedKeywords: listApplied || undefined,
      requestPayload: item?.requestPayload || group?.requestPayload
        || group?.shareData?.requestPayload || undefined,
      userInput: item?.userInput || group?.userInput || undefined,
    };
    let appliedKeywords = resolveMusicNoteNextSongRecipe(clickedSource);

    const activeUid = String(user?.uid || clickUser?.uid || '').trim();
    if (activeUid && clickUser?.uid !== activeUid) return;
    const isPlaylistSource = Boolean(
      group?.isPlaylistItem || item?.isPlaylistItem ||
      group?.sourceType === 'suno_track' || item?.sourceType === 'suno_track'
    );
    const isSharedSource = Boolean(
      isSharedView || group?.sourceType === 'shared_track' || item?.sourceType === 'shared_track'
    );
    const sourceTrackId = String(
      isPlaylistSource
        ? (group?.sourceId || item?.sourceId || group?.trackId || item?.trackId || group?.id || '')
        : (group?.id || group?.trackId || item?.sourceId || item?.trackId || '')
    ).trim();
    const keywordCacheKey = activeUid && sourceTrackId ? `${activeUid}:${sourceTrackId}` : '';
    let originalChecked = false;
    let originalUnavailable = false;

    // One exact single-document read ONLY on explicit owned Apply. A nonempty
    // partial catalog is not evidence that historical direct fields are there.
    // No background reads, all-song scan, storage rewrite, or data migration.
    if (activeUid && sourceTrackId && !isSharedSource) {
      try {
        let snapshot;
        try {
          snapshot = await getDocFromServer(doc(db, 'suno_tracks', activeUid, 'tracks', sourceTrackId));
        } catch (firstError) {
          if (!isCurrentClick()) return;
          const code = String((firstError as { code?: string } | null)?.code || '')
            .toLowerCase().replace(/^firestore\//, '');
          if (!['unavailable', 'deadline-exceeded', 'network-request-failed'].includes(code)) {
            throw firstError;
          }
          // Explicit click only: one more read of the same owned original.
          // Never scan other songs or use a generated prompt as the user's input.
          snapshot = await getDocFromServer(doc(db, 'suno_tracks', activeUid, 'tracks', sourceTrackId));
        }
        if (!isCurrentClick()) return;
        if (snapshot.exists()) {
          const fullTrack: any = { id: sourceTrackId, ...(snapshot.data() || {}) };
          const ownerUid = String(fullTrack.ownerUid || fullTrack.uid || '').trim();
          if (!ownerUid || ownerUid === activeUid) {
            appliedKeywords = mergeMusicNoteNextSongClickRecipe455(clickedSource, fullTrack);
            originalChecked = true;
            if (keywordCacheKey && Object.keys(appliedKeywords).length > 0) {
              libraryAppliedKeywordsSessionCache.set(keywordCacheKey, appliedKeywords);
            }
          } else {
            originalUnavailable = true;
          }
        } else {
          originalUnavailable = true;
        }
      } catch (error) {
        originalUnavailable = true;
        console.warn('Library next-song exact original unavailable:', error);
      }
    }

    if (!isCurrentClick()) return;
    if (!originalChecked && keywordCacheKey && Object.keys(appliedKeywords).length === 0) {
      const previouslyVerified = libraryAppliedKeywordsSessionCache.get(keywordCacheKey);
      if (previouslyVerified) appliedKeywords = previouslyVerified;
    }
    if (!appliedKeywords || Object.keys(appliedKeywords).length === 0) {
      showToast('이 곡에 저장된 원본 설정을 찾을 수 없습니다.');
      return;
    }
    if (originalUnavailable) {
      showToast('서버 원본을 확인하지 못해 현재 곡에 남아 있는 설정만 적용합니다.');
    } else {
      showToast('다음 곡에 저장된 설정이 복원되었습니다.');
    }
    const serialized = JSON.stringify(appliedKeywords);
    const probe = {
      uid: isSharedSource ? '' : activeUid,
      origin: 'library' as const,
      trackId: sourceTrackId,
      playlistId: isPlaylistSource ? String(group?.playlistId || item?.playlistId || '') : '',
      playlistItemId: isPlaylistSource ? String(item?.id || group?.itemId || '') : '',
      stableSongId: String(item?.soridrawSongId || group?.soridrawSongId || item?.recentSongSyncKey || ''),
      taskId: String(item?.taskId || group?.taskId || ''),
    };
    setTimeout(() => {
      // The existing toast delay must not hand off a superseded or signed-out recipe.
      if (!isCurrentClick()) return;
      stageNextSongKeywords(serialized);
      stageNextSongOriginalProbeSelection(probe);
      navigate(resolveNextSongApplyRoute(Date.now()));
    }, 700);
  };

  const getPlaylistSaveIsShared = (group: any, item: any) => (
    Boolean(isSharedView || group?.sourceType === 'shared_track' || item?.sourceType === 'shared_track')
  );

  const handleSavePlaylist = async (
    group: any,
    item: any,
    url: string,
    idx: number,
    destinations: Playlist[],
  ): Promise<{ saved: number; failedIds: string[] }> => {
    const destinationIds = destinations.flatMap(({ id }) => id ? [id] : []);
    if (!user) return { saved: 0, failedIds: destinationIds };

    const isShared = getPlaylistSaveIsShared(group, item);

    const finalAudioUrl =
      url ||
      item?.audioUrl ||
      item?.streamAudioUrl ||
      item?.sourceAudioUrl ||
      item?.sourceStreamAudioUrl ||
      group?.audioUrl ||
      group?.streamAudioUrl ||
      group?.sourceAudioUrl ||
      group?.sourceStreamAudioUrl ||
      "";

    if (!finalAudioUrl) return { saved: 0, failedIds: destinationIds };

    const safeShareId =
      group?.shareId ||
      group?.id ||
      group?.trackId ||
      group?.sourceId ||
      group?.shareData?.id ||
      item?.shareId ||
      item?.id ||
      item?.audioId ||
      item?.taskId ||
      `shared_${Date.now()}_${idx}`;

    const sourceId = isShared
      ? String(safeShareId)
      : String(group?.id || group?.trackId || item?.sourceId || item?.id || item?.audioId || item?.taskId || `${group?.id || 'unknown'}_${idx}`);

    if (isShared) {
      const isPublic = await ensureSharedItemIsPublic(sourceId, false);
      if (!isPublic) return { saved: 0, failedIds: destinationIds };
    }

    const creatorMeta = resolveCreatorSnapshot(group, item, { fallbackToCurrentUser: !isShared });

    const itemData: Omit<PlaylistItem, 'id' | 'addedAt' | 'updatedAt'> = {
      sourceType: isShared ? 'shared_track' : 'suno_track',
      sourceId: sourceId,
      sourceSubTrackId: !isShared ? String(item?.id || item?.audioId || item?.taskId || idx || '') : null,
      ownerUid: (isShared ? (group?.ownerUid || group?.uid || '') : (user.uid || group?.ownerUid)) || '',
      creatorDisplayId: creatorMeta.creatorDisplayId,
      ownerNickname: creatorMeta.ownerNickname,
      creatorNickname: creatorMeta.creatorNickname,
      ownerEmail: creatorMeta.ownerEmail,
      creatorEmail: creatorMeta.creatorEmail,
      title: getTitle(item, group, idx) || "Shared Track",
      audioUrl: finalAudioUrl,
      imageUrl: item?.image_url || item?.imageUrl || group?.imageUrl || getImageUrl(item, group) || null,
      duration: item?.duration || group?.duration || getDuration(item, group) || null,
      genreLabels: [],
      appliedKeywords: resolveSunoAppliedKeywords(item, group, group?.item, group?.track, group?.shareData) || group?.appliedKeywords || null,
      prompt: group?.prompt || item?.prompt || group?.shareData?.prompt || group?.requestPayload?.prompt || group?.appliedKeywords?.prompt || null,
      style: group?.style || item?.style || group?.shareData?.style || group?.appliedKeywords?.style || null,
      lyrics: group?.lyrics || group?.lyricsText || item?.lyrics || item?.lyricsText || group?.shareData?.lyrics || group?.shareData?.lyricsText || group?.requestPayload?.lyrics || group?.requestPayload?.lyricsText || null,
      lyricsText: group?.lyricsText || group?.lyrics || item?.lyricsText || item?.lyrics || group?.shareData?.lyricsText || group?.shareData?.lyrics || group?.requestPayload?.lyricsText || group?.requestPayload?.lyrics || null,
      koreanLyrics: group?.koreanLyrics || item?.koreanLyrics || group?.shareData?.koreanLyrics || group?.requestPayload?.koreanLyrics || null,
      englishLyrics: group?.englishLyrics || item?.englishLyrics || group?.shareData?.englishLyrics || group?.requestPayload?.englishLyrics || null,
      requestPayload: group?.requestPayload || group?.shareData?.requestPayload || group?.appliedKeywords || null,
      colorTag: null,
      likeCount: 0,
      order: 0,
      isUnavailable: false,
      unavailableReason: null
    };

    // Remove undefined values to prevent Firestore errors
    (Object.keys(itemData) as Array<keyof typeof itemData>).forEach(key => {
      if (itemData[key] === undefined) {
        delete itemData[key];
      }
    });

    if (itemData.appliedKeywords) {
      const labels: string[] = [];
      if (itemData.appliedKeywords.genre) labels.push(...itemData.appliedKeywords.genre);
      if (itemData.appliedKeywords.subGenre) labels.push(...itemData.appliedKeywords.subGenre);
      if (itemData.appliedKeywords.style) labels.push(...itemData.appliedKeywords.style);
      if (itemData.appliedKeywords.situationSummary) labels.push(itemData.appliedKeywords.situationSummary);
      itemData.genreLabels = labels;
    }

    let saved = 0;
    const failedIds: string[] = [];
    for (const destinationId of destinationIds) {
      try {
        await addPlaylistItem(user.uid, destinationId, itemData);
        saved += 1;
      } catch (error: any) {
        if (error?.message === 'DUPLICATE') continue;
        console.error('Playlist save failed:', error);
        failedIds.push(destinationId);
      }
    }
    return { saved, failedIds };
  };

  const openPlaylistSavePicker = async (targets: PlaylistSaveTarget[]) => {
    if (playlistSaveBusyRef.current) return;
    if (!user) {
      showToast("로그인이 필요합니다.");
      return;
    }

    const safeTargets = targets.filter((target) => target && (target.group || target.item));
    if (safeTargets.length === 0) return;

    if (safeTargets.some(({ group, item }) => getPlaylistSaveIsShared(group, item))) {
      const hasPrivateShared = await Promise.all(
        safeTargets
          .filter(({ group, item }) => getPlaylistSaveIsShared(group, item))
          .map(async ({ group, item, idx }) => {
            const sourceId = String(
              group?.shareId ||
              group?.id ||
              group?.trackId ||
              group?.sourceId ||
              group?.shareData?.id ||
              item?.shareId ||
              item?.id ||
              item?.audioId ||
              item?.taskId ||
              `shared_${Date.now()}_${idx}`
            );
            return !(await ensureSharedItemIsPublic(sourceId, false));
          })
      );
      if (hasPrivateShared.some(Boolean)) {
        showToast('원곡자가 비공개로 전환하여 플레이리스트에 저장할 수 없습니다.');
        return;
      }
    }

    const isShared = safeTargets.every(({ group, item }) => getPlaylistSaveIsShared(group, item));
    if (!isShared && safeTargets.some(({ group, item }) => getPlaylistSaveIsShared(group, item))) {
      showToast('일반 곡과 공유곡은 한 번에 같은 플레이리스트로 저장할 수 없습니다.');
      return;
    }

    try {
      await ensureDefaultPlaylists(user.uid);
    } catch (e) {
      console.error("Failed to ensure default playlists", e);
    }

    let targetLists = (isShared ? actualSharedPlaylists : actualNormalPlaylists).filter((playlist) => !(playlist as any).isFallback);
    if (targetLists.length === 0) {
      try {
        const dbLists = await getPlaylistsByType(user.uid, isShared ? "shared" : "normal");
        targetLists = dbLists.filter((playlist) => playlist.id && !(playlist as any).isFallback);
      } catch (e) {
        console.error("Failed to fetch target playlists", e);
      }
    }

    if (targetLists.length === 0) {
      showToast(`저장할 ${isShared ? '공유 받은 곡 ' : ''}플레이리스트가 없습니다.`);
      return;
    }

    if (playlistSaveBusyRef.current) return;
    setPlaylistSavePicker({ isShared, targets: safeTargets, playlists: targetLists });
    setPlaylistSaveTargetIds([]);
    setPlaylistSaveCreateTitle(null);
    setActiveMenuState(null);
    setBulkMenuState(null);
  };

  const dismissPlaylistSavePicker = () => {
    if (playlistSaveBusyRef.current) return;
    setPlaylistSavePicker(null);
    setPlaylistSaveTargetIds([]);
    setPlaylistSaveCreateTitle(null);
  };

  const savePlaylistPickerTargets = async () => {
    if (!playlistSavePicker || playlistSaveBusyRef.current) return;
    const picker = playlistSavePicker;
    const destinations = picker.playlists.filter((playlist) =>
      playlist.id && playlistSaveTargetIds.includes(playlist.id) && !(playlist as any).isFallback);
    if (destinations.length === 0) return;

    playlistSaveBusyRef.current = true;
    setPlaylistSaveBusy(true);
    let saved = 0;
    const failedIds = new Set<string>();
    try {
      for (const target of picker.targets) {
        const result = await handleSavePlaylist(target.group, target.item, target.audioUrl, target.idx, destinations);
        saved += result.saved;
        result.failedIds.forEach((id) => failedIds.add(id));
      }
    } catch (error) {
      console.error('Playlist save failed:', error);
      showToast('플레이리스트 저장을 완료하지 못했습니다. 다시 확인해주세요.');
      return;
    } finally {
      playlistSaveBusyRef.current = false;
      setPlaylistSaveBusy(false);
    }

    if (failedIds.size > 0) {
      setPlaylistSaveTargetIds([...failedIds]);
      showToast('저장에 실패한 폴더가 있습니다. 선택한 폴더를 다시 확인해주세요.');
      return;
    }
    dismissPlaylistSavePicker();
    if (multiSelectMode) clearMultiSelect();
    showToast(saved > 0 ? `${saved}건의 폴더 저장을 완료했습니다.` : '이미 선택한 폴더에 저장된 곡입니다.');
  };


  const commitCreateAndSavePlaylist = async () => {
    if (!user || !playlistSavePicker || playlistSaveBusyRef.current) return;

    const picker = playlistSavePicker;
    const type: 'normal' | 'shared' = picker.isShared ? 'shared' : 'normal';
    const currentList = picker.playlists.filter((playlist) => !(playlist as any).isFallback);
    const trimmedTitle = (playlistSaveCreateTitle || '').trim();

    if (currentList.length >= 10) {
      showToast('최대 개수까지 생성되었습니다.');
      return;
    }
    if (!trimmedTitle) {
      showToast('폴더 이름을 입력해주세요.');
      return;
    }
    if (trimmedTitle.length > 20) {
      showToast('폴더 이름은 최대 20자까지 가능합니다.');
      return;
    }
    if (currentList.some((playlist) => playlist.title === trimmedTitle)) {
      showToast('같은 이름의 폴더가 이미 있습니다.');
      return;
    }

    const newOrder = currentList.length > 0 ? Math.max(...currentList.map((playlist) => playlist.order || 0)) + 1 : 1;

    playlistSaveBusyRef.current = true;
    setPlaylistSaveBusy(true);
    try {
      const newId = await createPlaylist(user.uid, type, trimmedTitle, newOrder);
      const nextPlaylist: Playlist = {
        id: newId,
        title: trimmedTitle,
        type,
        order: newOrder,
        isDefault: false,
      };

      setPlaylistSavePicker({ ...picker, playlists: [...currentList, nextPlaylist] });
      setPlaylistSaveTargetIds((previous) => previous.includes(newId) ? previous : [...previous, newId]);
      setPlaylistSaveCreateTitle(null);
    } catch (error) {
      console.error('create and save playlist failed:', error);
      showToast('새 폴더를 만들지 못했습니다.');
    } finally {
      playlistSaveBusyRef.current = false;
      setPlaylistSaveBusy(false);
    }
  };

  const getBulkShareTarget = (selection: MultiSelectedTrack) => {
    if (selection.context === 'workspace') {
      return { group: selection.group, item: selection.item, idx: selection.idx };
    }

    const item = selection.item || {};
    const subIndexRaw = item.sourceSubTrackIndex ?? item.subTrackIndex ?? item.trackIndex;
    const subIndex = Number.isFinite(Number(subIndexRaw)) ? Number(subIndexRaw) : undefined;
    const stableId = String(
      item.shareId ||
      item.playlistUniqueKey ||
      (subIndex !== undefined ? `${item.sourceId || item.trackId || item.id}_${subIndex}` : '') ||
      (item.sourceSubTrackId ? `${item.sourceId || item.trackId || item.id}_${item.sourceSubTrackId}` : '') ||
      item.sourceId ||
      item.trackId ||
      item.id ||
      selection.key
    );
    const fakeItem = {
      ...item,
      id: stableId,
      trackId: item.sourceId || item.trackId || stableId,
      duration: item.duration,
      audio_url: item.audioUrl || item.streamAudioUrl || item.audio_url || selection.audioUrl,
      url: item.audioUrl || item.streamAudioUrl || item.audio_url || selection.audioUrl,
      image_url: item.imageUrl || item.image_url,
      ownerNickname: item.ownerNickname,
      creatorNickname: item.creatorNickname,
      creatorDisplayId: getPlaylistItemCreatorName(item),
      ownerEmail: item.ownerEmail,
      creatorEmail: item.creatorEmail,
      isPlaylistItem: true,
      sourceType: item.sourceType,
      title: formatSunoDisplayTitle(item.title || selection.title),
    };
    return { group: fakeItem, item: fakeItem, idx: undefined };
  };

  const createShareRecordForSelection = async (selection: MultiSelectedTrack) => {
    if (!user) throw new Error('NO_USER');
    const { group, item, idx } = getBulkShareTarget(selection);
    if (!group || !item) throw new Error('NO_TARGET');

    if (!group.isPlaylistItem && group?.id) {
      const trackRef = doc(db, 'suno_tracks', user.uid, 'tracks', group.id);
      await updateDoc(trackRef, {
        isPublic: true,
        hidden: false,
        shareType: 'public',
        publicSharedAt: serverTimestamp()
      });
    }

    const creatorMeta = resolveCreatorSnapshot(group, item, { fallbackToCurrentUser: !group?.isPlaylistItem });
    const shareId = idx !== undefined ? `${group.id}_${idx}` : String(group.id || selection.key);
    const shareRef = doc(db, 'suno_shares', shareId);
    await setDoc(shareRef, {
      trackId: group.id,
      subTrackIndex: idx ?? null,
      taskId: group.taskId || '',
      title: item?.title || item?.name || group.title || selection.title || 'Untitled',
      audioUrl: item?.audio_url || item?.url || selection.audioUrl || '',
      imageUrl: item?.image_url || item?.imageUrl || group.imageUrl || '',
      duration: item?.duration || group.duration || null,
      status: group.status || 'completed',
      prompt: group.prompt || group?.requestPayload?.prompt || group?.appliedKeywords?.prompt || '',
      style: group.style || group?.appliedKeywords?.style || '',
      lyrics: group.lyrics || group.lyricsText || item?.lyrics || item?.lyricsText || group?.requestPayload?.lyrics || group?.requestPayload?.lyricsText || null,
      lyricsText: group.lyricsText || group.lyrics || item?.lyricsText || item?.lyrics || group?.requestPayload?.lyricsText || group?.requestPayload?.lyrics || null,
      koreanLyrics: group.koreanLyrics || item?.koreanLyrics || group?.requestPayload?.koreanLyrics || null,
      englishLyrics: group.englishLyrics || item?.englishLyrics || group?.requestPayload?.englishLyrics || null,
      requestPayload: group.requestPayload || group.appliedKeywords || item?.appliedKeywords || null,
      sunoData: group.sunoData || null,
      apiResponse: group.apiResponse || null,
      apiStatusResponse: group.apiStatusResponse || null,
      appliedKeywords: group.appliedKeywords || item?.appliedKeywords || {},
      createdAt: group.createdAt || serverTimestamp(),
      ownerUid: user.uid,
      creatorDisplayId: creatorMeta.creatorDisplayId,
      ownerNickname: creatorMeta.ownerNickname,
      creatorNickname: creatorMeta.creatorNickname,
      ownerEmail: creatorMeta.ownerEmail,
      creatorEmail: creatorMeta.creatorEmail,
      isPublic: true
    });

    return getSharePageUrl({ ...group, id: shareId }, undefined);
  };

  const handleBulkChangeColor = async (color: string | null) => {
    if (selectedTrackCount === 0) return;
    const changes: ColorSelectionPreview[] = [];
    const nextColor = (color || 'gray') as ColorSelectionPreview['color'];
    try {
      for (const selection of selectedTrackList) {
        if (selection.context === 'workspace') {
          if (!selection.group?.id) continue;
          await handleChangeWorkspaceColor(selection.group, selection.idx, color, true);
          changes.push({scope:'workspace',key:getWorkspaceColorKey(selection.group,selection.idx),color:nextColor});
        } else {
          const item = selection.item as PlaylistItem;
          if (!activePlaylistId || !item.id) continue;
          await handleChangeColor(item, color, true);
          changes.push({scope:'playlist',key:getPlaylistColorKey((item as any)?.playlistId || activePlaylistId,item.id),color:nextColor});
        }
      }
      if (changes.length === 0) {
        showToast('변경할 곡이 없습니다.');
        return;
      }
      if (user?.uid) {
        void publishColorSelectionPreview(user.uid, changes).catch(error =>
          console.warn('[color] Library bulk live preview deferred', error));
      }
      setActiveColorMenu(null);
      clearMultiSelect();
      showToast(`${changes.length}곡 색상이 변경되었습니다.`);
    } catch (e) {
      console.error(e);
      showToast('선택한 곡 색상 변경에 실패했습니다.');
    }
  };

  const handleBulkFavorite = async () => {
    const targets = selectedTrackList.filter((selection) => {
      if (selection.context === 'sharedPlaylist') return false;
      if ((selection.item as any)?.sourceType === 'shared_track') return false;
      return true;
    });

    if (targets.length === 0) {
      showToast('공유 플레이리스트 곡은 즐겨찾기를 사용할 수 없습니다.');
      return;
    }

    for (const selection of targets) {
      if (selection.context === 'workspace') {
        await handleToggleWorkspaceFavorite(selection.group, true);
      } else {
        await handleTogglePlaylistItemFavorite(selection.item as PlaylistItem, true);
      }
    }
    setBulkMenuState(null);
    showToast(`${targets.length}곡을 즐겨찾기에 저장했습니다.`);
  };

  const handleBulkDownload = async () => {
    if (selectedTrackList.some(isUnavailableSharedSelection)) {
      showToast('비공개로 전환된 공유곡은 다운로드할 수 없습니다.');
      return;
    }
    const targets = selectedTrackList.filter((selection) => selection.audioUrl);
    if (targets.length === 0) {
      showToast('다운로드할 오디오 URL이 없습니다.');
      return;
    }
    for (const selection of targets) {
      await runDownload(selection.audioUrl, selection.title);
    }
    setBulkMenuState(null);
    showToast(`${targets.length}곡 다운로드를 시작했습니다.`);
  };

  const handleBulkPlaylistSave = async () => {
    if (selectedTrackCount === 0) return;
    if (selectedTrackList.some(isUnavailableSharedSelection)) {
      showToast('비공개로 전환된 공유곡은 플레이리스트에 저장할 수 없습니다.');
      return;
    }

    const targets: PlaylistSaveTarget[] = selectedTrackList.map((selection) => {
      if (selection.context === 'workspace') {
        return { group: selection.group, item: selection.item, audioUrl: selection.audioUrl, idx: selection.idx };
      }
      const { group, item, idx } = getBulkShareTarget(selection);
      return { group, item, audioUrl: selection.audioUrl, idx: idx ?? 0 };
    });

    await openPlaylistSavePicker(targets);
  };

  const buildBulkShareItem = (selection: MultiSelectedTrack) => {
    const { group, item, idx } = getBulkShareTarget(selection);
    const source = item || {};
    const parent = group || {};
    return {
      ...source,
      id: source.id || source.sourceSubTrackId || source.trackId || source.sourceId || `${selection.key}`,
      title: source.title || source.name || parent.title || selection.title || 'Untitled',
      audioUrl: source.audioUrl || source.streamAudioUrl || source.audio_url || source.url || selection.audioUrl || '',
      streamAudioUrl: source.streamAudioUrl || source.audioUrl || source.audio_url || source.url || selection.audioUrl || '',
      audio_url: source.audio_url || source.audioUrl || source.streamAudioUrl || source.url || selection.audioUrl || '',
      imageUrl: source.imageUrl || source.image_url || parent.imageUrl || parent.image_url || '',
      image_url: source.image_url || source.imageUrl || parent.imageUrl || parent.image_url || '',
      duration: source.duration || parent.duration || null,
      lyrics: source.lyrics || source.lyricsText || parent.lyrics || parent.lyricsText || null,
      lyricsText: source.lyricsText || source.lyrics || parent.lyricsText || parent.lyrics || null,
      koreanLyrics: source.koreanLyrics || parent.koreanLyrics || null,
      englishLyrics: source.englishLyrics || parent.englishLyrics || null,
      prompt: source.prompt || parent.prompt || parent?.requestPayload?.prompt || parent?.appliedKeywords?.prompt || '',
      style: source.style || parent.style || parent?.appliedKeywords?.style || '',
      sourceSubTrackIndex: Number.isFinite(Number(source.sourceSubTrackIndex ?? idx)) ? Number(source.sourceSubTrackIndex ?? idx) : idx ?? 0,
      sourceSubTrackId: source.sourceSubTrackId || `${parent.id || source.sourceId || source.trackId || 'track'}_${idx ?? 0}`,
      creatorDisplayId: source.creatorDisplayId || parent.creatorDisplayId || getPlaylistItemCreatorName(source) || null,
      ownerNickname: source.ownerNickname || parent.ownerNickname || null,
      creatorNickname: source.creatorNickname || parent.creatorNickname || null,
      ownerEmail: source.ownerEmail || parent.ownerEmail || null,
      creatorEmail: source.creatorEmail || parent.creatorEmail || null,
      appliedKeywords: source.appliedKeywords || parent.appliedKeywords || null,
      requestPayload: source.requestPayload || parent.requestPayload || null,
    };
  };

  const createBulkSharePage = async (options?: { makePublic?: boolean }) => {
    if (!user) throw new Error('NO_USER');
    if (selectedTrackCount === 0) throw new Error('NO_SELECTION');
    if (selectedTrackList.some(isUnavailableSharedSelection)) throw new Error('PRIVATE_SHARED_TRACK_SELECTED');

    const first = selectedTrackList[0];
    const firstTarget = getBulkShareTarget(first);
    const firstGroup = firstTarget.group || {};
    const firstItem = firstTarget.item || {};
    const creatorMeta = resolveCreatorSnapshot(firstGroup, firstItem, { fallbackToCurrentUser: true });
    const shareId = `bulk_${user.uid}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const shareRef = doc(db, 'suno_shares', shareId);
    const bulkSunoData = selectedTrackList.map(buildBulkShareItem).filter((entry) => entry.audioUrl || entry.streamAudioUrl || entry.audio_url);

    if (options?.makePublic) {
      for (const selection of selectedTrackList) {
        if (selection.context !== 'workspace') continue;
        const target = getBulkShareTarget(selection);
        if (!target.group?.id) continue;
        try {
          const trackRef = doc(db, 'suno_tracks', user.uid, 'tracks', target.group.id);
          await updateDoc(trackRef, {
            isPublic: true,
            hidden: false,
            shareType: 'public',
            publicSharedAt: serverTimestamp()
          });
        } catch (e) {
          console.warn('bulk source public update skipped:', e);
        }
      }
    }

    await setDoc(shareRef, {
      trackId: shareId,
      shareId,
      shareType: 'bulk',
      isBulkShare: true,
      bulkTrackCount: bulkSunoData.length,
      title: `선택한 ${bulkSunoData.length}곡`,
      status: 'completed',
      sunoData: bulkSunoData,
      prompt: firstGroup.prompt || firstItem.prompt || firstGroup?.requestPayload?.prompt || '',
      style: firstGroup.style || firstItem.style || '',
      lyrics: firstGroup.lyrics || firstItem.lyrics || null,
      lyricsText: firstGroup.lyricsText || firstItem.lyricsText || null,
      requestPayload: firstGroup.requestPayload || firstItem.requestPayload || null,
      appliedKeywords: firstGroup.appliedKeywords || firstItem.appliedKeywords || {},
      createdAt: serverTimestamp(),
      ownerUid: user.uid,
      creatorDisplayId: creatorMeta.creatorDisplayId,
      ownerNickname: creatorMeta.ownerNickname,
      creatorNickname: creatorMeta.creatorNickname,
      ownerEmail: creatorMeta.ownerEmail,
      creatorEmail: creatorMeta.creatorEmail,
      isPublic: true
    });

    return getSharePageUrl({ id: shareId }, undefined);
  };

  const createBulkShareLinks = async () => {
    return [await createBulkSharePage()];
  };

  const canBulkManageSharePrivacy = () => !isSharedView && selectedTrackList.some((selection) => (
    selection.context !== 'sharedPlaylist' && (selection.item as any)?.sourceType !== 'shared_track'
  ));

  const handleBulkAllPublic = async () => {
    if (selectedTrackCount === 0) return;
    if (!canBulkManageSharePrivacy()) {
      showToast('공유 플레이리스트에서는 공개 전환을 사용할 수 없습니다.');
      return;
    }

    try {
      await createBulkSharePage({ makePublic: true });
      setBulkShareModalOpen(false);
      setBulkMenuState(null);
      showToast(`선택한 ${selectedTrackCount}곡을 All 공개 상태로 설정했습니다.`);
    } catch (e) {
      console.error(e);
      showToast('선택한 곡 공개 처리에 실패했습니다.');
    }
  };

  const handleBulkLinkAction = async (method: 'copy' | 'share') => {
    if (!user || !selectedTrackCount) return;
    if (selectedTrackList.some(isUnavailableSharedSelection)) {
      showToast('비공개로 전환된 공유곡을 선택에서 빼면 링크를 만들 수 있습니다.');
      return;
    }
    const selection = JSON.stringify([user.uid, ...selectedTrackList.map(item => item.key)]);
    await runLibraryShareAction(async () => {
      const cached = bulkShareLinkRef.current;
      const url = cached?.selection === selection ? cached.url : await createBulkSharePage();
      bulkShareLinkRef.current = { selection, url };
      return deliverLibraryShareLink(method, 'SORIDRAW 선택한 ' + selectedTrackCount + '곡', url);
    });
  };

  const handleBulkPrivateShare = async () => {
    if (!user || selectedTrackCount === 0) return;
    if (!canBulkManageSharePrivacy()) {
      showToast('공유 플레이리스트에서는 비공개 전환을 사용할 수 없습니다.');
      return;
    }

    let changed = 0;
    for (const selection of selectedTrackList) {
      try {
        if (selection.context === 'workspace' && selection.group?.id) {
          await updateDoc(doc(db, 'suno_tracks', user.uid, 'tracks', selection.group.id), {
            isPublic: false,
            shareType: 'private',
            privateUpdatedAt: serverTimestamp()
          });
          await closeShareDocumentsForTarget(selection.group, selection.item, selection.idx);
          changed += 1;
        } else if ((selection.item as any)?.sourceType !== 'shared_track') {
          const sourceId = String((selection.item as any)?.sourceId || (selection.item as any)?.trackId || '').trim();
          const ownerUid = String((selection.item as any)?.ownerUid || user.uid).trim();
          if (sourceId) {
            await updateDoc(doc(db, 'suno_tracks', ownerUid, 'tracks', sourceId), {
              isPublic: false,
              shareType: 'private',
              privateUpdatedAt: serverTimestamp()
            });
            await closeShareDocumentsForTarget(selection.group || selection.item, selection.item, selection.idx);
            changed += 1;
          }
        }
      } catch (e) {
        console.error('bulk private share failed:', e);
      }
    }
    setBulkShareModalOpen(false);
    setBulkMenuState(null);
    showToast(changed > 0 ? `${changed}곡을 비공개로 전환했습니다.` : '비공개로 전환할 수 있는 원곡이 없습니다.');
  };

  const moveFolders = (activePlaylistSection === 'shared' ? actualSharedPlaylists : actualNormalPlaylists)
    .filter((folder): folder is Playlist & { id: string } => !!folder.id && !(folder as any).isFallback);
  const hasMoveDestination = moveTargetIds.some(id => id !== moveSourceId);

  const handleConfirmLibraryMove = async () => {
    if (!user || libraryMoveBusyRef.current || !moveSourceId || !hasMoveDestination) return;
    if (activePlaylistId !== moveSourceId || moveTargetIds.some(id => !moveFolders.some(folder => folder.id === id))) {
      showToast('폴더 목록이 변경되었습니다. 다시 선택해주세요.');
      return;
    }
    if (!moveModalArgs && selectedTrackList.some(isUnavailableSharedSelection)) {
      showToast('비공개로 전환된 공유곡은 폴더 이동할 수 없습니다.');
      return;
    }
    const items = moveModalArgs
      ? [moveModalArgs.item]
      : selectedTrackList.filter(selection => selection.context !== 'workspace' && (selection.item as PlaylistItem).id)
        .map(selection => selection.item as PlaylistItem);
    if (!items.length) {
      showToast('이동할 플레이리스트 곡이 없습니다.');
      return;
    }

    libraryMoveBusyRef.current = true;
    setLibraryMoveBusy(true);
    try {
      const { completed, failures } = await applyLibraryFolderMove(
        items, moveSourceId, moveTargetIds,
        (folderId, data) => addPlaylistItem(user.uid, folderId, data),
        (folderId, itemId) => deletePlaylistItem(user.uid, folderId, itemId),
      );
      if (failures.size) {
        console.error('Library multiple-folder assignment failed:', [...failures.values()]);
        if (!moveModalArgs) {
          const completedItems = new Set(items.filter(item => !failures.has(item)));
          setSelectedTrackMap(previous => Object.fromEntries(
            Object.entries(previous).filter(([, selection]) => !completedItems.has(selection.item as PlaylistItem)),
          ));
        }
        showToast(`${completed}곡 완료, ${failures.size}곡 실패. 실패한 곡은 원본 폴더를 확인해주세요.`);
        return;
      }
      closeModal();
      if (multiSelectMode) clearMultiSelect();
      showToast(`${completed}곡의 폴더 선택을 완료했습니다.`);
    } finally {
      libraryMoveBusyRef.current = false;
      setLibraryMoveBusy(false);
    }
  };
  const handleBulkRestoreSelectedFromTrash = async () => {
    if (!user || selectedTrackCount === 0) return;
    setLibrarySelectionMoreOpen(false);
    setBulkMenuState(null);

    try {
      const workspaceGroups = new Map<string, { group: any; indices: Set<number> }>();
      for (const selection of selectedTrackList) {
        if (selection.context !== 'workspace') continue;
        const groupId = selection.group?.id;
        if (!groupId) continue;
        if (!workspaceGroups.has(groupId)) workspaceGroups.set(groupId, { group: selection.group, indices: new Set<number>() });
        workspaceGroups.get(groupId)!.indices.add(selection.idx);
      }

      for (const [groupId, payload] of workspaceGroups.entries()) {
        const trackRef = doc(db, 'suno_tracks', user.uid, 'tracks', groupId);
        const items = extractSunoData(payload.group);
        if (items.length > 0) {
          const nextSunoData = items.map((entry: any, entryIndex: number) => payload.indices.has(entryIndex) ? { ...entry, hidden: false } : entry);
          await updateDoc(trackRef, { sunoData: nextSunoData, hidden: false, deletedAt: null });
          patchWorkspaceTrackLocally(groupId, (current) => ({ ...current, sunoData: nextSunoData, hidden: false, deletedAt: null }));
        } else {
          await updateDoc(trackRef, { hidden: false, deletedAt: null });
          patchWorkspaceTrackLocally(groupId, (current) => ({ ...current, hidden: false, deletedAt: null }));
        }
      }

      clearMultiSelect();
      showToast('선택한 곡을 복구했습니다.');
    } catch (e) {
      console.error('bulk restore failed:', e);
      showToast('선택한 곡 복구에 실패했습니다.');
    }
  };

  const handleBulkPermanentDeleteSelectedFromTrash = async () => {
    if (!user || selectedTrackCount === 0) return;
    setLibrarySelectionMoreOpen(false);
    setBulkMenuState(null);

    try {
      const { deleteDoc } = await import('../lib/firestoreMeasured');
      const workspaceGroups = new Map<string, { group: any; indices: Set<number> }>();
      for (const selection of selectedTrackList) {
        if (selection.context !== 'workspace') continue;
        const groupId = selection.group?.id;
        if (!groupId) continue;
        if (!workspaceGroups.has(groupId)) workspaceGroups.set(groupId, { group: selection.group, indices: new Set<number>() });
        workspaceGroups.get(groupId)!.indices.add(selection.idx);
      }

      for (const [groupId, payload] of workspaceGroups.entries()) {
        const trackRef = doc(db, 'suno_tracks', user.uid, 'tracks', groupId);
        const items = extractSunoData(payload.group);
        if (items.length > 0) {
          const nextSunoData = items.filter((_: any, entryIndex: number) => !payload.indices.has(entryIndex));
          if (nextSunoData.length === 0) {
            await deleteDoc(trackRef);
            removeWorkspaceTracksLocally([groupId]);
          } else {
            await updateDoc(trackRef, { sunoData: nextSunoData });
            patchWorkspaceTrackLocally(groupId, (current) => ({ ...current, sunoData: nextSunoData }));
          }
        } else {
          await deleteDoc(trackRef);
          removeWorkspaceTracksLocally([groupId]);
        }
      }

      clearMultiSelect();
      showToast('선택한 곡을 영구 삭제했습니다.');
    } catch (e) {
      console.error('bulk permanent delete failed:', e);
      showToast('선택한 곡 영구 삭제에 실패했습니다.');
    }
  };

  const handleBulkDeleteSelected = () => {
    if (!user || selectedTrackCount === 0 || playlistConfirmBusyRef.current || playlistConfirmClosingRef.current) return;

    const hasWorkspace = selectedTrackList.some((selection) => selection.context === 'workspace');
    const title = hasWorkspace ? '선택한 곡을 휴지통으로 이동' : '선택한 곡을 리스트에서 삭제';
    const message = hasWorkspace
      ? '선택한 뮤직 스페이스 곡을 휴지통으로 이동할까요?'
      : '선택한 곡을 현재 플레이리스트에서 삭제할까요? 원곡은 삭제되지 않습니다.';

    setBulkMenuState(null);
    setPlaylistConfirmAction({
      title,
      message,
      confirmLabel: '삭제',
      danger: true,
      onConfirm: async () => {
        try {
          const workspaceGroups = new Map<string, { group: any; indices: Set<number> }>();
          for (const selection of selectedTrackList) {
            if (selection.context === 'workspace') {
              const groupId = selection.group?.id;
              if (!groupId) continue;
              if (!workspaceGroups.has(groupId)) workspaceGroups.set(groupId, { group: selection.group, indices: new Set<number>() });
              workspaceGroups.get(groupId)!.indices.add(selection.idx);
            } else if ((selection.item as any)?.id && activePlaylistId) {
              await deletePlaylistItem(user.uid, activePlaylistId, (selection.item as any).id);
            }
          }

          for (const [groupId, payload] of workspaceGroups.entries()) {
            const trackRef = doc(db, 'suno_tracks', user.uid, 'tracks', groupId);
            const items = extractSunoData(payload.group);
            if (items.length > 0) {
              const nextSunoData = items.map((entry: any, entryIndex: number) => payload.indices.has(entryIndex) ? { ...entry, hidden: true } : entry);
              const allHidden = nextSunoData.length > 0 && nextSunoData.every((entry: any) => entry.hidden === true);
              const updatePayload: any = { sunoData: nextSunoData };
              if (allHidden) {
                updatePayload.hidden = true;
                updatePayload.isPublic = false;
                updatePayload.deletedAt = serverTimestamp();
              }
              await updateDoc(trackRef, updatePayload);
              patchWorkspaceTrackLocally(groupId, (current) => ({ ...current, ...updatePayload, sunoData: nextSunoData }));
            } else {
              const deletedAt = serverTimestamp();
              await updateDoc(trackRef, { hidden: true, isPublic: false, deletedAt });
              patchWorkspaceTrackLocally(groupId, (current) => ({ ...current, hidden: true, isPublic: false, deletedAt }));
            }
          }

          clearMultiSelect();
          showToast('선택한 곡을 삭제했습니다.');
        } catch (e) {
          console.error('bulk delete failed:', e);
          showToast('선택한 곡 삭제에 실패했습니다.');
        }
      }
    });
  };

  const handleLibrarySelectionMove = async () => {
    if (selectedTrackCount === 0) return;
    setLibrarySelectionMoreOpen(false);
    setBulkMenuState(null);

    if (libraryViewMode === 'playlist' || libraryViewMode === 'sharedPlaylist') {
      if (hasUnavailableSharedSelection) {
        showToast('비공개로 전환된 공유곡은 폴더 이동할 수 없습니다.');
        return;
      }
      if (!activePlaylistId) return;
      setMoveSourceId(activePlaylistId);
      setMoveTargetIds([activePlaylistId]);
      setBulkMoveModalOpen(true);
      return;
    }

    await handleBulkPlaylistSave();
  };

  const handleDeleteClick = (groupId: string, itemIndex: number, group: any, action: 'hide' | 'restore' | 'permanentDelete') => {
    setDeleteTarget({ groupId, itemIndex, group, action });
    setDeleteError(null);
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !user) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      const { doc, updateDoc, serverTimestamp, deleteDoc } = await import('firebase/firestore');
      const trackRef = doc(db, 'suno_tracks', user.uid, 'tracks', deleteTarget.groupId);
      const sourceGroup = deleteTarget.group || {};
      const hasPersistedSunoData = Array.isArray(sourceGroup.sunoData) && sourceGroup.sunoData.length > 0;
      let deletedTrackDocument = false;

      if (hasPersistedSunoData) {
        const nextSunoData = [...sourceGroup.sunoData];
        if (deleteTarget.action === 'hide') {
          if (nextSunoData[deleteTarget.itemIndex]) nextSunoData[deleteTarget.itemIndex] = { ...nextSunoData[deleteTarget.itemIndex], hidden: true };
        } else if (deleteTarget.action === 'restore') {
          if (nextSunoData[deleteTarget.itemIndex]) nextSunoData[deleteTarget.itemIndex] = { ...nextSunoData[deleteTarget.itemIndex], hidden: false };
        } else if (deleteTarget.action === 'permanentDelete') {
          nextSunoData.splice(deleteTarget.itemIndex, 1);
        }

        if (deleteTarget.action === 'permanentDelete' && nextSunoData.length === 0) {
          await deleteDoc(trackRef);
          deletedTrackDocument = true;
        } else {
          const allHidden = nextSunoData.length > 0 && nextSunoData.every((entry: any) => entry?.hidden === true);
          const updatePayload: any = { sunoData: nextSunoData, hidden: allHidden };
          if (allHidden) {
            updatePayload.isPublic = false;
            updatePayload.deletedAt = serverTimestamp();
          } else if (deleteTarget.action === 'restore') {
            updatePayload.deletedAt = null;
          }
          await updateDoc(trackRef, updatePayload);
          patchWorkspaceTrackLocally(deleteTarget.groupId, (current) => ({ ...current, ...updatePayload, sunoData: nextSunoData }));
        }
      } else {
        if (deleteTarget.action === 'hide') {
          const deletedAt = serverTimestamp();
          const updatePayload = { hidden: true, isPublic: false, deletedAt };
          await updateDoc(trackRef, updatePayload);
          patchWorkspaceTrackLocally(deleteTarget.groupId, (current) => ({ ...current, ...updatePayload }));
        } else if (deleteTarget.action === 'restore') {
          const updatePayload = { hidden: false, deletedAt: null };
          await updateDoc(trackRef, updatePayload);
          patchWorkspaceTrackLocally(deleteTarget.groupId, (current) => ({ ...current, ...updatePayload }));
        } else if (deleteTarget.action === 'permanentDelete') {
          await deleteDoc(trackRef);
          deletedTrackDocument = true;
        }
      }

      if (deletedTrackDocument) removeWorkspaceTracksLocally([deleteTarget.groupId]);
      setDeleteTarget(null);
    } catch (e) {
      console.error(e);
      setDeleteError('작업에 실패했습니다. 다시 시도해주세요.');
    } finally {
      setIsDeleting(false);
    }
  };
  const isModalOpen = !!sharePopupInfo || !!showDetails || !!deleteTarget || !!renameModalArgs || !!moveModalArgs || !!playlistSavePicker || !!bulkShareModalOpen || !!bulkMoveModalOpen;

  // Share one body scroll lock across ordinary and confirmation modals.
  // Reacquire it whenever either layer opens/closes, including nested modals.
  useEffect(() => {
    if (!isModalOpen && !playlistConfirmAction) return;
    const previousOverflow = document.body.style.overflow;
    const previousOverscroll = document.body.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'contain';
    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.overscrollBehavior = previousOverscroll;
    };
  }, [isModalOpen, !!playlistConfirmAction]);

  // Separate the confirmation lifecycle from the physical History slot.
  // A return from a retired lifecycle must never dismiss a newer action.
  const retirePlaylistConfirmOwner = (owner: PlaylistConfirmHistoryOwner) => {
    playlistConfirmRetiredRef.current = owner;
    const state = window.history.state;
    if (window.location.href === owner.url && state?.soridrawPlaylistConfirmToken === owner.token) {
      const { soridrawPlaylistConfirmToken: _owned, ...rest } = state;
      try { window.history.replaceState({ ...rest, soridrawPlaylistConfirmDormantToken: owner.token }, '', owner.url); } catch {}
    }
    playlistConfirmHistoryRef.current = null;
  };

  const dismissPlaylistConfirmAction = (force = false) => {
    if (!force && playlistConfirmBusyRef.current) return;
    const pending = playlistConfirmClosingRef.current;
    if (pending) {
      // Explicit Cancel/X/Escape can abandon a missing acknowledgement.
      // Do not issue another traversal; preserve the conservative fallback.
      if (!force) pending.finish(false);
      return;
    }
    const owner = playlistConfirmHistoryRef.current;
    const navigation = getPlaylistConfirmNavigation();
    const entry = navigation?.currentEntry;
    let canReturn = false;
    try {
      canReturn = !!(owner?.returnEntryKey && owner.slotEntryKey && entry
        && entry.key === owner.slotEntryKey && window.location.href === owner.url
        && window.history.state?.soridrawPlaylistConfirmToken === owner.token
        && typeof navigation?.traverseTo === 'function'
        && navigation.entries().some(item => item.key === owner.returnEntryKey
          && item.sameDocument && item.index === entry.index - 1 && item.url === owner.url));
    } catch {}
    if (owner && navigation && canReturn && owner.returnEntryKey) {
      // Only traverse to the exact adjacent same-document entry we created.
      // A Promise alone is not proof that popstate has been delivered.
      const close: PlaylistConfirmPendingClose = {
        owner, acknowledged: false, settled: false,
        finish: (confirmed) => {
          if (playlistConfirmClosingRef.current !== close) return;
          playlistConfirmClosingRef.current = null;
          setIsPlaylistConfirmClosing(false);
          if (!confirmed && window.location.href === owner.url) {
            // A late pop may still arrive. Retain only this lifecycle, and
            // keep a reused/returned slot ambiguous until its actual pop.
            if (playlistConfirmHistoryRef.current?.token === owner.token) retirePlaylistConfirmOwner(owner);
            else if (!playlistConfirmHistoryRef.current) playlistConfirmRetiredRef.current = owner;
          } else if (playlistConfirmHistoryRef.current?.token === owner.token) {
            playlistConfirmHistoryRef.current = null;
          }
          setPlaylistConfirmAction(current => current === owner.action ? null : current);
        }
      };
      playlistConfirmClosingRef.current = close;
      setIsPlaylistConfirmClosing(true);
      try {
        const traversal = navigation.traverseTo(owner.returnEntryKey);
        void Promise.allSettled([traversal.committed, traversal.finished]).then(results => {
          if (playlistConfirmClosingRef.current !== close) return;
          close.settled = true;
          if (close.acknowledged) {
            close.finish(navigation.currentEntry?.key === owner.returnEntryKey);
          } else if (results.some(result => result.status === 'rejected')) {
            close.finish(false);
          }
          // On success, wait for the exact pop; on missing pop, the user
          // retains explicit Cancel/X/Escape. Never release on a timer.
        });
      } catch { close.finish(false); }
      return;
    }
    // Older browsers or non-owned entries retain the safe classic fallback.
    if (owner) retirePlaylistConfirmOwner(owner);
    setPlaylistConfirmAction(null);
  };

  useEffect(() => {
    const onReturn = (event: PopStateEvent) => {
      if (playlistConfirmHistoryRef.current) return;
      const closedDestination = getClosedPlaylistConfirmTraversal();
      if (closedDestination && playlistConfirmClosedPairRef.current) {
        event.stopImmediatePropagation();
        playlistConfirmClosedPairRef.current.at = closedDestination;
        return;
      }
      // Do not consume a real route or a later unrelated return to this URL.
      playlistConfirmClosedPairRef.current = null;
      const retired = playlistConfirmRetiredRef.current;
      const state = window.history.state;
      if (!retired || retired.url !== window.location.href
          || state?.soridrawPlaylistConfirmReturnToken !== retired.returnToken) return;
      event.stopImmediatePropagation();
      playlistConfirmClosedPairRef.current = { owner: retired, at: 'return' };
      playlistConfirmRetiredRef.current = null;
    };
    window.addEventListener('popstate', onReturn, true);
    return () => window.removeEventListener('popstate', onReturn, true);
  }, []);

  useEffect(() => {
    if (!playlistConfirmAction) return;
    const action = playlistConfirmAction;
    const url = window.location.href;
    const state = window.history.state && typeof window.history.state === 'object'
      ? window.history.state : {};
    const retired = playlistConfirmRetiredRef.current;
    const closed = playlistConfirmClosedPairRef.current;
    const closedSlot = closed?.at === 'slot' ? closed.owner : null;
    const reusable = [retired, closedSlot].find(owner => owner?.url === url
      && (state.soridrawPlaylistConfirmDormantToken === owner.token
        || state.soridrawPlaylistConfirmToken === owner.token)
      && (!owner.slotEntryKey || !getPlaylistConfirmNavigation()?.currentEntry?.key
        || owner.slotEntryKey === getPlaylistConfirmNavigation()?.currentEntry?.key)) ?? null;
    // Effect replay of the SAME action keeps its identity. A different action
    // gets a fresh token even when it occupies the same physical slot.
    const token = reusable?.action === action ? reusable.token
      : `library-confirm-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const navigation = getPlaylistConfirmNavigation();
    const currentEntryKey = navigation?.currentEntry?.key;
    const retiredReturn = !reusable && retired?.url === url
      && (state.soridrawPlaylistConfirmReturnToken === retired.returnToken
        || (!!retired.returnEntryKey && currentEntryKey === retired.returnEntryKey)) ? retired : null;
    let returnToken = reusable?.returnToken ?? retiredReturn?.returnToken ?? token;
    let returnEntryKey = reusable?.returnEntryKey ?? currentEntryKey;
    let armed = false;

    const withoutConfirmMarkers = (value: any) => {
      const {
        soridrawPlaylistConfirmToken: _owned,
        soridrawPlaylistConfirmDormantToken: _dormant,
        soridrawPlaylistConfirmReturnToken: _return,
        ...rest
      } = value && typeof value === 'object' ? value : {};
      return rest;
    };
    const removeReturnMarker = (expected: string) => {
      const current = window.history.state;
      if (window.location.href !== url || current?.soridrawPlaylistConfirmReturnToken !== expected) return;
      const { soridrawPlaylistConfirmReturnToken: _failed, ...rest } = current;
      try { window.history.replaceState(rest, '', url); } catch {}
    };
    const installOwner = () => {
      playlistConfirmHistoryRef.current = { token, returnToken, url, action, returnEntryKey,
        slotEntryKey: navigation?.currentEntry?.key };
      playlistConfirmRetiredRef.current = null;
      playlistConfirmClosedPairRef.current = null;
      armed = true;
    };
    try {
      const base = withoutConfirmMarkers(state);
      if (reusable) {
        window.history.replaceState({ ...base, soridrawPlaylistConfirmToken: token }, '', url);
      } else {
        window.history.replaceState({ ...base, soridrawPlaylistConfirmReturnToken: returnToken }, '', url);
        window.history.pushState({ ...base, soridrawPlaylistConfirmToken: token }, '', url);
      }
      installOwner();
    } catch {
      if (!reusable) removeReturnMarker(returnToken);
      // No ownership is claimed when the History operation did not complete.
    }
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      dismissPlaylistConfirmAction();
    };
    const onBack = (event: PopStateEvent) => {
      if (!armed) {
        if (!playlistConfirmHistoryRef.current) setPlaylistConfirmAction(null);
        return;
      }
      if (playlistConfirmHistoryRef.current?.token !== token) return;
      const current = window.history.state;
      if (window.location.href === url
          && current?.soridrawPlaylistConfirmReturnToken === returnToken
          && current?.soridrawPlaylistConfirmToken !== token) {
        event.stopImmediatePropagation();
        const pending = playlistConfirmClosingRef.current;
        if (pending?.owner.token === token
            && navigation?.currentEntry?.key === pending.owner.returnEntryKey) {
          // Preserve both markers for a subsequent Forward to this closed
          // slot. The pair is not a live confirmation and cannot delete.
          playlistConfirmClosedPairRef.current = { owner: pending.owner, at: 'return' };
          playlistConfirmHistoryRef.current = null;
          playlistConfirmRetiredRef.current = null;
          armed = false;
          pending.acknowledged = true;
          if (pending.settled) pending.finish(true);
          return;
        }
        if (returnToken !== token || playlistConfirmBusyRef.current) {
          // A reused physical slot can receive an old traversal. Classic
          // History exposes no request identity: conservatively consume this
          // ambiguous return, keeping the new action open. Re-arm only AFTER
          // the actual pop, so the former forward slot is replaced, not stacked.
          const previousReturn = returnToken;
          const base = withoutConfirmMarkers(current);
          try {
            returnEntryKey = navigation?.currentEntry?.key;
            window.history.replaceState({ ...base, soridrawPlaylistConfirmReturnToken: token }, '', url);
            window.history.pushState({ ...base, soridrawPlaylistConfirmToken: token }, '', url);
            returnToken = token;
            installOwner();
          } catch {
            armed = false;
            playlistConfirmHistoryRef.current = null;
            playlistConfirmRetiredRef.current = null;
            removeReturnMarker(previousReturn);
            if (previousReturn !== token) removeReturnMarker(token);
          }
          return;
        }
        const owner = playlistConfirmHistoryRef.current;
        if (owner) playlistConfirmClosedPairRef.current = { owner, at: 'return' };
        playlistConfirmHistoryRef.current = null;
        playlistConfirmRetiredRef.current = null;
        armed = false;
        setPlaylistConfirmAction(null);
      } else {
        // Unrelated navigation is the Router's responsibility. Do not leave
        // a cancelled action's closing guard stuck after another route wins.
        armed = false;
        playlistConfirmHistoryRef.current = null;
        playlistConfirmRetiredRef.current = null;
        const pending = playlistConfirmClosingRef.current;
        if (pending?.owner.token === token) pending.finish(false);
        else setPlaylistConfirmAction(null);
      }
    };
    window.addEventListener('keydown', onEscape, true);
    window.addEventListener('popstate', onBack, true);
    return () => {
      window.removeEventListener('keydown', onEscape, true);
      window.removeEventListener('popstate', onBack, true);
      const owner = playlistConfirmHistoryRef.current;
      if (owner?.token === token) retirePlaylistConfirmOwner(owner);
    };
  }, [playlistConfirmAction]);

  useEffect(() => {
    if (!multiSelectMode || isModalOpen || playlistConfirmAction) return;
    const handleOutsideSelection = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest([
        '.soridraw-library-workspace-track-row',
        '.soridraw-library-workspace-header',
        '.soridraw-library-playlist-row',
        '.soridraw-library-mobile-playlist-region',
        '[data-selection-keep="true"]',
        '[data-selection-action-bar="true"]',
        '[data-floating-menu="true"]',
        '.soridraw-studio-splitter',
      ].join(', '))) return;
      clearMultiSelect();
    };
    document.addEventListener('pointerdown', handleOutsideSelection, true);
    return () => document.removeEventListener('pointerdown', handleOutsideSelection, true);
  }, [multiSelectMode, isModalOpen, playlistConfirmAction]);

  const closeModal = () => {
    if (playlistSaveBusyRef.current || folderEditorBusyRef.current || libraryShareBusyRef.current) return;
    bulkShareLinkRef.current = null;
    modalHistoryPushedRef.current = false;
    setSharePopupInfo(null);
    setShowDetails(null);
    setDeleteTarget(null);
    setRenameModalArgs(null);
    setPlaylistFolderDeleteReady(false);
    setMoveModalArgs(null);
    dismissPlaylistSavePicker();
    setBulkShareModalOpen(false);
    setBulkMoveModalOpen(false);
  };

  useEffect(() => {
    if (!isModalOpen) return;

    if (!modalHistoryPushedRef.current) {
      window.history.pushState({ soridrawModal: true }, '', window.location.href);
      modalHistoryPushedRef.current = true;
    }

    const handlePopState = () => {
      if (getClosedPlaylistConfirmTraversal() || (window.history.state?.soridrawPlaylistConfirmReturnToken
        && [playlistConfirmHistoryRef.current, playlistConfirmRetiredRef.current].some(owner =>
          owner?.url === window.location.href
          && owner.returnToken === window.history.state?.soridrawPlaylistConfirmReturnToken))) return;
      closeModal();
    };

    const handleEsc = (e: KeyboardEvent) => {
      if (playlistConfirmClosingRef.current || (playlistConfirmHistoryRef.current?.token
        && window.history.state?.soridrawPlaylistConfirmToken === playlistConfirmHistoryRef.current.token)) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        closeModal();
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('keydown', handleEsc);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isModalOpen]);

  const normalizeDetailText = (value: any): string => {
    if (value === null || value === undefined) return '';
    if (typeof value === 'string') return value.trim();
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    if (Array.isArray(value)) {
      return value
        .map((v) => normalizeDetailText(v))
        .filter(Boolean)
        .join(', ');
    }
    return '';
  };

  const firstMeaningfulText = (...values: any[]): string => {
    for (const value of values) {
      const text = normalizeDetailText(value);
      if (text) return text;
    }
    return '';
  };

  const extractActualLyricsForDetails = (item: any, applied: any = {}, requestPayload: any = {}): string => {
    const directLyrics = firstMeaningfulText(
      item?.lyrics,
      item?.lyricsText,
      item?.koreanLyrics,
      item?.englishLyrics,
      item?.lyrics?.korean,
      item?.lyrics?.english,
      requestPayload?.lyrics,
      requestPayload?.lyricsText,
      applied?.lyrics,
      applied?.lyricsText,
      applied?.koreanLyrics,
      applied?.englishLyrics,
      applied?.generatedLyrics,
      applied?.generatedLyricsText
    );

    return directLyrics || '가사 정보 없음';
  };

  const extractKeywordStyleTextForDetails = (item: any, applied: any = {}, requestPayload: any = {}): string => {
    const parts: string[] = [];
    const push = (value: any) => {
      const text = normalizeDetailText(value);
      if (text) parts.push(text);
    };

    push(item?.style);
    if (parts.length === 0) {
      push(item?.genreLabels);
      push(applied?.genre);
      push(applied?.selectedGenres);
      push(applied?.subGenre);
      push(applied?.selectedSubGenres);
      push(applied?.style);
      push(applied?.selectedStyles);
      push(applied?.sound);
      push(applied?.selectedSounds);
      push(applied?.mood);
      push(applied?.selectedMoods);
      push(applied?.theme);
      push(applied?.selectedThemes);
      push(applied?.situationSummary);
      push(applied?.situation?.summary);
      push(applied?.situation?.description);
      push(applied?.tempo);
      push(applied?.bpm);
      
      push(requestPayload?.genre);
      push(requestPayload?.subGenre);
      push(requestPayload?.style);
      push(requestPayload?.sound);
      push(requestPayload?.mood);
      push(requestPayload?.theme);
      push(requestPayload?.situationSummary);
      push(requestPayload?.situation?.summary);
      push(requestPayload?.situation?.description);
      push(requestPayload?.tempo);
    }

    const unique = Array.from(new Set(parts.map((p) => p.trim()).filter(Boolean)));
    return unique.length > 0 ? unique.join(' / ') : '없음';
  };

  const getPlaylistItemCreatorName = (item: any): string => {
    const normalizeCreatorValue = (value: any) => {
      const text = typeof value === 'string' ? value.trim() : '';
      if (!text) return '';
      // Older shared playlist items sometimes stored Firebase UID in display fields.
      // Do not show UID-like values before trying nickname/email fallbacks.
      if (item?.ownerUid && text === item.ownerUid) return '';
      if (!text.includes('@') && /^[A-Za-z0-9_-]{20,}$/.test(text)) return '';
      return text;
    };

    return (
      normalizeCreatorValue(item?.ownerNickname) ||
      normalizeCreatorValue(item?.creatorNickname) ||
      normalizeCreatorValue(item?.creatorDisplayId) ||
      (item?.sourceId ? shareCreatorNameMap[item.sourceId] : '') ||
      (item?.ownerUid ? userNameMap[item.ownerUid] : '') ||
      normalizeCreatorValue(item?.ownerEmail) ||
      normalizeCreatorValue(item?.creatorEmail) ||
      item?.ownerUid ||
      'Unknown'
    );
  };

  const formatPlaylistDuration = (duration: any): string => {
    const numeric = typeof duration === 'number' ? duration : Number(duration);
    if (!Number.isFinite(numeric) || numeric <= 0) return '--:--';
    const totalSeconds = Math.round(numeric);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  };

  const buildPlaylistItemDetails = (item: PlaylistItem) => {
    const applied = (item as any).appliedKeywords || {};
    const reqPayload = item.requestPayload || {};

    return {
      title: formatSunoDisplayTitle(item.title || 'Untitled'),
      status: item.sourceType === 'shared_track' ? '공유받은 곡' : '일반곡',
      createdAt: item.addedAt,
      taskId: item.sourceId,
      style: extractKeywordStyleTextForDetails(item, applied, reqPayload),
      situation: applied?.situationSummary || reqPayload?.situationSummary || applied?.situation?.summary || reqPayload?.situation?.summary || '',
      prompt: normalizeDetailText(item.prompt || applied?.prompt || applied?.detailLayer || reqPayload?.prompt) || '',
      lyrics: extractActualLyricsForDetails(item, applied, reqPayload),
      audioUrl: item.audioUrl || '',
      streamAudioUrl: item.audioUrl || '',
      requestPayload: reqPayload || applied,
      creatorDisplayId: getPlaylistItemCreatorName(item),
      sourceItem: item,
      item,
    };
  };

  const handleShowPlaylistItemDetails = async (item: PlaylistItem) => {
    let details = buildPlaylistItemDetails(item);
    
    // Fallback: If prompt and lyrics are missing, try fetching from the source
    if (
      (!details.prompt || details.prompt === '없음') && 
      (!details.lyrics || details.lyrics === '가사 정보 없음')
    ) {
      try {
        if (item.sourceType === 'shared_track') {
          const shareDoc = await getDoc(doc(db, 'suno_shares', item.sourceId));
          if (shareDoc.exists()) {
            const data = shareDoc.data();
            const enrichedItem = { ...item, ...data };
            details = buildPlaylistItemDetails(enrichedItem as PlaylistItem);
          }
        } else if (item.sourceType === 'suno_track' && item.ownerUid) {
          const trackDoc = await getDoc(doc(db, 'suno_tracks', item.ownerUid, 'tracks', item.sourceId));
          if (trackDoc.exists()) {
            const data = trackDoc.data();
            const enrichedItem = { ...item, ...data };
            details = buildPlaylistItemDetails(enrichedItem as PlaylistItem);
          }
        }
      } catch (error) {
        console.warn('Failed to fetch fallback details:', error);
      }
    }

    setShowDetails(details);
  };

  useEffect(() => {
    const handleGlobalPlayerAction = (event: Event) => {
      const customEvent = event as CustomEvent<any>;
      const detail = customEvent.detail || {};
      const action = detail.action as 'details' | 'applyNext' | 'saveOrMove' | 'delete' | 'favorite' | undefined;
      const track = detail.track || null;
      if (!action || !track) return;

      detail.handled = true;

      const parent = track.parent || {};
      const itemIndex = Number.isInteger(track.index) ? track.index : 0;
      const isPlaylistTrack = Boolean(parent.__playlistContext || track.trackId || parent.sourceType);
      const workspaceItem = !isPlaylistTrack ? (extractSunoData(parent)[itemIndex] || {}) : null;

      if (action === 'details') {
        if (isPlaylistTrack) {
          handleShowPlaylistItemDetails(parent as PlaylistItem);
        } else {
          setShowDetails({
            ...parent,
            itemIndex,
            title: track.title || parent.title || 'Untitled',
            status: parent.status || 'completed',
            audioUrl: track.url || workspaceItem?.audioUrl || workspaceItem?.streamAudioUrl || parent.audioUrl || parent.streamAudioUrl || '',
            streamAudioUrl: track.url || workspaceItem?.streamAudioUrl || workspaceItem?.audioUrl || parent.streamAudioUrl || parent.audioUrl || '',
            lyrics: track.lyrics || workspaceItem?.lyrics || workspaceItem?.lyricsText || parent.lyrics || parent.lyricsText || '',
            style: parent.style || workspaceItem?.style || parent.prompt || '',
            prompt: parent.prompt || workspaceItem?.prompt || '',
            ...resolveCreatorSnapshot(parent, workspaceItem || parent, { fallbackToCurrentUser: true }),
            creatorDisplayId: resolveCreatorSnapshot(parent, workspaceItem || parent, { fallbackToCurrentUser: true }).creatorDisplayId || parent.creatorDisplayId || parent.ownerNickname || parent.creatorNickname || parent.ownerEmail || parent.creatorEmail || ''
          });
        }
        return;
      }

      if (action === 'applyNext') {
        if (isPlaylistTrack) {
          handleApplyNext(parent, parent);
        } else {
          handleApplyNext(parent, workspaceItem || parent);
        }
        return;
      }

      if (action === 'saveOrMove') {
        if (isPlaylistTrack) {
          handleMoveToOtherPlaylist(parent as PlaylistItem);
        } else {
          void openPlaylistSavePicker([{ group: parent, item: workspaceItem || parent, audioUrl: track.url || '', idx: itemIndex }]);
        }
        return;
      }

      if (action === 'favorite') {
        if (isPlaylistTrack) {
          if ((parent as any).sourceType === 'shared_track' || (parent as any).__libraryViewMode === 'sharedPlaylist') {
            showToast('공유 플레이리스트 곡은 즐겨찾기를 사용할 수 없습니다.');
            return;
          }
          handleTogglePlaylistItemFavorite(parent as PlaylistItem);
        } else {
          handleToggleWorkspaceFavorite(parent);
        }
        return;
      }

      if (action === 'delete') {
        if (isPlaylistTrack) {
          handleRemoveFromPlaylist(parent as PlaylistItem);
        } else if (parent?.id) {
          handleDeleteClick(parent.id, itemIndex, parent, 'hide');
        } else {
          showToast('삭제할 곡 정보를 찾을 수 없습니다.');
        }
      }
    };

    window.addEventListener('soridraw:global-player-action', handleGlobalPlayerAction as EventListener);
    return () => window.removeEventListener('soridraw:global-player-action', handleGlobalPlayerAction as EventListener);
  }, [playlistItems, tracks, activePlaylistId, libraryViewMode, user, isSharedView]);



  type LibraryMenuOption = 'all' | 'latest' | 'oldest' | 'favorite' | 'locked' | 'public' | 'trash';
  const libraryMenuOptions: Array<{ value: LibraryMenuOption; label: string }> = [
    { value: 'all', label: '전체' },
    { value: 'latest', label: '최신' },
    { value: 'oldest', label: '오래된' },
    { value: 'favorite', label: '좋아요' },
    { value: 'locked', label: '잠금' },
    { value: 'public', label: '공개' },
    { value: 'trash', label: '휴지통' },
  ];
  const renderLibraryFilterChoices = (workspace: boolean) => (
    <>
      {libraryMenuOptions.map(({ value, label }, index) => {
        // Library has no supported lock flag. Folder trash is not the same as
        // workspace trash; both remain visible but inactive until implemented.
        const deferred = value === 'locked' || (!workspace && value === 'trash');
        const sorted = value === 'latest' || value === 'oldest';
        const selected = workspace
          ? (sorted ? workspaceSortMode === value : workspaceSortMode === 'default' && filter === value)
          : playlistMenuFilter === value;
        return (
          <React.Fragment key={value}>
            {index === libraryMenuOptions.length - 1 && <div className="my-1 h-px bg-white/[0.07]" />}
            <button
              type="button"
              disabled={deferred}
              aria-pressed={!deferred && selected}
              title={deferred ? '추후 지원 예정' : undefined}
              onClick={() => {
                if (value === 'locked') return;
                if (workspace) {
                  setWorkspaceSortMode(sorted ? value : 'default');
                  setFilter(sorted ? 'all' : value);
                } else if (value !== 'trash') {
                  setPlaylistMenuFilter(value);
                  setPlaylistSortMode('added');
                  setPlaylistVisibilityFilter(value === 'public' ? 'public' : 'all');
                }
                setShowLibraryFilterPopup(false);
              }}
              className={[
                'flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-bold transition-all',
                deferred ? 'cursor-not-allowed text-white/25'
                  : selected ? 'bg-[#A98BFF]/16 text-[#D8CCFF]'
                  : 'text-white/66 hover:bg-white/[0.06] hover:text-white',
              ].join(' ')}
            >
              <span>{label}</span>
              {deferred ? <span className="text-[9px] font-medium text-white/25">준비 중</span>
                : selected ? <Check className="h-3.5 w-3.5" /> : null}
            </button>
          </React.Fragment>
        );
      })}
    </>
  );

  const renderLibraryTopControls = () => {
    if (isSharedView) return null;
    const isWorkspaceMode = libraryViewMode === 'workspace';
    const activeSearchTerm = isWorkspaceMode ? searchTerm : playlistSearchTerm;
    const clearActiveLibrarySearch = () => resetLibrarySearch(isWorkspaceMode ? 'workspace' : 'playlist');

    return (
      <>
        <div
          className="soridraw-responsive-top-controls soridraw-stable-top-controls flex flex-col xl:flex-row xl:items-center gap-3"
          data-soridraw-search-folded={isLibrarySearchCollapsed && Boolean(activeSearchTerm.trim()) ? 'true' : 'false'}
          onClickCapture={(event) => {
            if (!(event.target as Element).closest('.soridraw-responsive-search-slot, .soridraw-compact-search-controls')) {
              collapseLibrarySearchAfterAction();
            }
          }}
        >
          <div className={`soridraw-responsive-search-slot flex min-w-0 flex-1 items-center gap-2${isLibrarySearchFocused || activeSearchTerm ? ' is-search-active' : ''}${activeSearchTerm ? ' has-search-value' : ''}`}>
            <div className="soridraw-responsive-search relative flex-1 min-w-0 group overflow-hidden">
              <div className="soridraw-responsive-search-icon absolute inset-y-0 left-4 z-10 flex items-center pointer-events-none">
                <Search className="w-4 h-4 text-[var(--text-secondary)] group-focus-within:text-[#A98BFF] transition-colors" />
              </div>
              <input
                ref={librarySearchInputRef}
                type="text"
                value={activeSearchTerm}
                onChange={(e) => changeLibrarySearch(e.target.value, isWorkspaceMode ? 'workspace' : 'playlist')}
                onFocus={() => {
                  setIsLibrarySearchCollapsed(false);
                  setIsLibrarySearchFocused(true);
                }}
                onBlur={(event) => {
                  setIsLibrarySearchFocused(false);
                  if (!event.currentTarget.value.trim()) releaseLibrarySearchBack();
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    event.stopPropagation();
                    clearActiveLibrarySearch();
                    return;
                  }
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    collapseLibrarySearchAfterAction();
                  }
                }}
                className={`soridraw-responsive-search-input w-full h-[46px] pl-12 ${isLibrarySearchFocused || activeSearchTerm ? 'pr-11' : 'pr-4'} rounded-2xl bg-white/[0.145] border border-white/[0.14] outline-none focus:bg-white/[0.17] focus:border-[#A98BFF]/45 transition-all text-sm text-[var(--text-primary)]`}
              />
              {(isLibrarySearchFocused || Boolean(activeSearchTerm)) && (
                <button
                  type="button"
                  className="soridraw-responsive-search-clear absolute right-2 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-white/45 transition hover:bg-white/[0.07] hover:text-[#C9BAFF]"
                  aria-label="검색 취소"
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={(event) => {
                    clearActiveLibrarySearch();
                    event.currentTarget.blur();
                  }}
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              {!activeSearchTerm && !isLibrarySearchFocused && (
                <div className="soridraw-responsive-search-placeholder absolute inset-0 flex items-center pl-12 pr-4 pointer-events-none overflow-hidden">
                  <div className="text-sm text-white/40 whitespace-nowrap">
                    {isWorkspaceMode ? '음악 제목이나 스타일 검색...' : '음악 제목이나 제작자 검색...'}
                  </div>
                </div>
              )}
            </div>
          </div>
          {isLibrarySearchCollapsed && Boolean(activeSearchTerm.trim()) && (
            <div className="soridraw-compact-search-controls hidden" role="group" aria-label="검색 제어">
              <button type="button" aria-label="검색창 펼치기" onClick={expandLibrarySearch}>
                <Search className="h-4 w-4" />
              </button>
              <button type="button" aria-label="검색어 지우기" onClick={clearActiveLibrarySearch}>
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {isWorkspaceMode ? (
            <>
              <div className="soridraw-responsive-color-filter flex h-[46px] items-center gap-1.5 bg-[var(--bg-secondary)] border border-black/20 p-1 rounded-2xl shrink-0 overflow-x-auto hide-scrollbar">
                <button
                  onClick={() => setWorkspaceColorFilter('all')}
                  aria-pressed={workspaceColorFilter === 'all'}
                  className={`soridraw-color-reset-button h-9 text-xs font-bold px-4 transition-all rounded-xl ${workspaceColorFilter === 'all' ? 'text-[#D8CCFF] bg-[#A98BFF]/24' : 'text-white/40 hover:text-white/70'}`}
                  aria-label="전체 색상 보기"
                >
                  <span className="soridraw-color-reset-text">전체</span>
                  <RefreshCw className="soridraw-color-reset-icon hidden h-4 w-4" />
                </button>
                <div className="w-px h-3 bg-white/10 mx-1"></div>
                {COLOR_FILTER_OPTIONS.map(opt => (
                  <button
                    key={opt.value}
                    onClick={() => setWorkspaceColorFilter(opt.value)}
                    aria-label={`색상: ${opt.value}`}
                    aria-pressed={workspaceColorFilter === opt.value}
                    data-soridraw-filter-dot="true"
                    className="group flex h-7 w-7 items-center justify-center rounded-full !bg-transparent !shadow-none !ring-0 transition-transform hover:scale-110"
                  >
                    <div
                      className={`h-3.5 w-3.5 rounded-full transition-all ${workspaceColorFilter === opt.value ? 'scale-110 brightness-110' : 'brightness-75 group-hover:brightness-100'}`}
                      style={{ backgroundColor: opt.color }}
                    />
                  </button>
                ))}
              </div>
              <div ref={libraryFilterPopupRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={(event) => { event.stopPropagation(); toggleLibraryFilterPopup(); }}
                  className={`soridraw-responsive-filter-button flex h-[46px] items-center gap-2 rounded-2xl bg-[var(--bg-secondary)] px-4 text-xs font-black transition-all ${showLibraryFilterPopup ? 'bg-white/[0.09] text-white' : 'text-white/70 hover:bg-white/[0.08] hover:text-white'}`}
                  aria-expanded={showLibraryFilterPopup}
                >
                  <Filter className="h-4 w-4" />
                  <span className="soridraw-filter-label">필터{filter !== 'all' || workspaceSortMode !== 'default' ? ' (1)' : ''}</span>
                  <ChevronDown className={`soridraw-filter-chevron h-3.5 w-3.5 transition-transform ${showLibraryFilterPopup ? 'rotate-180' : ''}`} />
                </button>
                <AnimatePresence>
                {showLibraryFilterPopup && (
                  <motion.div
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.15, ease: "easeOut" }}
                    data-floating-menu="true"
                    className="soridraw-menu-filter-popup absolute right-0 top-[52px] z-[120] w-[210px] max-h-[70vh] overflow-y-auto rounded-2xl bg-[#1d1d1f] p-2 shadow-[0_18px_50px_rgba(0,0,0,0.48)]"
                    onClick={(event) => event.stopPropagation()}
                  >
                    {renderLibraryFilterChoices(true)}
                  </motion.div>
                )}
                </AnimatePresence>
              </div>
            </>
          ) : (
            <>
              <div className="soridraw-responsive-color-filter flex h-[46px] items-center gap-1.5 bg-[var(--bg-secondary)] border border-black/20 p-1 rounded-2xl shrink-0 overflow-x-auto hide-scrollbar">
                <button
                  onClick={() => setPlaylistColorFilter('all')}
                  aria-pressed={playlistColorFilter === 'all'}
                  className={`soridraw-color-reset-button h-9 text-xs font-bold px-4 transition-all rounded-xl ${playlistColorFilter === 'all' ? 'text-[#D8CCFF] bg-[#A98BFF]/24' : 'text-white/40 hover:text-white/70'}`}
                  aria-label="전체 색상 보기"
                >
                  <span className="soridraw-color-reset-text">전체</span>
                  <RefreshCw className="soridraw-color-reset-icon hidden h-4 w-4" />
                </button>
                <div className="w-px h-3 bg-white/10 mx-1"></div>
                {COLOR_FILTER_OPTIONS.map(opt => (
                  <button
                    key={opt.value}
                    onClick={() => setPlaylistColorFilter(opt.value)}
                    aria-label={`색상: ${opt.value}`}
                    aria-pressed={playlistColorFilter === opt.value}
                    data-soridraw-filter-dot="true"
                    className="group flex h-7 w-7 items-center justify-center rounded-full !bg-transparent !shadow-none !ring-0 transition-transform hover:scale-110"
                  >
                    <div
                      className={`h-3.5 w-3.5 rounded-full transition-all ${playlistColorFilter === opt.value ? 'scale-110 brightness-110' : 'brightness-75 group-hover:brightness-100'}`}
                      style={{ backgroundColor: opt.color }}
                    />
                  </button>
                ))}
              </div>
              <div ref={libraryFilterPopupRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={(event) => { event.stopPropagation(); toggleLibraryFilterPopup(); }}
                  className={`soridraw-responsive-filter-button flex h-[46px] items-center gap-2 rounded-2xl bg-[var(--bg-secondary)] px-4 text-xs font-black transition-all ${showLibraryFilterPopup ? 'bg-white/[0.09] text-white' : 'text-white/70 hover:bg-white/[0.08] hover:text-white'}`}
                  aria-expanded={showLibraryFilterPopup}
                >
                  <Filter className="h-4 w-4" />
                  <span className="soridraw-filter-label">필터{playlistMenuFilter !== 'all' || playlistSortMode !== 'added' || playlistVisibilityFilter !== 'all' ? ' (1)' : ''}</span>
                  <ChevronDown className={`soridraw-filter-chevron h-3.5 w-3.5 transition-transform ${showLibraryFilterPopup ? 'rotate-180' : ''}`} />
                </button>
                <AnimatePresence>
                {showLibraryFilterPopup && (
                  <motion.div
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.15, ease: "easeOut" }}
                    data-floating-menu="true"
                    className="soridraw-menu-filter-popup absolute right-0 top-[52px] z-[120] w-[220px] max-h-[70vh] overflow-y-auto rounded-2xl bg-[#1d1d1f] p-2 shadow-[0_18px_50px_rgba(0,0,0,0.48)]"
                    onClick={(event) => event.stopPropagation()}
                  >
                    {renderLibraryFilterChoices(false)}
                    <details className="mt-1 border-t border-white/[0.07] pt-1">
                      <summary className="cursor-pointer rounded-xl px-3 py-2.5 text-xs font-bold text-white/66">
                        추가 정렬 및 필터
                      </summary>
                      {([
                        { value: 'genre', label: '장르순' },
                        { value: 'custom', label: '사용자' },
                        { value: 'private', label: '비공개' },
                      ] as const).map(({ value, label }) => {
                        const selected = value === 'private' ? playlistVisibilityFilter === value : playlistSortMode === value;
                        return (
                          <button
                            key={value}
                            type="button"
                            aria-pressed={selected}
                            className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-bold ${selected ? 'bg-[#A98BFF]/16 text-[#D8CCFF]' : 'text-white/66 hover:bg-white/[0.06] hover:text-white'}`}
                            onClick={() => {
                              setPlaylistMenuFilter('all');
                              setPlaylistSortMode(value === 'private' ? 'added' : value);
                              setPlaylistVisibilityFilter(value === 'private' ? 'private' : 'all');
                              setShowLibraryFilterPopup(false);
                            }}
                          >
                            {label}
                            {selected && <Check className="h-3.5 w-3.5" />}
                          </button>
                        );
                      })}
                    </details>
                  </motion.div>
                )}
                </AnimatePresence>
              </div>
            </>
          )}
        </div>

      </>
    );
  };

  const renderLibraryModeTabs = () => {
    if (isSharedView) return null;
    return (
      <div className="soridraw-stable-mode-viewport flex items-center gap-2 max-w-full whitespace-nowrap">
        <div className="soridraw-library-mode-tabs grid grid-cols-3 gap-0 p-1 bg-white/5 backdrop-blur-md rounded-2xl border border-black/20 w-full max-w-[480px]">
          <button
            onClick={() => setLibraryViewMode('workspace')}
            aria-pressed={libraryViewMode === 'workspace'}
            data-active={libraryViewMode === 'workspace' ? 'true' : 'false'}
            onPointerEnter={(event) => {
              if (event.pointerType === 'pen' || event.pointerType === 'mouse') event.currentTarget.dataset.soridrawPointerHover = 'true';
            }}
            onPointerLeave={(event) => { delete event.currentTarget.dataset.soridrawPointerHover; }}
            onPointerDown={(event) => { delete event.currentTarget.dataset.soridrawPointerHover; }}
            className={`soridraw-library-mode-tab min-w-0 whitespace-nowrap px-2 md:px-5 py-2.5 rounded-xl font-bold text-[11px] sm:text-xs md:text-sm truncate ${libraryViewMode === 'workspace' ? 'soridraw-library-mode-tab--active bg-[#A98BFF]/78 text-white shadow-lg' : 'text-white/60 hover:text-white'}`}
          >
            뮤직 스페이스
          </button>
          <button
            aria-pressed={libraryViewMode === 'playlist'}
            data-active={libraryViewMode === 'playlist' ? 'true' : 'false'}
            onPointerEnter={(event) => {
              if (event.pointerType === 'pen' || event.pointerType === 'mouse') event.currentTarget.dataset.soridrawPointerHover = 'true';
            }}
            onPointerLeave={(event) => { delete event.currentTarget.dataset.soridrawPointerHover; }}
            onPointerDown={(event) => { delete event.currentTarget.dataset.soridrawPointerHover; }}
            onClick={() => {
              if (libraryViewMode !== 'playlist') {
                setLibraryViewMode('playlist');
                setActivePlaylistSection('normal');
                if (visibleNormalPlaylists.length > 0 && !selectedNormalPlaylistId) {
                  setSelectedNormalPlaylistId(visibleNormalPlaylists[0].id!);
                }
              }
            }}
            className={`soridraw-library-mode-tab min-w-0 whitespace-nowrap px-2 md:px-5 py-2.5 rounded-xl font-bold text-[11px] sm:text-xs md:text-sm truncate ${libraryViewMode === 'playlist' ? 'soridraw-library-mode-tab--active bg-[#A98BFF]/78 text-white shadow-lg' : 'text-white/60 hover:text-white'}`}
          >
            마이 리스트
          </button>
          <button
            aria-pressed={libraryViewMode === 'sharedPlaylist'}
            data-active={libraryViewMode === 'sharedPlaylist' ? 'true' : 'false'}
            onPointerEnter={(event) => {
              if (event.pointerType === 'pen' || event.pointerType === 'mouse') event.currentTarget.dataset.soridrawPointerHover = 'true';
            }}
            onPointerLeave={(event) => { delete event.currentTarget.dataset.soridrawPointerHover; }}
            onPointerDown={(event) => { delete event.currentTarget.dataset.soridrawPointerHover; }}
            onClick={() => {
              if (libraryViewMode !== 'sharedPlaylist') {
                setLibraryViewMode('sharedPlaylist');
                setActivePlaylistSection('shared');
                if (visibleSharedPlaylists.length > 0 && !selectedSharedPlaylistId) {
                  setSelectedSharedPlaylistId(visibleSharedPlaylists[0].id!);
                }
              }
            }}
            className={`soridraw-library-mode-tab min-w-0 whitespace-nowrap px-2 md:px-5 py-2.5 rounded-xl font-bold text-[11px] sm:text-xs md:text-sm truncate ${libraryViewMode === 'sharedPlaylist' ? 'soridraw-library-mode-tab--active bg-[#A98BFF]/78 text-white shadow-lg' : 'text-white/60 hover:text-white'}`}
          >
            공유 리스트
          </button>
        </div>
      </div>
    );
  };

  const PLAYLIST_REORDER_LONG_PRESS_MS = 700;
  const PLAYLIST_REORDER_RIGHT_TRIGGER_RATIO = 0.62;
  const PLAYLIST_REORDER_LEFT_TRIGGER_RATIO = 0.42;

  const getPlaylistDragKey = (section: 'normal' | 'shared', playlistId: string) => `${section}:${playlistId}`;

  const getPlaylistsBySectionForDrag = (section: 'normal' | 'shared') => (
    playlistsRef.current
      .filter((playlist) => playlist.type === section)
      .sort((a, b) => (a.order || 0) - (b.order || 0))
  );

  const autoScrollPlaylistBar = (section: 'normal' | 'shared', clientX: number) => {
    const container = playlistBarRefs.current[section];
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const edgeSize = Math.min(72, Math.max(46, rect.width * 0.18));
    let delta = 0;

    if (clientX < rect.left + edgeSize) {
      const strength = Math.min(1, Math.max(0, (rect.left + edgeSize - clientX) / edgeSize));
      delta = -(0.25 + strength * 0.55);
    } else if (clientX > rect.right - edgeSize) {
      const strength = Math.min(1, Math.max(0, (clientX - (rect.right - edgeSize)) / edgeSize));
      delta = 0.25 + strength * 0.55;
    }

    if (delta !== 0) {
      container.scrollLeft += delta;
    }
  };

  const reorderPlaylistsByPointer = (section: 'normal' | 'shared', playlistId: string, clientX: number) => {
    const currentSectionList = getPlaylistsBySectionForDrag(section);
    const draggedPlaylist = currentSectionList.find((playlist) => playlist.id === playlistId);
    if (!draggedPlaylist || (draggedPlaylist as any).isFallback) return;

    const defaultPlaylist = currentSectionList[0];
    if (!defaultPlaylist || defaultPlaylist.id === playlistId) return;

    const movablePlaylists = currentSectionList.slice(1);
    const currentIndex = movablePlaylists.findIndex((playlist) => playlist.id === playlistId);
    if (currentIndex < 0) return;

    const centers = movablePlaylists
      .map((playlist, index) => {
        const key = getPlaylistDragKey(section, playlist.id!);
        const element = playlistButtonRefs.current[key];
        const rect = element?.getBoundingClientRect();
        return rect ? { id: playlist.id!, index, center: rect.left + rect.width / 2 } : null;
      })
      .filter(Boolean) as Array<{ id: string; index: number; center: number }>;

    if (centers.length <= 1) return;

    const currentCenter = centers.find((item) => item.id === playlistId)?.center;
    if (!Number.isFinite(currentCenter)) return;

    let targetIndex = currentIndex;
    const nextCenter = centers[currentIndex + 1]?.center;
    const previousCenter = centers[currentIndex - 1]?.center;

    if (nextCenter !== undefined && clientX > currentCenter! + (nextCenter - currentCenter!) * PLAYLIST_REORDER_RIGHT_TRIGGER_RATIO) {
      targetIndex = currentIndex + 1;
    } else if (previousCenter !== undefined && clientX < currentCenter! - (currentCenter! - previousCenter) * PLAYLIST_REORDER_LEFT_TRIGGER_RATIO) {
      targetIndex = currentIndex - 1;
    }

    if (targetIndex === currentIndex) return;

    const nextMovable = [...movablePlaylists];
    const [moving] = nextMovable.splice(currentIndex, 1);
    nextMovable.splice(targetIndex, 0, moving);

    const nextSectionList = [defaultPlaylist, ...nextMovable].map((playlist, index) => ({
      ...playlist,
      order: index + 1,
    }));
    const nextById = new Map(nextSectionList.map((playlist) => [playlist.id, playlist]));
    const nextPlaylists = playlistsRef.current.map((playlist) => nextById.get(playlist.id) || playlist);
    playlistsRef.current = nextPlaylists;
    setPlaylists(nextPlaylists);
  };

  const persistPlaylistOrder = async (
    section: 'normal' | 'shared',
    playlistId: string,
    originalOrders: Record<string, number>,
  ) => {
    if (!user?.uid) return;
    const sectionList = getPlaylistsBySectionForDrag(section);
    const targetIndex = sectionList.findIndex((playlist) => playlist.id === playlistId);
    if (targetIndex <= 0) return;

    const previous = sectionList[targetIndex - 1];
    const next = sectionList[targetIndex + 1];
    const originalOrderFor = (playlist?: Playlist | null) => {
      if (!playlist?.id) return Number(playlist?.order || 0);
      const captured = originalOrders[playlist.id];
      return Number.isFinite(captured) ? captured : Number(playlist.order || 0);
    };
    const previousOrder = originalOrderFor(previous);
    const nextOrder = next ? originalOrderFor(next) : null;
    const originalMovedOrder = Number(originalOrders[playlistId]);

    let movedOrder = previousOrder + 1;
    if (nextOrder !== null && Number.isFinite(nextOrder) && nextOrder > previousOrder) {
      movedOrder = previousOrder + (nextOrder - previousOrder) / 2;
    }
    if (!Number.isFinite(movedOrder)) return;

    // The drag renderer temporarily renumbers the row so the buttons move
    // smoothly. Restore every untouched playlist to its captured canonical
    // order and persist only the moved folder with a numeric fractional key.
    // Existing TEST/PRODUCTION clients already sort numeric order values.
    const restored = playlistsRef.current.map((playlist) => {
      if (playlist.type !== section || !playlist.id) return playlist;
      if (playlist.id === playlistId) return { ...playlist, order: movedOrder };
      const captured = originalOrders[playlist.id];
      return Number.isFinite(captured) ? { ...playlist, order: captured } : playlist;
    });
    playlistsRef.current = restored;
    setPlaylists(restored);

    if (Number.isFinite(originalMovedOrder) && Math.abs(originalMovedOrder - movedOrder) < 1e-9) return;

    const syncVersion = await reorderPlaylist(user.uid, playlistId, movedOrder, originalMovedOrder);
    playlistListCacheVersionRef.current = Math.max(playlistListCacheVersionRef.current, syncVersion);
  };

  const handlePlaylistPointerDown = (
    event: React.PointerEvent<HTMLButtonElement>,
    section: 'normal' | 'shared',
    playlist: Playlist,
  ) => {
    const sectionList = section === 'normal' ? visibleNormalPlaylists : visibleSharedPlaylists;
    const isDefaultPlaylist = playlist.id === sectionList[0]?.id;
    if (isDefaultPlaylist || (playlist as any).isFallback || !playlist.id) return;
    if (event.button !== undefined && event.button !== 0) return;

    if (playlistPressTimerRef.current) window.clearTimeout(playlistPressTimerRef.current);
    const pointerId = event.pointerId;
    const startX = event.clientX;
    const startY = event.clientY;
    const target = event.currentTarget;
    const originalOrders = Object.fromEntries(
      getPlaylistsBySectionForDrag(section)
        .filter((entry) => Boolean(entry.id))
        .map((entry) => [entry.id!, Number(entry.order || 0)]),
    );
    playlistDragRef.current = { section, playlistId: playlist.id, pointerId, startX, startY, active: false, moved: false, originalIds: getPlaylistsBySectionForDrag(section).map(item => item.id).join('|'), originalOrders, target };

    playlistPressTimerRef.current = window.setTimeout(() => {
      const drag = playlistDragRef.current;
      if (!drag || drag.pointerId !== pointerId || drag.playlistId !== playlist.id || drag.section !== section) return;
      drag.active = true;
      setPlaylistDragging({ section, playlistId: playlist.id! });
      document.body.classList.add('soridraw-folder-dragging');
      const handleWindowPointerMove = (nativeEvent: PointerEvent) => {
        const currentDrag = playlistDragRef.current;
        if (!currentDrag?.active || currentDrag.pointerId !== pointerId) return;
        if (nativeEvent.pointerType === 'touch') return;
        nativeEvent.preventDefault();
        if (!currentDrag.moved && Math.abs(nativeEvent.clientX - currentDrag.startX) <= 8) return;
        currentDrag.moved = true;
        autoScrollPlaylistBar(currentDrag.section, nativeEvent.clientX);
        reorderPlaylistsByPointer(currentDrag.section, currentDrag.playlistId, nativeEvent.clientX);
      };
      const handleWindowTouchMove = (nativeEvent: TouchEvent) => {
        const currentDrag = playlistDragRef.current;
        if (!currentDrag?.active || currentDrag.pointerId !== pointerId) return;
        const touch = nativeEvent.touches?.[0];
        if (!touch) return;
        nativeEvent.preventDefault();
        if (!currentDrag.moved && Math.abs(touch.clientX - currentDrag.startX) <= 8) return;
        currentDrag.moved = true;
        autoScrollPlaylistBar(currentDrag.section, touch.clientX);
        reorderPlaylistsByPointer(currentDrag.section, currentDrag.playlistId, touch.clientX);
      };
      const handleWindowPointerEnd = (nativeEvent: PointerEvent) => {
        const currentDrag = playlistDragRef.current;
        if (!currentDrag || currentDrag.pointerId !== pointerId) return;
        void finishPlaylistDrag(undefined, nativeEvent.type === 'pointercancel');
      };
      const handleWindowTouchEnd = (nativeEvent: TouchEvent) => {
        const currentDrag = playlistDragRef.current;
        if (!currentDrag || currentDrag.pointerId !== pointerId) return;
        void finishPlaylistDrag(undefined, nativeEvent.type === 'touchcancel');
      };
      drag.windowMoveHandler = handleWindowPointerMove;
      drag.windowEndHandler = handleWindowPointerEnd;
      drag.windowTouchMoveHandler = handleWindowTouchMove;
      drag.windowTouchEndHandler = handleWindowTouchEnd;
      window.addEventListener('pointermove', handleWindowPointerMove, { passive: false });
      window.addEventListener('pointerup', handleWindowPointerEnd, { passive: false });
      window.addEventListener('pointercancel', handleWindowPointerEnd, { passive: false });
      window.addEventListener('touchmove', handleWindowTouchMove, { passive: false });
      window.addEventListener('touchend', handleWindowTouchEnd, { passive: false });
      window.addEventListener('touchcancel', handleWindowTouchEnd, { passive: false });
      try {
        target.setPointerCapture(pointerId);
      } catch {
        // Ignore capture failures.
      }
    }, PLAYLIST_REORDER_LONG_PRESS_MS);
  };

  const handlePlaylistPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = playlistDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const moved = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
    if (!drag.active && moved > 10) {
      if (playlistPressTimerRef.current) window.clearTimeout(playlistPressTimerRef.current);
      playlistPressTimerRef.current = null;
      playlistDragRef.current = null;
      return;
    }

    if (!drag.active) return;
    if (event.pointerType === 'touch') return;
    event.preventDefault();
    if (!drag.moved && Math.abs(event.clientX - drag.startX) <= 8) return;
    drag.moved = true;
    // Keep the drag responsive while the cursor is still inside the original playlist button.
    // Touch dragging is handled by the window-level touch listener so native scroll does not trap it.
    autoScrollPlaylistBar(drag.section, event.clientX);
    reorderPlaylistsByPointer(drag.section, drag.playlistId, event.clientX);
  };

  const finishPlaylistDrag = async (event?: React.PointerEvent<HTMLButtonElement>, cancelled = false) => {
    if (playlistPressTimerRef.current) window.clearTimeout(playlistPressTimerRef.current);
    playlistPressTimerRef.current = null;

    const drag = playlistDragRef.current;
    playlistDragRef.current = null;
    if (drag?.windowMoveHandler) window.removeEventListener('pointermove', drag.windowMoveHandler);
    if (drag?.windowEndHandler) {
      window.removeEventListener('pointerup', drag.windowEndHandler);
      window.removeEventListener('pointercancel', drag.windowEndHandler);
    }
    if (drag?.windowTouchMoveHandler) window.removeEventListener('touchmove', drag.windowTouchMoveHandler);
    if (drag?.windowTouchEndHandler) {
      window.removeEventListener('touchend', drag.windowTouchEndHandler);
      window.removeEventListener('touchcancel', drag.windowTouchEndHandler);
    }
    document.body.classList.remove('soridraw-folder-dragging');

    if (!drag?.active) {
      setPlaylistDragging(null);
      return;
    }

    const dragKey = getPlaylistDragKey(drag.section, drag.playlistId);
    playlistSuppressClickRef.current = dragKey;
    window.setTimeout(() => {
      if (playlistSuppressClickRef.current === dragKey) playlistSuppressClickRef.current = null;
    }, 250);

    try {
      (event?.currentTarget || drag.target)?.releasePointerCapture?.(drag.pointerId);
    } catch {
      // Ignore release failures.
    }

    setPlaylistDragging(null);
    if (!drag.moved) {
      if (!cancelled) {
        const folder = getPlaylistsBySectionForDrag(drag.section).find(item => item.id === drag.playlistId);
        if (folder) handleRenamePlaylist(folder);
      }
      return;
    }
    if (cancelled || getPlaylistsBySectionForDrag(drag.section).map(item => item.id).join('|') === drag.originalIds) {
      const restored = playlistsRef.current.map(item => {
        const previousOrder = item.id ? drag.originalOrders[item.id] : undefined;
        return previousOrder === undefined ? item : { ...item, order: previousOrder };
      });
      playlistsRef.current = restored;
      setPlaylists(restored);
      return;
    }
    try {
      await persistPlaylistOrder(drag.section, drag.playlistId, drag.originalOrders);
      showToast('플레이리스트 순서를 변경했습니다.');
    } catch (error) {
      console.error('playlist reorder failed:', error);
      showToast('플레이리스트 순서 저장에 실패했습니다.');
    }
  };

  const folderMouseScroll = useFolderStripMouseScroll(
    () => { void finishPlaylistDrag(undefined, true); },
    () => Boolean(playlistDragRef.current?.active),
  );

  const renderActivePlaylistManageButtons = (section: 'normal' | 'shared') => {
    const list = section === 'normal' ? visibleNormalPlaylists : visibleSharedPlaylists;
    const selectedId = section === 'normal' ? selectedNormalPlaylistId : selectedSharedPlaylistId;
    const activePlaylist = list.find(p => p.id === selectedId);
    if (!activePlaylist || !user || (activePlaylist as any).isFallback) return null;
    const isDefaultPlaylist = activePlaylist.id === list[0]?.id;
    if (isDefaultPlaylist) return null;

    return (
      <div className="shrink-0 inline-flex items-center overflow-hidden rounded-xl bg-[var(--bg-secondary)] shadow-btn">
        <button
          onClick={() => handleRenamePlaylist(activePlaylist)}
          className="h-9 w-9 flex items-center justify-center text-white/45 hover:text-[#D8CCFF] hover:bg-white/5 transition-all"
        >
          <Edit2 className="w-4 h-4" />
        </button>
        <button
          onClick={() => handleDeletePlaylist(activePlaylist)}
          className="h-9 w-9 flex items-center justify-center text-white/45 hover:text-red-400 hover:bg-red-400/10 transition-all"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    );
  };

  const libraryPageHeader = (
    <motion.div
      initial={false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0 }}
      className={`flex flex-row items-center flex-nowrap justify-between gap-2 md:gap-3 ${
        studioWorkspaceHeroHost
          ? 'soridraw-studio-result-masthead soridraw-studio-result-masthead--library'
          : 'soridraw-library-page-header soridraw-workspace-ported-header translate-y-2 md:translate-y-3'
      }`}
    >
      <div className="flex items-start gap-4 min-w-0">
        {isSharedView && (
          <button
            onClick={() => navigate('/studio')}
            className="hidden md:flex mt-1 px-4 py-2.5 text-sm font-bold rounded-xl border border-btn-border bg-btn-bg text-[var(--text-secondary)] hover:text-[#FFBB22] hover:bg-btn-hover shadow-btn transition-all shrink-0 items-center gap-2"
          >
            <Zap className="w-4 h-4" />스튜디오
          </button>
        )}
        <div className="min-w-0">
          <div className={`soridraw-page-title-hover relative inline-flex max-w-full${studioWorkspaceHeroHost ? ' soridraw-studio-result-masthead-title' : ''}`}> 
            <h1
              className={`text-3xl md:text-5xl font-black leading-none tracking-tight text-white ${isSharedView ? 'font-sans' : 'font-display'}`}
              title={isSharedView ? 'SORIDRAW에서 누군가 만든 멋진 곡입니다.' : 'Music API로 생성한 곡을 듣고, 관리하고, 공유할수 있습니다.'}
            >
              {isSharedView ? '공유 라이브러리' : <>Suno <span className="text-[#A98BFF]">Library</span></>}
            </h1>
            <div className="soridraw-page-title-description" role="tooltip">
              {isSharedView ? 'SORIDRAW에서 누군가 만든 멋진 곡입니다.' : 'Music API로 생성한 곡을 듣고, 관리하고, 공유할수 있습니다.'}
            </div>
          </div>
          {!isSharedView && <CacheDiagnosticBadge domain="library" className="mt-1.5" />}
        </div>
      </div>
      <div className={`flex shrink-0 gap-2 items-center self-center${studioWorkspaceHeroHost ? ' soridraw-studio-result-masthead-actions' : ''}`}> 
        {!isSharedView && typeof remainingCredits === 'number' && (
          <button
            type="button"
            onClick={handleCreditShortcutClick}
            className="soridraw-library-credit-button flex h-9 items-center justify-center gap-1 px-2.5 rounded-xl bg-[#A98BFF]/12 text-[10px] leading-none font-bold text-[#D8CCFF] whitespace-nowrap transition-all hover:bg-[#A98BFF]/18 active:scale-[0.98]"
          >
            남은 크레딧 {remainingCredits.toLocaleString()}
          </button>
        )}
      </div>
    </motion.div>
  );

  return (
    <div
      ref={libraryPageRootRef}
      className={`soridraw-responsive-content-page soridraw-library-theme mx-auto w-full max-w-[1548px] min-h-screen overflow-x-hidden bg-[var(--bg-primary)] px-4 md:px-6 pt-18 md:pt-24 pb-32 text-[var(--text-primary)] relative ${multiSelectMode ? 'select-none' : ''}`}
      onClickCapture={(e) => {
        const target = e.target as HTMLElement;
        const isSelectionActionTarget = Boolean(target.closest('[data-selection-action-bar="true"], [data-more-menu-panel="true"]'));
        const hasOpenMoreMenu = Boolean(activeMenuState || activePlaylistItemMenu || bulkMenuState);

        if (multiSelectMode && isSelectionActionTarget) return;

        if (hasOpenMoreMenu && !target.closest('[data-more-menu-panel="true"]')) {
          e.preventDefault();
          e.stopPropagation();
          setActiveMenuState(null);
          setActivePlaylistItemMenu(null);
          setPlaylistItemContextMenuPosition(null);
          setBulkMenuState(null);
          return;
        }

        if (target.closest('[data-floating-menu="true"]')) return;

        if (multiSelectMode && consumeLibraryDragSelectClick(e)) return;

        if (multiSelectMode && !target.closest('[data-selection-keep="true"]')) {
          clearMultiSelect();
        }

        if (activeMenuState || activePlaylistItemMenu || activeColorMenu || bulkMenuState) {
          setActiveMenuState(null);
          setActivePlaylistItemMenu(null);
          setPlaylistItemContextMenuPosition(null);
          setActiveColorMenu(null);
          setBulkMenuState(null);
        }
      }}
    >
      {colorPortalMenu && createPortal(
        <div
          data-floating-menu="true"
          data-selection-keep="true"
          data-library-color-portal="true"
          role="group"
          aria-label="곡 색상 선택"
          className="fixed z-[99999] flex max-w-[calc(100vw-16px)] flex-wrap items-center gap-2 rounded-xl bg-[#2a2a2a] p-2 shadow-2xl"
          style={{ left: colorPortalMenu.left, top: colorPortalMenu.top }}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
        >
          {COLOR_OPTIONS.map(({ value, color, label }) => (
            <button
              key={value}
              type="button"
              data-no-card-long-press="true"
              aria-label={label + ' 색상 선택'}
              onClick={() => {
                if (multiSelectMode && selectedTrackCount > 0) {
                  void handleBulkChangeColor(value);
                } else if (colorPortalMenu.kind === 'workspace') {
                  void handleChangeWorkspaceColor(colorPortalMenu.group, colorPortalMenu.idx, value);
                } else {
                  void handleChangeColor(colorPortalMenu.item, value);
                }
                setActiveColorMenu(null);
                colorPortalMenu.anchor.focus({ preventScroll: true });
              }}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full !bg-transparent !shadow-none !ring-0 transition-transform hover:scale-110"
            >
              <span className="block h-4 w-4 rounded-full" style={{ backgroundColor: color }} />
            </button>
          ))}
        </div>,
        document.body
      )}
      <style>{`
        .suno-playing-ring {
          background: conic-gradient(
            from 0deg,
            rgba(249,115,22,0) 0deg,
            rgba(249,115,22,0.04) 105deg,
            rgba(251,191,36,0.18) 142deg,
            rgba(249,115,22,0.95) 174deg,
            rgba(249,115,22,0.12) 210deg,
            rgba(249,115,22,0) 360deg
          );
          -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 4px), #000 calc(100% - 3px));
          mask: radial-gradient(farthest-side, transparent calc(100% - 4px), #000 calc(100% - 3px));
          animation: sunoOrbitGlow 5.8s linear infinite;
          filter: drop-shadow(0 0 7px rgba(249, 115, 22, 0.38));
        }

        .suno-icon-stack {
          position: relative;
          width: 22px;
          height: 22px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }

        .suno-icon-pause,
        .suno-icon-wave {
          position: absolute;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .suno-icon-pause {
          gap: 4px;
        }

        .suno-icon-pause-bar {
          width: 4px;
          height: 15px;
          border-radius: 999px;
          background: rgba(255,255,255,0.96);
        }

        .suno-icon-wave {
          gap: 2px;
          opacity: 0;
          transform: scale(0.78);
        }

        .suno-icon-wave-bar {
          width: 3px;
          height: 8px;
          border-radius: 999px;
          background: rgba(255,255,255,0.96);
          transform-origin: center bottom;
          animation: sunoWaveBounce 0.92s ease-in-out infinite;
        }

        .is-playing .suno-icon-pause {
          animation: sunoPauseMorph 4.2s ease-in-out infinite;
        }

        .is-playing .suno-icon-wave {
          animation: sunoWaveMorph 4.2s ease-in-out infinite;
        }

        @keyframes sunoOrbitGlow {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        @keyframes sunoWaveBounce {
          0%, 100% { transform: scaleY(0.7); }
          50% { transform: scaleY(1.45); }
        }

        @keyframes sunoPauseMorph {
          0%, 24% { opacity: 1; transform: scale(1); }
          34%, 72% { opacity: 0; transform: scale(0.72); }
          82%, 100% { opacity: 1; transform: scale(1); }
        }

        @keyframes sunoWaveMorph {
          0%, 24% { opacity: 0; transform: scale(0.72); }
          34%, 68% { opacity: 1; transform: scale(1); }
          78%, 100% { opacity: 0; transform: scale(0.82); }
        }

        .suno-mobile-title-strip {
          scrollbar-width: none;
          -ms-overflow-style: none;
          -webkit-overflow-scrolling: touch;
          touch-action: pan-x pan-y;
          overscroll-behavior-x: contain;
          cursor: grab;
        }
        .suno-mobile-title-strip:active { cursor: grabbing; }
        .suno-mobile-title-strip::-webkit-scrollbar { display: none; }

        @keyframes sunoFailureMarquee {
          0%, 14% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }

        .suno-failure-marquee {
          min-width: 0;
          flex: 1 1 180px;
          max-width: min(420px, 48vw);
        }

        .suno-failure-marquee-window {
          display: block;
          min-width: 0;
          overflow: hidden;
          white-space: nowrap;
        }

        .suno-failure-marquee-track {
          display: inline-flex;
          align-items: center;
          width: max-content;
          min-width: 100%;
        }

        .suno-failure-marquee-text {
          display: inline-block;
          padding-right: 2rem;
        }

        .suno-failure-marquee-copy {
          display: none;
        }

        @media (max-width: 767px) {
          .suno-failure-marquee {
            flex: 1 1 0;
            max-width: min(42vw, 220px);
          }

          .suno-failure-marquee-track {
            animation: sunoFailureMarquee 12s linear infinite;
          }

          .suno-failure-marquee-copy {
            display: inline-block;
          }
        }
      `}</style>
      {renameModalArgs && createPortal(
        <div
          data-selection-keep="true"
          data-floating-menu="true"
          className="fixed inset-0 z-[520] flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="library-folder-editor-title"
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="flex max-h-[calc(100dvh-32px)] w-full max-w-sm flex-col overflow-y-auto rounded-2xl border border-black/20 bg-[#2a2a2a]"
          >
            <div className="flex items-center justify-between border-b border-black/15 p-4">
              <h3 id="library-folder-editor-title" className="font-bold text-white">
                {renameModalArgs.playlist ? '폴더 편집' : '폴더 생성'}
              </h3>
              <button
                type="button"
                aria-label="폴더 편집창 닫기"
                disabled={folderEditorBusy}
                onClick={closeModal}
                className="rounded-full bg-white/10 p-1 text-white/70 transition-colors hover:bg-white/20 hover:text-white disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-4">
              <input
                type="text"
                aria-label="플레이리스트 이름"
                value={renameModalArgs.newTitle}
                onChange={(event) => {
                  setPlaylistFolderDeleteReady(false);
                  setRenameModalArgs({ ...renameModalArgs, newTitle: event.target.value });
                }}
                placeholder="플레이리스트 이름 (최대 20자)"
                maxLength={20}
                disabled={folderEditorBusy}
                className="w-full rounded-xl border border-black/15 bg-[#1a1a1a] px-4 py-3 text-white outline-none transition-colors focus:border-[#A98BFF]/45"
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    void commitLibraryFolderEditor();
                  }
                }}
              />
            </div>
            {playlistFolderDeleteReady && (
              <p role="status" className="px-4 pb-3 text-xs font-bold leading-5 text-red-300">
                다시 삭제를 누르면 폴더와 목록의 곡이 삭제됩니다.
              </p>
            )}
            <div className="flex justify-end gap-2 border-t border-black/15 bg-[#1a1a1a]/50 p-4">
              <button type="button" disabled={folderEditorBusy} onClick={closeModal}
                className="px-4 py-2 font-bold text-white/50 transition-colors hover:text-white disabled:opacity-50">
                취소
              </button>
              <button type="button" disabled={folderEditorBusy} onClick={() => { void commitLibraryFolderEditor(); }}
                className="rounded-xl bg-[#A98BFF] px-4 py-2 font-bold text-white transition-colors hover:bg-[#A98BFF]/90 disabled:opacity-50">
                {renameModalArgs.playlist ? '저장' : '생성'}
              </button>
              {renameModalArgs.playlist && (
                <button
                  type="button"
                  aria-label={playlistFolderDeleteReady ? '폴더 삭제 확인' : '폴더 삭제'}
                  disabled={folderEditorBusy}
                  onClick={() => {
                    if (playlistFolderDeleteReady && renameModalArgs.playlist) {
                      void handleDeletePlaylist(renameModalArgs.playlist, true);
                    } else {
                      setPlaylistFolderDeleteReady(true);
                    }
                  }}
                  className="rounded-xl bg-red-500/15 px-4 py-2 font-bold text-red-400 hover:bg-red-500/25 disabled:opacity-50"
                >
                  삭제
                </button>
              )}
            </div>
          </motion.div>
        </div>,
        document.body
      )}

      <AnimatePresence>
        {isSharedView && showKakaoWarning && (
          <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-black/25">
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.96 }}
              className="w-full max-w-sm rounded-[2rem] bg-[#1f1f1f] border border-black/20 shadow-2xl p-7 text-center"
            >
              <div className="mx-auto mb-5 w-16 h-16 rounded-full bg-[#A98BFF]/20 text-[#A98BFF] flex items-center justify-center">
                <Info className="w-8 h-8" />
              </div>
              <h2 className="text-2xl font-black text-white mb-3">Chrome에서 열어주세요</h2>
              <p className="text-sm leading-relaxed text-white/60 mb-6">
                카카오톡 브라우저에서는 Google 로그인 및 일부 기능이 제한될 수 있습니다.<br />
                정상적인 음악 감상과 저장 기능 사용을 위해 Chrome에서 열어주세요.
              </p>
              <div className="space-y-3">
                <button
                  onClick={openCurrentShareInChrome}
                  className="w-full py-4 rounded-2xl bg-[#A98BFF] text-white font-black text-lg shadow-lg shadow-[#A98BFF]/18 hover:bg-[#A98BFF]/90 transition-all"
                >
                  공유 음악 듣기
                </button>
                <button
                  onClick={handleKakaoModalShare}
                  className="w-full py-4 rounded-2xl bg-white/10 text-white font-black text-lg flex items-center justify-center gap-2 hover:bg-white/15 transition-all"
                >
                  <Share2 className="w-5 h-5" /> 공유하기
                </button>
                <button
                  onClick={() => setShowKakaoWarning(false)}
                  className="w-full pt-3 pb-1 text-white/40 hover:text-white/70 font-bold transition-colors"
                >
                  닫기
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <div className="w-full space-y-3 md:space-y-5">
        
        {/* Header Block */}
        {studioWorkspaceHeroHost
          ? createPortal(libraryPageHeader, studioWorkspaceHeroHost)
          : libraryPageHeader}

        {/* Main Music Player relocated to GlobalPlayer */}

        <div className="soridraw-library-primary-controls soridraw-library-region-top space-y-2 md:space-y-3">
          {renderLibraryModeTabs()}

          {renderLibraryTopControls()}
        </div>

        {libraryViewMode === 'workspace' && (
          <>
        {(loading || sharedTrackLoading) && (!tracks.length || isSharedView) ? (
          <MusicListLoadingState />
        ) : (!(user || appUser || auth.currentUser) && !isSharedView) ? (
          <div className="!mt-2 md:!mt-3 pt-0 flex flex-col items-center justify-center py-16 text-center">
            <h2 className="text-xl font-bold mb-2">로그인이 필요합니다</h2>
            <p className="text-[var(--text-secondary)]">Suno Library를 보려면 로그인해주세요.</p>
          </div>
        ) : filteredTracks.length === 0 ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="!mt-2 md:!mt-3 pt-0 flex flex-col items-center justify-center py-16 px-4 text-center rounded-2xl border border-dashed border-[#A98BFF]/16 bg-white/[0.015]"
          >
            <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mb-4">
              {isSharedView ? <Info className="w-8 h-8 text-[var(--text-secondary)]/50" /> : <Music className="w-8 h-8 text-[var(--text-secondary)]/50" />}
            </div>
            <h2 className="text-xl font-bold mb-2">
              {isSharedView ? (sharedError ? '공유곡 조회 중 오류가 발생했습니다.' : '공유된 음악을 이용할 수 없습니다') : '검색 결과가 없습니다'}
            </h2>
            <p className="text-[var(--text-secondary)] mb-8">
              {isSharedView ? (sharedError ? '잠시 후 다시 시도해주세요.' : '비공개로 전환되었거나 삭제된 음악일 수 있습니다.') : '다른 검색어를 사용하거나 필터를 변경해보세요.'}
            </p>
          </motion.div>
        ) : (
          <div className="soridraw-library-list-start-divider soridraw-perf-layout-region-list !mt-2 md:!mt-3 pt-0 space-y-2 md:space-y-3" data-selection-keep="true">
            {displayedWorkspaceTracks.map((group) => {
              const dataItems = extractSunoData(group);
              const items = (dataItems.length > 0 ? dataItems : [{}])
                .map((item: any, idx: number) => ({ item, idx }))
                .filter(({ item, idx }: { item: any; idx: number }) => isWorkspaceItemVisible(group, item, idx));
              const dateStr = formatCreatedAt(group.createdAt);
              
              return (
                <div
                  key={group.id}
                  className={`soridraw-library-workspace-group soridraw-list-perf-item soridraw-perf-layout-region-group relative !overflow-visible bg-[#151515] rounded-2xl ${activeColorMenu?.startsWith(`workspace-${group.id}-`) ? 'soridraw-list-perf-item--active z-[250]' : 'z-0'}`}
                >
                  {/* Group Header */}
                  <div className="soridraw-library-workspace-header px-4 md:px-6 py-4 flex items-start md:items-center justify-between gap-2 md:gap-3 rounded-t-2xl overflow-hidden">
                    <div className="soridraw-library-workspace-header-main flex items-start md:items-center gap-3 min-w-0 flex-1">
                      <div className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center text-[#A98BFF] shrink-0">
                        <Music className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1 pr-1 md:pr-0">
                        <div className="soridraw-library-workspace-meta flex items-center gap-2 opacity-40 text-[11px] min-w-0">
                          <span className="truncate">{dateStr}</span>
                          <span className="shrink-0">•</span>
                          <span className="shrink-0">{items.length}곡</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-start md:items-center justify-end gap-1.5 md:gap-3 flex-nowrap max-w-[112px] md:max-w-none">
                      {getStatusBadge(group)}
                      {!isSharedView && group.taskId && !hasStableLibraryResult(group) && (isTrackStuck(group) || ['failed', 'cancelled', 'canceled'].includes(String(group.status || '').trim().toLowerCase())) && (
                        <button
                          onClick={() => checkStatus(group.id, group.taskId)}
                          disabled={statusChecking === group.id || !group.taskId}
                          className="flex items-center gap-1.5 px-2.5 md:px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[10px] font-bold border border-black/20 transition-all"
                        >
                          {statusChecking === group.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                          <span className="hidden sm:inline">{group.status === 'failed' || group.status === 'cancelled' || group.status === 'canceled' ? '재확인' : '상태 확인'}</span>
                        </button>
                      )}
                      {!isSharedView && !group.taskId && <span className="hidden md:inline text-[10px] opacity-30">Task ID 없음</span>}
                    </div>
                  </div>

                  {/* Tracks List */}
                  <div className="soridraw-library-workspace-tracks">
                    {items.map(({ item, idx }: { item: any; idx: number }) => {
                      const audioUrl = getAudioUrl(item, group);
                      const duration = getDuration(item, group);
                      const hasValidDuration = duration !== null;
                      const normalizedGroupStatus = String(group.status || '').trim().toLowerCase();
                      const isFailed = ['failed', 'cancelled', 'canceled'].includes(normalizedGroupStatus);
                      const isCompletedStatus = ['completed', 'success', 'complete'].includes(normalizedGroupStatus);
                      const isPendingStatus = ['processing', 'submitted', 'pending', 'generating', 'queued'].includes(normalizedGroupStatus);
                      const rescueAudioId = String(item?.id || item?.audioId || item?.audio_id || '').trim();
                      const completedRescueUrl = getCompletedSunoRescueUrl(group, rescueAudioId);
                      const hasCompletedRescue = Boolean(completedRescueUrl);
                      const isCompleted = Boolean((audioUrl || hasCompletedRescue) && (isCompletedStatus || hasValidDuration || hasCompletedRescue));
                      const canRecoverPlaybackUrl = !isSharedView && Boolean(group.taskId) && (isCompletedStatus || hasValidDuration || hasCompletedRescue);
                      const canPlayOrRecover = Boolean(audioUrl) || canRecoverPlaybackUrl;
                      const isCompletedWithoutAudio = isCompletedStatus && !audioUrl && !hasCompletedRescue;
                      const isActiveGeneration = isPendingStatus && isLibraryActiveGeneration(group);
                      const isStalePending = !isFailed && isPendingStatus && !audioUrl && !hasCompletedRescue && !isActiveGeneration;
                      const isPending = !isFailed && isPendingStatus && !audioUrl && !hasCompletedRescue && isActiveGeneration;
                      const sunoVersionLabel = getSunoModelVersionLabel(item, group);
                      const itemTitleParts = splitSunoDisplayTitleParts(getTitle(item, group, idx));
                      
                      const isCurrent = isCurrentWorkspaceItem(group, item, idx);
                      const selection = buildWorkspaceSelection(group, item, idx);
                      const isSelected = isTrackSelected(selection.key);
                      
                      return (
                        <div 
                          key={`${group.id}-${idx}`} 
                          data-selection-keep="true"
                          className={`soridraw-library-workspace-track-row soridraw-perf-layout-region-item group flex items-center gap-3 md:gap-4 px-4 md:px-6 py-3 transition-colors cursor-pointer ${item.hidden || group.hidden ? 'opacity-50 grayscale hover:grayscale-0' : ''}`}
                          onMouseDown={(event) => {
                            setIsLibraryMousePressTracking(true);
                            handleLibraryDragSelectStart(event, selection);
                            handleLibraryCardLongPressStart(event, selection);
                          }}
                          onMouseMove={(multiSelectMode || isLibraryMousePressTracking) ? ((event: React.MouseEvent<HTMLDivElement>) => {
                            handleLibraryDragSelectMove(event, selection);
                            handleLibraryCardLongPressMove(event);
                          }) : undefined}
                          onMouseUp={() => {
                            handleLibraryDragSelectEnd();
                            handleLibraryCardLongPressEnd();
                            setIsLibraryMousePressTracking(false);
                          }}
                          onTouchStart={(event) => handleLibraryCardLongPressStart(event, selection)}
                          onTouchMove={handleLibraryCardLongPressMove}
                          onTouchEnd={handleLibraryCardLongPressEnd}
                          onTouchCancel={handleLibraryCardLongPressEnd}
                          onContextMenu={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            if (suppressLibraryTouchContextMenu(event, selection)) return;
                            handleLibraryCardLongPressEnd();
                            setActiveColorMenu(null);
                            setActivePlaylistItemMenu(null);
                            setPlaylistItemContextMenuPosition(null);

                            if (multiSelectMode) {
                              setActiveMenuState(null);
                              setBulkMenuState({ ...computePointerBulkMenuPosition(event.clientX, event.clientY, 300, 224), anchorEl: null });
                              return;
                            }

                            const id = `${group.id}-${idx}`;
                            setBulkMenuState(null);
                            setActiveMenuState({
                              id,
                              position: computePointerMenuPosition(event.clientX, event.clientY, getWorkspaceMoreMenuEstimatedHeight(group), 192),
                              anchorEl: null,
                              group,
                              item,
                              idx,
                              audioUrl,
                            });
                          }}
                          onMouseEnter={multiSelectMode ? ((event: React.MouseEvent<HTMLDivElement>) => {
                            handleLibraryDragSelectEnter(event, selection);
                          }) : undefined}
                          onMouseLeave={isLibraryMousePressTracking ? handleLibraryCardLongPressEnd : undefined}
                          onClick={(e) => {
                             if (consumeLibrarySuppressedClick(e, selection.key)) return;
                             if (consumeLibraryDragSelectClick(e)) return;
                             if (shouldIgnoreLibraryCardClickFromPointerTravel(e)) return;
                             if ((e.target as HTMLElement).closest('button')) return; // ignore if clicking buttons
                             if (multiSelectMode) {
                               e.preventDefault();
                               e.stopPropagation();
                               toggleSelectedTrack(selection);
                               clearLibrarySelectionClickGuards();
                               resetLibraryDragSelectState();
                               return;
                             }
                             if (canPlayOrRecover) {
                               if (audioUrl && isCurrent) togglePlayPause();
                               else void handlePlayTrack(group, idx);
                             }
                          }}
                        >
                          <AnimatedTrackPlayButton
                            imageUrl={getImageUrl(item, group)}
                            isActive={isCurrent}
                            isPlaying={isPlaying}
                            disabled={!canPlayOrRecover}
                            durationLabel={isCompleted && hasValidDuration ? `${Math.floor(duration / 60)}:${String(Math.floor(duration % 60)).padStart(2, '0')}` : undefined}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (multiSelectMode) {
                                toggleSelectedTrack(selection);
                                return;
                              }
                              if (canPlayOrRecover) {
                                if (audioUrl && isCurrent) togglePlayPause();
                                else void handlePlayTrack(group, idx);
                              }
                            }}
                          />
                          {multiSelectMode && (
                            <button
                              type="button"
                              data-no-card-long-press="true"
                              data-selection-checkbox="true"
                              onClick={(e) => {
                            if (consumeLibraryDragSelectClick(e)) return;
                            e.preventDefault();
                            e.stopPropagation();
                            toggleSelectedTrack(selection);
                            clearLibrarySelectionClickGuards();
                            resetLibraryDragSelectState();
                          }}
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-all ${isSelected ? 'border-[#A98BFF]/75 bg-[#A98BFF]/20 text-[#D3C4FF] shadow-[0_0_0_1px_rgba(169,139,255,0.18)]' : 'border-white/35 bg-white/[0.08] text-white/65 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.10)] hover:border-white/55 hover:bg-white/[0.12] hover:text-white/85'}`}
                            >
                              {isSelected ? <CheckSquare className="h-5 w-5" /> : <Square className="h-5 w-5" />}
                            </button>
                          )}
                          
                          <div className="flex-1 min-w-0 pr-2 flex items-center gap-3 relative">
                            <button
                              type="button" data-no-card-long-press="true" aria-label="라이브러리 곡 색상"
                              aria-expanded={activeColorMenu === `workspace-${group.id}-${idx}`}
                              onClick={(event) => openLibraryColorPortal(event, { id: `workspace-${group.id}-${idx}`, kind: 'workspace', group, idx })}
                              data-library-color-dot="workspace"
                              className="w-3 h-3 rounded-full shrink-0 hover:scale-110 transition-transform"
                            >
                              <span data-library-color-swatch="workspace" className="block w-full h-full rounded-full"
                                style={{ backgroundColor: getColorHex(getWorkspaceItemColor(group, idx)) }} />
                            </button>
                            <h4 className={`soridraw-library-item-title-wrap text-sm md:text-base font-bold transition-colors min-w-0 flex-1 max-w-full overflow-hidden ${isCurrent ? 'text-[#A98BFF]' : 'text-[var(--text-primary)] group-hover:text-white'}`}>
                              <span className="soridraw-library-item-title suno-mobile-title-strip">
                                {itemTitleParts.genre && (
                                  <span className="soridraw-library-item-genre">{itemTitleParts.genre}</span>
                                )}
                                <span className="soridraw-library-item-name">{itemTitleParts.title}</span>
                              </span>
                            </h4>
                            {sunoVersionLabel && (
                              <span
                                className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-black ${getSunoModelVersionBadgeClass(sunoVersionLabel)}`}
                              >
                                {sunoVersionLabel}
                              </span>
                            )}
                            {isFailed ? (
                              <span className="suno-failure-marquee text-xs opacity-50 flex items-center gap-1.5 min-w-0">
                                <AlertCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                                <span className="suno-failure-marquee-window">
                                  <span className="suno-failure-marquee-track">
                                    <span className="suno-failure-marquee-text">생성 실패: {getSunoFailureDisplayMessage(group)}</span>
                                    <span className="suno-failure-marquee-text suno-failure-marquee-copy" aria-hidden="true">생성 실패: {getSunoFailureDisplayMessage(group)}</span>
                                  </span>
                                </span>
                              </span>
                            ) : isCompletedWithoutAudio ? (
                              <span className="text-xs opacity-70 truncate flex items-center gap-1.5 text-amber-300">
                                <AlertCircle className="w-3.5 h-3.5" />
                                완료 · 재생 URL 없음
                              </span>
                            ) : isStalePending ? (
                              <span className="text-xs opacity-60 truncate flex items-center gap-1.5 text-amber-300">
                                <RefreshCw className="w-3.5 h-3.5" />
                                상태 확인 필요
                              </span>
                            ) : isPending ? (
                              <span className="text-xs opacity-50 truncate flex items-center gap-1.5 text-blue-400">
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                생성 중...
                              </span>
                            ) : null}
                          </div>

                          {isCompleted && isWorkspaceItemUnplayed(group, item, idx) && (
                            <span
                              className="w-2 h-2 rounded-full bg-[#A98BFF] shadow-[0_0_10px_rgba(255,128,0,0.65)] shrink-0"
                            />
                          )}

                          <div className="relative shrink-0 ml-2">
                            <button
                              type="button"
                              data-floating-menu="true"
                              data-library-workspace-more-button="true"
                              disabled={multiSelectMode}
                              aria-expanded={!multiSelectMode && activeMenuState?.id === `${group.id}-${idx}`}
                              onMouseDown={(e) => e.stopPropagation()}
                              onClick={(e) => { 
                                e.stopPropagation();
                                setPlaylistItemContextMenuPosition(null);
                                if (multiSelectMode) return;
                                const id = `${group.id}-${idx}`;
                                if (activeMenuState?.id === id) {
                                  setActiveMenuState(null);
                                } else {
                                  setActiveMenuState({
                                    id,
                                    position: computeWorkspaceMoreMenuPosition(e.currentTarget, getWorkspaceMoreMenuEstimatedHeight(group), 192),
                                    anchorEl: e.currentTarget,
                                    group,
                                    item,
                                    idx,
                                    audioUrl
                                  });
                                }
                              }}
                              className={`w-10 h-10 flex items-center justify-center transition-all ${multiSelectMode ? 'cursor-not-allowed text-white/15' : 'rounded-full hover:bg-white/10 text-white/50'}`}
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            {hasMoreWorkspaceTracks && (
              <div className="flex flex-col items-center gap-2 pt-1 pb-4" data-selection-keep="true">
                <button
                  type="button"
                  data-selection-keep="true"
                  disabled={isLoadingMoreWorkspaceTracks}
                  onPointerDown={(event) => { if (multiSelectMode) event.stopPropagation(); }}
                  onClick={(event) => { event.stopPropagation(); void loadMoreWorkspaceTracks(); }}
                  onMouseEnter={() => setShowWorkspaceMoreTooltip(true)}
                  onMouseLeave={() => setShowWorkspaceMoreTooltip(false)}
                  onFocus={() => setShowWorkspaceMoreTooltip(true)}
                  onBlur={() => setShowWorkspaceMoreTooltip(false)}
                  className={`soridraw-library-load-more-button px-8 py-4 rounded-2xl bg-[var(--card-bg)] hover:bg-[var(--hover-bg)] text-[var(--text-primary)] font-bold transition-all border border-[var(--border-color)] flex items-center gap-2 group shadow-[var(--shadow-md)] ${isLoadingMoreWorkspaceTracks ? 'cursor-wait opacity-60' : ''}`}
                >
                  <span className="text-[#A98BFF] text-xl leading-none group-hover:rotate-90 transition-transform">+</span>
                  {isLoadingMoreWorkspaceTracks
                    ? '불러오는 중...'
                    : `더보기 (${Math.max(0, filteredTracks.length - workspaceVisibleCount) + (canRequestMoreWorkspacePage ? WORKSPACE_PAGE_SIZE : 0)}세트 남음)`}
                </button>
                {false && showWorkspaceMoreTooltip && (
                  <div className="fixed left-1/2 bottom-8 z-[500] -translate-x-1/2 rounded-2xl border border-[#A98BFF]/28 bg-[#171717] px-5 py-3 text-center shadow-2xl shadow-black/40 pointer-events-none">
                    <p className="text-xs font-bold text-[#A98BFF]">더보기</p>
                    <p className="mt-1 text-[11px] text-white/60">곡을 20세트 더 불러옵니다.</p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
          </>
        )}

        {(libraryViewMode === 'playlist' || libraryViewMode === 'sharedPlaylist') && (
          <div className="soridraw-library-mobile-playlist-region mt-3" data-selection-keep="true">
            {/* Playlist Tabs Layout */}
            
            {libraryViewMode === 'playlist' && (
            <div className="space-y-3">
              <div className="soridraw-library-folder-header flex min-h-7 items-center gap-2 px-2">
                <h3 className="soridraw-library-folder-heading text-sm font-bold text-[#D8CCFF] uppercase tracking-wider">나의 플레이리스트</h3>
                <button
                  type="button"
                  onClick={() => handleAddPlaylist('normal')}
                  aria-label="나의 플레이리스트 폴더 추가"
                  className="soridraw-library-folder-add inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-secondary)] p-0 text-white/55 shadow-btn transition-all hover:bg-white/5 hover:text-white"
                >
                  <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              </div>
              <div className="soridraw-folder-scroll-shell flex min-w-0 items-center gap-1">
              <button
                type="button"
                className="soridraw-folder-scroll-arrow shrink-0"
                aria-label="나의 플레이리스트 폴더 왼쪽으로 이동"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  playlistBarRefs.current.normal?.scrollBy({ left: - 220, behavior: 'smooth' });
                }}
              ><span aria-hidden="true">◀</span></button>
              <div
                ref={(element) => { playlistBarRefs.current.normal = element; }}
                {...folderMouseScroll}
                className="soridraw-folder-drag-scrollbar min-w-0 flex-1 flex items-center gap-2 overflow-x-auto hide-scrollbar px-2 pb-2"
              >
                {visibleNormalPlaylists.map((playlist) => {
                  const dragKey = getPlaylistDragKey('normal', playlist.id!);
                  const isDefaultPlaylist = playlist.id === visibleNormalPlaylists[0]?.id;
                  const isDraggingPlaylist = playlistDragging?.section === 'normal' && playlistDragging.playlistId === playlist.id;
                  return (
                    <button 
                      key={playlist.id}
                      ref={(element) => { playlistButtonRefs.current[dragKey] = element; }}
                      onPointerDown={(event) => handlePlaylistPointerDown(event, 'normal', playlist)}
                      onPointerMove={handlePlaylistPointerMove}
                      onPointerUp={finishPlaylistDrag}
                      onPointerCancel={(event) => { void finishPlaylistDrag(event, true); }}
                      onClick={() => {
                        if (playlistSuppressClickRef.current === dragKey) return;
                        setSelectedNormalPlaylistId(playlist.id!);
                        setActivePlaylistSection('normal');
                        setMobileLibraryEditKey(isDefaultPlaylist ? null : dragKey);
                      }}
                      aria-pressed={activePlaylistSection === 'normal' && selectedNormalPlaylistId === playlist.id}
                      data-active={activePlaylistSection === 'normal' && selectedNormalPlaylistId === playlist.id ? 'true' : 'false'}
                      data-mobile-edit-armed={mobileLibraryEditKey === dragKey && selectedNormalPlaylistId === playlist.id ? 'true' : 'false'}
                      className={`soridraw-library-folder-button shrink-0 px-4 py-2 rounded-xl text-sm font-bold transition-all border select-none ${
                        !isDefaultPlaylist && !(playlist as any).isFallback ? 'cursor-grab active:cursor-grabbing touch-pan-x' : 'touch-pan-x'
                      } ${
                        isDraggingPlaylist ? 'soridraw-folder-drag-active touch-none z-10' : ''
                      } ${
                        activePlaylistSection === 'normal' && selectedNormalPlaylistId === playlist.id 
                          ? 'bg-[#A98BFF]/78 text-white border-[#A98BFF]/55 shadow-lg' 
                          : 'bg-[var(--bg-secondary)] border-white/10 text-white/70 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      {playlist.title}
                      {!isDefaultPlaylist && !(playlist as any).isFallback && (
                        <span
                          className="soridraw-folder-hover-edit"
                          title="폴더 편집"
                          onPointerDown={(event) => event.stopPropagation()}
                          onPointerUp={(event) => event.stopPropagation()}
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            handleRenamePlaylist(playlist);
                          }}
                        >
                          <Edit2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      )}
                    </button>
                  );
                })}
                {renderActivePlaylistManageButtons('normal')}
              </div>
              <button
                type="button"
                className="soridraw-folder-scroll-arrow shrink-0"
                aria-label="나의 플레이리스트 폴더 오른쪽으로 이동"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  playlistBarRefs.current.normal?.scrollBy({ left: 220, behavior: 'smooth' });
                }}
              ><span aria-hidden="true">▶</span></button>
              </div>
            </div>
            )}

            {libraryViewMode === 'sharedPlaylist' && (
            <div className="space-y-3">
              <div className="soridraw-library-folder-header flex min-h-7 items-center gap-2 px-2">
                <h3 className="soridraw-library-folder-heading text-sm font-bold text-[#D8CCFF] uppercase tracking-wider">공유 받은 곡</h3>
                <button
                  type="button"
                  onClick={() => handleAddPlaylist('shared')}
                  aria-label="공유 받은 곡 폴더 추가"
                  className="soridraw-library-folder-add inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-secondary)] p-0 text-white/55 shadow-btn transition-all hover:bg-white/5 hover:text-white"
                >
                  <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              </div>
              <div className="soridraw-folder-scroll-shell flex min-w-0 items-center gap-1">
              <button
                type="button"
                className="soridraw-folder-scroll-arrow shrink-0"
                aria-label="공유 플레이리스트 폴더 왼쪽으로 이동"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  playlistBarRefs.current.shared?.scrollBy({ left: - 220, behavior: 'smooth' });
                }}
              ><span aria-hidden="true">◀</span></button>
              <div
                ref={(element) => { playlistBarRefs.current.shared = element; }}
                {...folderMouseScroll}
                data-soridraw-folder-section="shared"
                className="soridraw-folder-drag-scrollbar min-w-0 flex-1 flex items-center gap-2 overflow-x-auto hide-scrollbar px-2 pb-2"
              >
                {visibleSharedPlaylists.map((playlist) => {
                  const dragKey = getPlaylistDragKey('shared', playlist.id!);
                  const isDefaultPlaylist = playlist.id === visibleSharedPlaylists[0]?.id;
                  const isDraggingPlaylist = playlistDragging?.section === 'shared' && playlistDragging.playlistId === playlist.id;
                  return (
                    <button 
                      key={playlist.id}
                      ref={(element) => { playlistButtonRefs.current[dragKey] = element; }}
                      onPointerDown={(event) => handlePlaylistPointerDown(event, 'shared', playlist)}
                      onPointerMove={handlePlaylistPointerMove}
                      onPointerUp={finishPlaylistDrag}
                      onPointerCancel={(event) => { void finishPlaylistDrag(event, true); }}
                      onClick={() => {
                        if (playlistSuppressClickRef.current === dragKey) return;
                        setSelectedSharedPlaylistId(playlist.id!);
                        setActivePlaylistSection('shared');
                        setMobileLibraryEditKey(isDefaultPlaylist ? null : dragKey);
                      }}
                      aria-pressed={activePlaylistSection === 'shared' && selectedSharedPlaylistId === playlist.id}
                      data-active={activePlaylistSection === 'shared' && selectedSharedPlaylistId === playlist.id ? 'true' : 'false'}
                      data-mobile-edit-armed={mobileLibraryEditKey === dragKey && selectedSharedPlaylistId === playlist.id ? 'true' : 'false'}
                      className={`soridraw-library-folder-button shrink-0 px-4 py-2 rounded-xl text-sm font-bold transition-all border flex items-center gap-1.5 touch-pan-x select-none ${
                        !isDefaultPlaylist && !(playlist as any).isFallback ? 'cursor-grab active:cursor-grabbing touch-pan-x' : 'touch-pan-x'
                      } ${
                        isDraggingPlaylist ? 'soridraw-folder-drag-active touch-none z-10' : ''
                      } ${
                        activePlaylistSection === 'shared' && selectedSharedPlaylistId === playlist.id 
                          ? 'bg-[#A98BFF]/78 text-white border-[#A98BFF]/55 shadow-lg' 
                          : 'bg-[var(--bg-secondary)] border-white/10 text-white/70 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      {playlist.title}
                      {!isDefaultPlaylist && !(playlist as any).isFallback && (
                        <span
                          className="soridraw-folder-hover-edit"
                          title="폴더 편집"
                          onPointerDown={(event) => event.stopPropagation()}
                          onPointerUp={(event) => event.stopPropagation()}
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            handleRenamePlaylist(playlist);
                          }}
                        >
                          <Edit2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      )}
                    </button>
                  );
                })}
                {renderActivePlaylistManageButtons('shared')}
              </div>
              <button
                type="button"
                className="soridraw-folder-scroll-arrow shrink-0"
                aria-label="공유 플레이리스트 폴더 오른쪽으로 이동"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  playlistBarRefs.current.shared?.scrollBy({ left: 220, behavior: 'smooth' });
                }}
              ><span aria-hidden="true">▶</span></button>
              </div>
            </div>
            )}

            {/* Playlist Items */}
            {loadingPlaylistItems ? (
              <MusicListLoadingState />
            ) : playlistItems.length > 0 ? (
              <div className="soridraw-library-list-start-divider soridraw-library-folder-list-start-divider flex flex-col gap-2 mt-[13px] md:mt-[21px]" data-selection-keep="true">
                {(() => {
                  // Keep display + bulk selection on the exact same sorted source.
                  const items = getVisiblePlaylistItemsForSelection();

                  const displayedItems = items.slice(0, playlistVisibleCount);
                  const hasMorePlaylistItems = playlistVisibleCount < items.length;

                  return (
                    <>
                      {displayedItems.map((item, index) => {
                  const isActive = isCurrentPlaylistItem(item);
                  const isShared = item.sourceType === 'shared_track';
                  const sourceTrackForPlaylist = !isShared
                    ? getPlaylistItemSourceTrack(item)
                    : null;
                  const playlistFavoriteActive = Boolean(!isShared && (((sourceTrackForPlaylist as any)?.favorite) ?? ((item as any).favorite)));
                  const cachedSharedStatus = sharedStatusCache[item.sourceId];
                  const isUnavailable = isShared && isFreshSharedPrivateStatus(cachedSharedStatus);
                  const blockedPlaylistActionClass = "w-full text-left px-4 py-2 flex items-center justify-between group text-white/25 cursor-not-allowed";
                  const normalPlaylistActionClass = "w-full text-left px-4 py-2 hover:bg-white/5 flex items-center justify-between group text-white/80 hover:text-white";
                  
                  const globalId = getTrackGlobalId(item);
                  const likeData = likesCache[globalId] || { likeCount: 0, likedByMe: false };
                  const selection = buildPlaylistSelection(item);
                  const isSelected = isTrackSelected(selection.key);
                  
                  return (
                    <div 
                      key={item.id} 
                      onMouseDown={(event) => {
                        setIsLibraryMousePressTracking(true);
                        handleLibraryDragSelectStart(event, selection);
                        handleLibraryCardLongPressStart(event, selection);
                      }}
                      onMouseMove={(multiSelectMode || isLibraryMousePressTracking) ? ((event: React.MouseEvent<HTMLDivElement>) => {
                        handleLibraryDragSelectMove(event, selection);
                        handleLibraryCardLongPressMove(event);
                      }) : undefined}
                      onMouseUp={() => {
                        handleLibraryDragSelectEnd();
                        handleLibraryCardLongPressEnd();
                        setIsLibraryMousePressTracking(false);
                      }}
                      onMouseEnter={multiSelectMode ? ((event: React.MouseEvent<HTMLDivElement>) => handleLibraryDragSelectEnter(event, selection)) : undefined}
                      onMouseLeave={isLibraryMousePressTracking ? handleLibraryCardLongPressEnd : undefined}
                      onTouchStart={(event) => handleLibraryCardLongPressStart(event, selection)}
                      onTouchMove={handleLibraryCardLongPressMove}
                      onTouchEnd={handleLibraryCardLongPressEnd}
                      onTouchCancel={handleLibraryCardLongPressEnd}
                      onContextMenu={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        if (suppressLibraryTouchContextMenu(event, selection)) return;
                        handleLibraryCardLongPressEnd();
                        setActiveMenuState(null);
                        setActiveColorMenu(null);

                        if (multiSelectMode) {
                          setActivePlaylistItemMenu(null);
                          setPlaylistItemContextMenuPosition(null);
                          setBulkMenuState({ ...computePointerBulkMenuPosition(event.clientX, event.clientY, 300, 224), anchorEl: null });
                          return;
                        }

                        const position = computeInlinePointerMenuPosition(event.currentTarget, event.clientX, event.clientY, 340, 160);
                        if (!position || !item.id) return;
                        setBulkMenuState(null);
                        setPlaylistItemContextMenuPosition({ id: item.id, ...position });
                        setActivePlaylistItemMenu(item.id);
                      }}
                      onClick={(event) => {
                        if (consumeLibrarySuppressedClick(event, selection.key)) return;
                        if (consumeLibraryDragSelectClick(event)) return;
                        if (shouldIgnoreLibraryCardClickFromPointerTravel(event)) return;
                        if (multiSelectMode) {
                          event.preventDefault();
                          event.stopPropagation();
                          toggleSelectedTrack(selection);
                          clearLibrarySelectionClickGuards();
                          resetLibraryDragSelectState();
                        }
                      }}
                      data-selection-keep="true"
                      className={`soridraw-library-playlist-row soridraw-list-perf-item soridraw-perf-layout-region-item group relative flex items-center p-2 rounded-2xl transition-colors border border-transparent hover:bg-white/5 hover:border-white/10 ${index < items.length - 1 ? 'after:absolute after:left-[5.25rem] md:after:left-[5.75rem] after:right-7 after:bottom-[-0.25rem] after:h-px after:bg-white/[0.035] after:content-[""]' : ''} ${(activeColorMenu === item.id || activePlaylistItemMenu === item.id) ? 'soridraw-list-perf-item--active z-[250]' : 'z-0'} ${multiSelectMode ? 'cursor-pointer' : ''}`}
                    >
                      {/* Left: Play/Pause */}
                      <AnimatedTrackPlayButton
                        imageUrl={item.imageUrl}
                        isActive={isActive}
                        isPlaying={isPlaying}
                        unavailable={isUnavailable}
                        disabled={isUnavailable}
                        durationLabel={formatPlaylistDuration(item.duration) !== '--:--' ? formatPlaylistDuration(item.duration) : undefined}
                        onClick={async (e) => {
                          e.stopPropagation();
                          if (multiSelectMode) {
                            toggleSelectedTrack(selection);
                            return;
                          }
                          if (isUnavailable) return;
                          
                          if (item.sourceType === 'shared_track') {
                            const isPublic = await ensureSharedItemIsPublic(item.sourceId, false);
                            if (!isPublic) {
                              showToast("원곡자가 비공개로 전환하여 재생할 수 없습니다.");
                              return;
                            }
                          }
                          
                          if (isActive) {
                            togglePlayPause();
                          } else {
                            const newQueue = playlistItems
                              .filter(p => {
                                if (p.sourceType !== 'shared_track') return true;
                                const cached = p.sourceId ? sharedStatusCache[p.sourceId] : null;
                                return !isFreshSharedPrivateStatus(cached);
                              })
                              .map(p => ({
                                url: p.audioUrl!,
                                title: p.title,
                                imageUrl: p.imageUrl,
                                parent: {
                                  ...p,
                                  creatorDisplayId: getPlaylistItemCreatorName(p),
                                  ownerNickname: getPlaylistItemCreatorName(p) || p.ownerNickname,
                                  creatorNickname: getPlaylistItemCreatorName(p) || p.creatorNickname,
                                  __playlistContext: true,
                                  __activePlaylistId: activePlaylistId,
                                  __libraryViewMode: libraryViewMode,
                                  favorite: p.sourceType === 'shared_track' ? false : Boolean((getPlaylistItemSourceTrack(p) as any)?.favorite ?? (p as any).favorite)
                                },
                                index: 0,
                                trackId: p.id,
                                creatorDisplayId: getPlaylistItemCreatorName(p),
                                lyrics: p.lyrics || p.lyricsText || p.koreanLyrics || p.englishLyrics || null
                              })).filter(q => q.url);

                            if (item.audioUrl) {
                              markPlaylistItemPlayed(item);
                              playTrack({
                                url: item.audioUrl,
                                title: formatSunoDisplayTitle(item.title),
                                imageUrl: item.imageUrl,
                                parent: {
                                  ...item,
                                  creatorDisplayId: getPlaylistItemCreatorName(item),
                                  ownerNickname: getPlaylistItemCreatorName(item) || item.ownerNickname,
                                  creatorNickname: getPlaylistItemCreatorName(item) || item.creatorNickname,
                                  __playlistContext: true,
                                  __activePlaylistId: activePlaylistId,
                                  __libraryViewMode: libraryViewMode,
                                  favorite: playlistFavoriteActive,
                                  sourceId: isShared ? item.sourceId : (sourceTrackForPlaylist as any)?.id || item.sourceId
                                },
                                index: 0,
                                trackId: item.id,
                                creatorDisplayId: getPlaylistItemCreatorName(item),
                                lyrics: item.lyrics || item.lyricsText || item.koreanLyrics || item.englishLyrics || null
                              }, newQueue);
                            } else {
                              showToast('이 곡은 재생할 수 없습니다.');
                            }
                          }
                        }}
                      />
                      {multiSelectMode && (
                        <button
                          type="button"
                          data-no-card-long-press="true"
                          data-selection-checkbox="true"
                          onClick={(e) => {
                            if (consumeLibraryDragSelectClick(e)) return;
                            e.preventDefault();
                            e.stopPropagation();
                            toggleSelectedTrack(selection);
                            clearLibrarySelectionClickGuards();
                            resetLibraryDragSelectState();
                          }}
                          className={`ml-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-all ${isSelected ? 'border-[#A98BFF]/75 bg-[#A98BFF]/20 text-[#D3C4FF] shadow-[0_0_0_1px_rgba(169,139,255,0.18)]' : 'border-white/35 bg-white/[0.08] text-white/65 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.10)] hover:border-white/55 hover:bg-white/[0.12] hover:text-white/85'}`}
                        >
                          {isSelected ? <CheckSquare className="h-5 w-5" /> : <Square className="h-5 w-5" />}
                        </button>
                      )}

                      {/* Main Info */}
                      <div className={`flex flex-col ml-3 flex-1 min-w-0 ${isUnavailable ? 'opacity-50 grayscale' : ''}`}>
                        <div className="flex items-center gap-2 relative">
                          {/* Color Point */}
                          <button
                            type="button" data-no-card-long-press="true" aria-label="재생목록 곡 색상"
                            aria-expanded={activeColorMenu === item.id}
                            onClick={(event) => { if (item.id) openLibraryColorPortal(event, { id: item.id, kind: 'playlist', item }); }}
                            data-library-color-dot="playlist"
                            className="w-3 h-3 rounded-full shrink-0 flex items-center justify-center hover:scale-110 transition-transform"
                          >
                            <span data-library-color-swatch="playlist" className="block w-full h-full rounded-full"
                              style={{ backgroundColor: getColorHex(getPlaylistItemColor(item)) }} />
                          </button>
                          
                          <h3 className={`soridraw-library-item-title-wrap text-sm font-bold min-w-0 flex-1 max-w-full overflow-hidden ${isActive ? 'text-[#A98BFF]' : 'text-white'}`}>
                            {(() => {
                              const itemTitleParts = splitSunoDisplayTitleParts(item.title);
                              return (
                                <span className="soridraw-library-item-title suno-mobile-title-strip">
                                  {itemTitleParts.genre && (
                                    <span className="soridraw-library-item-genre">{itemTitleParts.genre}</span>
                                  )}
                                  <span className="soridraw-library-item-name">{itemTitleParts.title}</span>
                                </span>
                              );
                            })()}
                          </h3>
                        </div>
                        
                        <div className="flex flex-col gap-0.5 mt-0.5">
                          <div className="flex items-center gap-2 text-xs text-white/50">
                            <span className="truncate">
                              {getPlaylistItemCreatorName(item)}
                            </span>
                          </div>
                          {isUnavailable && (
                            <span className="text-[10px] text-red-400 font-bold bg-red-400/10 px-1.5 py-0.5 rounded w-fit pb-0">
                              원곡자가 비공개로 전환했습니다.
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Right: Actions */}
                      <div className="flex items-center pr-2 ml-2">
                        {isPlaylistItemUnplayed(item) && (
                          <span
                            className="w-2 h-2 rounded-full bg-[#A98BFF] shadow-[0_0_10px_rgba(255,128,0,0.65)] shrink-0 mr-3"
                          />
                        )}
                        {playlistSortMode === 'custom' && (
                          <div className="flex flex-col items-center mr-3 gap-1">
                            <button 
                              onClick={() => { if (index > 0) handleCustomSort(item, items[index - 1]); }}
                              disabled={index === 0}
                              className={`p-1 rounded-sm ${index === 0 ? 'text-white/20' : 'text-white/50 hover:text-white hover:bg-white/10'}`}
                            >
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" /></svg>
                            </button>
                            <button 
                              onClick={() => { if (index < items.length - 1) handleCustomSort(item, items[index + 1]); }}
                              disabled={index === items.length - 1}
                              className={`p-1 rounded-sm ${index === items.length - 1 ? 'text-white/20' : 'text-white/50 hover:text-white hover:bg-white/10'}`}
                            >
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                            </button>
                          </div>
                        )}
                        
                        <button 
                          onClick={() => { if (!isUnavailable) handleToggleLike(item); }}
                          disabled={isUnavailable}
                          className={`flex items-center gap-1 text-xs font-medium mr-3 p-1.5 rounded-lg transition-colors ${
                            isUnavailable ? 'text-white/20 cursor-not-allowed' : likeData.likedByMe ? 'text-red-500 hover:bg-red-500/10' : 'text-white/40 hover:text-white hover:bg-white/5'
                          }`}
                        >
                          {likeData.likedByMe ? (
                            <Heart className="w-4 h-4 fill-current" />
                          ) : (
                            <Heart className="w-4 h-4" />
                          )}
                          <span>{likeData.likeCount}</span>
                        </button>
                        
                        <div className="relative">
                          <button 
                            data-floating-menu="true"
                            data-playlist-more-menu-button="true"
                            disabled={multiSelectMode}
                            aria-expanded={!multiSelectMode && activePlaylistItemMenu === item.id}
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              setPlaylistItemContextMenuPosition(null);
                              if (multiSelectMode) return;
                              setActivePlaylistItemMenu(activePlaylistItemMenu === item.id ? null : item.id!);
                              setActiveColorMenu(null);
                            }}
                            className={`p-2 -mr-2 transition-colors ${multiSelectMode ? 'cursor-not-allowed text-white/15' : 'rounded-full text-white/40 hover:text-white'}`}
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                          <AnimatePresence>
                          {!multiSelectMode && activePlaylistItemMenu === item.id && (
                            <motion.div
                              initial={{ opacity: 0, y: 4 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: 4 }}
                              transition={{ duration: 0.15, ease: "easeOut" }}
                              data-floating-menu="true"
                              data-more-menu-panel="true" data-soridraw-library-more-menu="true"
                              className={`soridraw-library-more-menu-panel absolute w-40 max-h-[calc(100vh-24px)] bg-[#2a2a2a] rounded-xl shadow-xl overflow-y-auto z-20 border border-black/15 text-sm py-1 ${playlistItemContextMenuPosition?.id === item.id ? '' : 'right-0 top-8'}`}
                              style={playlistItemContextMenuPosition?.id === item.id ? {
                                top: playlistItemContextMenuPosition.top,
                                left: playlistItemContextMenuPosition.left,
                              } : undefined}
                              onContextMenu={(event) => event.preventDefault()}
                            >
                              <button 
                                disabled={isUnavailable}
                                onClick={(e) => { 
                                  e.stopPropagation(); 
                                  if (isUnavailable) return;
                                  handleShowPlaylistItemDetails(item); 
                                  setActivePlaylistItemMenu(null); 
                                }}
                                className={isUnavailable ? blockedPlaylistActionClass : normalPlaylistActionClass}
                              >
                                <span className="flex items-center gap-2"><Info className="w-4 h-4 opacity-70" />디테일</span>
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  enterMultiSelectWith(selection);
                                  setActivePlaylistItemMenu(null);
                                }}
                                className="w-full text-left px-4 py-2 hover:bg-[#A98BFF]/10 flex items-center justify-between group text-white/80 hover:text-[#A98BFF]"
                              >
                                <span className="flex items-center gap-2"><CheckSquare className="w-4 h-4 opacity-70" />선택</span>
                              </button>
                              <button 
                                disabled={isUnavailable}
                                onClick={async (e) => { 
                                  e.stopPropagation(); 
                                  if (isUnavailable) return;
                                  if (!item.audioUrl) { showToast("다운로드할 오디오 URL이 없습니다."); return; }
                                  if (item.sourceType === 'shared_track' && !user) { showToast("로그인이 필요합니다."); return; }
                                  if (item.sourceType === 'shared_track') {
                                    const isPublic = await ensureSharedItemIsPublic(item.sourceId, false);
                                    if (!isPublic) { showToast("원곡자가 비공개로 전환하여 다운로드할 수 없습니다."); return; }
                                  }
                                  handleDownload(item.audioUrl, formatSunoDisplayTitle(item.title)); 
                                  setActivePlaylistItemMenu(null); 
                                }}
                                className={isUnavailable ? blockedPlaylistActionClass : normalPlaylistActionClass}
                              >
                                <span className="flex items-center gap-2"><Download className="w-4 h-4 opacity-70" />다운로드</span>
                              </button>
                              <button 
                                disabled={isUnavailable}
                                onClick={(e) => { 
                                  e.stopPropagation(); 
                                  if (isUnavailable) return;
                                  // Older owned playlist rows may omit the recipe while the
                                  // original Suno track still has it. Reuse the exact-click lookup.
                                  const canRecoverOwnedOriginal = !isSharedView
                                    && item.sourceType === 'suno_track'
                                    && Boolean(String(item.sourceId || '').trim())
                                    && Boolean(user?.uid && auth.currentUser?.uid === user.uid);
                                  if ((!item.appliedKeywords || Object.keys(item.appliedKeywords).length === 0)
                                    && !canRecoverOwnedOriginal) {
                                    showToast("적용할 곡 설정 정보가 없습니다."); return;
                                  }
                                  handleApplyNext(item, item); 
                                  setActivePlaylistItemMenu(null); 
                                }}
                                className={isUnavailable ? blockedPlaylistActionClass : "w-full text-left px-4 py-2 flex items-center justify-between group text-[#8A4EAD] hover:text-[#A567CF] hover:bg-transparent"}
                              >
                                <span className="flex items-center gap-2"><RefreshCw className="w-4 h-4 opacity-90" />다음곡에 적용</span>
                              </button>
                              <button 
                                disabled={isUnavailable}
                                onClick={(e) => { 
                                  e.stopPropagation(); 
                                  if (isUnavailable) return;
                                  const fakeItem = { ...item, id: item.sourceId, trackId: item.sourceId, duration: item.duration, audio_url: item.audioUrl, image_url: item.imageUrl, ownerNickname: item.ownerNickname, creatorNickname: item.creatorNickname, creatorDisplayId: getPlaylistItemCreatorName(item), ownerEmail: item.ownerEmail, creatorEmail: item.creatorEmail, isPlaylistItem: true };
                                  setSharePopupInfo({ group: fakeItem, item: fakeItem, idx: undefined });
                                  setActivePlaylistItemMenu(null); 
                                }}
                                className={isUnavailable ? blockedPlaylistActionClass : normalPlaylistActionClass}
                              >
                                <span className="flex items-center gap-2"><Share2 className="w-4 h-4 opacity-70" />공유</span>
                              </button>
                              {!isShared && activePlaylistSection !== 'shared' && (
                                <button 
                                  onClick={(e) => { e.stopPropagation(); handleTogglePlaylistItemFavorite(item); setActivePlaylistItemMenu(null); }}
                                  className="w-full text-left px-4 py-2 hover:bg-white/5 flex items-center justify-between group text-white/80 hover:text-white"
                                >
                                  <span className="flex items-center gap-2"><Star className={`w-4 h-4 opacity-70 ${playlistFavoriteActive ? 'fill-yellow-400 text-yellow-400' : ''}`} />{playlistFavoriteActive ? '즐겨찾기 해제' : '즐겨찾기'}</span>
                                </button>
                              )}
                              <button 
                                disabled={isUnavailable}
                                onClick={(e) => { e.stopPropagation(); if (isUnavailable) return; handleMoveToOtherPlaylist(item); setActivePlaylistItemMenu(null); }}
                                className={isUnavailable ? blockedPlaylistActionClass : normalPlaylistActionClass}
                              >
                                <span className="flex items-center gap-2"><FolderOutput className="w-4 h-4 opacity-70" />폴더 이동</span>
                              </button>
                              <button 
                                onClick={(e) => { e.stopPropagation(); handleRemoveFromPlaylist(item); setActivePlaylistItemMenu(null); }}
                                className="w-full text-left px-4 py-2 hover:bg-red-400/10 text-red-400 font-bold transition-colors"
                              >
                                <span className="flex items-center gap-2"><Trash2 className="w-4 h-4 opacity-70" />리스트 삭제</span>
                              </button>
                            </motion.div>
                          )}
                          </AnimatePresence>
                        </div>
                      </div>
                    </div>
                  );
                })}
                      {hasMorePlaylistItems && (
                        <div className="flex justify-center pt-2 pb-4" data-selection-keep="true">
                          <button
                            type="button"
                            data-selection-keep="true"
                            onPointerDown={(event) => { if (multiSelectMode) event.stopPropagation(); }}
                            onClick={(event) => {
                              event.stopPropagation();
                              setPlaylistVisibleCount((prev) => Math.min(prev + WORKSPACE_PAGE_SIZE, items.length));
                            }}
                            className="soridraw-library-load-more-button px-8 py-4 rounded-2xl bg-[var(--card-bg)] hover:bg-[var(--hover-bg)] text-[var(--text-primary)] font-bold transition-all border border-[var(--border-color)] flex items-center gap-2 group shadow-[var(--shadow-md)]"
                          >
                            <span className="text-[#A98BFF] text-xl leading-none group-hover:rotate-90 transition-transform">+</span>
                            {`더보기 (${Math.max(0, items.length - playlistVisibleCount)}곡 남음)`}
                          </button>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            ) : (
              <div className="soridraw-library-list-start-divider soridraw-library-folder-list-start-divider flex flex-col items-center justify-center py-12 text-center mt-[13px] md:mt-[21px]">
                <Music className="w-12 h-12 text-[#A98BFF]/40 mb-4" />
                <h2 className="text-xl font-bold mb-2">
                  {activePlaylistSection === 'normal' ? '아직 저장된 곡이 없습니다.' : '아직 저장된 공유곡이 없습니다.'}
                </h2>
                <p className="text-[var(--text-secondary)] mb-6 max-w-sm">
                  {activePlaylistSection === 'normal' 
                    ? '뮤직 스페이스에서 플레이리스트 저장을 눌러 곡을 추가하세요.' 
                    : '공유받은 곡에서 플레이리스트 저장을 누르면 여기에 추가됩니다.'}
                </p>
                <button
                  onClick={() => setLibraryViewMode('workspace')}
                  className="px-6 py-3 bg-white/10 hover:bg-white/20 text-white rounded-xl font-bold transition-all"
                >
                  뮤직 스페이스로 이동
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <AnimatePresence>
        {shareToastInfo && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 50, scale: 0.9 }}
            className={`fixed left-1/2 -translate-x-1/2 z-[1000] flex w-max max-w-[calc(100vw-32px)] items-center justify-center gap-3 rounded-full bg-white px-5 py-3 text-center text-black shadow-2xl pointer-events-none md:max-w-[680px] ${multiSelectMode && selectedTrackCount > 0 ? 'bottom-[10.25rem] md:bottom-[11rem]' : 'bottom-[7.75rem] md:bottom-[8.25rem]'}`}
          >
            <Share2 className="w-4 h-4 text-[#A98BFF] shrink-0" />
            <span className="min-w-0 text-sm font-bold tracking-tight whitespace-pre-line break-keep">{shareToastInfo}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {(sharePopupInfo || (bulkShareModalOpen && multiSelectMode)) && createPortal(
        <div data-selection-keep="true" data-floating-menu="true"
          className="fixed inset-0 z-[240] flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="library-share-title" aria-busy={libraryShareBusy}
            className="relative w-full max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl bg-[#1a1a1a] p-6 text-white shadow-[0_24px_70px_rgba(0,0,0,0.78),0_0_30px_rgba(0,0,0,0.36)]"
          >
            <button type="button" aria-label="공유창 닫기" onClick={closeModal} disabled={libraryShareBusy}
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-white/55 transition-all hover:text-white disabled:opacity-50">
              <X className="h-4 w-4" />
            </button>
            <div className="mb-6 text-center">
              <h2 id="library-share-title" className="mb-1 text-xl font-black tracking-tight">공유 링크</h2>
              <p className="text-xs font-medium text-white/40">
                {sharePopupInfo ? '링크 복사 또는 링크 공유를 선택해주세요.' : '선택한 곡의 링크 복사 또는 링크 공유를 선택해주세요.'}
              </p>
              {sharePopupInfo && canManageSharePrivacy(sharePopupInfo) && !sharePopupInfo.group?.isPublic && (
                <p className="mt-2 text-xs text-white/65">링크를 만들면 곡이 공개됩니다.</p>
              )}
            </div>
            <div className="space-y-3">
              {(['copy', 'share'] as const).map(method => (
                <button key={method} type="button" disabled={libraryShareBusy}
                  onClick={() => {
                    if (sharePopupInfo) void handlePublicShare(method);
                    else void handleBulkLinkAction(method);
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#444447] py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#555559] disabled:opacity-50">
                  {method === 'copy' ? <Copy className="h-5 w-5" /> : <Share2 className="h-5 w-5" />}
                  {method === 'copy' ? '링크 복사' : '링크 공유'}
                </button>
              ))}
              {(sharePopupInfo ? canManageSharePrivacy(sharePopupInfo)
                : !isSharedView && libraryViewMode !== 'sharedPlaylist' && canBulkManageSharePrivacy()) && (
                <details className="rounded-xl bg-white/[0.04] p-3 text-xs">
                  <summary className="cursor-pointer font-bold text-white/70">공개 범위 설정</summary>
                  <div className="mt-2 flex gap-2">
                    <button type="button" disabled={libraryShareBusy}
                      aria-pressed={sharePopupInfo ? !!sharePopupInfo.group?.isPublic : undefined}
                      className="flex-1 rounded-lg bg-white/[0.07] py-2 font-bold hover:bg-white/10 disabled:opacity-50"
                      onClick={() => { void runLibraryShareAction(sharePopupInfo ? handlePublicStatus : handleBulkAllPublic); }}>
                      {sharePopupInfo ? '공개' : '모두 공개'}
                    </button>
                    <button type="button" disabled={libraryShareBusy}
                      aria-pressed={sharePopupInfo ? !sharePopupInfo.group?.isPublic : undefined}
                      className="flex-1 rounded-lg bg-white/[0.07] py-2 font-bold hover:bg-white/10 disabled:opacity-50"
                      onClick={() => { void runLibraryShareAction(sharePopupInfo ? handlePrivateShare : handleBulkPrivateShare); }}>
                      {sharePopupInfo ? '비공개' : '모두 비공개'}
                    </button>
                  </div>
                </details>
              )}
              <button type="button" onClick={closeModal} disabled={libraryShareBusy}
                className="w-full rounded-xl bg-white/[0.07] py-3 text-xs font-bold text-white/75 transition-colors hover:bg-white/[0.13] hover:text-white disabled:opacity-50">
                닫기
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {createPortal(
        <AnimatePresence>
          {multiSelectMode && selectedTrackCount > 0 && !isModalOpen && !playlistConfirmAction && (
            <motion.div
              data-selection-keep="true"
              data-floating-menu="true"
              data-selection-action-bar="true"
              data-library-selection-action-bar="true"
              data-library-selection-trash={isLibraryTrashMode ? 'true' : undefined}
              data-library-split-selection={studioWorkspaceHeroHost ? 'true' : undefined}
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.96 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="fixed bottom-5 left-1/2 z-[170] flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-1.5 overflow-x-auto rounded-[34px] border border-white/10 bg-[#242424] px-3 py-2.5 shadow-[0_18px_60px_rgba(0,0,0,0.45)] favorite-keyword-strip md:bottom-7 md:gap-3 md:px-5 md:py-3"
              onClick={(event) => event.stopPropagation()}
              onPointerDown={(event) => event.stopPropagation()}
            >
              {isLibraryTrashMode ? (
                <>
                  <button
                    type="button"
                    onClick={selectAllVisibleTracks}
                    className="flex min-w-[70px] flex-col items-center justify-center gap-1 rounded-2xl px-2.5 py-1.5 text-white transition-all hover:bg-white/8 md:min-w-[82px] md:px-3"
                  >
                    <CheckSquare className="h-6 w-6 md:h-7 md:w-7" />
                    <span className="text-[12px] font-black md:text-sm">전체선택</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleBulkRestoreSelectedFromTrash}
                    className="flex min-w-[62px] flex-col items-center justify-center gap-1 rounded-2xl px-2.5 py-1.5 text-white transition-all hover:bg-white/8 md:min-w-[72px] md:px-3"
                  >
                    <RefreshCw className="h-6 w-6 md:h-7 md:w-7" />
                    <span className="text-[12px] font-black md:text-sm">복구</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleBulkPermanentDeleteSelectedFromTrash}
                    className="flex min-w-[70px] flex-col items-center justify-center gap-1 rounded-2xl px-2.5 py-1.5 text-white transition-all hover:bg-red-500/10 md:min-w-[82px] md:px-3"
                  >
                    <Trash2 className="h-6 w-6 md:h-7 md:w-7" />
                    <span className="text-[12px] font-black md:text-sm">영구삭제</span>
                  </button>
                  <button type="button" onClick={() => clearMultiSelect()} data-selection-keep="true"
                    className="flex min-w-[62px] flex-col items-center justify-center gap-1 rounded-2xl px-2.5 py-1.5 text-white transition-all hover:bg-white/8 md:min-w-[72px] md:px-3">
                    <X className="h-6 w-6 md:h-7 md:w-7" />
                    <span className="text-[12px] font-black md:text-sm">닫기</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled title="추후 지원 예정"
                    className="cursor-not-allowed opacity-30 flex min-w-[62px] flex-col items-center justify-center gap-1 rounded-2xl px-2.5 py-1.5 text-white transition-all hover:bg-white/8 md:min-w-[72px] md:px-3"
                  >
                    <Lock className="h-6 w-6 md:h-7 md:w-7" />
                    <span className="text-[12px] font-black md:text-sm">잠금</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLibrarySelectionMove}
                    className="flex min-w-[62px] flex-col items-center justify-center gap-1 rounded-2xl px-2.5 py-1.5 text-white transition-all hover:bg-white/8 md:min-w-[72px] md:px-3"
                  >
                    <FolderOutput className="h-6 w-6 md:h-7 md:w-7" />
                    <span className="text-[12px] font-black md:text-sm">이동</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setLibrarySelectionMoreOpen(false); setBulkShareModalOpen(true); setBulkMenuState(null); }}
                    className="flex min-w-[62px] flex-col items-center justify-center gap-1 rounded-2xl px-2.5 py-1.5 text-white transition-all hover:bg-white/8 md:min-w-[72px] md:px-3"
                  >
                    <Share2 className="h-6 w-6 md:h-7 md:w-7" />
                    <span className="text-[12px] font-black md:text-sm">공유</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleBulkDeleteSelected}
                    className="flex min-w-[62px] flex-col items-center justify-center gap-1 rounded-2xl px-2.5 py-1.5 text-white transition-all hover:bg-red-500/10 md:min-w-[72px] md:px-3"
                  >
                    <Trash2 className="h-6 w-6 md:h-7 md:w-7" />
                    <span className="text-[12px] font-black md:text-sm">삭제</span>
                  </button>
                  <button type="button" onClick={() => clearMultiSelect()} data-selection-keep="true"
                    className="flex min-w-[62px] flex-col items-center justify-center gap-1 rounded-2xl px-2.5 py-1.5 text-white transition-all hover:bg-white/8 md:min-w-[72px] md:px-3">
                    <X className="h-6 w-6 md:h-7 md:w-7" />
                    <span className="text-[12px] font-black md:text-sm">닫기</span>
                  </button>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}

      <AnimatePresence>
        {bulkMenuState && multiSelectMode && (
          <>
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              data-selection-keep="true" data-floating-menu="true" data-more-menu-panel="true" data-soridraw-library-more-menu="true" className="soridraw-library-more-menu-panel fixed z-[9999] w-56 bg-[var(--bg-secondary)] border border-[#A98BFF]/22 rounded-xl shadow-2xl py-2 overflow-hidden pointer-events-auto"
              style={{ top: bulkMenuState.top, right: bulkMenuState.right }}
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-2 text-[11px] font-bold text-[#A98BFF] border-b border-black/15">
                선택한 {selectedTrackCount}곡
              </div>

              {isLibraryTrashMode ? (
                <>
                  <button
                    onClick={selectAllVisibleTracks}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-xs text-left hover:bg-white/5 transition-all"
                  >
                    <CheckSquare className="w-4 h-4" />
                    전체선택
                  </button>

                  <button
                    onClick={clearMultiSelect}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-xs text-left hover:bg-white/5 transition-all"
                  >
                    <X className="w-4 h-4" />
                    선택해제
                  </button>

                  <button
                    onClick={handleBulkRestoreSelectedFromTrash}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-xs text-left hover:bg-white/5 transition-all"
                  >
                    <RefreshCw className="w-4 h-4" />
                    복구
                  </button>

                  <button
                    onClick={handleBulkPermanentDeleteSelectedFromTrash}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-xs text-left hover:bg-red-500/10 transition-all text-red-400"
                  >
                    <Trash2 className="w-4 h-4" />
                    영구 삭제
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={selectAllVisibleTracks}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-xs text-left hover:bg-white/5 transition-all"
                  >
                    <CheckSquare className="w-4 h-4" />
                    전체선택
                  </button>

                  <button
                    onClick={clearMultiSelect}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-xs text-left hover:bg-white/5 transition-all"
                  >
                    <X className="w-4 h-4" />
                    선택해제
                  </button>

                  <button
                    disabled={hasUnavailableSharedSelection}
                    onClick={handleBulkDownload}
                    className={hasUnavailableSharedSelection ? blockedBulkActionClass : normalBulkActionClass}
                  >
                    <Download className="w-4 h-4" />
                    다운로드
                  </button>

                  <button
                    disabled={hasUnavailableSharedSelection}
                    onClick={() => {
                      if (hasUnavailableSharedSelection) { showToast('비공개로 전환된 공유곡은 공유할 수 없습니다.'); return; }
                      setBulkMenuState(null); setBulkShareModalOpen(true);
                    }}
                    className={hasUnavailableSharedSelection ? blockedBulkActionClass : normalBulkActionClass}
                  >
                    <Share2 className="w-4 h-4" />
                    공유
                  </button>

                  {!isSharedView && libraryViewMode !== 'sharedPlaylist' && selectedTrackList.some((selection) => selection.context !== 'sharedPlaylist' && (selection.item as any)?.sourceType !== 'shared_track') && (
                    <button
                      onClick={handleBulkFavorite}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-xs text-left hover:bg-white/5 transition-all"
                    >
                      <Star className="w-4 h-4" />
                      즐겨찾기
                    </button>
                  )}

                  {(libraryViewMode !== 'sharedPlaylist' || isSharedView) && (
                    <button
                      disabled={hasUnavailableSharedSelection}
                      onClick={handleBulkPlaylistSave}
                      className={hasUnavailableSharedSelection ? blockedBulkActionClass : normalBulkActionClass}
                    >
                      <FolderOutput className="w-4 h-4" />
                      플레이리스트 저장
                    </button>
                  )}

                  {(libraryViewMode === 'playlist' || libraryViewMode === 'sharedPlaylist') && (
                    <button
                      disabled={hasUnavailableSharedSelection}
                      onClick={handleLibrarySelectionMove}
                      className={hasUnavailableSharedSelection ? blockedBulkActionClass : normalBulkActionClass}
                    >
                      <FolderOutput className="w-4 h-4" />
                      폴더 이동
                    </button>
                  )}

                  {!isSharedView && (
                    <button
                      onClick={handleBulkDeleteSelected}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-xs text-left hover:bg-red-500/10 transition-all text-red-400"
                    >
                      <Trash2 className="w-4 h-4" />
                      {libraryViewMode === 'workspace' ? '선택삭제(휴지통)' : '리스트 삭제'}
                    </button>
                  )}
                </>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {createPortal(<AnimatePresence>
        {playlistSavePicker && (
          <motion.div
            data-selection-keep="true"
            data-floating-menu="true"
            className="fixed inset-0 z-[240] flex items-center justify-center overflow-y-auto bg-black/55 px-4 py-4 backdrop-blur-sm"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              if (event.target === event.currentTarget && !playlistSaveBusyRef.current) closeModal();
            }}
          >
            <motion.div
              data-selection-keep="true"
              data-floating-menu="true"
              initial={false}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 0, scale: 1 }}
              transition={{ duration: 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="max-h-[calc(100dvh-24px)] w-full max-w-[420px] overflow-y-auto rounded-[28px] bg-[#1a1a1a] p-5 text-white shadow-[0_24px_70px_rgba(0,0,0,0.78),0_0_30px_rgba(0,0,0,0.36)]"
              role="dialog"
              aria-modal="true"
              aria-labelledby="library-playlist-save-title"
              aria-busy={playlistSaveBusy}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.24em] text-[#D8CCFF]/75">playlist folder</p>
                  <h3 id="library-playlist-save-title" className="mt-1 text-lg font-black text-white">플레이리스트 저장</h3>
                  <p className="mt-1 text-xs leading-5 text-white/45">
                    {playlistSavePicker.isShared ? '공유 받은 곡 플레이리스트를 선택하세요.' : '저장할 플레이리스트를 선택하세요.'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    aria-label="플레이리스트 저장 확인"
                    title="선택한 폴더에 저장"
                    disabled={playlistSaveTargetIds.length === 0 || playlistSaveBusy}
                    onClick={() => { void savePlaylistPickerTargets(); }}
                    className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#A98BFF] text-[#181818] transition-colors hover:bg-[#C5AEFF] disabled:cursor-not-allowed disabled:bg-[#303033] disabled:text-white/25"
                  >
                    {playlistSaveBusy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" strokeWidth={3} />}
                  </button>
                  <button
                    type="button"
                    aria-label="플레이리스트 선택 취소"
                    disabled={playlistSaveBusy}
                    onClick={closeModal}
                    className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#2c2c2e] text-white/55 transition-colors hover:bg-[#38383b] hover:text-white disabled:opacity-40"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="mt-5 grid gap-2 max-h-[50vh] overflow-y-auto pr-1">
                {playlistSavePicker.playlists.map((playlist) => {
                  const id = playlist.id;
                  if (!id) return null;
                  const checked = playlistSaveTargetIds.includes(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={checked}
                      disabled={playlistSaveBusy}
                      onClick={() => setPlaylistSaveTargetIds((previous) =>
                        previous.includes(id) ? previous.filter((targetId) => targetId !== id) : [...previous, id])}
                      className={`flex h-12 items-center justify-between rounded-2xl px-4 text-sm font-bold transition-colors disabled:opacity-50 ${checked ? 'bg-[#38383b] text-white' : 'bg-[#262628] text-white/75 hover:bg-[#303033] hover:text-white'}`}
                    >
                      <span className="inline-flex items-center gap-2"><FolderOutput className="h-4 w-4 text-[#D8CCFF]" />{playlist.title}</span>
                      {checked && <Check className="h-4 w-4 text-[#D8CCFF]" />}
                    </button>
                  );
                })}

                {playlistSaveCreateTitle === null ? (
                  <button
                    type="button"
                    disabled={playlistSaveBusy}
                    onClick={() => setPlaylistSaveCreateTitle('')}
                    className="mt-1 flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#303033] px-4 text-sm font-black text-[#D8CCFF] transition-colors hover:bg-[#3b3b3e] disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" /> 새 폴더 만들기
                  </button>
                ) : (
                  <div className="mt-1 flex h-12 items-center gap-2 rounded-2xl bg-[#262628] px-3">
                    <input
                      type="text"
                      value={playlistSaveCreateTitle}
                      disabled={playlistSaveBusy}
                      onChange={(event) => setPlaylistSaveCreateTitle(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.nativeEvent.isComposing) return;
                        if (event.key === 'Enter') void commitCreateAndSavePlaylist();
                        if (event.key === 'Escape') {
                          event.stopPropagation();
                          setPlaylistSaveCreateTitle(null);
                        }
                      }}
                      placeholder="새 폴더명"
                      maxLength={20}
                      autoFocus
                      className="min-w-0 flex-1 bg-transparent text-sm font-bold text-white outline-none placeholder:text-white/25"
                    />
                    <button
                      type="button"
                      disabled={playlistSaveBusy}
                      onClick={commitCreateAndSavePlaylist}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#A98BFF]/18 text-[#D8CCFF] transition-all hover:bg-[#A98BFF]/28 hover:text-white"
                      aria-label="새 폴더 생성 후 선택"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={playlistSaveBusy}
                      onClick={() => setPlaylistSaveCreateTitle(null)}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-white/45 transition-all hover:text-white"
                      aria-label="새 폴더 생성 취소"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>, document.body)}

      {((bulkMoveModalOpen && multiSelectMode) || moveModalArgs) && createPortal(
        <div
          data-selection-keep="true"
          data-floating-menu="true"
          className="fixed inset-0 z-[240] flex items-center justify-center overflow-y-auto bg-black/55 px-4 py-4 backdrop-blur-sm"
          onPointerDown={event => event.stopPropagation()}
          onClick={event => {
            event.stopPropagation();
            if (event.target === event.currentTarget && !libraryMoveBusyRef.current) closeModal();
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="max-h-[calc(100dvh-24px)] w-full max-w-[420px] overflow-y-auto rounded-[28px] bg-[#1a1a1a] p-5 text-white shadow-[0_24px_70px_rgba(0,0,0,0.78),0_0_30px_rgba(0,0,0,0.36)]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="library-folder-move-title"
            aria-busy={libraryMoveBusy}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.24em] text-[#D8CCFF]/75">playlist folder</p>
                <h3 id="library-folder-move-title" className="mt-1 text-lg font-black text-white">폴더 저장</h3>
                <p className="mt-1 text-xs leading-5 text-white/45">
                  {moveModalArgs ? '곡을 보관할 폴더를 선택하세요.' : '선택한 곡을 보관할 폴더를 선택하세요.'}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  aria-label="선택한 폴더로 저장 확인"
                  disabled={libraryMoveBusy || !hasMoveDestination}
                  onClick={() => void handleConfirmLibraryMove()}
                  className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#A98BFF] text-[#181818] transition-colors hover:bg-[#C5AEFF] disabled:cursor-not-allowed disabled:bg-[#303033] disabled:text-white/25"
                >
                  {libraryMoveBusy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" strokeWidth={3} />}
                </button>
                <button
                  type="button"
                  aria-label="폴더 선택 취소"
                  disabled={libraryMoveBusy}
                  onClick={closeModal}
                  className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#2c2c2e] text-white/55 transition-colors hover:bg-[#38383b] hover:text-white disabled:opacity-40"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <p className="mt-3 text-xs leading-5 text-white/45">현재 폴더의 체크를 해제하면 새 폴더에 저장한 뒤 현재 폴더에서만 제거합니다.</p>
            <div className="mt-4 grid max-h-[50vh] gap-2 overflow-y-auto pr-1">
              {moveFolders.map(({ id, title }) => {
                const checked = moveTargetIds.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={checked}
                    disabled={libraryMoveBusy}
                    onClick={() => setMoveTargetIds(previous =>
                      previous.includes(id) ? previous.filter(targetId => targetId !== id) : [...previous, id])}
                    className={checked
                      ? 'flex h-12 items-center justify-between rounded-2xl bg-[#38383b] px-4 text-sm font-bold text-white disabled:opacity-50'
                      : 'flex h-12 items-center justify-between rounded-2xl bg-[#262628] px-4 text-sm font-bold text-white/75 hover:bg-[#303033] disabled:opacity-50'}
                  >
                    <span className="inline-flex items-center gap-2"><FolderOutput className="h-4 w-4 text-[#D8CCFF]" />{title}</span>
                    {checked && <Check className="h-4 w-4 text-[#D8CCFF]" />}
                  </button>
                );
              })}
            </div>
          </motion.div>
        </div>, document.body
      )}

      <AnimatePresence>
        {activeMenuState && (
          <>
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: -10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: -10 }}
              data-floating-menu="true" data-more-menu-panel="true" data-soridraw-library-more-menu="true" className="soridraw-library-more-menu-panel absolute z-[9999] w-48 bg-[var(--bg-secondary)] border border-black/20 rounded-xl shadow-2xl py-2 overflow-hidden pointer-events-auto"
              style={{
                top: activeMenuState.position.top,
                left: activeMenuState.position.left,
              }}
              onContextMenu={(e) => e.preventDefault()}
              onClick={(e) => e.stopPropagation()}
            >
              {(() => {
                const isFailed = activeMenuState.group?.status === 'failed';
                return [
                  { icon: Info, label: '디테일', action: () => {
                    const creatorMeta = resolveCreatorSnapshot(activeMenuState.group, activeMenuState.item, { fallbackToCurrentUser: !isSharedView });
                    setShowDetails({ ...activeMenuState.group, ...creatorMeta, item: activeMenuState.item, itemIndex: activeMenuState.idx });
                    setActiveMenuState(null);
                  } },
                  { icon: CheckSquare, label: '선택', action: () => {
                    enterMultiSelectWith(buildWorkspaceSelection(activeMenuState.group, activeMenuState.item, activeMenuState.idx));
                    setActiveMenuState(null);
                  } },
                  filter !== 'trash' && !isFailed ? { 
                    icon: Download, 
                    label: '다운로드', 
                    action: () => { 
                      const title = getTitle(activeMenuState.item, activeMenuState.group, activeMenuState.idx);
                      handleDownload(activeMenuState.audioUrl, title); 
                      setActiveMenuState(null); 
                    } 
                  } : null,
                  filter !== 'trash' && !isFailed ? { icon: RefreshCw, label: '다음곡에 적용', highlight: true, action: () => { handleApplyNext(activeMenuState.group, activeMenuState.item); setActiveMenuState(null); } } : null,
                  filter !== 'trash' && !isFailed ? { icon: Share2, label: isSharedView ? '공유하기' : '공유', action: () => { isSharedView ? handleShareCurrentPage() : handleShare(activeMenuState.group, activeMenuState.item, activeMenuState.idx); setActiveMenuState(null); } } : null,
                  !isSharedView && filter !== 'trash' && !isFailed ? { icon: Star, label: activeMenuState.group?.favorite ? '즐겨찾기 해제' : '즐겨찾기', filled: Boolean(activeMenuState.group?.favorite), action: () => { handleToggleWorkspaceFavorite(activeMenuState.group); setActiveMenuState(null); } } : null,
                  filter !== 'trash' && !isFailed ? { icon: FolderOutput, label: '플레이리스트 저장', action: () => { void openPlaylistSavePicker([{ group: activeMenuState.group, item: activeMenuState.item, audioUrl: activeMenuState.audioUrl, idx: activeMenuState.idx }]); } } : null,
                  !isSharedView && filter !== 'trash' ? { icon: Trash2, label: '삭제(휴지통)', action: () => { handleDeleteClick(activeMenuState.group.id, activeMenuState.idx, activeMenuState.group, 'hide'); setActiveMenuState(null); }, danger: true } : null,
                  !isSharedView && filter === 'trash' ? { icon: RefreshCw, label: '복구', action: () => { handleDeleteClick(activeMenuState.group.id, activeMenuState.idx, activeMenuState.group, 'restore'); setActiveMenuState(null); } } : null,
                  !isSharedView && filter === 'trash' ? { icon: Trash2, label: '영구 삭제', action: () => { handleDeleteClick(activeMenuState.group.id, activeMenuState.idx, activeMenuState.group, 'permanentDelete'); setActiveMenuState(null); }, danger: true } : null,
                ];
              })().filter(Boolean).map((m: any, i) => (
                <button
                  key={i}
                  onClick={m.action}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 text-xs text-left transition-all ${m.highlight ? 'text-[#8A4EAD] hover:text-[#A567CF] hover:bg-transparent' : 'hover:bg-white/5'} ${m.danger ? 'text-red-400' : ''}`}
                >
                  <m.icon className={`w-4 h-4 ${m.filled ? 'fill-yellow-400 text-yellow-400' : ''}`} />
                  {m.label}
                </button>
              ))}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {createPortal(<AnimatePresence>
        {playlistConfirmAction && (
          <div
            data-floating-menu="true"
            data-selection-keep="true"
            className="fixed inset-0 z-[10000] flex items-center justify-center overflow-y-auto bg-black/45 p-4 backdrop-blur-sm"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              if (event.target === event.currentTarget && !isPlaylistConfirming) dismissPlaylistConfirmAction();
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 16 }}
              onClick={(e) => e.stopPropagation()}
              className="relative max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto rounded-2xl bg-[#1a1a1a] p-6 text-white shadow-[0_24px_70px_rgba(0,0,0,0.78),0_0_30px_rgba(0,0,0,0.36)]"
              role="dialog"
              aria-modal="true"
              aria-label={playlistConfirmAction.title}
            >
              <button
                type="button"
                aria-label="삭제 확인창 닫기"
                disabled={isPlaylistConfirming}
                onClick={() => dismissPlaylistConfirmAction()}
                className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-white/55 hover:text-white disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
              <div className="mb-6 px-8 pt-2 text-center">
                <h3 className="mb-2 text-xl font-black tracking-tight text-white">
                  {playlistConfirmAction.title}
                </h3>
                <p className="text-xs font-medium leading-5 text-white/55">
                  {playlistConfirmAction.message}
                </p>
              </div>

              <div className="space-y-3">
                <button
                  type="button"
                  disabled={isPlaylistConfirming || isPlaylistConfirmClosing}
                  onClick={async () => {
                    if (!playlistConfirmAction || playlistConfirmBusyRef.current || playlistConfirmClosingRef.current) return;
                    playlistConfirmBusyRef.current = true;
                    setIsPlaylistConfirming(true);
                    try {
                      await playlistConfirmAction.onConfirm();
                      dismissPlaylistConfirmAction(true);
                    } finally {
                      playlistConfirmBusyRef.current = false;
                      setIsPlaylistConfirming(false);
                    }
                  }}
                  className={`flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold transition-colors disabled:opacity-50 ${playlistConfirmAction.danger ? 'bg-[#75464B] text-white hover:bg-[#86555B]' : 'bg-[#A98BFF] text-[#181818] hover:bg-[#BFA5FF]'}`}
                >
                  {isPlaylistConfirming && <Loader2 className="h-4 w-4 animate-spin" />}
                  {playlistConfirmAction.confirmLabel}
                </button>
                <button
                  type="button"
                  disabled={isPlaylistConfirming}
                  onClick={() => dismissPlaylistConfirmAction()}
                  className="w-full rounded-xl bg-[#444447] py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#555559] disabled:opacity-50"
                >
                  취소
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>, document.body)}

      {/* Details Modal */}
      <SunoTrackDetailModal
        open={!!showDetails}
        track={showDetails}
        onClose={closeModal}
        onEdit={(detailTrack) => {
          handleApplyNext(detailTrack?.parent || detailTrack, detailTrack?.item || detailTrack?.sourceItem || detailTrack);
          setShowDetails(null);
        }}
      />

      {createPortal(<AnimatePresence>
        {deleteTarget && (
          <div
            data-floating-menu="true"
            data-selection-keep="true"
            className="fixed inset-0 z-[240] flex items-center justify-center overflow-y-auto bg-black/45 p-4 backdrop-blur-sm"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              if (event.target === event.currentTarget && !isDeleting) closeModal();
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto rounded-2xl bg-[#1a1a1a] p-6 text-white shadow-[0_24px_70px_rgba(0,0,0,0.78),0_0_30px_rgba(0,0,0,0.36)]"
              role="dialog"
              aria-modal="true"
              aria-labelledby="library-delete-confirmation-title"
            >
              <div className="flex flex-col items-center text-center">
                 <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#75464B]/25">
                    <AlertCircle className="h-6 w-6 text-[#CD9196]" />
                 </div>
                 <h3 id="library-delete-confirmation-title" className="mb-2 text-xl font-bold">
                   {deleteTarget.action === 'permanentDelete' ? '이 곡을 영구 삭제할까요?' : 
                    deleteTarget.action === 'restore' ? '이 곡을 복구할까요?' : 
                    '이 곡을 휴지통으로 이동할까요?'}
                 </h3>
                 <p className="text-sm text-[var(--text-secondary)] mb-6">
                   {deleteTarget.action === 'permanentDelete' ? '이 작업은 앱에서 복구할 수 없습니다.' : 
                    deleteTarget.action === 'restore' ? '복구된 곡은 다시 라이브러리에 표시됩니다.' : 
                    '휴지통에서 나중에 복구하거나 영구 삭제할 수 있습니다.'}
                 </p>
                 
                 {deleteError && (
                   <div className="w-full text-xs text-red-400 bg-red-500/10 px-4 py-2 rounded-xl mb-4 border border-red-500/20">
                     {deleteError}
                   </div>
                 )}
                 
                 <div className="flex w-full gap-3">
                   <button
                     onClick={closeModal}
                     disabled={isDeleting}
                     className="flex-1 rounded-xl bg-[#444447] px-4 py-3 font-bold text-white transition-colors hover:bg-[#555559] disabled:opacity-50"
                   >
                     취소
                   </button>
                   <button
                     onClick={confirmDelete}
                     disabled={isDeleting}
                     className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 font-bold text-white transition-colors disabled:opacity-50 ${
                       deleteTarget.action === 'restore' ? 'bg-[#47685C] hover:bg-[#567D6E]' : 'bg-[#75464B] hover:bg-[#86555B]'
                     }`}
                   >
                     {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : 
                      deleteTarget.action === 'permanentDelete' ? '영구 삭제' : 
                      deleteTarget.action === 'restore' ? '복구' : '휴지통으로 이동'}
                   </button>
                 </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>, document.body)}
    </div>
  );
}
