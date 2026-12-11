// Source-only 448 callback identity fence. Never activate against an undrained
// legacy window: absence of a fence is not evidence of absence of a callback.
// No D1/RTDB operations. One compact DO metadata update before first callback.
export async function reserveCallbackIdentity448(storage,key,windowId,deadlineAtMs,releaseToken,rows){
 if(!Array.isArray(rows)||!Number.isSafeInteger(deadlineAtMs)||deadlineAtMs<=0||
    releaseToken!=='stage416-public-'+windowId||typeof storage?.transaction!=='function')
   throw Error('448_CALLBACK_FENCE_INPUT_HOLD');
 const seen=new Set();
 const normalized=rows.map(row=>{
   const trackId=row?.trackId,ownerUid=row?.ownerUid;
   if(typeof trackId!=='string'||!trackId||trackId.length>512||trackId.trim()!==trackId||
      typeof ownerUid!=='string'||!ownerUid||ownerUid.length>128||ownerUid.trim()!==ownerUid||seen.has(trackId))
     throw Error('448_CALLBACK_FENCE_ROW_HOLD');
   seen.add(trackId);return {trackId,ownerUid};
 }).sort((a,b)=>a.trackId.localeCompare(b.trackId));
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(normalized)));
 const digest=[...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');
 const identity={schemaVersion:1,windowId,deadlineAtMs,releaseToken,digest,count:normalized.length};
 return storage.transaction(async tx=>{
   const stored=await tx.get(key);
   if(stored?.windowId!==windowId||stored.retryFenceVersion448!==1||stored.published===true)
     throw Error('448_CALLBACK_FENCE_CHECKPOINT_HOLD');
   const prior=stored.callbackIdentity448;
   if(prior!==undefined){
     if(!prior||prior.schemaVersion!==1||prior.windowId!==windowId||
        prior.deadlineAtMs!==deadlineAtMs||prior.releaseToken!==releaseToken||
        prior.digest!==digest||prior.count!==normalized.length||normalized.length===0)
       throw Error('448_CALLBACK_FENCE_DRIFT_HOLD');
     return 'EXACT_RETRY';
   }
   if(!normalized.length)return 'NO_PUBLIC_ROWS_BEFORE_CALLBACK';
   await tx.put(key,{...stored,callbackIdentity448:identity});
   return 'RESERVED';
 });
}
