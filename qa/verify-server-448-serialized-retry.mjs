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
import {patchSerializedRetry448} from './server-448-serialized-retry-composition.mjs';
const token=process.env.CLOUDFLARE_API_TOKEN;
assert(token,'AUTH_HOLD');
const response=await fetch('https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers/workers/soridraw-explore-preview/versions/8e3295fe-a71d-4896-b1ae-d19d329da232?include=modules',{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(30000)});
const result=await response.json();
assert(response.ok&&result.success===true,'IMMUTABLE_READ_HOLD');
const module=result.result.modules.find(m=>m.name==='preview-entry.mjs');
const bytes=Buffer.from(module.content_base64,'base64');
assert.equal(createHash('sha256').update(bytes).digest('hex'),'0aa1931f59e7a7182d2b3ed49f546e00172cdad2c0213361c32b013bd366331f');
const candidate=patchSerializedRetry448(bytes);
const fn=candidate.inner+'\n'+candidate.wrapper;
const dir=mkdtempSync(join(tmpdir(),'retry-fence-'));
try{
 const file=join(dir,'candidate.mjs');
 writeFileSync(file,candidate.bytes,{mode:0o600});
 execFileSync(process.execPath,['--check',file],{stdio:'pipe'});
}finally{rmSync(dir,{recursive:true,force:true})}
console.log('SERIALIZED_RETRY_COMPOSITION',JSON.stringify({hash:candidate.hash,callsites:candidate.callsites}));
const make=new Function('ports', 'const {reserveCallbackIdentity448,readPublicLikeReleaseState416,clearPublicLikeReleaseStorage416,savePublicLikeCheckpoint416,markPublicLikePublished416,PUBLIC_LIKE_RELEASE_KEY_416,preparePublicLikeManifest416,sendPublicLikeRelease416,planPublicLikeCountsFromMembership448,applyPublicLikeCountPlan448,materializePublicLikeProjection416,readCheckpointRows448,CHECKPOINT_KIND_448}=ports; '+fn+'\nreturn releaseDueCommonPublicLikeWindow448;');
const {publishPublicLikeRelease416}=await import(pathToFileURL(resolve(process.argv[2],'server-source/recovery/preview-971b666f078a/functions/src/exploreLikePublicRelease416.ts')));
const T=1800000000000,secret='synthetic-test-secret-not-a-live-credential-416';
const a={trackId:'synthetic-a',ownerUid:'synthetic-owner'},b={trackId:'synthetic-b',ownerUid:'synthetic-owner'};
const windowId='11111111-1111-4111-8111-111111111111',nextId='22222222-2222-4222-8222-222222222222';
function scenario(){
 let now=T,deadline=T,id=windowId,rows=[a,b],checkpoint=null,marker=null,signal=null,failSignal=true,cleared=0,lastCode='',callbacks=0,applies=0,canonical=0,projections=0,failBeforeProjection=false,loseAck=false;
 const cpKey='stage416/public/release';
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
  preparePublicLikeManifest416:async(r,rs)=>({inlineRows:rs,manifest416:null,r2Reads:0,r2Writes:0}),
  sendPublicLikeRelease416:async({claim})=>{
   callbacks++; const raw=JSON.stringify(claim);
   try{const result=await publishPublicLikeRelease416(db,raw,createHmac('sha256',secret).update(raw).digest('hex'),secret,now);if(loseAck){loseAck=false;throw Error('INJECTED_ACK_LOST')}return result}
   catch(e){lastCode=e.message;throw e}
  }
 });
 return {run:()=>release({db:{},r2:{},storage,releaseEndpoint:'synthetic',releaseSecret:secret,nowMs:now}),
  advance:()=>{now+=8000},rows:r=>{rows=r},next:()=>{now+=60000;deadline=now;id=nextId;rows=[a,b]},
  legacy:()=>{delete checkpoint.retryFenceVersion448;delete checkpoint.callbackIdentity448},canonical:v=>{canonical=v},failProjection:()=>{failBeforeProjection=true},ackLoss:()=>{loseAck=true;failSignal=false},state:()=>({applies,canonical,projections,marker:structuredClone(marker),signal:structuredClone(signal),checkpoint:structuredClone(checkpoint),cleared,callbacks,lastCode})};
}
const overlap=scenario();
const p=overlap.run(),q=overlap.run();
assert.equal(p,q);
const outcomes=await Promise.allSettled([p,q]);
assert(outcomes.every(o=>o.status==='rejected'&&/INJECTED_SIGNAL_FAILURE/.test(o.reason.message)));
assert.equal(overlap.state().applies,1);
assert.equal(overlap.state().callbacks,1);
overlap.canonical(7);
overlap.advance();
const r=overlap.run(),t=overlap.run();
assert.equal(r,t);
await Promise.all([r,t]);
assert.equal(overlap.state().applies,1);
assert.equal(overlap.state().canonical,7);
assert.equal(overlap.state().projections,2);
assert.equal(overlap.state().callbacks,2);
assert.equal(overlap.state().cleared,1);
assert.equal(overlap.state().marker.status,'PUBLISHED');
console.log('SINGLEFLIGHT_AND_NEWER_CANONICAL_PRESERVED_PASS');
const drift=scenario();
await assert.rejects(drift.run(),/INJECTED_SIGNAL_FAILURE/);
drift.canonical(9);drift.rows([]);
await assert.rejects(drift.run(),/448_CALLBACK_FENCE_DRIFT_HOLD/);
assert.equal(drift.state().canonical,9);
assert.equal(drift.state().applies,1);
assert.equal(drift.state().cleared,0);
assert.equal(drift.state().callbacks,1);
console.log('EMPTY_DRIFT_NO_STALE_APPLY_PASS');
const before=scenario();
before.failProjection();
await assert.rejects(before.run(),/INJECTED_PROJECTION_FAILURE/);
assert.equal(before.state().checkpoint.callbackIdentity448,undefined);
assert.equal(before.state().callbacks,0);
await assert.rejects(before.run(),/INJECTED_SIGNAL_FAILURE/);
assert.equal(before.state().applies,2);
await before.run();
assert.equal(before.state().applies,2);
assert.equal(before.state().marker.status,'PUBLISHED');
console.log('PRE_IDENTITY_FAILURE_RETRY_PASS');
const lost=scenario();
lost.ackLoss();
await assert.rejects(lost.run(),/INJECTED_ACK_LOST/);
assert.equal(lost.state().marker.status,'PUBLISHED');
lost.canonical(8);await lost.run();
assert.equal(lost.state().applies,1);
assert.equal(lost.state().canonical,8);
assert.equal(lost.state().cleared,1);
console.log('LOST_ACK_DUPLICATE_RECOVERY_PASS');
const calls=[];
const sharedWrapper=new Function('inner','const releaseDueCommonPublicLikeWindowInner448=inner; '+candidate.wrapper+'; return releaseDueCommonPublicLikeWindow448;')(async options=>{calls.push(options.storage);return options.storage});
const storageA={},storageB={};
const pa=sharedWrapper({storage:storageA}),pb=sharedWrapper({storage:storageB});
assert.notEqual(pa,pb);
assert.equal(sharedWrapper({storage:storageA}),pa);
assert.deepEqual(await Promise.all([pa,pb]),[storageA,storageB]);
assert.deepEqual(calls,[storageA,storageB]);
console.log('DISTINCT_STORAGE_NOT_GLOBAL_LOCK_PASS');
console.log('SCOPE: exact immutable sender and archived receiver; synthetic IO; cross-environment writer authority and permanent row drift unresolved');
