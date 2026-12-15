// Verifies qa/server-466-like-count-composition.mjs on an ACTIVE-core-shaped fixture.
// The exact live core bytes (PREVIEW d6f0a4e6… / PROD 5381398c…) are private provider
// bytes and are NOT available here; the fixture is the unmodified recovered 448/416
// source graph flattened into one module (imports/exports stripped), rendered in two
// styles (compact source style and esbuild-like spaced style). The real pins and
// anchors are re-checked against the exact bytes at the integrator's CI step, and
// any mismatch HOLDs. No network, cloud, credentials, real data, deploy.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {patchCuratedLikeCount466,ACTIVE_466_CORE_PINS} from './server-466-like-count-composition.mjs';
const here=dirname(fileURLToPath(import.meta.url));
const runtime=resolve(process.argv[2]||resolve(here,'../server-source/recovery/preview-971b666f078a'),'cloudflare/explore-worker/runtime');
const T=1800000000000;
let win,releaseDueCommonPublicLikeWindow448;
const flatten=name=>readFileSync(resolve(runtime,name),'utf8')
 .replace(/^import[\s\S]*?from\s*['"][^'"]+['"];?[ \t]*\r?\n/gm,'').replace(/^export\s+/gm,'');
const MODULES=['public-like-window-416.mjs','public-like-manifest-416.mjs','public-like-release-416.mjs',
 'public-like-projection-416.mjs','public-like-canonical-settle-448.mjs','common-public-like-release-448.mjs'];
const STUB_TAIL=`
// markers of the active standalone 466 authority (present in the real active core)
const __markers = ["canonical_like_count_466", "countMatchesCurated466", "SORIDRAW_CURATED_SHARED_V466", "SORIDRAW_CURATED_ALL_WRITERS_READY466"];
class StubDurableObject {
  async alarm() {
    await releaseDueCommonPublicLikeWindow448({
      db: this.env.DB, r2: this.env.PROFILE_MEDIA, storage: this.ctx.storage,
      releaseEndpoint: this.env.SORIDRAW_PUBLIC_RELEASE416_ENDPOINT,
      releaseSecret: this.env.SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET,
      http: this.http,
      nowMs: Date.now(),
    });
  }
}
export { releaseDueCommonPublicLikeWindow448, joinPublicLikeChangedTracks416, PUBLIC_LIKE_WINDOW_KEY_416, StubDurableObject };
`;
// esbuild renames colliding module-level helpers; mimic that (suffix) for names redeclared by a later module
const compactFixture=()=>{
 const declared=new Set();
 const parts=MODULES.map((name,i)=>{
  let text=flatten(name);
  const own=[...text.matchAll(/^(?:async\s+)?(?:function|const|let)\s+([A-Za-z_$][\w$]*)/gm)].map(m=>m[1]);
  for(const id of own)if(declared.has(id))text=text.replace(new RegExp('\\b'+id.replace(/\$/g,'\\$')+'\\b','g'),id+'_m'+i);
  for(const id of own)declared.add(id);
  return text;
 });
 return parts.join('\n')+STUB_TAIL;
};
// esbuild-like spacing for the anchored statements only (formatting tolerance check)
const SPACING=[
 [/const canonical=await readCanonicalPublicLikeStates416\(/,'const canonical = await readCanonicalPublicLikeStates416('],
 [/const releaseRows=/,'const releaseRows = '],
 [/const planned=await planPublicLikeCountsFromMembership448\(db,originalIds\);/,'const planned = await planPublicLikeCountsFromMembership448(db, originalIds);'],
 [/if\(!planned\.changedRows\.length\)\{/,'if (!planned.changedRows.length) {'],
 [/let planRows=\[\],planReads=0,planRequested=0;/,'let planRows = [], planReads = 0, planRequested = 0;'],
 [/planRows=readCheckpointRows448\(checkpoint\);/,'planRows = readCheckpointRows448(checkpoint);'],
 [/planRows=planned\.changedRows\.map\(/,'planRows = planned.changedRows.map('],
 [/claim:\{rows:planRows\}/,'claim: { rows: planRows }'],
 [/d1ReadQueries:planReads,d1Writes:0,r2Reads:0,r2Writes:0,/,'d1ReadQueries: planReads,\n      d1Writes: 0,\n      r2Reads: 0,\n      r2Writes: 0,'],
 [/const changedRows=\[\];/,'const changedRows = [];'],
 [/changedRows\.push\(\{trackId,targetLikeCount,publishedLikeCount\}\);/,'changedRows.push({ trackId, targetLikeCount, publishedLikeCount });'],
 [/COALESCE\(s\.like_count,0\)/,'COALESCE(s.like_count, 0)'],
 [/GROUP BY t\.id,s\.like_count/,'GROUP BY t.id, s.like_count'],
 [/changedRows,\s*\n\s*d1ReadQueries:readQueries,/,'changedRows,\n    d1ReadQueries: readQueries,'],
 [/r2Reads:cards\.reads\+profiles\.reads\+latest\.reads\+popular\.reads/,'r2Reads: cards.reads + profiles.reads + latest.reads + popular.reads'],
 [/r2Writes:cards\.writes\+profiles\.writes\+latest\.writes\+popular\.writes/,'r2Writes: cards.writes + profiles.writes + latest.writes + popular.writes'],
];
const spaced=src=>SPACING.reduce((s,[re,to])=>{
 assert.ok(re.test(s),'spacing fixture anchor present '+re);return s.replace(re,to)},src);
const loadModule=async(src,tag)=>{
 const dir=mkdtempSync(join(tmpdir(),'c466-'));
 try{
  const file=join(dir,tag+'.mjs');writeFileSync(file,src);
  const check=spawnSync(process.execPath,['--check',file],{encoding:'utf8'});
  assert.equal(check.status,0,'syntax '+tag+': '+check.stderr);
  return await import(pathToFileURL(file).href+'?'+Date.now());
 }finally{rmSync(dir,{recursive:true,force:true})}
};

const CURATED_KEY='internal/explore/shared-curated-v466/soridraw-40.json';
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

async function run({tracks,curatedCounts,trackIds,env=FLAGS_ON,mutateR2,rawCurated,badBucket}){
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
  nowMs:w.deadlineAtMs+1,http,curatedEnv466:env?{...env,PROFILE_MEDIA:badBucket?{}:r2}:undefined});
 return {r2,storage,d1,sent,call,w};
}
const noDirectCuratedWrites=r2=>assert.equal(r2.stats.keys.filter(k=>k==='PUT '+CURATED_KEY).length,0);

async function scenarios(mod,label){
 win=mod;releaseDueCommonPublicLikeWindow448=mod.releaseDueCommonPublicLikeWindow448;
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
 console.log(label+' PASS S1 stale curated0 vs canonical2 repaired on NO_CHANGE window (D1 +0, R2 GET1 PUT1)');
}
// ---- S1b: pre-fix behaviour (no curated env) leaves it stale = what the revert looks like
{
 const tracks={A:{owner:'u1',pub:true,stats:2,likes:2}};
 const ctx=await run({tracks,curatedCounts:{A:0},trackIds:['A'],env:null});
 const out=await ctx.call();
 assert.equal(out.status,'NO_CHANGE');
 assert.equal(curatedCount(ctx.r2,'A').likeCount,0);
 console.log(label+' PASS S1b without curated env the derived count is untouched (flag/revert baseline)');
}
// ---- S2: already correct → one GET, zero writes
{
 const tracks={A:{owner:'u1',pub:true,stats:2,likes:2}};
 const ctx=await run({tracks,curatedCounts:{A:2},trackIds:['A']});
 const out=await ctx.call();
 assert.equal(out.status,'NO_CHANGE');assert.equal(out.curatedCount466,'UNCHANGED');
 assert.equal(out.r2Reads,1);assert.equal(out.r2Writes,0);noDirectCuratedWrites(ctx.r2);
 console.log(label+' PASS S2 correct curated count: 1 R2 GET, 0 writes');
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
console.log(label+' PASS S3 flags OFF/partial: zero R2 requests, behaviour unchanged');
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
 console.log(label+' PASS S4 mixed window: changed+settled tracks fixed with one curated PUT; callback rows unchanged');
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
 console.log(label+' PASS S5 scope: only public requested tracks are corrected');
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
 console.log(label+' PASS S6 lost CAS retries whole window with a fresh read, no stale overwrite');
}
// ---- S7: corrupt derived object must not wedge a window that needs no real work
{
 const tracks={A:{owner:'u1',pub:true,stats:2,likes:2}};
 const ctx=await run({tracks,curatedCounts:{A:0},trackIds:['A'],rawCurated:'{not json'});
 const out=await ctx.call();
 assert.equal(out.status,'NO_CHANGE');assert.equal(out.cleared,true);
 assert.equal(out.curatedCount466,'DEFERRED');assert.equal(out.d1Writes,0);
 assert.equal(ctx.r2.stats.keys.filter(k=>k==='PUT '+CURATED_KEY).length,0);
 console.log(label+' PASS S7 corrupt curated object is not overwritten and does not block the window');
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
console.log(label+' PASS S7b transient R2 get/put errors keep the window and are repaired on retry');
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
 console.log(label+' PASS S7c identity/shape HOLD is swallowed without a write');
}
// ---- S12: deterministic curated HOLD on a CHANGED window must not block the public release
{
 const mk=()=>({A:{owner:'u1',pub:true,stats:1,likes:2}});
 // (a) malformed snapshot → prepare HOLD before the D1 apply
 const a=await run({tracks:mk(),curatedCounts:{A:1},trackIds:['A'],rawCurated:'{not json'});
 const outA=await a.call();
 assert.equal(outA.status,'RELEASED',JSON.stringify(outA));
 assert.equal(outA.receiptStatus,'PUBLISHED');assert.equal(a.d1.tracks.A.stats,2,'track_stats applied');
 assert.equal(a.sent.length,1,'public release callback sent');
 assert.equal(a.r2.json('internal/explore/shared-track-card-v115/A.json').card.likeCount,2,'public card released');
 assert.equal(a.r2.stats.keys.filter(k=>k==='PUT '+CURATED_KEY).length,0,'corrupt curated never overwritten');
 assert.equal(await a.storage.get(win.PUBLIC_LIKE_WINDOW_KEY_416),undefined,'window cleared');
 // (b) identity mismatch → apply HOLD after track_stats applied, before the release callback
 const b=await run({tracks:mk(),curatedCounts:{A:1},trackIds:['A']});
 const bad=b.r2.json(CURATED_KEY);bad.payload.data.items[0].track.ownerUid='someone-else';b.r2.seed(CURATED_KEY,bad);
 const outB=await b.call();
 assert.equal(outB.status,'RELEASED',JSON.stringify(outB));
 assert.equal(b.d1.tracks.A.stats,2);assert.equal(b.sent.length,1);
 assert.equal(b.r2.json('internal/explore/shared-track-card-v115/A.json').card.likeCount,2);
 assert.equal(b.r2.stats.keys.filter(k=>k==='PUT '+CURATED_KEY).length,0);
 assert.equal(curatedCount(b.r2,'A').likeCount,1,'mismatched curated item is not touched');
 assert.equal(await b.storage.get(win.PUBLIC_LIKE_WINDOW_KEY_416),undefined);
 console.log(label+' PASS S12 changed window + corrupt/mismatched curated: RELEASED, callback sent, curated untouched');
}
// ---- S12b: retryable (non-HOLD) curated errors on a CHANGED window still propagate and keep the window
for(const needle of ['GET '+CURATED_KEY,'PUT '+CURATED_KEY]){
 const ctx=await run({tracks:{A:{owner:'u1',pub:true,stats:1,likes:2}},curatedCounts:{A:1},trackIds:['A'],
  mutateR2:r=>r.stats.throwOnce.set(needle,Error('R2 transient '+needle))});
 await assert.rejects(ctx.call(),/R2 transient/);
 assert.ok(await ctx.storage.get(win.PUBLIC_LIKE_WINDOW_KEY_416)||await ctx.storage.get('stage416/public/release'),'retry state kept');
 const out=await ctx.call();
 assert.equal(out.status,'RELEASED');assert.equal(curatedCount(ctx.r2,'A').likeCount,2);
 assert.equal(await ctx.storage.get(win.PUBLIC_LIKE_WINDOW_KEY_416),undefined);
}
console.log(label+' PASS S12b transient curated GET/PUT errors on a changed window still retry and finish');
// ---- S12c: checkpoint RESUME with a deterministic curated HOLD must still release (projection prepares itself)
for(const [name,raw] of [['corrupt JSON','{not json'],['bad shape',JSON.stringify({schemaVersion:1})]]){
 const ctx=await run({tracks:{A:{owner:'u1',pub:true,stats:1,likes:2}},curatedCounts:{A:1},trackIds:['A'],rawCurated:raw,
  mutateR2:r=>r.stats.throwOnce.set('shared-track-card-v115/A.json',Error('R2 transient card'))});
 await assert.rejects(ctx.call(),/R2 transient card/);
 assert.ok(await ctx.storage.get('stage416/public/release'),'checkpoint saved before the transient failure');
 assert.equal(ctx.d1.tracks.A.stats,2,'track_stats applied on the first attempt');
 const out=await ctx.call();
 assert.equal(out.status,'RELEASED',name+' '+JSON.stringify(out));
 assert.equal(out.d1Writes,0,'resume re-applies nothing in D1');
 assert.equal(ctx.d1.q.plan,1,'resume does not re-plan');
 assert.equal(ctx.sent.length,1,'release callback sent on resume');
 assert.equal(ctx.r2.json('internal/explore/shared-track-card-v115/A.json').card.likeCount,2);
 assert.equal(ctx.r2.stats.keys.filter(k=>k==='PUT '+CURATED_KEY).length,0,'curated never overwritten');
 assert.equal(await ctx.storage.get(win.PUBLIC_LIKE_WINDOW_KEY_416),undefined);
 assert.equal(await ctx.storage.get('stage416/public/release'),undefined,'checkpoint cleared');
}
console.log(label+' PASS S12c checkpoint resume + corrupt/bad-shape curated: retry RELEASED (HOLD downgraded in projection prepare)');
// ---- S12d: HOLD-kind x entry-path matrix. A deterministic curated HOLD must NEVER block the public release,
// whichever composed call site meets it: release prepare (changed/no-change), projection prepare (resume),
// projection apply.
{
 const edit=fn=>r=>{const o=r.json(CURATED_KEY);fn(o);r.seed(CURATED_KEY,o)};
 const KINDS=[
  ['snapshot HOLD (corrupt JSON)',{rawCurated:'{not json'}],
  ['shape HOLD',{rawCurated:JSON.stringify({schemaVersion:1})}],
  ['membership HOLD',{edit:edit(o=>{o.payload.data.items[0].track.id='Z'})}],
  ['identity HOLD (ownerUid)',{edit:edit(o=>{o.payload.data.items[0].track.ownerUid='someone-else'})}],
  ['stats HOLD',{edit:edit(o=>{o.payload.data.items[0].track.stats=5})}],
  ['etag HOLD',{edit:()=>{},etagless:true}],
  ['binding HOLD',{badBucket:true}],
 ];
 const PATHS=[
  ['first attempt, changed window',{changed:true,resume:false}],
  ['resume after transient card failure',{changed:true,resume:true}],
  ['no-change window',{changed:false,resume:false}],
 ];
 let n=0;
 for(const [kind,k] of KINDS)for(const [pname,pa] of PATHS){
  const tracks={A:{owner:'u1',pub:true,stats:pa.changed?1:2,likes:2}};
  const ctx=await run({tracks,curatedCounts:{A:pa.changed?1:0},trackIds:['A'],rawCurated:k.rawCurated,badBucket:k.badBucket,
   mutateR2:r=>{
    if(k.etagless)r.objects.get(CURATED_KEY).etag='';
    k.edit?.(r);
    if(pa.resume)r.stats.throwOnce.set('shared-track-card-v115/A.json',Error('R2 transient card'));
   }});
  const where=kind+' / '+pname;
  if(pa.resume){await assert.rejects(ctx.call(),/R2 transient card/,where);
   assert.ok(await ctx.storage.get('stage416/public/release'),where+' checkpoint saved');}
  const out=await ctx.call();
  assert.equal(out.status,pa.changed?'RELEASED':'NO_CHANGE',where+' '+JSON.stringify(out));
  if(pa.changed){assert.equal(ctx.d1.tracks.A.stats,2,where);assert.equal(ctx.sent.length,1,where+' callback');
   assert.equal(ctx.r2.json('internal/explore/shared-track-card-v115/A.json').card.likeCount,2,where);}
  assert.equal(ctx.r2.stats.keys.filter(k2=>k2==='PUT '+CURATED_KEY).length,0,where+' curated untouched');
  assert.equal(await ctx.storage.get(win.PUBLIC_LIKE_WINDOW_KEY_416),undefined,where+' window cleared');
  assert.equal(await ctx.storage.get('stage416/public/release'),undefined,where+' checkpoint cleared');
  n++;
 }
 console.log(label+' PASS S12d HOLD-kind x entry-path matrix ('+n+' cases): public release never blocked, curated never written');
}
// ---- S8: cold curated object (never created) → no create, no write
{
 const tracks={A:{owner:'u1',pub:true,stats:2,likes:2}};
 const ctx=await run({tracks,curatedCounts:{A:0},trackIds:['A'],mutateR2:r=>r.objects.delete(CURATED_KEY)});
 const out=await ctx.call();
 assert.equal(out.status,'NO_CHANGE');assert.equal(out.curatedCount466,'COLD');
 assert.equal(out.r2Writes,0);
 console.log(label+' PASS S8 cold curated object is never created by the like path');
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
 console.log(label+' PASS S9 normal changed window unchanged: D1 plan1/apply1/canonical1, callback, curated patched');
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
 console.log(label+' PASS S10 checkpoint retry repairs settled tracks too (no re-plan, no extra D1 read)');
}
// ---- S11: nothing curated-related persisted when flags are OFF (checkpoint shape unchanged)
{
 const tracks={A:{owner:'u1',pub:true,stats:1,likes:2},B:{owner:'u2',pub:true,stats:3,likes:3}};
 const ctx=await run({tracks,curatedCounts:{A:1,B:0},trackIds:['A','B'],env:{},
  mutateR2:r=>r.stats.throwOnce.set('shared-track-card-v115/A.json',Error('R2 transient card'))});
 await assert.rejects(ctx.call(),/R2 transient card/);
 const cp=await ctx.storage.get('stage416/public/release');
 assert.equal('curatedSettled466' in cp,false);
 console.log(label+' PASS S11 flags OFF: checkpoint shape unchanged');
}
}

// ---------- composition tests ----------
assert.equal(ACTIVE_466_CORE_PINS.preview,'d6f0a4e66979db77cb17c344a375bd5af8dfd1787c1235b23de7500d0454f708');
assert.equal(ACTIVE_466_CORE_PINS.production,'5381398c2155ae9c4b160a6fbfbe31234ff9a7174d4b3af1064cc1e85fefc6c3');
const variants={compact:compactFixture()};
variants.spaced=spaced(variants.compact);
const OPT={environment:'preview',allowUnpinned:true};
for(const [name,src] of Object.entries(variants)){
 const bytes=Buffer.from(src);
 // fail-closed pin: any non-active input is refused unless a test explicitly opts out
 assert.throws(()=>patchCuratedLikeCount466(bytes,{environment:'preview'}),/466_LIKE_ACTIVE_CORE_HOLD/);
 assert.throws(()=>patchCuratedLikeCount466(bytes,{environment:'production'}),/466_LIKE_ACTIVE_CORE_HOLD/);
 assert.throws(()=>patchCuratedLikeCount466(bytes,{environment:'x',allowUnpinned:true}),/466_LIKE_ENV_HOLD/);
 const out=patchCuratedLikeCount466(bytes,OPT);
 { // every composed curated call site is known and guarded (S12d exercises each); a new/unguarded site changes this count
  const text=out.bytes.toString('utf8');
  assert.equal((text.match(/serverCuratedLike466\.prepareCuratedLikeCount466\(/g)||[]).length,2,'prepare call sites');
  assert.equal((text.match(/serverCuratedLike466\.applyCuratedLikeCount466\(/g)||[]).length,2,'apply call sites');
  assert.equal((text.match(/serverCuratedLike466\.isCuratedDerivedHold466\(/g)||[]).length,4,'HOLD guards: release no-change + release changed + projection prepare + projection apply');
 }
 const text=out.bytes.toString('utf8');
 assert.equal((text.match(/curatedEnv466\s*:\s*this\.env/g)||[]).length,1,'single alarm injection');
 // idempotence: a second application must HOLD, not stack
 assert.throws(()=>patchCuratedLikeCount466(out.bytes,OPT),/466_LIKE_ALREADY_PATCHED_HOLD/);
 // everything outside the 3 patched functions + helper block + alarm injection is byte-identical
 const strip=(s,withHelper)=>{
  for(const fn of ['planPublicLikeCountsFromMembership448','materializePublicLikeProjection416','releaseDueCommonPublicLikeWindow448']){
   const m=new RegExp('^(?:async\\s+)?function\\s+'+fn+'\\s*\\(','m').exec(s);const end=s.indexOf('\n}\n',m.index)+2;
   s=s.slice(0,m.index)+'<<'+fn+'>>'+s.slice(end);
  }
  if(withHelper){const a=s.indexOf('const serverCuratedLike466 =');const b=s.indexOf('<<materializePublicLikeProjection416>>');
   assert.ok(a>=0&&a<b);s=s.slice(0,a)+s.slice(b)}
  return s.replace(/curatedEnv466: this\.env, /,'');
 };
 assert.equal(strip(text,true),strip(src,false),name+': untouched regions byte-identical');
 // every anchor fails closed (nothing partially patched)
 const breakers=[
  [/const changedRows(\s*)=/,'const changedRowz$1=','466_LIKE_PLAN_ROWS_HOLD'],
  [/GROUP BY t\.id,\s*s\.like_count/,'GROUP BY t.id','466_LIKE_PLAN_GROUP_HOLD'],
  [/const releaseRows(\s*)=/,'const releaseRowz$1=','466_LIKE_PROJECTION_RELEASE_ROWS_HOLD'],
  [/const planned(\s*)=/g,'const plannedX$1=','466_LIKE_RELEASE_PLAN_HOLD'],
  [/planRows(\s*)=(\s*)planned\.changedRows/,'planRowz$1=$2planned.changedRows','466_LIKE_RELEASE_CHANGED_HOLD'],
  [/claim:(\s*)\{(\s*)rows:/,'claimz:$1{$2rows:','466_LIKE_RELEASE_CHECKPOINT_HOLD'],
  [/await releaseDueCommonPublicLikeWindow448\(\{/,'await releaseDueCommonPublicLikeWindow448Z({','466_LIKE_ALARM_CALL_HOLD'],
  [/"canonical_like_count_466", /,'','466_LIKE_AUTHORITY_PRESENT_HOLD'],
 ];
 for(const [re,to,code] of breakers){
  assert.ok(re.test(src),'breaker anchor present '+code);
  assert.throws(()=>patchCuratedLikeCount466(Buffer.from(src.replace(re,to)),OPT),new RegExp(code),code);
 }
 // a duplicated anchor is as bad as a missing one
 assert.throws(()=>patchCuratedLikeCount466(Buffer.from(src+'\nclass Other{async alarm(){await releaseDueCommonPublicLikeWindow448({ db: this.env.DB, x:1 })}}'),OPT),
  /466_LIKE_ALARM_CALL_HOLD/);
 const mod=await loadModule(text,'patched-'+name);
 await scenarios(mod,name+'/patched');
 console.log(name+' composed hash '+out.hash.slice(0,16)+' delta '+(out.bytes.length-bytes.length)+' bytes');
}
// the UNPATCHED active-shaped core never touches the curated copy on NO_CHANGE (the defect)
{
 const mod=await loadModule(variants.compact,'unpatched');
 const r2=makeR2(),storage=makeStorage(),tracks={A:{owner:'u1',pub:true,stats:2,likes:2}},d1=makeD1(tracks);
 seedWorld(r2,tracks,{curatedCounts:{A:0}});
 await mod.joinPublicLikeChangedTracks416(storage,['A'],T,1);
 const w=await storage.get(mod.PUBLIC_LIKE_WINDOW_KEY_416);
 const out=await mod.releaseDueCommonPublicLikeWindow448({db:d1,r2,storage,releaseEndpoint:'https://x.cloudfunctions.net/r',
  releaseSecret:'s'.repeat(40),nowMs:w.deadlineAtMs+1,http:async()=>({ok:true,json:async()=>({ok:true,data:{status:'PUBLISHED'}})}),
  curatedEnv466:{...FLAGS_ON,PROFILE_MEDIA:r2}});
 assert.equal(out.status,'NO_CHANGE');assert.equal(curatedCount(r2,'A').likeCount,0);assert.equal(r2.stats.gets,0);
 console.log('PASS unpatched active-shaped core leaves curated0 vs canonical2 (defect reproduced, R2 0)');
}
// wiring: the composed alarm hands this.env to the release function (single call site)
{
 const out=patchCuratedLikeCount466(Buffer.from(variants.compact),OPT);
 const mod=await loadModule(out.bytes.toString('utf8'),'wiring');
 const r2=makeR2(),storage=makeStorage(),tracks={A:{owner:'u1',pub:true,stats:2,likes:2}},d1=makeD1(tracks);
 seedWorld(r2,tracks,{curatedCounts:{A:0}});
 await mod.joinPublicLikeChangedTracks416(storage,['A'],Date.now()-3600000,1);
 const d=new mod.StubDurableObject();d.ctx={storage};
 d.http=async()=>({ok:true,json:async()=>({ok:true,data:{status:'PUBLISHED'}})});
 d.env={DB:d1,PROFILE_MEDIA:r2,...FLAGS_ON,
  SORIDRAW_PUBLIC_RELEASE416_ENDPOINT:'https://x.cloudfunctions.net/r',SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET:'s'.repeat(40)};
 await d.alarm();
 assert.equal(curatedCount(r2,'A').likeCount,2);
 // flags OFF through the same real alarm path: no curated request at all
 const r2b=makeR2(),storageb=makeStorage(),d1b=makeD1({A:{owner:'u1',pub:true,stats:2,likes:2}});
 seedWorld(r2b,{A:{owner:'u1',pub:true,stats:2,likes:2}},{curatedCounts:{A:0}});
 await mod.joinPublicLikeChangedTracks416(storageb,['A'],Date.now()-3600000,1);
 const e=new mod.StubDurableObject();e.ctx={storage:storageb};e.http=d.http;
 e.env={DB:d1b,PROFILE_MEDIA:r2b,SORIDRAW_PUBLIC_RELEASE416_ENDPOINT:d.env.SORIDRAW_PUBLIC_RELEASE416_ENDPOINT,
  SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET:d.env.SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET};
 await e.alarm();
 assert.equal(r2b.stats.gets,0);assert.equal(curatedCount(r2b,'A').likeCount,0);
 console.log('PASS composed alarm call site injects this.env: flags ON curated0 -> 2, flags OFF R2 0 (real alarm path)');
}
console.log('ALL PASS');
