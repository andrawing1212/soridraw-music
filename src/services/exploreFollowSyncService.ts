import { onValue, ref as databaseRef, runTransaction, type Unsubscribe } from 'firebase/database';
import { realtimeDb } from '../firebase';
import { resyncExploreFollowCachesAfterMissedSignal } from './exploreSocialService';
import { mergeFollowRepairProofs466, readExploreFollowLocalChoices685, readFollowRepairProofs466, type FollowRepairProof466 } from './exploreFollowChoice685';

// SORIDRAW_EXPLORE_FOLLOW_LIVE_SYNC_377_20261007
// Same-account follow convergence uses one tiny UID-scoped RTDB invalidation.
// It carries only the exact counts already returned by the canonical follow
// mutation. It never carries a whole profile/list and never triggers D1 itself.
export const EXPLORE_FOLLOW_SYNC_EVENT_377 = 'soridraw:explore-follow-sync-377';
const EXPLORE_FOLLOW_SIGNAL_RETENTION_MS_377 = 10 * 60_000;
// A change delivered while this page is connected arrives within seconds of its
// own `at`. Much later delivery means the connection was down/asleep, so other
// changes (the marker keeps only the last one) may have been missed in between.
const EXPLORE_FOLLOW_SIGNAL_LIVE_GRACE_MS_377 = 2 * 60_000;
// Each live page instance needs its own signal origin. Both localStorage
// and sessionStorage can be shared or cloned by a duplicated browser tab;
// never restore an origin ID from either. The RTDB wire field stays unchanged.

export type ExploreFollowSyncSignal377 = {
  version: number;
  at: number;
  originDeviceId: string;
  targetUid: string;
  following: boolean;
  actorFollowingCount: number;
  targetFollowerCount: number;
};

const followPageOriginId377 = (() => {
  if (typeof window === 'undefined') return 'server';
  try {
    if (typeof window.crypto?.randomUUID === 'function')
      return `follow_${window.crypto.randomUUID()}`;
  } catch {
    // WebView crypto restrictions still need a stable origin per page.
  }
  return `follow_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}_${Math.random().toString(36).slice(2)}`;
})();
const getFollowDeviceId377 = (): string => followPageOriginId377;

// FOLLOW_MISSED_SIGNAL_RESYNC_20261212: the RTDB marker is only the LAST change
// and is a live channel for 10 minutes. A device that was not listening (Explore
// closed, app killed, phone asleep) and sees an older unseen marker must not keep
// its never-expiring persisted follow caches. The highest marker version this
// browser has observed or published is stored per account so a reload never
// re-triggers the repair and the repair costs at most one cold reload per event.
const EXPLORE_FOLLOW_SIGNAL_SEEN_KEY_377 = 'soridraw:explore:follow-signal-seen:377:';
const seenKey377 = (uid: string) => `${EXPLORE_FOLLOW_SIGNAL_SEEN_KEY_377}${uid}`;

// Durable local debt is separate from the last-seen live marker. An own or
// newer marker must not erase an earlier deferred missed interval.
export type ExploreDeferredFollowRepair377 = {
  version: number;
  observedVersion: number;
  detectedAt: number;
  targets: string[];
  proofs?: FollowRepairProof466[];
  proofOverflow?: boolean;
};
const deferredKey377 = (uid: string) => seenKey377(uid) + ':deferred';
const deferredMemory377 = new Map<string, ExploreDeferredFollowRepair377>();
const readDeferred377 = (uid: string): ExploreDeferredFollowRepair377 | null | undefined => {
  try {
    if (readFollowRepairProofs466(uid) === undefined) return undefined;
    const raw = window.localStorage.getItem(deferredKey377(uid));
    const memory = deferredMemory377.get(uid);
    if (raw === null) return memory ?? null;
    const value = JSON.parse(raw);
    if (!Number.isSafeInteger(value?.version) || value.version <= 0 ||
        !Number.isSafeInteger(value.observedVersion) || value.observedVersion < value.version ||
        !Number.isSafeInteger(value.detectedAt) || value.detectedAt <= 0 ||
        !Array.isArray(value.targets) || !value.targets.length ||
        value.targets.some((target: unknown) => typeof target !== 'string' || !target)) return undefined;
    const proofs = mergeFollowRepairProofs466(memory?.proofs ?? [], value.proofs ?? []);
    const proofOverflow = memory?.proofOverflow === true || value.proofOverflow === true || proofs === null;
    if (!memory) return { ...value, proofs: proofs ?? [], proofOverflow };
    return { proofs: proofs ?? [], proofOverflow, version: Math.max(memory.version, value.version),
      observedVersion: Math.max(memory.observedVersion, value.observedVersion),
      detectedAt: Math.min(memory.detectedAt, value.detectedAt),
      targets: [...new Set<string>([...memory.targets, ...value.targets])] };
  } catch { return undefined; }
};
const persistDeferred377 = (uid: string, debt: ExploreDeferredFollowRepair377): boolean => {
  deferredMemory377.set(uid, debt);
  try {
    const raw = JSON.stringify(debt);
    window.localStorage.setItem(deferredKey377(uid), raw);
    return window.localStorage.getItem(deferredKey377(uid)) === raw;
  } catch { return false; }
};
const captureDeferredProofs466 = (uid: string, debt: ExploreDeferredFollowRepair377): ExploreDeferredFollowRepair377 => {
  const proofs = mergeFollowRepairProofs466(debt.proofs ?? [], readExploreFollowLocalChoices685(uid));
  return { ...debt, proofs: proofs ?? debt.proofs ?? [], proofOverflow: debt.proofOverflow === true || proofs === null };
};
const addDeferred377 = (uid: string, signal: ExploreFollowSyncSignal377): void => {
  const previous = readDeferred377(uid);
  if (previous === undefined) return;
  persistDeferred377(uid, captureDeferredProofs466(uid, {
    ...previous,
    version: Math.max(previous?.version ?? 0, signal.version),
    observedVersion: Math.max(previous?.observedVersion ?? 0, signal.version),
    detectedAt: previous?.detectedAt ?? Date.now(),
    targets: [...new Set([...(previous?.targets ?? []), signal.targetUid])],
  }));
};
const rememberLiveFollowVersion377 = (uid: string, version: number): boolean => {
  // Unknown debt storage is not evidence that no repair is due.
  const debt = readDeferred377(uid);
  if (debt === undefined) return false;
  if (debt) {
    if (version > debt.observedVersion) persistDeferred377(uid, { ...debt, observedVersion: version });
    return false;
  }
  return rememberSeenFollowSignalVersion377(uid, version);
};
const readSeenFollowSignalVersion377 = (uid: string): number => {
  try {
    const parsed = Number(window.localStorage.getItem(seenKey377(uid)) || 0);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
};

// Returns false when storage is unusable. Without a persisted baseline the
// repair could repeat on every page load, so the caller then performs nothing.
const rememberSeenFollowSignalVersion377 = (uid: string, version: number): boolean => {
  if (typeof window === 'undefined' || !Number.isSafeInteger(version) || version <= 0) return false;
  try {
    if (version > readSeenFollowSignalVersion377(uid)) {
      window.localStorage.setItem(seenKey377(uid), String(version));
    }
    return readSeenFollowSignalVersion377(uid) >= version;
  } catch {
    return false;
  }
};

const canPersistSeenFollowSignal377 = (uid: string): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    const probe = `${seenKey377(uid)}:probe`;
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
};

export type ExploreFollowSignalHandling377 = 'NONE' | 'REMEMBER' | 'RESYNC' | 'RESYNC_RECENT';

export const decideExploreFollowSignalHandling377 = (input: {
  seenVersion: number;
  version: number;
  at: number;
  now: number;
  ownPageOrigin: boolean;
  canPersist: boolean;
  retentionMs?: number;
  liveGraceMs?: number;
}): ExploreFollowSignalHandling377 => {
  if (!input.canPersist || input.version <= input.seenVersion) return 'NONE';
  // This page's own write is never a missed change.
  if (input.ownPageOrigin) return 'REMEMBER';
  const age = input.now - input.at;
  // Delivered promptly (or a clock-skewed future stamp): in order, already handled.
  if (age <= (input.liveGraceMs ?? EXPLORE_FOLLOW_SIGNAL_LIVE_GRACE_MS_377)) return 'REMEMBER';
  // Late delivery after a dormant/offline period: earlier changes may be missing.
  // A recent marker is still applied by the existing listener AND must not be
  // rolled back by the reload; an older one is only a reason to reload.
  return age <= (input.retentionMs ?? EXPLORE_FOLLOW_SIGNAL_RETENTION_MS_377)
    ? 'RESYNC_RECENT' : 'RESYNC';
};

const normalizeCount377 = (value: unknown) => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
};

const normalizeFollowSignal377 = (raw: unknown): ExploreFollowSyncSignal377 | null => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  const version = Math.floor(Number(row.version || 0));
  const at = Math.floor(Number(row.at || 0));
  const originDeviceId = String(row.originDeviceId || '').trim();
  const targetUid = String(row.targetUid || '').trim();
  if (!Number.isSafeInteger(version) || version <= 0 ||
      !Number.isSafeInteger(at) || at <= 0 ||
      !originDeviceId || !targetUid ||
      typeof row.following !== 'boolean') return null;
  return {
    version,
    at,
    originDeviceId,
    targetUid,
    following: row.following,
    actorFollowingCount: normalizeCount377(row.actorFollowingCount),
    targetFollowerCount: normalizeCount377(row.targetFollowerCount),
  };
};

export const publishExploreFollowSync377 = async (
  viewerUid: string,
  change: Omit<ExploreFollowSyncSignal377, 'version' | 'at' | 'originDeviceId'>,
): Promise<ExploreFollowSyncSignal377 | null> => {
  const uid = String(viewerUid || '').trim();
  const targetUid = String(change.targetUid || '').trim();
  if (!uid || !targetUid) return null;
  const originDeviceId = getFollowDeviceId377();
  const signalRef = databaseRef(realtimeDb, `userSync/${uid}/exploreFollow`);
  const transaction = await runTransaction(signalRef, (current) => {
    const currentVersion = Math.max(0, Math.floor(Number(current?.version || 0)));
    const now = Date.now();
    return {
      version: Math.max(now, currentVersion + 1),
      at: now,
      originDeviceId,
      targetUid,
      following: change.following === true,
      actorFollowingCount: normalizeCount377(change.actorFollowingCount),
      targetFollowerCount: normalizeCount377(change.targetFollowerCount),
    };
  }, { applyLocally: true });
  const published = normalizeFollowSignal377(transaction.snapshot.val());
  // Our own write is not a missed change on a later reload of this browser.
  if (published) rememberLiveFollowVersion377(uid, published.version);
  return published;
};

export const subscribeExploreFollowSync377 = (
  viewerUid: string,
  listener: (signal: ExploreFollowSyncSignal377) => void,
  // APP720: observe the existing RTDB subscription; never open another stream.
  onStream720?: (available: boolean) => void,
  deferred?: {
    registerDrain: (callback: () => void) => () => void;
    isDrained: () => boolean;
    repair: (debt: ExploreDeferredFollowRepair377) => Promise<boolean>;
  },
): Unsubscribe => {
  const uid = String(viewerUid || '').trim();
  if (!uid) return () => {};
  const ownDeviceId = getFollowDeviceId377();
  let lastVersion = 0;
  let active = true;
  let repairing = false;
  let attempted = false;
  const tryDeferred = () => {
    if (!active || !deferred || attempted || repairing || !deferred.isDrained()) return;
    const pendingDebt = readDeferred377(uid);
    if (!pendingDebt) return;
    const debt = captureDeferredProofs466(uid, pendingDebt);
    if (!persistDeferred377(uid, debt) || debt.proofOverflow) return;
    attempted = true;
    repairing = true;
    void deferred.repair(debt).then(ok => {
      if (!ok || !active) return;
      // Do not acknowledge a new missed interval that arrived during the read.
      const current = readDeferred377(uid);
      if (!current || current.version !== debt.version || current.proofOverflow ||
          JSON.stringify(current.proofs ?? []) !== JSON.stringify(debt.proofs ?? []) ||
          current.targets.some(target => !debt.targets.includes(target))) return;
      // Persist the covered version BEFORE removing the debt. If removal fails,
      // keep the durable debt (and do not issue another read in this mount).
      if (!rememberSeenFollowSignalVersion377(uid, current.observedVersion)) return;
      try {
        window.localStorage.removeItem(deferredKey377(uid));
        if (window.localStorage.getItem(deferredKey377(uid)) === null)
          deferredMemory377.delete(uid);
      } catch { /* preserve debt */ }
    }).catch(error => console.warn('[377] deferred follow repair held', error))
      .finally(() => { repairing = false; });
  };
  const unregisterDrain = deferred?.registerDrain(() => {
    if (repairing) return;
    attempted = false; // a genuine new queue-drain boundary, not an idle loop
    tryDeferred();
  });
  const unsubscribe = onValue(
    databaseRef(realtimeDb, `userSync/${uid}/exploreFollow`),
    (snapshot) => {
      const signal = normalizeFollowSignal377(snapshot.val());
      if (!signal || signal.version <= lastVersion) {
        tryDeferred(); // retained marker or first null snapshot after remount
        onStream720?.(true);
        return;
      }
      lastVersion = signal.version;
      const handling = decideExploreFollowSignalHandling377({
        seenVersion: readSeenFollowSignalVersion377(uid),
        version: signal.version,
        at: signal.at,
        now: Date.now(),
        ownPageOrigin: signal.originDeviceId === ownDeviceId,
        canPersist: canPersistSeenFollowSignal377(uid),
      });
      if (handling === 'RESYNC' || handling === 'RESYNC_RECENT') {
        try {
          const existingDebt = readDeferred377(uid);
          // Mounted recovery uses durable debt even when already drained:
          // never acknowledge a missed interval before a verified read.
          if (deferred) {
            if (existingDebt !== undefined) addDeferred377(uid, signal);
          } else if (resyncExploreFollowCachesAfterMissedSignal(
            uid, signal.targetUid,
            handling === 'RESYNC_RECENT'
              ? { following: signal.following, at: signal.at, version: signal.version }
              : null,
          )) {
            rememberLiveFollowVersion377(uid, signal.version);
          } else {
            addDeferred377(uid, signal);
          }
        } catch (error) {
          console.warn('[377] missed follow signal resync deferred.', error);
        }
      } else if (handling === 'REMEMBER') {
        rememberLiveFollowVersion377(uid, signal.version);
      }
      if (signal.originDeviceId === ownDeviceId) {
        tryDeferred();
        onStream720?.(true);
        return;
      }
      // During PREVIEW→TEST→PRODUCTION rollout older clients can still mutate
      // shared follow data without this signal. Never replay an old marker as
      // perpetual authority; it is only a short live convergence channel.
      if (Date.now() - signal.at > EXPLORE_FOLLOW_SIGNAL_RETENTION_MS_377) {
        tryDeferred();
        onStream720?.(true);
        return;
      }
      listener(signal);
      tryDeferred();
      onStream720?.(true);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(EXPLORE_FOLLOW_SYNC_EVENT_377, {
          detail: { uid, ...signal },
        }));
      }
    },
    (error) => {
      onStream720?.(false);
      console.warn('[377] Explore follow RTDB sync unavailable; local state remains usable.', error);
    },
  );
  return () => { active = false; unregisterDrain?.(); unsubscribe(); };
};
