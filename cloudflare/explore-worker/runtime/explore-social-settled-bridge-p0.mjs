/**
 * APP P0 — source-only, fail-closed 416-like / 669-follow settlement bridge.
 *
 * NOT installed in a live Worker or Functions export. An authorized server-side
 * caller must supply a trusted canonical receipt reader; raw browser writes,
 * optimistic hearts, and unverified producer ACKs must never reach the sinks.
 * Delivery ports are only contracts for future trusted adapters, NOT wired
 * existing sinks or additional canonical/D1 writers. Existing 416 publication
 * returns a window-level {status,windowId,count,signalChanged}, NOT a
 * per-operation actor/track/commitId receipt. Existing 669/667 returns a
 * signed follow-pair {commitId,actor,target,...}, NOT this exact durable ACK.
 * NEVER convert either response by simply echoing input fields or setting
 * durable:true; a trusted adapter must prove the full persistent identity
 * from its own canonical authority and sink before this can be enabled.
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
    // Copy once before validation; never read a mutable caller object after await.
    const snapshot = request && typeof request === 'object' && !Array.isArray(request)
      ? Object.freeze({ ...request }) : null;
    if (!ownKeys(snapshot, ['kind', 'operationId', 'actorUid', 'subjectId']) ||
        !Object.hasOwn(WRITERS, snapshot.kind) ||
        typeof snapshot.operationId !== 'string' ||
        !OPERATION.test(snapshot.operationId) ||
        typeof snapshot.actorUid !== 'string' ||
        !UID.test(snapshot.actorUid) ||
        typeof snapshot.subjectId !== 'string' ||
        !(snapshot.kind === 'like' ? TRACK : UID).test(snapshot.subjectId) ||
        (snapshot.kind === 'follow' && snapshot.actorUid === snapshot.subjectId)) {
      throw new SocialBridgeHoldP0('SOCIAL_P0_INVALID_REQUEST');
    }

    // No side effects until an external trusted canonical read proves the ACK.
    const receipt = await readCanonicalReceipt(snapshot);
    if (!receipt || typeof receipt !== 'object' || Array.isArray(receipt) ||
        receipt.state !== 'SETTLED_VERIFIED' ||
        receipt.authority !== 'canonical' ||
        receipt.writer !== WRITERS[snapshot.kind] ||
        receipt.kind !== snapshot.kind ||
        receipt.operationId !== snapshot.operationId ||
        receipt.actorUid !== snapshot.actorUid ||
        receipt.subjectId !== snapshot.subjectId ||
        typeof receipt.commitId !== 'string' || !SHA256.test(receipt.commitId) ||
        !Number.isSafeInteger(receipt.revision) || receipt.revision < 1 ||
        !Number.isSafeInteger(receipt.settledAtMs) || receipt.settledAtMs < 1) {
      throw new SocialBridgeHoldP0('SOCIAL_P0_UNSETTLED_OR_MISMATCHED_RECEIPT');
    }

    const verified = Object.freeze({
      kind: snapshot.kind,
      operationId: snapshot.operationId,
      actorUid: snapshot.actorUid,
      subjectId: snapshot.subjectId,
      commitId: receipt.commitId,
      revision: receipt.revision,
      settledAtMs: receipt.settledAtMs,
    });
    const deliver = snapshot.kind === 'like' ? publishLikeSignal : publishFollowSignal;
    // Durable sink handles retries/partial publication; no ephemeral dedupe.
    // A missing or ambiguous sink response is a retryable HOLD, never an ACK.
    const ack = await deliver(verified);
    if (!ack || ack.durable !== true ||
        ack.kind !== verified.kind ||
        ack.operationId !== verified.operationId ||
        ack.actorUid !== verified.actorUid ||
        ack.subjectId !== verified.subjectId ||
        ack.revision !== verified.revision ||
        ack.commitId !== verified.commitId ||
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
