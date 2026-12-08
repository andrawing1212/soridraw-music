import assert from 'node:assert/strict';
import {createHash,createHmac} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const hash=s=>createHash('sha256').update(s).digest('hex');
const pins={'preview-entry.mjs':'46f128ef3d9c08ba5572f389ddabbdeb99b071a12153a11b7cd76465f6f4ded3','production-main.mjs':'5c10c20c33a288813f6534e208309047dafab8f4946f33a0306ce79e10fd473a'};
const secret='synthetic-448-cost-secret-32-bytes-only';
const endpoint='https://fixture.run.app/release';
const base=1700200000000;
const key='stage416/public/release',windowKey='stage416/public/current';
export async function verifyIntegratedCost448(Miniflare,modules,meta,name){
 const core=modules.find(m=>m.name===name);assert.equal(hash(core.source),pins[name]);
 assert.equal(meta.resources.script_runtime.compatibility_date,'2026-08-28');
 // Only the test wrapper is appended; all original release/SQL code runs unchanged.
 const symbols=['releaseDueCommonPublicLikeWindow448','joinPublicLikeChangedTracks416'].map(n=>{const matches=[...core.source.matchAll(new RegExp('(?:function|var|let|const)\\s+('+n+'[0-9]*)\\s*(?:\\(|=)','g'))];assert.equal(matches.length,1,'FIXTURE_SYMBOL_'+n);return matches[0][1];});
 const source=core.source+'\nexport {'+symbols[0]+' as fixtureRelease,'+symbols[1]+' as fixtureJoin};';
 const driver=[
 'import {fixtureRelease,fixtureJoin} from "./'+name+'";',
 'export class Fixture {constructor(ctx,env){this.ctx=ctx;this.env=env;} async alarm(){} async fetch(req){',
 'const {action,now}=await req.json();const storage=this.ctx.storage;',
 'if(action==="join"){await fixtureJoin(storage,["song","song"],now,1);return Response.json({ok:true});}',
 'if(action==="inspect")return Response.json({checkpoint:await storage.get("stage416/public/release")??null,window:await storage.get("stage416/public/current")??null});',
 'let writes=0;const raw=this.env.DB;',
 'const wrap=p=>({bind:(...args)=>wrap(p.bind(...args)),all:async()=>{const r=await p.all();writes+=Number(r.meta?.changes||0);return r;}});',
 'const db={prepare:s=>wrap(raw.prepare(s))};',
 'try{const result=await fixtureRelease({db,r2:this.env.R2,storage,nowMs:now,releaseEndpoint:"'+endpoint+'",releaseSecret:"'+secret+'"});return Response.json({result,writes});}',
 'catch(e){return Response.json({error:String(e.message),writes},{status:503});}',
 '}}',
 'export default {fetch(req,env){return env.FIXTURE.get(env.FIXTURE.idFromName("synthetic")).fetch(req);}};'
 ].join('\n');
 const dir=await mkdtemp(join(tmpdir(),'app511-448-cost-'));let mf;
 const notices=[];let receipt='FAIL';
 try{
  mf=new Miniflare({modulesRoot:dir,modules:[{name:'driver.mjs',source:driver},...modules.map(m=>m.name===name?{...m,source}:m)].map(m=>({type:'ESModule',path:join(dir,m.name),contents:m.source})),compatibilityDate:'2026-08-28',compatibilityFlags:meta.resources.script_runtime.compatibility_flags||[],durableObjects:{FIXTURE:{className:'Fixture',useSQLite:true}},d1Databases:{DB:'qa-db'},r2Buckets:{R2:'qa-r2'},outboundService:async req=>{
   assert.equal(req.url,endpoint);assert.equal(req.method,'POST');
   const raw=await req.text();assert.equal(req.headers.get('X-Soridraw-416-Public-Release-Signature'),createHmac('sha256',secret).update(raw).digest('hex'));
   notices.push(JSON.parse(raw));
   return Response.json(receipt==='FAIL'?{ok:false}:{ok:true,data:{status:receipt}},{status:receipt==='FAIL'?503:200});
  }});
  await mf.ready;const db=await mf.getD1Database('DB'),r2=await mf.getR2Bucket('R2');
  for(const sql of ['CREATE TABLE tracks(id TEXT PRIMARY KEY,owner_uid TEXT,is_public INTEGER,status TEXT)','CREATE TABLE likes(track_id TEXT,user_uid TEXT,PRIMARY KEY(track_id,user_uid))','CREATE TABLE track_stats(track_id TEXT PRIMARY KEY,like_count INTEGER,comment_count INTEGER,play_count INTEGER,updated_at INTEGER)','CREATE TABLE explore_derived_tracks(id TEXT PRIMARY KEY,likes INTEGER,published_at INTEGER)','CREATE INDEX idx_explore_rank_popular ON explore_derived_tracks(likes DESC,published_at DESC,id DESC)',"INSERT INTO tracks VALUES('song','owner',1,'published')","INSERT INTO likes VALUES('song','user1')","INSERT INTO likes VALUES('song','user2')","INSERT INTO track_stats VALUES('song',1,0,0,1)","INSERT INTO explore_derived_tracks VALUES('song',1,1)"])await db.prepare(sql).run();
  const card={id:'song',likeCount:1,stats:{likeCount:1}};
  await r2.put('internal/explore/shared-track-card-v115/song.json',JSON.stringify({card}));
  await r2.put('internal/explore/shared-profile-v113/owner.json',JSON.stringify({body:{data:{items:[card]}}}));
  for(const sort of ['latest','popular'])await r2.put('internal/explore/shared-feed-v112/'+sort+'-40.json',JSON.stringify({payload:{data:{items:[card]}}}));
  const call=async(action,now=base+60000)=>{const r=await mf.dispatchFetch('https://fixture.invalid/',{method:'POST',body:JSON.stringify({action,now})});const raw=await r.text();let body;try{body=JSON.parse(raw);}catch{throw Error('FIXTURE_HTTP_'+action+'_'+r.status+'_'+raw.slice(0,400));}return {status:r.status,...body};};
  assert.equal((await call('join',base)).status,200);
  const early=await call('release',base+1000);assert.equal(early.result.status,'NOT_DUE');assert.equal(early.writes,0);
  const failed=await call('release');assert.equal(failed.status,503);assert.match(failed.error,/CALLBACK_NOT_CONFIRMED/);assert.equal(failed.writes,1);
  const pending=await call('inspect');assert.equal(pending.checkpoint.published,false);assert(pending.window);
  assert.equal((await db.prepare('SELECT like_count FROM track_stats').first()).like_count,2);
  receipt='DUPLICATE';const retry=await call('release',base+61000);assert.equal(retry.status,200);assert.equal(retry.writes,0);assert.equal(retry.result.d1Writes,0);assert.equal(retry.result.receiptStatus,'DUPLICATE');assert.equal(retry.result.cleared,true);
  assert.equal(notices.length,2);assert.equal(notices[0].windowId,notices[1].windowId);assert.equal(notices[0].releaseToken,notices[1].releaseToken);assert.deepEqual(notices[0].rows,notices[1].rows);
  const done=await call('inspect');assert.equal(done.checkpoint,null);assert.equal(done.window,null);
  const duplicate=await call('release',base+62000);assert.equal(duplicate.result.status,'EMPTY');assert.equal(duplicate.writes,0);assert.equal(notices.length,2);
  const cardAfter=await (await r2.get('internal/explore/shared-track-card-v115/song.json')).json();assert.equal(cardAfter.card.likeCount,2);
  // A second changed count, successful ACK first attempt.
  await db.prepare("INSERT INTO likes VALUES('song','user3')").run();await call('join',base+120000);
  receipt='PUBLISHED';const success=await call('release',base+180000);assert.equal(success.status,200);assert.equal(success.writes,1);assert.equal(success.result.d1Writes,1);assert.equal(success.result.receiptStatus,'PUBLISHED');assert.equal(success.result.cleared,true);
  console.log('APP511_448_INTEGRATED_RELEASE_COST_PASS='+name+'; PUBLIC_RELEASE_W1; RETRY_W0; DUPLICATE_W0; PUBLISHED_ACK; CLOUD_WRITES=0');
 }finally{if(mf)await mf.dispose();await rm(dir,{recursive:true,force:true});}
}
