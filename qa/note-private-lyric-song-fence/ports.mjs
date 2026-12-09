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

export function createAuthenticatedWorkerFenceEndpoint({fence,verifyWorker}) {
  return async ({authorization,rawBody})=>{
    // verifyWorker MUST authenticate the exact raw body and a dedicated domain,
    // including expiry/target audience. A user token is not a service credential.
    const principal=await verifyWorker(authorization,rawBody,"soridraw-note-song-fence-v1");
    if(!principal||principal.role!=="publication-writer")throw Error("FENCE_WORKER_AUTH_REQUIRED");
    const body=JSON.parse(rawBody);
    if(body.action==="epoch")return fence.readPublicationEpoch({uid:body.uid,sourceId:body.sourceId});
    if(body.action==="begin")return fence.beginPublication({uid:body.uid,sourceId:body.sourceId,operationId:body.operationId,target:body.target,expectedEpoch:body.expectedEpoch});
    if(body.action==="settle")return fence.settlePublication(body.ticket,body.proof);
    throw Error("FENCE_WORKER_ACTION_INVALID");
  };
}

export function createWorkerFenceRpcPort({sign,send}) {
  const call=async body=>{
    const rawBody=JSON.stringify(body);
    const authorization=await sign(rawBody,"soridraw-note-song-fence-v1");
    const result=await send({authorization,rawBody});
    if(!result||typeof result!=="object")throw Error("FENCE_ACK_UNKNOWN");
    return result;
  };
  return {
    readPublicationEpoch:async r=>{
      const a=await call({action:"epoch",...r});
      if(a.uid!==r.uid||a.sourceId!==r.sourceId||!Number.isSafeInteger(a.epoch)||a.epoch<0)throw Error("FENCE_ACK_UNKNOWN");
      return a;
    },
    beginPublication:async r=>{
      const a=await call({action:"begin",...r});
      const identity=x=>x?.uid===r.uid&&x.sourceId===r.sourceId&&x.operationId===r.operationId&&x.epoch===r.expectedEpoch+1;
      if(a.replayed===true){
        if(!identity(a.ack)||!["committed","definitively-unsent"].includes(a.ack.outcome))throw Error("FENCE_ACK_UNKNOWN");
        return a;
      }
      if(!identity(a)||a.target!==r.target||a.expectedEpoch!==r.expectedEpoch)throw Error("FENCE_ACK_UNKNOWN");
      return a;
    },
    settlePublication:async(ticket,proof)=>{
      const a=await call({action:"settle",ticket,proof});
      if(a.uid!==ticket.uid||a.sourceId!==ticket.sourceId||a.operationId!==ticket.operationId||a.epoch!==ticket.epoch||a.outcome!==proof.outcome)throw Error("FENCE_ACK_UNKNOWN");
      return a;
    }
  };
}
