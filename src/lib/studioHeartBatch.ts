export type StudioHeartPendingIntent = {
  schemaVersion: 1;
  uid: string;
  documentId: string;
  identityKey: string;
  baselineSaved: boolean;
  desiredSaved: boolean;
  baselineFavorite: any | null;
  song: any;
  updatedAtMs: number;
  firstQueuedAtMs?: number;
  handoffSeq?: number;
  signalVersion: number;
  pendingRemotePreviewVersion: number;
  pendingRemotePreviewSaved?: boolean | null;
  retryCount: number;
};

const STORAGE_BASE = 'soridraw_studio_heart_pending_v1';
const MAX_INTENTS = 20;

const storageKey = (uid: string) => `${STORAGE_BASE}_${uid}`;

const normalizeIntent = (uid: string, value: any): StudioHeartPendingIntent | null => {
  if (!value || typeof value !== 'object') return null;
  const documentId = String(value.documentId || '').trim();
  const identityKey = String(value.identityKey || '').trim();
  if (!uid || !documentId || !identityKey || typeof value.baselineSaved !== 'boolean' || typeof value.desiredSaved !== 'boolean') {
    return null;
  }
  return {
    schemaVersion: 1,
    uid,
    documentId,
    identityKey,
    baselineSaved: value.baselineSaved,
    desiredSaved: value.desiredSaved,
    baselineFavorite: value.baselineFavorite && typeof value.baselineFavorite === 'object' ? value.baselineFavorite : null,
    song: value.song && typeof value.song === 'object' ? value.song : null,
    updatedAtMs: Math.max(0, Math.floor(Number(value.updatedAtMs || 0))),
    firstQueuedAtMs: Math.max(0, Math.floor(Number(value.firstQueuedAtMs || value.updatedAtMs || 0))),
    handoffSeq: Math.max(0, Math.floor(Number(value.handoffSeq || 0))),
    signalVersion: Math.max(0, Math.floor(Number(value.signalVersion || 0))),
    pendingRemotePreviewVersion: Math.max(0, Math.floor(Number(value.pendingRemotePreviewVersion || 0))),
    pendingRemotePreviewSaved: typeof value.pendingRemotePreviewSaved === 'boolean' ? value.pendingRemotePreviewSaved : null,
    retryCount: Math.max(0, Math.min(2, Math.floor(Number(value.retryCount || 0)))),
  };
};

export const listStudioHeartPendingIntents = (uid: string): StudioHeartPendingIntent[] => {
  if (!uid || typeof localStorage === 'undefined') return [];
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey(uid)) || '{}');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
    return Object.values(raw)
      .map((value) => normalizeIntent(uid, value))
      .filter((value): value is StudioHeartPendingIntent => Boolean(value))
      .sort((left, right) => right.updatedAtMs - left.updatedAtMs);
  } catch {
    return [];
  }
};

const writeAll = (uid: string, intents: StudioHeartPendingIntent[]) => {
  if (!uid || typeof localStorage === 'undefined') return;
  const ordered = [...intents]
    .filter((intent) => intent?.documentId && intent.uid === uid)
    .sort((left, right) => right.updatedAtMs - left.updatedAtMs);
  // Capacity limits new song additions, not completion/removal or updates
  // of an already persisted intent. A legacy outbox with 21+ entries must be
  // able to drain 22 -> 21 -> 20 without losing any other unsettled song.
  if (ordered.length > MAX_INTENTS) {
    const previousIds = new Set(
      listStudioHeartPendingIntents(uid).map((intent) => intent.documentId),
    );
    if (ordered.some((intent) => !previousIds.has(intent.documentId))) return;
  }
  const next: Record<string, StudioHeartPendingIntent> = {};
  for (const intent of ordered) next[intent.documentId] = intent;
  try {
    if (ordered.length > 0) localStorage.setItem(storageKey(uid), JSON.stringify(next));
    else localStorage.removeItem(storageKey(uid));
  } catch {}
};

export const readStudioHeartPendingIntent = (uid: string, documentId: string): StudioHeartPendingIntent | null => {
  const safeDocumentId = String(documentId || '').trim();
  if (!uid || !safeDocumentId) return null;
  return listStudioHeartPendingIntents(uid).find((intent) => intent.documentId === safeDocumentId) || null;
};

export const writeStudioHeartPendingIntent = (intent: StudioHeartPendingIntent): StudioHeartPendingIntent => {
  const uid = String(intent?.uid || '').trim();
  const documentId = String(intent?.documentId || '').trim();
  if (!uid || !documentId) return intent;
  const existing = listStudioHeartPendingIntents(uid).filter((item) => item.documentId !== documentId);
  const normalized: StudioHeartPendingIntent = {
    ...intent,
    schemaVersion: 1,
    uid,
    documentId,
    updatedAtMs: Math.max(1, Math.floor(Number(intent.updatedAtMs || Date.now()))),
    firstQueuedAtMs: Math.max(1, Math.floor(Number(intent.firstQueuedAtMs || intent.updatedAtMs || Date.now()))),
    handoffSeq: Math.max(0, Math.floor(Number(intent.handoffSeq || 0))),
    signalVersion: Math.max(0, Math.floor(Number(intent.signalVersion || 0))),
    pendingRemotePreviewVersion: Math.max(0, Math.floor(Number(intent.pendingRemotePreviewVersion || 0))),
    pendingRemotePreviewSaved: typeof intent.pendingRemotePreviewSaved === 'boolean' ? intent.pendingRemotePreviewSaved : null,
    retryCount: Math.max(0, Math.min(2, Math.floor(Number(intent.retryCount || 0)))),
  };
  writeAll(uid, [normalized, ...existing]);
  return normalized;
};

// app501 — localStorage quota may silently reject the underlying batched
// write. Never declare a Studio heart saved unless the exact latest intent is
// readable back. The common path is still the same 30-second W0/W1 batch.
export const writeStudioHeartPendingIntentChecked = (
  intent: StudioHeartPendingIntent,
): 'stored' | 'blocked-empty' | 'blocked-existing' | 'blocked-capacity' => {
  const uid = String(intent?.uid || '').trim();
  const documentId = String(intent?.documentId || '').trim();
  if (!uid || !documentId) return 'blocked-empty';
  const allPending = listStudioHeartPendingIntents(uid);
  const previous = allPending.find((item) => item.documentId === documentId) || null;
  // At 20 songs, allow existing edits but send a new song to the
  // single-document canonical fallback rather than evicting older intents.
  if (!previous && allPending.length >= MAX_INTENTS) return 'blocked-capacity';
  writeStudioHeartPendingIntent(intent);
  const confirmed = readStudioHeartPendingIntent(uid, documentId);
  if (
    confirmed
    && confirmed.uid === uid
    && confirmed.documentId === documentId
    && confirmed.updatedAtMs === Math.max(1, Math.floor(Number(intent.updatedAtMs || 0)))
    && confirmed.desiredSaved === intent.desiredSaved
    && confirmed.identityKey === intent.identityKey
    && confirmed.baselineSaved === intent.baselineSaved
    && confirmed.signalVersion === intent.signalVersion
    && confirmed.pendingRemotePreviewVersion === intent.pendingRemotePreviewVersion
    && confirmed.pendingRemotePreviewSaved === (typeof intent.pendingRemotePreviewSaved === 'boolean' ? intent.pendingRemotePreviewSaved : null)
    && confirmed.retryCount === intent.retryCount
    && JSON.stringify(confirmed.song) === JSON.stringify(intent.song)
    && JSON.stringify(confirmed.baselineFavorite) === JSON.stringify(intent.baselineFavorite)
  ) return 'stored';
  // An older pending mutation may still run. Do not perform a competing direct
  // write or pretend the new click was accepted if that mutation is retained.
  return previous ? 'blocked-existing' : 'blocked-empty';
};

export const removeStudioHeartPendingIntent = (uid: string, documentId: string): void => {
  const safeDocumentId = String(documentId || '').trim();
  if (!uid || !safeDocumentId) return;
  writeAll(uid, listStudioHeartPendingIntents(uid).filter((intent) => intent.documentId !== safeDocumentId));
};

export const updateStudioHeartPendingIntent = (
  uid: string,
  documentId: string,
  updater: (current: StudioHeartPendingIntent) => StudioHeartPendingIntent | null,
): StudioHeartPendingIntent | null => {
  const current = readStudioHeartPendingIntent(uid, documentId);
  if (!current) return null;
  const next = updater(current);
  if (!next) {
    removeStudioHeartPendingIntent(uid, documentId);
    return null;
  }
  return writeStudioHeartPendingIntent(next);
};

// Only durable canonical favorites may be merged into the server Catalog.
// Immediate pending/RTDB previews remain visible through App overlays.
export const isStudioHeartOptimisticFavorite = (favorite: any): boolean => (
  favorite?.__studioHeartPendingLocal === true
  || favorite?.__studioHeartRemotePreviewLocal === true
);

/** Per-song trailing quiet period with a hard cap from the first accepted click. */
// A remote device may claim a durable handoff at most three times per app
// session. Failed Firestore recovery is event-driven with a 60s cooldown,
// never a 250ms retry loop while a receipt remains pending.
export type StudioHeartHandoffRecoveryAttempt = {
  version: number;
  attempts: number;
  retryAfterMs: number;
};
export const nextStudioHeartHandoffRecoveryAttempt = (
  previous: StudioHeartHandoffRecoveryAttempt | null,
  version: number,
  now: number,
): StudioHeartHandoffRecoveryAttempt | null => {
  if (!Number.isSafeInteger(version) || version < 1) return null;
  const attempts = previous?.version === version ? previous.attempts : 0;
  if (attempts >= 3) return null;
  return { version, attempts: attempts + 1, retryAfterMs: now + 60_000 };
};

/** Retry only a still-pending, exact-version server receipt. Never poll healthy accounts. */
export const studioHeartHandoffRecoveryDelay = (
  attempt: StudioHeartHandoffRecoveryAttempt | null,
  latest: { seq: number; desiredSaved: boolean } | null,
  expected: { seq: number; desiredSaved: boolean },
  now: number,
): number | null => {
  if (!attempt || attempt.attempts >= 3 || attempt.version !== expected.seq
    || !latest || latest.seq !== expected.seq || latest.desiredSaved !== expected.desiredSaved) return null;
  return Math.max(500, attempt.retryAfterMs - now);
};

// Local settlement and remote claim must share the protected trailing window.
export const STUDIO_HEART_HANDOFF_QUIET_MS = 30_000;

export const computeStudioHeartSettleDelay = (
  intent: Pick<StudioHeartPendingIntent, 'updatedAtMs' | 'firstQueuedAtMs'>,
  now: number,
  quietMs = STUDIO_HEART_HANDOFF_QUIET_MS,
  maxWaitMs = Number.MAX_SAFE_INTEGER,
): number => {
  const last = Math.max(0, Number(intent.updatedAtMs || 0));
  const first = Math.max(0, Number(intent.firstQueuedAtMs || last));
  return Math.max(1, Math.min(last + quietMs - now, first + maxWaitMs - now));
};
