// Exact active sender coordinator + archived receiver; injected storage/SQL/R2/HTTP only.
// No business endpoint is called; provider GET is immutable version metadata.
import assert from 'node:assert/strict';
import {createHash,createHmac} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const token=process.env.CLOUDFLARE_API_TOKEN;
assert(token,'AUTH_HOLD');
const response=await fetch('https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers/workers/soridraw-explore-preview/versions/8e3295fe-a71d-4896-b1ae-d19d329da232?include=modules',{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(30000)});
const result=await response.json();
assert(response.ok&&result.success===true,'IMMUTABLE_READ_HOLD');
const module=result.result.modules.find(m=>m.name==='preview-entry.mjs');
const bytes=Buffer.from(module.content_base64,'base64');
assert.equal(createHash('sha256').update(bytes).digest('hex'),'0aa1931f59e7a7182d2b3ed49f546e00172cdad2c0213361c32b013bd366331f');
const src=bytes.toString('utf8');
const anchor='async function releaseDueCommonPublicLikeWindow448(';
assert.equal(src.split(anchor).length,2,'EXACT_FUNCTION_HOLD');
const start=src.indexOf(anchor),end=src.indexOf('\n}\n',start)+2;
assert(end>start&&end-start<25000,'FUNCTION_BOUNDARY_HOLD');
const fn=src.slice(start,end);
assert.match(fn,/await savePublicLikeCheckpoint416/);
assert.match(fn,/await materializePublicLikeProjection416/);
assert.match(fn,/await sendPublicLikeRelease416/);
const make=new Function('ports', 'const {readPublicLikeReleaseState416,clearPublicLikeReleaseStorage416,savePublicLikeCheckpoint416,markPublicLikePublished416,PUBLIC_LIKE_RELEASE_KEY_416,preparePublicLikeManifest416,sendPublicLikeRelease416,planPublicLikeCountsFromMembership448,applyPublicLikeCountPlan448,materializePublicLikeProjection416,readCheckpointRows448,CHECKPOINT_KIND_448}=ports; return ('+fn+');');
const {publishPublicLikeRelease416}=await import(pathToFileURL(resolve(process.argv[2],'server-source/recovery/preview-971b666f078a/functions/src/exploreLikePublicRelease416.ts')));
const T=1800000000000,secret='synthetic-test-secret-not-a-live-credential-416';
const a={trackId:'synthetic-a',ownerUid:'synthetic-owner'},b={trackId:'synthetic-b',ownerUid:'synthetic-owner'};
const windowId='11111111-1111-4111-8111-111111111111',nextId='22222222-2222-4222-8222-222222222222';
function scenario(){
 let now=T,deadline=T,id=windowId,rows=[a,b],checkpoint=null,marker=null,signal=null,failSignal=true,cleared=0,lastCode='',callbacks=0;
 const cpKey='stage416/public/release';
 const db={ref(path){return {async transaction(update){
  const isMarker=path==='publicLikeRelease416';
  if(!isMarker&&failSignal){failSignal=false;throw Error('INJECTED_SIGNAL_FAILURE')}
  const before=structuredClone(isMarker?marker:signal);
  const value=update(before);
  if(value!==undefined){if(isMarker)marker=structuredClone(value);else signal=structuredClone(value)}
  return {committed:value!==undefined,snapshot:{val:()=>structuredClone(isMarker?marker:signal)}};
 }}}};
 const state=()=>({exists:true,due:true,blockedUnacked:false,window:{windowId:id,deadlineAtMs:deadline},releaseToken:'stage416-public-'+id,trackIds:[a.trackId,b.trackId],checkpoint:structuredClone(checkpoint)});
 const storage={get:async()=>structuredClone(checkpoint),put:async(k,v)=>{assert.equal(k,cpKey);checkpoint=structuredClone(v)}};
 const release=make({
  CHECKPOINT_KIND_448:'common-public-like-plan-448',PUBLIC_LIKE_RELEASE_KEY_416:cpKey,
  readPublicLikeReleaseState416:async()=>state(),
  clearPublicLikeReleaseStorage416:async()=>{cleared++;checkpoint=null;return {cleared:true}},
  savePublicLikeCheckpoint416:async(s,c)=>{checkpoint=structuredClone(c)},
  markPublicLikePublished416:async()=>{checkpoint.published=true},
  readCheckpointRows448:c=>structuredClone(c.claim.rows),
  planPublicLikeCountsFromMembership448:async()=>({changedRows:[a,b].map(x=>({trackId:x.trackId,targetLikeCount:1})),requestedTracks:2,d1ReadQueries:1}),
  applyPublicLikeCountPlan448:async()=>({d1Writes:0}),
  materializePublicLikeProjection416:async()=>({releaseRows:structuredClone(rows)}),
  preparePublicLikeManifest416:async(r,rs)=>({inlineRows:rs,manifest416:null,r2Reads:0,r2Writes:0}),
  sendPublicLikeRelease416:async({claim})=>{
   callbacks++; const raw=JSON.stringify(claim);
   try{return await publishPublicLikeRelease416(db,raw,createHmac('sha256',secret).update(raw).digest('hex'),secret,now)}
   catch(e){lastCode=e.message;throw e}
  }
 });
 return {run:()=>release({db:{},r2:{},storage,releaseEndpoint:'synthetic',releaseSecret:secret,nowMs:now}),
  advance:()=>{now+=8000},rows:r=>{rows=r},next:()=>{now+=60000;deadline=now;id=nextId;rows=[a,b]},
  state:()=>({marker:structuredClone(marker),signal:structuredClone(signal),cleared,callbacks,lastCode})};
}
const same=scenario();
await assert.rejects(same.run(),/INJECTED_SIGNAL_FAILURE/);
assert.equal(same.state().marker.status,'PENDING');
same.advance();await same.run();
assert.equal(same.state().marker.status,'PUBLISHED');
assert.equal(same.state().cleared,1);
console.log('SAME_CLAIM_RETRY_RECOVERS_PASS');
const changed=scenario();
await assert.rejects(changed.run(),/INJECTED_SIGNAL_FAILURE/);
changed.advance();changed.rows([a]);
await assert.rejects(changed.run(),/416_PUBLIC_RELEASE_IDENTITY_CONFLICT/);
assert.equal(changed.state().marker.status,'PENDING');
assert.equal(changed.state().cleared,0);
console.log('CHANGED_PROJECTION_RETRY_IDENTITY_CONFLICT_REPRODUCED');
const empty=scenario();
await assert.rejects(empty.run(),/INJECTED_SIGNAL_FAILURE/);
empty.advance();empty.rows([]);await empty.run();
assert.equal(empty.state().marker.status,'PENDING');
assert.equal(empty.state().cleared,1);
assert.equal(empty.state().callbacks,1);
empty.next();await assert.rejects(empty.run(),/416_PUBLIC_PRIOR_RELEASE_PENDING/);
console.log('EMPTY_PROJECTION_RETRY_ORPHAN_PENDING_REPRODUCED');
console.log('SCOPE: pinned immutable coordinator and archived receiver; mocked I/O, no live incident attribution or runtime receiver digest claim');
