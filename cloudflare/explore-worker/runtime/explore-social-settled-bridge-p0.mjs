/**
 * APP P0 — source-only, fail-closed 416-like / 669-follow settlement bridge.
 *
 * NOT installed in a live Worker or Functions export. An authorized server-side
 * caller must supply a trusted canonical receipt reader; raw browser writes,
 * optimistic hearts, and unverified producer ACKs must never reach the sinks.
 * The sinks are existing idempotent delivery paths (like changed-track signal,
 * follow 667 profile-pair signal), NOT additional canonical/D1 writers.
 */

const UID = /^[A-Za-z0-9_-]{1,128}$/;
const TRACK = /^[A-Za-z0-9_:-]{1,256}$/;
const OPERATION = /^[A-Za-z0-9_-]{16,128}$/;
const SHA256 = /^[a-f0-9]{64}$/;
const WRITERS = Object.freeze({ like: '416', follow: '669' });

const ownKeys = (value, keys) =>
  value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).sort().join(',') === keys.slice().sort().join(',');

export class SocialBridgeHoldP0 extends Error {
  constructor(code) {
    super(code);
    this.name = 'SocialBridgeHoldP0';
    this.code = code;
  }
}

/**
 * readCanonicalReceipt(request) MUST independently authenticate the canonical
 * authority and operation settlement, never just copy user-supplied payload.
 * Return a trusted server-built receipt, not any client JSON. An unavailable
 * authority fails closed; this bridge deliberately has no fallback to D1 scan.
 *
 * publishLikeSignal / publishFollowSignal MUST be durable idempotent sinks.
 * Same operation+commit ID => zero repeated canonical mutation; an older
 * revision must not replace a newer settled count. They must not write D1.
 */
export function createExploreSocialSettledBridgeP0({
  readCanonicalReceipt,
  publishLikeSignal,
  publishFollowSignal,
  enabled = false,
}) {
  if (typeof readCanonicalReceipt !== 'function' ||
      typeof publishLikeSignal !== 'function' ||
      typeof publishFollowSignal !== 'function') {
    throw new TypeError('SOCIAL_P0_MISSING_TRUSTED_PORT');
  }
  return async function relay(request) {
    if (!enabled) throw new SocialBridgeHoldP0('SOCIAL_P0_ADMISSION_OFF');
    if (!ownKeys(request, ['kind', 'operationId', 'actorUid', 'subjectId']) ||
        !Object.hasOwn(WRITERS, request.kind) ||
        typeof request.operationId !== 'string' ||
        !OPERATION.test(request.operationId) ||
        typeof request.actorUid !== 'string' ||
        !UID.test(request.actorUid) ||
        typeof request.subjectId !== 'string' ||
        !(request.kind === 'like' ? TRACK : UID).test(request.subjectId) ||
        (request.kind === 'follow' && request.actorUid === request.subjectId)) {
      throw new SocialBridgeHoldP0('SOCIAL_P0_INVALID_REQUEST');
    }

    // No side effects until an external trusted canonical read proves the ACK.
    const receipt = await readCanonicalReceipt(Object.freeze({ ...request }));
    if (!receipt || typeof receipt !== 'object' || Array.isArray(receipt) ||
        receipt.state !== 'SETTLED_VERIFIED' ||
        receipt.authority !== 'canonical' ||
        receipt.writer !== WRITERS[request.kind] ||
        receipt.kind !== request.kind ||
        receipt.operationId !== request.operationId ||
        receipt.actorUid !== request.actorUid ||
        receipt.subjectId !== request.subjectId ||
        typeof receipt.commitId !== 'string' || !SHA256.test(receipt.commitId) ||
        !Number.isSafeInteger(receipt.revision) || receipt.revision < 1 ||
        !Number.isSafeInteger(receipt.settledAtMs) || receipt.settledAtMs < 1) {
      throw new SocialBridgeHoldP0('SOCIAL_P0_UNSETTLED_OR_MISMATCHED_RECEIPT');
    }

    const verified = Object.freeze({
      kind: request.kind,
      operationId: request.operationId,
      actorUid: request.actorUid,
      subjectId: request.subjectId,
      commitId: receipt.commitId,
      revision: receipt.revision,
      settledAtMs: receipt.settledAtMs,
    });
    const deliver = request.kind === 'like' ? publishLikeSignal : publishFollowSignal;
    // Durable sink handles retries/partial publication; no ephemeral dedupe.
    // A missing or ambiguous sink response is a retryable HOLD, never an ACK.
    const ack = await deliver(verified);
    if (!ack || ack.commitId !== verified.commitId ||
        !['applied', 'duplicate', 'stale'].includes(ack.status)) {
      throw new SocialBridgeHoldP0('SOCIAL_P0_UNCONFIRMED_DELIVERY');
    }
    return Object.freeze({
      ok: true,
      kind: verified.kind,
      operationId: verified.operationId,
      commitId: verified.commitId,
      status: ack.status,
    });
  };
}
