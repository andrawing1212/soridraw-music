import {observePublicationCommit103} from './publication-commit-fence-103.mjs';
import {verifyMusicNoteProjectionProofP0} from './music-note-projection-proof-p0.mjs';

const key = 'music-note-publication-recovery-103';
const terminalKey = key + ':terminal';
const fenceMs = 30_000;
const retryMs = 15_000;
const pauseMs = 15 * 60_000;

export function readPublicationRecovery103(storage) {
  return storage.get(key);
}

// Only an exact trusted shared receipt may complete a fenced attempt.
export function matchesPublicationTerminalReceipt103(receipt, claim) {
  const t = claim?.noteFenceTicketP0, ack = receipt?.ack;
  return !!t && !!ack && typeof t.operationId === 'string' && t.operationId.length > 0 &&
    claim.attemptId === t.operationId && claim.ownerUid === t.uid &&
    claim.sourceId === t.sourceId && Number.isSafeInteger(t.epoch) && t.epoch > 0 &&
    ['public','private'].includes(t.target) && Number.isSafeInteger(claim.version) &&
    receipt.trackId === claim.trackId && receipt.version === claim.version &&
    receipt.target === t.target && ack.uid === t.uid && ack.sourceId === t.sourceId &&
    ack.operationId === t.operationId && ack.epoch === t.epoch && ack.outcome === 'committed';
}

// Invoke inside the existing shared DO request queue. An absent/mismatched
// journal is not evidence of settlement for a fenced claim.
export async function settlePublicationRecoveryClaim103(storage, claim, scope, drain) {
  const active = await readPublicationRecovery103(storage);
  if (scope === 'shared' && claim?.noteFenceTicketP0) {
    const receipt = await storage.get(terminalKey);
    if (matchesPublicationTerminalReceipt103(receipt,claim)) return {status:'settled',terminalReceipt:receipt};
    if (!active || active.scope !== scope || active.claim.attemptId !== claim.attemptId ||
        active.claim.trackId !== claim.trackId || active.claim.ownerUid !== claim.ownerUid ||
        active.claim.sourceId !== claim.sourceId || active.claim.version !== claim.version ||
        JSON.stringify(active.claim.noteFenceTicketP0) !== JSON.stringify(claim.noteFenceTicketP0)) {
      return {status:'pending'};
    }
  } else if (!active || active.claim.attemptId !== claim?.attemptId) {
    return {status:claim?.noteFenceTicketP0 && scope !== 'local' ? 'pending' : 'settled'};
  }
  return drain();
}

export async function reservePublicationRecovery103(storage, attempt, scope, now = Date.now()) {
  if (!['shared','local'].includes(scope) || !attempt?.attemptId || !attempt.trackId ||
      !attempt.ownerUid || !attempt.sourceId ||
      ![0,1].includes(attempt.beforePublic)) throw Error('PUBLICATION_RESERVATION_INVALID');
  if (attempt.noteFenceTicketP0) {
    const t=attempt.noteFenceTicketP0;
    if(t.operationId!==attempt.attemptId || t.uid!==attempt.ownerUid || t.sourceId!==attempt.sourceId || !['public','private'].includes(t.target) || !Number.isSafeInteger(t.epoch) || t.epoch<1) throw Error('FENCE_BAD_TICKET');
  }
  const claim = scope === 'shared'
    ? {...attempt,version:Math.max(now + 1,Number(attempt.previousVersion || 0) + 1),deadline:now + fenceMs}
    : attempt;
  if (!Number.isSafeInteger(claim.version) || !Number.isSafeInteger(claim.deadline) ||
      claim.version >= claim.deadline || now >= claim.deadline) {
    throw Error('PUBLICATION_RESERVATION_EXPIRED');
  }
  return storage.transaction(async tx => {
    const previous = await tx.get(key);
    if (scope === 'shared' && claim.noteFenceTicketP0) {
      const terminal = await tx.get(terminalKey);
      // A replay must use the receipt, never create another write reservation.
      if (terminal?.ack?.operationId === claim.attemptId &&
          terminal.ack.uid === claim.ownerUid && terminal.ack.sourceId === claim.sourceId) {
        throw Error('PUBLICATION_ALREADY_SETTLED');
      }
    }
    if (previous) {
      if (previous.claim.attemptId !== claim.attemptId || previous.scope !== scope ||
          previous.claim.trackId !== claim.trackId || previous.claim.ownerUid !== claim.ownerUid || previous.claim.sourceId !== claim.sourceId || JSON.stringify(previous.claim.noteFenceTicketP0 || null) !== JSON.stringify(claim.noteFenceTicketP0 || null)) throw Error('PUBLICATION_RESERVATION_BUSY');
      return previous.claim;
    }
    await tx.put(key,{claim,scope,complete:false,localAcknowledged:false});
    await tx.setAlarm(claim.deadline);
    return claim;
  });
}

async function savePublicationRecovery103(storage, journal, retryAt) {
  await storage.transaction(async tx => {
    await tx.put(key,journal);
    await tx.setAlarm(retryAt);
  });
}

// This operation runs inside the dedicated object's request/alarm queue.
// Projection steps can be replayed when the acknowledgment was lost.
export async function drainPublicationRecovery103(storage, db, callbacks, enabled, now = Date.now(), recheck = false) {
  const journal = await readPublicationRecovery103(storage);
  if (!journal) return {status:'empty'};
  if (!enabled) {
    await storage.setAlarm(now + pauseMs);
    return {status:'paused'};
  }
  const {claim,scope} = journal;
  try {
    if (!journal.terminalReceiptP0 && (!journal.complete || recheck)) {
      const observed = await observePublicationCommit103(db,claim);
      if (observed.status === 'pending') {
        await storage.setAlarm(Math.max(claim.deadline,now + retryMs));
        return {status:'pending'};
      }
      if (observed.status === 'not-committed') {
        if (claim.noteFenceTicketP0) throw Error('FENCE_ACK_UNKNOWN');
        await storage.deleteAll();
        return {status:'not-committed'};
      }
      const version = Number(observed.row.updated_at);
      if (!journal.complete || journal.projectedVersion !== version) {
        const target = observed.status === 'superseded' ? {...claim,operation:'visibility'} : claim;
        journal.proof = await callbacks.project(scope,target,observed.row);
        journal.projectedVersion = version;
        journal.complete = true;
        journal.localAcknowledged = false;
        await savePublicationRecovery103(storage,journal,now + retryMs);
      }
    }
    if (scope === 'local') {
      const status = await callbacks.acknowledgeShared(claim,journal.projectedVersion);
      if (status === 'refresh-local') {
        journal.complete = false;
        await savePublicationRecovery103(storage,journal,now + retryMs);
        return {status};
      }
    } else if (!journal.localAcknowledged) {
      return {status:'waiting-for-local'};
    } else {
      if (claim.noteFenceTicketP0 && !journal.terminalReceiptP0) {
        // Read exact primary evidence and existing projection objects before retiring the journal.
        // An unknown delivery is retried; never infer success from an HTTP status.
        if (typeof callbacks.readFenceProjectionBundlesP0 !== 'function' || typeof callbacks.deliverFenceReceiptP0 !== 'function') throw Error('FENCE_UNAVAILABLE');
        const observed = await observePublicationCommit103(db,claim);
        const bundles = await callbacks.readFenceProjectionBundlesP0(claim);
        const proof = verifyMusicNoteProjectionProofP0(claim.noteFenceTicketP0,journal,observed,bundles?.ownerBundle,bundles?.profileBundle);
        const ack = await callbacks.deliverFenceReceiptP0(claim.noteFenceTicketP0,proof);
        if (ack?.uid!==proof.uid || ack.sourceId!==proof.sourceId || ack.operationId!==proof.operationId || ack.epoch!==proof.epoch || ack.outcome!=='committed') throw Error('FENCE_ACK_UNKNOWN');
        // Keep a bounded trusted receipt before attempting notification, so a
        // lost notify response cannot require re-proving a superseded row.
        journal.terminalReceiptP0 = {trackId:claim.trackId,version:claim.version,
          target:proof.target,ack:{uid:ack.uid,sourceId:ack.sourceId,operationId:ack.operationId,epoch:ack.epoch,outcome:ack.outcome}};
        await savePublicationRecovery103(storage,journal,now + retryMs);
      }
      if (claim.noteFenceTicketP0 && !matchesPublicationTerminalReceipt103(journal.terminalReceiptP0,claim)) throw Error('FENCE_ACK_UNKNOWN');
      await callbacks.notify(journal.proof);
      if (claim.noteFenceTicketP0) {
        // Atomically retire only the active journal and keep the latest
        // exact receipt for response loss/replay; no additional D1 writer.
        const terminalReceipt = journal.terminalReceiptP0;
        await storage.transaction(async tx => {
          await tx.put(terminalKey,terminalReceipt);
          await tx.delete(key);
          await tx.deleteAlarm();
        });
        return {status:'settled',terminalReceipt};
      }
    }
    await storage.deleteAll();
    return {status:'settled'};
  } catch (error) {
    await storage.setAlarm(now + retryMs);
    throw error;
  }
}

export async function acknowledgePublicationLocal103(storage, attemptId, version) {
  return storage.transaction(async tx => {
    const journal = await tx.get(key);
    if (!journal) return 'empty';
    // A delivery can be retried after the previous claim was fully drained.
    if (journal.scope !== 'shared' || journal.claim.attemptId !== attemptId) return 'empty';
    if (!journal.complete || journal.projectedVersion !== version) return 'refresh-local';
    if (!journal.localAcknowledged) {
      await tx.put(key,{...journal,localAcknowledged:true});
      await tx.setAlarm(Date.now() + 1_000);
    }
    return 'acknowledged';
  });
}
