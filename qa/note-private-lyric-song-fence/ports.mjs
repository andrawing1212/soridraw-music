// Isolated adapter candidate, not imported by deployed Worker, Functions or client.
// verifyUser must verify a Firebase ID token; never trust a body UID.
export function createAdminFirestorePort(db) {
  return (uid,sourceId,work) => db.runTransaction(async raw=>{
    const gate=db.collection("_musicNoteSongFences").doc(sourceId);
    const song=db.collection("favorites").doc(sourceId);
    // Firebase retries the entire callback on a conflicting write. No external
    // I/O is allowed inside this callback; reads must precede writes.
    const read=async ref=>{const s=await raw.get(ref);return s.exists?s.data():null;};
    return work({getGate:()=>read(gate),getSong:()=>read(song),
      setGate:value=>raw.set(gate,value),updateSong:value=>raw.update(song,value)});
  });
}

export function createAuthenticatedLyricEndpoint({fence,verifyUser}) {
  return async ({authorization,body})=>{
    const principal=await verifyUser(authorization);
    if(!principal||typeof principal.uid!=="string"||!principal.uid||!body||
       Object.hasOwn(body,"uid")||!["eligibility","save"].includes(body.action))throw Error("FENCE_AUTH_REQUIRED");
    const req={uid:principal.uid,sourceId:body.sourceId};
    if(body.action==="eligibility")return fence.readPrivateEligibility(req);
    return fence.saveLyrics({...req,operationId:body.operationId,expectedEpoch:body.expectedEpoch,
      expectedFingerprint:body.expectedFingerprint,patch:body.patch});
  };
}

export function createGuardedClientPort({send,requireExactLyricAck}) {
  return async request=>{
    // The existing IndexedDB draft must provide a stable, persisted operation ID.
    // The caller must keep it until exact ACK; no fallback to direct Firestore.
    const {uid,sourceId,operationId,expectedEpoch,expectedFingerprint,patch}=request;
    const ack=await send({action:"save",sourceId,operationId,expectedEpoch,expectedFingerprint,patch});
    return requireExactLyricAck(ack,{uid,sourceId,operationId,expectedEpoch});
  };
}
