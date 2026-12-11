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
import {patchCuratedPostconfirm448,hasCanonicalApplied448,rememberCanonicalApplied448,confirmChangedCurated466,appliedPlanDigest448} from './server-448-curated-postconfirm-composition.mjs';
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
const candidate=patchCuratedPostconfirm448(bytes);
const fn=candidate.inner+'\n'+candidate.wrapper;
const dir=mkdtempSync(join(tmpdir(),'retry-fence-'));
try{
 const file=join(dir,'candidate.mjs');
 writeFileSync(file,candidate.bytes,{mode:0o600});
 execFileSync(process.execPath,['--check',file],{stdio:'pipe'});
}finally{rmSync(dir,{recursive:true,force:true})}
console.log('COMBINED_CURATED_RETRY_COMPOSITION',JSON.stringify({hash:candidate.hash,callsites:candidate.callsites}));
const original=bytes.toString('utf8');
const readCheckpointSrc=extractCuratedFunction466(original,'readPublicLikeCheckpoint416');
assert(readCheckpointSrc.includes('rowChunks')&&readCheckpointSrc.includes('claim')&&readCheckpointSrc.includes('rows'),'CHECKPOINT_CHUNK_READER_HOLD');
const cpKeyActual='stage416/public/release';
const readActual=new Function('PUBLIC_LIKE_RELEASE_KEY_416',readCheckpointSrc+'\nreturn readPublicLikeCheckpoint416;')(cpKeyActual);
const chunksOf=(checkpoint)=>{
 const rows=checkpoint.claim.rows,rowChunks=Math.ceil(rows.length/100);
 const {rows:omitted,...claim}=checkpoint.claim;
 return new Map([[cpKeyActual,{...checkpoint,rowChunks,claim}],...Array.from({length:rowChunks},(_,i)=>[cpKeyActual+'/'+i,structuredClone(rows.slice(i*100,i*100+100))])]);
};
const cpLarge={windowId:'11111111-1111-4111-8111-111111111111',retryFenceVersion448:1,published:false,claim:{rows:Array.from({length:101},(_,i)=>({trackId:'synthetic-'+i,targetLikeCount:i}))}};
const large=chunksOf(cpLarge);let metaWrites=0;
const chunkStorage={get:async k=>structuredClone(large.get(k)),put:async(k,v)=>{assert.equal(k,cpKeyActual);assert(!('rows' in v.claim));large.set(k,structuredClone(v));metaWrites++}};
chunkStorage.transaction=async fn=>fn(chunkStorage);
const priorFailure=async()=>{const meta=await chunkStorage.get(cpKeyActual);if(JSON.stringify(meta?.claim?.rows)!==JSON.stringify(cpLarge.claim.rows))throw Error('448_APPLIED_CHECKPOINT_HOLD')};
await assert.rejects(priorFailure(),/448_APPLIED_CHECKPOINT_HOLD/);
console.log('CHUNKED_PREVIOUS_METADATA_COMPARISON_REPRODUCED');
const persisted=await rememberCanonicalApplied448(chunkStorage,cpKeyActual,cpLarge,cpLarge.windowId,readActual);
assert.equal(persisted.claim.rows.length,101);assert.equal(metaWrites,1);
assert.deepEqual(large.get(cpKeyActual+'/0'),cpLarge.claim.rows.slice(0,100));
assert.deepEqual(large.get(cpKeyActual+'/1'),cpLarge.claim.rows.slice(100));
assert(await hasCanonicalApplied448(await readActual(chunkStorage),cpLarge.windowId));
await rememberCanonicalApplied448(chunkStorage,cpKeyActual,cpLarge,cpLarge.windowId,readActual);assert.equal(metaWrites,1);
console.log('CHUNKED_101_RECEIPT_METADATA_ONLY_RETRY_PASS');
large.get(cpKeyActual+'/1')[0].targetLikeCount=999;
await assert.rejects(rememberCanonicalApplied448(chunkStorage,cpKeyActual,cpLarge,cpLarge.windowId,readActual),/448_APPLIED_CHECKPOINT_HOLD/);assert.equal(metaWrites,1);
large.delete(cpKeyActual+'/1');
await assert.rejects(rememberCanonicalApplied448(chunkStorage,cpKeyActual,cpLarge,cpLarge.windowId,readActual),/416_PUBLIC_CHECKPOINT_INCOMPLETE/);assert.equal(metaWrites,1);
console.log('CHUNKED_DRIFT_MISSING_CHUNK_HOLD_PASS');
const refresh=extractCuratedFunction466(original,'refreshCuratedShared466');
const publication=extractCuratedFunction466(original,'syncCuratedPublicationResults307');
const coldRead=extractCuratedFunction466(original,'readCuratedShared466');
const authority={directRefreshUsesReconcile:refresh.includes('reconcileCuratedShared466('),publicationCallsRefresh:publication.includes('refreshCuratedShared466('),coldReadCallsRefresh:coldRead.includes('refreshCuratedShared466('),refreshUses448Lock:refresh.includes('inflightPublicRelease448')};
console.log('CURATED_EXTERNAL_WRITER_BOUNDARY',JSON.stringify(authority));
assert(authority.directRefreshUsesReconcile&&authority.publicationCallsRefresh&&authority.coldReadCallsRefresh&&!authority.refreshUses448Lock,'CURATED_EXTERNAL_WRITER_SHAPE_HOLD');
const makeProjection=new Function('ports','const {confirmChangedCurated466,serverCuratedLike466,readCanonicalPublicLikeStates416,patchExactPublicCards416,patchExactPublicProfiles416,patchLatestPublicFeed416,rebuildPopularPublicFeed416}=ports;return ('+candidate.projection+');');
const make=new Function('ports', 'const {hasCanonicalApplied448,rememberCanonicalApplied448,reserveCallbackIdentity448,readPublicLikeReleaseState416,readPublicLikeCheckpoint416,clearPublicLikeReleaseStorage416,savePublicLikeCheckpoint416,markPublicLikePublished416,PUBLIC_LIKE_RELEASE_KEY_416,preparePublicLikeManifest416,sendPublicLikeRelease416,planPublicLikeCountsFromMembership448,applyPublicLikeCountPlan448,materializePublicLikeProjection416,readCheckpointRows448,CHECKPOINT_KIND_448}=ports; '+fn+'\nreturn releaseDueCommonPublicLikeWindow448;');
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
 const project=makeProjection({confirmChangedCurated466,serverCuratedLike466:{prepareCuratedLikeCount466,applyCuratedLikeCount466},
   readCanonicalPublicLikeStates416:async(db,ids)=>({states:new Map(rows.filter(x=>ids.includes(x.trackId)).map(x=>[x.trackId,{...x,likeCount:canonical}])),missingIds:[],readQueries:1}),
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
 const release=make({hasCanonicalApplied448,rememberCanonicalApplied448,reserveCallbackIdentity448,
  CHECKPOINT_KIND_448:'common-public-like-plan-448',PUBLIC_LIKE_RELEASE_KEY_416:cpKey,
  readPublicLikeReleaseState416:async()=>state(),
  readPublicLikeCheckpoint416:async()=>structuredClone(checkpoint),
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
  legacy:()=>{delete checkpoint.retryFenceVersion448;delete checkpoint.callbackIdentity448},canonical:v=>{canonical=v},failProjection:()=>{failBeforeProjection=true},ackLoss:()=>{loseAck=true;failSignal=false},normalAck:()=>{failSignal=false},conflict:()=>{conflictOnce=true},off:()=>{env.SORIDRAW_CURATED_SHARED_V466='0'},d1OnlyRace:()=>{externalD1Only=true},state:()=>({snapshot:structuredClone(snapshot),curatedReads,curatedWrites,applies,canonical,projections,marker:structuredClone(marker),signal:structuredClone(signal),checkpoint:structuredClone(checkpoint),cleared,callbacks,lastCode})};
}
const drift=scenario();drift.normalAck();drift.d1OnlyRace();
await assert.rejects(drift.run(),/466_CONFIRM_DRIFT_HOLD/);
let v=drift.state();assert.equal(v.callbacks,0);assert.equal(v.applies,1);assert.equal(v.canonical,9);assert.equal(v.cleared,0);
assert.equal(v.checkpoint.canonicalApplied448.windowId,windowId);
drift.advance();const recovered=await drift.run();v=drift.state();
assert.equal(v.applies,1);assert.equal(v.callbacks,1);assert.equal(v.cleared,1);assert.equal(v.canonical,9);
assert(v.snapshot.payload.data.items.every(x=>x.track.likeCount===9&&x.track.stats.likeCount===9&&x.track.stats.playCount===11));
assert.equal(recovered.d1ReadQueries,2);assert.equal(recovered.d1Writes,0);
console.log('POSTCONFIRM_DRIFT_BLOCKS_CALLBACK_FRESH_RETRY_PASS');
const failure=scenario();failure.normalAck();failure.failProjection();await assert.rejects(failure.run(),/INJECTED_PROJECTION_FAILURE/);
failure.canonical(7);failure.advance();await failure.run();v=failure.state();
assert.equal(v.applies,1);assert.equal(v.callbacks,1);assert.equal(v.canonical,7);assert.equal(v.cleared,1);
assert(v.snapshot.payload.data.items.every(x=>x.track.likeCount===7));
console.log('APPLIED_RECEIPT_PRE_CALLBACK_RETRY_PRESERVES_NEWER_COUNT_PASS');
let reads=0;const read=async()=>{reads++;throw Error('UNEXPECTED_READ')};
assert.equal(await confirmChangedCurated466({}, {status:'OFF'}, {states:new Map()},read),0);
assert.equal(await confirmChangedCurated466({}, {status:'READY',matched:new Set(['not-public'])},{states:new Map()},read),0);assert.equal(reads,0);
console.log('POSTCONFIRM_OFF_UNMATCHED_ZERO_READ_PASS');
const c={windowId,retryFenceVersion448:1,claim:{rows:[{trackId:'a',targetLikeCount:1}]}};
c.canonicalApplied448={schemaVersion:1,windowId,digest:await appliedPlanDigest448(c)};
assert(await hasCanonicalApplied448(c,windowId));c.claim.rows[0].targetLikeCount=2;
await assert.rejects(hasCanonicalApplied448(c,windowId),/448_APPLIED_RECEIPT_HOLD/);
console.log('APPLIED_RECEIPT_PLAN_DRIFT_HOLD_PASS');
console.log('SCOPE: exact shared PREVIEW combined candidate; synthetic ports; one extra bounded D1 read for matched public curated IDs, one DO checkpoint metadata write after successful apply; D1-to-DO crash gap and post-confirm external race remain HOLD');
