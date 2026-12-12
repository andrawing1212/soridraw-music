import {materializePublicLikeProjection416}
 from './public-like-projection-416.mjs';
import {
 readPublicLikeReleaseState416,clearPublicLikeReleaseStorage416,
 savePublicLikeCheckpoint416,markPublicLikePublished416,PUBLIC_LIKE_RELEASE_KEY_416,
} from './public-like-window-416.mjs';
import {preparePublicLikeManifest416}
 from './public-like-manifest-416.mjs';
import {sendPublicLikeRelease416}
 from './public-like-release-416.mjs';
import {
 planPublicLikeCountsFromMembership448,applyPublicLikeCountPlan448,
} from './public-like-canonical-settle-448.mjs';
import {
 prepareCuratedLikeCount466,applyCuratedLikeCount466,isCuratedDerivedHold466,
} from './curated-like-count-466.mjs';

// Settled (no track_stats write) public tracks that are members of the curated
// snapshot, persisted with the checkpoint so a retry after a post-apply failure
// still corrects them. Bounded by the curated MAX 40 members.
const CURATED_SETTLED_MAX_448=40;
const readCheckpointCuratedSettled448=(checkpoint)=>{
 const out=new Map(),rows=checkpoint?.curatedSettled466;
 if(!Array.isArray(rows)||rows.length>CURATED_SETTLED_MAX_448)return out;
 for(const row of rows){
   const trackId=String(row?.trackId||'').trim(),ownerUid=String(row?.ownerUid||'').trim();
   if(trackId&&ownerUid&&Number.isSafeInteger(row?.likeCount)&&row.likeCount>=0)
     out.set(trackId,{trackId,ownerUid,likeCount:row.likeCount});
 }
 return out;
};
const compactCuratedSettled448=(prepared,settled)=>{
 if(prepared?.status!=='READY'||!(settled instanceof Map))return [];
 return [...settled.values()].filter(row=>prepared.matched.has(row.trackId))
   .slice(0,CURATED_SETTLED_MAX_448)
   .map(({trackId,ownerUid,likeCount})=>({trackId,ownerUid,likeCount}));
};

const CHECKPOINT_KIND_448='common-public-like-plan-448';

const readCheckpointRows448=(checkpoint)=>{
 const rows=Array.isArray(checkpoint?.claim?.rows)?checkpoint.claim.rows:[];
 return rows.map((row)=>({
   trackId:String(row?.trackId||'').trim(),
   targetLikeCount:Number(row?.targetLikeCount),
   publishedLikeCount:row?.publishedLikeCount,
 })).filter((row)=>row.trackId&&Number.isSafeInteger(row.targetLikeCount)&&row.targetLikeCount>=0);
};

// SORIDRAW_COMMON_PUBLIC_LIKE_WINDOW_448_20261015
// One shared public window. Personal membership is already settled in likes;
// only tracks whose published count really changes are projected/notified.
// A DO checkpoint is persisted before track_stats is changed so retries never
// lose the exact release set after a D1 success + later R2/HTTP failure.
//
// curatedEnv466 (optional, OFF unless both 466 flags are "1"): the derived curated
// snapshot carries a copy of each track's likeCount. It is corrected for EVERY
// public requested track of the window, including tracks whose published count
// already equals membership (net-zero / already settled). Previously those windows
// returned NO_CHANGE without ever touching the derived curated count, so a stale
// curated count (e.g. 0 while canonical is 2) was never repaired until the next
// real count change. Cost: +1 R2 GET per fresh window when the flags are on, the
// object is read BEFORE the plan SELECT; D1 reads/writes +0; one conditional PUT
// only when a count actually differs.
export async function releaseDueCommonPublicLikeWindow448({
 db,r2,storage,releaseEndpoint,releaseSecret,nowMs=Date.now(),http=fetch,syncCatalog,
 curatedEnv466,
}={}){
 if(!db||!r2||!storage||!Number.isSafeInteger(nowMs)||nowMs<=0)
   throw Error('448_PUBLIC_RELEASE_INPUT_INVALID');
 const state=await readPublicLikeReleaseState416(storage,nowMs);
 if(!state.exists)return {status:'EMPTY',cleared:false};
 if(!state.due)return {status:'NOT_DUE',cleared:false,
   deadlineAtMs:Number(state.window?.deadlineAtMs||0)};
 if(state.blockedUnacked)throw Error('448_PUBLIC_RELEASE_BLOCKED');

 const windowId=String(state.window.windowId);
 const originalIds=Array.isArray(state.trackIds)?state.trackIds:[];
 let checkpoint=state.checkpoint||null;
 let planRows=[],planReads=0,planRequested=0;
 let curatedPrepared466=null,curatedPrepareError466=null,curatedSettled466=new Map();

 if(checkpoint){
   if(checkpoint.kind!==CHECKPOINT_KIND_448)
     throw Error('448_PUBLIC_CHECKPOINT_KIND_INVALID');
   planRows=readCheckpointRows448(checkpoint);
   curatedSettled466=readCheckpointCuratedSettled448(checkpoint);
   planRequested=Number(checkpoint.requestedTrackCount||planRows.length);
   if(checkpoint.published===true){
     const cleared=await clearPublicLikeReleaseStorage416(
       storage,state,nowMs,{alignSuccessorToPriorDeadline:true});
     return {
       status:'RELEASED',cleared:cleared.cleared===true,windowId,
       trackCount:planRequested,publicTrackCount:Number(checkpoint.publicTrackCount||0),
       receiptStatus:String(checkpoint.receiptStatus||'ALREADY_PUBLISHED'),
       canonicalChangedTracks448:planRows.length,
       d1ReadQueries:0,d1Writes:0,r2Reads:0,r2Writes:0,
     };
   }
 }else{
   if(!originalIds.length)throw Error('448_PUBLIC_RELEASE_NO_TRACKS');
   // Read the shared curated object BEFORE the canonical plan SELECT so its ETag
   // fences any writer that changed it in between (existing 466 ordering).
   try{
     curatedPrepared466=await prepareCuratedLikeCount466({env:curatedEnv466,trackIds:originalIds});
   }catch(error){
     // Keep the existing contract for windows that really change counts (the
     // same defect used to throw from the projection and retry). A window that
     // needs no work must not be wedged by a derived-data defect.
     curatedPrepareError466=error;
   }
   const planned=await planPublicLikeCountsFromMembership448(db,originalIds);
   planReads=Number(planned.d1ReadQueries||0);
   planRequested=Number(planned.requestedTracks||originalIds.length);
   curatedSettled466=planned.settledPublicStates instanceof Map?planned.settledPublicStates:new Map();
   if(!planned.changedRows.length){
     let curatedCount466={status:'OFF',reads:0,writes:0};
     try{
       if(curatedPrepareError466)throw curatedPrepareError466;
       curatedCount466=await applyCuratedLikeCount466(curatedPrepared466,curatedSettled466,nowMs);
     }catch(error){
       // Retryable failures (lost CAS, transient R2 get/put error, unconfirmed
       // PUT) keep the window so the whole plan+read is retried, exactly like a
       // projection failure. Only deterministic derived-data defects (*_HOLD:
       // shape/binding/identity) are swallowed so a corrupt derived object cannot
       // wedge a window whose tracks otherwise need no work.
       if(!isCuratedDerivedHold466(error))throw error;
       curatedCount466={status:'DEFERRED',reads:curatedPrepared466?Number(curatedPrepared466.reads||0):1,writes:0,
         reason:String(error?.message||error).slice(0,120)};
     }
     const cleared=await clearPublicLikeReleaseStorage416(
       storage,state,nowMs,{alignSuccessorToPriorDeadline:true});
     return {
       status:'NO_CHANGE',cleared:cleared.cleared===true,windowId,
       trackCount:planRequested,publicTrackCount:0,
       receiptStatus:'NO_PUBLIC_CHANGE',
       canonicalChangedTracks448:0,curatedCount466:curatedCount466.status,curatedReason466:curatedCount466.reason,
       d1ReadQueries:planReads,d1Writes:0,
       r2Reads:Number(curatedCount466.reads||0),r2Writes:Number(curatedCount466.writes||0),
     };
   }
   if(curatedPrepareError466)throw curatedPrepareError466;
   planRows=planned.changedRows.map((row)=>({
     trackId:String(row.trackId),targetLikeCount:Number(row.targetLikeCount),
     ...(syncCatalog?{publishedLikeCount:row.publishedLikeCount}:{}),
   }));
   checkpoint={
     schemaVersion:1,kind:CHECKPOINT_KIND_448,windowId,
     requestedTrackCount:planRequested,published:false,publicTrackCount:0,
     receiptStatus:'PENDING',
     ...(syncCatalog?{catalogRequired103:true}:{}),
     claim:{rows:planRows},
     ...(compactCuratedSettled448(curatedPrepared466,curatedSettled466).length
       ?{curatedSettled466:compactCuratedSettled448(curatedPrepared466,curatedSettled466)}:{}),
   };
   // MUST precede the track_stats write. If DO storage fails here, the old
   // public count is untouched and the whole due window can retry safely.
   await savePublicLikeCheckpoint416(storage,checkpoint);
 }

 // Preserve the obligation across feature switches. Older checkpoints from
 // the initial catalog writer already contain the exact previous count.
 const catalogRequired103=checkpoint.catalogRequired103===true ||
   planRows.some(row=>Number.isSafeInteger(row.publishedLikeCount));
 const acceptedThrough103=Number.isSafeInteger(checkpoint.catalogAcceptedThrough) &&
   checkpoint.catalogAcceptedThrough>=0 && checkpoint.catalogAcceptedThrough<=planRows.length
   ?checkpoint.catalogAcceptedThrough:0;
 if(catalogRequired103&&acceptedThrough103<planRows.length&&!syncCatalog)
   throw Object.assign(Error('448_CATALOG_RECOVERY_PAUSED'),{
     catalogAdmissionPending:true,catalogRecoveryPaused:true});
 // A legacy pending window may encounter the new writer after activation.
 // Persist this duty BEFORE apply/projection or the first outbound request.
 if(syncCatalog&&!catalogRequired103){
   checkpoint={...checkpoint,catalogRequired103:true};
   await savePublicLikeCheckpoint416(storage,checkpoint);
 }

 const applied=await applyPublicLikeCountPlan448(db,planRows,nowMs);
 const changedIds=planRows.map((row)=>row.trackId);
 const projection=await materializePublicLikeProjection416({
   db,r2,trackIds:changedIds,includeCatalogVersion:Boolean(syncCatalog),
   curatedEnv466,curatedSettledStates466:curatedSettled466,
   ...(curatedPrepared466?{curatedPrepared466}:{}),
 });
 if(syncCatalog){
   // Keep at most six outgoing DO requests in flight. Only checkpoint rows
   // still visible in the existing exact public read can move the index.
   const start=acceptedThrough103;
   const persistAccepted=async offset=>storage.transaction(async tx=>{
     const stored=await tx.get(PUBLIC_LIKE_RELEASE_KEY_416);
     if(stored?.windowId!==windowId)throw Error('416_PUBLIC_CHECKPOINT_WINDOW_LOST');
     await tx.put(PUBLIC_LIKE_RELEASE_KEY_416,{...stored,catalogAcceptedThrough:offset});
   });
   for(let offset=start;offset<planRows.length;offset+=6){
     const results=await Promise.allSettled(planRows.slice(offset,offset+6).map(async row=>{
       const state=projection.catalogStates.get(row.trackId);
       if(!state)return;
       const likeChange=state.likeCount===row.targetLikeCount&&Number.isSafeInteger(row.publishedLikeCount)
         ?{before:row.publishedLikeCount,count:state.likeCount,updatedAt:state.likeUpdatedAt}
         :undefined;
       await syncCatalog(row.trackId,likeChange);
     }));
     const failed=results.find(result=>result.status==='rejected');
     if(failed){
       // The existing release checkpoint owns admission failures. A restart
       // retries only its remaining exact tracks. A 202 was already journaled
       // by the per-track owner and is safe for the window to acknowledge.
       if(offset>start)await persistAccepted(offset);
       throw Object.assign(Error(String(failed.reason?.message||failed.reason),{cause:failed.reason}),
         {catalogAdmissionPending:true});
     }
   }
   // Remember a completed handoff before callback/manifest failures or a
   // feature switch can interrupt release. No work for an already accepted set.
   if(start<planRows.length)await persistAccepted(planRows.length);
 }
 const rows=Array.isArray(projection?.releaseRows)?projection.releaseRows:[];
 let receiptStatus='NO_PUBLIC_TRACKS',manifestReads=0,manifestWrites=0;
 if(rows.length){
   const prepared=await preparePublicLikeManifest416(
     r2,rows,windowId,Number(state.window.deadlineAtMs));
   manifestReads=Number(prepared?.r2Reads||0);
   manifestWrites=Number(prepared?.r2Writes||0);
   const claim={
     windowId,
     releaseToken:String(state.releaseToken),
     deadlineAtMs:Number(state.window.deadlineAtMs),
     rows:prepared.inlineRows,
     ...(prepared.manifest416?{manifest416:prepared.manifest416}:{}),
     signedAtMs:nowMs,
   };
   const delivered=await sendPublicLikeRelease416({
     endpoint:releaseEndpoint,secret:releaseSecret,claim,http});
   receiptStatus=delivered.status;
 }
 await markPublicLikePublished416(storage,windowId);
 const publishedMeta=await storage.get(PUBLIC_LIKE_RELEASE_KEY_416).catch(()=>null);
 if(publishedMeta&&publishedMeta.windowId===windowId){
   await storage.put(PUBLIC_LIKE_RELEASE_KEY_416,{
     ...publishedMeta,publicTrackCount:rows.length,receiptStatus,
   });
 }
 const cleared=await clearPublicLikeReleaseStorage416(
   storage,state,nowMs,{alignSuccessorToPriorDeadline:true});
 return {
   status:'RELEASED',cleared:cleared.cleared===true,
   windowId,trackCount:planRequested,
   publicTrackCount:rows.length,receiptStatus,
   canonicalChangedTracks448:planRows.length,
   d1ReadQueries:planReads+Number(projection?.d1ReadQueries||0),
   d1Writes:Number(applied.d1Writes||0)+Number(projection?.d1Writes||0),
   r2Reads:Number(projection?.r2Reads||0)+manifestReads,
   r2Writes:Number(projection?.r2Writes||0)+manifestWrites,
 };
}
