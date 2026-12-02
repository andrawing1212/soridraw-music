import type { User } from 'firebase/auth';
import { EXPLORE_API_BASE } from '../config/exploreEnvironment';
import { getFirebaseAppCheckToken } from '../firebase';
import { recordCloudflareLocalCacheHit, recordCloudflareResponse } from '../lib/cloudflareDiagnostics';

const SORIDRAW_CURATED_COLLECTION_307 = 'soridraw';
const SORIDRAW_CURATED_CACHE_KEY_307 = 'soridraw_explore_curated_soridraw_v307';
const SORIDRAW_CURATED_RECHECK_MS_307 = 60_000;
const SORIDRAW_MANAGED_CURATED_CACHE_PREFIX_309 = 'soridraw_explore_managed_curated_soridraw_v309';
const SORIDRAW_MANAGED_CURATED_RECHECK_MS_309 = 60_000;
const SORIDRAW_CURATION_ACCESS_CACHE_PREFIX_334 = 'soridraw_explore_curation_access_v1';

export type ExploreCurationAccess307 = {
  canCurate: boolean;
  curatorRole: 'master' | 'admin' | null;
};
export type ExploreCuratorPermissionMap307 = Record<string, boolean>;

type ExploreCurationAccessCache334 = {
  schemaVersion: 1;
  checkedAt: number;
  roleSignature: string;
  access: ExploreCurationAccess307;
};

type CuratedCache307 = {
  schemaVersion: 1;
  revision: string;
  checkedAt: number;
  items: Array<Record<string, unknown>>;
  // Last R2-settled PUBLIC likes, not a viewer's optimistic count.
  settledPublicLikes524?: Record<string, { likeCount: number; updatedAt: number }>;
};

type ManagedCuratedCache309 = {
  schemaVersion: 1;
  revision: string;
  checkedAt: number;
  items: Array<Record<string, unknown>>;
};

let memoryCache307: CuratedCache307 | null = null;
const managedMemoryCache309 = new Map<string, ManagedCuratedCache309>();
const curationAccessMemory334 = new Map<string, ExploreCurationAccessCache334>();
const curationAccessInflight334 = new Map<string, Promise<ExploreCurationAccess307>>();

const curationAccessStorageKey334 = (uid: string) =>
  `${SORIDRAW_CURATION_ACCESS_CACHE_PREFIX_334}:${String(uid || '').trim()}`;

const readCurationAccessCache334 = (uid: string): ExploreCurationAccessCache334 | null => {
  const normalizedUid = String(uid || '').trim();
  if (!normalizedUid) return null;
  const memory = curationAccessMemory334.get(normalizedUid);
  if (memory) return memory;
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(curationAccessStorageKey334(normalizedUid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ExploreCurationAccessCache334>;
    const role = parsed?.access?.curatorRole;
    if (
      parsed?.schemaVersion !== 1
      || !Number.isFinite(Number(parsed?.checkedAt))
      || (role !== null && role !== 'admin' && role !== 'master')
      || typeof parsed?.access?.canCurate !== 'boolean'
    ) return null;
    const next: ExploreCurationAccessCache334 = {
      schemaVersion: 1,
      checkedAt: Math.max(0, Number(parsed.checkedAt || 0)),
      roleSignature: String(parsed.roleSignature || ''),
      access: {
        canCurate: Boolean(parsed.access.canCurate),
        curatorRole: role === 'master' ? 'master' : role === 'admin' ? 'admin' : null,
      },
    };
    curationAccessMemory334.set(normalizedUid, next);
    return next;
  } catch {
    return null;
  }
};

const writeCurationAccessCache334 = (
  uid: string,
  roleSignature: string,
  access: ExploreCurationAccess307,
) => {
  const normalizedUid = String(uid || '').trim();
  if (!normalizedUid) return;
  const next: ExploreCurationAccessCache334 = {
    schemaVersion: 1,
    checkedAt: Date.now(),
    roleSignature: String(roleSignature || ''),
    access: { ...access },
  };
  curationAccessMemory334.set(normalizedUid, next);
  if (typeof localStorage !== 'undefined') {
    try { localStorage.setItem(curationAccessStorageKey334(normalizedUid), JSON.stringify(next)); } catch {}
  }
};

const readJson = async (response: Response) => {
  try { return await response.json(); } catch { return null; }
};

const errorMessage = (payload: any, fallback: string) =>
  String(payload?.error?.message || payload?.message || payload?.error || fallback).trim() || fallback;

const buildAuthHeaders307 = async (user: User) => {
  const [idToken, appCheckToken] = await Promise.all([
    user.getIdToken(),
    getFirebaseAppCheckToken(),
  ]);
  if (!appCheckToken) throw new Error('Explore 보안 인증을 확인하지 못했습니다. 잠시 후 다시 시도해주세요.');
  return {
    Authorization: `Bearer ${idToken}`,
    'X-Firebase-AppCheck': appCheckToken,
  };
};

const requestAuthed307 = async (user: User, path: string, init: RequestInit = {}) => {
  const authHeaders = await buildAuthHeaders307(user);
  const response = await fetch(`${EXPLORE_API_BASE}${path}`, {
    ...init,
    headers: {
      ...authHeaders,
      Accept: 'application/json',
      ...(typeof init.body === 'string' ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });
  recordCloudflareResponse(response, path);
  const payload = await readJson(response);
  if (!response.ok) throw new Error(errorMessage(payload, 'Explore 관리 요청을 처리하지 못했습니다.'));
  return payload;
};

const readCuratedCache307 = (): CuratedCache307 | null => {
  if (memoryCache307) return memoryCache307;
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SORIDRAW_CURATED_CACHE_KEY_307);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CuratedCache307>;
    if (parsed?.schemaVersion !== 1 || !Array.isArray(parsed?.items)) return null;
    const settledPublicLikes524: NonNullable<CuratedCache307['settledPublicLikes524']> = {};
    for (const [id, raw] of Object.entries(parsed.settledPublicLikes524 || {})) {
      if (!id || id.length > 512 || !raw ||
          !Number.isSafeInteger(raw.likeCount) || raw.likeCount < 0 ||
          !Number.isSafeInteger(raw.updatedAt) || raw.updatedAt <= 0) continue;
      settledPublicLikes524[id] = { likeCount: raw.likeCount, updatedAt: raw.updatedAt };
      if (Object.keys(settledPublicLikes524).length >= 20) break;
    }
    memoryCache307 = {
      schemaVersion: 1,
      revision: String(parsed.revision || ''),
      checkedAt: Math.max(0, Number(parsed.checkedAt || 0)),
      items: parsed.items as Array<Record<string, unknown>>,
      settledPublicLikes524,
    };
    return memoryCache307;
  } catch {
    return null;
  }
};

// app406: synchronous, account-neutral curated snapshot for auth restoration.
 // No HTTP and no cache mutation. Never return a viewer-optimistic count here.
export const readCachedSoridrawCuratedTracks307 = (): Array<Record<string, unknown>> =>
  readCuratedCache307()?.items || [];


 // APP524_CURATED_MEMBERSHIP_NEVER_OVERRIDES_PUBLISHED_LIKES
 // Curation revision changes membership, not public likeCount.
 // Keep R2-confirmed counts in the existing neutral cache, no new key/reads.
 const overlayCuratedPublishedLikeCounts524 = (
   items: Array<Record<string, unknown>>,
   known: NonNullable<CuratedCache307['settledPublicLikes524']>,
 ): Array<Record<string, unknown>> => items.map((item) => {
   const count = known[String(item?.id || '').trim()]?.likeCount;
   return count === undefined || Number(item.likeCount) === count
     ? item : { ...item, likeCount: count };
 });

 const writeCuratedCache307 = (
   items: Array<Record<string, unknown>>,
   revision: string,
   checkedAt = Date.now(),
   published?: { trackId: string; likeCount: number; updatedAt: number },
 ) => {
   const prev = readCuratedCache307();
   const knownTitles = prev?.revision === String(revision || '')
     ? new Map(prev.items.map(item => [String(item.id || '').trim(), item]))
     : new Map<string, Record<string, unknown>>();
   items = items.map(item => {
     const known = knownTitles.get(String(item.id || '').trim());
     const knownAt = Number(known?.__curatedTitleConfirmedAt20261128 || 0);
     if (!known || !knownAt || knownAt <= Number(item.__curatedTitleConfirmedAt20261128 || 0) ||
         String(known.ownerUid ?? known.owner_uid ?? '') !== String(item.ownerUid ?? item.owner_uid ?? '')) return item;
     return { ...item, title: known.title, __curatedTitleConfirmedAt20261128: knownAt };
   });
   const known = { ...(prev?.settledPublicLikes524 || {}) };
   if (published) {
     const last = known[published.trackId];
     if (!last || published.updatedAt >= last.updatedAt)
       known[published.trackId] = { likeCount: published.likeCount, updatedAt: published.updatedAt };
   }
   const ids = new Set(items.map(row => String(row?.id || '').trim()).filter(Boolean));
   const retained = Object.fromEntries(Object.entries(known)
     .filter(([id]) => ids.has(id))
     .sort((a,b) => b[1].updatedAt - a[1].updatedAt)
     .slice(0,20)) as NonNullable<CuratedCache307['settledPublicLikes524']>;
   const next: CuratedCache307 = {
     schemaVersion: 1, revision: String(revision || ''), checkedAt,
     items: overlayCuratedPublishedLikeCounts524(items, retained),
     settledPublicLikes524: retained,
   };
   memoryCache307 = next;
   if (typeof localStorage !== 'undefined') {
     try { localStorage.setItem(SORIDRAW_CURATED_CACHE_KEY_307, JSON.stringify(next)); } catch {}
   }
   return next;
 };
 // Do not truncate the administrator's managed 50-song list to the public
 // 20-song snapshot; reuse only confirmed per-song counts.
 export const projectSoridrawCuratedPublishedLikeCounts524 = (
   items: Array<Record<string, unknown>>,
 ): Array<Record<string, unknown>> => overlayCuratedPublishedLikeCounts524(
   items, readCuratedCache307()?.settledPublicLikes524 || {},
 );

// A real settled R2 card outranks any independently cached curated/Feed row.
export const readSoridrawCuratedPublishedLikeCount524 = (trackId: string): number | null => {
  const id = String(trackId || '').trim();
  const value = readCuratedCache307()?.settledPublicLikes524?.[id]?.likeCount;
  return Number.isSafeInteger(value) && (value as number) >= 0 ? value as number : null;
};

// APP523_PUBLIC_CURATED_COUNT_PUBLISHED_ONLY
// A curation membership revision does not change when an actual public like
// count is published. Preserve the latest settled R2 card in the existing
// account-neutral curated snapshot, not an actor's optimistic count.

export const patchSoridrawCuratedPublishedLikeCount523 = (
  trackId: string, publishedCount: number, updatedAt = Date.now(),
): boolean => {
  const id = String(trackId || '').trim();
  if (!id || !Number.isSafeInteger(publishedCount) || publishedCount < 0 ||
      !Number.isSafeInteger(updatedAt) || updatedAt <= 0) return false;
  const cached = readCuratedCache307();
  if (!cached || !cached.items.some((item) => String(item.id || '').trim() === id)) return false;
  const prior = cached.settledPublicLikes524?.[id];
  if (prior && (prior.updatedAt > updatedAt || prior.likeCount === publishedCount)) return false;
  // Even an unchanged number must be recorded once when genuinely settled
  // so a stale admin R2 membership snapshot cannot later override it.
  writeCuratedCache307(cached.items, cached.revision, cached.checkedAt,
    { trackId: id, likeCount: publishedCount, updatedAt });
  return true;
};

export const invalidateSoridrawCuratedCache307 = () => {
  curatedReadEpoch20261202 += 1;
  memoryCache307 = null;
  if (typeof localStorage !== 'undefined') {
    try { localStorage.removeItem(SORIDRAW_CURATED_CACHE_KEY_307); } catch {}
  }
};

const managedCacheKey309 = (uid: string) =>
  `${SORIDRAW_MANAGED_CURATED_CACHE_PREFIX_309}:${String(uid || '').trim()}`;

const readManagedCuratedCache309 = (uid: string): ManagedCuratedCache309 | null => {
  const key = managedCacheKey309(uid);
  const memory = managedMemoryCache309.get(key);
  if (memory) return memory;
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ManagedCuratedCache309>;
    if (parsed?.schemaVersion !== 1 || !Array.isArray(parsed?.items)) return null;
    const next: ManagedCuratedCache309 = {
      schemaVersion: 1,
      revision: String(parsed.revision || ''),
      checkedAt: Math.max(0, Number(parsed.checkedAt || 0)),
      items: parsed.items as Array<Record<string, unknown>>,
    };
    managedMemoryCache309.set(key, next);
    return next;
  } catch {
    return null;
  }
};

const writeManagedCuratedCache309 = (
  uid: string,
  items: Array<Record<string, unknown>>,
  revision: string,
  checkedAt = Date.now(),
) => {
  const key = managedCacheKey309(uid);
  const next: ManagedCuratedCache309 = {
    schemaVersion: 1,
    revision: String(revision || ''),
    checkedAt,
    items,
  };
  managedMemoryCache309.set(key, next);
  if (typeof localStorage !== 'undefined') {
    try { localStorage.setItem(key, JSON.stringify(next)); } catch {}
  }
  return next;
};

const invalidateManagedCuratedCache309 = (uid: string) => {
  const key = managedCacheKey309(uid);
  managedMemoryCache309.delete(key);
  if (typeof localStorage !== 'undefined') {
    try { localStorage.removeItem(key); } catch {}
  }
};


/** Confirmed public metadata only: never change membership, likes or freshness. */
export const mergeCuratedPublicationTitle20261128 = <T extends Record<string, unknown>>(
  items: T[], ownerUid: string, trackId: string, snapshot: Record<string, unknown>,
  at: number,
): T[] => {
  const title = typeof snapshot.title === 'string' ? snapshot.title.trim() : '';
  if (!ownerUid || !trackId || String(snapshot.id || '').trim() !== trackId ||
      String(snapshot.ownerUid ?? snapshot.owner_uid ?? '').trim() !== ownerUid ||
      !title || !Number.isSafeInteger(at) || at <= 0) return items;
  let changed = false;
  const next = items.map(item => {
    if (String(item.id || '').trim() !== trackId ||
        String(item.ownerUid ?? item.owner_uid ?? '').trim() !== ownerUid ||
        Number(item.__curatedTitleConfirmedAt20261128 || 0) >= at) return item;
    changed = true;
    return { ...item, title, __curatedTitleConfirmedAt20261128: at };
  });
  return changed ? next : items;
};

export const patchSoridrawCuratedPublicationTitle20261128 = (
  ownerUid: string, trackId: string, snapshot: Record<string, unknown>, at: number,
  viewerUid = ownerUid,
) => {
  const title = typeof snapshot.title === 'string' ? snapshot.title.trim() : '';
  if (!ownerUid || !trackId || String(snapshot.id || '').trim() !== trackId ||
      String(snapshot.ownerUid ?? snapshot.owner_uid ?? '').trim() !== ownerUid ||
      !title || !Number.isSafeInteger(at) || at <= 0) return false;
  const cached = readCuratedCache307();
  const managed = viewerUid ? readManagedCuratedCache309(viewerUid) : null;
  const stale = [...(cached?.items || []), ...(managed?.items || [])].some(item =>
    String(item.id || '').trim() === trackId &&
    String(item.ownerUid ?? item.owner_uid ?? '').trim() === ownerUid &&
    Number(item.__curatedTitleConfirmedAt20261128 || 0) >= at && item.title !== title);
  if (stale) return false;
  if (cached) {
    const items = mergeCuratedPublicationTitle20261128(cached.items, ownerUid, trackId, snapshot, at);
    if (items !== cached.items) writeCuratedCache307(items, cached.revision, cached.checkedAt);
  }
  if (managed) {
    const items = mergeCuratedPublicationTitle20261128(managed.items, ownerUid, trackId, snapshot, at);
    if (items !== managed.items) writeManagedCuratedCache309(viewerUid, items, managed.revision, managed.checkedAt);
  }
  return true;
};

// SORIDRAW_CURATED_MANAGER_PUBLIC_CACHE_PARITY_311_20261003
// Manager and public SORIDRAW recommendation views are two views of the same
// curated R2 snapshot. Whenever the manager has a newer snapshot, seed the
// public cache too so closing the manager can never reveal an older feed.

const carryPublicCuratedTitles20261128 = (items: Array<Record<string, unknown>>, revision: string) => {
  const known = readCuratedCache307();
  if (!known || known.revision !== revision) return items;
  let next = items;
  for (const row of known.items) {
    const at = Number(row.__curatedTitleConfirmedAt20261128 || 0);
    if (at > 0) next = mergeCuratedPublicationTitle20261128(next,
      String(row.ownerUid ?? row.owner_uid ?? '').trim(), String(row.id || '').trim(), row, at);
  }
  return next;
};

const syncPublicCuratedCacheFromManaged311 = (
  items: Array<Record<string, unknown>>,
  revision: string,
  checkedAt = Date.now(),
) => {
  return writeCuratedCache307(items.slice(0, 20), revision, checkedAt);
};

const fetchCuratedRevision309 = async () => {
  const revisionPath = `/v1/curated-revision?collection=${SORIDRAW_CURATED_COLLECTION_307}`;
  const response = await fetch(`${EXPLORE_API_BASE}${revisionPath}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  recordCloudflareResponse(response, revisionPath);
  const payload = await readJson(response);
  if (!response.ok || payload?.ok !== true) return '';
  return String(payload?.data?.revision || '').trim();
};

// Preserve local paint; entry/resume reuse the existing 60-second revision
// budget. No timer and no authenticated manager read on the public path.
// APP511: persistent cache paints immediately; one revision check per new app runtime.
// Warm entries still honor the existing 60-second budget. No polling or RTDB listener.
let curatedStartupChecked511 = false;
let curatedReadEpoch20261202 = 0;
let curatedReadInFlight20261202: { epoch: number; task: Promise<Array<Record<string, unknown>>> } | null = null;
const captureCuratedAuthority20261202 = () => {
  const cached = readCuratedCache307();
  return { epoch: curatedReadEpoch20261202, revision: cached?.revision, checkedAt: cached?.checkedAt };
};
const sameCuratedAuthority20261202 = (prior: ReturnType<typeof captureCuratedAuthority20261202>) => {
  const current = captureCuratedAuthority20261202();
  return prior.epoch === current.epoch && prior.revision === current.revision && prior.checkedAt === current.checkedAt;
};
const retainedCuratedAuthority20261202 = () => {
  const current = readCuratedCache307();
  if (!current) throw new Error('Curated request superseded by a newer mutation.');
  return current.items;
};
const curatedFingerprint1526 = async (items: Array<Record<string, unknown>>) => {
  const rows = items.slice(0, 20).map(track => [String(track.id || ''), String(track.title ?? '')]);
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(rows)));
  return Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, '0')).join('');
};
const fetchCuratedBody307 = async (prior: ReturnType<typeof captureCuratedAuthority20261202>, expectedRevision = '', expectedFingerprint = '') => {
  const path = `/v1/curated?collection=${SORIDRAW_CURATED_COLLECTION_307}&limit=20`;
  const response = await fetch(`${EXPLORE_API_BASE}${path}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  recordCloudflareResponse(response, path);
  const payload = await readJson(response);
  if (!response.ok || payload?.ok !== true || !Array.isArray(payload?.data?.items)) {
    throw new Error(errorMessage(payload, 'SORIDRAW 추천곡을 불러오지 못했습니다.'));
  }
  const revision = String(response.headers.get('X-SORIDRAW-Curated-Revision') || payload?.data?.revision || '').trim();
  if (!revision) throw new Error('Curated body revision unavailable.');
  if (!sameCuratedAuthority20261202(prior)) return retainedCuratedAuthority20261202();
  const items = payload.data.items
    .map((item: any) => item?.track)
    .filter((item: unknown): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));
  if (expectedRevision && revision.replace(/^"|"$/g, '') !== expectedRevision &&
      (!expectedFingerprint || await curatedFingerprint1526(items) !== expectedFingerprint))
    throw new Error('CURATED_SIGNAL_BODY_PENDING_1526');
  if (!sameCuratedAuthority20261202(prior)) return retainedCuratedAuthority20261202();
  return writeCuratedCache307(items, revision).items;
};
export const getSoridrawCuratedTracks307 = async (force = false): Promise<Array<Record<string, unknown>>> => {
  const cached = readCuratedCache307();
  if (!force && curatedStartupChecked511 && cached && cached.revision && Date.now() >= cached.checkedAt &&
      Date.now() - cached.checkedAt < SORIDRAW_CURATED_RECHECK_MS_307) {
    recordCloudflareLocalCacheHit('/v1/curated?soridraw=1', 'soridraw-curated-local-335');
    return cached.items;
  }
  const prior = captureCuratedAuthority20261202();
  const existing = curatedReadInFlight20261202;
  if (existing?.epoch === prior.epoch) return existing.task;
  const task = (async () => {
    if (cached) {
      let revision = '';
      try { revision = await fetchCuratedRevision309(); }
      catch (error) { console.warn('[app335] SORIDRAW curated revision unavailable; keeping local cache.', error); }
      if (!sameCuratedAuthority20261202(prior)) return retainedCuratedAuthority20261202();
      const current = readCuratedCache307();
      if (!current) return retainedCuratedAuthority20261202();
      if (!revision) return current.items;
      if (revision === current.revision) {
        curatedStartupChecked511 = true;
        return writeCuratedCache307(current.items, current.revision, Date.now()).items;
      }
    }
    const rows = await fetchCuratedBody307(prior);
    // A failed/superseded response must not certify a new app session.
    if (curatedReadEpoch20261202 === prior.epoch && readCuratedCache307()?.revision)
      curatedStartupChecked511 = true;
    return rows;
  })();
  curatedReadInFlight20261202 = { epoch: prior.epoch, task };
  try { return await task; }
  finally {
    if (curatedReadInFlight20261202?.task === task) curatedReadInFlight20261202 = null;
  }
};
export const revalidateSoridrawCuratedTracks335 = async (): Promise<Array<Record<string, unknown>>> =>
  getSoridrawCuratedTracks307(false);

let newestCuratedSignalVersion = 0;
let newestCuratedSignalRevision = '';
let newestCuratedSignalFingerprint = '';
let curatedSignalInFlight: Promise<Array<Record<string, unknown>>> | null = null;
const waitForCuratedEdge1526 = () => new Promise<void>(resolve => setTimeout(resolve, 5500));

export const receiveSoridrawCuratedRevision = (version: number, revision: string, fingerprint: string) => {
  if (!Number.isSafeInteger(version) || version <= 0 || !/^[a-f0-9]{32}(?:-[0-9]+)?$/.test(revision) ||
      !/^[a-f0-9]{64}$/.test(fingerprint) || version < newestCuratedSignalVersion ||
      (version === newestCuratedSignalVersion &&
        (newestCuratedSignalRevision !== revision || newestCuratedSignalFingerprint !== fingerprint))) return null;
  if (version === newestCuratedSignalVersion && curatedSignalInFlight) return curatedSignalInFlight;
  const oldSignal = curatedSignalInFlight;
  const ordinary = curatedReadInFlight20261202?.task;
  newestCuratedSignalVersion = version;
  newestCuratedSignalRevision = revision;
  newestCuratedSignalFingerprint = fingerprint;
  const isLatest = () => version === newestCuratedSignalVersion &&
    revision === newestCuratedSignalRevision && fingerprint === newestCuratedSignalFingerprint;
  if (oldSignal) curatedReadEpoch20261202 += 1;
  const task = (async () => {
    // A cold ordinary entry may already be bringing the correct body. Join it
    // once rather than downloading twice for an initial retained RTDB value.
    if (ordinary && ordinary !== oldSignal) await ordinary.catch(() => null);
    if (!isLatest()) return retainedCuratedAuthority20261202();
    const cached = readCuratedCache307();
    if (cached && (cached.revision?.replace(/^"|"$/g, '') === revision ||
        await curatedFingerprint1526(cached.items) === fingerprint)) {
      return retainedCuratedAuthority20261202();
    }
    if (!isLatest()) return retainedCuratedAuthority20261202();
    curatedReadEpoch20261202 += 1;
    const prior = captureCuratedAuthority20261202();
    try { return await fetchCuratedBody307(prior, revision, fingerprint); }
    catch (error) {
      if (!isLatest() || !sameCuratedAuthority20261202(prior)) return retainedCuratedAuthority20261202();
      // A committed signal may reach a POP before its five-second revision
      // cache expires. At most ONE event-driven retry; no interval/polling.
      await waitForCuratedEdge1526();
      if (!isLatest() || !sameCuratedAuthority20261202(prior)) return retainedCuratedAuthority20261202();
      return fetchCuratedBody307(prior, revision, fingerprint);
    }
  })().finally(() => {
    if (curatedSignalInFlight === task) curatedSignalInFlight = null;
    if (curatedReadInFlight20261202?.task === task) curatedReadInFlight20261202 = null;
  });
  curatedSignalInFlight = task;
  curatedReadInFlight20261202 = { epoch: curatedReadEpoch20261202, task };
  return task;
};

export const getExploreCurationAccess307 = async (
  user: User,
  roleSignature = '',
): Promise<ExploreCurationAccess307> => {
  const uid = String(user?.uid || '').trim();
  if (!uid) return { canCurate: false, curatorRole: null };

  const signature = String(roleSignature || '');
  const cached = readCurationAccessCache334(uid);
  if (
    cached
    && (!signature || cached.roleSignature === signature)
  ) {
    recordCloudflareLocalCacheHit('/v1/me/explore-management-access', 'LOCAL HIT · 관리 권한 캐시');
    return { ...cached.access };
  }

  const existing = curationAccessInflight334.get(uid);
  if (existing) return existing;

  const task = (async () => {
    const payload = await requestAuthed307(user, '/v1/me/explore-management-access');
    const role = String(payload?.data?.curatorRole || '').trim();
    const access: ExploreCurationAccess307 = {
      canCurate: payload?.data?.canCurate === true,
      curatorRole: role === 'master' ? 'master' : role === 'admin' ? 'admin' : null,
    };
    writeCurationAccessCache334(uid, signature, access);
    return access;
  })().finally(() => {
    curationAccessInflight334.delete(uid);
  });
  curationAccessInflight334.set(uid, task);
  return task;
};

export const setSoridrawCuratedTrack307 = async (user: User, trackId: string, promoted: boolean) => {
  const id = encodeURIComponent(String(trackId || '').trim());
  if (!id) throw new Error('추천곡 대상이 없습니다.');
  const payload = await requestAuthed307(
    user,
    `/v1/curation/${SORIDRAW_CURATED_COLLECTION_307}/${id}`,
    promoted ? { method: 'PUT', body: JSON.stringify({ sortOrder: 0 }) } : { method: 'DELETE' },
  );
  invalidateSoridrawCuratedCache307();
  invalidateManagedCuratedCache309(String(user?.uid || '').trim());
  return payload?.data || null;
};

export const getManagedSoridrawCuratedTracks307 = async (
  user: User,
  force = false,
): Promise<Array<Record<string, unknown>>> => {
  const uid = String(user?.uid || '').trim();
  const cached = uid ? readManagedCuratedCache309(uid) : null;
  const prior = captureCuratedAuthority20261202();
  if (!force && cached && cached.revision &&
      (!prior.revision || prior.revision === cached.revision) &&
      Date.now() >= cached.checkedAt && Date.now() - cached.checkedAt < SORIDRAW_MANAGED_CURATED_RECHECK_MS_309) {
    const items = carryPublicCuratedTitles20261128(cached.items, cached.revision);
    syncPublicCuratedCacheFromManaged311(items, cached.revision, cached.checkedAt);
    recordCloudflareLocalCacheHit('/v1/manage/curated?soridraw=1', 'soridraw-managed-curated-local-309');
    return items;
  }

  let currentRevision = '';
  if (!force && cached?.revision) {
    try {
      currentRevision = await fetchCuratedRevision309();
      if (currentRevision && currentRevision === cached.revision) {
        if (prior.epoch !== curatedReadEpoch20261202) throw new Error('Managed curated request superseded.');
        const checkedAt = Date.now();
        const items = carryPublicCuratedTitles20261128(cached.items, cached.revision);
        writeManagedCuratedCache309(uid, items, cached.revision, checkedAt);
        if (sameCuratedAuthority20261202(prior)) syncPublicCuratedCacheFromManaged311(items, cached.revision, checkedAt);
        recordCloudflareLocalCacheHit('/v1/manage/curated?soridraw=1', 'soridraw-managed-curated-revision-309');
        return items;
      }
    } catch (error) {
      console.warn('[app309] managed curation revision unavailable; keeping local cache.', error);
      return cached.items;
    }
  }

  const payload = await requestAuthed307(
    user,
    `/v1/manage/curated?collection=${SORIDRAW_CURATED_COLLECTION_307}&limit=50`,
  );
  const items = Array.isArray(payload?.data?.items)
    ? payload.data.items
      .map((item: any) => item?.track)
      .filter((item: unknown): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    : [];

  if (uid) {
    // The actual manager body revision is authoritative, not an older HEAD.
    currentRevision = String(payload?.data?.revision || '').trim();
    if (!currentRevision) throw new Error('Managed curated body revision unavailable.');
    if (prior.epoch !== curatedReadEpoch20261202) throw new Error('Managed curated request superseded.');
    const checkedAt = Date.now();
    const projected = carryPublicCuratedTitles20261128(items, currentRevision);
    writeManagedCuratedCache309(uid, projected, currentRevision, checkedAt);
    if (sameCuratedAuthority20261202(prior)) syncPublicCuratedCacheFromManaged311(projected, currentRevision, checkedAt);
    return projected;
  }
  return items;
};

export const getExploreManagerPermissions307 = async (
  user: User,
  uids: string[],
): Promise<ExploreCuratorPermissionMap307> => {
  const unique = [...new Set(uids.map((uid) => String(uid || '').trim()).filter(Boolean))].slice(0, 100);
  if (!unique.length) return {};
  const params = new URLSearchParams({ uids: unique.join(',') });
  const payload = await requestAuthed307(user, `/v1/explore-managers?${params.toString()}`);
  const raw = payload?.data?.permissions;
  if (!raw || typeof raw !== 'object') return {};
  return Object.fromEntries(unique.map((uid) => [uid, raw[uid] === true]));
};

export const setExploreManagerPermission307 = async (
  user: User,
  targetUid: string,
  enabled: boolean,
) => {
  const uid = encodeURIComponent(String(targetUid || '').trim());
  if (!uid) throw new Error('관리자 UID가 없습니다.');
  await requestAuthed307(
    user,
    `/v1/explore-managers/${uid}`,
    enabled ? { method: 'PUT', body: JSON.stringify({ enabled: true }) } : { method: 'DELETE' },
  );
};
