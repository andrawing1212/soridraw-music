import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  EXPLORE_LIKE_REPLAY_MAX_AGE_MS_431,
  classifyExploreLikeSend431,
  exploreLikeSendDueAt431,
  markExploreLikeSendStart431,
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

// --- wiring: reverting the service integration must FAIL this test ---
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
console.log('verify-431 like failed-send single replay: PASS');
