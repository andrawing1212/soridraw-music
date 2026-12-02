// app524: execute the actual curated cache writer and settled public-like
// projection in isolated memory. Reproduces: A/B published 2, admin snapshot
// still 1, reload, and later an unlike 1. No real network/user data mutations.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import {webcrypto} from 'node:crypto';

const source=readFileSync('src/services/exploreCurationService.ts','utf8');
const page=readFileSync('src/pages/ExplorePage.tsx','utf8');
const part=(s,start,end)=>{
 const a=s.indexOf(start),b=s.indexOf(end,a+start.length);
 assert.ok(a>=0&&b>a,'MISSING_REAL_SOURCE_'+start);
 return s.slice(a,b);
};
const snippets=[
 "const SORIDRAW_CURATED_CACHE_KEY_307='test-neutral-cache';let memoryCache307=null;",
 part(source,'const readCuratedCache307 = ()','// app406: synchronous'),
 part(source,'// APP524_CURATED_MEMBERSHIP_NEVER_OVERRIDES_PUBLISHED_LIKES','// APP523_PUBLIC_CURATED_COUNT_PUBLISHED_ONLY'),
 part(source,'export const patchSoridrawCuratedPublishedLikeCount523 =','export const invalidateSoridrawCuratedCache307'),
 part(source,'const syncPublicCuratedCacheFromManaged311 =','const fetchCuratedRevision309 ='),
].join('\n').replace(/\bexport const /g,'const ');
const exec=ts.transpileModule(snippets,{compilerOptions:{
 target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None,
}}).outputText+'\n({read:readCuratedCache307,write:writeCuratedCache307,patch:patchSoridrawCuratedPublishedLikeCount523,manage:syncPublicCuratedCacheFromManaged311,project:projectSoridrawCuratedPublishedLikeCounts524,reload:()=>{memoryCache307=null;}})';
const storage=new Map();let localWrites=0,network=0;
const sandbox={localStorage:{
 getItem:k=>storage.get(k)||null,
 setItem:(k,v)=>{localWrites++;storage.set(k,v);},
},fetch:()=>{network++;throw Error('BACKEND_READ_NOT_ALLOWED')},Date};
const api=runInNewContext(exec,sandbox);
const snapshot=[{id:'song-A',title:'A',likeCount:1},{id:'song-B',title:'B',likeCount:4}];
api.write(snapshot,'unchanged-curation-revision',1000);
assert.equal(api.read().items[0].likeCount,1,'INITIAL_MANAGER_RECOMMENDATION_1');
assert.equal(api.patch('song-A',2,2000),true,'B_SETTLED_LIKE_2');
assert.equal(api.read().items[0].likeCount,2);
const before=localWrites;
assert.equal(api.patch('song-A',2,2000),false);
assert.equal(localWrites,before,'SAME_SETTLED_PUBLIC_SIGNAL_LOCAL_W0');
api.manage(snapshot,'unchanged-curation-revision',2500);
assert.equal(api.read().items[0].likeCount,2,'MANAGER_OLD_1_CANNOT_RESTORE_1');
assert.equal(api.read().revision,'unchanged-curation-revision');
api.reload();
assert.equal(api.read().items[0].likeCount,2,'FULL_PAGE_RELOAD_MUST_STAY_2');
assert.equal(api.project(snapshot)[0].likeCount,2,'ADMIN_REOPEN_MUST_STAY_2');
assert.equal(api.project(snapshot)[1].likeCount,4,'OTHER_CURATION_UNCHANGED');
api.write(snapshot,'unchanged-curation-revision',2700);
assert.equal(api.read().items[0].likeCount,2,'STALE_CURATED_R2_HTTP_MUST_NOT_REVERT_2');
assert.equal(api.patch('song-A',1,3000),true,'ACTUAL_UNLIKE_1_MUST_BE_ALLOWED');
assert.equal(api.read().items[0].likeCount,1);
assert.equal(api.patch('song-A',2,2000),false,'OLD_REORDERED_PUBLIC_CARD_REJECTED');
api.manage([{...snapshot[0],likeCount:2},snapshot[1]],'unchanged-curation-revision',3500);
assert.equal(api.read().items[0].likeCount,1,'OLDER_ADMIN_2_CANNOT_REPLACE_NEWER_UNLIKE_1');
api.reload();
assert.equal(api.read().items[0].likeCount,1,'POST_UNLIKE_RELOAD_STABLE');
assert.equal(network,0,'NO_NEW_SERVER_GET_FOR_CURATED_PUBLIC_LIKE');

const vStart='  const visibleCuratedTracks524 = useMemo(() => {';
const vEnd='  const recommendationModel221 =';
const vSrc=part(page,vStart,vEnd);
const compile=(rows,confirmed=null)=>runInNewContext(ts.transpileModule(
 vSrc+'\nvisibleCuratedTracks524;', {compilerOptions:{
 target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None,
 }}).outputText,{
 useMemo:fn=>fn(),curatedTracks307:[{id:'song-A',likeCount:1,title:'A',liked:false}],
 tracks:[],popularTracks:rows,
 readSoridrawCuratedPublishedLikeCount524:()=>confirmed,
 auth:{currentUser:null},user:null,
 overlayExploreLikeDisplayCounts:(_uid,rows)=>rows,
});
const painted=compile([{id:'song-A',likeCount:2,title:'A',liked:false}]);
assert.equal(painted[0].likeCount,2,'POPULAR_2_MUST_REPAINT_CURATED_1');
assert.equal(painted[0].liked,false,'PERSONAL_HEART_IS_UNCHANGED');
assert.equal(compile([{id:'song-A',likeCount:0}])[0].likeCount,0,
 'TRUE_UNLIKE_CAN_DECREASE_TO_ZERO');
assert.equal(compile([])[0].likeCount,1,'NO_OTHER_FEED_FALLBACK_TO_CURATED');
assert.equal(compile([{id:'song-A',likeCount:1}],2)[0].likeCount,2,
 'R2_CONFIRMED_2_OUTRANKS_OLDER_POPULAR_1');
assert.equal(compile([{id:'song-A',likeCount:2}],0)[0].likeCount,0,
 'R2_CONFIRMED_UNLIKE_0_OUTRANKS_OLDER_POPULAR_2');
assert.match(page,/readSoridrawCuratedPublishedLikeCount524\(track\.id\)/);
assert.match(page,/confirmed \?\? onScreenCounts\.get\(track\.id\)/);
assert.match(page,/visibleCuratedTracks524\.slice\(0, EXPLORE_HOME_SECTION_VISIBLE_LIMIT_304\)/);
assert.match(page,/patchSoridrawCuratedPublishedLikeCount523\(row\.trackId, card\.likeCount, card\.updatedAt\)/);
assert.match(page,/projectSoridrawCuratedPublishedLikeCounts524\(rows\)/);
assert.doesNotMatch(vSrc,/fetch\(|setInterval\(|localStorage\.setItem\(/);
console.log('APP524_PUBLIC_2_SURVIVES_STALE_ADMIN_CACHE_AND_BROWSER_RELOAD=PASS');
console.log('APP524_UNLIKE_1_OLDER_RELEASE_REORDER_AND_OTHER_TRACK_PROTECTED=PASS');
console.log('APP524_POPULAR_CURATED_RENDER_PARITY_NO_EXTRA_READS_OR_WRITES=PASS');

const whole20261202=source.replace(/^import .*;\s*$/gm,'').replace(/\bexport const /g,'const ').replace(/\bexport type /g,'type ');
const actual20261202=ts.transpileModule(whole20261202,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText;
let now20261202=120000,requests20261202=[],revision20261202='r1',rows20261202=[{id:'one',title:'One',likeCount:2}],defer20261202=null,failRevision20261202=false;
const ls20261202=new Map();
const env20261202={
 EXPLORE_API_BASE:'https://fixture.invalid',
 Date:class extends Date {static now(){return now20261202;}},
 crypto:webcrypto,TextEncoder,setTimeout:fn=>{fn();return 0;},
 console:{warn:()=>{}},recordCloudflareLocalCacheHit:()=>{},recordCloudflareResponse:()=>{},
 localStorage:{getItem:k=>ls20261202.get(k)||null,setItem:(k,v)=>ls20261202.set(k,v),removeItem:k=>ls20261202.delete(k)},
 getFirebaseAppCheckToken:async()=> 'fixture',
 fetch:async(url,init)=>{
   assert.equal(init?.method||'GET','GET');
   requests20261202.push(url);
   if(url.includes('/v1/curated-revision')){
     if(failRevision20261202)throw Error('unavailable');
     return {ok:true,json:async()=>({ok:true,data:{revision:revision20261202}})};
   }
   // Freeze the response at request time, like an actual HTTP body. A later
   // server change must not retroactively change an already-issued reply.
   const issuedRevision=revision20261202;
   const issuedRows=JSON.parse(JSON.stringify(rows20261202));
   const response={ok:true,headers:{get:()=>issuedRevision},json:async()=>({ok:true,data:{revision:issuedRevision,items:issuedRows.map(track=>({track}))}})};
   if(defer20261202&&url.includes('/v1/curated?')){
     const saved=JSON.parse(JSON.stringify(await response.json()));
     const oldRevision=revision20261202;
     await defer20261202;
     return {ok:true,headers:{get:()=>oldRevision},json:async()=>saved};
   }
   return response;
 },
};
const client20261202=runInNewContext(actual20261202+'\n({get:getSoridrawCuratedTracks307,resume:revalidateSoridrawCuratedTracks335,read:readCuratedCache307,write:writeCuratedCache307,manage:getManagedSoridrawCuratedTracks307,invalidate:invalidateSoridrawCuratedCache307,receive:receiveSoridrawCuratedRevision,fingerprint:curatedFingerprint1526})',env20261202);
const uid20261202={uid:'fixture',getIdToken:async()=> 'fixture'};
client20261202.write([{id:'old',title:'Old',likeCount:1}],'old',1);
const pair20261202=await Promise.all([client20261202.get(false),client20261202.resume()]);
assert.equal(pair20261202[0][0].id,'one');
assert.equal(pair20261202[1][0].id,'one');
assert.equal(requests20261202.length,2,'stale ordinary entry checks revision and downloads once');
await client20261202.get(false);
await client20261202.resume();
assert.equal(requests20261202.length,2,'warm mount/resume R0/W0');
now20261202+=60001;
await client20261202.get(false);
assert.equal(requests20261202.length,3,'unchanged revision: only revision GET, no list');
now20261202+=60001;
failRevision20261202=true;
assert.equal((await client20261202.get(false))[0].id,'one');
assert.equal(requests20261202.length,4,'failed revision must not trigger list download');
failRevision20261202=false;
let unblock20261202;
defer20261202=new Promise(resolve=>{unblock20261202=resolve;});
revision20261202='r2';rows20261202=[{id:'two',title:'Two',likeCount:3}];
const pending20261202=client20261202.get(false);
await new Promise(resolve=>setImmediate(resolve));
client20261202.write([{id:'newer',title:'Newer',likeCount:4}],'r3',now20261202+1);
unblock20261202();
assert.equal((await pending20261202)[0].id,'newer','late old body cannot overwrite a new snapshot');
assert.equal(client20261202.read().revision,'r3');
defer20261202=null;
revision20261202='r4';rows20261202=[{id:'four',title:'Four',likeCount:5}];
const managed20261202=await client20261202.manage(uid20261202,true);
assert.equal(managed20261202[0].id,'four');
assert.equal(client20261202.read().revision,'r4','manager uses actual body revision');
assert.doesNotMatch(source,/setInterval\(/);
console.log('APP1521_VISIBLE_CURATED_ENTRY_RESUME_DEDUPE_STALE_BODY_AND_MANAGER_REVISION=PASS');

const revSignal1526='a'.repeat(32);
const fingerprint1526=await client20261202.fingerprint(rows20261202);
const beforeRetained1526=requests20261202.length;
await client20261202.receive(1,revSignal1526,fingerprint1526);
assert.equal(requests20261202.length,beforeRetained1526,'retained same visible list, even different etag, R0');
const freshRows1526=[{id:'five',title:'Five',likeCount:7}];
const freshFingerprint1526=await client20261202.fingerprint(freshRows1526);
const oldFetch1526=env20261202.fetch;
let signalBodyCalls1526=0;
env20261202.fetch=async(url,init)=>{
 const response=await oldFetch1526(url,init);
 if(url.includes('/v1/curated?')&&++signalBodyCalls1526===1){
   revision20261202=revSignal1526;rows20261202=freshRows1526;
 }
 return response;
};
const signal1526=client20261202.receive(2,revSignal1526,freshFingerprint1526);
assert.equal(client20261202.receive(2,revSignal1526,freshFingerprint1526),signal1526);
assert.equal((await signal1526)[0].id,'five');
assert.equal(signalBodyCalls1526,2,'exactly one edge-lag retry');
assert.equal(client20261202.receive(1,revSignal1526,fingerprint1526),null,'older signal ignored');
await client20261202.receive(2,revSignal1526,freshFingerprint1526);
assert.equal(signalBodyCalls1526,2,'retained duplicate R0');
console.log('APP1526_CLIENT_RETAINED_EDGE_LAG_DEDUPE_RETRY=PASS');

assert.doesNotMatch(page,/publicSync\/soridrawCuratedRevision|receiveSoridrawCuratedRevision/);
const restart511=()=>runInNewContext(actual20261202+'\n({get:getSoridrawCuratedTracks307,resume:revalidateSoridrawCuratedTracks335,read:readCuratedCache307})',{...env20261202});
env20261202.fetch=oldFetch1526;
revision20261202='r511';rows20261202=[{id:'restart',title:'Restart',likeCount:4}];
// Fresh persisted APP510 cache must not suppress the first check of a new runtime.
const n511=requests20261202.length;
const boot511=restart511();
const results511=await Promise.all([boot511.get(false),boot511.resume()]);
assert.equal(results511[0][0].id,'restart');assert.equal(results511[1][0].id,'restart');
assert.equal(requests20261202.length-n511,2,'fresh persisted cache: changed revision plus one body, deduped');
await boot511.get(false);await boot511.resume();
assert.equal(requests20261202.length-n511,2,'warm entry/resume retains 60-second budget');
const fresh511=restart511();
await fresh511.get(false);
assert.equal(requests20261202.length-n511,3,'new runtime unchanged: one revision only');
const offline511=restart511();
failRevision20261202=true;
assert.equal((await offline511.get(false))[0].id,'restart');
assert.equal(requests20261202.length-n511,4,'offline retains cache; no full list');
failRevision20261202=false;
revision20261202='r512';rows20261202=[];
assert.equal((await offline511.get(false)).length,0,'next explicit entry retries after offline restart');
assert.equal(requests20261202.length-n511,6);
console.log('APP511_RELAUNCH_FRESH_CACHE_REVISION_ONLY_DEDUPE_OFFLINE_NO_SUBSCRIPTION=PASS');
