import { onValue, ref as databaseRef, runTransaction, type Unsubscribe } from 'firebase/database';
import { EXPLORE_API_BASE } from '../config/exploreEnvironment';
import { realtimeDb } from '../firebase';
import { recordCloudflareResponse } from '../lib/cloudflareDiagnostics';

// SORIDRAW_EXPLORE_PUBLIC_LIKE_LIVE_SYNC_192_20260924
// Public counts are shared; personal filled hearts are not. This RTDB node is a
// tiny changed-track invalidation bus only. Receivers never trust a count from
// RTDB: they read the settled changed-track card from shared R2.
const PUBLIC_LIKE_SIGNAL_PATH_192 = 'publicSync/exploreLike';
const PUBLIC_LIKE_SIGNAL_MAX_192 = 50;
const PUBLIC_LIKE_SIGNAL_RETENTION_MS_192 = 3 * 60_000;
const PUBLIC_LIKE_CARD_ROUTE_192 = '/v1/public-like-cards';
const PUBLIC_LIKE_MANIFEST_ROUTE_416 = '/v1/public-like-release-manifest-416';

// A received RTDB value remains visible for three minutes. Re-subscribing
// after reload must not fetch the same already-confirmed R2 card again.
// Keep only settled changed-track acknowledgements, scoped to the signed-in
// viewer, so a new account/device can still reconcile its own cached feed.
const PUBLIC_LIKE_SETTLED_ACK_KEY_396 = 'soridraw_public_like_settled_ack_396';
// app420: keep only bounded changed-track release timestamps as long as the
// longest actor provisional guard (25 min). A retained PRIVATE UID signal can
// arrive later than the 3-minute PUBLIC bus retention after a mobile resume.
// This is device-local metadata, not a new R2/D1 read or a Feed cache reset.
const PUBLIC_LIKE_SETTLED_ACK_TTL_MS_396 = 25 * 60_000;
type SettledPublicLikeAck396 = { at: number; checkedAt: number; likeCount?: number };
type SettledPublicLikeLedger396 = {
  viewerUid: string;
  rows: Record<string, SettledPublicLikeAck396>;
};

const readSettledPublicLikeLedger396 = (
  viewerUid: string,
  now: number,
): SettledPublicLikeLedger396 => {
  const empty: SettledPublicLikeLedger396 = { viewerUid, rows: {} };
  if (!viewerUid || typeof window === 'undefined') return empty;
  try {
    const raw = window.localStorage.getItem(PUBLIC_LIKE_SETTLED_ACK_KEY_396);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as SettledPublicLikeLedger396;
    if (!parsed || parsed.viewerUid !== viewerUid || !parsed.rows || typeof parsed.rows !== 'object') return empty;
    for (const [trackId, row] of Object.entries(parsed.rows)) {
      const checkedAt = Number(row?.checkedAt);
      const at = Number(row?.at);
      if (!Number.isSafeInteger(checkedAt) || checkedAt > now + 60_000 ||
          now - checkedAt > PUBLIC_LIKE_SETTLED_ACK_TTL_MS_396 ||
          !Number.isSafeInteger(at) || at <= 0) continue;
      const likeCount = row.likeCount;
      empty.rows[trackId] = { at, checkedAt,
        ...(typeof likeCount === 'number' && Number.isSafeInteger(likeCount) && likeCount >= 0 ? { likeCount } : {}),
      };
    }
  } catch { /* browser storage can be disabled */ }
  return empty;
};

export const hasSettledExplorePublicLikeSignal396 = (
  viewerUid: string,
  trackId: string,
  acceptedAt: number,
  now = Date.now(),
): boolean => {
  const uid = normalizeId192(viewerUid, 128);
  const id = normalizeId192(trackId);
  if (!uid || !id || !Number.isSafeInteger(acceptedAt) || acceptedAt <= 0) return false;
  return (readSettledPublicLikeLedger396(uid, now).rows[id]?.at || 0) >= acceptedAt;
};

// Repaint an ACK that arrives after the public release while an outbox
// temporarily covered the raw R2 count. Never use a private provisional count.
export const readSettledExplorePublicLikeCount396 = (
  viewerUid: string, trackId: string, acceptedAt: number, now = Date.now(),
): number | undefined => {
  const uid = normalizeId192(viewerUid, 128), id = normalizeId192(trackId);
  if (!uid || !id || !Number.isSafeInteger(acceptedAt) || acceptedAt <= 0) return undefined;
  const row = readSettledPublicLikeLedger396(uid, now).rows[id];
  return row && row.at >= acceptedAt ? row.likeCount : undefined;
};

export const rememberSettledExplorePublicLikeSignal396 = (
  viewerUid: string,
  trackId: string,
  acceptedAt: number,
  now = Date.now(),
  likeCount?: number,
): void => {
  const uid = normalizeId192(viewerUid, 128);
  const id = normalizeId192(trackId);
  if (!uid || !id || !Number.isSafeInteger(acceptedAt) || acceptedAt <= 0 ||
      typeof window === 'undefined') return;
  const ledger = readSettledPublicLikeLedger396(uid, now);
  const previous = ledger.rows[id];
  if (previous && previous.at > acceptedAt) return;
  ledger.rows[id] = {
    at: acceptedAt,
    checkedAt: now,
    ...(typeof likeCount === 'number' && Number.isSafeInteger(likeCount) && likeCount >= 0
      ? { likeCount } : previous?.at === acceptedAt && previous.likeCount !== undefined
        ? { likeCount: previous.likeCount } : {}),
  };
  const entries = Object.entries(ledger.rows)
    .sort((a, b) => b[1].checkedAt - a[1].checkedAt)
    .slice(0, PUBLIC_LIKE_SIGNAL_MAX_192 * 2);
  try {
    window.localStorage.setItem(PUBLIC_LIKE_SETTLED_ACK_KEY_396,
      JSON.stringify({ viewerUid: uid, rows: Object.fromEntries(entries) }));
  } catch { /* never block public-count updates for diagnostics/cache storage */ }
};

export type ExplorePublicLikeSignalRow192 = {
  trackId: string;
  ownerUid: string;
  at: number;
  settledAfterProjection416?: boolean;
};

export type ExplorePublicLikeManifest416 = {
  schemaVersion: 1;
  windowId: string;
  deadlineAtMs: number;
  digest: string;
  count: number;
  slot: number;
};

export type ExplorePublicLikeSignal192 = {
  version: number;
  at: number;
  actorUid: string;
  rows: ExplorePublicLikeSignalRow192[];
  settledAfterProjection416?: boolean;
  manifest416?: ExplorePublicLikeManifest416;
};

export type ExplorePublicLikeCard192 = {
  trackId: string;
  ownerUid: string;
  likeCount: number;
  updatedAt: number;
};

const normalizeId192 = (value: unknown, max = 512) =>
  String(value || '').trim().slice(0, max);

const normalizeSignal192 = (raw: unknown, includeReleasedRows = false): ExplorePublicLikeSignal192 | null => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const value = raw as Record<string, unknown>;
  const version = Math.floor(Number(value.version || 0));
  const at = Math.floor(Number(value.at || 0));
  const actorUid = normalizeId192(value.actorUid, 128);
  const rawRowsValue = value.rows;
  // Firebase RTDB may materialize numeric child keys as either a dense array
  // or an object. Accept both so a valid public invalidation is never dropped
  // just because of the SDK's array/object reconstruction choice.
  const rawRows = Array.isArray(rawRowsValue)
    ? rawRowsValue
    : rawRowsValue && typeof rawRowsValue === 'object'
      ? Object.values(rawRowsValue as Record<string, unknown>)
      : [];
  if (!Number.isSafeInteger(version) || version <= 0 ||
      !Number.isSafeInteger(at) || at <= 0 || !actorUid) return null;
  const settledAfterProjection416 = includeReleasedRows && value.settledAfterProjection416 === true;
  let manifest416: ExplorePublicLikeManifest416 | undefined;
  const rawManifest = value.manifest416;
  if (includeReleasedRows && rawManifest && typeof rawManifest === 'object' && !Array.isArray(rawManifest)) {
    const item = rawManifest as Record<string, unknown>;
    const windowId = normalizeId192(item.windowId, 64);
    const deadlineAtMs = Math.floor(Number(item.deadlineAtMs || 0));
    const digest = String(item.digest || '').trim().toLowerCase();
    const count = Math.floor(Number(item.count || 0));
    const slot = Math.floor(Number(item.slot ?? -1));
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(windowId) &&
        Number.isSafeInteger(deadlineAtMs) && deadlineAtMs > 0 &&
        /^[0-9a-f]{64}$/.test(digest) &&
        Number.isSafeInteger(count) && count > 256 &&
        Number.isSafeInteger(slot) && slot >= 0 && slot < 8 &&
        Math.floor(deadlineAtMs / 60_000) % 8 === slot) {
      manifest416 = { schemaVersion: 1, windowId, deadlineAtMs, digest, count, slot };
    }
  }
  // 50+ Stage416 items arrive in one atomic snapshot rather than two
  // overwritten notifications. Legacy writers send rows only.
  const extra = value.overflow416;
  const overflowRows = Array.isArray(extra) ? extra
    : extra && typeof extra === 'object'
      ? Object.values(extra as Record<string, unknown>) : [];
  const rows = [...rawRows, ...(includeReleasedRows ? overflowRows : [])]
    .map((row): ExplorePublicLikeSignalRow192 | null => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
      const item = row as Record<string, unknown>;
      const trackId = normalizeId192(item.trackId);
      const ownerUid = normalizeId192(item.ownerUid, 128);
      const rowAt = Math.floor(Number(item.at || 0));
      if (!trackId || !Number.isSafeInteger(rowAt) || rowAt <= 0) return null;
      return { trackId, ownerUid, at: rowAt,
        ...(settledAfterProjection416 ? { settledAfterProjection416: true } : {}) };
    })
    .filter((row): row is ExplorePublicLikeSignalRow192 => Boolean(row))
    .slice(0, includeReleasedRows ? 256 : PUBLIC_LIKE_SIGNAL_MAX_192);
  if (!rows.length && !manifest416) return null;
  return { version, at, actorUid, rows,
    ...(settledAfterProjection416 ? { settledAfterProjection416: true } : {}),
    ...(manifest416 ? { manifest416 } : {}) };
};

export const mergeExplorePublicLikeSignal192 = (
  current: unknown,
  actorUid: string,
  changedRows: Array<{ trackId: string; ownerUid?: string; at?: number }>,
  now = Date.now(),
): ExplorePublicLikeSignal192 | null => {
  const uid = normalizeId192(actorUid, 128);
  if (!uid) return null;
  const incoming = changedRows
    .map((row) => ({
      trackId: normalizeId192(row?.trackId),
      ownerUid: normalizeId192(row?.ownerUid, 128),
      // This timestamp is the durable W1 acceptance boundary, not RTDB publish
      // time. The shared R2 card may settle before this RTDB write completes.
      at: Number.isSafeInteger(Number(row?.at)) && Number(row?.at) > 0
        ? Math.min(Math.floor(now), Math.floor(Number(row.at)))
        : Math.floor(now),
    }))
    .filter((row) => row.trackId);
  if (!incoming.length) return null;

  const previous = normalizeSignal192(current);
  const cutoff = now - PUBLIC_LIKE_SIGNAL_RETENTION_MS_192;
  const byTrack = new Map<string, ExplorePublicLikeSignalRow192>();
  for (const row of previous?.rows || []) {
    if (row.at >= cutoff) byTrack.set(row.trackId, row);
  }
  // Late W1/RTDB retries must not replace a newer accepted-at boundary for
  // the same track. Keep the existing count invalidation token monotonic.
  for (const row of incoming) {
    const retained = byTrack.get(row.trackId);
    if (!retained || row.at >= retained.at) byTrack.set(row.trackId, row);
  }

  const rows = [...byTrack.values()]
    .sort((a, b) => b.at - a.at || a.trackId.localeCompare(b.trackId))
    .slice(0, PUBLIC_LIKE_SIGNAL_MAX_192);
  const version = Math.max(Math.floor(now), (previous?.version || 0) + 1);
  return { version, at: Math.floor(now), actorUid: uid, rows };
};

export const publishExplorePublicLikeInvalidation192 = async (
  actorUid: string,
  rows: Array<{ trackId: string; ownerUid?: string; at?: number }>,
): Promise<void> => {
  const uid = normalizeId192(actorUid, 128);
  const normalized = rows
    .map((row) => ({
      trackId: normalizeId192(row?.trackId),
      ownerUid: normalizeId192(row?.ownerUid, 128),
      at: Number.isSafeInteger(Number(row?.at)) && Number(row?.at) > 0
        ? Math.floor(Number(row.at))
        : Date.now(),
    }))
    .filter((row) => row.trackId)
    .slice(0, PUBLIC_LIKE_SIGNAL_MAX_192);
  if (!uid || !normalized.length) return;

  await runTransaction(
    databaseRef(realtimeDb, PUBLIC_LIKE_SIGNAL_PATH_192),
    (current) => mergeExplorePublicLikeSignal192(current, uid, normalized),
    { applyLocally: false },
  );
};

export const subscribeExplorePublicLikeInvalidation192 = (
  listener: (signal: ExplorePublicLikeSignal192) => void,
): Unsubscribe => {
  let lastVersion = 0;
  let lastManifestDigest416 = '';
  const seenTrackAt = new Map<string, number>();
  return onValue(
    databaseRef(realtimeDb, PUBLIC_LIKE_SIGNAL_PATH_192),
    (snapshot) => {
      const signal = normalizeSignal192(snapshot.val(), true);
      if (!signal || signal.version <= lastVersion) return;
      lastVersion = signal.version;
      if (Date.now() - signal.at > PUBLIC_LIKE_SIGNAL_RETENTION_MS_192) return;

      // 193: publicSync/exploreLike is one merged changed-track bus. actorUid
      // identifies only the latest writer, while rows can still contain changes
      // from other accounts. Ignoring the whole payload when actorUid===me can
      // therefore hide another account's retained row. Public rows never alter
      // personal filled-heart membership, so process unseen rows regardless of
      // the latest writer and dedupe each track by its accepted-at token.
      const freshRows = signal.rows.filter((row) => {
        const previousAt = seenTrackAt.get(row.trackId) || 0;
        if (row.at <= previousAt) return false;
        seenTrackAt.set(row.trackId, row.at);
        while (seenTrackAt.size > 512) {
          const oldest = seenTrackAt.keys().next().value as string | undefined;
          if (!oldest) break;
          seenTrackAt.delete(oldest);
        }
        return true;
      });
      const manifestFresh416 = Boolean(signal.manifest416?.digest) &&
        signal.manifest416?.digest !== lastManifestDigest416;
      if (manifestFresh416) lastManifestDigest416 = signal.manifest416?.digest || '';
      if (!freshRows.length && !manifestFresh416) return;
      listener({ ...signal, rows: freshRows, manifest416: manifestFresh416 ? signal.manifest416 : undefined });
    },
    (error) => console.warn('[192] Public like invalidation unavailable; normal revision path remains active:', error),
  );
};

export const fetchExplorePublicLikeManifestMatches416 = async (
  manifest: ExplorePublicLikeManifest416,
  trackIds: string[],
): Promise<ExplorePublicLikeSignalRow192[]> => {
  const ids = [...new Set(trackIds.map((id) => normalizeId192(id)).filter(Boolean))];
  if (!ids.length) return [];
  const byTrack = new Map<string, ExplorePublicLikeSignalRow192>();
  for (let offset = 0; offset < ids.length; offset += 200) {
    const chunk = ids.slice(offset, offset + 200);
    const response = await fetch(
      `${EXPLORE_API_BASE}${PUBLIC_LIKE_MANIFEST_ROUTE_416}`,
      {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          windowId: manifest.windowId,
          deadlineAtMs: manifest.deadlineAtMs,
          digest: manifest.digest,
          count: manifest.count,
          slot: manifest.slot,
          trackIds: chunk,
        }),
      },
    );
    recordCloudflareResponse(response, PUBLIC_LIKE_MANIFEST_ROUTE_416);
    if (!response.ok) throw new Error('Public like manifest unavailable: HTTP ' + response.status);
    const payload = await response.json() as {
      ok?: boolean;
      data?: { rows?: Array<Record<string, unknown>>; windowId?: string;
        deadlineAtMs?: number; digest?: string };
    };
    if (payload?.ok !== true || !Array.isArray(payload?.data?.rows) ||
        payload.data.windowId !== manifest.windowId ||
        Number(payload.data.deadlineAtMs) !== manifest.deadlineAtMs ||
        String(payload.data.digest || '').toLowerCase() !== manifest.digest) {
      throw new Error('Public like manifest response is invalid');
    }
    for (const item of payload.data.rows) {
      const trackId = normalizeId192(item.trackId);
      const ownerUid = normalizeId192(item.ownerUid, 128);
      if (!trackId) continue;
      byTrack.set(trackId, { trackId, ownerUid, at: manifest.deadlineAtMs,
        settledAfterProjection416: true });
    }
  }
  return [...byTrack.values()];
};

export const fetchExplorePublicLikeCards192 = async (
  trackIds: string[],
  signal?: AbortSignal,
): Promise<ExplorePublicLikeCard192[]> => {
  const ids = [...new Set(trackIds.map((id) => normalizeId192(id)).filter(Boolean))]
    .slice(0, PUBLIC_LIKE_SIGNAL_MAX_192);
  if (!ids.length) return [];

  const query = new URLSearchParams({ trackIds: ids.join(',') });
  const response = await fetch(`${EXPLORE_API_BASE}${PUBLIC_LIKE_CARD_ROUTE_192}?${query.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });
  recordCloudflareResponse(response, PUBLIC_LIKE_CARD_ROUTE_192);
  if (!response.ok) throw new Error('Public like cards unavailable: HTTP ' + response.status);
  const payload = await response.json() as {
    ok?: boolean;
    data?: { items?: Array<Record<string, unknown>> };
  };
  if (payload?.ok !== true || !Array.isArray(payload?.data?.items)) {
    throw new Error('Public like card response is invalid');
  }
  return payload.data.items
    .map((item): ExplorePublicLikeCard192 | null => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
      const rawId = item.trackId ?? item.id;
      if (typeof rawId !== 'string') return null;
      const trackId = rawId.trim();
      if (!ids.includes(trackId)) return null;
      const ownerUid = normalizeId192(item.ownerUid, 128);
      const likeCount = item.likeCount;
      if (typeof likeCount !== 'number' || !Number.isSafeInteger(likeCount) || likeCount < 0) return null;
      // Keep the legacy absent timestamp fallback, but do not turn malformed
      // supplied fields into a settled zero or a usable publication clock.
      const rawUpdatedAt = item.updatedAt;
      if (rawUpdatedAt !== undefined &&
          (typeof rawUpdatedAt !== 'number' || !Number.isFinite(rawUpdatedAt) || rawUpdatedAt < 0)) return null;
      const updatedAt = typeof rawUpdatedAt === 'number' ? Math.floor(rawUpdatedAt) : 0;
      return { trackId, ownerUid, likeCount, updatedAt };
    })
    .filter((item): item is ExplorePublicLikeCard192 => Boolean(item));
};
