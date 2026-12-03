// Transition-only connection to existing settlement functions. No cloud
// transport or authority implementation. Keep receipts in the existing
// authority journal, outside the old DO's deleteAll()/window cleanup.
import {releaseDuePublicLikeWindow416} from '../cloudflare/explore-worker/runtime/public-like-release-416.mjs';
import {releaseDueCommonPublicLikeWindow448} from '../cloudflare/explore-worker/runtime/common-public-like-release-448.mjs';
import {runTrackCatalogMutation103} from '../cloudflare/explore-worker/runtime/track-catalog-writer-103.mjs';
import {drainPublicationRecovery103,acknowledgePublicationLocal103} from '../cloudflare/explore-worker/runtime/publication-projection-recovery-103.mjs';
import {createHash} from 'node:crypto';
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const hold=(ok,why)=>{if(!ok)throw Error('APP511_EXISTING_HOLD_'+why);};
const windowKey='stage416/public/current',catalogKey='track-catalog-mutation-103',pubKey='music-note-publication-recovery-103';
const text=v=>typeof v==='string'&&v.length>0&&v.length<=512;
export function existingWorkIdentity511(g){
 hold(g&&uuid(g.attempt)&&hex(g.planDigest)&&hex(g.fenceId)&&hex(g.owner)&&hex(g.pendingDigest),'GRANT');
 const t=g.target;
 hold(t&&(
  g.kind==='public-window416-448'&&['416','448'].includes(t.mode)&&uuid(t.windowId)&&Number.isSafeInteger(t.deadlineAtMs)&&t.deadlineAtMs>0||
  g.kind==='track-catalog103'&&text(t.trackId)||
  g.kind==='publication103'&&text(t.trackId)&&text(t.ownerUid)&&text(t.sourceId)&&uuid(t.attemptId)&&Number.isSafeInteger(t.version)&&t.version>0&&hex(t.localOwner)&&t.localOwner!==g.owner
 ),'TARGET');
 const identity=hash([g.attempt,g.planDigest,g.fenceId,g.owner,g.kind,t]);
 return {identity,obligationDigest:hash([identity,g.pendingDigest])};
}
export function verifyExistingSettlement511(g,receipt){
 const {identity,obligationDigest}=existingWorkIdentity511(g);
 if(receipt?.identity!==identity||receipt.obligationDigest!==obligationDigest||receipt.kind!==g.kind||receipt.phase!=='SETTLED_VERIFIED'||receipt.done!==true||!hex(receipt.observationDigest))return false;
 const s=receipt.result;
 if(!s||s.targetDigest!==hash(g.target))return false;
 if(g.kind==='public-window416-448'&&(!['RELEASED','NO_CHANGE'].includes(s.status)||s.cleared!==true||s.windowId!==g.target.windowId))return false;
 if(g.kind==='track-catalog103'&&(s.status!=='settled'||!hex(s.catalogDigest)))return false;
 if(g.kind==='publication103'&&(!['settled','not-committed'].includes(s.status)||s.shared!==s.status||s.local!==s.status||s.attemptId!==g.target.attemptId))return false;
 return receipt.effect===hash([identity,obligationDigest,s,receipt.observationDigest]);
}
const list=async(storage,opts)=>{const rows=await storage.list({...opts,limit:1001});hold(rows instanceof Map&&rows.size<=1000,'INVENTORY_LIMIT');return [...rows].sort((a,b)=>a[0].localeCompare(b[0]));};
export async function existingPendingDigest511(g,storage,localStorage){
 if(g.kind==='public-window416-448')return hash(await list(storage,{prefix:'stage416/public/'}));
 const rows=await list(storage,{});
 const key=g.kind==='track-catalog103'?catalogKey:pubKey;
 hold(rows.length===1&&rows[0][0]===key,'OWNER_STORAGE_SCOPE');
 if(g.kind==='track-catalog103')return hash(rows);
 const local=await list(localStorage,{});
 hold(local.length===1&&local[0][0]===pubKey,'LOCAL_STORAGE_SCOPE');
 return hash([rows,local]);
}
export async function runExistingSettlement511({grant:g,owner,storage,localStorage,localOwner,authority,ledger,db,r2,driver,callbacks,releaseEndpoint,releaseSecret,http,syncCatalog,now=Date.now()}){
 const {identity,obligationDigest}=existingWorkIdentity511(g);
 hold(owner===g.owner&&authority?.assertHeld&&authority?.verifySettlement&&ledger?.get&&ledger?.compareAndSwap&&storage!==ledger,'PORTS');
 const check=async()=>hold(await authority.assertHeld(g)===true,'AUTHORITY');
 await check();
 const prior=await ledger.get(identity);
 if(prior){
  hold(verifyExistingSettlement511(g,prior),'UNRESOLVED_INTENT');
  return prior;
 }
 hold(g.kind!=='publication103'||(localStorage&&localStorage!==storage&&localStorage!==ledger&&localOwner===g.target.localOwner),'LOCAL_OWNER');
 hold(await existingPendingDigest511(g,storage,localStorage)===g.pendingDigest,'PENDING_DRIFT');
 const t=g.target;
 // Preflight the exact original task; no missing journal can count as done.
 if(g.kind==='public-window416-448'){
  const w=await storage.get(windowKey);
  hold(w?.windowId===t.windowId&&w.deadlineAtMs===t.deadlineAtMs&&now>=t.deadlineAtMs,'WINDOW');
  const checkpoint=await storage.get('stage416/public/release');
  // A previously published checkpoint needs its original receiver evidence.
  hold(!checkpoint?.published,'PRIOR_PUBLISHED_UNPROVEN');
  hold(typeof http==='function','RECEIVER_PORT');
 }else if(g.kind==='track-catalog103'){
  hold((await storage.get(catalogKey))?.trackId===t.trackId,'CATALOG_OWNER');
 }else{
  for(const [s,scope] of [[storage,'shared'],[localStorage,'local']]){
   const j=await s.get(pubKey),c=j?.claim;
   hold(j?.scope===scope&&c?.trackId===t.trackId&&c.ownerUid===t.ownerUid&&c.sourceId===t.sourceId&&c.attemptId===t.attemptId&&c.version===t.version,'PUBLICATION_OWNER');
  }
 }
 const intent={identity,obligationDigest,phase:'INTENT'};
 await check();hold(await ledger.compareAndSwap(identity,null,intent)===true,'INTENT_CAS');
 // If cleanup succeeds but the receipt cannot be persisted, retain INTENT.
 // No retry from a missing journal, no destructive inference from absence.
 let result,detail;
 if(g.kind==='public-window416-448'){
  const checkedHttp=async(url,init)=>{
   await check();
   const claim=JSON.parse(init.body);
   hold(claim.windowId===t.windowId&&claim.deadlineAtMs===t.deadlineAtMs,'WINDOW_CLAIM');
   const res=await http(url,init),body=await res.json();
   hold(res.ok&&body?.ok===true&&body.data?.windowId===t.windowId&&body.data?.count===(claim.manifest416?.count??claim.rows.length)&&['PUBLISHED','DUPLICATE'].includes(body.data?.status),'WINDOW_ACK');
   return {ok:true,json:async()=>body};
  };
  const opts={db,r2,storage,releaseEndpoint,secret:releaseSecret,releaseSecret,nowMs:now,http:checkedHttp,syncCatalog};
  const out=await (t.mode==='416'?releaseDuePublicLikeWindow416(opts):releaseDueCommonPublicLikeWindow448(opts));
  hold(['RELEASED','NO_CHANGE'].includes(out.status)&&out.cleared===true&&out.windowId===t.windowId&&(await storage.get(windowKey))?.windowId!==t.windowId,'WINDOW_UNSETTLED');
  hold((await list(storage,{prefix:'stage416/public/window/'+t.windowId+'/'})).length===0,'WINDOW_ROWS_REMAIN');
  result={status:out.status,cleared:true,windowId:t.windowId,targetDigest:hash(t)};detail=out;
 }else if(g.kind==='track-catalog103'){
  await runTrackCatalogMutation103(storage,driver,t.trackId);
  hold(!(await storage.get(catalogKey))&&(await list(storage,{})).length===0&&await storage.getAlarm()===null,'CATALOG_UNSETTLED');
  const {previous,next}=await driver.read(t.trackId);
  hold(previous?.trackId===t.trackId&&previous.signature===next.signature&&previous.public===next.public&&(!next.public||previous.likeUpdatedAt===next.likeUpdatedAt)&&hash([...previous.markerKeys].sort())===hash([...next.markerKeys].sort()),'CATALOG_READBACK');
  result={status:'settled',catalogDigest:hash([previous.signature,previous.public,previous.likeUpdatedAt??null,[...previous.markerKeys].sort()]),targetDigest:hash(t)};detail={previous,next};
 }else{
  // Use the existing paired recovery functions. Local ACK must actually
  // settle the exact shared claim, not return the route's generic "empty".
  let notified=false;
  const scoped={...callbacks,notify:async proof=>{
   await check();const status=await callbacks.notify(proof);
   hold(['PUBLISHED','DUPLICATE'].includes(status),'PUBLICATION_SIGNAL');notified=true;
  }};
  let shared=await drainPublicationRecovery103(storage,db,scoped,true,now,true);
  const local=await drainPublicationRecovery103(localStorage,db,{...scoped,acknowledgeShared:async(claim,version)=>{
   hold(shared.status==='waiting-for-local'&&claim.attemptId===t.attemptId,'PUBLICATION_PAIR');
   hold(await acknowledgePublicationLocal103(storage,claim.attemptId,version)==='acknowledged','PUBLICATION_ACK');
   shared=await drainPublicationRecovery103(storage,db,scoped,true,now);
   hold(shared.status==='settled','PUBLICATION_SHARED');
  }},true,now,true);
  hold(['settled','not-committed'].includes(shared.status)&&shared.status===local.status,'PUBLICATION_UNSETTLED');
  hold(!(await storage.get(pubKey))&&!(await localStorage.get(pubKey))&&(await list(storage,{})).length===0&&(await list(localStorage,{})).length===0,'PUBLICATION_JOURNAL_REMAINS');
  result={status:shared.status,shared:shared.status,local:local.status,attemptId:t.attemptId,targetDigest:hash(t)};detail={shared,local,notified};
 }
 // Original function success alone is not a live completion proof: validate
 // exact projection/marker/receiver effects and cross-scope dependencies
 // through the authenticated authority. No default or boolean substitute.
 await check();
 const observed=await authority.verifySettlement({grant:g,identity,obligationDigest,result,detail});
 hold(observed?.identity===identity&&observed.obligationDigest===obligationDigest&&observed.resultDigest===hash(result)&&hex(observed.observationDigest),'EFFECT_UNVERIFIED');
 const receipt={identity,obligationDigest,kind:g.kind,phase:'SETTLED_VERIFIED',done:true,result,observationDigest:observed.observationDigest,effect:hash([identity,obligationDigest,result,observed.observationDigest])};
 await check();hold(await ledger.compareAndSwap(identity,intent,receipt)===true,'RECEIPT_CAS');return receipt;
}
