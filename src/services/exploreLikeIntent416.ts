import { onValue, ref as databaseRef, runTransaction, type Unsubscribe } from 'firebase/database';
import { realtimeDb } from '../firebase';

// Stage416 phase 2: a UID-private, explicitly UNSETTLED hint. It never changes
// canonical membership, public counts, the accepted 127 signal or a Worker queue.
const INTENT_MAX_416 = 50;
const INTENT_TTL_MS_416 = 60 * 60_000;
const INTENT_LIVE_DELIVERY_MAX_MS_416 = 30_000;
// Persist a previously received private hint on the SAME device only for
// exact cleanup/reconciliation across reload. app415 deliberately gives a
// reload-restored row NO UI/My-Likes authority until a genuinely new live
// event arrives. The longest Master window still bounds storage retention.
// This is NOT canonical membership and never causes a server mutation on load.
const INTENT_RELOAD_GRACE_MS_416 = 30_000;
const INTENT_RELOAD_MAX_MS_416 = 20 * 60_000 + INTENT_RELOAD_GRACE_MS_416;
const INTENT_SEEN_416 = 'soridraw:explore-like-intent-seen:416';
const INTENT_RELOAD_416 = 'soridraw:explore-like-intent-reload:416';

type IntentStatus416 = 'pending' | 'accepted' | 'rejected';
type IntentRow416 = {
  trackId: string;
  ownerUid: string;
  liked: boolean;
  optimisticLikeCount?: number;
  operationId: string;
  version: number;
  at: number;
  status: IntentStatus416;
};
type IntentEnvelope416 = { version: number; results: IntentRow416[] };
type IntentObservation416 = Pick<IntentRow416, 'operationId' | 'optimisticLikeCount' | 'version' | 'at'> & {
  status: IntentStatus416 | 'expired'; // local-only expiry notification, never an RTDB status
};
type LocalIntent416 = Pick<IntentRow416, 'liked' | 'optimisticLikeCount' | 'operationId' | 'version' | 'at'> & {
  status?: 'pending' | 'accepted'; // optional for previous persisted hints
};
type IntentMutation416 = Pick<IntentRow416, 'trackId' | 'ownerUid' | 'liked' | 'operationId'> &
  { optimisticLikeCount: number };
type IntentSettlement416 = Pick<IntentRow416, 'trackId' | 'operationId'> & { status: 'accepted' | 'rejected' };

const localIntentByUid416 = new Map<string, Record<string, LocalIntent416>>();
// app415: rows restored only from pre-reload localStorage are deliberately
// provisional. Keep them for exact cleanup/reconciliation, but they must not
// outrank canonical personal membership or block app410 retained repair.
const reloadRestoredTrackIdsByUid416 = new Map<string, Set<string>>();
const seenByUid416 = new Map<string, number>();
// One active subscription per UID in the service. Capacity/retention pruning
// can occur outside the RTDB callback too (exact clear or local expiry).
const evictionByUid416 = new Map<string, (trackId: string, row: LocalIntent416) => void>();
const storeKey416 = (prefix: string, uid: string) => `${prefix}:${uid}`;
const readText416 = (key: string): string => {
  try { return typeof window === 'undefined' ? '' : window.localStorage.getItem(key) || ''; }
  catch { return ''; }
};
const writeText416 = (key: string, value: string): void => {
  try { if (typeof window !== 'undefined') window.localStorage.setItem(key, value); }
  catch { /* Private mode: keep the in-memory overlay; confirmed path still works. */ }
};
const validOperation416 = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value);
const validRow416 = (value: unknown): value is IntentRow416 => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Partial<IntentRow416>;
  return typeof row.trackId === 'string' && row.trackId.length > 0 && row.trackId.length <= 512 &&
    typeof row.ownerUid === 'string' && row.ownerUid.length <= 128 &&
    typeof row.liked === 'boolean' &&
    (row.optimisticLikeCount === undefined ||
      (Number.isSafeInteger(Number(row.optimisticLikeCount)) &&
       Number(row.optimisticLikeCount) >= 0 && Number(row.optimisticLikeCount) <= 1000000000)) &&
    validOperation416(row.operationId) &&
    Number.isSafeInteger(Number(row.version)) && Number(row.version) > 0 &&
    Number.isSafeInteger(Number(row.at)) && Number(row.at) > 0 &&
    (row.status === 'pending' || row.status === 'accepted' || row.status === 'rejected');
};
// The previously received SAME-DEVICE provisional hint may survive a reload,
// but MUST expire by the longest allowed server batch window and MUST NOT be
// promoted into canonical/R2/public truth. Unseen retained RTDB rows are never
// replayed on first subscription. The signed server-only final receipt still
// supersedes and clears matching operations.
const validReloadHint416 = (value: unknown, now: number): value is LocalIntent416 => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Partial<LocalIntent416>;
  return typeof row.liked === 'boolean' && validOperation416(row.operationId) &&
    Number.isSafeInteger(row.version) && Number(row.version) > 0 &&
    Number.isSafeInteger(row.at) && Number(row.at) > 0 &&
    now >= Number(row.at) - INTENT_LIVE_DELIVERY_MAX_MS_416 &&
    now - Number(row.at) <= INTENT_RELOAD_MAX_MS_416 &&
    (row.status === 'pending' || row.status === 'accepted') &&
    (row.optimisticLikeCount === undefined ||
      (Number.isSafeInteger(row.optimisticLikeCount) && row.optimisticLikeCount >= 0 &&
       row.optimisticLikeCount <= 1_000_000_000));
};
const readLocal416 = (uid: string): Record<string, LocalIntent416> => {
  let entries = localIntentByUid416.get(uid);
  if (!entries) {
    let stored: unknown = null;
    try { stored = JSON.parse(readText416(storeKey416(INTENT_RELOAD_416, uid)) || 'null'); }
    catch { /* Corrupted private cache is never authoritative. */ }
    const now = Date.now();
    const valid = stored && typeof stored === 'object' && !Array.isArray(stored)
      ? Object.entries(stored).filter(([id, row]) =>
          id.length > 0 && id.length <= 512 && validReloadHint416(row, now))
          .sort((a, b) => (a[1] as LocalIntent416).version - (b[1] as LocalIntent416).version)
          .slice(-INTENT_MAX_416) : [];
    entries = Object.fromEntries(valid) as Record<string, LocalIntent416>;
    localIntentByUid416.set(uid, entries);
    reloadRestoredTrackIdsByUid416.set(uid, new Set(valid.map(([trackId]) => trackId)));
  }
  return entries;
};
const isReloadRestoredIntent416 = (uid: string, trackId: string): boolean =>
  reloadRestoredTrackIdsByUid416.get(uid)?.has(trackId) === true;

const markLiveIntent416 = (uid: string, trackId: string): void => {
  const restored = reloadRestoredTrackIdsByUid416.get(uid);
  if (!restored) return;
  restored.delete(trackId);
  if (!restored.size) reloadRestoredTrackIdsByUid416.delete(uid);
};

const saveLocal416 = (uid: string, entries: Record<string, LocalIntent416>): void => {
  const now = Date.now();
  const fresh = Object.entries(entries)
    .filter(([id, value]) => id.length > 0 && id.length <= 512 &&
      validReloadHint416(value, now))
    .sort((a, b) => a[1].version - b[1].version)
    .slice(-INTENT_MAX_416);
  const bounded = Object.fromEntries(fresh) as Record<string, LocalIntent416>;
  // Explicit terminal deletions are not in entries; only the actual rows
  // pruned here need an eviction notification. Reload-quarantined rows never
  // had live UI authority. Install the bounded map before any repaint.
  const evicted = Object.entries(entries).filter(([id]) =>
    !Object.prototype.hasOwnProperty.call(bounded, id) && !isReloadRestoredIntent416(uid, id));
  localIntentByUid416.set(uid, bounded);
  // The receiver writes only its own small LOCAL overlay, never shared RTDB.
  writeText416(storeKey416(INTENT_RELOAD_416, uid), JSON.stringify(bounded));
  for (const [id] of Object.entries(entries)) {
    if (!Object.prototype.hasOwnProperty.call(bounded, id)) markLiveIntent416(uid, id);
  }
  for (const [id, row] of evicted) evictionByUid416.get(uid)?.(id, row);
};
const seenVersion416 = (uid: string) => {
  const memory = seenByUid416.get(uid);
  if (memory !== undefined) return memory;
  const value = Math.max(0, Number(readText416(storeKey416(INTENT_SEEN_416, uid))) || 0);
  seenByUid416.set(uid, Number.isSafeInteger(value) ? value : 0);
  return seenByUid416.get(uid) || 0;
};
const setSeenVersion416 = (uid: string, version: number) => {
  const next = Math.max(version, seenVersion416(uid));
  seenByUid416.set(uid, next);
  // Other tabs may have processed a later event. Never rewind durable history.
  const persisted = Number(readText416(storeKey416(INTENT_SEEN_416, uid))) || 0;
  writeText416(storeKey416(INTENT_SEEN_416, uid), String(Math.max(next, persisted)));
};

// My Likes derives candidates from the same tentative per-track truth. This
// is a bounded local map: never a server lookup or a whole-liked-list scan.
export const listExploreLikeIntents416 = (uid: string): Record<string, boolean> =>
  Object.fromEntries(
    Object.entries(readLocal416(uid))
      .filter(([trackId, row]) =>
        !isReloadRestoredIntent416(uid, trackId) &&
        Date.now() - row.at <= INTENT_TTL_MS_416)
      .map(([trackId, row]) => [trackId, row.liked]),
  );

// An auth switch must not carry another session's unconfirmed private heart.
// The authoritative canonical cache/outbox continue to be UID-scoped.
export const discardExploreLikeIntentSession416 = (uid: string): void => {
  if (uid) {
    localIntentByUid416.delete(uid);
    reloadRestoredTrackIdsByUid416.delete(uid);
    // A real logout/account switch is not a page reload; discard tentative
    // authority rather than carrying it into a future sign-in session.
    writeText416(storeKey416(INTENT_RELOAD_416, uid), '{}');
  }
};

export const readExploreLikeIntent416 = (uid: string, trackId: string): boolean | undefined => {
  const intent = readLocal416(uid)[trackId];
  if (!intent || isReloadRestoredIntent416(uid, trackId) ||
      Date.now() - intent.at > INTENT_TTL_MS_416) return undefined;
  return intent.liked;
};

export const readExploreLikeIntentDetail416 = (
  uid: string,
  trackId: string,
): (LocalIntent416 & { trackId: string }) | null => {
  const intent = readLocal416(uid)[trackId];
  if (!intent || isReloadRestoredIntent416(uid, trackId) ||
      Date.now() - intent.at > INTENT_TTL_MS_416) return null;
  return { trackId, ...intent };
};

// Only an existing accepted personal signal (or the exact owner's ACK) can
// retire an identical pending hint. A newer opposite intent must survive an
// older accepted signal. Clearing hints never changes the confirmed cache.
export const clearExploreLikeIntent416 = (
  uid: string,
  trackId: string,
  liked: boolean,
  operationId?: string,
): void => {
  const entries = readLocal416(uid);
  const current = entries[trackId];
  if (!current || current.liked !== liked ||
      (operationId && current.operationId !== operationId)) return;
  // Old confirmed RTDB signals do not carry an operationId. They may clear
  // only a hint whose EXACT operation was already ACKed, never a newer click
  // that happens to have the same boolean (like -> unlike -> like).
  if (!operationId && current.status !== 'accepted') return;
  delete entries[trackId];
  markLiveIntent416(uid, trackId);
  saveLocal416(uid, entries);
};

export const subscribeExploreLikeIntent416 = (
  uid: string,
  onChanged: (trackId: string, liked: boolean, observed: IntentObservation416) => void,
): Unsubscribe => {
  // A retained tentative signal is not canonical truth. Skip the initial
  // replay on cold browser start; only small, previously received and
  // time-bounded SAME-DEVICE hints are eligible for reload restoration.
  // The existing 127 accepted/R2 cache remains the canonical baseline.
  let initialSnapshot416 = true;
  // Capture this page's watermark BEFORE another tab can advance shared storage.
  let lastSeen416 = seenVersion416(uid);
  // Snapshot the reload cache at subscription start as well. A different
  // live tab's just-written receipt is not a reload of this page's own hint.
  readLocal416(uid);
  let active416 = true;
  let expiryTimer416: number | undefined;
  const notifyEvicted416 = (id: string, row: LocalIntent416) => {
    if (!active416 || readLocal416(uid)[id]) return;
    onChanged(id, row.liked, { operationId: row.operationId, version: row.version,
      at: row.at, optimisticLikeCount: row.optimisticLikeCount, status: 'expired' });
  };
  evictionByUid416.set(uid, notifyEvicted416);
  // One local deadline for the bounded live overlay; no network poll or
  // server retry. Expiry revokes tentative authority even on a mounted page.
  const armExpiry416 = () => {
    if (typeof window === 'undefined' || !active416) return;
    if (expiryTimer416 !== undefined) window.clearTimeout(expiryTimer416);
    expiryTimer416 = undefined;
    const entries = readLocal416(uid);
    const live = Object.entries(entries).filter(([id]) => !isReloadRestoredIntent416(uid, id));
    if (!live.length) return;
    const now = Date.now();
    const expired = live.filter(([, row]) => now - row.at > INTENT_TTL_MS_416);
    for (const [id, row] of expired) {
      delete entries[id];
      markLiveIntent416(uid, id);
    }
    if (expired.length) {
      saveLocal416(uid, entries);
      for (const [id, row] of expired) notifyEvicted416(id, row);
    }
    const remaining = Object.entries(readLocal416(uid)).filter(([id]) => !isReloadRestoredIntent416(uid, id));
    if (remaining.length) expiryTimer416 = window.setTimeout(armExpiry416,
      Math.max(1, Math.min(...remaining.map(([, row]) => row.at + INTENT_TTL_MS_416 + 1)) - now));
  };
  const unsubscribe416 = onValue(
  databaseRef(realtimeDb, `userSync/${uid}/exploreLikeIntent416`),
  (snapshot) => {
    if (!active416) return;
    const raw = snapshot.val() as Partial<IntentEnvelope416> | null;
    const version = Number(raw?.version || 0);
    if (initialSnapshot416) {
      initialSnapshot416 = false;
      if (Number.isSafeInteger(version) && version > lastSeen416) {
        lastSeen416 = version;
        setSeenVersion416(uid, version);
      }
      return;
    }
    if (!Number.isSafeInteger(version) || version <= lastSeen416 ||
        !Array.isArray(raw?.results)) return;
    const previouslySeen = lastSeen416;
    const entries = { ...readLocal416(uid) };
    const changed: Array<{ trackId: string; liked: boolean } & IntentObservation416> = [];
    let entriesChanged = false;
    for (const row of raw.results.slice(-INTENT_MAX_416)) {
      if (!validRow416(row) || row.version <= previouslySeen || row.version > version) continue;
      const existing = entries[row.trackId];
      if (existing && existing.version > row.version) continue;
      if (row.status !== 'pending') {
        if (existing?.operationId === row.operationId) {
          // A rejection restores the known canonical state. Accepted hints
          // remain until the existing authenticated 127 signal confirms them.
          if (row.status === 'rejected') {
            delete entries[row.trackId];
            markLiveIntent416(uid, row.trackId);
            entriesChanged = true;
            changed.push({ trackId: row.trackId, liked: row.liked,
              optimisticLikeCount: row.optimisticLikeCount,
              operationId: row.operationId, version: row.version, at: row.at, status: row.status });
          } else if (existing && existing.status !== 'accepted') {
            // app416: a late ACCEPTED transition for a row restored from a
            // previous page lifetime is settlement metadata only. It must not
            // regain UI/My-Likes authority merely because the operationId
            // matches. A genuinely new live PENDING row below is the only
            // signal that can clear reload quarantine before canonical 127.
            entries[row.trackId] = { ...existing, status: 'accepted', version: row.version };
            entriesChanged = true;
            // Exact terminal operation; the service reconciles against 127
            // even if the confirmed signal arrived on the other stream first.
            changed.push({ trackId: row.trackId, liked: row.liked,
              optimisticLikeCount: row.optimisticLikeCount,
              operationId: row.operationId, version: row.version, at: row.at, status: row.status });
          }
        }
        continue;
      }
      // Retained events from an old session are not canonical evidence.
      // Device clocks are NOT used to order concurrent clicks; only the
      // RTDB transaction version orders the active online private channel.
      if (Date.now() - row.at > INTENT_LIVE_DELIVERY_MAX_MS_416 ||
          row.at > Date.now() + INTENT_LIVE_DELIVERY_MAX_MS_416) continue;
      if (existing?.operationId === row.operationId && existing.version === row.version &&
          !isReloadRestoredIntent416(uid, row.trackId)) continue;
      entries[row.trackId] = {
        liked: row.liked,
        ...(Number.isSafeInteger(Number(row.optimisticLikeCount))
          ? { optimisticLikeCount: Number(row.optimisticLikeCount) } : {}),
        operationId: row.operationId,
        version: row.version,
        at: row.at,
        status: 'pending',
      };
      markLiveIntent416(uid, row.trackId);
      entriesChanged = true;
      changed.push({ trackId: row.trackId, liked: row.liked,
        optimisticLikeCount: row.optimisticLikeCount,
        operationId: row.operationId, version: row.version, at: row.at, status: row.status });
    }
    if (entriesChanged) saveLocal416(uid, entries);
    // Durable overlay FIRST, watermark SECOND, UI notification LAST.
    lastSeen416 = version;
    setSeenVersion416(uid, version);
    changed.forEach(({ trackId, liked, optimisticLikeCount, operationId, version, at, status }) => {
      // A row can be admitted and then pruned in the same bounded save.
      // Its eviction already reset the display; do not repaint that hint.
      const retained = readLocal416(uid)[trackId];
      if (status !== 'rejected' && (!retained || retained.operationId !== operationId)) return;
      if (status === 'rejected' && retained && retained.operationId !== operationId) return;
      onChanged(trackId, liked, { operationId, optimisticLikeCount, version, at, status });
    });
    armExpiry416();
  },
  (error) => console.warn('[416] Private intent signal unavailable; accepted like path retained:', error),
  );
  return () => {
    active416 = false;
    if (evictionByUid416.get(uid) === notifyEvicted416) evictionByUid416.delete(uid);
    if (expiryTimer416 !== undefined && typeof window !== 'undefined') window.clearTimeout(expiryTimer416);
    unsubscribe416();
  };
};

export const publishExploreLikeIntent416 = async (
  uid: string,
  mutation: IntentMutation416,
): Promise<IntentRow416 | null> => {
  if (!uid || !mutation.trackId || !validOperation416(mutation.operationId)) return null;
  const at = Date.now();
  const result = await runTransaction(
    databaseRef(realtimeDb, `userSync/${uid}/exploreLikeIntent416`),
    (raw) => {
      const current = raw as Partial<IntentEnvelope416> | null;
      // Do not resurrect a stale offline click as a new 'live' intent on
      // reconnect. The durable canonical outbox already owns its retry.
      if (Date.now() - at > 10_000) return;
      const previous = Number(current?.version || 0);
      if (!Number.isSafeInteger(previous) || previous < 0 ||
          previous >= Number.MAX_SAFE_INTEGER) return;
      const version = previous + 1;
      // Do not repeatedly download and resend already settled history on
      // every new click. Carry only still-pending changed-track hints.
      const oldRows = Array.isArray(current?.results)
        ? current.results.filter((row) => validRow416(row) &&
          row.status === 'pending' && Date.now() - row.at <= INTENT_TTL_MS_416)
        : [];
      const row: IntentRow416 = {
        trackId: mutation.trackId,
        ownerUid: mutation.ownerUid,
        liked: mutation.liked,
        optimisticLikeCount: Math.max(0, Math.floor(Number(mutation.optimisticLikeCount || 0))),
        operationId: mutation.operationId,
        version,
        at,
        status: 'pending',
      };
      return {
        version,
        results: [...oldRows.filter((item) => item.trackId !== row.trackId), row].slice(-INTENT_MAX_416),
      };
    },
    { applyLocally: false },
  );
  if (!result.committed) return null;
  const value = result.snapshot.val() as Partial<IntentEnvelope416> | null;
  const exact = Array.isArray(value?.results)
    ? value.results.find((row) => validRow416(row) &&
      row.trackId === mutation.trackId &&
      row.operationId === mutation.operationId &&
      row.status === 'pending')
    : null;
  return exact && validRow416(exact) ? exact : null;
};

// Best-effort local hint cleanup is *not* canonical settlement. The original
// accepted RTDB notification remains the only accepted-state publication.
// Batch related operation IDs into one bounded RTDB transaction.
export const settleExploreLikeIntent416 = async (uid: string, settled: IntentSettlement416[]): Promise<void> => {
  if (!uid || !settled.length) return;
  const byId = new Map(settled.map((row) => [row.trackId, row]));
  await runTransaction(
    databaseRef(realtimeDb, `userSync/${uid}/exploreLikeIntent416`),
    (raw) => {
      const current = raw as Partial<IntentEnvelope416> | null;
      const previous = Number(current?.version || 0);
      if (!Number.isSafeInteger(previous) || previous < 1 || previous >= Number.MAX_SAFE_INTEGER || !Array.isArray(current?.results)) return;
      let changed = false;
      const nextVersion = previous + 1;
      const results = current.results.map((row) => {
        if (!validRow416(row)) return row;
        const target = byId.get(row.trackId);
        if (!target || row.operationId !== target.operationId || row.status !== 'pending') return row;
        changed = true;
        return { ...row, version: nextVersion, status: target.status };
      });
      return changed ? { version: nextVersion, results } : undefined;
    },
    { applyLocally: false },
  );
};
