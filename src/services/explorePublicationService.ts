import { EXPLORE_API_BASE } from '../config/exploreEnvironment';
import type { User } from 'firebase/auth';
import { getFirebaseAppCheckToken } from '../firebase';
import { recordCloudflareResponse } from '../lib/cloudflareDiagnostics';
import {
  readSoridrawPersistentCache,
  removeSoridrawPersistentCache,
  writeSoridrawPersistentCache,
} from '../lib/soridrawPersistentCache';
import {
  invalidateExploreFeedSessionCache,
  invalidateExploreMorePageCache213,
  patchExploreFeedSessionCachesRow,
  removeExploreFeedSessionCacheRow,
  upsertExploreFeedSessionCacheRow,
} from './exploreSessionCache';
import {
  invalidateExplorePublicProfileFirstView,
  patchExplorePublicProfileFirstViewTrack,
  removeExplorePublicProfileFirstViewTrack,
  upsertExplorePublicProfileFirstViewTrack,
} from './exploreProfileFirstViewService';
import {
  publishExplorePublicationSyncSignal,
  readLatestExplorePublicationSyncSignal,
  type ExplorePublicationSyncSignal,
} from './userDomainSyncService';
import { patchSoridrawCuratedPublicationTitle20261128 } from './exploreCurationService';
import { shouldRepairMusicNotePublicationOrigin361 } from './exploreEnvironmentParityPolicy';

// SORIDRAW_EXPLORE_TARGETED_PUBLICATION_CACHE_075_20260913
// SORIDRAW_PUBLICATION_PERSISTENT_REVISION_078_20260913
// SORIDRAW_PUBLICATION_REGISTERED_STATE_080_20260913
// SORIDRAW_PAGE_EXIT_PUBLICATION_OUTBOX_081_20260914

export type ExplorePublicationOptions = {
  allowNextSongApply: boolean;
  allowFollowerSave: boolean;
  profilePinned: boolean;
};

export type ExploreMusicNotePublicationState = ExplorePublicationOptions & {
  status: 'private' | 'public';
  trackId: string;
  registered: boolean;
};

export type ExplorePublicationSourceMedia = {
  coverUrl: string;
  durationSeconds: number | null;
  sunoUrlPrimary: string;
  sunoUrlSecondary: string | null;
};

class ExploreApiError extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status = 0) {
    super(message);
    this.name = 'ExploreApiError';
    this.code = code;
    this.status = status;
  }
}

const DEFAULT_PUBLICATION_OPTIONS: ExplorePublicationOptions = {
  allowNextSongApply: false,
  allowFollowerSave: false,
  profilePinned: false,
};

const getMusicNoteTrackId = (uid: string, sourceId: string) => `music_note_${uid}_${sourceId}`;

// SORIDRAW_LONG_TERM_CACHE_STAGE_2_3_990
// Schema v2 is intentionally kept stable across app releases. App updates must not
// throw away a healthy device snapshot. A tiny R2 revision HEAD validates the
// persistent snapshot; the full R2 bundle is fetched only on first device use or
// when that revision actually changed.
const PUBLICATION_CACHE_SCHEMA_VERSION = 2;
const PUBLICATION_CACHE_KEY = 'explore-publication-states';
const PUBLICATION_CACHE_SOURCE_TYPE = 'explore_publication_states';
const publicationMemoryCache = new Map<string, Record<string, ExploreMusicNotePublicationState>>();
const publicationInflight = new Map<string, Promise<Record<string, ExploreMusicNotePublicationState>>>();
const publicationServerValidatedUids = new Set<string>();
// app334: keep the publication revision validation window across browser reloads.
// A reload is not a publication change; real mutations/outbox state still bypass this gate.
const PUBLICATION_REVISION_CHECK_MS_334 = 60_000;
const PUBLICATION_REVISION_CHECK_STORAGE_PREFIX_334 = 'soridraw:explore:publication-revision-check-at:v1';
const publicationRevisionCheckStorageKey334 = (uid: string) =>
  `${PUBLICATION_REVISION_CHECK_STORAGE_PREFIX_334}:${encodeURIComponent(uid)}`;

// app361 production incident recovery. This certificate is local-only metadata:
// it never changes user source data and never invalidates the publication cache
// merely because the app version changed.
const PUBLICATION_ORIGIN_CERT_STORAGE_PREFIX_361 = 'soridraw:explore:publication-origin-certified:361';
const publicationOriginCertStorageKey361 = (uid: string) =>
  `${PUBLICATION_ORIGIN_CERT_STORAGE_PREFIX_361}:${encodeURIComponent(uid)}`;
const publicationOriginRepairAttemptedSignal361 = new Map<string, number>();
const publicationOriginRepairInflight361 = new Map<string, Promise<Record<string, ExploreMusicNotePublicationState> | null>>();

const readPublicationOriginCertifiedSignal361 = (uid: string): number => {
  if (typeof window === 'undefined') return 0;
  try {
    const value = Number(window.localStorage.getItem(publicationOriginCertStorageKey361(uid)) || 0);
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  } catch {
    return 0;
  }
};

const markPublicationOriginCertifiedSignal361 = (uid: string, version: number): void => {
  const safeVersion = Math.max(0, Math.floor(Number(version || 0)));
  if (!safeVersion || typeof window === 'undefined') return;
  try {
    const key = publicationOriginCertStorageKey361(uid);
    const current = Number(window.localStorage.getItem(key) || 0);
    if (!Number.isFinite(current) || safeVersion > current) {
      window.localStorage.setItem(key, String(safeVersion));
    }
  } catch {}
};
const readPublicationRevisionCheckAt334 = (uid: string) => {
  if (typeof window === 'undefined') return 0;
  try {
    const stored = Number(window.localStorage.getItem(publicationRevisionCheckStorageKey334(uid)) || 0);
    return Number.isFinite(stored) && stored > 0 ? stored : 0;
  } catch {
    return 0;
  }
};
const markPublicationServerValidated334 = (uid: string, checkedAt = Date.now()) => {
  publicationServerValidatedUids.add(uid);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(publicationRevisionCheckStorageKey334(uid), String(checkedAt));
  } catch {}
};


const EXPLORE_PUBLICATION_OUTBOX_SCHEMA_VERSION = 1;
const EXPLORE_PUBLICATION_OUTBOX_CACHE_KEY = 'explore-publication-outbox';
const EXPLORE_PUBLICATION_OUTBOX_SOURCE_TYPE = 'explore_publication_outbox';

type ExplorePublicationPendingMutation = {
  sourceId: string;
  trackId: string;
  baseState: ExploreMusicNotePublicationState;
  desiredState: ExploreMusicNotePublicationState;
  updatedAt: number;
};

type ExplorePublicationOutbox = Record<string, ExplorePublicationPendingMutation>;

const normalizePublicationState = (
  value: Partial<ExploreMusicNotePublicationState> | null | undefined,
  trackId: string,
  registered = false,
): ExploreMusicNotePublicationState => ({
  status: value?.status === 'public' ? 'public' : 'private',
  trackId: String(value?.trackId || trackId || '').trim(),
  registered: value?.registered === undefined ? registered : Boolean(value.registered),
  allowNextSongApply: Boolean(value?.allowNextSongApply),
  allowFollowerSave: Boolean(value?.allowFollowerSave),
  profilePinned: Boolean(value?.profilePinned),
});

const samePublicationState = (a: ExploreMusicNotePublicationState, b: ExploreMusicNotePublicationState) => (
  a.status === b.status
  && a.trackId === b.trackId
  && a.registered === b.registered
  && a.allowNextSongApply === b.allowNextSongApply
  && a.allowFollowerSave === b.allowFollowerSave
  && a.profilePinned === b.profilePinned
);

const readPublicationOutbox = (uid: string): ExplorePublicationOutbox => {
  const envelope = readSoridrawPersistentCache<ExplorePublicationOutbox>({
    cacheKey: EXPLORE_PUBLICATION_OUTBOX_CACHE_KEY,
    sourceType: EXPLORE_PUBLICATION_OUTBOX_SOURCE_TYPE,
    schemaVersion: EXPLORE_PUBLICATION_OUTBOX_SCHEMA_VERSION,
    uid,
  });
  if (!envelope?.data || typeof envelope.data !== 'object' || Array.isArray(envelope.data)) return {};
  const next: ExplorePublicationOutbox = {};
  Object.entries(envelope.data).forEach(([sourceId, raw]) => {
    const value = raw as Partial<ExplorePublicationPendingMutation> | null;
    const trackId = String(value?.trackId || '').trim();
    if (!sourceId || !trackId || !value?.baseState || !value?.desiredState) return;
    next[sourceId] = {
      sourceId,
      trackId,
      baseState: normalizePublicationState(value.baseState, trackId, Boolean(value.baseState.registered)),
      desiredState: normalizePublicationState(value.desiredState, trackId, Boolean(value.desiredState.registered)),
      updatedAt: Math.max(0, Number(value.updatedAt || 0)),
    };
  });
  return next;
};

const persistPublicationOutbox = (uid: string, outbox: ExplorePublicationOutbox) => {
  if (!Object.keys(outbox).length) {
    removeSoridrawPersistentCache(EXPLORE_PUBLICATION_OUTBOX_CACHE_KEY, uid);
    return;
  }
  writeSoridrawPersistentCache<ExplorePublicationOutbox>({
    cacheKey: EXPLORE_PUBLICATION_OUTBOX_CACHE_KEY,
    sourceType: EXPLORE_PUBLICATION_OUTBOX_SOURCE_TYPE,
    schemaVersion: EXPLORE_PUBLICATION_OUTBOX_SCHEMA_VERSION,
    dataVersion: 0,
    uid,
    syncCursor: null,
    serverRevision: null,
    deletedIds: [],
    expiresAt: null,
    dirty: true,
    pendingMutationId: 'publication-page-exit',
    data: outbox,
  });
};

export const getPendingExplorePublicationMutationCount = (uid: string): number => Object.keys(readPublicationOutbox(uid)).length;

const overlayPendingPublicationStates = (
  uid: string,
  states: Record<string, ExploreMusicNotePublicationState>,
) => {
  const next = clonePublicationStates(states);
  // app428: retry intent is not confirmed publication state. Older clients may
  // have persisted the desired optimistic state, so repair only that polluted
  // shape back to the captured confirmed base while leaving newer confirmed
  // server state untouched.
  Object.values(readPublicationOutbox(uid)).forEach((pending) => {
    const cached = next[pending.sourceId];
    if (!cached || samePublicationState(cached, pending.desiredState)) {
      next[pending.sourceId] = { ...pending.baseState };
    }
  });
  return next;
};

const findPublicationSourceByTrackId = (uid: string, trackId: string) => {
  const normalizedTrackId = String(trackId || '').trim();
  const states = readPublicationStateCache(uid) || {};
  const matched = Object.entries(states).find(([, state]) => state.trackId === normalizedTrackId);
  if (matched) return { sourceId: matched[0], state: matched[1] };
  const pending = Object.values(readPublicationOutbox(uid)).find((item) => item.trackId === normalizedTrackId);
  if (pending) return { sourceId: pending.sourceId, state: pending.baseState };
  const prefix = `music_note_${uid}_`;
  const sourceId = normalizedTrackId.startsWith(prefix) ? normalizedTrackId.slice(prefix.length) : normalizedTrackId;
  return {
    sourceId,
    state: normalizePublicationState({ status: 'private', registered: true }, normalizedTrackId, true),
  };
};

const queuePublicationMutation = (
  uid: string,
  sourceId: string,
  currentState: ExploreMusicNotePublicationState,
  requestedState: ExploreMusicNotePublicationState,
) => {
  const outbox = readPublicationOutbox(uid);
  const existing = outbox[sourceId];
  const baseState = existing?.baseState || { ...currentState };
  let desiredState = { ...requestedState };
  if (!baseState.registered && desiredState.status === 'private') {
    desiredState = { ...baseState, status: 'private', registered: false };
  }
  if (samePublicationState(baseState, desiredState)) {
    delete outbox[sourceId];
  } else {
    outbox[sourceId] = {
      sourceId,
      trackId: desiredState.trackId,
      baseState: { ...baseState },
      desiredState: { ...desiredState },
      updatedAt: Date.now(),
    };
  }
  persistPublicationOutbox(uid, outbox);
  // app428: the outbox owns pending intent; the publication cache stays the
  // last server-confirmed state until a batch row succeeds.
  return { ...baseState };
};

const clonePublicationStates = (
  states: Record<string, ExploreMusicNotePublicationState>,
): Record<string, ExploreMusicNotePublicationState> => Object.fromEntries(
  Object.entries(states).map(([sourceId, state]) => [sourceId, { ...state }]),
);

const readPublicationStateEnvelope = (uid: string) => {
  const normalizedUid = String(uid || '').trim();
  if (!normalizedUid) return null;
  return readSoridrawPersistentCache<Record<string, ExploreMusicNotePublicationState>>({
    cacheKey: PUBLICATION_CACHE_KEY,
    sourceType: PUBLICATION_CACHE_SOURCE_TYPE,
    schemaVersion: PUBLICATION_CACHE_SCHEMA_VERSION,
    uid: normalizedUid,
  });
};

const normalizeCachedPublicationStates = (data: Record<string, ExploreMusicNotePublicationState>) => {
  const normalized: Record<string, ExploreMusicNotePublicationState> = {};
  Object.entries(data).forEach(([sourceId, value]) => {
    const state = value as Partial<ExploreMusicNotePublicationState> | null;
    const trackId = String(state?.trackId || '').trim();
    if (!sourceId || !trackId) return;
    normalized[sourceId] = {
      status: state?.status === 'public' ? 'public' : 'private',
      trackId,
      registered: state?.registered !== false,
      allowNextSongApply: Boolean(state?.allowNextSongApply),
      allowFollowerSave: Boolean(state?.allowFollowerSave),
      profilePinned: Boolean(state?.profilePinned),
    };
  });
  return normalized;
};

const readPublicationStateCache = (uid: string): Record<string, ExploreMusicNotePublicationState> | null => {
  const normalizedUid = String(uid || '').trim();
  if (!normalizedUid) return null;
  const memory = publicationMemoryCache.get(normalizedUid);
  if (memory) return clonePublicationStates(memory);

  const envelope = readPublicationStateEnvelope(normalizedUid);
  if (!envelope?.data || typeof envelope.data !== 'object' || Array.isArray(envelope.data)) return null;
  const normalized = normalizeCachedPublicationStates(envelope.data);
  publicationMemoryCache.set(normalizedUid, normalized);
  return clonePublicationStates(normalized);
};

const writePublicationStateCache = (
  uid: string,
  states: Record<string, ExploreMusicNotePublicationState>,
  serverRevision?: string | null,
) => {
  const normalizedUid = String(uid || '').trim();
  if (!normalizedUid) return;
  const existingEnvelope = readPublicationStateEnvelope(normalizedUid);
  const cloned = clonePublicationStates(states);
  publicationMemoryCache.set(normalizedUid, cloned);
  writeSoridrawPersistentCache<Record<string, ExploreMusicNotePublicationState>>({
    cacheKey: PUBLICATION_CACHE_KEY,
    sourceType: PUBLICATION_CACHE_SOURCE_TYPE,
    schemaVersion: PUBLICATION_CACHE_SCHEMA_VERSION,
    dataVersion: 0,
    uid: normalizedUid,
    syncCursor: null,
    serverRevision: serverRevision === undefined
      ? (existingEnvelope?.serverRevision ?? null)
      : serverRevision,
    deletedIds: [],
    expiresAt: null,
    dirty: false,
    pendingMutationId: null,
    data: cloned,
  });
};

const patchPublicationStateBySourceId = (
  uid: string,
  sourceId: string,
  nextState: ExploreMusicNotePublicationState,
) => {
  const existing = readPublicationStateCache(uid) || {};
  writePublicationStateCache(uid, { ...existing, [sourceId]: { ...nextState } });
};

const patchPublicationStateByTrackId = (
  uid: string,
  trackId: string,
  patcher: (state: ExploreMusicNotePublicationState) => ExploreMusicNotePublicationState,
) => {
  const existing = readPublicationStateCache(uid);
  if (!existing) return;
  let changed = false;
  const next = clonePublicationStates(existing);
  Object.entries(next).forEach(([sourceId, state]) => {
    if (state.trackId !== trackId) return;
    next[sourceId] = patcher(state);
    changed = true;
  });
  if (changed) writePublicationStateCache(uid, next);
};

export const applyExplorePublicationSyncSignalState = (
  uid: string,
  signal: Pick<ExplorePublicationSyncSignal,
    'sourceId' | 'trackId' | 'status' | 'allowNextSongApply' | 'allowFollowerSave' | 'profilePinned'
  >,
): ExploreMusicNotePublicationState | null => {
  const safeUid = String(uid || '').trim();
  const sourceId = String(signal?.sourceId || '').trim();
  const trackId = String(signal?.trackId || '').trim();
  if (!safeUid || !sourceId || !trackId) return null;
  const nextState: ExploreMusicNotePublicationState = {
    status: signal.status === 'public' ? 'public' : 'private',
    trackId,
    registered: true,
    allowNextSongApply: signal.allowNextSongApply === true,
    allowFollowerSave: signal.allowFollowerSave === true,
    profilePinned: signal.profilePinned === true,
  };
  patchPublicationStateBySourceId(safeUid, sourceId, nextState);
  return { ...nextState };
};

const publishPublicationSyncBestEffort = async (
  uid: string,
  sourceId: string,
  state: ExploreMusicNotePublicationState,
  snapshotItem?: unknown,
): Promise<void> => {
  try {
    let snapshotJson = '';
    if (state.status === 'public' && snapshotItem && typeof snapshotItem === 'object' && !Array.isArray(snapshotItem)) {
      patchSoridrawCuratedPublicationTitle20261128(uid, state.trackId, snapshotItem as Record<string, unknown>, Date.now());
      const encoded = JSON.stringify(snapshotItem);
      if (encoded.length <= 24_000) snapshotJson = encoded;
    }
    // Same-account devices keep the established UID-private fast path.
    // app431 cross-account publication is server-issued by Worker -> Function
    // after exact R2 projection; browser code never writes the public bus.
    if (state.status === 'public' && !snapshotJson) return;
    await publishExplorePublicationSyncSignal(uid, {
      sourceId,
      trackId: state.trackId,
      status: state.status,
      allowNextSongApply: state.allowNextSongApply,
      allowFollowerSave: state.allowFollowerSave,
      profilePinned: state.profilePinned,
      ...(snapshotJson ? { snapshotJson } : {}),
    });
  } catch (error) {
    console.warn('Explore publication same-account signal skipped:', error);
  }
};

export const clearExplorePublicationSessionCache = (uid?: string | null) => {
  const normalizedUid = String(uid || '').trim();
  if (normalizedUid) {
    publicationMemoryCache.delete(normalizedUid);
    publicationInflight.delete(normalizedUid);
    publicationServerValidatedUids.delete(normalizedUid);
    publicationOriginRepairAttemptedSignal361.delete(normalizedUid);
    publicationOriginRepairInflight361.delete(normalizedUid);
    return;
  }
  publicationMemoryCache.clear();
  publicationInflight.clear();
  publicationServerValidatedUids.clear();
  publicationOriginRepairAttemptedSignal361.clear();
  publicationOriginRepairInflight361.clear();
};

const readResponsePayload = async (response: Response): Promise<any> => {
  try {
    return await response.json();
  } catch {
    return null;
  }
};

const getErrorMessage = (payload: any, fallback: string) =>
  String(payload?.error?.message || payload?.message || payload?.error || fallback).trim();

const getErrorCode = (payload: any, fallback: string) =>
  String(payload?.error?.code || payload?.code || fallback).trim();

const buildAuthHeaders = async (user: User) => {
  const [idToken, appCheckToken] = await Promise.all([
    user.getIdToken(),
    getFirebaseAppCheckToken(),
  ]);

  if (!appCheckToken) {
    throw new ExploreApiError(
      'APP_CHECK_UNAVAILABLE',
      'Explore 보안 인증을 확인하지 못했습니다. 잠시 후 다시 시도해주세요.',
    );
  }

  return {
    Authorization: `Bearer ${idToken}`,
    'X-Firebase-AppCheck': appCheckToken,
  };
};

const requestExplore = async (
  user: User,
  path: string,
  init: RequestInit = {},
  beforeSend?: () => Promise<void>,
): Promise<any> => {
  const authHeaders = await buildAuthHeaders(user);
  if(beforeSend)await beforeSend();
  const response = await fetch(`${EXPLORE_API_BASE}${path}`, {
    ...init,
    headers: {
      ...authHeaders,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });
  recordCloudflareResponse(response, path);
  const payload = await readResponsePayload(response);

  if (!response.ok) {
    throw new ExploreApiError(
      getErrorCode(payload, `HTTP_${response.status}`),
      getErrorMessage(payload, 'Explore 요청을 처리하지 못했습니다.'),
      response.status,
    );
  }

  return payload;
};

const normalizePublicationOptions = (
  options?: Partial<ExplorePublicationOptions> | null,
): ExplorePublicationOptions => ({
  allowNextSongApply: Boolean(options?.allowNextSongApply),
  allowFollowerSave: Boolean(options?.allowFollowerSave),
  profilePinned: Boolean(options?.profilePinned),
});

const parseMusicNotePublicationBundle = (
  data: any,
): Record<string, ExploreMusicNotePublicationState> | null => {
  const rawStates = data?.states;
  const entries = rawStates && typeof rawStates === 'object' && !Array.isArray(rawStates)
    ? Object.entries(rawStates as Record<string, any>)
    : [];
  const isValidBundle = Number(data?.schemaVersion || 0) === 1
    && rawStates
    && typeof rawStates === 'object'
    && !Array.isArray(rawStates)
    && Number(data?.itemCount ?? -1) === entries.length
    && entries.every(([sourceId, value]) => Boolean(
      String(sourceId || '').trim()
      && String((value as any)?.trackId || '').trim(),
    ));
  if (!isValidBundle) return null;

  const bundledStates: Record<string, ExploreMusicNotePublicationState> = {};
  entries.forEach(([sourceId, value]) => {
    const state = value as any;
    bundledStates[sourceId] = {
      status: state?.status === 'public' ? 'public' : 'private',
      trackId: String(state?.trackId || '').trim(),
      registered: true,
      allowNextSongApply: Boolean(state?.allowNextSongApply),
      allowFollowerSave: Boolean(state?.allowFollowerSave),
      profilePinned: Boolean(state?.profilePinned),
    };
  });
  return bundledStates;
};

// SORIDRAW_EXPLORE_PUBLICATION_BATCH_STATE_965
export const getExploreMusicNotePublicationStates = async (
  user: User,
  options: { revalidate?: boolean } = {},
): Promise<Record<string, ExploreMusicNotePublicationState>> => {
  const uid = String(user.uid || '').trim();
  const cached = readPublicationStateCache(uid);
  const envelope = readPublicationStateEnvelope(uid);
  if (cached && getPendingExplorePublicationMutationCount(uid) > 0) {
    // app429: older clients may already have persisted the optimistic desired
    // state. Repair that polluted cache from the durable outbox base before the
    // early return. This is device-local only: Worker/D1/Firestore I/O stays 0.
    const repaired = overlayPendingPublicationStates(uid, cached);
    if (JSON.stringify(repaired) !== JSON.stringify(cached)) {
      writePublicationStateCache(uid, repaired, String(envelope?.serverRevision || '').trim() || undefined);
    }
    return repaired;
  }
  // app335: normal Music Note entry/reload renders the healthy persistent state
  // without turning navigation into a Worker request. Explicit post-entry activity
  // may request the bounded revision validation below.
  if (cached && options.revalidate !== true) {
    return cached;
  }
  const latestPublicationSignalVersion361 = Math.max(
    0,
    Math.floor(Number(readLatestExplorePublicationSyncSignal(uid)?.version || 0)),
  );
  const publicationOriginRepairNeeded361 = shouldRepairMusicNotePublicationOrigin361({
    hasLocalState: Boolean(cached),
    latestSignalVersion: latestPublicationSignalVersion361,
    certifiedSignalVersion: readPublicationOriginCertifiedSignal361(uid),
  });
  if (cached && publicationServerValidatedUids.has(uid) && !publicationOriginRepairNeeded361) return cached;
  const lastPersistentValidationAt334 = readPublicationRevisionCheckAt334(uid);
  if (
    cached
    && !publicationOriginRepairNeeded361
    && lastPersistentValidationAt334 > 0
    && Date.now() - lastPersistentValidationAt334 < PUBLICATION_REVISION_CHECK_MS_334
  ) {
    publicationServerValidatedUids.add(uid);
    return cached;
  }

  const inFlight = publicationInflight.get(uid);
  if (inFlight) return inFlight;

  const task = (async () => {
    let knownRevision = '';

    // Warm device: validate only the tiny R2 object HEAD. This route is D1 R0/W0.
    // A network/R2 outage never discards a valid device snapshot.
    if (cached) {
      try {
        const revisionPayload = await requestExplore(user, '/v1/me/music-note-publications-revision');
        const revisionData = revisionPayload?.data || {};
        knownRevision = String(revisionData?.revision || '').trim();
        const exists = Boolean(revisionData?.exists);
        const remoteUpdatedAt = Math.max(0, Number(revisionData?.updatedAt || 0));
        const localRevision = String(envelope?.serverRevision || '').trim();
        const localSyncedAt = Math.max(0, Number(envelope?.syncedAt || 0));

        if (!exists) {
          // SORIDRAW_PUBLICATION_MISSING_R2_REPAIR_082_20260914
          // A missing shared snapshot is a repair signal, not proof that this device cache is current.
          // Fall through to the bundle route; the Worker rebuilds once from canonical D1 and repopulates R2.
          knownRevision = '';
        }
        if (knownRevision && localRevision && knownRevision === localRevision) {
          markPublicationServerValidated334(uid);
          markPublicationOriginCertifiedSignal361(uid, latestPublicationSignalVersion361);
          return clonePublicationStates(cached);
        }
        // Upgrade a healthy 076 cache without downloading the whole state bundle.
        // If the R2 object has not changed since this device snapshot was written,
        // the cached data is already current; simply attach the current revision.
        if (knownRevision && !localRevision && remoteUpdatedAt > 0 && localSyncedAt >= remoteUpdatedAt) {
          writePublicationStateCache(uid, cached, knownRevision);
          markPublicationServerValidated334(uid);
          markPublicationOriginCertifiedSignal361(uid, latestPublicationSignalVersion361);
          return clonePublicationStates(cached);
        }
      } catch (revisionError) {
        console.warn('[Explore publication] revision validation unavailable; using persistent snapshot.', revisionError);
        markPublicationServerValidated334(
          uid,
          Date.now() - PUBLICATION_REVISION_CHECK_MS_334 + 30_000,
        );
        return clonePublicationStates(cached);
      }
    }

    // Cold device, or a warm device whose revision actually changed: one R2 snapshot.
    // There is intentionally no paginated D1 fallback on the client.
    const payload = await requestExplore(user, '/v1/me/music-note-publications-bundle');
    const bundledStates = parseMusicNotePublicationBundle(payload?.data);
    if (!bundledStates) {
      if (cached) {
        markPublicationServerValidated334(
          uid,
          Date.now() - PUBLICATION_REVISION_CHECK_MS_334 + 30_000,
        );
        return clonePublicationStates(cached);
      }
      throw new ExploreApiError(
        'MUSIC_NOTE_PUBLICATION_BUNDLE_INVALID',
        '뮤직노트 공개상태 번들을 확인하지 못했습니다.',
      );
    }
    const bundleRevision = String(payload?.data?.revision || knownRevision || '').trim() || null;
    const mergedStates = overlayPendingPublicationStates(uid, bundledStates);
    writePublicationStateCache(uid, mergedStates, bundleRevision);
    markPublicationServerValidated334(uid);
    markPublicationOriginCertifiedSignal361(uid, latestPublicationSignalVersion361);
    return clonePublicationStates(mergedStates);
  })().finally(() => {
    publicationInflight.delete(uid);
  });

  publicationInflight.set(uid, task);
  return task;
};

export const revalidateExploreMusicNotePublicationStates335 = async (
  user: User,
): Promise<Record<string, ExploreMusicNotePublicationState>> => (
  getExploreMusicNotePublicationStates(user, { revalidate: true })
);

// app361: receiving the retained RTDB signal is proof that this origin may have
// missed one or more historical publication mutations. Repair at most once per
// signal per page lifetime, and only that case may spend the tiny revision HEAD.
// If the revision changed, the existing single R2 bundle path restores the map.
export const ensureExploreMusicNotePublicationOriginParity361 = async (
  user: User,
): Promise<Record<string, ExploreMusicNotePublicationState> | null> => {
  const uid = String(user.uid || '').trim();
  if (!uid) return null;
  const cached = readPublicationStateCache(uid);
  const latestSignalVersion = Math.max(
    0,
    Math.floor(Number(readLatestExplorePublicationSyncSignal(uid)?.version || 0)),
  );
  if (!shouldRepairMusicNotePublicationOrigin361({
    hasLocalState: Boolean(cached),
    latestSignalVersion,
    certifiedSignalVersion: readPublicationOriginCertifiedSignal361(uid),
  })) return null;
  if ((publicationOriginRepairAttemptedSignal361.get(uid) || 0) >= latestSignalVersion) return null;
  const inFlight = publicationOriginRepairInflight361.get(uid);
  if (inFlight) return inFlight;
  publicationOriginRepairAttemptedSignal361.set(uid, latestSignalVersion);
  const task = getExploreMusicNotePublicationStates(user, { revalidate: true })
    .finally(() => {
      publicationOriginRepairInflight361.delete(uid);
    });
  publicationOriginRepairInflight361.set(uid, task);
  return task;
};

export const getExploreMusicNotePublicationState = async (
  user: User,
  sourceId: string,
): Promise<ExploreMusicNotePublicationState> => {
  const normalizedSourceId = String(sourceId || '').trim();
  const expectedTrackId = getMusicNoteTrackId(user.uid, normalizedSourceId);
  const states = await getExploreMusicNotePublicationStates(user);
  const state = states[normalizedSourceId];
  return state ? { ...state } : {
    status: 'private',
    trackId: expectedTrackId,
    registered: false,
    ...DEFAULT_PUBLICATION_OPTIONS,
  };
};

// Mutation/recovery only: the public track detail route reads the exact
// current published row. Never certify a private state from the warm cache,
// a missing R2 snapshot, or a failed request. No list/feed scan.
export const getExploreMusicNotePublicationStateForSettlement = async (
  user: User, sourceId: string,
): Promise<ExploreMusicNotePublicationState> => {
  const id=String(sourceId||'').trim();
  const uid=String(user.uid||'').trim();
  if(!id||!uid)throw new ExploreApiError('SOURCE_ID_REQUIRED','뮤직노트 원본 ID를 확인하지 못했습니다.');
  const trackId=getMusicNoteTrackId(uid,id);
  let payload:any;
  try{
    payload=await requestExplore(user,'/v1/tracks/'+encodeURIComponent(trackId),{cache:'no-store'});
  }catch(error){
    if(error instanceof ExploreApiError&&error.status===404&&error.code==='NOT_FOUND'){
      return {status:'private',trackId,registered:false,...DEFAULT_PUBLICATION_OPTIONS};
    }
    throw error;
  }
  const track=payload?.data?.track;
  if(payload?.ok!==true||track?.id!==trackId||track?.ownerUid!==uid||track?.sourceType!=='music_note'||track?.sourceId!==id||track?.status!=='published'||
    ['allowNextSongApply','allowFollowerSave','profilePinned'].some(key=>typeof track[key]!=='boolean')){
    throw new ExploreApiError('PUBLICATION_STATE_UNVERIFIED','공개곡의 최신 상태를 확인하지 못했습니다.');
  }
  return {status:'public',trackId,registered:true,allowNextSongApply:track.allowNextSongApply,allowFollowerSave:track.allowFollowerSave,profilePinned:track.profilePinned};
};

// These exact API codes are emitted before the publication mutation by
// requireExploreAuth / resolvePublicationSource. Generic HTTP failures,
// network errors and malformed acknowledgements are not proof of rejection.
const isDefinitiveMusicNotePublicationRejection = (error: unknown): boolean =>
  error instanceof ExploreApiError && (
    (error.status === 401 && ['AUTHENTICATION_REQUIRED','INVALID_AUTHENTICATION'].includes(error.code)) ||
    (error.status === 403 && error.code === 'SOURCE_ACCESS_DENIED')
  );

type MusicNotePublicationSettlementHooks = { beforeSend: () => Promise<void>; confirmed: () => Promise<void>; rejected: () => Promise<void> };
export const refreshExploreMusicNotePublicationContent428 = async (
  user: User,
  sourceId: string,
  currentState: ExploreMusicNotePublicationState | null,
  settlement: MusicNotePublicationSettlementHooks,
): Promise<void> => {
  const normalizedSourceId = String(sourceId || '').trim();
  // null is the exact journaled recovery path. Server canonical visibility
  // remains authoritative; this endpoint cannot publish or change options.
  if (!normalizedSourceId || (currentState !== null && (!currentState.registered || currentState.status !== 'public'))) {
    throw new ExploreApiError('PUBLICATION_CONTENT_STATE_REQUIRED', '공개곡 갱신 대상을 확인하지 못했습니다.');
  }
  const trackId = getMusicNoteTrackId(user.uid, normalizedSourceId);
  let payload: any;
  let requestStarted = false;
  try {
    // Content settlement has no authority to publish or change sharing options.
    // An old Worker may reject the new route; never fall back to general publish.
    payload = await requestExplore(user, '/v1/music-note-publication-content', {
      method: 'POST',
      body: JSON.stringify({ sourceType: 'music_note', sourceId: normalizedSourceId }),
    }, async () => {
      await settlement.beforeSend();
      requestStarted = true;
    });
  } catch (error) {
    if (requestStarted && (isDefinitiveMusicNotePublicationRejection(error) ||
      (error instanceof ExploreApiError && (
        (error.status === 403 && error.code === 'AUTHENTICATION_REQUIRED') ||
        (error.status === 404 && ['NOT_FOUND','SOURCE_TRACK_NOT_FOUND'].includes(error.code)) ||
        (error.status === 409 && error.code === 'PUBLICATION_CONTENT_CONFLICT') ||
        (error.status === 503 && ['CURATED_REPAIR_PREFLIGHT_REQUIRED_468','TRACK_CATALOG_WRITER_CUTOVER_REQUIRED'].includes(error.code))
      )))) await settlement.rejected();
    throw error;
  }
  const data = payload?.data;
  if (payload?.ok !== true || data?.contentOnly !== true || data?.trackId !== trackId ||
      data?.sourceType !== 'music_note' || data?.sourceId !== normalizedSourceId ||
      !['updated','unchanged','not-public'].includes(data?.outcome)) {
    throw new ExploreApiError('PUBLICATION_ACK_UNVERIFIED','공개곡 갱신 결과를 확인하지 못했습니다.');
  }
  await settlement.confirmed();
  // A delayed content ACK is NOT a visibility signal. Never upsert a missing
  // card, write the publication-state cache, or broadcast a public transition.
  if (data.outcome === 'not-public') return;
  const item = data.snapshotItem;
  if (item?.id === trackId && item?.ownerUid === user.uid && item?.sourceId === normalizedSourceId &&
      item?.sourceType === 'music_note') {
    const current = readPublicationStateCache(user.uid)?.[normalizedSourceId];
    if (current?.status !== 'public' || current.trackId !== trackId) return;
    const patch: Record<string, unknown> = {};
    for (const key of ['title','description','style','primaryGenre','lyrics','updatedAt']) {
      if (Object.prototype.hasOwnProperty.call(item, key)) patch[key] = item[key];
    }
    patchExploreFeedSessionCachesRow(trackId, patch);
    patchExplorePublicProfileFirstViewTrack(user.uid, trackId, patch);
    if (Number.isSafeInteger(item.updatedAt) && item.updatedAt > 0)
      patchSoridrawCuratedPublicationTitle20261128(user.uid, trackId, item, item.updatedAt);
  }
};

// Explicit public-settings dialog: the user actually requested publication.
// Preserve the established title + publication options behavior separately.
export const publishExploreMusicNoteTitleAndOptions428 = async (
  user: User,
  sourceId: string,
  currentState: ExploreMusicNotePublicationState,
): Promise<ExploreMusicNotePublicationState> => {
  const normalizedSourceId = String(sourceId || '').trim();
  if (!normalizedSourceId) {
    throw new ExploreApiError('SOURCE_ID_REQUIRED', '뮤직노트 원본 ID를 확인하지 못했습니다.');
  }
  if (currentState.status !== 'public' || !currentState.registered) {
    return { ...currentState };
  }

  // app428: detail edits become public metadata only after the existing
  // canonical Music Note save settles. Reuse the one-track semantic publication
  // path so title/genre/search/share projections update without per-keystroke
  // writes or Feed/profile scans.
  const payload = await requestExplore(user, '/v1/publications', {
    method: 'POST',
    body: JSON.stringify({
      sourceType: 'music_note',
      sourceId: normalizedSourceId,
      allowNextSongApply: currentState.allowNextSongApply,
      allowFollowerSave: currentState.allowFollowerSave,
      profilePinned: currentState.profilePinned,
    }),
  });
  const data = payload?.data || {};
  const nextState: ExploreMusicNotePublicationState = {
    status: 'public',
    trackId: String(data?.trackId || currentState.trackId || getMusicNoteTrackId(user.uid, normalizedSourceId)),
    registered: true,
    allowNextSongApply: Boolean(data?.allowNextSongApply ?? currentState.allowNextSongApply),
    allowFollowerSave: Boolean(data?.allowFollowerSave ?? currentState.allowFollowerSave),
    profilePinned: Boolean(data?.profilePinned ?? currentState.profilePinned),
  };

  patchPublicationStateBySourceId(user.uid, normalizedSourceId, nextState);
  if (data?.snapshotItem && typeof data.snapshotItem === 'object' && !Array.isArray(data.snapshotItem)) {
    upsertExploreFeedSessionCacheRow(nextState.trackId, data.snapshotItem as Record<string, unknown>);
    upsertExplorePublicProfileFirstViewTrack(user.uid, data.snapshotItem as Record<string, unknown>);
  }
  await publishPublicationSyncBestEffort(
    user.uid,
    normalizedSourceId,
    nextState,
    data?.snapshotItem,
  );
  return { ...nextState };
};

export const refreshExploreMusicNotePublicationSource = async (
  user: User,
  sourceId: string,
  options?: Partial<ExplorePublicationOptions>,
  registeredTrackId?: string | null,
  sourceMedia?: ExplorePublicationSourceMedia | null,
): Promise<ExploreMusicNotePublicationState> => {
  const normalizedSourceId = String(sourceId || '').trim();
  if (!normalizedSourceId) {
    throw new ExploreApiError('SOURCE_ID_REQUIRED', '뮤직노트 원본 ID를 확인하지 못했습니다.');
  }
  const expectedTrackId = getMusicNoteTrackId(user.uid, normalizedSourceId);
  const normalizedOptions = normalizePublicationOptions(options);
  const normalizedRegisteredTrackId = String(registeredTrackId || '').trim();

  let data: any = null;
  if (normalizedRegisteredTrackId) {
    const payload = await requestExplore(user, '/v1/me/music-note-publications/batch', {
      method: 'POST',
      body: JSON.stringify({
        mutations: [{
          sourceId: normalizedSourceId,
          trackId: normalizedRegisteredTrackId,
          status: 'public',
          registered: true,
          mutationAt: Date.now(),
          refreshSourceMedia: true,
          ...(sourceMedia ? {
            sourceMedia: {
              coverUrl: String(sourceMedia.coverUrl || '').trim().slice(0, 4096),
              durationSeconds: sourceMedia.durationSeconds == null
                ? null
                : Math.max(0, Number(sourceMedia.durationSeconds) || 0),
              sunoUrlPrimary: String(sourceMedia.sunoUrlPrimary || '').trim().slice(0, 4096),
              sunoUrlSecondary: String(sourceMedia.sunoUrlSecondary || '').trim().slice(0, 4096) || null,
            },
          } : {}),
          options: normalizedOptions,
        }],
      }),
    });
    const result = Array.isArray(payload?.data?.results) ? payload.data.results[0] : null;
    if (!result?.ok) {
      throw new ExploreApiError(
        'PUBLICATION_SOURCE_REFRESH_FAILED',
        String(result?.error || '공개 곡 연결을 갱신하지 못했습니다.'),
      );
    }
    data = result;
  } else {
    const payload = await requestExplore(user, '/v1/publications', {
      method: 'POST',
      body: JSON.stringify({
        sourceType: 'music_note',
        sourceId: normalizedSourceId,
        ...(sourceMedia ? {
          sourceMedia: {
            coverUrl: String(sourceMedia.coverUrl || '').trim().slice(0, 4096),
            durationSeconds: sourceMedia.durationSeconds == null
              ? null
              : Math.max(0, Number(sourceMedia.durationSeconds) || 0),
            sunoUrlPrimary: String(sourceMedia.sunoUrlPrimary || '').trim().slice(0, 4096),
            sunoUrlSecondary: String(sourceMedia.sunoUrlSecondary || '').trim().slice(0, 4096) || null,
          },
        } : {}),
        ...normalizedOptions,
      }),
    });
    data = payload?.data || {};
  }

  const nextState: ExploreMusicNotePublicationState = {
    status: 'public',
    trackId: String(data?.trackId || normalizedRegisteredTrackId || expectedTrackId),
    registered: true,
    allowNextSongApply: Boolean(data?.allowNextSongApply ?? normalizedOptions.allowNextSongApply),
    allowFollowerSave: Boolean(data?.allowFollowerSave ?? normalizedOptions.allowFollowerSave),
    profilePinned: Boolean(data?.profilePinned ?? normalizedOptions.profilePinned),
  };

  const outbox = readPublicationOutbox(user.uid);
  if (outbox[normalizedSourceId]) {
    delete outbox[normalizedSourceId];
    persistPublicationOutbox(user.uid, outbox);
  }
  patchPublicationStateBySourceId(user.uid, normalizedSourceId, nextState);
  await publishPublicationSyncBestEffort(
    user.uid,
    normalizedSourceId,
    nextState,
    data?.snapshotItem,
  );
  return { ...nextState };
};

export const publishMusicNoteToExplore = async (
  user: User,
  sourceId: string,
  options?: Partial<ExplorePublicationOptions>,
): Promise<ExploreMusicNotePublicationState> => {
  const normalizedSourceId = String(sourceId || '').trim();
  if (!normalizedSourceId) {
    throw new ExploreApiError('SOURCE_ID_REQUIRED', '뮤직노트 원본 ID를 확인하지 못했습니다.');
  }
  const trackId = getMusicNoteTrackId(user.uid, normalizedSourceId);
  const states = readPublicationStateCache(user.uid) || {};
  const current = states[normalizedSourceId] || normalizePublicationState({
    status: 'private',
    registered: false,
    ...DEFAULT_PUBLICATION_OPTIONS,
  }, trackId, false);
  const normalizedOptions = normalizePublicationOptions(options);
  const optimistic = queuePublicationMutation(user.uid, normalizedSourceId, current, {
    status: 'public',
    trackId,
    registered: current.registered,
    ...normalizedOptions,
  });
  await flushPendingExplorePublicationsForPageExit(user);
  const confirmed = readPublicationStateCache(user.uid)?.[normalizedSourceId];
  return confirmed ? { ...confirmed } : optimistic;
};

export const setExploreTrackVisibility = async (
  user: User,
  trackId: string,
  isPublic: boolean,
  options?: Partial<ExplorePublicationOptions>,
): Promise<ExploreMusicNotePublicationState> => {
  const normalizedTrackId = String(trackId || '').trim();
  if (!normalizedTrackId) {
    throw new ExploreApiError('TRACK_ID_REQUIRED', 'Explore 곡 ID를 확인하지 못했습니다.');
  }
  const found = findPublicationSourceByTrackId(user.uid, normalizedTrackId);
  const requestedOptions = options ? normalizePublicationOptions(options) : {
    allowNextSongApply: found.state.allowNextSongApply,
    allowFollowerSave: found.state.allowFollowerSave,
    profilePinned: found.state.profilePinned,
  };
  const optimistic = queuePublicationMutation(user.uid, found.sourceId, found.state, {
    ...found.state,
    status: isPublic ? 'public' : 'private',
    trackId: normalizedTrackId,
    ...requestedOptions,
  });
  await flushPendingExplorePublicationsForPageExit(user);
  const confirmed = readPublicationStateCache(user.uid)?.[found.sourceId];
  return confirmed ? { ...confirmed } : optimistic;
};

export const setExploreTrackPublicationOptions = async (
  user: User,
  trackId: string,
  options: ExplorePublicationOptions,
): Promise<ExplorePublicationOptions> => {
  const normalizedTrackId = String(trackId || '').trim();
  if (!normalizedTrackId) {
    throw new ExploreApiError('TRACK_ID_REQUIRED', 'Explore 곡 ID를 확인하지 못했습니다.');
  }
  const found = findPublicationSourceByTrackId(user.uid, normalizedTrackId);
  const normalizedOptions = normalizePublicationOptions(options);
  queuePublicationMutation(user.uid, found.sourceId, found.state, {
    ...found.state,
    ...normalizedOptions,
    trackId: normalizedTrackId,
  });
  await flushPendingExplorePublicationsForPageExit(user);
  const confirmed = readPublicationStateCache(user.uid)?.[found.sourceId];
  return confirmed ? {
    allowNextSongApply: confirmed.allowNextSongApply,
    allowFollowerSave: confirmed.allowFollowerSave,
    profilePinned: confirmed.profilePinned,
  } : normalizedOptions;
};

export const flushPendingExplorePublicationsForPageExit = async (user: User): Promise<void> => {
  const uid = String(user.uid || '').trim();
  const initialOutbox = readPublicationOutbox(uid);
  const entries = Object.values(initialOutbox).sort((a, b) => a.updatedAt - b.updatedAt);
  if (!entries.length) return;

  const payload = await requestExplore(user, '/v1/me/music-note-publications/batch', {
    method: 'POST',
    body: JSON.stringify({
      mutations: entries.map((pending) => ({
        sourceId: pending.sourceId,
        trackId: pending.trackId,
        status: pending.desiredState.status,
        registered: pending.baseState.registered,
        // app271: only an explicit public + follower-save mutation asks the Worker
        // to refresh canonical source content. Page entry/revisit never sets this.
        refreshSourceContent: pending.desiredState.status === 'public'
          && pending.desiredState.allowFollowerSave,
        options: {
allowNextSongApply: pending.desiredState.allowNextSongApply,
allowFollowerSave: pending.desiredState.allowFollowerSave,
profilePinned: pending.desiredState.profilePinned,
        },
        mutationAt: pending.updatedAt,
      })),
    }),
  });
  const rows = Array.isArray(payload?.data?.results) ? payload.data.results : [];
  const resultBySource = new Map(rows.map((row: any) => [String(row?.sourceId || ''), row]));
  const latestOutbox = readPublicationOutbox(uid);
  const states = readPublicationStateCache(uid) || {};
  const publicationSignals: Array<Promise<void>> = [];
  let failed = false;
  let invalidateMorePages213 = false;

  for (const pending of entries) {
    const row: any = resultBySource.get(pending.sourceId);
    if (!row?.ok) {
      failed = true;
      // app428 compatibility: a previous client may already have persisted the
      // desired optimistic state. Failed rows must visibly remain at confirmed base.
      states[pending.sourceId] = { ...pending.baseState };
      continue;
    }
    const confirmed: ExploreMusicNotePublicationState = {
      status: row.status === 'public' ? 'public' : 'private',
      trackId: String(row.trackId || pending.trackId),
      registered: row.registered !== false,
      allowNextSongApply: Boolean(row.allowNextSongApply),
      allowFollowerSave: Boolean(row.allowFollowerSave),
      profilePinned: Boolean(row.profilePinned),
    };
    const latest = latestOutbox[pending.sourceId];
    if (latest && latest.updatedAt !== pending.updatedAt) {
      const rebased = { ...latest, baseState: confirmed };
      if (samePublicationState(rebased.baseState, rebased.desiredState)) {
        delete latestOutbox[pending.sourceId];
      } else {
        latestOutbox[pending.sourceId] = rebased;
      }
    } else {
      delete latestOutbox[pending.sourceId];
    }
    // app428: even if a newer retry intent exists, visible/cache state is always
    // the last server-confirmed row.
    states[pending.sourceId] = { ...confirmed };
    invalidateMorePages213 = true;
    publicationSignals.push(publishPublicationSyncBestEffort(
      uid,
      pending.sourceId,
      confirmed,
      row.snapshotItem,
    ));

    if (confirmed.status === 'private') {
      removeExploreFeedSessionCacheRow(confirmed.trackId);
      removeExplorePublicProfileFirstViewTrack(uid, confirmed.trackId);
    } else if (row.snapshotItem && typeof row.snapshotItem === 'object' && !Array.isArray(row.snapshotItem)) {
      upsertExploreFeedSessionCacheRow(confirmed.trackId, row.snapshotItem as Record<string, unknown>);
      upsertExplorePublicProfileFirstViewTrack(uid, row.snapshotItem as Record<string, unknown>);
    }
  }

  if (invalidateMorePages213) invalidateExploreMorePageCache213();

  persistPublicationOutbox(uid, latestOutbox);
  const revision = String(payload?.data?.revision || '').trim();
  writePublicationStateCache(uid, states, revision || undefined);
  markPublicationServerValidated334(uid);
  if (publicationSignals.length > 0) {
    await Promise.all(publicationSignals);
  }
  if (failed || Object.keys(latestOutbox).length > 0) {
    throw new ExploreApiError('PUBLICATION_BATCH_PENDING', '일부 공개상태 변경을 반영하지 못했습니다. 다음 페이지 이동 또는 재접속에서 다시 시도합니다.');
  }
};

export const getExplorePublicationErrorMessage = (error: unknown): string => {
  if (error instanceof ExploreApiError) {
    if (error.code === 'SUNO_SHARE_URL_REQUIRED' || error.code === 'SUNO_URL_REQUIRED') {
      return '수노 URL을 먼저 연결해주세요.';
    }
    if (error.code === 'APP_CHECK_UNAVAILABLE') return error.message;
    if (error.status === 401 || error.status === 403) return 'Explore 보안 인증에 실패했습니다. 다시 로그인한 뒤 시도해주세요.';
    return error.message || 'Explore 공개 상태 변경에 실패했습니다.';
  }
  return 'Explore 공개 상태 변경에 실패했습니다.';
};