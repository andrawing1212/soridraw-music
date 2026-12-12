// Isolated (in-memory D1/R2/DO storage) regression for #1604 P0:
// derived curated likeCount stays stale (curated0 vs canonical2) when a 448 public
// window needs no track_stats write (NO_CHANGE / already settled) because the
// curated projection only ran for tracks whose published count changed.
// No network, cloud, credentials, real data, or deployment.
import assert from 'node:assert/strict';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const here=dirname(fileURLToPath(import.meta.url));
const runtime=resolve(process.argv[2]||resolve(here,'../server-source/recovery/preview-971b666f078a'),
 'cloudflare/explore-worker/runtime');
const load=n=>import(pathToFileURL(resolve(runtime,n)));
const {releaseDueCommonPublicLikeWindow448}=await load('common-public-like-release-448.mjs');
const win=await load('public-like-window-416.mjs');
const CURATED_KEY='internal/explore/shared-curated-v466/soridraw-40.json';
const T=1800000000000;
const FLAGS_ON={SORIDRAW_CURATED_SHARED_V466:'1',SORIDRAW_CURATED_ALL_WRITERS_READY466:'1'};

function makeStorage(){
 const map=new Map();let alarm=null;
 const s={
  async get(k){return structuredClone(map.get(k))},
  async put(k,v){if(typeof k==='string')map.set(k,structuredClone(v));else for(const [key,value] of Object.entries(k))map.set(key,structuredClone(value))},
  async delete(keys){for(const k of Array.isArray(keys)?keys:[keys])map.delete(k)},
  async list({prefix='',limit=1000,startAfter}={}){
   return new Map([...map.entries()].filter(([k])=>k.startsWith(prefix)&&(!startAfter||k>startAfter))
    .sort(([a],[b])=>a<b?-1:a>b?1:0).slice(0,limit).map(([k,v])=>[k,structuredClone(v)]));
  },
  async getAlarm(){return alarm},async setAlarm(x){alarm=x},async deleteAlarm(){alarm=null},
  async transaction(f){return f(s)},
 };
 return s;
}

function makeR2(){
 const objects=new Map();let version=0;
 const stats={gets:0,puts:0,failNextCuratedPut:false,keys:[],throwOnce:new Map()};
 const maybeThrow=(op,key)=>{const k=op+' '+key;for(const [needle,err] of stats.throwOnce)
  if(k.includes(needle)){stats.throwOnce.delete(needle);throw err}};
 const wrap=(key,o)=>({etag:o.etag,customMetadata:o.customMetadata,
  async text(){return o.body}});
 return {objects,stats,
  async get(key){maybeThrow('GET',key);stats.gets++;stats.keys.push('GET '+key);const o=objects.get(key);return o?wrap(key,o):null},
  async put(key,body,opts={}){
   maybeThrow('PUT',key);
   stats.puts++;stats.keys.push('PUT '+key);
   const cur=objects.get(key);
   if(opts.onlyIf?.etagMatches!==undefined&&(!cur||cur.etag!==opts.onlyIf.etagMatches))return null;
   if(opts.onlyIf?.etagDoesNotMatch==='*'&&cur)return null;
   if(key===CURATED_KEY&&stats.failNextCuratedPut){stats.failNextCuratedPut=false;
    // simulate another writer winning the CAS race
    const c=objects.get(key);objects.set(key,{...c,etag:'raced-'+(++version)});return null}
   const etag='e'+(++version);
   objects.set(key,{body:String(body),etag,customMetadata:opts.customMetadata||{}});
   return {etag};
  },
  seed(key,value){objects.set(key,{body:JSON.stringify(value),etag:'e'+(++version),customMetadata:{}})},
  json(key){return JSON.parse(objects.get(key).body)},
 };
}

// tracks: id -> {owner,pub,status,stats,likes}
function makeD1(tracks){
 const q={plan:0,apply:0,canonical:0,rank:0,writes:0,sql:[]};
 const run=(sql,args)=>{
  if(/COUNT\(l\.user_uid\)/.test(sql)){
   q.plan++;
   return {results:args.filter(id=>tracks[id]).map(id=>{const t=tracks[id];
    return {track_id:id,owner_uid:t.owner,is_public:t.pub?1:0,status:t.status||'published',
     published_like_count:t.stats,target_like_count:t.likes}})};
  }
  if(/INSERT INTO track_stats/.test(sql)){
   q.apply++;const results=[];let changes=0;
   for(let i=0;i<args.length;i+=3){const id=args[i],count=args[i+1];
    if(tracks[id].stats!==count){tracks[id].stats=count;changes++;results.push({track_id:id,like_count:count})}}
   q.writes+=changes;return {results,meta:{changes}};
  }
  if(/FROM tracks t LEFT JOIN track_stats s/.test(sql)){
   q.canonical++;
   return {results:args.filter(id=>tracks[id]&&tracks[id].pub&&(tracks[id].status||'published')==='published')
    .map(id=>({id,owner_uid:tracks[id].owner,like_count:tracks[id].stats}))};
  }
  if(/explore_derived_tracks/.test(sql)){
   q.rank++;
   const ids=Object.entries(tracks).filter(([,t])=>t.pub).sort((x,y)=>y[1].stats-x[1].stats||x[0].localeCompare(y[0])).map(([id])=>({id}));
   return {results:ids.slice(0,41)};
  }
  throw Error('unexpected sql '+sql);
 };
 return {q,tracks,prepare(sql){
  q.sql.push(sql);
  return {bind:(...args)=>({all:async()=>run(sql,args)}),all:async()=>run(sql,[])};
 }};
}

const item=(id,owner,count)=>({id,ownerUid:owner,likeCount:count,stats:{likeCount:count}});
function seedWorld(r2,tracks,{curatedCounts}){
 const ids=Object.keys(tracks);
 for(const id of ids){
  const t=tracks[id];
  r2.seed(`internal/explore/shared-track-card-v115/${encodeURIComponent(id)}.json`,{card:item(id,t.owner,t.stats)});
 }
 for(const owner of new Set(ids.map(i=>tracks[i].owner)))
  r2.seed(`internal/explore/shared-profile-v113/${encodeURIComponent(owner)}.json`,{revision:1,
   body:{data:{revision:1,items:ids.filter(i=>tracks[i].owner===owner).map(i=>item(i,owner,tracks[i].stats))}}});
 const feedItems=ids.map(i=>item(i,tracks[i].owner,tracks[i].stats));
 r2.seed('internal/explore/shared-feed-v112/latest-40.json',{payload:{data:{items:feedItems}}});
 r2.seed('internal/explore/shared-feed-v112/popular-40.json',{payload:{data:{items:feedItems,nextCursor:null}}});
 const curatedIds=Object.keys(curatedCounts);
 r2.seed(CURATED_KEY,{schemaVersion:466,collection:'soridraw',memberIds:curatedIds,
  rowVersions:curatedIds.map(id=>[id,1,'admin',0,null,null]),
  payload:{ok:true,data:{collection:'soridraw',items:curatedIds.map(id=>({track:item(id,tracks[id].owner,curatedCounts[id]),curation:{sortOrder:0}}))}},
  updatedAt:1});
}
const curatedCount=(r2,id)=>r2.json(CURATED_KEY).payload.data.items.find(x=>x.track.id===id).track;

async function run({tracks,curatedCounts,trackIds,env=FLAGS_ON,mutateR2,rawCurated}){
 const r2=makeR2(),storage=makeStorage(),d1=makeD1(tracks);
 seedWorld(r2,tracks,{curatedCounts});
 if(rawCurated!==undefined)r2.objects.set(CURATED_KEY,{body:rawCurated,etag:'bad',customMetadata:{}});
 mutateR2?.(r2);
 await win.joinPublicLikeChangedTracks416(storage,trackIds,T,1);
 const w=await storage.get(win.PUBLIC_LIKE_WINDOW_KEY_416);
 const sent=[];
 const http=async(url,init)=>{sent.push(JSON.parse(init.body));
  return {ok:true,async json(){return {ok:true,data:{status:'PUBLISHED'}}}}};
 const call=()=>releaseDueCommonPublicLikeWindow448({db:d1,r2,storage,
  releaseEndpoint:'https://x.cloudfunctions.net/r',releaseSecret:'s'.repeat(40),
  nowMs:w.deadlineAtMs+1,http,curatedEnv466:env?{...env,PROFILE_MEDIA:r2}:undefined});
 return {r2,storage,d1,sent,call,w};
}
const noDirectCuratedWrites=r2=>assert.equal(r2.stats.keys.filter(k=>k==='PUT '+CURATED_KEY).length,0);

// ---- S1: THE BUG. canonical settled 2, derived curated 0 → window is NO_CHANGE
{
 const tracks={A:{owner:'u1',pub:true,stats:2,likes:2}};
 const ctx=await run({tracks,curatedCounts:{A:0},trackIds:['A']});
 const out=await ctx.call();
 assert.equal(out.status,'NO_CHANGE');
 assert.equal(out.cleared,true);
 assert.equal(out.curatedCount466,'PATCHED',JSON.stringify(out));
 const t=curatedCount(ctx.r2,'A');
 assert.equal(t.likeCount,2);assert.equal(t.stats.likeCount,2);
 assert.equal(out.d1Writes,0,'no D1 write');
 assert.equal(out.d1ReadQueries,1,'plan SELECT only; no extra D1 read');
 assert.equal(ctx.d1.q.canonical+ctx.d1.q.rank+ctx.d1.q.apply,0);
 assert.equal(out.r2Reads,1);assert.equal(out.r2Writes,1);
 // order: curated object read BEFORE the canonical plan SELECT is guaranteed by
 // code path; the one conditional PUT is the only R2 write
 assert.deepEqual(ctx.r2.stats.keys,['GET '+CURATED_KEY,'PUT '+CURATED_KEY]);
 assert.equal(ctx.sent.length,0,'no public release callback for no-change');
 console.log('PASS S1 stale curated0 vs canonical2 repaired on NO_CHANGE window (D1 +0, R2 GET1 PUT1)');
}
// ---- S1b: pre-fix behaviour (no curated env) leaves it stale = what the revert looks like
{
 const tracks={A:{owner:'u1',pub:true,stats:2,likes:2}};
 const ctx=await run({tracks,curatedCounts:{A:0},trackIds:['A'],env:null});
 const out=await ctx.call();
 assert.equal(out.status,'NO_CHANGE');
 assert.equal(curatedCount(ctx.r2,'A').likeCount,0);
 console.log('PASS S1b without curated env the derived count is untouched (flag/revert baseline)');
}
// ---- S2: already correct → one GET, zero writes
{
 const tracks={A:{owner:'u1',pub:true,stats:2,likes:2}};
 const ctx=await run({tracks,curatedCounts:{A:2},trackIds:['A']});
 const out=await ctx.call();
 assert.equal(out.status,'NO_CHANGE');assert.equal(out.curatedCount466,'UNCHANGED');
 assert.equal(out.r2Reads,1);assert.equal(out.r2Writes,0);noDirectCuratedWrites(ctx.r2);
 console.log('PASS S2 correct curated count: 1 R2 GET, 0 writes');
}
// ---- S3: flags OFF → exact previous cost (no R2 at all)
for(const env of [{},{SORIDRAW_CURATED_SHARED_V466:'1'},{SORIDRAW_CURATED_ALL_WRITERS_READY466:'1'}]){
 const tracks={A:{owner:'u1',pub:true,stats:2,likes:2}};
 const ctx=await run({tracks,curatedCounts:{A:0},trackIds:['A'],env});
 const out=await ctx.call();
 assert.equal(out.status,'NO_CHANGE');assert.equal(out.curatedCount466,'OFF');
 assert.equal(out.r2Reads,0);assert.equal(out.r2Writes,0);assert.equal(ctx.r2.stats.gets,0);
 assert.equal(curatedCount(ctx.r2,'A').likeCount,0);
}
console.log('PASS S3 flags OFF/partial: zero R2 requests, behaviour unchanged');
// ---- S4: mixed window: A changes 1→2 (needs track_stats write), B already settled but stale
{
 const tracks={A:{owner:'u1',pub:true,stats:1,likes:2},B:{owner:'u2',pub:true,stats:3,likes:3}};
 const ctx=await run({tracks,curatedCounts:{A:1,B:0},trackIds:['A','B']});
 const out=await ctx.call();
 assert.equal(out.status,'RELEASED');
 assert.equal(out.canonicalChangedTracks448,1);
 assert.equal(curatedCount(ctx.r2,'A').likeCount,2);
 assert.equal(curatedCount(ctx.r2,'B').likeCount,3,'unchanged-but-stale track repaired in the same single PUT');
 assert.equal(ctx.r2.stats.keys.filter(k=>k==='GET '+CURATED_KEY).length,1,'one curated GET per window');
 assert.equal(ctx.r2.stats.keys.filter(k=>k==='PUT '+CURATED_KEY).length,1,'one curated PUT per window');
 assert.equal(ctx.d1.tracks.A.stats,2);assert.equal(ctx.d1.q.writes,1);
 assert.equal(ctx.sent.length,1);assert.deepEqual(ctx.sent[0].rows.map(r=>r.trackId),['A']);
 // cards/profiles/feeds of the unchanged track are NOT rewritten
 assert.equal(ctx.r2.json('internal/explore/shared-track-card-v115/B.json').card.likeCount,3);
 console.log('PASS S4 mixed window: changed+settled tracks fixed with one curated PUT; callback rows unchanged');
}
// ---- S5: tracks not in the window / not curated are untouched; private track never revived
{
 const tracks={A:{owner:'u1',pub:true,stats:2,likes:2},C:{owner:'u1',pub:true,stats:9,likes:9},
  P:{owner:'u1',pub:false,stats:4,likes:4}};
 const ctx=await run({tracks,curatedCounts:{A:0,C:5,P:7},trackIds:['A','P']});
 const out=await ctx.call();
 assert.equal(out.status,'NO_CHANGE');
 assert.equal(curatedCount(ctx.r2,'A').likeCount,2);
 assert.equal(curatedCount(ctx.r2,'C').likeCount,5,'curated track outside the window untouched');
 assert.equal(curatedCount(ctx.r2,'P').likeCount,7,'non-public track is not trusted/refreshed');
 console.log('PASS S5 scope: only public requested tracks are corrected');
}
// ---- S6: CAS lost → window is NOT cleared, retry re-reads and succeeds
{
 const tracks={A:{owner:'u1',pub:true,stats:2,likes:2}};
 const ctx=await run({tracks,curatedCounts:{A:0},trackIds:['A'],mutateR2:r=>{r.stats.failNextCuratedPut=true}});
 await assert.rejects(ctx.call(),/466_LIKE_CAS_RETRY/);
 assert.ok(await ctx.storage.get(win.PUBLIC_LIKE_WINDOW_KEY_416),'window kept for retry');
 assert.equal(curatedCount(ctx.r2,'A').likeCount,0,'no blind overwrite after a lost CAS');
 const out=await ctx.call();
 assert.equal(out.status,'NO_CHANGE');assert.equal(out.curatedCount466,'PATCHED',JSON.stringify(out));
 assert.equal(curatedCount(ctx.r2,'A').likeCount,2);
 assert.equal(await ctx.storage.get(win.PUBLIC_LIKE_WINDOW_KEY_416),undefined);
 console.log('PASS S6 lost CAS retries whole window with a fresh read, no stale overwrite');
}
// ---- S7: corrupt derived object must not wedge a window that needs no real work
{
 const tracks={A:{owner:'u1',pub:true,stats:2,likes:2}};
 const ctx=await run({tracks,curatedCounts:{A:0},trackIds:['A'],rawCurated:'{not json'});
 const out=await ctx.call();
 assert.equal(out.status,'NO_CHANGE');assert.equal(out.cleared,true);
 assert.equal(out.curatedCount466,'DEFERRED');assert.equal(out.d1Writes,0);
 assert.equal(ctx.r2.stats.keys.filter(k=>k==='PUT '+CURATED_KEY).length,0);
 console.log('PASS S7 corrupt curated object is not overwritten and does not block the window');
}
// ---- S7b: transient R2 errors on the curated GET/PUT must retry, not be swallowed
for(const [needle,label] of [['GET '+CURATED_KEY,'get'],['PUT '+CURATED_KEY,'put']]){
 const tracks={A:{owner:'u1',pub:true,stats:2,likes:2}};
 const ctx=await run({tracks,curatedCounts:{A:0},trackIds:['A'],
  mutateR2:r=>r.stats.throwOnce.set(needle,Error('R2 transient '+label))});
 await assert.rejects(ctx.call(),new RegExp('R2 transient '+label));
 assert.ok(await ctx.storage.get(win.PUBLIC_LIKE_WINDOW_KEY_416),'window kept for retry after transient R2 '+label);
 assert.equal(curatedCount(ctx.r2,'A').likeCount,0);
 const out=await ctx.call();
 assert.equal(out.status,'NO_CHANGE');assert.equal(out.curatedCount466,'PATCHED');
 assert.equal(curatedCount(ctx.r2,'A').likeCount,2);
 assert.equal(await ctx.storage.get(win.PUBLIC_LIKE_WINDOW_KEY_416),undefined);
}
console.log('PASS S7b transient R2 get/put errors keep the window and are repaired on retry');
// ---- S7c: valid JSON but broken shape/identity (*_HOLD) is swallowed, never overwritten
{
 const tracks={A:{owner:'u1',pub:true,stats:2,likes:2}};
 const ctx=await run({tracks,curatedCounts:{A:0},trackIds:['A']});
 const bad=ctx.r2.json(CURATED_KEY);bad.payload.data.items[0].track.ownerUid='someone-else';
 ctx.r2.seed(CURATED_KEY,bad);
 const out=await ctx.call();
 assert.equal(out.status,'NO_CHANGE');assert.equal(out.cleared,true);assert.equal(out.curatedCount466,'DEFERRED');
 assert.match(out.curatedReason466,/_HOLD$/);
 assert.equal(ctx.r2.stats.keys.filter(k=>k==='PUT '+CURATED_KEY).length,0);
 console.log('PASS S7c identity/shape HOLD is swallowed without a write');
}
// ---- S8: cold curated object (never created) → no create, no write
{
 const tracks={A:{owner:'u1',pub:true,stats:2,likes:2}};
 const ctx=await run({tracks,curatedCounts:{A:0},trackIds:['A'],mutateR2:r=>r.objects.delete(CURATED_KEY)});
 const out=await ctx.call();
 assert.equal(out.status,'NO_CHANGE');assert.equal(out.curatedCount466,'COLD');
 assert.equal(out.r2Writes,0);
 console.log('PASS S8 cold curated object is never created by the like path');
}
// ---- S9: existing changed-only window behaviour preserved (plan SELECT count, callback, curated PATCH)
{
 const tracks={A:{owner:'u1',pub:true,stats:1,likes:2}};
 const ctx=await run({tracks,curatedCounts:{A:1},trackIds:['A']});
 const out=await ctx.call();
 assert.equal(out.status,'RELEASED');assert.equal(out.canonicalChangedTracks448,1);
 assert.equal(out.d1Writes,1);assert.equal(out.receiptStatus,'PUBLISHED');
 assert.equal(ctx.d1.q.plan,1);assert.equal(ctx.d1.q.canonical,1);assert.equal(ctx.d1.q.apply,1);
 assert.equal(curatedCount(ctx.r2,'A').likeCount,2);
 assert.equal(ctx.r2.json('internal/explore/shared-track-card-v115/A.json').card.likeCount,2);
 console.log('PASS S9 normal changed window unchanged: D1 plan1/apply1/canonical1, callback, curated patched');
}
// ---- S10: checkpoint retry still repairs the settled-but-stale track
{
 const tracks={A:{owner:'u1',pub:true,stats:1,likes:2},B:{owner:'u2',pub:true,stats:3,likes:3}};
 const ctx=await run({tracks,curatedCounts:{A:1,B:0},trackIds:['A','B'],
  // projection fails after track_stats was applied and the checkpoint saved
  mutateR2:r=>r.stats.throwOnce.set('shared-track-card-v115/A.json',Error('R2 transient card'))});
 await assert.rejects(ctx.call(),/R2 transient card/);
 const cp=await ctx.storage.get('stage416/public/release');
 assert.deepEqual(cp.curatedSettled466,[{trackId:'B',ownerUid:'u2',likeCount:3}],'compact settled states persisted with the checkpoint');
 assert.equal(ctx.d1.tracks.A.stats,2);assert.equal(curatedCount(ctx.r2,'B').likeCount,0);
 const out=await ctx.call();
 assert.equal(out.status,'RELEASED');assert.equal(out.d1Writes,0,'retry re-applies nothing in D1');
 assert.equal(curatedCount(ctx.r2,'A').likeCount,2);
 assert.equal(curatedCount(ctx.r2,'B').likeCount,3,'settled stale track repaired on checkpoint retry');
 assert.equal(ctx.d1.q.plan,1,'retry does not re-plan');
 assert.equal(await ctx.storage.get(win.PUBLIC_LIKE_WINDOW_KEY_416),undefined);
 console.log('PASS S10 checkpoint retry repairs settled tracks too (no re-plan, no extra D1 read)');
}
// ---- S11: nothing curated-related persisted when flags are OFF (checkpoint shape unchanged)
{
 const tracks={A:{owner:'u1',pub:true,stats:1,likes:2},B:{owner:'u2',pub:true,stats:3,likes:3}};
 const ctx=await run({tracks,curatedCounts:{A:1,B:0},trackIds:['A','B'],env:{},
  mutateR2:r=>r.stats.throwOnce.set('shared-track-card-v115/A.json',Error('R2 transient card'))});
 await assert.rejects(ctx.call(),/R2 transient card/);
 const cp=await ctx.storage.get('stage416/public/release');
 assert.equal('curatedSettled466' in cp,false);
 console.log('PASS S11 flags OFF: checkpoint shape unchanged');
}
console.log('ALL PASS');
