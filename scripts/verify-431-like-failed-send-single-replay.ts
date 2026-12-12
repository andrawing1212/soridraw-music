import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  EXPLORE_LIKE_REPLAY_MAX_AGE_MS_431,
  classifyExploreLikeSend431,
  exploreLikeSendDueAt431,
  markExploreLikeSendStart431,
  rearmExploreLikeAfterReconnect431,
  decideExploreLikeReplayGuard431,
  firstAttemptReferenceAt431,
} from '../src/services/exploreLikeReplayPolicy431';

const T = 1_800_000_000_000;
const row = (over: Record<string, unknown> = {}) => ({ updatedAt: T, retryCount: 0, ...over }) as Parameters<typeof classifyExploreLikeSend431>[0];

// --- behavior: normal 30s click window is unchanged ---
assert.equal(classifyExploreLikeSend431(row(), T + 1), 'fresh');
assert.equal(exploreLikeSendDueAt431(row()), T + 30_000);

// --- failed send (retryCount 1) gets one replay 30s after the failure ---
const failed = row({ retryCount: 1, canonicalInFlight416: true, attemptAt416: T + 31_000 });
assert.equal(classifyExploreLikeSend431(failed, T + 32_000), 'replay');
assert.equal(exploreLikeSendDueAt431(failed), T + 61_000);

// --- document died before ACK (marker, retryCount 0) is recoverable once ---
const orphan = row({ canonicalInFlight416: true, attemptAt416: T + 30_000 });
assert.equal(classifyExploreLikeSend431(orphan, T + 120_000), 'replay');
// legacy orphan without attemptAt still recovers from updatedAt
assert.equal(classifyExploreLikeSend431(row({ canonicalInFlight416: true }), T + 120_000), 'replay');

// --- the replay is consumed up front: crash/failure afterwards stays parked ---
const started = markExploreLikeSendStart431(failed, T + 62_000);
assert.equal(started.retryCount, 2);
assert.equal(started.canonicalInFlight416, true);
assert.equal(started.attemptAt416, T + 62_000);
assert.equal(classifyExploreLikeSend431(started, T + 500_000), 'parked');
const orphanStarted = markExploreLikeSendStart431(orphan, T + 121_000);
assert.equal(orphanStarted.retryCount, 2);
assert.equal(classifyExploreLikeSend431(orphanStarted, T + 500_000), 'parked');
assert.equal(classifyExploreLikeSend431({ ...started, retryCount: 3 }, T + 500_000), 'parked');
// a fresh send is not marked consumed
assert.equal(markExploreLikeSendStart431(row(), T + 30_000).retryCount, 0);

// --- very old rows are never auto-replayed ---
assert.equal(classifyExploreLikeSend431(
  row({ retryCount: 1, canonicalInFlight416: true, attemptAt416: T }),
  T + EXPLORE_LIKE_REPLAY_MAX_AGE_MS_431 + 1,
), 'parked');

// --- reconnect re-arm: a consumed replay may be re-armed ONCE by a real 'online' ---
const consumed = { ...started, attemptAt416: T + 62_000 };
const rearmed = rearmExploreLikeAfterReconnect431(consumed, T + 200_000);
assert.ok(rearmed, 'consumed row must be re-armable after reconnect');
assert.equal(rearmed!.retryCount, 1);
assert.equal(rearmed!.rearmed431, true);
assert.equal(classifyExploreLikeSend431(rearmed!, T + 200_000), 'replay');
assert.ok(exploreLikeSendDueAt431(rearmed!) <= T + 200_000, 'reconnect replay is due immediately');
// ...and the re-armed replay is consumed again and cannot be re-armed twice
const rearmedStarted = markExploreLikeSendStart431(rearmed!, T + 200_001);
assert.equal(rearmedStarted.retryCount, 2);
assert.equal(classifyExploreLikeSend431(rearmedStarted, T + 900_000), 'parked');
assert.equal(rearmExploreLikeAfterReconnect431(rearmedStarted, T + 900_000), null);
// fresh / unsent rows and very old rows are not re-armed
assert.equal(rearmExploreLikeAfterReconnect431(row(), T + 1), null);
assert.equal(rearmExploreLikeAfterReconnect431(row({ retryCount: 1, canonicalInFlight416: true }), T + 1), null);
assert.equal(rearmExploreLikeAfterReconnect431(
  { ...consumed, attemptAt416: T, firstAttemptAt416: T }, T + EXPLORE_LIKE_REPLAY_MAX_AGE_MS_431 + 1), null);

// --- replay validity window: measured from the FIRST attempt, 10 minutes ---
assert.equal(EXPLORE_LIKE_REPLAY_MAX_AGE_MS_431, 10 * 60_000);
assert.equal(markExploreLikeSendStart431(row(), T + 30_000).firstAttemptAt416, T + 30_000);
const firstMarked = markExploreLikeSendStart431(row(), T + 30_000);
const failedAgain = { ...firstMarked, retryCount: 1, attemptAt416: T + 600_000 };
assert.equal(markExploreLikeSendStart431(failedAgain, T + 700_000).firstAttemptAt416, T + 30_000, 'first attempt time is never overwritten');
assert.equal(firstAttemptReferenceAt431(failedAgain), T + 30_000);
assert.equal(classifyExploreLikeSend431(failedAgain, T + 30_000 + EXPLORE_LIKE_REPLAY_MAX_AGE_MS_431 + 1), 'parked');

// --- stale-replay guard decision table ---
const gRow = { ...row({ retryCount: 1, canonicalInFlight416: true, attemptAt416: T + 60_000, firstAttemptAt416: T + 30_000 }), operationId: 'op-a' };
const g = (over: Record<string, unknown> = {}) => decideExploreLikeReplayGuard431({
  now: T + 100_000, row: gRow, signalState: 'ready', evidenceReadable: true, remote: null, hint: null, ...over,
} as Parameters<typeof decideExploreLikeReplayGuard431>[0]);
assert.equal(g(), 'send');
assert.equal(g({ remote: { at: T + 40_000, liked: false } }), 'discard', 'other device newer than first attempt');
assert.equal(g({ remote: { at: T + 29_000, liked: false } }), 'send', 'older than first attempt is not evidence');
assert.equal(g({ remote: { at: T + 30_000, liked: false } }), 'send', 'same instant is not newer');
assert.equal(g({ hint: { operationId: 'op-b', at: T + 50_000, status: 'pending' } }), 'discard', 'newer remote intent hint');
assert.equal(g({ hint: { operationId: 'op-a', at: T + 50_000, status: 'pending' } }), 'send', 'own hint is not evidence');
assert.equal(g({ hint: { operationId: 'op-b', at: T + 10_000, status: 'pending' } }), 'send');
assert.equal(g({ hint: { operationId: 'op-b', at: T + 50_000, status: 'rejected' } }), 'send');
assert.equal(g({ signalState: 'pending' }), 'defer', 'wait for the first account-signal snapshot');
assert.equal(g({ signalState: 'failed' }), 'park');
assert.equal(g({ evidenceReadable: false }), 'park', 'unreadable evidence is fail-safe');
assert.equal(g({ now: T + 30_000 + EXPLORE_LIKE_REPLAY_MAX_AGE_MS_431 + 1 }), 'park', 'too old');
assert.equal(g({ signalState: 'pending', now: T + 30_000 + EXPLORE_LIKE_REPLAY_MAX_AGE_MS_431 + 1 }), 'park', 'age beats defer');


const svc = readFileSync('src/services/exploreLikeService.ts', 'utf8');
assert.match(svc, /from '\.\/exploreLikeReplayPolicy431'/);
assert.match(svc, /classifyExploreLikeSend431\(row, Date\.now\(\)\)/);
assert.match(svc, /sendClass === 'fresh' \|\| \(sendClass === 'replay' && !inflightByUid\.has\(uid\)\)/);
assert.match(svc, /markExploreLikeSendStart431\(sending416\[row\.trackId\], Date\.now\(\)\)/);
assert.match(svc, /current\.attemptAt416 = Date\.now\(\)/);
assert.match(svc, /exploreLikeSendDueAt431\(row\) > Date\.now\(\)/);
assert.match(svc, /Math\.max\(deadline, replayDeadline431\)/);
// failure must arm the one replay timer (not only success)
assert.ok(!/if \(succeeded && getPendingExploreLikeMutationCount\(uid\) > 0\) schedulePendingFlush/.test(svc),
  'failure path must schedule the single replay');
assert.match(svc, /attemptAt416: Number\(row\.attemptAt416\)/);
// cost guards: no new polling / interval / remote read added by the replay
const policy = readFileSync('src/services/exploreLikeReplayPolicy431.ts', 'utf8');
assert.ok(!/setInterval|fetch\(|onValue|requestExploreLike/.test(policy), 'policy must stay pure/local');
// replay still goes through the same stable operationId batch request
assert.match(svc, /operationId: pending\.operationId,\n\s+expectedRevision: pending\.expectedRevision \?\? 0/);
// offline is not a server failure: skip BEFORE the send marker is persisted
const offlineIdx = svc.indexOf('navigator.onLine === false) return;');
assert.ok(offlineIdx > 0, 'offline skip missing');
assert.ok(offlineIdx < svc.indexOf('markExploreLikeSendStart431(sending416'), 'offline skip must precede the send marker');
// reconnect re-arm under the same Web Lock as the sender, no polling added
assert.match(svc, /window\.addEventListener\('online', \(\) => \{\n\s+const user = auth\.currentUser;/);
assert.match(svc, /navigator\.locks\.request\('soridraw:explore-like-flush:' \+ user\.uid, rearm\)/);
assert.match(svc, /rearmExploreLikeAfterReconnect431\(row, Date\.now\(\)\)/);
// restart on any page: sign-in re-arms the existing local timer (no remote read)
assert.match(svc, /if \(user\) \{\n\s+installLikeOutboxRecovery431\(\);\n\s+schedulePendingFlush\(user\);/);
assert.match(svc, /rearmed431: true as const/);
// cross-tab: single sender still serialized by the existing Web Lock + durable re-read
assert.match(svc, /navigator\.locks\.request\('soridraw:explore-like-flush:' \+ user\.uid, run\)/);
const recoverySrc = svc.slice(svc.indexOf('const installLikeOutboxRecovery431'), svc.indexOf('onAuthStateChanged(auth, (user) => {'));
assert.ok(recoverySrc.length > 200 && !/setInterval|setTimeout|fetch\(|requestExploreLike/.test(recoverySrc), 'recovery must stay local/no polling');
// stale-replay guard wiring (service)
assert.match(svc, /const guardLikeReplayRows431 = /);
assert.match(svc, /const ordered = guardLikeReplayRows431\(uid, orderedCandidates431\);/);
assert.match(svc, /decideExploreLikeReplayGuard431\(\{/);
assert.match(svc, /recordRemoteEvidence431\(uid, signal\);/);
assert.match(svc, /ownPublishedSignalVersions431\.add\(uid \+ ':' \+ version\)/);
assert.match(svc, /likeSignalState431\.set\(uid, 'ready'\)/);
assert.match(svc, /likeSignalState431\.set\(uid, 'failed'\)/);
assert.match(svc, /firstAttemptAt416: Number\(row\.firstAttemptAt416\)/);
// a discard may only delete the exact replayed operation (never a newer click)
assert.match(svc, /current\?\.operationId !== row\.operationId \|\| current\.updatedAt !== row\.updatedAt\) continue;/);
// the guard adds no listener / poll / remote request
const guardSrc = svc.slice(svc.indexOf('const guardLikeReplayRows431'), svc.indexOf('const flushPendingLikesUnlocked416'));
assert.ok(guardSrc.length > 500 && !/setInterval|setTimeout|fetch\(|requestExploreLike|onValue\(/.test(guardSrc), 'guard stays local');
console.log('verify-431 like failed-send single replay: PASS');
