// Stage413 portable first-send boundary for the existing APP426 / 431 outbox.
// Source-only until the owning Explore service imports it. No listeners,
// network calls, cache writes, server protocol or normal 30s timer changes.
//
// The caller owns UID/auth, Web Lock, request body, durable read-back and the
// fetch-ambiguity marker. A page-exit event may attempt only a *new explicit*
// click from this document, never a prefetch replay or an ambiguous request.
export type ExploreLikeExitRow413 = {
  trackId: string;
  operationId?: string;
  updatedAt: number;
  queuedAt?: number;
  retryCount: number;
  baseLiked: boolean;
  desiredLiked: boolean;
  privatePredecessorUncertain416?: true;
  canonicalInFlight416?: true;
  sendPhase431?: 'prefetch' | 'ambiguous';
  ambiguousAt431?: number;
};

export type ExploreLikeExitOutbox413 = Record<string, ExploreLikeExitRow413>;

const operationId413 = (id: unknown): id is string =>
  typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id);

export const selectExploreLikeExitFirstSend413 = ({
  uid, activeUid, outbox, explicitOperations, limit = 50,
}: {
  uid: string;
  activeUid: string;
  outbox: ExploreLikeExitOutbox413 | null | undefined;
  // Recorded ONLY after setExploreTrackLike's exact durable click read-back.
  // Scoped to the current document and UID; not reconstructed from old outbox.
  explicitOperations: Readonly<Record<string, string>>;
  limit?: number;
}): ExploreLikeExitRow413[] => {
  if (!uid || uid !== activeUid || !outbox || !explicitOperations ||
      !Number.isSafeInteger(limit) || limit < 1 || limit > 50) return [];
  return Object.entries(outbox)
    .filter(([key, row]) => Boolean(row && key === row.trackId &&
      operationId413(row.operationId) &&
      explicitOperations[key] === row.operationId &&
      Number.isSafeInteger(row.updatedAt) && row.updatedAt > 0 &&
      row.retryCount === 0 && row.canonicalInFlight416 !== true &&
      row.sendPhase431 === undefined &&
      typeof row.baseLiked === 'boolean' && typeof row.desiredLiked === 'boolean' &&
      // Only skip a proven net-zero. An uncertain private predecessor is NOT
      // proof that an unlike/like was redundant.
      (row.baseLiked !== row.desiredLiked || row.privatePredecessorUncertain416 === true)))
    .map(([, row]) => row)
    .sort((a, b) => (a.queuedAt || a.updatedAt) - (b.queuedAt || b.updatedAt) ||
      a.trackId.localeCompare(b.trackId))
    .slice(0, limit);
};

// Called after the existing 431 handler has synchronously persisted its
// 'ambiguous' marker BEFORE fetch(). A missing/replaced row is NOT proof of
// ownership: reject the whole captured body, rather than sending old intent.
// This boundary alone is not a cross-tab CAS; caller still needs the Web Lock.
export const ownsExploreLikeMarkedFetch413 = (
  sent: readonly ExploreLikeExitRow413[],
  durable: ExploreLikeExitOutbox413 | null | undefined,
): boolean => Boolean(durable && sent.length > 0 && sent.length <= 50 &&
  new Set(sent.map(row => row.trackId)).size === sent.length &&
  sent.every(row => {
    const current = durable[row.trackId];
    return Boolean(current && operationId413(row.operationId) &&
      current.trackId === row.trackId &&
      current.operationId === row.operationId &&
      current.updatedAt === row.updatedAt &&
      current.desiredLiked === row.desiredLiked &&
      current.canonicalInFlight416 === true &&
      current.sendPhase431 === 'ambiguous' &&
      Number.isSafeInteger(current.ambiguousAt431) &&
      Number(current.ambiguousAt431) > 0);
  }));
