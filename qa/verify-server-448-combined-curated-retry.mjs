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
import {patchCombinedPublicLike448} from './server-448-combined-curated-retry-composition.mjs';
import {extractCuratedFunction466} from './server-active-curated-count-composition.mjs';
import {prepareCuratedLikeCount466,applyCuratedLikeCount466,CURATED_LIKE_KEY466} from './server-curated-like-count-466.mjs';
const token=process.env.CLOUDFLARE_API_TOKEN;
assert(token,'AUTH_HOLD');
const response=await fetch('https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers/workers/soridraw-explore-preview/versions/8e3295fe-a71d-4896-b1ae-d19d329da232?include=modules',{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(30000)});
const result=await response.json();
assert(response.ok&&result.success===true,'IMMUTABLE_READ_HOLD');
const module=result.result.modules.find(m=>m.name==='preview-entry.mjs');
const bytes=Buffer.from(module.content_base64,'base64');
assert.equal(createHash('sha256').update(bytes).digest('hex'),'0aa1931f59e7a7182d2b3ed49f546e00172cdad2c0213361c32b013bd366331f');
const candidate=patchCombinedPublicLike448(bytes);
const fn=candidate.inner+'\n'+candidate.wrapper;
const dir=mkdtempSync(join(tmpdir(),'retry-fence-'));
try{
 const file=join(dir,'candidate.mjs');
 writeFileSync(file,candidate.bytes,{mode:0o600});
 execFileSync(process.execPath,['--check',file],{stdio:'pipe'});
}finally{rmSync(dir,{recursive:true,force:true})}
console.log('COMBINED_CURATED_RETRY_COMPOSITION',JSON.stringify({hash:candidate.hash,callsites:candidate.callsites}));
const original=bytes.toString('utf8');
const refresh=extractCuratedFunction466(original,'refreshCuratedShared466');
const publication=extractCuratedFunction466(original,'syncCuratedPublicationResults307');
const coldRead=extractCuratedFunction466(original,'readCuratedShared466');
const authority={directRefreshUsesReconcile:refresh.includes('reconcileCuratedShared466('),publicationCallsRefresh:publication.includes('refreshCuratedShared466('),coldReadCallsRefresh:coldRead.includes('refreshCuratedShared466('),refreshUses448Lock:refresh.includes('inflightPublicRelease448')};
console.log('CURATED_EXTERNAL_WRITER_BOUNDARY',JSON.stringify(authority));
assert(authority.directRefreshUsesReconcile&&authority.publicationCallsRefresh&&authority.coldReadCallsRefresh&&!authority.refreshUses448Lock,'CURATED_EXTERNAL_WRITER_SHAPE_HOLD');
const makeProjection=new Function('ports','const {serverCuratedLike466,readCanonicalPublicLikeStates416,patchExactPublicCards416,patchExactPublicProfiles416,patchLatestPublicFeed416,rebuildPopularPublicFeed416}=ports;return ('+candidate.projection+');');
const make=new Function('ports', 'const {reserveCallbackIdentity448,readPublicLikeReleaseState416,clearPublicLikeReleaseStorage416,savePublicLikeCheckpoint416,markPublicLikePublished416,PUBLIC_LIKE_RELEASE_KEY_416,preparePublicLikeManifest416,sendPublicLikeRelease416,planPublicLikeCountsFromMembership448,applyPublicLikeCountPlan448,materializePublicLikeProjection416,readCheckpointRows448,CHECKPOINT_KIND_448}=ports; '+fn+'\nreturn releaseDueCommonPublicLikeWindow448;');
const {publishPublicLikeRelease416}=await import(pathToFileURL(resolve(process.argv[2],'server-source/recovery/preview-971b666f078a/functions/src/exploreLikePublicRelease416.ts')));
const T=1800000000000,secret='synthetic-test-secret-not-a-live-credential-416';
const a={trackId:'synthetic-a',ownerUid:'synthetic-owner'},b={trackId:'synthetic-b',ownerUid:'synthetic-owner'};
const windowId='11111111-1111-4111-8111-111111111111',nextId='22222222-2222-4222-8222-222222222222';
const curatedRow=(id,count=0)=>({track:{id,ownerUid:'synthetic-owner',likeCount:count,stats:{likeCount:count,playCount:11},title:'keep-'+id},curation:{sortOrder:id===a.trackId?1:2}});
const curatedSnapshot=()=>({schemaVersion:466,collection:'soridraw',memberIds:[a.trackId,b.trackId],rowVersions:[[a.trackId,1],[b.trackId,2]],payload:{ok:true,data:{collection:'soridraw',items:[curatedRow(a.trackId),curatedRow(b.trackId)]}},updatedAt:1,other:'preserved'});
function scenario(){
 let now=T,deadline=T,id=windowId,rows=[a,b],checkpoint=null,marker=null,signal=null,failSignal=true,cleared=0,lastCode='',callbacks=0,applies=0,canonical=0,projections=0,failBeforeProjection=false,loseAck=false;
 let snapshot=curatedSnapshot(),etag=1,curatedReads=0,curatedWrites=0,conflictOnce=false,enabled=true,externalD1Only=false;
 const r2={async get(key){assert.equal(key,CURATED_LIKE_KEY466);curatedReads++;const body=JSON.stringify(snapshot);return {etag:'e'+etag,text:async()=>body,httpMetadata:{contentType:'application/json'},customMetadata:{other:'keep'}}},
 async put(key,body,{onlyIf}){assert.equal(key,CURATED_LIKE_KEY466);
  if(conflictOnce){conflictOnce=false;etag++;snapshot={...snapshot,memberIds:[b.trackId],rowVersions:[[b.trackId,2]],payload:{...snapshot.payload,data:{...snapshot.payload.data,items:snapshot.payload.data.items.filter(x=>x.track.id===b.trackId)}}};}
  if(onlyIf?.etagMatches!=='e'+etag)return null;
  snapshot=JSON.parse(body);curatedWrites++;etag++;return {etag:'e'+etag};
 }};
 const env={PROFILE_MEDIA:r2,SORIDRAW_CURATED_SHARED_V466:'1',SORIDRAW_CURATED_ALL_WRITERS_READY466:'1'};
 const other=async()=>({reads:0,writes:0,rankReadQueries:0});
 const project=makeProjection({serverCuratedLike466:{prepareCuratedLikeCount466,applyCuratedLikeCount466},
   readCanonicalPublicLikeStates416:async()=>({states:new Map(rows.map(x=>[x.trackId,{...x,likeCount:canonical}])),missingIds:[],readQueries:1}),
   patchExactPublicCards416:other,patchExactPublicProfiles416:other,patchLatestPublicFeed416:other,
   rebuildPopularPublicFeed416:async()=>{if(externalD1Only){externalD1Only=false;canonical=9}return other()}
 });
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
  materializePublicLikeProjection416:async options=>{projections++;if(failBeforeProjection){failBeforeProjection=false;throw Error('INJECTED_PROJECTION_FAILURE')}return project(options)},
  preparePublicLikeManifest416:async(r,rs)=>({inlineRows:rs,manifest416:null,r2Reads:0,r2Writes:0}),
  sendPublicLikeRelease416:async({claim})=>{
   callbacks++; const raw=JSON.stringify(claim);
   try{const result=await publishPublicLikeRelease416(db,raw,createHmac('sha256',secret).update(raw).digest('hex'),secret,now);if(loseAck){loseAck=false;throw Error('INJECTED_ACK_LOST')}return result}
   catch(e){lastCode=e.message;throw e}
  }
 });
 return {run:()=>release({db:{},r2,storage,curatedEnv466:env,releaseEndpoint:'synthetic',releaseSecret:secret,nowMs:now}),
  advance:()=>{now+=8000},rows:r=>{rows=r},next:()=>{now+=60000;deadline=now;id=nextId;rows=[a,b]},
  legacy:()=>{delete checkpoint.retryFenceVersion448;delete checkpoint.callbackIdentity448},canonical:v=>{canonical=v},failProjection:()=>{failBeforeProjection=true},ackLoss:()=>{loseAck=true;failSignal=false},conflict:()=>{conflictOnce=true},off:()=>{env.SORIDRAW_CURATED_SHARED_V466='0'},d1OnlyRace:()=>{externalD1Only=true},state:()=>({snapshot:structuredClone(snapshot),curatedReads,curatedWrites,applies,canonical,projections,marker:structuredClone(marker),signal:structuredClone(signal),checkpoint:structuredClone(checkpoint),cleared,callbacks,lastCode})};
}
const lost=scenario();lost.ackLoss();
await assert.rejects(lost.run(),/INJECTED_ACK_LOST/);
const first=lost.state();
assert.equal(first.marker.status,'PUBLISHED');
assert.equal(first.curatedWrites,1);
assert(first.snapshot.payload.data.items.every(x=>x.track.likeCount===1&&x.track.stats.likeCount===1&&x.track.stats.playCount===11));
assert.deepEqual(first.snapshot.rowVersions,[[a.trackId,1],[b.trackId,2]]);
lost.canonical(7);lost.advance();lost.conflict();
await assert.rejects(lost.run(),/466_LIKE_CAS_RETRY/);
assert.equal(lost.state().callbacks,1);assert.equal(lost.state().applies,1);assert.equal(lost.state().cleared,0);
await lost.run();
const recovered=lost.state();
assert.equal(recovered.canonical,7);assert.equal(recovered.applies,1);assert.equal(recovered.cleared,1);
assert.equal(recovered.callbacks,2);assert.equal(recovered.curatedWrites,2);
assert.deepEqual(recovered.snapshot.memberIds,[b.trackId]);
assert.equal(recovered.snapshot.payload.data.items[0].track.likeCount,7);
assert.equal(recovered.snapshot.payload.data.items[0].track.stats.likeCount,7);
assert.equal(recovered.snapshot.payload.data.items[0].track.stats.playCount,11);
assert.equal(recovered.snapshot.other,'preserved');
console.log('COMBINED_CURATED_CAS_RETRY_NO_RESURRECTION_PASS');
const off=scenario();off.off();off.ackLoss();await assert.rejects(off.run(),/INJECTED_ACK_LOST/);await off.run();
assert.equal(off.state().curatedReads,0);assert.equal(off.state().curatedWrites,0);assert.equal(off.state().cleared,1);
console.log('COMBINED_CURATED_OFF_ZERO_R2_PASS');
const d1=scenario();d1.ackLoss();d1.d1OnlyRace();
await assert.rejects(d1.run(),/INJECTED_ACK_LOST/);
assert.equal(d1.state().canonical,9);
assert.equal(d1.state().snapshot.payload.data.items[0].track.likeCount,1);
await d1.run();assert.equal(d1.state().snapshot.payload.data.items[0].track.likeCount,9);
assert.equal(d1.state().applies,1);
console.log('COMBINED_EXTERNAL_D1_ONLY_RACE_REPRODUCED');
console.log('SCOPE: exact immutable combined candidate and real extracted materializer; mocked D1/R2/RTDB/HTTP; external writer race remains HOLD');
