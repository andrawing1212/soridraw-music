// Only consume an existing trusted recovery journal and primary commit observation.
// Neither HTTP success nor a later/superseding publication proves this attempt.
export function verifyMusicNoteProjectionProofP0(ticket, journal, observed, ownerBundle, profileBundle) {
  const reject=()=>{throw Error('FENCE_ACK_UNKNOWN')};
  const c=journal?.claim, row=observed?.row;
  if(!ticket || !c || !row || !['public','private'].includes(ticket.target) ||
    typeof ticket.operationId!=='string' || !ticket.operationId ||
    !Number.isSafeInteger(ticket.epoch) || ticket.epoch<1 ||
    journal.scope!=='shared' || journal.complete!==true || journal.localAcknowledged!==true ||
    c.attemptId!==ticket.operationId || c.ownerUid!==ticket.uid || c.sourceId!==ticket.sourceId ||
    !c.trackId || !Number.isSafeInteger(c.version) || c.version<=0 ||
    journal.projectedVersion!==c.version || observed.status!=='committed' ||
    row.id!==c.trackId || row.owner_uid!==ticket.uid || row.source_id!==ticket.sourceId ||
    row.source_type!=='music_note' || Number(row.updated_at)!==c.version ||
    ![0,1].includes(Number(row.is_public)) ||
    (ticket.target==='public' ? Number(row.is_public)!==1 || row.status!=='published' : Number(row.is_public)!==0)) return reject();
  const state=ownerBundle?.states?.[ticket.sourceId];
  const owner=ownerBundle?.publicationProjection103, profile=profileBundle?.publicationProjection103;
  if(!state || state.trackId!==c.trackId || state.status!==ticket.target ||
    state.publicationVersion103!==c.version || !owner?.generation ||
    profile?.generation!==owner.generation || !Number.isSafeInteger(owner.revision) ||
    owner.revision<1 || !Number.isSafeInteger(profile.revision) || profile.revision<owner.revision) return reject();
  return {uid:ticket.uid,sourceId:ticket.sourceId,operationId:ticket.operationId,
    epoch:ticket.epoch,target:ticket.target,outcome:'committed'};
}
export function createMusicNoteProjectionReceiptReaderP0(readTrustedEvidence) {
  if(typeof readTrustedEvidence!=='function') throw Error('FENCE_UNAVAILABLE');
  return async ticket=>{
    const evidence=await readTrustedEvidence(ticket);
    return verifyMusicNoteProjectionProofP0(ticket,evidence?.journal,evidence?.observed,evidence?.ownerBundle,evidence?.profileBundle);
  };
}
