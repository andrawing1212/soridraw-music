import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  EXPLORE_LIKE_REPLAY_MAX_AGE_MS_431,
  admitExploreLikeSignalObservation431,
  canRecordExploreLikeObservation431,
  canReplaceExploreLikeObservation431,
  classifyExploreLikeSend431,
  exploreLikeSendDueAt431,
  markExploreLikeFetchStart431,
  markExploreLikeSendStart431,
  readExploreLikeConfirmedObservation431,
  rearmExploreLikeAfterReconnect431,
} from '../src/services/exploreLikeReplayPolicy431';

const T = 1_800_000_000_000;
const row = (over: Record<string, unknown> = {}) => ({ updatedAt: T, retryCount: 0, ...over }) as Parameters<typeof classifyExploreLikeSend431>[0];

// --- behavior: normal 30s click window is unchanged ---
assert.equal(classifyExploreLikeSend431(row(), T + 1), 'fresh');
assert.equal(exploreLikeSendDueAt431(row()), T + 30_000);

// --- APP424: only a failure BEFORE fetch (phase 'prefetch', POST 0) is replayable ---
const prefetchFailed = row({ retryCount: 1, canonicalInFlight416: true, attemptAt416: T + 31_000, sendPhase431: 'prefetch' });
assert.equal(classifyExploreLikeSend431(prefetchFailed, T + 32_000), 'replay');
assert.equal(exploreLikeSendDueAt431(prefetchFailed), T + 61_000);
const prefetchOrphan = row({ canonicalInFlight416: true, attemptAt416: T + 30_000, sendPhase431: 'prefetch' });
assert.equal(classifyExploreLikeSend431(prefetchOrphan, T + 120_000), 'replay', 'died during auth preflight = POST 0');

// --- after fetch the request may have reached the server: NEVER replayed ---
const ambiguousFailed = row({ retryCount: 1, canonicalInFlight416: true, attemptAt416: T + 31_000, sendPhase431: 'ambiguous' });
assert.equal(classifyExploreLikeSend431(ambiguousFailed, T + 32_000), 'parked');
const ambiguousOrphan = row({ canonicalInFlight416: true, attemptAt416: T + 30_000, sendPhase431: 'ambiguous' });
assert.equal(classifyExploreLikeSend431(ambiguousOrphan, T + 120_000), 'parked');
// legacy marker rows (previous app version, no phase) cannot prove POST 0
assert.equal(classifyExploreLikeSend431(row({ canonicalInFlight416: true }), T + 120_000), 'parked');
assert.equal(classifyExploreLikeSend431(row({ retryCount: 1, canonicalInFlight416: true, attemptAt416: T + 31_000 }), T + 40_000), 'parked');

// --- send start keeps the phase 'prefetch'; fetch start flips it to 'ambiguous' ---
const started = markExploreLikeSendStart431(prefetchFailed, T + 62_000);
assert.equal(started.retryCount, 2, 'the single replay is consumed up front');
assert.equal(started.sendPhase431, 'prefetch');
assert.equal(classifyExploreLikeSend431(started, T + 500_000), 'parked');
const sendingFresh = markExploreLikeSendStart431(row(), T + 30_000);
assert.equal(sendingFresh.retryCount, 0, 'a fresh send is not marked consumed');
assert.equal(sendingFresh.sendPhase431, 'prefetch');
const fetched = markExploreLikeFetchStart431(sendingFresh, T + 30_100);
assert.equal(fetched.sendPhase431, 'ambiguous');
assert.equal(fetched.ambiguousAt431, T + 30_100);
assert.equal(markExploreLikeFetchStart431(fetched, T + 99_999).ambiguousAt431, T + 30_100, 'first fetch time is never overwritten');
assert.equal(classifyExploreLikeSend431({ ...fetched, retryCount: 1, attemptAt416: T + 40_000 }, T + 41_000), 'parked');

// --- very old prefetch rows are never auto-replayed ---
assert.equal(classifyExploreLikeSend431(
  row({ retryCount: 1, canonicalInFlight416: true, attemptAt416: T, sendPhase431: 'prefetch' }),
  T + EXPLORE_LIKE_REPLAY_MAX_AGE_MS_431 + 1,
), 'parked');

// --- reconnect re-arm: only a PREFETCH-consumed replay may be re-armed ONCE ---
const consumed = { ...started, attemptAt416: T + 62_000 };
const rearmed = rearmExploreLikeAfterReconnect431(consumed, T + 200_000);
assert.ok(rearmed, 'consumed pre-fetch row must be re-armable after reconnect');
assert.equal(rearmed!.retryCount, 1);
assert.equal(rearmed!.rearmed431, true);
assert.equal(rearmed!.sendPhase431, 'prefetch');
assert.equal(classifyExploreLikeSend431(rearmed!, T + 200_000), 'replay');
assert.ok(exploreLikeSendDueAt431(rearmed!) <= T + 200_000, 'reconnect replay is due immediately');
const rearmedStarted = markExploreLikeSendStart431(rearmed!, T + 200_001);
assert.equal(rearmedStarted.retryCount, 2);
assert.equal(classifyExploreLikeSend431(rearmedStarted, T + 900_000), 'parked');
assert.equal(rearmExploreLikeAfterReconnect431(rearmedStarted, T + 900_000), null);
// ambiguous / legacy / fresh / very old rows are never re-armed by a reconnect
assert.equal(rearmExploreLikeAfterReconnect431({ ...consumed, sendPhase431: 'ambiguous' }, T + 200_000), null);
assert.equal(rearmExploreLikeAfterReconnect431({ ...consumed, sendPhase431: undefined }, T + 200_000), null);
assert.equal(rearmExploreLikeAfterReconnect431(row(), T + 1), null);
assert.equal(rearmExploreLikeAfterReconnect431(row({ retryCount: 1, canonicalInFlight416: true, sendPhase431: 'prefetch' }), T + 1), null);
assert.equal(rearmExploreLikeAfterReconnect431(
  { ...consumed, attemptAt416: T }, T + EXPLORE_LIKE_REPLAY_MAX_AGE_MS_431 + 1), null);

// --- unresolved vs confirmed: an observation attaches only to an ambiguous row, strictly after its first fetch ---
const amb = { ...fetched, retryCount: 1, attemptAt416: T + 60_000 };
assert.equal(canRecordExploreLikeObservation431(amb, T + 30_100), false, 'not later than the first fetch');
assert.equal(canRecordExploreLikeObservation431(amb, T + 30_101), true);
assert.equal(canRecordExploreLikeObservation431(prefetchFailed, T + 900_000), false, 'POST-0 rows keep the unsent-click rule');
assert.equal(canRecordExploreLikeObservation431(row(), T + 900_000), false, 'fresh rows keep the unsent-click rule');
assert.equal(canRecordExploreLikeObservation431(undefined, T + 900_000), false);
assert.equal(canRecordExploreLikeObservation431({ ...amb, ambiguousAt431: undefined, attemptAt416: T + 60_000 }, T + 59_000), false, 'legacy: after last attempt');
const observed = { ...amb, confirmedObservation431: { liked: false, likeCount: 4, source: 'signal' as const, observedAt: T + 90_000 } };
assert.deepEqual(readExploreLikeConfirmedObservation431(observed), observed.confirmedObservation431);
assert.equal(readExploreLikeConfirmedObservation431(amb), undefined, 'no observation = unresolved');
assert.equal(readExploreLikeConfirmedObservation431({ ...observed, sendPhase431: 'prefetch' }), undefined);
assert.equal(classifyExploreLikeSend431(observed, T + 900_000), 'parked', 'an observation never makes the row replayable');

// --- admission: a REJECTED receipt never mutates an existing observation (LEAD-2 counterexample) ---
const base = { row: observed, liked: false, likeCount: 0, staleByLock: false, newerLock: false, expiredReceipt: false, countProvable: true, now: T + 100_000 };
// prior observation (observedAt T+90_000, no clock) vs older receipt clock 1500-style => rejected
assert.equal(admitExploreLikeSignalObservation431({ ...base, receiptClock: T + 50_000 }), null, 'older than prior observation');
assert.equal(admitExploreLikeSignalObservation431({ ...base, receiptClock: T + 95_000 })!.liked, false, 'newer receipt admitted');
assert.equal(admitExploreLikeSignalObservation431({ ...base, receiptClock: T + 95_000, staleByLock: true }), null);
assert.equal(admitExploreLikeSignalObservation431({ ...base, receiptClock: T + 95_000, newerLock: true }), null);
assert.equal(admitExploreLikeSignalObservation431({ ...base, receiptClock: T + 95_000, expiredReceipt: true }), null);
const withClock = { ...observed, confirmedObservation431: { ...observed.confirmedObservation431, acceptedAtPublicClock420: T + 120_000 } };
assert.equal(admitExploreLikeSignalObservation431({ ...base, row: withClock, receiptClock: T + 119_000 }), null, 'older clock than prior receipt clock');
assert.ok(admitExploreLikeSignalObservation431({ ...base, row: withClock, receiptClock: T + 121_000 }));
// provisional / settled count is never copied as exact; boolean still admitted
const noCount = admitExploreLikeSignalObservation431({ ...base, likeCount: 7, countProvable: false, receiptClock: T + 95_000 })!;
assert.equal(noCount.likeCount, undefined);
assert.equal(admitExploreLikeSignalObservation431({ ...base, likeCount: 7, receiptClock: T + 95_000 })!.likeCount, 7);
assert.equal(admitExploreLikeSignalObservation431({ ...base, row: amb, likeCount: 7 })!.acceptedAtPublicClock420, undefined);
// a prior observation is never replaced by a receipt whose order is unproven (no / malformed clock)
assert.equal(admitExploreLikeSignalObservation431({ ...base }), null, 'prior + clockless => preserved');
assert.equal(admitExploreLikeSignalObservation431({ ...base, row: withClock }), null, 'prior clocked + clockless => preserved');
assert.ok(admitExploreLikeSignalObservation431({ ...base, row: amb, likeCount: 3 }), 'first observation may be clockless');
assert.equal(canReplaceExploreLikeObservation431(withClock, T + 120_000), false, 'proof must start after the prior receipt clock too');
assert.equal(canReplaceExploreLikeObservation431(withClock, T + 120_001), true);
// a canonical proof that started before the prior observation cannot replace it
assert.equal(canReplaceExploreLikeObservation431(observed, T + 90_000), false);
assert.equal(canReplaceExploreLikeObservation431(observed, T + 90_001), true);
assert.equal(canReplaceExploreLikeObservation431(amb, T), true);

// --- wiring: reverting the service integration must FAIL this test ---
const svc = readFileSync('src/services/exploreLikeService.ts', 'utf8');
assert.match(svc, /from '\.\/exploreLikeReplayPolicy431'/);
assert.match(svc, /classifyExploreLikeSend431\(row, Date\.now\(\)\)/);
assert.match(svc, /sendClass === 'fresh' \|\| \(sendClass === 'replay' && !inflightByUid\.has\(uid\)\)/);
// APP424: pre-fetch vs post-fetch boundary
assert.match(svc, /const markPreFetchFailure431 = /);
assert.match(svc, /authHeaders = await buildAuthHeaders\(user\);\n\s+\/\/ Runs synchronously right before fetch\(\); a throw here means fetch was NOT called\.\n(?:\s+\/\/[^\n]*\n)*\s+const rebuilt = beforeFetch\?\.\(\);\n\s+if \(typeof rebuilt === 'string'\) finalBody = rebuilt;\n\s+\} catch \(error\) \{ throw markPreFetchFailure431\(error\); \}/);
assert.match(svc, /markExploreLikeFetchStart431\(rows\[sent\.trackId\], startedAt\)/);
assert.match(svc, /const preFetch431 = isPreFetchFailure431\(reason\);/);
assert.match(svc, /preFetch431 \? current : markExploreLikeFetchStart431\(current, Date\.now\(\)\)/);
assert.match(svc, /current\.canonicalInFlight416 === true && current\.sendPhase431 === 'prefetch'/);
assert.match(svc, /if \(!ownsExploreLikeMarkedFetch413\(owned, verified\)\)/);
// the ambiguous marker must be persisted BEFORE the fetch call, i.e. inside beforeFetch (after auth, before fetch)
const reqSrc424 = svc.slice(svc.indexOf('const requestExploreLike = async'), svc.indexOf('const normalizeBatchResults'));
assert.ok(reqSrc424.indexOf('beforeFetch?.()') > 0 && reqSrc424.indexOf('beforeFetch?.()') < reqSrc424.indexOf('await fetch('), 'marker hook precedes fetch');
// unresolved must not mask confirmed observations (display readers + signal + settlement)
assert.match(svc, /const visiblePendingRow431 = /);
assert.match(svc, /const pending = visiblePendingRow431\(rows\[id\]\);/);
assert.match(svc, /canRecordExploreLikeObservation431\(pendingRow431, signal\.version\)/);
assert.match(svc, /const pending = visiblePendingRow431\(outbox\[trackId\]\);/);
assert.match(svc, /const pending = visiblePendingRow431\(readLikeOutbox\(uid\)\[trackId\]\);/);
assert.match(svc, /visiblePendingRow431\(outbox\[id\]\)\?\.desiredLiked \?\? unresolved\[id\] \?\? confirmed\.has\(id\)/);
assert.match(svc, /if \(inflightByUid\.has\(uid\) \|\| !canRecordExploreLikeObservation431/);
// admission happens BEFORE the observation is written, and a rejection leaves the row untouched
const sigSrc = svc.slice(svc.indexOf('const applyRemoteLikeSignal127'), svc.indexOf('let activeLikeSignalUid127'));
assert.ok(sigSrc.indexOf('admitExploreLikeSignalObservation431({') > 0 &&
  sigSrc.indexOf('admitExploreLikeSignalObservation431({') < sigSrc.indexOf('confirmedObservation431: admitted431'), 'admit before record');
assert.match(sigSrc, /if \(!admitted431\) continue;/);
assert.ok(!/confirmedObservation431: \{\s*liked: item\.liked/.test(sigSrc), 'no raw observation write');
assert.match(svc, /if \(inflightByUid\.has\(uid\)\) continue;\n\s+if \(!canRecordExploreLikeObservation431\(outbox\[id\], requestedAt424\)\) continue;/);
assert.match(svc, /if \(!canReplaceExploreLikeObservation431\(outbox\[id\], requestedAt424\)\) continue;/);
assert.match(svc, /const observed431 = readExploreLikeConfirmedObservation431\(rows\[id\]\);\n\s+if \(observed431\) return observed431\.liked;/);
assert.match(svc, /const readEffectiveIntentDetail431 = /);
assert.match(svc, /readEffectiveIntentDetail431\(detail\.uid, detail\.trackId\) !== null\) return;/);
assert.match(svc, /observed431\?\.liked \?\? readCanonicalLikeMembership416\(uid, normalizedTrackId\)/);
assert.match(svc, /existing\?\.baseLikeCount \?\? observed431\?\.likeCount \?\?/);
assert.match(svc, /const nextLiked = readExploreLikeConfirmedObservation431\(outbox\[id\]\)\?\.liked \?\?/);
assert.match(svc, /readExploreLikeConfirmedObservation431\(parkedRows424\[id\]\)\?\.liked === false\) continue;/);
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
assert.match(svc, /if \(user\) \{\n\s+installLikeOutboxRecovery431\(\);\n\s+installLikeExitFirstSend413\(\);\n\s+schedulePendingFlush\(user\);/);
assert.match(svc, /rearmed431: true as const/);
// cross-tab: single sender still serialized by the existing Web Lock + durable re-read
assert.match(svc, /navigator\.locks\.request\('soridraw:explore-like-flush:' \+ user\.uid, run\)/);
const recoverySrc = svc.slice(svc.indexOf('const installLikeOutboxRecovery431'), svc.indexOf('onAuthStateChanged(auth, (user) => {'));
assert.ok(recoverySrc.length > 200 && !/setInterval|setTimeout|fetch\(|requestExploreLike/.test(recoverySrc), 'recovery must stay local/no polling');
console.log('verify-431 like failed-send single replay: PASS');
