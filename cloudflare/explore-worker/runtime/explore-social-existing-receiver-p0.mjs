/**
 * Source-only, OFF-by-default compatibility adapter for the EXISTING 416 and 667
 * publication functions. This module has no runtime entrypoint, DB binding,
 * request handler, secret access, or direct writes. It is NOT a canonical
 * per-operation ACK or authorization layer.
 *
 * The trusted caller must invoke exactly the existing 416/667 publisher via
 * the supplied closure; those functions retain their HMAC, marker, actor
 * generation, and RTDB transaction authority. NEVER call a publisher a second
 * time only to create this observation, and never echo a request as an ACK.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEX = /^[a-f0-9]{64}$/;
const sha256 = async text => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(n => n.toString(16).padStart(2, '0')).join('');
const UID = /^[A-Za-z0-9_-]{1,128}$/;
const OPERATION = /^[A-Za-z0-9_-]{16,128}$/;
const STATUS_667 = new Set(['applied', 'duplicate', 'stale']);
const keys = (value, expected) => value && typeof value === 'object' &&
  !Array.isArray(value) && Object.keys(value).sort().join(',') === expected;
const hold = code => { throw new Error(`SOCIAL_P0_${code}`); };
const rawObject = (raw, maxBytes) => {
  if (typeof raw !== 'string' || new TextEncoder().encode(raw).byteLength > maxBytes || !raw) hold('INVALID_PRODUCER_CLAIM');
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) hold('INVALID_PRODUCER_CLAIM');
    return value;
  } catch { return hold('INVALID_PRODUCER_CLAIM'); }
};

/**
 * The closures MUST be a trusted server's *existing* publisher invocation.
 * The real publisher performs the security work. The adapter validates only
 * the result shape/identity and NEVER writes a second RTDB/D1 signal.
 */
export function createExistingSocialReceiverCompatibilityP0({
  invokeVerifiedLike416,
  invokeVerifiedFollow667,
  enabled = false,
}) {
  if (typeof invokeVerifiedLike416 !== 'function' || typeof invokeVerifiedFollow667 !== 'function')
    throw new TypeError('SOCIAL_P0_MISSING_EXISTING_PUBLISHER');

  return Object.freeze({
    async likeWindow416(signedRawClaim) {
      if (!enabled) hold('ADMISSION_OFF');
      const claim = rawObject(signedRawClaim, 512_000);
      if (typeof claim.windowId !== 'string' || !UUID.test(claim.windowId)) hold('INVALID_WINDOW_ID');
      // Exactly one call. Existing publisher owns HMAC, marker reservation,
      // signal transaction, and final checkpoint. Do not publish again.
      const result = await invokeVerifiedLike416(signedRawClaim);
      if (!keys(result, 'count,signalChanged,status,windowId') ||
          result.windowId !== claim.windowId ||
          !['PUBLISHED', 'DUPLICATE', 'STALE'].includes(result.status) ||
          !Number.isSafeInteger(result.count) || result.count < 1 ||
          typeof result.signalChanged !== 'boolean' ||
          (result.status !== 'PUBLISHED' && result.signalChanged)) hold('INVALID_416_WINDOW_RESULT');
      return Object.freeze({
        kind: 'like-window', windowId: result.windowId,
        status: result.status, changedTrackCount: result.count,
        signalChanged: result.signalChanged,
        operationAck: false,
      });
    },
    async followPair667(signedRawClaim) {
      if (!enabled) hold('ADMISSION_OFF');
      const claim = rawObject(signedRawClaim, 2048);
      if (typeof claim.actorUid !== 'string' || !UID.test(claim.actorUid) ||
          typeof claim.targetUid !== 'string' || !UID.test(claim.targetUid) ||
          claim.actorUid === claim.targetUid ||
          typeof claim.operationId !== 'string' || !OPERATION.test(claim.operationId) ||
          typeof claim.cutoverToken !== 'string' || !claim.cutoverToken || claim.cutoverToken.length > 128)
        hold('INVALID_FOLLOW_IDENTITY');
      // APP667 calculates this exact digest AFTER independently verifying HMAC
      // and settled R2 pair. Here we only correlate the returned pair commit.
      const expectedCommitId = await sha256(JSON.stringify([
        'follow663', claim.cutoverToken, claim.actorUid, claim.targetUid, claim.operationId,
      ]));
      const result = await invokeVerifiedFollow667(signedRawClaim);
      if (!keys(result, 'actor,commitId,d1Reads,rtdbTransactions,target') ||
          typeof result.commitId !== 'string' || !HEX.test(result.commitId) ||
          result.commitId !== expectedCommitId ||
          !(STATUS_667.has(result.actor) || result.actor === 'skipped-private') ||
          !STATUS_667.has(result.target) || result.d1Reads !== 0 ||
          result.rtdbTransactions !== (result.actor === 'skipped-private' ? 1 : 2))
        hold('INVALID_667_PAIR_RESULT');
      // This is an observed RTDB publication, NOT proof of global writer
      // fence/authority or a durable per-operation ACK for the like bridge.
      return Object.freeze({
        kind: 'follow-pair', commitId: result.commitId,
        actor: result.actor, target: result.target,
        rtdbTransactions: result.rtdbTransactions,
        operationAck: false,
      });
    },
  });
}
