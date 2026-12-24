import { holdMusicNoteTitleDraft, isMusicNoteTitleDraftHeld, releaseMusicNoteTitleDraftHold } from '../lib/musicNoteHeldTitle';
import { createMusicNoteFenceApplicationTransport, readPrivateMusicNoteFenceEpoch, MUSIC_NOTE_FENCE_ENABLED, splitMusicNoteFencePatch } from '../services/musicNoteFenceCandidate';
import type { MusicNoteFenceAttempt } from '../lib/musicNoteGuardedDraft';
import { SORIDRAW_COLOR_LOCAL_RECOVERY_EVENT } from '../lib/colorLocalRecovery';
import { acknowledgeColorPending, listColorPending, readColorPending, stageColorPending } from '../lib/colorPendingOutbox';
import LyricCueSwitch from '../components/music/LyricCueSwitch';
import { MusicNoteLyricVersionDock } from '../components/MusicNoteLyricVersionDock';
import { NoteVersionDialogShell, NoteCleanupTargets, noteDialogPrimary, noteDialogSecondary } from '../components/MusicNoteLyricVersionDialog';
import { resolveLyricVersions, entryForNodeKey, buildLyricVersionPatch, lyricVersionWouldExceedCapacity, firstFreeGeneration, linkedEditLetters, lyricVersionLabel, lyricVersionParentLabel, describeLyricEntry, lyricHiddenEntryLabel, GENERATION_NUMBERS, EDIT_LETTERS, type EditLetter, type GenerationNumber, type ParentNumber, type VersionNodeKey } from '../lib/musicNoteLyricVersions1603';
import { registerMusicNoteLeaveGuard } from '../lib/musicNoteLeaveGuard1603';
import LyricLanguageAddCard from '../components/music/LyricLanguageAddCard';
import { captureDisplayedKoreanLyric, musicNoteLyricFingerprint, buildMusicNoteLyricVersionPatch, isLyricLanguageChoiceBlocked, type LyricHistoryEntry, musicNoteLyricSlots, musicNoteLyricDisplaySlots, lyricHistoryLaneForCurrent, readRecentLyricHistory, recentLyricCursorKey, resolveRecentLyricLocalView, musicNoteLyricOriginalToggleEntry, musicNoteLyricOriginalEntry, readLyricOriginIds, resolveMusicNoteLyricOrigin, musicNoteLyricOriginCandidates, buildMusicNoteLyricOriginConfirmPatch, lyricHistoryNearCapacity, recentLyricBytes, type MusicNoteLyricSlot } from '../lib/recentUnconfirmedRecovery436';
import { renderLyricCueHighlight } from '../lib/lyricCueHighlight';
import { projectLyricCues, lyricCueCustomSectionNames, preserveTranslatedLyricCues } from '../lib/lyricCueProjection';
import { runV1MutationBoundary } from '../data/v1MutationBoundary';
import {
  MUSIC_NOTE_SYNC_EVENT,
  getMusicNoteSyncOriginDeviceId,
  COLOR_SELECTION_SYNC_EVENT,
  publishColorSelectionPreview,
  publishMusicNoteDetailPreviewDelta,
  publishMusicNoteStructureDelta,
  publishMusicNoteSunoMediaDelta,
  readPendingMusicNoteSyncSignal,
} from '../services/userDomainSyncService';
import {
  flushMusicNoteFolderStructureBatch,
  markMusicNoteFolderStructureCommitted,
  queueMusicNoteFolderStructureBatch,
  resumeMusicNoteFolderStructureBatch,
  MUSIC_NOTE_FOLDER_QUOTA_RISK_EVENT,
} from '../services/musicNoteFolderStructureBatch';
import { useFolderStripMouseScroll } from '../lib/folderStripMouseScroll';
import React, { useState, useEffect, useLayoutEffect, useRef, useDeferredValue, useCallback } from 'react';
import { useMediaQuery } from '../lib/mediaQueryStore';
import { attachSoridrawResponsiveContract } from '../lib/contentResponsive';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useNavigate } from '../lib/musicNoteLeaveGuard1603';
import { translateLyrics, translateTitleAndLyrics, regenerateLyricsOnly } from '../services/geminiService';
import MusicApiGenerateModal, { LanguageCode, SunoModelVersion } from '../components/MusicApiGenerateModal';
import StudioCenterModalPortal from '../components/studio/StudioCenterModalPortal';
import MusicNoteLoadingState from '../components/music/MusicNoteLoadingState';
import NotificationCacheableImage from '../components/studio/NotificationCacheableImage';
import CacheDiagnosticBadge from '../components/CacheDiagnosticBadge';

const SORIDRAW_930_ROUTE_USER_READ_CACHE = true;
const SORIDRAW_917_MUSIC_NOTE_DELTA_SYNC_NO_FULLSCAN = true;
const SORIDRAW_902_LIST_BUNDLE_CACHE = true;
const SORIDRAW_897_CACHE_DIAGNOSTICS_OVERLAY = true;
import { GENRES, MOODS, THEMES, SOUND_STYLES, INSTRUMENT_SOUNDS } from '../constants';
import {
  Music,
  Copy,
  Check,
  Search,
  X,
  Trash2,
  ArrowLeft,
  ArrowRight,
  Maximize2,
  Minimize2,
  Plus,
  Menu,
  MoreVertical,
  Info,
  Share2,
  Star,
  FolderOutput,
  CheckSquare,
  Square,
  SlidersHorizontal,
  Heart as HeartIcon,
  ThumbsUp,
  Lock,
  Unlock,
  Edit2,
  Filter,
  Link2,
  Link2Off,
  Play,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Languages,
  Settings,
  Loader2,
  MessageCircle,
  Mail,
  Facebook,
  Twitter,
  Send
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { User } from 'firebase/auth';
import { auth, db } from '../firebase';
import { doc, getDoc, getDocFromServer, updateDoc, setDoc, deleteDoc, addDoc, collection, serverTimestamp, writeBatch } from '../lib/firestoreMeasured';
import { favoritesStore, hasMusicNoteTitlePatch } from '../hooks/useFavoritesStore';
import { classifyMusicNoteTitleDenial, hasMusicNoteTitleRevisionKeys, isMusicNoteTitleRevisionDenial, readKnownMusicNoteTitleRevision, readServerMusicNoteTitleRevision, capProvenInflatedMusicNoteTitleRevision, resolveHydratedMusicNoteTitleRevision, splitMusicNoteTitlePatch, MUSIC_NOTE_TITLE_REVISION_FIELD } from '../lib/musicNoteTitleRevision';
import {
  getExploreMusicNotePublicationState,
  getExploreMusicNotePublicationStates,
  revalidateExploreMusicNotePublicationStates335,
  ensureExploreMusicNotePublicationOriginParity361,
  applyExplorePublicationSyncSignalState,
  getExplorePublicationErrorMessage,
  publishMusicNoteToExplore,
  refreshExploreMusicNotePublicationSource,
  publishExploreMusicNoteTitleAndOptions428,
  getExploreMusicNotePublicationStateForSettlement,
  hasPendingExplorePublicationMutation,
  setExploreTrackPublicationOptions,
  setExploreTrackVisibility,
  type ExploreMusicNotePublicationState,
  type ExplorePublicationOptions,
} from '../services/explorePublicationService';
import PublicationTitleEditor, {PublicationSingleCover} from '../components/explore/PublicationTitleEditor';
import {buildPublicationTitlePatch,isPublicationTitleSource,assertPublicationTitleNotSuperseded,type PublicationTitleDraft} from '../lib/publicationTitleEdit';
import {clearMusicNoteLyricPublicCopyPending,hasMusicNoteLyricPublicCopyPending,markMusicNoteLyricPublicCopyPending} from '../lib/musicNoteLyricPublicCopyPending';
import {
  EXPLORE_PUBLICATION_SYNC_EVENT,
  readLatestExplorePublicationSyncSignal,
  type ExplorePublicationSyncSignal,
} from '../services/userDomainSyncService';
import { getResolvedGenre, resolveKeywordsForDisplay, getKeywordMeta } from '../lib/songUtils';
import { matchesStoredSongSearch } from '../lib/songMetadataSearch';
import { USER_PROFILE_CACHE_EVENT, readUserProfileCache, writeUserProfileCache } from '../lib/userProfileCache';
import { getMusicNoteDetailSourceVersion, getOrLoadMusicNoteDetail, getOrLoadMusicNoteOriginalRecipe456, patchMusicNoteDetailCache } from '../lib/musicNoteDetailCache';
import { resolveNextSongApplyRoute, stageNextSongKeywords } from '../lib/nextSongPendingBridge';
import { stageNextSongOriginalProbeSelection } from '../lib/nextSongOriginalProbe';
import { resolveMusicNoteNextSongRecipe, mergeMusicNoteNextSongClickRecipe455, resolveStoredAuthoredLyricDraft, recoverLinkedSunoOriginalDirectInputs } from '../lib/musicNoteNextSongRecipe';
import { rememberMusicNoteMediaPreview } from '../lib/userDataEngine';
import {
  acknowledgeMusicNoteDraftSettlement,
  beginMusicNoteDraftPublication,
  beginMusicNoteDraftSettlement,
  cleanupMusicNoteDraftSettlement,
  clearMusicNoteDetailDraft,
  confirmMusicNoteDraftPublication,
  inspectMusicNoteDetailDraft,
  listMusicNoteDetailDrafts,
  mergeMusicNoteDetailDraft,
  musicNoteDraftNeedsPublication,
  isDetachableMusicNoteReceipt, droppedMusicNoteTitleKeys, musicNoteTitleBaseCompatible, musicNoteCanonicalUntouchedForTitleReceipt,
  musicNoteSettlementEffectPresent,
  musicNoteSendingQuietElapsed,
  MUSIC_NOTE_SENDING_QUIET_MS,
  sameMusicNoteDraft,
  MusicNoteSongWorkIndex,
  readMusicNoteDetailDraft,
  recordRejectedMusicNoteDraftSettlement,
  requireCurrentMusicNoteDraft,
  requireMusicNoteDraftStored,
  restoreRejectedMusicNoteDraftSettlement,
  withMusicNoteDraftLock,
  writeMusicNoteDetailDraft,
  type MusicNoteDetailPendingDraft,
} from '../lib/musicNoteGuardedDraft';
import { flushSoridrawPageSync, registerPageSyncHandler } from '../lib/pageSyncCoordinator';
import { largeCacheGetItem, largeCacheSetItem } from '../lib/largeCacheStore';


const PROJECT_ID = 'soridraw-app-866a5';
const REGION = 'us-central1';
const BASE_URL = `https://${REGION}-${PROJECT_ID}.cloudfunctions.net`;
const SUNO_API_KEY_REGISTERED_STORAGE_BASE = 'soridraw_suno_api_key_registered';
const MUSIC_NOTE_VISIBLE_BATCH_SIZE = 20;
const SORIDRAW_MUSIC_NOTE_MORE_VISIBILITY_1032 = true;
const SORIDRAW_901_MUSIC_NOTE_10_INCREMENTAL_SYNC = true;
const MUSIC_NOTE_FOLDER_WRITE_BATCH_LIMIT = 450;
let musicNoteVisibleCountMemory = MUSIC_NOTE_VISIBLE_BATCH_SIZE;

type MusicNoteDetailPendingPatch = {
  songId: string;
  baseVersion: number;
  updatedAtMs: number;
  updates: Record<string, any>;
  lyricExpectedFingerprint?: string;
  storedDraft?: Pick<MusicNoteDetailPendingDraft, 'baseVersion' | 'updates' | 'lyricExpectedFingerprint'>;
  baseValues?: Record<string, any>;
  baseTitleRevision?: number;
};

const mergeMusicNoteDetailPatch = (base: Record<string, any>, patch: Record<string, any>) => ({
  ...(base || {}),
  ...(patch || {}),
  ...(patch?.lyrics ? { lyrics: { ...(base?.lyrics || {}), ...(patch.lyrics || {}) } } : {}),
  ...(patch?.appliedKeywords ? { appliedKeywords: { ...(base?.appliedKeywords || {}), ...(patch.appliedKeywords || {}) } } : {}),
});


type MusicNoteStructureSharedSession = {
  data: any | null;
  version: number;
  verified: boolean;
  listeners: Set<(data: any) => void>;
  syncInFlight: Promise<void> | null;
  profileListenerAttached: boolean;
};

type MusicNoteStructureCacheEnvelope = {
  schemaVersion: 1;
  version: number;
  verified: boolean;
  updatedAtMs: number;
  data: any;
};

const MUSIC_NOTE_STRUCTURE_CACHE_STORAGE_BASE = 'soridraw_music_note_structure_cache_v1';
const musicNoteStructureSharedSessions = new Map<string, MusicNoteStructureSharedSession>();

const getMusicNoteStructureCacheStorageKey = (uid: string) => `${MUSIC_NOTE_STRUCTURE_CACHE_STORAGE_BASE}_${uid}`;

const projectMusicNoteStructureData = (value: any) => {
  const source = value && typeof value === 'object' ? value : {};
  return {
    ...(source.musicNoteFolders && typeof source.musicNoteFolders === 'object' ? { musicNoteFolders: source.musicNoteFolders } : {}),
    ...(source.myNoteFolders !== undefined ? { myNoteFolders: source.myNoteFolders } : {}),
    ...(source.sharedNoteFolders !== undefined ? { sharedNoteFolders: source.sharedNoteFolders } : {}),
    ...(source.musicNoteCardState && typeof source.musicNoteCardState === 'object' ? { musicNoteCardState: source.musicNoteCardState } : {}),
    ...(Number.isFinite(Number(source.musicNoteStructureVersion)) ? { musicNoteStructureVersion: Number(source.musicNoteStructureVersion) } : {}),
  };
};

const getMusicNoteStructureProfileVersion = (uid: string): number => {
  const value = Number((readUserProfileCache(uid) as any)?.syncVersions?.musicNoteStructure || 0);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
};

const readMusicNoteStructureCache = (uid: string): MusicNoteStructureCacheEnvelope | null => {
  if (!uid || typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(getMusicNoteStructureCacheStorageKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Number(parsed?.schemaVersion || 0) !== 1 || !parsed?.data || typeof parsed.data !== 'object') return null;
    return {
      schemaVersion: 1,
      version: Math.max(0, Math.floor(Number(parsed?.version || 0))),
      verified: parsed?.verified === true,
      updatedAtMs: Math.max(0, Math.floor(Number(parsed?.updatedAtMs || 0))),
      data: parsed.data,
    };
  } catch {
    return null;
  }
};

const mergeMusicNoteStructureData = (base: any, patch: any) => {
  const previous = base && typeof base === 'object' ? base : {};
  const nextPatch = patch && typeof patch === 'object' ? patch : {};
  const hasFolderPatch = nextPatch.musicNoteFolders && typeof nextPatch.musicNoteFolders === 'object';
  return {
    ...previous,
    ...nextPatch,
    ...(hasFolderPatch ? {
      musicNoteFolders: {
        ...(previous.musicNoteFolders || {}),
        ...nextPatch.musicNoteFolders,
      },
    } : {}),
  };
};

const writeMusicNoteStructureCache = (
  uid: string,
  patch: any,
  version: number,
  verified = true,
): MusicNoteStructureCacheEnvelope => {
  const previous = readMusicNoteStructureCache(uid);
  const next: MusicNoteStructureCacheEnvelope = {
    schemaVersion: 1,
    version: Math.max(Number(previous?.version || 0), Math.max(0, Math.floor(Number(version || 0)))),
    verified: verified || previous?.verified === true,
    updatedAtMs: Date.now(),
    data: mergeMusicNoteStructureData(previous?.data, patch),
  };
  if (typeof localStorage !== 'undefined') {
    try { localStorage.setItem(getMusicNoteStructureCacheStorageKey(uid), JSON.stringify(next)); } catch {}
  }
  return next;
};

const publishMusicNoteStructureSession = (
  uid: string,
  patch: any,
  version: number,
  verified = true,
) => {
  const cached = writeMusicNoteStructureCache(uid, patch, version, verified);
  let session = musicNoteStructureSharedSessions.get(uid);
  if (!session) {
    session = {
      data: cached.data,
      version: cached.version,
      verified: cached.verified,
      listeners: new Set(),
      syncInFlight: null,
      profileListenerAttached: false,
    };
    musicNoteStructureSharedSessions.set(uid, session);
  } else {
    session.data = cached.data;
    session.version = cached.version;
    session.verified = cached.verified;
  }
  session.listeners.forEach((subscriber) => subscriber(cached.data));
};

const getNextMusicNoteStructureVersion = (uid: string): number => {
  const localVersion = Number(readMusicNoteStructureCache(uid)?.version || 0);
  const profileVersion = getMusicNoteStructureProfileVersion(uid);
  return Math.max(Date.now(), localVersion + 1, profileVersion + 1);
};

const ensureMusicNoteStructureFresh = (uid: string, session: MusicNoteStructureSharedSession): Promise<void> => {
  const profileVersion = getMusicNoteStructureProfileVersion(uid);
  if (session.data !== null && session.verified && profileVersion <= session.version) {
    return Promise.resolve();
  }
  if (session.syncInFlight) return session.syncInFlight;

  session.syncInFlight = (async () => {
    try {
      const snapshot = await getDocFromServer(doc(db, 'user_structures', uid));
      const data: any = snapshot.exists() ? snapshot.data() : {};
      const serverDocumentVersion = Number(data?.musicNoteStructureVersion || 0);
      const resolvedVersion = Math.max(profileVersion, Number.isFinite(serverDocumentVersion) ? serverDocumentVersion : 0);
      publishMusicNoteStructureSession(uid, projectMusicNoteStructureData(data), resolvedVersion, true);
    } catch (error) {
      console.warn('Music Note structure refresh failed; keeping verified local cache when available.', error);
    } finally {
      session.syncInFlight = null;
    }
  })();
  return session.syncInFlight;
};

const subscribeMusicNoteStructureDocument = (uid: string, listener: (data: any) => void) => {
  let session = musicNoteStructureSharedSessions.get(uid);
  if (!session) {
    const cached = readMusicNoteStructureCache(uid);
    session = {
      data: cached?.data || null,
      version: Number(cached?.version || 0),
      verified: cached?.verified === true,
      listeners: new Set(),
      syncInFlight: null,
      profileListenerAttached: false,
    };
    musicNoteStructureSharedSessions.set(uid, session);
  }

  session.listeners.add(listener);
  if (session.data !== null) {
    const cachedData = session.data;
    queueMicrotask(() => {
      if (session?.listeners.has(listener)) listener(cachedData);
    });
  }

  if (!session.profileListenerAttached && typeof window !== 'undefined') {
    session.profileListenerAttached = true;
    window.addEventListener(USER_PROFILE_CACHE_EVENT, ((event: Event) => {
      const detail = (event as CustomEvent<{ uid?: string }>).detail;
      if (String(detail?.uid || '') !== uid) return;
      const current = musicNoteStructureSharedSessions.get(uid);
      if (!current) return;
      const nextRemoteVersion = getMusicNoteStructureProfileVersion(uid);
      if (nextRemoteVersion > current.version) void ensureMusicNoteStructureFresh(uid, current);
    }) as EventListener);
  }

  void ensureMusicNoteStructureFresh(uid, session);

  return () => {
    session?.listeners.delete(listener);
    // Keep only local memory/event wiring for this SPA session. No Firestore listener remains alive.
  };
};

const SORIDRAW_MUSIC_NOTE_STRUCTURE_SIGNAL_1056 = true;


type MusicNoteCardStateItem = {
  liked: boolean;
  locked: boolean;
  updatedAtMs: number;
};

type MusicNoteCardStateSnapshot = {
  schemaVersion: 1;
  items: Record<string, MusicNoteCardStateItem>;
  updatedAtMs: number;
};

const MUSIC_NOTE_CARD_STATE_STORAGE_BASE = 'soridraw_music_note_card_state_v1';
const MUSIC_NOTE_CARD_STATE_DIRTY_STORAGE_BASE = 'soridraw_music_note_card_state_dirty_v1';
const EMPTY_MUSIC_NOTE_CARD_STATE: MusicNoteCardStateSnapshot = {
  schemaVersion: 1,
  items: {},
  updatedAtMs: 0,
};

const getMusicNoteCardStateStorageKey = (uid: string) => `${MUSIC_NOTE_CARD_STATE_STORAGE_BASE}_${uid}`;

const normalizeMusicNoteCardState = (value: any): MusicNoteCardStateSnapshot => {
  const rawItems = value && typeof value?.items === 'object' && value.items ? value.items : {};
  const items: Record<string, MusicNoteCardStateItem> = {};
  Object.entries(rawItems).forEach(([id, raw]: [string, any]) => {
    const normalizedId = String(id || '').trim();
    if (!normalizedId || !raw || typeof raw !== 'object') return;
    items[normalizedId] = {
      liked: Boolean(raw.liked),
      locked: Boolean(raw.locked),
      updatedAtMs: Number(raw.updatedAtMs || 0),
    };
  });
  return {
    schemaVersion: 1,
    items,
    updatedAtMs: Number(value?.updatedAtMs || 0),
  };
};

const mergeMusicNoteCardStateSnapshots = (
  first: MusicNoteCardStateSnapshot,
  second: MusicNoteCardStateSnapshot,
): MusicNoteCardStateSnapshot => {
  const ids = new Set([...Object.keys(first.items || {}), ...Object.keys(second.items || {})]);
  const items: Record<string, MusicNoteCardStateItem> = {};
  ids.forEach((id) => {
    const a = first.items?.[id];
    const b = second.items?.[id];
    if (!a) items[id] = b;
    else if (!b) items[id] = a;
    else items[id] = Number(b.updatedAtMs || 0) >= Number(a.updatedAtMs || 0) ? b : a;
  });
  return {
    schemaVersion: 1,
    items,
    updatedAtMs: Math.max(Number(first.updatedAtMs || 0), Number(second.updatedAtMs || 0)),
  };
};

const readMusicNoteCardStateLocal = (uid: string): MusicNoteCardStateSnapshot => {
  if (!uid || typeof localStorage === 'undefined') return EMPTY_MUSIC_NOTE_CARD_STATE;
  try {
    const raw = localStorage.getItem(getMusicNoteCardStateStorageKey(uid));
    return raw ? normalizeMusicNoteCardState(JSON.parse(raw)) : EMPTY_MUSIC_NOTE_CARD_STATE;
  } catch {
    return EMPTY_MUSIC_NOTE_CARD_STATE;
  }
};

const writeMusicNoteCardStateLocal = (uid: string, snapshot: MusicNoteCardStateSnapshot) => {
  if (!uid || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(getMusicNoteCardStateStorageKey(uid), JSON.stringify(snapshot));
  } catch {
    // Local persistence is an optimization; in-memory state still works.
  }
};

const getMusicNoteCardStateDirtyStorageKey = (uid: string) => `${MUSIC_NOTE_CARD_STATE_DIRTY_STORAGE_BASE}_${uid}`;

const isMusicNoteCardStateDirty = (uid: string) => {
  if (!uid || typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(getMusicNoteCardStateDirtyStorageKey(uid)) === '1';
  } catch {
    return false;
  }
};

const markMusicNoteCardStateDirty = (uid: string) => {
  if (!uid || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(getMusicNoteCardStateDirtyStorageKey(uid), '1');
  } catch {
    // The in-memory state still works even when localStorage is unavailable.
  }
};

const clearMusicNoteCardStateDirty = (uid: string) => {
  if (!uid || typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(getMusicNoteCardStateDirtyStorageKey(uid));
  } catch {
    // Ignore storage cleanup failures.
  }
};

const musicNoteCardStateFlushInFlight = new Map<string, Promise<boolean>>();

const flushMusicNoteCardStateServerWrite = (uid: string): Promise<boolean> => {
  if (!uid || !isMusicNoteCardStateDirty(uid)) return Promise.resolve(false);
  const existing = musicNoteCardStateFlushInFlight.get(uid);
  if (existing) return existing;

  const snapshot = readMusicNoteCardStateLocal(uid);
  const task = (async () => {
    try {
      const structureVersion = getNextMusicNoteStructureVersion(uid);
      const structurePatch = {
        musicNoteCardState: {
          schemaVersion: 1,
          items: snapshot.items,
          updatedAtMs: snapshot.updatedAtMs,
          updatedAt: serverTimestamp(),
        },
        musicNoteStructureVersion: structureVersion,
      };
      await runV1MutationBoundary({
        domain: 'musicNote',
        operation: 'structure-update',
        uid,
        affectedCount: 1,
        syncStructure: {
          musicNoteCardState: {
            schemaVersion: 1,
            items: snapshot.items,
            updatedAtMs: snapshot.updatedAtMs,
          },
          musicNoteStructureVersion: structureVersion,
        },
      }, setDoc(doc(db, 'user_structures', uid), structurePatch, { merge: true }));
      publishMusicNoteStructureSession(uid, {
        musicNoteCardState: {
          schemaVersion: 1,
          items: snapshot.items,
          updatedAtMs: snapshot.updatedAtMs,
        },
        musicNoteStructureVersion: structureVersion,
      }, structureVersion, true);
      clearMusicNoteCardStateDirty(uid);
      return true;
    } catch (error) {
      console.warn('Music Note card-state exit sync failed; local dirty state is preserved.', error);
      return false;
    } finally {
      musicNoteCardStateFlushInFlight.delete(uid);
    }
  })();

  musicNoteCardStateFlushInFlight.set(uid, task);
  return task;
};

const SORIDRAW_MUSIC_NOTE_EXIT_ONLY_CARD_STATE_SYNC_961 = true;
const SORIDRAW_MUSIC_NOTE_STATE_BUTTON_FILL_LAYER_962 = true;
  // SORIDRAW_MUSIC_NOTE_VISUAL_TUNE_963
  // SORIDRAW_MUSIC_NOTE_COMPACT_SUNO_BUTTONS_964
const SORIDRAW_MUSIC_NOTE_LIGHTWEIGHT_CARD_STATE_960 = true;

const scopedApiStorageKey = (base: string, uid?: string | null) => `${base}_${uid || 'guest'}`;

const getCachedSunoApiStatus = (uid?: string | null) => {
  try {
    return localStorage.getItem(scopedApiStorageKey(SUNO_API_KEY_REGISTERED_STORAGE_BASE, uid)) === 'true';
  } catch {
    return false;
  }
};

const fetchFavoriteSunoApiKeyStatus = async (user?: User | null): Promise<boolean> => {
  if (!user?.uid) return false;
  try {
    const token = await user.getIdToken();
    const res = await fetch(`${BASE_URL}/getSunoApiKeyStatus`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({}),
    });
    const result = await res.json().catch(() => null);
    if (res.ok) {
      const hasKey = Boolean(result && (result.hasSunoApiKey || result.hasMusicApiKey || result.registered || result.hasApiKey || result.exists));
      try {
        if (hasKey) localStorage.setItem(scopedApiStorageKey(SUNO_API_KEY_REGISTERED_STORAGE_BASE, user.uid), 'true');
        else localStorage.removeItem(scopedApiStorageKey(SUNO_API_KEY_REGISTERED_STORAGE_BASE, user.uid));
      } catch {
        // localStorage may be unavailable.
      }
      return hasKey;
    }
  } catch {
    // Network/server failures fall back to local hint.
  }
  return getCachedSunoApiStatus(user.uid);
};

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// 곡 목록 공개 버튼의 격자형(경선·위선) 지구본. 목록·디테일·더보기 메뉴가 같은 아이콘을 쓴다.
// thin: 디테일 전용. 같은 경선·위선 격자를 stroke 1.5(인접 잠금/삭제 아이콘 1.67px와 균형)로 그려 공개/비공개 두 상태가 동일한 기하·선 굵기를 갖는다. 목록·더보기는 기존 fill 형태 그대로. (#1603)
function MusicNoteGlobeGridIcon({className, style, thin}: {className?: string; style?: React.CSSProperties; thin?: boolean}) {
  if (thin) {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" className={className} style={style} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9.05" />
        <ellipse cx="12" cy="12" rx="3.1" ry="9.05" />
        <path d="M3.46 9h17.08M3.46 15h17.08" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} style={style}>
      <path fill="currentColor" d="M12 2.2A9.8 9.8 0 1 0 12 21.8 9.8 9.8 0 0 0 12 2.2Zm6.55 5.9h-2.72a15.4 15.4 0 0 0-1.18-3.15 8.05 8.05 0 0 1 3.9 3.15ZM12 4.15c.72 1.08 1.3 2.4 1.68 3.95h-3.36c.38-1.55.96-2.87 1.68-3.95ZM4.65 14a7.95 7.95 0 0 1 0-4h3.17a17.5 17.5 0 0 0 0 4H4.65Zm.8 2h2.72c.27 1.13.67 2.2 1.18 3.15A8.05 8.05 0 0 1 5.45 16Zm2.72-7.9H5.45a8.05 8.05 0 0 1 3.9-3.15A15.4 15.4 0 0 0 8.17 8.1ZM12 19.85c-.72-1.08-1.3-2.4-1.68-3.85h3.36c-.38 1.45-.96 2.77-1.68 3.85ZM14.07 14H9.93a14.1 14.1 0 0 1 0-4h4.14a14.1 14.1 0 0 1 0 4Zm.58 5.15c.51-.95.91-2.02 1.18-3.15h2.72a8.05 8.05 0 0 1-3.9 3.15ZM16.18 14a17.5 17.5 0 0 0 0-4h3.17a7.95 7.95 0 0 1 0 4h-3.17Z" />
    </svg>
  );
}

const MUSIC_NOTE_SEARCH_SESSION_KEY = 'soridraw:music-note:search:v1';

const readMusicNoteSearchSession = (): string => {
  if (typeof window === 'undefined') return '';
  try {
    return window.sessionStorage.getItem(MUSIC_NOTE_SEARCH_SESSION_KEY) || '';
  } catch {
    return '';
  }
};

const writeMusicNoteSearchSession = (value: string): void => {
  if (typeof window === 'undefined') return;
  try {
    if (value) window.sessionStorage.setItem(MUSIC_NOTE_SEARCH_SESSION_KEY, value);
    else window.sessionStorage.removeItem(MUSIC_NOTE_SEARCH_SESSION_KEY);
  } catch {
    // Search persistence is best-effort UI state only.
  }
};

const mergeMusicNoteSearchSource = (base: any[], extra: any[]) => {
  if (!extra || extra.length === 0) return base || [];
  const map = new Map<string, any>();
  [...(base || []), ...(extra || [])].forEach((item) => {
    if (!item) return;
    const key = item.id || `${item.title || ''}-${item.createdAtMs || item.createdAt || Math.random()}`;
    map.set(String(key), { ...(map.get(String(key)) || {}), ...item });
  });
  return Array.from(map.values());
};

function SunoUrlMobileGuideButton({ matchLyricAddButton = false }: { matchLyricAddButton?: boolean } = {}) {
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [guideTab, setGuideTab] = useState<'pc' | 'mobile'>('pc');
  const guideHistoryPushedRef = useRef(false);

  const markGuideClosed = () => {
    setIsGuideOpen(false);
    guideHistoryPushedRef.current = false;
    try {
      (window as any).__soridrawSunoMobileGuideOpen = false;
    } catch {
      // window may be unavailable in non-browser environments.
    }
  };

  const openGuide = (event?: React.MouseEvent<HTMLButtonElement>) => {
    event?.preventDefault();
    event?.stopPropagation();
    setIsGuideOpen(true);
    try {
      (window as any).__soridrawSunoMobileGuideOpen = true;
      if (!guideHistoryPushedRef.current) {
        window.history.pushState({ favoritesOverlay: 'suno-mobile-guide' }, '');
        guideHistoryPushedRef.current = true;
      }
    } catch {
      guideHistoryPushedRef.current = false;
    }
  };

  const requestGuideClose = () => {
    if (guideHistoryPushedRef.current) {
      window.history.back();
      return;
    }
    markGuideClosed();
  };

  useEffect(() => {
    const handleExternalClose = () => markGuideClosed();
    window.addEventListener('soridraw:close-suno-mobile-guide', handleExternalClose);
    return () => {
      window.removeEventListener('soridraw:close-suno-mobile-guide', handleExternalClose);
      try {
        (window as any).__soridrawSunoMobileGuideOpen = false;
      } catch {
        // window may be unavailable in non-browser environments.
      }
    };
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={openGuide}
        className={matchLyricAddButton
          // 뮤직노트 디테일: '외국어 추가 생성' 버튼(LyricLanguageAddCard)과 같은 색 토큰(bg-white/5, text-[#FFC1BC], hover 색 변화 없음). 크기·테두리 폭 유지. (#1603)
          ? "inline-flex h-9 shrink-0 items-center justify-center rounded-xl border border-[#FF7A72]/30 bg-white/5 px-3.5 text-[11px] font-bold text-[#FFC1BC] transition-all active:scale-[0.97]"
          : "inline-flex h-9 shrink-0 items-center justify-center rounded-xl border border-[#FF7A72]/30 bg-[#FF7A72]/10 px-3.5 text-[11px] font-bold text-[#FFC1BC] transition-all hover:border-[#FF7A72]/50 hover:bg-[#FF7A72]/18 hover:text-white active:scale-[0.97]"}
      >
        연결가이드
      </button>

      <AnimatePresence>
        {isGuideOpen && (
          <motion.div
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 1 }}
            transition={{ duration: 0 }}
            className="fixed inset-0 z-[420] flex items-center justify-center bg-black/76 px-4 py-6 backdrop-blur-md"
            onClick={requestGuideClose}
          >
            <motion.div
              initial={{ opacity: 1, scale: 1, y: 0 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0 }}
              className="max-h-[88vh] w-full max-w-[95%] md:max-w-[780px] overflow-y-auto rounded-[28px] border border-[#FF8C85]/22 bg-[#181818] p-6 shadow-[0_30px_90px_rgba(0,0,0,0.62)] md:p-8"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-[10px] font-black uppercase tracking-[0.28em] text-[#FFC1BC]/78">suno guide</div>
                  <h3 className="mt-1 text-xl font-black text-white">수노 링크 복사 방법</h3>
                  <p className="mt-2 text-sm leading-6 text-white/55">수노에서 곡의 공유 링크를 복사한 뒤, 이 입력칸에 그대로 붙여 넣으면 됩니다.</p>
                </div>
                <button
                  type="button"
                  onClick={requestGuideClose}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-white/58 transition-all hover:text-white"
                  aria-label="가이드 닫기"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Tabs */}
              <div className="mt-5 flex rounded-xl bg-black/30 p-1 border border-white/[0.04]">
                <button
                  type="button"
                  onClick={() => setGuideTab('pc')}
                  className={cn(
                    "flex-1 py-1.5 text-xs font-bold rounded-lg transition-all",
                    guideTab === 'pc' ? "bg-[#FF7A72] text-white" : "text-white/50 hover:text-white/80"
                  )}
                >
                  PC / 웹 가이드
                </button>
                <button
                  type="button"
                  onClick={() => setGuideTab('mobile')}
                  className={cn(
                    "flex-1 py-1.5 text-xs font-bold rounded-lg transition-all",
                    guideTab === 'mobile' ? "bg-[#FF7A72] text-white" : "text-white/50 hover:text-white/80"
                  )}
                >
                  모바일 가이드
                </button>
              </div>

              {guideTab === 'pc' ? (
                <>
                  <div className="mt-5 space-y-2 text-xs text-white/62">
                    <div className="flex gap-2"><span className="mt-[1px] inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF7A72]/16 text-[11px] font-bold text-[#FFC1BC]">1</span><span>수노에서 원하는 곡 카드의 <span className="font-semibold text-white/84">...</span> 메뉴를 누르세요.</span></div>
                    <div className="flex gap-2"><span className="mt-[1px] inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF7A72]/16 text-[11px] font-bold text-[#FFC1BC]">2</span><span><span className="font-semibold text-white/84">Share → Copy Link</span> 순서로 링크를 복사하세요.</span></div>
                    <div className="flex gap-2"><span className="mt-[1px] inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF7A72]/16 text-[11px] font-bold text-[#FFC1BC]">3</span><span>복사한 주소를 여기 입력하고 <span className="font-semibold text-white/84">저장</span>하면 됩니다.</span></div>
                  </div>

                  <div className="mt-5 overflow-hidden rounded-2xl border border-white/10 bg-black/20 p-2">
                    <img src="/suno-copy-link-guide.png" alt="Suno 링크 복사 방법 예시" className="mx-auto h-auto max-h-[420px] w-auto max-w-full rounded-xl object-contain" />
                  </div>
                </>
              ) : (
                <>
                  <div className="mt-5 space-y-2 text-xs text-white/62">
                    <div className="flex gap-2"><span className="mt-[1px] inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF7A72]/16 text-[11px] font-bold text-[#FFC1BC]">1</span><span>수노 앱에서 원하는 곡의 <span className="font-semibold text-white/84">노래 공유</span>를 누르세요.</span></div>
                    <div className="flex gap-2"><span className="mt-[1px] inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF7A72]/16 text-[11px] font-bold text-[#FFC1BC]">2</span><span><span className="font-semibold text-white/84">링크 복사</span>를 선택해 공유 링크를 복사하세요.</span></div>
                    <div className="flex gap-2"><span className="mt-[1px] inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF7A72]/16 text-[11px] font-bold text-[#FFC1BC]">3</span><span>복사한 주소를 SORIDRAW 입력칸에 붙여 넣고 <span className="font-semibold text-white/84">저장</span>하면 됩니다.</span></div>
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <div className="overflow-hidden rounded-2xl border border-white/10 bg-black/20 p-2">
                      <img
                        src="/suno-mobile-share-guide-1.jpeg"
                        alt="수노 모바일 노래 공유 버튼 위치"
                        className="mx-auto h-auto max-h-[360px] w-auto max-w-full rounded-xl object-contain"
                        loading="lazy"
                      />
                    </div>
                    <div className="overflow-hidden rounded-2xl border border-white/10 bg-black/20 p-2">
                      <img
                        src="/suno-mobile-share-guide-2.jpeg"
                        alt="수노 모바일 링크 복사 버튼 위치"
                        className="mx-auto h-auto max-h-[360px] w-auto max-w-full rounded-xl object-contain"
                        loading="lazy"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="mt-5 flex gap-2">
                <button
                  type="button"
                  onClick={() => window.open('https://suno.com/create', '_blank', 'noopener,noreferrer')}
                  className="flex h-11 flex-1 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.035] text-sm font-bold text-white transition-all hover:bg-white/[0.08]"
                >
                  SUNO 열기
                </button>
                <button
                  type="button"
                  onClick={requestGuideClose}
                  className="flex h-11 flex-1 items-center justify-center rounded-2xl bg-[#FF7A72] text-sm font-black text-white transition-all hover:bg-[#FF8C85]"
                >
                  확인
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}


const getAppliedKeywordChipClass = (typeOrKey: string, isRandom = false) => {
  const normalized = String(typeOrKey || '').toLowerCase();

  if (normalized.includes('genre') || normalized === 'subgenre') {
    return 'border-[#FF7A72]/25 bg-[#FF7A72]/10 text-[#FF7A72] shadow-[0_0_10px_rgba(255,122,114,0.08)]';
  }
  if (normalized.includes('style')) {
    return 'border-[#FF7A72]/20 bg-[#FF7A72]/8 text-[#FFC1BC] shadow-[0_0_10px_rgba(255,122,114,0.06)]';
  }
  if (normalized.includes('sound') || normalized.includes('instrument') || normalized.includes('point')) {
    return 'border-[#FF7A72]/20 bg-[#FF7A72]/8 text-[#FFC1BC] shadow-[0_0_10px_rgba(255,122,114,0.06)]';
  }
  if (normalized.includes('mood') || normalized.includes('atmosphere')) {
    return 'border-[#FF7A72]/22 bg-[#FF7A72]/10 text-[#FFC1BC] shadow-[0_0_10px_rgba(255,122,114,0.07)]';
  }
  if (normalized.includes('theme') || normalized.includes('topic')) {
    return 'border-[#FF7A72]/22 bg-[#FF7A72]/10 text-[#FFC1BC] shadow-[0_0_10px_rgba(255,122,114,0.07)]';
  }
  if (isRandom) {
    return 'border-[#FF7A72]/30 bg-[#FF7A72]/16 text-[#FF7A72] font-bold';
  }
  return 'border-white/10 bg-white/[0.04] text-white/72';
};

function getSongGenreValues(song: any): string[] {
  const detailGenreSection = resolveKeywordsForDisplay(song).find((section) => section.key === 'genre');
  const detailGenreValues = (detailGenreSection?.items ?? [])
    .map((item) => String(item.label || '').trim())
    .filter(Boolean);

  if (detailGenreValues.length > 0) {
    return detailGenreValues;
  }

  return song?.appliedKeywords?.genre ?? [];
}

function getSongMoodValues(song: any): string[] {
  return song?.appliedKeywords?.mood ?? [];
}

function getSongThemeValues(song: any): string[] {
  return song?.appliedKeywords?.theme ?? [];
}

function getSongSituationSummary(song: any): string {
  return song?.appliedKeywords?.situationSummary || song?.appliedKeywords?.situation?.summary || '';
}

function getSongStyleValues(song: any): string[] {
  return song?.appliedKeywords?.style ?? [];
}

function getSongInstrumentSoundValues(song: any): string[] {
  return song?.appliedKeywords?.instrumentSound ?? [];
}

function getSongSubGenreValues(song: any): string[] {
  return song?.appliedKeywords?.subGenre ?? song?.appliedKeywords?.subGenreIds ?? [];
}

function getTimestampMs(value: any): number {
  if (!value) return 0;

  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : 0;
  }

  if (typeof value?.toDate === 'function') {
    const ms = value.toDate().getTime();
    return Number.isFinite(ms) ? ms : 0;
  }

  if (typeof value?.seconds === 'number') {
    const millis = typeof value?.nanoseconds === 'number'
      ? value.seconds * 1000 + Math.floor(value.nanoseconds / 1_000_000)
      : value.seconds * 1000;
    return Number.isFinite(millis) ? millis : 0;
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }

  if (typeof value === 'string') {
    const ms = new Date(value).getTime();
    return Number.isFinite(ms) ? ms : 0;
  }

  return 0;
}

function getFavoriteDetailCreatedAt(song: any): string {
  const timestamp = song?.originalCreatedAtMs ?? song?.createdAtMs ?? song?.originalCreatedAt ?? song?.createdAt ?? song?.timestamp ?? song?.updatedAt;
  const ms = getTimestampMs(timestamp);
  if (!ms) return '';

  try {
    return new Date(ms).toLocaleString('ko-KR', {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit'
    });
  } catch {
    return '';
  }
}


function normalizeFavoriteCreatorId(value: any, ownerUid?: string | null): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) return '';
  if (text === 'SORIDRAW' || text === "SORIDRAW's Studio") return '';
  if (ownerUid && text === ownerUid) return '';
  if (!text.includes('@') && /^[A-Za-z0-9_-]{20,}$/.test(text)) return '';
  if (text.includes('@')) return text.split('@')[0] || '';
  return text;
}

function getFavoriteCreatorId(song: any, user?: User | null): string {
  const ownerUid = String(song?.ownerUid || song?.uid || user?.uid || '');
  const candidates = [
    song?.creatorDisplayId,
    song?.ownerNickname,
    song?.creatorNickname,
    song?.ownerName,
    song?.creatorName,
    song?.ownerDisplayName,
    song?.createdByName,
    song?.ownerEmail,
    song?.creatorEmail,
    user?.displayName,
    user?.email,
  ];
  for (const value of candidates) {
    const text = normalizeFavoriteCreatorId(value, ownerUid);
    if (text) return text;
  }
  return '';
}

function getFavoriteDetailCreator(song: any, user?: User | null): string {
  return getFavoriteCreatorId(song, user);
}

function makeTemporaryCreatorId(seed?: string | null): string {
  const source = String(seed || 'soridraw-user').trim() || 'soridraw-user';
  let hash = 0;
  for (let i = 0; i < source.length; i += 1) {
    hash = ((hash << 5) - hash + source.charCodeAt(i)) | 0;
  }
  const code = Math.abs(hash).toString(16).toUpperCase().padStart(7, '0').slice(0, 7);
  return `소리드로우${code}`;
}

function normalizeCreatorNickname(value: any, ownerUid?: string | null, ownerEmail?: string | null): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) return '';
  if (text === 'SORIDRAW' || text === "SORIDRAW's Studio") return '';
  if (/^소리드로우[0-9A-F]{7}$/i.test(text)) return text;
  if (ownerUid && text === ownerUid) return '';
  if (!text.includes('@') && /^[A-Za-z0-9_-]{20,}$/.test(text)) return '';
  if (text.includes('@')) return '';
  const emailLocal = typeof ownerEmail === 'string' ? ownerEmail.split('@')[0] : '';
  if (emailLocal && text.toLowerCase() === emailLocal.toLowerCase()) return '';
  return text;
}

function normalizeTrustedCreatorNickname(value: any, ownerUid?: string | null, ownerEmail?: string | null): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) return '';
  if (/^소리드로우[0-9A-F]{7}$/i.test(text)) return text;
  if (ownerUid && text === ownerUid) return '';
  if (!text.includes('@') && /^[A-Za-z0-9_-]{20,}$/.test(text)) return '';
  if (text.includes('@')) return '';
  const emailLocal = typeof ownerEmail === 'string' ? ownerEmail.split('@')[0] : '';
  if (emailLocal && text.toLowerCase() === emailLocal.toLowerCase()) return '';
  return text;
}

function getCreatorNicknameFromProfile(profile: any, user?: User | null): string {
  const ownerUid = user?.uid || profile?.uid || '';
  const ownerEmail = user?.email || profile?.email || '';
  const candidates = [
    profile?.nickname,
    user?.displayName,
    profile?.displayName,
    profile?.name,
  ];
  for (const value of candidates) {
    const text = normalizeTrustedCreatorNickname(value, ownerUid, ownerEmail);
    if (text) return text;
  }
  return makeTemporaryCreatorId(ownerUid || ownerEmail);
}

function getUserProfileDisplayName(profile: any, user?: User | null): string {
  const candidates = [
    profile?.nickname,
    profile?.displayName,
    profile?.name,
    user?.displayName,
    profile?.email,
    user?.email,
  ];
  for (const value of candidates) {
    const text = normalizeFavoriteCreatorId(value, user?.uid || profile?.uid || '');
    if (text) return text;
  }
  return '';
}

function getFavoriteStructureText(song: any): string {
  if (!song?.appliedKeywords) return '구조 정보 없음';

  if (song.appliedKeywords.songStructure === 'custom') {
    const custom = song.appliedKeywords.customStructure ?? [];
    if (custom.length === 0) return '구조 정보 없음';
    return custom.map((section: any) => {
      if (section.section === 'Instrumental' && (section.tags ?? []).length > 0) {
        return `${section.section}: ${(section.tags ?? [])[0]}`;
      }
      return `${section.section}${(section.tags ?? []).length > 0 ? ` (${(section.tags ?? []).join(', ')})` : ''}`;
    }).join(' → ');
  }

  if (song.appliedKeywords.songStructure === '1') {
    return '추천';
  }

  if (song.appliedKeywords.songStructure === '2') {
    return '안정형';
  }

  if (song.appliedKeywords.songStructure === '3') {
    return '실험형';
  }

  if (song.appliedKeywords.songStructure) {
    return '구조 정보 있음';
  }

  return '구조 정보 없음';
}

function inferForeignLyricTargetLanguage(text: string): string {
  const value = String(text || '').trim();
  if (!value) return 'English';

  if (/[ぁ-ゟ゠-ヿ]/.test(value)) return 'Japanese';
  if (/[一-鿿]/.test(value) && !/[ぁ-ゟ゠-ヿ]/.test(value)) return 'Chinese';
  if (/[가-힣]/.test(value) && !/[A-Za-zぁ-ゟ゠-ヿ一-鿿]/.test(value)) return 'English';
  if (/[А-Яа-яЁё]/.test(value)) return 'Russian';
  if (/[ก-๙]/.test(value)) return 'Thai';
  if (/[À-ÿ]/.test(value)) return 'the same foreign language as the existing foreign lyrics';
  return 'English';
}

function buildLyricContentOnlyTranslationTarget(targetLanguage: string): string {
  return `${targetLanguage}. Translate only the actual lyric content. Keep any section header line exactly unchanged, including bracketed or parenthesized labels such as [Intro], [Verse 1], [Chorus], (Intro), (Verse 1), and similar song-structure markers. Do not translate, rewrite, remove, or add section headers. Preserve all line breaks.`;
}

type FavoriteSunoLink = {
  url: string;
  title?: string | null;
  coverUrl?: string | null;
  durationSeconds?: number | null;
  durationText?: string | null;
  rank?: 1 | 2;
  updatedAt?: number;
  fetchedAt?: number;
};

type MusicNoteFolderMode = 'myNote' | 'sharedNote';
type MusicNoteFolder = { id: string; title: string; order?: number; isDefault?: boolean; createdAt?: number; updatedAt?: number };

const DEFAULT_MY_NOTE_FOLDERS: MusicNoteFolder[] = [
  { id: 'default', title: '기본', order: 1, isDefault: true },
  { id: '1', title: '1', order: 2 },
  { id: '2', title: '2', order: 3 },
  { id: '3', title: '3', order: 4 },
];

const DEFAULT_SHARED_NOTE_FOLDERS: MusicNoteFolder[] = [
  { id: 'default', title: '기본', order: 1, isDefault: true },
  { id: '1', title: '1', order: 2 },
  { id: '2', title: '2', order: 3 },
];

const normalizeMusicNoteFolders = (value: any, fallback: MusicNoteFolder[]): MusicNoteFolder[] => {
  const rawList = Array.isArray(value) ? value : [];
  // 저장된 폴더가 있으면 저장값을 기준으로 삼는다.
  // 그래야 기본 외 폴더(1, 2, 3)를 이름 변경/삭제했을 때 fallback이 다시 덮어쓰지 않는다.
  const defaultFolder = fallback.find((folder) => folder.id === 'default') || { id: 'default', title: '기본', order: 1, isDefault: true };
  const sourceList = rawList.length > 0 ? rawList : fallback;
  const sourceWithDefault = sourceList.some((folder) => folder?.id === 'default' || folder?.folderId === 'default')
    ? sourceList
    : [defaultFolder, ...sourceList];

  const merged = sourceWithDefault
    .filter((folder) => folder && typeof folder === 'object')
    .map((folder, index) => ({
      id: String(folder.id || folder.folderId || `folder-${index}`).trim(),
      title: String(folder.title || folder.name || '').trim(),
      order: Number.isFinite(Number(folder.order)) ? Number(folder.order) : index + 1,
      isDefault: Boolean(folder.isDefault || folder.id === 'default' || folder.folderId === 'default'),
      createdAt: Number.isFinite(Number(folder.createdAt)) ? Number(folder.createdAt) : undefined,
      updatedAt: Number.isFinite(Number(folder.updatedAt)) ? Number(folder.updatedAt) : undefined,
    }))
    .filter((folder) => folder.id && folder.title);

  const seen = new Set<string>();
  return merged
    .filter((folder) => {
      if (seen.has(folder.id)) return false;
      seen.add(folder.id);
      return true;
    })
    .sort((a, b) => {
      if (a.id === 'default') return -1;
      if (b.id === 'default') return 1;
      return (a.order || 999) - (b.order || 999);
    })
    .map((folder, index) => ({ ...folder, order: index + 1, isDefault: folder.id === 'default' || folder.isDefault }));
};

const getMusicNoteFolderIdFromSong = (song: any, mode: MusicNoteFolderMode): string => {
  if (!song) return '__unassigned__';
  const raw = mode === 'sharedNote'
    ? song.sharedNoteFolderId || song.sharedNoteFolder || song.noteSharedFolderId
    : song.noteFolderId || song.myNoteFolderId || song.favoriteFolderId || song.folderId;
  const normalized = String(raw || '').trim();
  if (normalized) return normalized;

  // 노트 스페이스에 저장된 곡을 마이 노트 기본 폴더로 자동 포함하지 않는다.
  // 사용자가 폴더 저장에서 직접 기본 폴더를 선택한 곡만 기본 폴더에 표시한다.
  return '__unassigned__';
};

// PREVIEW parity: My Note folder membership is a set of shortcuts.
const getMyNoteFolderIdsFromSong = (song: any): string[] => {
  if (!song) return [];
  // An explicit empty array means unassigned. Legacy songs without this array
  // retain their single folder without any read-time server migration.
  const storedIds = Array.isArray(song.noteFolderIds)
    ? song.noteFolderIds
    : Array.isArray(song.musicNoteFolderIds) ? song.musicNoteFolderIds : null;
  if (storedIds) {
    const ids = [...new Set<string>(storedIds.map((id: unknown) => String(id || '').trim()).filter(Boolean))];
    // An old single-folder client can still move the legacy primary. Merge it
    // without a destructive backfill; our own writes always keep both aligned.
    const primary = String(song.noteFolderId || '').trim();
    if (primary && !ids.includes(primary)) ids.push(primary);
    return ids;
  }
  const legacy = String(song.noteFolderId || song.myNoteFolderId || song.favoriteFolderId || song.folderId || '').trim();
  return legacy ? [legacy] : [];
};

const isFavoriteSoftRemoved = (song: any): boolean => Boolean(
  song?.favoriteRemoved === true
  || song?.saved === false
  || song?.favoriteRemovedAt
  || song?.unlikedAt
  || song?.unsavedAt
);

const isFavoriteInTrash = (song: any): boolean => Boolean(song?.hidden === true || song?.favoriteHidden === true || song?.deletedAt || song?.trashedAt);

const MUSIC_NOTE_TITLE_PATCH_KEYS = ['title', 'koreanTitle', 'englishTitle', 'displayGenre'];
const getFavoriteDocumentId = (song: any): string => String(song?.firestoreId || song?.id || '').trim();


type NoteVersionDialog =
  | { kind: 'save'; uid: string; id: string; slot: MusicNoteLyricSlot; fingerprint: string; parent: ParentNumber; letter: EditLetter; replace: boolean; afterSave?: () => void }
  | { kind: 'delete'; uid: string; id: string; slot: MusicNoteLyricSlot; fingerprint: string; key: VersionNodeKey }
  // 사용자가 직접 고르는 이전 기록 정리(48KB 한도로 저장·생성이 막힌 레거시 포함). pick → confirm 두 단계, 확정은 기존 단일 저장(W1)에 편승.
  | { kind: 'cleanup'; uid: string; id: string; slot: MusicNoteLyricSlot; fingerprint: string; stage: 'pick' | 'confirm'; picked: string[]; reason?: string }
  | { kind: 'leave'; proceed: () => void };

export default function FavoritesPage({ 
  favorites, 
  toggleFavorite, 
  updateFavorite,
  clearAllFavorites,
  unlockAllFavorites,
  lockAllFavorites,
  user,
  onHover,
  hoveredItem,
  onLongPressStart,
  onLongPressEnd,
  isFavoritesLoading = false,
  hasMoreFavorites = false,
  isLoadingMoreFavorites = false,
  onLoadMoreFavorites,
  onServerSearchFavorites,
  onManualSyncFavorites,
  onLogin,
  showMusicApiGeneration = true,
}: { 
  favorites: any[]; 
  toggleFavorite: (song: any) => void | Promise<void>; 
  updateFavorite: (id: string, updates: Record<string, any>, lyricExpectedFingerprint?: string, sourceForTitleEdit?: Record<string,any>, fenceAttempt?: MusicNoteFenceAttempt, titleRevisionBase?: number) => void | Record<string, any> | Promise<void | Record<string, any>>;
  clearAllFavorites: () => void;
  unlockAllFavorites: () => void;
  lockAllFavorites: () => void;
  user: User | null;
  onHover: (item: { id: string; label: string; labelKo?: string; description: string; descriptionKo?: string; _ts?: number } | null) => void;
  hoveredItem: { id: string; label: string; labelKo?: string; description: string; descriptionKo?: string; _ts?: number } | null;
  onLongPressStart: (item: { id: string; label: string; labelKo?: string; description: string; descriptionKo?: string }) => void;
  onLongPressEnd: () => void;
  isFavoritesLoading?: boolean;
  hasMoreFavorites?: boolean;
  isLoadingMoreFavorites?: boolean;
  onLoadMoreFavorites?: () => Promise<void> | void;
  onServerSearchFavorites?: (searchText: string) => Promise<any[]>;
  onManualSyncFavorites?: () => Promise<{ ok: boolean; limited?: boolean; message?: string }>;
  onLogin?: () => void;
  showMusicApiGeneration?: boolean;
}) {
  const [selectedSong, setSelectedSong] = useState<any | null>(null);
  const noteLyricSelectedRef=useRef<any>(null);
  noteLyricSelectedRef.current=selectedSong;
  const [,setNoteLyricCursors]=useState<Record<string,string>>({});
  const noteLyricCursorsRef=useRef<Record<string,string>>({});
  const noteLyricBusyRef=useRef(false);
  const noteLyricConflictRef=useRef<string|null>(null);
  const detailDraftStorageConflictsRef = useRef(new Set<string>());
  const [noteLyricBusy,setNoteLyricBusy]=useState<{id:string;slot:MusicNoteLyricSlot;first:boolean}|null>(null);
  const [noteLyricPicker,setNoteLyricPicker]=useState<{id:string;slot:MusicNoteLyricSlot}|null>(null);
  // #1603 플로팅 버전 도크: 저장 위치(A/B/C) 선택·확인창·미저장 이탈 가드(모두 이 기기 화면 상태 — 확인 전 쓰기/API 0).
  const [noteEditLetter,setNoteEditLetter]=useState<EditLetter|null>(null);
  const [noteDockAttention,setNoteDockAttention]=useState(0);
  // 비동기 추가생성 완료 알림(화면 상태만): 같은 곡·카드를 보고 있을 때만 도크가 흔들린다.
  const [noteLyricNotify,setNoteLyricNotify]=useState<{uid:string;id:string;slot:MusicNoteLyricSlot;key:VersionNodeKey;token:number}|null>(null);
  const noteLyricNotifyTokenRef=useRef(0);
  const [noteVersionDialog,setNoteVersionDialog]=useState<NoteVersionDialog|null>(null);
  const noteVersionSubmitRef=useRef(false);
  const noteLyricDirtyRef=useRef(false);
  const [noteLyricFailure,setNoteLyricFailure]=useState<{uid:string;id:string;request:number;slot:MusicNoteLyricSlot;message:string}|null>(null);
  const noteLyricEditorRef=useRef<{source:any;slot:MusicNoteLyricSlot;visible:{id:string|null;lang:string;text:string;title:string};initialText:string;key:string;request:number;parent:ParentNumber}|null>(null);
  const noteLyricRemotePendingRef=useRef<{uid:string;id:string;version:number}|null>(null);
  const noteLyricRemoteSeenRef=useRef<Record<string,number>>({});
  const [noteLyricRemoteTick,setNoteLyricRemoteTick]=useState(0);
  const [isFavoriteDetailOpening, setIsFavoriteDetailOpening] = useState(false);
  const favoriteDetailOpenRequestRef = useRef(0);
  const favoriteDetailOwnerRef = useRef(user?.uid);

  useEffect(() => {
    if (favoriteDetailOwnerRef.current === user?.uid) return;
    favoriteDetailOwnerRef.current = user?.uid;
    favoriteDetailOpenRequestRef.current += 1;
    setIsFavoriteDetailOpening(false);
    setSelectedSong(null);
    noteLyricCursorsRef.current={};setNoteLyricCursors({});
    noteLyricSelectedRef.current=null;noteLyricEditorRef.current=null;noteLyricRemotePendingRef.current=null;setNoteLyricPicker(null);setNoteLyricFailure(null);
  }, [user?.uid]);
  const musicNotePageRootRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const root = musicNotePageRootRef.current;
    if (!root) return;
    return attachSoridrawResponsiveContract(root);
  }, []);
  const [studioWorkspaceHeroHost, setStudioWorkspaceHeroHost] = useState<HTMLElement | null>(null);
  const isStudioDesktopViewport = useMediaQuery('(min-width: 1100px)');

  // Resolve the Studio result-pane portal before paint to avoid a transient
  // inline Music Note header and the subsequent layout jump on route entry.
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

  const [sharedMusicNoteSongs, setSharedMusicNoteSongs] = useState<any[]>([]);
  const [isMusicNoteSharedView, setIsMusicNoteSharedView] = useState(false);
  const [sharedMusicNoteLoading, setSharedMusicNoteLoading] = useState(false);
  const [sharedMusicNoteError, setSharedMusicNoteError] = useState(false);
  const [sharedMusicNoteTitle, setSharedMusicNoteTitle] = useState('공유 뮤직노트');
  const [showMusicNoteKakaoWarning, setShowMusicNoteKakaoWarning] = useState(false);
  const [musicNoteShareInfo, setMusicNoteShareInfo] = useState<{ songs: any[]; mode: 'default' | 'pc-panel'; shareId?: string; isPublic?: boolean } | null>(null);
  const [musicNoteShareBusy, setMusicNoteShareBusy] = useState(false);
  const musicNoteShareBusyRef = useRef(false);
  const isKakaoInAppBrowser = /KAKAOTALK/i.test(navigator.userAgent || '');
  const musicNoteShareParam = new URLSearchParams(window.location.search).get('note');
  const isMusicNoteShareRoute = Boolean(musicNoteShareParam);
  const [searchQuery, setSearchQuery] = useState(readMusicNoteSearchSession);
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const musicNoteSearchInputRef = useRef<HTMLInputElement | null>(null);
  const [isMusicNoteSearchCollapsed, setIsMusicNoteSearchCollapsed] = useState(false);
  // A non-empty query owns one same-URL entry, so Back clears the search first.
  const musicNoteSearchBackArmedRef = useRef(false);
  const musicNoteSearchBackReleaseRef = useRef(false);
  const musicNoteSearchBackLocationRef = useRef<{ href: string; overlay?: string } | null>(null);
  const releaseMusicNoteSearchBack = () => {
    const entry = musicNoteSearchBackLocationRef.current;
    const state = window.history.state;
    if (musicNoteSearchBackArmedRef.current && entry?.href === window.location.href
      && state?.soridrawSearchDraft === 'music-note'
      && !state.soridrawFilterPopup && state.favoritesOverlay === entry.overlay) {
      musicNoteSearchBackReleaseRef.current = true;
      window.history.back();
    }
    musicNoteSearchBackArmedRef.current = false;
    musicNoteSearchBackLocationRef.current = null;
  };
  const armMusicNoteSearchBack = () => {
    if (musicNoteSearchBackArmedRef.current) return;
    if (window.history.state?.soridrawSearchDraft !== 'music-note') {
      window.history.pushState(
        { ...window.history.state, soridrawSearchDraft: 'music-note' },
        '', window.location.href,
      );
    }
    musicNoteSearchBackArmedRef.current = true;
    musicNoteSearchBackLocationRef.current = {
      href: window.location.href,
      overlay: window.history.state?.favoritesOverlay,
    };
  };
  const changeMusicNoteSearch = (value: string) => {
    setSearchQuery(value);
    if (!value.trim()) {
      releaseMusicNoteSearchBack();
      return;
    }
    armMusicNoteSearchBack();
  };
  useEffect(() => {
    const onSearchBack = (event: PopStateEvent) => {
      if (musicNoteSearchBackReleaseRef.current) {
        musicNoteSearchBackReleaseRef.current = false;
        event.stopImmediatePropagation();
        return;
      }
      if (sortPopupBackArmedRef.current || !musicNoteSearchBackArmedRef.current
        || window.history.state?.soridrawSearchDraft === 'music-note') return;
      musicNoteSearchBackArmedRef.current = false;
      musicNoteSearchBackLocationRef.current = null;
      setSearchQuery('');
      setIsMusicNoteSearchCollapsed(false);
      setIsSearchFocused(false);
      musicNoteSearchInputRef.current?.blur();
      event.stopImmediatePropagation();
    };
    window.addEventListener('popstate', onSearchBack, true);
    return () => {
      window.removeEventListener('popstate', onSearchBack, true);
      releaseMusicNoteSearchBack();
    };
  }, []);
  // The query itself remains the single filter authority; folding is visual only.
  const collapseMusicNoteSearchAfterAction = () => {
    if (!searchQuery.trim()) return;
    if (musicNotePageRootRef.current?.dataset.soridrawResponsiveMode !== 'mobile') return;
    setIsMusicNoteSearchCollapsed(true);
    setIsSearchFocused(false);
    musicNoteSearchInputRef.current?.blur();
  };
  const expandMusicNoteSearch = () => {
    setIsMusicNoteSearchCollapsed(false);
    window.requestAnimationFrame(() => musicNoteSearchInputRef.current?.focus());
  };
  const clearMusicNoteSearch = () => {
    setSearchQuery('');
    setIsMusicNoteSearchCollapsed(false);
    setIsSearchFocused(false);
    musicNoteSearchInputRef.current?.blur();
    releaseMusicNoteSearchBack();
  };
  const [serverSearchFavorites, setServerSearchFavorites] = useState<any[]>([]);
  const [isServerSearchLoading, setIsServerSearchLoading] = useState(false);
  const [isManualSyncingFavorites, setIsManualSyncingFavorites] = useState(false);
  const [isManualSyncUsedToday, setIsManualSyncUsedToday] = useState(false);
  const serverSearchQueriesRef = useRef<Set<string>>(new Set());
  const serverSearchRunIdRef = useRef(0);
  const [musicNoteViewMode, setMusicNoteViewMode] = useState<'noteSpace' | 'myNote' | 'sharedNote'>('noteSpace');
  const baseFavoriteSource = isMusicNoteSharedView ? sharedMusicNoteSongs : favorites;
  const hasActiveFavoritesSearch = Boolean(deferredSearchQuery.trim());
  // Checkbox / folder-picker state must not rebuild search result objects
  // while the source list and the text-search mode are unchanged.
  const activeFavoriteSource = React.useMemo(
    () => !isMusicNoteSharedView && hasActiveFavoritesSearch
      ? mergeMusicNoteSearchSource(
          baseFavoriteSource.map(song => favoritesStore.getMusicNoteTitleSource(song)),
          serverSearchFavorites,
        ).map(song => favoritesStore.applyMusicNoteTitleDraft(song))
      : baseFavoriteSource,
    [baseFavoriteSource, serverSearchFavorites, isMusicNoteSharedView, hasActiveFavoritesSearch],
  );
  const [creatorNameByUid, setCreatorNameByUid] = useState<Record<string, string>>({});
  const isSharedMusicNoteItem = (song: any) => Boolean(
    song?.sharedReadOnly
    || song?.isSharedMusicNote
    || song?.sourceType === 'shared_music_note'
    || song?.sharedNoteShareId
    || song?.sharedNoteFolderId
  );
  const shouldHideSunoUrlControls = (song: any) => Boolean(isMusicNoteSharedView || isSharedMusicNoteItem(song) || musicNoteViewMode === 'sharedNote');
  const isSelectedSongReadOnly = Boolean(isFavoriteDetailOpening || selectedSong?.__catalogSummary || isMusicNoteSharedView || isSharedMusicNoteItem(selectedSong) || musicNoteViewMode === 'sharedNote');
  const [myNoteFolders, setMyNoteFolders] = useState<MusicNoteFolder[]>(DEFAULT_MY_NOTE_FOLDERS);
  const [sharedNoteFolders, setSharedNoteFolders] = useState<MusicNoteFolder[]>(DEFAULT_SHARED_NOTE_FOLDERS);
  const [selectedMyNoteFolderId, setSelectedMyNoteFolderId] = useState('default');
  const [selectedSharedNoteFolderId, setSelectedSharedNoteFolderId] = useState('default');
  const [musicNoteFolderPicker, setMusicNoteFolderPicker] = useState<{ mode: MusicNoteFolderMode; songIds: string[] } | null>(null);
  const [musicNoteFolderCreateTitle, setMusicNoteFolderCreateTitle] = useState<string | null>(null);
  const [musicNoteFolderTargetId, setMusicNoteFolderTargetId] = useState<string | null>(null);
  const [musicNoteFolderTargetIds, setMusicNoteFolderTargetIds] = useState<string[]>([]);
  const [musicNoteFolderInitialIds, setMusicNoteFolderInitialIds] = useState<string[]>([]);
  const folderPickerBusyRef = useRef(false);
  const [folderPickerBusy, setFolderPickerBusy] = useState(false);
  const [musicNoteFolderRenameArgs, setMusicNoteFolderRenameArgs] = useState<{ mode: MusicNoteFolderMode; folder: MusicNoteFolder; newTitle: string; isCreate?: boolean } | null>(null);
  const folderCreateBusyRef = useRef(false);
  const folderDeleteBusyRef = useRef(false);
  const [mobileNoteEditKey, setMobileNoteEditKey] = useState<string | null>(null);
  useEffect(() => {
    const onOutsideFolderTap = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest('.soridraw-musicnote-folder-button')) return;
      setMobileNoteEditKey(null);
    };
    document.addEventListener('pointerdown', onOutsideFolderTap, true);
    return () => document.removeEventListener('pointerdown', onOutsideFolderTap, true);
  }, []);
  const [musicNoteFolderDeleteArgs, setMusicNoteFolderDeleteArgs] = useState<{ mode: MusicNoteFolderMode; folder: MusicNoteFolder } | null>(null);
  const musicNoteFolderDeleteReady = musicNoteFolderDeleteArgs !== null;
  const [musicNoteFolderDragging, setMusicNoteFolderDragging] = useState<{ mode: MusicNoteFolderMode; folderId: string } | null>(null);
  const musicNoteFolderButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const musicNoteFolderBarRefs = useRef<Record<MusicNoteFolderMode, HTMLDivElement | null>>({ myNote: null, sharedNote: null });
  const newlyCreatedMusicNoteFolderRevealRef = useRef<{ mode: MusicNoteFolderMode; id: string } | null>(null);
  useLayoutEffect(() => {
    const pending = newlyCreatedMusicNoteFolderRevealRef.current;
    if (!pending || musicNoteViewMode !== pending.mode) return;
    const folders = pending.mode === 'sharedNote' ? sharedNoteFolders : myNoteFolders;
    if (!folders.some(folder => folder.id === pending.id)) return;
    const container = musicNoteFolderBarRefs.current[pending.mode];
    const button = musicNoteFolderButtonRefs.current[`${pending.mode}:${pending.id}`];
    if (!container || !button) return;
    // Reveal only the new folder in its own horizontal rail (not the page).
    newlyCreatedMusicNoteFolderRevealRef.current = null;
    const delta = button.getBoundingClientRect().right - container.getBoundingClientRect().right + 12;
    if (delta > 0) container.scrollTo({ left: container.scrollLeft + delta, behavior: 'smooth' });
  }, [musicNoteViewMode, myNoteFolders, sharedNoteFolders]);
  const musicNoteFolderPressTimerRef = useRef<number | null>(null);
  const musicNoteFolderEditHistoryRef = useRef(false);
  const musicNoteFolderDragRef = useRef<{
    mode: MusicNoteFolderMode;
    folderId: string;
    pointerId: number;
    startX: number;
    startY: number;
    active: boolean;
    moved: boolean;
    originalIds: string;
    target?: HTMLButtonElement | null;
    windowMoveHandler?: (event: PointerEvent) => void;
    windowEndHandler?: (event: PointerEvent) => void;
    windowTouchMoveHandler?: (event: TouchEvent) => void;
    windowTouchEndHandler?: (event: TouchEvent) => void;
  } | null>(null);
  const musicNoteFolderSuppressClickRef = useRef<string | null>(null);
  const myNoteFoldersRef = useRef<MusicNoteFolder[]>(DEFAULT_MY_NOTE_FOLDERS);
  const sharedNoteFoldersRef = useRef<MusicNoteFolder[]>(DEFAULT_SHARED_NOTE_FOLDERS);
  const [musicNoteListFilter, setMusicNoteListFilter] = useState<
    'all' | 'latest' | 'oldest' | 'liked' | 'locked' | 'public' | 'url' | 'trash'
  >('all');
  const favoriteTrashView = musicNoteListFilter === 'trash';
  const [showSortPopup, setShowSortPopup] = useState(false);
  const [visibleCount, setVisibleCountState] = useState(() => Math.max(MUSIC_NOTE_VISIBLE_BATCH_SIZE, musicNoteVisibleCountMemory));
  const setVisibleCount = (value: number | ((prev: number) => number)) => {
    setVisibleCountState((prev) => {
      const nextValue = typeof value === 'function' ? (value as (prev: number) => number)(prev) : value;
      const safeValue = Math.max(MUSIC_NOTE_VISIBLE_BATCH_SIZE, nextValue);
      musicNoteVisibleCountMemory = safeValue;
      return safeValue;
    });
  };
  const resetVisibleCount = () => setVisibleCount(MUSIC_NOTE_VISIBLE_BATCH_SIZE);
  const sortPopupBackArmedRef = useRef(false);
  const sortPopupBackReleaseRef = useRef(false);
  const sortPopupRef = useRef<HTMLDivElement>(null);
  const [copiedType, setCopiedType] = useState<string | null>(null);
  // Display-only cue projection; never fed back to editing, saving or generation.
  const [noteLyricCardCues,setNoteLyricCardCues]=useState({korean:true,english:true});
  const noteCueLyrics=(song:any,slot:'korean'|'english',text:string)=>projectLyricCues(normalizeFavoriteLyricsForDisplay(text),noteLyricCardCues[musicNoteLyricDisplaySlots(song)[0]===slot?'korean':'english'],lyricCueCustomSectionNames(song?.appliedKeywords?.customStructure),musicNoteLyricSlots(song)[slot].lang);
  const [favoriteMemoDrafts, setFavoriteMemoDrafts] = useState<Record<string, string>>({});
  const [favoriteMemoSavingIds, setFavoriteMemoSavingIds] = useState<Record<string, boolean>>({});
  const [favoriteMemoExpanded, setFavoriteMemoExpanded] = useState(false);
  const [favoriteToastMessage, setFavoriteToastMessage] = useState<string | null>(null);
  const favoriteToastTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [isEditing, setEditingState] = useState(false);
  const isEditingRef = useRef(false);
  const setIsEditing = (editing: boolean) => {
    isEditingRef.current = editing;
    setEditingState(editing);
  };
  const [isSyncEnabled, setIsSyncEnabled] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [originalLyricsKo, setOriginalLyricsKo] = useState('');
  const [originalLyricsEn, setOriginalLyricsEn] = useState('');
  const [originalTitle, setOriginalTitle] = useState('');
  const popupOpenedSongIdRef = useRef<string | null>(null);
  const activeFavoriteEditorSongIdRef = useRef<string | null>(null);
  const favoriteEditorReadySongIdRef = useRef<string | null>(null);
  const skipNextFavoriteDraftSaveRef = useRef(false);
  const [isInfoExpanded, setIsInfoExpanded] = useState(false);
  const [activeEditSection, setActiveEditSection] = useState<'title' | 'lyrics-ko' | 'lyrics-en' | 'prompt' | null>(null);
  const [showFavoriteMusicApiModal, setShowFavoriteMusicApiModal] = useState(false);
  const [isFavoriteMusicApiGenerating, setIsFavoriteMusicApiGenerating] = useState(false);
  const [favoriteMusicApiMessage, setFavoriteMusicApiMessage] = useState<string | null>(null);
  const [isFavoriteMusicApiSectionExpanded, setIsFavoriteMusicApiSectionExpanded] = useState(false);
  const [hasFavoriteSunoApiKey, setHasFavoriteSunoApiKey] = useState<boolean>(() => getCachedSunoApiStatus(user?.uid));
  const [foreignTargetLanguage, setForeignTargetLanguage] = useState<string>('English');
  const [editedTitle, setEditedTitle] = useState('');
  const [editedTitleGenre, setEditedTitleGenre] = useState('');
  const [editedKoreanTitle, setEditedKoreanTitle] = useState('');
  const [editedEnglishTitle, setEditedEnglishTitle] = useState('');
  const [originalTitleGenre, setOriginalTitleGenre] = useState('');
  const [originalKoreanTitle, setOriginalKoreanTitle] = useState('');
  const [originalEnglishTitle, setOriginalEnglishTitle] = useState('');
  const [editedKoreanLyrics, setEditedKoreanLyrics] = useState('');
  const [editedEnglishLyrics, setEditedEnglishLyrics] = useState('');
  const [originalPrompt, setOriginalPrompt] = useState('');
  const [editedPrompt, setEditedPrompt] = useState('');
  const [sunoUrlEditorSong, setSunoUrlEditorSong] = useState<any | null>(null);
  const [sunoUrlInputs, setSunoUrlInputs] = useState<[string, string]>(['', '']);
  const [sunoUrlMainIndex, setSunoUrlMainIndex] = useState<0 | 1>(0);
  const [sunoUrlError, setSunoUrlError] = useState('');
  const [sunoUrlSaveStatus, setSunoUrlSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const sunoUrlSaveResetTimerRef = useRef<number | null>(null);
  const [detailSunoUrlInputs, setDetailSunoUrlInputs] = useState<[string, string]>(['', '']);
  const [detailSunoUrlMainIndex, setDetailSunoUrlMainIndex] = useState<0 | 1>(0);
  const [detailSunoUrlError, setDetailSunoUrlError] = useState('');
  const [detailSunoUrlSaveStatus, setDetailSunoUrlSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const detailSunoUrlSaveResetTimerRef = useRef<number | null>(null);
  const detailScrollContainerRef = useRef<HTMLDivElement | null>(null);
  const detailSunoUrlSectionRef = useRef<HTMLElement | null>(null);
  const pendingDetailSunoUrlScrollRef = useRef(false);
  const [isDetailSunoUrlHighlighted, setIsDetailSunoUrlHighlighted] = useState(false);

  useEffect(() => {
    let isCancelled = false;
    setHasFavoriteSunoApiKey(getCachedSunoApiStatus(user?.uid));
    fetchFavoriteSunoApiKeyStatus(user).then((hasKey) => {
      if (!isCancelled) setHasFavoriteSunoApiKey(hasKey);
    });
    return () => {
      isCancelled = true;
    };
  }, [user]);

  // 제목/장르 표시 정규화
  const getDisplaySubGenre = (song: any): string => {
    const displayOverride = String(song?.displayGenre || song?.titleGenre || '')
      .replace(/^\[|\]$/g, '')
      .replace(/^['"]+|['"]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    return displayOverride || getResolvedGenre(song);
  };

  const parseLegacyTitles = (song: any): { korean: string; english: string } => {
    const rawTitle = String(song?.title || '').trim();

    if (!rawTitle) {
      return { korean: '', english: '' };
    }

    const cleaned = rawTitle.replace(/^(\[[^\]]+\]\s*)+/g, '');

    const pipeParts = cleaned
      .split(/[|│]/)
      .map((v: string) => v.trim().replace(/^['"]|['"]$/g, ''))
      .filter(Boolean);

    if (pipeParts.length >= 2) {
      const first = pipeParts[0];
      const second = pipeParts[1];
      const firstHasKorean = /[가-힣]/.test(first);
      const secondHasKorean = /[가-힣]/.test(second);

      if (firstHasKorean && !secondHasKorean) {
        return { korean: first, english: second };
      }

      if (!firstHasKorean && secondHasKorean) {
        return { korean: second, english: first };
      }

      return { korean: first, english: second };
    }

    const quotedParts = [...cleaned.matchAll(/'([^']+)'|\"([^\"]+)\"/g)]
      .map((match) => (match[1] || match[2] || '').trim())
      .filter(Boolean);

    if (quotedParts.length >= 2) {
      const first = quotedParts[0];
      const second = quotedParts[1];
      const firstHasKorean = /[가-힣]/.test(first);
      const secondHasKorean = /[가-힣]/.test(second);

      if (firstHasKorean && !secondHasKorean) {
        return { korean: first, english: second };
      }

      if (!firstHasKorean && secondHasKorean) {
        return { korean: second, english: first };
      }

      return { korean: first, english: second };
    }

    const single = cleaned.replace(/^['"]|['"]$/g, '').trim();
    if (/[가-힣]/.test(single)) {
      return { korean: single, english: '' };
    }

    return { korean: '', english: single };
  };

  const getNormalizedTitles = (song: any) => {
    const legacy = parseLegacyTitles(song);

    return {
      korean: String(song?.koreanTitle || '').trim() || legacy.korean,
      english: String(song?.englishTitle || '').trim() || legacy.english,
    };
  };

  const cleanTitlePart = (value: any): string => {
    return String(value || '')
      .replace(/^\[[^\]]+\]\s*/, '')
      .trim()
      .replace(/^['"]+|['"]+$/g, '')
      .trim();
  };

  const normalizeTitlePartForCompare = (value: any): string => cleanTitlePart(value)
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[^0-9a-zA-Zㄱ-ㅎㅏ-ㅣ가-힣\s-]/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const areTitlePartsSame = (a: any, b: any): boolean => {
    const first = normalizeTitlePartForCompare(a);
    const second = normalizeTitlePartForCompare(b);
    return Boolean(first && second && first === second);
  };

  const cleanTitlePair = (korean: any, foreign: any): { korean: string; foreign: string } => {
    const ko = cleanTitlePart(korean);
    const secondary = cleanTitlePart(foreign);
    if (ko && secondary && areTitlePartsSame(ko, secondary)) {
      return { korean: ko, foreign: '' };
    }
    return { korean: ko, foreign: secondary };
  };

  const cleanEditableTitleGenre = (value: any): string => {
    return String(value || '')
      .replace(/^\[|\]$/g, '')
      .replace(/^['"]+|['"]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  };

  const composeFavoriteEditedTitle = (korean: any, english: any): string => {
    const { korean: ko, foreign } = cleanTitlePair(korean, english);

    if (ko && foreign) return `${ko} | ${foreign}`;
    return ko || foreign || 'Untitled';
  };

  const getEditableFavoriteTitleGenre = (song: any): string => cleanEditableTitleGenre(song?.displayGenre || song?.titleGenre || getDisplaySubGenre(song));

  const formatPlainTitlePart = (value: any): string => cleanTitlePart(value) || 'Untitled';

  const getCombinedFavoriteTitle = (song: any): string => {
    const genre = getDisplaySubGenre(song);
    const genreLabel = genre ? `[${genre}] ` : '';
    const { korean, english } = getNormalizedTitles(song);
    const { korean: ko, foreign } = cleanTitlePair(korean, english);

    if (ko && foreign) {
      return `${genreLabel}${formatPlainTitlePart(ko)} | ${formatPlainTitlePart(foreign)}`;
    }

    return `${genreLabel}${formatPlainTitlePart(ko || foreign || 'Untitled')}`;
  };

  const getFavoriteKoreanTitle = (song: any): string => {
    const { korean, english } = getNormalizedTitles(song);
    return formatPlainTitlePart(korean || english || 'Untitled');
  };

  const getFavoriteEnglishTitle = (song: any): string => {
    const { korean, english } = getNormalizedTitles(song);
    return formatPlainTitlePart(english || korean || 'Untitled');
  };

  // 1. 보관함 목록 카드 제목 렌더 (1줄 형식)
  const renderFavoriteListTitle = (song: any) => {
    const titleText = getCombinedFavoriteTitle(song);
    return (
      <div className="text-center font-bold">
        {getCombinedFavoriteTitle(song)}
      </div>
    );
  };

  // 2. 보관함 상세 팝업 제목 렌더 (2줄 형식 + 상시 노출 복사 버튼)
  const renderFavoriteDetailTitles = (song: any) => {
    const koLine = getFavoriteKoreanTitle(song);
    const enLine = getFavoriteEnglishTitle(song);

    const DetailActionCopyBtn = ({
      text,
      type,
      label,
    }: {
      text: string;
      type: string;
      label: string;
    }) => (
      <button
        onClick={(e) => {
          e.stopPropagation();
          copyToClipboard(text, type);
        }}
        onMouseEnter={() =>
          onHover({
            id: `copy-${type}`,
            label: `${label} 제목 복사`,
            description: `${label} 제목 한 줄을 복사합니다.`,
          })
        }
        onMouseLeave={() => {
          onHover(null);
          onLongPressEnd();
        }}
        onTouchStart={() =>
          onLongPressStart({
            id: `copy-${type}`,
            label: `${label} 제목 복사`,
            description: `${label} 제목 한 줄을 복사합니다.`,
          })
        }
        onTouchEnd={onLongPressEnd}
        className="inline-flex items-center gap-1.5 p-1 px-2 rounded-md bg-[var(--bg-secondary)] hover:bg-[var(--hover-bg)] text-[var(--text-primary)] transition-all shrink-0 active:scale-95 border border-black/20 ml-2 shadow-sm"
      >
        {copiedType === type ? (
          <Check className="w-3.5 h-3.5 text-green-500" />
        ) : (
          <Copy className="w-3.5 h-3.5 opacity-60" />
        )}
        <span className="text-[10px] font-bold opacity-70">{label}</span>
      </button>
    );

    return (
      <div className="relative w-full flex items-center justify-center min-h-[80px] md:min-h-[100px]">
        {/* 중앙 제목 영역 */}
        <div className="flex flex-col items-center justify-center gap-2 px-10 md:px-14 w-full overflow-hidden">
          <h2 className="text-[17px] md:text-[22px] font-bold text-[var(--text-primary)] leading-tight text-center break-keep">
            {koLine}
          </h2>
          {enLine && !areTitlePartsSame(enLine, koLine) && (
            <h2 className="text-[13px] md:text-[16px] font-bold text-[var(--text-primary)]/70 leading-tight text-center whitespace-nowrap overflow-hidden text-ellipsis w-full max-w-full">
              {enLine}
            </h2>
          )}
        </div>

        {/* 우측 복사 버튼 그룹 - 세로 1열 고정 */}
        <div className="absolute right-0 top-1/2 -translate-y-1/2 flex flex-col gap-2 z-10">
          <DetailActionCopyBtn text={getFavoriteTitleCopyWithGenre(song, 'ko')} type="title-ko" label="KO" />
          {enLine && !areTitlePartsSame(enLine, koLine) && (
            <DetailActionCopyBtn text={getFavoriteTitleCopyWithGenre(song, 'en')} type="title-en" label="EN" />
          )}
        </div>
      </div>
    );
  };
      const getCombinedFavoriteCopyText = (song: any): string => {
        const genre = getDisplaySubGenre(song);
        const genreLabel = genre ? `[${genre}] ` : '';
        const { korean, english } = getNormalizedTitles(song);
        const { korean: ko, foreign } = cleanTitlePair(korean, english);

        if (ko && foreign) {
          return `${genreLabel}${ko} | ${foreign}`.trim();
        }

        const fallback = cleanTitlePart(ko || foreign || song?.title || 'Untitled');
        if (fallback.includes('|') || fallback.includes('│')) {
          const parts = fallback.split(/[|│]/).map(cleanTitlePart).filter(Boolean);
          if (parts.length >= 2) {
            const { korean: first, foreign: second } = cleanTitlePair(parts[0], parts[1]);
            const combined = first && second ? `${first} | ${second}` : first || second || parts[0];
            return `${genreLabel}${combined}`.trim();
          }
          if (parts.length === 1) return `${genreLabel}${parts[0]}`.trim();
        }

        return `${genreLabel}${fallback || 'Untitled'}`.trim();
      };

      const getFavoriteTitleCopyWithGenre = (song: any, language: 'ko' | 'en'): string => {
        const genre = getDisplaySubGenre(song);
        const genreLabel = genre ? `[${genre}] ` : '';
        const title = language === 'ko' ? getFavoriteKoreanTitle(song) : getFavoriteEnglishTitle(song);
        return `${genreLabel}${title}`.trim();
      };
      
  const titleEditHasChanged = Boolean(selectedSong && (
    cleanEditableTitleGenre(editedTitleGenre) !== cleanEditableTitleGenre(originalTitleGenre) ||
    cleanTitlePart(editedKoreanTitle) !== cleanTitlePart(originalKoreanTitle) ||
    cleanTitlePart(editedEnglishTitle) !== cleanTitlePart(originalEnglishTitle)
  ));

  const isModified = selectedSong && (
    titleEditHasChanged ||
    editedKoreanLyrics !== originalLyricsKo ||
    editedEnglishLyrics !== originalLyricsEn ||
    editedPrompt !== originalPrompt
  );
  const isTitleEditChanged = titleEditHasChanged;
  const isKoreanLyricsEditChanged = Boolean(selectedSong && editedKoreanLyrics !== (noteLyricEditorRef.current?.slot==='korean'?noteLyricEditorRef.current.initialText:originalLyricsKo));
  const isForeignLyricsEditChanged = Boolean(selectedSong && editedEnglishLyrics !== (noteLyricEditorRef.current?.slot==='english'?noteLyricEditorRef.current.initialText:originalLyricsEn));
  const isPromptEditChanged = Boolean(selectedSong && editedPrompt !== originalPrompt);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(0); // 0: none, 1: warning, 2: execute
  const [confirmUnlockAll, setConfirmUnlockAll] = useState(0);
  const [confirmLockAll, setConfirmLockAll] = useState(0);
  const [musicNoteDeleteDialog, setMusicNoteDeleteDialog] = useState<{
    songs: any[];
    after: 'selection' | 'detail' | 'none';
    permanent: boolean;
    uid: string;
    view: typeof musicNoteViewMode;
    folderId: string;
  } | null>(null);
  const [musicNoteDeleteBusy, setMusicNoteDeleteBusy] = useState(false);
  const musicNoteDeleteBusyRef = useRef(false);
  // #1603: "가사 다시 생성" 확인 팝업. 열 때의 대상(곡·카드·언어·가사 지문)을 고정하고, 확인 시점에 다시 검증한다.
  const [noteLyricRegenDialog, setNoteLyricRegenDialog] = useState<{ uid: string; id: string; slot: MusicNoteLyricSlot; lang: string; label: string; fingerprint: string; free: GenerationNumber | null; choice: GenerationNumber | null; provisional: boolean } | null>(null);
  const noteLyricRegenSubmitRef = useRef(false);
  const [confirmToggleLock, setConfirmToggleLock] = useState(false);
  const [deletingSongId, setDeletingSongId] = useState<string | null>(null);
  const deleteTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [drafts, setDrafts] = useState<Record<string, { title: string; korean: string; english: string; prompt: string; isEditing: boolean; activeEditSection: 'title' | 'lyrics-ko' | 'lyrics-en' | 'prompt' | null; foreignTargetLanguage?: string }>>({});
  const favoriteDraftCommitRef = useRef(false);
  const favoriteDetailPendingPatchRef = useRef(new MusicNoteSongWorkIndex<MusicNoteDetailPendingPatch>());
  const detailDraftRefreshNeededRef = useRef(new Set<string>());
  const detailDraftVerifiedSettlementRef = useRef(new MusicNoteSongWorkIndex<string>());
  const favoriteDetailServerBaselineRef = useRef<{ songId: string; data: any } | null>(null);
  const favoriteDetailFlushInFlightRef = useRef(new MusicNoteSongWorkIndex<Promise<void>>());
  const favoriteDetailDraftPersistInFlightRef = useRef(new MusicNoteSongWorkIndex<Promise<void>>());
  const [favoriteDetailSaveStatus, setFavoriteDetailSaveStatus] = useState<'idle' | 'pending' | 'saving' | 'saved'>('idle');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [isShaking, setIsShaking] = useState(false);
  const [selectedSongIds, setSelectedSongIds] = useState<string[]>([]);
  const [activeFavoriteMenuId, setActiveFavoriteMenuId] = useState<string | null>(null);
  // SORIDRAW_EXPLORE_PUBLICATION_UI_902
  const [explorePublicationStateBySongId, setExplorePublicationStateBySongId] = useState<Record<string, ExploreMusicNotePublicationState>>({});
  // #1603: 즉시 flush 판정용 최신 공개 상태(이벤트 핸들러는 오래된 렌더의 값을 잡을 수 있다).
  const explorePublicationStateRef = useRef<Record<string, ExploreMusicNotePublicationState>>({});
  explorePublicationStateRef.current = explorePublicationStateBySongId;
  const [explorePublicationBusyId, setExplorePublicationBusyId] = useState<string | null>(null);
  // app331: backend settlement must never hold the visible publication control in a
  // spinner/busy state. Keep a hidden per-source guard so duplicate mutations remain blocked
  // while the card/icon/dialog can reflect the optimistic state immediately.
  const explorePublicationMutationInFlightRef = useRef<Set<string>>(new Set());
  // SORIDRAW_EXPLORE_8E4_MUSIC_NOTE_PUBLICATION_UI_956
  // SORIDRAW_EXPLORE_8E4_INTERACTION_BUTTON_FIX_957
  // SORIDRAW_EXPLORE_8E4_STATE_BUTTON_FILL_LIVE_LIKE_958
  // SORIDRAW_EXPLORE_8E4_PERSONAL_LIKE_FIX_959
  const [explorePublicationDialog, setExplorePublicationDialog] = useState<{
    song: any;
    sourceId: string;
    state: ExploreMusicNotePublicationState;
    options: ExplorePublicationOptions;
    initialSunoIndex: 0 | 1;
    selectedSunoIndex: 0 | 1;
    titleDraft?: PublicationTitleDraft | null;
  } | null>(null);
  const [explorePublicationPrivateConfirm, setExplorePublicationPrivateConfirm] = useState(false);
  // SORIDRAW_EXPLORE_PUBLICATION_STATE_HYDRATION_965
  // SORIDRAW_MUSIC_NOTE_STATE_BUTTON_FINAL_ALIGN_966
  // SORIDRAW_MUSIC_NOTE_STATE_BUTTON_HOVER_TONE_967
  const explorePublicationHydratedUidRef = useRef<string | null>(null);
  const [musicNoteCardState, setMusicNoteCardState] = useState<MusicNoteCardStateSnapshot>(EMPTY_MUSIC_NOTE_CARD_STATE);
  const musicNoteCardStateRef = useRef<MusicNoteCardStateSnapshot>(EMPTY_MUSIC_NOTE_CARD_STATE);

  const getComparableFavoriteSunoState = (song: any) => {
    const state = buildFavoriteSunoEditorState(song);
    const links = getFavoriteSunoLinks(song)
      .map((link) => ({
        url: String(link?.url || ''),
        title: String(link?.title || ''),
        coverUrl: String(link?.coverUrl || ''),
        durationSeconds: Number(link?.durationSeconds || 0),
        durationText: String(link?.durationText || ''),
        rank: Number(link?.rank || 0),
      }))
      .sort((a, b) => a.rank - b.rank || a.url.localeCompare(b.url));
    return JSON.stringify({ inputs: state.inputs, mainIndex: state.mainIndex, links });
  };

  const pruneFavoriteDetailPatchAgainstBaseline = (songId: string, updates: Record<string, any>) => {
    const baselineEntry = favoriteDetailServerBaselineRef.current;
    if (!baselineEntry || baselineEntry.songId !== songId) return updates;

    const baseline = baselineEntry.data || {};
    const projected = mergeMusicNoteDetailDraft(baseline, updates);
    const next: Record<string, any> = mergeMusicNoteDetailPatch({}, updates);

    const titleKeys = ['title', 'displayGenre', 'koreanTitle', 'englishTitle'];
    if (titleKeys.some((key) => key in next)) {
      const titleSame = (
        cleanEditableTitleGenre(getEditableFavoriteTitleGenre(projected)) === cleanEditableTitleGenre(getEditableFavoriteTitleGenre(baseline)) &&
        cleanTitlePart(getNormalizedTitles(projected).korean) === cleanTitlePart(getNormalizedTitles(baseline).korean) &&
        cleanTitlePart(getNormalizedTitles(projected).english) === cleanTitlePart(getNormalizedTitles(baseline).english)
      );
      if (titleSame) titleKeys.forEach((key) => delete next[key]);
    }

    if ('prompt' in next) {
      const projectedPrompt = normalizeFavoritePromptForDisplay(String(projected?.prompt || ''));
      const baselinePrompt = normalizeFavoritePromptForDisplay(String(baseline?.prompt || ''));
      if (projectedPrompt === baselinePrompt) delete next.prompt;
    }

    if ('lyrics' in next) {
      const projectedKo = normalizeFavoriteLyricsForDisplay(String(projected?.lyrics?.korean || ''));
      const projectedEn = normalizeFavoriteLyricsForDisplay(String(projected?.lyrics?.english || ''));
      const baselineKo = normalizeFavoriteLyricsForDisplay(String(baseline?.lyrics?.korean || ''));
      const baselineEn = normalizeFavoriteLyricsForDisplay(String(baseline?.lyrics?.english || ''));
      if (projectedKo === baselineKo && projectedEn === baselineEn) delete next.lyrics;
    }

    const memoKeys = ['musicNoteMemo', 'noteMemo', 'memoUpdatedAt'];
    if (memoKeys.some((key) => key in next) && getMusicNoteMemo(projected) === getMusicNoteMemo(baseline)) {
      memoKeys.forEach((key) => delete next[key]);
    }

    const sunoKeys = [
      'sunoLinks', 'mainSunoIndex', 'sunoLinkCount', 'sunoShareUrl', 'sunoShareUrlUpdatedAt',
      'sunoCoverUrl', 'sunoTitle', 'sunoDurationSeconds', 'sunoDurationText', 'sunoCoverFetchedAt',
    ];
    if (sunoKeys.some((key) => key in next) && getComparableFavoriteSunoState(projected) === getComparableFavoriteSunoState(baseline)) {
      sunoKeys.forEach((key) => delete next[key]);
    }

    return next;
  };

  // Coexisting rollback/new-version drafts must never be auto-settled or cleared.
  const draftConflictKey = (uid: string, songId: string) => JSON.stringify([uid, songId]);
  const markDetailDraftStorageConflict = (uid: string, songId: string, message = '같은 곡의 임시 저장본이 겹칩니다. 기존 기록을 보호하기 위해 자동 저장을 중단했습니다.') => {
    const key = draftConflictKey(uid, songId);
    if (!detailDraftStorageConflictsRef.current.has(key)) {
      showFavoriteToast(message);
    }
    detailDraftStorageConflictsRef.current.add(key);
    if (auth.currentUser?.uid === uid && activeFavoriteEditorSongIdRef.current === songId) {
      noteLyricConflictRef.current = songId;
      setFavoriteDetailSaveStatus('pending');
    }
  };

  const requireDraftRefreshAfterMissing = (uid:string,songId:string) => {
    // Another tab may have settled or discarded this row. Do not resend it,
    // claim an ACK, or permanently classify an absent row as a collision.
    detailDraftStorageConflictsRef.current.delete(draftConflictKey(uid,songId));
    detailDraftRefreshNeededRef.current.add(draftConflictKey(uid,songId));
    if(auth.currentUser?.uid===uid){
      if(activeFavoriteEditorSongIdRef.current===songId)setFavoriteDetailSaveStatus('idle');
      showFavoriteToast('다른 탭에서 임시 저장 상태가 변경됐습니다. 곡을 다시 열어 최신 내용을 확인해주세요.');
    }
  };

  // Public copy of a saved lyric (production Worker has no content-only route).
  // Reuses the exact call and body of the existing public-settings title save
  // (publishExploreMusicNoteTitleAndOptions428 -> POST /v1/publications with
  // sourceType/sourceId + the three sharing options). The options sent are the
  // ones just read from the live track, so no sharing setting or visibility
  // changes. Any local transition in flight, an unsent outbox transition, a local
  // unknown live state, a failed or ambiguous POST, or recovery of an interrupted
  // send all defer: the canonical lyric save stays committed, no retry loop runs,
  // and a local per-song marker makes the next open of that song try once more.
  const musicNoteLyricPublicCopyBlockedLocally=(uid:string,sourceId:string)=>
    explorePublicationMutationInFlightRef.current.has(sourceId)||
    hasPendingExplorePublicationMutation(uid,sourceId)||
    (explorePublicationStateBySongId[sourceId]!==undefined&&
      (explorePublicationStateBySongId[sourceId].status!=='public'||explorePublicationStateBySongId[sourceId].registered!==true));
  const publishMusicNoteLyricPublicCopyOnce=async(
    uid:string,sourceId:string,beforeSend:()=>Promise<void>=async()=>{},
  ):Promise<'published'|'not-public'|'deferred'>=>{
    if(!user||user.uid!==uid||musicNoteLyricPublicCopyBlockedLocally(uid,sourceId))return 'deferred';
    let live:ExploreMusicNotePublicationState|null=null;
    try{live=await getExploreMusicNotePublicationStateForSettlement(user,sourceId);}catch{live=null;}
    if(auth.currentUser?.uid!==uid)throw new Error('music-note-draft-owner-changed');
    if(live&&live.status!=='public')return 'not-public';
    if(!live||live.registered!==true||musicNoteLyricPublicCopyBlockedLocally(uid,sourceId))return 'deferred';
    await beforeSend();
    try{
      const nextState=await publishExploreMusicNoteTitleAndOptions428(user,sourceId,{...live,status:'public',registered:true});
      setExplorePublicationStateBySongId(prev=>({...prev,[sourceId]:nextState}));
      return 'published';
    }catch(error){console.warn('Music Note lyric public copy deferred:',error);return 'deferred';}
  };
  const refreshExploreMusicNotePublicationContent428AfterSettlement=async(
    uid:string,sourceId:string,attemptId:string,needsPublication:boolean,ackResult:Awaited<ReturnType<typeof acknowledgeMusicNoteDraftSettlement>>,proof:'ack'|'observed'='ack',
  )=>{
    if(ackResult==='conflict')requireMusicNoteDraftStored(ackResult);
    if(!needsPublication){
      requireMusicNoteDraftStored(ackResult);
      // A later ordinary detail save of a song with a deferred public copy retries it once.
      if(hasMusicNoteLyricPublicCopyPending(uid,sourceId))await retryMusicNoteLyricPublicCopyOnce(uid,sourceId);
      return;
    }
    if(!user||auth.currentUser?.uid!==uid||user.uid!==uid)throw new Error('music-note-draft-owner-changed');
    const local=await inspectMusicNoteDetailDraft(uid,sourceId);
    if(local.status!=='ready'||local.settlement?.attemptId!==attemptId)throw new Error('music-note-draft-storage-conflict');
    if(local.settlement.publicationStage==='done'){
      // Successful projection ACK survives an unsuccessful final journal put.
      requireMusicNoteDraftStored(await acknowledgeMusicNoteDraftSettlement(uid,sourceId,attemptId,proof,true));
      return;
    }
    // An interrupted earlier send is never repeated within this settlement.
    const outcome=local.settlement.publicationStage==='started'?'deferred'
      :await publishMusicNoteLyricPublicCopyOnce(uid,sourceId,async()=>requireMusicNoteDraftStored(await beginMusicNoteDraftPublication(uid,sourceId,attemptId)));
    // Remember the stale public copy before the journal forgets the obligation.
    if(outcome==='deferred')markMusicNoteLyricPublicCopyPending(uid,sourceId);
    else clearMusicNoteLyricPublicCopyPending(uid,sourceId);
    requireMusicNoteDraftStored(await confirmMusicNoteDraftPublication(uid,sourceId,attemptId));
    if(outcome==='deferred'&&auth.currentUser?.uid===uid)showFavoriteToast('가사는 저장됐습니다. 공개곡 반영은 대기 중이며 이 곡을 다시 열 때 다시 반영합니다.');
    requireMusicNoteDraftStored(await acknowledgeMusicNoteDraftSettlement(uid,sourceId,attemptId,proof,true));
  };
  // Follow-up for a deferred public copy, triggered only by the user's own next open
  // of that song or next detail save (no timer, no polling): the same guarded publish
  // runs once. Published or confirmed not public -> marker cleared. Deferred -> marker
  // kept for the next trigger. Songs without the marker spend nothing.
  const retryMusicNoteLyricPublicCopyOnce=async(uid:string,sourceId:string)=>{
    let outcome:'published'|'not-public'|'deferred'='deferred';
    try{outcome=await publishMusicNoteLyricPublicCopyOnce(uid,sourceId);}catch{outcome='deferred';}
    if(outcome!=='deferred')clearMusicNoteLyricPublicCopyPending(uid,sourceId);
    return outcome;
  };
  const musicNoteLyricPublicCopyRetriedRef=useRef(new Set<string>());
  const musicNoteLyricPublicCopyRetryId=selectedSong?getFavoriteDocumentId(selectedSong):'';
  useEffect(()=>{
    const uid=String(user?.uid||''),id=musicNoteLyricPublicCopyRetryId,key=uid+':'+id;
    if(!uid||!id||isSelectedSongReadOnly||musicNoteLyricPublicCopyRetriedRef.current.has(key)||!hasMusicNoteLyricPublicCopyPending(uid,id))return;
    if(favoriteDetailPendingPatchRef.current.get(uid,id)||favoriteDetailFlushInFlightRef.current.get(uid,id)||favoriteDetailDraftPersistInFlightRef.current.get(uid,id))return;
    musicNoteLyricPublicCopyRetriedRef.current.add(key);
    // One attempt per open; a still-deferred copy may try again on a later open.
    void retryMusicNoteLyricPublicCopyOnce(uid,id).then(outcome=>{
      if(outcome==='deferred')musicNoteLyricPublicCopyRetriedRef.current.delete(key);
    });
  },[user?.uid,musicNoteLyricPublicCopyRetryId,isSelectedSongReadOnly]);
  const restoreDefinitelyRejectedDetailDraft=async(uid:string,sourceId:string,attemptId:string)=>{
    const recorded=await recordRejectedMusicNoteDraftSettlement(uid,sourceId,attemptId);
    return recorded==='stored'&&await restoreRejectedMusicNoteDraftSettlement(uid,sourceId,attemptId)==='stored';
  };

  // Fence ON, mixed draft: the non-lyric part is saved FIRST through the ordinary
  // path with its own receipt/ACK; the lyric remainder rides inside that receipt and
  // is restored atomically on ACK, so neither side can erase the other. Caller holds
  // the UID/song lock. Returns the lyric-only draft now stored, or null if the whole
  // draft is non-lyric and has been settled.
  const settleNonLyricPartFirst = async (uid:string,id:string,stored:MusicNoteDetailPendingDraft) => {
    const {lyric,rest}=splitMusicNoteFencePatch(stored.updates);
    if(!Object.keys(rest).length)return stored;
    const hasLyric=Object.keys(lyric).length>0;
    const attemptId=await beginMusicNoteDraftSettlement(uid,id,stored,rest,undefined,hasLyric?{...stored,updates:lyric,updatedAtMs:Date.now()}:undefined);
    let committed=false,attempted=false;
    try{
      if(auth.currentUser?.uid!==uid)throw new Error('music-note-draft-owner-changed');
      attempted=true;
      await updateFavorite(id,rest);
      committed=true;
      requireMusicNoteDraftStored(await acknowledgeMusicNoteDraftSettlement(uid,id,attemptId));
      try{await patchMusicNoteDetailCache({uid,sourceId:id,sourceVersion:getMusicNoteDetailSourceVersion(rest)||Date.now(),updates:rest});}catch(error){console.warn('Committed Music Note cache refresh deferred:',error);}
      if(await cleanupMusicNoteDraftSettlement(uid,id,attemptId)!=='cleared')throw new Error('music-note-draft-storage-conflict');
    }catch(error){
      const message=String((error as any)?.message||'');
      const rejected=(error as any)?.musicNoteCanonicalWriteRejected===true||['music-note-draft-owner-changed','favorite-deleted-tombstone'].includes(message);
      // Unsent or definitively rejected: restore the exact whole draft (lyric part included).
      if(!committed&&(!attempted||rejected))await restoreDefinitelyRejectedDetailDraft(uid,id,attemptId);
      else markDetailDraftStorageConflict(uid,id,committed?'메모 등 가사 외 항목은 저장됐습니다. 가사 임시본은 보존했으니 곡을 다시 열어주세요.':'저장 결과를 확인하지 못했습니다. 임시본을 보존했으니 곡을 다시 열어주세요.');
      throw error;
    }
    if(!hasLyric)return null;
    const after=await inspectMusicNoteDetailDraft(uid,id);
    if(after.status!=='ready'||!after.draft||after.draft.storageConflict||after.settlement)throw new Error('music-note-draft-storage-conflict');
    return after.draft;
  };

  // #1603 제목 revision 조건 저장 도우미. 서버 읽기는 충돌/알 수 없음 경로에서만 쓰이고, 정상 저장(R0)에는 없다.
  // 서버가 먼저 승인한 저장과 겹쳐 거절된 임시본: key -> 그 임시본의 updatedAtMs. 다음 정산에서 제목 부분만 보류(held)하고
  // 비제목 부분은 따로 보낸다. 무조건 rebase/재시도는 하지 않고, 사용자의 명시적 재확정만 새 base 로 저장한다.
  const titleCasConflictRef = useRef(new Map<string, number>());
  const titleCasRetriggerRef = useRef(new Set<string>());
  // 서버 직접 읽기로 "아는 revision 이 서버 실제값보다 높음"이 증명된 곡 -> {부풀려진 값, 서버 값}. 편집 시작 base 의 상한으로만 쓴다.
  // 한계(의도): 세션 메모리 한정이라 새로고침하면 사라지고, 행(로컬 캐시·Catalog)의 revision 자체는 낮추지 않는다. 행이 여전히 높으면
  // 새 세션의 곡당 첫 제목 저장이 "거절→서버 1회 읽기 분류→보류"를 한 번 더 거친다(W1+R1, 안전·복구 가능). 상한은 증명 시점 값에 고정이며,
  // 같은 곡의 제목 저장이 성공하면(재확정·직접 저장) 증명을 지운다 — 이후 base 는 저장 성공으로 갱신된 행 revision 을 따른다.
  const titleRevisionProvenInflatedRef = useRef(new Map<string, { inflated: number; server: number }>());
  const readOwnedServerSongForTitle = async (uid: string, id: string): Promise<Record<string, any> | null> => {
    const snap = await getDocFromServer(doc(db, 'favorites', id));
    if (snap.metadata.fromCache || auth.currentUser?.uid !== uid) return null;
    const data = snap.exists() ? snap.data() : null;
    return data && String(data.uid || data.ownerUid || '') === uid ? data : null;
  };
  // 거절 뒤 서버 문서 1회로 분류하고, 서버가 가진 제목·revision 을 새 기준으로 보관한다(다시 확정할 때 쓰인다).
  const adoptServerTitleStateIntoBaseline = (uid: string, id: string, server: Record<string, any>) => {
    const baseline = favoriteDetailServerBaselineRef.current;
    if (auth.currentUser?.uid !== uid || baseline?.songId !== id) return;
    const titleState: Record<string, any> = { [MUSIC_NOTE_TITLE_REVISION_FIELD]: readServerMusicNoteTitleRevision(server) };
    for (const key of MUSIC_NOTE_TITLE_PATCH_KEYS) if (Object.hasOwn(server, key)) titleState[key] = server[key];
    favoriteDetailServerBaselineRef.current = { songId: id, data: { ...baseline.data, ...titleState } };
  };
  const settleRejectedTitleRevisionWrite = async (uid: string, id: string, draft: { updatedAtMs: number }, sent: Record<string, any>, baseRevision: number, original: unknown, directSave = false) => {
    const server = await readOwnedServerSongForTitle(uid, id);
    const verdict = classifyMusicNoteTitleDenial(server, splitMusicNoteTitlePatch(sent).title, baseRevision);
    if (!server || verdict === 'unchanged') throw original;
    if (verdict === 'applied') return readServerMusicNoteTitleRevision(server);
    titleCasConflictRef.current.set(draftConflictKey(uid, id), draft.updatedAtMs);
    adoptServerTitleStateIntoBaseline(uid, id, server);
    if (verdict === 'inflated') {
      // 서버 직접 읽기가 "이 기기의 revision(base)이 서버 실제값보다 높다"를 증명했다(삭제 후 재생성·서버 데이터 복원 등).
      // 같은 부풀려진 값으로 다시 base 를 잡지 않도록 서버 값을 상한으로 기억하고, 임시본은 보존해 명시적 재확정으로 푼다.
      titleRevisionProvenInflatedRef.current.set(draftConflictKey(uid, id), { inflated: baseRevision, server: readServerMusicNoteTitleRevision(server) });
      if (auth.currentUser?.uid === uid) showFavoriteToast(directSave ? '이 곡이 서버에서 다시 만들어졌거나 복원되어 제목 버전이 맞지 않아 저장하지 않았습니다. 창을 닫고 다시 열어 서버 제목을 확인한 뒤 저장해 주세요.' : '이 곡이 서버에서 다시 만들어졌거나 복원되어 제목 버전이 맞지 않습니다. 이 기기의 제목은 임시 보관했으니 서버 제목을 확인하고 필요하면 다시 확정해 주세요.', 5200);
    } else if (auth.currentUser?.uid === uid) showFavoriteToast(directSave ? '다른 기기에서 먼저 저장된 제목이 있어 저장하지 않았습니다. 창을 닫고 다시 열어 서버 제목을 확인한 뒤 저장해 주세요.' : '다른 기기에서 먼저 저장된 제목이 있어 이 기기의 제목은 임시 보관했습니다. 서버 제목을 확인하고 필요하면 다시 확정해 주세요.', 5200);
    throw Object.assign(new Error('music-note-title-revision-conflict'), { musicNoteCanonicalWriteRejected: true });
  };

  const flushFavoriteDetailPendingPatch = async (reason: 'page-exit' | 'manual' = 'manual', sourceId?: string) => {
    if (!user?.uid || globalThis.navigator?.onLine === false) return;
    const uid = user.uid;
    if (reason === 'page-exit' && !sourceId) {
      const ids=new Set([...favoriteDetailPendingPatchRef.current.ids(uid),...favoriteDetailDraftPersistInFlightRef.current.ids(uid)]);
      for(const id of ids)await flushFavoriteDetailPendingPatch(reason,id);
      return;
    }
    const id=String(sourceId||getFavoriteDocumentId(selectedSong)).trim();
    if(!id)return;
    const existingTask=favoriteDetailFlushInFlightRef.current.get(uid,id);
    if(existingTask)return existingTask;
    if(!favoriteDetailPendingPatchRef.current.get(uid,id)&&!favoriteDetailDraftPersistInFlightRef.current.get(uid,id))return;
    // Only this song waits for its prior canonical save. Other songs can
    // admit local drafts immediately, even while the network is stalled.
    const task = withMusicNoteDraftLock(uid, id, async () => {
      let pending = favoriteDetailPendingPatchRef.current.get(uid,id);
      if (!pending || auth.currentUser?.uid !== uid || !Object.keys(pending.updates || {}).length) return;
      let canonicalCommitted = false;
      let canonicalWriteAttempted = false;
      let attemptId:string|undefined;
      try {
        if (detailDraftStorageConflictsRef.current.has(draftConflictKey(uid, pending.songId))) return;
        let stored = await requireCurrentMusicNoteDraft(uid, pending.songId, pending.storedDraft || pending);
        if (auth.currentUser?.uid !== uid || favoriteDetailPendingPatchRef.current.get(uid,id) !== pending) return;
        if(!stored){
          favoriteDetailPendingPatchRef.current.deleteExact(uid,id,pending);
          requireDraftRefreshAfterMissing(uid,id);
          return;
        }
        if(MUSIC_NOTE_FENCE_ENABLED&&stored.lyricExpectedFingerprint!==undefined){
          const lyricOnly=await settleNonLyricPartFirst(uid,id,stored);
          if(lyricOnly===null){
            favoriteDetailPendingPatchRef.current.deleteExact(uid,id,pending);
            if(auth.currentUser?.uid===uid&&activeFavoriteEditorSongIdRef.current===id)setFavoriteDetailSaveStatus('saved');
            return;
          }
          if(lyricOnly!==stored){
            stored=lyricOnly;
            const next:MusicNoteDetailPendingPatch={songId:pending.songId,baseVersion:lyricOnly.baseVersion,updatedAtMs:lyricOnly.updatedAtMs,updates:lyricOnly.updates,lyricExpectedFingerprint:lyricOnly.lyricExpectedFingerprint,storedDraft:lyricOnly};
            favoriteDetailPendingPatchRef.current.set(uid,id,next);
            pending=next;
          }
        }
        // An earlier request of this song may still be in flight or arrive late. Its receipt is
        // never overwritten or replayed: the newer draft stays durable and is sent once that request
        // is provably over (answered, or past the protection window). Editing is never blocked.
        {const previous=await inspectMusicNoteDetailDraft(uid,id);
          if(previous.status==='ready'&&previous.settlement?.state==='sending'&&!musicNoteSendingQuietElapsed(previous.settlement,Date.now())){
            if(auth.currentUser?.uid===uid&&activeFavoriteEditorSongIdRef.current===id)setFavoriteDetailSaveStatus('pending');
            return;
          }}
        // Verify privacy before making a durable sending receipt. A public song,
        // unavailable Worker or lost ownership must leave the original draft retryable.
        // Another device confirmed the same title LATER (higher RTDB version): that is the user's latest intent, so
        // this older unsaved title is not written over it. The title parts (title, Korean/English title, genre) and
        // what derives from them are one unit: when one is superseded, none of them is sent automatically.
        // The earlier edit is NOT discarded just because the other device's preview arrived: it stays a held draft
        // (durable, never auto-sent, replaced only by an explicit new confirmation) until the canonical row proves the
        // other device's title was really saved. A preview or a newer revision alone is no proof.
        // #1603: 편집 시작 시점의 서버 titleRevision 을 모르는 임시본(Catalog 요약·옛 캐시에서 시작)은 전송 직전 서버 문서를 1회 읽는다.
        // 제목 값이 시작값 그대로일 때만 그 revision 을 base 로 삼고, 이미 다른 값이면 충돌로 보류한다(무조건 rebase 아님).
        let resolvedTitleBase:number|undefined=stored.baseTitleRevision;
        const casKey=draftConflictKey(uid,id);
        if(pending.lyricExpectedFingerprint===undefined&&hasMusicNoteTitleRevisionKeys(pending.updates)
          &&resolvedTitleBase===undefined&&titleCasConflictRef.current.get(casKey)!==stored.updatedAtMs){
          const server=await readOwnedServerSongForTitle(uid,id);
          if(!server)throw new Error('music-note-title-target-unavailable');
          if(auth.currentUser?.uid!==uid||favoriteDetailPendingPatchRef.current.get(uid,id)!==pending)return;
          if(musicNoteTitleBaseCompatible(server,{updates:splitMusicNoteTitlePatch(pending.updates).title,baseValues:stored.baseValues}))resolvedTitleBase=readServerMusicNoteTitleRevision(server);
          else{titleCasConflictRef.current.set(casKey,stored.updatedAtMs);adoptServerTitleStateIntoBaseline(uid,id,server);}
        }
        const casConflict=titleCasConflictRef.current.get(casKey)===stored.updatedAtMs;
        const supersededTitleKeys=casConflict?MUSIC_NOTE_TITLE_PATCH_KEYS.filter(titleKey=>Object.hasOwn(pending.updates,titleKey)):favoritesStore.supersededLocalTitleKeys(uid,id,pending.updates);
        const supersededSettled=!casConflict&&supersededTitleKeys.length>0&&favoritesStore.supersededTitleSettled(uid,id);
        const sendUpdates:Record<string,any>={...pending.updates};
        const heldTitleUpdates:Record<string,any>={};
        if(supersededTitleKeys.length)for(const titleKey of MUSIC_NOTE_TITLE_PATCH_KEYS){
          if(Object.hasOwn(sendUpdates,titleKey)){heldTitleUpdates[titleKey]=sendUpdates[titleKey];delete sendUpdates[titleKey];}
        }
        const holdTitle=supersededTitleKeys.length>0&&!supersededSettled&&Object.keys(heldTitleUpdates).length>0;
        if(supersededTitleKeys.length&&(!Object.keys(sendUpdates).length||(holdTitle&&pending.lyricExpectedFingerprint!==undefined))){
          if(holdTitle){
            // Nothing is sent and nothing is deleted: the stored draft stays exactly as it is, out of every automatic send.
            // Mark the hold first: whatever happens next, the stored draft is never an ordinary auto-send candidate.
            holdMusicNoteTitleDraft(uid,id,stored.updatedAtMs);
            favoriteDetailPendingPatchRef.current.deleteExact(uid,id,pending);
            detailDraftStorageConflictsRef.current.add(draftConflictKey(uid,id));
            if(auth.currentUser?.uid===uid&&activeFavoriteEditorSongIdRef.current===id)setFavoriteDetailSaveStatus('idle');
            return;
          }
          const cleared=await clearMusicNoteDetailDraft(uid,id,stored);
          if(cleared!=='cleared')throw new Error(cleared==='stale'?'music-note-draft-storage-conflict':'music-note-draft-storage-unavailable');
          releaseMusicNoteTitleDraftHold(uid,id);
          favoriteDetailPendingPatchRef.current.deleteExact(uid,id,pending);
          favoritesStore.clearMusicNoteTitleDraft(uid,id,Date.now());
          if(auth.currentUser?.uid===uid&&activeFavoriteEditorSongIdRef.current===id)setFavoriteDetailSaveStatus('saved');
          return;
        }
        const expectedEpoch=pending.lyricExpectedFingerprint!==undefined?await requireCurrentPrivateLyric(uid,pending.songId):undefined;
        // Mixed draft: the other fields are saved with their own receipt; the held title parts ride inside it as the
        // residual and come back as the active (held) draft once that save is acknowledged.
        const heldResidualAt=Date.now();
        // The residual becomes an active draft when the save is acknowledged: its hold marker must already exist then.
        if(holdTitle)holdMusicNoteTitleDraft(uid,id,heldResidualAt);
        attemptId=await beginMusicNoteDraftSettlement(uid,id,stored,sendUpdates,expectedEpoch,holdTitle?{...stored,updates:heldTitleUpdates,updatedAtMs:heldResidualAt}:undefined);
        if(auth.currentUser?.uid!==uid)throw new Error('music-note-draft-owner-changed');
        if(activeFavoriteEditorSongIdRef.current===id)setFavoriteDetailSaveStatus('saving');
        let committedUpdates=sendUpdates;
        if(pending.lyricExpectedFingerprint!==undefined){
          canonicalWriteAttempted=true;
          const committed=await updateFavorite(pending.songId,sendUpdates,pending.lyricExpectedFingerprint,undefined,expectedEpoch===undefined?undefined:{operationId:attemptId,expectedEpoch});
          if(!committed)throw new Error('music-note-lyric-save-failed');
          committedUpdates=committed;
        }else{
          canonicalWriteAttempted=true;
          const sendBase=hasMusicNoteTitleRevisionKeys(sendUpdates)?resolvedTitleBase:undefined;
          let committedTitleRevision:number|undefined=sendBase===undefined?undefined:sendBase+1;
          try{
            await updateFavorite(pending.songId, sendUpdates, undefined, undefined, undefined, sendBase);
            if(sendBase!==undefined)titleRevisionProvenInflatedRef.current.delete(casKey);
          }catch(writeError){
            // Rules 가 먼저 승인된 다른 저장(또는 이미 반영된 같은 저장) 때문에 거절: 서버 1회 읽기로 분류한다.
            if(sendBase===undefined||!isMusicNoteTitleRevisionDenial(writeError))throw writeError;
            committedTitleRevision=await settleRejectedTitleRevisionWrite(uid,id,stored,sendUpdates,sendBase,writeError);
            titleCasConflictRef.current.delete(casKey);
          }
          if(committedTitleRevision!==undefined)committedUpdates={...sendUpdates,[MUSIC_NOTE_TITLE_REVISION_FIELD]:committedTitleRevision};
        }
        if(supersededTitleKeys.length&&!holdTitle)favoritesStore.clearMusicNoteTitleDraft(uid,id,Date.now());

        canonicalCommitted = true;
        const ackResult=await acknowledgeMusicNoteDraftSettlement(uid,id,attemptId);
        const latest = favoritesStore.getFavorites().find((song: any) => getFavoriteDocumentId(song) === pending.songId);
        const committedVersion = getMusicNoteDetailSourceVersion(committedUpdates) || getMusicNoteDetailSourceVersion(latest) || Date.now();
        try {
          await patchMusicNoteDetailCache({
            uid: user.uid,
            sourceId: pending.songId,
            sourceVersion: committedVersion,
            updates: committedUpdates,
          });
        } catch (error) { console.warn('Committed Music Note cache refresh deferred:', error); }

        const baselineEntry = favoriteDetailServerBaselineRef.current;
        if (auth.currentUser?.uid === uid && baselineEntry?.songId === pending.songId) {
          favoriteDetailServerBaselineRef.current = {
            songId: pending.songId,
            data: mergeMusicNoteDetailDraft(baselineEntry.data, {
              ...committedUpdates,
              updatedAtMs: committedVersion,
            }),
          };
        }

        await refreshExploreMusicNotePublicationContent428AfterSettlement(uid, id, attemptId, musicNoteDraftNeedsPublication(pending), ackResult);
        const cleared = await cleanupMusicNoteDraftSettlement(uid,id,attemptId);
        favoriteDetailPendingPatchRef.current.deleteExact(uid,id,pending);
        if(holdTitle){holdMusicNoteTitleDraft(uid,id,heldResidualAt);detailDraftStorageConflictsRef.current.add(draftConflictKey(uid,id));}
        if (cleared !== 'cleared') {
          markDetailDraftStorageConflict(uid, pending.songId,'서버 저장은 완료됐지만 기기 정리를 마치지 못했습니다. 곡을 다시 열어주세요.');
          return;
        }
        if(auth.currentUser?.uid===uid && activeFavoriteEditorSongIdRef.current===id)setFavoriteDetailSaveStatus(favoriteDetailPendingPatchRef.current.get(uid,id) ? 'pending' : 'saved');
      } catch (error) {
        console.error(`music note detail draft flush failed (${reason})`, error);
        // Only exact, explicitly rejected lyric transactions can restore the
        // pending row. All ambiguous outcomes stay in the hidden sending journal.
        const message=String((error as any)?.message||'');
        if(message==='music-note-title-revision-conflict')titleCasRetriggerRef.current.add(draftConflictKey(uid,id));
        const rejected=(error as any)?.musicNoteCanonicalWriteRejected===true||['music-note-lyric-concurrent-change','music-note-lyric-target-missing','music-note-lyric-target-unavailable','music-note-draft-owner-changed','favorite-deleted-tombstone'].includes(message);
        // When no canonical write was even attempted, the local sending receipt
        // is definitively unsent. Restore it instead of poisoning the song on
        // auth/offline errors; after a write attempt, retain uncertain outcomes.
        const restored=attemptId&&!canonicalCommitted&&(!canonicalWriteAttempted||rejected)
          ? await restoreDefinitelyRejectedDetailDraft(uid,id,attemptId) : false;
        if(attemptId&&!restored)favoriteDetailPendingPatchRef.current.deleteExact(uid,id,pending);
        // A title-only request whose outcome is unknown is an independent receipt: it must not
        // lock the song, so later edits stay possible (it is retired, never replayed).
        const detachedTitleSend=!canonicalCommitted&&pending.lyricExpectedFingerprint===undefined
          &&Object.keys(pending.updates||{}).length>0&&Object.keys(pending.updates).every(key=>MUSIC_NOTE_TITLE_PATCH_KEYS.includes(key));
        if (canonicalCommitted || (attemptId&&!restored&&!detachedTitleSend) || (message.includes('draft-storage-conflict')&&!(detachedTitleSend&&!attemptId))) {
          markDetailDraftStorageConflict(uid,pending.songId,canonicalCommitted ? '가사는 저장됐습니다. 공개곡 갱신 또는 기기 정리를 확인하려면 곡을 다시 열어주세요.' : attemptId?'저장 결과 또는 기기 정리를 확인하지 못했습니다. 임시본을 보존했으니 곡을 다시 열어주세요.':undefined);
        } else {
          if(activeFavoriteEditorSongIdRef.current===id)setFavoriteDetailSaveStatus('pending');
          if(String((error as any)?.message||'').includes('music-note-lyric-concurrent-change')){
            markDetailDraftStorageConflict(uid, pending.songId, '다른 기기의 가사와 임시 저장본이 겹칩니다. 기존 가사와 임시 저장본을 보존했습니다.');
          }
        }
      }
    }).catch(error => {
      console.warn('Music Note draft lock unavailable:', error);
      showFavoriteToast('임시 저장본을 안전하게 확인할 수 없어 저장을 중단했습니다.');
    }).finally(() => {
      favoriteDetailFlushInFlightRef.current.deleteExact(uid,id,task);
      // 제목이 충돌로 보류 대상이 되면 같은 곡을 한 번 더 정산해 비제목 부분은 그대로 저장하고 제목만 보류한다(타이머 없음).
      if(titleCasRetriggerRef.current.delete(draftConflictKey(uid,id)))void flushFavoriteDetailPendingPatch(reason,id);
    });
    favoriteDetailFlushInFlightRef.current.set(uid,id,task);
    return task;
  };

  // #1603: 가사(지문 보호)·메모 확정 임시본은 상세를 닫거나 다른 곡으로 옮길 때 바로 서버에 반영한다.
  // 제목만 있는 임시본은 기존 APP487 동작(페이지 이탈·숨김 때 정산)을 그대로 둔다.
  // 공개곡은 공개 사본 갱신(공개 상태 읽기·Worker 호출)의 시점·횟수를 바꾸지 않도록 즉시 flush 대상에서 제외하고
  // 기존 시점(페이지 이탈·종료 묶음 1회)을 유지한다. 판정은 목록 '공개' 필터와 같은 기존 규칙을 재사용한다(추가 읽기 없음).
  const musicNoteSongIsPublicForFlush = (songId: string) => {
    const state = explorePublicationStateRef.current[songId];
    if (state) return state.status === 'public';
    return favoritesStore.getFavorites().some((song: any) => getFavoriteDocumentId(song) === songId && song?.isPublic === true);
  };
  const musicNotePendingNeedsImmediateFlush = (pending?: MusicNoteDetailPendingPatch | null) => {
    if (!pending) return false;
    if (musicNoteSongIsPublicForFlush(pending.songId)) return false;
    if (pending.lyricExpectedFingerprint !== undefined) return true;
    return Object.keys(pending.updates || {}).some((key) => key === 'musicNoteMemo' || key === 'noteMemo' || key === 'memoUpdatedAt');
  };
  const flushLyricMemoPendingNow = (songId: string | null | undefined) => {
    const id = String(songId || '').trim();
    const uid = user?.uid;
    if (!id || !uid) return;
    if (musicNoteSongIsPublicForFlush(id)) return;
    const pending = favoriteDetailPendingPatchRef.current.get(uid, id);
    if (!musicNotePendingNeedsImmediateFlush(pending) && !favoriteDetailDraftPersistInFlightRef.current.get(uid, id)) return;
    void flushFavoriteDetailPendingPatch('manual', id)?.catch?.((error: unknown) => console.warn('Music Note lyric/memo flush on close retained for retry:', error));
  };

  // Keep the Music Note row's small Suno media summary in sync with Detail & Edit.
  // Detail edits remain IndexedDB-drafted and are still sent to Firestore only on the
  // existing page-exit/manual flush; reflecting a cover in the row must not create a write.
  const syncFavoriteSunoCardMedia = (songId: string, source: Record<string, any> | null | undefined) => {
    const safeSongId = String(songId || '').trim();
    if (!safeSongId || !source) return;
    const mediaKeys = [
      'sunoLinks', 'sunoShareLinks', 'mainSunoIndex', 'sunoLinkCount',
      'sunoShareUrl', 'sunoUrl', 'sunoSongUrl', 'sunoTitle',
      'sunoCoverUrl', 'sunoImageUrl', 'sunoArtworkUrl',
      'imageUrl', 'image_url', 'coverUrl', 'thumbnailUrl',
      'sunoDurationSeconds', 'sunoDurationText', 'sunoShareUrlUpdatedAt', 'sunoCoverFetchedAt',
    ];
    const mediaPatch: Record<string, any> = {};
    for (const key of mediaKeys) {
      if (Object.prototype.hasOwnProperty.call(source, key) && source[key] !== undefined) {
        mediaPatch[key] = source[key];
      }
    }
    if (Object.keys(mediaPatch).length === 0) return;

    const current = favoritesStore.getFavorites();
    let changed = false;
    const next = current.map((visible: any) => {
      const item = favoritesStore.getMusicNoteTitleSource(visible);
      if (getFavoriteDocumentId(item) !== safeSongId) return item;
      const hasChanged = Object.keys(mediaPatch).some((key) => (
        JSON.stringify(item[key] ?? null) !== JSON.stringify(mediaPatch[key] ?? null)
      ));
      if (!hasChanged) return item;
      changed = true;
      return { ...item, ...mediaPatch };
    });
    if (changed) {
    favoritesStore.setFavorites(next);
    if (user?.uid && typeof localStorage !== 'undefined') {
      try {
        largeCacheSetItem(`soridraw_favorites_cache_${user.uid}`, JSON.stringify(next));
      } catch {}
    }
  }
  };

  const publishFavoriteSunoMediaDraft = async (songId: string, updates: Record<string, any>) => {
    const safeSongId = String(songId || '').trim();
    if (!safeSongId || !user?.uid || !updates) return;
    const latest = favoritesStore.getFavorites().find((song: any) => (
      getFavoriteDocumentId(song) === safeSongId
    ));
    try {
      await publishMusicNoteSunoMediaDelta(user.uid, safeSongId, {
        ...(latest || {}),
        ...updates,
        id: safeSongId,
        firestoreId: safeSongId,
      });
    } catch (error) {
      // Canonical detail save is still protected by the existing local draft +
      // page-exit flush. A transient RTDB failure must never discard the edit.
      console.warn('Music Note Suno media cross-device preview unavailable.', error);
    }
  };

  // A full R2 catalog can arrive after a local URL edit and replace the row with
  // an older server summary. Overlay only this device's durable, compatible Suno
  // draft after each list source update; never fetch per-song details on list entry.
  useEffect(() => {
    const uid = String(user?.uid || '').trim();
    if (!uid || isMusicNoteSharedView || !Array.isArray(favorites) || favorites.length === 0) return;
    let cancelled = false;
    void (async () => {
      const drafts = await listMusicNoteDetailDrafts(uid);
      if (cancelled || auth.currentUser?.uid !== uid || drafts.length === 0) return;
      const byId = new Map(favoritesStore.getFavorites().map((song: any) => [getFavoriteDocumentId(song), song]));
      for (const draft of drafts) {
        if (cancelled || auth.currentUser?.uid !== uid) return;
        // A held title is not shown as if it were current: the list keeps showing the server value.
        if (isMusicNoteTitleDraftHeld(uid, draft.sourceId, draft.updatedAtMs)) continue;
        if (!draft.storageConflict) {
          favoritesStore.rememberMusicNoteTitleDraft(uid, draft.sourceId, draft.updatedAtMs, draft.updates);
        } else if (hasMusicNoteTitlePatch(draft.updates)) {
          const local = await inspectMusicNoteDetailDraft(uid, draft.sourceId);
          if (cancelled || auth.currentUser?.uid !== uid) return;
          // An interrupted send still owns local presentation, without
          // making its saved receipt eligible for a second server write.
          if (local.status === 'ready' && !local.hasActiveDraft && local.settlement?.state === 'sending') {
            const snapshot = local.settlement.snapshot;
            favoritesStore.rememberMusicNoteTitleDraft(uid, snapshot.sourceId, snapshot.updatedAtMs, snapshot.updates);
          }
        }
        const song = byId.get(draft.sourceId);
        if (!song || !draft.updates) continue;
        const sourceVersion = getMusicNoteDetailSourceVersion(song);
        const compatible = draft.baseVersion <= 0 || sourceVersion <= 0 || sourceVersion <= draft.baseVersion;
        const draftMediaVersion = Math.max(
        Number(draft.updates?.sunoShareUrlUpdatedAt || 0),
        Number(draft.updates?.sunoCoverFetchedAt || 0),
        Number(draft.updatedAtMs || 0),
      );
      const currentMediaVersion = Math.max(
        Number(song?.sunoShareUrlUpdatedAt || 0),
        Number(song?.sunoCoverFetchedAt || 0),
      );
      const mediaVersionCompatible = draftMediaVersion <= 0
        || currentMediaVersion <= 0
        || currentMediaVersion <= draftMediaVersion;
      // A heart/folder/card-state write can advance generic updatedAt
      // without changing Suno media. Such a write must not hide the
      // user's newer durable Suno draft on reload.
      if (!compatible && !mediaVersionCompatible) continue;
      syncFavoriteSunoCardMedia(draft.sourceId, draft.updates);
      }
    })().catch((error) => console.warn('Music Note pending Suno card overlay unavailable.', error));
    return () => { cancelled = true; };
  }, [user?.uid, favorites, isMusicNoteSharedView]);

  const queueFavoriteDetailPatch = async (songId: string, patch: Record<string, any>, lyricExpectedFingerprint?:string) => {
    const safeSongId = String(songId || '').trim();
    if (!safeSongId || !user?.uid || !patch || Object.keys(patch).length === 0) return;
    const uid = user.uid;
    // Pending admission is not saved. Warn while awaiting local durability.
    const warnUnaccepted = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warnUnaccepted);
    // An earlier title request that is still in flight (or unanswered) owns only its own receipt.
    // A new confirmed edit is admitted as an independent durable draft next to it, so it never
    // waits for the network: durability is the IndexedDB transaction, nothing else.
    const runAdmission = async () => {
      if (auth.currentUser?.uid !== uid) throw new Error('music-note-draft-owner-changed');
      const key=draftConflictKey(uid,safeSongId);
      const local=await inspectMusicNoteDetailDraft(uid,safeSongId);
      if(local.status==='unavailable')throw new Error('music-note-draft-storage-unavailable');
      const detached=isDetachableMusicNoteReceipt(local.settlement)&&lyricExpectedFingerprint===undefined;
      // The earlier request already took the draft with it: this edit starts from a clean slot.
      const sentAway=detached&&!local.hasActiveDraft;
      // A title-only draft held back because another device changed the song first: the user's newly
      // confirmed title is an explicit decision and replaces it (the server value was what they saw).
      const heldTitleDraft = !detached && !favoriteDetailPendingPatchRef.current.get(uid,safeSongId) && local.draft
        && !local.settlement && local.draft.lyricExpectedFingerprint === undefined && hasMusicNoteTitlePatch(patch)
        && Object.keys(local.draft.updates || {}).every(updateKey => MUSIC_NOTE_TITLE_PATCH_KEYS.includes(updateKey))
        && detailDraftStorageConflictsRef.current.has(key) && !detailDraftRefreshNeededRef.current.has(key)
        && !(local.draft as any).storageConflict
        ? { ...local.draft } : null;
      if(heldTitleDraft)releaseMusicNoteTitleDraftHold(uid,safeSongId);
      if(detached||heldTitleDraft){
        // Markers raised by that same unanswered request (or the held draft) must not refuse the
        // user's newer, explicit edit.
        detailDraftRefreshNeededRef.current.delete(key);
        detailDraftStorageConflictsRef.current.delete(key);
      }else{
        if(detailDraftRefreshNeededRef.current.has(key))throw new Error('music-note-draft-refresh-required');
        if (detailDraftStorageConflictsRef.current.has(key)) throw new Error('music-note-draft-storage-conflict');
      }
      const existing = sentAway || heldTitleDraft ? undefined : favoriteDetailPendingPatchRef.current.get(uid,safeSongId);
      const prior = existing?.storedDraft || existing || heldTitleDraft || undefined;
      if(local.settlement&&(local.settlement.state!=='settled'||local.settlement.publicationPending)&&!detached)throw new Error('music-note-draft-storage-conflict');
      if(!prior&&local.settlement?.state==='settled'&&!local.draft&&detailDraftVerifiedSettlementRef.current.get(uid,safeSongId)!==local.settlement.attemptId){
        requireDraftRefreshAfterMissing(uid,safeSongId);
        throw new Error('music-note-draft-refresh-required');
      }
      if(prior && !await requireCurrentMusicNoteDraft(uid,safeSongId,prior)){
        if(existing)favoriteDetailPendingPatchRef.current.deleteExact(uid,safeSongId,existing);
        requireDraftRefreshAfterMissing(uid,safeSongId);
        throw new Error('music-note-draft-refresh-required');
      }
      const baselineEntry = favoriteDetailServerBaselineRef.current;
      const currentSong = selectedSong?.id === safeSongId
        ? selectedSong
        : favoritesStore.getFavorites().find((song: any) => String(song?.id || '') === safeSongId);
      const baseVersion = existing?.songId === safeSongId
        ? existing.baseVersion
        : getMusicNoteDetailSourceVersion(baselineEntry?.songId === safeSongId ? baselineEntry.data : currentSong);
      // The receipt's own (older) values are never merged into the new draft: only keys the user
      // touched now are written, so no stale title key can overwrite a newer value.
      const mergedUpdates = existing?.songId === safeSongId
        ? mergeMusicNoteDetailPatch(existing.updates, patch)
        : mergeMusicNoteDetailPatch({}, patch);
      // While the earlier request is unanswered the baseline is not yet authoritative: do not let it
      // erase the user's newest intent (e.g. typing the original title back).
      const updates = sentAway ? mergedUpdates : pruneFavoriteDetailPatchAgainstBaseline(safeSongId, mergedUpdates);
      const replacedTitleUpdates = sentAway ? local.settlement?.snapshot.updates : heldTitleDraft?.updates;
      const droppedTitleKeys = droppedMusicNoteTitleKeys(replacedTitleUpdates, updates);
      const baseValues: Record<string, any> = { ...((existing as any)?.baseValues || (existing?.storedDraft as any)?.baseValues || {}) };
      // Accepted starting values per key: what the user saw (possibly an earlier unconfirmed title) and
      // what the server baseline showed. A later server value outside this set is another device's change.
      const baselineData = baselineEntry?.songId === safeSongId ? baselineEntry.data : null;
      for (const titleKey of MUSIC_NOTE_TITLE_PATCH_KEYS) {
        if (!Object.hasOwn(updates, titleKey)) continue;
        const accepted = new Set<string>([].concat(baseValues[titleKey] ?? []));
        // A key the song never had starts as '' (undefined and '' are the same starting value).
        // The '' start value is accepted only when a real server baseline exists for this song.
        if (typeof currentSong?.[titleKey] === 'string') accepted.add(currentSong[titleKey]);
        if (baselineData) accepted.add(typeof baselineData[titleKey] === 'string' ? baselineData[titleKey] : '');
        baseValues[titleKey] = [...accepted];
      }
      // 제목 편집을 시작한 시점의 서버 revision. 같은 임시본에 계속 덧붙는 편집은 처음 base 를 유지하고, 새 임시본(첫 편집,
      // 전송 직후, 충돌 뒤 명시적 재확정)은 현재 서버 기준 상세 본문의 값에서 가져온다. 알 수 없으면 비워 둔다(전송 직전 1회 확인).
      // 상세를 연 뒤 다른 기기가 저장한 제목을 RTDB·Catalog 로 받았다면 화면의 곡(currentSong)이 상세를 열 때의 서버 기준
      // (baselineData)보다 높은 승인 revision 을 알고 있다. 사용자는 그 최신 제목을 보고 편집하므로 더 높은 쪽을 base 로 쓴다.
      // (revision 은 승인된 쓰기 뒤의 신호·Catalog·서버 본문에서만 오르므로 base 가 서버 값을 넘을 수 없다.)
      const inflationProof = titleRevisionProvenInflatedRef.current.get(draftConflictKey(uid, safeSongId));
      const baselineTitleRevision = capProvenInflatedMusicNoteTitleRevision(readKnownMusicNoteTitleRevision(baselineData), inflationProof);
      const visibleTitleRevision = capProvenInflatedMusicNoteTitleRevision(readKnownMusicNoteTitleRevision(currentSong), inflationProof);
      const baseTitleRevision = existing?.songId === safeSongId && existing.baseTitleRevision !== undefined
        ? existing.baseTitleRevision
        : baselineTitleRevision === undefined ? visibleTitleRevision
        : visibleTitleRevision !== undefined && visibleTitleRevision > baselineTitleRevision ? visibleTitleRevision : baselineTitleRevision;
      const pending: MusicNoteDetailPendingPatch = {
        songId: safeSongId,
        baseVersion,
        updatedAtMs: Date.now(),
        updates,
        ...(baseTitleRevision !== undefined ? { baseTitleRevision } : {}),
        lyricExpectedFingerprint:(existing?.songId===safeSongId?existing.lyricExpectedFingerprint:undefined)??lyricExpectedFingerprint,
        ...(Object.keys(baseValues).length ? { baseValues } : {}),
      };

      if (Object.keys(updates).length === 0) {
        const cleared = await clearMusicNoteDetailDraft(uid, safeSongId, prior);
        if (cleared !== 'cleared') throw new Error(cleared === 'stale' ? 'music-note-draft-storage-conflict' : 'music-note-draft-storage-unavailable');
        if (baselineEntry?.songId === safeSongId) syncFavoriteSunoCardMedia(safeSongId, baselineEntry.data);
        if(existing)favoriteDetailPendingPatchRef.current.deleteExact(uid,safeSongId,existing);
        if(activeFavoriteEditorSongIdRef.current===safeSongId)setFavoriteDetailSaveStatus(favoriteDetailPendingPatchRef.current.get(uid,safeSongId) ? 'pending' : 'idle');
      } else {
        const result = await writeMusicNoteDetailDraft(uid, safeSongId, baseVersion, updates, pending.lyricExpectedFingerprint, prior, baseValues, pending.baseTitleRevision);
        // Quota/transaction failure: preserve prior row and editor input.
        // No optimistic success or memory-only pending edit.
        requireMusicNoteDraftStored(result);
        if (auth.currentUser?.uid !== uid) throw new Error('music-note-draft-owner-changed');
        if (droppedTitleKeys.length) showFavoriteToast('직전에 보낸 제목 변경(' + droppedTitleKeys.join(', ') + ')은 서버에 반영됐는지 확인되지 않았고 이번 수정에는 포함되지 않았습니다. 자동으로 다시 보내지 않으니, 서버 값을 확인하고 필요하면 다시 입력해주세요.');
        favoriteDetailPendingPatchRef.current.set(uid,safeSongId,pending);
        if(activeFavoriteEditorSongIdRef.current===safeSongId)setFavoriteDetailSaveStatus('pending');
        syncFavoriteSunoCardMedia(safeSongId, patch);
      }
      if (auth.currentUser?.uid !== uid) throw new Error('music-note-draft-owner-changed');
      if (hasMusicNoteTitlePatch(patch)) {
        if (hasMusicNoteTitlePatch(updates)) {
          favoritesStore.rememberMusicNoteTitleDraft(uid, safeSongId, pending.updatedAtMs, updates);
        } else {
          favoritesStore.clearMusicNoteTitleDraft(uid, safeSongId, pending.updatedAtMs);
        }
      }
      setSelectedSong((current: any) => {
        if (auth.currentUser?.uid !== uid || getFavoriteDocumentId(current) !== safeSongId) return current;
        return mergeMusicNoteDetailDraft(current, patch);
      });
    };
    // Only a title-only receipt that already exists (request on the wire) is independent of this edit.
    // Every other in-flight flush (prompt, folder, public state, lyrics, mixed, or one that has not yet
    // journaled its receipt) keeps the exclusive per-song lock exactly as before.
    let bypassLock = false;
    if (lyricExpectedFingerprint === undefined && favoriteDetailFlushInFlightRef.current.get(uid, safeSongId)) {
      const probe = await inspectMusicNoteDetailDraft(uid, safeSongId);
      bypassLock = probe.status === 'ready' && isDetachableMusicNoteReceipt(probe.settlement);
    }
    const admission = (bypassLock
      ? runAdmission() : withMusicNoteDraftLock(uid, safeSongId, runAdmission)).catch(error => {
      if (auth.currentUser?.uid === uid) {
        if (String((error as any)?.message||'').includes('draft-storage-conflict')) markDetailDraftStorageConflict(uid, safeSongId);
        else if(!String((error as any)?.message||'').includes('draft-refresh-required'))showFavoriteToast('기기에 수정 내용을 저장하지 못했습니다. 저장되지 않았으니 입력 내용을 확인하고 다시 시도해주세요.');
      }
      throw error;
    }).finally(() => {
      window.removeEventListener('beforeunload', warnUnaccepted);
    });
    const tracked = admission.then(() => {}, () => {});
    favoriteDetailDraftPersistInFlightRef.current.set(uid,safeSongId,tracked);
    void tracked.then(() => favoriteDetailDraftPersistInFlightRef.current.deleteExact(uid,safeSongId,tracked));
    await admission;
  };

  const flushAllMusicNoteLocalChangesForPageExit = async () => {
    if (!user?.uid) return;
    const uid = user.uid;
    await Promise.all(favoriteDetailDraftPersistInFlightRef.current.values(uid));
    // Do not turn a definitely unsent draft into an uncertain sending receipt.
    if (globalThis.navigator?.onLine === false) throw new Error('music-note-draft-offline');
    const attempted=new Set(favoriteDetailPendingPatchRef.current.ids(uid));
    await flushFavoriteDetailPendingPatch('page-exit');
    // A canonical ACK with failed local cleanup must remain a failed sync,
    // even if the in-memory entry was retired to avoid an immediate replay.
    let firstError: unknown = favoriteDetailPendingPatchRef.current.ids(uid).length ||
      [...attempted].some(id=>detailDraftStorageConflictsRef.current.has(draftConflictKey(uid,id)))
      ? new Error('current detail draft still pending') : null;
    const drafts = await listMusicNoteDetailDrafts(uid);
    for (const draft of drafts) {
      if (!draft?.sourceId) continue;
      // A title held back for a later confirmation of another device is never sent automatically.
      if (isMusicNoteTitleDraftHeld(uid, draft.sourceId, draft.updatedAtMs)) { detailDraftStorageConflictsRef.current.add(draftConflictKey(uid, draft.sourceId)); continue; }
      // A title-only request cut off before its ACK is an independent 'sending' receipt (no active draft): it is
      // settled by the restart recovery / explicit reopen, never a storage conflict and never a reason to stop.
      if (draft.storageConflict && !detailDraftStorageConflictsRef.current.has(draftConflictKey(uid, draft.sourceId))) {
        const probe = await inspectMusicNoteDetailDraft(uid, draft.sourceId);
        if (probe.status === 'ready' && !probe.hasActiveDraft && probe.settlement?.state === 'sending' && isDetachableMusicNoteReceipt(probe.settlement)) continue;
      }
      if (draft.storageConflict || detailDraftStorageConflictsRef.current.has(draftConflictKey(uid, draft.sourceId))) {
        markDetailDraftStorageConflict(uid, draft.sourceId);
        firstError ||= new Error('music-note-draft-storage-conflict');
        continue;
      }
      if(attempted.has(draft.sourceId)||favoriteDetailPendingPatchRef.current.get(uid,draft.sourceId))continue;
      try {
        await withMusicNoteDraftLock(uid, draft.sourceId, async () => {
        if (auth.currentUser?.uid !== uid) throw new Error('music-note-draft-owner-changed');
        let stored = await requireCurrentMusicNoteDraft(uid, draft.sourceId, draft);
        if (auth.currentUser?.uid !== uid) throw new Error('music-note-draft-owner-changed');
        if(!stored)return; // Already absent: do not replay or permanently block.
        let current=draft;
        if(MUSIC_NOTE_FENCE_ENABLED&&stored.lyricExpectedFingerprint!==undefined){
          // Mixed draft: ordinary part first with its own ACK; lyric remainder stays durable.
          const lyricOnly=await settleNonLyricPartFirst(uid,draft.sourceId,stored);
          if(lyricOnly===null)return;
          stored=lyricOnly;current=lyricOnly;
        }
        // An earlier request of this song may still be in flight or arrive late. Its receipt is
        // never overwritten or replayed: the newer draft stays durable and is sent once that request
        // is provably over (answered, or past the protection window). Editing is never blocked.
        {const previous=await inspectMusicNoteDetailDraft(uid,current.sourceId);
          if(previous.status==='ready'&&previous.settlement?.state==='sending'&&!musicNoteSendingQuietElapsed(previous.settlement,Date.now())){
            if(auth.currentUser?.uid===uid&&activeFavoriteEditorSongIdRef.current===current.sourceId)setFavoriteDetailSaveStatus('pending');
            return;
          }}
        // #1603: 서버 titleRevision base 를 모르는 오래된 임시본은 값이 시작값 그대로일 때만 서버 revision 을 base 로 삼는다.
        let exitTitleBase:number|undefined=current.lyricExpectedFingerprint===undefined&&hasMusicNoteTitleRevisionKeys(current.updates)?stored.baseTitleRevision:undefined;
        if(current.lyricExpectedFingerprint===undefined&&hasMusicNoteTitleRevisionKeys(current.updates)&&exitTitleBase===undefined){
          const server=await readOwnedServerSongForTitle(uid,current.sourceId);
          if(!server)throw new Error('music-note-title-target-unavailable');
          if(!musicNoteTitleBaseCompatible(server,{updates:splitMusicNoteTitlePatch(current.updates).title,baseValues:stored.baseValues})){
            holdMusicNoteTitleDraft(uid,current.sourceId,stored.updatedAtMs);
            detailDraftStorageConflictsRef.current.add(draftConflictKey(uid,current.sourceId));
            adoptServerTitleStateIntoBaseline(uid,current.sourceId,server);
            return;
          }
          exitTitleBase=readServerMusicNoteTitleRevision(server);
        }
        const expectedEpoch=current.lyricExpectedFingerprint!==undefined?await requireCurrentPrivateLyric(uid,current.sourceId):undefined;
        const attemptId=await beginMusicNoteDraftSettlement(uid,current.sourceId,stored,current.updates,expectedEpoch);
        let committedUpdates=current.updates;
        let canonicalCommitted=false;
        let canonicalWriteAttempted=false;
        try{
          if(auth.currentUser?.uid!==uid)throw new Error('music-note-draft-owner-changed');
          if(current.lyricExpectedFingerprint!==undefined){
            canonicalWriteAttempted=true;
            const committed=await updateFavorite(current.sourceId,current.updates,current.lyricExpectedFingerprint,undefined,expectedEpoch===undefined?undefined:{operationId:attemptId,expectedEpoch});
            if(!committed)throw new Error('music-note-lyric-save-failed');
            committedUpdates=committed;
          }else{
            canonicalWriteAttempted=true;
            try{
              await updateFavorite(current.sourceId, current.updates, undefined, undefined, undefined, exitTitleBase);
              if(exitTitleBase!==undefined)committedUpdates={...current.updates,[MUSIC_NOTE_TITLE_REVISION_FIELD]:exitTitleBase+1};
            }catch(writeError){
              if(exitTitleBase===undefined||!isMusicNoteTitleRevisionDenial(writeError))throw writeError;
              // 먼저 승인된 다른 저장과 겹침(또는 이미 반영됨): 이미 반영이면 확정, 충돌이면 임시본 전체를 보류한다(제목 키가 섞인 오래된 임시본).
              const settledRevision=await settleRejectedTitleRevisionWrite(uid,current.sourceId,stored,current.updates,exitTitleBase,writeError)
                .catch(async(settleError)=>{
                  if((settleError as any)?.message==='music-note-title-revision-conflict'){
                    holdMusicNoteTitleDraft(uid,current.sourceId,stored.updatedAtMs);
                    detailDraftStorageConflictsRef.current.add(draftConflictKey(uid,current.sourceId));
                  }
                  throw settleError;
                });
              committedUpdates={...current.updates,[MUSIC_NOTE_TITLE_REVISION_FIELD]:settledRevision};
            }
          }
          canonicalCommitted=true;
          const ackResult=await acknowledgeMusicNoteDraftSettlement(uid,current.sourceId,attemptId);
          await refreshExploreMusicNotePublicationContent428AfterSettlement(uid,current.sourceId,attemptId,musicNoteDraftNeedsPublication(current),ackResult);
        }catch(error){
          const message=String((error as any)?.message||'');
          if(!canonicalCommitted&&(!canonicalWriteAttempted||(error as any)?.musicNoteCanonicalWriteRejected===true||['music-note-lyric-concurrent-change','music-note-lyric-target-missing','music-note-lyric-target-unavailable','music-note-draft-owner-changed','favorite-deleted-tombstone'].includes(message))){
            await restoreDefinitelyRejectedDetailDraft(uid,current.sourceId,attemptId);
          }
          throw error;
        }
        const latest = favoritesStore.getFavorites().find((song: any) => String(song?.id || '') === current.sourceId);
        const committedVersion = getMusicNoteDetailSourceVersion(committedUpdates) || getMusicNoteDetailSourceVersion(latest) || Date.now();
        try {
          await patchMusicNoteDetailCache({
            uid,
            sourceId: current.sourceId,
            sourceVersion: committedVersion,
            updates: committedUpdates,
          });
        } catch (error) { console.warn('Committed Music Note cache refresh deferred:', error); }
        const cleared = await cleanupMusicNoteDraftSettlement(uid,current.sourceId,attemptId);
        if (cleared !== 'cleared') throw new Error('music-note-draft-storage-conflict');
        });
      } catch (error) {
        if (String((error as any)?.message||'').includes('draft-storage-conflict')) markDetailDraftStorageConflict(uid, draft.sourceId);
        firstError ||= error;
      }
    }
    if (isMusicNoteCardStateDirty(uid)) {
      try { await flushMusicNoteCardStateServerWrite(uid); } catch (error) { firstError ||= error; }
    }
    if (firstError) throw firstError;
  };

  // Stage414: a hidden event and the existing page-exit sync must not race
  // each other into committing the same IndexedDB detail/card draft twice.
  const musicNoteExitFlushInFlightRef = useRef<Promise<void> | null>(null);
  const flushMusicNoteLocalPendingSingleFlight = (): Promise<void> => {
    const existing = musicNoteExitFlushInFlightRef.current;
    if (existing) return existing;
    const task = flushAllMusicNoteLocalChangesForPageExit();
    musicNoteExitFlushInFlightRef.current = task;
    void task.then(
      () => { if (musicNoteExitFlushInFlightRef.current === task) musicNoteExitFlushInFlightRef.current = null; },
      () => { if (musicNoteExitFlushInFlightRef.current === task) musicNoteExitFlushInFlightRef.current = null; },
    );
    return task;
  };

  useEffect(() => {
    if (!user?.uid) return;
    const activeUser = user;
    const uid = user.uid;
    const unregister = registerPageSyncHandler({
      key: `music-note:${uid}`,
      uid,
      count: async () => {
        const drafts = await listMusicNoteDetailDrafts(uid);
        const ids = new Set(drafts.filter((draft) => !isMusicNoteTitleDraftHeld(uid, draft.sourceId, draft.updatedAtMs)).map((draft) => draft.sourceId));
        for(const id of favoriteDetailPendingPatchRef.current.ids(uid))ids.add(id);
        for(const id of favoriteDetailDraftPersistInFlightRef.current.ids(uid))ids.add(id);
        const detailCount = ids.size;
        return detailCount + (isMusicNoteCardStateDirty(uid) ? 1 : 0);
      },
      flush: flushMusicNoteLocalPendingSingleFlight,
    });

    const flushOnPageHide = () => {
      // Direct best-effort exit attempt; the coordinator intentionally skips
      // page-close network work, while the durable IndexedDB draft remains safe.
      void flushMusicNoteLocalPendingSingleFlight()
        .catch((error) => console.warn('[414] Music Note closing draft retained for retry:', error));
    };
    window.addEventListener('pagehide', flushOnPageHide);

    // Mobile/PWA close (swipe-kill, app switcher) often never delivers pagehide, but visibilitychange->hidden
    // always precedes it. The confirmed title is sent through the very same single-flight exit flush (a later
    // pagehide joins it instead of sending again). Only while this device holds a confirmed title that is
    // not sent yet, so tab switches without a pending title do nothing at all.
    const flushOnHidden = () => {
      if (document.visibilityState !== 'hidden') return;
      const ids = new Set([...favoriteDetailPendingPatchRef.current.ids(uid), ...favoriteDetailDraftPersistInFlightRef.current.ids(uid)]);
      const hasTitle = [...ids].some((id) => {
        if (favoriteDetailDraftPersistInFlightRef.current.get(uid, id)) return true;
        const pending = favoriteDetailPendingPatchRef.current.get(uid, id);
        // #1603: 확정한 가사·메모도 제목과 같이 앱이 숨겨지는 순간 보낸다(모바일 강제 종료에서 pagehide 가 오지 않을 수 있다).
        return hasMusicNoteTitlePatch(pending?.updates || {}) || musicNotePendingNeedsImmediateFlush(pending);
      });
      if (hasTitle) flushOnPageHide();
    };
    document.addEventListener('visibilitychange', flushOnHidden);
    // #1603: 오프라인에서 확정한 가사·메모는 연결이 돌아오는 순간 남은 임시본을 한 번 보낸다(타이머·폴링 없음).
    const flushOnOnline = () => {
      const ids = new Set([...favoriteDetailPendingPatchRef.current.ids(uid)]);
      if ([...ids].some((id) => musicNotePendingNeedsImmediateFlush(favoriteDetailPendingPatchRef.current.get(uid, id)))) flushOnPageHide();
    };
    window.addEventListener('online', flushOnOnline);

    // After a forced kill the durable draft (no receipt) is the only trace of the confirmed title, and the
    // startup recovery ran before this handler existed. Settle it once now: one server read per orphan title
    // draft proves the canonical title still shows the start value, then the normal single send follows.
    // A canonical changed by another device keeps the draft held (never auto-sent), exactly like the detail path.
    let recoveryCancelled = false;
    // A request the dead page already sent may still arrive: 'untouched' on the server proves nothing about it. The
    // user's value stays durable and shown at once, but its resend waits until that request is provably over (the
    // existing quiet window, only for such a receipt). One single-shot timer re-evaluates it; no polling.
    const recoveryTimers = new Set<number>();
    // 곡 하나의 정산. 'stop' 은 더 진행하지 않음(오프라인·취소·계정 변경)을 뜻한다. 지연 재평가 타이머는 이 함수를 해당 곡에만 다시 부른다:
    // 전체 목록을 다시 순회하지 않으므로 영수증 N건이어도 곡당 서버 읽기가 N^2 로 늘지 않고, 이미 처리한 곡의 재전송 후보도 되살아나지 않는다.
    const recoverOne = async (draft: any): Promise<'stop' | void> => {
      {
        if (recoveryCancelled || auth.currentUser?.uid !== uid) return 'stop';
        const id = String(draft?.sourceId || '');
        const keys = Object.keys(draft?.updates || {});
        if (!id || draft.lyricExpectedFingerprint !== undefined || !draft.baseValues) return;
        if (!keys.length || !keys.every((key) => MUSIC_NOTE_TITLE_PATCH_KEYS.includes(key))) return;
        if (isMusicNoteTitleDraftHeld(uid, id, draft.updatedAtMs)) return;
        if (globalThis.navigator?.onLine === false) return 'stop';
        try {
          let deferMs = 0;
          const verified = await withMusicNoteDraftLock(uid, id, async () => {
            const state = await inspectMusicNoteDetailDraft(uid, id);
            if (state.status !== 'ready') return null;
            if (favoriteDetailPendingPatchRef.current.get(uid, id) || favoriteDetailDraftPersistInFlightRef.current.get(uid, id)) return null;
            const receipt = state.settlement;
            // A request cut off by the kill leaves only its 'sending' receipt (the draft moved into it). Never replayed
            // blindly: one fresh server read decides. Effect present -> acknowledged (nothing is sent). Canonical still
            // untouched -> the request did not land, the receipt's title is restored as the one draft and sent once.
            // Anything else (another device changed it) stays exactly as the existing receipt path handles it.
            if (receipt) {
              if (!isDetachableMusicNoteReceipt(receipt) || receipt.state !== 'sending' || state.hasActiveDraft || receipt.snapshot.updatedAtMs !== draft.updatedAtMs) return null;
            } else if (!state.draft || state.draft.storageConflict || state.draft.updatedAtMs !== draft.updatedAtMs) return null;
            const snap = await getDocFromServer(doc(db, 'favorites', id));
            if (snap.metadata.fromCache || recoveryCancelled || auth.currentUser?.uid !== uid) return null;
            const data = snap.exists() ? snap.data() : null;
            if (!data || String(data.uid || data.ownerUid || '') !== uid) return null;
            if (receipt) {
              if (musicNoteSettlementEffectPresent(receipt, data)) {
                requireMusicNoteDraftStored(await acknowledgeMusicNoteDraftSettlement(uid, id, receipt.attemptId, 'observed'));
                await cleanupMusicNoteDraftSettlement(uid, id, receipt.attemptId);
                return null;
              }
              if (!musicNoteCanonicalUntouchedForTitleReceipt(data, receipt.snapshot, getMusicNoteDetailSourceVersion(data))) return null;
              if (!musicNoteSendingQuietElapsed(receipt, Date.now())) {
                deferMs = Math.max(1000, Number(receipt.sentAtMs || 0) + MUSIC_NOTE_SENDING_QUIET_MS - Date.now() + 1000);
                return null;
              }
              requireMusicNoteDraftStored(await recordRejectedMusicNoteDraftSettlement(uid, id, receipt.attemptId));
              requireMusicNoteDraftStored(await restoreRejectedMusicNoteDraftSettlement(uid, id, receipt.attemptId));
              const restored = await inspectMusicNoteDetailDraft(uid, id);
              return restored.status === 'ready' && !restored.settlement && restored.draft && !restored.draft.storageConflict ? restored.draft : null;
            }
            if (!musicNoteTitleBaseCompatible(data, state.draft!)) {
              holdMusicNoteTitleDraft(uid, id, state.draft!.updatedAtMs);
              detailDraftStorageConflictsRef.current.add(draftConflictKey(uid, id));
              return null;
            }
            return state.draft;
          });
          if (deferMs > 0 && !recoveryCancelled) {
            const timer = window.setTimeout(() => { recoveryTimers.delete(timer); if (!recoveryCancelled) void recoverOne(draft).catch((error) => console.warn('[1603] Music Note title receipt recovery unavailable:', error)); }, deferMs);
            recoveryTimers.add(timer);
            return;
          }
          if (!verified || recoveryCancelled || auth.currentUser?.uid !== uid) return;
          if (favoriteDetailPendingPatchRef.current.get(uid, id)) return;
          // Proven resolved: an earlier exit pass may have raised the marker for the receipt, which no longer exists.
          detailDraftStorageConflictsRef.current.delete(draftConflictKey(uid, id));
          detailDraftRefreshNeededRef.current.delete(draftConflictKey(uid, id));
          favoriteDetailPendingPatchRef.current.set(uid, id, {
            songId: id,
            baseVersion: verified.baseVersion,
            updatedAtMs: verified.updatedAtMs,
            updates: verified.updates,
            baseValues: verified.baseValues,
            storedDraft: verified,
          });
          favoritesStore.rememberMusicNoteTitleDraft(uid, id, verified.updatedAtMs, verified.updates);
          await flushFavoriteDetailPendingPatch('page-exit', id);
        } catch (error) {
          console.warn('[1603] Music Note title draft restart recovery deferred:', error);
        }
      }
    };
    const runRestartRecovery = async () => {
      const drafts = await listMusicNoteDetailDrafts(uid);
      for (const draft of drafts) {
        if ((await recoverOne(draft)) === 'stop') return;
      }
    };
    void runRestartRecovery().catch((error) => console.warn('[1603] Music Note title draft restart recovery unavailable:', error));

    return () => {
      recoveryCancelled = true;
      recoveryTimers.forEach((timer) => window.clearTimeout(timer));
      recoveryTimers.clear();
      window.removeEventListener('pagehide', flushOnPageHide);
      document.removeEventListener('visibilitychange', flushOnHidden);
      window.removeEventListener('online', flushOnOnline);
      void flushSoridrawPageSync(activeUser, 'music-note-exit')
        .catch((error) => console.warn('[081] Music Note page sync pending:', error))
        .finally(unregister);
    };
  }, [user?.uid]);

  useEffect(() => {
    if (!user?.uid) {
      musicNoteCardStateRef.current = EMPTY_MUSIC_NOTE_CARD_STATE;
      setMusicNoteCardState(EMPTY_MUSIC_NOTE_CARD_STATE);
      return;
    }

    const uid = user.uid;
    const localState = readMusicNoteCardStateLocal(uid);
    musicNoteCardStateRef.current = localState;
    setMusicNoteCardState(localState);

    let active = true;
    const unsubscribe = subscribeMusicNoteStructureDocument(uid, (data: any) => {
      if (!active) return;
      const serverState = normalizeMusicNoteCardState(data?.musicNoteCardState);
      const currentLocal = musicNoteCardStateRef.current;
      const merged = mergeMusicNoteCardStateSnapshots(serverState, currentLocal);
      const localNewer: Record<string, MusicNoteCardStateItem> = {};
      Object.entries(currentLocal.items).forEach(([id, item]) => {
        const serverItem = serverState.items?.[id];
        if (!serverItem || Number(item.updatedAtMs || 0) > Number(serverItem.updatedAtMs || 0)) {
          localNewer[id] = item;
        }
      });

      musicNoteCardStateRef.current = merged;
      setMusicNoteCardState(merged);
      writeMusicNoteCardStateLocal(uid, merged);
      // Local-newer data stays cached and dirty; do not write while this page is open.
      // A single exit flush handles all accumulated Like/Lock changes.
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [user?.uid]);
  const [favoriteContextMenuPosition, setFavoriteContextMenuPosition] = useState<{ songId: string; top: number; left: number } | null>(null);
  const [favoriteColorMap, setFavoriteColorMap] = useState<Record<string, string>>({});
  const [favoriteColorHydratedUid, setFavoriteColorHydratedUid] = useState<string | null>(null);
  const [activeFavoriteColorMenuId, setActiveFavoriteColorMenuId] = useState<string | null>(null);
  const [favoriteColorFilter, setFavoriteColorFilter] = useState<string>('all');
  const [favoriteColorSyncTick, setFavoriteColorSyncTick] = useState(0);
  const [isFavoriteAdminUser, setIsFavoriteAdminUser] = useState(false);
  const [favoriteUserProfile, setFavoriteUserProfile] = useState<any | null>(null);
  const favoriteColorMapRef = useRef<Record<string, string>>({});
  const favoriteColorBaselineRef = useRef<string>('{}');
  const favoriteColorDirtyRef = useRef(false);
  const pendingFavoriteColorIdsRef = useRef<Set<string>>(new Set());
  const favoriteColorsAutoSyncingRef = useRef(false);
  const favoriteColorAutoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const favoriteColorAutoRetryRef = useRef(0);
  const favoriteRemoteColorRef = useRef<Map<string,{color:string;version:number}>>(new Map());
  const favoritesRef = useRef<any[]>(favorites || []);
  const favoriteUserRef = useRef<User | null>(user);
  const [lastSelectionAction, setLastSelectionAction] = useState<'none' | 'lock' | 'unlock'>('none');
  const [pendingSelectionAction, setPendingSelectionAction] = useState<'delete' | 'lock' | 'unlock' | null>(null);
  const [favoriteSelectionMoreOpen, setFavoriteSelectionMoreOpen] = useState(false);
  // Existing Lite V2 drag-start event is emitted once, outside the hot loop.
  useEffect(() => {
    const onSplitDragStart = () => {
      setActiveFavoriteMenuId(null);
      setFavoriteContextMenuPosition(null);
      setActiveFavoriteColorMenuId(null);
      setShowSortPopup(false);
      setFavoriteSelectionMoreOpen(false);
    };
    window.addEventListener('soridraw-split-drag-start', onSplitDragStart);
    return () => window.removeEventListener('soridraw-split-drag-start', onSplitDragStart);
  }, []);
  const recentlyUnlockedFavoriteIdsRef = useRef<Set<string>>(new Set());
  const selectionLongPressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const selectionLongPressStartPointRef = useRef<{ x: number; y: number } | null>(null);
  const cardClickStartPointRef = useRef<{ x: number; y: number } | null>(null);
  const horizontalListDragRef = useRef<{
    element: HTMLElement;
    pointerId: number;
    startX: number;
    startScrollLeft: number;
    moved: boolean;
  } | null>(null);
  const suppressHorizontalListClickRef = useRef(false);
  const horizontalListClickTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const suppressNextCardClickRef = useRef(false);
  const suppressNextCardClickSongIdRef = useRef<string | null>(null);
  const selectionDragActiveRef = useRef(false);
  const selectionDragMovedRef = useRef(false);
  const selectionDragStartPointRef = useRef<{ x: number; y: number } | null>(null);
  const selectionDragStartSongIdRef = useRef<string | null>(null);
  const selectionDragActionRef = useRef<'select' | 'deselect'>('select');
  const selectionDragVisitedSongIdsRef = useRef<Set<string>>(new Set());
  // SORIDRAW_MUSIC_NOTE_IDLE_MOUSEMOVE_982
  const [isMusicNoteMousePressTracking, setIsMusicNoteMousePressTracking] = useState(false);
  const suppressSelectionDragClickRef = useRef(false);
  const selectionBeforeSelectAllRef = useRef<string[]>([]);
  const selectionHistoryPushedRef = useRef(false);
  const detailHistoryPushedRef = useRef(false);
  useEffect(() => {
    let cancelled = false;
    const loadUserProfile = async () => {
      if (!user?.uid) {
        if (!cancelled) {
          setIsFavoriteAdminUser(false);
          setFavoriteUserProfile(null);
        }
        return;
      }
      const cachedProfile = readUserProfileCache(user.uid);
      if (cachedProfile) {
        if (!cancelled) {
          setFavoriteUserProfile(cachedProfile);
          setIsFavoriteAdminUser(Boolean(cachedProfile.role === 'admin'));
        }
        return;
      }

      try {
        const snap = await getDoc(doc(db, 'users', user.uid));
        if (!cancelled) {
          const data: any | null = snap.exists() ? { uid: user.uid, ...snap.data() } : null;
          if (data) writeUserProfileCache(user.uid, data);
          setFavoriteUserProfile(data);
          setIsFavoriteAdminUser(Boolean(data && data.role === 'admin'));
        }
      } catch (error) {
        console.warn('favorite user profile check failed', error);
        if (!cancelled) {
          setFavoriteUserProfile(null);
          setIsFavoriteAdminUser(false);
        }
      }
    };
    loadUserProfile();
    return () => { cancelled = true; };
  }, [user?.uid]);


  const FAVORITE_COLOR_OPTIONS = [
    { value: 'gray', color: '#6b7280', label: '회색' },
    { value: 'red', color: '#ef4444', label: '빨강' },
    { value: 'orange', color: '#f97316', label: '주황' },
    { value: 'yellow', color: '#eab308', label: '노랑' },
    { value: 'green', color: '#22c55e', label: '초록' },
    { value: 'blue', color: '#3b82f6', label: '파랑' },
    { value: 'purple', color: '#a855f7', label: '보라' },
  ];
  // Filter UI is six colors (PREVIEW parity); saved orange remains valid.
  const FAVORITE_COLOR_FILTER_OPTIONS = FAVORITE_COLOR_OPTIONS.filter((color) => color.value !== 'orange');

  const hasConfirmedFavoriteColor = (song: any, preview: { color: string; version: number }): boolean => {
    if (!Object.prototype.hasOwnProperty.call(song, 'favoriteColorTag')) return false;
    const value = song.favoriteColorTag;
    if (value !== null && !FAVORITE_COLOR_OPTIONS.some(option => option.value === value)) return false;
    return (value ?? 'gray') === preview.color || Number(song.updatedAtMs || 0) > preview.version;
  };

  const getFavoriteColorValue = (song: any): string => {
    const id = String(song?.id || '');
    const local = favoriteColorMap[id];
    const isValid = (value: unknown) => FAVORITE_COLOR_OPTIONS.some(option => option.value === value);
    if (pendingFavoriteColorIdsRef.current.has(id) && isValid(local)) return local;
    const remote = favoriteRemoteColorRef.current.get(id);
    if (song && remote && isValid(remote.color) && !hasConfirmedFavoriteColor(song, remote)) return remote.color;
    if (song && Object.prototype.hasOwnProperty.call(song, 'favoriteColorTag')) {
      return isValid(song.favoriteColorTag) ? song.favoriteColorTag : 'gray';
    }
    if (song && Object.prototype.hasOwnProperty.call(song, 'colorTag')) {
      return isValid(song.colorTag) ? song.colorTag : 'gray';
    }
    const legacy = [song?.favoriteColor, song?.noteColor, song?.color].find(isValid);
    return (legacy as string | undefined) || (isValid(local) ? local : 'gray');
  };

  const getFavoriteColorHex = (songId: string, song?: any) => {
    const saved = song ? getFavoriteColorValue(song) : (favoriteColorMap[songId] || 'gray');
    return FAVORITE_COLOR_OPTIONS.find(c => c.value === saved)?.color || '#6b7280';
  };

  // Two devices confirmed a different title of the same song. The later confirmation (RTDB order) is kept; the
  // earlier one is never lost silently: both values are shown to the user and this device follows the later one.
  const announceSupersededTitle = (songId: string, keys: string[]) => {
    const uid = String(auth.currentUser?.uid || '');
    if (!uid || !keys.length) return;
    const remote = favoritesStore.getRemoteMusicNoteTitlePatch(uid, songId);
    const mine = favoritesStore.getLocalMusicNoteTitlePatch(uid, songId);
    // Keys that carry the same value on both devices need no message.
    const differing = keys.filter(titleKey => String(remote[titleKey] ?? '') !== String(mine[titleKey] ?? ''));
    if (!differing.length) return;
    // Every key of this device's unsaved title that is held back is listed (also those the other device did not touch).
    const labels: Record<string, string> = { title: '제목', koreanTitle: '한글 제목', englishTitle: '영문 제목', displayGenre: '장르' };
    const heldList = MUSIC_NOTE_TITLE_PATCH_KEYS.filter(titleKey => Object.hasOwn(mine, titleKey))
      .map(titleKey => labels[titleKey] + ' "' + String(mine[titleKey] ?? '') + '"' + (Object.hasOwn(remote, titleKey) ? ' ← 다른 기기 "' + String(remote[titleKey] ?? '') + '"' : ''))
      .join(', ');
    showFavoriteToast('다른 기기에서 이 곡 제목을 더 나중에 확정해 그 값을 따릅니다. 이 기기에서 먼저 입력한 제목은 지우지 않고 보류했으며 자동으로 저장하지 않습니다(' + heldList + '). 다른 기기의 저장이 확인되면 정리되고, 확인되지 않으면 곡을 다시 열어 제목을 새로 확정해 복구할 수 있습니다.', 10000);
    if (activeFavoriteEditorSongIdRef.current === songId) {
      // The open detail follows the later confirmation too, so list, detail and what gets saved agree.
      if (keys.includes('title') && typeof remote.title === 'string') { setOriginalTitle(remote.title); setEditedTitle(remote.title); }
      if (keys.includes('koreanTitle') && typeof remote.koreanTitle === 'string') { setOriginalKoreanTitle(cleanTitlePart(remote.koreanTitle)); setEditedKoreanTitle(cleanTitlePart(remote.koreanTitle)); }
      if (keys.includes('englishTitle') && typeof remote.englishTitle === 'string') { setOriginalEnglishTitle(cleanTitlePart(remote.englishTitle)); setEditedEnglishTitle(cleanTitlePart(remote.englishTitle)); }
    }
    setSelectedSong((current: any) => current && getFavoriteDocumentId(current) === songId
      ? { ...current, ...Object.fromEntries(keys.filter(titleKey => Object.hasOwn(remote, titleKey)).map(titleKey => [titleKey, remote[titleKey]])) }
      : current);
  };
  const showFavoriteToast = (message: string, displayMs = 2200) => {
    if (favoriteToastTimerRef.current) {
      clearTimeout(favoriteToastTimerRef.current);
    }
    setFavoriteToastMessage(message);
    favoriteToastTimerRef.current = setTimeout(() => {
      setFavoriteToastMessage(null);
      favoriteToastTimerRef.current = null;
    }, displayMs);
  };
  useEffect(() => {
    const onSuperseded = (event: Event) => {
      const detail = (event as CustomEvent).detail || {};
      announceSupersededTitle(String(detail.sourceId || ''), Array.isArray(detail.keys) ? detail.keys.map(String) : []);
    };
    window.addEventListener('soridraw:music-note-title-superseded', onSuperseded);
    return () => window.removeEventListener('soridraw:music-note-title-superseded', onSuperseded);
  }, []);

  useEffect(() => {
    const onFolderStorageRisk506 = (event: Event) => {
      const detail = (event as CustomEvent<{ uid?: string }>).detail;
      if (!user?.uid || detail?.uid !== user.uid) return;
      showFavoriteToast('기기 저장공간 부족: 폴더 변경을 서버에 저장하는 중입니다. 저장 완료 전 앱을 닫지 마세요.', 10000);
    };
    window.addEventListener(MUSIC_NOTE_FOLDER_QUOTA_RISK_EVENT, onFolderStorageRisk506);
    return () => window.removeEventListener(MUSIC_NOTE_FOLDER_QUOTA_RISK_EVENT, onFolderStorageRisk506);
  }, [user?.uid]);

  const handleManualFavoriteSync = async () => {
    if (!onManualSyncFavorites || isManualSyncingFavorites) return;
    setIsManualSyncingFavorites(true);
    try {
      const result = await onManualSyncFavorites();
      showFavoriteToast(result?.message || (result?.ok ? '뮤직노트를 동기화했습니다.' : '동기화에 실패했습니다.'));
    } catch (error) {
      console.error('manual favorite sync failed:', error);
      showFavoriteToast('동기화에 실패했습니다.');
    } finally {
      setIsManualSyncingFavorites(false);
    }
  };

  const requestMusicNoteLogin = () => {
    setActiveFavoriteMenuId(null);
    setMusicNoteShareInfo(null);
    if (typeof onLogin === 'function') {
      onLogin();
      return;
    }
    showFavoriteToast('로그인이 필요합니다.');
  };

  const getMusicNoteMemo = (song: any): string => String(song?.musicNoteMemo || song?.noteMemo || song?.memo || '');

  const getCurrentFavoriteCreatorName = () => getCreatorNicknameFromProfile(favoriteUserProfile, user);

  const getMusicNoteCreatorUid = (song: any): string => {
    const rawUid = song?.originalCreatorUid
      || song?.originalOwnerUid
      || song?.creatorUid
      || song?.ownerUid
      || song?.createdByUid
      || (!isSharedMusicNoteItem(song) ? song?.uid : null);
    return typeof rawUid === 'string' ? rawUid.trim() : '';
  };

  const getMusicNoteCreatorNickname = (song: any): string => {
    if (!song) return '';
    const uid = getMusicNoteCreatorUid(song);
    const email = song?.creatorEmail || song?.ownerEmail || '';

    // Check if it is a shared note to avoid mistakenly treating the current saving user as the creator
    const isShared = isSharedMusicNoteItem(song);
    const isOwnNote = isShared
      ? Boolean(user?.uid && uid === user.uid)
      : Boolean(user?.uid && (uid === user.uid || song?.uid === user.uid || song?.ownerUid === user.uid || song?.creatorUid === user.uid));

    if (isOwnNote) {
      return getCurrentFavoriteCreatorName();
    }

    // Prioritize the requested stored fields: "originalCreatorNickname", "creatorNickname", "creatorDisplayName" (as creatorDisplayId), "creatorName", "ownerNickname", etc.
    const storedPriorityCandidates = [
      song?.originalCreatorNickname,
      song?.creatorNickname,
      song?.originalCreatorDisplayName,
      song?.creatorDisplayName,
      song?.creatorDisplayId,
      song?.originalCreatorName,
      song?.creatorName,
      song?.originalOwnerNickname,
      song?.ownerNickname,
      song?.originalOwnerName,
      song?.ownerName,
      song?.ownerDisplayName,
      song?.createdByName,
    ];

    // First search: Look for real non-temporary names stored in these candidates
    for (const value of storedPriorityCandidates) {
      const text = normalizeCreatorNickname(value, uid, email);
      if (text && !/^소리드로우[0-9A-F]{7}$/i.test(text)) {
        return text;
      }
    }

    // Fallback 1: Retreive creator profile fetched from the database
    const profileName = uid && Object.prototype.hasOwnProperty.call(creatorNameByUid, uid)
      ? normalizeTrustedCreatorNickname(creatorNameByUid[uid], uid, email)
      : '';
    if (profileName && !/^소리드로우[0-9A-F]{7}$/i.test(profileName)) {
      return profileName;
    }

    // Fallback 2: Any stored candidates (including existing temporary ones)
    for (const value of storedPriorityCandidates) {
      const text = normalizeCreatorNickname(value, uid, email);
      if (text) {
        return text;
      }
    }

    if (uid || email) return makeTemporaryCreatorId(uid || email);
    return '';
  };

  const getSharedMusicNoteCreator = (song: any): string => getMusicNoteCreatorNickname(song);

  const getCreatorNameForMusicNoteShare = (song: any): string => {
    if (isSharedMusicNoteItem(song)) return getMusicNoteCreatorNickname(song);
    return getCurrentFavoriteCreatorName();
  };

  const getCreatorUidForMusicNoteShare = (song: any): string | null => {
    if (isSharedMusicNoteItem(song)) {
      return song?.originalCreatorUid || song?.creatorUid || song?.originalOwnerUid || song?.ownerUid || null;
    }
    return user?.uid || null;
  };

  useEffect(() => {
    const uids: string[] = Array.from(new Set<string>(
      activeFavoriteSource
        .map((song: any) => getMusicNoteCreatorUid(song))
        .filter((uid: string): uid is string => Boolean(uid) && !Object.prototype.hasOwnProperty.call(creatorNameByUid, uid))
    ));

    if (uids.length === 0) return;

    let cancelled = false;
    (async () => {
      const entries: Array<[string, string]> = await Promise.all(uids.map(async (uid): Promise<[string, string]> => {
        try {
          const cachedProfile = readUserProfileCache(uid);
          if (cachedProfile) {
            return [uid, getCreatorNicknameFromProfile(cachedProfile, null)];
          }
          const snap = await getDoc(doc(db, 'users', uid));
          if (!snap.exists()) return [uid, ''];
          const data: any = snap.data();
          const cached = writeUserProfileCache(uid, { ...data, uid });
          return [uid, getCreatorNicknameFromProfile(cached, null)];
        } catch {
          return [uid, ''];
        }
      }));

      if (cancelled) return;
      setCreatorNameByUid(prev => {
        const next = { ...prev };
        entries.forEach(([uid, name]) => {
          next[uid] = name || '';
        });
        return next;
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [activeFavoriteSource, creatorNameByUid]);

  const normalizeMusicNoteDuplicateText = (value: any): string => String(value || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim();

  const getMusicNoteDuplicateKey = (song: any): string => {
    const titles = getNormalizedTitles(song);
    const title = normalizeMusicNoteDuplicateText(`${titles.korean || ''}|${titles.english || ''}|${song?.title || ''}`);
    const prompt = normalizeMusicNoteDuplicateText(song?.prompt || '');
    const lyricKo = normalizeMusicNoteDuplicateText(song?.lyrics?.korean || '');
    const lyricEn = normalizeMusicNoteDuplicateText(song?.lyrics?.english || '');
    const source = normalizeMusicNoteDuplicateText(`${song?.originalFavoriteId || ''}|${song?.sharedNoteShareId || ''}|${song?.sunoShareUrl || ''}`);
    return [source, title, prompt, lyricKo, lyricEn].filter(Boolean).join('::') || String(song?.id || 'unknown');
  };

  const saveMusicNoteMemo = async (song: any) => {
    if (!song?.id || isMusicNoteSharedView) return;
    if (!user?.uid) {
      requestMusicNoteLogin();
      return;
    }

    const nextMemo = favoriteMemoDrafts[song.id];
    if (nextMemo === undefined) return;

    const currentMemo = getMusicNoteMemo(song);
    if (nextMemo === currentMemo) return;

    setFavoriteMemoSavingIds(prev => ({ ...prev, [song.id]: true }));
    try {
      const now = Date.now();
      await queueFavoriteDetailPatch(song.id, {
        musicNoteMemo: nextMemo,
        noteMemo: nextMemo,
        memoUpdatedAt: now,
      });
      setFavoriteMemoDrafts(prev => {
        const next = { ...prev };
        delete next[song.id];
        return next;
      });
      showFavoriteToast('메모 변경을 반영했습니다.');
    } catch (error) {
      console.error('music note memo draft save failed:', error);
      showFavoriteToast('메모 반영에 실패했습니다.');
    } finally {
      setFavoriteMemoSavingIds(prev => {
        const next = { ...prev };
        delete next[song.id];
        return next;
      });
    }
  };

  const copyTextWithFallback = async (text: string) => {
    try {
      if (navigator.clipboard?.writeText && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // fallback below
    }

    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', 'true');
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      textarea.style.top = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      return copied;
    } catch {
      return false;
    }
  };

  useEffect(() => {
    if ((window as any).Kakao && !(window as any).Kakao.isInitialized()) {
      (window as any).Kakao.init("YOUR_KAKAO_JAVASCRIPT_KEY");
    }
  }, []);

  useEffect(() => {
    const noteShareId = musicNoteShareParam;
    if (!noteShareId) {
      setIsMusicNoteSharedView(false);
      setSharedMusicNoteSongs([]);
      setShowMusicNoteKakaoWarning(false);
      return;
    }

    let cancelled = false;
    setIsMusicNoteSharedView(true);
    setSharedMusicNoteLoading(true);
    setSharedMusicNoteError(false);
    if (isKakaoInAppBrowser) setShowMusicNoteKakaoWarning(true);

    (async () => {
      try {
        const shareSnap = await getDoc(doc(db, 'suno_shares', noteShareId));
        if (!shareSnap.exists() || shareSnap.data()?.isPublic !== true) {
          if (!cancelled) {
            setSharedMusicNoteSongs([]);
            setSharedMusicNoteError(false);
          }
          return;
        }

        const data: any = shareSnap.data();
        const rawSongs = Array.isArray(data.songs) ? data.songs : (data.song ? [data.song] : []);
        const shareCreator = getFavoriteCreatorId(data, null);
        const normalized = rawSongs.map((song: any, index: number) => ({
          ...song,
          id: song?.id || `shared-note-${noteShareId}-${index}`,
          originalFavoriteId: song?.originalFavoriteId || song?.id || null,
          ownerUid: song?.originalOwnerUid || song?.ownerUid || data?.originalOwnerUid || data?.ownerUid || null,
          creatorUid: song?.originalCreatorUid || song?.creatorUid || song?.ownerUid || data?.originalCreatorUid || data?.creatorUid || data?.ownerUid || null,
          originalOwnerUid: song?.originalOwnerUid || song?.ownerUid || data?.originalOwnerUid || data?.ownerUid || null,
          originalCreatorUid: song?.originalCreatorUid || song?.creatorUid || song?.ownerUid || data?.originalCreatorUid || data?.creatorUid || data?.ownerUid || null,
          ownerNickname: song?.originalOwnerNickname || song?.ownerNickname || data?.originalOwnerNickname || data?.ownerNickname || shareCreator,
          creatorNickname: song?.originalCreatorNickname || song?.creatorNickname || data?.originalCreatorNickname || data?.creatorNickname || shareCreator,
          creatorDisplayId: song?.originalCreatorDisplayId || song?.creatorDisplayId || data?.originalCreatorDisplayId || data?.creatorDisplayId || shareCreator,
          creatorName: song?.originalCreatorName || song?.creatorName || data?.originalCreatorName || data?.creatorName || shareCreator,
          originalOwnerNickname: song?.originalOwnerNickname || song?.ownerNickname || data?.originalOwnerNickname || data?.ownerNickname || shareCreator,
          originalCreatorNickname: song?.originalCreatorNickname || song?.creatorNickname || data?.originalCreatorNickname || data?.creatorNickname || shareCreator,
          originalCreatorDisplayId: song?.originalCreatorDisplayId || song?.creatorDisplayId || data?.originalCreatorDisplayId || data?.creatorDisplayId || shareCreator,
          originalCreatorName: song?.originalCreatorName || song?.creatorName || data?.originalCreatorName || data?.creatorName || shareCreator,
          ownerEmail: song?.ownerEmail || data?.ownerEmail || null,
          creatorEmail: song?.creatorEmail || data?.creatorEmail || null,
          createdAtMs: getTimestampMs(song?.originalCreatedAtMs || song?.createdAtMs || song?.originalCreatedAt || song?.createdAt || song?.timestamp || data?.originalCreatedAtMs || data?.createdAtMs || data?.originalCreatedAt || data?.createdAt || data?.timestamp) || undefined,
          originalCreatedAtMs: getTimestampMs(song?.originalCreatedAtMs || song?.createdAtMs || song?.originalCreatedAt || song?.createdAt || song?.timestamp || data?.originalCreatedAtMs || data?.createdAtMs || data?.originalCreatedAt || data?.createdAt || data?.timestamp) || undefined,
          createdAt: song?.originalCreatedAt || song?.createdAt || data?.originalCreatedAt || data?.createdAt || null,
          originalCreatedAt: song?.originalCreatedAt || song?.createdAt || data?.originalCreatedAt || data?.createdAt || null,
          timestamp: song?.timestamp || data?.timestamp || null,
          sharedNoteShareId: noteShareId,
          isSharedMusicNote: true,
          sharedReadOnly: true,
          isLocked: false,
        }));

        if (!cancelled) {
          setSharedMusicNoteSongs(normalized);
          setSharedMusicNoteError(false);
          setSharedMusicNoteTitle(data?.title || '공유 뮤직노트');
        }
      } catch (error: any) {
        const code = String(error?.code || '');
        if (code !== 'permission-denied') {
          console.error('music note share load failed:', error);
        }
        if (!cancelled) {
          setSharedMusicNoteSongs([]);
          setSharedMusicNoteError(code && code !== 'permission-denied');
        }
      } finally {
        if (!cancelled) setSharedMusicNoteLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isKakaoInAppBrowser, musicNoteShareParam]);


  useEffect(() => {
    if (!user?.uid || typeof window === 'undefined') return;
    const uid = user.uid;

    const applyStructurePayload = (itemJson: string, signalVersion = 0) => {
      if (!itemJson) return;
      try {
        const parsed = JSON.parse(itemJson);
        if (parsed?.__musicNoteStructureSync !== true || !parsed?.data || typeof parsed.data !== 'object') return;
        const patch = parsed.data as Record<string, any>;

        if (patch.musicNoteCardStateDelta && typeof patch.musicNoteCardStateDelta === 'object') {
          const deltaId = String(patch.musicNoteCardStateDelta.id || '').trim();
          const deltaItem = patch.musicNoteCardStateDelta.item;
          if (deltaId && deltaItem && typeof deltaItem === 'object') {
            const current = readMusicNoteCardStateLocal(uid);
            const normalizedDelta = normalizeMusicNoteCardState({ items: { [deltaId]: deltaItem } }).items[deltaId];
            if (normalizedDelta) {
              const merged: MusicNoteCardStateSnapshot = {
                schemaVersion: 1,
                items: { ...current.items, [deltaId]: normalizedDelta },
                updatedAtMs: Math.max(Number(current.updatedAtMs || 0), Number(normalizedDelta.updatedAtMs || 0)),
              };
              writeMusicNoteCardStateLocal(uid, merged);
              patch.musicNoteCardState = merged;
            }
            delete patch.musicNoteCardStateDelta;
          }
        }

        const structureVersion = Math.max(
          Number(patch.musicNoteStructureVersion || 0),
          Number(signalVersion || 0),
          Number(readMusicNoteStructureCache(uid)?.version || 0),
        );
        publishMusicNoteStructureSession(uid, projectMusicNoteStructureData(patch), structureVersion, true);
      } catch {}
    };

    const handleStructureSync = (event: Event) => {
      const detail = (event as CustomEvent<{ uid?: string; operation?: string; itemJson?: string }>).detail;
      if (!detail || String(detail.uid || '') !== uid || String(detail.operation || '') !== 'structure-update') return;
      applyStructurePayload(String(detail.itemJson || ''), Number((detail as any).version || 0));
    };

    window.addEventListener(MUSIC_NOTE_SYNC_EVENT, handleStructureSync as EventListener);
    const pending = readPendingMusicNoteSyncSignal(uid);
    if (pending?.operation === 'structure-update') applyStructurePayload(String(pending.itemJson || ''), Number(pending.version || 0));
    return () => window.removeEventListener(MUSIC_NOTE_SYNC_EVENT, handleStructureSync as EventListener);
  }, [user?.uid]);

  useEffect(() => {
    if (!user?.uid) {
      setMyNoteFolders(DEFAULT_MY_NOTE_FOLDERS);
      setSharedNoteFolders(DEFAULT_SHARED_NOTE_FOLDERS);
      setSelectedMyNoteFolderId('default');
      setSelectedSharedNoteFolderId('default');
      return;
    }

    let active = true;
    const applyFolderData = (data: any) => {
      if (!active) return;
      const stored = data?.musicNoteFolders || {};
      const nextMy = normalizeMusicNoteFolders(stored.myNote || data?.myNoteFolders, DEFAULT_MY_NOTE_FOLDERS);
      const nextShared = normalizeMusicNoteFolders(stored.sharedNote || data?.sharedNoteFolders, DEFAULT_SHARED_NOTE_FOLDERS);
      setMyNoteFolders(nextMy);
      setSharedNoteFolders(nextShared);
      setSelectedMyNoteFolderId((prev) => nextMy.some((folder) => folder.id === prev) ? prev : 'default');
      setSelectedSharedNoteFolderId((prev) => nextShared.some((folder) => folder.id === prev) ? prev : 'default');
    };

    const unsubscribe = subscribeMusicNoteStructureDocument(user.uid, applyFolderData);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [user?.uid]);

  useEffect(() => {
    myNoteFoldersRef.current = myNoteFolders;
  }, [myNoteFolders]);

  useEffect(() => {
    sharedNoteFoldersRef.current = sharedNoteFolders;
  }, [sharedNoteFolders]);

  useEffect(() => {
    if (!user?.uid) return;
    const uid = user.uid;
    resumeMusicNoteFolderStructureBatch(uid);
    const flushOnPageHide = () => {
      void flushMusicNoteFolderStructureBatch(uid);
    };
    window.addEventListener('pagehide', flushOnPageHide);
    return () => {
      window.removeEventListener('pagehide', flushOnPageHide);
    };
  }, [user?.uid]);

  useEffect(() => () => {
    if (musicNoteFolderPressTimerRef.current) window.clearTimeout(musicNoteFolderPressTimerRef.current);
    document.body.classList.remove('soridraw-folder-dragging');
  }, []);

  const persistMusicNoteFolders = async (
    mode: MusicNoteFolderMode,
    folders: MusicNoteFolder[],
    options: { immediate?: boolean } = {},
  ) => {
    if (!user?.uid) return;
    const normalized = normalizeMusicNoteFolders(
      folders,
      mode === 'sharedNote' ? DEFAULT_SHARED_NOTE_FOLDERS : DEFAULT_MY_NOTE_FOLDERS,
    );
    const structureVersion = getNextMusicNoteStructureVersion(user.uid);
    const folderItems = normalized.map((folder, index) => ({
      id: folder.id,
      title: folder.title,
      order: folder.order || index + 1,
      isDefault: Boolean(folder.isDefault || folder.id === 'default'),
      createdAt: folder.createdAt || Date.now(),
      updatedAt: Date.now(),
    }));
    const folderPatch = {
      [mode]: folderItems,
      updatedAt: Date.now(),
    };
    const structureSyncPatch = {
      musicNoteFolders: folderPatch,
      musicNoteStructureVersion: structureVersion,
    };

    if (options.immediate) {
      await runV1MutationBoundary({
        domain: 'musicNote',
        operation: 'structure-update',
        uid: user.uid,
        affectedCount: 1,
        syncStructure: structureSyncPatch,
      }, setDoc(doc(db, 'user_structures', user.uid), structureSyncPatch, { merge: true }));
      markMusicNoteFolderStructureCommitted(user.uid, mode, structureVersion);
      publishMusicNoteStructureSession(user.uid, structureSyncPatch, structureVersion, true);
      return;
    }

    // app296 — folder metadata is local/RTDB-first. The other device sees this
    // immediately, while Firestore canonical persistence collapses to the final
    // My/Shared structure after 60 seconds of quiet.
    publishMusicNoteStructureSession(user.uid, structureSyncPatch, structureVersion, true);
    // Persist the pending final state before waiting on the network so reload,
    // app backgrounding, or a failed RTDB request cannot lose the canonical intent.
    queueMusicNoteFolderStructureBatch(user.uid, mode, folderItems, structureVersion);
    let finalVersion = structureVersion;
    try {
      const liveVersion = await publishMusicNoteStructureDelta(user.uid, structureSyncPatch);
      finalVersion = Math.max(finalVersion, Number(liveVersion || 0));
    } catch (error) {
      console.warn('Music Note folder live sync signal failed; canonical batch remains queued.', error);
    }
    if (finalVersion !== structureVersion) {
      publishMusicNoteStructureSession(user.uid, {
        ...structureSyncPatch,
        musicNoteStructureVersion: finalVersion,
      }, finalVersion, true);
      queueMusicNoteFolderStructureBatch(user.uid, mode, folderItems, finalVersion);
    }
  };

  const closeMusicNoteFolderPicker = () => {
    if (folderPickerBusyRef.current) return;
    if (window.history.state?.favoritesOverlay === 'folder-picker') {
      window.history.back();
    } else {
      setMusicNoteFolderPicker(null);
    }
  };

  useEffect(() => {
    if (!musicNoteFolderPicker) return;
    window.history.pushState({ ...window.history.state, favoritesOverlay: 'folder-picker' }, '', window.location.href);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onBack = (event: PopStateEvent) => {
      event.stopImmediatePropagation();
      if (folderPickerBusyRef.current) {
        window.history.pushState({ ...event.state, favoritesOverlay: 'folder-picker' }, '', window.location.href);
        return;
      }
      setMusicNoteFolderPicker(null);
      setMusicNoteFolderCreateTitle(null);
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.stopImmediatePropagation();
      event.preventDefault();
      closeMusicNoteFolderPicker();
    };
    window.addEventListener('popstate', onBack, true);
    window.addEventListener('keydown', onEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('popstate', onBack, true);
      window.removeEventListener('keydown', onEscape);
    };
  }, [musicNoteFolderPicker]);

  const openMusicNoteFolderPicker = (songIds: string[], preferredMode?: MusicNoteFolderMode) => {
    const safeSongIds = Array.from(new Set(songIds.filter(Boolean)));
    if (safeSongIds.length === 0) return;
    const mode: MusicNoteFolderMode = preferredMode || (musicNoteViewMode === 'sharedNote' ? 'sharedNote' : 'myNote');
    // All folders common to the selected canonical songs start checked. For
    // a single song this is its exact existing shortcut set; no folder is
    // prechecked for an unassigned original.
    const source = favoritesStore.getFavorites();
    const savedSets = safeSongIds.map((id) => {
      const song = source.find((item: any) => getFavoriteDocumentId(item) === id || String(item?.id || '') === id)
        || activeFavoriteSource.find((item: any) => getFavoriteDocumentId(item) === id || String(item?.id || '') === id);
      return mode === 'myNote' ? getMyNoteFolderIdsFromSong(song) : [];
    });
    const existing = mode === 'myNote' && savedSets.length > 0
      ? savedSets[0].filter(id => savedSets.every(ids => ids.includes(id)))
      : [];
    setMusicNoteFolderPicker({ mode, songIds: safeSongIds });
    setMusicNoteFolderTargetId(null);
    setMusicNoteFolderTargetIds(existing);
    setMusicNoteFolderInitialIds(existing);
    setMusicNoteFolderCreateTitle(null);
    setActiveFavoriteMenuId(null);
  };

  const patchMusicNoteFolderMoveLocally = (songIds: string[], updates: Record<string, any>) => {
    const targetIdSet = new Set(songIds.filter(Boolean));
    if (targetIdSet.size === 0) return;

    const patchList = (list: any[]) => (list || []).map((song) => {
      if (!targetIdSet.has(song?.id)) return song;
      return { ...song, ...updates };
    });

    favoritesStore.setFavorites(patchList(favoritesStore.getFavorites().map(song => favoritesStore.getMusicNoteTitleSource(song))));
    setServerSearchFavorites((prev) => patchList(prev));
    setSelectedSong((prev) => (prev?.id && targetIdSet.has(prev.id) ? { ...prev, ...updates } : prev));

    if (!user?.uid) return;
    try {
      const cacheKey = `soridraw_favorites_cache_${user.uid}`;
      const cachedRaw = largeCacheGetItem(cacheKey);
      if (!cachedRaw) return;

      const cachedList = JSON.parse(cachedRaw);
      if (!Array.isArray(cachedList)) return;

      largeCacheSetItem(cacheKey, JSON.stringify(patchList(cachedList)));
    } catch (error) {
      console.warn('music note folder local cache patch failed:', error);
    }
  };

  const commitMusicNoteFolderUpdates = async (
    songIds: string[],
    updates: Record<string, any>,
    operation: 'folder-update' | 'folder-rename' | 'folder-delete' = 'folder-update',
  ) => {
    const sourceFavorites = favoritesStore.getFavorites();
    for (let index = 0; index < songIds.length; index += MUSIC_NOTE_FOLDER_WRITE_BATCH_LIMIT) {
      const chunk = songIds.slice(index, index + MUSIC_NOTE_FOLDER_WRITE_BATCH_LIMIT);
      const batch = writeBatch(db);
      chunk.forEach((id) => {
        batch.update(doc(db, 'favorites', id), updates);
      });
      // Every committed row feeds the exact Catalog delta; the RTDB signal
      // bounds its own payload to 10 ids (truncated flag) in buildSignal.
      const syncItems = chunk.map((id) => {
        const source = sourceFavorites.find((item: any) => String(item?.firestoreId || item?.id || '') === id);
        return source ? { ...source, ...updates, id, firestoreId: id, updatedAtMs: Date.now() } : null;
      }).filter(Boolean);
      await runV1MutationBoundary({
        domain: 'musicNote',
        operation,
        uid: user?.uid || '',
        documentIds: chunk,
        affectedCount: chunk.length,
        syncItems,
      }, batch.commit());
    }
  };

  // Write only songs whose membership changed, one canonical favorite update
  // per song, chunked through the existing mutation/sync boundary.
  const commitMusicNoteIndividualFolderPatches = async (
    patches: { id: string; updates: Record<string, any> }[],
    operation: 'folder-update' | 'folder-delete' = 'folder-update',
    exactSources: any[] = [],
  ) => {
    const sourceFavorites = favoritesStore.getFavorites();
    const exactById = new Map(exactSources.map(song => [getFavoriteDocumentId(song), song]));
    for (let index = 0; index < patches.length; index += MUSIC_NOTE_FOLDER_WRITE_BATCH_LIMIT) {
      const chunk = patches.slice(index, index + MUSIC_NOTE_FOLDER_WRITE_BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const { id, updates } of chunk) batch.update(doc(db, 'favorites', id), updates);
      const syncItems = chunk.map(({ id, updates }) => {
        // A selected row may come from serverSearchFavorites and not yet exist
        // in favoritesStore. The Firestore commit still succeeded, so resolve
        // its exact source from the active page/search lists before staging
        // the matching Catalog delta.
        const source = exactById.get(id)
          || sourceFavorites.find((song: any) => getFavoriteDocumentId(song) === id)
          || activeFavoriteSource.find((song: any) => getFavoriteDocumentId(song) === id)
          || favorites.find((song: any) => getFavoriteDocumentId(song) === id);
        return source ? { ...source, ...updates, id, firestoreId: id, updatedAtMs: Date.now() } : null;
      }).filter(Boolean);
      await runV1MutationBoundary({
        domain: 'musicNote', operation, uid: user?.uid || '',
        documentIds: chunk.map(({ id }) => id), affectedCount: chunk.length, syncItems,
      }, batch.commit());
    }
  };

  const patchMusicNoteIndividualFolderChangesLocally = (
    patches: { id: string; updates: Record<string, any> }[],
  ) => {
    const byId = new Map(patches.map(({ id, updates }) => [id, updates]));
    const patchList = (songs: any[]) => (songs || []).map(song => {
      const patch = byId.get(getFavoriteDocumentId(song));
      return patch ? { ...song, ...patch } : song;
    });
    favoritesStore.setFavorites(patchList(favoritesStore.getFavorites().map(song => favoritesStore.getMusicNoteTitleSource(song))));
    setServerSearchFavorites(prev => patchList(prev));
    setSelectedSong(prev => prev ? patchList([prev])[0] : prev);
    if (!user?.uid) return;
    try {
      const key = `soridraw_favorites_cache_${user.uid}`;
      const raw = largeCacheGetItem(key);
      if (raw) {
        const cached = JSON.parse(raw);
        if (Array.isArray(cached)) largeCacheSetItem(key, JSON.stringify(patchList(cached)));
      }
    } catch (error) {
      console.warn('music note multi-folder local cache patch failed:', error);
    }
  };

  const buildMyNoteFolderMembershipPatch = (ids: string[], folders: MusicNoteFolder[]) => {
    const primary = ids[0] || null;
    return {
      noteFolderIds: ids,
      // Alias read by older catalog projections, so the full membership survives.
      musicNoteFolderIds: ids,
      noteFolderId: primary,
      noteFolderTitle: primary ? (folders.find(folder => folder.id === primary)?.title || null) : null,
      noteFolderUpdatedAt: Date.now(),
    };
  };

  // Adds one My Note picker operation's edited shortcuts without replacing other memberships.
  const saveSongsToMusicNoteFolder = async (
    folderId: string,
  ) => {
    const uid = user?.uid;
    if (!uid || folderPickerBusyRef.current || auth.currentUser?.uid !== uid) return;
    const picker = musicNoteFolderPicker;
    if (!picker) return;
    const folders = picker.mode === 'sharedNote' ? sharedNoteFolders : myNoteFolders;
    const targetSongIds = [...new Set(picker.songIds.filter(Boolean))];
    if (targetSongIds.length === 0) return;

    folderPickerBusyRef.current = true;
    setFolderPickerBusy(true);
    let closeAfterSave = false;
    try {
      if (picker.mode === 'myNote') {
        // Existing checked folders are preserved. Only changed folder links
        // affect each selected original; other originals/folders are untouched.
        const added = musicNoteFolderTargetIds.filter(id => !musicNoteFolderInitialIds.includes(id));
        const removed = musicNoteFolderInitialIds.filter(id => !musicNoteFolderTargetIds.includes(id));
        const source = favoritesStore.getFavorites();
        const selectedSources = targetSongIds.map(id => {
          const song = source.find((item: any) => getFavoriteDocumentId(item) === id || String(item?.id || '') === id)
            || activeFavoriteSource.find((item: any) => getFavoriteDocumentId(item) === id || String(item?.id || '') === id);
          if (!song || !getFavoriteDocumentId(song)) throw new Error('FOLDER_SOURCE_NOT_FOUND');
          return song;
        });
        const exactSources: any[] = [];
        // An older shared Catalog could strip noteFolderIds. Check only those
        // deliberately selected originals before adding/removing folders.
        // No collection scan, no page-entry read, no mutation on read failure.
        for (let index = 0; index < selectedSources.length; index += 10) {
          const group = selectedSources.slice(index, index + 10);
          const hydrated = await Promise.all(group.map(async (song) => {
            if (Array.isArray(song.noteFolderIds) || Array.isArray(song.musicNoteFolderIds)) return song;
            const id = getFavoriteDocumentId(song);
            const snap = await getDocFromServer(doc(db, 'favorites', id));
            if (!snap.exists()) throw new Error('FOLDER_CANONICAL_MISSING');
            const original = snap.data() as Record<string, any>;
            if (String(original.uid || '') !== uid || isFavoriteSoftRemoved(original) || isFavoriteInTrash(original)) {
              throw new Error('FOLDER_CANONICAL_OWNER_OR_STATE_MISMATCH');
            }
            // A previously saved multi-folder link can be correct in Firestore
            // while absent from the old R2/catalog summary. A deliberate Save
            // may repair this missing projection even if membership is unchanged.
            return { ...song, ...original, id, firestoreId: id, __musicNoteFolderCatalogWasIncomplete: true };
          }));
          exactSources.push(...hydrated);
        }
        if (auth.currentUser?.uid !== uid) throw new Error('FOLDER_ACCOUNT_CHANGED');
        const patches = exactSources.flatMap((song) => {
          const before = getMyNoteFolderIdsFromSong(song);
          const after = [...before.filter(existingId => !removed.includes(existingId))];
          for (const addedId of added) if (!after.includes(addedId)) after.push(addedId);
          const unchanged = before.length === after.length && before.every((existingId, i) => after[i] === existingId);
          if (!getFavoriteDocumentId(song) || (unchanged && song.__musicNoteFolderCatalogWasIncomplete !== true)) return [];
          return [{ id: getFavoriteDocumentId(song), updates: buildMyNoteFolderMembershipPatch(after, folders) }];
        });
        if (patches.length === 0) {
          showFavoriteToast('변경된 폴더가 없습니다.');
          return;
        }
        await commitMusicNoteIndividualFolderPatches(patches, 'folder-update', exactSources);
        patchMusicNoteIndividualFolderChangesLocally(patches);
        showFavoriteToast(`${patches.length}곡의 폴더 저장을 변경했습니다.`);
        // Keep Note Space and the bottom selection bar: another destination
        // can be added without losing the original song selection.
      } else {
        // Shared Note retains its existing single-folder contract.
        const folder = folders.find(item => item.id === folderId);
        if (!folder) return;
        const updates = {
          sharedNoteFolderId: folder.id, sharedNoteFolderTitle: folder.title,
          sharedNoteFolderUpdatedAt: Date.now(),
        };
        await commitMusicNoteFolderUpdates(targetSongIds, updates);
        patchMusicNoteFolderMoveLocally(targetSongIds, updates);
        showFavoriteToast(`${folder.title} 폴더에 저장했습니다.`);
      }
      closeAfterSave = true;
    } catch (error) {
      console.error('save music note folder failed:', error);
      showFavoriteToast('폴더 저장에 실패했습니다.');
    } finally {
      folderPickerBusyRef.current = false;
      setFolderPickerBusy(false);
      if (closeAfterSave) closeMusicNoteFolderPicker();
    }
  };

  const commitCreateAndSaveMusicNoteFolder = async () => {
    if (!user?.uid || !musicNoteFolderPicker || folderPickerBusyRef.current) return;

    const picker = musicNoteFolderPicker;
    const mode = picker.mode;
    const folders = mode === 'sharedNote' ? sharedNoteFolders : myNoteFolders;
    const trimmedTitle = (musicNoteFolderCreateTitle || '').trim();

    if (folders.length >= 10) {
      showFavoriteToast('최대 개수까지 생성되었습니다.');
      return;
    }
    if (!trimmedTitle) {
      showFavoriteToast('폴더 이름을 입력해주세요.');
      return;
    }
    if (trimmedTitle.length > 20) {
      showFavoriteToast('폴더 이름은 최대 20자까지 가능합니다.');
      return;
    }
    if (folders.some((folder) => folder.title === trimmedTitle)) {
      showFavoriteToast('같은 이름의 폴더가 이미 있습니다.');
      return;
    }

    folderPickerBusyRef.current = true;
    setFolderPickerBusy(true);
    const now = Date.now();
    const nextFolder: MusicNoteFolder = {
      id: `note-${mode}-${now}`,
      title: trimmedTitle,
      order: folders.length + 1,
      createdAt: now,
      updatedAt: now,
    };
    const nextFolders = [...folders, nextFolder];

    if (mode === 'sharedNote') {
      setSharedNoteFolders(nextFolders);
    } else {
      setMyNoteFolders(nextFolders);
    }

    try {
      await persistMusicNoteFolders(mode, nextFolders);
      // Folder creation selects a pending destination; actual songs move on confirm.
      if (mode === 'myNote') {
        setMusicNoteFolderTargetIds(prev => prev.includes(nextFolder.id) ? prev : [...prev, nextFolder.id]);
      } else {
        setMusicNoteFolderTargetId(nextFolder.id);
      }
      setMusicNoteFolderCreateTitle(null);
    } catch (error) {
      console.error('create and save music note folder failed:', error);
      if (mode === 'sharedNote') setSharedNoteFolders(folders);
      else setMyNoteFolders(folders);
      showFavoriteToast('새 폴더 저장에 실패했습니다.');
    } finally {
      folderPickerBusyRef.current = false;
      setFolderPickerBusy(false);
    }
  };

  const removeSongsFromCurrentMusicNoteFolder = async (songIds: string[], modeOverride?: MusicNoteFolderMode): Promise<boolean> => {
    if (!user?.uid) return false;
    const mode = modeOverride || (musicNoteViewMode === 'sharedNote' ? 'sharedNote' : musicNoteViewMode === 'myNote' ? 'myNote' : null);
    const safeSongIds = Array.from(new Set(songIds.filter(Boolean)));
    if (!mode || safeSongIds.length === 0) return false;

    const updates = mode === 'sharedNote'
      ? { sharedNoteFolderId: null, sharedNoteFolderTitle: null, sharedNoteFolderUpdatedAt: Date.now() }
      : { noteFolderId: null, noteFolderTitle: null, noteFolderUpdatedAt: Date.now() };

    try {
      if (mode === 'myNote') {
        // Remove only the current folder shortcut; other folders keep the song.
        const folderId = selectedMyNoteFolderId;
        const source = favoritesStore.getFavorites();
        const patches = safeSongIds.flatMap(id => {
          const song = source.find((item: any) => getFavoriteDocumentId(item) === id || String(item?.id || '') === id)
            || activeFavoriteSource.find((item: any) => getFavoriteDocumentId(item) === id || String(item?.id || '') === id);
          if (!song || !getFavoriteDocumentId(song)) return [];
          const existing = getMyNoteFolderIdsFromSong(song);
          if (!existing.includes(folderId)) return [];
          const remaining = existing.filter(existingId => existingId !== folderId);
          return [{ id: getFavoriteDocumentId(song), updates: buildMyNoteFolderMembershipPatch(remaining, myNoteFolders) }];
        });
        if (patches.length > 0) {
          await commitMusicNoteIndividualFolderPatches(patches);
          patchMusicNoteIndividualFolderChangesLocally(patches);
        }
      } else {
        await commitMusicNoteFolderUpdates(safeSongIds, updates);
        patchMusicNoteFolderMoveLocally(safeSongIds, updates);
      }
      showFavoriteToast(`${safeSongIds.length}곡을 현재 폴더에서 제거했습니다.`);
      return true;
    } catch (error) {
      console.error('remove songs from music note folder failed:', error);
      showFavoriteToast('폴더에서 제거하지 못했습니다.');
      return false;
    }
  };

  const moveSongsToFavoriteTrash = async (songIds: string[]): Promise<boolean> => {
    if (!user?.uid) return false;
    const safeSongIds = Array.from(new Set(songIds.filter(Boolean)));
    if (safeSongIds.length === 0) return false;

    const trashedAt = Date.now();
    const updates = {
      hidden: true,
      favoriteHidden: true,
      isPublic: false,
      deletedAt: serverTimestamp(),
      trashedAt,
    };

    try {
      await Promise.all(safeSongIds.map((id) => Promise.resolve(updateFavorite(id, updates))));
      showFavoriteToast(`${safeSongIds.length}곡을 휴지통으로 이동했습니다.`);
      return true;
    } catch (error) {
      console.error('move songs to favorite trash failed:', error);
      showFavoriteToast('휴지통 이동에 실패했습니다.');
      return false;
    }
  };

  const restoreSongsFromFavoriteTrash = async (songIds: string[]): Promise<boolean> => {
    if (!user?.uid) return false;
    const safeSongIds = Array.from(new Set(songIds.filter(Boolean)));
    if (safeSongIds.length === 0) return false;

    const updates = {
      hidden: false,
      favoriteHidden: false,
      deletedAt: null,
      trashedAt: null,
    };

    try {
      await Promise.all(safeSongIds.map((id) => Promise.resolve(updateFavorite(id, updates))));
      showFavoriteToast(`${safeSongIds.length}곡을 복구했습니다.`);
      return true;
    } catch (error) {
      console.error('restore songs from favorite trash failed:', error);
      showFavoriteToast('복구에 실패했습니다.');
      return false;
    }
  };

  const permanentlyDeleteFavoriteSongs = async (songIds: string[]): Promise<boolean> => {
    if (!user?.uid) return false;
    const safeSongIds = Array.from(new Set(songIds.filter(Boolean)));
    if (safeSongIds.length === 0) return false;

    try {
      const targetSongs = safeSongIds.map((id) => {
        const sourceSong = activeFavoriteSource.find((song) => getFavoriteDocumentId(song) === id || song?.id === id);
        return sourceSong
          ? { ...sourceSong, id: getFavoriteDocumentId(sourceSong) || id, isLocked: false, __forceDeleteFavoriteById: true }
          : { id, isLocked: false, __forceDeleteFavoriteById: true };
      });
      await Promise.all(targetSongs.map((song) => Promise.resolve(toggleFavorite(song as any))));
      showFavoriteToast(`${safeSongIds.length}곡을 영구 삭제했습니다.`);
      return true;
    } catch (error) {
      console.error('permanently delete favorite songs failed:', error);
      showFavoriteToast('영구 삭제에 실패했습니다.');
      return false;
    }
  };

  const handleSelectionRestoreFromTrash = () => {
    if (selectedSongIds.length === 0) return;
    restoreSongsFromFavoriteTrash(selectedSongIds).then((restored) => {
      if (restored) {
        setFavoriteSelectionMoreOpen(false);
        exitSelectionMode();
      }
    });
  };

  const handleSelectionPermanentDeleteFromTrash = () => {
    if (selectedSongIds.length === 0) return;
    openMusicNoteDeleteDialog(activeFavoriteSource.filter(song => selectedSongIds.includes(song.id)), 'selection', true);
  };

  const deleteSongsByMusicNoteContext = async (songs: any[]): Promise<boolean> => {
    const deletableSongs = songs.filter((song) => getFavoriteDocumentId(song) && !isMusicNoteCardLocked(song));
    if (deletableSongs.length === 0) {
      showFavoriteToast(songs.length === 0 ? '삭제할 곡을 선택해주세요.' : '잠긴 곡은 삭제할 수 없습니다.');
      return false;
    }

    // The folder item is only a shortcut to the canonical Note Space song.
    // Deleting that shortcut must NEVER move the canonical original to Trash.
    if (musicNoteViewMode === 'myNote' || musicNoteViewMode === 'sharedNote') {
      return removeSongsFromCurrentMusicNoteFolder(
        deletableSongs.map(getFavoriteDocumentId),
        musicNoteViewMode,
      );
    }
    // Only deleting a canonical Note Space item moves its original to Trash.
    if (musicNoteViewMode !== 'noteSpace' || isMusicNoteSharedView) return false;
    return moveSongsToFavoriteTrash(deletableSongs.map(getFavoriteDocumentId));
  };

  // A confirmation dialog is a purely local intent until its final button.
  const openMusicNoteDeleteDialog = (
    songs: any[],
    after: 'selection' | 'detail' | 'none' = 'none',
    permanent = false,
  ) => {
    if (!user?.uid || (permanent && !favoriteTrashView)) return;
    const eligible = songs.filter(song => getFavoriteDocumentId(song) && (permanent ? isFavoriteInTrash(song) : !isMusicNoteCardLocked(song)));
    if (eligible.length === 0) {
      showFavoriteToast('삭제할 수 있는 곡이 없습니다. 잠금 상태를 확인해주세요.');
      return;
    }
    setFavoriteSelectionMoreOpen(false);
    setMusicNoteDeleteDialog({
      songs: eligible,
      after,
      permanent,
      uid: user.uid,
      view: musicNoteViewMode,
      folderId: musicNoteViewMode === 'sharedNote' ? selectedSharedNoteFolderId : selectedMyNoteFolderId,
    });
  };

  const confirmMusicNoteDeleteDialog = async () => {
    const request = musicNoteDeleteDialog;
    if (!request || musicNoteDeleteBusyRef.current) return;
    const currentFolderId = musicNoteViewMode === 'sharedNote' ? selectedSharedNoteFolderId : selectedMyNoteFolderId;
    if (request.uid !== auth.currentUser?.uid || request.view !== musicNoteViewMode
      || (request.permanent && !favoriteTrashView)
      || (request.view !== 'noteSpace' && request.folderId !== currentFolderId)) {
      setMusicNoteDeleteDialog(null);
      return;
    }
    musicNoteDeleteBusyRef.current = true;
    setMusicNoteDeleteBusy(true);
    try {
      const success = request.permanent
        ? await permanentlyDeleteFavoriteSongs(request.songs.map(getFavoriteDocumentId))
        : await deleteSongsByMusicNoteContext(request.songs);
      if (!success) return;
      setMusicNoteDeleteDialog(null);
      if (request.after === 'selection') exitSelectionMode();
      if (request.after === 'detail') {
        closeSelectedSong();
      }
    } catch (error) {
      console.error('Music Note deletion confirmation failed:', error);
      showFavoriteToast('삭제에 실패했습니다. 다시 시도해주세요.');
    } finally {
      musicNoteDeleteBusyRef.current = false;
      setMusicNoteDeleteBusy(false);
    }
  };

  useEffect(() => {
    if (!musicNoteDeleteDialog) return;
    const originalOverflow = document.body.style.overflow;
    const originalOverscroll = document.body.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'contain';
    return () => {
      document.body.style.overflow = originalOverflow;
      document.body.style.overscrollBehavior = originalOverscroll;
    };
  }, [musicNoteDeleteDialog]);


  const normalizeFavoriteSunoLink = (link: any, index = 0): FavoriteSunoLink | null => {
    const rawUrl = String(link?.url || link?.sunoShareUrl || link?.sunoUrl || '').trim();
    if (!rawUrl) return null;

    const rankValue = Number(link?.rank);
    const coverUrl = typeof link?.coverUrl === 'string'
      ? link.coverUrl
      : typeof link?.imageUrl === 'string'
        ? link.imageUrl
        : typeof link?.thumbnailUrl === 'string'
          ? link.thumbnailUrl
          : null;

    return {
      url: rawUrl,
      title: typeof link?.title === 'string' ? link.title : null,
      coverUrl,
      durationSeconds: typeof link?.durationSeconds === 'number' ? link.durationSeconds : null,
      durationText: typeof link?.durationText === 'string' ? link.durationText : null,
      rank: rankValue === 1 || rankValue === 2 ? rankValue as 1 | 2 : (index === 0 ? 1 : 2),
      updatedAt: typeof link?.updatedAt === 'number' ? link.updatedAt : undefined,
      fetchedAt: typeof link?.fetchedAt === 'number' ? link.fetchedAt : undefined,
    };
  };

  const getFavoriteSunoLinks = (song: any): FavoriteSunoLink[] => {
    const rawLinks = Array.isArray(song?.sunoLinks)
      ? song.sunoLinks
      : Array.isArray(song?.sunoShareLinks)
        ? song.sunoShareLinks
        : [];

    const list = rawLinks.map((link: any, index: number) => normalizeFavoriteSunoLink(link, index)).filter(Boolean) as FavoriteSunoLink[];

    if (list.length > 0) return list.slice(0, 2);

    const legacyUrl = String(song?.sunoShareUrl || song?.sunoUrl || song?.sunoSongUrl || '').trim();
    if (!legacyUrl) return [];

    return [{
      url: legacyUrl,
      title: song?.sunoTitle || null,
      coverUrl: song?.sunoCoverUrl || song?.sunoImageUrl || song?.sunoArtworkUrl || null,
      durationSeconds: typeof song?.sunoDurationSeconds === 'number' ? song.sunoDurationSeconds : null,
      durationText: song?.sunoDurationText || null,
      rank: 1,
      updatedAt: song?.sunoShareUrlUpdatedAt || undefined,
      fetchedAt: song?.sunoCoverFetchedAt || undefined,
    }];
  };

  const getFavoriteSunoMainIndex = (song: any): 0 | 1 => {
    const links = getFavoriteSunoLinks(song);
    if (links.length <= 1) return 0;

    const saved = Number(song?.mainSunoIndex);
    if (saved === 0 || saved === 1) return saved as 0 | 1;

    const rankOneIndex = links.findIndex(link => Number(link.rank) === 1);
    return rankOneIndex === 1 ? 1 : 0;
  };

  const getFavoriteMainSunoLink = (song: any): FavoriteSunoLink | null => {
    const links = getFavoriteSunoLinks(song);
    if (!links.length) return null;
    return links[getFavoriteSunoMainIndex(song)] || links[0] || null;
  };

  const getFavoriteSunoLinkCount = (song: any): number => {
    return getFavoriteSunoLinks(song).filter(link => String(link?.url || '').trim()).length;
  };

  const getFavoriteSunoShareUrl = (song: any): string => {
    const mainUrl = String(getFavoriteMainSunoLink(song)?.url || '').trim();
    if (mainUrl) return mainUrl;
    return song?.isSharedMusicNote ? String(song?.audioUrl || '').trim() : '';
  };

  const buildFavoriteSunoMainSelectionUpdates = (song: any, requestedIndex: 0 | 1) => {
    const links = getFavoriteSunoLinks(song);
    const mainIndex = (requestedIndex === 1 && links[1] ? 1 : 0) as 0 | 1;
    const selected = links[mainIndex] || links[0] || null;
    const now = Date.now();
    const rankedLinks = links.map((link, index) => ({
      ...link,
      rank: index === mainIndex ? 1 as const : 2 as const,
    }));

    return {
      sunoLinks: rankedLinks,
      mainSunoIndex: mainIndex,
      sunoLinkCount: rankedLinks.length,
      sunoShareUrl: selected?.url || null,
      sunoShareUrlUpdatedAt: now,
      sunoCoverUrl: selected?.coverUrl || null,
      sunoTitle: selected?.title || null,
      sunoDurationSeconds: selected?.durationSeconds ?? null,
      sunoDurationText: selected?.durationText || null,
      sunoCoverFetchedAt: selected?.fetchedAt || now,
    };
  };

  const normalizeFavoriteSunoShareUrl = (value: string): string => {
    const raw = String(value || '').trim();
    if (!raw) return '';
    const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    try {
      const url = new URL(withProtocol);
      const host = url.hostname.toLowerCase();
      if (!host.includes('suno.com') && !host.includes('suno.ai')) {
        throw new Error('not suno url');
      }
      return url.toString();
    } catch {
      throw new Error('수노 공유 URL만 등록할 수 있습니다.');
    }
  };

  const getFavoriteSunoCoverUrl = (song: any): string => {
    return String(getFavoriteMainSunoLink(song)?.coverUrl || song?.sunoCoverUrl || song?.sunoImageUrl || song?.sunoArtworkUrl || '').trim();
  };

  const getFavoriteSunoDurationText = (song: any): string => {
    const mainLink = getFavoriteMainSunoLink(song);
    const savedText = String(mainLink?.durationText || song?.sunoDurationText || '').trim();
    if (savedText) return savedText;

    const seconds = Number(mainLink?.durationSeconds || song?.sunoDurationSeconds || 0);
    if (!Number.isFinite(seconds) || seconds <= 0) return '';

    const rounded = Math.round(seconds);
    const minutes = Math.floor(rounded / 60);
    const rest = rounded % 60;
    return `${minutes}:${String(rest).padStart(2, '0')}`;
  };

  const shouldRefreshFavoriteSunoMetadata = (song: any): boolean => {
    if (!getFavoriteSunoShareUrl(song)) return false;
    const title = String(getFavoriteMainSunoLink(song)?.title || song?.sunoTitle || '');
    return !getFavoriteSunoCoverUrl(song) || !getFavoriteSunoDurationText(song) || /&#\d+;|&#x[0-9a-f]+;/i.test(title);
  };

  const fetchFavoriteSunoShareMetadata = async (normalizedUrl: string) => {
    if (!user?.uid) return null;

    try {
      const token = await user.getIdToken();
      const res = await fetch(`${BASE_URL}/fetchSunoShareMetadata`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ url: normalizedUrl }),
      });

      const payload = await res.json().catch(() => null);
      if (!res.ok || !payload?.ok) {
        console.warn('[Suno URL metadata] fetch failed', payload);
        return null;
      }

      return {
        coverUrl: typeof payload.sunoCoverUrl === 'string' ? payload.sunoCoverUrl.trim() : '',
        title: typeof payload.sunoTitle === 'string' ? payload.sunoTitle.trim() : '',
        durationSeconds: typeof payload.sunoDurationSeconds === 'number' ? payload.sunoDurationSeconds : null,
        durationText: typeof payload.sunoDurationText === 'string' ? payload.sunoDurationText.trim() : '',
      };
    } catch (error) {
      console.warn('[Suno URL metadata] fetch failed', error);
      return null;
    }
  };

  const buildFavoriteSunoEditorState = (song: any): { inputs: [string, string]; mainIndex: 0 | 1 } => {
    const links = getFavoriteSunoLinks(song);
    return {
      inputs: [links[0]?.url || '', links[1]?.url || ''],
      mainIndex: getFavoriteSunoMainIndex(song),
    };
  };

  const openFavoriteSunoUrl = (song: any) => {
    const url = getFavoriteSunoShareUrl(song);
    if (!url) {
      showFavoriteToast('등록된 수노 URL이 없습니다.');
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const openFavoriteSunoLinkAt = (song: any, index: number) => {
    const links = getFavoriteSunoLinks(song);
    const url = String(links[index]?.url || '').trim();
    if (!url) {
      showFavoriteToast(`수노 URL ${index + 1}이 없습니다.`);
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const scrollDetailToSunoUrlSection = (behavior: ScrollBehavior = 'smooth') => {
    window.setTimeout(() => {
      detailSunoUrlSectionRef.current?.scrollIntoView({ behavior, block: 'start' });
      window.setTimeout(() => detailScrollContainerRef.current?.scrollBy({ top: -10, behavior }), 40);
    }, 80);
  };

  const openFavoriteSunoUrlEditor = (song: any) => {
    // Mobile safety: do not open the old tall URL-only modal.
    // Open Detail & Edit and move to the embedded SUNO URL section instead.
    pendingDetailSunoUrlScrollRef.current = true;
    setIsDetailSunoUrlHighlighted(true);
    void openFavoriteDetail(song);
    setSunoUrlEditorSong(null);
    setSunoUrlError('');
    setSunoUrlSaveStatus('idle');
    setDetailSunoUrlSaveStatus('idle');
    setActiveFavoriteMenuId(null);

    if (selectedSong?.id === song?.id) {
      scrollDetailToSunoUrlSection();
      window.setTimeout(() => setIsDetailSunoUrlHighlighted(false), 1400);
    }
  };

  const closeFavoriteSunoUrlEditor = () => {
    if (sunoUrlSaveResetTimerRef.current) {
      window.clearTimeout(sunoUrlSaveResetTimerRef.current);
      sunoUrlSaveResetTimerRef.current = null;
    }
    setSunoUrlEditorSong(null);
    setSunoUrlInputs(['', '']);
    setSunoUrlMainIndex(0);
    setSunoUrlError('');
    setSunoUrlSaveStatus('idle');
  };

  const clearFavoriteSunoSaveTimer = (source: 'modal' | 'detail') => {
    const ref = source === 'detail' ? detailSunoUrlSaveResetTimerRef : sunoUrlSaveResetTimerRef;
    if (ref.current) {
      window.clearTimeout(ref.current);
      ref.current = null;
    }
  };

  const setFavoriteSunoSaveStatus = (source: 'modal' | 'detail', status: 'idle' | 'saving' | 'saved') => {
    clearFavoriteSunoSaveTimer(source);
    if (source === 'detail') setDetailSunoUrlSaveStatus(status);
    else setSunoUrlSaveStatus(status);
  };

  const resetFavoriteSunoSaveStatusSoon = (source: 'modal' | 'detail') => {
    clearFavoriteSunoSaveTimer(source);
    const ref = source === 'detail' ? detailSunoUrlSaveResetTimerRef : sunoUrlSaveResetTimerRef;
    ref.current = window.setTimeout(() => {
      if (source === 'detail') setDetailSunoUrlSaveStatus('idle');
      else setSunoUrlSaveStatus('idle');
      ref.current = null;
    }, 1600);
  };

  const saveFavoriteSunoShareUrls = async (song: any, rawUrls: [string, string], requestedMainIndex: 0 | 1, source: 'modal' | 'detail' = 'modal') => {
    if (!song?.id) return;

    const normalizedSlots: (string | null)[] = [];
    const seen = new Set<string>();

    for (const raw of rawUrls) {
      const value = String(raw || '').trim();
      if (!value) {
        normalizedSlots.push(null);
        continue;
      }

      let normalized = '';
      try {
        normalized = normalizeFavoriteSunoShareUrl(value);
      } catch (error: any) {
        const message = error?.message || '수노 URL 형식을 확인해주세요.';
        if (source === 'detail') setDetailSunoUrlError(message);
        else setSunoUrlError(message);
        return;
      }

      if (seen.has(normalized)) {
        const message = '같은 수노 URL이 중복되어 있습니다.';
        if (source === 'detail') setDetailSunoUrlError(message);
        else setSunoUrlError(message);
        return;
      }

      seen.add(normalized);
      normalizedSlots.push(normalized);
    }

    const filled = normalizedSlots
      .map((url, index) => ({ url, index }))
      .filter((item): item is { url: string; index: number } => !!item.url);

    if (!filled.length) {
      if (source === 'detail' && getFavoriteSunoShareUrl(song)) {
        await removeFavoriteSunoShareUrl(song, 'detail');
        return;
      }
      const message = '수노 URL을 1개 이상 입력해주세요.';
      if (source === 'detail') setDetailSunoUrlError(message);
      else setSunoUrlError(message);
      return;
    }

    setFavoriteSunoSaveStatus(source, 'saving');
    if (source === 'detail') setDetailSunoUrlError('');
    else setSunoUrlError('');

    try {
      const mainSlotIndex = normalizedSlots[requestedMainIndex] ? requestedMainIndex : filled[0].index;
      const existingLinks = getFavoriteSunoLinks(song);
      const now = Date.now();

      const links: FavoriteSunoLink[] = [];
      for (const item of filled) {
        const existing = existingLinks.find(link => link.url === item.url);
        const metadata = await fetchFavoriteSunoShareMetadata(item.url);

        links.push({
          url: item.url,
          title: metadata?.title || existing?.title || null,
          coverUrl: metadata?.coverUrl || existing?.coverUrl || null,
          durationSeconds: metadata?.durationSeconds ?? existing?.durationSeconds ?? null,
          durationText: metadata?.durationText || existing?.durationText || null,
          rank: item.index === mainSlotIndex ? 1 : 2,
          updatedAt: now,
          fetchedAt: now,
        });
      }

      const rawMainIndex = links.findIndex(link => link.rank === 1);
      const mainIndex = (rawMainIndex === 1 ? 1 : 0) as 0 | 1;
      const mainLink = links[mainIndex] || links[0];

      const updates = {
        sunoLinks: links,
        mainSunoIndex: mainIndex,
        sunoLinkCount: links.length,
        sunoShareUrl: mainLink?.url || null,
        sunoShareUrlUpdatedAt: now,
        sunoCoverUrl: mainLink?.coverUrl || null,
        sunoTitle: mainLink?.title || null,
        sunoDurationSeconds: mainLink?.durationSeconds || null,
        sunoDurationText: mainLink?.durationText || null,
        sunoCoverFetchedAt: now,
      };

      // app353 — the full Catalog is authoritative on route re-entry. Persist the
      // already-known exact Detail media into the dedicated bounded local overlay
      // before that Catalog can replace the transient list row. This is local-only:
      // no Firestore/D1/RTDB read/write is added.
      if (user?.uid) {
        const canonicalId = getFavoriteDocumentId(song) || String(song.id || '').trim();
        if (canonicalId) {
          rememberMusicNoteMediaPreview(user.uid, {
            ...song,
            ...updates,
            id: canonicalId,
            firestoreId: canonicalId,
          }, now);
        }
      }

      if (source === 'detail') {
        await queueFavoriteDetailPatch(song.id, updates);
        await publishFavoriteSunoMediaDraft(song.id, updates);
      } else {
        await updateFavorite(song.id, updates);
      }

      const targetSongId = String(song.id || '');
      const detailSessionStillOpen = source === 'detail'
        && activeFavoriteEditorSongIdRef.current === targetSongId
        && favoriteEditorReadySongIdRef.current === targetSongId
        && popupOpenedSongIdRef.current === targetSongId;

      // Never reopen Detail & Edit from an async save completion. The previous closure still held
      // the old selectedSong after the user closed the window and called setSelectedSong(nextSong).
      // A functional update changes only an editor that is still open on this exact song.
      setSelectedSong((current: any) => {
        if (!current || String(current.id || '') !== targetSongId) return current;
        return { ...current, ...updates };
      });

      if (detailSessionStillOpen) {
        const nextSong = { ...(selectedSong?.id === song.id ? selectedSong : song), ...updates };
        const nextState = buildFavoriteSunoEditorState(nextSong);
        setDetailSunoUrlInputs(nextState.inputs);
        setDetailSunoUrlMainIndex(nextState.mainIndex);
        setDetailSunoUrlError('');
      }

      setFavoriteSunoSaveStatus(source, 'saved');
      resetFavoriteSunoSaveStatusSoon(source);
      if (source === 'modal') {
        window.setTimeout(() => closeFavoriteSunoUrlEditor(), 900);
      }
      showFavoriteToast(links.length > 1 ? '수노 URL 2곡을 연결했습니다.' : '수노 URL을 연결했습니다.');
    } catch (error) {
      console.error('[Suno URL] save failed', error);
      const message = '수노 URL 저장에 실패했습니다.';
      if (source === 'detail') setDetailSunoUrlError(message);
      else setSunoUrlError(message);
      setFavoriteSunoSaveStatus(source, 'idle');
    }
  };

  const saveFavoriteSunoShareUrl = async (song: any, rawUrl: string, source: 'modal' | 'detail' = 'modal') => {
    await saveFavoriteSunoShareUrls(song, [rawUrl, ''], 0, source);
  };

  const removeFavoriteSunoShareUrl = async (song: any, source: 'modal' | 'detail' = 'modal') => {
    if (!song?.id) return;
    setFavoriteSunoSaveStatus(source, 'saving');
    try {
      const updates = {
        sunoLinks: [],
        mainSunoIndex: 0,
        sunoLinkCount: 0,
        sunoShareUrl: null,
        sunoShareUrlUpdatedAt: Date.now(),
        sunoCoverUrl: null,
        sunoTitle: null,
        sunoDurationSeconds: null,
        sunoDurationText: null,
        sunoCoverFetchedAt: null,
      };
      if (source === 'detail') {
        await queueFavoriteDetailPatch(song.id, updates);
        await publishFavoriteSunoMediaDraft(song.id, updates);
      } else {
        await updateFavorite(song.id, updates);
      }
      const targetSongId = String(song.id || '');
      const detailSessionStillOpen = source === 'detail'
        && activeFavoriteEditorSongIdRef.current === targetSongId
        && favoriteEditorReadySongIdRef.current === targetSongId
        && popupOpenedSongIdRef.current === targetSongId;
      setSelectedSong((current: any) => {
        if (!current || String(current.id || '') !== targetSongId) return current;
        return { ...current, ...updates };
      });
      if (detailSessionStillOpen) {
        setDetailSunoUrlInputs(['', '']);
        setDetailSunoUrlMainIndex(0);
        setDetailSunoUrlError('');
      }
      setFavoriteSunoSaveStatus(source, 'saved');
      resetFavoriteSunoSaveStatusSoon(source);
      if (source === 'modal') {
        window.setTimeout(() => closeFavoriteSunoUrlEditor(), 900);
      }
      showFavoriteToast('수노 URL 연결을 제거했습니다.');
    } catch (error) {
      console.error('[Suno URL] remove failed', error);
      const message = '수노 URL 연결 제거에 실패했습니다.';
      if (source === 'detail') setDetailSunoUrlError(message);
      else setSunoUrlError(message);
      setFavoriteSunoSaveStatus(source, 'idle');
    }
  };

  const COLOR_SYNC_USAGE_KEY = 'soridraw.colorSyncUsage.v1';
  const getColorSyncDateKey = () => new Date().toISOString().slice(0, 10);
  const getScopedColorStorageKey = (baseKey: string) => `${baseKey}.${user?.uid || 'anonymous'}`;
  const serializeColorMap = (value: Record<string, string>) => JSON.stringify(Object.entries(value || {}).sort(([a], [b]) => a.localeCompare(b)));
  const getColorSyncUsageStorageKey = () => getScopedColorStorageKey(COLOR_SYNC_USAGE_KEY);
  const getFavoriteColorSyncCount = () => {
    try {
      const raw = localStorage.getItem(getColorSyncUsageStorageKey());
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed?.date === getColorSyncDateKey() ? Number(parsed?.count || 0) : 0;
    } catch {
      return 0;
    }
  };
  const markFavoriteColorSynced = () => {
    if (isFavoriteAdminUser) {
      setFavoriteColorSyncTick((v) => v + 1);
      return;
    }
    const next = Math.min(5, getFavoriteColorSyncCount() + 1);
    localStorage.setItem(getColorSyncUsageStorageKey(), JSON.stringify({ date: getColorSyncDateKey(), count: next }));
    setFavoriteColorSyncTick((v) => v + 1);
  };
  const favoriteColorSyncRemaining = isFavoriteAdminUser ? 5 : Math.max(0, 5 - getFavoriteColorSyncCount());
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
      console.warn('color map save failed', error);
    }
  };
  const getUnifiedColorSyncDescription = () => `색상 선택 즉시 기기 간 알림과 자동 저장이 시작됩니다.
저장이 끝나기 전에 앱을 닫으면 다음 실행 때 미완료 변경을 다시 처리합니다.
필요하면 이 버튼으로 저장을 다시 시도할 수 있습니다.`;

  const handleSyncFavoriteColors = async () => {
    if (!user) {
      showFavoriteToast('로그인이 필요합니다.');
      return;
    }
    if (!isFavoriteAdminUser && getFavoriteColorSyncCount() >= 5) {
      showFavoriteToast('오늘 색상 동기화 횟수를 모두 사용했습니다. 내일 다시 동기화됩니다.');
      return;
    }
    if (!pendingFavoriteColorIdsRef.current.size) {
      showFavoriteToast('동기화할 색상 변경 내역이 없습니다.');
      return;
    }
    favoriteColorAutoRetryRef.current = 0;
    await syncFavoriteColorsOnExit(false);
  };

  const scheduleFavoriteColorAutoSave = (delayMs = 220): void => {
    if (favoriteColorAutoSaveTimerRef.current) clearTimeout(favoriteColorAutoSaveTimerRef.current);
    favoriteColorAutoSaveTimerRef.current = setTimeout(() => {
      favoriteColorAutoSaveTimerRef.current = null;
      void syncFavoriteColorsOnExit(true);
    }, delayMs);
  };

  const syncFavoriteColorsOnExit = async (silent = true) => {
    const currentUser = favoriteUserRef.current;
    if (!currentUser || auth.currentUser?.uid !== currentUser.uid || favoriteColorsAutoSyncingRef.current) return;

    // Only explicit color clicks or their durable startup recovery may write.
    // Page hydration and unchanged route entry remain zero-write.
    if (!favoriteColorDirtyRef.current) return;

    const currentMap = favoriteColorMapRef.current || {};
    const existingIds = new Set((favoritesRef.current || []).map(song => song?.id).filter(Boolean));
    const entries = Array.from(pendingFavoriteColorIdsRef.current)
      .filter(id => existingIds.has(id))
      .map(id => ({ id, color: currentMap[id] || 'gray',
        pending: readColorPending(currentUser.uid, 'musicNote', id) }));
    if (entries.length === 0) return;

    favoriteColorsAutoSyncingRef.current = true;
    let failed = false;
    let settled = false;
    try {
      // Each successful row ACK is independent. An old response cannot clear
      // a newer click on the same song (including red -> gray -> red).
      for (const entry of entries) {
        if (auth.currentUser?.uid !== currentUser.uid) return;
        if (entry.pending && readColorPending(currentUser.uid, 'musicNote', entry.id)?.token !== entry.pending.token) continue;
        try {
          await updateFavorite(entry.id, { favoriteColorTag: entry.color === 'gray' ? null : entry.color } as any);
          if (auth.currentUser?.uid !== currentUser.uid) return;
          if (favoriteColorMapRef.current[entry.id] === entry.color
            && (!entry.pending || readColorPending(currentUser.uid, 'musicNote', entry.id)?.token === entry.pending.token)) {
            if (entry.pending) acknowledgeColorPending(currentUser.uid, 'musicNote', entry.pending);
            pendingFavoriteColorIdsRef.current.delete(entry.id);
            settled = true;
          }
        } catch (error) {
          failed = true;
          console.warn('favorite color write retained for retry', entry.id, error);
        }
      }
      favoriteColorDirtyRef.current = pendingFavoriteColorIdsRef.current.size > 0;
      if (!favoriteColorDirtyRef.current) {
        favoriteColorBaselineRef.current = serializeColorMap(favoriteColorMapRef.current);
      }
      if (!silent && !failed) markFavoriteColorSynced();
      if (!silent) showFavoriteToast(failed ? '색상 변경사항 저장에 실패했습니다.' : '색상 변경사항을 저장했습니다.');
    } finally {
      favoriteColorsAutoSyncingRef.current = false;
      if (settled && auth.currentUser?.uid === currentUser.uid) setFavoriteColorSyncTick(tick => tick + 1);
      if (auth.currentUser?.uid === currentUser.uid && failed && favoriteColorDirtyRef.current && favoriteColorAutoRetryRef.current < 2) {
        favoriteColorAutoRetryRef.current += 1;
        scheduleFavoriteColorAutoSave(favoriteColorAutoRetryRef.current === 1 ? 3000 : 12000);
      } else if (auth.currentUser?.uid === currentUser.uid && !failed && favoriteColorDirtyRef.current) {
        // A newer click occurred while the previous write was in flight.
        scheduleFavoriteColorAutoSave();
      } else if (!favoriteColorDirtyRef.current) {
        favoriteColorAutoRetryRef.current = 0;
      }
    }
  };

  useEffect(() => {
    return () => {
      if (favoriteColorAutoSaveTimerRef.current) clearTimeout(favoriteColorAutoSaveTimerRef.current);
      favoriteColorAutoSaveTimerRef.current = null;
      void syncFavoriteColorsOnExit(true);
    };
  }, [user?.uid]);

  useEffect(() => {
    return () => {
      if (favoriteToastTimerRef.current) {
        clearTimeout(favoriteToastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    favoriteColorMapRef.current = favoriteColorMap;
  }, [favoriteColorMap]);

  useEffect(() => {
    favoritesRef.current = favorites || [];
  }, [favorites]);

  useEffect(() => {
    if (!selectedSong?.id || isMusicNoteSharedView) return;
    const latestSong = (favorites || []).find((song: any) => song?.id === selectedSong.id);
    if (!latestSong) return;

    setSelectedSong((prev: any) => {
      if (!prev || prev.id !== latestSong.id) return prev;
      const catalogSummary = latestSong?.__catalogSummary === true;
      const pending = favoriteDetailPendingPatchRef.current.get(user?.uid || '', getFavoriteDocumentId(prev));
      const merged = {
        ...prev,
        ...latestSong,
        // A compact list row cannot revoke a successfully hydrated detail.
        __catalogSummary: catalogSummary ? prev.__catalogSummary : latestSong.__catalogSummary,
        // Catalog rows intentionally omit large detail fields. Never let a list refresh
        // replace an already hydrated editor value with an absent/empty summary value.
        prompt: catalogSummary ? prev.prompt : (latestSong.prompt ?? prev.prompt),
        musicNoteMemo: catalogSummary ? prev.musicNoteMemo : (latestSong.musicNoteMemo ?? prev.musicNoteMemo),
        noteMemo: catalogSummary ? prev.noteMemo : (latestSong.noteMemo ?? prev.noteMemo),
        lyrics: latestSong.lyrics
          ? { ...(prev.lyrics || {}), ...(latestSong.lyrics || {}) }
          : prev.lyrics,
        appliedKeywords: latestSong.appliedKeywords
          ? { ...(prev.appliedKeywords || {}), ...(latestSong.appliedKeywords || {}) }
          : prev.appliedKeywords,
      };
      return pending?.songId === getFavoriteDocumentId(prev)
        ? mergeMusicNoteDetailDraft(merged, pending.updates)
        : merged;
    });
  }, [favorites, selectedSong?.id, isMusicNoteSharedView]);

  // Cross-device Suno media can arrive while this exact Detail & Edit panel is
  // already open. The selectedSong object is refreshed from the list above, but
  // the editor intentionally skips same-song reinitialization. Refresh only the
  // Suno URL controls when the user is not in the middle of a local URL edit.
  useEffect(() => {
    if (!selectedSong?.id || isMusicNoteSharedView) return;
    const selectedSongId = String(selectedSong.id || '').trim();
    const latestSong = (favorites || []).find((song: any) => (
      String(song?.id || song?.firestoreId || '').trim() === selectedSongId
    ));
    if (!latestSong) return;

    const pending = favoriteDetailPendingPatchRef.current.get(user?.uid || '', selectedSongId);
    const pendingHasSunoMedia = pending?.songId === selectedSongId && [
      'sunoLinks', 'sunoShareUrl', 'mainSunoIndex', 'sunoCoverUrl',
    ].some((key) => Object.prototype.hasOwnProperty.call(pending.updates || {}, key));
    if (pendingHasSunoMedia) return;

    const currentState = buildFavoriteSunoEditorState(selectedSong);
    const editorHasUnsavedUrlInput = (
      currentState.inputs[0] !== detailSunoUrlInputs[0]
      || currentState.inputs[1] !== detailSunoUrlInputs[1]
      || currentState.mainIndex !== detailSunoUrlMainIndex
    );
    if (editorHasUnsavedUrlInput) return;

    const nextState = buildFavoriteSunoEditorState(latestSong);
    setDetailSunoUrlInputs(nextState.inputs);
    setDetailSunoUrlMainIndex(nextState.mainIndex);
    setDetailSunoUrlError('');
  }, [favorites, selectedSong?.id, isMusicNoteSharedView]);

  // A remote title/genre save should update an already-open Detail & Edit panel
  // without forcing a route round-trip. Never overwrite a local editor or a
  // locally pending title draft.
  useEffect(() => {
    if (!selectedSong?.id || isMusicNoteSharedView || isEditing) return;
    const selectedSongId = String(selectedSong.id || '').trim();
    const latestSong = (favorites || []).find((song: any) => (
      String(song?.id || song?.firestoreId || '').trim() === selectedSongId
    ));
    if (!latestSong) return;

    const pending = favoriteDetailPendingPatchRef.current.get(user?.uid || '', selectedSongId);
    const pendingHasTitle = pending?.songId === selectedSongId && [
      'title', 'koreanTitle', 'englishTitle', 'displayGenre',
    ].some((key) => Object.prototype.hasOwnProperty.call(pending.updates || {}, key));
    if (pendingHasTitle) return;

    const nextTitle = String(latestSong.title || '');
    const nextTitleGenre = getEditableFavoriteTitleGenre(latestSong);
    const nextKoreanTitle = cleanTitlePart(latestSong.koreanTitle || '');
    const nextEnglishTitle = cleanTitlePart(latestSong.englishTitle || '');
    if (
      nextTitle === originalTitle
      && nextTitleGenre === originalTitleGenre
      && nextKoreanTitle === originalKoreanTitle
      && nextEnglishTitle === originalEnglishTitle
    ) return;

    setOriginalTitle(nextTitle);
    setOriginalTitleGenre(nextTitleGenre);
    setOriginalKoreanTitle(nextKoreanTitle);
    setOriginalEnglishTitle(nextEnglishTitle);
    setEditedTitle(nextTitle);
    setEditedTitleGenre(nextTitleGenre);
    setEditedKoreanTitle(nextKoreanTitle);
    setEditedEnglishTitle(nextEnglishTitle);
  }, [favorites, selectedSong?.id, isMusicNoteSharedView, isEditing]);

  useEffect(() => {
    favoriteUserRef.current = user;
  }, [user]);

  useEffect(() => {
    try {
      const loaded = readLocalColorMap('soridraw.favoriteColorTags');
      const next = { ...loaded };
      pendingFavoriteColorIdsRef.current.clear();
      favoriteRemoteColorRef.current.clear();
      for (const entry of user?.uid ? listColorPending(user.uid, 'musicNote') : []) {
        pendingFavoriteColorIdsRef.current.add(entry.key);
        next[entry.key] = entry.color;
      }
      setFavoriteColorMap(next);
      favoriteColorMapRef.current = next;
      favoriteColorBaselineRef.current = serializeColorMap(loaded);
      favoriteColorDirtyRef.current = pendingFavoriteColorIdsRef.current.size > 0;
      setFavoriteColorHydratedUid(user?.uid || 'anonymous');
    } catch (error) {
      console.warn('favorite color map load failed', error);
    }
  }, [user?.uid]);

  useEffect(() => {
    if (!user?.uid || favoriteColorHydratedUid !== user.uid
      || pendingFavoriteColorIdsRef.current.size === 0 || favorites.length === 0) return;
    const activeIds = new Set(favorites.map(song => String(song?.id || '')));
    if ([...pendingFavoriteColorIdsRef.current].some(id => activeIds.has(id))) {
      scheduleFavoriteColorAutoSave(450);
    }
  }, [user?.uid, favoriteColorHydratedUid, favorites]);

  useEffect(() => {
    const onRemoteColor = (event: Event) => {
      const detail = (event as CustomEvent<{uid?:string;version?:number;changes?:Array<{scope:string;key:string;color:string}>}>).detail;
      if (!user?.uid || detail?.uid !== user.uid || !Array.isArray(detail.changes)) return;
      const version = Number(detail.version || 0);
      const accepted = detail.changes.filter(c => c.scope === 'musicNote'
        && c.key && !pendingFavoriteColorIdsRef.current.has(c.key) && FAVORITE_COLOR_OPTIONS.some(option => option.value === c.color)
        && version > Number(favoriteRemoteColorRef.current.get(c.key)?.version || 0));
      if (!accepted.length) return;
      const next = { ...favoriteColorMapRef.current };
      for (const change of accepted) {
        favoriteRemoteColorRef.current.set(change.key, {color:change.color,version});
        next[change.key] = change.color;
      }
      favoriteColorMapRef.current = next;
      setFavoriteColorMap(next);
      setFavoriteColorSyncTick(tick => tick + 1);
      // Remote visual state is not a new local Firestore mutation.
    };
    window.addEventListener(COLOR_SELECTION_SYNC_EVENT, onRemoteColor as EventListener);
    return () => window.removeEventListener(COLOR_SELECTION_SYNC_EVENT, onRemoteColor as EventListener);
  }, [user?.uid]);

  useEffect(() => {
    // Never write the initial empty React state over an existing device map
    // before that account's scoped map has been hydrated.
    if (favoriteColorHydratedUid !== (user?.uid || 'anonymous')) return;
    writeLocalColorMap('soridraw.favoriteColorTags', favoriteColorMap);
  }, [favoriteColorMap, favoriteColorHydratedUid, user?.uid]);

  useEffect(() => {
    const applyRecoveredColors = (event: Event) => {
      const detail = (event as CustomEvent<{uid?:string; baseKey?:string}>).detail;
      if (!user?.uid || detail?.uid !== user.uid
        || detail.baseKey !== 'soridraw.favoriteColorTags') return;
      const recovered = readLocalColorMap('soridraw.favoriteColorTags');
      setFavoriteColorMap(previous => {
        let next: Record<string,string> | null = null;
        for (const [id, color] of Object.entries(recovered)) {
          if (pendingFavoriteColorIdsRef.current.has(id) ||
            !FAVORITE_COLOR_OPTIONS.some(option => option.value === color) ||
            Object.prototype.hasOwnProperty.call(previous, id)) continue;
          if (!next) next = { ...previous };
          next[id] = color;
        }
        return next || previous;
      });
    };
    window.addEventListener(SORIDRAW_COLOR_LOCAL_RECOVERY_EVENT, applyRecoveredColors);
    return () => window.removeEventListener(SORIDRAW_COLOR_LOCAL_RECOVERY_EVENT, applyRecoveredColors);
  }, [user?.uid]);

  useEffect(() => {
    // Absence of a color field in a legacy/R2 Catalog summary is NOT the same
    // as an explicit server-side gray reset. Never erase a device's surviving
    // color merely because a projected row omitted the canonical color field.
    if (favoriteColorHydratedUid !== (user?.uid || 'anonymous')) return;
    const authoritative = new Map<string, string>();
    for (const song of favorites || []) {
      const id = String(song?.id || '').trim();
      if (!id || pendingFavoriteColorIdsRef.current.has(id)) continue;
      const remote = favoriteRemoteColorRef.current.get(id);
      if (remote && !hasConfirmedFavoriteColor(song, remote)) continue;
      if (remote) favoriteRemoteColorRef.current.delete(id);
      const hasModern = Object.prototype.hasOwnProperty.call(song, 'favoriteColorTag');
      const hasAlias = Object.prototype.hasOwnProperty.call(song, 'colorTag');
      if (!hasModern && !hasAlias) continue;
      const value = hasModern ? song.favoriteColorTag : song.colorTag;
      authoritative.set(id, FAVORITE_COLOR_OPTIONS.some(option => option.value === value)
        ? String(value) : 'gray');
    }
    if (authoritative.size === 0) return;
    setFavoriteColorMap(prev => {
      let next: Record<string, string> | null = null;
      for (const [id, current] of authoritative) {
        if (pendingFavoriteColorIdsRef.current.has(id)) continue;
        const old = prev[id] || 'gray';
        if (old === current) continue;
        if (!next) next = { ...prev };
        if (current === 'gray') delete next[id];
        else next[id] = current;
      }
      return next || prev;
    });
  }, [favorites, favoriteColorHydratedUid, user?.uid, favoriteColorSyncTick]);

  useEffect(() => {
    const closeMenus = () => {
      setActiveFavoriteMenuId(null);
      setActiveFavoriteColorMenuId(null);
    };
    document.addEventListener('click', closeMenus);
    return () => document.removeEventListener('click', closeMenus);
  }, []);

  useEffect(() => {
    return () => clearSelectionLongPressTimer();
  }, []);

  useEffect(() => {
    if (isSelectionMode && !selectionHistoryPushedRef.current) {
      window.history.pushState({ favoritesOverlay: 'selection-mode' }, '');
      selectionHistoryPushedRef.current = true;
    }

    if (!isSelectionMode) {
      selectionHistoryPushedRef.current = false;
    }
  }, [isSelectionMode]);

  useEffect(() => {
    if (selectedSong && !detailHistoryPushedRef.current) {
      window.history.pushState({ favoritesOverlay: 'song-detail' }, '');
      detailHistoryPushedRef.current = true;
    }

    if (!selectedSong) {
      detailHistoryPushedRef.current = false;
    }
  }, [selectedSong]);

  const navigate = useNavigate();

  useEffect(() => {
    if (selectedSong) {
      const selectedSongId = String(selectedSong.id || '');
      if (!favoriteDetailServerBaselineRef.current || favoriteDetailServerBaselineRef.current.songId !== selectedSongId) {
        favoriteDetailServerBaselineRef.current = { songId: selectedSongId, data: selectedSong };
      }
      if (
        favoriteEditorReadySongIdRef.current === selectedSongId &&
        popupOpenedSongIdRef.current === selectedSongId
      ) {
        return;
      }
      const sourceTitle = selectedSong.title || '';
      const sourceTitles = getNormalizedTitles(selectedSong);
      const sourceTitleGenre = getEditableFavoriteTitleGenre(selectedSong);
      const sourceKoreanTitle = cleanTitlePart(sourceTitles.korean);
      const sourceEnglishTitle = cleanTitlePart(sourceTitles.english);
      const sourceKorean = normalizeFavoriteLyricsForDisplay(selectedSong.lyrics?.korean || '');
      const sourceEnglish = normalizeFavoriteLyricsForDisplay(selectedSong.lyrics?.english || '');
      const sourcePrompt = normalizeFavoritePromptForDisplay(selectedSong.prompt || '');

      // Always hydrate the editor from the currently opened song itself.
      // Do not restore cross-screen drafts here: stale drafts were able to attach
      // song A's fields to song B and then save them on browser back navigation.
      activeFavoriteEditorSongIdRef.current = selectedSongId;
      favoriteEditorReadySongIdRef.current = selectedSongId;
      popupOpenedSongIdRef.current = selectedSongId;
      setFavoriteDetailSaveStatus(favoriteDetailPendingPatchRef.current.get(user?.uid || '', selectedSongId) ? 'pending' : 'idle');
      skipNextFavoriteDraftSaveRef.current = false;

      setOriginalLyricsKo(sourceKorean);
      setOriginalLyricsEn(sourceEnglish);
      setOriginalTitle(sourceTitle);
      setOriginalTitleGenre(sourceTitleGenre);
      setOriginalKoreanTitle(sourceKoreanTitle);
      setOriginalEnglishTitle(sourceEnglishTitle);
      setOriginalPrompt(sourcePrompt);
      setEditedTitle(sourceTitle);
      setEditedTitleGenre(sourceTitleGenre);
      setEditedKoreanTitle(sourceKoreanTitle);
      setEditedEnglishTitle(sourceEnglishTitle);
      setEditedKoreanLyrics(sourceKorean);
      setEditedEnglishLyrics(sourceEnglish);
      setEditedPrompt(sourcePrompt);
      setIsEditing(false);
      setActiveEditSection(null);
      setForeignTargetLanguage(inferForeignLyricTargetLanguage(sourceEnglish));
      const nextSunoState = buildFavoriteSunoEditorState(selectedSong);
      setDetailSunoUrlInputs(nextSunoState.inputs);
      setDetailSunoUrlMainIndex(nextSunoState.mainIndex);
      setDetailSunoUrlError('');
      setIsSyncEnabled(false);
      setDrafts(prev => {
        if (!prev[selectedSongId]) return prev;
        const next = { ...prev };
        delete next[selectedSongId];
        return next;
      });
    } else {
      setOriginalLyricsKo('');
      setOriginalLyricsEn('');
      setOriginalTitle('');
      setOriginalTitleGenre('');
      setOriginalKoreanTitle('');
      setOriginalEnglishTitle('');
      setOriginalPrompt('');
      setEditedTitleGenre('');
      setEditedKoreanTitle('');
      setEditedEnglishTitle('');
      popupOpenedSongIdRef.current = null;
      activeFavoriteEditorSongIdRef.current = null;
      favoriteEditorReadySongIdRef.current = null;
      favoriteDetailServerBaselineRef.current = null;
      setFavoriteDetailSaveStatus('idle');
      skipNextFavoriteDraftSaveRef.current = false;
      setActiveEditSection(null);
      setForeignTargetLanguage('English');
      setDetailSunoUrlInputs(['', '']);
      setDetailSunoUrlMainIndex(0);
      setDetailSunoUrlError('');
      setIsSyncEnabled(false);
    }
  }, [selectedSong]);

  useEffect(() => {
    if (!selectedSong || !pendingDetailSunoUrlScrollRef.current) return;

    pendingDetailSunoUrlScrollRef.current = false;
    scrollDetailToSunoUrlSection('auto');
    const timer = window.setTimeout(() => setIsDetailSunoUrlHighlighted(false), 1400);
    return () => window.clearTimeout(timer);
  }, [selectedSong]);

  // Data safety: do not auto-cache text edit drafts by song id.
  // The previous draft cache could briefly pair the old song's edit fields with
  // the newly opened song's id, which caused destructive overwrite on back.

  const buildFavoriteDraftPayload = async () => {
    if (isFavoriteDetailOpening || !selectedSong?.id) return null;

    const selectedSongId = String(selectedSong.id || '');
    if (
      activeFavoriteEditorSongIdRef.current !== selectedSongId ||
      favoriteEditorReadySongIdRef.current !== selectedSongId ||
      popupOpenedSongIdRef.current !== selectedSongId
    ) {
      console.warn('favorite draft commit blocked: stale editor state', { selectedSongId });
      return null;
    }

    let finalKorean = editedKoreanLyrics;
    let finalEnglish = editedEnglishLyrics;

    if (isSyncEnabled) {
      setIsTranslating(true);
      try {
        const koreanChanged = editedKoreanLyrics !== originalLyricsKo;
        const englishChanged = editedEnglishLyrics !== originalLyricsEn;

        const targetLanguage = buildLyricContentOnlyTranslationTarget(
          foreignTargetLanguage || inferForeignLyricTargetLanguage(originalLyricsEn || selectedSong.lyrics?.english || '')
        );
        const koreanTargetLanguage = buildLyricContentOnlyTranslationTarget('Korean');

        if (koreanChanged && !englishChanged) {
          finalEnglish = await translateLyrics(editedKoreanLyrics, targetLanguage);
        } else if (englishChanged && !koreanChanged) {
          finalKorean = await translateLyrics(editedEnglishLyrics, koreanTargetLanguage);
        } else if (koreanChanged && englishChanged) {
          finalEnglish = await translateLyrics(editedKoreanLyrics, targetLanguage);
        }
      } catch (error) {
        console.error("Translation failed:", error);
      } finally {
        setIsTranslating(false);
      }
    }

    const nextTitleGenre = cleanEditableTitleGenre(editedTitleGenre);
    const nextKoreanTitle = cleanTitlePart(editedKoreanTitle);
    const nextEnglishTitle = cleanTitlePart(editedEnglishTitle);
    const nextEditedTitle = composeFavoriteEditedTitle(nextKoreanTitle, nextEnglishTitle);

    const nextSong = {
      ...selectedSong,
      title: nextEditedTitle,
      displayGenre: nextTitleGenre,
      koreanTitle: nextKoreanTitle,
      englishTitle: nextEnglishTitle,
      prompt: editedPrompt,
      lyrics: {
        ...(selectedSong.lyrics || {}),
        korean: finalKorean,
        english: finalEnglish,
      },
    };

    const updates: Partial<any> = {};

    if (
      nextEditedTitle !== originalTitle ||
      nextTitleGenre !== cleanEditableTitleGenre(originalTitleGenre) ||
      nextKoreanTitle !== cleanTitlePart(originalKoreanTitle) ||
      nextEnglishTitle !== cleanTitlePart(originalEnglishTitle)
    ) {
      updates.title = nextEditedTitle;
      updates.displayGenre = nextTitleGenre;
      updates.koreanTitle = nextKoreanTitle;
      updates.englishTitle = nextEnglishTitle;
    }

    if (editedPrompt !== originalPrompt) {
      updates.prompt = editedPrompt;
    }

    if (finalKorean !== originalLyricsKo || finalEnglish !== originalLyricsEn) {
      updates.lyrics = {
        ...(selectedSong.lyrics || {}),
        korean: finalKorean,
        english: finalEnglish,
      };
    }

    return {
      targetSongId: selectedSongId,
      updates,
      nextSong,
      finalKorean,
      finalEnglish,
      hasChanges: Object.keys(updates).length > 0,
    };
  };

  const applyFavoriteDraftLocally = async () => {
    if (!selectedSong) return;
    const payload = await buildFavoriteDraftPayload();
    if (!payload) return;

    setEditedKoreanLyrics(payload.finalKorean);
    setEditedEnglishLyrics(payload.finalEnglish);
    setSelectedSong(payload.nextSong);
    setIsEditing(false);
    setActiveEditSection(null);
    setIsSyncEnabled(false);
  };

  const commitFavoriteDraftIfNeeded = async () => {
    if (!selectedSong || favoriteDraftCommitRef.current) return;
    const uid = user?.uid;
    const requestId = favoriteDetailOpenRequestRef.current;
    favoriteDraftCommitRef.current = true;
    try {
      const payload = await buildFavoriteDraftPayload();
      if (!payload?.hasChanges || !uid || auth.currentUser?.uid !== uid
        || favoriteDetailOpenRequestRef.current !== requestId) return;
      // 031: Detail edits are local-first. Multiple section saves are merged into one
      // pending patch and flushed on page exit or explicit sync.
      // The keys this confirmation really changes, taken before the draft merge replaces the song.
      const changedTitleKeys = MUSIC_NOTE_TITLE_PATCH_KEYS.filter(titleKey => Object.hasOwn(payload.updates, titleKey)
        && String((selectedSong as any)?.[titleKey] ?? '') !== String((payload.updates as any)[titleKey] ?? ''));
      await queueFavoriteDetailPatch(payload.targetSongId, payload.updates);

      // Recovered offline drafts publish through the canonical mutation after settlement.
      if (globalThis.navigator?.onLine !== false
        && hasMusicNoteTitlePatch(payload.updates) && auth.currentUser?.uid === uid) {
        const previewBase: Record<string, string> = {};
        for (const titleKey of changedTitleKeys) previewBase[titleKey] = String((selectedSong as any)?.[titleKey] ?? '');
        void publishMusicNoteDetailPreviewDelta(uid, payload.targetSongId, { ...payload.nextSong, __musicNoteTitlePreviewKeys: changedTitleKeys, __musicNoteTitlePreviewBase: previewBase }).then(signalVersion => {
          // This preview's UID-wide RTDB version orders it against another device's confirmation of the same title.
          if (auth.currentUser?.uid !== uid) return;
          const supersededKeys = favoritesStore.noteLocalMusicNoteTitleSignal(uid, payload.targetSongId, signalVersion);
          if (supersededKeys.length) announceSupersededTitle(payload.targetSongId, supersededKeys);
        }).catch(error => {
          // The local draft remains authoritative for this edit and will still
          // reach Firestore through the existing page-exit batch.
          console.warn('Music Note title cross-device preview unavailable.', error);
        });
      }

      if (auth.currentUser?.uid !== uid || favoriteDetailOpenRequestRef.current !== requestId) return;
      setOriginalTitle(payload.nextSong.title);
      setOriginalTitleGenre(getEditableFavoriteTitleGenre(payload.nextSong));
      setOriginalKoreanTitle(cleanTitlePart(payload.nextSong.koreanTitle || ''));
      setOriginalEnglishTitle(cleanTitlePart(payload.nextSong.englishTitle || ''));
      setEditedTitle(payload.nextSong.title);
      setEditedTitleGenre(getEditableFavoriteTitleGenre(payload.nextSong));
      setEditedKoreanTitle(cleanTitlePart(payload.nextSong.koreanTitle || ''));
      setEditedEnglishTitle(cleanTitlePart(payload.nextSong.englishTitle || ''));
      setOriginalLyricsKo(payload.nextSong.lyrics?.korean || '');
      setOriginalLyricsEn(payload.nextSong.lyrics?.english || '');
      setOriginalPrompt(payload.nextSong.prompt || '');
      setEditedKoreanLyrics(payload.finalKorean);
      setEditedEnglishLyrics(payload.finalEnglish);
      setDrafts(prev => {
        const next = { ...prev };
        delete next[payload.targetSongId];
        return next;
      });
    } finally {
      favoriteDraftCommitRef.current = false;
    }
  };

  // Fence OFF (production): PREVIEW parity. Private and public owned songs share the
  // canonical Music Note draft path; no Worker read on open or before AI work. The
  // single publication-state read happens once at settlement. Fence ON keeps the
  // private-only live Worker check (any unknown/public status fails closed).
  const [notePrivateLyricEligibility,setNotePrivateLyricEligibility]=useState<{uid:string;id:string;status:'private'|'public'}|null>(null);
  const notePrivateLyricSourceId=selectedSong?getFavoriteDocumentId(selectedSong):'';
  const notePrivateLyricVerified=MUSIC_NOTE_FENCE_ENABLED
    ?Boolean(user&&notePrivateLyricEligibility?.uid===user.uid&&notePrivateLyricEligibility?.id===notePrivateLyricSourceId&&notePrivateLyricEligibility.status==='private'&&!isSelectedSongReadOnly)
    :Boolean(user&&notePrivateLyricSourceId&&!isSelectedSongReadOnly);
  const notePublicLyricVerified=MUSIC_NOTE_FENCE_ENABLED&&Boolean(user&&notePrivateLyricEligibility?.uid===user.uid&&notePrivateLyricEligibility?.id===notePrivateLyricSourceId&&notePrivateLyricEligibility.status==='public'&&!isSelectedSongReadOnly);
  useEffect(()=>{
    const uid=String(user?.uid||''),id=notePrivateLyricSourceId;
    let cancelled=false;
    setNotePrivateLyricEligibility(null);
    if(!MUSIC_NOTE_FENCE_ENABLED||!uid||!id||isSelectedSongReadOnly)return()=>{cancelled=true;};
    void getExploreMusicNotePublicationStateForSettlement(user!,id).then(state=>{
      if(cancelled||auth.currentUser?.uid!==uid)return;
      if(state.status==='private'&&state.registered===false)setNotePrivateLyricEligibility({uid,id,status:'private'});
      else if(state.status==='public'&&state.registered===true)setNotePrivateLyricEligibility({uid,id,status:'public'});
    }).catch(()=>{/* No proof means no private mutation. */});
    return()=>{cancelled=true;};
  },[user?.uid,notePrivateLyricSourceId,isSelectedSongReadOnly]);
  const requireCurrentPrivateLyric=async(uid:string,id:string)=>{
    if(!user||auth.currentUser?.uid!==uid||user.uid!==uid||!id)throw Error('music-note-private-owner-unverified');
    // Fence OFF: owner check only, zero Worker reads (PREVIEW parity).
    if(!MUSIC_NOTE_FENCE_ENABLED)return undefined;
    const state=await getExploreMusicNotePublicationStateForSettlement(user,id);
    if(state.status!=='private'||state.registered!==false)throw Error('music-note-private-state-unverified');
    return readPrivateMusicNoteFenceEpoch(user,id,createMusicNoteFenceApplicationTransport({enabled:MUSIC_NOTE_FENCE_ENABLED,currentUid:()=>auth.currentUser?.uid,fetchImpl:(url,init)=>fetch(url,init)}));
  };
  const noteLanguageLabels:Record<string,{ko:string;api:string}> = {
    ko:{ko:'한글',api:'Korean'},en:{ko:'영어',api:'English'},ja:{ko:'일본어',api:'Japanese'},
    zh:{ko:'중국어',api:'Chinese'},es:{ko:'스페인어',api:'Spanish'},fr:{ko:'프랑스어',api:'French'},
    de:{ko:'독일어',api:'German'},ru:{ko:'러시아어',api:'Russian'},th:{ko:'태국어',api:'Thai'},
  };
  const readNoteLyricView = (song:any,slot:MusicNoteLyricSlot) => {
    const current=musicNoteLyricSlots(song)[slot];
    const lane=lyricHistoryLaneForCurrent(song?.lyricGenerationHistoryV1,current,current.lane);
    const key=recentLyricCursorKey(String(user?.uid||''),getFavoriteDocumentId(song),lane);
    let archive;
    try {archive=readRecentLyricHistory(song?.lyricGenerationHistoryV1)[lane];}catch{archive=undefined;}
    // #1603: 언어별 최초 원본(불변 id) + 추가 생성 1~3 + 수정 A~C. 기존 이력 entry 는 보존하고 나열하지 않는다.
    // 최초 원본이 불확실한 레거시는 현재 가사를 임시 기준으로 그대로 이용하며 확정 원본으로 표시하지 않는다.
    const originId=readLyricOriginIds(song?.lyricOriginIdsV1)[lane]?.[current.lang];
    const versions=resolveLyricVersions(archive,current.lang,originId,current.text);
    // 보기 전환(이 기기 화면 상태): 선택한 노드가 사라졌으면(삭제·교체·다른 기기 변경) 저장된 현재 가사로 돌아간다.
    const cursorKey=noteLyricCursorsRef.current[key] as VersionNodeKey|undefined;
    const shown=cursorKey?entryForNodeKey(versions,cursorKey):null;
    const viewKey:VersionNodeKey|null=shown&&cursorKey?cursorKey:versions.currentKey;
    const entry=shown?{id:shown.id||null,lang:current.lang,text:shown.text,title:shown.title||current.title}:{id:null as string|null,lang:current.lang,text:current.text,title:current.title};
    const historical=Boolean(shown)&&shown!.text.trim()!==current.text.trim();
    return {key,current,versions,viewKey,entry,historical,originStatus:versions.originStatus};
  };
  const setNoteLyricCursor=(key:string,cursor:string|null)=>{
    const next={...noteLyricCursorsRef.current};
    if(cursor===null)delete next[key];else next[key]=cursor;
    const bounded=Object.fromEntries(Object.entries(next).slice(-30));
    noteLyricCursorsRef.current=bounded;setNoteLyricCursors(bounded);
  };
  // 버전 보기 전환은 이 기기의 화면 상태일 뿐이다: Firestore·RTDB 쓰기와 AI 호출이 없다(R0/W0).
  const selectNoteLyricNode=(slot:MusicNoteLyricSlot,key:VersionNodeKey)=>{
    const song=noteLyricSelectedRef.current;
    if(!song||isEditing||isFavoriteDetailOpening)return;
    const view=readNoteLyricView(song,slot);
    if(!entryForNodeKey(view.versions,key))return;
    // 저장된 현재 가사를 다시 고르면 커서를 비워 영속 상태를 그대로 따른다.
    setNoteLyricCursor(view.key,view.versions.currentKey===key?null:key);
  };
  const noteKoreanSource=(song:any)=>{
    const slots=musicNoteLyricSlots(song);
    const slot=(['korean','english'] as const).find(x=>slots[x].lang==='ko'&&slots[x].text.trim());
    const entry=slot?readNoteLyricView(song,slot).entry:null;
    return entry&&entry.lang==='ko'&&entry.text.trim()?{id:entry.id,lang:entry.lang,text:entry.text,title:entry.title}:null;
  };
  const noteLyricEntry=(lang:string,text:string,title:string):LyricHistoryEntry=>{
    const at=Date.now();
    return {id:typeof crypto.randomUUID==='function'?crypto.randomUUID():at+'-'+Math.random().toString(36).slice(2),at,lang,text:text.trim(),title};
  };
  const noteLyricRequest=<T,>(work:Promise<T>,ms:number):Promise<T>=>{
    let timer:ReturnType<typeof setTimeout>;
    return Promise.race([work,new Promise<T>((_,reject)=>{timer=setTimeout(()=>reject(new Error('music-note-lyric-timeout')),ms);})]).finally(()=>clearTimeout(timer));
  };
  // preserveEdits: 편집 중 저장 공간 정리처럼 저장된 값만 바뀌는 커밋은 사용자가 입력 중인 가사·제목 편집 상태를 덮어쓰지 않는다.
  const applyCommittedNoteLyricFields=(id:string,patch:Record<string,any>,committed=true,preserveEdits=false)=>{
    const current=noteLyricSelectedRef.current;
    if(!current||getFavoriteDocumentId(current)!==id)return;
    const next=mergeMusicNoteDetailDraft(current,patch);
    noteLyricSelectedRef.current=next;setSelectedSong(next);
    setOriginalLyricsKo(normalizeFavoriteLyricsForDisplay(next.lyrics?.korean||''));
    setOriginalLyricsEn(normalizeFavoriteLyricsForDisplay(next.lyrics?.english||''));
    if(!preserveEdits){setEditedKoreanLyrics(normalizeFavoriteLyricsForDisplay(next.lyrics?.korean||''));
    setEditedEnglishLyrics(normalizeFavoriteLyricsForDisplay(next.lyrics?.english||''));}
    setOriginalKoreanTitle(cleanTitlePart(next.koreanTitle||''));if(!preserveEdits)setEditedKoreanTitle(cleanTitlePart(next.koreanTitle||''));
    setOriginalEnglishTitle(cleanTitlePart(next.englishTitle||''));if(!preserveEdits)setEditedEnglishTitle(cleanTitlePart(next.englishTitle||''));
    const baseline=favoriteDetailServerBaselineRef.current;
    if(committed&&baseline?.songId===id)favoriteDetailServerBaselineRef.current={songId:id,data:mergeMusicNoteDetailDraft(baseline.data,patch)};
  };
  const commitNoteLyricPatch=async(source:any,patch:Record<string,any>,request:number,uid:string,doneMessage='가사를 이 기기에 저장했습니다.',opts?:{preserveEdits?:boolean})=>{
    const id=getFavoriteDocumentId(source);
    const expected=musicNoteLyricFingerprint(source);
    // #1603: 같은 사용자의 같은 곡이면 상세를 닫았거나 다시 열었어도 결과를 버리지 않는다(생성 응답은 이미 비용을 썼다).
    // 열려 있는 동안에만 화면 값이 시작 시점과 달라졌는지(동시 변경) 비교한다. 서버는 저장 때 지문으로 다시 막는다.
    const ownerCurrent=()=>auth.currentUser?.uid===uid;
    const openNow=()=>getFavoriteDocumentId(noteLyricSelectedRef.current)===id;
    const changedWhileOpen=()=>openNow()&&musicNoteLyricFingerprint(noteLyricSelectedRef.current)!==expected;
    if(!id||!ownerCurrent()||noteLyricConflictRef.current===id||detailDraftStorageConflictsRef.current.has(draftConflictKey(uid,id)))throw new Error('music-note-lyric-target-unavailable');
    const settling=favoriteDetailFlushInFlightRef.current.get(uid,id);
    if(settling)await settling;
    if(!ownerCurrent()||changedWhileOpen())throw new Error('music-note-lyric-concurrent-change');
    const admitting=favoriteDetailDraftPersistInFlightRef.current.get(uid,id);
    if(admitting)await admitting;
    if(!ownerCurrent()||changedWhileOpen())throw new Error('music-note-lyric-concurrent-change');
    // Preserve the existing page-exit batch and the original server baseline. 닫힌 뒤에는 기준이 없으므로 시작 시점의 곡 값을 쓴다.
    const baseline=favoriteDetailServerBaselineRef.current;
    const baseData=baseline?.songId===id?baseline.data:source;
    const pending=favoriteDetailPendingPatchRef.current.get(uid,id);
    const guardedFingerprint=pending?.songId===id&&pending.lyricExpectedFingerprint!==undefined
      ?pending.lyricExpectedFingerprint:musicNoteLyricFingerprint(baseData);
    await requireCurrentPrivateLyric(uid,id);
    await queueFavoriteDetailPatch(id,patch,guardedFingerprint);
    if(openNow()){
      applyCommittedNoteLyricFields(id,patch,false,opts?.preserveEdits===true);
      showFavoriteToast(doneMessage);
    }else{
      // 저장 도중 상세가 닫혔다: 닫기 시점의 즉시 반영은 이미 지나갔으므로 여기서 한 번 반영한다(오프라인·충돌이면 임시본이 남아 복구된다).
      // 서버 반영 결과는 여기서 알 수 없으므로 '서버에 저장'이라고 알리지 않는다.
      flushLyricMemoPendingNow(id);
      showFavoriteToast(doneMessage);
    }
  };
  const noteLyricError=(error:unknown)=>{
    const message=String((error as any)?.message||error||'');
    return message.includes('music-note-private')?'현재 비공개 상태가 확인되지 않아 저장을 중단했습니다. 곡을 다시 열어주세요.'
      :message.includes('draft-refresh-required')?'곡을 다시 열어 최신 내용을 확인해주세요.'
      :message.includes('draft-storage-unavailable')||message.includes('draft-lock-unavailable')?'기기에 가사를 저장하지 못했습니다. 저장되지 않았으니 다시 시도해주세요.'
      :message.includes('draft-storage-conflict')?'같은 곡의 임시 저장본이 겹칩니다. 기존 기록은 보호됩니다.'
      :message.includes('capacity')?'가사 이력 저장 공간이 부족합니다. 기존 가사는 모두 유지됩니다. 필요 없는 추가 생성·수정본을 삭제하거나 가사 아래 "이전 기록 정리"로 오래된 기록을 직접 골라 지운 뒤 다시 시도해주세요.'
      :message.includes('linked-occupied')?'연동 대상 카드의 같은 위치에 수정본이 이미 있어 저장하지 않았습니다. 다른 위치를 고르거나 연동을 끄고 다시 시도해주세요.'
      :message.includes('slot-occupied')||message.includes('slot-missing')||message.includes('parent-missing')||message.includes('no-base')?'대상 가사가 바뀌어 저장하지 않았습니다. 곡을 다시 열어 확인해주세요.'
      :message.includes('concurrent')?'다른 기기 또는 기존 수정 내용이 변경되었습니다. 다시 시도해주세요.'
      :message.includes('lyric-translation-cue-structure')?'원곡의 악기·보컬 큐를 보존할 수 없어 생성 결과를 저장하지 않았습니다. 다시 시도해주세요.'
      :message.includes('timeout')?'가사 생성 시간이 너무 오래 걸립니다. 다시 시도해주세요.'
      :'가사 생성 또는 저장에 실패했습니다. 기존 가사는 유지됩니다.';
  };
  const generateNoteLyric=async(slot:MusicNoteLyricSlot,requested?:LanguageCode,opts?:{regenerate?:boolean;n?:GenerationNumber;replace?:boolean})=>{
    const regen=opts?.regenerate===true;
    const source=noteLyricSelectedRef.current;
    const uid=String(user?.uid||'');
    if(!source||!uid||isSelectedSongReadOnly||isFavoriteDetailOpening||source.__catalogSummary===true||noteLyricBusyRef.current||isEditing)return;
    const id=getFavoriteDocumentId(source),request=favoriteDetailOpenRequestRef.current;
    if (detailDraftRefreshNeededRef.current.has(draftConflictKey(uid,id))) { showFavoriteToast(noteLyricError(new Error('draft-refresh-required'))); return; }
    if(noteLyricConflictRef.current===id||detailDraftStorageConflictsRef.current.has(draftConflictKey(uid,id))){showFavoriteToast('다른 기기 변경과 임시 저장본이 겹칩니다. 기존 가사를 보호하고 있습니다.');return;}
    const view=readNoteLyricView(source,slot),other=readNoteLyricView(source,slot==='korean'?'english':'korean');
    if(requested!==undefined&&musicNoteLyricDisplaySlots(source)[1]!==slot)return;
    const target=(requested||(regen?view.current.lang:view.entry.lang)) as LanguageCode;
    const korean=noteKoreanSource(source);
    const startCursor=noteLyricCursorsRef.current[view.key];
    const otherLanguages=[other.current,other.entry].filter(x=>x.text.trim()).map(x=>x.lang);
    if(!noteLanguageLabels[target]||isLyricLanguageChoiceBlocked(target,requested&&view.current.text.trim()?view.entry.lang:undefined,otherLanguages))return;
    if(!view.entry.text.trim()&&!other.entry.text.trim()){showFavoriteToast('기준이 될 가사가 없습니다.');return;}
    if(regen&&(!opts?.n||(opts.replace?!view.versions.gens[opts.n]:Boolean(view.versions.gens[opts.n])))){showFavoriteToast('추가 생성 위치가 바뀌어 다시 생성을 취소했습니다. 다시 시도해주세요.');return;}
    // 저장 공간이 모자랄 것이 분명하면 AI 비용을 쓰기 전에 멈춘다(기존 가사는 그대로, 임의 삭제 없음).
    if(regen&&lyricVersionWouldExceedCapacity(source,(view.versions.base??view.current).text,opts?.replace&&opts.n?new TextEncoder().encode(JSON.stringify([view.versions.gens[opts.n],...EDIT_LETTERS.map(l=>view.versions.edits[opts.n!][l])])).length:0)){if(view.versions.hidden.length)openNoteCleanup(slot,'가사 이력 저장 공간이 부족해 다시 생성할 수 없습니다.');else showFavoriteToast(noteLyricError(new Error('capacity')),6000);return;}
    if(!notePrivateLyricVerified){showFavoriteToast('현재 비공개 상태를 확인하지 못했습니다. 다시 열어주세요.');return;}
    noteLyricBusyRef.current=true;setNoteLyricPicker(null);setNoteLyricFailure(null);
    setNoteLyricBusy({id,slot,first:!view.current.text.trim()});
    let saving=false;
    // 상세가 닫힌 곡은 화면 값이 없으므로 비교하지 않는다(저장 때 지문 보호). 열려 있으면 시작 시점과 같아야 한다.
    const requestStillCurrent=()=>auth.currentUser?.uid===uid
      &&(getFavoriteDocumentId(noteLyricSelectedRef.current)!==id||musicNoteLyricFingerprint(noteLyricSelectedRef.current)===musicNoteLyricFingerprint(source));
    try{
      // A previously verified UI state may have changed on another device.
      // Do not pay for an AI request unless the current Worker still shows private.
      await requireCurrentPrivateLyric(uid,id);
      const fallbackSource = other.entry.text.trim() ? other.entry : view.entry;
      const basis = requested!==undefined ? fallbackSource : target !== 'ko' && korean ? korean : fallbackSource;
      let text='',title=(regen?view.current.title:view.entry.title)||view.current.title||source.title||'';
      if(regen){
        // #1603: 다시 생성은 그 언어의 최초 원본(없으면 현재 가사 = 아직 수정 전이라 원본)을 기준으로 한다. 결과는 최신 수정본 슬롯에만 저장된다.
        const originalText=(view.versions.base??view.current).text;
        const siblingText=(other.versions.base??other.current).text||other.entry.text;
        const result=await noteLyricRequest(regenerateLyricsOnly({title,prompt:source.prompt||'',targetLanguage:target,targetLanguageName:noteLanguageLabels[target].api,currentLyrics:originalText,siblingLyrics:siblingText,appliedKeywords:source.appliedKeywords||{},geminiApiKey:'server-managed'}),55000);
        text=String(result.lyrics||'').trim();
      }else if(requested!==undefined||!view.current.text.trim()||target!==view.current.lang){
        const adding=!view.current.text.trim();
        const sourceTitle=basis.title||title;
        // The service normalizes upstream errors. Any rejected bundle must
        // stop here: only an explicit successful empty response may fall back.
        const bundle=await noteLyricRequest(translateTitleAndLyrics(sourceTitle,basis.text,noteLanguageLabels[target].api,'server-managed'),45000);
        text=String(bundle.lyrics||'').trim();title=String(bundle.title||title).trim();
        if(adding&&!text){
          if(!requestStillCurrent())throw new Error('music-note-lyric-concurrent-change');
          await requireCurrentPrivateLyric(uid,id);
          if(!requestStillCurrent())throw new Error('music-note-lyric-concurrent-change');
          text=String(await noteLyricRequest(translateLyrics(basis.text,noteLanguageLabels[target].api,'server-managed'),45000)).trim();
          if(text&&sourceTitle&&requestStillCurrent()){
            try{
              await requireCurrentPrivateLyric(uid,id);
              if(!requestStillCurrent())throw new Error('music-note-lyric-concurrent-change');
              title=String(await noteLyricRequest(translateLyrics(sourceTitle,noteLanguageLabels[target].api,'server-managed'),15000)).replace(/\n/g,' ').trim()||sourceTitle;
            }catch{title=sourceTitle;}
          }
        }
      }else if(target!=='ko'&&korean){
        text=String(await noteLyricRequest(translateLyrics(korean.text,noteLanguageLabels[target].api,'server-managed'),45000)).trim();
      }else{
        const result=await noteLyricRequest(regenerateLyricsOnly({title,prompt:source.prompt||'',targetLanguage:target,targetLanguageName:noteLanguageLabels[target].api,currentLyrics:view.entry.text,siblingLyrics:other.entry.text,appliedKeywords:source.appliedKeywords||{},geminiApiKey:'server-managed'}),55000);
        text=String(result.lyrics||'').trim();
      }
      if(!text)throw new Error('music-note-lyric-empty');
      if(requested!==undefined||!view.current.text.trim()||target!==view.current.lang)text=preserveTranslatedLyricCues(basis.text,text);
      saving=true;
      const patch=regen&&opts?.n
        ?buildLyricVersionPatch(source,slot,{type:'generate',n:opts.n,text,title,replace:opts.replace===true})
        :buildMusicNoteLyricVersionPatch(source,slot,noteLyricEntry(target,text,title));
      await commitNoteLyricPatch(source,patch,request,uid,regen?'가사를 생성해 이 기기에 저장했습니다.':undefined);
      if(noteLyricCursorsRef.current[view.key]===startCursor)setNoteLyricCursor(view.key,null);
      // 모달을 닫고 기다리던 사용자에게 완료를 알린다: 도크가 보이는 상태면 해당 번호 버튼(접혀 있으면 전광판)이 잠깐 흔들린다.
      if(regen&&opts?.n&&auth.currentUser?.uid===uid)setNoteLyricNotify({uid,id,slot,key:('g'+opts.n) as VersionNodeKey,token:++noteLyricNotifyTokenRef.current});
    }catch(error){
      console.error('Music Note lyric generation failed:',error);
      const message=(saving?'가사 저장 실패: ':'가사 생성 실패: ')+noteLyricError(error);
      if(auth.currentUser?.uid===uid){
        // 닫힌 뒤 실패해도 기존 가사는 그대로이고 알림은 남긴다.
        if(getFavoriteDocumentId(noteLyricSelectedRef.current)===id)setNoteLyricFailure({uid,id,request:favoriteDetailOpenRequestRef.current,slot,message});
        showFavoriteToast(message,6000);
      }
    }
    finally{noteLyricBusyRef.current=false;setNoteLyricBusy(null);}
  };
  const noteLyricParentOfKey=(key:VersionNodeKey|null):ParentNumber=>!key||key==='o'?0:Number(key[1]) as ParentNumber;
  const startNoteLyricEdit=(slot:MusicNoteLyricSlot)=>{
    const source=noteLyricSelectedRef.current;
    if(!source||isSelectedSongReadOnly||isFavoriteDetailOpening||source.__catalogSummary===true||noteLyricBusyRef.current||isEditing)return;
    if(noteLyricConflictRef.current===getFavoriteDocumentId(source)||detailDraftStorageConflictsRef.current.has(draftConflictKey(String(user?.uid||''),getFavoriteDocumentId(source)))){showFavoriteToast('다른 기기 변경과 임시 저장본이 겹칩니다. 기존 가사를 보호하고 있습니다.');return;}
    const view=readNoteLyricView(source,slot);
    const initialText=normalizeFavoriteLyricsForDisplay(view.entry.text);
    // 편집은 지금 보고 있는 버전의 본문에서 시작하고, 저장은 같은 부모(원본/생성 번호)의 A·B·C 슬롯으로만 간다. 원본·생성 본문은 덮어쓰지 않는다.
    noteLyricEditorRef.current={source,slot,visible:{...view.entry},initialText,key:view.key,request:favoriteDetailOpenRequestRef.current,parent:noteLyricParentOfKey(view.viewKey)};
    // 이미 저장된 수정본(예: 1-A)을 보고 있었다면 그 위치를 선반영한다(전광판 1-A, A 선택). 저장 시 기존 덮어쓰기 확인창이 그대로 보호한다.
    setNoteEditLetter(view.viewKey&&view.viewKey[0]==='e'?(view.viewKey[2] as EditLetter):null);
    if(slot==='korean')setEditedKoreanLyrics(initialText);else setEditedEnglishLyrics(initialText);
    setIsEditing(true);setActiveEditSection(slot==='korean'?'lyrics-ko':'lyrics-en');
  };
  // 저장 버튼(V): 위치를 고르지 않았으면 도크를 펼쳐 안내만 하고, 고른 뒤에는 확인창을 연다. 확인 전에는 쓰기·API 호출이 없다.
  const requestNoteLyricSave=(afterSave?:()=>void)=>{
    const editor=noteLyricEditorRef.current,uid=String(user?.uid||'');
    if(!editor||!uid||noteLyricBusyRef.current||noteVersionSubmitRef.current)return;
    const text=(editor.slot==='korean'?editedKoreanLyrics:editedEnglishLyrics).trim();
    if(!text){showFavoriteToast('가사를 입력해주세요.');return;}
    if(text===editor.initialText.trim()){cancelModalEditing();afterSave?.();return;}
    if(!noteEditLetter){showFavoriteToast('저장할 위치(A·B·C)를 먼저 선택해주세요.');setNoteDockAttention(v=>v+1);return;}
    const view=readNoteLyricView(editor.source,editor.slot);
    setNoteVersionDialog({kind:'save',uid,id:getFavoriteDocumentId(editor.source),slot:editor.slot,fingerprint:musicNoteLyricFingerprint(editor.source),parent:editor.parent,letter:noteEditLetter,replace:Boolean(view.versions.edits[editor.parent]?.[noteEditLetter]),afterSave});
  };
  const saveNoteLyricEdit=async()=>requestNoteLyricSave();
  const closeNoteVersionDialog=()=>{if(!noteVersionSubmitRef.current)setNoteVersionDialog(null);};
  const noteVersionDialogValid=(dialog:{uid:string;id:string;fingerprint:string})=>{
    const source=noteLyricSelectedRef.current;
    return Boolean(source&&auth.currentUser?.uid===dialog.uid&&String(user?.uid||'')===dialog.uid&&getFavoriteDocumentId(source)===dialog.id&&musicNoteLyricFingerprint(source)===dialog.fingerprint);
  };
  const confirmNoteVersionSave=async(dialog:Extract<NoteVersionDialog,{kind:'save'}>)=>{
    if(noteVersionSubmitRef.current)return;
    const editor=noteLyricEditorRef.current,uid=dialog.uid;
    if(!editor||!noteVersionDialogValid(dialog)||getFavoriteDocumentId(editor.source)!==dialog.id){
      setNoteVersionDialog(null);showFavoriteToast('가사가 바뀌어 저장을 취소했습니다. 편집 내용은 그대로 남아 있습니다. 다시 시도해주세요.');return;
    }
    noteVersionSubmitRef.current=true;
    let needCleanup=false;
    const text=(editor.slot==='korean'?editedKoreanLyrics:editedEnglishLyrics).trim();
    noteLyricBusyRef.current=true;setIsTranslating(true);
    try{
      let patch=buildLyricVersionPatch(editor.source,editor.slot,{type:'edit',parent:dialog.parent,letter:dialog.letter,text,replace:dialog.replace});
      // Preserve the existing opt-in manual edit linking; no implicit translation.
      if(isSyncEnabled){
        const otherSlot=editor.slot==='korean'?'english':'korean';
        const other=readNoteLyricView(editor.source,otherSlot);
        const target=editor.slot==='korean'?(Object.keys(noteLanguageLabels).find(x=>noteLanguageLabels[x].api===foreignTargetLanguage)||other.entry.lang):'ko';
        if(target!==editor.visible.lang){
          // Linked editing can spend AI credits: revalidate the exact owner, open
          // note and latest private state before requesting a paid translation.
          const sourceId=getFavoriteDocumentId(editor.source);
          const linkedEditCurrent=()=>Boolean(sourceId&&user?.uid===uid&&auth.currentUser?.uid===uid
            &&favoriteDetailOpenRequestRef.current===editor.request&&noteLyricEditorRef.current===editor
            &&getFavoriteDocumentId(noteLyricSelectedRef.current)===sourceId
            &&!isSelectedSongReadOnly);
          if(!linkedEditCurrent())throw new Error('music-note-lyric-target-unavailable');
          // 연동 대상 카드의 같은 위치가 이미 차 있으면 AI 호출 전에 멈춘다(기존 수정본을 말없이 덮지 않는다).
          const otherParent=noteLyricParentOfKey(other.viewKey);
          if(other.current.text.trim()&&other.versions.edits[otherParent]?.[dialog.letter])throw new Error('lyric-version-linked-occupied');
          await requireCurrentPrivateLyric(uid,sourceId);
          if(!linkedEditCurrent())throw new Error('music-note-lyric-target-unavailable');
          const translated=String(await noteLyricRequest(translateLyrics(text,buildLyricContentOnlyTranslationTarget(noteLanguageLabels[target]?.api||foreignTargetLanguage),'server-managed'),45000)).trim();
          if(!translated)throw new Error('music-note-lyric-empty');
          const intermediate=mergeMusicNoteDetailDraft(editor.source,patch);
          const linked=other.current.text.trim()
            ?buildLyricVersionPatch(intermediate,otherSlot,{type:'edit',parent:otherParent,letter:dialog.letter,text:translated})
            :buildMusicNoteLyricVersionPatch(intermediate,otherSlot,noteLyricEntry(target,translated,other.entry.title));
          patch=mergeMusicNoteDetailDraft(patch,linked) as typeof patch;
        }
      }
      await commitNoteLyricPatch(editor.source,patch,editor.request,uid,'수정본 '+(dialog.parent===0?'원본':dialog.parent)+'-'+dialog.letter+'을 이 기기에 저장했습니다.');
      setNoteLyricCursor(editor.key,null);
      noteLyricDirtyRef.current=false;
      if(auth.currentUser?.uid===uid&&favoriteDetailOpenRequestRef.current===editor.request&&noteLyricEditorRef.current===editor){
        noteLyricEditorRef.current=null;setIsEditing(false);setActiveEditSection(null);setIsSyncEnabled(false);setNoteEditLetter(null);
      }
      setNoteVersionDialog(null);
      dialog.afterSave?.();
    }catch(error){console.error('Music Note lyric edit failed:',error);setNoteVersionDialog(null);showFavoriteToast(noteLyricError(error),6000);needCleanup=String((error as any)?.message||error||'').includes('capacity');}
    finally{noteVersionSubmitRef.current=false;noteLyricBusyRef.current=false;setIsTranslating(false);}
    if(needCleanup)openNoteCleanup(editor.slot,'가사 이력 저장 공간이 부족해 저장하지 못했습니다. 편집 내용은 그대로 남아 있습니다.');
  };
  const requestNoteVersionDelete=(slot:MusicNoteLyricSlot,key:VersionNodeKey)=>{
    const source=noteLyricSelectedRef.current,uid=String(user?.uid||'');
    if(!source||!uid||isSelectedSongReadOnly||isFavoriteDetailOpening||noteLyricBusyRef.current||isEditing||!notePrivateLyricVerified||key==='o')return;
    if(!entryForNodeKey(readNoteLyricView(source,slot).versions,key))return;
    setNoteVersionDialog({kind:'delete',uid,id:getFavoriteDocumentId(source),slot,fingerprint:musicNoteLyricFingerprint(source),key});
  };
  const confirmNoteVersionDelete=async(dialog:Extract<NoteVersionDialog,{kind:'delete'}>)=>{
    if(noteVersionSubmitRef.current)return;
    const source=noteLyricSelectedRef.current;
    if(!source||!noteVersionDialogValid(dialog)){setNoteVersionDialog(null);showFavoriteToast('가사가 바뀌어 삭제를 취소했습니다. 다시 시도해주세요.');return;}
    noteVersionSubmitRef.current=true;noteLyricBusyRef.current=true;
    const view=readNoteLyricView(source,dialog.slot);
    try{
      const key=dialog.key;
      const patch=buildLyricVersionPatch(source,dialog.slot,key[0]==='g'
        ?{type:'deleteGeneration',n:Number(key[1]) as GenerationNumber}
        :{type:'deleteEdit',parent:Number(key[1]) as ParentNumber,letter:key[2] as EditLetter});
      await commitNoteLyricPatch(source,patch,favoriteDetailOpenRequestRef.current,dialog.uid,'삭제했습니다. 이 기기에 저장되었습니다.');
      setNoteLyricCursor(view.key,null);
      setNoteVersionDialog(null);
    }catch(error){console.error('Music Note lyric version delete failed:',error);setNoteVersionDialog(null);showFavoriteToast('삭제 실패: '+noteLyricError(error),6000);}
    finally{noteVersionSubmitRef.current=false;noteLyricBusyRef.current=false;}
  };
  // 이전 기록 정리: 보이지 않고 보존 중인 기록(중복·귀속 불명 수정본·기존 기록)을 사용자가 직접 골라 지운다. 자동 판단으로 레거시를 지우지 않는다.
  // 확인창에서 대상과 영향을 나열하고, 저장은 기존 가사 저장 경로 1회(W1)에 편승한다. 최초 원본·현재·표시 중 버전은 대상이 아니다.
  const openNoteCleanup=(slot:MusicNoteLyricSlot,reason?:string)=>{
    const source=noteLyricSelectedRef.current,uid=String(user?.uid||'');
    if(!source||!uid||isSelectedSongReadOnly||isFavoriteDetailOpening||noteLyricBusyRef.current||!notePrivateLyricVerified)return;
    const view=readNoteLyricView(source,slot);
    if(!view.versions.hidden.length){showFavoriteToast(reason?reason+' 정리할 이전 기록이 없습니다. 추가 생성이나 수정본을 삭제해주세요.':'정리할 이전 기록이 없습니다.',5000);return;}
    setNoteVersionDialog({kind:'cleanup',uid,id:getFavoriteDocumentId(source),slot,fingerprint:musicNoteLyricFingerprint(source),stage:'pick',picked:view.versions.hidden.filter(h=>h.kind==='duplicate').map(h=>h.entry.id),reason});
  };
  const confirmNoteCleanup=async(dialog:Extract<NoteVersionDialog,{kind:'cleanup'}>)=>{
    if(noteVersionSubmitRef.current)return;
    const source=noteLyricSelectedRef.current;
    if(!source||!noteVersionDialogValid(dialog)){setNoteVersionDialog(null);showFavoriteToast('가사가 바뀌어 정리를 취소했습니다. 다시 시도해주세요.');return;}
    noteVersionSubmitRef.current=true;noteLyricBusyRef.current=true;
    try{
      const patch=buildLyricVersionPatch(source,dialog.slot,{type:'cleanup',ids:dialog.picked});
      // 편집 중(저장 위치 선택 전 용량 부족 등)이면 입력 중인 가사·제목은 그대로 두고 저장된 값과 기준만 갱신한다. 정리 성공·취소·실패 모두 편집 내용은 보존된다.
      const editor=noteLyricEditorRef.current;
      await commitNoteLyricPatch(source,patch,favoriteDetailOpenRequestRef.current,dialog.uid,'선택한 이전 기록을 정리했습니다. 이 기기에 저장되었습니다.',{preserveEdits:Boolean(editor)});
      // 이어서 저장할 수 있도록 편집기의 기준(source)을 정리된 곡으로 맞춘다(지문이 달라 저장이 거부되지 않게).
      if(editor&&noteLyricEditorRef.current===editor&&getFavoriteDocumentId(noteLyricSelectedRef.current)===getFavoriteDocumentId(editor.source))editor.source=noteLyricSelectedRef.current;
      setNoteVersionDialog(null);
    }catch(error){console.error('Music Note lyric cleanup failed:',error);setNoteVersionDialog(null);showFavoriteToast('정리 실패: '+noteLyricError(error),6000);}
    finally{noteVersionSubmitRef.current=false;noteLyricBusyRef.current=false;}
  };
  // 상세가 닫히면(어떤 경로든) 남은 확인 팝업도 닫는다. 생성 중에는 결과 알림을 위해 그대로 둔다.
  useEffect(()=>{if(!selectedSong&&!noteLyricRegenSubmitRef.current)setNoteLyricRegenDialog(null);if(!selectedSong&&!noteVersionSubmitRef.current)setNoteVersionDialog(prev=>prev&&prev.kind==='leave'?prev:null);},[selectedSong]);
  const openNoteLyricRegenerate=(slot:MusicNoteLyricSlot)=>{
    const source=noteLyricSelectedRef.current;
    const uid=String(user?.uid||'');
    if(!source||!uid||isSelectedSongReadOnly||isFavoriteDetailOpening||source.__catalogSummary===true||noteLyricBusyRef.current||isEditing||!notePrivateLyricVerified)return;
    const view=readNoteLyricView(source,slot);
    const lang=view.current.lang;
    if(!view.current.text.trim()||!noteLanguageLabels[lang])return;
    if(firstFreeGeneration(view.versions)&&lyricVersionWouldExceedCapacity(source,(view.versions.base??view.current).text,0)){
      if(view.versions.hidden.length)openNoteCleanup(slot,'가사 이력 저장 공간이 부족해 다시 생성할 수 없습니다.');else showFavoriteToast(noteLyricError(new Error('capacity')),6000);
      return;
    }
    noteLyricRegenSubmitRef.current=false;
    setNoteLyricRegenDialog({uid,id:getFavoriteDocumentId(source),slot,lang,label:noteLanguageLabels[lang].ko+' 가사',fingerprint:musicNoteLyricFingerprint(source),free:firstFreeGeneration(view.versions),choice:null,provisional:view.versions.originStatus==='unconfirmed'});
  };
  const closeNoteLyricRegenerate=()=>{if(!noteLyricRegenSubmitRef.current)setNoteLyricRegenDialog(null);};
  const confirmNoteLyricRegenerate=async()=>{
    const dialog=noteLyricRegenDialog;
    if(!dialog||noteLyricRegenSubmitRef.current)return;
    const n=dialog.free??dialog.choice;
    if(!n)return; // 만석이면 교체할 번호를 반드시 골라야 한다
    noteLyricRegenSubmitRef.current=true;
    // 팝업을 연 뒤 곡·카드·가사가 바뀌었으면 AI 를 호출하지 않는다.
    const source=noteLyricSelectedRef.current;
    const view=source?readNoteLyricView(source,dialog.slot):null;
    const valid=Boolean(source&&view&&auth.currentUser?.uid===dialog.uid&&String(user?.uid||'')===dialog.uid
      &&getFavoriteDocumentId(source)===dialog.id&&musicNoteLyricFingerprint(source)===dialog.fingerprint
      &&view.current.lang===dialog.lang&&view.current.text.trim());
    if(!valid){
      noteLyricRegenSubmitRef.current=false;setNoteLyricRegenDialog(null);
      showFavoriteToast('가사가 바뀌어 다시 생성을 취소했습니다. 다시 시도해주세요.');
      return;
    }
    // 확인 즉시 모달을 닫고 생성은 백그라운드로 계속한다. busy 가드(noteLyricBusyRef)는 generateNoteLyric 이 동기 구간에서 잡고 끝날 때만 풀므로
    // 모달 종료가 요청 취소·중복 허용으로 이어지지 않는다. 대상 곡·언어·번호는 위에서 검증한 값(n·slot)과 시작 시점 source 로 고정된다.
    setNoteLyricRegenDialog(null);
    void generateNoteLyric(dialog.slot,undefined,{regenerate:true,n,replace:dialog.free===null});
    noteLyricRegenSubmitRef.current=false;
  };
  const noteCueCustomNames=()=>lyricCueCustomSectionNames(selectedSong?.appliedKeywords?.customStructure);
  const noteCueSlot=(slot:MusicNoteLyricSlot,song=selectedSong):MusicNoteLyricSlot=>musicNoteLyricDisplaySlots(song)[0]===slot?'korean':'english';
  const noteLyricHeading = (slot: MusicNoteLyricSlot) => {
    const { entry } = readNoteLyricView(selectedSong, slot);
    if (!entry.text.trim()) return slot === 'korean' ? '한글' : '외국어';
    return noteLanguageLabels[entry.lang]?.ko || '외국어';
  };
  const noteLyricCardHeading = (slot: MusicNoteLyricSlot) => {
    const slots=musicNoteLyricSlots(selectedSong);
    const other=slots[slot==='korean'?'english':'korean'];
    if(!slots[slot].text.trim()&&other.text.trim()&&!isSelectedSongReadOnly)return '가사 언어 추가';
    return noteLyricHeading(slot)+' 가사';
  };
  const noteLyricText = (slot: MusicNoteLyricSlot) => normalizeFavoriteLyricsForDisplay(readNoteLyricView(selectedSong, slot).entry.text);
  const noteLyricIsBusy = (slot: MusicNoteLyricSlot) => noteLyricBusy?.id === getFavoriteDocumentId(selectedSong) && noteLyricBusy.slot === slot;
  const renderNoteLyricNavigation = (slot: MusicNoteLyricSlot) => {
    const view = readNoteLyricView(selectedSong, slot);
    const canChooseLanguage = notePrivateLyricVerified && !isSelectedSongReadOnly && Boolean(view.current.text.trim()) && musicNoteLyricDisplaySlots(selectedSong)[1]===slot;
    if (!canChooseLanguage) return null;
    return (
      <div className="soridraw-lyric-history-controls mb-3">
        <button type="button" disabled={isEditing || !!noteLyricBusy || isFavoriteDetailOpening}
          onClick={() => setNoteLyricPicker({ id: getFavoriteDocumentId(selectedSong), slot })}
          className="soridraw-lyric-language-change flex items-center gap-1 rounded-xl bg-[#FF7A72]/10 px-3 py-2 text-xs font-bold text-[#FFC1BC] disabled:opacity-40">
          <Languages className="h-4 w-4" />가사 언어 변경
        </button>
      </div>
    );
  };
  // 가사 본문 + 우상단 플로팅 버전 도크(본문 안 overlay, 상단 여백 고정이라 열고 닫아도 위치가 변하지 않는다). 선택/전환은 화면 상태일 뿐 쓰기·AI 호출이 없다.
  const renderNoteLyricDock = (slot: MusicNoteLyricSlot) => {
    const view = readNoteLyricView(selectedSong, slot);
    if (!view.current.text.trim()) return null;
    const editor = noteLyricEditorRef.current;
    const editingThis = isEditing && editor?.slot === slot;
    return (
      <MusicNoteLyricVersionDock
        versions={view.versions} viewKey={view.viewKey}
        // 추가생성은 백그라운드로 진행되므로 그동안에도 버전 보기(화면 커서)는 허용하고, 삭제·추가생성만 busy 로 막는다.
        disabled={(isEditing && !editingThis) || isFavoriteDetailOpening || (editingThis && isTranslating)}
        busy={!!noteLyricBusy}
        readOnly={isSelectedSongReadOnly || !notePrivateLyricVerified}
        edit={editingThis ? { parent: editor!.parent, letter: noteEditLetter } : null}
        attentionSignal={editingThis ? noteDockAttention : undefined}
        notify={noteLyricNotify && noteLyricNotify.uid === user?.uid && noteLyricNotify.id === getFavoriteDocumentId(selectedSong) && noteLyricNotify.slot === slot ? { token: noteLyricNotify.token, key: noteLyricNotify.key } : null}
        onRegenerate={isSelectedSongReadOnly ? undefined : () => openNoteLyricRegenerate(slot)}
        regenDisabled={!notePrivateLyricVerified || isEditing || isFavoriteDetailOpening}
        regenTitle={notePrivateLyricVerified ? '원본을 기준으로 새 가사를 추가 생성합니다' : noteLyricGenerationHoldMessage}
        regenRunning={noteLyricIsBusy(slot)}
        onSelectNode={(key) => selectNoteLyricNode(slot, key)}
        onPickLetter={(letter) => setNoteEditLetter((prev) => (prev === letter ? null : letter))}
        onRequestDelete={(key) => requestNoteVersionDelete(slot, key)} />
    );
  };
  // 저장 공간이 절반을 넘었고 보이지 않는 이전 기록이 있을 때만 조용히 보이는 정리 진입점(항상 노출하지 않는다).
  const renderNoteCleanupEntry = (slot: MusicNoteLyricSlot) => {
    if (isEditing || isSelectedSongReadOnly || !notePrivateLyricVerified || isFavoriteDetailOpening) return null;
    const view = readNoteLyricView(selectedSong, slot);
    if (!view.current.text.trim() || !view.versions.hidden.length) return null;
    if (recentLyricBytes(selectedSong?.lyricGenerationHistoryV1 ?? null) < 24000) return null;
    return (
      <button type="button" disabled={!!noteLyricBusy} onClick={() => openNoteCleanup(slot)}
        className="soridraw-lyric-cleanup-entry mt-2 text-xs font-bold text-[#FFC1BC]/80 underline underline-offset-2 hover:text-[#FFC1BC] disabled:opacity-40">
        이전 기록 정리 ({view.versions.hidden.length})
      </button>
    );
  };
  const renderNoteLyricBox = (slot: MusicNoteLyricSlot) => (
    <div className="soridraw-musicnote-lyric-box relative">
      {renderNoteLyricDock(slot)}
      <div className={cn('soridraw-musicnote-lyric-body soridraw-lyric-body-with-toggle custom-scrollbar max-h-[380px] overflow-y-auto overscroll-auto rounded-2xl border border-black/20 bg-black/15 p-4 text-[15px] leading-7 whitespace-pre-wrap', slot === 'english' ? 'text-white/72' : 'text-white/88')}>
        {renderLyricCueHighlight(noteLyricDisplay(slot) as string)}
      </div>
      {renderNoteCleanupEntry(slot)}
    </div>
  );
  const noteLyricPickerOpen=(slot:MusicNoteLyricSlot)=>notePrivateLyricVerified&&!isSelectedSongReadOnly&&noteLyricPicker?.id===getFavoriteDocumentId(selectedSong)&&noteLyricPicker.slot===slot;
  const renderNoteLyricPickerCard=(slot:MusicNoteLyricSlot)=>{
    const visible=readNoteLyricView(selectedSong,slot).entry.lang;
    const other=readNoteLyricView(selectedSong,slot==='korean'?'english':'korean');
    const otherLanguages=[other.current,other.entry].filter(x=>x.text.trim()).map(x=>x.lang);
    return <>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0"><div className="text-[11px] font-bold uppercase tracking-[0.28em] text-[#FFC1BC]">lyrics foreign</div><h4 className="mt-1 text-xl font-bold text-white">가사 언어 변경</h4></div>
        <button type="button" aria-label="가사로 돌아가기" title="가사로 돌아가기" className="soridraw-lyric-picker-back flex h-10 w-10 items-center justify-center rounded-xl" onClick={()=>setNoteLyricPicker(null)}><ArrowLeft className="h-5 w-5"/></button>
      </div>
      <LyricLanguageAddCard replacing key={getFavoriteDocumentId(selectedSong)+':'+slot}
        options={Object.keys(noteLanguageLabels).map(lang=>({value:lang as LanguageCode,label:noteLanguageLabels[lang].ko+(lang===visible?' (현재)':''),disabled:isLyricLanguageChoiceBlocked(lang,visible,otherLanguages)}))}
        sourceLabel="왼쪽 기본 가사의 제목과 가사"
        disabled={isEditing||!!noteLyricBusy||isFavoriteDetailOpening}
        onGenerate={lang=>void generateNoteLyric(slot,lang)}
        accent="note"
      />
    </>;
  };
  const renderNoteLyricBody=(slot:MusicNoteLyricSlot)=>{
    const view=readNoteLyricView(selectedSong,slot);
    if(noteLyricIsBusy(slot)&&noteLyricBusy?.first)return <div role="status" aria-live="polite" className="flex h-[380px] flex-col items-center justify-center gap-3 text-sm"><Music className="h-8 w-8 text-[#FFC1BC] motion-safe:animate-pulse"/>가사를 생성하고 있습니다.</div>;
    const other=readNoteLyricView(selectedSong,slot==='korean'?'english':'korean');
    const failure=noteLyricFailure&&noteLyricFailure.uid===user?.uid&&noteLyricFailure.id===getFavoriteDocumentId(selectedSong)
      &&noteLyricFailure.request===favoriteDetailOpenRequestRef.current&&noteLyricFailure.slot===slot?noteLyricFailure.message:null;
    if(!view.current.text.trim()&&!isSelectedSongReadOnly&&other.current.text.trim()){
      const otherLanguages=[other.current,other.entry].filter(x=>x.text.trim()).map(x=>x.lang);
      return <div className="space-y-1">
        <LyricLanguageAddCard
          key={getFavoriteDocumentId(selectedSong)+':add-'+slot}
          options={Object.keys(noteLanguageLabels).filter(lang=>!otherLanguages.includes(lang)).map(lang=>({value:lang as LanguageCode,label:noteLanguageLabels[lang].ko}))}
          sourceLabel="왼쪽 기본 가사의 제목과 가사"
          disabled={!notePrivateLyricVerified||isEditing||!!noteLyricBusy||isFavoriteDetailOpening}
          onGenerate={lang=>void generateNoteLyric(slot,lang)}
          accent="note"
        />
        {!notePrivateLyricVerified&&<p role="status" className="px-4 pb-2 text-center text-xs text-white/55">{noteLyricGenerationHoldMessage}</p>}
        {failure&&<p role="alert" className="px-4 pb-2 text-center text-xs text-[#FFC1BC]">{failure}</p>}
      </div>;
    }
    return renderNoteLyricBox(slot);
  };

  // Existing UID-scoped signal; only an actual saved lyric change to an open
  // exact note may fetch its full archive. No page-entry or arrow-click reads.
  useEffect(()=>{
    const uid=String(user?.uid||'');
    if(!uid||isSelectedSongReadOnly||!selectedSong?.id)return;
    const id=getFavoriteDocumentId(selectedSong);
    const onSignal=(event:Event)=>{
      const signal=(event as CustomEvent).detail;
      if(signal?.uid!==uid||signal.operation!=='lyric-history-update'||signal.originDeviceId===getMusicNoteSyncOriginDeviceId()||!signal.documentIds?.includes(id))return;
      const version=Number(signal.version||0),key=uid+':'+id;
      if(version<=(noteLyricRemoteSeenRef.current[key]||0))return;
      noteLyricRemoteSeenRef.current[key]=version;
      noteLyricRemotePendingRef.current={uid,id,version};
      setNoteLyricRemoteTick(v=>v+1);
    };
    window.addEventListener(MUSIC_NOTE_SYNC_EVENT,onSignal);
    return()=>window.removeEventListener(MUSIC_NOTE_SYNC_EVENT,onSignal);
  },[user?.uid,selectedSong?.id,isSelectedSongReadOnly]);
  useEffect(()=>{
    const pending=noteLyricRemotePendingRef.current;
    if(!pending||pending.uid!==user?.uid||pending.id!==getFavoriteDocumentId(selectedSong)||isSelectedSongReadOnly||isFavoriteDetailOpening||isEditing||noteLyricBusyRef.current||favoriteDetailPendingPatchRef.current.get(pending.uid,pending.id))return;
    noteLyricRemotePendingRef.current=null;
    const request=favoriteDetailOpenRequestRef.current;
    void (async()=>{
      try{
        const snapshot=await getDocFromServer(doc(db,'favorites',pending.id));
        const canonical=snapshot.exists()?snapshot.data():null;
        if(!canonical||canonical.uid!==pending.uid||auth.currentUser?.uid!==pending.uid||favoriteDetailOpenRequestRef.current!==request||getFavoriteDocumentId(noteLyricSelectedRef.current)!==pending.id||noteLyricRemoteSeenRef.current[pending.uid+':'+pending.id]!==pending.version)return;
        // The title or prompt editor can open while this read is in flight.
        if (isEditingRef.current || noteLyricBusyRef.current || noteLyricEditorRef.current || favoriteDetailPendingPatchRef.current.get(pending.uid, pending.id)) {
          if (!noteLyricRemotePendingRef.current || noteLyricRemotePendingRef.current.version < pending.version) {
            noteLyricRemotePendingRef.current = pending;
          }
          return;
        }
        const patch={lyrics:canonical.lyrics,appliedKeywords:canonical.appliedKeywords,lyricGenerationHistoryV1:canonical.lyricGenerationHistoryV1,lyricOriginIdsV1:canonical.lyricOriginIdsV1,koreanTitle:canonical.koreanTitle,englishTitle:canonical.englishTitle,updatedAtMs:canonical.updatedAtMs};
        applyCommittedNoteLyricFields(pending.id,patch);
        await patchMusicNoteDetailCache({uid:pending.uid,sourceId:pending.id,sourceVersion:getMusicNoteDetailSourceVersion(canonical),updates:patch});
      }catch(error){console.warn('Music Note exact lyric refresh failed:',error);showFavoriteToast('다른 기기의 새 가사를 불러오지 못했습니다. 다시 열어주세요.');}
    })();
  },[noteLyricRemoteTick,user?.uid,selectedSong?.id,isSelectedSongReadOnly,isFavoriteDetailOpening,isEditing,noteLyricBusy,isTranslating,favoriteDetailSaveStatus]);

  // The PREVIEW card controls are restored without enabling the unverified
  // lyric-generation/publication write path (103/431 ACK HOLD).
  const noteLyricGenerationHoldMessage = '가사 생성은 서버 저장 검증 후 사용할 수 있습니다.';
  const noteLyricDisplay = (slot: MusicNoteLyricSlot, editedText?: string) => {
    const { entry } = readNoteLyricView(selectedSong, slot);
    return projectLyricCues(
      normalizeFavoriteLyricsForDisplay(editedText ?? entry.text),
      noteLyricCardCues[noteCueSlot(slot)],
      lyricCueCustomSectionNames(selectedSong?.appliedKeywords?.customStructure),
      entry.lang,
    );
  };

  // #1603 미저장 가사 편집 이탈 보호: 편집 본문이 시작 본문과 다를 때만 활성. 브라우저 새로고침/종료는 native beforeunload 경고(미저장일 때만),
  // 앱 내부 이동·상세 닫기는 '저장하고 닫기 / 저장하지 않고 닫기 / 계속 편집하기' 확인. 새 임시저장·폴링·리스너(편집 중에만 등록)·쓰기 없음.
  const noteLyricDirty = Boolean(selectedSong && isEditing && noteLyricEditorRef.current
    && (noteLyricEditorRef.current.slot === 'korean' ? editedKoreanLyrics : editedEnglishLyrics).trim() !== noteLyricEditorRef.current.initialText.trim());
  useEffect(() => { noteLyricDirtyRef.current = noteLyricDirty; }, [noteLyricDirty]);
  useEffect(() => {
    if (!noteLyricDirty) return undefined;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    const unregister = registerMusicNoteLeaveGuard({
      isDirty: () => noteLyricDirtyRef.current,
      request: (proceed) => setNoteVersionDialog({ kind: 'leave', proceed }),
    });
    return () => { window.removeEventListener('beforeunload', warn); unregister(); };
  }, [noteLyricDirty]);

  const handleSave = async () => {
    if(noteLyricEditorRef.current){await saveNoteLyricEdit();return;}
    if (isSelectedSongReadOnly) {
      setIsEditing(false);
      setActiveEditSection(null);
      setIsSyncEnabled(false);
      showFavoriteToast('공유 노트는 수정할 수 없습니다.');
      return;
    }
    const requestId = favoriteDetailOpenRequestRef.current;
    if (favoriteDraftCommitRef.current) return;
    try {
      await commitFavoriteDraftIfNeeded();
    } catch (error) {
      console.warn('Music Note detail draft was not saved:', error);
      // Never end editing or stay silent: the input stays open and the reason is shown
      // (admission failures other than these already toast inside queueFavoriteDetailPatch).
      const message = String((error as any)?.message || '');
      if (message.includes('draft-storage-conflict') || message.includes('draft-refresh-required')) {
        showFavoriteToast('이 곡의 이전 저장 상태를 확인해야 해서 이번 수정을 저장하지 못했습니다. 입력은 유지했으니 곡을 다시 열어 확인해주세요.');
      }
      return;
    }
    if (favoriteDetailOpenRequestRef.current !== requestId || auth.currentUser?.uid !== user?.uid) return;
    setIsEditing(false);
    setActiveEditSection(null);
    setIsSyncEnabled(false);
  };

  const handleRestoreOriginal = () => {
    if (isSelectedSongReadOnly) {
      showFavoriteToast('공유 노트는 수정할 수 없습니다.');
      return;
    }
    if (!originalLyricsKo && !originalLyricsEn && !originalTitle && !originalPrompt) return;
    setEditedKoreanLyrics(originalLyricsKo);
    setEditedEnglishLyrics(originalLyricsEn);
    setEditedTitle(originalTitle);
    setEditedTitleGenre(originalTitleGenre);
    setEditedKoreanTitle(originalKoreanTitle);
    setEditedEnglishTitle(originalEnglishTitle);
    setEditedPrompt(originalPrompt);
    setIsEditing(true);
  };

  const getMusicNoteCardStateSongId = (song: any) => String(
    song?.firestoreId || song?.favoriteFirestoreId || song?.id || ''
  ).trim();

  const getMusicNoteCardStateItem = (song: any): MusicNoteCardStateItem | null => {
    const id = getMusicNoteCardStateSongId(song);
    return id ? (musicNoteCardState.items?.[id] || null) : null;
  };

  const isMusicNoteCardLiked = (song: any) => {
    const item = getMusicNoteCardStateItem(song);
    return item ? Boolean(item.liked) : Boolean(song?.isLiked);
  };

  const isMusicNoteCardLocked = (song: any) => {
    const item = getMusicNoteCardStateItem(song);
    const locked = item ? Boolean(item.locked) : Boolean(song?.isLocked);
    if (item && song && typeof song === 'object') song.isLocked = locked;
    return locked;
  };

  const updateMusicNoteCardStateForSong = (
    song: any,
    patch: Partial<Pick<MusicNoteCardStateItem, 'liked' | 'locked'>>,
  ) => {
    if (!user?.uid || !song || shouldHideSunoUrlControls(song)) return;
    const id = getMusicNoteCardStateSongId(song);
    if (!id) return;

    const previousItem = getMusicNoteCardStateItem(song);
    const now = Date.now();
    const nextItem: MusicNoteCardStateItem = {
      liked: patch.liked ?? (previousItem ? Boolean(previousItem.liked) : Boolean(song?.isLiked)),
      locked: patch.locked ?? (previousItem ? Boolean(previousItem.locked) : Boolean(song?.isLocked)),
      updatedAtMs: now,
    };
    const nextSnapshot: MusicNoteCardStateSnapshot = {
      schemaVersion: 1,
      items: { ...musicNoteCardStateRef.current.items, [id]: nextItem },
      updatedAtMs: now,
    };

    musicNoteCardStateRef.current = nextSnapshot;
    setMusicNoteCardState(nextSnapshot);
    writeMusicNoteCardStateLocal(user.uid, nextSnapshot);
    markMusicNoteCardStateDirty(user.uid);
    void publishMusicNoteStructureDelta(user.uid, {
      musicNoteCardStateDelta: { id, item: nextItem },
    }).catch((error) => console.warn('Music Note card-state live sync signal failed.', error));

    // Keep legacy object consumers in this render/session consistent without a favorites write.
    song.isLiked = nextItem.liked;
    song.isLocked = nextItem.locked;
  };

  const renderMusicNoteStateButtonFill = (active: boolean) => (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 rounded-full"
      style={{
        background: active ? '#f7f7f7' : 'var(--soridraw-musicnote-state-bg, #242428)',
        boxShadow: active ? '0 2px 9px rgba(0,0,0,0.24)' : 'none',
      }}
    />
  );

  const handleTogglePersonalLike = (song: any) => {
    if (!song || shouldHideSunoUrlControls(song)) return;
    updateMusicNoteCardStateForSong(song, { liked: !isMusicNoteCardLiked(song) });
  };

  const handleToggleLock = async (song: any) => {
    const newLockedState = !isMusicNoteCardLocked(song);
    updateMusicNoteCardStateForSong(song, { locked: newLockedState });

    if (newLockedState) {
      recentlyUnlockedFavoriteIdsRef.current.delete(song.id);
    } else {
      recentlyUnlockedFavoriteIdsRef.current.add(song.id);
    }

    if (selectedSong && selectedSong.id === song.id) {
      setSelectedSong({ ...selectedSong, isLocked: newLockedState });
    }
  };

  const forceDeleteUnlockedFavoriteIfNeeded = (song: any) => {
    if (!song?.id) return;

    const canForceDelete = recentlyUnlockedFavoriteIdsRef.current.has(song.id);
    if (!canForceDelete) {
      onHover({
        id: 'favorite-locked-delete-blocked',
        label: '삭제 불가',
        description: '잠긴 곡은 삭제할 수 없습니다.',
        _ts: Date.now(),
      });
      return;
    }

    const confirmed = window.confirm('잠금 상태에 오류가 있습니다. 강제로 삭제할까요?');
    if (!confirmed) return;

    recentlyUnlockedFavoriteIdsRef.current.delete(song.id);
    toggleFavorite({ ...song, isLocked: false, __forceDeleteFavoriteById: true } as any);

    if (selectedSong?.id === song.id) {
      setSelectedSong(null);
      detailHistoryPushedRef.current = false;
    }
  };

  const handlePopupToggleLock = async (song: any) => {
    await handleToggleLock(song);
    setConfirmToggleLock(false);
  };

  const handlePopupDelete = (song: any) => {
    if (isMusicNoteCardLocked(song)) {
      forceDeleteUnlockedFavoriteIfNeeded(song);
      return;
    }
    openMusicNoteDeleteDialog([song], 'detail');
  };

  const getBulkLockHover = (isConfirm = confirmLockAll === 1) => ({
    id: 'bulk-lock',
    label: '일괄잠금',
    description: isConfirm ? '주의: 한번 더 누르면 실행!!' : '모든 곡을 삭제되지 않도록 잠급니다.'
  });

  const getBulkUnlockHover = (isConfirm = confirmUnlockAll === 1) => ({
    id: 'bulk-unlock',
    label: '일괄해제',
    description: isConfirm ? '주의: 한번 더 누르면 실행!!' : '모든 곡의 잠금을 해제합니다.'
  });

  const getBulkDeleteHover = (isConfirm = confirmDeleteAll === 1) => ({
    id: 'bulk-delete',
    label: '전체삭제',
    description: isConfirm ? '주의: 한번 더 누르면 실행!!' : '잠금되지 않은 모든 곡을 삭제합니다.'
  });

  const getSelectionLockHover = (
    allSelectedLocked = selectedSongs.length > 0 && selectedSongs.every(song => isMusicNoteCardLocked(song))
  ) => ({
    id: 'selection-lock',
    label: allSelectedLocked ? '선택 잠금 해제' : '선택 잠금',
    description: allSelectedLocked
      ? '선택된 곡들의 잠금을 해제합니다.'
      : '선택된 곡들을 삭제되지 않도록 잠급니다.'
  });


  const handleBulkLock = () => {
    if (confirmLockAll === 0) {
      setConfirmLockAll(1);
      onHover(getBulkLockHover(true));
      setTimeout(() => {
        setConfirmLockAll(0);
        if (hoveredItem?.id === 'bulk-lock') {
          onHover(getBulkLockHover(false));
        }
      }, 3000);
    } else {
      lockAllFavorites();
      setConfirmLockAll(0);
      if (hoveredItem?.id === 'bulk-lock') {
        onHover(getBulkLockHover(false));
      }
    }
  };

  const handleBulkDelete = () => {
    if (confirmDeleteAll === 0) {
      setConfirmDeleteAll(1);
      onHover(getBulkDeleteHover(true));
      setTimeout(() => {
        setConfirmDeleteAll(0);
        if (hoveredItem?.id === 'bulk-delete') {
          onHover(getBulkDeleteHover(false));
        }
      }, 3000);
    } else {
      clearAllFavorites();
      setConfirmDeleteAll(0);
      if (hoveredItem?.id === 'bulk-delete') {
        onHover(getBulkDeleteHover(false));
      }
    }
  };

  const handleBulkUnlock = () => {
    if (confirmUnlockAll === 0) {
      setConfirmUnlockAll(1);
      onHover(getBulkUnlockHover(true));
      setTimeout(() => {
        setConfirmUnlockAll(0);
        if (hoveredItem?.id === 'bulk-unlock') {
          onHover(getBulkUnlockHover(false));
        }
      }, 3000);
    } else {
      unlockAllFavorites();
      setConfirmUnlockAll(0);
      if (hoveredItem?.id === 'bulk-unlock') {
        onHover(getBulkUnlockHover(false));
      }
    }
  };


  const isScrollingRef = useRef(false);
  const scrollTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const handleScroll = () => {
      isScrollingRef.current = true;
      clearSelectionLongPressTimer();
      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
      scrollTimeoutRef.current = setTimeout(() => {
        isScrollingRef.current = false;
      }, 150);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    const stopSelectionDrag = () => {
      handleSelectionDragEnd();
      setIsMusicNoteMousePressTracking(false);
    };
    window.addEventListener('mouseup', stopSelectionDrag);
    return () => window.removeEventListener('mouseup', stopSelectionDrag);
  }, []);

  useEffect(() => {
    if (!activeFavoriteMenuId) return;

    const closeMoreMenuOnBack = () => {
      setActiveFavoriteMenuId(null);
    };

    window.addEventListener('popstate', closeMoreMenuOnBack);
    return () => {
      window.removeEventListener('popstate', closeMoreMenuOnBack);
    };
  }, [activeFavoriteMenuId]);

  const clearSelectionLongPressTimer = () => {
    if (selectionLongPressTimerRef.current) {
      clearTimeout(selectionLongPressTimerRef.current);
      selectionLongPressTimerRef.current = null;
    }
    selectionLongPressStartPointRef.current = null;
  };

  const getLongPressPoint = (event: React.MouseEvent | React.TouchEvent) => {
    if ('touches' in event) {
      const touch = event.touches[0] || event.changedTouches[0];
      return touch ? { x: touch.clientX, y: touch.clientY } : null;
    }

    return { x: event.clientX, y: event.clientY };
  };

  const handleHorizontalListPointerDown = (event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    const element = event.currentTarget;
    if (element.scrollWidth <= element.clientWidth + 1) return;

    horizontalListDragRef.current = {
      element,
      pointerId: event.pointerId,
      startX: event.clientX,
      startScrollLeft: element.scrollLeft,
      moved: false,
    };
    cardClickStartPointRef.current = { x: event.clientX, y: event.clientY };
    element.setPointerCapture?.(event.pointerId);
  };

  const handleHorizontalListPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const drag = horizontalListDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || drag.element !== event.currentTarget) return;

    const deltaX = event.clientX - drag.startX;
    if (!drag.moved && Math.abs(deltaX) > 3) {
      drag.moved = true;
      clearSelectionLongPressTimer();
    }
    if (!drag.moved) return;

    drag.element.scrollLeft = drag.startScrollLeft - deltaX;
    event.preventDefault();
    event.stopPropagation();
  };

  const finishHorizontalListPointerDrag = (event: React.PointerEvent<HTMLElement>) => {
    const drag = horizontalListDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || drag.element !== event.currentTarget) return;

    try {
      drag.element.releasePointerCapture?.(event.pointerId);
    } catch {
      // Pointer capture may already be released by the browser.
    }

    horizontalListDragRef.current = null;
    if (!drag.moved) return;

    suppressHorizontalListClickRef.current = true;
    if (horizontalListClickTimerRef.current) window.clearTimeout(horizontalListClickTimerRef.current);
    horizontalListClickTimerRef.current = window.setTimeout(() => {
      suppressHorizontalListClickRef.current = false;
      horizontalListClickTimerRef.current = null;
    }, 0);
    event.preventDefault();
    event.stopPropagation();
  };

  const consumeHorizontalListClick = (event: React.MouseEvent<HTMLElement>) => {
    if (!suppressHorizontalListClickRef.current) return;
    suppressHorizontalListClickRef.current = false;
    event.preventDefault();
    event.stopPropagation();
  };

  // Music Note keyword arrows are visual controls only. A single held control
  // scrolls continuously via rAF; no React state, observer per row, or server I/O.
  const keywordScrollHoldRef = useRef<{
    button: HTMLButtonElement;
    strip: HTMLElement;
    pointerId: number;
    direction: -1 | 1;
    maxScroll: number;
    lastFrameAt: number;
    frameId: number | null;
  } | null>(null);
  const keywordScrollRefreshFrameRef = useRef<number | null>(null);
  // A held arrow can reach an edge before pointer-up. Keep its originating
  // pointer marked until the synthetic click has crossed the card boundary.
  const keywordNavClickPointerRef = useRef<number | null>(null);
  const keywordNavClickTimerRef = useRef<number | null>(null);
  const scheduleKeywordNavClickGuardClear = useCallback((pointerId: number) => {
    if (keywordNavClickPointerRef.current !== pointerId) return;
    if (keywordNavClickTimerRef.current !== null) window.clearTimeout(keywordNavClickTimerRef.current);
    keywordNavClickTimerRef.current = window.setTimeout(() => {
      if (keywordNavClickPointerRef.current === pointerId) keywordNavClickPointerRef.current = null;
      keywordNavClickTimerRef.current = null;
    }, 0);
  }, []);

  const refreshFavoriteKeywordArrows = useCallback((strip: HTMLElement) => {
    const host = strip.parentElement;
    if (!host) return;
    const maxScroll = Math.max(0, strip.scrollWidth - strip.clientWidth);
    const canLeft = maxScroll > 1 && strip.scrollLeft > 1;
    const canRight = maxScroll > 1 && strip.scrollLeft < maxScroll - 1;
    const left = host.querySelector<HTMLButtonElement>('.soridraw-musicnote-keyword-nav--left');
    const right = host.querySelector<HTMLButtonElement>('.soridraw-musicnote-keyword-nav--right');
    // The active button stays mounted through release, even at the scroll edge.
    // Hiding it under a held pointer otherwise retargets click to the song card.
    const heldButton = keywordScrollHoldRef.current?.button;
    if (left && left !== heldButton && left.hidden !== !canLeft) left.hidden = !canLeft;
    if (right && right !== heldButton && right.hidden !== !canRight) right.hidden = !canRight;
  }, []);

  const scheduleFavoriteKeywordArrowRefresh = useCallback(() => {
    if (keywordScrollRefreshFrameRef.current !== null) return;
    keywordScrollRefreshFrameRef.current = window.requestAnimationFrame(() => {
      keywordScrollRefreshFrameRef.current = null;
      document.querySelectorAll<HTMLElement>('.soridraw-musicnote-keyword-scroll > .soridraw-musicnote-song-keywords')
        .forEach(refreshFavoriteKeywordArrows);
    });
  }, [refreshFavoriteKeywordArrows]);

  const attachFavoriteKeywordScrollStrip = useCallback((element: HTMLDivElement | null) => {
    if (element) scheduleFavoriteKeywordArrowRefresh();
  }, [scheduleFavoriteKeywordArrowRefresh]);

  const stopFavoriteKeywordArrowHold = useCallback((pointerId?: number) => {
    const hold = keywordScrollHoldRef.current;
    if (!hold || (pointerId !== undefined && hold.pointerId !== pointerId)) return;
    keywordScrollHoldRef.current = null;
    if (hold.frameId !== null) window.cancelAnimationFrame(hold.frameId);
    if (hold.pointerId >= 0) {
      try {
        if (hold.button.hasPointerCapture(hold.pointerId)) hold.button.releasePointerCapture(hold.pointerId);
      } catch { /* Capture can already have ended on pointer-up or hidden arrow. */ }
    }
    refreshFavoriteKeywordArrows(hold.strip);
  }, [refreshFavoriteKeywordArrows]);

  const startFavoriteKeywordArrowHold = useCallback((button: HTMLButtonElement, direction: -1 | 1, pointerId: number) => {
    stopFavoriteKeywordArrowHold();
    const strip = button.parentElement?.querySelector<HTMLElement>('.soridraw-musicnote-song-keywords');
    if (!strip) return;
    const maxScroll = Math.max(0, strip.scrollWidth - strip.clientWidth);
    if (maxScroll <= 1 || (direction < 0 ? strip.scrollLeft <= 1 : strip.scrollLeft >= maxScroll - 1)) {
      refreshFavoriteKeywordArrows(strip);
      return;
    }
    const hold = { button, strip, pointerId, direction, maxScroll, lastFrameAt: 0, frameId: null as number | null };
    keywordScrollHoldRef.current = hold;
    if (pointerId >= 0) {
      try { button.setPointerCapture(pointerId); } catch { /* Capture may be unavailable; window pointer-up also stops. */ }
    }
    const tick = (now: number) => {
      if (keywordScrollHoldRef.current !== hold) return;
      const elapsed = hold.lastFrameAt ? Math.min(120, Math.max(0, now - hold.lastFrameAt)) : 0;
      hold.lastFrameAt = now;
      // Exact time-based speed, independent of click frequency or rAF frame rate.
      if (elapsed > 0) {
        strip.scrollLeft = Math.max(0, Math.min(maxScroll, strip.scrollLeft + direction * 280 * elapsed / 1000));
      }
      if ((direction < 0 && strip.scrollLeft <= 1) || (direction > 0 && strip.scrollLeft >= maxScroll - 1)) {
        // End scrolling, not the pointer hold; release owns button hiding.
        hold.frameId = null;
        return;
      }
      hold.frameId = window.requestAnimationFrame(tick);
    };
    hold.frameId = window.requestAnimationFrame(tick);
  }, [refreshFavoriteKeywordArrows, stopFavoriteKeywordArrowHold]);

  useEffect(() => {
    const stopOnBlur = () => stopFavoriteKeywordArrowHold();
    const stopOnWindowPointerUp = (event: PointerEvent) => {
      stopFavoriteKeywordArrowHold(event.pointerId);
      scheduleKeywordNavClickGuardClear(event.pointerId);
    };
    window.addEventListener('blur', stopOnBlur);
    window.addEventListener('pointerup', stopOnWindowPointerUp);
    window.addEventListener('pointercancel', stopOnWindowPointerUp);
    window.addEventListener('resize', scheduleFavoriteKeywordArrowRefresh, { passive: true });
    window.addEventListener('soridraw-split-drag-end', scheduleFavoriteKeywordArrowRefresh);
    return () => {
      stopFavoriteKeywordArrowHold();
      if (keywordNavClickTimerRef.current !== null) window.clearTimeout(keywordNavClickTimerRef.current);
      keywordNavClickPointerRef.current = null;
      keywordNavClickTimerRef.current = null;
      if (keywordScrollRefreshFrameRef.current !== null) window.cancelAnimationFrame(keywordScrollRefreshFrameRef.current);
      keywordScrollRefreshFrameRef.current = null;
      window.removeEventListener('blur', stopOnBlur);
      window.removeEventListener('pointerup', stopOnWindowPointerUp);
      window.removeEventListener('pointercancel', stopOnWindowPointerUp);
      window.removeEventListener('resize', scheduleFavoriteKeywordArrowRefresh);
      window.removeEventListener('soridraw-split-drag-end', scheduleFavoriteKeywordArrowRefresh);
    };
  }, [scheduleFavoriteKeywordArrowRefresh, scheduleKeywordNavClickGuardClear, stopFavoriteKeywordArrowHold]);

  const handleHorizontalListWheel = (event: React.WheelEvent<HTMLElement>) => {
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    event.currentTarget.scrollLeft += event.deltaY;
  };

  const handleCardLongPressMove = (event: React.MouseEvent | React.TouchEvent) => {
    if (!selectionLongPressTimerRef.current || !selectionLongPressStartPointRef.current) return;

    const point = getLongPressPoint(event);
    if (!point) {
      clearSelectionLongPressTimer();
      return;
    }

    const dx = point.x - selectionLongPressStartPointRef.current.x;
    const dy = point.y - selectionLongPressStartPointRef.current.y;
    const movedDistance = Math.sqrt(dx * dx + dy * dy);

    // 누른 지점에서 벗어나면 길게 누르기 진입/해제 실행 취소
    if (movedDistance > 10) {
      clearSelectionLongPressTimer();
    }
  };

  const shouldIgnoreFavoriteCardClickFromPointerTravel = (event: React.MouseEvent) => {
    if (!cardClickStartPointRef.current) return false;

    const dx = event.clientX - cardClickStartPointRef.current.x;
    const dy = event.clientY - cardClickStartPointRef.current.y;
    const movedDistance = Math.sqrt(dx * dx + dy * dy);
    cardClickStartPointRef.current = null;

    return movedDistance > 10;
  };

  const setSongSelection = (songId: string, shouldSelect: boolean) => {
    setSelectedSongIds(prev => {
      const exists = prev.includes(songId);
      if (shouldSelect) return exists ? prev : [...prev, songId];
      return exists ? prev.filter(id => id !== songId) : prev;
    });
  };

  const applySongSelectionByDrag = (songId: string | null) => {
    if (!songId || selectionDragVisitedSongIdsRef.current.has(songId)) return;
    selectionDragVisitedSongIdsRef.current.add(songId);
    setSongSelection(songId, selectionDragActionRef.current === 'select');
  };

  const clearSelectionClickGuards = () => {
    clearSelectionLongPressTimer();
    longPressTriggeredRef.current = false;
    suppressNextCardClickRef.current = false;
    suppressNextCardClickSongIdRef.current = null;
    suppressSelectionDragClickRef.current = false;
    cardClickStartPointRef.current = null;
  };

  const toggleSongSelection = (songId: string) => {
    setSelectedSongIds(prev =>
      prev.includes(songId) ? prev.filter(id => id !== songId) : [...prev, songId]
    );
  };

  const resetSelectionDragState = () => {
    selectionDragActiveRef.current = false;
    selectionDragMovedRef.current = false;
    selectionDragStartPointRef.current = null;
    selectionDragStartSongIdRef.current = null;
    selectionDragActionRef.current = 'select';
    selectionDragVisitedSongIdsRef.current.clear();
  };

  const handleSelectionDragStart = (event: React.MouseEvent, songId: string) => {
    if (!isSelectionMode || event.button !== 0) return;

    const target = event.target as HTMLElement | null;
    const isSelectionCheckbox = Boolean(target?.closest('[data-selection-checkbox="true"]'));
    if (!isSelectionCheckbox && target?.closest('button, a, input, textarea, select, [contenteditable="true"], [data-floating-menu="true"], [data-no-card-long-press="true"], [data-favorite-color-control="true"], [data-favorite-color-menu="true"]')) {
      return;
    }

    event.preventDefault();
    selectionDragActiveRef.current = true;
    selectionDragMovedRef.current = false;
    selectionDragStartPointRef.current = { x: event.clientX, y: event.clientY };
    selectionDragStartSongIdRef.current = songId;
    selectionDragActionRef.current = selectedSongIds.includes(songId) ? 'deselect' : 'select';
    selectionDragVisitedSongIdsRef.current.clear();
  };

  const handleSelectionDragMove = (event: React.MouseEvent, songId: string) => {
    if (!isSelectionMode || !selectionDragActiveRef.current || !selectionDragStartPointRef.current) return;

    event.preventDefault();
    const dx = event.clientX - selectionDragStartPointRef.current.x;
    const dy = event.clientY - selectionDragStartPointRef.current.y;
    const movedDistance = Math.sqrt(dx * dx + dy * dy);

    if (movedDistance <= 5 && !selectionDragMovedRef.current) return;

    selectionDragMovedRef.current = true;
    applySongSelectionByDrag(selectionDragStartSongIdRef.current);
    applySongSelectionByDrag(songId);
  };

  const handleSelectionDragEnter = (event: React.MouseEvent, songId: string) => {
    if (!isSelectionMode || !selectionDragActiveRef.current) return;

    event.preventDefault();
    selectionDragMovedRef.current = true;
    applySongSelectionByDrag(selectionDragStartSongIdRef.current);
    applySongSelectionByDrag(songId);
  };

  const handleSelectionDragEnd = () => {
    if (selectionDragActiveRef.current && selectionDragMovedRef.current) {
      suppressSelectionDragClickRef.current = true;
    }
    resetSelectionDragState();
  };

  const consumeSelectionDragClick = (event: React.MouseEvent) => {
    if (!suppressSelectionDragClickRef.current) return false;

    event.preventDefault();
    event.stopPropagation();
    (event.nativeEvent as any)?.stopImmediatePropagation?.();
    suppressSelectionDragClickRef.current = false;
    return true;
  };

  const cycleSelectionModeSelection = (fallbackSongId?: string) => {
    const allSongIds = activeFavoriteSource.map(song => song.id);
    if (allSongIds.length === 0) return;

    const isAllSelected = selectedSongIds.length === allSongIds.length && allSongIds.every(id => selectedSongIds.includes(id));

    if (isAllSelected) {
      const restoredSelection = selectionBeforeSelectAllRef.current.length > 0
        ? selectionBeforeSelectAllRef.current.filter(id => allSongIds.includes(id))
        : (fallbackSongId ? [fallbackSongId] : []);
      setSelectedSongIds(restoredSelection);
      return;
    }

    selectionBeforeSelectAllRef.current = selectedSongIds.length > 0
      ? [...selectedSongIds]
      : (fallbackSongId ? [fallbackSongId] : []);
    setSelectedSongIds(allSongIds);
  };

  const openFavoriteMenuAtPointer = (event: React.MouseEvent<HTMLElement>, song: any) => {
    event.preventDefault();
    event.stopPropagation();
    handleCardLongPressEnd();

    const card = event.currentTarget;
    const menuButton = card.querySelector<HTMLElement>('[data-more-menu-button="true"]');
    const anchor = menuButton?.parentElement;
    if (!anchor) return;

    const anchorRect = anchor.getBoundingClientRect();
    const margin = 12;
    const estimatedWidth = 160;
    const estimatedHeight = 400;
    const viewportLeft = Math.min(
      Math.max(margin, event.clientX),
      Math.max(margin, window.innerWidth - estimatedWidth - margin)
    );
    const viewportTop = Math.min(
      Math.max(margin, event.clientY),
      Math.max(margin, window.innerHeight - estimatedHeight - margin)
    );

    setFavoriteContextMenuPosition({
      songId: song.id,
      left: viewportLeft - anchorRect.left,
      top: viewportTop - anchorRect.top,
    });
    setActiveFavoriteMenuId(song.id);
    setActiveFavoriteColorMenuId(null);
  };

  const handleCardLongPressStart = (event: React.MouseEvent | React.TouchEvent, song: any) => {
    clearSelectionLongPressTimer();
    if ('button' in event && event.button !== 0) return;
    if (isMusicNoteSharedView) return;
    if (isSelectionMode) return;

    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, input, textarea, select, [contenteditable="true"], [data-floating-menu="true"], [data-no-card-long-press="true"]')) {
      return;
    }

    if (isScrollingRef.current) return;

    const startPoint = getLongPressPoint(event);
    if (!startPoint) return;
    const shouldStartSelectionDragAfterLongPress = !('touches' in event);
    selectionLongPressStartPointRef.current = startPoint;
    cardClickStartPointRef.current = startPoint;

    selectionLongPressTimerRef.current = setTimeout(() => {
      if (isScrollingRef.current) return;

      longPressTriggeredRef.current = true;
      suppressNextCardClickRef.current = true;
      suppressNextCardClickSongIdRef.current = song.id;

      if (isSelectionMode) {
        setIsSelectionMode(false);
        setSelectedSongIds([]);
        setPendingSelectionAction(null);
        setActiveFavoriteMenuId(null);
        setActiveFavoriteColorMenuId(null);
      } else {
        setIsSelectionMode(true);
        setSelectedSongIds(prev => prev.includes(song.id) ? prev : [...prev, song.id]);
        if (shouldStartSelectionDragAfterLongPress) {
          selectionDragActiveRef.current = true;
          selectionDragMovedRef.current = false;
          selectionDragStartPointRef.current = startPoint;
          selectionDragStartSongIdRef.current = song.id;
          selectionDragActionRef.current = 'select';
          selectionDragVisitedSongIdsRef.current = new Set([song.id]);
        }
        setPendingSelectionAction(null);
        setActiveFavoriteMenuId(null);
        setActiveFavoriteColorMenuId(null);
      }
    }, 500);
  };

  const handleCardLongPressEnd = () => {
    clearSelectionLongPressTimer();
  };

  const consumeFavoriteSuppressedClick = (event: React.MouseEvent, songId?: string) => {
    if (!longPressTriggeredRef.current && !suppressNextCardClickRef.current) return false;

    const suppressSongId = suppressNextCardClickSongIdRef.current;
    if (suppressSongId && songId && suppressSongId !== songId) {
      longPressTriggeredRef.current = false;
      suppressNextCardClickRef.current = false;
      suppressNextCardClickSongIdRef.current = null;
      cardClickStartPointRef.current = null;
      return false;
    }

    event.preventDefault();
    event.stopPropagation();
    (event.nativeEvent as any)?.stopImmediatePropagation?.();
    longPressTriggeredRef.current = false;
    suppressNextCardClickRef.current = false;
    suppressNextCardClickSongIdRef.current = null;
    cardClickStartPointRef.current = null;
    return true;
  };

  const exitSelectionMode = (source: 'ui' | 'history' = 'ui') => {
    if (source === 'ui' && selectionHistoryPushedRef.current) {
      window.history.back();
      return;
    }

    setIsSelectionMode(false);
    setSelectedSongIds([]);
    setLastSelectionAction('none');
    setPendingSelectionAction(null);
    setFavoriteSelectionMoreOpen(false);
    setConfirmDeleteAll(0);
    setConfirmUnlockAll(0);
    setConfirmLockAll(0);
    selectionBeforeSelectAllRef.current = [];
    clearSelectionLongPressTimer();
    longPressTriggeredRef.current = false;
    suppressNextCardClickSongIdRef.current = null;
    selectionHistoryPushedRef.current = false;
  };

  useEffect(() => {
    if (!isSelectionMode) return;

    const handleDocumentPointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-selection-keep="true"]')) return;

      exitSelectionMode('history');
    };

    document.addEventListener('pointerdown', handleDocumentPointerDown, true);
    return () => document.removeEventListener('pointerdown', handleDocumentPointerDown, true);
  }, [isSelectionMode]);

  const closeSelectedSong = async (source: 'ui' | 'history' = 'ui') => {
    // 미저장 가사 편집이 있으면 닫지 않고 확인한다(뒤로가기로 들어온 경우 이 오버레이 history 항목을 다시 쌓아 화면을 유지한다).
    if (noteLyricDirtyRef.current) {
      if (source === 'history') window.history.pushState({ favoritesOverlay: 'song-detail' }, '');
      setNoteVersionDialog({ kind: 'leave', proceed: () => { void closeSelectedSong('ui'); } });
      return;
    }
    noteLyricEditorRef.current=null;setNoteLyricPicker(null);noteLyricRemotePendingRef.current=null;
    const closingSongId = getFavoriteDocumentId(selectedSong);
    favoriteDetailOpenRequestRef.current += 1;
    setIsFavoriteDetailOpening(false);
    const shouldPopOverlayHistory = source === 'ui' && detailHistoryPushedRef.current;

    // 제목만 있는 임시본은 닫기가 로컬 전용(페이지 이탈 때 정산)이다. 가사·메모 확정본은 닫는 즉시 서버에 반영한다(#1603).
    flushLyricMemoPendingNow(closingSongId);
    popupOpenedSongIdRef.current = null;
    activeFavoriteEditorSongIdRef.current = null;
    favoriteEditorReadySongIdRef.current = null;
    clearFavoriteSunoSaveTimer('detail');
    setDetailSunoUrlSaveStatus('idle');

    setDrafts(prev => {
      if (!selectedSong?.id || !prev[selectedSong.id]) return prev;
      const next = { ...prev };
      delete next[selectedSong.id];
      return next;
    });

    setSelectedSong(null);
    detailHistoryPushedRef.current = false;
    setConfirmToggleLock(false);
    setIsEditing(false);
    setActiveEditSection(null);
    setIsSyncEnabled(false);
    setDetailSunoUrlInputs(['', '']);
    setDetailSunoUrlMainIndex(0);
    setDetailSunoUrlError('');

    if (shouldPopOverlayHistory) {
      try {
        window.history.back();
      } catch (error) {
        console.warn('detail modal history close failed', error);
      }
    }
  };

  const cancelModalEditing = () => {
    if (!selectedSong) return;
    noteLyricEditorRef.current=null;

    const normalizedTitles = getNormalizedTitles(selectedSong);

    setIsEditing(false);
    setActiveEditSection(null);
    setIsSyncEnabled(false);
    setEditedTitle(selectedSong.title);
    setEditedTitleGenre(getEditableFavoriteTitleGenre(selectedSong));
    setEditedKoreanTitle(cleanTitlePart(normalizedTitles.korean));
    setEditedEnglishTitle(cleanTitlePart(normalizedTitles.english));
    setEditedKoreanLyrics(normalizeFavoriteLyricsForDisplay(selectedSong.lyrics?.korean || ''));
    setEditedEnglishLyrics(normalizeFavoriteLyricsForDisplay(selectedSong.lyrics?.english || ''));
    setEditedPrompt(normalizeFavoritePromptForDisplay(selectedSong.prompt || ''));
    const nextSunoState = buildFavoriteSunoEditorState(selectedSong);
    setDetailSunoUrlInputs(nextSunoState.inputs);
    setDetailSunoUrlMainIndex(nextSunoState.mainIndex);
    setDetailSunoUrlError('');
    setDrafts(prev => {
      const next = { ...prev };
      delete next[selectedSong.id];
      return next;
    });
  };

  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      // Clear any pending actions on back navigation
      setPendingSelectionAction(null);

      if ((window as any).__soridrawSunoMobileGuideOpen) {
        window.dispatchEvent(new CustomEvent('soridraw:close-suno-mobile-guide'));
        return;
      }

      if (noteVersionDialog) {
        closeNoteVersionDialog();
        window.history.pushState({ favoritesOverlay: 'song-detail' }, '');
        return;
      }

      if (noteLyricRegenDialog) {
        closeNoteLyricRegenerate();
        window.history.pushState({ favoritesOverlay: 'song-detail' }, '');
        return;
      }

      if (musicNoteDeleteDialog) {
        if (!musicNoteDeleteBusyRef.current) setMusicNoteDeleteDialog(null);
        if (selectedSong || isSelectionMode) {
          window.history.pushState({ favoritesOverlay: selectedSong ? 'song-detail' : 'selection-mode' }, '');
        }
        return;
      }

      if (confirmToggleLock) {
        setConfirmToggleLock(false);
        // Push state back to stay on current view
        window.history.pushState({ favoritesOverlay: 'song-detail' }, '');
        return;
      }

      // If we have bulk confirmations, cancel them first
      if (confirmDeleteAll > 0 || confirmUnlockAll > 0 || confirmLockAll > 0) {
        setConfirmDeleteAll(0);
        setConfirmUnlockAll(0);
        setConfirmLockAll(0);
        // Push state back to stay on current view
        window.history.pushState({ favoritesOverlay: 'selection-mode' }, '');
        return;
      }

      if (selectedSong) {
        closeSelectedSong('history');
        return;
      }

      if (isSelectionMode) {
        exitSelectionMode('history');
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (musicNoteFolderPicker) return;
        if (noteLyricRegenDialog) {
          e.preventDefault();
          e.stopImmediatePropagation();
          closeNoteLyricRegenerate();
        } else if (musicNoteShareInfo) {
          e.preventDefault();
          e.stopImmediatePropagation();
          closeMusicNoteShareModal();
        } else if (musicNoteDeleteDialog) {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (!musicNoteDeleteBusyRef.current) setMusicNoteDeleteDialog(null);
        } else if (selectedSong) {
          closeSelectedSong();
        } else if (isSelectionMode) {
          exitSelectionMode();
        }
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('keydown', handleKeyDown);
      if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    };
  }, [selectedSong, isSelectionMode, musicNoteFolderPicker, musicNoteShareInfo, musicNoteDeleteDialog, noteLyricRegenDialog, noteVersionDialog, confirmToggleLock, confirmDeleteAll, confirmUnlockAll, confirmLockAll]);

  const handleSelectedLock = async () => {
    if (pendingSelectionAction === 'lock' || pendingSelectionAction === 'unlock') {
      setPendingSelectionAction(null);
      return;
    }
    
    const selectedSongs = activeFavoriteSource.filter(song => selectedSongIds.includes(song.id));
    if (selectedSongs.length === 0) return;

    const allLocked = selectedSongs.every(song => isMusicNoteCardLocked(song));
    setPendingSelectionAction(allLocked ? 'unlock' : 'lock');
  };

  const executeSelectedLock = async (shouldLock: boolean) => {
    const selectedSongs = activeFavoriteSource.filter(song => selectedSongIds.includes(song.id));
    if (selectedSongs.length === 0) return;

    selectedSongs.forEach((song) => updateMusicNoteCardStateForSong(song, { locked: shouldLock }));
    setLastSelectionAction(shouldLock ? 'lock' : 'unlock');
    
    if (selectedSong && selectedSongIds.includes(selectedSong.id)) {
      setSelectedSong({ ...selectedSong, isLocked: shouldLock });
    }
    setPendingSelectionAction(null);
    exitSelectionMode();
  };

  const handleSelectedDelete = async () => {
    if (pendingSelectionAction === 'delete') {
      setPendingSelectionAction(null);
      return;
    }

    const selectedSongs = activeFavoriteSource.filter(song => selectedSongIds.includes(song.id));
    const deletableSongs = selectedSongs.filter(song => !isMusicNoteCardLocked(song));

    if (deletableSongs.length === 0) {
      setIsShaking(true);
      onHover({ 
        id: 'selection-delete-error', 
        label: '삭제 불가', 
        description: selectedSongIds.length === 0 
          ? '삭제할 곡을 선택해주세요.' 
          : '선택된 곡이 모두 잠겨있어 삭제할 수 없습니다.' 
      });
      setTimeout(() => {
        setIsShaking(false);
        onHover(null);
      }, 1500);
      return;
    }

    setPendingSelectionAction('delete');
  };

  const executeSelectedDelete = async () => {
    const selectedSongs = activeFavoriteSource.filter(song => selectedSongIds.includes(song.id));
    const deletableSongs = selectedSongs.filter(song => !isMusicNoteCardLocked(song));
    
    openMusicNoteDeleteDialog(deletableSongs, 'selection');
  };

  const handleSelectionConfirm = () => {
    if (pendingSelectionAction === 'delete') {
      executeSelectedDelete();
    } else if (pendingSelectionAction === 'lock') {
      executeSelectedLock(true);
    } else if (pendingSelectionAction === 'unlock') {
      executeSelectedLock(false);
    } else {
      exitSelectionMode();
    }
  };

  const applyMusicNoteListFilter = (
    mode: 'all' | 'latest' | 'oldest' | 'liked' | 'locked' | 'public' | 'url' | 'trash',
  ) => {
    setMusicNoteListFilter(mode);
    if (mode === 'trash') setMusicNoteViewMode('noteSpace');
    if (isSelectionMode) exitSelectionMode('history');
    resetVisibleCount();
    setShowSortPopup(false);
  };

  const toggleSortPopup = () => {
    if (showSortPopup) {
      setShowSortPopup(false);
      return;
    }
    if (!sortPopupBackArmedRef.current) {
      window.history.pushState(
        { ...window.history.state, soridrawFilterPopup: 'music-note' },
        '', window.location.href,
      );
      sortPopupBackArmedRef.current = true;
    }
    setShowSortPopup(true);
  };

  // A filter popup uses one same-URL history entry so Android Back dismisses
  // the popup before the search field or Music Note page history.
  useEffect(() => {
    if (showSortPopup || !sortPopupBackArmedRef.current) return;
    if (window.history.state?.soridrawFilterPopup === 'music-note') {
      sortPopupBackReleaseRef.current = true;
      window.history.back();
    }
    sortPopupBackArmedRef.current = false;
  }, [showSortPopup]);
  useEffect(() => {
    const onFilterBack = (event: PopStateEvent) => {
      if (sortPopupBackReleaseRef.current) {
        sortPopupBackReleaseRef.current = false;
        event.stopImmediatePropagation();
        return;
      }
      if (!sortPopupBackArmedRef.current
        || window.history.state?.soridrawFilterPopup === 'music-note') return;
      sortPopupBackArmedRef.current = false;
      setShowSortPopup(false);
      event.stopImmediatePropagation();
    };
    const onFilterEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !sortPopupBackArmedRef.current) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setShowSortPopup(false);
    };
    window.addEventListener('popstate', onFilterBack, true);
    window.addEventListener('keydown', onFilterEscape, true);
    return () => {
      window.removeEventListener('popstate', onFilterBack, true);
      window.removeEventListener('keydown', onFilterEscape, true);
    };
  }, []);

  // No idle expiry; dismiss only on outside click, scroll, resize or split drag.
  useEffect(() => {
    const closeOutside = (event: MouseEvent) => {
      if (sortPopupRef.current && !sortPopupRef.current.contains(event.target as Node)) setShowSortPopup(false);
    };
    const closeOnMove = (event: Event) => {
      if (event.type === 'scroll' && event.target instanceof Node && sortPopupRef.current?.contains(event.target)) return;
      setShowSortPopup(false);
    };
    document.addEventListener('mousedown', closeOutside);
    window.addEventListener('scroll', closeOnMove, true);
    window.addEventListener('resize', closeOnMove);
    return () => {
      document.removeEventListener('mousedown', closeOutside);
      window.removeEventListener('scroll', closeOnMove, true);
      window.removeEventListener('resize', closeOnMove);
    };
  }, []);

  // SORIDRAW_596: detail copy/edit uses the same visible text.
  // This is UI-only normalization; generation, prompt building, and lyrics creation are not touched.
  const normalizeFavoriteClipboardText = (value: string) => String(value || '')
    .replace(/\r\n/g, '\n')
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const normalizeFavoritePromptForDisplay = (value: string) => normalizeFavoriteClipboardText(value)
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');

  const normalizeFavoriteLyricsForDisplay = (value: string) => normalizeFavoriteClipboardText(value)
    .replace(/\s*(\[(?:Intro|Verse(?:\s+[A-Z0-9]+)?|Pre[-\s]?Chorus(?:\s+[A-Z0-9]+)?|Chorus(?:\s+[A-Z0-9]+)?|Hook(?:\s+[A-Z0-9]+)?|Refrain(?:\s+[A-Z0-9]+)?|Rap\s+Section(?:\s+[A-Z0-9]+)?|Build[-\s]?Up(?:\s+[A-Z0-9]+)?|Drop(?:\s+[A-Z0-9]+)?|Break(?:\s+[A-Z0-9]+)?|Bridge(?:\s+[A-Z0-9]+)?|Outro(?:\s+[A-Z0-9]+)?|Interlude(?:\s+[A-Z0-9]+)?|Instrumental(?:\s+[A-Z0-9]+)?|Instrumental\s+Opening|Stop)[^\]\n]*\])/gi, '\n\n$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const getFavoriteCopyTextForType = (text: string, type: string) => {
    if (type === 'prompt' || type.endsWith('-prompt')) return normalizeFavoritePromptForDisplay(text);
    if (type.startsWith('lyrics')) return normalizeFavoriteLyricsForDisplay(text);
    return normalizeFavoriteClipboardText(text);
  };

  const copyToClipboard = (text: string, type: string) => {
    navigator.clipboard.writeText(getFavoriteCopyTextForType(text, type));
    setCopiedType(type);
    setTimeout(() => setCopiedType(null), 2000);
  };

  const copyAll = (song: any) => {
    const keywords = [
      `[Genres] ${getSongGenreValues(song).join(', ')}`,
      `[Moods] ${getSongMoodValues(song).join(', ')}`,
      getSongSituationSummary(song) ? `[Situation] ${getSongSituationSummary(song)}` : '',
      `[Themes] ${getSongThemeValues(song).join(', ')}`,
      `[Styles] ${getSongStyleValues(song).join(', ')}`,
      `[Instruments / Sound] ${getSongInstrumentSoundValues(song).join(', ')}`,
      song.appliedKeywords.vocalType ? `[Vocal] ${song.appliedKeywords.vocalType}${song.appliedKeywords.vocal?.isToneSelected && song.appliedKeywords.vocalTone ? ` (${song.appliedKeywords.vocalTone})` : ''}` : '',
      song.appliedKeywords.tempo ? `[Tempo] ${song.appliedKeywords.tempo}` : ''
    ].filter((line) => !line.endsWith('] ')).join('\n');

    const songTitleCopy = getCombinedFavoriteCopyText(song);

    const text = `
${keywords}

${songTitleCopy}

[Lyrics - English]
${noteCueLyrics(song,'english',song.lyrics.english || '')}

[Lyrics - Korean]
${noteCueLyrics(song,'korean',song.lyrics.korean || '')}

[Music Prompt]
${normalizeFavoritePromptForDisplay(song.prompt || '')}
    `.trim();
    copyToClipboard(text, `all-${song.id}`);
  };

  if (!user && !isMusicNoteShareRoute) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-center p-6 font-sans">
        <div className="p-6 rounded-full bg-[var(--bg-secondary)]/50 mb-6">
          <HeartIcon className="w-12 h-12 text-[var(--text-secondary)]" />
        </div>
        <h2 className="text-2xl font-bold text-[var(--text-primary)] mb-2">로그인이 필요합니다</h2>
        <p className="text-[var(--text-secondary)] mb-8">보관함을 이용하려면 로그인을 해주세요.</p>
      </div>
    );
  }

  const getRelativeTime = (timestamp: any) => {
    const ms = getTimestampMs(timestamp);
    if (!ms) return '방금 전';

    const now = Date.now();
    const diffInSeconds = Math.floor((now - ms) / 1000);

    if (diffInSeconds < 60) return '방금 전';
    
    const diffInMinutes = Math.floor(diffInSeconds / 60);
    if (diffInMinutes < 60) return `${diffInMinutes}분 전`;
    
    const diffInHours = Math.floor(diffInMinutes / 60);
    if (diffInHours < 24) return `${diffInHours}시간 전`;
    
    const diffInDays = Math.floor(diffInHours / 24);
    if (diffInDays < 7) return `${diffInDays}일 전`;
    
    const diffInWeeks = Math.floor(diffInDays / 7);
    if (diffInWeeks < 4) return `${diffInWeeks}주 전`;
    
    const diffInMonths = Math.floor(diffInDays / 30);
    if (diffInMonths < 12) return `${diffInMonths}달 전`;
    
    const diffInYears = Math.floor(diffInDays / 365);
    return `${diffInYears}년 전`;
  };

  const selectedSongs = activeFavoriteSource.filter(song => selectedSongIds.includes(song.id));
  const isFavoriteTrashMode = musicNoteViewMode === 'noteSpace' && favoriteTrashView;
  const selectedLockedCount = selectedSongs.filter(song => isMusicNoteCardLocked(song)).length;
  const hasDeletableSongs = selectedSongs.some(s => !isMusicNoteCardLocked(s));
  const areSelectedSongsAllLocked = selectedSongs.length > 0 && selectedSongs.every(song => isMusicNoteCardLocked(song));

  const handleSelectionMoveToFolder = () => {
    if (selectedSongIds.length === 0) return;
    setFavoriteSelectionMoreOpen(false);
    openMusicNoteFolderPicker(selectedSongIds, musicNoteViewMode === 'sharedNote' ? 'sharedNote' : 'myNote');
  };

  const handleSelectionQuickLock = async () => {
    if (selectedSongs.length === 0) return;
    const shouldLock = !areSelectedSongsAllLocked;
    selectedSongs.forEach((song) => updateMusicNoteCardStateForSong(song, { locked: shouldLock }));
    setFavoriteSelectionMoreOpen(false);
    showFavoriteToast(shouldLock ? `${selectedSongs.length}곡을 잠금 처리했습니다.` : `${selectedSongs.length}곡 잠금을 해제했습니다.`);
    exitSelectionMode();
  };

  const handleSelectionQuickDelete = () => {
    if (selectedSongIds.length === 0) return;
    const deletable = activeFavoriteSource.filter(item => selectedSongIds.includes(item.id) && !isMusicNoteCardLocked(item));
    if (deletable.length === 0) {
      showFavoriteToast('잠긴 곡은 삭제할 수 없습니다.');
      return;
    }
    openMusicNoteDeleteDialog(deletable, 'selection');
  };

  const applyKeywordsToNext = (song: any) => {
    onHover(null);
    onLongPressEnd();
    try {
      window.dispatchEvent(new CustomEvent('soridraw:clear-interaction-hints'));
      const activeElement = document.activeElement as HTMLElement | null;
      activeElement?.blur?.();
    } catch {
      // ignore transient UI cleanup failures
    }

    // Click-only exact original was already merged with version-compatible
    // durable edits. Re-resolving it would refill explicit canonical null/[]
    // from old requestPayload, silently undoing a user's cleared settings.
    const exactRecipeVerified462 = song?.__musicNoteNextSongOriginalVerified462 === true
      && song?.appliedKeywords && typeof song.appliedKeywords === 'object'
      && !Array.isArray(song.appliedKeywords);
    const resolvedRecipe = exactRecipeVerified462
      ? song.appliedKeywords
      : resolveMusicNoteNextSongRecipe(song);
    const normalizedSong = { ...song, appliedKeywords: resolvedRecipe };
    const authoredLyrics = resolveStoredAuthoredLyricDraft(resolvedRecipe);
    const pendingKeywords = {
      ...resolvedRecipe,
      // The display helper may infer a genre from the generated [Genre]
      // prompt. On an exact original, an explicit empty/null genre is a
      // deliberate setting and must not become an inferred new command.
      genre: exactRecipeVerified462 && (resolvedRecipe.genre === null
        || (Array.isArray(resolvedRecipe.genre) && resolvedRecipe.genre.length === 0))
        ? [] : getSongGenreValues(normalizedSong),
      subGenre: getSongSubGenreValues(normalizedSong),
      mood: getSongMoodValues(normalizedSong),
      theme: getSongThemeValues(normalizedSong),
      situation: resolvedRecipe.situation,
      situationSummary: getSongSituationSummary(normalizedSong),
      style: getSongStyleValues(normalizedSong),
      instrumentSound: getSongInstrumentSoundValues(normalizedSong),
      tempo: resolvedRecipe.tempo ?? null,
      lyricsLength: resolvedRecipe.lyricsLength ?? 'normal',
      maleCount: resolvedRecipe.maleCount ?? 0,
      femaleCount: resolvedRecipe.femaleCount ?? 0,
      rapEnabled: resolvedRecipe.rapEnabled ?? false,
      isKoreanEnglishMix: resolvedRecipe.isKoreanEnglishMix ?? false,
      vocal: resolvedRecipe.vocal ?? null,
      kpopMode: resolvedRecipe.kpopMode ?? 0,
      citypopMode: resolvedRecipe.citypopMode ?? 0,
      songStructure: resolvedRecipe.songStructure ?? '2',
      customStructure: resolvedRecipe.customStructure ?? [],
      userInput: String(resolvedRecipe.userInput ?? ''),
      // Only the original Direct Lyrics draft may be reapplied. Never copy
      // finished lyrics, regenerated lyrics or the displayed result text.
      lyricDraft: authoredLyrics.lyricDraft,
      isLyricMode: authoredLyrics.isLyricMode,
      lyricMode: authoredLyrics.lyricMode,
    };
    const serialized = JSON.stringify(pendingKeywords);
    // app468: a full browser store must not block the click-to-Studio handoff.
    // Keep the exact selected recipe in same-tab memory as well as best-effort
    // legacy session/local storage; do not clear unrelated user data.
    stageNextSongKeywords(serialized);
    stageNextSongOriginalProbeSelection({
      uid: (!isMusicNoteShareRoute && !song?.sharedReadOnly && (!song?.uid || song.uid === user?.uid)) ? String(user?.uid || '') : '',
      origin: 'musicNote',
      favoriteId: String(song?.firestoreId || song?.id || ''),
      stableSongId: String(song?.soridrawSongId || song?.recentSongSyncKey || song?.id || ''),
      trackId: String(song?.sourceTrackId || song?.trackId || ''),
      taskId: String(song?.taskId || ''),
    });
    setSelectedSong(null);
    setActiveFavoriteMenuId(null);

    requestAnimationFrame(() => {
      window.dispatchEvent(new CustomEvent('soridraw:clear-interaction-hints'));
      navigate(resolveNextSongApplyRoute(Date.now()));
    });
  };


  const FAVORITE_MUSIC_API_LANGUAGE_ORDER: LanguageCode[] = ['ko', 'en', 'ja', 'zh', 'es', 'fr', 'de', 'ru', 'th'];

  const normalizeFavoriteMusicApiLanguage = (value: any): LanguageCode | null => {
    const lang = String(value || '').toLowerCase();
    if (lang === 'kr' || lang === 'kor' || lang === 'korean') return 'ko';
    if (lang === 'jp' || lang === 'jpn' || lang === 'japanese') return 'ja';
    if (lang === 'cn' || lang === 'chinese' || lang === 'zh-cn' || lang === 'zh-tw') return 'zh';
    if (lang === 'english') return 'en';
    if (lang === 'spanish') return 'es';
    if (lang === 'french') return 'fr';
    if (lang === 'german') return 'de';
    if (lang === 'russian') return 'ru';
    if (lang === 'thai') return 'th';
    return FAVORITE_MUSIC_API_LANGUAGE_ORDER.includes(lang as LanguageCode) ? (lang as LanguageCode) : null;
  };

  const getFavoriteForeignLyricLanguage = (song: any): LanguageCode => {
    const applied = song?.appliedKeywords || {};
    const candidates = [
      ...(((applied.lyricLanguages || []) as any[]).filter(Boolean)),
      ...(((applied.titleLanguages || []) as any[]).filter(Boolean)),
      applied.secondaryLanguage,
      applied.foreignLanguage,
      applied.lyricLanguage,
    ];

    const found = candidates
      .map(normalizeFavoriteMusicApiLanguage)
      .find((lang): lang is LanguageCode => Boolean(lang && lang !== 'ko'));

    return found || 'en';
  };

  const getFavoriteMusicApiAvailableLyricLanguages = (song: any): LanguageCode[] => {
    if (!song) return [];
    const langs: LanguageCode[] = [];
    if (editedKoreanLyrics.trim()) langs.push('ko');
    if (editedEnglishLyrics.trim()) langs.push(getFavoriteForeignLyricLanguage(song));
    return Array.from(new Set(langs));
  };

  const getFavoriteMusicApiLyricsByLanguage = (song: any, lang: LanguageCode): string => {
    if (lang === 'ko') return editedKoreanLyrics.trim();
    const foreignLang = getFavoriteForeignLyricLanguage(song);
    if (lang === foreignLang) return editedEnglishLyrics.trim();
    return '';
  };

  const getFavoriteMusicApiTitle = (song: any): string => {
    const titleSource = {
      ...song,
      title: composeFavoriteEditedTitle(editedKoreanTitle || song?.koreanTitle || '', editedEnglishTitle || song?.englishTitle || '') || editedTitle || song?.title || '',
      displayGenre: editedTitleGenre || song?.displayGenre || song?.titleGenre || '',
      koreanTitle: editedKoreanTitle || song?.koreanTitle || '',
      englishTitle: editedEnglishTitle || song?.englishTitle || '',
    };
    return getCombinedFavoriteCopyText(titleSource);
  };

  const handleFavoriteMusicApiGenerate = async (
    _titleLanguage: LanguageCode = 'ko',
    includeLyrics: boolean = true,
    lyricLanguages: LanguageCode[] = ['ko'],
    options?: { sunoModelVersion?: SunoModelVersion }
  ) => {
    if (!selectedSong || isFavoriteMusicApiGenerating) return;

    try {
      setIsFavoriteMusicApiGenerating(true);
      setFavoriteMusicApiMessage(null);

      if (!user) {
        setFavoriteMusicApiMessage('로그인이 필요합니다.');
        return;
      }

      const token = await user.getIdToken();
      const sunoModelVersion: SunoModelVersion = options?.sunoModelVersion || 'V5_5';
      const selectedLanguage = includeLyrics
        ? (lyricLanguages || [])[0] || getFavoriteMusicApiAvailableLyricLanguages(selectedSong)[0]
        : null;
      const resolvedLyrics = includeLyrics && selectedLanguage
        ? getFavoriteMusicApiLyricsByLanguage(selectedSong, selectedLanguage)
        : '';

      if (includeLyrics && !resolvedLyrics.trim()) {
        setFavoriteMusicApiMessage('선택한 언어의 가사가 없습니다. 다른 언어를 선택하거나 가사 미포함으로 생성해주세요.');
        return;
      }

      const appliedKeywords = {
        ...(selectedSong.appliedKeywords || {}),
        source: 'music-note-edit',
      };

      const res = await fetch(
        'https://us-central1-soridraw-app-866a5.cloudfunctions.net/createSunoTrack',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            title: getFavoriteMusicApiTitle(selectedSong),
            prompt: editedPrompt || '',
            style: editedPrompt || '',
            lyrics: resolvedLyrics,
            appliedKeywords,
            titleLanguage: selectedLanguage || null,
            includeLyrics,
            lyricLanguages: includeLyrics && selectedLanguage ? [selectedLanguage] : [],
            lyricLanguage: selectedLanguage || null,
            model: sunoModelVersion,
            sunoVersion: sunoModelVersion,
            sunoModelVersion,
            generationIndex: 1,
            generationCount: 1,
            sourceGenerationBatchId: (selectedSong.appliedKeywords as any)?.generationBatchId || null,
          }),
        }
      );

      const data = await res.json();
      if (!res.ok || !data.ok) {
        setFavoriteMusicApiMessage(`Music API 생성 요청에 실패했습니다. ${data.error || ''}`.trim());
        return;
      }

      setFavoriteMusicApiMessage('Music API 생성 요청이 완료되었습니다. 라이브러리에서 자동으로 상태가 갱신됩니다.');
    } catch (error) {
      console.error('Music Note Music API generate failed:', error);
      setFavoriteMusicApiMessage('Music API 생성 요청 중 오류가 발생했습니다.');
    } finally {
      setIsFavoriteMusicApiGenerating(false);
    }
  };

  const getVisibleFavoriteIds = () => filteredFavorites.slice(0, visibleCount).map(song => song.id);

  const enterFavoriteSelectionMode = (song: any) => {
    setIsSelectionMode(true);
    setPendingSelectionAction(null);
    setSelectedSongIds(prev => prev.includes(song.id) ? prev : [...prev, song.id]);
    setActiveFavoriteMenuId(null);
  };

  const selectAllVisibleFavorites = () => {
    const visibleIds = getVisibleFavoriteIds();
    setSelectedSongIds(visibleIds);
    setIsSelectionMode(true);
    setPendingSelectionAction(null);
  };

  const handleFavoriteColorSelect = (song: any, color: string) => {
    const targetIds = isSelectionMode && selectedSongIds.length > 0
      ? selectedSongIds
      : [song.id];

    const next = { ...favoriteColorMapRef.current };
    const changes: Array<{scope:'musicNote';key:string;color:'gray'|'red'|'orange'|'yellow'|'green'|'blue'|'purple'}> = [];
    targetIds.forEach(id => {
      if (!id) return;
      pendingFavoriteColorIdsRef.current.add(id);
      next[id] = color;
      favoriteRemoteColorRef.current.delete(id);
      if (user?.uid) stageColorPending(user.uid, 'musicNote', id, color);
      changes.push({scope:'musicNote',key:id,color:color as (typeof changes)[number]['color']});
    });
    favoriteColorMapRef.current = next;
    setFavoriteColorMap(next);
    writeLocalColorMap('soridraw.favoriteColorTags', next);
    favoriteColorDirtyRef.current = pendingFavoriteColorIdsRef.current.size > 0;
    favoriteColorAutoRetryRef.current = 0;
    if (user?.uid && changes.length) {
      void publishColorSelectionPreview(user.uid, changes).catch(error =>
        console.warn('[color] Music Note live preview deferred until canonical sync', error));
      scheduleFavoriteColorAutoSave();
    }

    setActiveFavoriteColorMenuId(null);
    if (isSelectionMode) exitSelectionMode();
  };


  const getFavoriteFullShareText = (song: any): string => {
    const sections = resolveKeywordsForDisplay(song)
      .map(section => `${section.title}: ${section.items.map(item => item.label).join(', ')}`)
      .filter(Boolean)
      .join('\n');

    return [
      `제목: ${getCombinedFavoriteTitle(song)}`,
      sections ? `\n[키워드]\n${sections}` : '',
      song?.lyrics?.korean ? `\n[한글 가사]\n${song.lyrics.korean}` : '',
      song?.lyrics?.english ? `\n[외국어 가사]\n${song.lyrics.english}` : '',
      song?.prompt ? `\n[프롬프트]\n${song.prompt}` : ''
    ].filter(Boolean).join('\n');
  };

  const getMusicNoteSharePageUrl = (shareId: string) => {
    const appOrigin = window.location.hostname.includes("run.app") || window.location.hostname.includes("aistudio.google.com")
      ? "https://soridraw-music.vercel.app"
      : window.location.origin;
    return `${appOrigin}/history?note=${encodeURIComponent(shareId)}`;
  };

  const openCurrentMusicNoteShareInChrome = () => {
    const currentUrl = window.location.href.replace(/^https?:\/\//, '');
    window.location.href = `intent://${currentUrl}#Intent;scheme=https;package=com.android.chrome;end`;
  };

  const handleMusicNoteShareCurrentPage = async () => {
    const shareUrl = window.location.href;
    const shareText = `SORIDRAW Music Note 공유\n${shareUrl}`;
    try {
      if (navigator.share) {
        try {
          await navigator.share({
            title: 'SORIDRAW Music Note 공유',
            text: 'SORIDRAW에서 공유된 뮤직노트입니다.',
            url: shareUrl,
          });
          return;
        } catch (error: any) {
          if (error?.name === 'AbortError') return;
        }
      }

      const copied = await copyTextWithFallback(shareText);
      showFavoriteToast(copied ? '공유 링크가 복사되었습니다.' : '공유에 실패했습니다.');
    } catch {
      showFavoriteToast('공유에 실패했습니다.');
    }
  };

  const makeMusicNoteShareId = (songs: any[]) => {
    const uid = String(user?.uid || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
    if (songs.length === 1) {
      const base = String(songs[0]?.id || Date.now()).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 96);
      return `musicnote_${uid}_${base}`;
    }

    const sourceKey = songs
      .map(song => String(song?.id || song?.originalFavoriteId || song?.title || 'item'))
      .sort()
      .join('|');
    let hash = 0;
    for (let i = 0; i < sourceKey.length; i += 1) {
      hash = ((hash << 5) - hash + sourceKey.charCodeAt(i)) | 0;
    }
    const safeHash = Math.abs(hash).toString(36);
    return `musicnote_bulk_${uid}_${songs.length}_${safeHash}`;
  };

  const getMusicNoteShareSongPayload = (song: any) => {
    const titles = getNormalizedTitles(song);
    const creatorDisplayName = getCreatorNameForMusicNoteShare(song);
    const creatorUid = getCreatorUidForMusicNoteShare(song);
    const sourceCreatedAtMs = getTimestampMs(song?.originalCreatedAtMs || song?.createdAtMs || song?.originalCreatedAt || song?.createdAt || song?.timestamp) || null;
    const sourceCreatedAtValue = song?.originalCreatedAt || song?.createdAt || (sourceCreatedAtMs ? new Date(sourceCreatedAtMs) : null);
    const links = getFavoriteSunoLinks(song).map((link: any, index: number) => ({
      url: link?.url || '',
      title: link?.title || '',
      coverUrl: link?.coverUrl || '',
      imageUrl: link?.coverUrl || '',
      durationSeconds: typeof link?.durationSeconds === 'number' ? link.durationSeconds : null,
      durationText: link?.durationText || '',
      rank: index === 0 ? 1 : 2,
      updatedAt: link?.updatedAt || null,
      fetchedAt: link?.fetchedAt || null,
    })).filter((link: any) => link.url || link.title || link.coverUrl || link.imageUrl);

    const mainSunoLink = links[0] || null;

    return {
      id: `shared-${String(song?.id || Date.now()).replace(/[^a-zA-Z0-9_-]/g, '_')}`,
      originalFavoriteId: song?.id || null,
      uid: null,
      ownerUid: creatorUid,
      creatorUid,
      originalOwnerUid: song?.originalOwnerUid || song?.ownerUid || creatorUid,
      originalCreatorUid: song?.originalCreatorUid || song?.creatorUid || creatorUid,
      ownerNickname: song?.originalOwnerNickname || song?.ownerNickname || creatorDisplayName,
      creatorNickname: song?.originalCreatorNickname || song?.creatorNickname || creatorDisplayName,
      creatorDisplayId: song?.originalCreatorDisplayId || song?.creatorDisplayId || creatorDisplayName,
      creatorName: song?.originalCreatorName || song?.creatorName || creatorDisplayName,
      originalOwnerNickname: song?.originalOwnerNickname || song?.ownerNickname || creatorDisplayName,
      originalCreatorNickname: song?.originalCreatorNickname || song?.creatorNickname || creatorDisplayName,
      originalCreatorDisplayId: song?.originalCreatorDisplayId || song?.creatorDisplayId || creatorDisplayName,
      originalCreatorName: song?.originalCreatorName || song?.creatorName || creatorDisplayName,
      ownerEmail: song?.ownerEmail || user?.email || null,
      creatorEmail: song?.creatorEmail || user?.email || null,
      createdAtMs: sourceCreatedAtMs,
      originalCreatedAtMs: sourceCreatedAtMs,
      createdAt: sourceCreatedAtValue,
      originalCreatedAt: sourceCreatedAtValue,
      timestamp: song?.timestamp || null,
      title: getCombinedFavoriteTitle(song),
      koreanTitle: titles.korean || '',
      englishTitle: titles.english || '',
      lyrics: {
        korean: song?.lyrics?.korean || '',
        english: song?.lyrics?.english || '',
      },
      prompt: song?.prompt || '',
      appliedKeywords: { genre: [], mood: [], theme: [], style: [], instrumentSound: [], ...(song?.appliedKeywords || {}) },
      requestPayload: song?.requestPayload || null,
      style: song?.style || '',
      sunoShareUrl: song?.sunoShareUrl || mainSunoLink?.url || '',
      sunoLinks: links,
      sunoShareLinks: links,
      mainSunoIndex: 0,
      sunoData: Array.isArray(song?.sunoData) ? song.sunoData : null,
      imageUrl: song?.imageUrl || song?.coverUrl || mainSunoLink?.coverUrl || '',
      audioUrl: song?.audioUrl || '',
      createdAtText: getRelativeTime(song?.createdAtMs || song?.createdAt),
      musicNoteDuplicateKey: getMusicNoteDuplicateKey(song),
      isSharedMusicNote: true,
      isLocked: false,
      sharedReadOnly: true,
    };
  };

  const cleanUndefinedValues = (value: any): any => {
    if (Array.isArray(value)) return value.map(cleanUndefinedValues);
    if (value && typeof value === 'object') {
      return Object.fromEntries(
        Object.entries(value)
          .filter(([, v]) => v !== undefined)
          .map(([k, v]) => [k, cleanUndefinedValues(v)])
      );
    }
    return value;
  };

  const buildMusicNoteSharePayload = (songs: any[], isPublic: boolean) => {
    const shareId = makeMusicNoteShareId(songs);
    const shareSongs = songs.map(getMusicNoteShareSongPayload);
    const title = songs.length === 1 ? getCombinedFavoriteTitle(songs[0]) : `선택한 ${songs.length}곡`;
    const displayName = getCurrentFavoriteCreatorName();

    return {
      shareId,
      data: cleanUndefinedValues({
        shareId,
        shareKind: 'music-note',
        shareType: isPublic ? 'public' : 'private',
        trackId: shareId,
        title,
        songCount: shareSongs.length,
        song: shareSongs.length === 1 ? shareSongs[0] : null,
        songs: shareSongs,
        ownerUid: user?.uid || '',
        creatorUid: user?.uid || '',
        originalOwnerUid: user?.uid || '',
        originalCreatorUid: user?.uid || '',
        ownerNickname: displayName,
        creatorNickname: displayName,
        creatorDisplayId: displayName,
        creatorName: displayName,
        originalOwnerNickname: displayName,
        originalCreatorNickname: displayName,
        originalCreatorDisplayId: displayName,
        originalCreatorName: displayName,
        ownerEmail: user?.email || null,
        creatorEmail: user?.email || null,
        isPublic,
      })
    };
  };

  const syncMusicNoteShareStateToFavorites = (songs: any[], shareId: string, isPublic: boolean) => {
    songs.forEach((song) => {
      if (!song?.id || String(song.id).startsWith('shared-')) return;
      try {
        updateFavorite(song.id, {
          isPublic,
          shareId,
          shareType: isPublic ? 'public' : 'private',
          musicNoteShareId: shareId,
          musicNoteShareUpdatedAt: Date.now(),
        } as any);
      } catch (error) {
        console.warn('music note favorite share state sync skipped:', error);
      }
    });
  };

  const createMusicNoteShareDocument = async (songs: any[], options?: { isPublic?: boolean }) => {
    if (!user?.uid) {
      showFavoriteToast('로그인이 필요합니다.');
      throw new Error('login-required');
    }
    if (songs.length === 0) throw new Error('empty-share');

    const isPublic = options?.isPublic !== false;
    const { shareId, data } = buildMusicNoteSharePayload(songs, isPublic);
    const shareRef = doc(db, 'suno_shares', shareId);

    if (isPublic) {
      await setDoc(shareRef, {
        ...data,
        updatedAt: serverTimestamp(),
        publicSharedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      }, { merge: true });
    } else {
      try {
        await updateDoc(shareRef, {
          ...data,
          updatedAt: serverTimestamp(),
          privateUpdatedAt: serverTimestamp(),
        });
      } catch (error: any) {
        const code = String(error?.code || '');
        if (code !== 'not-found' && code !== 'permission-denied') {
          throw error;
        }
      }
    }

    syncMusicNoteShareStateToFavorites(songs, shareId, isPublic);
    setMusicNoteShareInfo(prev => prev && prev.shareId === shareId ? { ...prev, isPublic } : prev);

    return getMusicNoteSharePageUrl(shareId);
  };

  const openMusicNoteShareModal = (songs: any[], mode: 'default' | 'pc-panel' = 'default') => {
    const targets = songs.filter(Boolean);
    if (targets.length === 0) return;

    const shareId = makeMusicNoteShareId(targets);
    const initialPublic = targets.length === 1 ? Boolean(targets[0]?.isPublic || targets[0]?.shareType === 'public') : targets.every(song => song?.isPublic === true);
    setMusicNoteShareInfo({ songs: targets, mode, shareId, isPublic: initialPublic });
    setActiveFavoriteMenuId(null);

    getDoc(doc(db, 'suno_shares', shareId))
      .then((shareSnap) => {
        if (!shareSnap.exists()) {
          setMusicNoteShareInfo(prev => prev && prev.shareId === shareId ? { ...prev, isPublic: false } : prev);
          return;
        }
        const nextPublic = shareSnap.data()?.isPublic === true;
        setMusicNoteShareInfo(prev => prev && prev.shareId === shareId ? { ...prev, isPublic: nextPublic } : prev);
      })
      .catch((error: any) => {
        const code = String(error?.code || '');
        if (code !== 'permission-denied') {
          console.warn('music note share status load failed:', error);
        }
        setMusicNoteShareInfo(prev => prev && prev.shareId === shareId ? { ...prev, isPublic: false } : prev);
      });
  };

  const shareFavoriteSong = async (song: any) => {
    if (isMusicNoteSharedView) {
      await handleMusicNoteShareCurrentPage();
      return;
    }
    openMusicNoteShareModal([song], 'default');
  };

  const shareSelectedFavoriteSongs = async () => {
    const targets = activeFavoriteSource.filter(song => selectedSongIds.includes(song.id));
    if (targets.length === 0) return;
    if (isMusicNoteSharedView) {
      await handleMusicNoteShareCurrentPage();
      return;
    }
    openMusicNoteShareModal(targets, 'default');
  };

  const closeMusicNoteShareModal = () => {
    if (musicNoteShareBusyRef.current) return;
    if (window.history.state?.favoritesOverlay === 'share-links') {
      window.history.back();
    } else {
      setMusicNoteShareInfo(null);
    }
  };

  useEffect(() => {
    if (!musicNoteShareInfo) return;
    window.history.pushState({ ...window.history.state, favoritesOverlay: 'share-links' }, '', window.location.href);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onBack = (event: PopStateEvent) => {
      event.stopImmediatePropagation();
      if (musicNoteShareBusyRef.current) {
        window.history.pushState({ ...event.state, favoritesOverlay: 'share-links' }, '', window.location.href);
      } else {
        setMusicNoteShareInfo(null);
      }
    };
    window.addEventListener('popstate', onBack, true);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('popstate', onBack, true);
    };
  }, [Boolean(musicNoteShareInfo)]);

  const handleMusicNoteLinkAction = async (method: 'copy' | 'share') => {
    if (!musicNoteShareInfo || musicNoteShareBusyRef.current) return;
    musicNoteShareBusyRef.current = true;
    setMusicNoteShareBusy(true);
    let closeAfterShare = false;
    try {
      // Sharing only writes the independent link document, never the original song.
      const shareUrl = await createMusicNoteShareDocument(musicNoteShareInfo.songs, { isPublic: true });
      if (method === 'share' && typeof navigator.share === 'function') {
        const title = musicNoteShareInfo.songs.length === 1
          ? getCombinedFavoriteTitle(musicNoteShareInfo.songs[0])
          : `SORIDRAW 선택한 ${musicNoteShareInfo.songs.length}곡`;
        try {
          await navigator.share({ title, url: shareUrl });
          closeAfterShare = true;
          return;
        } catch (error: any) {
          // OS/browser share sheet cancellation is not an error or a success toast.
          if (error?.name === 'AbortError') return;
        }
      }
      const copied = await copyTextWithFallback(shareUrl);
      if (!copied) throw new Error('clipboard-failed');
      closeAfterShare = true;
      if (method === 'copy') showFavoriteToast('복사되었습니다');
    } catch (error: any) {
      if (error?.message !== 'login-required') {
        console.error('music note link action failed:', error);
        showFavoriteToast('공유 링크 처리에 실패했습니다.');
      }
    } finally {
      musicNoteShareBusyRef.current = false;
      setMusicNoteShareBusy(false);
      if (closeAfterShare) closeMusicNoteShareModal();
    }
  };

  const handleMusicNotePublicStatus = async () => {
    if (!musicNoteShareInfo || musicNoteShareBusyRef.current) return;
    musicNoteShareBusyRef.current = true;
    setMusicNoteShareBusy(true);
    try {
      await createMusicNoteShareDocument(musicNoteShareInfo.songs, { isPublic: true });
      showFavoriteToast('공개 상태로 전환되었습니다.');
    } catch (error: any) {
      if (error?.message !== 'login-required') {
        console.error('music note public update failed:', error);
        showFavoriteToast('공개 전환 중 오류가 발생했습니다.');
      }
    } finally {
      musicNoteShareBusyRef.current = false;
      setMusicNoteShareBusy(false);
    }
  };

  const handleMusicNotePrivateStatus = async () => {
    if (!musicNoteShareInfo || musicNoteShareBusyRef.current) return;
    musicNoteShareBusyRef.current = true;
    setMusicNoteShareBusy(true);
    try {
      await createMusicNoteShareDocument(musicNoteShareInfo.songs, { isPublic: false });
      showFavoriteToast('비공개 상태로 전환되었습니다.');
    } catch (error: any) {
      if (error?.message !== 'login-required') {
        console.error('music note private update failed:', error);
        showFavoriteToast('비공개 전환 중 오류가 발생했습니다.');
      }
    } finally {
      musicNoteShareBusyRef.current = false;
      setMusicNoteShareBusy(false);
    }
  };


  const saveSharedMusicNoteToSharedNote = async (song: any) => {
    if (!song) return;
    if (!user?.uid) {
      requestMusicNoteLogin();
      return;
    }
    if (!song?.isSharedMusicNote && !isMusicNoteSharedView) {
      showFavoriteToast('공유된 뮤직노트만 저장할 수 있습니다.');
      return;
    }

    const duplicateKey = getMusicNoteDuplicateKey(song);
    const existingSharedNote = favorites.find(item => isSharedMusicNoteItem(item) && getMusicNoteDuplicateKey(item) === duplicateKey);
    if (existingSharedNote) {
      setMusicNoteViewMode('sharedNote');
      setSelectedSharedNoteFolderId(getMusicNoteFolderIdFromSong(existingSharedNote, 'sharedNote') || 'default');
      setActiveFavoriteMenuId(null);
      showFavoriteToast('이미 공유 노트에 저장된 곡입니다.');
      navigate('/history');
      return;
    }

    const titles = getNormalizedTitles(song);
    const sunoLinks = getFavoriteSunoLinks(song);
    const mainSunoLink = getFavoriteMainSunoLink(song);
    const sharedCreator = getMusicNoteCreatorNickname(song);
    const sourceCreatedAtMs = getTimestampMs(song?.originalCreatedAtMs || song?.createdAtMs || song?.originalCreatedAt || song?.createdAt || song?.timestamp) || Date.now();
    const sourceCreatedAtValue = song?.originalCreatedAt || song?.createdAt || new Date(sourceCreatedAtMs);
    const payload = cleanUndefinedValues({
      uid: user.uid,
      ownerUid: song?.originalOwnerUid || song?.ownerUid || song?.creatorUid || null,
      creatorUid: song?.originalCreatorUid || song?.creatorUid || song?.ownerUid || null,
      originalOwnerUid: song?.originalOwnerUid || song?.ownerUid || song?.creatorUid || null,
      originalCreatorUid: song?.originalCreatorUid || song?.creatorUid || song?.ownerUid || null,
      ownerNickname: song?.originalOwnerNickname || song?.ownerNickname || sharedCreator,
      creatorNickname: song?.originalCreatorNickname || song?.creatorNickname || sharedCreator,
      creatorDisplayId: song?.originalCreatorDisplayId || song?.creatorDisplayId || sharedCreator,
      creatorName: song?.originalCreatorName || song?.creatorName || sharedCreator,
      creatorDisplayName: song?.originalCreatorDisplayName || song?.creatorDisplayName || sharedCreator,
      originalOwnerNickname: song?.originalOwnerNickname || song?.ownerNickname || sharedCreator,
      originalCreatorNickname: song?.originalCreatorNickname || song?.creatorNickname || sharedCreator,
      originalCreatorDisplayId: song?.originalCreatorDisplayId || song?.creatorDisplayId || sharedCreator,
      originalCreatorName: song?.originalCreatorName || song?.creatorName || sharedCreator,
      originalCreatorDisplayName: song?.originalCreatorDisplayName || song?.creatorDisplayName || sharedCreator,
      ownerEmail: song?.ownerEmail || null,
      creatorEmail: song?.creatorEmail || null,
      savedByUid: user.uid,
      savedByNickname: getCurrentFavoriteCreatorName(),
      savedByEmail: user.email || null,
      title: getCombinedFavoriteTitle(song),
      koreanTitle: titles.korean || '',
      englishTitle: titles.english || '',
      genre: getResolvedGenre(song),
      lyrics: song?.lyrics || { korean: '', english: '' },
      prompt: song?.prompt || '',
      appliedKeywords: { ...(song?.appliedKeywords || {}) },
      userInput: song?.userInput || song?.appliedKeywords?.userInput || '',
      situationSummary: song?.situationSummary || song?.appliedKeywords?.situationSummary || '',
      style: song?.style || '',
      musicNoteMemo: '',
      noteMemo: '',
      musicNoteDuplicateKey: duplicateKey,
      sunoShareUrl: song?.sunoShareUrl || mainSunoLink?.url || '',
      sunoLinks,
      sunoShareLinks: sunoLinks,
      mainSunoIndex: getFavoriteSunoMainIndex(song),
      sunoData: Array.isArray(song?.sunoData) ? song.sunoData : null,
      imageUrl: song?.imageUrl || song?.coverUrl || mainSunoLink?.coverUrl || '',
      audioUrl: song?.audioUrl || '',
      isLocked: false,
      isSharedMusicNote: true,
      sharedReadOnly: true,
      sourceType: 'shared_music_note',
      originalFavoriteId: song?.originalFavoriteId || song?.id || null,
      sharedNoteShareId: song?.sharedNoteShareId || musicNoteShareParam || null,
      sharedNoteFolderId: 'default',
      sharedNoteFolderTitle: '기본',
      sharedNoteFolderUpdatedAt: Date.now(),
      createdAtMs: sourceCreatedAtMs,
      originalCreatedAtMs: sourceCreatedAtMs,
      createdAt: sourceCreatedAtValue,
      originalCreatedAt: sourceCreatedAtValue,
      sharedNoteSavedAt: serverTimestamp(),
      sharedNoteSavedAtMs: Date.now(),
    });

    try {
      await runV1MutationBoundary({ domain: 'musicNote', operation: 'shared-note-save', uid: user?.uid || '', affectedCount: 1 }, addDoc(collection(db, 'favorites'), payload));
      setMusicNoteViewMode('sharedNote');
      setSelectedSharedNoteFolderId('default');
      setActiveFavoriteMenuId(null);
      showFavoriteToast('공유 노트에 저장했습니다.');
      navigate('/history');
    } catch (error) {
      console.error('save shared music note failed:', error);
      showFavoriteToast('공유 노트 저장에 실패했습니다.');
    }
  };

  const isConnectedFavoriteSunoLink = (link: any) => {
    if (!String(link?.url || '').trim()) return false;
    // URL text alone is not enough. A successful Suno metadata connection leaves
    // fetchedAt or usable metadata on the normalized link. The metadata fallback
    // keeps older successfully-linked Music Note records compatible.
    return Boolean(
      link?.fetchedAt
      || String(link?.title || '').trim()
      || String(link?.coverUrl || '').trim()
      || Number(link?.durationSeconds || 0) > 0
      || String(link?.durationText || '').trim()
    );
  };

  const hasConnectedFavoriteSunoUrl = (song: any) => {
    const mainUrl = String(getFavoriteSunoShareUrl(song) || '').trim();
    if (!mainUrl) return false;
    const links = getFavoriteSunoLinks(song);
    const connectedLink = links.find((link: any) => String(link?.url || '').trim() === mainUrl)
      || links.find((link: any) => String(link?.url || '').trim());
    return isConnectedFavoriteSunoLink(connectedLink);
  };

  const canToggleFavoriteExplorePublication = (song: any) => {
    const sourceId = getFavoriteDocumentId(song);
    return explorePublicationStateBySongId[sourceId]?.status === 'public'
      || hasConnectedFavoriteSunoUrl(song);
  };

  const refreshFavoriteExplorePublicationState = async (song: any) => {
    if (!user?.uid || !song || shouldHideSunoUrlControls(song)) return;
    const sourceId = getFavoriteDocumentId(song);
    if (!sourceId) return;

    try {
      const state = await getExploreMusicNotePublicationState(user, sourceId);
      setExplorePublicationStateBySongId((prev) => ({ ...prev, [sourceId]: state }));
    } catch (error) {
      console.warn('explore publication state load failed:', error);
    }
  };

  useEffect(() => {
    if (!activeFavoriteMenuId || !user?.uid) return;
    const song = activeFavoriteSource.find((item) => getFavoriteDocumentId(item) === activeFavoriteMenuId || item?.id === activeFavoriteMenuId);
    const sourceId = getFavoriteDocumentId(song);
    if (!song || !sourceId || explorePublicationStateBySongId[sourceId]) return;
    void refreshFavoriteExplorePublicationState(song);
  }, [activeFavoriteMenuId, user?.uid]);

  useEffect(() => {
    if (!selectedSong || !user?.uid || isSelectedSongReadOnly) return;
    const sourceId = getFavoriteDocumentId(selectedSong);
    if (!sourceId || explorePublicationStateBySongId[sourceId]) return;
    void refreshFavoriteExplorePublicationState(selectedSong);
  }, [selectedSong, user?.uid, isSelectedSongReadOnly]);


  useEffect(() => {
    const uid = String(user?.uid || '').trim();
    if (!uid) {
      explorePublicationHydratedUidRef.current = null;
      return;
    }
    if (!Array.isArray(activeFavoriteSource) || activeFavoriteSource.length === 0) return;
    if (explorePublicationHydratedUidRef.current === uid) return;

    explorePublicationHydratedUidRef.current = uid;
    void getExploreMusicNotePublicationStates(user)
      .then((states) => {
        if (explorePublicationHydratedUidRef.current !== uid) return;
        // Server hydration restores persisted state after reload. Any state changed in
        // this live session wins so an in-flight hydration cannot undo a recent click.
        setExplorePublicationStateBySongId((prev) => ({ ...states, ...prev }));
      })
      .catch((error) => {
        console.warn('explore publication list hydration failed:', error);
        if (explorePublicationHydratedUidRef.current === uid) {
          explorePublicationHydratedUidRef.current = null;
        }
      });
  }, [user?.uid, activeFavoriteSource.length]);

  // app335: browser reload/route entry stays local. Once the tab is actually
  // resumed after being hidden, run the existing bounded publication revision
  // validation so cross-device changes still converge without charging reloads.
  useEffect(() => {
    const uid = String(user?.uid || '').trim();
    if (!uid) return undefined;
    let cancelled = false;
    const onPublicationResume335 = () => {
      if (document.visibilityState !== 'visible') return;
      void revalidateExploreMusicNotePublicationStates335(user)
        .then((states) => {
          if (cancelled) return;
          setExplorePublicationStateBySongId((prev) => {
            const next = { ...prev };
            Object.entries(states).forEach(([sourceId, state]) => {
              if (!explorePublicationMutationInFlightRef.current.has(sourceId)) {
                next[sourceId] = state;
              }
            });
            return next;
          });
        })
        .catch((error) => {
          console.warn('explore publication resume validation failed:', error);
        });
    };
    document.addEventListener('visibilitychange', onPublicationResume335);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onPublicationResume335);
    };
  }, [user?.uid]);

  // app355: publication changes on another device arrive through the existing
  // UID-scoped RTDB channel. Apply the tiny confirmed state locally; no Worker
  // request is needed merely to repaint the public/private state after reload.
  useEffect(() => {
    const uid = String(user?.uid || '').trim();
    if (!uid) return undefined;

    let cancelled361 = false;
    const mergePublicationOriginParity361 = (states: Record<string, ExploreMusicNotePublicationState> | null) => {
      if (cancelled361 || !states) return;
      setExplorePublicationStateBySongId((prev) => {
        const next = { ...prev };
        Object.entries(states).forEach(([sourceId, state]) => {
          if (!explorePublicationMutationInFlightRef.current.has(sourceId)) next[sourceId] = state;
        });
        return next;
      });
    };

    const applySignal355 = (signal: ExplorePublicationSyncSignal | null) => {
      if (!signal || explorePublicationMutationInFlightRef.current.has(signal.sourceId)) return;
      const nextState = applyExplorePublicationSyncSignalState(uid, signal);
      if (!nextState) return;
      setExplorePublicationStateBySongId((prev) => ({
        ...prev,
        [signal.sourceId]: nextState,
      }));
      // app361: one retained signal can represent the newest mutation while an
      // older origin may have missed earlier mutations. Reconcile the full local
      // publication map once for that signal; unchanged revisits remain local.
      void ensureExploreMusicNotePublicationOriginParity361(user)
        .then(mergePublicationOriginParity361)
        .catch((error) => console.warn('Music Note publication origin parity recovery unavailable.', error));
    };

    applySignal355(readLatestExplorePublicationSyncSignal(uid));

    const onPublicationSync355 = (event: Event) => {
      const detail = (event as CustomEvent<ExplorePublicationSyncSignal & { uid?: string }>).detail;
      if (String(detail?.uid || uid).trim() !== uid) return;
      applySignal355(detail || null);
    };
    window.addEventListener(EXPLORE_PUBLICATION_SYNC_EVENT, onPublicationSync355 as EventListener);
    return () => {
      cancelled361 = true;
      window.removeEventListener(EXPLORE_PUBLICATION_SYNC_EVENT, onPublicationSync355 as EventListener);
    };
  }, [user?.uid]);

  const openFavoriteExplorePublicationDialog = async (song: any) => {
    setActiveFavoriteMenuId(null);
    setExplorePublicationPrivateConfirm(false);

    if (!user?.uid) {
      showFavoriteToast('로그인이 필요합니다.');
      onLogin?.();
      return;
    }
    if (!song || shouldHideSunoUrlControls(song)) {
      showFavoriteToast('내 뮤직노트 곡만 Explore 공개 설정을 변경할 수 있습니다.');
      return;
    }

    const sourceId = getFavoriteDocumentId(song);
    if (!sourceId) {
      showFavoriteToast('뮤직노트 원본 정보를 확인하지 못했습니다.');
      return;
    }
    if (explorePublicationBusyId === sourceId) return;

    // app331: a healthy local publication snapshot is the first paint. Opening the
    // dialog must not wait for the revision/network validation that already runs in
    // the page hydration path.
    const localState = explorePublicationStateBySongId[sourceId];
    const latestSong = favoritesStore.getFavorites().find((item: any) => getFavoriteDocumentId(item) === sourceId)
      || (selectedSong && getFavoriteDocumentId(selectedSong) === sourceId ? selectedSong : null)
      || song;
    if (localState) {
      setExplorePublicationDialog({
        song: latestSong,
        sourceId,
        state: localState,
        options: {
          allowNextSongApply: Boolean(localState.allowNextSongApply),
          allowFollowerSave: Boolean(localState.allowFollowerSave),
          profilePinned: Boolean(localState.profilePinned),
        },
        initialSunoIndex: getFavoriteSunoMainIndex(latestSong),
        selectedSunoIndex: getFavoriteSunoMainIndex(latestSong),
      });
      return;
    }

    // Cold/no-cache fallback only: accuracy is more important than inventing a state.
    setExplorePublicationBusyId(sourceId);
    try {
      const state = await getExploreMusicNotePublicationState(user, sourceId);
      setExplorePublicationStateBySongId((prev) => ({ ...prev, [sourceId]: state }));
      const latestColdSong = favoritesStore.getFavorites().find((item: any) => getFavoriteDocumentId(item) === sourceId)
        || (selectedSong && getFavoriteDocumentId(selectedSong) === sourceId ? selectedSong : null)
        || latestSong;
      setExplorePublicationDialog({
        song: latestColdSong,
        sourceId,
        state,
        options: {
          allowNextSongApply: Boolean(state.allowNextSongApply),
          allowFollowerSave: Boolean(state.allowFollowerSave),
          profilePinned: Boolean(state.profilePinned),
        },
        initialSunoIndex: getFavoriteSunoMainIndex(latestColdSong),
        selectedSunoIndex: getFavoriteSunoMainIndex(latestColdSong),
      });
    } catch (error) {
      console.error('explore publication dialog load failed:', error);
      showFavoriteToast(getExplorePublicationErrorMessage(error));
    } finally {
      setExplorePublicationBusyId((current) => current === sourceId ? null : current);
    }
  };

  const updateFavoriteExplorePublicationDialogOption = (key: keyof ExplorePublicationOptions) => {
    setExplorePublicationDialog((current) => current
      ? { ...current, options: { ...current.options, [key]: !current.options[key] } }
      : current);
  };

  const submitFavoriteExplorePublicationDialog = async () => {
    if (!user?.uid || !explorePublicationDialog) return;
    const { song, sourceId, state, options, initialSunoIndex, selectedSunoIndex, titleDraft } = explorePublicationDialog;
    let titlePatch: ReturnType<typeof buildPublicationTitlePatch>;
    try { titlePatch = buildPublicationTitlePatch(song, titleDraft); }
    catch (error) { showFavoriteToast(error instanceof Error ? error.message : '제목을 확인해주세요.'); return; }
    if (explorePublicationBusyId === sourceId) return;
    if (explorePublicationMutationInFlightRef.current.has(sourceId)) {
      showFavoriteToast('공개 상태를 반영 중입니다. 잠시 후 다시 시도해주세요.');
      return;
    }

    const links = getFavoriteSunoLinks(song);
    const requestedIndex = (selectedSunoIndex === 1 && links[1] ? 1 : 0) as 0 | 1;
    const selectedLink = links[requestedIndex] || links[0] || null;

    // app332: the dialog can outlive a list-row object. Compare the selected media
    // against the freshest local Music Note snapshot by URL, not a possibly stale
    // mainSunoIndex. This keeps unchanged public/private transitions on the cheap
    // visibility-only path while preserving the real source-media swap path.
    const latestSong = favoritesStore.getFavorites().find((item: any) => getFavoriteDocumentId(item) === sourceId)
      || (selectedSong && getFavoriteDocumentId(selectedSong) === sourceId ? selectedSong : null)
      || song;
    const selectedUrl = String(selectedLink?.url || '').trim();
    // app334: a source refresh is an explicit dialog choice, not an inference from
    // whichever Music Note snapshot happens to win a reload/catalog race. This keeps
    // same-source private→public on the visibility-only W2 path while preserving a
    // real 1↔2 selection change.
    const selectionChanged = Boolean(
      links.length > 1
      && selectedUrl
      && selectedSunoIndex !== initialSunoIndex
    );
    if ((state.status !== 'public' || selectionChanged) && !isConnectedFavoriteSunoLink(selectedLink)) {
      showFavoriteToast('공개할 수노 곡을 먼저 선택하고 정상 연결 상태를 확인해주세요.');
      return;
    }

    // Title edits are explicit saves: use the existing exact Music Note updater
    // once, then the existing semantic public projection. Keep the modal on failure.
    if (titlePatch && titleDraft) {
      explorePublicationMutationInFlightRef.current.add(sourceId);
      setExplorePublicationBusyId(sourceId);
      let sourceCommitted = false;
      try {
        // Main keeps one pending Music Note detail patch; settle it first if it
        // targets this song, and refuse while any unsaved local draft remains.
        const uid = user.uid;
        if (favoriteDetailPendingPatchRef.current.get(uid, sourceId) || favoriteDetailDraftPersistInFlightRef.current.get(uid, sourceId) || favoriteDetailFlushInFlightRef.current.get(uid, sourceId)) {
          await flushFavoriteDetailPendingPatch('manual', sourceId);
        }
        const localDraft = await inspectMusicNoteDetailDraft(uid, sourceId);
        if (localDraft.status !== 'ready' || localDraft.draft || detailDraftRefreshNeededRef.current.has(draftConflictKey(uid, sourceId)) || detailDraftStorageConflictsRef.current.has(draftConflictKey(uid, sourceId))) throw new Error('뮤직노트의 임시 수정사항을 먼저 저장해주세요.');
        if (auth.currentUser?.uid !== user.uid) throw new Error('로그인 상태를 확인해주세요.');
        const current = favoritesStore.getFavorites().find((item:any)=>getFavoriteDocumentId(item)===sourceId) || latestSong;
        if (!isPublicationTitleSource(current,user.uid,sourceId)) throw new Error('수정할 수 있는 원본 곡을 확인하지 못했습니다.');
        assertPublicationTitleNotSuperseded(song,current,titleDraft);
        const changed = buildPublicationTitlePatch(current,titleDraft);
        let media:Record<string,any> = {};
        if (selectionChanged) {
          const latestLinks = getFavoriteSunoLinks(current);
          const index = latestLinks.findIndex(link=>String(link?.url || '').trim()===selectedUrl);
          if (index < 0) throw new Error('연결 곡이 변경되었습니다. 창을 다시 열어주세요.');
          if (getFavoriteSunoMainIndex(current)!==index) media=buildFavoriteSunoMainSelectionUpdates(current,index as 0|1);
        }
        const updates = {...media,...(changed||{})};
        if (Object.keys(updates).length) {
          // #1603: base 인자 없는 직접 제목 저장(공개곡 제목 수정). 서버 직접 읽기로 부풀림이 증명된 곡은 그 상한을 base 로 쓰고,
          // Rules 거절 시에는 임시본 경로와 같은 분류(이미 반영/충돌/부풀림)를 1회 서버 읽기로 거친다. 비제목 저장은 base 를 쓰지 않는다.
          const directTitleKey = draftConflictKey(user.uid, sourceId);
          const directTitleBase = hasMusicNoteTitleRevisionKeys(updates)
            ? capProvenInflatedMusicNoteTitleRevision(readKnownMusicNoteTitleRevision(current), titleRevisionProvenInflatedRef.current.get(directTitleKey))
            : undefined;
          try {
            await updateFavorite(sourceId,updates,undefined,undefined,undefined,directTitleBase);
            if (directTitleBase !== undefined) titleRevisionProvenInflatedRef.current.delete(directTitleKey);
          } catch (writeError: any) {
            const deniedBase = Number(writeError?.musicNoteTitleRevisionBase);
            if (!isMusicNoteTitleRevisionDenial(writeError) || !Number.isInteger(deniedBase)) throw writeError;
            await settleRejectedTitleRevisionWrite(user.uid, sourceId, { updatedAtMs: 0 }, updates, deniedBase, writeError, true);
          }
          sourceCommitted = true;
          await patchMusicNoteDetailCache({uid:user.uid,sourceId,sourceVersion:Date.now(),updates});
          const baseline = favoriteDetailServerBaselineRef.current;
          if (baseline?.songId===sourceId) favoriteDetailServerBaselineRef.current={...baseline,data:{...baseline.data,...updates}};
          setSelectedSong((item:any)=>item&&getFavoriteDocumentId(item)===sourceId?{...item,...updates}:item);
          if (selectedSong && getFavoriteDocumentId(selectedSong)===sourceId && changed) {
            setOriginalTitle(changed.title);setEditedTitle(changed.title);
            setOriginalKoreanTitle(changed.koreanTitle);setEditedKoreanTitle(changed.koreanTitle);
            setOriginalEnglishTitle(changed.englishTitle);setEditedEnglishTitle(changed.englishTitle);
          }
        }
        sourceCommitted = true;
        if (auth.currentUser?.uid !== user.uid) throw new Error('로그인 상태를 확인해주세요.');
        const nextState = state.registered
          ? await publishExploreMusicNoteTitleAndOptions428(user,sourceId,{...state,...options,status:'public',registered:true})
          : await refreshExploreMusicNotePublicationSource(user,sourceId,options,null);
        setExplorePublicationStateBySongId(prev=>({...prev,[sourceId]:nextState}));
        setExplorePublicationDialog(null);
        setExplorePublicationPrivateConfirm(false);
        showFavoriteToast('제목과 공개 설정을 저장했습니다.');
      } catch (error) {
        console.warn('Publication title save failed:',error);
        // 제목 revision 충돌/부풀림은 settleRejectedTitleRevisionWrite 가 이미 안내 토스트를 띄웠다(내부 오류 코드를 다시 보이지 않는다).
        // 억제는 settleRejectedTitleRevisionWrite 가 만든 충돌 오류에만 한정한다(그 외 거절·읽기 실패는 기존처럼 error.message 안내).
        if (sourceCommitted || !(error instanceof Error && error.message === 'music-note-title-revision-conflict')) showFavoriteToast(sourceCommitted?'뮤직노트 제목은 저장되었습니다. 공개 설정을 다시 저장해주세요.':error instanceof Error?error.message:'제목 저장에 실패했습니다.');
      } finally {
        setExplorePublicationBusyId(current=>current===sourceId?null:current);
        explorePublicationMutationInFlightRef.current.delete(sourceId);
      }
      return;
    }

    // app330: public/save must feel instant. Reflect the requested state and close the
    // dialog before waiting for Firestore/Worker settlement; the busy guard still
    // prevents a duplicate mutation while the exact same backend path completes.
    const optimisticState: ExploreMusicNotePublicationState = {
      ...state,
      ...options,
      status: 'public',
    };
    explorePublicationMutationInFlightRef.current.add(sourceId);
    setExplorePublicationStateBySongId((prev) => ({ ...prev, [sourceId]: optimisticState }));
    setExplorePublicationDialog(null);
    setExplorePublicationPrivateConfirm(false);

    try {
      let selectedPublicationMedia: {
        coverUrl: string;
        durationSeconds: number | null;
        sunoUrlPrimary: string;
        sunoUrlSecondary: string | null;
      } | null = null;

      if (selectionChanged) {
        const latestLinks = getFavoriteSunoLinks(latestSong);
        const latestRequestedIndex = Math.max(0, latestLinks.findIndex((link) => (
          String(link?.url || '').trim() === selectedUrl
        ))) as 0 | 1;
        const primaryUpdates = buildFavoriteSunoMainSelectionUpdates(latestSong, latestRequestedIndex);
        const projectedSong = { ...latestSong, ...primaryUpdates };
        const projectedLinks = getFavoriteSunoLinks(projectedSong);
        const projectedMainIndex = getFavoriteSunoMainIndex(projectedSong);
        const projectedPrimary = projectedLinks[projectedMainIndex] || projectedLinks[0] || null;
        const projectedSecondary = projectedLinks.find((_, index) => index !== projectedMainIndex) || null;

        selectedPublicationMedia = {
          coverUrl: String(projectedPrimary?.coverUrl || primaryUpdates.sunoCoverUrl || '').trim(),
          durationSeconds: typeof projectedPrimary?.durationSeconds === 'number'
            ? projectedPrimary.durationSeconds
            : (typeof primaryUpdates.sunoDurationSeconds === 'number' ? primaryUpdates.sunoDurationSeconds : null),
          sunoUrlPrimary: String(projectedPrimary?.url || primaryUpdates.sunoShareUrl || '').trim(),
          sunoUrlSecondary: String(projectedSecondary?.url || '').trim() || null,
        };

        // app333: selecting the public Suno source is a normal Music Note edit.
        // Keep it local-first and let the existing 60s/page-exit canonical batch settle
        // Firestore once, instead of paying an immediate favorites write before Explore.
        await queueFavoriteDetailPatch(sourceId, primaryUpdates);
        if (auth.currentUser?.uid !== user.uid) throw new Error('로그인 상태를 확인해주세요.');
        syncFavoriteSunoCardMedia(sourceId, primaryUpdates);
        await publishFavoriteSunoMediaDraft(sourceId, primaryUpdates);
        setSelectedSong((current: any) => (
          current && getFavoriteDocumentId(current) === sourceId
            ? { ...current, ...primaryUpdates }
            : current
        ));
      }

      let nextState: ExploreMusicNotePublicationState;
      if (selectionChanged) {
        nextState = await refreshExploreMusicNotePublicationSource(
          user,
          sourceId,
          options,
          state.registered ? state.trackId : null,
          selectedPublicationMedia,
        );
        showFavoriteToast(state.status === 'public'
          ? '선택한 곡으로 공개 설정을 저장했습니다.'
          : state.registered
            ? '선택한 곡으로 Explore에 다시 공개했습니다.'
            : '선택한 곡을 Explore에 공개했습니다.');
      } else if (state.status === 'public') {
        const savedOptions = await setExploreTrackPublicationOptions(user, state.trackId, options);
        nextState = { ...state, ...savedOptions, status: 'public' };
        // A deferred lyric public copy rides on this explicit public-settings save with the
        // same call/state shape as the title-save branch ({...state,...options} from this
        // dialog, inside the same in-flight guard). Failure keeps the marker silently.
        if (nextState.registered && hasMusicNoteLyricPublicCopyPending(user.uid, sourceId)) {
          try {
            nextState = await publishExploreMusicNoteTitleAndOptions428(user, sourceId, { ...nextState, status: 'public', registered: true });
            clearMusicNoteLyricPublicCopyPending(user.uid, sourceId);
          } catch (error) { console.warn('Music Note lyric public copy still pending:', error); }
        }
        showFavoriteToast('공개 설정을 저장했습니다.');
      } else if (state.registered) {
        nextState = await setExploreTrackVisibility(user, state.trackId, true, options);
        showFavoriteToast('Explore에 다시 공개했습니다.');
      } else {
        nextState = await publishMusicNoteToExplore(user, sourceId, options);
        showFavoriteToast('Explore에 공개했습니다.');
      }

      setExplorePublicationStateBySongId((prev) => ({ ...prev, [sourceId]: nextState }));
    } catch (error) {
      // The local-first preview is only provisional until the mutation is accepted.
      // If settlement fails, restore the exact prior publication state and let the
      // existing error toast explain the failure without leaving a false public flag.
      setExplorePublicationStateBySongId((prev) => ({ ...prev, [sourceId]: state }));
      console.error('explore publication submit failed:', error);
      showFavoriteToast(getExplorePublicationErrorMessage(error));
    } finally {
      explorePublicationMutationInFlightRef.current.delete(sourceId);
    }
  };

  const makeFavoriteExplorePublicationPrivate = async () => {
    if (!user?.uid || !explorePublicationDialog) return;
    const { sourceId, state, options } = explorePublicationDialog;
    if (state.status !== 'public' || explorePublicationBusyId === sourceId) return;

    if (!explorePublicationPrivateConfirm) {
      setExplorePublicationPrivateConfirm(true);
      return;
    }
    if (explorePublicationMutationInFlightRef.current.has(sourceId)) {
      showFavoriteToast('공개 상태를 반영 중입니다. 잠시 후 다시 시도해주세요.');
      return;
    }

    // app331: private conversion follows the same local-first rule as public.
    // Hide/close immediately, then settle the exact existing backend mutation.
    const optimisticState: ExploreMusicNotePublicationState = {
      ...state,
      ...options,
      status: 'private',
    };
    explorePublicationMutationInFlightRef.current.add(sourceId);
    setExplorePublicationStateBySongId((prev) => ({ ...prev, [sourceId]: optimisticState }));
    setExplorePublicationDialog(null);
    setExplorePublicationPrivateConfirm(false);

    try {
      const visibilityState = await setExploreTrackVisibility(user, state.trackId, false);
      const nextState: ExploreMusicNotePublicationState = {
        ...visibilityState,
        ...options,
        status: 'private',
      };
      setExplorePublicationStateBySongId((prev) => ({ ...prev, [sourceId]: nextState }));
      showFavoriteToast('Explore에서 비공개로 전환했습니다.');
    } catch (error) {
      setExplorePublicationStateBySongId((prev) => ({ ...prev, [sourceId]: state }));
      console.error('explore publication private transition failed:', error);
      showFavoriteToast(getExplorePublicationErrorMessage(error));
    } finally {
      explorePublicationMutationInFlightRef.current.delete(sourceId);
    }
  };

  type NextSongOriginalFailure = 'login' | 'source-id' | 'missing' | 'owner' | 'network' | 'permission' | 'unknown';
  const musicNoteOriginalErrorCode = (error: unknown): string =>
    String((error as { code?: unknown } | null)?.code || '').toLowerCase().replace(/^firestore\//, '');
  const isTransientMusicNoteOriginalError = (error: unknown): boolean =>
    ['unavailable', 'deadline-exceeded', 'network-request-failed'].includes(musicNoteOriginalErrorCode(error));

  const nextSongOriginalFailureRef = useRef<NextSongOriginalFailure>('unknown');
  const hydrateCatalogFavorite = async (song: any, requireStoredRecipe = false): Promise<any> => {
    const reportOriginalFailure = (reason: NextSongOriginalFailure): void => {
      if (requireStoredRecipe) nextSongOriginalFailureRef.current = reason;
    };
    // app267 — shared-note rows are also compact Catalog summaries. Their full
    // lyrics/prompt stay in the canonical favorites document, so hydrate exactly
    // that one document on explicit detail open. Page entry remains Catalog-only.
    // app273 — old follower saves can still exist as full local cache rows
    // (__catalogSummary=false) even though their legacy prompt/lyrics are empty.
    // Only that incomplete shared-note case is allowed through the existing
    // exact-document hydrator. Complete rows keep the warm zero-read path.
    const legacySharedNoteNeedsHydration273 = isSharedMusicNoteItem(song)
      && Number(song?.sharedDetailVersion || 0) < 273
      && (
        !String(song?.prompt || '').trim()
        || !String(song?.lyrics?.korean || song?.lyrics?.english || song?.lyrics?.foreign || '').trim()
      );
    if (requireStoredRecipe && !user?.uid && !isMusicNoteSharedView) {
      reportOriginalFailure?.('login');
      return null;
    }
    if ((!requireStoredRecipe && !song?.__catalogSummary && !legacySharedNoteNeedsHydration273) || !user?.uid || isMusicNoteSharedView) return song;
    const sourceId = getFavoriteDocumentId(song);
    if (!sourceId) {
      if (requireStoredRecipe) reportOriginalFailure?.('source-id');
      return requireStoredRecipe ? null : song;
    }
    const sourceVersion = getMusicNoteDetailSourceVersion(song);
    try {
      const detail = await (requireStoredRecipe
        ? getOrLoadMusicNoteOriginalRecipe456({
            uid: user.uid,
            sourceId,
            sourceVersion,
            // Only an explicit Next Song click verifies this exact owned
            // original document. Old same-version detail cache is insufficient.
            loader: async () => {
              const sourceRef = doc(db, 'favorites', sourceId);
              let snapshot;
              try {
                snapshot = await getDocFromServer(sourceRef);
              } catch (error) {
                // Retry once only for a transient server/network failure on
                // an explicit user click. Never trust a stale cache instead.
                if (!isTransientMusicNoteOriginalError(error)) throw error;
                snapshot = await getDocFromServer(sourceRef);
              }
              if (!snapshot.exists()) {
                reportOriginalFailure?.('missing');
                return null;
              }
              const original = snapshot.data() || {};
              const ownerUid = String((original as any).uid || (original as any).ownerUid || '').trim();
              if (ownerUid && ownerUid !== user.uid) {
                reportOriginalFailure?.('owner');
                return null;
              }
              return original;
            },
          })
        : getOrLoadMusicNoteDetail({
            uid: user.uid,
            sourceId,
            sourceVersion,
            loader: async () => {
              const snapshot = await getDoc(doc(db, 'favorites', sourceId));
              return snapshot.exists() ? (snapshot.data() || {}) : null;
            },
          }));
      if (!detail) return requireStoredRecipe ? null : song;
      if (requireStoredRecipe) {
        // Old rows can be shown as full local cards while their persisted
        // requestPayload command exists only in the original one-song document.
        // Explicit Next Song is the only path that requests this exact detail.
        // Keep newer per-device visible data and explicitly stored commands;
        // fill missing historical recipe fields from the original, never from
        // generated prompt/lyrics.
        const pendingDraft = await readMusicNoteDetailDraft(user.uid, sourceId);
        const originalVersion = getMusicNoteDetailSourceVersion(detail);
        const pendingBase = Number(pendingDraft?.baseVersion || 0);
        // Only a durable pending edit known to be based on this original can
        // override it. A stale same-device draft is not proof of newer truth.
        const verifiedPendingUpdates = !(pendingDraft as any)?.storageConflict && pendingDraft?.updates && (
          (originalVersion > 0 && pendingBase > 0 && pendingBase >= originalVersion)
          || (originalVersion <= 0 && pendingBase <= 0)
        ) ? pendingDraft.updates : null;
        const mergedRecipe = mergeMusicNoteNextSongClickRecipe455(song, detail, verifiedPendingUpdates);
        let recoveredRecipe = mergedRecipe;
        // Old Music API tracks (including April 2026 records) may retain
        // authored text in requestPayload.appliedKeywords even when a later
        // favorite summary has lost it. Query ONLY the explicitly linked own
        // Suno track after this user clicked Next Song. Never search by title,
        // task ID, or generated lyrics; missing links stay partial.
        const linkedTrackId = String((detail as any).sourceTrackId || (detail as any).trackId || '').trim();
        const needsOriginalText = !String(mergedRecipe.userInput || '').trim()
          || (!String(mergedRecipe.lyricDraft || '').trim() && mergedRecipe.isLyricMode !== false);
        if (needsOriginalText && !isSharedMusicNoteItem(song)
            && linkedTrackId && linkedTrackId.length <= 240
            && !linkedTrackId.includes('/') && !linkedTrackId.includes('\\')) {
          try {
            const linkedSnapshot = await getDocFromServer(
              doc(db, 'suno_tracks', user.uid, 'tracks', linkedTrackId)
            );
            if (linkedSnapshot.exists()) {
              const linkedOriginal = linkedSnapshot.data() || {};
              const linkedOwner = String((linkedOriginal as any).ownerUid || (linkedOriginal as any).uid || '').trim();
              if (!linkedOwner || linkedOwner === user.uid) {
                recoveredRecipe = recoverLinkedSunoOriginalDirectInputs(
                  detail, linkedOriginal, mergedRecipe, verifiedPendingUpdates,
                );
              }
            }
          } catch (error) {
            // Exact linked source may no longer exist. Existing favorite
            // settings still apply; no fallback scan or speculative rewrite.
            console.warn('Music Note linked historical original unavailable:', error);
          }
        }
        return {
          ...song,
          __musicNoteNextSongOriginalVerified462: true,
          appliedKeywords: recoveredRecipe,
          requestPayload: song?.requestPayload ?? detail.requestPayload,
          id: sourceId,
          firestoreId: sourceId,
          __catalogSummary: false,
        };
      }
      // 실제 문서 본문에서 온 상세는 titleRevision 이 없으면 0(기존·버전 없는 문서). 다만 목록 행이 이미 더 높은
      // revision(RTDB·Catalog 로 받은 다른 기기의 승인 저장)을 알면 이 상세 본문이 낡은 것이므로, 낡은 제목에
      // 높은 revision 을 붙이지 않고 값을 비워 전송 직전 서버 1회 확인이 base 를 정하게 한다.
      const hydratedTitleRevision = resolveHydratedMusicNoteTitleRevision(detail, song);
      const hydrated: Record<string, any> = {
        ...song,
        ...detail,
        id: sourceId,
        firestoreId: sourceId,
        __catalogSummary: false,
      };
      if (hydratedTitleRevision === undefined) delete hydrated[MUSIC_NOTE_TITLE_REVISION_FIELD];
      else hydrated[MUSIC_NOTE_TITLE_REVISION_FIELD] = hydratedTitleRevision;
      return hydrated;
    } catch (error) {
      console.warn('music note detail hydration failed:', error);
      if (requireStoredRecipe) {
        const code = musicNoteOriginalErrorCode(error);
        reportOriginalFailure?.(
          isTransientMusicNoteOriginalError(error) ? 'network'
          : code === 'permission-denied' || code === 'unauthenticated' ? 'permission' : 'unknown'
        );
      }
      return requireStoredRecipe ? null : song;
    }
  };

  // Owned Music Note actions must not silently apply stale cache on offline,
  // missing or mismatched canonical original. Shared views are explicitly
  // different: they only have their already shared recipe and no owned doc.
  const applyStoredRecipeToNext = async (song: any) => {
    if (isMusicNoteSharedView) {
      applyKeywordsToNext(song);
      return;
    }
    nextSongOriginalFailureRef.current = 'unknown';
    const hydrated = await hydrateCatalogFavorite(song, true);
    if (hydrated?.__musicNoteNextSongOriginalVerified462 !== true) {
      const failureReason = nextSongOriginalFailureRef.current;
      const message: Record<NextSongOriginalFailure, string> = {
        login: '로그인 상태를 확인한 뒤 다시 시도해주세요.',
        'source-id': '이 곡의 원본 연결 ID가 없어 설정을 불러올 수 없습니다.',
        missing: '이 곡의 원본 문서를 찾지 못했습니다. 설정 복구 확인이 필요합니다.',
        owner: '원본 곡의 소유자가 현재 계정과 일치하지 않습니다.',
        network: '원본 확인 중 연결이 불안정했습니다. 잠시 후 다시 시도해주세요.',
        permission: '원본 설정 접근 권한을 확인하지 못했습니다. 로그인 상태를 확인해주세요.',
        unknown: '원본 설정을 확인하지 못했습니다. 다시 시도해주세요.',
      };
      showFavoriteToast(message[failureReason]);
      return;
    }
    applyKeywordsToNext(hydrated);
  };

  const openFavoriteDetail = async (song: any) => {
    if (!song) return;
    noteLyricEditorRef.current=null;setNoteLyricPicker(null);noteLyricRemotePendingRef.current=null;noteLyricConflictRef.current=null;
    const uid = auth.currentUser?.uid;
    if (user?.uid && uid !== user.uid) return;
    const requestId = ++favoriteDetailOpenRequestRef.current;
    const isCurrentRequest = () => favoriteDetailOpenRequestRef.current === requestId && auth.currentUser?.uid === uid;
    setSelectedSong(song);
    setIsFavoriteDetailOpening(true);

    try {
      let hydrated = await hydrateCatalogFavorite(favoritesStore.getMusicNoteTitleSource(song));
      if (!isCurrentRequest()) return;
      let nextSong = hydrated;
      const sourceId = getFavoriteDocumentId(hydrated || song);
      let currentVersion = getMusicNoteDetailSourceVersion(hydrated);

      if (sourceId) {
        favoriteDetailServerBaselineRef.current = { songId: sourceId, data: hydrated };
      }

      if (user?.uid && sourceId && !isMusicNoteSharedView && !isSharedMusicNoteItem(hydrated)) {
        const uid=user.uid;
        const key=draftConflictKey(uid,sourceId);
        const local=await inspectMusicNoteDetailDraft(uid,sourceId);
        if (favoriteDetailOpenRequestRef.current !== requestId || auth.currentUser?.uid!==uid) return;
        const recovered=local.status==='ready'?local.draft:null;
        if(local.status==='unavailable'){
          // Never clear a collision marker on an unsuccessful local read.
          showFavoriteToast('기기의 임시 저장 상태를 확인하지 못했습니다. 다시 열어주세요.');
          detailDraftRefreshNeededRef.current.add(key);
        }else if(local.settlement&&!local.hasActiveDraft){
          // A receipt survives reloads and other tabs. Only this explicit
          // recovery path waits on this song and reads one owned canonical doc.
          detailDraftRefreshNeededRef.current.add(key);
          let observedCanonical:Record<string,any>|null=null;
          try{
            const fresh=await withMusicNoteDraftLock(uid,sourceId,async()=>{
              const state=await inspectMusicNoteDetailDraft(uid,sourceId);
              if(state.status!=='ready'||state.hasActiveDraft||(!state.settlement&&state.draft))throw new Error('music-note-draft-state-changed');
              if(auth.currentUser?.uid!==uid||favoriteDetailOpenRequestRef.current!==requestId)throw new Error('music-note-draft-owner-changed');
              const snap=await getDocFromServer(doc(db,'favorites',sourceId));
              if(snap.metadata.fromCache||snap.metadata.hasPendingWrites)throw new Error('music-note-draft-settlement-not-server-confirmed');
              const data=snap.exists()?snap.data():null;
              if(!data||String(data.uid||data.ownerUid||'')!==uid)throw new Error('music-note-draft-owner-changed');
              observedCanonical=data;
              if(auth.currentUser?.uid!==uid||favoriteDetailOpenRequestRef.current!==requestId)throw new Error('music-note-draft-owner-changed');
              const verified=await inspectMusicNoteDetailDraft(uid,sourceId);
              if(verified.status!=='ready'||verified.hasActiveDraft||verified.settlement?.attemptId!==state.settlement?.attemptId||(!verified.settlement&&verified.draft))throw new Error('music-note-draft-state-changed');
              let receipt=verified.settlement;
              // A 'sending' receipt whose request was never answered would otherwise strand the
              // user's edit forever. Only when a fresh server read shows the original untouched
              // (same version/lyric fingerprint, no sent field present) after the in-flight window
              // is it provably unsent; it then takes the existing rejected->restore path below.
              // Any changed canonical, present effect or recent attempt stays fenced.
              if(receipt&&receipt.state==='sending'&&musicNoteSendingQuietElapsed(receipt,Date.now())&&!musicNoteSettlementEffectPresent(receipt,data)
                &&musicNoteCanonicalUntouchedForTitleReceipt(data,receipt.snapshot,getMusicNoteDetailSourceVersion(data))
                &&(receipt.snapshot.lyricExpectedFingerprint===undefined||receipt.snapshot.lyricExpectedFingerprint===musicNoteLyricFingerprint(data))){
                requireMusicNoteDraftStored(await recordRejectedMusicNoteDraftSettlement(uid,sourceId,receipt.attemptId));
                receipt={...receipt,state:'rejected'};
              }
              // A split draft's lyric remainder is restored by the ACK itself; it is the only
              // active row allowed to appear after recovery.
              const expectedResidual=receipt?.state!=='settled'?receipt?.residual:undefined;
              if(receipt){
                const effectPresent=receipt.state!=='settled'&&musicNoteSettlementEffectPresent(receipt,data);
                if(receipt.state==='rejected'&&!effectPresent){
                  // Only a durable definitive rejection permits restoration.
                  // If another device advanced the original, retain the draft
                  // instead of automatically applying an obsolete edit.
                  const unchanged=musicNoteCanonicalUntouchedForTitleReceipt(data,receipt.snapshot,getMusicNoteDetailSourceVersion(data))&&
                    (receipt.snapshot.lyricExpectedFingerprint===undefined||receipt.snapshot.lyricExpectedFingerprint===musicNoteLyricFingerprint(data));
                  if(!unchanged)throw new Error('music-note-draft-settlement-unresolved');
                  requireMusicNoteDraftStored(await restoreRejectedMusicNoteDraftSettlement(uid,sourceId,receipt.attemptId));
                  const restored=await inspectMusicNoteDetailDraft(uid,sourceId);
                  if(restored.status!=='ready'||!restored.draft||restored.draft.storageConflict||restored.settlement)throw new Error('music-note-draft-state-changed');
                  detailDraftVerifiedSettlementRef.current.delete(uid,sourceId);
                  return {data,restored:restored.draft};
                }
                if(receipt.state!=='settled'&&!effectPresent&&receipt.publicationStage!=='done')throw new Error('music-note-draft-settlement-unresolved');
                const proof=receipt.proof||'observed';
                const ackResult=await acknowledgeMusicNoteDraftSettlement(uid,sourceId,receipt.attemptId,proof);
                await refreshExploreMusicNotePublicationContent428AfterSettlement(uid,sourceId,receipt.attemptId,receipt.publicationPending===true,ackResult,proof);
                // Cleanup is optional only after both canonical and projection
                // obligations are complete; a failed delete cannot cause replay.
                await cleanupMusicNoteDraftSettlement(uid,sourceId,receipt.attemptId);
                detailDraftVerifiedSettlementRef.current.set(uid,sourceId,receipt.attemptId);
              }else detailDraftVerifiedSettlementRef.current.delete(uid,sourceId);
              const finalState=await inspectMusicNoteDetailDraft(uid,sourceId);
              if(expectedResidual){
                if(finalState.status!=='ready'||!finalState.draft||finalState.draft.storageConflict||(finalState.settlement&&(finalState.settlement.attemptId!==receipt?.attemptId||finalState.settlement.state!=='settled'))||!sameMusicNoteDraft(finalState.draft,expectedResidual))throw new Error('music-note-draft-state-changed');
                return {data,restored:finalState.draft};
              }
              if(finalState.status!=='ready'||finalState.draft||finalState.hasActiveDraft||(finalState.settlement&&finalState.settlement.attemptId!==receipt?.attemptId))throw new Error('music-note-draft-state-changed');
              return {data,restored:null};
            });
            if(auth.currentUser?.uid!==uid||favoriteDetailOpenRequestRef.current!==requestId)return;
            favoriteDetailPendingPatchRef.current.delete(uid,sourceId);
            hydrated={...hydrated,...fresh.data,id:sourceId,firestoreId:sourceId,__catalogSummary:false};
            nextSong=hydrated;
            currentVersion=getMusicNoteDetailSourceVersion(hydrated);
            favoriteDetailServerBaselineRef.current={songId:sourceId,data:hydrated};
            if(fresh.restored){
              const restored=fresh.restored;
              nextSong=mergeMusicNoteDetailDraft(hydrated,restored.updates);
              favoriteDetailPendingPatchRef.current.set(uid,sourceId,{songId:sourceId,baseVersion:restored.baseVersion,updatedAtMs:restored.updatedAtMs,updates:restored.updates,lyricExpectedFingerprint:restored.lyricExpectedFingerprint,storedDraft:restored});
              setFavoriteDetailSaveStatus('pending');
            }
            detailDraftRefreshNeededRef.current.delete(key);
            detailDraftStorageConflictsRef.current.delete(key);
            if(noteLyricConflictRef.current===sourceId)noteLyricConflictRef.current=null;
          }catch(error){
            console.warn('Music Note settlement recovery deferred:',error);
            const receipt=local.settlement;
            const unresolved=String((error as any)?.message||'').includes('settlement-unresolved')&&receipt;
            const snapshotKeys=Object.keys(receipt?.snapshot.updates||{});
            const titleOnly=snapshotKeys.length>0&&snapshotKeys.every(key=>MUSIC_NOTE_TITLE_PATCH_KEYS.includes(key))&&receipt?.snapshot.lyricExpectedFingerprint===undefined;
            // Only while the observed canonical is still the version the edit was based on; a newer
            // canonical (another device) is never covered by a stale local title.
            const canonicalUntouched=Boolean(observedCanonical)&&Boolean(receipt)&&musicNoteCanonicalUntouchedForTitleReceipt(observedCanonical,receipt.snapshot,getMusicNoteDetailSourceVersion(observedCanonical));
            if(unresolved&&titleOnly&&canonicalUntouched&&receipt.state==='sending'&&!musicNoteSendingQuietElapsed(receipt,Date.now())){
              // A send that was cut off by closing the app moments ago: the user's confirmed title is
              // still their latest intent. Show it in the detail exactly as the list does and keep the
              // receipt (no resend, no cleanup). Editing stays open: a newer edit is its own draft.
              nextSong=mergeMusicNoteDetailDraft(hydrated,receipt.snapshot.updates);
              detailDraftRefreshNeededRef.current.delete(key);
              showFavoriteToast('직전에 보낸 제목 변경의 서버 확인이 아직 끝나지 않았습니다. 변경한 제목은 그대로 보존되며 계속 수정할 수 있습니다.');
            }else if(unresolved&&titleOnly&&isDetachableMusicNoteReceipt(receipt)){
              // Canonical is the only presentation left that the detail can prove: keep list and detail
              // identical. The unconfirmed title is kept in the receipt (never silently dropped or
              // replayed over a newer server value); a title confirmed now replaces it explicitly.
              favoritesStore.clearMusicNoteTitleDraft(uid,sourceId,receipt.snapshot.updatedAtMs);
              detailDraftRefreshNeededRef.current.delete(key);
              showFavoriteToast('이 기기의 미확정 제목 변경이 서버에서 확인되지 않았고 서버가 그 사이 바뀌어 자동으로 저장하지 않았습니다. 서버의 최신 제목을 표시하며, 제목을 새로 확정하면 그 값으로 저장됩니다.');
            }else{
              // Canonical is the only presentation left that the detail can prove: keep list and
              // detail identical until the receipt is resolved or a new edit lands.
              if(unresolved&&receipt)favoritesStore.clearMusicNoteTitleDraft(uid,sourceId,receipt.snapshot.updatedAtMs);
              showFavoriteToast('저장 결과를 확인하지 못했습니다. 임시본을 보존하고 자동 재전송을 중단했습니다.');
            }
          }
        }else if(!recovered){
          const previous=favoriteDetailPendingPatchRef.current.get(uid,sourceId);
          if(previous||detailDraftRefreshNeededRef.current.has(key)||detailDraftStorageConflictsRef.current.has(key)){
            // Only the exceptional explicit reopen requires a fresh owned doc;
            // ordinary opens and background paths retain their existing costs.
            detailDraftRefreshNeededRef.current.add(key);
            try{
              const snap=await getDocFromServer(doc(db,'favorites',sourceId));
              const data=snap.exists()?snap.data():null;
              if(!data||String(data.uid||data.ownerUid||'')!==uid)throw new Error('music-note-draft-owner-changed');
              if(favoriteDetailOpenRequestRef.current!==requestId||auth.currentUser?.uid!==uid)return;
              const verified=await inspectMusicNoteDetailDraft(uid,sourceId);
              if(favoriteDetailOpenRequestRef.current!==requestId||auth.currentUser?.uid!==uid)return;
              if(verified.status!=='ready'||verified.draft)throw new Error('music-note-draft-state-changed');
              if(previous)favoriteDetailPendingPatchRef.current.deleteExact(uid,sourceId,previous);
              hydrated={...hydrated,...data,id:sourceId,firestoreId:sourceId,__catalogSummary:false};
              nextSong=hydrated;
              currentVersion=getMusicNoteDetailSourceVersion(hydrated);
              favoriteDetailServerBaselineRef.current={songId:sourceId,data:hydrated};
              detailDraftRefreshNeededRef.current.delete(key);
              detailDraftStorageConflictsRef.current.delete(key);
              if(noteLyricConflictRef.current===sourceId)noteLyricConflictRef.current=null;
            }catch(error){console.warn('Music Note exceptional draft refresh deferred:',error);showFavoriteToast('최신 원본을 확인하지 못했습니다. 다시 열어주세요.');}
          }
        }else if (recovered.storageConflict) {
          markDetailDraftStorageConflict(user.uid, sourceId);
        } else if (recovered.updates && Object.keys(recovered.updates).length > 0) {
          // A title-only draft is compatible when, for every edited key, the server still shows the value the
          // user started from (or already shows the draft's own value, i.e. our earlier send landed): a version
          // bump alone (heart, folder, our own earlier request) is not another device's title change.
          const titleBaseCompatible = musicNoteTitleBaseCompatible(hydrated, recovered);
          const compatible = recovered.baseVersion <= 0 || currentVersion <= 0 || currentVersion <= recovered.baseVersion || titleBaseCompatible;
          const recoveredMediaVersion = Math.max(
          Number(recovered.updates?.sunoShareUrlUpdatedAt || 0),
          Number(recovered.updates?.sunoCoverFetchedAt || 0),
          Number(recovered.updatedAtMs || 0),
        );
        const hydratedMediaVersion = Math.max(
          Number(hydrated?.sunoShareUrlUpdatedAt || 0),
          Number(hydrated?.sunoCoverFetchedAt || 0),
        );
        const mediaVersionCompatible = recoveredMediaVersion > 0
          && (hydratedMediaVersion <= 0 || hydratedMediaVersion <= recoveredMediaVersion);
        const lyricCompatible=recovered.lyricExpectedFingerprint===undefined||recovered.lyricExpectedFingerprint===musicNoteLyricFingerprint(hydrated);
        // A draft that knows the title values it started from is judged by those values only: the media
        // version rule below says nothing about titles (songs without Suno media always passed it).
        const compatibleWithServer = Boolean(recovered.baseValues) && recovered.lyricExpectedFingerprint === undefined
          && Object.keys(recovered.updates).every(updateKey => MUSIC_NOTE_TITLE_PATCH_KEYS.includes(updateKey))
          ? titleBaseCompatible : (compatible || mediaVersionCompatible);
        // A draft held for another device's later title is not restored into the auto-send path, whatever the server shows.
        const heldByMarker = isMusicNoteTitleDraftHeld(uid, sourceId, recovered.updatedAtMs);
        if (compatibleWithServer && lyricCompatible && !heldByMarker) {
          const recoveredUpdates = pruneFavoriteDetailPatchAgainstBaseline(sourceId, recovered.updates);
            if (Object.keys(recoveredUpdates).length > 0) {
              nextSong = mergeMusicNoteDetailDraft(hydrated, recoveredUpdates);
              detailDraftStorageConflictsRef.current.delete(key);
              detailDraftRefreshNeededRef.current.delete(key);
              favoriteDetailPendingPatchRef.current.set(uid,sourceId,{
                songId: sourceId,
                baseVersion: recovered.baseVersion || currentVersion,
                updatedAtMs: recovered.updatedAtMs || Date.now(),
                updates: recoveredUpdates,
                lyricExpectedFingerprint:recovered.lyricExpectedFingerprint,
                storedDraft: recovered,
              });
            } else {
              const previous=favoriteDetailPendingPatchRef.current.get(uid,sourceId);
              await withMusicNoteDraftLock(uid, sourceId, async () => {
                const stored=await requireCurrentMusicNoteDraft(uid,sourceId,recovered);
                if(stored&&await clearMusicNoteDetailDraft(uid,sourceId,stored)!=='cleared')throw new Error('music-note-draft-storage-conflict');
                if(previous)favoriteDetailPendingPatchRef.current.deleteExact(uid,sourceId,previous);
                detailDraftStorageConflictsRef.current.delete(key);
                detailDraftRefreshNeededRef.current.delete(key);
              }).catch(error => {markDetailDraftStorageConflict(uid,sourceId);console.warn('Music Note draft cleanup deferred:', error);});
            }
          } else {
            detailDraftStorageConflictsRef.current.add(key);
            if(!lyricCompatible){noteLyricConflictRef.current=sourceId;showFavoriteToast('다른 기기의 가사와 임시 저장본이 겹칩니다. 두 기록을 보존했습니다.');}
            console.warn('music note detail recovery kept pending because server version advanced', { sourceId });
            if(lyricCompatible){
              // Another device changed this song first. Never overwrite it silently and never drop the
              // local intent: show the server value, keep the draft (not auto-sent), and let a newly
              // confirmed title replace it explicitly.
              favoritesStore.clearMusicNoteTitleDraft(uid,sourceId,recovered.updatedAtMs);
              const heldValues = MUSIC_NOTE_TITLE_PATCH_KEYS.filter(titleKey => typeof (recovered.updates as any)?.[titleKey] === 'string' && (recovered.updates as any)[titleKey] !== '')
                .map(titleKey => '"' + (recovered.updates as any)[titleKey] + '"').join(', ');
              showFavoriteToast('다른 기기에서 이 곡이 먼저 변경되어 이 기기의 미저장 제목' + (heldValues ? '(' + heldValues + ')' : '') + '을 자동으로 저장하지 않고 보류했습니다. 서버의 최신 내용을 표시하며, 제목을 새로 확정하면 그 값으로 저장됩니다.', 10000);
            }
          }
        }
      }

      if (!isCurrentRequest()) return;
      popupOpenedSongIdRef.current = null;
      activeFavoriteEditorSongIdRef.current = null;
      favoriteEditorReadySongIdRef.current = null;
      nextSong = favoritesStore.applyRemoteMusicNoteTitlePreview(nextSong);
      setSelectedSong({ ...nextSong });
      // app353 — opening Detail proves the exact row already has this media. The list
      // patch below is only transient; route re-entry reloads the authoritative Catalog.
      // Promote only the bounded media fields into the existing local overlay so the
      // same stale Catalog cannot erase the thumbnail again.
      if (sourceId && user?.uid) {
        const mediaVersion = Math.max(
          Number(nextSong?.sunoShareUrlUpdatedAt || 0),
          Number(nextSong?.sunoCoverFetchedAt || 0),
          Number(getMusicNoteDetailSourceVersion(nextSong) || 0),
          1,
        );
        rememberMusicNoteMediaPreview(user.uid, {
          ...nextSong,
          id: sourceId,
          firestoreId: sourceId,
        }, mediaVersion);
      }
      // A catalog row can predate its detailed Suno metadata. Reuse the detail we just
      // loaded rather than fetching every list item or waiting for another server read.
      if (sourceId) syncFavoriteSunoCardMedia(sourceId, nextSong);
    } catch (error) {
      if (isCurrentRequest()) {
        console.warn("Music Note detail could not open:", error);
        void closeSelectedSong();
      }
    } finally {
      if (isCurrentRequest()) setIsFavoriteDetailOpening(false);
    }
  };

  const executeFavoriteMenuAction = (action: 'details' | 'select' | 'apply' | 'share' | 'sunoOpen' | 'sunoUrl' | 'sunoRemove' | 'favorite' | 'folder' | 'saveSharedNote' | 'delete' | 'restore' | 'permanentDelete' | 'selectAll' | 'clearSelection' | 'lock' | 'unlock' | 'lockSelected' | 'unlockSelected' | 'shareSelected' | 'favoriteSelected' | 'unfavoriteSelected' | 'folderSelected' | 'deleteSelected' | 'restoreSelected' | 'permanentDeleteSelected', song: any) => {
    setActiveFavoriteMenuId(null);

    if (isMusicNoteSharedView && !user?.uid && ['details', 'apply', 'saveSharedNote'].includes(action)) {
      requestMusicNoteLogin();
      return;
    }

    if (action === 'details') {
      void openFavoriteDetail(song);
      return;
    }

    if (action === 'select') {
      enterFavoriteSelectionMode(song);
      return;
    }

    if (action === 'selectAll') {
      selectAllVisibleFavorites();
      return;
    }

    if (action === 'clearSelection') {
      exitSelectionMode();
      return;
    }

    if (action === 'lock') {
      if (!isMusicNoteCardLocked(song)) handleToggleLock(song);
      return;
    }

    if (action === 'unlock') {
      if (isMusicNoteCardLocked(song)) handleToggleLock(song);
      return;
    }

    if (action === 'lockSelected') {
      activeFavoriteSource.filter((item) => selectedSongIds.includes(item.id)).forEach((item) => updateMusicNoteCardStateForSong(item, { locked: true }));
      exitSelectionMode();
      return;
    }

    if (action === 'unlockSelected') {
      activeFavoriteSource.filter((item) => selectedSongIds.includes(item.id)).forEach((item) => updateMusicNoteCardStateForSong(item, { locked: false }));
      exitSelectionMode();
      return;
    }

    if (action === 'shareSelected') {
      shareSelectedFavoriteSongs();
      return;
    }

    if (action === 'favoriteSelected') {
      onHover({ id: 'favorites-already-saved', label: '즐겨찾기', description: '선택한 곡은 이미 보관함에 저장되어 있습니다.', _ts: Date.now() });
      setActiveFavoriteMenuId(null);
      return;
    }

    if (action === 'unfavoriteSelected') {
      activeFavoriteSource.filter(item => selectedSongIds.includes(item.id) && !isMusicNoteCardLocked(item)).forEach(item => toggleFavorite(item));
      exitSelectionMode();
      return;
    }

    if (action === 'folderSelected') {
      openMusicNoteFolderPicker(selectedSongIds, musicNoteViewMode === 'sharedNote' ? 'sharedNote' : 'myNote');
      return;
    }

    if (action === 'deleteSelected') {
      const targets = activeFavoriteSource.filter(item => selectedSongIds.includes(item.id) && !isMusicNoteCardLocked(item));
      openMusicNoteDeleteDialog(targets, 'selection');
      return;
    }

    if (action === 'restoreSelected') {
      handleSelectionRestoreFromTrash();
      return;
    }

    if (action === 'permanentDeleteSelected') {
      handleSelectionPermanentDeleteFromTrash();
      return;
    }

    if (action === 'apply') {
      void applyStoredRecipeToNext(song);
      return;
    }

    if (action === 'share') {
      void hydrateCatalogFavorite(song).then((hydrated) => shareFavoriteSong(hydrated));
      return;
    }

    if (action === 'sunoOpen') {
      openFavoriteSunoUrl(song);
      return;
    }

    if (action === 'sunoUrl') {
      openFavoriteSunoUrlEditor(song);
      return;
    }

    if (action === 'sunoRemove') {
      removeFavoriteSunoShareUrl(song);
      return;
    }

    if (action === 'favorite') {
      toggleFavorite(song);
      return;
    }

    if (action === 'folder') {
      openMusicNoteFolderPicker([song.id], musicNoteViewMode === 'sharedNote' ? 'sharedNote' : 'myNote');
      return;
    }

    if (action === 'saveSharedNote') {
      saveSharedMusicNoteToSharedNote(song);
      return;
    }

    if (action === 'restore') {
      restoreSongsFromFavoriteTrash([getFavoriteDocumentId(song)]);
      return;
    }

    if (action === 'permanentDelete') {
      openMusicNoteDeleteDialog([song], 'none', true);
      return;
    }

    if (action === 'delete') {
      if (isMusicNoteCardLocked(song)) {
        forceDeleteUnlockedFavoriteIfNeeded(song);
      } else {
        openMusicNoteDeleteDialog([song]);
      }
    }
  };

  const renderFavoriteKeywordChips = (song: any) => {
    const entries: Array<{ type: string; value: string; displayLabel?: string }> = [
      ...getSongGenreValues(song).map((value: string) => ({ type: 'genre', value, displayLabel: value })),
      ...getSongMoodValues(song).map((value: string) => ({ type: 'mood', value })),
      ...getSongThemeValues(song).map((value: string) => ({ type: 'theme', value })),
      ...(getSongSituationSummary(song) ? [{ type: 'situation', value: getSongSituationSummary(song) }] : []),
      ...getSongStyleValues(song).map((value: string) => ({ type: 'style', value })),
      ...getSongInstrumentSoundValues(song).map((value: string) => ({ type: 'sound', value })),
    ];

    if (song.appliedKeywords?.vocalType) {
      entries.push({ type: 'vocal', value: song.appliedKeywords.vocalType });
    }

    return entries.map((entry) => {
      const meta = getKeywordMeta(entry.value);
      return (
        <span
          key={`${entry.type}-${entry.value}`}
          onClick={(event) => {
            if (isSelectionMode) return;
            event.stopPropagation();
            onHover({
              id: `favorite-${entry.type}-${entry.value}`,
              label: entry.value,
              labelKo: meta?.labelKo,
              description: meta?.descriptionKo || meta?.description || `${entry.value} 키워드입니다.`,
              _ts: Date.now(),
            });
          }}
          className="soridraw-musicnote-keyword-chip inline-flex h-5 shrink-0 items-center rounded-md bg-white/[0.075] px-2 text-[9px] leading-none text-white/58 whitespace-nowrap cursor-pointer transition-colors hover:bg-white/[0.11] hover:text-white/78"
        >
          #{entry.displayLabel || meta?.labelKo || entry.value}
        </span>
      );
    });
  };

  const normalizedSearchQuery = deferredSearchQuery.trim().toLowerCase();
  const songMatchesMusicNoteSearch = (song: any, queryText = normalizedSearchQuery) => {
    if (!queryText) return true;
    return matchesStoredSongSearch(song, queryText, () => [
      getSongGenreValues(song),
      getSongMoodValues(song),
      getSongThemeValues(song),
      getSongSituationSummary(song),
      getSongStyleValues(song),
      getSongInstrumentSoundValues(song),
    ]);
  };

  const songMatchesMusicNoteFilters = (song: any) => {
    if (isMusicNoteSharedView) return true;
    if (isFavoriteSoftRemoved(song)) return false;
    const matchesColor = favoriteColorFilter === 'all' || getFavoriteColorValue(song) === favoriteColorFilter;
    const isTrashed = isFavoriteInTrash(song);
    const matchesTrashState = favoriteTrashView
      ? musicNoteViewMode === 'noteSpace' && isTrashed
      : !isTrashed;
    const matchesListFilter = musicNoteListFilter === 'liked' ? isMusicNoteCardLiked(song)
      : musicNoteListFilter === 'locked' ? isMusicNoteCardLocked(song)
      : musicNoteListFilter === 'public'
        ? (explorePublicationStateBySongId[getFavoriteDocumentId(song)]?.status === 'public'
          || (!explorePublicationStateBySongId[getFavoriteDocumentId(song)] && song?.isPublic === true))
      : musicNoteListFilter === 'url' ? Boolean(getFavoriteSunoShareUrl(song))
      : true;
    const isSharedNoteOnly = isSharedMusicNoteItem(song);
    const matchesFolder = musicNoteViewMode === 'noteSpace'
      ? !isSharedNoteOnly
      : musicNoteViewMode === 'myNote'
        ? !isSharedNoteOnly && getMyNoteFolderIdsFromSong(song).includes(selectedMyNoteFolderId)
        : isSharedNoteOnly && getMusicNoteFolderIdFromSong(song, 'sharedNote') === selectedSharedNoteFolderId;
    return matchesColor && matchesTrashState && matchesFolder && matchesListFilter;
  };

  const localSearchMatchCount = baseFavoriteSource.filter(song => {
    if (isMusicNoteSharedView) return true;
    return songMatchesMusicNoteSearch(song) && songMatchesMusicNoteFilters(song);
  }).length;

  const filteredFavoriteBase = activeFavoriteSource.filter(song => {
    if (isMusicNoteSharedView) return true;
    return songMatchesMusicNoteSearch(song) && songMatchesMusicNoteFilters(song);
  });

  // One pass: preserve the first song with each canonical duplicate key.
  // Avoid a nested list.findIndex for every shared-note card as the catalog
  // grows. This is local-only; it does not read/write Firebase or change sort.
  const seenSharedNoteDuplicateKeys = new Set<string>();
  const dedupedFilteredFavorites = musicNoteViewMode === 'sharedNote' && !isMusicNoteSharedView
    ? filteredFavoriteBase.filter((song) => {
        const key = getMusicNoteDuplicateKey(song);
        if (seenSharedNoteDuplicateKeys.has(key)) return false;
        seenSharedNoteDuplicateKeys.add(key);
        return true;
      })
    : filteredFavoriteBase;

  const runFavoriteServerSearch = async () => {
    const rawSearch = searchQuery.trim();
    const normalized = rawSearch.toLowerCase();

    // 입력 중에는 기존처럼 캐시/현재 로드된 곡만 즉시 검색한다.
    // 서버 검색은 Enter를 눌렀고, 로컬 결과가 하나도 없을 때만 1회 보조 실행한다.
    if (!onServerSearchFavorites || isMusicNoteSharedView || !normalized || normalized.length < 2) return;
    if (localSearchMatchCount > 0 || serverSearchQueriesRef.current.has(normalized)) return;

    const runId = serverSearchRunIdRef.current + 1;
    serverSearchRunIdRef.current = runId;
    setIsServerSearchLoading(true);

    try {
      serverSearchQueriesRef.current.add(normalized);
      const results = await onServerSearchFavorites(rawSearch);
      if (serverSearchRunIdRef.current !== runId) return;
      setServerSearchFavorites((prev) => mergeMusicNoteSearchSource(prev, results || []));
    } finally {
      if (serverSearchRunIdRef.current === runId) setIsServerSearchLoading(false);
    }
  };

  useEffect(() => {
    writeMusicNoteSearchSession(searchQuery);
    if (!searchQuery.trim()) {
      setServerSearchFavorites([]);
      setIsServerSearchLoading(false);
    }
  }, [searchQuery]);

  const filteredFavorites = dedupedFilteredFavorites.sort((a, b) => {
    if (isMusicNoteSharedView) return 0;

    const compareId = String(a.firestoreId || a.id || '').localeCompare(String(b.firestoreId || b.id || ''));
    const compareCreatedAt = getTimestampMs(b.createdAtMs || b.createdAt) - getTimestampMs(a.createdAtMs || a.createdAt);
    return (musicNoteListFilter === 'oldest' ? -compareCreatedAt : compareCreatedAt) || compareId;
  });

  const canShowCachedMusicNoteMore = visibleCount < filteredFavorites.length;
  // 1036: Music Note mirrors Library full-catalog behavior. More is local-only.
  const shouldShowMusicNoteMoreButton = canShowCachedMusicNoteMore;

  const musicNoteFilterCount = musicNoteListFilter === 'all' ? 0 : 1;

  const musicNoteTabs = [
    { id: 'noteSpace' as const, label: '노트 스페이스', description: '내가 저장한 전체 뮤직노트입니다.' },
    { id: 'myNote' as const, label: '마이 노트', description: '개인 폴더별로 정리할 노트 공간입니다.' },
    { id: 'sharedNote' as const, label: '공유 노트', description: '공유받은 곡을 저장하고 조회 전용으로 관리할 공간입니다.' },
  ];

  const handleAddMusicNoteFolder = (mode: MusicNoteFolderMode) => {
    const folders = mode === 'sharedNote' ? sharedNoteFolders : myNoteFolders;
    if (folders.length >= 10) {
      showFavoriteToast('최대 개수까지 생성되었습니다.');
      return;
    }
    // A local-only draft; Cancel must never create or write a folder.
    setMusicNoteFolderDeleteArgs(null);
    setMusicNoteFolderRenameArgs({
      mode,
      folder: { id: '__new_folder_draft__', title: '새폴더', order: folders.length + 1 },
      newTitle: '새폴더',
      isCreate: true,
    });
  };

  const commitRenameMusicNoteFolder = async () => {
    if (!musicNoteFolderRenameArgs || !user?.uid) return;
    const { mode, folder, newTitle } = musicNoteFolderRenameArgs;
    if (folder.isDefault || folder.id === 'default') {
      showFavoriteToast('기본 폴더 이름은 변경할 수 없습니다.');
      return;
    }
    const trimmedTitle = newTitle.trim();
    if (!trimmedTitle) {
      showFavoriteToast('폴더 이름을 입력해주세요.');
      return;
    }
    if (trimmedTitle.length > 20) {
      showFavoriteToast('폴더 이름은 최대 20자까지 가능합니다.');
      return;
    }

    const folders = mode === 'sharedNote' ? sharedNoteFolders : myNoteFolders;
    if (musicNoteFolderRenameArgs.isCreate) {
      if (folderCreateBusyRef.current) return;
      if (folders.length >= 10) {
        showFavoriteToast('최대 개수까지 생성되었습니다.');
        return;
      }
      if (folders.some((item) => item.title === trimmedTitle)) {
        showFavoriteToast('같은 이름의 폴더가 이미 있습니다.');
        return;
      }
      folderCreateBusyRef.current = true;
      const now = Date.now();
      const nextFolder: MusicNoteFolder = {
        id: `note-${mode}-${now}`,
        title: trimmedTitle,
        order: folders.length + 1,
        createdAt: now,
        updatedAt: now,
      };
      const nextFolders = [...folders, nextFolder];
      try {
        newlyCreatedMusicNoteFolderRevealRef.current = { mode, id: nextFolder.id };
        if (mode === 'sharedNote') {
          setSharedNoteFolders(nextFolders);
          setSelectedSharedNoteFolderId(nextFolder.id);
        } else {
          setMyNoteFolders(nextFolders);
          setSelectedMyNoteFolderId(nextFolder.id);
        }
        await persistMusicNoteFolders(mode, nextFolders);
        closeMusicNoteFolderEditor();
        showFavoriteToast('폴더를 추가했습니다.');
      } catch (error) {
        console.error('add music note folder failed:', error);
        showFavoriteToast('폴더 추가에 실패했습니다.');
      } finally {
        folderCreateBusyRef.current = false;
      }
      return;
    }
    if (folders.some((item) => item.id !== folder.id && item.title === trimmedTitle)) {
      showFavoriteToast('같은 이름의 폴더가 이미 있습니다.');
      return;
    }

    const nextFolders = folders.map((item) => item.id === folder.id
      ? { ...item, title: trimmedTitle, updatedAt: Date.now() }
      : item
    );

    if (mode === 'sharedNote') setSharedNoteFolders(nextFolders);
    else setMyNoteFolders(nextFolders);

    try {
      // app293 — folder ID + structure is the canonical membership/title pair.
      // Legacy per-song title copies remain untouched for backward readability,
      // so rename is one structure write instead of rewriting every song.
      await persistMusicNoteFolders(mode, nextFolders);
      closeMusicNoteFolderEditor();
      showFavoriteToast('폴더 이름이 변경되었습니다.');
    } catch (error) {
      console.error('rename music note folder failed:', error);
      showFavoriteToast('폴더 이름 변경에 실패했습니다.');
    }
  };

  const commitDeleteMusicNoteFolder = async ({ mode, folder }: { mode: MusicNoteFolderMode; folder: MusicNoteFolder }) => {
    if (!user?.uid || folderDeleteBusyRef.current) return;
    if (folder.isDefault || folder.id === 'default') {
      showFavoriteToast('기본 폴더는 삭제할 수 없습니다.');
      return;
    }

    const folders = mode === 'sharedNote' ? sharedNoteFolders : myNoteFolders;
    const nextFolders = normalizeMusicNoteFolders(
      folders.filter((item) => item.id !== folder.id).map((item, index) => ({ ...item, order: index + 1, updatedAt: Date.now() })),
      mode === 'sharedNote' ? DEFAULT_SHARED_NOTE_FOLDERS : DEFAULT_MY_NOTE_FOLDERS
    );

    folderDeleteBusyRef.current = true;
    if (mode === 'sharedNote') {
      setSharedNoteFolders(nextFolders);
      if (selectedSharedNoteFolderId === folder.id) setSelectedSharedNoteFolderId('default');
    } else {
      setMyNoteFolders(nextFolders);
      if (selectedMyNoteFolderId === folder.id) setSelectedMyNoteFolderId('default');
    }

    try {
      await persistMusicNoteFolders(mode, nextFolders, { immediate: true });
      if (mode === 'myNote') {
        const patches = favorites.flatMap((song) => {
          const existing = getMyNoteFolderIdsFromSong(song);
          if (!existing.includes(folder.id)) return [];
          const remaining = existing.filter(id => id !== folder.id);
          // Default-folder fallback only when the last shortcut is deleted.
          const nextIds = remaining.length > 0 ? remaining : ['default'];
          const id = getFavoriteDocumentId(song);
          return id ? [{ id, updates: buildMyNoteFolderMembershipPatch(nextIds, nextFolders) }] : [];
        });
        await commitMusicNoteIndividualFolderPatches(patches, 'folder-delete');
        patchMusicNoteIndividualFolderChangesLocally(patches);
      } else {
        const affectedSongs = favorites.filter((song) => getMusicNoteFolderIdFromSong(song, mode) === folder.id);
        const fallbackUpdates = { sharedNoteFolderId: 'default', sharedNoteFolderTitle: '기본', sharedNoteFolderUpdatedAt: Date.now() };
        const affectedIds = affectedSongs.map((song) => song.id);
        await commitMusicNoteFolderUpdates(affectedIds, fallbackUpdates, 'folder-delete');
        // Same-device signals do not reread Firestore, so patch this device now.
        patchMusicNoteFolderMoveLocally(affectedIds, fallbackUpdates);
      }
      setMusicNoteFolderDeleteArgs(null);
      closeMusicNoteFolderEditor();
      showFavoriteToast('폴더를 삭제했습니다. 곡은 기본 폴더로 이동했습니다.');
    } catch (error) {
      console.error('delete music note folder failed:', error);
      showFavoriteToast('폴더 삭제에 실패했습니다.');
    } finally {
      folderDeleteBusyRef.current = false;
    }
  };

  const FOLDER_REORDER_LONG_PRESS_MS = 700;
  const FOLDER_REORDER_RIGHT_TRIGGER_RATIO = 0.62;
  const FOLDER_REORDER_LEFT_TRIGGER_RATIO = 0.42;

  const getMusicNoteFolderDragKey = (mode: MusicNoteFolderMode, folderId: string) => `${mode}:${folderId}`;

  const getMusicNoteFoldersByMode = (mode: MusicNoteFolderMode) => (
    mode === 'sharedNote' ? sharedNoteFoldersRef.current : myNoteFoldersRef.current
  );

  const setMusicNoteFoldersByMode = (mode: MusicNoteFolderMode, folders: MusicNoteFolder[]) => {
    if (mode === 'sharedNote') {
      sharedNoteFoldersRef.current = folders;
      setSharedNoteFolders(folders);
    } else {
      myNoteFoldersRef.current = folders;
      setMyNoteFolders(folders);
    }
  };

  const autoScrollMusicNoteFolderBar = (mode: MusicNoteFolderMode, clientX: number) => {
    const container = musicNoteFolderBarRefs.current[mode];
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

  const reorderMusicNoteFoldersByPointer = (mode: MusicNoteFolderMode, folderId: string, clientX: number) => {
    const folders = getMusicNoteFoldersByMode(mode);
    const draggedFolder = folders.find((folder) => folder.id === folderId);
    if (!draggedFolder || draggedFolder.isDefault || draggedFolder.id === 'default') return;

    const defaultFolders = folders.filter((folder) => folder.isDefault || folder.id === 'default');
    const movableFolders = folders.filter((folder) => !(folder.isDefault || folder.id === 'default'));
    const currentIndex = movableFolders.findIndex((folder) => folder.id === folderId);
    if (currentIndex < 0) return;

    const centers = movableFolders
      .map((folder, index) => {
        const element = musicNoteFolderButtonRefs.current[getMusicNoteFolderDragKey(mode, folder.id)];
        const rect = element?.getBoundingClientRect();
        return rect ? { id: folder.id, index, center: rect.left + rect.width / 2 } : null;
      })
      .filter(Boolean) as Array<{ id: string; index: number; center: number }>;

    if (centers.length <= 1) return;

    const currentCenter = centers.find((item) => item.id === folderId)?.center;
    if (!Number.isFinite(currentCenter)) return;

    let targetIndex = currentIndex;
    const nextCenter = centers[currentIndex + 1]?.center;
    const previousCenter = centers[currentIndex - 1]?.center;

    if (nextCenter !== undefined && clientX > currentCenter! + (nextCenter - currentCenter!) * FOLDER_REORDER_RIGHT_TRIGGER_RATIO) {
      targetIndex = currentIndex + 1;
    } else if (previousCenter !== undefined && clientX < currentCenter! - (currentCenter! - previousCenter) * FOLDER_REORDER_LEFT_TRIGGER_RATIO) {
      targetIndex = currentIndex - 1;
    }

    if (targetIndex === currentIndex) return;

    const nextMovable = [...movableFolders];
    const [moving] = nextMovable.splice(currentIndex, 1);
    nextMovable.splice(targetIndex, 0, moving);

    const nextFolders = [...defaultFolders, ...nextMovable].map((folder, index) => ({
      ...folder,
      order: index + 1,
      updatedAt: Date.now(),
    }));
    setMusicNoteFoldersByMode(mode, nextFolders);
  };

  const handleMusicNoteFolderPointerDown = (
    event: React.PointerEvent<HTMLButtonElement>,
    mode: MusicNoteFolderMode,
    folder: MusicNoteFolder,
  ) => {
    if (folder.isDefault || folder.id === 'default') return;
    if (event.button !== undefined && event.button !== 0) return;

    if (musicNoteFolderPressTimerRef.current) window.clearTimeout(musicNoteFolderPressTimerRef.current);
    const pointerId = event.pointerId;
    const startX = event.clientX;
    const startY = event.clientY;
    const target = event.currentTarget;
    musicNoteFolderDragRef.current = { mode, folderId: folder.id, pointerId, startX, startY, active: false, moved: false, originalIds: getMusicNoteFoldersByMode(mode).map(item => item.id).join('|'), target };

    musicNoteFolderPressTimerRef.current = window.setTimeout(() => {
      const drag = musicNoteFolderDragRef.current;
      if (!drag || drag.pointerId !== pointerId || drag.folderId !== folder.id || drag.mode !== mode) return;
      drag.active = true;
      setMusicNoteFolderDragging({ mode, folderId: folder.id });
      document.body.classList.add('soridraw-folder-dragging');
      const handleWindowPointerMove = (nativeEvent: PointerEvent) => {
        const currentDrag = musicNoteFolderDragRef.current;
        if (!currentDrag?.active || currentDrag.pointerId !== pointerId) return;
        if (nativeEvent.pointerType === 'touch') return;
        nativeEvent.preventDefault();
        if (Math.abs(nativeEvent.clientX - currentDrag.startX) <= 8) return;
        currentDrag.moved = true;
        autoScrollMusicNoteFolderBar(currentDrag.mode, nativeEvent.clientX);
        reorderMusicNoteFoldersByPointer(currentDrag.mode, currentDrag.folderId, nativeEvent.clientX);
      };
      const handleWindowTouchMove = (nativeEvent: TouchEvent) => {
        const currentDrag = musicNoteFolderDragRef.current;
        if (!currentDrag?.active || currentDrag.pointerId !== pointerId) return;
        const touch = nativeEvent.touches?.[0];
        if (!touch) return;
        nativeEvent.preventDefault();
        if (Math.abs(touch.clientX - currentDrag.startX) <= 8) return;
        currentDrag.moved = true;
        autoScrollMusicNoteFolderBar(currentDrag.mode, touch.clientX);
        reorderMusicNoteFoldersByPointer(currentDrag.mode, currentDrag.folderId, touch.clientX);
      };
      const handleWindowPointerEnd = (nativeEvent: PointerEvent) => {
        const currentDrag = musicNoteFolderDragRef.current;
        if (!currentDrag || currentDrag.pointerId !== pointerId) return;
        void finishMusicNoteFolderDrag(undefined, nativeEvent.type === 'pointercancel');
      };
      const handleWindowTouchEnd = (nativeEvent: TouchEvent) => {
        const currentDrag = musicNoteFolderDragRef.current;
        if (!currentDrag || currentDrag.pointerId !== pointerId) return;
        void finishMusicNoteFolderDrag(undefined, nativeEvent.type === 'touchcancel');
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
        // Ignore capture failures on older mobile browsers.
      }
    }, FOLDER_REORDER_LONG_PRESS_MS);
  };

  const handleMusicNoteFolderPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = musicNoteFolderDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const moved = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
    if (!drag.active && moved > 10) {
      if (musicNoteFolderPressTimerRef.current) window.clearTimeout(musicNoteFolderPressTimerRef.current);
      musicNoteFolderPressTimerRef.current = null;
      musicNoteFolderDragRef.current = null;
      return;
    }

    if (!drag.active) return;
    if (event.pointerType === 'touch') return;
    event.preventDefault();
    if (Math.abs(event.clientX - drag.startX) <= 8) return;
    drag.moved = true;
    // Keep the drag responsive while the cursor is still inside the original folder button.
    // Touch dragging is handled by the window-level touch listener so native scroll does not trap it.
    autoScrollMusicNoteFolderBar(drag.mode, event.clientX);
    reorderMusicNoteFoldersByPointer(drag.mode, drag.folderId, event.clientX);
  };

  const openMusicNoteFolderEditor = (mode: MusicNoteFolderMode, folder: MusicNoteFolder) => {
    if (folder.isDefault || folder.id === 'default') return;
    setMusicNoteFolderDeleteArgs(null);
    setMusicNoteFolderRenameArgs({ mode, folder, newTitle: folder.title });
  };

  const finishMusicNoteFolderDrag = async (event?: React.PointerEvent<HTMLButtonElement>, cancelled = false) => {
    if (musicNoteFolderPressTimerRef.current) window.clearTimeout(musicNoteFolderPressTimerRef.current);
    musicNoteFolderPressTimerRef.current = null;

    const drag = musicNoteFolderDragRef.current;
    musicNoteFolderDragRef.current = null;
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
      setMusicNoteFolderDragging(null);
      return;
    }

    const dragKey = getMusicNoteFolderDragKey(drag.mode, drag.folderId);
    musicNoteFolderSuppressClickRef.current = dragKey;
    window.setTimeout(() => {
      if (musicNoteFolderSuppressClickRef.current === dragKey) musicNoteFolderSuppressClickRef.current = null;
    }, 250);

    try {
      (event?.currentTarget || drag.target)?.releasePointerCapture?.(drag.pointerId);
    } catch {
      // Ignore release failures.
    }

    setMusicNoteFolderDragging(null);
    if (cancelled) {
      if (drag.moved) {
        const current = getMusicNoteFoldersByMode(drag.mode);
        const initialIds = drag.originalIds.split('|');
        const initialSet = new Set(initialIds);
        const restored = [
          ...initialIds.map(id => current.find(item => item.id === id)).filter((item): item is MusicNoteFolder => Boolean(item)),
          ...current.filter(item => !initialSet.has(item.id)),
        ].map((item, index) => ({ ...item, order: index + 1 }));
        setMusicNoteFoldersByMode(drag.mode, restored);
      }
      return;
    }
    if (!drag.moved) {
      const folder = getMusicNoteFoldersByMode(drag.mode).find(item => item.id === drag.folderId);
      if (folder) openMusicNoteFolderEditor(drag.mode, folder);
      return;
    }
    const currentIds = getMusicNoteFoldersByMode(drag.mode).map(item => item.id).join('|');
    if (currentIds === drag.originalIds) return;
    try {
      await persistMusicNoteFolders(drag.mode, getMusicNoteFoldersByMode(drag.mode));
      showFavoriteToast('폴더 순서를 변경했습니다.');
    } catch (error) {
      console.error('reorder music note folders failed:', error);
      showFavoriteToast('폴더 순서 저장에 실패했습니다.');
    }
  };

  const folderMouseScroll = useFolderStripMouseScroll(
    () => { void finishMusicNoteFolderDrag(undefined, true); },
    () => Boolean(musicNoteFolderDragRef.current?.active),
  );

  const closeMusicNoteFolderEditor = () => {
    if (musicNoteFolderEditHistoryRef.current && window.history.state?.favoritesOverlay === 'folder-edit') {
      window.history.back();
      return;
    }
    musicNoteFolderEditHistoryRef.current = false;
    setMusicNoteFolderRenameArgs(null);
    setMusicNoteFolderDeleteArgs(null);
  };

  useEffect(() => {
    if (!musicNoteFolderRenameArgs) return;
    // A dedicated history entry keeps Back/Escape within the folder editor.
    if (!musicNoteFolderEditHistoryRef.current) {
      window.history.pushState({ ...window.history.state, favoritesOverlay: 'folder-edit' }, '', window.location.href);
      musicNoteFolderEditHistoryRef.current = true;
    }

    const previousOverflow = document.body.style.overflow;
    const previousOverscroll = document.body.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'contain';

    const onBack = (event: PopStateEvent) => {
      if (!musicNoteFolderEditHistoryRef.current) return;
      musicNoteFolderEditHistoryRef.current = false;
      setMusicNoteFolderRenameArgs(null);
      setMusicNoteFolderDeleteArgs(null);
      // Prevent the page's existing Back handler from closing a song/selection.
      event.stopImmediatePropagation();
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      closeMusicNoteFolderEditor();
    };
    window.addEventListener('popstate', onBack, true);
    window.addEventListener('keydown', onEscape, true);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.overscrollBehavior = previousOverscroll;
      window.removeEventListener('popstate', onBack, true);
      window.removeEventListener('keydown', onEscape, true);
    };
  }, [Boolean(musicNoteFolderRenameArgs)]);

  const renderMusicNoteFolderBar = (mode: 'myNote' | 'sharedNote') => {
    const isShared = mode === 'sharedNote';
    const folders = isShared ? sharedNoteFolders : myNoteFolders;
    const selectedId = isShared ? selectedSharedNoteFolderId : selectedMyNoteFolderId;
    const setSelectedId = isShared ? setSelectedSharedNoteFolderId : setSelectedMyNoteFolderId;

    return (
      <div className="soridraw-musicnote-region-top mt-4 md:mt-5 space-y-3" data-selection-keep="true">
        <div className="soridraw-musicnote-folder-header flex min-h-7 items-center gap-2 px-2">
          <h3 className="soridraw-musicnote-folder-heading text-sm font-bold text-[#FFC1BC]/80 tracking-wide">
            {isShared ? '공유 받은 노트' : '나의 노트폴더'}
          </h3>
          <button
            type="button"
            onClick={() => handleAddMusicNoteFolder(mode)}
            aria-label={isShared ? '공유 받은 노트 폴더 추가' : '나의 노트폴더 추가'}
            className="soridraw-musicnote-folder-add inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-secondary)] p-0 text-white/55 shadow-btn transition-all hover:bg-white/5 hover:text-white"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="soridraw-folder-scroll-shell flex min-w-0 items-center gap-1">
        <button
          type="button"
          className="soridraw-folder-scroll-arrow shrink-0"
          aria-label="노트 폴더 왼쪽으로 이동"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            musicNoteFolderBarRefs.current[mode]?.scrollBy({ left: - 220, behavior: 'smooth' });
          }}
        ><span aria-hidden="true">◀</span></button>
        <div
          ref={(element) => { musicNoteFolderBarRefs.current[mode] = element; }}
          {...folderMouseScroll}
          className="soridraw-folder-drag-scrollbar min-w-0 flex-1 flex items-center gap-2 overflow-x-auto hide-scrollbar px-2 pb-2"
        >
          {folders.map((folder) => {
            const dragKey = getMusicNoteFolderDragKey(mode, folder.id);
            const isDraggingFolder = musicNoteFolderDragging?.mode === mode && musicNoteFolderDragging.folderId === folder.id;
            const isDefaultFolder = folder.isDefault || folder.id === 'default';
            return (
              <button
                key={folder.id}
                ref={(element) => { musicNoteFolderButtonRefs.current[dragKey] = element; }}
                type="button"
                onPointerDown={(event) => handleMusicNoteFolderPointerDown(event, mode, folder)}
                onPointerMove={handleMusicNoteFolderPointerMove}
                onPointerUp={finishMusicNoteFolderDrag}
                onPointerCancel={(event) => { void finishMusicNoteFolderDrag(event, true); }}
                onClick={() => {
                  if (musicNoteFolderSuppressClickRef.current === dragKey) return;
                  setSelectedId(folder.id);
                  setMobileNoteEditKey(isDefaultFolder ? null : dragKey);
                  resetVisibleCount();
                  exitSelectionMode('ui');
                }}
                aria-pressed={selectedId === folder.id}
                data-active={selectedId === folder.id ? 'true' : 'false'}
                data-mobile-edit-armed={mobileNoteEditKey === dragKey && selectedId === folder.id ? 'true' : 'false'}
                className={cn(
                  'soridraw-musicnote-folder-button shrink-0 px-4 py-2 rounded-xl text-sm font-bold transition-all border select-none inline-flex items-center gap-1.5',
                  !isDefaultFolder && 'cursor-grab active:cursor-grabbing touch-pan-x',
                  isDefaultFolder && 'touch-pan-x',
                  isDraggingFolder && 'soridraw-folder-drag-active touch-none z-10',
                  selectedId === folder.id
                    ? 'bg-[#FF7A72] text-white border-[#FF7A72]/55 shadow-lg'
                    : 'bg-[var(--bg-secondary)] border-white/10 text-white/70 hover:bg-white/5 hover:text-white'
                )}
              >
                {isShared && <Share2 className="w-3.5 h-3.5 shrink-0" />}
                <span>{folder.title}</span>
                {!isDefaultFolder && (
                  <span
                    className="soridraw-folder-hover-edit"
                    title="폴더 편집"
                    onPointerDown={(event) => event.stopPropagation()}
                    onPointerUp={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      openMusicNoteFolderEditor(mode, folder);
                    }}
                  >
                    <Edit2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className="soridraw-folder-scroll-arrow shrink-0"
          aria-label="노트 폴더 오른쪽으로 이동"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            musicNoteFolderBarRefs.current[mode]?.scrollBy({ left: 220, behavior: 'smooth' });
          }}
        ><span aria-hidden="true">▶</span></button>
        </div>
      </div>
    );
  };

  const renderMusicNotePendingView = (mode: 'myNote' | 'sharedNote') => {
    const isShared = mode === 'sharedNote';
    return (
      <>
        {renderMusicNoteFolderBar(mode)}
        <div className="mt-2 md:mt-3 min-h-[34vh] rounded-3xl border border-black/20 bg-[var(--card-bg)] p-8 text-center shadow-[var(--shadow-md)]">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.035] text-[#FFC1BC]">
            {isShared ? <Share2 className="h-6 w-6" /> : <FolderOutput className="h-6 w-6" />}
          </div>
          <h3 className="mt-5 text-xl font-black text-white">{isShared ? '공유 노트' : '마이 노트'}</h3>
          <p className="mx-auto mt-2 max-w-[520px] text-sm leading-6 text-white/48">
            {isShared
              ? '공유받은 뮤직노트를 저장하고 조회 전용으로 관리하는 공간입니다. 다음 단계에서 공유 저장과 읽기 전용 상세 화면을 연결합니다.'
              : '내 뮤직노트를 개인 폴더로 정리하는 공간입니다. 다음 단계에서 폴더 생성과 곡 저장 기능을 연결합니다.'}
          </p>
        </div>
      </>
    );
  };

  const musicNotePageHeader = (
    <motion.div
      initial={false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0 }}
      className={cn(
        "flex flex-row items-center flex-nowrap justify-between gap-2 md:gap-3",
        studioWorkspaceHeroHost
          ? "soridraw-studio-result-masthead soridraw-studio-result-masthead--music-note"
          : "soridraw-musicnote-page-header soridraw-workspace-ported-header mb-4 md:mb-5 translate-y-2 md:translate-y-3"
      )}
    >
      <div className="min-w-0">
        <div className={cn("soridraw-page-title-hover relative inline-flex max-w-full", studioWorkspaceHeroHost && "soridraw-studio-result-masthead-title")}> 
          <h1
            className={cn("whitespace-nowrap text-3xl md:text-5xl font-black leading-none tracking-tight text-white", isMusicNoteSharedView ? "font-sans" : "font-display")}
            title={isMusicNoteSharedView ? 'SORIDRAW에서 누군가 만든 멋진 곡입니다.' : '저장한 곡을 편집하고, 다음 곡에 적용합니다.'}
          >
            {isMusicNoteSharedView ? (
              <span>공유 <span className="text-[#FF7A72]">뮤직노트</span></span>
            ) : (
              <span>Music <span className="text-[#FF7A72]">Note</span></span>
            )}
          </h1>
          <div className="soridraw-page-title-description" role="tooltip">
            {isMusicNoteSharedView ? 'SORIDRAW에서 누군가 만든 멋진 곡입니다.' : '저장한 곡을 편집하고, 다음 곡에 적용합니다.'}
          </div>
        </div>
        {!isMusicNoteSharedView && <CacheDiagnosticBadge domain="musicNote" className="mt-1.5" />}
      </div>
    </motion.div>
  );

  // The App startup gate is authoritative even when an older local list is
  // nonempty. Do not flash old saved songs before the current Catalog arrives.
  const musicNotePreparing = (!isMusicNoteSharedView && isFavoritesLoading) || sharedMusicNoteLoading;
  const isMusicNoteEmbedded = window.location.pathname === '/studio' || Boolean(studioWorkspaceHeroHost);

  return (
    <div 
      ref={musicNotePageRootRef}
      style={musicNotePreparing ? { minHeight: isMusicNoteEmbedded ? 320 : '100vh' } : undefined}
      className={cn(
        "soridraw-responsive-content-page soridraw-musicnote-theme soridraw-musicnote-page-shell mx-auto w-full max-w-[1548px] px-4 md:px-6 pt-24 pb-12 font-sans relative",
        isSelectionMode ? "select-none" : ""
      )}
      onClickCapture={(e) => {
        const target = e.target as HTMLElement;

        const isSelectionActionTarget = Boolean(target.closest('[data-selection-action-bar="true"], [data-more-menu-panel="true"]'));

        const isMoreMenuButtonTarget = Boolean(target.closest('[data-more-menu-button="true"]'));

        if (activeFavoriteMenuId && !target.closest('[data-more-menu-panel="true"]') && !isMoreMenuButtonTarget) {
          setActiveFavoriteMenuId(null);
          setFavoriteContextMenuPosition(null);
          if (!target.closest('[data-selection-action-bar="true"], [data-floating-menu="true"]')) {
            e.preventDefault();
            e.stopPropagation();
            return;
          }
        }

        if (isSelectionMode && isSelectionActionTarget) return;

        if (isSelectionMode && consumeSelectionDragClick(e)) return;

        if (!isSelectionMode) return;
        if (target.closest('[data-selection-keep="true"]')) return;
        exitSelectionMode('history');
      }}
    >
      <style>{`
        .favorite-keyword-strip,
        .favorite-title-strip {
          scrollbar-width: none;
          -ms-overflow-style: none;
          -webkit-overflow-scrolling: touch;
          touch-action: pan-x pan-y;
          cursor: grab;
          user-select: none;
        }
        .favorite-keyword-strip:active,
        .favorite-title-strip:active { cursor: grabbing; }
        .favorite-keyword-strip::-webkit-scrollbar,
        .favorite-title-strip::-webkit-scrollbar { display: none; }
        .favorite-mobile-title-strip {
          scrollbar-width: none;
          -ms-overflow-style: none;
          -webkit-overflow-scrolling: touch;
          touch-action: pan-x pan-y;
          cursor: grab;
        }
        .favorite-mobile-title-strip:active { cursor: grabbing; }
        .favorite-mobile-title-strip::-webkit-scrollbar { display: none; }
        /* Flat, stationary glyph controls outside the existing draggable strip. */
        .soridraw-musicnote-keyword-scroll {
          position: relative;
          min-width: 0;
          flex: 1 1 auto;
          max-width: min(100%, 680px);
        }
        :root body #root .soridraw-app-root .soridraw-musicnote-theme.soridraw-responsive-content-page
        .soridraw-musicnote-keyword-scroll > .soridraw-musicnote-song-keywords {
          width: 100% !important;
          max-width: 100% !important;
          padding-left: 17px !important;
          padding-right: 17px !important;
        }
        .soridraw-musicnote-keyword-nav,
        .soridraw-musicnote-keyword-nav:active {
          position: absolute;
          inset-block: 0;
          top: 0 !important;
          bottom: 0 !important;
          z-index: 2;
          display: flex;
          align-items: center;
          justify-content: center;
          width: 17px;
          height: 100% !important;
          min-height: 0 !important;
          margin: 0 !important;
          padding: 0 !important;
          transform: none !important;
          translate: none !important;
          border: 0 !important;
          border-radius: 0 !important;
          outline: 0;
          box-shadow: none !important;
          background: transparent !important;
          background-image: none !important;
          color: #fff !important;
          font-size: 9px;
          line-height: 1;
          cursor: pointer;
          touch-action: none;
          user-select: none;
        }
        .soridraw-musicnote-keyword-nav:hover,
        .soridraw-musicnote-keyword-nav:active { color: #fff !important; }
        .soridraw-musicnote-keyword-nav:focus-visible { outline: 1px solid #ff7a72; }
        .soridraw-musicnote-keyword-nav[hidden] { display: none !important; }
        .soridraw-musicnote-keyword-nav--left { left: 0; }
        .soridraw-musicnote-keyword-nav--right { right: 0; }
        @media (min-width: 768px) and (hover: hover) and (pointer: fine) {
          .soridraw-musicnote-keyword-nav { opacity: 0; pointer-events: none; }
          .soridraw-musicnote-keyword-scroll:hover .soridraw-musicnote-keyword-nav:not([hidden]),
          .soridraw-musicnote-keyword-scroll:focus-within .soridraw-musicnote-keyword-nav:not([hidden]) {
            opacity: 1;
            pointer-events: auto;
          }
        }
        /* Music Note song-list mobile mode is determined by the actual page/pane,
           not merely the window width. Keep state icons and title visible. */
        @media (max-width: 767px) {
          .soridraw-musicnote-keyword-scroll { display: none !important; }
        }
        :root body #root .soridraw-app-root
        .soridraw-musicnote-theme.soridraw-responsive-content-page[data-soridraw-responsive-mode="mobile"]
        .soridraw-musicnote-keyword-scroll,
        :root body #root .soridraw-app-root
        .soridraw-studio-result-pane[data-pane-mode="mobile"]
        .soridraw-musicnote-theme .soridraw-musicnote-keyword-scroll {
          display: none !important;
        }

        /* One visual song-card baseline for PC/tablet/mobile and split resizing.
           Previous pane-mode and page-mode rules competed on fonts and spacing;
           retain the 88px rows and 50x64 covers, only the available text width
           changes. The keyword strip remains a separate visibility exception. */
        :root body #root .soridraw-app-root
        .soridraw-musicnote-theme.soridraw-responsive-content-page
        .soridraw-musicnote-song-card .soridraw-musicnote-song-row {
          height: 88px !important;
          min-height: 88px !important;
          max-height: 88px !important;
          padding: 12px 10px !important;
          gap: 10px !important;
        }
        :root body #root .soridraw-app-root
        .soridraw-musicnote-theme.soridraw-responsive-content-page
        .soridraw-musicnote-song-card .soridraw-musicnote-song-media {
          width: 50px !important;
          min-width: 50px !important;
          max-width: 50px !important;
          height: 64px !important;
          min-height: 64px !important;
          max-height: 64px !important;
          flex: 0 0 50px !important;
          border-radius: 12px !important;
        }
        :root body #root .soridraw-app-root
        .soridraw-musicnote-theme.soridraw-responsive-content-page
        .soridraw-musicnote-song-card .soridraw-musicnote-song-media > svg {
          width: 24px !important;
          height: 24px !important;
        }
        :root body #root .soridraw-app-root
        .soridraw-musicnote-theme.soridraw-responsive-content-page
        .soridraw-musicnote-song-card .soridraw-musicnote-song-copy {
          padding-left: 4px !important;
          padding-right: 4px !important;
        }
        :root body #root .soridraw-app-root
        .soridraw-musicnote-theme.soridraw-responsive-content-page
        .soridraw-musicnote-song-card .soridraw-musicnote-song-meta {
          gap: 8px !important;
          padding-right: 64px;
        }
        :root body #root .soridraw-app-root
        .soridraw-musicnote-theme.soridraw-responsive-content-page
        .soridraw-musicnote-song-card .soridraw-musicnote-song-genre {
          font-size: 12px !important;
          line-height: 1.1 !important;
        }
        :root body #root .soridraw-app-root
        .soridraw-musicnote-theme.soridraw-responsive-content-page
        .soridraw-musicnote-song-card .soridraw-musicnote-song-title {
          margin-top: 5px !important;
          font-size: 15px !important;
          line-height: 1.12 !important;
        }
        :root body #root .soridraw-app-root
        .soridraw-musicnote-theme.soridraw-responsive-content-page
        .soridraw-musicnote-song-card .soridraw-musicnote-song-creator {
          font-size: 10px !important;
          line-height: 1 !important;
        }
        :root body #root .soridraw-app-root
        .soridraw-musicnote-theme.soridraw-responsive-content-page
        .soridraw-musicnote-song-card .soridraw-musicnote-song-state-actions {
          gap: 5px !important;
        }

        /* Stable mobile-reference anchors, independent of the copy's width. */
        :root body #root .soridraw-app-root
        .soridraw-musicnote-theme.soridraw-responsive-content-page
        .soridraw-musicnote-song-card .soridraw-musicnote-song-date {
          position: absolute !important;
          top: 10px !important;
          right: 44px !important;
          margin: 0 !important;
          font-size: 9px !important;
          line-height: 1 !important;
          white-space: nowrap !important;
          pointer-events: none;
        }
        :root body #root .soridraw-app-root
        .soridraw-musicnote-theme.soridraw-responsive-content-page
        .soridraw-musicnote-song-card .soridraw-musicnote-song-actions {
          position: absolute !important;
          top: 2px !important;
          right: 4px !important;
          gap: 2px !important;
          z-index: 1;
        }
        :root body #root .soridraw-app-root
        .soridraw-musicnote-theme.soridraw-responsive-content-page
        .soridraw-musicnote-song-card .soridraw-musicnote-song-actions > div > button {
          width: 32px !important;
          height: 32px !important;
        }
      `}</style>
      {!musicNotePreparing && (
      <>
      {studioWorkspaceHeroHost
        ? createPortal(musicNotePageHeader, studioWorkspaceHeroHost)
        : musicNotePageHeader}

      {!isMusicNoteSharedView && (
      <div className="soridraw-musicnote-region-top soridraw-stable-mode-viewport flex items-center gap-2 max-w-full whitespace-nowrap" data-selection-keep="true">
        <div className="soridraw-musicnote-mode-tabs grid grid-cols-3 gap-0 p-1 bg-white/5 backdrop-blur-md rounded-2xl border border-black/20 w-full max-w-[480px] shadow-[var(--shadow-md)]">
          {musicNoteTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMusicNoteViewMode(tab.id);

                setMusicNoteListFilter((current) => current === 'trash' ? 'all' : current);
                resetVisibleCount();
                exitSelectionMode('ui');
              }}
              onMouseEnter={() => onHover({ id: `music-note-tab-${tab.id}`, label: tab.label, description: tab.description, _ts: Date.now() })}
              onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
              onTouchStart={() => onLongPressStart({ id: `music-note-tab-${tab.id}`, label: tab.label, description: tab.description })}
              onTouchEnd={onLongPressEnd}
              aria-pressed={musicNoteViewMode === tab.id}
              data-active={musicNoteViewMode === tab.id ? 'true' : 'false'}
              onPointerEnter={(event) => {
                if (event.pointerType === 'pen' || event.pointerType === 'mouse') event.currentTarget.dataset.soridrawPointerHover = 'true';
              }}
              onPointerLeave={(event) => { delete event.currentTarget.dataset.soridrawPointerHover; }}
              onPointerDown={(event) => { delete event.currentTarget.dataset.soridrawPointerHover; }}
              className={cn(
                'soridraw-musicnote-mode-tab min-w-0 whitespace-nowrap px-2 md:px-5 py-2.5 rounded-xl font-bold text-[11px] sm:text-xs md:text-sm truncate transition-all',
                musicNoteViewMode === tab.id
                  ? 'soridraw-musicnote-mode-tab--active bg-[#FF7A72] text-white shadow-lg'
                  : 'text-white/60 hover:text-white'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>
      )}

      {!isMusicNoteSharedView && (
      <div className="soridraw-musicnote-region-top mt-2 md:mt-3 space-y-4 md:space-y-5">
        <div
          className="soridraw-responsive-top-controls soridraw-stable-top-controls flex flex-col xl:flex-row xl:items-center gap-3"
          data-soridraw-search-folded={isMusicNoteSearchCollapsed && Boolean(searchQuery.trim()) ? 'true' : 'false'}
          onClickCapture={(event) => {
            const target = event.target as HTMLElement;
            if (!target.closest('.soridraw-responsive-search-slot, .soridraw-compact-search-controls')) {
              collapseMusicNoteSearchAfterAction();
            }
          }}
        >
          <div className={cn(
            "soridraw-responsive-search-slot flex min-w-0 flex-1 items-center gap-2",
            (isSearchFocused || Boolean(searchQuery)) && "is-search-active",
            Boolean(searchQuery) && "has-search-value",
          )}>
            <div className="soridraw-responsive-search relative flex-1 min-w-0 group overflow-hidden">
            <div className="soridraw-responsive-search-icon absolute inset-y-0 left-4 z-10 flex items-center pointer-events-none">
              <Search className="w-4 h-4 text-[var(--text-secondary)] group-focus-within:text-[#FF7A72] transition-colors" />
            </div>
            <input
              ref={musicNoteSearchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => changeMusicNoteSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  clearMusicNoteSearch();
                  return;
                }
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void runFavoriteServerSearch();
                  collapseMusicNoteSearchAfterAction();
                }
              }}
              onFocus={() => {
                setIsMusicNoteSearchCollapsed(false);
                setIsSearchFocused(true);
              }}
              onBlur={(event) => {
                setIsSearchFocused(false);
                if (!event.currentTarget.value.trim()) releaseMusicNoteSearchBack();
              }}
              className={cn(
                "soridraw-responsive-search-input w-full h-[46px] bg-white/[0.145] border border-white/[0.14] rounded-2xl pl-12 text-sm text-[var(--text-primary)] focus:outline-none focus:bg-white/[0.17] focus:border-[#FF7A72]/50 transition-all",
                (isSearchFocused || searchQuery) ? "pr-11" : "pr-4",
              )}
            />
            {(isSearchFocused || Boolean(searchQuery)) && (
              <button
                type="button"
                className="soridraw-responsive-search-clear absolute right-2 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-white/45 transition hover:bg-white/[0.07] hover:text-[#FF9A94]"
                aria-label="검색 취소"
                onPointerDown={(event) => event.preventDefault()}
                onClick={(event) => {
                  clearMusicNoteSearch();
                  event.currentTarget.blur();
                }}
              >
                <X className="h-4 w-4" />
              </button>
            )}
            {!searchQuery && !isSearchFocused && (
              <div className="soridraw-responsive-search-placeholder absolute inset-0 flex items-center pl-12 pr-4 pointer-events-none overflow-hidden">
                <div className="text-sm text-white/40 whitespace-nowrap">제목이나 키워드로 검색해보세요...</div>
              </div>
            )}
            </div>
          </div>
          {isMusicNoteSearchCollapsed && Boolean(searchQuery.trim()) && (
            <div className="soridraw-compact-search-controls hidden" role="group" aria-label="검색 제어">
              <button type="button" aria-label="검색창 펼치기" onClick={expandMusicNoteSearch}>
                <Search className="h-4 w-4" />
              </button>
              <button type="button" aria-label="검색어 지우기" onClick={clearMusicNoteSearch}>
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="soridraw-responsive-color-filter flex h-[46px] items-center gap-1.5 bg-[var(--bg-secondary)] border border-black/20 p-1 rounded-2xl shrink-0 overflow-x-auto hide-scrollbar">
            <button
              onClick={() => setFavoriteColorFilter('all')}
              aria-pressed={favoriteColorFilter === 'all'}
              className={`soridraw-color-reset-button h-9 text-xs font-bold px-4 transition-all rounded-xl ${favoriteColorFilter === 'all' ? 'bg-[#FF7A72]/24 text-[#FFC1BC]' : 'bg-transparent text-white/60 hover:text-white/75'}`}
              aria-label="전체 색상 보기"
            >
              <span className="soridraw-color-reset-text">전체</span>
              <RefreshCw className="soridraw-color-reset-icon hidden h-4 w-4" />
            </button>
            <div className="w-px h-3 bg-white/10 mx-1"></div>
            {FAVORITE_COLOR_FILTER_OPTIONS.map((color) => (
              <button
                key={color.value}
                onClick={() => setFavoriteColorFilter(color.value)}
                aria-label={`색상: ${color.value}`}
                aria-pressed={favoriteColorFilter === color.value}
                data-soridraw-filter-dot="true"
                className={`w-7 h-7 rounded-full flex items-center justify-center transition-all ${favoriteColorFilter === color.value ? 'ring-2 ring-offset-2 ring-offset-[var(--bg-secondary)] ring-white scale-110' : 'hover:scale-110 brightness-75 hover:brightness-100'}`}
              >
                <div className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: color.color }}></div>
              </button>
            ))}

          </div>

          <div ref={sortPopupRef} className="relative shrink-0" data-selection-keep="true">
            <button
              type="button"
              onClick={toggleSortPopup}
              className={cn(
                "soridraw-responsive-filter-button flex h-[46px] items-center gap-2 rounded-2xl bg-[var(--bg-secondary)] px-4 text-xs font-black text-white/70 transition-all hover:bg-white/[0.08] hover:text-white",
                showSortPopup && "bg-white/[0.09] text-white"
              )}
              aria-expanded={showSortPopup}
            >
              <Filter className="h-4 w-4" />
              <span className="soridraw-filter-label">필터{musicNoteFilterCount > 0 ? ` (${musicNoteFilterCount})` : ''}</span>
              <ChevronDown className={cn("soridraw-filter-chevron h-3.5 w-3.5 transition-transform", showSortPopup && "rotate-180")} />
            </button>
            <AnimatePresence>
              {showSortPopup && (
                <motion.div
                  data-floating-menu="true"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  transition={{ duration: 0.15, ease: "easeOut" }}
                  className="soridraw-menu-filter-popup absolute right-0 top-[52px] z-[120] w-[210px] max-h-[70vh] overflow-y-auto rounded-2xl bg-[#1d1d1f] p-2 shadow-[0_18px_50px_rgba(0,0,0,0.48)]"
                  onClick={(event) => event.stopPropagation()}
                >
                  {([
                    { value: 'all', label: '전체' },
                    { value: 'latest', label: '최신' },
                    { value: 'oldest', label: '오래된' },
                    { value: 'liked', label: '좋아요' },
                    { value: 'locked', label: '잠금' },
                    { value: 'public', label: '공개' },
                    { value: 'url', label: 'URL 등록' },
                  ] as const).map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={musicNoteListFilter === option.value}
                      onClick={() => applyMusicNoteListFilter(option.value)}
                      className={cn(
                        "flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-bold transition-all",
                        musicNoteListFilter === option.value ? "bg-[#FF7A72]/16 text-[#FFC1BC]" : "text-white/66 hover:bg-white/[0.06] hover:text-white"
                      )}
                    >
                      <span>{option.label}</span>
                      {musicNoteListFilter === option.value && <Check className="h-3.5 w-3.5" />}
                    </button>
                  ))}
                  <div className="my-1 h-px bg-white/[0.07]" />
                  <button
                    type="button"
                    aria-pressed={musicNoteListFilter === 'trash'}
                    onClick={() => applyMusicNoteListFilter('trash')}
                    className={cn(
                      "flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-bold transition-all",
                      musicNoteListFilter === 'trash' ? "bg-[#FF7A72]/16 text-[#FFC1BC]" : "text-white/66 hover:bg-white/[0.06] hover:text-white"
                    )}
                  >
                    <span>휴지통</span>
                    {musicNoteListFilter === 'trash' && <Check className="h-3.5 w-3.5" />}
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

        </div>
      </div>
      )}

      {!isMusicNoteSharedView && (musicNoteViewMode === 'myNote' || musicNoteViewMode === 'sharedNote') && (
        renderMusicNoteFolderBar(musicNoteViewMode)
      )}

      </>
      )}

      {musicNotePreparing ? (
        <MusicNoteLoadingState embedded={isMusicNoteEmbedded} overlay />
      ) : activeFavoriteSource.length === 0 ? (
        <div className="mt-2 md:mt-3 min-h-[40vh] flex flex-col items-center justify-center text-center bg-[var(--card-bg)] rounded-3xl border border-black/20 p-12 shadow-[var(--shadow-md)]">
          <Music className="w-12 h-12 text-[var(--text-secondary)]/20 mb-4" />
          <p className="text-[var(--text-secondary)] text-lg font-medium">{isMusicNoteSharedView ? (sharedMusicNoteError ? '공유 노트 조회 중 오류가 발생했습니다.' : '공유된 뮤직노트를 이용할 수 없습니다.') : '아직 저장된 곡이 없습니다.'}</p>
          {!isMusicNoteSharedView && (
            <Link to="/" className="mt-6 text-[#FF7A72] font-bold hover:underline">
              첫 번째 곡 만들러 가기
            </Link>
          )}
        </div>
      ) : filteredFavorites.length === 0 ? (
        <div className="mt-2 md:mt-3 min-h-[30vh] flex flex-col items-center justify-center text-center">
          <Search className="w-10 h-10 text-[var(--text-secondary)]/20 mb-4" />
          <p className="text-[var(--text-secondary)]">검색 결과가 없습니다.</p>
        </div>
      ) : (
        <div className={`soridraw-musicnote-list-start-divider ${!isMusicNoteSharedView ? 'soridraw-musicnote-tab-list-divider' : ''} ${!isMusicNoteSharedView && musicNoteViewMode === 'noteSpace' ? 'soridraw-musicnote-note-space-centered-divider' : ''} soridraw-perf-layout-region-list mt-[13px] md:mt-[21px] space-y-5`} data-selection-keep="true">
          <div className="space-y-2 md:space-y-3" data-selection-keep="true">
            {filteredFavorites.slice(0, visibleCount).map((song) => {
              const isSelected = selectedSongIds.includes(song.id);
              const colorHex = getFavoriteColorHex(song.id, song);
              const isBulkMenu = isSelectionMode && selectedSongIds.length > 0;
              const mobileGenreLabel = getDisplaySubGenre(song);
              const mobileTitles = getNormalizedTitles(song);
              const { korean: mobileTitleKo, foreign: mobileTitleEn } = cleanTitlePair(mobileTitles.korean, mobileTitles.english);
              const mobileTitleText = mobileTitleKo && mobileTitleEn
                ? `${mobileTitleKo} | ${mobileTitleEn}`
                : mobileTitleKo || mobileTitleEn || 'Untitled';
              const musicNoteListCreator = (musicNoteViewMode === 'myNote' || musicNoteViewMode === 'sharedNote' || isMusicNoteSharedView || isSharedMusicNoteItem(song))
                ? getMusicNoteCreatorNickname(song)
                : '';

              return (
                <div
                  key={song.id}
                  data-selection-keep="true"
                  onMouseDown={(event) => {
                    setIsMusicNoteMousePressTracking(true);
                    handleSelectionDragStart(event, song.id);
                    handleCardLongPressStart(event, song);
                  }}
                  onMouseMove={(isSelectionMode || isMusicNoteMousePressTracking) ? ((event: React.MouseEvent<HTMLDivElement>) => {
                    handleSelectionDragMove(event, song.id);
                    handleCardLongPressMove(event);
                  }) : undefined}
                  onMouseUp={() => {
                    handleSelectionDragEnd();
                    handleCardLongPressEnd();
                    setIsMusicNoteMousePressTracking(false);
                  }}
                  onTouchStart={(event) => handleCardLongPressStart(event, song)}
                  onTouchMove={handleCardLongPressMove}
                  onTouchEnd={handleCardLongPressEnd}
                  onTouchCancel={handleCardLongPressEnd}
                  onContextMenu={(event) => openFavoriteMenuAtPointer(event, song)}
                  onClickCapture={(event) => {
                    if (!isSelectionMode) return;
                    const target = event.target as HTMLElement | null;
                    if (target?.closest('[data-selection-checkbox="true"], [data-favorite-color-control="true"], [data-favorite-color-menu="true"]')) return;
                    if (consumeFavoriteSuppressedClick(event, song.id)) return;
                    if (consumeSelectionDragClick(event)) return;
                  }}
                  onMouseEnter={isSelectionMode ? ((event: React.MouseEvent<HTMLDivElement>) => {
                    handleSelectionDragEnter(event, song.id);
                  }) : undefined}
                  onMouseLeave={isMusicNoteMousePressTracking ? (() => {
                    handleCardLongPressEnd();
                    setIsMusicNoteMousePressTracking(false);
                  }) : undefined}
                  onClick={(e) => {
                    if (consumeFavoriteSuppressedClick(e, song.id)) {
                      return;
                    }

                    if (consumeSelectionDragClick(e)) {
                      return;
                    }

                    if (shouldIgnoreFavoriteCardClickFromPointerTravel(e)) {
                      e.preventDefault();
                      e.stopPropagation();
                      return;
                    }

                    if (isSelectionMode) {
                      e.preventDefault();
                      e.stopPropagation();
                      toggleSongSelection(song.id);
                      clearSelectionClickGuards();
                      resetSelectionDragState();
                      setPendingSelectionAction(null);
                      setActiveFavoriteMenuId(null);
                      return;
                    }

                    void openFavoriteDetail(song);
                  }}
                  className={cn(
                    "soridraw-musicnote-song-card soridraw-list-perf-item soridraw-perf-layout-region-item group relative overflow-visible rounded-2xl border border-black/24 bg-[var(--bg-secondary)] hover:bg-[#171717] select-none",
                    (activeFavoriteMenuId === song.id || activeFavoriteColorMenuId === song.id) ? "soridraw-list-perf-item--active z-[220]" : "z-0",
                    isSelectionMode ? "cursor-pointer" : "",
                    isFavoriteTrashMode ? "opacity-65 grayscale-[0.35] saturate-[0.45]" : ""
                  )}
                >
                  <div className="soridraw-musicnote-song-row flex items-center gap-3 md:gap-4 px-4 md:px-6 py-5">
                    {isSelectionMode && (
                      <button
                        data-no-card-long-press="true"
                        data-selection-checkbox="true"
                        onClick={(event) => {
                          if (consumeSelectionDragClick(event)) return;
                          event.preventDefault();
                          event.stopPropagation();
                          toggleSongSelection(song.id);
                          clearSelectionClickGuards();
                          resetSelectionDragState();
                        }}
                        className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 transition-all ${
                          isSelected ? 'border-[#FFC1BC]/75 bg-[#FFC1BC]/20 text-[#FFC1BC] shadow-[0_0_0_1px_rgba(255,193,188,0.18)]' : 'border-white/35 bg-white/[0.08] text-white/65 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.10)] hover:border-white/55 hover:bg-white/[0.12] hover:text-white/85'
                        }`}
                      >
                        {isSelected ? <Check className="w-4 h-4 stroke-[3]" /> : null}
                      </button>
                    )}

                    {getFavoriteSunoShareUrl(song) ? (
                      <button
                        data-no-card-long-press="true"
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          openFavoriteSunoUrl(song);
                        }}
                        onMouseEnter={() => onHover({ id: `favorite-suno-open-${song.id}`, label: '수노에서 열기', description: '연결된 수노 공유 링크를 새 창으로 엽니다.' })}
                        onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
                        onTouchStart={() => onLongPressStart({ id: `favorite-suno-open-${song.id}`, label: '수노에서 열기', description: '연결된 수노 공유 링크를 새 창으로 엽니다.' })}
                        onTouchEnd={onLongPressEnd}
                        className="soridraw-musicnote-song-media relative flex h-[52px] w-[42px] shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#FF7A72]/24 text-[#FFC1BC] transition-colors hover:bg-[#FF7A72]/34 hover:text-white md:h-[60px] md:w-12 md:bg-[#FF7A72]/22 md:hover:bg-[#FF7A72]/30 shadow-[0_0_0_1px_rgba(255,193,188,0.18)]"
                      >
                        {getFavoriteSunoLinkCount(song) > 1 && (
                          <span className="absolute right-0.5 top-0.5 z-20 flex h-4 min-w-4 items-center justify-center rounded-full border border-black/30 bg-[#FFC1BC] px-1 text-[9px] font-black leading-none text-[#211615] shadow-[0_2px_8px_rgba(0,0,0,0.35)]">
                            {getFavoriteSunoLinkCount(song)}
                          </span>
                        )}
                        {getFavoriteSunoCoverUrl(song) ? (
                          <>
                            <NotificationCacheableImage
                              src={getFavoriteSunoCoverUrl(song)}
                              alt=""
                              className="absolute inset-0 h-full w-full object-cover opacity-100 brightness-110 contrast-105 transition-transform duration-300 group-hover:scale-105"
                              loading="lazy"
                              onError={(event) => {
                                event.currentTarget.style.display = 'none';
                              }}
                            />
                            <span className="absolute inset-0 bg-black/10" />
                            <span className="relative z-10 flex h-6 w-6 items-center justify-center rounded-full bg-black/42 text-white shadow-[0_0_14px_rgba(0,0,0,0.36)] md:h-7 md:w-7">
                              <Play className="h-3.5 w-3.5 translate-x-[1px] fill-current md:h-4 md:w-4" />
                            </span>
                          </>
                        ) : (
                          <Play className="w-6 h-6 fill-current" />
                        )}
                      </button>
                    ) : (
                      <div className="soridraw-musicnote-song-media flex h-[52px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-white/[0.10] text-[#FFC1BC] md:h-[60px] md:w-12 md:bg-white/[0.09] shadow-[0_0_0_1px_rgba(255,255,255,0.07)]">
                        <Music className="h-6 w-6 md:h-7 md:w-7" />
                      </div>
                    )}

                    <button
                      data-no-card-long-press="true"
                      data-favorite-color-control="true"
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        setActiveFavoriteColorMenuId(activeFavoriteColorMenuId === song.id ? null : song.id);
                        setActiveFavoriteMenuId(null);
                      }}
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-transparent transition-transform hover:scale-110"
                      aria-label="곡 색상 지정"
                    >
                      <span className="block h-3 w-3 rounded-full" style={{ backgroundColor: colorHex }} />
                    </button>

                    {activeFavoriteColorMenuId === song.id && (
                      <div data-favorite-color-menu="true" className="absolute left-14 md:left-20 top-[54px] z-[260] flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#2a2a2a] p-2 shadow-2xl" onClick={(event) => event.stopPropagation()}>
                        {FAVORITE_COLOR_OPTIONS.map((color) => (
                          <button
                            key={color.value}
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              handleFavoriteColorSelect(song, color.value);
                            }}
                            className="flex h-6 w-6 items-center justify-center rounded-full bg-transparent outline-none transition-transform hover:scale-110 focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-[#2a2a2a]"
                            aria-label={`${color.label} 색상 지정`}
                          >
                            <span className="block h-4 w-4 rounded-full" style={{ backgroundColor: color.color }} />
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="soridraw-musicnote-song-copy flex min-w-0 flex-1 flex-col justify-center px-0.5 md:px-1">
                      <div className="soridraw-musicnote-song-meta flex min-w-0 items-center gap-2 leading-none">
                        <span className="soridraw-musicnote-song-genre min-w-0 flex-1 truncate text-[12px] font-extrabold text-white md:text-[13px] select-none cursor-default">
                          {mobileGenreLabel ? `[${mobileGenreLabel}]` : '[Music]'}
                        </span>
                        <span className="soridraw-musicnote-song-date shrink-0 whitespace-nowrap text-[9px] font-semibold text-white/35 md:text-[10px] select-none cursor-default">
                          {getRelativeTime(song.createdAtMs || song.createdAt)}
                        </span>
                      </div>

                      <div
                        className="soridraw-musicnote-song-title favorite-mobile-title-strip favorite-title-strip mt-1 min-w-0 max-w-full overflow-x-auto overflow-y-hidden whitespace-nowrap text-[13px] font-bold leading-tight text-white/92 md:text-[15px]"
                        onPointerDown={handleHorizontalListPointerDown}
                        onPointerMove={handleHorizontalListPointerMove}
                        onPointerUp={finishHorizontalListPointerDrag}
                        onPointerCancel={finishHorizontalListPointerDrag}
                        onClickCapture={consumeHorizontalListClick}
                        onWheel={handleHorizontalListWheel}
                      >
                        <span className="inline-block w-max max-w-none select-none whitespace-nowrap">
                          {mobileTitleText}
                        </span>
                      </div>

                      <div className="mt-2 flex min-h-8 min-w-0 items-center gap-2">
                        {musicNoteListCreator && (
                          <span className="soridraw-musicnote-song-creator shrink-0 whitespace-nowrap text-[9px] font-bold leading-none text-[#FFC1BC]/90 md:text-[10px] select-none cursor-default">
                            {musicNoteListCreator}
                          </span>
                        )}
                        {!shouldHideSunoUrlControls(song) && (
                          <div className="soridraw-musicnote-song-state-actions flex shrink-0 items-center gap-[5px]" onClick={(event) => event.stopPropagation()}>
                            <button
                              data-no-card-long-press="true"
                              type="button"
                              onClick={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                void handleTogglePersonalLike(song);
                              }}
                              className="relative flex h-[29px] w-[29px] shrink-0 items-center justify-center overflow-hidden rounded-full transition-all"
                              style={{ border: 'none', outline: 'none', background: 'transparent' }}
                              aria-label={isMusicNoteCardLiked(song) ? '좋아요 해제' : '좋아요'}
                              title={isMusicNoteCardLiked(song) ? '좋아요 해제' : '좋아요'}
                            >
                              {renderMusicNoteStateButtonFill(isMusicNoteCardLiked(song))}
                              <svg
                                aria-hidden="true"
                                viewBox="0 0 24 24"
                                className="relative z-[1] h-[13px] w-[13px]"
                                style={{
                                  color: isMusicNoteCardLiked(song) ? '#202024' : 'rgba(255,255,255,0.66)',
                                  transform: 'translateX(0.5px)',
                                }}
                              >
                                <path fill="currentColor" d="M2.8 20.2h3.4V9.7H2.8v10.5Zm18.1-9.35c0-.93-.75-1.68-1.68-1.68h-5.28l.8-3.87.03-.28c0-.35-.14-.69-.38-.93L13.5 3.2 7.9 8.8a1.7 1.7 0 0 0-.5 1.2v7.9c0 .93.75 1.68 1.68 1.68h7.58c.7 0 1.31-.42 1.57-1.03l2.53-5.9c.09-.2.14-.43.14-.67v-1.13Z" />
                              </svg>
                            </button>
                            <button
                              data-no-card-long-press="true"
                              type="button"
                              onClick={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                void handleToggleLock(song);
                              }}
                              className="relative flex h-[29px] w-[29px] shrink-0 items-center justify-center overflow-hidden rounded-full transition-all"
                              style={{ border: 'none', outline: 'none', background: 'transparent' }}
                              aria-label={isMusicNoteCardLocked(song) ? '잠금 해제' : '잠금'}
                              title={isMusicNoteCardLocked(song) ? '잠금 해제' : '잠금'}
                            >
                              {renderMusicNoteStateButtonFill(isMusicNoteCardLocked(song))}
                              <svg
                                aria-hidden="true"
                                viewBox="0 0 24 24"
                                className="relative z-[1] h-[13px] w-[13px]"
                                style={{ color: isMusicNoteCardLocked(song) ? '#202024' : 'rgba(255,255,255,0.66)' }}
                              >
                                <path fill="currentColor" fillRule="evenodd" d="M7.1 9V6.9a4.9 4.9 0 0 1 9.8 0V9h.7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6.4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h.7Zm2.2 0h5.4V6.9a2.7 2.7 0 0 0-5.4 0V9Z" clipRule="evenodd" />
                              </svg>
                            </button>
                            <button
                              data-no-card-long-press="true"
                              type="button"
                              disabled={explorePublicationBusyId === getFavoriteDocumentId(song)}
                              onClick={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                void openFavoriteExplorePublicationDialog(song);
                              }}
                              className="relative flex h-[29px] w-[29px] shrink-0 items-center justify-center overflow-hidden rounded-full transition-all disabled:cursor-wait disabled:opacity-40"
                              style={{ border: 'none', outline: 'none', background: 'transparent', color: explorePublicationStateBySongId[getFavoriteDocumentId(song)]?.status === 'public' ? '#252528' : 'rgba(255,255,255,0.78)' }}
                              aria-label={explorePublicationStateBySongId[getFavoriteDocumentId(song)]?.status === 'public' ? '공개 설정' : '공개'}
                              title={explorePublicationStateBySongId[getFavoriteDocumentId(song)]?.status === 'public' ? '공개 설정' : '공개'}
                            >
                              {renderMusicNoteStateButtonFill(explorePublicationStateBySongId[getFavoriteDocumentId(song)]?.status === 'public')}
                              {explorePublicationBusyId === getFavoriteDocumentId(song)
                                ? <Loader2 className="relative z-[1] h-[13px] w-[13px] animate-spin" />
                                : (
                                  <MusicNoteGlobeGridIcon
                                    className="relative z-[1] h-[13px] w-[13px]"
                                    style={{
                                      color: explorePublicationStateBySongId[getFavoriteDocumentId(song)]?.status === 'public' ? '#202024' : 'rgba(255,255,255,0.66)',
                                      transform: 'translateX(0.5px)',
                                    }}
                                  />
                                )}
                            </button>
                          </div>
                        )}
                        <div className="soridraw-musicnote-keyword-scroll min-w-0 flex-1"
                          onMouseEnter={(event) => {
                            const strip = event.currentTarget.querySelector<HTMLElement>('.soridraw-musicnote-song-keywords');
                            if (strip) refreshFavoriteKeywordArrows(strip);
                          }}
                          onFocusCapture={(event) => {
                            const strip = event.currentTarget.querySelector<HTMLElement>('.soridraw-musicnote-song-keywords');
                            if (strip) refreshFavoriteKeywordArrows(strip);
                          }}
                        >
                          <div
                            ref={attachFavoriteKeywordScrollStrip}
                            className="soridraw-musicnote-song-keywords favorite-keyword-strip flex h-5 min-w-0 flex-1 flex-nowrap items-center gap-1 overflow-x-auto overflow-y-hidden whitespace-nowrap rounded-md pr-2"
                            onPointerDown={handleHorizontalListPointerDown}
                            onPointerMove={handleHorizontalListPointerMove}
                            onPointerUp={finishHorizontalListPointerDrag}
                            onPointerCancel={finishHorizontalListPointerDrag}
                            onClickCapture={consumeHorizontalListClick}
                            onWheel={handleHorizontalListWheel}
                            onScroll={(event) => refreshFavoriteKeywordArrows(event.currentTarget)}
                          >
                            {renderFavoriteKeywordChips(song)}
                          </div>
                          {([-1, 1] as const).map((direction) => (
                            <button
                              key={direction}
                              type="button"
                              hidden
                              data-no-card-long-press="true"
                              data-musicnote-keyword-nav="true"
                              className={`soridraw-musicnote-keyword-nav soridraw-musicnote-keyword-nav--${direction < 0 ? 'left' : 'right'}`}
                              aria-label={direction < 0 ? '곡 키워드 왼쪽으로 스크롤' : '곡 키워드 오른쪽으로 스크롤'}
                              onPointerDown={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                keywordNavClickPointerRef.current = event.pointerId;
                                if (keywordNavClickTimerRef.current !== null) window.clearTimeout(keywordNavClickTimerRef.current);
                                keywordNavClickTimerRef.current = null;
                                startFavoriteKeywordArrowHold(event.currentTarget, direction, event.pointerId);
                              }}
                              onPointerUp={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                stopFavoriteKeywordArrowHold(event.pointerId);
                              }}
                              onPointerCancel={(event) => {
                                event.stopPropagation();
                                stopFavoriteKeywordArrowHold(event.pointerId);
                              }}
                              onLostPointerCapture={(event) => stopFavoriteKeywordArrowHold(event.pointerId)}
                              onMouseDown={(event) => event.stopPropagation()}
                              onMouseUp={(event) => event.stopPropagation()}
                              onTouchStart={(event) => event.stopPropagation()}
                              onTouchEnd={(event) => event.stopPropagation()}
                              onTouchCancel={(event) => event.stopPropagation()}
                              onClick={(event) => { event.preventDefault(); event.stopPropagation(); }}
                              onKeyDown={(event) => {
                                if (event.key !== ' ' && event.key !== 'Enter') return;
                                event.preventDefault();
                                event.stopPropagation();
                                if (!event.repeat) startFavoriteKeywordArrowHold(event.currentTarget, direction, -1);
                              }}
                              onKeyUp={(event) => {
                                if (event.key !== ' ' && event.key !== 'Enter') return;
                                event.preventDefault();
                                event.stopPropagation();
                                stopFavoriteKeywordArrowHold(-1);
                              }}
                              onBlur={() => stopFavoriteKeywordArrowHold(-1)}
                            >{direction < 0 ? '◀' : '▶'}</button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="soridraw-musicnote-song-actions flex items-center gap-2 shrink-0">
<div className="relative">
                        <button
                          data-floating-menu="true"
                          data-more-menu-button="true"
                          aria-label="곡 더보기"
                          aria-expanded={activeFavoriteMenuId === song.id}
                          onMouseDown={(event) => event.stopPropagation()}
                          onClick={(event) => {
                            event.stopPropagation();
                            setFavoriteContextMenuPosition(null);
                            setActiveFavoriteMenuId(activeFavoriteMenuId === song.id ? null : song.id);
                            setActiveFavoriteColorMenuId(null);
                          }}
                          className={`w-10 h-10 flex items-center justify-center rounded-full transition-all ${isSelectionMode ? 'text-[#FF7A72]' : 'text-white/40 hover:text-white hover:bg-white/5'}`}
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>

                        <AnimatePresence>
                          {activeFavoriteMenuId === song.id && (
                            <motion.div
                              data-more-menu-panel="true"
                              initial={{ opacity: 0, scale: 0.9, y: -10 }}
                              animate={{ opacity: 1, scale: 1, y: 0 }}
                              exit={{ opacity: 0, scale: 0.9, y: -10 }}
                              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                              className={cn(
                                "absolute z-[260] w-40 max-h-[calc(100vh-24px)] overflow-y-auto rounded-xl border border-black/15 bg-[#2a2a2a] py-1 text-sm shadow-2xl",
                                favoriteContextMenuPosition?.songId === song.id ? "" : "right-0 top-11"
                              )}
                              style={favoriteContextMenuPosition?.songId === song.id ? {
                                top: favoriteContextMenuPosition.top,
                                left: favoriteContextMenuPosition.left,
                              } : undefined}
                              onContextMenu={(event) => event.preventDefault()}
                              onClick={(event) => event.stopPropagation()}
                            >
                            {isMusicNoteSharedView ? (
                              <>
                                <button onClick={() => executeFavoriteMenuAction('details', song)} className="w-full px-4 py-2.5 text-left text-sm text-white/85 hover:bg-[#FF7A72]/10 hover:text-[#FFC1BC] flex items-center gap-3"><Info className="w-4 h-4 opacity-70" />디테일</button>
                                <button onClick={() => executeFavoriteMenuAction('select', song)} className="w-full px-4 py-2.5 text-left text-sm text-white/85 hover:bg-[#FF7A72]/10 hover:text-[#FFC1BC] flex items-center gap-3"><Square className="w-4 h-4 opacity-70" />선택</button>
                                <button onClick={() => executeFavoriteMenuAction('apply', song)} className="w-full px-4 py-2.5 text-left text-sm text-[#FF7A72] hover:bg-[#FF7A72]/10 hover:text-[#FFC1BC] flex items-center gap-3"><RefreshCw className="w-4 h-4 opacity-80" />다음곡에 적용</button>
                                <button onClick={() => executeFavoriteMenuAction('share', song)} className="w-full px-4 py-2.5 text-left text-sm text-white/85 hover:bg-[#FF7A72]/10 hover:text-[#FFC1BC] flex items-center gap-3"><Share2 className="w-4 h-4 opacity-70" />공유하기</button>
                                <button onClick={() => executeFavoriteMenuAction('saveSharedNote', song)} className="w-full px-4 py-2.5 text-left text-sm text-white/85 hover:bg-[#FF7A72]/10 hover:text-[#FFC1BC] flex items-center gap-3"><FolderOutput className="w-4 h-4 opacity-70" />노트 저장</button>
                              </>
                            ) : isFavoriteTrashMode ? (
                              isBulkMenu ? (
                                <>
                                  <div className="px-4 py-2 text-xs font-bold text-[#FF7A72]">선택한 {selectedSongIds.length}곡</div>
                                  <button onClick={() => executeFavoriteMenuAction('selectAll', song)} className="w-full px-4 py-2.5 text-left text-sm text-white/85 hover:bg-white/5 flex items-center gap-3"><CheckSquare className="w-4 h-4" />전체선택</button>
                                  <button onClick={() => executeFavoriteMenuAction('restoreSelected', song)} className="w-full px-4 py-2.5 text-left text-sm text-white/85 hover:bg-white/5 flex items-center gap-3"><RefreshCw className="w-4 h-4" />복구</button>
                                  <button onClick={() => executeFavoriteMenuAction('permanentDeleteSelected', song)} className="w-full px-4 py-2.5 text-left text-sm text-red-400 hover:bg-red-500/10 flex items-center gap-3"><Trash2 className="w-4 h-4" />영구 삭제</button>
                                </>
                              ) : (
                                <>
                                  <button onClick={() => executeFavoriteMenuAction('details', song)} className="w-full px-4 py-2.5 text-left text-sm text-white/85 hover:bg-white/5 flex items-center gap-3"><Info className="w-4 h-4" />디테일</button>
                                  <button onClick={() => executeFavoriteMenuAction('select', song)} className="w-full px-4 py-2.5 text-left text-sm text-white/85 hover:bg-white/5 flex items-center gap-3"><Square className="w-4 h-4" />선택</button>
                                  <button onClick={() => executeFavoriteMenuAction('restore', song)} className="w-full px-4 py-2.5 text-left text-sm text-white/85 hover:bg-white/5 flex items-center gap-3"><RefreshCw className="w-4 h-4" />복구</button>
                                  <button onClick={() => executeFavoriteMenuAction('permanentDelete', song)} className="w-full px-4 py-2.5 text-left text-sm text-red-400 hover:bg-red-500/10 flex items-center gap-3"><Trash2 className="w-4 h-4" />영구 삭제</button>
                                </>
                              )
                            ) : isBulkMenu ? (
                              <>
                                <div className="px-4 py-2 text-xs font-bold text-[#FF7A72]">선택한 {selectedSongIds.length}곡</div>
                                <button onClick={() => executeFavoriteMenuAction('selectAll', song)} className="w-full px-4 py-2.5 text-left text-sm text-white/85 hover:bg-white/5 flex items-center gap-3"><CheckSquare className="w-4 h-4" />전체선택</button>
                                <button onClick={() => executeFavoriteMenuAction('clearSelection', song)} className="w-full px-4 py-2.5 text-left text-sm text-white/85 hover:bg-white/5 flex items-center gap-3"><Square className="w-4 h-4" />선택해제</button>
                                <button onClick={() => executeFavoriteMenuAction('lockSelected', song)} className="w-full px-4 py-2.5 text-left text-sm text-white/85 hover:bg-white/5 flex items-center gap-3"><Lock className="w-4 h-4" />선택잠금</button>
                                <button onClick={() => executeFavoriteMenuAction('unlockSelected', song)} className="w-full px-4 py-2.5 text-left text-sm text-white/85 hover:bg-white/5 flex items-center gap-3"><Unlock className="w-4 h-4" />잠금해제</button>
                                <button onClick={() => executeFavoriteMenuAction('shareSelected', song)} className="w-full px-4 py-2.5 text-left text-sm text-white/85 hover:bg-white/5 flex items-center gap-3"><Share2 className="w-4 h-4" />공유</button>
                                <button onClick={() => executeFavoriteMenuAction('folderSelected', song)} className="w-full px-4 py-2.5 text-left text-sm text-white/85 hover:bg-white/5 flex items-center gap-3"><FolderOutput className="w-4 h-4" />폴더 저장</button>
                                <button onClick={() => executeFavoriteMenuAction('deleteSelected', song)} className="w-full px-4 py-2.5 text-left text-sm text-red-400 hover:bg-red-500/10 flex items-center gap-3"><Trash2 className="w-4 h-4" />선택 삭제</button>
                              </>
                            ) : (
                              <>
                                <button onClick={() => executeFavoriteMenuAction('details', song)} className="w-full px-4 py-2.5 text-left text-sm text-white/85 hover:bg-white/5 flex items-center gap-3"><Info className="w-4 h-4" />디테일 & Edit</button>
                                <button onClick={() => executeFavoriteMenuAction('select', song)} className="w-full px-4 py-2.5 text-left text-sm text-white/85 hover:bg-white/5 flex items-center gap-3"><Square className="w-4 h-4" />선택</button>
                                {!isMusicNoteCardLocked(song) ? (
                                  <button onClick={() => executeFavoriteMenuAction('lock', song)} className="w-full px-4 py-2.5 text-left text-sm text-white/85 hover:bg-white/5 flex items-center gap-3"><Lock className="w-4 h-4" />잠금</button>
                                ) : (
                                  <button onClick={() => executeFavoriteMenuAction('unlock', song)} className="w-full px-4 py-2.5 text-left text-sm text-white/85 hover:bg-white/5 flex items-center gap-3"><Unlock className="w-4 h-4" />잠금해제</button>
                                )}
                                <button onClick={() => executeFavoriteMenuAction('apply', song)} className="w-full px-4 py-2.5 text-left text-sm text-[#FF7A72] hover:text-[#FF8C85] hover:bg-transparent flex items-center gap-3"><RefreshCw className="w-4 h-4" />다음곡에 적용</button>
                                <button onClick={() => executeFavoriteMenuAction('share', song)} className="w-full px-4 py-2.5 text-left text-sm text-white/85 hover:bg-white/5 flex items-center gap-3"><Share2 className="w-4 h-4" />공유</button>
                                <button
                                  type="button"
                                  disabled={explorePublicationBusyId === getFavoriteDocumentId(song)}
                                  aria-disabled={!canToggleFavoriteExplorePublication(song) || undefined}
                                  onClick={() => openFavoriteExplorePublicationDialog(song)}
                                  className={cn(
                                    "flex w-full items-center gap-3 bg-transparent px-4 py-2.5 text-left text-sm transition-colors disabled:cursor-wait disabled:opacity-35",
                                    canToggleFavoriteExplorePublication(song)
                                      ? "text-white/85 hover:bg-white/5"
                                      : "cursor-pointer text-white/30 hover:bg-white/[0.025] hover:text-white/45"
                                  )}
                                  title={canToggleFavoriteExplorePublication(song) ? undefined : '수노 URL을 등록하고 정상 연결해주세요.'}
                                >
                                  {explorePublicationStateBySongId[getFavoriteDocumentId(song)]?.status === 'public'
                                    ? <Lock className="h-4 w-4" />
                                    : <MusicNoteGlobeGridIcon className="h-4 w-4" />}
                                  {explorePublicationBusyId === getFavoriteDocumentId(song)
                                    ? '처리 중...'
                                    : explorePublicationStateBySongId[getFavoriteDocumentId(song)]?.status === 'public'
                                      ? '비공개'
                                      : '공개'}
                                </button>
                                {!shouldHideSunoUrlControls(song) && (
                                  <button onClick={() => executeFavoriteMenuAction('sunoUrl', song)} className="w-full px-4 py-2.5 text-left text-sm text-white/85 hover:bg-white/5 flex items-center gap-3"><Link2 className="w-4 h-4" />수노 URL 연결</button>
                                )}
                                <button onClick={() => executeFavoriteMenuAction('folder', song)} className="w-full px-4 py-2.5 text-left text-sm text-white/85 hover:bg-white/5 flex items-center gap-3"><FolderOutput className="w-4 h-4" />폴더 저장</button>
                                <button onClick={() => executeFavoriteMenuAction('delete', song)} className="w-full px-4 py-2.5 text-left text-sm text-red-400 hover:bg-red-500/10 flex items-center gap-3"><Trash2 className="w-4 h-4" />삭제</button>
                              </>
                            )}
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {shouldShowMusicNoteMoreButton && (
            <div className="flex justify-center pt-1" data-selection-keep="true">
              <button
                data-selection-keep="true"
                disabled={isLoadingMoreFavorites}
                onPointerDown={(event) => { if (isSelectionMode) event.stopPropagation(); }}
                onClick={async (event) => {
                  event.stopPropagation();
                  if (canShowCachedMusicNoteMore) {
                    setVisibleCount(prev => prev + MUSIC_NOTE_VISIBLE_BATCH_SIZE);
                    return;
                  }
                  // Full catalog already contains every row; no server fallback exists here.
                }}
                onMouseEnter={() => onHover({ id: 'load-more', label: '더보기', description: '저장된 곡을 20개 더 보여줍니다.' })}
                onMouseLeave={() => onHover(null)}
                className={cn(
                  "soridraw-musicnote-load-more-button px-8 py-4 rounded-2xl bg-[var(--card-bg)] hover:bg-[var(--hover-bg)] text-[var(--text-primary)] font-bold transition-all border border-black/20 flex items-center gap-2 group shadow-[var(--shadow-md)]",
                  isLoadingMoreFavorites && "cursor-wait opacity-60"
                )}
              >
                <Plus className="w-5 h-5 text-[#FF7A72] group-hover:rotate-90 transition-transform" />
                {`더보기 (${Math.max(0, filteredFavorites.length - visibleCount)}개 남음)`}
              </button>
            </div>
          )}
        </div>
      )}

        {musicNoteFolderRenameArgs && typeof document !== 'undefined' && createPortal(
          <motion.div
            data-selection-keep="true"
            data-floating-menu="true"
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 1 }}
            transition={{ duration: 0 }}
            className="fixed inset-0 z-[520] flex items-center justify-center overflow-y-auto bg-black/55 px-4 py-4 backdrop-blur-sm"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => { if (event.target === event.currentTarget) closeMusicNoteFolderEditor(); }}
          >
            <motion.div
              initial={{ opacity: 1, y: 0, scale: 1 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0 }}
              className="w-full max-w-[380px] max-h-[calc(100dvh-32px)] overflow-y-auto rounded-[24px] border border-[#FF7A72]/25 bg-[#181818] shadow-[0_24px_80px_rgba(0,0,0,0.55)]"
              role="dialog" aria-modal="true" aria-label="뮤직노트 폴더 편집"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                <h3 className="text-base font-black text-white">{musicNoteFolderRenameArgs.isCreate ? '폴더 생성' : '폴더 편집'}</h3>
                <button
                  type="button"
                  onClick={closeMusicNoteFolderEditor}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.06] text-white/55 transition-all hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="p-5">
                <input
                  type="text"
                  value={musicNoteFolderRenameArgs.newTitle}
                  onChange={(event) => setMusicNoteFolderRenameArgs({ ...musicNoteFolderRenameArgs, newTitle: event.target.value })}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') commitRenameMusicNoteFolder();
                  }}
                  placeholder="폴더 이름 (최대 20자)"
                  maxLength={20}
                  className="w-full rounded-2xl border border-white/10 bg-[#111] px-4 py-3 text-sm font-bold text-white outline-none transition-colors focus:border-[#FF7A72]/55"
                />
              </div>
              {!musicNoteFolderRenameArgs.isCreate && musicNoteFolderDeleteReady && (
                <p className="px-5 pb-3 text-xs font-bold leading-5 text-red-300">
                  다시 삭제를 누르면 폴더가 삭제됩니다. 폴더 안의 곡은 기본 폴더로 이동합니다.
                </p>
              )}
              <div className="flex justify-end gap-2 border-t border-white/10 bg-black/20 px-5 py-4">
                <button
                  type="button"
                  onClick={closeMusicNoteFolderEditor}
                  className="px-4 py-2 text-sm font-bold text-white/50 transition-colors hover:text-white"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={commitRenameMusicNoteFolder}
                  className="rounded-xl bg-[#FF7A72]/85 px-4 py-2 text-sm font-black text-white transition-colors hover:bg-[#FF7A72]"
                >
                  {musicNoteFolderRenameArgs.isCreate ? '생성' : '저장'}
                </button>
                {!musicNoteFolderRenameArgs.isCreate && (
                <button
                  type="button"
                  onClick={() => {
                    if (!musicNoteFolderDeleteArgs) {
                      setMusicNoteFolderDeleteArgs({ mode: musicNoteFolderRenameArgs.mode, folder: musicNoteFolderRenameArgs.folder });
                      return;
                    }
                    void commitDeleteMusicNoteFolder(musicNoteFolderDeleteArgs);
                  }}
                  className="rounded-xl bg-red-500/15 px-4 py-2 text-sm font-black text-red-400 transition-colors hover:bg-red-500/25"
                >
                  삭제
                </button>
                )}
              </div>
            </motion.div>
          </motion.div>, document.body
        )}

      {(() => {
        const resultPane = isStudioDesktopViewport
          && typeof document !== 'undefined'
          && document.documentElement.dataset.soridrawTheme === 'studio-black'
          ? document.getElementById('soridraw-studio-result-pane')
          : null;
        const selectionActionBar = (
      <AnimatePresence>
        {isSelectionMode && selectedSongIds.length > 0 && !musicNoteFolderPicker && !musicNoteShareInfo && !musicNoteDeleteDialog && (
          <motion.div
            data-selection-keep="true"
            data-floating-menu="true"
            data-selection-action-bar="true"
            data-music-note-selection-bar="true"
            data-music-note-split-selection={resultPane ? 'true' : undefined}
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="fixed bottom-5 left-1/2 z-[170] flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-1.5 overflow-x-auto rounded-[34px] border border-white/10 bg-[#242424] px-3 py-2.5 shadow-[0_8px_22px_rgba(0,0,0,0.46),0_18px_38px_rgba(0,0,0,0.36)] favorite-keyword-strip md:bottom-7 md:gap-3 md:px-5 md:py-3"
            onClick={(event) => event.stopPropagation()}
            onPointerDown={(event) => event.stopPropagation()}
          >
            {isFavoriteTrashMode ? (
              <>
                <button
                  type="button"
                  onClick={selectAllVisibleFavorites}
                  className="flex min-w-[70px] flex-col items-center justify-center gap-1 rounded-2xl px-2.5 py-1.5 text-white transition-all hover:bg-white/8 md:min-w-[82px] md:px-3"
                >
                  <CheckSquare className="h-6 w-6 md:h-7 md:w-7" />
                  <span className="text-[12px] font-black md:text-sm">전체선택</span>
                </button>
                <button
                  type="button"
                  onClick={handleSelectionRestoreFromTrash}
                  className="flex min-w-[62px] flex-col items-center justify-center gap-1 rounded-2xl px-2.5 py-1.5 text-white transition-all hover:bg-white/8 md:min-w-[72px] md:px-3"
                >
                  <RefreshCw className="h-6 w-6 md:h-7 md:w-7" />
                  <span className="text-[12px] font-black md:text-sm">복구</span>
                </button>
                <button
                  type="button"
                  onClick={handleSelectionPermanentDeleteFromTrash}
                  className="flex min-w-[70px] flex-col items-center justify-center gap-1 rounded-2xl px-2.5 py-1.5 text-white transition-all hover:bg-red-500/10 md:min-w-[82px] md:px-3"
                >
                  <Trash2 className="h-6 w-6 md:h-7 md:w-7" />
                  <span className="text-[12px] font-black md:text-sm">영구삭제</span>
                </button>
                <button
                  type="button"
                  onClick={() => exitSelectionMode()}
                  className="flex min-w-[62px] flex-col items-center justify-center gap-1 rounded-2xl px-2.5 py-1.5 text-white transition-all hover:bg-white/8 md:min-w-[72px] md:px-3"
                >
                  <X className="h-6 w-6 md:h-7 md:w-7" />
                  <span className="text-[12px] font-black md:text-sm">닫기</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleSelectionQuickLock}
                  aria-label={areSelectedSongsAllLocked ? '선택한 곡 잠금 해제' : '선택한 곡 잠금'}
                  className="flex min-w-[62px] flex-col items-center justify-center gap-1 rounded-2xl px-2.5 py-1.5 text-white transition-all hover:bg-white/8 md:min-w-[72px] md:px-3"
                >
                  {areSelectedSongsAllLocked ? <Unlock className="h-6 w-6 md:h-7 md:w-7" /> : <Lock className="h-6 w-6 md:h-7 md:w-7" />}
                  <span className="text-[12px] font-black md:text-sm">{areSelectedSongsAllLocked ? '잠금 해제' : '잠금'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleSelectionMoveToFolder}
                  className="flex min-w-[62px] flex-col items-center justify-center gap-1 rounded-2xl px-2.5 py-1.5 text-white transition-all hover:bg-white/8 md:min-w-[72px] md:px-3"
                >
                  <FolderOutput className="h-6 w-6 md:h-7 md:w-7" />
                  <span className="text-[12px] font-black md:text-sm">이동</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setFavoriteSelectionMoreOpen(false); void shareSelectedFavoriteSongs(); }}
                  className="flex min-w-[62px] flex-col items-center justify-center gap-1 rounded-2xl px-2.5 py-1.5 text-white transition-all hover:bg-white/8 md:min-w-[72px] md:px-3"
                >
                  <Share2 className="h-6 w-6 md:h-7 md:w-7" />
                  <span className="text-[12px] font-black md:text-sm">공유</span>
                </button>
                <button
                  type="button"
                  onClick={handleSelectionQuickDelete}
                  className="flex min-w-[62px] flex-col items-center justify-center gap-1 rounded-2xl px-2.5 py-1.5 text-white transition-all hover:bg-red-500/10 md:min-w-[72px] md:px-3"
                >
                  <Trash2 className="h-6 w-6 md:h-7 md:w-7" />
                  <span className="text-[12px] font-black md:text-sm">삭제</span>
                </button>
                <button
                  type="button"
                  onClick={() => exitSelectionMode()}
                  className="flex min-w-[62px] flex-col items-center justify-center gap-1 rounded-2xl px-2.5 py-1.5 text-white transition-all hover:bg-white/8 md:min-w-[72px] md:px-3"
                >
                  <X className="h-6 w-6 md:h-7 md:w-7" />
                  <span className="text-[12px] font-black md:text-sm">닫기</span>
                </button>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
        );
        // The viewport owns vertical anchoring. The Result pane scrollport
        // cannot own a zero-height sticky bar (it jumps to its top on return).
        // Root split geometry controls horizontal centering without a new observer.
        return typeof document !== 'undefined'
          ? createPortal(selectionActionBar, document.body)
          : selectionActionBar;
      })()}

      <AnimatePresence>
        {showMusicNoteKakaoWarning && isMusicNoteSharedView && (
          <motion.div
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 1 }}
            transition={{ duration: 0 }}
            className="fixed inset-0 z-[300] flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 1, y: 0, scale: 1 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0 }}
              className="w-full max-w-sm rounded-[2rem] border border-black/20 bg-[#1f1f1f] p-7 text-center shadow-2xl"
            >
              <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-[#FF7A72]/20 text-[#FFC1BC]">
                <Info className="h-8 w-8" />
              </div>
              <h2 className="mb-3 text-2xl font-black text-white">Chrome에서 열어주세요</h2>
              <p className="mb-6 text-sm leading-relaxed text-white/60">
                카카오톡 브라우저에서는 Google 로그인 및 일부 기능이 제한될 수 있습니다.<br />
                정상적인 뮤직노트 감상과 저장 기능 사용을 위해 Chrome에서 열어주세요.
              </p>
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={openCurrentMusicNoteShareInChrome}
                  className="w-full rounded-2xl bg-[#FF7A72] py-4 text-lg font-black text-white shadow-lg shadow-[#FF7A72]/18 transition-all hover:bg-[#FF7A72]/90"
                >
                  공유 뮤직노트 보기
                </button>
                <button
                  type="button"
                  onClick={handleMusicNoteShareCurrentPage}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-white/10 py-4 text-lg font-black text-white transition-all hover:bg-white/15"
                >
                  <Share2 className="h-5 w-5" /> 공유하기
                </button>
                <button
                  type="button"
                  onClick={() => setShowMusicNoteKakaoWarning(false)}
                  className="w-full pb-1 pt-3 font-bold text-white/40 transition-colors hover:text-white/70"
                >
                  닫기
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {musicNoteShareInfo && typeof document !== 'undefined' && createPortal(
          <motion.div
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 1 }}
            transition={{ duration: 0 }}
            data-selection-keep="true"
            className="fixed inset-0 z-[240] flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              if (event.target === event.currentTarget) closeMusicNoteShareModal();
            }}
          >
            <motion.div
              initial={{ opacity: 1, scale: 1 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0 }}
              className="relative w-full max-w-sm overflow-hidden rounded-2xl bg-[#1a1a1a] p-6 shadow-[0_24px_70px_rgba(0,0,0,0.78),0_0_30px_rgba(0,0,0,0.36)]"
              role="dialog" aria-modal="true" aria-label="공유 링크"
              onClick={(event) => event.stopPropagation()}
              onPointerDown={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                disabled={musicNoteShareBusy}
                onClick={closeMusicNoteShareModal}
                className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-white/55 transition-all hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="mb-6 text-center">
                <h2 className="mb-1 text-xl font-black tracking-tight text-white">공유 링크</h2>
                <p className="text-xs font-medium lowercase text-white/40">링크 복사 또는 링크 공유를 선택해주세요.</p>
              </div>

              <div className="space-y-3">
                <button
                  type="button"
                  disabled={musicNoteShareBusy}
                  onClick={() => { void handleMusicNoteLinkAction('copy'); }}
                  data-music-note-share-action="copy"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#444447] py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#555559] disabled:cursor-wait disabled:opacity-60"
                >
                  <Copy className="h-5 w-5" /> 링크 복사
                </button>
                <button
                  type="button"
                  disabled={musicNoteShareBusy}
                  onClick={() => { void handleMusicNoteLinkAction('share'); }}
                  data-music-note-share-action="share"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#444447] py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#555559] disabled:cursor-wait disabled:opacity-60"
                >
                  <Share2 className="h-5 w-5" /> 링크 공유
                </button>
                <div className="pt-4 border-t border-black/15">
                  <div className="mb-3 text-center text-[10px] font-bold uppercase tracking-widest text-white/30">공개 범위 설정</div>
                  <div className="flex gap-2">
                    {[
                      { id: 'public', label: '공개', active: musicNoteShareInfo.isPublic === true, action: handleMusicNotePublicStatus, color: 'note' },
                      { id: 'private', label: '비공개', active: musicNoteShareInfo.isPublic !== true, action: handleMusicNotePrivateStatus, color: 'gray' },
                    ].map(btn => (
                      <button
                        key={btn.id}
                        type="button"
                        aria-pressed={btn.active}
                        disabled={musicNoteShareBusy}
                        onClick={btn.action}
                        className={`flex-1 rounded-xl border py-3 text-sm font-bold transition-all ${
                          btn.active
                            ? btn.color === 'note'
                              ? 'border-[#FF7A72]/35 bg-[#FF7A72]/15 text-[#FFC1BC]'
                              : 'border-white/10 bg-white/10 text-white/65'
                            : 'border-black/15 bg-white/5 text-white/40 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeMusicNoteShareModal}
                  data-music-note-share-action="close"
                  className="w-full rounded-xl bg-white/[0.07] py-3 text-xs font-bold text-white/75 transition-colors hover:bg-white/[0.13] hover:text-white"
                >
                  닫기
                </button>
              </div>
            </motion.div>
          </motion.div>,
          document.body
        )}

      {noteLyricRegenDialog && typeof document !== 'undefined' && (() => {
        const dialog = noteLyricRegenDialog;
        const view = selectedSong ? readNoteLyricView(selectedSong, dialog.slot) : null;
        const choice = dialog.choice;
        const linked = view && choice ? linkedEditLetters(view.versions, choice) : [];
        const busy = noteLyricRegenSubmitRef.current || Boolean(noteLyricBusy);
        const cleanup = view?.versions.duplicateIds.length || 0;
        return (
          <NoteVersionDialogShell label="가사 다시 생성 확인" title="가사 다시 생성" busy={busy} onClose={closeNoteLyricRegenerate}
            actions={<>
              <button type="button" disabled={busy || (dialog.free === null && !choice)} onClick={() => { void confirmNoteLyricRegenerate(); }} className={noteDialogPrimary}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}{dialog.free === null ? '교체하고 생성' : '추가 생성'}
              </button>
              <button type="button" disabled={busy} onClick={closeNoteLyricRegenerate} className={noteDialogSecondary}>취소</button>
            </>}>
            <p className="mb-1 text-xs font-bold text-white/55">생성 대상</p>
            <p className="mb-3 text-base font-bold text-[#FFC1BC]">{dialog.label}</p>
            <p>{dialog.provisional ? '최초 원본이 확정되지 않아 현재 가사를 기준으로 만듭니다. 기존 가사는 모두 보존됩니다.' : '최초 원본은 보호되어 삭제·교체되지 않으며, 원본을 기준으로 새 가사를 만듭니다.'}</p>
            {dialog.free !== null ? (
              <p className="mt-2">추가 생성 <b className="text-[#FFC1BC]">{dialog.free}</b>번 빈 자리에 새 가사를 만듭니다.</p>
            ) : (
              <div className="mt-2">
                <p>추가 생성 1·2·3이 모두 찼습니다. 교체할 번호를 선택해주세요(원본은 교체할 수 없습니다).</p>
                <div className="mt-3 flex gap-2" role="group" aria-label="교체할 번호">
                  {GENERATION_NUMBERS.map((n) => (
                    <button key={n} type="button" aria-pressed={choice === n} disabled={busy}
                      onClick={() => setNoteLyricRegenDialog((prev) => (prev ? { ...prev, choice: prev.choice === n ? null : n } : prev))}
                      className={cn('h-10 w-10 rounded-full border text-sm font-black transition-colors', choice === n ? 'border-[#FF7A72] bg-[#FF7A72] text-[#101010]' : 'border-white/20 bg-white/5 text-white/85 hover:border-[#FF7A72]')}>{n}</button>
                  ))}
                </div>
                {choice && <p className="mt-3 text-[#FFC1BC]">{choice}번을 새 가사로 교체합니다. {linked.length ? `${choice}번에 연결된 수정본 ${linked.join('·')}(${linked.length}개)도 함께 삭제됩니다.` : '연결된 수정본은 없습니다.'}</p>}
                <p className="mt-2 text-xs text-white/55">새 가사 생성에 성공한 뒤에만 교체되며, 실패하거나 취소하면 기존 가사는 그대로 남습니다.</p>
              </div>
            )}
            {cleanup > 0 && view && <NoteCleanupTargets versions={view.versions} ids={view.versions.duplicateIds} heading="함께 정리되는 중복 기록(같은 위치에서 확실히 대체된 이전 버전)" />}
          </NoteVersionDialogShell>
        );
      })()}

      {noteVersionDialog && typeof document !== 'undefined' && (() => {
        const dialog = noteVersionDialog;
        const busy = noteVersionSubmitRef.current || isTranslating;
        if (dialog.kind === 'leave') {
          return (
            <NoteVersionDialogShell label="저장하지 않은 가사 수정" title="저장하지 않은 가사 수정" busy={busy} onClose={closeNoteVersionDialog}
              actions={<>
                <button type="button" disabled={busy} className={noteDialogPrimary}
                  onClick={() => { setNoteVersionDialog(null); requestNoteLyricSave(dialog.proceed); }}>저장하고 닫기</button>
                <button type="button" disabled={busy} className={noteDialogSecondary}
                  onClick={() => { noteLyricDirtyRef.current = false; setNoteVersionDialog(null); cancelModalEditing(); dialog.proceed(); }}>저장하지 않고 닫기</button>
                <button type="button" disabled={busy} className={noteDialogSecondary} onClick={closeNoteVersionDialog}>계속 편집하기</button>
              </>}>
              <p>수정한 가사를 아직 저장하지 않았습니다. 저장하지 않고 닫으면 수정 내용이 사라집니다.</p>
              <p className="mt-2 text-xs text-white/55">저장하려면 저장 위치(A·B·C)를 고르고 확인해야 합니다. 원본과 생성 가사는 바뀌지 않습니다.</p>
            </NoteVersionDialogShell>
          );
        }
        const view = selectedSong ? readNoteLyricView(selectedSong, dialog.slot) : null;
        if (dialog.kind === 'cleanup') {
          const hidden = view?.versions.hidden || [];
          const pickedRows = hidden.filter((h) => dialog.picked.includes(h.entry.id));
          const dupIds = hidden.filter((h) => h.kind === 'duplicate').map((h) => h.entry.id);
          const freed = pickedRows.reduce((sum, h) => sum + describeLyricEntry(h.entry).bytes, 0);
          const toggle = (id: string) => setNoteVersionDialog((prev) => prev && prev.kind === 'cleanup' ? { ...prev, picked: prev.picked.includes(id) ? prev.picked.filter((x) => x !== id) : [...prev.picked, id] } : prev);
          if (dialog.stage === 'confirm' && view) {
            return (
              <NoteVersionDialogShell label="이전 기록 정리 확인" title="선택한 기록 삭제" busy={busy} onClose={closeNoteVersionDialog}
                actions={<>
                  <button type="button" disabled={busy || !pickedRows.length} className={noteDialogPrimary} onClick={() => { void confirmNoteCleanup(dialog); }}>
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />}삭제
                  </button>
                  <button type="button" disabled={busy} className={noteDialogSecondary} onClick={() => setNoteVersionDialog({ ...dialog, stage: 'pick' })}>목록으로</button>
                  <button type="button" disabled={busy} className={noteDialogSecondary} onClick={closeNoteVersionDialog}>취소</button>
                </>}>
                <p>아래 이전 기록 <b className="text-[#FFC1BC]">{pickedRows.length}개</b>를 삭제합니다(약 {Math.max(1, Math.round(freed / 1024))}KB 확보).</p>
                <NoteCleanupTargets versions={view.versions} ids={dialog.picked} heading="삭제 대상" />
                <p className="mt-2 text-xs text-white/55">연결된 수정본 영향: 화면에 보이는 원본·추가 생성 1~3·수정본 A·B·C와 현재 가사는 바뀌지 않습니다. 삭제는 기존 가사 저장 1회로 처리되며 실패하면 아무것도 지워지지 않습니다.</p>
              </NoteVersionDialogShell>
            );
          }
          return (
            <NoteVersionDialogShell label="이전 기록 정리" title="이전 기록 정리" busy={busy} onClose={closeNoteVersionDialog}
              actions={<>
                <button type="button" disabled={busy || !pickedRows.length} className={noteDialogPrimary} onClick={() => setNoteVersionDialog({ ...dialog, stage: 'confirm' })}>선택한 {pickedRows.length}개 삭제 확인</button>
                <button type="button" disabled={busy} className={noteDialogSecondary} onClick={closeNoteVersionDialog}>취소</button>
              </>}>
              {dialog.reason && <p className="mb-2 text-[#FFC1BC]">{dialog.reason}</p>}
              <p>보이지 않게 보존 중인 이전 기록입니다. 지울 기록을 직접 골라주세요. 최초 원본·현재 가사·화면에 보이는 버전은 목록에 없으며 삭제되지 않습니다.</p>
              <ul className="mt-3 max-h-60 space-y-1 overflow-y-auto" data-testid="note-cleanup-pick-list">
                {hidden.map((h) => { const d = describeLyricEntry(h.entry); const locked = h.kind === 'duplicate'; return (
                  <li key={h.entry.id}>
                    <label className={cn('flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-white/5', locked && 'opacity-80')}>
                      <input type="checkbox" className="mt-0.5" checked={dialog.picked.includes(h.entry.id)} disabled={busy || locked} onChange={() => toggle(h.entry.id)} />
                      <span className="break-words"><b className="text-white/90">{lyricHiddenEntryLabel(view!.versions, h)}</b> · {d.when} · “{d.preview}”{locked ? ' (확실한 중복: 저장 때 함께 정리)' : ''}</span>
                    </label>
                  </li>
                ); })}
              </ul>
              <div className="mt-2 flex gap-3 text-xs">
                <button type="button" className="underline" disabled={busy} onClick={() => setNoteVersionDialog({ ...dialog, picked: hidden.map((h) => h.entry.id) })}>모두 선택</button>
                <button type="button" className="underline" disabled={busy} onClick={() => setNoteVersionDialog({ ...dialog, picked: dupIds })}>선택 해제</button>
              </div>
            </NoteVersionDialogShell>
          );
        }
        if (dialog.kind === 'save') {
          const target = view ? `${lyricVersionParentLabel(view.versions, dialog.parent)}의 ${dialog.letter}` : dialog.letter;
          const cleanup = view?.versions.duplicateIds.length || 0;
          return (
            <NoteVersionDialogShell label="수정본 저장 확인" title={dialog.replace ? '수정본 덮어쓰기' : '수정본 저장'} busy={busy} onClose={closeNoteVersionDialog}
              actions={<>
                <button type="button" disabled={busy} className={noteDialogPrimary} onClick={() => { void confirmNoteVersionSave(dialog); }}>
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}{dialog.replace ? '덮어쓰기' : '저장'}
                </button>
                <button type="button" disabled={busy} className={noteDialogSecondary} onClick={closeNoteVersionDialog}>취소</button>
              </>}>
              <p className="text-base font-bold text-[#FFC1BC]">{target}</p>
              <p className="mt-2">{dialog.replace ? '이미 저장된 수정본을 지금 수정한 내용으로 덮어씁니다. 덮어쓴 수정본은 복구할 수 없습니다.' : '비어 있는 자리에 새 수정본으로 저장합니다.'}</p>
              <p className="mt-2 text-xs text-white/55">원본과 추가 생성 가사는 바뀌지 않습니다. 취소하면 편집 내용이 그대로 유지됩니다.</p>
              {cleanup > 0 && view && <NoteCleanupTargets versions={view.versions} ids={view.versions.duplicateIds} heading="함께 정리되는 중복 기록(같은 위치에서 확실히 대체된 이전 버전)" />}
            </NoteVersionDialogShell>
          );
        }
        const key = dialog.key;
        const isGen = key[0] === 'g';
        const gen = Number(key[1]) as GenerationNumber;
        const linked = view && isGen ? linkedEditLetters(view.versions, gen) : [];
        const name = view ? lyricVersionLabel(view.versions, key) : key;
        const cleanup = view?.versions.duplicateIds.length || 0;
        return (
          <NoteVersionDialogShell label="가사 삭제 확인" title={isGen ? `추가 생성 ${gen} 삭제` : `수정본 ${name} 삭제`} busy={busy} onClose={closeNoteVersionDialog}
            actions={<>
              <button type="button" disabled={busy} className={noteDialogPrimary} onClick={() => { void confirmNoteVersionDelete(dialog); }}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}삭제
              </button>
              <button type="button" disabled={busy} className={noteDialogSecondary} onClick={closeNoteVersionDialog}>취소</button>
            </>}>
            {isGen ? (
              <>
                <p>추가 생성 <b className="text-[#FFC1BC]">{gen}</b>번 가사를 삭제합니다.</p>
                <p className="mt-2">{linked.length ? `연결된 수정본 ${linked.map((x) => `${gen}-${x}`).join('·')}(${linked.length}개)도 함께 삭제됩니다.` : '연결된 수정본은 없습니다.'}</p>
                <p className="mt-2 text-xs text-white/55">최초 원본은 삭제되지 않으며, 다른 번호는 그대로 유지됩니다. 삭제한 가사는 복구할 수 없습니다.</p>
                {cleanup > 0 && view && <NoteCleanupTargets versions={view.versions} ids={view.versions.duplicateIds} heading="함께 정리되는 중복 기록(같은 위치에서 확실히 대체된 이전 버전)" />}
              </>
            ) : (
              <>
                <p>수정본 <b className="text-[#FFC1BC]">{name}</b>을 삭제합니다.</p>
                <p className="mt-2 text-xs text-white/55">원본과 추가 생성 가사는 바뀌지 않습니다. 삭제한 수정본은 복구할 수 없습니다.</p>
                {cleanup > 0 && view && <NoteCleanupTargets versions={view.versions} ids={view.versions.duplicateIds} heading="함께 정리되는 중복 기록(같은 위치에서 확실히 대체된 이전 버전)" />}
              </>
            )}
          </NoteVersionDialogShell>
        );
      })()}

      {musicNoteDeleteDialog && typeof document !== 'undefined' && createPortal(
        <div data-selection-keep="true" data-floating-menu="true"
          className="fixed inset-0 z-[510] flex items-center justify-center overflow-y-auto bg-black/45 p-4 backdrop-blur-sm"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => { event.stopPropagation(); if (event.target === event.currentTarget && !musicNoteDeleteBusy) setMusicNoteDeleteDialog(null); }}>
          <div className="relative w-full max-w-sm rounded-2xl bg-[#1a1a1a] p-6 text-white shadow-[0_24px_70px_rgba(0,0,0,0.78),0_0_30px_rgba(0,0,0,0.36)]"
            role="dialog" aria-modal="true" aria-label="곡 삭제 확인"
            onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
            <button type="button" aria-label="삭제 확인창 닫기" disabled={musicNoteDeleteBusy}
              onClick={() => setMusicNoteDeleteDialog(null)}
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-white/55 hover:text-white disabled:opacity-50">
              <X className="h-4 w-4" />
            </button>
            <div className="mb-6 pt-2 text-center">
              <h3 className="mb-2 text-xl font-black tracking-tight text-white">
                {musicNoteDeleteDialog.permanent ? '곡 영구 삭제' : musicNoteDeleteDialog.songs.length > 1 ? '선택한 곡 삭제' : '곡 삭제'}
              </h3>
              <p className="text-xs font-medium leading-5 text-white/55">
                {musicNoteDeleteDialog.permanent
                  ? `선택한 ${musicNoteDeleteDialog.songs.length}곡을 영구 삭제할까요? 이 작업은 되돌릴 수 없습니다.`
                  : musicNoteDeleteDialog.view === 'noteSpace'
                    ? `선택한 ${musicNoteDeleteDialog.songs.length}곡을 휴지통으로 이동할까요?`
                    : `선택한 ${musicNoteDeleteDialog.songs.length}곡을 현재 폴더에서 제거할까요? 원본 곡은 삭제되지 않습니다.`}
              </p>
            </div>
            <div className="space-y-3">
              <button type="button" disabled={musicNoteDeleteBusy} onClick={() => { void confirmMusicNoteDeleteDialog(); }}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#75464B] py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#86555B] disabled:opacity-50">
                {musicNoteDeleteBusy && <Loader2 className="h-4 w-4 animate-spin"/>}
                {musicNoteDeleteDialog.permanent ? '영구 삭제' : musicNoteDeleteDialog.view === 'noteSpace' ? '휴지통으로 이동' : '삭제'}
              </button>
              <button type="button" disabled={musicNoteDeleteBusy} onClick={() => setMusicNoteDeleteDialog(null)}
                className="w-full rounded-xl bg-[#444447] py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#555559] disabled:opacity-50">취소</button>
            </div>
          </div>
        </div>, document.body
      )}

      <AnimatePresence>
        {explorePublicationDialog && (
          <StudioCenterModalPortal themeClassName="soridraw-explore-publication-modal-portal">
            <motion.div
              initial={{ opacity: 1 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 1 }}
              transition={{ duration: 0 }}
              className="pointer-events-auto fixed inset-0 z-[430] flex items-end justify-center bg-black/58 px-4 py-5 backdrop-blur-sm md:items-center"
              style={{ pointerEvents: 'auto', touchAction: 'manipulation' }}
              onPointerDown={(event) => event.stopPropagation()}
              onMouseDown={(event) => event.stopPropagation()}
              onTouchStart={(event) => event.stopPropagation()}
              onClick={() => {
                if (explorePublicationBusyId !== explorePublicationDialog.sourceId) {
                  setExplorePublicationDialog(null);
                  setExplorePublicationPrivateConfirm(false);
                }
              }}
            >
              <motion.div
                initial={{ opacity: 1, y: 0, scale: 1 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0 }}
                className="pointer-events-auto w-full max-w-[430px] max-h-[calc(100dvh-2.5rem)] overflow-y-auto rounded-[28px] bg-[#1b1b1b] p-5 shadow-[0_28px_90px_rgba(0,0,0,0.6)] md:p-6"
                style={{ pointerEvents: 'auto' }}
                onPointerDown={(event) => event.stopPropagation()}
                onMouseDown={(event) => event.stopPropagation()}
                onTouchStart={(event) => event.stopPropagation()}
                onClick={(event) => event.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-[0.24em] text-[#FFC1BC]/72">Explore</p>
                    <h3 className="mt-1 text-xl font-black text-white">공개 설정</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (explorePublicationBusyId !== explorePublicationDialog.sourceId) {
                        setExplorePublicationDialog(null);
                        setExplorePublicationPrivateConfirm(false);
                      }
                    }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.055] text-white/50 transition-all hover:bg-white/[0.09] hover:text-white"
                    aria-label="공개 설정 닫기"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <PublicationTitleEditor source={explorePublicationDialog.song} title={getCombinedFavoriteTitle(explorePublicationDialog.song)}
                  draft={explorePublicationDialog.titleDraft} busy={explorePublicationBusyId === explorePublicationDialog.sourceId}
                  onDraftChange={(titleDraft) => {setExplorePublicationPrivateConfirm(false);setExplorePublicationDialog(current=>current?{...current,titleDraft}:current);}} />
                {getFavoriteSunoLinks(explorePublicationDialog.song).length === 1 && <PublicationSingleCover coverUrl={getFavoriteSunoLinks(explorePublicationDialog.song)[0]?.coverUrl}
                  title={String(getFavoriteSunoLinks(explorePublicationDialog.song)[0]?.title || getCombinedFavoriteTitle(explorePublicationDialog.song) || '수노 곡 1').trim()}
                  available={isConnectedFavoriteSunoLink(getFavoriteSunoLinks(explorePublicationDialog.song)[0])}/>}
                {getFavoriteSunoLinks(explorePublicationDialog.song).length > 1 && (
                  <div className="mt-5">
                    <div className="flex items-center justify-between gap-3 px-0.5">
                      <span className="text-[11px] font-black text-white/72">공개할 곡 선택</span>
                      <span className="text-[10px] font-semibold text-white/30">2곡 중 1곡</span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2.5">
                      {getFavoriteSunoLinks(explorePublicationDialog.song).slice(0, 2).map((link, index) => {
                        const safeIndex = (index === 1 ? 1 : 0) as 0 | 1;
                        const selected = explorePublicationDialog.selectedSunoIndex === safeIndex;
                        const connected = isConnectedFavoriteSunoLink(link);
                        const label = String(link?.title || `수노 곡 ${index + 1}`).trim();
                        return (
                          <button
                            key={String(link?.url || index)}
                            type="button"
                            aria-pressed={selected}
                            disabled={explorePublicationBusyId === explorePublicationDialog.sourceId || !connected}
                            onClick={() => {
                              setExplorePublicationPrivateConfirm(false);
                              setExplorePublicationDialog((current) => current
                                ? { ...current, selectedSunoIndex: safeIndex }
                                : current);
                            }}
                            className={cn(
                              "overflow-hidden rounded-2xl border text-left transition-all disabled:cursor-not-allowed disabled:opacity-40",
                              selected
                                ? "border-[#FF7A72]/70 bg-[#FF7A72]/10 shadow-[0_8px_24px_rgba(255,122,114,0.12)]"
                                : "border-white/[0.08] bg-white/[0.035] hover:border-white/[0.16] hover:bg-white/[0.055]"
                            )}
                          >
                            <div className="relative aspect-[16/9] overflow-hidden bg-black/24">
                              {String(link?.coverUrl || '').trim() ? (
                                <img src={String(link.coverUrl)} alt="" className="h-full w-full object-cover" />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-white/28">
                                  <Music className="h-6 w-6" />
                                </div>
                              )}
                              <span className={cn(
                                "absolute left-2 top-2 rounded-full px-2 py-1 text-[9px] font-black",
                                selected ? "bg-[#FF7A72] text-white" : "bg-black/65 text-white/65"
                              )}>
                                {selected ? '선택' : `${index + 1}번`}
                              </span>
                            </div>
                            <div className="px-3 py-2.5">
                              <div className="truncate text-[11px] font-black text-white/82">{label}</div>
                              <div className={cn("mt-1 text-[9px] font-bold", connected ? "text-white/30" : "text-red-300/65")}>
                                {connected ? '공개 가능' : '연결 확인 필요'}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="mt-6 space-y-2.5">
                  {([
                    { key: 'allowNextSongApply', label: '다음곡에 적용 허용', description: '다른 사용자가 이 곡의 공개 설정을 다음곡에 활용할 수 있습니다.' },
                    { key: 'allowFollowerSave', label: '팔로워 곡 저장 허용', description: '나를 팔로우한 사용자가 이 공개곡을 공유 노트에 저장할 수 있습니다.' },
                    { key: 'profilePinned', label: '공개 프로필에 고정', description: '공개 프로필의 상단에 이 곡을 고정합니다.' },
                  ] as const).map((item) => {
                    const active = explorePublicationDialog.options[item.key];
                    return (
                      <button
                        key={item.key}
                        type="button"
                        role="switch"
                        aria-checked={active}
                        onClick={() => updateFavoriteExplorePublicationDialogOption(item.key)}
                        className="flex w-full items-center gap-4 rounded-2xl bg-white/[0.045] px-4 py-3.5 text-left transition-all hover:bg-white/[0.07]"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-black text-white/88">{item.label}</span>
                          <span className="mt-1 block text-[11px] leading-5 text-white/38">{item.description}</span>
                        </span>
                        <span
                          className={cn(
                            "relative h-7 w-12 shrink-0 rounded-full transition-all",
                            active ? "bg-[#FF7A72]" : "bg-white/[0.11]"
                          )}
                        >
                          <span
                            className={cn(
                              "absolute top-1 h-5 w-5 rounded-full bg-white shadow-[0_2px_8px_rgba(0,0,0,0.28)] transition-all",
                              active ? "left-6" : "left-1"
                            )}
                          />
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-6 grid gap-2">
                  <button
                    type="button"
                    onClick={() => void submitFavoriteExplorePublicationDialog()}
                    disabled={explorePublicationBusyId === explorePublicationDialog.sourceId}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#FF7A72] text-sm font-black text-white shadow-[0_12px_28px_rgba(255,122,114,0.18)] transition-all hover:bg-[#FF8C85] disabled:cursor-wait disabled:opacity-45"
                  >
                    {explorePublicationBusyId === explorePublicationDialog.sourceId && <Loader2 className="h-4 w-4 animate-spin" />}
                    {explorePublicationDialog.state.status === 'public' ? '저장' : '공개'}
                  </button>

                  {explorePublicationDialog.state.status === 'public' && (
                    <button
                      type="button"
                      onClick={() => void makeFavoriteExplorePublicationPrivate()}
                      disabled={explorePublicationBusyId === explorePublicationDialog.sourceId}
                      className={cn(
                        "flex h-11 w-full items-center justify-center rounded-2xl text-sm font-black transition-all disabled:cursor-wait disabled:opacity-45",
                        explorePublicationPrivateConfirm
                          ? "bg-red-500/18 text-red-200 hover:bg-red-500/24"
                          : "bg-white/[0.055] text-white/48 hover:bg-white/[0.085] hover:text-white/78"
                      )}
                    >
                      {explorePublicationPrivateConfirm ? '비공개 전환 확인' : '비공개로 전환'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      if (explorePublicationBusyId !== explorePublicationDialog.sourceId) {
                        setExplorePublicationDialog(null);
                        setExplorePublicationPrivateConfirm(false);
                      }
                    }}
                    className="h-10 w-full rounded-2xl bg-transparent text-xs font-bold text-white/30 transition-colors hover:text-white/60"
                  >
                    취소
                  </button>
                </div>
              </motion.div>
            </motion.div>
          </StudioCenterModalPortal>
        )}
      </AnimatePresence>

      {musicNoteFolderPicker && typeof document !== 'undefined' && createPortal(
          <motion.div
            data-selection-keep="true"
            data-floating-menu="true"
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 1 }}
            transition={{ duration: 0 }}
            className="fixed inset-0 z-[220] flex items-center justify-center overflow-y-auto bg-black/55 px-4 py-4 backdrop-blur-sm"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              if (event.target === event.currentTarget) {
                closeMusicNoteFolderPicker();
              }
            }}
          >
            <motion.div
              data-selection-keep="true"
              data-floating-menu="true"
              initial={{ opacity: 1, y: 0, scale: 1 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0 }}
              className="w-full max-w-[420px] max-h-[calc(100dvh-24px)] overflow-y-auto rounded-[28px] bg-[#1a1a1a] p-5 shadow-[0_24px_70px_rgba(0,0,0,0.78),0_0_30px_rgba(0,0,0,0.36)]"
              role="dialog"
              aria-modal="true"
              aria-label="폴더 저장"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.24em] text-[#FFC1BC]/75">music note folder</p>
                  <h3 className="mt-1 text-lg font-black text-white">폴더 저장</h3>
                  <p className="mt-1 text-xs leading-5 text-white/45">
                    {musicNoteFolderPicker.mode === 'sharedNote' ? '공유 노트 폴더를 선택하세요.' : '마이 노트 폴더를 선택하세요.'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button type="button" aria-label="선택한 폴더로 저장 확인" title="선택한 폴더로 저장"
                    disabled={folderPickerBusy || (musicNoteFolderPicker.mode === 'myNote'
                      ? musicNoteFolderTargetIds.length === musicNoteFolderInitialIds.length
                        && musicNoteFolderTargetIds.every(id => musicNoteFolderInitialIds.includes(id))
                      : !musicNoteFolderTargetId)}
                    onClick={() => { void saveSongsToMusicNoteFolder(musicNoteFolderTargetId || ''); }}
                    className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FF8C85] text-[#1a1a1a] transition-colors hover:bg-[#FFAAA4] disabled:cursor-not-allowed disabled:bg-[#303033] disabled:text-white/25">
                    <Check className="h-5 w-5" strokeWidth={3} />
                  </button>
                  <button type="button" aria-label="폴더 선택 취소"
                    disabled={folderPickerBusy}
                    onClick={closeMusicNoteFolderPicker}
                    className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#2c2c2e] text-white/55 transition-colors hover:bg-[#38383b] hover:text-white">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="mt-5 grid gap-2">
                {(musicNoteFolderPicker.mode === 'sharedNote' ? sharedNoteFolders : myNoteFolders).map((folder) => {
                  const isChecked = musicNoteFolderPicker.mode === 'myNote'
                    ? musicNoteFolderTargetIds.includes(folder.id) : musicNoteFolderTargetId === folder.id;
                  return (
                    <button
                      key={folder.id}
                      type="button"
                      aria-pressed={isChecked}
                      disabled={folderPickerBusy}
                      onClick={() => {
                        if (musicNoteFolderPicker.mode !== 'myNote') {
                          setMusicNoteFolderTargetId(folder.id);
                        } else {
                          setMusicNoteFolderTargetIds(prev => prev.includes(folder.id)
                            ? prev.filter(id => id !== folder.id)
                            : [...prev, folder.id]);
                        }
                      }}
                      className={cn(
                        'flex h-12 items-center justify-between rounded-2xl px-4 text-sm font-bold transition-colors',
                        isChecked
                          ? 'bg-[#38383b] text-white'
                          : 'bg-[#262628] text-white/75 hover:bg-[#303033] hover:text-white'
                      )}
                    >
                      <span className="inline-flex items-center gap-2"><FolderOutput className="h-4 w-4 text-[#FFC1BC]" />{folder.title}</span>
                      {isChecked && <Check className="h-4 w-4 text-[#FFC1BC]" />}
                    </button>
                  );
                })}

                {musicNoteFolderCreateTitle === null ? (
                  <button
                    type="button"
                    onClick={() => setMusicNoteFolderCreateTitle('')}
                    className="mt-1 flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#303033] px-4 text-sm font-black text-[#FFC1BC] transition-colors hover:bg-[#3b3b3e]"
                  >
                    <Plus className="h-4 w-4" /> 새 폴더 만들기
                  </button>
                ) : (
                  <div className="mt-1 flex h-12 items-center gap-2 rounded-2xl bg-[#262628] px-3">
                    <input
                      type="text"
                      value={musicNoteFolderCreateTitle}
                      onChange={(event) => setMusicNoteFolderCreateTitle(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.nativeEvent.isComposing) return;
                        if (event.key === 'Enter') commitCreateAndSaveMusicNoteFolder();
                        if (event.key === 'Escape') { event.stopPropagation(); setMusicNoteFolderCreateTitle(null); }
                      }}
                      placeholder="새 폴더명"
                      maxLength={20}
                      autoFocus
                      className="min-w-0 flex-1 bg-transparent text-sm font-bold text-white outline-none placeholder:text-white/25"
                    />
                    <button
                      type="button"
                      disabled={folderPickerBusy}
                      onClick={commitCreateAndSaveMusicNoteFolder}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FF7A72]/18 text-[#FFC1BC] transition-all hover:bg-[#FF7A72]/28 hover:text-white"
                      aria-label="새 폴더 생성 후 저장"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setMusicNoteFolderCreateTitle(null)}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-white/45 transition-all hover:text-white"
                      aria-label="새 폴더 생성 취소"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>,
          document.body
        )}

      <AnimatePresence>
        {favoriteToastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ duration: 0.16 }}
            className={cn(
              "fixed left-1/2 z-[160] -translate-x-1/2 rounded-2xl border border-white/10 bg-[#1c1c1c]/95 px-5 py-3 text-sm font-semibold text-white shadow-[0_18px_50px_rgba(0,0,0,0.45)] backdrop-blur-xl",
              isSelectionMode && selectedSongIds.length > 0 ? "bottom-[7.75rem] md:bottom-[8.75rem]" : "bottom-6"
            )}
          >
            <span className="inline-flex items-center gap-2 whitespace-pre-line">
              <Check className="h-4 w-4 text-[#FF7A72]" />
              {favoriteToastMessage}
            </span>
          </motion.div>
        )}
      </AnimatePresence>


      <AnimatePresence>
        {sunoUrlEditorSong && (
          <motion.div initial={{ opacity: 1 }} animate={{ opacity: 1 }} exit={{ opacity: 1 }} transition={{ duration: 0 }} className="fixed inset-0 z-[320] flex items-center justify-center bg-black/70 px-4 backdrop-blur-sm" onClick={closeFavoriteSunoUrlEditor}>
            <motion.div initial={{ opacity: 1, scale: 1, y: 0 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0 }} className="w-full max-w-[520px] md:max-w-[680px] overflow-hidden rounded-[28px] border border-[#FF7A72]/25 bg-[#181818] p-5 shadow-2xl" onClick={(event) => event.stopPropagation()}>
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-[0.28em] text-[#FFC1BC]/80">suno url</div>
                  <h3 className="mt-1 text-xl font-bold text-white">수노 URL 연결</h3>
                  <p className="mt-1 truncate text-sm text-white/45">{getCombinedFavoriteTitle(sunoUrlEditorSong)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <SunoUrlMobileGuideButton />
                  <button
                    type="button"
                    onClick={() => window.open('https://suno.com/create', '_blank', 'noopener,noreferrer')}
                    className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035] transition-all hover:scale-[1.04] hover:border-[#FFC1BC]/35 hover:shadow-[0_8px_24px_rgba(255,193,188,0.18)]"
                    aria-label="수노 열기"
                  >
                    <img src="/suno-icon.webp" alt="SUNO" className="h-full w-full rounded-2xl object-cover" />
                  </button>
                  <button type="button" onClick={closeFavoriteSunoUrlEditor} className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.035] text-white/65 transition-all hover:text-white"><X className="h-4 w-4" /></button>
                </div>
              </div>
              <div className="mt-5">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {[0, 1].map((index) => (
                    <div key={`suno-url-modal-${index}`} className="rounded-2xl border border-white/10 bg-black/15 p-3">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-[#FF8C85]">수노 URL {index + 1}</span>
                        <button
                          type="button"
                          onClick={() => setSunoUrlMainIndex(index as 0 | 1)}
                          disabled={!sunoUrlInputs[index].trim()}
                          className={cn(
                            'inline-flex h-8 items-center justify-center rounded-xl border px-3 text-[11px] font-bold transition-all disabled:cursor-not-allowed disabled:opacity-35',
                            sunoUrlMainIndex === index ? 'border-[#FF8C85]/65 bg-[#FF7A72]/24 text-[#FFC1BC]' : 'border-white/10 bg-white/[0.035] text-white/50 hover:text-white/75'
                          )}
                        >
                          {sunoUrlMainIndex === index ? '1순위' : '1순위로'}
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          autoFocus={index === 0}
                          value={sunoUrlInputs[index]}
                          onChange={(event) => {
                            const next = [...sunoUrlInputs] as [string, string];
                            next[index] = event.target.value;
                            setSunoUrlInputs(next);
                            setSunoUrlError('');
                            setSunoUrlSaveStatus('idle');
                            if (!event.target.value.trim() && sunoUrlMainIndex === index) setSunoUrlMainIndex(index === 0 ? 1 : 0);
                          }}
                          placeholder={index === 0 ? 'https://suno.com/song/...  또는 https://suno.com/s/...' : '두 번째 수노 URL 선택 입력'}
                          className="w-full rounded-2xl border border-black/20 bg-black/20 pl-4 pr-10 py-3 text-sm text-white/82 outline-none transition-all placeholder:text-white/25 focus:border-[#FF6A5C]/70"
                        />
                        {sunoUrlInputs[index] && (
                          <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center justify-center">
                            <button
                              type="button"
                              onClick={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                const next = [...sunoUrlInputs] as [string, string];
                                next[index] = '';
                                setSunoUrlInputs(next);
                                setSunoUrlError('');
                                setSunoUrlSaveStatus('idle');
                                if (sunoUrlMainIndex === index) {
                                  setSunoUrlMainIndex(index === 0 ? 1 : 0);
                                }
                              }}
                              className="soridraw-no-active-translate flex h-6 w-6 items-center justify-center rounded-full bg-white/[0.08] text-white/40 transition-all hover:bg-white/[0.16] hover:text-white/80 active:scale-95 origin-center"
                              aria-label="URL 비우기"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                {sunoUrlError ? <p className="mt-2 text-xs font-semibold text-red-300">{sunoUrlError}</p> : <p className="mt-2 text-xs leading-5 text-white/38">수노에서 한 번에 생성된 2곡까지 연결할 수 있습니다. 1순위 곡이 목록의 메인 커버/재생 대상이 됩니다.</p>}
              </div>
              <div className="mt-5 flex flex-wrap justify-end gap-2">
                {getFavoriteSunoShareUrl(sunoUrlEditorSong) && (
                  <button type="button" onClick={() => removeFavoriteSunoShareUrl(sunoUrlEditorSong)} className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.035] px-4 text-sm font-semibold text-white/60 transition-all hover:text-red-300"><Trash2 className="h-4 w-4" />전체 제거</button>
                )}
                <button type="button" onClick={closeFavoriteSunoUrlEditor} className="inline-flex h-11 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.035] px-4 text-sm font-semibold text-white/70 transition-all hover:text-white">취소</button>
                <button type="button" onClick={() => saveFavoriteSunoShareUrls(sunoUrlEditorSong, sunoUrlInputs, sunoUrlMainIndex)} disabled={sunoUrlSaveStatus === 'saving' || !sunoUrlInputs.some(value => value.trim())} className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-[#FF7A72] px-4 text-sm font-bold text-white shadow-[0_10px_24px_rgba(255,122,114,0.18)] transition-all hover:bg-[#FF8C85] disabled:cursor-not-allowed disabled:opacity-35">
                  {sunoUrlSaveStatus === 'saving' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  {sunoUrlSaveStatus === 'saving' ? '저장 중...' : sunoUrlSaveStatus === 'saved' ? '저장 완료' : '저장'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lyrics Modal */}
      <StudioCenterModalPortal themeClassName="soridraw-musicnote-theme">
      <AnimatePresence>
        {selectedSong && (
          <div className="soridraw-detail-modal-frame fixed inset-0 z-[350] flex items-center justify-center p-3 md:p-6 font-sans">
            <motion.div
              initial={{ opacity: 1 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 1 }}
              transition={{ duration: 0 }}
              onClick={() => closeSelectedSong()}
              className="soridraw-detail-modal-backdrop absolute inset-0 bg-black/60 backdrop-blur-[5px]"
            />
            <motion.div
              initial={{ opacity: 1, scale: 1, y: 0 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0 }}
              className="soridraw-musicnote-detail-panel relative flex w-full max-w-[1120px] flex-col overflow-hidden rounded-[32px] border border-white/10 bg-[#131313] shadow-[0_40px_140px_rgba(0,0,0,0.58)] max-h-[92vh] musicnote-edit-mobile-boost"
              aria-busy={isFavoriteDetailOpening}
              onClick={(e) => e.stopPropagation()}
            >
              {isFavoriteDetailOpening && (
                <div className="absolute inset-0 z-[400] flex flex-col items-center justify-center gap-3 bg-[#131313]/95 text-sm text-white/70" role="status" aria-live="polite">
                  <Loader2 aria-hidden="true" className="h-6 w-6 animate-spin text-[#FF7A72]" />
                  곡 상세 정보를 확인하는 중...
                  <button type="button" autoFocus onClick={() => void closeSelectedSong()} className="mt-2 rounded-xl bg-white/10 px-4 py-2 text-xs text-white/80">
                    닫기
                  </button>
                </div>
              )}
              <style>{`
                  .musicnote-edit-mobile-boost {
                    --mn-edit-hot: #FF6F5F;
                    --mn-edit-hot-2: #FF927F;
                    --mn-edit-hot-soft: rgba(255, 92, 82, 0.24);
                    --mn-edit-hot-border: rgba(255, 112, 102, 0.48);
                    --mn-edit-hot-glow: rgba(255, 92, 82, 0.28);
                  }

                  .musicnote-edit-mobile-boost [class*="FFAAA3"],
                  .musicnote-edit-mobile-boost [class*="F2B8AE"] {
                    color: var(--mn-edit-hot-2) !important;
                  }

                  .musicnote-edit-mobile-boost [class*="D85C56"],
                  .musicnote-edit-mobile-boost [class*="C76559"] {
                    border-color: var(--mn-edit-hot-border) !important;
                    background-color: var(--mn-edit-hot-soft) !important;
                    color: #FFD7CF !important;
                    box-shadow: 0 0 0 1px rgba(255, 112, 102, 0.12), 0 10px 28px rgba(255, 92, 82, 0.10) !important;
                  }

                  .musicnote-edit-mobile-boost button[class*="D85C56"],
                  .musicnote-edit-mobile-boost button[class*="C76559"],
                  .musicnote-edit-mobile-boost [role="button"][class*="D85C56"],
                  .musicnote-edit-mobile-boost [role="button"][class*="C76559"] {
                    filter: saturate(1.28) brightness(1.12);
                  }

                  .musicnote-edit-mobile-boost [class*="D45A66"],
                  .musicnote-edit-mobile-boost [class*="F07882"] {
                    border-color: rgba(255, 118, 136, 0.52) !important;
                    background-color: rgba(255, 92, 112, 0.18) !important;
                    color: #FF9CA7 !important;
                  }

                  .musicnote-edit-mobile-boost input:focus,
                  .musicnote-edit-mobile-boost textarea:focus {
                    border-color: rgba(255, 112, 102, 0.62) !important;
                    box-shadow: 0 0 0 1px rgba(255, 112, 102, 0.18), 0 0 22px rgba(255, 92, 82, 0.16) !important;
                  }
.musicnote-edit-mobile-boost .mn-mobile-edit-color-wash {
                    opacity: 1 !important;
                  }
              `}</style>
              <div className="mn-mobile-edit-color-wash pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200" style={{
                background: 'radial-gradient(circle at top, rgba(255, 92, 82, 0.14), transparent 34%), radial-gradient(circle at bottom right, rgba(255, 112, 102, 0.10), transparent 30%)'
              }} />
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(172,107,105,0.10),transparent_34%),radial-gradient(circle_at_bottom_right,rgba(172,107,105,0.08),transparent_28%)]" />

              <div inert={isFavoriteDetailOpening} className="relative flex items-center justify-between gap-4 border-b border-black/20 px-5 py-4 md:px-8 md:py-5">
                <div className="min-w-0">
                  <div className="flex min-w-0 items-center gap-2 text-[11px] font-bold uppercase tracking-[0.32em] text-[#FF8C85]">
                    <span className="shrink-0">music note detail</span>
                    {!isSelectedSongReadOnly && favoriteDetailSaveStatus !== 'idle' && (
                      <span
                        data-music-note-detail-save-status={favoriteDetailSaveStatus}
                        className={cn(
                          'min-w-0 truncate text-[10px] font-semibold normal-case tracking-normal',
                          favoriteDetailSaveStatus === 'saved' ? 'text-emerald-300/70' : 'text-white/45'
                        )}
                      >
                        {favoriteDetailSaveStatus === 'pending' ? '저장 대기' : favoriteDetailSaveStatus === 'saving' ? '저장 중…' : '저장됨'}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1 text-[27px] font-bold tracking-tight text-white md:text-[32px]">{isSelectedSongReadOnly ? '디테일' : '디테일 & Edit'}</h3>
                </div>
                <div className="flex shrink-0 items-center gap-4">
                  {!isSelectedSongReadOnly && (
                  <a
                    href="https://suno.com/create"
                    target="_blank"
                    rel="noopener noreferrer"
                    onMouseEnter={() => onHover({ id: 'detail-suno', label: 'SUNO', description: 'Suno 생성 페이지를 엽니다.' })}
                    onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
                    onTouchStart={() => onLongPressStart({ id: 'detail-suno', label: 'SUNO', description: 'Suno 생성 페이지를 엽니다.' })}
                    onTouchEnd={onLongPressEnd}
                    className={cn(
                      'inline-flex h-14 w-14 items-center justify-center overflow-hidden rounded-[18px] border border-white/12 bg-white/[0.025] p-1 transition-all hover:bg-white/[0.06] hover:scale-[1.03]',
                      isEditing && 'pointer-events-none opacity-35'
                    )}
                  >
                    <img src="/suno-icon.webp" alt="SUNO" className="h-full w-full rounded-[14px] object-cover" />
                  </a>
                  )}
                  <button
                    onClick={() => closeSelectedSong()}
                    onMouseEnter={() => onHover({ id: 'detail-close', label: '닫기', description: '상세정보 창을 닫습니다.' })}
                    onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
                    onTouchStart={() => onLongPressStart({ id: 'detail-close', label: '닫기', description: '상세정보 창을 닫습니다.' })}
                    onTouchEnd={onLongPressEnd}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03] text-white/60 transition-all hover:text-[#FFC1BC]"
                  >
                    <X className="h-6 w-6" />
                  </button>
                </div>
              </div>

              <div inert={isFavoriteDetailOpening} ref={detailScrollContainerRef} className="relative flex-1 overflow-y-auto overscroll-contain custom-scrollbar px-4 py-4 md:px-8 md:py-7 space-y-5" style={{ overscrollBehavior: 'contain' }}>
                <section className="rounded-[30px] border border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.03),rgba(255,255,255,0.015))] px-5 py-5 md:px-7 md:py-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-[0.32em] text-[#FFC1BC]">title</div>
                      <h4 className="mt-1 text-2xl font-bold text-white">제목</h4>
                    </div>
                    <div className="flex items-center gap-2">
                      {!isEditing && !isSelectedSongReadOnly && (
                        <button
                          disabled={!!noteLyricBusy}
                          onClick={() => {
                            if (noteLyricBusyRef.current) return;
                            setIsEditing(true);
                            setActiveEditSection('title');
                          }}
                          onMouseEnter={() => onHover({ id: 'detail-title-edit', label: '제목 수정', description: '곡 제목을 수정합니다.' })}
                          onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
                          onTouchStart={() => onLongPressStart({ id: 'detail-title-edit', label: '제목 수정', description: '곡 제목을 수정합니다.' })}
                          onTouchEnd={onLongPressEnd}
                          className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03] text-white/70 transition-all hover:text-[#FFC1BC]"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                      )}
                      {isEditing && activeEditSection === 'title' && (
                        <>
                          {isTitleEditChanged && (
                            <button
                              onClick={handleSave}
                              disabled={isTranslating}
                              onMouseEnter={() => onHover({ id: 'detail-title-save', label: '저장', description: '수정한 제목을 저장합니다.' })}
                              onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
                              onTouchStart={() => onLongPressStart({ id: 'detail-title-save', label: '저장', description: '수정한 제목을 저장합니다.' })}
                              onTouchEnd={onLongPressEnd}
                              className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/12 bg-white/[0.045] text-white/82 transition-all hover:text-[#FFC1BC] disabled:opacity-60"
                            >
                              {isTranslating ? <div className="h-4 w-4 rounded-full border-2 border-white/25 border-t-white animate-spin" /> : <Check className="h-4 w-4" />}
                            </button>
                          )}
                          <button
                            onClick={cancelModalEditing}
                            onMouseEnter={() => onHover({ id: 'detail-title-cancel', label: '취소', description: '제목 수정을 취소합니다.' })}
                            onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
                            onTouchStart={() => onLongPressStart({ id: 'detail-title-cancel', label: '취소', description: '제목 수정을 취소합니다.' })}
                            onTouchEnd={onLongPressEnd}
                            className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-white/70 transition-all hover:text-[#FFC1BC]"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </>
                      )}
                      <button
                        onClick={() => copyToClipboard(getCombinedFavoriteCopyText(selectedSong), 'title-all')}
                        onMouseEnter={() => onHover({ id: 'detail-title-copy', label: '제목 복사', description: '한글/외국어 제목만 복사합니다.' })}
                        onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
                        onTouchStart={() => onLongPressStart({ id: 'detail-title-copy', label: '제목 복사', description: '한글/외국어 제목만 복사합니다.' })}
                        onTouchEnd={onLongPressEnd}
                        className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.035] px-3 text-[12px] font-semibold text-white/72 transition-all hover:text-[#FFC1BC]"
                      >
                        {copiedType === 'title-all' ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
                        <span className="hidden sm:inline">제목 복사</span>
                      </button>
                    </div>
                  </div>

                  <div className="mt-6 text-center">
                    {isEditing && activeEditSection === 'title' ? (
                      <div className="mx-auto grid w-full max-w-[820px] gap-3 text-left">
                        <label className="block">
                          <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.28em] text-white/42">장르</span>
                          <input
                            value={editedTitleGenre}
                            onChange={(e) => setEditedTitleGenre(e.target.value)}
                            placeholder="Tropical House"
                            className="w-full rounded-2xl border border-white/10 bg-black/15 px-4 py-3 text-center text-[15px] font-bold leading-tight text-white outline-none transition-all focus:border-[#FF7A72]/35 md:text-[18px]"
                          />
                        </label>
                        <label className="block">
                          <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.28em] text-white/42">한국어</span>
                          <input
                            value={editedKoreanTitle}
                            onChange={(e) => setEditedKoreanTitle(e.target.value)}
                            placeholder="한국어 제목"
                            className="w-full rounded-2xl border border-white/10 bg-black/15 px-5 py-3 text-center text-[24px] font-extrabold leading-tight tracking-tight text-white outline-none transition-all focus:border-[#FF7A72]/35 md:text-[34px]"
                          />
                        </label>
                        <label className="block">
                          <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.28em] text-white/42">외국어</span>
                          <input
                            value={editedEnglishTitle}
                            onChange={(e) => setEditedEnglishTitle(e.target.value)}
                            placeholder="Foreign title"
                            className="w-full rounded-2xl border border-white/10 bg-black/15 px-5 py-3 text-center text-[18px] font-bold leading-tight text-white/86 outline-none transition-all focus:border-[#FF7A72]/35 md:text-[24px]"
                          />
                        </label>
                      </div>
                    ) : (
                      <>
                        {getDisplaySubGenre(selectedSong) && (
                          <p className="mx-auto mb-2 max-w-[720px] text-[13px] font-bold leading-tight text-white/54 md:text-[16px]">
                            [{getDisplaySubGenre(selectedSong)}]
                          </p>
                        )}
                        <h2 className="mx-auto max-w-[820px] text-[24px] font-extrabold leading-tight tracking-tight text-white md:text-[34px]">
                          {getFavoriteKoreanTitle(selectedSong)}
                        </h2>
                        {getFavoriteEnglishTitle(selectedSong) !== getFavoriteKoreanTitle(selectedSong) && (
                          <p className="mx-auto mt-3 max-w-[720px] text-[15px] font-semibold leading-tight text-white/64 md:text-[21px]">
                            {getFavoriteEnglishTitle(selectedSong)}
                          </p>
                        )}
                      </>
                    )}

                    <div className="mt-4 flex flex-col items-center justify-center gap-1.5">
                      {getMusicNoteCreatorNickname(selectedSong) && (
                        <span className="rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-[12px] font-medium text-white/70">
                          제작자: {getMusicNoteCreatorNickname(selectedSong)}
                        </span>
                      )}
                      {getFavoriteDetailCreatedAt(selectedSong) && (
                        <span className="rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-[12px] font-medium text-white/70">
                          생성일: {getFavoriteDetailCreatedAt(selectedSong)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    <button
                      onClick={() => handlePopupToggleLock(selectedSong)}
                      disabled={isEditing}
                      onMouseEnter={() => onHover({ id: 'detail-lock', label: isMusicNoteCardLocked(selectedSong) ? '잠금 해제' : '잠금', description: isMusicNoteCardLocked(selectedSong) ? '이 곡의 잠금을 해제합니다.' : '이 곡을 삭제되지 않도록 잠급니다.' })}
                      onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
                      onTouchStart={() => onLongPressStart({ id: 'detail-lock', label: isMusicNoteCardLocked(selectedSong) ? '잠금 해제' : '잠금', description: isMusicNoteCardLocked(selectedSong) ? '이 곡의 잠금을 해제합니다.' : '이 곡을 삭제되지 않도록 잠급니다.' })}
                      onTouchEnd={onLongPressEnd}
                      data-soridraw-detail-lock-button="true"
                      data-locked={isMusicNoteCardLocked(selectedSong) ? 'true' : 'false'}
                      className={cn(
                        'soridraw-detail-state-button soridraw-detail-lock-state-button group inline-flex h-12 w-12 items-center justify-center rounded-2xl border text-sm transition-all disabled:cursor-not-allowed disabled:opacity-35',
                        isMusicNoteCardLocked(selectedSong)
                          ? 'border-transparent'
                          : 'border-transparent'
                      )}
                    >
                      {isMusicNoteCardLocked(selectedSong) ? (
                        <Lock className="soridraw-detail-lock-icon soridraw-detail-lock-icon--locked h-5 w-5" />
                      ) : (
                        <>
                          <Unlock className="soridraw-detail-lock-icon soridraw-detail-lock-icon--rest h-5 w-5 group-hover:hidden" />
                          <Lock className="soridraw-detail-lock-icon soridraw-detail-lock-icon--hover hidden h-5 w-5 group-hover:block" />
                        </>
                      )}
                    </button>
                    <button
                      data-detail-delete-button="true"
                      data-soridraw-detail-delete-button="true"
                      data-confirm={musicNoteDeleteDialog?.after === 'detail' ? 'true' : 'false'}
                      data-locked={isMusicNoteCardLocked(selectedSong) ? 'true' : 'false'}
                      onClick={() => handlePopupDelete(selectedSong)}
                      disabled={isEditing}
                      onMouseEnter={() => onHover({ id: 'detail-delete', label: '삭제', description: isMusicNoteCardLocked(selectedSong) ? '잠긴 곡은 삭제할 수 없습니다.' : '이 곡을 삭제합니다.' })}
                      onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
                      onTouchStart={() => onLongPressStart({ id: 'detail-delete', label: '삭제', description: isMusicNoteCardLocked(selectedSong) ? '잠긴 곡은 삭제할 수 없습니다.' : '이 곡을 삭제합니다.' })}
                      onTouchEnd={onLongPressEnd}
                      className={cn(
                        'soridraw-detail-state-button inline-flex h-12 w-12 items-center justify-center rounded-2xl border transition-all disabled:cursor-not-allowed disabled:opacity-35',
                        isMusicNoteCardLocked(selectedSong)
                          ? 'border-transparent bg-white/[0.03] text-white/18'
                          : 'border-transparent bg-white/[0.035] text-white/78 hover:bg-red-500/12 hover:text-red-500'
                      )}
                    >
                      <Trash2 className="h-5 w-5" />
                    </button>

                    {!isSelectedSongReadOnly && (
                      <button
                        type="button"
                        onClick={() => openFavoriteExplorePublicationDialog(selectedSong)}
                        disabled={isEditing || explorePublicationBusyId === getFavoriteDocumentId(selectedSong)}
                        aria-disabled={!canToggleFavoriteExplorePublication(selectedSong) || undefined}
                        data-soridraw-detail-public-button="true"
                        data-public={explorePublicationStateBySongId[getFavoriteDocumentId(selectedSong)]?.status === 'public' ? 'true' : 'false'}
                        onMouseEnter={() => onHover({
                          id: 'detail-explore-visibility',
                          label: explorePublicationStateBySongId[getFavoriteDocumentId(selectedSong)]?.status === 'public' ? '비공개' : '공개',
                          description: canToggleFavoriteExplorePublication(selectedSong)
                            ? (explorePublicationStateBySongId[getFavoriteDocumentId(selectedSong)]?.status === 'public' ? 'Explore에서 이 곡을 비공개로 전환합니다.' : '이 곡을 Explore에 공개합니다.')
                            : '수노 URL을 먼저 등록하고 정상 연결해주세요. 연결이 확인되면 Explore에 공개할 수 있습니다.',
                        })}
                        onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
                        className={cn(
                          // 색은 studioLayout.css 의 [data-soridraw-detail-public-button] 규칙이 상태별(비공개/공개/hover)로 결정한다. (#1603)
                          "inline-flex h-12 w-12 items-center justify-center rounded-2xl transition-all disabled:cursor-wait disabled:opacity-30",
                          !canToggleFavoriteExplorePublication(selectedSong) && "cursor-pointer"
                        )}
                        aria-label={explorePublicationStateBySongId[getFavoriteDocumentId(selectedSong)]?.status === 'public' ? 'Explore 비공개' : 'Explore 공개'}
                        title={canToggleFavoriteExplorePublication(selectedSong) ? undefined : '수노 URL을 등록하고 정상 연결해주세요.'}
                      >
                        {explorePublicationBusyId === getFavoriteDocumentId(selectedSong)
                          ? <Loader2 className="h-5 w-5 animate-spin" />
                          : <MusicNoteGlobeGridIcon className="h-6 w-6" thin />}
                      </button>
                    )}

                    {isEditing && isModified && (
                      <button
                        onClick={handleRestoreOriginal}
                        className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-4 text-sm font-semibold text-white/72 transition-all hover:text-[#FFC1BC]"
                      >
                        <ArrowLeft className="h-4 w-4" />
                        원본 복원
                      </button>
                    )}
                  </div>
                </section>

                <section className="rounded-[28px] border border-white/10 bg-white/[0.02] p-5 md:p-6">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold uppercase tracking-[0.28em] text-[#FFC1BC]">info set</div>
                        <h4 className="mt-1 text-[22px] font-bold text-white">키워드</h4>
                      </div>
                      <div className="-mt-1 flex shrink-0 items-center gap-2">
                      {!isEditing && (
                        <button
                          onClick={() => { void applyStoredRecipeToNext(selectedSong); }}
                          onMouseEnter={() => onHover({ id: 'popup-apply-next', label: '다음 곡에 적용', description: '이 곡의 모든 설정을 다음 곡 생성에 적용합니다.' })}
                          onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
                          onTouchStart={() => onLongPressStart({ id: 'popup-apply-next', label: '다음 곡에 적용', description: '이 곡의 모든 설정을 다음 곡 생성에 적용합니다.' })}
                          onTouchEnd={onLongPressEnd}
                          data-soridraw-button-variant="primary"
                          className="inline-flex h-[42px] min-w-[124px] items-center justify-center gap-2 rounded-xl bg-[#F4A900] px-4 text-[13px] font-black text-[#18110A] shadow-[0_12px_28px_rgba(244,169,0,0.18)] transition-all hover:bg-[#F7B31A] active:scale-95"
                        >
                          <RefreshCw className="h-[17px] w-[17px]" />
                          <span className="whitespace-nowrap font-black tracking-[-0.01em]">다음 곡에 적용</span>
                        </button>
                      )}
                      <button
                        onClick={() => setIsInfoExpanded((prev) => !prev)}
                        onMouseEnter={() => onHover({ id: 'detail-keyword-toggle', label: isInfoExpanded ? '키워드 접기' : '키워드 펼치기', description: isInfoExpanded ? '키워드와 핵심정보를 접습니다.' : '키워드와 핵심정보를 펼칩니다.' })}
                        onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
                        onTouchStart={() => onLongPressStart({ id: 'detail-keyword-toggle', label: isInfoExpanded ? '키워드 접기' : '키워드 펼치기', description: isInfoExpanded ? '키워드와 핵심정보를 접습니다.' : '키워드와 핵심정보를 펼칩니다.' })}
                        onTouchEnd={onLongPressEnd}
                        className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.035] text-white/70 transition-all hover:text-[#FFC1BC]"
                      >
                        {isInfoExpanded ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
                      </button>
                      </div>
                    </div>
                    <p className="text-sm leading-6 text-white/45">곡의 키워드와 핵심 정보를 확인합니다.</p>
                  </div>

                  {!isInfoExpanded && (
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[12px] text-white/68">
                        Genre: {getDisplaySubGenre(selectedSong) || '정보 없음'}
                      </span>
                      <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[12px] text-white/68">
                        Tempo: {selectedSong.appliedKeywords.tempo || '정보 없음'}
                      </span>
                      <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[12px] text-white/68">
                        {resolveKeywordsForDisplay(selectedSong).length}개 카테고리
                      </span>
                    </div>
                  )}

                  <AnimatePresence initial={false}>
                    {isInfoExpanded && (
                      <motion.div
                        initial={{ opacity: 0, height: 0, marginTop: 0 }}
                        animate={{ opacity: 1, height: 'auto', marginTop: 20 }}
                        exit={{ opacity: 0, height: 0, marginTop: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="grid gap-5 xl:grid-cols-[1.18fr_0.82fr]">
                          <section className="rounded-[24px] border border-black/20 bg-black/10 p-5">
                            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <div className="text-[11px] font-bold uppercase tracking-[0.28em] text-[#FFC1BC]">keywords</div>
                                <h4 className="mt-1 text-xl font-bold text-white">곡 키워드 & 스타일</h4>
                              </div>
                              {!isEditing && (
                                <button
                                  onClick={() => {
                                    const sections = resolveKeywordsForDisplay(selectedSong);
                                    const text = sections.map(s => s.items.map(i => i.label).join(', ')).join(', ');
                                    copyToClipboard(text, 'keywords');
                                  }}
                                  onMouseEnter={() => onHover({ id: 'detail-keywords-copy', label: '키워드 복사', description: '곡의 키워드와 스타일 정보를 복사합니다.' })}
                                  onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
                                  onTouchStart={() => onLongPressStart({ id: 'detail-keywords-copy', label: '키워드 복사', description: '곡의 키워드와 스타일 정보를 복사합니다.' })}
                                  onTouchEnd={onLongPressEnd}
                                  className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.035] text-white/70 transition-all hover:text-[#FFC1BC]"
                                >
                                  {copiedType === 'keywords' ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
                                </button>
                              )}
                            </div>
                            <div className="space-y-4">
                              {resolveKeywordsForDisplay(selectedSong).map((section) => (
                                <div key={section.key} className="space-y-2.5">
                                  <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-white/38">{section.title}</p>
                                  <div className="flex flex-wrap gap-2">
                                    {section.items.map((item, idx) => (
                                      <span
                                        key={`${section.key}-${idx}`}
                                        className={cn(
                                          'rounded-full border px-3 py-1.5 text-[12px] font-medium',
                                          getAppliedKeywordChipClass(section.key || section.accent || '', item.isRandom)
                                        )}
                                      >
                                        {item.label}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </section>

                          <section className="rounded-[24px] border border-black/20 bg-black/10 p-5">
                            <div className="mb-4">
                              <div className="text-[11px] font-bold uppercase tracking-[0.28em] text-[#FFC1BC]">overview</div>
                              <h4 className="mt-1 text-xl font-bold text-white">핵심 정보</h4>
                            </div>
                            <div className="grid gap-3">
                              <div className="rounded-2xl border border-black/20 bg-white/[0.03] p-4">
                                <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-white/35">genre</p>
                                <p className="mt-2 text-lg font-semibold text-white/90">{getDisplaySubGenre(selectedSong) || '정보 없음'}</p>
                              </div>
                              <div className="rounded-2xl border border-black/20 bg-white/[0.03] p-4">
                                <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-white/35">vocal</p>
                                <div className="mt-2 flex flex-wrap gap-2">
                                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[12px] text-white/75">{selectedSong.appliedKeywords.vocalType || '정보 없음'}</span>
                                  {selectedSong.appliedKeywords.vocal?.isToneSelected && selectedSong.appliedKeywords.vocalTone && (
                                    <span className="rounded-full border border-[#FF7A72]/25 bg-[#FF7A72]/10 px-3 py-1 text-[12px] text-[#FFC1BC]">보컬톤: {selectedSong.appliedKeywords.vocalTone}</span>
                                  )}
                                </div>
                              </div>
                              <div className="rounded-2xl border border-black/20 bg-white/[0.03] p-4">
                                <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-white/35">tempo</p>
                                <p className="mt-2 text-base font-semibold text-white/88">{selectedSong.appliedKeywords.tempo || '정보 없음'}</p>
                              </div>
                              <div className="rounded-2xl border border-black/20 bg-white/[0.03] p-4">
                                <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-white/35">structure</p>
                                <div className="mt-2 rounded-xl border border-black/20 bg-black/20 px-3 py-3 text-[12px] leading-6 text-white/72" style={{ wordBreak: 'break-word' }}>
                                  {getFavoriteStructureText(selectedSong)}
                                </div>
                              </div>
                            </div>
                          </section>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </section>



                {!isSelectedSongReadOnly && (
                <section ref={detailSunoUrlSectionRef} className={cn('rounded-[28px] border border-white/10 bg-white/[0.02] p-5 transition-all md:p-6', isDetailSunoUrlHighlighted && 'border-[#FF8C85]/70 shadow-[0_0_0_1px_rgba(255,140,133,0.26),0_18px_52px_rgba(255,122,114,0.24)]')}>
                  <div className="relative">
                    <div className="absolute right-0 top-0">
                      <SunoUrlMobileGuideButton matchLyricAddButton />
                    </div>
                    <div className="min-w-0 pr-[128px]">
                      <div className="text-[11px] font-bold uppercase tracking-[0.28em] text-[#FF8C85]">suno link</div>
                      <h4 className="mt-1 text-xl font-bold text-white">수노 URL 연결</h4>
                    </div>
                    <p className="mt-2 text-sm leading-6 text-white/45">수노 공유 링크를 최대 2곡까지 보관합니다. 각 커버의 재생 버튼으로 해당 곡을 수노에서 열 수 있고, 1순위 곡이 목록의 메인 커버와 재생 대상입니다.</p>
                  </div>
                  {getFavoriteSunoLinks(selectedSong).length > 0 && (
                    <div className="mt-4 grid gap-3 md:grid-cols-2">
                      {[0, 1].map((index) => {
                        const link = getFavoriteSunoLinks(selectedSong)[index];
                        const isMain = getFavoriteSunoMainIndex(selectedSong) === index;
                        return (
                          <div
                            key={`suno-cover-preview-${index}`}
                            className={cn(
                              'soridraw-musicnote-suno-cover-card overflow-hidden rounded-2xl border bg-black/15',
                              link ? 'border-white/10' : 'border-white/[0.055] opacity-55',
                              isMain && link ? 'ring-1 ring-[#FFC1BC]/35' : ''
                            )}
                          >
                            <div className="soridraw-musicnote-suno-cover-media relative aspect-[16/9] bg-black/25">
                              {link?.coverUrl ? (
                                <NotificationCacheableImage
                                  src={link.coverUrl}
                                  alt={`수노 URL ${index + 1} 커버`}
                                  className="soridraw-musicnote-suno-cover-image h-full w-full object-cover"
                                  loading="lazy"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-xs font-semibold text-white/32">
                                  {link ? '커버 이미지 없음' : `수노 URL ${index + 1} 미등록`}
                                </div>
                              )}

                              {link?.url && (
                                <button
                                  type="button"
                                  onClick={() => openFavoriteSunoLinkAt(selectedSong, index)}
                                  className="soridraw-musicnote-suno-cover-open absolute inset-0 flex items-center justify-center bg-black/10 transition-all hover:bg-black/24"
                                >
                                  <span className="soridraw-musicnote-suno-cover-play flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-black/55 text-white shadow-[0_8px_22px_rgba(0,0,0,0.35)] backdrop-blur">
                                    <Play className="ml-0.5 h-5 w-5 fill-current" />
                                  </span>
                                </button>
                              )}

                              {link && (
                                <div className="absolute left-2 top-2 rounded-full border border-black/20 bg-black/55 px-2 py-1 text-[10px] font-black text-white/86 backdrop-blur">
                                  {isMain ? '1순위' : '2순위'}
                                </div>
                              )}
                            </div>

                            <div className="min-w-0 p-3">
                              <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#FF8C85]">suno url {index + 1}</div>
                              <p className="mt-1 truncate text-sm font-semibold text-white/82">
                                {link?.title || (link ? `수노 URL ${index + 1} 연결됨` : `수노 URL ${index + 1}`)}
                              </p>
                              {link?.durationText && (
                                <p className="mt-1 text-xs font-semibold text-[#FFC1BC]/80">곡 길이 {link.durationText}</p>
                              )}
                              <p className="mt-1 truncate text-xs text-white/35">{link?.url || 'URL을 입력하면 커버를 불러옵니다.'}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                    {[0, 1].map((index) => (
                      <div key={`detail-suno-url-${index}`} className="rounded-2xl border border-white/10 bg-black/15 p-3">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-[#FF8C85]">수노 URL {index + 1}</span>
                          <button
                            type="button"
                            onClick={() => setDetailSunoUrlMainIndex(index as 0 | 1)}
                            disabled={!detailSunoUrlInputs[index].trim()}
                            className={cn(
                              'inline-flex h-8 items-center justify-center rounded-xl border px-3 text-[11px] font-bold transition-all disabled:cursor-not-allowed disabled:opacity-35',
                              detailSunoUrlMainIndex === index ? 'soridraw-detail-pink-black border-[#FF8C85]/65 bg-[#FF7A72]/24 text-[#FFC1BC]' : 'border-white/10 bg-white/[0.035] text-white/50 hover:text-white/75'
                            )}
                          >
                            {detailSunoUrlMainIndex === index ? '1순위' : '1순위로'}
                          </button>
                        </div>
                        <div className="relative">
                          <input
                            value={detailSunoUrlInputs[index]}
                            onChange={(event) => {
                              const next = [...detailSunoUrlInputs] as [string, string];
                              next[index] = event.target.value;
                              setDetailSunoUrlInputs(next);
                              setDetailSunoUrlError('');
                              setDetailSunoUrlSaveStatus('idle');
                              if (!event.target.value.trim() && detailSunoUrlMainIndex === index) setDetailSunoUrlMainIndex(index === 0 ? 1 : 0);
                            }}
                            placeholder={index === 0 ? 'https://suno.com/song/...  또는 https://suno.com/s/...' : '두 번째 수노 URL 선택 입력'}
                            className="w-full rounded-2xl border border-white/10 bg-black/20 pl-4 pr-10 py-3 text-sm text-white/82 outline-none transition-all placeholder:text-white/30 focus:border-[#FF6A5C]/75 focus:bg-black/25"
                          />
                          {detailSunoUrlInputs[index] && (
                            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center justify-center">
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.preventDefault();
                                  event.stopPropagation();
                                  const next = [...detailSunoUrlInputs] as [string, string];
                                  next[index] = '';
                                  setDetailSunoUrlInputs(next);
                                  setDetailSunoUrlError('');
                                  setDetailSunoUrlSaveStatus('idle');
                                  if (detailSunoUrlMainIndex === index) {
                                    setDetailSunoUrlMainIndex(index === 0 ? 1 : 0);
                                  }
                                }}
                                className="soridraw-no-active-translate flex h-6 w-6 items-center justify-center rounded-full bg-white/[0.08] text-white/40 transition-all hover:bg-white/[0.16] hover:text-white/80 active:scale-95 origin-center"
                                aria-label="URL 비우기"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  <button type="button" onClick={() => saveFavoriteSunoShareUrls(selectedSong, detailSunoUrlInputs, detailSunoUrlMainIndex, 'detail')} disabled={detailSunoUrlSaveStatus === 'saving' || (!getFavoriteSunoShareUrl(selectedSong) && !detailSunoUrlInputs.some(value => value.trim()))} className="mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#FF7A72] px-4 text-sm font-bold text-white shadow-[0_10px_26px_rgba(255,122,114,0.18)] transition-all hover:bg-[#FF8C85] disabled:cursor-not-allowed disabled:opacity-35">
                    {detailSunoUrlSaveStatus === 'saving' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    {detailSunoUrlSaveStatus === 'saving' ? '저장 중...' : detailSunoUrlSaveStatus === 'saved' ? '저장 완료' : '저장'}
                  </button>
                  {detailSunoUrlError ? (
                    <p className="mt-2 text-xs font-semibold text-red-300">{detailSunoUrlError}</p>
                  ) : (
                    <p className="mt-2 text-xs text-white/35">1순위 수노 URL이 뮤직노트 목록의 메인 커버와 재생 대상이 됩니다. 두 URL을 모두 비우고 저장하면 연결이 해제됩니다.</p>
                  )}
                </section>
                )}


                {!isMusicNoteSharedView && selectedSong?.id && !isFavoriteTrashMode && (
                  <section className="rounded-[28px] border border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.028),rgba(255,255,255,0.014))] p-5 md:p-6">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-[0.28em] text-[#FFC1BC]">memo</div>
                        <h4 className="mt-1 text-xl font-bold text-white">메모</h4>
                        <p className="mt-1 text-sm leading-6 text-white/42">이 곡에 대한 메모를 남겨 관리합니다. 공유 링크에는 포함되지 않습니다.</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {(favoriteMemoDrafts[selectedSong.id] ?? getMusicNoteMemo(selectedSong)) !== getMusicNoteMemo(selectedSong) && (
                          <button
                            type="button"
                            onClick={() => saveMusicNoteMemo(selectedSong)}
                            disabled={!!favoriteMemoSavingIds[selectedSong.id]}
                            className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-[#FF7A72]/45 bg-[#FF7A72]/16 text-[#FFC1BC] transition-all hover:bg-[#FF7A72]/24 disabled:cursor-not-allowed disabled:opacity-50"
                            aria-label="메모 저장"
                          >
                            {favoriteMemoSavingIds[selectedSong.id] ? <div className="h-4 w-4 rounded-full border-2 border-[#FFC1BC]/25 border-t-[#FFC1BC] animate-spin" /> : <Check className="h-4 w-4" />}
                          </button>
                        )}
                        {(favoriteMemoDrafts[selectedSong.id] ?? getMusicNoteMemo(selectedSong)) !== getMusicNoteMemo(selectedSong) && (
                          <button
                            type="button"
                            onClick={() => setFavoriteMemoDrafts(prev => {
                              const next = { ...prev };
                              delete next[selectedSong.id];
                              return next;
                            })}
                            disabled={!!favoriteMemoSavingIds[selectedSong.id]}
                            className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.035] text-white/65 transition-all hover:text-[#FFC1BC] disabled:cursor-not-allowed disabled:opacity-50"
                            aria-label="메모 취소"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                    <textarea
                      value={favoriteMemoDrafts[selectedSong.id] ?? getMusicNoteMemo(selectedSong)}
                      onChange={(event) => setFavoriteMemoDrafts(prev => ({ ...prev, [selectedSong.id]: event.target.value }))}
                      placeholder="곡에 대한 메모를 입력하세요..."
                      rows={4}
                      style={{ height: favoriteMemoExpanded ? 300 : 128 }}
                      className="w-full min-h-[104px] resize-none rounded-2xl border border-white/[0.08] bg-black/[0.16] px-4 py-3 text-[14px] font-medium leading-7 text-white/76 outline-none transition-all duration-200 placeholder:text-white/28 focus:border-[#FF7A72]/45 focus:bg-black/[0.22] md:text-[15px]"
                    />
                    <button
                      type="button"
                      aria-expanded={favoriteMemoExpanded}
                      aria-label={favoriteMemoExpanded ? '메모 입력창 기본 크기로 줄이기' : '메모 입력창 크게 펼치기'}
                      onClick={() => setFavoriteMemoExpanded(prev => !prev)}
                      className="mx-auto mt-2 flex h-6 w-[88px] cursor-pointer touch-manipulation items-center justify-center rounded-full bg-[#454549] transition-all hover:bg-[#525257] active:scale-[0.97]"
                    >
                      <span className={`h-1 rounded-full bg-[#d0d0d4] transition-all ${favoriteMemoExpanded ? 'w-9' : 'w-7'}`} />
                    </button>
                    {favoriteMemoSavingIds[selectedSong.id] && (
                      <div className="mt-2 text-[11px] font-bold text-[#FFC1BC]/75">메모 저장 중...</div>
                    )}
                  </section>
                )}

                <div className="grid gap-5 xl:grid-cols-2">
                  <section aria-busy={noteLyricIsBusy('korean')} className={cn("soridraw-musicnote-lyric-card rounded-[28px] border border-white/10 bg-white/[0.02] p-5 md:p-6",musicNoteLyricDisplaySlots(selectedSong)[0]==='korean'?'order-1':'order-2')}>
                    {noteLyricPickerOpen('korean') ? renderNoteLyricPickerCard('korean') : <>
                    <div className="mb-4 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold uppercase tracking-[0.28em] text-[#FFC1BC]">{musicNoteLyricDisplaySlots(selectedSong)[0]==='korean'?'lyrics primary':'lyrics added'}</div>
                        <h4 className="mt-1 text-xl font-bold text-white">{noteLyricCardHeading('korean')}</h4>
                        {!isSelectedSongReadOnly && isEditing && (activeEditSection === 'lyrics-ko' || activeEditSection === 'lyrics-en') && (
                          <div className="mt-3 space-y-2">
                            <button
                              onClick={() => setIsSyncEnabled(!isSyncEnabled)}
                              className={cn(
                                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold transition-all',
                                isSyncEnabled ? 'border-[#FF7A72]/30 bg-[#FF7A72]/15 text-[#FFC1BC]' : 'border-white/10 bg-white/[0.04] text-white/60'
                              )}
                            >
                              {isSyncEnabled ? <Link2 className="w-3 h-3" /> : <Link2Off className="w-3 h-3" />}
                              한글/외국어 연동 {isSyncEnabled ? 'ON' : 'OFF'}
                            </button>
                            {isSyncEnabled && (
                              <select
                                value={foreignTargetLanguage}
                                onChange={(e) => setForeignTargetLanguage(e.target.value)}
                                className="block max-w-[180px] rounded-xl border border-white/10 bg-[#1f1f1f] px-3 py-2 text-[11px] font-bold text-white/72 outline-none focus:border-[#FF7A72]/30"
                              >
                                <option value="English">영어</option>
                                <option value="Japanese">일본어</option>
                                <option value="Chinese">중국어</option>
                                <option value="Spanish">스페인어</option>
                                <option value="French">프랑스어</option>
                                <option value="German">독일어</option>
                                <option value="Russian">러시아어</option>
                                <option value="Thai">태국어</option>
                              </select>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="soridraw-lyric-card-actions flex items-center gap-2">
                        {readNoteLyricView(selectedSong, 'korean').entry.text&&<LyricCueSwitch enabled={noteLyricCardCues[noteCueSlot('korean')]} disabled={isEditing} onChange={enabled=>setNoteLyricCardCues(prev=>({...prev,[noteCueSlot('korean')]:enabled}))}/>}
                        {!isSelectedSongReadOnly && isEditing && activeEditSection === 'lyrics-ko' ? (
                          <>
                            {isKoreanLyricsEditChanged && (
                              <button
                                onClick={handleSave}
                                disabled={isTranslating}
                                className="soridraw-lyric-save-v flex h-10 w-10 items-center justify-center rounded-2xl border border-[#FF7A72] bg-[#FF7A72] text-[#101010] transition-all hover:bg-[#FFC1BC] disabled:opacity-60"
                              >
                                {isTranslating ? <div className="h-4 w-4 rounded-full border-2 border-[#101010]/25 border-t-[#101010] animate-spin" /> : <Check className="h-4 w-4 text-[#101010]" />}
                              </button>
                            )}
                            <button
                              onClick={cancelModalEditing}
                              onMouseEnter={() => onHover({ id: 'detail-cancel', label: '취소', description: '수정을 취소합니다.' })}
                              onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
                              onTouchStart={() => onLongPressStart({ id: 'detail-cancel', label: '취소', description: '수정을 취소합니다.' })}
                              onTouchEnd={onLongPressEnd}
                              className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.035] text-white/70 transition-all hover:text-[#FFC1BC]"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </>
                        ) : !isEditing && !isSelectedSongReadOnly && (
                          <button
                            disabled={!!noteLyricBusy||isFavoriteDetailOpening||(!notePrivateLyricVerified&&!notePublicLyricVerified)}
                            onClick={() => {
                              if(notePrivateLyricVerified)startNoteLyricEdit('korean');
                              else if(notePublicLyricVerified){setIsEditing(true);setActiveEditSection('lyrics-ko');}
                            }}
                            onMouseEnter={() => onHover({ id: 'detail-lyrics-ko-edit', label: '한글 가사 수정', description: '한글 가사를 수정합니다.' })}
                            onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
                            onTouchStart={() => onLongPressStart({ id: 'detail-lyrics-ko-edit', label: '한글 가사 수정', description: '한글 가사를 수정합니다.' })}
                            onTouchEnd={onLongPressEnd}
                            className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.035] text-white/70 transition-all hover:text-[#FFC1BC]"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          onClick={() => copyToClipboard(projectLyricCues(normalizeFavoriteLyricsForDisplay(isEditing && activeEditSection === 'lyrics-ko' ? editedKoreanLyrics : noteLyricText('korean')),noteLyricCardCues[noteCueSlot('korean')],noteCueCustomNames(),readNoteLyricView(selectedSong,'korean').entry.lang), 'lyrics-korean')}
                          onMouseEnter={() => onHover({ id: 'detail-lyrics-ko-copy', label: '한글 가사 복사', description: '한글 가사를 복사합니다.' })}
                          onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
                          onTouchStart={() => onLongPressStart({ id: 'detail-lyrics-ko-copy', label: '한글 가사 복사', description: '한글 가사를 복사합니다.' })}
                          onTouchEnd={onLongPressEnd}
                          className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.035] text-white/70 transition-all hover:text-[#FFC1BC]"
                        >
                          {copiedType === 'lyrics-korean' ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {renderNoteLyricNavigation('korean')}
                    {!isSelectedSongReadOnly && isEditing && activeEditSection === 'lyrics-ko' ? (
                      <div className="soridraw-musicnote-lyric-box relative">{renderNoteLyricDock('korean')}<textarea
                        value={editedKoreanLyrics}
                        onChange={(e) => setEditedKoreanLyrics(e.target.value)}
                        className="soridraw-musicnote-lyric-body soridraw-lyric-body-with-toggle custom-scrollbar h-[380px] w-full resize-none rounded-2xl border border-black/20 bg-black/15 p-4 text-[15px] leading-7 text-white/88 outline-none transition-all focus:border-[#FF7A72]/30"
                      /></div>
                    ) : (
                      renderNoteLyricBody('korean')
                    )}
                  </>}
                  </section>

                  <section aria-busy={noteLyricIsBusy('english')} className={cn("soridraw-musicnote-lyric-card rounded-[28px] border border-white/10 bg-white/[0.02] p-5 md:p-6",musicNoteLyricDisplaySlots(selectedSong)[0]==='english'?'order-1':'order-2')}>
                    {noteLyricPickerOpen('english') ? renderNoteLyricPickerCard('english') : <>
                    <div className="mb-4 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold uppercase tracking-[0.28em] text-[#FFC1BC]">{musicNoteLyricDisplaySlots(selectedSong)[0]==='english'?'lyrics primary':'lyrics added'}</div>
                        <h4 className="mt-1 text-xl font-bold text-white">{noteLyricCardHeading('english')}</h4>
                        {!isSelectedSongReadOnly && isEditing && (activeEditSection === 'lyrics-ko' || activeEditSection === 'lyrics-en') && (
                          <div className="mt-3 space-y-2">
                            <button
                              onClick={() => setIsSyncEnabled(!isSyncEnabled)}
                              className={cn(
                                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold transition-all',
                                isSyncEnabled ? 'border-[#FF7A72]/30 bg-[#FF7A72]/15 text-[#FFC1BC]' : 'border-white/10 bg-white/[0.04] text-white/60'
                              )}
                            >
                              {isSyncEnabled ? <Link2 className="w-3 h-3" /> : <Link2Off className="w-3 h-3" />}
                              한글/외국어 연동 {isSyncEnabled ? 'ON' : 'OFF'}
                            </button>
                            {isSyncEnabled && (
                              <select
                                value={foreignTargetLanguage}
                                onChange={(e) => setForeignTargetLanguage(e.target.value)}
                                className="block max-w-[180px] rounded-xl border border-white/10 bg-[#1f1f1f] px-3 py-2 text-[11px] font-bold text-white/72 outline-none focus:border-[#FF7A72]/30"
                              >
                                <option value="English">영어</option>
                                <option value="Japanese">일본어</option>
                                <option value="Chinese">중국어</option>
                                <option value="Spanish">스페인어</option>
                                <option value="French">프랑스어</option>
                                <option value="German">독일어</option>
                                <option value="Russian">러시아어</option>
                                <option value="Thai">태국어</option>
                              </select>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="soridraw-lyric-card-actions flex items-center gap-2">
                        {readNoteLyricView(selectedSong, 'english').entry.text&&<LyricCueSwitch enabled={noteLyricCardCues[noteCueSlot('english')]} disabled={isEditing} onChange={enabled=>setNoteLyricCardCues(prev=>({...prev,[noteCueSlot('english')]:enabled}))}/>}
                        {!isSelectedSongReadOnly && isEditing && activeEditSection === 'lyrics-en' ? (
                          <>
                            {isForeignLyricsEditChanged && (
                              <button
                                onClick={handleSave}
                                disabled={isTranslating}
                                className="soridraw-lyric-save-v flex h-10 w-10 items-center justify-center rounded-2xl border border-[#FF7A72] bg-[#FF7A72] text-[#101010] transition-all hover:bg-[#FFC1BC] disabled:opacity-60"
                              >
                                {isTranslating ? <div className="h-4 w-4 rounded-full border-2 border-[#101010]/25 border-t-[#101010] animate-spin" /> : <Check className="h-4 w-4 text-[#101010]" />}
                              </button>
                            )}
                            <button
                              onClick={cancelModalEditing}
                              onMouseEnter={() => onHover({ id: 'detail-cancel', label: '취소', description: '수정을 취소합니다.' })}
                              onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
                              onTouchStart={() => onLongPressStart({ id: 'detail-cancel', label: '취소', description: '수정을 취소합니다.' })}
                              onTouchEnd={onLongPressEnd}
                              className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.035] text-white/70 transition-all hover:text-[#FFC1BC]"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </>
                        ) : !isEditing && !isSelectedSongReadOnly && (
                          <button
                            disabled={!!noteLyricBusy||isFavoriteDetailOpening||(!notePrivateLyricVerified&&!notePublicLyricVerified)}
                            onClick={() => {
                              if(notePrivateLyricVerified)startNoteLyricEdit('english');
                              else if(notePublicLyricVerified){setIsEditing(true);setActiveEditSection('lyrics-en');}
                            }}
                            onMouseEnter={() => onHover({ id: 'detail-lyrics-foreign-edit', label: '외국어 가사 수정', description: '외국어 가사를 수정합니다.' })}
                            onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
                            onTouchStart={() => onLongPressStart({ id: 'detail-lyrics-foreign-edit', label: '외국어 가사 수정', description: '외국어 가사를 수정합니다.' })}
                            onTouchEnd={onLongPressEnd}
                            className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.035] text-white/70 transition-all hover:text-[#FFC1BC]"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          onClick={() => copyToClipboard(projectLyricCues(normalizeFavoriteLyricsForDisplay(isEditing && activeEditSection === 'lyrics-en' ? editedEnglishLyrics : noteLyricText('english')),noteLyricCardCues[noteCueSlot('english')],noteCueCustomNames(),readNoteLyricView(selectedSong,'english').entry.lang), 'lyrics-foreign')}
                          onMouseEnter={() => onHover({ id: 'detail-lyrics-foreign-copy', label: '외국어 가사 복사', description: '외국어 가사를 복사합니다.' })}
                          onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
                          onTouchStart={() => onLongPressStart({ id: 'detail-lyrics-foreign-copy', label: '외국어 가사 복사', description: '외국어 가사를 복사합니다.' })}
                          onTouchEnd={onLongPressEnd}
                          className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.035] text-white/70 transition-all hover:text-[#FFC1BC]"
                        >
                          {copiedType === 'lyrics-foreign' ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {renderNoteLyricNavigation('english')}
                    {!isSelectedSongReadOnly && isEditing && activeEditSection === 'lyrics-en' ? (
                      <div className="soridraw-musicnote-lyric-box relative">{renderNoteLyricDock('english')}<textarea
                        value={editedEnglishLyrics}
                        onChange={(e) => setEditedEnglishLyrics(e.target.value)}
                        className="soridraw-musicnote-lyric-body soridraw-lyric-body-with-toggle custom-scrollbar h-[380px] w-full resize-none rounded-2xl border border-black/20 bg-black/15 p-4 text-[15px] leading-7 text-white/72 italic outline-none transition-all focus:border-[#FF7A72]/30"
                      /></div>
                    ) : (
                      !isSelectedSongReadOnly && (!readNoteLyricView(selectedSong,'english').current.text.trim()||noteLyricIsBusy('english')) ? renderNoteLyricBody('english') : (
                        renderNoteLyricBox('english')
                      )
                    )}
                  </>}
                  </section>
                </div>

                <section className="rounded-[28px] border border-white/10 bg-white/[0.02] p-5 md:p-6">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-[0.28em] text-[#FFC1BC]">prompt</div>
                      <h4 className="mt-1 text-xl font-bold text-white">곡 프롬프트</h4>
                    </div>
                    <div className="flex items-center gap-2">
                      {!isSelectedSongReadOnly && isEditing && activeEditSection === 'prompt' ? (
                        <>
                          {isPromptEditChanged && (
                            <button
                              onClick={handleSave}
                              onMouseEnter={() => onHover({ id: 'detail-save', label: '저장', description: '수정한 내용을 저장합니다.' })}
                              onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
                              onTouchStart={() => onLongPressStart({ id: 'detail-save', label: '저장', description: '수정한 내용을 저장합니다.' })}
                              onTouchEnd={onLongPressEnd}
                              disabled={isTranslating}
                              className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/12 bg-white/[0.045] text-white/82 transition-all hover:text-[#FFC1BC] disabled:opacity-60"
                            >
                              {isTranslating ? <div className="h-4 w-4 rounded-full border-2 border-white/25 border-t-white animate-spin" /> : <Check className="h-4 w-4" />}
                            </button>
                          )}
                          <button
                            onClick={cancelModalEditing}
                            className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.035] text-white/70 transition-all hover:text-[#FFC1BC]"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </>
                      ) : !isEditing && !isSelectedSongReadOnly && (
                        <button
                          onClick={() => { setIsEditing(true); setActiveEditSection('prompt'); }}
                          onMouseEnter={() => onHover({ id: 'detail-prompt-edit', label: '프롬프트 수정', description: '곡 프롬프트를 수정합니다.' })}
                          onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
                          onTouchStart={() => onLongPressStart({ id: 'detail-prompt-edit', label: '프롬프트 수정', description: '곡 프롬프트를 수정합니다.' })}
                          onTouchEnd={onLongPressEnd}
                          className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.035] text-white/70 transition-all hover:text-[#FFC1BC]"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        onClick={() => copyToClipboard(isEditing && activeEditSection === 'prompt' ? editedPrompt : normalizeFavoritePromptForDisplay(selectedSong.prompt || ''), 'prompt')}
                        onMouseEnter={() => onHover({ id: 'detail-prompt-copy', label: '프롬프트 복사', description: '곡 프롬프트를 복사합니다.' })}
                        onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
                        onTouchStart={() => onLongPressStart({ id: 'detail-prompt-copy', label: '프롬프트 복사', description: '곡 프롬프트를 복사합니다.' })}
                        onTouchEnd={onLongPressEnd}
                        className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.035] text-white/70 transition-all hover:text-[#FFC1BC]"
                      >
                        {copiedType === 'prompt' ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  {!isSelectedSongReadOnly && isEditing && activeEditSection === 'prompt' ? (
                    <textarea
                      value={editedPrompt}
                      onChange={(e) => setEditedPrompt(e.target.value)}
                      className="soridraw-musicnote-prompt-body custom-scrollbar h-[220px] w-full resize-none rounded-2xl border border-black/20 bg-black/15 p-4 text-sm leading-7 text-white/68 outline-none transition-all focus:border-[#FF7A72]/30"
                    />
                  ) : (
                    <div className="rounded-2xl border border-black/20 bg-black/15 p-4 md:p-5">
                      <p className="soridraw-musicnote-prompt-body text-sm leading-7 text-white/68">{normalizeFavoritePromptForDisplay(selectedSong.prompt || '') || '프롬프트 정보가 없습니다.'}</p>
                    </div>
                  )}
                </section>

                {showMusicApiGeneration && (
                <section className="rounded-[28px] border border-white/10 bg-white/[0.02] p-4 md:p-5">
                  <button
                    type="button"
                    onClick={() => setIsFavoriteMusicApiSectionExpanded((prev) => !prev)}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl border border-black/20 bg-black/10 px-4 py-3 text-left transition-all hover:border-white/14 hover:bg-white/[0.035]"
                    aria-expanded={isFavoriteMusicApiSectionExpanded}
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase tracking-[0.28em] text-[#FFC1BC]/85">music api</div>
                      <h4 className="mt-0.5 truncate text-base font-bold text-white md:text-lg">Music API 생성</h4>
                      <p className="mt-0.5 text-xs text-white/42 md:text-sm">현재 Edit 화면의 제목, 가사, 프롬프트 기준으로 생성합니다.</p>
                    </div>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-white/65">
                      {isFavoriteMusicApiSectionExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </span>
                  </button>

                  <AnimatePresence initial={false}>
                    {isFavoriteMusicApiSectionExpanded && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.18, ease: 'easeOut' }}
                        className="overflow-hidden"
                      >
                        <div className="mt-4 flex items-center justify-between gap-2">
                          <button
                            onClick={() => navigate('/suno-api-settings')}
                            onMouseEnter={() => onHover({ id: 'detail-api-settings', label: 'Music API 설정', description: 'Music API 키 설정 페이지로 이동합니다.' })}
                            onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
                            onTouchStart={() => onLongPressStart({ id: 'detail-api-settings', label: 'Music API 설정', description: 'Music API 키 설정 페이지로 이동합니다.' })}
                            onTouchEnd={onLongPressEnd}
                            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.035] text-white/70 transition-all hover:text-[#FFC1BC]"
                          >
                            <SlidersHorizontal className="h-5 w-5" />
                          </button>

                          <button
                            onClick={async () => {
                              setHasFavoriteSunoApiKey(await fetchFavoriteSunoApiKeyStatus(user));
                              setFavoriteMusicApiMessage(null);
                              setShowFavoriteMusicApiModal(true);
                            }}
                            disabled={isFavoriteMusicApiGenerating}
                            onMouseEnter={() => onHover({ id: 'detail-api-generate', label: 'Music API로 생성', description: '현재 Edit 화면의 수정값 기준으로 Music API 생성을 요청합니다.' })}
                            onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
                            onTouchStart={() => onLongPressStart({ id: 'detail-api-generate', label: 'Music API로 생성', description: '현재 Edit 화면의 수정값 기준으로 Music API 생성을 요청합니다.' })}
                            onTouchEnd={onLongPressEnd}
                            className={cn(
                              'h-12 flex-1 rounded-2xl text-sm font-bold text-white transition-all whitespace-nowrap',
                              isFavoriteMusicApiGenerating
                                ? 'cursor-not-allowed bg-purple-600/40'
                                : 'bg-purple-600 shadow-lg shadow-purple-600/20 hover:bg-purple-700'
                            )}
                          >
                            {isFavoriteMusicApiGenerating ? 'Music API 요청 중...' : 'Music API로 생성'}
                          </button>

                          <button
                            onClick={() => navigate('/suno-library')}
                            onMouseEnter={() => onHover({ id: 'detail-api-library', label: '라이브러리', description: 'Suno Library로 이동합니다.' })}
                            onMouseLeave={() => { onHover(null); onLongPressEnd(); }}
                            onTouchStart={() => onLongPressStart({ id: 'detail-api-library', label: '라이브러리', description: 'Suno Library로 이동합니다.' })}
                            onTouchEnd={onLongPressEnd}
                            className="flex h-12 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.035] px-4 text-sm font-bold text-white/70 transition-all hover:text-[#FFC1BC]"
                          >
                            Library
                          </button>
                        </div>

                        {favoriteMusicApiMessage && (
                          <p className="mt-3 rounded-2xl border border-black/20 bg-black/15 px-4 py-3 text-center text-xs font-semibold text-white/62 whitespace-pre-line">
                            {favoriteMusicApiMessage}
                          </p>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </section>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      </StudioCenterModalPortal>

      <AnimatePresence>
        {showMusicApiGeneration && showFavoriteMusicApiModal && selectedSong && (
          <MusicApiGenerateModal
            variant="musicApi"
            hasApiKey={hasFavoriteSunoApiKey}
            isNoLyrics={!editedKoreanLyrics.trim() && !editedEnglishLyrics.trim()}
            availableLyricLanguages={getFavoriteMusicApiAvailableLyricLanguages(selectedSong)}
            maxLyricLanguages={1}
            onClose={() => setShowFavoriteMusicApiModal(false)}
            onConfirm={(titleLang, includeLyrics, lyricLanguages, _generationCount, options) => {
              setShowFavoriteMusicApiModal(false);
              handleFavoriteMusicApiGenerate(titleLang, includeLyrics, lyricLanguages, options);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
