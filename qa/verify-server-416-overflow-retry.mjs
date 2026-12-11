// Exact active sender coordinator + archived receiver; injected storage/SQL/R2/HTTP only.
// No business endpoint is called; provider GET is immutable version metadata.
import assert from 'node:assert/strict';
import {createHash,createHmac} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve,join} from 'node:path';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {reserveCallbackIdentity448} from './server-448-callback-identity-fence.mjs';
import {patchOverflowRetry416,extractManifestPort416} from './server-416-overflow-retry-composition.mjs';
const token=process.env.CLOUDFLARE_API_TOKEN;
assert(token,'AUTH_HOLD');
const response=await fetch('https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers/workers/soridraw-explore-preview/versions/8e3295fe-a71d-4896-b1ae-d19d329da232?include=modules',{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(30000)});
const result=await response.json();
assert(response.ok&&result.success===true,'IMMUTABLE_READ_HOLD');
const module=result.result.modules.find(m=>m.name==='preview-entry.mjs');
const bytes=Buffer.from(module.content_base64,'base64');
assert.equal(createHash('sha256').update(bytes).digest('hex'),'0aa1931f59e7a7182d2b3ed49f546e00172cdad2c0213361c32b013bd366331f');
const candidate=patchOverflowRetry416(bytes);
const prepareActive=extractManifestPort416(bytes.toString('utf8'),candidate.manifestBefore);
const prepareGuarded=extractManifestPort416(candidate.bytes.toString('utf8'),candidate.manifestAfter);
const fn=candidate.inner+'\n'+candidate.wrapper;
const dir=mkdtempSync(join(tmpdir(),'retry-fence-'));
try{
 const file=join(dir,'candidate.mjs');
 writeFileSync(file,candidate.bytes,{mode:0o600});
 execFileSync(process.execPath,['--check',file],{stdio:'pipe'});
}finally{rmSync(dir,{recursive:true,force:true})}
console.log('OVERFLOW_RETRY_COMPOSITION',JSON.stringify({hash:candidate.hash,callsites:candidate.callsites}));
const make=new Function('ports', 'const {reserveCallbackIdentity448,readPublicLikeReleaseState416,clearPublicLikeReleaseStorage416,savePublicLikeCheckpoint416,markPublicLikePublished416,PUBLIC_LIKE_RELEASE_KEY_416,preparePublicLikeManifest416,sendPublicLikeRelease416,planPublicLikeCountsFromMembership448,applyPublicLikeCountPlan448,materializePublicLikeProjection416,readCheckpointRows448,CHECKPOINT_KIND_448}=ports; '+fn+'\nreturn releaseDueCommonPublicLikeWindow448;');
const {publishPublicLikeRelease416}=await import(pathToFileURL(resolve(process.argv[2],'server-source/recovery/preview-971b666f078a/functions/src/exploreLikePublicRelease416.ts')));
const T=1800000000000,secret='synthetic-test-secret-not-a-live-credential-416';
const a={trackId:'synthetic-a',ownerUid:'synthetic-owner'},b={trackId:'synthetic-b',ownerUid:'synthetic-owner'};
const windowId='11111111-1111-4111-8111-111111111111',nextId='22222222-2222-4222-8222-222222222222';
const big=Array.from({length:300},(_,i)=>({trackId:'synthetic-'+String(i).padStart(4,'0'),ownerUid:'synthetic-owner'}));
function bucket(){
 const objects=new Map();let reads=0,writes=0,attempts=0;
 return {async get(key){reads++;const o=objects.get(key);return o?{etag:o.etag,text:async()=>o.body}:null},
 async put(key,body,{onlyIf}){attempts++;const prior=objects.get(key);
  if(prior?onlyIf?.etagMatches!==prior.etag:onlyIf?.etagDoesNotMatch!=='*')return null;
  writes++;const etag='e'+writes;objects.set(key,{etag,body});return {etag};
 },stats:()=>({reads,writes,attempts}),snapshot:()=>structuredClone(objects)};
}
function scenario(){
 let now=T,deadline=T,id=windowId,rows=big,checkpoint=null,marker=null,signal=null,failSignal=true,cleared=0,lastCode='',callbacks=0,applies=0,canonical=0,projections=0,failBeforeProjection=false,loseAck=false;
 const cpKey='stage416/public/release';
 const r2=bucket();let lastClaim=null,receipts=[];
 const db={ref(path){return {async transaction(update){
  const isMarker=path==='publicLikeRelease416';
  if(!isMarker&&failSignal){failSignal=false;throw Error('INJECTED_SIGNAL_FAILURE')}
  const before=structuredClone(isMarker?marker:signal);
  const value=update(before);
  if(value!==undefined){if(isMarker)marker=structuredClone(value);else signal=structuredClone(value)}
  return {committed:value!==undefined,snapshot:{val:()=>structuredClone(isMarker?marker:signal)}};
 }}}};
 const state=()=>({exists:cleared===0,due:true,blockedUnacked:false,window:{windowId:id,deadlineAtMs:deadline},releaseToken:'stage416-public-'+id,trackIds:[a.trackId,b.trackId],checkpoint:structuredClone(checkpoint)});
 const storage={get:async()=>structuredClone(checkpoint),put:async(k,v)=>{assert.equal(k,cpKey);checkpoint=structuredClone(v)}};
 storage.transaction=async fn=>fn(storage);
 const release=make({reserveCallbackIdentity448,
  CHECKPOINT_KIND_448:'common-public-like-plan-448',PUBLIC_LIKE_RELEASE_KEY_416:cpKey,
  readPublicLikeReleaseState416:async()=>state(),
  clearPublicLikeReleaseStorage416:async()=>{cleared++;checkpoint=null;return {cleared:true}},
  savePublicLikeCheckpoint416:async(s,c)=>{checkpoint=structuredClone(c)},
  markPublicLikePublished416:async()=>{checkpoint.published=true},
  readCheckpointRows448:c=>structuredClone(c.claim.rows),
  planPublicLikeCountsFromMembership448:async()=>({changedRows:[a,b].map(x=>({trackId:x.trackId,targetLikeCount:1})),requestedTracks:2,d1ReadQueries:1}),
  applyPublicLikeCountPlan448:async()=>{applies++;canonical=1;return {d1Writes:1}},
  materializePublicLikeProjection416:async()=>{projections++;if(failBeforeProjection){failBeforeProjection=false;throw Error('INJECTED_PROJECTION_FAILURE')}return {releaseRows:structuredClone(rows)}},
  preparePublicLikeManifest416:prepareGuarded,
  sendPublicLikeRelease416:async({claim})=>{
   callbacks++; lastClaim=structuredClone(claim); const raw=JSON.stringify(claim);
   try{const result=await publishPublicLikeRelease416(db,raw,createHmac('sha256',secret).update(raw).digest('hex'),secret,now);receipts.push(result.status);if(loseAck){loseAck=false;throw Error('INJECTED_ACK_LOST')}return result}
   catch(e){lastCode=e.message;throw e}
  }
 });
 return {run:()=>release({db:{},r2,storage,releaseEndpoint:'synthetic',releaseSecret:secret,nowMs:now}),
  advance:()=>{now+=8000},rows:r=>{rows=r},next:()=>{now+=60000;deadline=now;id=nextId;rows=[a,b]},
  legacy:()=>{delete checkpoint.retryFenceVersion448;delete checkpoint.callbackIdentity448},canonical:v=>{canonical=v},failProjection:()=>{failBeforeProjection=true},ackLoss:()=>{loseAck=true;failSignal=false},state:()=>({r2:r2.stats(),lastClaim:structuredClone(lastClaim),receipts:[...receipts],applies,canonical,projections,marker:structuredClone(marker),signal:structuredClone(signal),checkpoint:structuredClone(checkpoint),cleared,callbacks,lastCode})};
}
const lost=scenario();lost.ackLoss();
await assert.rejects(lost.run(),/INJECTED_ACK_LOST/);
const first=lost.state();assert.equal(first.marker.status,'PUBLISHED');
assert.equal(first.lastClaim.rows.length,256);
assert.equal(first.lastClaim.manifest416.count,300);
assert.equal(first.r2.writes,1);
lost.rows([...big].reverse());lost.advance();await lost.run();
const second=lost.state();
assert.deepEqual({...second.lastClaim,signedAtMs:0},{...first.lastClaim,signedAtMs:0});
assert.equal(second.r2.writes,1);assert.equal(second.applies,1);
assert.deepEqual(second.receipts,['PUBLISHED','DUPLICATE']);assert.equal(second.cleared,1);
console.log('OVERFLOW_300_EXACT_RECEIVER_DUPLICATE_PASS');
const pending=scenario();await assert.rejects(pending.run(),/INJECTED_SIGNAL_FAILURE/);
const reserved=pending.state();assert.equal(reserved.marker.status,'PENDING');
pending.rows(big.slice(0,299));await assert.rejects(pending.run(),/448_CALLBACK_FENCE_DRIFT_HOLD/);
assert.equal(pending.state().r2.writes,1);assert.equal(pending.state().callbacks,1);assert.equal(pending.state().cleared,0);
pending.rows(big);await pending.run();assert.equal(pending.state().marker.status,'PUBLISHED');
assert.equal(pending.state().r2.writes,1);
console.log('OVERFLOW_CHANGED_SUFFIX_HOLD_EXACT_RECOVERY_PASS');
const inline=bucket();const a256=await prepareGuarded(inline,big.slice(0,256),windowId,T);
assert.equal(a256.inlineRows.length,256);assert.equal(a256.manifest416,null);assert.equal(inline.stats().reads,0);assert.equal(inline.stats().writes,0);
console.log('INLINE_256_ZERO_R2_PASS');
const old=bucket();
const newerAt=T+8*60000;
const newRows=big.map(x=>({...x,trackId:'new-'+x.trackId}));
await prepareActive(old,newRows,nextId,newerAt);await prepareActive(old,big,windowId,T);
assert.equal(old.stats().writes,2);
console.log('ACTIVE_STALE_SLOT_OVERWRITE_REPRODUCED');
const protectedBucket=bucket();
const newer=await prepareGuarded(protectedBucket,newRows,nextId,newerAt);const saved=protectedBucket.snapshot();
await assert.rejects(prepareGuarded(protectedBucket,big,windowId,T),/416_PUBLIC_MANIFEST_NEWER_OR_SAME_MINUTE_HOLD/);
assert.deepEqual(protectedBucket.snapshot(),saved);assert.equal(protectedBucket.stats().writes,1);
assert.equal(newer.manifest416.count,300);
console.log('STALE_SLOT_OVERWRITE_BLOCKED_PASS');
const sameMinute=bucket();
await prepareGuarded(sameMinute,big,windowId,T);
await assert.rejects(prepareGuarded(sameMinute,newRows,nextId,T+1000),/416_PUBLIC_MANIFEST_NEWER_OR_SAME_MINUTE_HOLD/);
await assert.rejects(prepareGuarded(sameMinute,big.slice(0,299),windowId,T),/416_PUBLIC_MANIFEST_IDENTITY_DRIFT_HOLD/);
assert.equal(sameMinute.stats().writes,1);
await prepareGuarded(sameMinute,newRows,nextId,newerAt);assert.equal(sameMinute.stats().writes,2);
console.log('SAME_MINUTE_DRIFT_AND_NORMAL_ROTATION_PASS');
console.log('SCOPE: exact immutable sender and manifest port; archived receiver; synthetic storage; no operational rollout');
