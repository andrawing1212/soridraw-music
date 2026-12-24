// Isolated candidate for #1756/#1592; NOT imported by any deployed entrypoint.
// Ports must be trusted server-side adapters. No live initialization or deployment.
// Firestore transaction must atomically cover the gate and favorite document; all active publication writers must participate.
export function createSongFence({transaction, fingerprint, prepareLyricPatch, digest}) {
  const fail = code => { throw Error(code); };
  const validId = x => typeof x === "string" && x.length>0 && x.length<=180 && !x.includes("/") && x!=="." && x!=="..";
  const identity = (uid,id,op) => { if(![uid,id,op].every(validId)) fail("FENCE_BAD_ID"); };
  const gateCheck = (g,uid,id) => {
    if(!g || g.uid!==uid || g.sourceId!==id || !["private","public"].includes(g.visibility) ||
       !Number.isSafeInteger(g.epoch) || g.epoch<0 || g.allWritersVerified!==true) fail("FENCE_UNAVAILABLE");
  };
  const requireActiveSong = (song,uid) => {
    if(!song||song.uid!==uid||song.hidden===true||song.favoriteHidden===true||song.sharedReadOnly===true||song.deletedAt||song.trashedAt||song.favoriteRemoved===true||song.saved===false)fail("FENCE_SONG_UNAVAILABLE");
  };
  const nextEpoch = g => { if(g.epoch>=Number.MAX_SAFE_INTEGER) fail("FENCE_EPOCH_EXHAUSTED"); return g.epoch+1; };
  const beginPublication = async ({uid,sourceId:id,operationId:op,target,expectedEpoch}) => {
    identity(uid,id,op); if(!["private","public"].includes(target)) fail("FENCE_BAD_TARGET");
    if(!Number.isSafeInteger(expectedEpoch)||expectedEpoch<0)fail("FENCE_BAD_PRECONDITION");
    return transaction(uid,id,async tx=>{
      const g=await tx.getGate(); gateCheck(g,uid,id);
      // Never replay an external write after a lost response. A trusted reconciler is required.
      if(g.pending) fail("FENCE_PUBLICATION_PENDING");
      if(g.lastPublication?.operationId===op){
        if(g.lastPublication.target!==target||g.lastPublication.expectedEpoch!==expectedEpoch)fail("FENCE_REPLAY_MISMATCH");
        return {replayed:true,ack:g.lastPublication.ack};
      }
      if(g.epoch!==expectedEpoch)fail("FENCE_PUBLICATION_STALE");
      const epoch=nextEpoch(g);
      tx.setGate({...g,epoch,pending:{operationId:op,target,epoch,expectedEpoch}});
      return {uid,sourceId:id,operationId:op,target,epoch,expectedEpoch};
    });
  };
  const settlePublication = async (ticket, proof) => {
    const {uid,sourceId:id,operationId:op,target,epoch,expectedEpoch}=ticket;
    identity(uid,id,op);
    // The adapter supplies authenticated, definitive exact D1/projection completion or
    // proof that no mutation was attempted. A generic exception/timeout is not proof.
    if(!proof || proof.uid!==uid || proof.sourceId!==id || proof.operationId!==op ||
       proof.epoch!==epoch || proof.target!==target ||
       !["committed","definitively-unsent"].includes(proof.outcome)) fail("FENCE_ACK_UNKNOWN");
    return transaction(uid,id,async tx=>{
      const g=await tx.getGate(); gateCheck(g,uid,id);
      if(g.lastPublication?.operationId===op && g.lastPublication.target===target && g.lastPublication.expectedEpoch===expectedEpoch && g.lastPublication.ack.epoch===epoch && g.lastPublication.ack.outcome===proof.outcome) return g.lastPublication.ack;
      if(!g.pending || g.epoch!==epoch || g.pending.epoch!==epoch ||
         g.pending.operationId!==op || g.pending.target!==target || g.pending.expectedEpoch!==expectedEpoch) fail("FENCE_STALE_TICKET");
      const ack={uid,sourceId:id,operationId:op,epoch,outcome:proof.outcome};
      tx.setGate({...g,pending:null,visibility:proof.outcome==="committed"?target:g.visibility,lastPublication:{operationId:op,target,expectedEpoch,ack}});
      return ack;
    });
  };
  const saveLyrics = async ({uid,sourceId:id,operationId:op,expectedEpoch,expectedFingerprint,patch}) => {
    identity(uid,id,op);
    if(!Number.isSafeInteger(expectedEpoch)||expectedEpoch<0||typeof expectedFingerprint!=="string"||!expectedFingerprint)fail("FENCE_BAD_PRECONDITION");
    const requestDigest=await digest({uid,id,op,expectedEpoch,expectedFingerprint,patch});
    if(typeof requestDigest!=="string"||!requestDigest)fail("FENCE_BAD_DIGEST");
    return transaction(uid,id,async tx=>{
      const g=await tx.getGate();gateCheck(g,uid,id);
      if(g.lastLyric?.operationId===op){
        if(g.lastLyric.requestDigest!==requestDigest)fail("FENCE_REPLAY_MISMATCH");
        return {...g.lastLyric.ack,replayed:true};
      }
      if(g.pending||g.visibility!=="private"||g.epoch!==expectedEpoch)fail("FENCE_NOT_PRIVATE");
      const song=await tx.getSong();
      requireActiveSong(song,uid);
      if(fingerprint(song)!==expectedFingerprint)fail("FENCE_LYRIC_CONFLICT");
      // Must be existing trusted canonical merge/sanitizer, not a raw client update.
      const updates=prepareLyricPatch(song,patch);
      const allowed=new Set(["lyrics","koreanTitle","englishTitle","appliedKeywords","lyricGenerationHistoryV1","lyricOriginIdsV1","updatedAtMs","searchTokens"]);
      if(!updates||!Object.keys(updates).length||Object.keys(updates).some(k=>!allowed.has(k)))fail("FENCE_PATCH_INVALID");
      const epoch=nextEpoch(g);
      // Return the exact canonical patch, never a client estimate. The receipt is
      // intentionally bounded: the full history must not silently exceed Firestore limits.
      const committedUpdates=JSON.parse(JSON.stringify(updates));
      if(JSON.stringify(committedUpdates).length>120000)fail("FENCE_ACK_CAPACITY");
      const ack={ok:true,uid,sourceId:id,operationId:op,epoch,outcome:"committed",committedUpdates};
      tx.updateSong(updates);
      tx.setGate({...g,epoch,lastLyric:{operationId:op,requestDigest,ack}});
      return ack;
    });
  };
  const readPrivateEligibility=async ({uid,sourceId:id})=>{
    if(!validId(uid)||!validId(id))fail("FENCE_BAD_ID");
    return transaction(uid,id,async tx=>{
      const g=await tx.getGate();gateCheck(g,uid,id);
      if(g.pending||g.visibility!=="private")fail("FENCE_NOT_PRIVATE");
      requireActiveSong(await tx.getSong(),uid);
      return {uid,sourceId:id,epoch:g.epoch};
    });
  };
  const readPublicationEpoch=async ({uid,sourceId:id})=>{
    if(!validId(uid)||!validId(id))fail("FENCE_BAD_ID");
    return transaction(uid,id,async tx=>{const g=await tx.getGate();gateCheck(g,uid,id);if(g.pending)fail("FENCE_PUBLICATION_PENDING");return {uid,sourceId:id,epoch:g.epoch};});
  };
  return {beginPublication,settlePublication,saveLyrics,readPrivateEligibility,readPublicationEpoch};
}

export function createWorkerPublicationAdapter({fence, performExistingPublication}) {
  return async function guardedPublication(request) {
    const ticket=await fence.beginPublication(request);
    if(ticket.replayed===true)return ticket.ack;
    // performExistingPublication must start AFTER admission (including canonical source read).
    // No automatic unlock on failure; no automatic retries.
    const proof=await performExistingPublication(ticket);
    return fence.settlePublication(ticket,proof);
  };
}

export function requireExactLyricAck(ack,request) {
  if(ack?.ok!==true||ack.uid!==request.uid||ack.sourceId!==request.sourceId||
     ack.operationId!==request.operationId||ack.outcome!=="committed"||
     !Number.isSafeInteger(ack.epoch)||ack.epoch!==request.expectedEpoch+1)
    throw Error("FENCE_ACK_UNKNOWN");
  return ack;
}
