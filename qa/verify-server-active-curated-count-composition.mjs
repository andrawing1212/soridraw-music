import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {patchCuratedActiveCore466,extractCuratedFunction466} from './server-active-curated-count-composition.mjs';
import {prepareCuratedLikeCount466,applyCuratedLikeCount466} from './server-curated-like-count-466.mjs';
const root='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers/';
const name='soridraw-explore-preview',version='8e3295fe-a71d-4896-b1ae-d19d329da232';
const token=process.env.CLOUDFLARE_API_TOKEN;
assert(token,'TOKEN_HOLD');
async function get(path){
 const r=await fetch(root+path,{method:'GET',headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(25000)});
 const j=await r.json().catch(()=>null);
 if(!r.ok||!j?.success)throw Error('READ_HOLD_'+r.status);
 return j.result;
}
const active=async()=>{
 const d=(await get('scripts/'+name+'/deployments?per_page=1')).deployments[0];
 assert(d.versions.length===1&&d.versions[0].version_id===version&&d.versions[0].percentage===100,'ACTIVE_DRIFT_HOLD');
};
await active();
const v=await get('workers/'+name+'/versions/'+version+'?include=modules');
const bytes=Buffer.from(v.modules.find(x=>x.name==='preview-entry.mjs')?.content_base64||'','base64');
const m=await get('scripts/'+name+'/versions/'+version);
const flag=k=>{const x=m.resources?.bindings?.find(x=>x.name===k);return (x?.text??x?.value)==='1'};
const original=bytes.toString('utf8');
const projection=extractCuratedFunction466(original,'materializePublicLikeProjection416');
const release=extractCuratedFunction466(original,'releaseDueCommonPublicLikeWindow448');
const boundary={coreHash:createHash('sha256').update(bytes).digest('hex'),projectionHash:createHash('sha256').update(projection).digest('hex'),omitsCurated:!(/curat/i.test(projection)||/curat/i.test(release)),flag:flag('SORIDRAW_CURATED_SHARED_V466'),writersReady:flag('SORIDRAW_CURATED_ALL_WRITERS_READY466'),hasWriter:original.includes('reconcileCuratedShared466'),hasEtagRevision:/function curatedSnapshotRevision466[\s\S]{0,300}(?:httpEtag|etag)/.test(original),releaseUsesProjection:release.includes('materializePublicLikeProjection416')};
console.log('EXACT_CURATED_BOUNDARY',JSON.stringify(boundary));
assert(boundary.flag&&boundary.writersReady&&boundary.omitsCurated&&boundary.hasWriter&&boundary.hasEtagRevision&&boundary.releaseUsesProjection,'WRITER_BOUNDARY_HOLD');
const candidate=patchCuratedActiveCore466(bytes);
const dir=mkdtempSync(join(tmpdir(),'curated-core-'));
try{
 const f=join(dir,'core.mjs');writeFileSync(f,candidate.bytes,{mode:0o600});
 execFileSync(process.execPath,['--check',f],{stdio:'pipe'});
}finally{rmSync(dir,{recursive:true,force:true})}
console.log('EXACT_CURATED_COMPOSITION',JSON.stringify({hash:candidate.hash,deltaBytes:candidate.bytes.length-bytes.length,syntax:'PASS'}));
const make=new Function('ports','const {serverCuratedLike466,readCanonicalPublicLikeStates416,patchExactPublicCards416,patchExactPublicProfiles416,patchLatestPublicFeed416,rebuildPopularPublicFeed416}=ports;return ('+candidate.projection+');');
const row={track:{id:'a',ownerUid:'owner',likeCount:0,stats:{likeCount:0}},curation:{sortOrder:1}};
const snapshot={schemaVersion:466,collection:'soridraw',memberIds:['a'],rowVersions:[['a',1]],payload:{ok:true,data:{collection:'soridraw',items:[row]}}};
const scenario=async({enabled=true,conflict=false,likeCount=2}={})=>{
 const trace=[];let saved;
 const r2={async get(){trace.push('curated-get');return {etag:'e',text:async()=>JSON.stringify(snapshot)}},async put(k,b,o){trace.push('curated-put');assert.equal(o.onlyIf.etagMatches,'e');saved=JSON.parse(b);return conflict?null:{etag:'next'}}};
 const env={PROFILE_MEDIA:r2,SORIDRAW_CURATED_SHARED_V466:enabled?'1':'0',SORIDRAW_CURATED_ALL_WRITERS_READY466:'1'};
 const states=new Map([['a',{trackId:'a',ownerUid:'owner',likeCount}]]);
 const other=(x)=>async()=>{trace.push(x);return {reads:1,writes:0,rankReadQueries:1}};
 const fn=make({serverCuratedLike466:{prepareCuratedLikeCount466,applyCuratedLikeCount466},
 readCanonicalPublicLikeStates416:async()=>{trace.push('canonical-read');return {states,missingIds:[],readQueries:1}},
 patchExactPublicCards416:other('cards'),patchExactPublicProfiles416:other('profiles'),patchLatestPublicFeed416:other('latest'),rebuildPopularPublicFeed416:other('popular')});
 const p=fn({db:{},r2,trackIds:['a'],curatedEnv466:env});
 if(conflict){await assert.rejects(p,/466_LIKE_CAS_RETRY/);assert.deepEqual(trace,['curated-get','canonical-read','cards','profiles','latest','popular','curated-put']);return;}
 const result=await p;
 assert.deepEqual(trace,enabled?['curated-get','canonical-read','cards','profiles','latest','popular',...(likeCount===0?[]:['curated-put'])]:['canonical-read','cards','profiles','latest','popular']);
 assert.equal(result.d1Writes,0);assert.equal(result.r2Reads,enabled?5:4);assert.equal(result.r2Writes,enabled&&likeCount!==0?1:0);
 assert.equal(result.releaseRows[0].trackId,'a');
 if(enabled&&likeCount!==0){assert.equal(saved.payload.data.items[0].track.likeCount,2);assert.equal(saved.payload.data.items[0].track.stats.likeCount,2)}
};
await scenario();await scenario({enabled:false});await scenario({likeCount:0});await scenario({conflict:true});
await active();
console.log('EXACT_CURATED_PROJECTION_FIXTURE_PASS 4 cases: enabled, off, unchanged, CAS conflict; actual extracted materializer, synthetic I/O');
