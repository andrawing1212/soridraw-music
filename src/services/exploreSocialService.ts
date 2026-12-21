import { EXPLORE_API_BASE } from '../config/exploreEnvironment';
import type { User } from 'firebase/auth';
import { auth, getFirebaseAppCheckToken } from '../firebase';
import { recordCloudflareLocalCacheHit, recordCloudflareResponse } from '../lib/cloudflareDiagnostics';
import { readSoridrawPersistentCache, removeSoridrawPersistentCache, writeSoridrawPersistentCache } from '../lib/soridrawPersistentCache';
import { primeExploreFollowRevision722, requestOrderedExploreFollow354 } from './exploreFollowOrdering354';
import { shouldHoldOwnFollowingPage682 } from './exploreFollowingPopupConsistency682';
import { isExploreFollowQueueDrained380, readPendingExploreFollowIntents380 } from './exploreFollowBatchService380';
import { readExploreFollowLocalChoices685, readFollowRepairProofs466, mergeFollowRepairProofs466, shouldIgnoreExploreFollowSignal685, type FollowRepairProof466 } from './exploreFollowChoice685';
import {
  clearExplorePersonalSocialSnapshot,
  getExplorePersonalSocialSnapshot,
  patchExplorePersonalSocialFollow,
} from './exploreSocialSnapshotService';

const EXPLORE_FOLLOW_CACHE_SCHEMA_VERSION = 2;
const EXPLORE_FOLLOW_BUNDLE_DIAGNOSTIC_PATH = '/v1/me/following-bundle';
// SORIDRAW_EXPLORE_PROFILE_FOLLOW_COST_1010_20260904
// SORIDRAW_EXPLORE_SOCIAL_SNAPSHOT_075_20260913
const EXPLORE_FOLLOW_CACHE_KEY = 'explore-follow-state';
const EXPLORE_FOLLOW_CACHE_SOURCE_TYPE = 'explore_follow_state';
const EXPLORE_FOLLOW_STATE_DIAGNOSTIC_PATH = '/v1/profiles/:id/follow-state';
// Monotonic in-memory fence: a GET started before an actual local follow
// mutation cannot overwrite the newer confirmed or pending local state.
const followLocalGeneration681 = new Map<string,number>();
const followGeneration681=(uid:string)=>followLocalGeneration681.get(uid)||0;

const readPayload = async (response: Response) => {
  try {
    return await response.json();
  } catch {
    return null;
  }
};

// APP712: keep credentials only in memory and only briefly. A pagehide
// cannot wait for fresh Firebase/Auth/AppCheck promises before sending.
// Never persist bearer tokens or use the cache for ordinary API requests.
let followExitAuth712: {
  user: User;
  at: number;
  headers: { Authorization: string; 'X-Firebase-AppCheck': string };
} | null = null;
const getFollowExitAuth712 = (user: User) =>
  followExitAuth712?.user === user &&
  Date.now() - followExitAuth712.at >= 0 &&
  Date.now() - followExitAuth712.at < 5 * 60_000
    ? followExitAuth712.headers : null;

const buildAuthHeaders = async (user: User) => {
  const [idToken, appCheckToken] = await Promise.all([
    user.getIdToken(),
    getFirebaseAppCheckToken(),
  ]);

  if (!appCheckToken) {
    throw new Error('Explore 보안 인증을 확인하지 못했습니다. 잠시 후 다시 시도해주세요.');
  }

  const headers = {
    Authorization: `Bearer ${idToken}`,
    'X-Firebase-AppCheck': appCheckToken,
  };
  followExitAuth712 = { user, at: Date.now(), headers };
  return headers;
};

// Called only after a real follow click. Cached Firebase tokens normally
// need no network work; lack of a ready token cannot claim an exit success.
export const primeExploreFollowExitAuth712 = (user: User): void => {
  if (getFollowExitAuth712(user)) return;
  void buildAuthHeaders(user).catch(() => {});
};

const requestPublic = async (path: string, cache: RequestCache = 'default') => {
  const response = await fetch(`${EXPLORE_API_BASE}${path}`, {
    method: 'GET',
    cache,
    headers: { Accept: 'application/json' },
  });
  recordCloudflareResponse(response, path);
  const payload = await readPayload(response);
  if (!response.ok) {
    const message = String(payload?.message || payload?.error?.message || payload?.error || '공개 프로필을 불러오지 못했습니다.').trim();
    throw Object.assign(new Error(message || '공개 프로필을 불러오지 못했습니다.'), { status: response.status });
  }
  return payload;
};

const requestAuthed = async (
  user: User, path: string, init: RequestInit = {}, preparedOnly712 = false,
) => {
  const authHeaders = preparedOnly712
    ? getFollowExitAuth712(user)
    : await buildAuthHeaders(user);
  if (!authHeaders) throw new Error('종료 중 보안 인증이 준비되지 않았습니다. 다음 접속에서 안전하게 다시 시도합니다.');
  const response = await fetch(`${EXPLORE_API_BASE}${path}`, {
    ...init,
    headers: {
      ...authHeaders,
      Accept: 'application/json',
      ...(init.body && typeof init.body === 'string' ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });
  recordCloudflareResponse(response, path);
  const payload = await readPayload(response);
  if (!response.ok) {
    const code = String(payload?.code || payload?.error?.code || '').trim();
    const fallback = code === 'HANDLE_TAKEN'
      ? '이미 사용 중인 핸들입니다.'
      : code === 'PROFILE_MEDIA_NOT_CONFIGURED'
        ? '프로필 이미지 저장소 연결이 필요합니다.'
        : 'Explore 요청을 처리하지 못했습니다.';
    const message = String(payload?.message || payload?.error?.message || payload?.error || fallback).trim();
    const retryAfterSeconds = Number(response.headers.get('Retry-After') || 0);
    const retryAfterMs = Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
      ? Math.floor(retryAfterSeconds * 1000)
      : 0;
    throw Object.assign(new Error(message || fallback), {
      code,
      status: response.status,
      ...(retryAfterMs > 0 ? { retryAfterMs } : {}),
    });
  }
  return payload;
};

export type ExplorePublicProfile = {
  uid: string;
  nickname: string;
  avatarUrl: string;
  backgroundUrl: string;
  bio: string;
  handle: string;
  genres: string[];
  socialLinks: {
    spotify: string;
    instagram: string;
    tiktok: string;
    youtube: string;
  };
  followerCount: number;
  followingCount: number;
  trackCount: number;
};

export type ExploreProfileDraft = {
  nickname: string;
  bio: string;
  handle: string;
  genres: string[];
  spotifyUrl: string;
  instagramUrl: string;
  tiktokUrl: string;
  youtubeUrl: string;
};

export type ExploreFollowState = {
  isFollowing: boolean;
  followerCount: number;
  followingCount: number;
  actorFollowingCount?: number;
  countVerified661?: boolean;
  actorCountVerified662?: boolean;
};

export type ExploreProfileConnectionDirection = 'followers' | 'following';

export type ExploreProfileConnection = ExplorePublicProfile & {
  followedAt: number;
};

export type ExploreProfileConnectionPage = {
  items: ExploreProfileConnection[];
  nextCursor: string | null;
  // A paged list is exact only if the Worker certified every effective edge.
  countComplete?: boolean;
  hasUnresolvedProfiles?: boolean;
};

// SORIDRAW_EXPLORE_CONNECTION_PERSISTENT_CACHE_377_20261007
// Relation pages are change-driven. A browser refresh is not a relation change,
// so keep the first bounded page device-local until a real follow mutation/signal
// invalidates only the two affected directions.
// APP661: old pages could silently omit an R2-missing profile. Expire on
// explicit list access, never on ordinary profile/page entry.
const EXPLORE_PROFILE_CONNECTION_CACHE_SCHEMA_VERSION_377 = 2;
const EXPLORE_PROFILE_CONNECTION_CACHE_SOURCE_TYPE_377 = 'explore_profile_connections';
const EXPLORE_PROFILE_CONNECTION_DIAGNOSTIC_PATH_377 = '/v1/profiles/:id/connections';
const EXPLORE_FOLLOW_CONNECTION_CARD_CACHE_SCHEMA_VERSION_378 = 1;
const EXPLORE_FOLLOW_CONNECTION_CARD_CACHE_SOURCE_TYPE_378 = 'explore_follow_connection_card';

const profileConnectionCacheKey377 = (
  profileUid: string,
  direction: ExploreProfileConnectionDirection,
) => `explore-profile-connections:377:${direction}:${String(profileUid || '').trim()}`;

// APP548: a new verified owner revision may invalidate a follower page while
// an older first-page GET is still in flight. Fence persisted cache writes by
// the latest request/invalidating event, not by response arrival time.
// Local-only and bounded: no additional D1/R2, RTDB or Firestore operations.
const profileConnectionCacheGeneration548 = new Map<string, number>();
let nextProfileConnectionGenerationValue548 = 0;
const advanceProfileConnectionGeneration548 = (key: string): number => {
  const version = ++nextProfileConnectionGenerationValue548;
  profileConnectionCacheGeneration548.delete(key);
  profileConnectionCacheGeneration548.set(key, version);
  if (profileConnectionCacheGeneration548.size > 256) {
    const oldest = profileConnectionCacheGeneration548.keys().next().value;
    if (oldest) profileConnectionCacheGeneration548.delete(oldest);
  }
  return version;
};
const isCurrentProfileConnectionGeneration548 = (key: string, version: number): boolean =>
  profileConnectionCacheGeneration548.get(key) === version;

const readProfileConnectionCache377 = (
  profileUid: string,
  direction: ExploreProfileConnectionDirection,
): ExploreProfileConnectionPage | null => {
  const uid = String(profileUid || '').trim();
  if (!uid) return null;
  const envelope = readSoridrawPersistentCache<ExploreProfileConnectionPage>({
    cacheKey: profileConnectionCacheKey377(uid, direction),
    sourceType: EXPLORE_PROFILE_CONNECTION_CACHE_SOURCE_TYPE_377,
    schemaVersion: EXPLORE_PROFILE_CONNECTION_CACHE_SCHEMA_VERSION_377,
    uid: null,
  });
  const data = envelope?.data;
  if (!data || !Array.isArray(data.items)) return null;
  return {
    items: data.items.map((item) => ({ ...item })),
    nextCursor: String(data.nextCursor || '').trim() || null,
    countComplete: data.countComplete === true,
    hasUnresolvedProfiles: data.hasUnresolvedProfiles === true,
  };
};

// APP528: reuse the server validation stamp already persisted with the bounded
// follower list. Reloads/tabs do not reset the explicit refresh cooldown.
// No new storage entry, revision poll, or network request is created here.
// APP681: read a settled Following popup from the existing persisted page.
// This cannot create a network request on a follow notification.
export const readExploreProfileConnectionsLocal681 = (
 profileUid:string,direction:ExploreProfileConnectionDirection,
):ExploreProfileConnectionPage|null => readProfileConnectionCache377(profileUid,direction);

export const readExploreProfileConnectionLastServerAt528 = (
  profileUid: string,
  direction: ExploreProfileConnectionDirection,
): number => {
  const uid = String(profileUid || '').trim();
  if (!uid) return 0;
  const cached = readSoridrawPersistentCache<ExploreProfileConnectionPage>({
    cacheKey: profileConnectionCacheKey377(uid, direction),
    sourceType: EXPLORE_PROFILE_CONNECTION_CACHE_SOURCE_TYPE_377,
    schemaVersion: EXPLORE_PROFILE_CONNECTION_CACHE_SCHEMA_VERSION_377,
    uid: null,
  });
  if (!Array.isArray(cached?.data?.items)) return 0;
  const syncedAt = Number(cached?.syncedAt || 0);
  return Number.isSafeInteger(syncedAt) && syncedAt > 0 && syncedAt <= Date.now()
    ? syncedAt : 0;
};

// A confirmed cross-account mutation cannot reach the owner until the
// separately guarded app526 transport is live. Preserve a bounded explicit
// fallback rather than silently hiding changed followers indefinitely.
export const shouldRefreshOwnerFollowersOnOpen528 = (
  lastServerAt: number,
  now: number,
  intervalMs = 120_000,
): boolean => (
  !Number.isSafeInteger(lastServerAt) || lastServerAt <= 0 ||
  !Number.isSafeInteger(now) || lastServerAt > now ||
  now - lastServerAt >= intervalMs
);

export const readExploreProfileConnectionExactCount379 = (
  profileUid: string,
  direction: ExploreProfileConnectionDirection,
): number | null => {
  const cached = readProfileConnectionCache377(profileUid, direction);
  if (!cached || cached.nextCursor || cached.countComplete !== true) return null;
  return cached.items.length;
};

const writeProfileConnectionCache377 = (
  profileUid: string,
  direction: ExploreProfileConnectionDirection,
  page: ExploreProfileConnectionPage,
) => {
  const uid = String(profileUid || '').trim();
  if (!uid) return;
  const cacheKey = profileConnectionCacheKey377(uid, direction);
  advanceProfileConnectionGeneration548(cacheKey);
  writeSoridrawPersistentCache<ExploreProfileConnectionPage>({
    cacheKey,
    sourceType: EXPLORE_PROFILE_CONNECTION_CACHE_SOURCE_TYPE_377,
    schemaVersion: EXPLORE_PROFILE_CONNECTION_CACHE_SCHEMA_VERSION_377,
    dataVersion: Date.now(),
    uid: null,
    syncCursor: page.nextCursor,
    serverRevision: null,
    deletedIds: [],
    expiresAt: null,
    dirty: false,
    pendingMutationId: null,
    data: {
      items: page.items.map((item) => ({ ...item })),
      nextCursor: page.nextCursor,
      countComplete: page.countComplete === true,
      hasUnresolvedProfiles: page.hasUnresolvedProfiles === true,
    },
  });
};

export const invalidateExploreProfileConnections377 = (
  profileUid: string,
  direction: ExploreProfileConnectionDirection,
) => {
  const uid = String(profileUid || '').trim();
  if (!uid) return;
  const cacheKey = profileConnectionCacheKey377(uid, direction);
  advanceProfileConnectionGeneration548(cacheKey);
  removeSoridrawPersistentCache(cacheKey, null);
};

type ExploreProfileConnectionSeed378 = Pick<
  ExplorePublicProfile,
  'uid' | 'nickname' | 'avatarUrl' | 'handle'
>;

const profileConnectionSeedCacheKey378 = (targetUid: string) =>
  `explore-follow-connection-card:378:${String(targetUid || '').trim()}`;

const readProfileConnectionSeed378 = (targetUid: string): ExploreProfileConnectionSeed378 | null => {
  const target = String(targetUid || '').trim();
  if (!target) return null;
  const envelope = readSoridrawPersistentCache<ExploreProfileConnectionSeed378>({
    cacheKey: profileConnectionSeedCacheKey378(target),
    sourceType: EXPLORE_FOLLOW_CONNECTION_CARD_CACHE_SOURCE_TYPE_378,
    schemaVersion: EXPLORE_FOLLOW_CONNECTION_CARD_CACHE_SCHEMA_VERSION_378,
    uid: null,
  });
  const row = envelope?.data;
  if (!row || String(row.uid || '').trim() !== target) return null;
  return {
    uid: target,
    nickname: String(row.nickname || 'SORiDRAW').trim() || 'SORiDRAW',
    avatarUrl: String(row.avatarUrl || '').trim(),
    handle: String(row.handle || '').trim().replace(/^@+/, ''),
  };
};

const writeProfileConnectionSeed378 = (seed: ExploreProfileConnectionSeed378) => {
  const target = String(seed?.uid || '').trim();
  if (!target) return;
  writeSoridrawPersistentCache<ExploreProfileConnectionSeed378>({
    cacheKey: profileConnectionSeedCacheKey378(target),
    sourceType: EXPLORE_FOLLOW_CONNECTION_CARD_CACHE_SOURCE_TYPE_378,
    schemaVersion: EXPLORE_FOLLOW_CONNECTION_CARD_CACHE_SCHEMA_VERSION_378,
    dataVersion: 0,
    uid: null,
    syncCursor: null,
    serverRevision: null,
    deletedIds: [],
    expiresAt: null,
    dirty: false,
    pendingMutationId: null,
    data: {
      uid: target,
      nickname: String(seed.nickname || 'SORiDRAW').trim() || 'SORiDRAW',
      avatarUrl: String(seed.avatarUrl || '').trim(),
      handle: String(seed.handle || '').trim().replace(/^@+/, ''),
    },
  });
};

const patchExploreFollowingConnectionCache378 = (
  viewerUid: string,
  targetUid: string,
  following: boolean,
  targetProfile?: ExploreProfileConnectionSeed378 | null,
): boolean => {
  const viewer = String(viewerUid || '').trim();
  const target = String(targetUid || '').trim();
  if (!viewer || !target) return false;

  const envelope = readSoridrawPersistentCache<ExploreProfileConnectionPage>({
    cacheKey: profileConnectionCacheKey377(viewer, 'following'),
    sourceType: EXPLORE_PROFILE_CONNECTION_CACHE_SOURCE_TYPE_377,
    schemaVersion: EXPLORE_PROFILE_CONNECTION_CACHE_SCHEMA_VERSION_377,
    uid: null,
  });
  const page = envelope?.data;
  if (!page || !Array.isArray(page.items)) return false;

  const previous = page.items.find((item) => item.uid === target) || null;
  if (previous) {
    writeProfileConnectionSeed378({
      uid: previous.uid,
      nickname: previous.nickname,
      avatarUrl: previous.avatarUrl,
      handle: previous.handle,
    });
  }
  let items = page.items.filter((item) => item.uid !== target);

  if (following) {
    const seed = targetProfile || previous || readProfileConnectionSeed378(target);
    const seedUid = String(seed?.uid || '').trim();
    if (seedUid !== target) return false;
    writeProfileConnectionSeed378(seed);
    const card: ExploreProfileConnection = {
      uid: target,
      nickname: String(seed.nickname || previous?.nickname || 'SORiDRAW').trim() || 'SORiDRAW',
      avatarUrl: String(seed.avatarUrl || previous?.avatarUrl || '').trim(),
      backgroundUrl: previous?.backgroundUrl || '',
      bio: previous?.bio || '',
      handle: String(seed.handle || previous?.handle || '').trim().replace(/^@+/, ''),
      genres: previous?.genres || [],
      socialLinks: previous?.socialLinks || { spotify: '', instagram: '', tiktok: '', youtube: '' },
      followerCount: previous?.followerCount || 0,
      followingCount: previous?.followingCount || 0,
      trackCount: previous?.trackCount || 0,
      followedAt: Date.now(),
    };
    items = [card, ...items];
    if (page.nextCursor && items.length > 30) items = items.slice(0, 30);
  }

  writeProfileConnectionCache377(viewer, 'following', {
    items,
    nextCursor: page.nextCursor,
    // Local optimistic patches never certify canonical completeness.
    countComplete: false,
    hasUnresolvedProfiles: false,
  });
  return true;
};

export const patchExploreFollowLocalState377 = (
  viewerUid: string,
  targetUid: string,
  following: boolean,
  targetProfile?: ExploreProfileConnectionSeed378 | null,
  options: { deferTargetFollowers?: boolean } = {},
) => {
  const viewer = String(viewerUid || '').trim();
  const target = String(targetUid || '').trim();
  if (!viewer || !target) return;
  followLocalGeneration681.set(viewer,followGeneration681(viewer)+1);
  // A genuinely different later choice supersedes a remembered remote change.
  const overlay = recentFollowSignalOverlay.get(viewer);
  if (overlay?.get(target) && overlay.get(target)!.following !== following) overlay.delete(target);
  rememberExploreFollowState(viewer, target, following);
  patchExplorePersonalSocialFollow(viewer, target, following);

  // app378: a real relation change patches the already-cached Following page
  // by one card instead of throwing the whole page away. App upgrades/reloads
  // therefore remain Worker 0 / D1 R0 after the first list hydration.
  if (!patchExploreFollowingConnectionCache378(viewer, target, following, targetProfile)) {
    invalidateExploreProfileConnections377(viewer, 'following');
  }
  // app380 local-first follow batching may keep the public/target side canonical
  // until the final server settlement. In that pending window do not invalidate
  // the target Followers page and accidentally turn an optimistic click into a
  // cold server list read. The final canonical setExploreFollow call still runs
  // this invalidation normally.
  if (options.deferTargetFollowers !== true) {
    invalidateExploreProfileConnections377(target, 'followers');
  }
};

// FOLLOW_MISSED_SIGNAL_RESYNC_20261212: this device never observed a newer
// same-account follow change (Explore was closed / the RTDB marker is older than
// its 10-minute live window). The persisted follow membership, personal social
// snapshot and the two affected connection pages have no expiry, so they would
// stay wrong forever. Drop ONLY those follow caches; the next real use reloads
// them through the existing cold-miss path (no new request is made here, no
// polling, no D1/R2 write). A local pending click always outranks this repair.
//
// FOLLOW_LATE_SIGNAL_OVERLAY_20261212: a signal that arrives LATE but is still
// inside the 10-minute window is applied by the live listener as before, yet the
// changes this device missed before it can only be recovered by a reload from the
// server snapshot, which may predate that newest change (R2 materialization lag).
// Remember just that one relation, in memory, and re-apply it on top of the
// reloaded list so the reload can never roll the newest known change back.
const RECENT_SIGNAL_OVERLAY_MS_20261212 = 10 * 60_000;
type RecentFollowSignal = { following: boolean; at: number; version: number };
const recentFollowSignalOverlay = new Map<string, Map<string, RecentFollowSignal>>();

const applyRecentFollowSignalOverlay = (viewerUid: string, states: Record<string, boolean>) => {
  const rows = recentFollowSignalOverlay.get(viewerUid);
  if (!rows) return false;
  const now = Date.now();
  let contradicts = false;
  for (const [target, row] of rows) {
    if (now - row.at > RECENT_SIGNAL_OVERLAY_MS_20261212 ||
        shouldIgnoreExploreFollowSignal685(viewerUid, target, row.at, now, row)) rows.delete(target);
    else {
      if (Boolean(states[target]) !== row.following) contradicts = true;
      states[target] = row.following;
    }
  }
  if (rows.size === 0) recentFollowSignalOverlay.delete(viewerUid);
  return contradicts;
};

export const resyncExploreFollowCachesAfterMissedSignal = (
  viewerUid: string,
  targetUid: string,
  recentSignal?: RecentFollowSignal | null,
): boolean => {
  const viewer = String(viewerUid || '').trim();
  const target = String(targetUid || '').trim();
  if (!viewer || !target) return false;
  if (readPendingExploreFollowIntents380(viewer).length > 0) return false;
  // Only a signal the live listener would also accept may seed the overlay: a
  // newer local click/ACK for this pair always outranks an older remote change.
  recentFollowSignalOverlay.get(viewer)?.delete(target);
  if (recentSignal && typeof recentSignal.following === 'boolean' &&
      Number.isSafeInteger(recentSignal.at) && Number.isSafeInteger(recentSignal.version) &&
      !shouldIgnoreExploreFollowSignal685(viewer, target, recentSignal.at, Date.now(), {
        version: recentSignal.version, following: recentSignal.following,
      })) {
    const rows = recentFollowSignalOverlay.get(viewer) || new Map<string, RecentFollowSignal>();
    rows.set(target, { following: recentSignal.following, at: recentSignal.at, version: recentSignal.version });
    recentFollowSignalOverlay.set(viewer, rows);
  }
  // Fence any membership/GET load already in flight from re-writing old data.
  followLocalGeneration681.set(viewer, followGeneration681(viewer) + 1);
  clearExplorePersonalSocialSnapshot(viewer);
  const previous = readExploreFollowCache(viewer);
  removeSoridrawPersistentCache(EXPLORE_FOLLOW_CACHE_KEY, viewer);
  // Retain known pairs without claiming the invalidated list is complete.
  if (Object.keys(previous.states).length)
    writeExploreFollowCache(viewer, { complete: false, states: previous.states });
  invalidateExploreProfileConnections377(viewer, 'following');
  invalidateExploreProfileConnections377(target, 'followers');
  return true;
};

type ExploreFollowCacheData = {
  complete: boolean;
  authority466?: true;
  states: Record<string, boolean>;
};

const isCompleteFollowOverlay466 = (row: any, dedicated: boolean): boolean =>
  (!dedicated || row?.source === 'overlay348-d1-recovery') &&
  row?.followProtocol === 354 && Number.isSafeInteger(row?.followRevision) &&
  row.followRevision >= 0 && row.followingComplete === true &&
  row.truncated === false && row.nextCursor === null &&
  Array.isArray(row.followingUids) && row.followingUids.length < 5000 &&
  row.followingUids.every((uid: unknown) => typeof uid === 'string' && uid.trim() === uid && uid.length > 0) &&
  new Set(row.followingUids).size === row.followingUids.length;

const exploreFollowBundleInflight = new Map<string, Promise<ExploreFollowCacheData>>();

const normalizeExploreFollowCache = (value: unknown): ExploreFollowCacheData => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { complete: false, states: {} };
  const row = value as any;
  const rawStates = row?.states && typeof row.states === 'object' && !Array.isArray(row.states) ? row.states : {};
  const states = Object.entries(rawStates as Record<string, unknown>).reduce<Record<string, boolean>>((acc, [uid, state]) => {
    const normalizedUid = String(uid || '').trim();
    if (normalizedUid) acc[normalizedUid] = Boolean(state);
    return acc;
  }, {});
  // Legacy schema2 marked a capped 5,000-member list complete. Preserve its
  // known states, but absence cannot certify a negative membership.
  const capped = Object.values(states).filter((following) => following).length >= 5000;
  const complete = row?.complete === true && row?.authority466 === true && !capped;
  return { complete, ...(complete ? { authority466: true as const } : {}), states };
};

const readExploreFollowCache = (viewerUid: string): ExploreFollowCacheData => {
  const envelope = readSoridrawPersistentCache<ExploreFollowCacheData>({
    cacheKey: EXPLORE_FOLLOW_CACHE_KEY,
    sourceType: EXPLORE_FOLLOW_CACHE_SOURCE_TYPE,
    schemaVersion: EXPLORE_FOLLOW_CACHE_SCHEMA_VERSION,
    uid: viewerUid,
  });
  return normalizeExploreFollowCache(envelope?.data);
};

export const readExploreFollowingExactCount379 = (viewerUid: string): number | null => {
  const data = readExploreFollowCache(viewerUid);
  if (!data.complete || readFollowRepairProofs466(viewerUid) !== null) return null;
  return Object.values(data.states).reduce(
    (count, following) => count + (following ? 1 : 0),
    0,
  );
};

const writeExploreFollowCache = (viewerUid: string, data: ExploreFollowCacheData) => {
  const normalized = normalizeExploreFollowCache(data);
  writeSoridrawPersistentCache<ExploreFollowCacheData>({
    cacheKey: EXPLORE_FOLLOW_CACHE_KEY,
    sourceType: EXPLORE_FOLLOW_CACHE_SOURCE_TYPE,
    schemaVersion: EXPLORE_FOLLOW_CACHE_SCHEMA_VERSION,
    dataVersion: 0,
    uid: viewerUid,
    syncCursor: null,
    serverRevision: null,
    deletedIds: [],
    expiresAt: null,
    dirty: false,
    pendingMutationId: null,
    data: normalized,
  });
};

const readCachedExploreFollowState = (viewerUid: string, targetUid: string, data = readExploreFollowCache(viewerUid)): boolean | null => {
  if (Object.prototype.hasOwnProperty.call(data.states, targetUid)) return Boolean(data.states[targetUid]);
  return data.complete && readFollowRepairProofs466(viewerUid) === null ? false : null;
};

export const readExploreFollowMembership379 = (
  viewerUid: string,
  targetUid: string,
): boolean | null => readCachedExploreFollowState(
  String(viewerUid || '').trim(),
  String(targetUid || '').trim(),
);

const rememberExploreFollowState = (viewerUid: string, targetUid: string, isFollowing: boolean) => {
  const data = readExploreFollowCache(viewerUid);
  data.states[targetUid] = Boolean(isFollowing);
  writeExploreFollowCache(viewerUid, data);
};

const loadExploreFollowingBundle = async (user: User): Promise<ExploreFollowCacheData> => {
  const cached = readExploreFollowCache(user.uid);
  if (cached.complete) {
    const debtProofs = readFollowRepairProofs466(user.uid);
    if (debtProofs === null) return cached;
    // Existing full cache becomes partial while recovery is unresolved.
    // Keep known pairs and avoid a redundant read just to show the filter.
    const states = { ...cached.states };
    const proofs = mergeFollowRepairProofs466(debtProofs ?? [], readExploreFollowLocalChoices685(user.uid));
    // An older retained debt must not replace a newer accepted pair receipt.
    // On unknown/conflicting proof keep the existing cache partial.
    for (const proof of proofs ?? []) states[proof.targetUid] = proof.following;
    return { complete: false, states };
  }

  const existing = exploreFollowBundleInflight.get(user.uid);
  if (existing) return existing;

  const startedGeneration681=followGeneration681(user.uid);
  const task = (async () => {
    let rawUids: unknown[] = [];
    let complete = false;
    try {
      const snapshot = await getExplorePersonalSocialSnapshot(user);
      rawUids = snapshot.followingUids;
      complete = isCompleteFollowOverlay466(snapshot, false);
    } catch (snapshotError) {
      console.warn('[Explore follow] Social Snapshot unavailable; using following bundle recovery.', snapshotError);
      const payload = await requestAuthed(user, EXPLORE_FOLLOW_BUNDLE_DIAGNOSTIC_PATH);
      rawUids = Array.isArray(payload?.data?.followingUids) ? payload.data.followingUids : [];
      complete = payload?.ok === true && isCompleteFollowOverlay466(payload.data, true);
    }
    const states: Record<string, boolean> = rawUids.reduce<Record<string, boolean>>((acc, value: unknown) => {
      const uid = String(value || '').trim();
      if (uid) acc[uid] = true;
      return acc;
    }, {} as Record<string, boolean>);
    // Unknown absence cannot delete a known positive. A retained confirmed
    // pair outranks a contradictory list (different revision domains).
    const debtProofs = readFollowRepairProofs466(user.uid);
    // An unresolved interval must be certified by its bounded recovery,
    // not by a possibly cached combined snapshot.
    if (debtProofs !== null) complete = false;
    if (!complete) for (const [target, following] of Object.entries(cached.states))
      states[target] = following;
    const proofs = mergeFollowRepairProofs466(debtProofs ?? [], readExploreFollowLocalChoices685(user.uid));
    if (!proofs) complete = false;
    for (const choice of proofs ?? []) {
      if (Boolean(states[choice.targetUid]) !== choice.following) complete = false;
      states[choice.targetUid] = choice.following;
    }
    if (applyRecentFollowSignalOverlay(user.uid, states)) complete = false;
    // A real follow mutation may settle while this slower R2 snapshot loads.
    // Preserve the mutation's later local state instead of restoring old lists.
    if(followGeneration681(user.uid)!==startedGeneration681)
      return readExploreFollowCache(user.uid);
    const next: ExploreFollowCacheData = { complete, ...(complete ? { authority466: true } : {}), states };
    writeExploreFollowCache(user.uid, next);
    return next;
  })().finally(() => {
    if (exploreFollowBundleInflight.get(user.uid) === task) exploreFollowBundleInflight.delete(user.uid);
  });

  exploreFollowBundleInflight.set(user.uid, task);
  return task;
};

// SORIDRAW_EXPLORE_LATEST_FOLLOWING_FILTER_312_20261003
// Reuse the existing local/R2 social snapshot. The Latest Following filter must
// never create a second D1-backed feed or re-read one profile per followed user.
export const getExploreFollowingUids312 = async (user: User): Promise<string[]> => {
  const bundle = await loadExploreFollowingBundle(user);
  return Object.entries(bundle.states)
    .filter(([, following]) => following === true)
    .map(([uid]) => uid)
    .filter(Boolean);
};

// Deferred recovery uses the EXISTING bounded following-bundle recovery GET
// directly: do not evict the shared like/social snapshot or clear good data
// before the read succeeds. No synthetic count or canonical mutation.
export const repairDeferredExploreFollowing377 = async (
  user: User, debt: { detectedAt: number; targets: string[]; proofs?: FollowRepairProof466[]; proofOverflow?: boolean },
): Promise<{ uids: string[]; generation: number } | null> => {
  const uid = user.uid;
  if (auth.currentUser?.uid !== uid || !isExploreFollowQueueDrained380(uid)) return null;
  // Do not overlap a normal already-running follow bundle load.
  if (exploreFollowBundleInflight.has(uid)) return null;
  const generation = followGeneration681(uid);
  const storedProofs = readFollowRepairProofs466(uid);
  if (debt.proofOverflow || storedProofs === undefined || storedProofs === null) return null;
  const capturedProofs = mergeFollowRepairProofs466(debt.proofs ?? [], storedProofs);
  if (!capturedProofs) return null;
  const payload = await requestAuthed(user, EXPLORE_FOLLOW_BUNDLE_DIAGNOSTIC_PATH);
  if (auth.currentUser?.uid !== uid || !isExploreFollowQueueDrained380(uid) ||
      followGeneration681(uid) !== generation || exploreFollowBundleInflight.has(uid)) return null;
  const rows = payload?.data?.followingUids;
  // Only a complete initial overlay read has list authority. Pair ACK and
  // actor list revisions are different domains, so age cannot order them.
  if (payload?.ok !== true || !isCompleteFollowOverlay466(payload.data, true)) return null;
  const states: Record<string, boolean> = {};
  for (const target of rows) states[target.trim()] = true;
  const overlays = recentFollowSignalOverlay.get(uid);
  if (overlays) {
    for (const [target, row] of overlays) {
      if (Date.now() - row.at > RECENT_SIGNAL_OVERLAY_MS_20261212 ||
          shouldIgnoreExploreFollowSignal685(uid, target, row.at, Date.now(), row)) continue;
      if (Boolean(states[target]) !== row.following) return null;
    }
  }
  const latestProofs = readFollowRepairProofs466(uid);
  if (!latestProofs || JSON.stringify(latestProofs) !== JSON.stringify(storedProofs)) return null;
  const proofs = mergeFollowRepairProofs466(capturedProofs, readExploreFollowLocalChoices685(uid));
  if (!proofs) return null;
  for (const choice of proofs) {
    if (Boolean(states[choice.targetUid]) !== choice.following) return null;
  }
  // No await between final fence, write and readback. The shared cache helper
  // can swallow a failed write, so a completed repair requires exact readback.
  writeExploreFollowCache(uid, { complete: true, authority466: true, states });
  const actual = readExploreFollowCache(uid);
  const keys = Object.keys(states);
  if (!actual.complete || Object.keys(actual.states).length !== keys.length ||
      keys.some(target => actual.states[target] !== states[target])) return null;
  const nextGeneration = generation + 1;
  followLocalGeneration681.set(uid, nextGeneration);
  invalidateExploreProfileConnections377(uid, 'following');
  for (const target of debt.targets) invalidateExploreProfileConnections377(target, 'followers');
  return { uids: keys.filter(target => states[target]), generation: nextGeneration };
};

export const isDeferredExploreFollowingCurrent377 = (uid: string, generation: number): boolean =>
  auth.currentUser?.uid === uid && isExploreFollowQueueDrained380(uid) &&
  followGeneration681(uid) === generation;

const toCount = (value: unknown) => {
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
  followerCount: toCount(row?.followerCount ?? row?.follower_count),
  followingCount: toCount(row?.followingCount ?? row?.following_count),
  trackCount: toCount(row?.trackCount ?? row?.track_count),
});

export const getExplorePublicProfile = async (profileRef: string): Promise<ExplorePublicProfile> => {
  const normalizedRef = String(profileRef || '').trim();
  if (!normalizedRef) throw new Error('공개 프로필 ID를 확인하지 못했습니다.');
  const payload = await requestPublic(`/v1/profiles/${encodeURIComponent(normalizedRef)}`);
  return normalizeProfile(payload?.data?.profile || payload?.data || {}, normalizedRef);
};

// SORIDRAW_EXPLORE_PROFILE_CONNECTIONS_376_20261007
// Followers/following are loaded only after an explicit stats click. One bounded
// connection query already returns the card fields, so never re-read one profile
// per row and never add a profile-entry server request.
export const getExploreProfileConnections = async (
  profileRef: string,
  direction: ExploreProfileConnectionDirection,
  cursor: string | null = null,
  forceServer = false,
): Promise<ExploreProfileConnectionPage> => {
  const normalizedRef = String(profileRef || '').trim();
  if (!normalizedRef) throw new Error('공개 프로필 ID를 확인하지 못했습니다.');
  const normalizedDirection: ExploreProfileConnectionDirection = direction === 'following' ? 'following' : 'followers';
  const normalizedCursor = String(cursor || '').trim();

  if (!normalizedCursor && !forceServer) {
    const cached = readProfileConnectionCache377(normalizedRef, normalizedDirection);
    if (cached) {
      recordCloudflareLocalCacheHit(
        EXPLORE_PROFILE_CONNECTION_DIAGNOSTIC_PATH_377,
        `LOCAL HIT · ${normalizedDirection === 'followers' ? '팔로워' : '팔로잉'} 목록 · Worker 0 · D1 R0`,
      );
      return cached;
    }
  }

  const cacheKey548 = !normalizedCursor ? profileConnectionCacheKey377(normalizedRef, normalizedDirection) : '';
  const requestGeneration548 = cacheKey548 ? advanceProfileConnectionGeneration548(cacheKey548) : 0;
  const params = new URLSearchParams({ limit: '30' });
  if (normalizedCursor) params.set('cursor', normalizedCursor);
  const payload = await requestPublic(
    `/v1/profiles/${encodeURIComponent(normalizedRef)}/${normalizedDirection}?${params.toString()}`,
    forceServer ? 'no-store' : 'default',
  );
  const rows = Array.isArray(payload?.data?.items) ? payload.data.items : [];
  const items: ExploreProfileConnection[] = rows.map((row: any) => ({
    ...normalizeProfile(row, String(row?.uid || '').trim()),
    followedAt: Math.max(0, Number(row?.followedAt ?? row?.followed_at ?? 0) || 0),
  })).filter((row: ExploreProfileConnection) => Boolean(row.uid));
  const nextCursor = String(payload?.data?.nextCursor || '').trim() || null;
  const page: ExploreProfileConnectionPage = {
    items,
    nextCursor,
    countComplete: payload?.data?.countComplete === true &&
      !nextCursor && items.length === rows.length,
    hasUnresolvedProfiles: payload?.data?.hasUnresolvedProfiles === true ||
      items.length !== rows.length,
  };
  if (!normalizedCursor && isCurrentProfileConnectionGeneration548(cacheKey548, requestGeneration548)) {
    writeProfileConnectionCache377(normalizedRef, normalizedDirection, page);
  }
  return page;
};

export const getExplorePublicProfileTracks = async (profileRef: string): Promise<Array<Record<string, unknown>>> => {
  const normalizedRef = String(profileRef || '').trim();
  if (!normalizedRef) return [];
  const payload = await requestPublic(`/v1/profiles/${encodeURIComponent(normalizedRef)}/tracks?limit=50`);
  return Array.isArray(payload?.data?.items) ? payload.data.items : [];
};

export const getExploreFollowState = async (user: User, uid: string, forceServer = false): Promise<ExploreFollowState> => {
  const normalizedUid = String(uid || '').trim();
  if (!normalizedUid) throw new Error('공개 프로필 ID를 확인하지 못했습니다.');

  // The visible follow button needs the canonical state on a new profile visit.
  // Other existing callers keep their local-first read behavior.
  if (!forceServer) {
    const cachedBundle = readExploreFollowCache(user.uid);
    const cached = readCachedExploreFollowState(user.uid, normalizedUid, cachedBundle);
    if (cached !== null) {
      recordCloudflareLocalCacheHit(EXPLORE_FOLLOW_STATE_DIAGNOSTIC_PATH, 'LOCAL HIT · 전체 팔로우 묶음');
      return { isFollowing: cached, followerCount: 0, followingCount: 0 };
    }

    // An existing partial list needs only this missing target, not another list
    // hydration that could reintroduce an older snapshot's complete flag.
    const partialCache = !cachedBundle.complete && Object.keys(cachedBundle.states).length > 0;
    if (!partialCache) {
      try {
        const bundle = await loadExploreFollowingBundle(user);
        if (Object.prototype.hasOwnProperty.call(bundle.states, normalizedUid) || bundle.complete) {
          const isFollowing = Boolean(bundle.states[normalizedUid]);
          recordCloudflareLocalCacheHit(EXPLORE_FOLLOW_STATE_DIAGNOSTIC_PATH, 'LOCAL RESOLVE · 팔로우 묶음 1회 로드');
          return { isFollowing, followerCount: 0, followingCount: 0 };
        }
      } catch (bundleError) {
        console.warn('[Explore follow] following bundle unavailable; using per-target recovery.', bundleError);
      }
    }

  }

  const startedGeneration681=followGeneration681(user.uid);
  const payload = await requestAuthed(user, `/v1/profiles/${encodeURIComponent(normalizedUid)}/follow-state`, forceServer ? { cache: 'no-store' } : {});
  const row = payload?.data || {};
  const rawFollowers = row?.followerCount ?? row?.follower_count;
  const rawFollowing = row?.followingCount ?? row?.following_count;
  const result: ExploreFollowState = {
    isFollowing: Boolean(row?.isFollowing ?? row?.following ?? row?.followed),
    followerCount: toCount(rawFollowers),
    followingCount: toCount(rawFollowing),
    countVerified661: forceServer && row?.followProtocol === 354 &&
      Number.isSafeInteger(Number(rawFollowers)) && Number(rawFollowers) >= 0 &&
      Number.isSafeInteger(Number(rawFollowing)) && Number(rawFollowing) >= 0 &&
      rawFollowers !== null && rawFollowers !== undefined &&
      rawFollowing !== null && rawFollowing !== undefined,
  };
  const pending681=readPendingExploreFollowIntents380(user.uid)
    .some(row=>row.targetUid===normalizedUid);
  if(pending681)return result;
  if(followGeneration681(user.uid)!==startedGeneration681){
    // Do not return an older membership/count as verified if a local commit
    // superseded the GET while it was in flight.
    const newest=readExploreFollowMembership379(user.uid,normalizedUid);
    return newest===null?{...result,countVerified661:false}
      :{...result,isFollowing:newest,countVerified661:false};
  }
  rememberExploreFollowState(user.uid, normalizedUid, result.isFollowing);
  // APP722: reuse this verified, fresh server response for the first write.
  // The two earlier guards reject pending clicks and stale in-flight GETs.
  if (forceServer) primeExploreFollowRevision722(
    user.uid, normalizedUid, row?.followProtocol, row?.followRevision,
  );
  return result;
};

// Exact one-profile self summary. No local membership cache write, no list scan
// and no recurring polling. A profile-entry read is necessary while the
// cross-account owner event pipeline remains disabled for normal accounts.
export const getExploreOwnProfileFollowCounts = async (
  user: User,
): Promise<Pick<ExplorePublicProfile, 'followerCount' | 'followingCount'>> => {
  const payload = await requestAuthed(
    user, `/v1/profiles/${encodeURIComponent(user.uid)}/follow-state`,
    { cache: 'no-store' },
  );
  const row = payload?.data || {};
  return {
    followerCount: toCount(row?.followerCount ?? row?.follower_count),
    followingCount: toCount(row?.followingCount ?? row?.following_count),
  };
};

export const setExploreFollow = async (
  user: User,
  uid: string,
  follow: boolean,
  targetProfile?: ExploreProfileConnectionSeed378 | null,
  options: { exitKeepalive?: boolean } = {},
): Promise<ExploreFollowState> => {
  const normalizedUid = String(uid || '').trim();
  if (!normalizedUid) throw new Error('공개 프로필 ID를 확인하지 못했습니다.');
  const payload = await requestOrderedExploreFollow354(
    user.uid, normalizedUid, follow,
    (path, init) => {
      // Already-dispatched normal mutations must also survive a subsequent
      // pagehide. Normal auth remains fresh; only an exit uses memory-only
      // preauthorization to avoid awaiting credentials during teardown.
      const isWrite = init?.method === 'PUT' || init?.method === 'DELETE';
      return requestAuthed(user, path,
        options.exitKeepalive === true || isWrite
          ? { ...init, keepalive: true } : init,
        options.exitKeepalive === true);
    },
  );
  const row = payload?.data || {};
  const targetFollower662 = row?.followerCount ?? row?.follower_count;
  const targetFollowing662 = row?.followingCount ?? row?.following_count;
  const actorFollowing662 = row?.actorFollowingCount ?? row?.actor_following_count;
  const validCount662 = (v:unknown):boolean =>
    v !== null && v !== undefined &&
    Number.isSafeInteger(Number(v)) && Number(v)>=0 && Number(v)<=1_000_000_000;
  const result: ExploreFollowState = {
    isFollowing: Boolean(row?.isFollowing ?? row?.following ?? row?.followed ?? follow),
    followerCount: toCount(targetFollower662),
    followingCount: toCount(targetFollowing662),
    actorFollowingCount: toCount(actorFollowing662),
    // Distinguish actual canonical zero from missing fields normalized to zero.
    // Legacy/frozen profile_stats counters are NOT canonical. APP662 Worker
    // marks only the already-settled overlay R2 owner+actor snapshot as exact.
    countVerified661: row?.followProtocol===354 && row?.canonicalCounts662===true &&
      validCount662(targetFollower662) && validCount662(targetFollowing662),
    actorCountVerified662: row?.followProtocol===354 && row?.canonicalCounts662===true &&
      validCount662(actorFollowing662),
  };
  patchExploreFollowLocalState377(user.uid, normalizedUid, result.isFollowing, targetProfile);
  // A canonical actor count wins over a locally patched but unverified list.
  // Invalidate only this owner's Following page when its cards cannot prove
  // that count; a later explicit popup open will fetch the canonical identities.
  if(result.actorCountVerified662===true &&
     shouldHoldOwnFollowingPage682(
       readProfileConnectionCache377(user.uid,'following'),
       result.actorFollowingCount??null,
     )){
    invalidateExploreProfileConnections377(user.uid,'following');
  }
  return result;
};

export const updateExplorePublicProfile = async (
  user: User,
  draft: ExploreProfileDraft,
  options: { youtubeChanged?: boolean } = {},
): Promise<ExplorePublicProfile> => {
  const includeYoutube252 = options.youtubeChanged !== false;
  const body252 = {
    nickname: draft.nickname.trim(),
    bio: draft.bio.trim(),
    handle: draft.handle.trim().replace(/^@+/, '').toLowerCase(),
    genres: draft.genres.map((value) => value.trim()).filter(Boolean).slice(0, 5),
    spotifyUrl: draft.spotifyUrl.trim(),
    instagramUrl: draft.instagramUrl.trim(),
    tiktokUrl: draft.tiktokUrl.trim(),
    profileMutationVersion: 252,
    ...(includeYoutube252 ? {
      youtubeUrl: draft.youtubeUrl.trim(),
      ...(options.youtubeChanged === true ? { youtubeChanged: true } : {}),
    } : {}),
  };
  const payload = await requestAuthed(user, '/v1/me/profile', {
    method: 'PATCH',
    body: JSON.stringify(body252),
  });
  const saved = normalizeProfile(payload?.data?.profile || payload?.data || {}, user.uid);
  return {
    ...saved,
    socialLinks: {
      spotify: draft.spotifyUrl.trim(),
      instagram: draft.instagramUrl.trim(),
      tiktok: draft.tiktokUrl.trim(),
      youtube: draft.youtubeUrl.trim(),
    },
  };
};

// 서버 부분수정 계약: { mode: 'nickname_only', nickname }. 다른 필드는 요청에 포함하지 않는다(서버가 기존 값 보존).
export const updateExplorePublicNickname = async (user: User, nickname: string): Promise<string> => {
  const requested = nickname.trim().replace(/\s+/g, ' ');
  const payload = await requestAuthed(user, '/v1/me/profile', {
    method: 'PATCH',
    body: JSON.stringify({ mode: 'nickname_only', nickname: requested }),
  });
  const saved = payload?.data?.profile?.nickname ?? payload?.data?.nickname;
  return String(saved || requested).trim();
};

export type ExploreProfileMediaKind = 'avatar' | 'background';

export type ExploreProfileMediaCrop = {
  zoom: number;
  offsetX: number;
  offsetY: number;
};

export type ExploreProfileCropRect = {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export const getExploreProfileCropRect = (
  sourceWidth: number,
  sourceHeight: number,
  kind: ExploreProfileMediaKind,
  crop: ExploreProfileMediaCrop = { zoom: 1, offsetX: 0, offsetY: 0 },
): ExploreProfileCropRect => {
  const safeWidth = Math.max(1, Number(sourceWidth) || 1);
  const safeHeight = Math.max(1, Number(sourceHeight) || 1);
  const targetRatio = kind === 'avatar' ? 1 : 1600 / 600;
  const sourceRatio = safeWidth / safeHeight;

  let baseWidth = safeWidth;
  let baseHeight = safeHeight;
  if (sourceRatio > targetRatio) {
    baseHeight = safeHeight;
    baseWidth = safeHeight * targetRatio;
  } else {
    baseWidth = safeWidth;
    baseHeight = safeWidth / targetRatio;
  }

  const zoom = clamp(Number(crop.zoom) || 1, 1, 3);
  const sw = Math.max(1, baseWidth / zoom);
  const sh = Math.max(1, baseHeight / zoom);
  const xRange = Math.max(0, (safeWidth - sw) / 2);
  const yRange = Math.max(0, (safeHeight - sh) / 2);
  const offsetX = clamp(Number(crop.offsetX) || 0, -1, 1);
  const offsetY = clamp(Number(crop.offsetY) || 0, -1, 1);

  return {
    sx: clamp((safeWidth - sw) / 2 + offsetX * xRange, 0, Math.max(0, safeWidth - sw)),
    sy: clamp((safeHeight - sh) / 2 + offsetY * yRange, 0, Math.max(0, safeHeight - sh)),
    sw,
    sh,
  };
};

// #1603 서버 PR #2146 계약: 사진 PUT 응답 data.profileMediaContract === 'private-safe-098'이면 신서버(사진 저장이 공개 전환하지 않음).
// 사전 감지용 엔드포인트가 없으므로 사진 PUT 응답으로만 판별해 이 세션 메모리에 기억한다(구서버 응답에는 필드가 없음 → 기존 제한 유지).
export const PROFILE_MEDIA_PRIVATE_SAFE_CONTRACT = 'private-safe-098';
let profileMediaPrivateSafeSeen1603 = false;
export const isProfileMediaPrivateSafeContractSeen = (): boolean => profileMediaPrivateSafeSeen1603;
const noteProfileMediaContract1603 = (data: any): { privateSafe: boolean; isPublic: boolean | null } => {
  const privateSafe = data?.profileMediaContract === PROFILE_MEDIA_PRIVATE_SAFE_CONTRACT;
  if (privateSafe) profileMediaPrivateSafeSeen1603 = true;
  return { privateSafe, isPublic: privateSafe && typeof data?.isPublic === 'boolean' ? data.isPublic : null };
};

export type ExploreProfileMediaUploadResult = { url: string; privateSafe: boolean; isPublic: boolean | null };

export const uploadExploreProfileMediaDetailed = async (
  user: User,
  kind: ExploreProfileMediaKind,
  blob: Blob,
): Promise<ExploreProfileMediaUploadResult> => {
  const payload = await requestAuthed(user, `/v1/me/profile-media/${kind}`, {
    method: 'PUT',
    headers: { 'Content-Type': blob.type || 'image/webp' },
    body: blob,
  });
  return { url: String(payload?.data?.url || '').trim(), ...noteProfileMediaContract1603(payload?.data) };
};

export const uploadExploreProfileMedia = async (
  user: User,
  kind: ExploreProfileMediaKind,
  blob: Blob,
): Promise<string> => (await uploadExploreProfileMediaDetailed(user, kind, blob)).url;

export const uploadExploreProfileMediaBatch = async (
  user: User,
  media: { avatar: Blob; background: Blob },
): Promise<{ avatarUrl: string; backgroundUrl: string }> => {
  const form = new FormData();
  form.set('avatar', media.avatar, 'avatar.webp');
  form.set('background', media.background, 'background.webp');
  const payload = await requestAuthed(user, '/v1/me/profile-media', {
    method: 'PUT',
    body: form,
  });
  noteProfileMediaContract1603(payload?.data);
  return {
    avatarUrl: String(payload?.data?.avatarUrl || '').trim(),
    backgroundUrl: String(payload?.data?.backgroundUrl || '').trim(),
  };
};

// SORIDRAW_UNIFIED_PROFILE_SAVE_CLIENT_252_20260930
export const saveExplorePublicProfileUnified = async (
  user: User,
  draft: ExploreProfileDraft,
  media: { avatar?: Blob | null; background?: Blob | null },
  options: { youtubeChanged?: boolean } = {},
): Promise<ExplorePublicProfile> => {
  if (!media.avatar && !media.background) {
    throw new Error('통합 프로필 저장에는 변경된 이미지가 필요합니다.');
  }
  const profilePayload252 = {
    nickname: draft.nickname.trim(),
    bio: draft.bio.trim(),
    handle: draft.handle.trim().replace(/^@+/, '').toLowerCase(),
    genres: draft.genres.map((value) => value.trim()).filter(Boolean).slice(0, 5),
    spotifyUrl: draft.spotifyUrl.trim(),
    instagramUrl: draft.instagramUrl.trim(),
    tiktokUrl: draft.tiktokUrl.trim(),
    profileMutationVersion: 252,
    ...(options.youtubeChanged === true
      ? { youtubeUrl: draft.youtubeUrl.trim(), youtubeChanged: true }
      : {}),
  };
  const form = new FormData();
  form.set('profile', JSON.stringify(profilePayload252));
  if (media.avatar) form.set('avatar', media.avatar, 'avatar.webp');
  if (media.background) form.set('background', media.background, 'background.webp');
  const payload = await requestAuthed(user, '/v1/me/profile-save', {
    method: 'PUT',
    body: form,
  });
  const saved = normalizeProfile(payload?.data?.profile || payload?.data || {}, user.uid);
  return {
    ...saved,
    socialLinks: {
      spotify: draft.spotifyUrl.trim(),
      instagram: draft.instagramUrl.trim(),
      tiktok: draft.tiktokUrl.trim(),
      youtube: draft.youtubeUrl.trim(),
    },
  };
};

const loadBitmap = async (file: Blob): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, sx: number, sy: number, sw: number, sh: number, dw: number, dh: number) => void; close: () => void }> => {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    return {
      width: bitmap.width,
      height: bitmap.height,
      draw: (ctx, sx, sy, sw, sh, dw, dh) => ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, dw, dh),
      close: () => bitmap.close(),
    };
  }
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const next = new Image();
      next.onload = () => resolve(next);
      next.onerror = () => reject(new Error('이미지를 읽지 못했습니다.'));
      next.src = url;
    });
    return {
      width: image.naturalWidth,
      height: image.naturalHeight,
      draw: (ctx, sx, sy, sw, sh, dw, dh) => ctx.drawImage(image, sx, sy, sw, sh, 0, 0, dw, dh),
      close: () => undefined,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
};

export const prepareExploreProfileMedia = async (
  file: Blob,
  kind: ExploreProfileMediaKind,
  crop: ExploreProfileMediaCrop = { zoom: 1, offsetX: 0, offsetY: 0 },
): Promise<Blob> => {
  if (!String(file.type || '').startsWith('image/')) throw new Error('이미지 파일만 선택할 수 있습니다.');
  const source = await loadBitmap(file);
  try {
    const targetWidth = kind === 'avatar' ? 512 : 1600;
    const targetHeight = kind === 'avatar' ? 512 : 600;
    const rect = getExploreProfileCropRect(source.width, source.height, kind, crop);
    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('이미지 처리 기능을 사용할 수 없습니다.');
    source.draw(ctx, rect.sx, rect.sy, rect.sw, rect.sh, targetWidth, targetHeight);
    const quality = kind === 'avatar' ? 0.82 : 0.78;
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => result ? resolve(result) : reject(new Error('이미지 압축에 실패했습니다.')), 'image/webp', quality);
    });
    const maxBytes = kind === 'avatar' ? 600 * 1024 : 1600 * 1024;
    if (blob.size > maxBytes) throw new Error(kind === 'avatar' ? '프로필 사진 용량을 더 줄여주세요.' : '배경 이미지 용량을 더 줄여주세요.');
    return blob;
  } finally {
    source.close();
  }
};
