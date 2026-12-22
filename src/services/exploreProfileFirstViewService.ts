import { mergeExplorePublicationCardPreservingLikeCount435 } from './explorePublicationCardMerge435';
import { applyOwnerAvatarToFirstView, preserveOwnerAvatarAfterPatch, registerOwnerAvatarPatch } from './exploreProfileAvatarPatch';
import { applyOwnerNicknameToFirstView, preserveOwnerNicknameAfterPatch, registerOwnerNicknamePatch, seedOwnerNicknameFloor, setOwnerNicknameSeedUid } from './exploreProfileNicknameSync';
import { readSoridrawCuratedPublishedLikeCount524 } from './exploreCurationService';
import { EXPLORE_API_BASE } from '../config/exploreEnvironment';
import {
  readSoridrawPersistentCache,
  removeSoridrawPersistentCache,
  writeSoridrawPersistentCache,
} from '../lib/soridrawPersistentCache';
import { recordCloudflareLocalCacheHit, recordCloudflareResponse } from '../lib/cloudflareDiagnostics';
import { shouldReconcilePublicProfileOriginCache357 } from './exploreEnvironmentParityPolicy';
import {
  getExplorePublicProfile,
  getExplorePublicProfileTracks,
  type ExplorePublicProfile,
} from './exploreSocialService';

// SORIDRAW_COST_ZERO_STAGE2A_PROFILE_FIRST_VIEW
// SORIDRAW_PROFILE_REVISION_SWR_1000
// SORIDRAW_PROFILE_REVISION_PREVIEW_DEPLOY_1001
// SORIDRAW_PROFILE_EVENT_DRIVEN_CACHE_1003
// SORIDRAW_PROFILE_CACHE_SWR_1020
// SORIDRAW_PROFILE_WARM_ZERO_READ_107_20260916
// SORIDRAW_PROFILE_SHARED_R2_REVALIDATION_113_20260917
// SORIDRAW_PROFILE_ALIAS_PARITY_020
// SORIDRAW_EXPLORE_PUBLIC_PROFILE_PARITY_048
const PROFILE_FIRST_VIEW_SCHEMA_VERSION = 6;
const PROFILE_FIRST_VIEW_SOURCE_TYPE = 'explore_profile_first_view';
const PROFILE_FIRST_VIEW_LIMIT = 50;
const PROFILE_FIRST_VIEW_DIAGNOSTIC_PATH = '/v1/profiles/:id/first-view';

type ExploreProfileFirstViewData = {
  profile: ExplorePublicProfile;
  tracks: Array<Record<string, unknown>>;
  nextCursor: string | null;
  revision: string | null;
  etag: string | null;
  validatedAt: number;
  // app357: newest same-account publication signal reconciled into this snapshot.
  publicationSignalVersion?: number;
};

export type ExploreProfileFirstViewOptions = {
  onRevalidated?: (data: ExploreProfileFirstViewData) => void;
  onInvalidated?: (message: string) => void;
  expectedPublicationSignalVersion?: number;
};

type MaterializedRequestResult =
  | { kind: 'updated'; data: ExploreProfileFirstViewData }
  | { kind: 'not-modified'; revision: string | null; etag: string | null }
  | { kind: 'not-found'; message: string }
  | { kind: 'unavailable' };

const coldLoadInflight = new Map<string, Promise<ExploreProfileFirstViewData>>();
const PROFILE_FIRST_VIEW_REVALIDATE_AFTER_MS_113 = 60_000;
const profileRevalidationInflight113 = new Map<string, Promise<void>>();

// app334: a browser reload is not a profile-change signal. The persistent
// validatedAt window already survives reloads, so warm reloads stay local and
// the normal one-minute background revalidation cadence remains unchanged.

const normalizeProfileRef = (value: string) => String(value || '').trim();
const cacheKeyForRef = (profileRef: string) => `explore-profile-first-view:${normalizeProfileRef(profileRef).toLowerCase()}`;

const normalizeCount = (value: unknown) => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
};

const normalizeProfile = (row: any, fallbackRef = ''): ExplorePublicProfile => ({
  uid: String(row?.uid || fallbackRef).trim(),
  nickname: String(row?.nickname || row?.displayName || 'SORiDRAW').trim() || 'SORiDRAW',
  avatarUrl: String(row?.avatarUrl || row?.avatar_url || '').trim(),
  backgroundUrl: String(row?.backgroundUrl || row?.background_url || '').trim(),
  bio: String(row?.bio || '').trim(),
  handle: String(row?.handle || '').trim().replace(/^@+/, ''),
  genres: Array.isArray(row?.genres) ? row.genres.map((value: unknown) => String(value || '').trim()).filter(Boolean).slice(0, 5) : [],
  socialLinks: {
    spotify: String(row?.socialLinks?.spotify || row?.spotifyUrl || row?.spotify_url || '').trim(),
    instagram: String(row?.socialLinks?.instagram || row?.instagramUrl || row?.instagram_url || '').trim(),
    tiktok: String(row?.socialLinks?.tiktok || row?.tiktokUrl || row?.tiktok_url || '').trim(),
    youtube: String(row?.socialLinks?.youtube || row?.youtubeUrl || row?.youtube_url || '').trim(),
  },
  followerCount: normalizeCount(row?.followerCount ?? row?.follower_count),
  followingCount: normalizeCount(row?.followingCount ?? row?.following_count),
  trackCount: normalizeCount(row?.trackCount ?? row?.track_count),
});

const normalizeCachedData = (value: ExploreProfileFirstViewData): ExploreProfileFirstViewData => ({
  ...value,
  revision: String(value?.revision || '').trim() || null,
  etag: String(value?.etag || '').trim() || null,
  validatedAt: Number.isFinite(Number(value?.validatedAt)) ? Math.max(0, Number(value.validatedAt)) : 0,
  publicationSignalVersion: Number.isFinite(Number(value?.publicationSignalVersion))
    ? Math.max(0, Math.floor(Number(value.publicationSignalVersion)))
    : 0,
});

const readCache = (profileRef: string): ExploreProfileFirstViewData | null => {
  const normalizedRef = normalizeProfileRef(profileRef);
  if (!normalizedRef) return null;
  const envelope = readSoridrawPersistentCache<ExploreProfileFirstViewData>({
    cacheKey: cacheKeyForRef(normalizedRef),
    sourceType: PROFILE_FIRST_VIEW_SOURCE_TYPE,
    schemaVersion: PROFILE_FIRST_VIEW_SCHEMA_VERSION,
    uid: null,
  });
  if (!envelope?.data?.profile?.uid || !Array.isArray(envelope.data.tracks)) return null;
  return normalizeCachedData(envelope.data);
};

// Recommendation ranking must never fetch one profile per candidate.
export const readCachedExplorePublicProfile = (uid: string): ExplorePublicProfile | null => {
  const cached = readCache(uid);
  return cached?.profile.uid === uid ? cached.profile : null;
};

// APP684: the exact existing validated profile+tracks cache is sufficient to
// paint a visited profile instantly on return, before separate social count
// verification. This read never fetches and never mutates the server.
export const readCachedExplorePublicProfileFirstView684 = (
  profileRef: string,
): ExploreProfileFirstViewData | null => {
  const ref = normalizeProfileRef(profileRef);
  if (!ref) return null;
  const cached = readCache(ref);
  if (!cached?.profile?.uid || !Array.isArray(cached.tracks)) return null;
  const aliases = [
    cached.profile.uid,
    cached.profile.handle,
    cached.profile.handle ? `@${cached.profile.handle}` : '',
  ];
  // Do not show an unrelated profile left in a reused cache slot.
  if (!aliases.some(alias => alias.toLowerCase() === ref.toLowerCase())) return null;
  return cached;
};

const writeCache = (profileRef: string, data: ExploreProfileFirstViewData) => {
  const normalizedData = normalizeCachedData(data);
  const refs = new Set<string>([
    normalizeProfileRef(profileRef),
    normalizedData.profile.uid,
    normalizedData.profile.handle || '',
    normalizedData.profile.handle ? `@${normalizedData.profile.handle}` : '',
  ].filter(Boolean));
  refs.forEach((ref) => {
    writeSoridrawPersistentCache<ExploreProfileFirstViewData>({
      cacheKey: cacheKeyForRef(ref),
      sourceType: PROFILE_FIRST_VIEW_SOURCE_TYPE,
      schemaVersion: PROFILE_FIRST_VIEW_SCHEMA_VERSION,
      dataVersion: normalizedData.revision || 0,
      uid: null,
      syncCursor: normalizedData.nextCursor,
      serverRevision: normalizedData.revision,
      deletedIds: [],
      // Public profile first-view is change-driven. Routine reopen/revisit must stay
      // entirely local; known mutations patch or invalidate this cache explicitly.
      expiresAt: null,
      dirty: false,
      pendingMutationId: null,
      data: normalizedData,
    });
  });
};

const clearCache = (profileRef: string, cached?: ExploreProfileFirstViewData | null) => {
  const refs = new Set<string>([
    normalizeProfileRef(profileRef),
    cached?.profile?.uid || '',
    cached?.profile?.handle || '',
    cached?.profile?.handle ? `@${cached.profile.handle}` : '',
  ].filter(Boolean));
  refs.forEach((ref) => removeSoridrawPersistentCache(cacheKeyForRef(ref), null));
};

const elapsedMs = (startedAt: number) => {
  const now = typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
  return Math.max(0, Math.round(now - startedAt));
};

const byteLength = (value: string) => {
  try { return new TextEncoder().encode(value).byteLength; } catch { return value.length; }
};

const parseJsonText = (value: string) => {
  if (!value) return null;
  try { return JSON.parse(value); } catch { return null; }
};

const requestMaterializedFirstView = async (
  profileRef: string,
  knownRevision: string | null = null,
  forceSharedPublicationSignal358 = false,
): Promise<MaterializedRequestResult> => {
  const normalizedRef = normalizeProfileRef(profileRef);
  const url = new URL(`${EXPLORE_API_BASE}/v1/profiles/${encodeURIComponent(normalizedRef)}/first-view`);
  url.searchParams.set('limit', String(PROFILE_FIRST_VIEW_LIMIT));
  const revision = String(knownRevision || '').trim();
  if (revision) {
    url.searchParams.set('knownRevision', revision);
  }
  // app358: a retained publication signal is proof that shared profile state
  // may be newer than this origin's 20-minute positive Edge entry. Only the
  // change-driven reconciliation request bypasses that origin-local Edge shell.
  if (forceSharedPublicationSignal358) {
    url.searchParams.set('__soridraw_publication_signal', '358');
  }

  const startedAt = typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
  const response = await fetch(url.toString(), { method: 'GET', headers: { Accept: 'application/json' } });
  const responseRevision = String(response.headers.get('X-SORIDRAW-Profile-Revision') || '').trim() || null;
  const responseEtag = String(response.headers.get('ETag') || '').trim() || null;

  if (response.status === 304) {
    recordCloudflareResponse(response, PROFILE_FIRST_VIEW_DIAGNOSTIC_PATH, {
      conditional: Boolean(revision),
      responseBytes: 0,
      durationMs: elapsedMs(startedAt),
      outcome: 'REV 304 · 변경 없음',
    });
    return { kind: 'not-modified', revision: responseRevision || revision || null, etag: responseEtag };
  }

  const raw = await response.text().catch(() => '');
  const payload = parseJsonText(raw);
  const bytes = byteLength(raw);
  const errorCode = String(payload?.error?.code || payload?.code || '').trim();
  const errorMessage = String(payload?.message || payload?.error?.message || payload?.error || '').trim();

  recordCloudflareResponse(response, PROFILE_FIRST_VIEW_DIAGNOSTIC_PATH, {
    conditional: Boolean(revision),
    responseBytes: bytes,
    durationMs: elapsedMs(startedAt),
    outcome: response.ok
      ? revision ? 'UPDATED 200 · 변경 감지' : 'FIRST 200 · 전체 수신'
      : `HTTP ${response.status}${errorCode ? ` · ${errorCode}` : ''}`,
  });

  if (response.status === 404 && errorCode === 'NOT_FOUND') {
    return { kind: 'not-found', message: errorMessage || '공개 프로필을 찾을 수 없습니다.' };
  }
  if (response.status === 404 || response.status === 409 || response.status === 501 || response.status === 503) {
    return { kind: 'unavailable' };
  }
  if (!response.ok) {
    throw new Error(errorMessage || '공개 프로필을 불러오지 못했습니다.');
  }

  const row = payload?.data || {};
  const profileRow = row.profile || row.snapshot?.profile;
  const items = Array.isArray(row.items)
    ? row.items
    : Array.isArray(row.tracks?.items)
      ? row.tracks.items
      : Array.isArray(row.snapshot?.items)
        ? row.snapshot.items
        : [];
  if (!profileRow) return { kind: 'unavailable' };
  const profile = normalizeProfile(profileRow, normalizedRef);
  if (!profile.uid) return { kind: 'unavailable' };
  return {
    kind: 'updated',
    data: {
      profile,
      tracks: items,
      nextCursor: String(row.nextCursor || row.tracks?.nextCursor || row.snapshot?.nextCursor || '').trim() || null,
      revision: responseRevision || String(row.revision ?? row.snapshot?.revision ?? '').trim() || null,
      etag: responseEtag,
      validatedAt: Date.now(),
    },
  };
 };

const revalidateCachedProfile113 = (
  normalizedRef: string,
  cached: ExploreProfileFirstViewData,
  options: ExploreProfileFirstViewOptions,
  force = false,
) => {
  const age = Math.max(0, Date.now() - Math.max(0, Number(cached.validatedAt || 0)));
  if (!force && cached.validatedAt > 0 && age < PROFILE_FIRST_VIEW_REVALIDATE_AFTER_MS_113) return;
  const key = normalizedRef.toLowerCase();
  if (profileRevalidationInflight113.has(key)) return;

  const task = (async () => {
    try {
      const startedAt = Date.now();
      const materialized = await requestMaterializedFirstView(normalizedRef, cached.revision, true);
      if (materialized.kind === 'updated') {
        const guarded = preserveOwnerNicknameAfterPatch(preserveOwnerAvatarAfterPatch(materialized.data), startedAt);
        writeCache(normalizedRef, guarded);
        options.onRevalidated?.(guarded);
        return;
      }
      if (materialized.kind === 'not-modified') {
        // await 전에 잡은 cached 대신 현재 캐시(저장 패치 반영본)를 기준으로 갱신한다.
        const base = readCache(normalizedRef) || cached;
        writeCache(normalizedRef, preserveOwnerAvatarAfterPatch({
          ...base,
          revision: materialized.revision || base.revision,
          etag: materialized.etag || base.etag,
          validatedAt: Date.now(),
        }));
        return;
      }
      if (materialized.kind === 'not-found') {
        clearCache(normalizedRef, cached);
        options.onInvalidated?.(materialized.message);
      }
    } catch (error) {
      // Keep the last verified local snapshot. A transient shared-R2/edge failure must
      // not blank a warm profile or trigger the two-request legacy fallback path.
      console.warn('[Explore profile first-view] shared profile revalidation deferred.', error);
    }
  })().finally(() => {
    if (profileRevalidationInflight113.get(key) === task) profileRevalidationInflight113.delete(key);
  });
  profileRevalidationInflight113.set(key, task);
};


// SORIDRAW_EXPLORE_TARGETED_PUBLICATION_PROFILE_075_20260913
const publicProfileTrackId075 = (row: Record<string, unknown>) => String(row?.id || row?.trackId || '').trim();
const publicProfileTrackPublishedAt075 = (row: Record<string, unknown>) => Number(row?.publishedAt || row?.published_at || 0);
const publicProfileTrackPinned075 = (row: Record<string, unknown>) => Boolean(row?.profilePinned || row?.profile_pinned);

const sortPublicProfileTracks075 = (rows: Array<Record<string, unknown>>) => [...rows].sort((a, b) => {
  const pinned = Number(publicProfileTrackPinned075(b)) - Number(publicProfileTrackPinned075(a));
  if (pinned) return pinned;
  const published = publicProfileTrackPublishedAt075(b) - publicProfileTrackPublishedAt075(a);
  if (published) return published;
  return publicProfileTrackId075(b).localeCompare(publicProfileTrackId075(a));
});

export const upsertExplorePublicProfileFirstViewTrack = (
  profileRef: string,
  row: Record<string, unknown>,
) => {
  const cached = readCache(profileRef);
  const trackId = publicProfileTrackId075(row);
  if (!cached || !trackId) return;
  const existing = cached.tracks.find((track) => publicProfileTrackId075(track) === trackId);
  const settledCount = readSoridrawCuratedPublishedLikeCount524(trackId);
  const tracks = sortPublicProfileTracks075([
    ...cached.tracks.filter((track) => publicProfileTrackId075(track) !== trackId),
    mergeExplorePublicationCardPreservingLikeCount435(existing || {}, row, settledCount),
  ]).slice(0, PROFILE_FIRST_VIEW_LIMIT);
  writeCache(cached.profile.uid || profileRef, {
    ...cached,
    profile: {
      ...cached.profile,
      trackCount: Math.max(0, cached.profile.trackCount + (existing ? 0 : 1)),
    },
    tracks,
  });
};

export const removeExplorePublicProfileFirstViewTrack = (
  profileRef: string,
  trackId: string,
) => {
  const cached = readCache(profileRef);
  const normalizedId = String(trackId || '').trim();
  if (!cached || !normalizedId) return;
  const tracks = cached.tracks.filter((track) => publicProfileTrackId075(track) !== normalizedId);
  if (tracks.length === cached.tracks.length) return;
  writeCache(cached.profile.uid || profileRef, {
    ...cached,
    profile: {
      ...cached.profile,
      trackCount: Math.max(0, cached.profile.trackCount - 1),
    },
    tracks,
  });
};

export const invalidateExplorePublicProfileFirstView = (profileRef: string) => {
  const normalizedRef = normalizeProfileRef(profileRef);
  if (!normalizedRef) return;
  const cached = readCache(normalizedRef);
  const refs = new Set<string>([
    normalizedRef,
    cached?.profile?.uid || '',
    cached?.profile?.handle || '',
    cached?.profile?.handle ? `@${cached.profile.handle}` : '',
  ].filter(Boolean));
  clearCache(normalizedRef, cached);
  refs.forEach((ref) => coldLoadInflight.delete(normalizeProfileRef(ref).toLowerCase()));
};

export const rememberExplorePublicProfileFirstViewProfile = (profile: ExplorePublicProfile) => {
  const normalizedUid = normalizeProfileRef(profile.uid);
  if (!normalizedUid) return;
  const cached = readCache(normalizedUid)
    || (profile.handle ? readCache(profile.handle) : null)
    || (profile.handle ? readCache(`@${profile.handle}`) : null);
  if (!cached) return;
  const previousHandle = normalizeProfileRef(cached.profile.handle).replace(/^@+/, '');
  const nextHandle = normalizeProfileRef(profile.handle).replace(/^@+/, '');
  if (previousHandle && previousHandle.toLowerCase() !== nextHandle.toLowerCase()) {
    removeSoridrawPersistentCache(cacheKeyForRef(previousHandle), null);
    removeSoridrawPersistentCache(cacheKeyForRef(`@${previousHandle}`), null);
  }
  writeCache(normalizedUid, { ...cached, profile });
};

export const patchExplorePublicProfileFirstViewProfile = (
  profileRef: string,
  patch: Partial<ExplorePublicProfile>,
) => {
  const cached = readCache(profileRef);
  if (!cached) return;
  writeCache(cached.profile.uid || profileRef, {
    ...cached,
    profile: { ...cached.profile, ...patch },
  });
};

// #1603: 마이페이지에서 사진만 저장했을 때 마이뮤즈 first-view 캐시(uid·handle 별칭)를 새 아바타로 맞춘다.
export const patchExplorePublicProfileFirstViewOwnerAvatar = (uid: string, handle: string, avatarUrl: string) => {
  // 캐시가 아직 없거나(최초 조회 진행 중) 저장 전에 시작된 재검증이 나중에 끝나도 새 사진이 되돌려지지 않게 먼저 등록한다.
  registerOwnerAvatarPatch(uid, avatarUrl);
  const cached = readCache(uid) || (handle ? readCache(handle) : null);
  if (!cached || cached.profile.uid !== uid) return;
  const next = applyOwnerAvatarToFirstView(cached, uid, avatarUrl);
  if (next !== cached) writeCache(uid, next);
};

// #1603 닉네임: 마이페이지에서 공개 닉네임을 저장했을 때 first-view 캐시(프로필·본인 곡 owner 닉네임)만 맞춘다.
// 서버 호출·폴링·전체 스캔 없음. 캐시가 없어도 늦은 응답 보정용 등록은 항상 한다.
export const patchExplorePublicProfileFirstViewOwnerNickname = (uid: string, handle: string, nickname: string) => {
  registerOwnerNicknamePatch(uid, nickname);
  const cached = readCache(uid) || (handle ? readCache(handle) : null);
  if (!cached || cached.profile.uid !== uid) return;
  const next = applyOwnerNicknameToFirstView(cached, uid, nickname);
  if (next !== cached) writeCache(uid, next);
};

// #1603: 이미 닉네임을 바꾼 기존 브라우저(보호키 없음)의 구형 추천·최신 사본 보정. 이미 저장된 본인 first-view 캐시(서버 확정 프로필)로 1회 시드한다(추가 요청 0).
export const seedOwnOwnerNicknameFloorFromFirstView = (uid: string) => {
  setOwnerNicknameSeedUid(uid);
  const cached = uid ? readCache(uid) : null;
  if (cached && cached.profile.uid === uid) seedOwnerNicknameFloor(uid, cached.profile.nickname, cached.validatedAt);
};

export { resetOwnerNicknamePatchesForTest } from './exploreProfileNicknameSync';

export const patchExplorePublicProfileFirstViewTrack = (
  profileRef: string,
  trackId: string,
  patch: Record<string, unknown>,
) => {
  const cached = readCache(profileRef);
  if (!cached || !trackId) return;
  let changed = false;
  const tracks = cached.tracks.map((track) => {
    const id = String(track?.id || track?.trackId || '').trim();
    if (id !== trackId) return track;
    changed = true;
    return { ...track, ...patch };
  });
  if (!changed) return;
  writeCache(cached.profile.uid || profileRef, { ...cached, tracks });
};

export const revalidateExplorePublicProfileFirstView335 = (
  profileRef: string,
  options: ExploreProfileFirstViewOptions = {},
) => {
  const normalizedRef = normalizeProfileRef(profileRef);
  if (!normalizedRef) return;
  const cached = readCache(normalizedRef);
  if (!cached) return;
  revalidateCachedProfile113(normalizedRef, cached, options);
};

export const getExplorePublicProfileFirstView = async (
  profileRef: string,
  options: ExploreProfileFirstViewOptions = {},
): Promise<ExploreProfileFirstViewData> => {
  const normalizedRef = normalizeProfileRef(profileRef);
  if (!normalizedRef) throw new Error('공개 프로필 ID를 확인하지 못했습니다.');

  const cached = readCache(normalizedRef);
  const expectedPublicationSignalVersion = Math.max(
    0,
    Math.floor(Number(options.expectedPublicationSignalVersion || 0)),
  );
  if (cached) {
    // app357: a newer retained publication signal is a real change proof.
    // Only then reconcile this origin's profile cache once against shared R2.
    const appliedPublicationSignalVersion = Math.max(
      0,
      Math.floor(Number(cached.publicationSignalVersion || 0)),
    );
    if (shouldReconcilePublicProfileOriginCache357(appliedPublicationSignalVersion, expectedPublicationSignalVersion)) {
      const startedAt = Date.now();
      const materialized = await requestMaterializedFirstView(normalizedRef, cached.revision);
      if (materialized.kind === 'updated') {
        const next = preserveOwnerNicknameAfterPatch(preserveOwnerAvatarAfterPatch(normalizeCachedData({
          ...materialized.data,
          publicationSignalVersion: expectedPublicationSignalVersion,
        })), startedAt);
        writeCache(normalizedRef, next);
        return next;
      }
      if (materialized.kind === 'not-modified') {
        const base = readCache(normalizedRef) || cached;
        const next = preserveOwnerAvatarAfterPatch(normalizeCachedData({
          ...base,
          revision: materialized.revision || base.revision,
          etag: materialized.etag || base.etag,
          validatedAt: Date.now(),
          publicationSignalVersion: expectedPublicationSignalVersion,
        }));
        writeCache(normalizedRef, next);
        return next;
      }
      if (materialized.kind === 'not-found') {
        clearCache(normalizedRef, cached);
        throw new Error(materialized.message);
      }
      throw new Error('공개 프로필 최신 상태를 확인하지 못했습니다.');
    }

    recordCloudflareLocalCacheHit(
      PROFILE_FIRST_VIEW_DIAGNOSTIC_PATH,
      'LOCAL HIT · 변경 없음 · Worker 0 · D1 읽기 0',
    );
    return cached;
  }

  const inflightKey = normalizedRef.toLowerCase();
  const existing = coldLoadInflight.get(inflightKey);
  if (existing) {
    recordCloudflareLocalCacheHit(
      PROFILE_FIRST_VIEW_DIAGNOSTIC_PATH,
      'LOCAL INFLIGHT · 최초 조회 중복 방지',
    );
    return existing;
  }

  const task = (async () => {
    const coldStartedAt = Date.now();
    try {
      const materialized = await requestMaterializedFirstView(
        normalizedRef,
        null,
        expectedPublicationSignalVersion > 0,
      );
      if (materialized.kind === 'updated') {
        const next = preserveOwnerNicknameAfterPatch(preserveOwnerAvatarAfterPatch(normalizeCachedData({
          ...materialized.data,
          publicationSignalVersion: expectedPublicationSignalVersion,
        })), coldStartedAt);
        writeCache(normalizedRef, next);
        return next;
      }
      if (materialized.kind === 'not-found') throw new Error(materialized.message);
      if (expectedPublicationSignalVersion > 0) {
        throw new Error('공개 프로필 최신 상태를 확인하지 못했습니다.');
      }
    } catch (error) {
      if (error instanceof Error && /찾을 수 없습니다/.test(error.message)) throw error;
      console.warn('[Explore profile first-view] materialized snapshot unavailable; compatibility fallback used.', error);
    }

    // Compatibility fallback remains only for a true cold load when the materialized
    // endpoint is unavailable. Cached profiles never fan out into two legacy reads.
    const [profile, tracks] = await Promise.all([
      getExplorePublicProfile(normalizedRef),
      getExplorePublicProfileTracks(normalizedRef),
    ]);
    const fallback: ExploreProfileFirstViewData = preserveOwnerAvatarAfterPatch({
      profile,
      tracks: tracks.slice(0, PROFILE_FIRST_VIEW_LIMIT),
      nextCursor: null,
      revision: null,
      etag: null,
      validatedAt: Date.now(),
      publicationSignalVersion: expectedPublicationSignalVersion,
    });
    writeCache(normalizedRef, fallback);
    return fallback;
  })().finally(() => {
    if (coldLoadInflight.get(inflightKey) === task) coldLoadInflight.delete(inflightKey);
  });

  coldLoadInflight.set(inflightKey, task);
  return task;
};

export { resetOwnerAvatarPatchesForTest } from './exploreProfileAvatarPatch';
