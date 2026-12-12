// Explore like outbox: bounded single replay of a failed / orphaned send.
//
// A like batch that failed (network drop, timeout) or whose document died
// between the persisted send marker and the ACK used to stay parked forever
// until the same track was clicked again, so the heart never reached the
// server (PC<->mobile / other accounts never converged). The server contract
// (like-d1only-171) keeps operationId stable across retries: a duplicate is W0
// and a newer canonical revision wins via revision-conflict, so replaying the
// SAME operation once is not a stale overwrite. The replay is consumed by
// setting retryCount>=2 before the request; there is no polling and no loop.

export const EXPLORE_LIKE_REPLAY_DELAY_MS_431 = 30_000;
// A replay is only meaningful shortly after the FIRST attempt: later, the first
// attempt may have reached the server and another device may have changed the
// track without this device observing it. Beyond this window the row is parked
// (kept, never auto-sent) instead of risking a stale overwrite.
export const EXPLORE_LIKE_REPLAY_MAX_AGE_MS_431 = 10 * 60_000;
export const EXPLORE_LIKE_REPLAY_CONSUMED_RETRY_COUNT_431 = 2;

export type ExploreLikeReplayRow431 = {
  updatedAt: number;
  retryCount: number;
  canonicalInFlight416?: true;
  attemptAt416?: number;
  firstAttemptAt416?: number;
  rearmed431?: true;
};

export type ExploreLikeSendClass431 = 'fresh' | 'replay' | 'parked';

const attemptReferenceAt431 = (row: ExploreLikeReplayRow431): number =>
  Math.max(row.updatedAt || 0, row.attemptAt416 || 0);

// When the FIRST send of this operation started (it may have reached the server).
// Legacy rows without the field fall back to the latest known attempt.
export const firstAttemptReferenceAt431 = (row: ExploreLikeReplayRow431): number =>
  row.firstAttemptAt416 || attemptReferenceAt431(row);

export const classifyExploreLikeSend431 = (
  row: ExploreLikeReplayRow431,
  now: number,
): ExploreLikeSendClass431 => {
  const retryCount = row.retryCount || 0;
  if (retryCount === 0 && !row.canonicalInFlight416) return 'fresh';
  // retryCount 0 + marker = sender died before the ACK; retryCount 1 = one
  // failed response. Anything >=2 already consumed its single replay.
  if (row.canonicalInFlight416 === true && retryCount <= 1 &&
      now - firstAttemptReferenceAt431(row) <= EXPLORE_LIKE_REPLAY_MAX_AGE_MS_431) return 'replay';
  return 'parked';
};

export const exploreLikeSendDueAt431 = (row: ExploreLikeReplayRow431): number => {
  const retryCount = row.retryCount || 0;
  return (retryCount === 0 && !row.canonicalInFlight416
    ? row.updatedAt || 0
    : attemptReferenceAt431(row)) + EXPLORE_LIKE_REPLAY_DELAY_MS_431;
};

// Mark a row as about to be sent. A replay consumes its single allowance up
// front so a crash during the replay cannot cause another one.
export const markExploreLikeSendStart431 = <T extends ExploreLikeReplayRow431>(
  row: T,
  now: number,
): T => ({
  ...row,
  canonicalInFlight416: true as const,
  attemptAt416: now,
  firstAttemptAt416: row.firstAttemptAt416 || now,
  ...(classifyExploreLikeSend431(row, now) === 'replay'
    ? { retryCount: Math.max(EXPLORE_LIKE_REPLAY_CONSUMED_RETRY_COUNT_431, row.retryCount || 0) }
    : {}),
});

// An 'online' transition after the single replay was consumed (e.g. the
// connection was dead although navigator.onLine said otherwise) may re-arm the
// SAME operation exactly once more. Bounded: at most original + replay + one
// reconnect replay, all idempotent by operationId (duplicate is W0).
export const rearmExploreLikeAfterReconnect431 = <T extends ExploreLikeReplayRow431>(
  row: T,
  now: number,
): T | null => {
  if (row.canonicalInFlight416 !== true || (row.retryCount || 0) < EXPLORE_LIKE_REPLAY_CONSUMED_RETRY_COUNT_431 ||
      row.rearmed431 === true ||
      now - firstAttemptReferenceAt431(row) > EXPLORE_LIKE_REPLAY_MAX_AGE_MS_431) return null;
  return { ...row, retryCount: 1, rearmed431: true as const, attemptAt416: now - EXPLORE_LIKE_REPLAY_DELAY_MS_431 };
};

// ---- stale-replay guard (applies ONLY to rows classified 'replay') ----------
// The batch route has no server-side operationId/revision dedupe, so a replay is
// a plain "latest intent wins" write. Before spending it, use only state this
// device already holds (the existing RTDB signal observations and 416 intent
// hints; no new listener, poll or request) to see whether another device made
// the track newer than this operation's first attempt.
export type ExploreLikeReplaySignalState431 = 'pending' | 'ready' | 'failed';
export type ExploreLikeReplayGuardInput431 = {
  now: number;
  row: ExploreLikeReplayRow431 & { operationId?: string };
  signalState: ExploreLikeReplaySignalState431;
  // false = the persisted remote-evidence record could not be read
  evidenceReadable: boolean;
  remote: { at: number; liked: boolean } | null;
  hint: { operationId: string; at: number; status: string } | null;
};
export type ExploreLikeReplayGuardDecision431 = 'send' | 'discard' | 'defer' | 'park';

export const decideExploreLikeReplayGuard431 = (
  input: ExploreLikeReplayGuardInput431,
): ExploreLikeReplayGuardDecision431 => {
  const { now, row } = input;
  const firstAt = firstAttemptReferenceAt431(row);
  if (now - firstAt > EXPLORE_LIKE_REPLAY_MAX_AGE_MS_431) return 'park';
  // Cannot tell whether the account changed meanwhile -> keep the existing
  // fail-safe (no automatic send; the row stays for an explicit new click).
  if (input.signalState === 'failed' || !input.evidenceReadable) return 'park';
  // Do not decide before the existing account signal delivered its first
  // snapshot (retained last change); the listener re-arms the timer then.
  if (input.signalState === 'pending') return 'defer';
  if (input.remote && input.remote.at > firstAt) return 'discard';
  if (input.hint && input.hint.operationId !== row.operationId && input.hint.at > firstAt &&
      (input.hint.status === 'pending' || input.hint.status === 'accepted')) return 'discard';
  return 'send';
};
