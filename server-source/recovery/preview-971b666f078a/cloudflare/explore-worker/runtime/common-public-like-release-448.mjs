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
export async function releaseDueCommonPublicLikeWindow448({
 db,r2,storage,releaseEndpoint,releaseSecret,nowMs=Date.now(),http=fetch,syncCatalog,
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

 if(checkpoint){
   if(checkpoint.kind!==CHECKPOINT_KIND_448)
     throw Error('448_PUBLIC_CHECKPOINT_KIND_INVALID');
   planRows=readCheckpointRows448(checkpoint);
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
   const planned=await planPublicLikeCountsFromMembership448(db,originalIds);
   planReads=Number(planned.d1ReadQueries||0);
   planRequested=Number(planned.requestedTracks||originalIds.length);
   if(!planned.changedRows.length){
     const cleared=await clearPublicLikeReleaseStorage416(
       storage,state,nowMs,{alignSuccessorToPriorDeadline:true});
     return {
       status:'NO_CHANGE',cleared:cleared.cleared===true,windowId,
       trackCount:planRequested,publicTrackCount:0,
       receiptStatus:'NO_PUBLIC_CHANGE',
       canonicalChangedTracks448:0,
       d1ReadQueries:planReads,d1Writes:0,r2Reads:0,r2Writes:0,
     };
   }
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
