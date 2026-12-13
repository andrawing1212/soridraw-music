// Explore like outbox: reduced-safety replay (APP424 candidate).
//
// The active server batch route (069 queue intake) has NO operationId dedupe
// and takes the latest-RECEIVED intent per (user, track). Replaying a request
// that may already have reached the server can therefore overwrite another
// device's newer, opposite change. So an automatic replay is allowed ONLY when
// it is proven that the POST never left the client:
//
//   phase 'prefetch'  : the send marker is persisted, the HTTP request was NOT
//                       issued yet (auth/App Check preflight, or the document
//                       died before fetch). POST count == 0 for this operation.
//                       -> one bounded replay is safe (existing 30s / one
//                          reconnect re-arm, same operationId).
//   phase 'ambiguous' : persisted synchronously immediately before the fetch call.
//                       After that point a transport error, HTTP error, bad
//                       JSON, lost response or a dead document can ALL hide a
//                       request the server already queued. -> never replayed,
//                       re-armed, ACKed or deleted automatically (parked).
//
// Rows written by the previous app version carry a send marker without a
// phase. They cannot prove POST 0, so they are treated as ambiguous. The row
// itself is never deleted; only a new explicit click (new operationId) or an
// exact-operationId server ACK resolves it.
//
// While a row is ambiguous, "unresolved" must not mask a later CONFIRMED
// observation (account signal / queue-empty canonical read) of the same track:
// the observation is stored on the exact row (so it can only apply to that
// operationId), the display follows it, and the row is still kept.

export const EXPLORE_LIKE_REPLAY_DELAY_MS_431 = 30_000;
export const EXPLORE_LIKE_REPLAY_MAX_AGE_MS_431 = 7 * 24 * 60 * 60_000;
export const EXPLORE_LIKE_REPLAY_CONSUMED_RETRY_COUNT_431 = 2;

export type ExploreLikeSendPhase431 = 'prefetch' | 'ambiguous';

export type ExploreLikeConfirmedObservation431 = {
  liked: boolean;
  likeCount?: number;
  source: 'signal' | 'canonical';
  observedAt: number;
  acceptedAtPublicClock420?: number; // receipt clock of the admitted signal, to reject older receipts
};

export type ExploreLikeReplayRow431 = {
  updatedAt: number;
  retryCount: number;
  canonicalInFlight416?: true;
  attemptAt416?: number;
  rearmed431?: true;
  sendPhase431?: ExploreLikeSendPhase431;
  ambiguousAt431?: number;
  confirmedObservation431?: ExploreLikeConfirmedObservation431;
};

export type ExploreLikeSendClass431 = 'fresh' | 'replay' | 'parked';

const attemptReferenceAt431 = (row: ExploreLikeReplayRow431): number =>
  Math.max(row.updatedAt || 0, row.attemptAt416 || 0);

// A send marker without a provable 'prefetch' phase may have reached the server.
export const isExploreLikeAmbiguous431 = (row: ExploreLikeReplayRow431): boolean =>
  row.canonicalInFlight416 === true && row.sendPhase431 !== 'prefetch';

export const classifyExploreLikeSend431 = (
  row: ExploreLikeReplayRow431,
  now: number,
): ExploreLikeSendClass431 => {
  const retryCount = row.retryCount || 0;
  if (retryCount === 0 && !row.canonicalInFlight416) return 'fresh';
  // Ambiguous (post-fetch / legacy marker): never an automatic replay.
  if (isExploreLikeAmbiguous431(row)) return 'parked';
  // Proven POST 0 (prefetch): retryCount 0 + marker = died/failed before the
  // request; retryCount 1 = one failed preflight. >=2 already consumed.
  if (row.canonicalInFlight416 === true && retryCount <= 1 &&
      now - attemptReferenceAt431(row) <= EXPLORE_LIKE_REPLAY_MAX_AGE_MS_431) return 'replay';
  return 'parked';
};

export const exploreLikeSendDueAt431 = (row: ExploreLikeReplayRow431): number => {
  const retryCount = row.retryCount || 0;
  return (retryCount === 0 && !row.canonicalInFlight416
    ? row.updatedAt || 0
    : attemptReferenceAt431(row)) + EXPLORE_LIKE_REPLAY_DELAY_MS_431;
};

// Mark a row as about to be sent (BEFORE the auth preflight). A replay consumes
// its single allowance up front so a crash during the replay cannot cause
// another one. The phase stays 'prefetch' until markExploreLikeFetchStart431.
export const markExploreLikeSendStart431 = <T extends ExploreLikeReplayRow431>(
  row: T,
  now: number,
): T => ({
  ...row,
  canonicalInFlight416: true as const,
  attemptAt416: now,
  sendPhase431: 'prefetch' as const,
  ...(classifyExploreLikeSend431(row, now) === 'replay'
    ? { retryCount: Math.max(EXPLORE_LIKE_REPLAY_CONSUMED_RETRY_COUNT_431, row.retryCount || 0) }
    : {}),
});

// Persisted synchronously right before the fetch call: from here on the request may
// reach the server, so the operation is ambiguous.
export const markExploreLikeFetchStart431 = <T extends ExploreLikeReplayRow431>(
  row: T,
  now: number,
): T => ({
  ...row,
  canonicalInFlight416: true as const,
  sendPhase431: 'ambiguous' as const,
  ambiguousAt431: row.ambiguousAt431 || now,
});

// An 'online' transition after the single replay was consumed by PRE-FETCH
// failures (e.g. auth preflight failed while the connection was dead) may
// re-arm the SAME operation exactly once more. Ambiguous rows are never
// re-armed: a reconnect is not proof that the earlier POST did not land.
export const rearmExploreLikeAfterReconnect431 = <T extends ExploreLikeReplayRow431>(
  row: T,
  now: number,
): T | null => {
  if (row.canonicalInFlight416 !== true || row.sendPhase431 !== 'prefetch' ||
      (row.retryCount || 0) < EXPLORE_LIKE_REPLAY_CONSUMED_RETRY_COUNT_431 ||
      row.rearmed431 === true ||
      now - attemptReferenceAt431(row) > EXPLORE_LIKE_REPLAY_MAX_AGE_MS_431) return null;
  return { ...row, retryCount: 1, rearmed431: true as const, attemptAt416: now - EXPLORE_LIKE_REPLAY_DELAY_MS_431 };
};

// The row may take a confirmed observation only after it became ambiguous
// (the request could have been received) and strictly after the evidence
// point: the first fetch start (or, for legacy rows, the last attempt).
// The observation never changes the send class and never deletes or ACKs the
// row; it only stops the unresolved row from masking confirmed state.
export const canRecordExploreLikeObservation431 = (
  row: ExploreLikeReplayRow431 | undefined,
  evidenceAt: number,
): boolean => Boolean(row && isExploreLikeAmbiguous431(row) &&
  Number.isFinite(evidenceAt) &&
  evidenceAt > (row.ambiguousAt431 || Math.max(row.updatedAt || 0, row.attemptAt416 || 0)));

export const readExploreLikeConfirmedObservation431 = (
  row: ExploreLikeReplayRow431 | undefined,
): ExploreLikeConfirmedObservation431 | undefined =>
  row && isExploreLikeAmbiguous431(row) ? row.confirmedObservation431 : undefined;

// Admission of a SIGNAL as a confirmed observation. It mirrors the existing
// personal-receipt guards of the signal loop (stale / newer-lock / expired /
// provisional count) and ADDS the prior observation of the same row, so a
// rejected receipt can never mutate an already admitted observation. The
// caller records the result only when it is non-null; null = keep the prior
// observation untouched (and apply nothing for this parked track).
export const admitExploreLikeSignalObservation431 = (input: {
  row: ExploreLikeReplayRow431 | undefined;
  liked: boolean;
  likeCount?: number;
  receiptClock?: number;
  staleByLock: boolean;
  newerLock: boolean;
  expiredReceipt: boolean;
  countProvable: boolean;
  now: number;
}): ExploreLikeConfirmedObservation431 | null => {
  if (input.staleByLock || input.newerLock || input.expiredReceipt) return null;
  const prior = readExploreLikeConfirmedObservation431(input.row);
  if (prior) {
    // An existing observation (canonical proof or clocked receipt) is only
    // replaced by a receipt whose ORDER is proven: a missing / malformed /
    // incomparable receipt clock proves nothing, however new its publish
    // version looks. The first observation stays admissible without a clock.
    if (input.receiptClock === undefined) return null;
    const priorClock = prior.acceptedAtPublicClock420 ?? prior.observedAt;
    if (priorClock > input.receiptClock) return null;
  }
  const count = input.likeCount;
  return {
    liked: input.liked, source: 'signal', observedAt: input.now,
    ...(input.receiptClock !== undefined ? { acceptedAtPublicClock420: input.receiptClock } : {}),
    // An unproven provisional / already-settled count is never copied as exact.
    ...(input.countProvable && Number.isSafeInteger(count) && Number(count) >= 0 ? { likeCount: Number(count) } : {}),
  };
};

// A canonical settlement proof may replace an observation only if its request
// started AFTER the observation was recorded (otherwise it can be older).
export const canReplaceExploreLikeObservation431 = (
  row: ExploreLikeReplayRow431 | undefined,
  requestStartedAt: number,
): boolean => {
  const prior = readExploreLikeConfirmedObservation431(row);
  return !prior || requestStartedAt > Math.max(prior.observedAt, prior.acceptedAtPublicClock420 ?? 0);
};
