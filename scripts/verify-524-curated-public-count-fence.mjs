// app524: execute the actual curated cache writer and settled public-like
// projection in isolated memory. Reproduces: A/B published 2, admin snapshot
// still 1, reload, and later an unlike 1. No real network/user data mutations.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';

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

// A newer settled snapshot with the same count still fences older counts.
const beforeWatermark524=localWrites;
assert.equal(api.patch('song-A',1,4000),true,'NEWER_SAME_COUNT_ADVANCES_WATERMARK');
assert.equal(api.read().settledPublicLikes524['song-A'].updatedAt,4000);
assert.equal(localWrites,beforeWatermark524+1,'NEWER_CONFIRMATION_PERSISTS_ONCE');
const afterWatermark524=localWrites;
assert.equal(api.patch('song-A',2,3500),false,'INTERMEDIATE_OLDER_COUNT_REJECTED');
assert.equal(api.patch('song-A',3,4000),false,'EQUAL_TIME_CONFLICT_CANNOT_REPLACE');
assert.equal(api.patch('song-A',1,4000),false,'EXACT_DUPLICATE_REMAINS_W0');
assert.equal(api.patch('missing-song',9,5000),false,'NONMEMBER_REMAINS_W0');
assert.equal(localWrites,afterWatermark524);
api.reload();
assert.equal(api.read().settledPublicLikes524['song-A'].updatedAt,4000,'RELOAD_RETAINS_WATERMARK');
assert.equal(api.read().items[0].likeCount,1);
assert.equal(api.patch('song-A',2,3500),false,'OLD_COUNT_REJECTED_AFTER_RELOAD');
api.manage([{...snapshot[0],likeCount:8},snapshot[1]],'unchanged-curation-revision',4100);
assert.equal(api.read().items[0].likeCount,1,'ADMIN_SNAPSHOT_CANNOT_REVERT_CONFIRMATION');
assert.equal(api.patch('song-A',0,4500),true,'STRICTLY_NEWER_UNLIKE_TO_ZERO_ALLOWED');
assert.equal(api.read().items[0].likeCount,0);
assert.equal(api.read().items[1].likeCount,4,'OTHER_TRACK_UNCHANGED');
assert.equal(network,0,'NO_SERVER_IO_FOR_WATERMARK');
console.log('APP524_SAME_COUNT_WATERMARK_REORDER_AND_RELOAD=PASS');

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
let now20261202=120000,requests20261202=[],revision20261202='r1',rows20261202=[{id:'one',title:'One',likeCount:2}],defer20261202=null,deferManaged=null,failRevision20261202=false;
const ls20261202=new Map();
const env20261202={
 EXPLORE_API_BASE:'https://fixture.invalid',
 Date:class extends Date {static now(){return now20261202;}},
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
   const response={ok:true,headers:{get:()=>revision20261202},json:async()=>({ok:true,data:{revision:revision20261202,items:rows20261202.map(track=>({track}))}})};
   if ((defer20261202 && url.includes('/v1/curated?')) || (deferManaged && url.includes('/v1/manage/curated?'))) {
     const saved=JSON.parse(JSON.stringify(await response.json()));
     const oldRevision=revision20261202;
     await (url.includes('/v1/manage/curated?') ? deferManaged : defer20261202);
     return {ok:true,headers:{get:()=>oldRevision},json:async()=>saved};
   }
   return response;
 },
};
const client20261202=runInNewContext(actual20261202+'\n({get:getSoridrawCuratedTracks307,resume:revalidateSoridrawCuratedTracks335,read:readCuratedCache307,write:writeCuratedCache307,manage:getManagedSoridrawCuratedTracks307,invalidate:invalidateSoridrawCuratedCache307})',env20261202);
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
let releaseManaged;
deferManaged=new Promise(resolve=>{releaseManaged=resolve;});
const olderManager=client20261202.manage(uid20261202,true);
await new Promise(resolve=>setImmediate(resolve));
deferManaged=null;
revision20261202='r5'; rows20261202=[{id:'five',title:'Five',likeCount:6}];
const newerManager=await client20261202.manage(uid20261202,true);
releaseManaged();
assert.equal(newerManager[0].id,'five');
assert.equal((await olderManager)[0].id,'five','late manager response must use the already accepted view');
assert.equal(client20261202.read().revision,'r5');

deferManaged=new Promise(resolve=>{releaseManaged=resolve;});
const managerBeforeRemoval=client20261202.manage(uid20261202,true);
const rejectedAfterRemoval=assert.rejects(managerBeforeRemoval,/superseded/);
await new Promise(resolve=>setImmediate(resolve));
client20261202.invalidate();
releaseManaged();
await rejectedAfterRemoval;
assert.equal(client20261202.read(),null,'old manager response cannot refill invalidated public cache');
// #1554: another account's warm manager cache survives the acting account's
// mutation invalidation. It cannot seed an absent public cache without revision proof.
deferManaged=null;
const otherManager={uid:'other-fixture',getIdToken:async()=> 'fixture'};
await client20261202.manage(otherManager,true);
client20261202.invalidate();
revision20261202='r6'; rows20261202=[];
const beforeOther=requests20261202.length;
assert.equal((await client20261202.manage(otherManager,false)).length,0,'removed song must not return from other manager cache');
assert.equal(client20261202.read().revision,'r6');
assert.equal(client20261202.read().items.length,0);
assert.equal(requests20261202.length-beforeOther,2,'missing public authority needs revision and changed body only');
const beforeWarmOther=requests20261202.length;
await client20261202.manage(otherManager,false);
assert.equal(requests20261202.length,beforeWarmOther,'matching warm public/manager revision still R0');
client20261202.invalidate();
const beforeSameOther=requests20261202.length;
await client20261202.manage(otherManager,false);
assert.equal(client20261202.read().revision,'r6');
assert.equal(requests20261202.length-beforeSameOther,1,'confirmed unchanged revision needs no list GET');
client20261202.invalidate();
failRevision20261202=true;
await assert.rejects(client20261202.manage(otherManager,false),/unavailable/);
assert.equal(client20261202.read(),null,'unconfirmed manager cache cannot repopulate public membership');
failRevision20261202=false;
// A late authenticated list may not paint over a newer public snapshot either.
revision20261202='r7'; rows20261202=[{id:'late',title:'Late',likeCount:1}];
deferManaged=new Promise(resolve=>{releaseManaged=resolve;});
const lateOther=client20261202.manage(otherManager,true);
const lateRejected=assert.rejects(lateOther,/superseded/);
await new Promise(resolve=>setImmediate(resolve));
client20261202.write([{id:'current',title:'Current',likeCount:2}],'r8',now20261202+1);
releaseManaged();
await lateRejected;
assert.equal(client20261202.read().revision,'r8');
assert.equal(client20261202.read().items[0].id,'current');
deferManaged=null;
console.log('APP1554_OTHER_MANAGER_CACHE_REQUIRES_PUBLIC_REVISION_AUTHORITY=PASS');

assert.doesNotMatch(source,/setInterval\(/);
console.log('APP1521_VISIBLE_CURATED_ENTRY_RESUME_DEDUPE_STALE_BODY_AND_MANAGER_REVISION=PASS');
