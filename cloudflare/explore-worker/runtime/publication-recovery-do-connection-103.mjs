import {matchesPublicationTerminalReceipt103} from './publication-projection-recovery-103.mjs';

// APP103 NOTE fenced-recovery DO connection. OFF unless the existing 103
// writer authority is ready. Only server-side DO callers can reach this code.
// No D1 mutation, new binding, endpoint or fabricated terminal ACK.
const UID=/^[A-Za-z0-9_-]{1,128}$/;

export function isPublicationRecoveryDoTarget103(env,id,scope,trackId) {
  if(env?.SORIDRAW_CATALOG_ALL_WRITERS_READY_103!=='1' ||
     !['shared','local'].includes(scope) ||
     typeof trackId!=='string'||!trackId ||
     typeof id?.equals!=='function') return false;
  const namespace=scope==='shared'
    ? env.EXPLORE_CATALOG_WRITER_103
    : env.EXPLORE_LIKE_BATCH_SCHEDULER;
  if(!namespace?.idFromName) return false;
  return id.equals(namespace.idFromName('music-note-publication-103:'+scope+':'+trackId));
}

// Reject a fenced shared drain before *any* D1 proof or secondary R2 GET
// when the real receiver is absent. Repeated alarms/retries must not amplify
// database reads for a permanently unavailable ACK issuer.
export function assertPublicationFenceIssuerReady103(journal, trustedIssuer) {
  if(journal?.scope==='shared'&&journal?.claim?.noteFenceTicketP0) {
    // Once the original external issuer ACK was durably saved in this DO,
    // notification/replay must not fail only because that issuer went away.
    // Do NOT trust a receipt from a different attempt, version, or epoch.
    if(matchesPublicationTerminalReceipt103(journal.terminalReceiptP0,journal.claim)) return;
    if(typeof trustedIssuer!=='function')
      throw Error('FENCE_ACK_PROVIDER_UNAVAILABLE');
  }
}

const ownerKey103 = uid =>
  'derived/music-note-publications/v1/'+encodeURIComponent(uid)+'.json';
const sharedProfileKey103 = uid =>
  'internal/explore/shared-profile-v113/'+encodeURIComponent(uid)+'.json';

async function readTrustedR2Json103(bucket,key) {
  const object=await bucket.get(key);
  // An R2 object with no stable ETag is not a trustable settled projection.
  if(!object?.etag || typeof object.text!=='function')
    throw Error('FENCE_PROJECTION_UNAVAILABLE');
  try {
    const value=JSON.parse(await object.text());
    if(!value || typeof value!=='object'||Array.isArray(value))
      throw Error('FENCE_PROJECTION_UNAVAILABLE');
    return value;
  }catch {throw Error('FENCE_PROJECTION_UNAVAILABLE')}
}

// Read EXACT existing shared owner/profile objects from the existing PROFILE_MEDIA
// binding. verifyMusicNoteProjectionProofP0 separately validates revision,
// generation, track/source and primary proof before a receipt can be delivered.
// This routine adds two R2 GETs ONLY for an already journaled fenced attempt.
export async function readPublicationFenceBundles103(env,claim) {
  const uid=claim?.noteFenceTicketP0?.uid;
  if(!UID.test(String(uid||'')) || uid!==claim.ownerUid ||
     claim.noteFenceTicketP0.sourceId!==claim.sourceId ||
     !env?.PROFILE_MEDIA?.get) throw Error('FENCE_PROJECTION_UNAVAILABLE');
  const [ownerBundle,profileBundle]=await Promise.all([
    readTrustedR2Json103(env.PROFILE_MEDIA,ownerKey103(uid)),
    readTrustedR2Json103(env.PROFILE_MEDIA,sharedProfileKey103(uid)),
  ]);
  return {ownerBundle,profileBundle};
}

// A proof from local R2/primary data is not an external durable ACK.
// ONLY an already-present trusted server-side delivery capability may supply
// the original receiver receipt. Unknown provider/response => fail closed.
export async function deliverPublicationFenceReceipt103(ticket,proof,trustedDelivery) {
  const same=proof&&ticket&&proof.uid===ticket.uid&&
    proof.sourceId===ticket.sourceId&&proof.operationId===ticket.operationId&&
    proof.epoch===ticket.epoch&&proof.target===ticket.target&&
    proof.outcome==='committed';
  if(!same || typeof trustedDelivery!=='function')
    throw Error('FENCE_ACK_PROVIDER_UNAVAILABLE');
  const ack=await trustedDelivery(ticket,proof);
  if(!ack || ack.uid!==proof.uid || ack.sourceId!==proof.sourceId ||
     ack.operationId!==proof.operationId || ack.epoch!==proof.epoch ||
     ack.outcome!=='committed')
    throw Error('FENCE_ACK_UNKNOWN');
  return ack;
}
