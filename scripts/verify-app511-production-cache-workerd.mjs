// Exercise private and content-only projection through the actual composed
// production ingress adapter and exported scheduler, with PREVIEW as authority.
// All storage is temporary; the sole signed callback is intercepted locally.
import assert from 'node:assert/strict';
import {createHash,createHmac} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const sha=s=>createHash('sha256').update(s).digest('hex');
const id='music_note_owner_a',secret='synthetic-production-cache-app511-32byte-key',endpoint='https://fixture.run.app/publication';
const SP='internal/explore/shared-profile-v113/owner.json',LP='internal/explore/profile-first-view-v1/owner.json';
const OWN='derived/music-note-publications/v1/owner.json',CARD='internal/explore/shared-track-card-v115/'+id+'.json';
const STATE='internal/explore/publication-state-v429/'+id+'.json',CAT='internal/explore/catalog-v1/meta/'+id+'.json';
const curatedKey='internal/fixture-curated-sentinel';
const feed=(kind,sort)=>'internal/explore/'+kind+'/'+sort+'-40.json';
function fixture(production,contentOnly){return [
 'import * as entry from "./'+(production?'entry.mjs':'owner-follow-entry-607.mjs')+'";',
 production?'import {composeSharedScheduler} from "./release-shared-like-scheduler.mjs";':'',
 'import {publicationRecoveryEnv103,publicationRecoveryName103} from "./app511/publication-recovery-client-103.mjs";',
 'import {readPublicationRecovery103} from "./app511/publication-projection-recovery-103.mjs";',
 'export class FixtureScheduler extends entry.ExploreLikeBatchScheduler103 {',
 ' async fetch(req){const p=new URL(req.url).pathname;',
 '  if(p==="/inspect")return Response.json({journal:await readPublicationRecovery103(this.ctx.storage)||null});',
 '  if(p==="/alarm"){await super.alarm();return Response.json(true);}',
 '  return super.fetch(req);}',
 '}',
 'const driver={async fetch(req,env){try{',
 ' const {action,claim,scope}=await req.json();',
 ' if(action==="inspect"||action==="alarm"){const ns=scope==="shared"?env.EXPLORE_CATALOG_WRITER_103:(env.__SORIDRAW_LOCAL_PUBLICATION_SCHEDULER_103??env.EXPLORE_LIKE_BATCH_SCHEDULER);return ns.get(ns.idFromName(publicationRecoveryName103(scope,claim.trackId))).fetch("https://fixture.invalid/"+action,{method:"POST"});}',
 ' if(env.SORIDRAW_ENVIRONMENT==="production" && env.EXPLORE_CACHE)throw Error("unexpected production cache binding");',
 ' const service=publicationRecoveryEnv103(env).__SORIDRAW_PUBLICATION_RECOVERY_103;',
 ' if(action==="reserve")return Response.json((await service.reserve([claim]))[0]);',
 contentOnly?
 ' if(action==="execute"){const [result]=await service.execute(env.DB,[claim],[env.DB.prepare("UPDATE tracks SET title=?,updated_at=? WHERE id=?").bind(claim.previousVersion===1?"B":"C",claim.version,claim.trackId)]);return Response.json(result.meta);}':
 ' if(action==="execute"){const [result]=await service.execute(env.DB,[claim],[env.DB.prepare("UPDATE tracks SET is_public=0,updated_at=? WHERE id=?").bind(claim.version,claim.trackId)]);return Response.json(result.meta);}',
 ' if(action==="settle"){await service.settle([claim]);return Response.json(true);}',
 ' return new Response(null,{status:404});',
 ' }catch(error){return new Response(String(error),{status:409});}}};',
 production?'export default composeSharedScheduler(driver);':'export default driver;'
 ].join('\n');}
export async function verifyProductionCacheWorkerd511(pre,prod,preMeta,prodMeta){
 assert.equal(sha(pre.find(x=>x.name==='preview-entry.mjs').source),'a906e00df4533f149f19cf1b56987a85fabae817e33f8c8882132a9b9d20592e','PRE_CANDIDATE_PIN');
 assert.equal(sha(prod.find(x=>x.name==='production-main.mjs').source),'76738138b8330032a67fde38c3091da45de8fcbebb2f88567ecc878f842c0f43','PROD_CANDIDATE_PIN');
 const require=createRequire(process.env.APP511_RUNTIME_TOOLS);
 const version=require('workerd/package.json').version;
 assert.equal(version,'1.20260828.1','WORKERD_PIN');
 assert.equal(require('miniflare/package.json').version,'4.20260730.0','MINIFLARE_PIN');
 const dates=[preMeta,prodMeta].map(m=>m.resources.script_runtime.compatibility_date);
 assert.deepEqual(dates,['2026-08-28','2026-08-28'],'EXACT_RUNTIME_DATE_REQUIRED');
 const {Miniflare}=require('miniflare');
 // Each case starts with fresh DO, D1 and R2 state.
 await verifyProjection(Miniflare,pre,prod,preMeta,prodMeta,version,false);
 await verifyProjection(Miniflare,pre,prod,preMeta,prodMeta,version,true);
}

async function verifyProjection(Miniflare,pre,prod,preMeta,prodMeta,version,contentOnly){
 const dir=await mkdtemp(join(tmpdir(),'app511-production-cache-'));let mf;
 const notices=[];let denied=0;
 const options=(production,modules,meta)=>{const name=production?'origin':'authority',root=join(dir,name);
  const runtime=meta.resources.script_runtime;
  const authority={className:'FixtureScheduler',scriptName:'authority',useSQLite:true};
  const durableObjects={EXPLORE_LIKE_BATCH_SCHEDULER:{className:'FixtureScheduler',useSQLite:true},EXPLORE_CATALOG_WRITER_103:authority,...(production?{RELEASE_SHARED_LIKE_SCHEDULER:authority}:{})};
  return {name,modulesRoot:root,modules:[{name:'fixture.mjs',source:fixture(production,contentOnly)},...modules].map(m=>({type:'ESModule',path:join(root,m.name),contents:m.source})),
   compatibilityDate:runtime.compatibility_date,compatibilityFlags:runtime.compatibility_flags||[],
   durableObjects,d1Databases:{DB:'qa-db'},r2Buckets:{PROFILE_MEDIA:'qa-shared',CURATED_PRODUCTION_CACHE_1521:'qa-curated',...(production?{}:{EXPLORE_CACHE:'qa-preview-local'})},
   bindings:{SORIDRAW_ENVIRONMENT:production?'production':'preview',SORIDRAW_R2_CATALOG_V1:'1',SORIDRAW_CATALOG_ALL_WRITERS_READY_103:'1',SORIDRAW_PUBLICATION_RELEASE431_ENDPOINT:endpoint,SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET:secret},
   outboundService:async req=>{if(req.url!==endpoint){denied++;throw Error('OUTBOUND_DENIED');}const raw=await req.text();assert.equal(req.headers.get('X-Soridraw-431-Publication-Signature'),createHmac('sha256',secret).update(raw).digest('hex'));notices.push(JSON.parse(raw));return Response.json({ok:true,data:{status:'DUPLICATE'}});}};
 };
 try{
  mf=new Miniflare({workers:[options(true,prod,prodMeta),options(false,pre,preMeta)],durableObjectsPersist:join(dir,'do'),d1Persist:join(dir,'d1'),r2Persist:join(dir,'r2')});await mf.ready;
  const db=await mf.getD1Database('DB','origin');
  for(const sql of [
   'CREATE TABLE tracks(id TEXT PRIMARY KEY,owner_uid TEXT,source_type TEXT,source_id TEXT,is_public INTEGER,status TEXT,updated_at INTEGER,title TEXT,primary_genre TEXT,published_at INTEGER,share_schema_version INTEGER,share_payload_json TEXT,allow_next_song_apply INTEGER,allow_follower_save INTEGER,profile_pinned INTEGER)',
   'CREATE TABLE track_stats(track_id TEXT PRIMARY KEY,like_count INTEGER,comment_count INTEGER,play_count INTEGER,updated_at INTEGER)',
   'CREATE TABLE likes(track_id TEXT,user_uid TEXT,PRIMARY KEY(track_id,user_uid))',
   'CREATE TABLE explore_derived_tracks(id TEXT PRIMARY KEY,likes INTEGER,published_at INTEGER)',
   'CREATE INDEX idx_explore_rank_popular ON explore_derived_tracks(likes DESC,published_at DESC,id DESC)'
  ])await db.prepare(sql).run();
  await db.prepare("INSERT INTO tracks VALUES(?,'owner','music_note','a',1,'published',1,'A','rock',1,0,NULL,0,0,0)").bind(id).run();
  const shared=await mf.getR2Bucket('PROFILE_MEDIA','origin'),curated=await mf.getR2Bucket('CURATED_PRODUCTION_CACHE_1521','origin'),previewLocal=await mf.getR2Bucket('EXPLORE_CACHE','authority');
  const profile={schemaVersion:1,revision:1,body:{data:{profile:{uid:'owner',trackCount:1},items:[{id,ownerUid:'owner',title:'A'}]}}};
  const put=(bucket,key,v)=>bucket.put(key,JSON.stringify(v)),get=async(bucket,key)=>(await bucket.get(key))?.json();
  for(const key of [SP,LP])await put(shared,key,profile);
  await put(shared,OWN,{schemaVersion:1,itemCount:1,states:{a:{status:'public',trackId:id}}});
  const card=profile.body.data.items[0];
  await put(shared,CARD,{...(contentOnly?{schemaVersion:1}:{}),trackId:id,card});
  if(contentOnly)await put(shared,STATE,{schemaVersion:1,trackId:id,ownerUid:'owner',status:'public',publicationVersion103:1,updatedAt:1,card});
  const feedBody={payload:{data:{items:profile.body.data.items}}};
  for(const sort of ['latest','popular'])for(const kind of ['shared-feed-v112','feed-v1'])await put(shared,feed(kind,sort),feedBody);
  await put(curated,curatedKey,{untouched:true});
  const call=async(action,claim,scope)=>{const response=await mf.dispatchFetch('https://fixture.invalid/',{method:'POST',body:JSON.stringify({action,claim,scope})});const body=await response.text();assert.equal(response.status,200,'PROD_'+action+'_'+response.status+'_'+body.slice(0,120));return JSON.parse(body);};
  const target={trackId:id,ownerUid:'owner',sourceId:'a',beforePublic:1,previousVersion:1,...(contentOnly?{operation:'content',catalogChanged:true}:{operation:'private'})};
  const claim=await call('reserve',target);
  assert.equal((await call('inspect',claim,'shared')).journal.scope,'shared');
  assert.equal((await call('inspect',claim,'local')).journal.scope,'local');
  assert.equal((await call('execute',claim)).changes,1);
  if(contentOnly){
   const initialState=await get(shared,STATE);
   await shared.delete(STATE);
   await assert.rejects(()=>call('settle',claim),/PUBLICATION_PROJECTION_OBJECT_UNAVAILABLE/);
   assert.equal(await shared.get(STATE),null,'CONTENT_MUST_NOT_CREATE_PUBLIC_STATE');
   assert((await call('inspect',claim,'shared')).journal,'MISSING_PROOF_OBLIGATION_RETAINED');
   await put(shared,STATE,initialState);
   await call('settle',claim);
   console.log('APP396_MISSING_PUBLIC_PROOF_HOLD_AND_RETRY=PASS');

   async function confirm(title,settledClaim){
     const row=await db.prepare('SELECT title,is_public,updated_at FROM tracks').first();
     assert.equal(row.title,title);assert.equal(row.is_public,1);assert.equal(row.updated_at,settledClaim.version);
     for(const key of [SP,LP]){const p=await get(shared,key);assert.equal(p.body.data.items[0].title,title);assert.equal(p.body.data.profile.trackCount,1);}
     for(const sort of ['latest','popular'])for(const kind of ['shared-feed-v112','feed-v1'])assert.equal((await get(shared,feed(kind,sort))).payload.data.items[0].title,title);
     assert.equal((await get(shared,CARD)).card.title,title);assert.equal((await get(shared,CAT)).track.title,title);
     assert.equal((await get(shared,STATE)).status,'public');
     for(const scope of ['shared','local'])assert.equal((await call('inspect',settledClaim,scope)).journal,null);
   }
   await confirm('B',claim);
   const next=await call('reserve',{...target,previousVersion:claim.version});
   assert.equal((await call('execute',next)).changes,1);
   await call('settle',next);await confirm('C',next);
   assert.equal(denied,0);assert.deepEqual(await get(curated,curatedKey),{untouched:true});
   console.log('NOTE1681_REAL_DO_D1_R2_TWO_TITLE_EDITS_SETTLED=PASS;AUTH_RESOLVER_BOUNDARY_SYNTHETIC;CLOUD_WRITES=0');
   return;
  }

  await call('settle',claim);
  assert.equal((await db.prepare('SELECT is_public FROM tracks').first()).is_public,0);
  for(const key of [SP,LP]){const p=await get(shared,key);assert.deepEqual(p.body.data.items,[]);assert.equal(p.body.data.profile.trackCount,0);}
  for(const sort of ['latest','popular'])for(const kind of ['shared-feed-v112','feed-v1'])assert.deepEqual((await get(shared,feed(kind,sort))).payload.data.items,[]);
  assert.equal(await shared.get(CARD),null);assert.equal((await get(shared,CAT)).public,false);assert.equal((await get(shared,STATE)).status,'private');
  assert.deepEqual(await get(curated,curatedKey),{untouched:true});assert.equal(await previewLocal.get(LP),null);
  for(const scope of ['shared','local'])assert.equal((await call('inspect',claim,scope)).journal,null);
  assert.equal(notices.length,1);assert.equal(notices[0].trackId,id);assert.equal(notices[0].status,'private');assert.equal(denied,0);
  console.log(JSON.stringify({status:'APP511_PRODUCTION_CACHE_WORKERD_PASS',actualRuntimeDateMatched:true,workerd:version,productionWithoutExploreCache:true,sharedAndLegacyKeysSettled:true,curatedAndPreviewCacheUnchanged:true,sharedLocalJournalsCleared:true,signedLocalNotification:1,externalRequests:0,cloudWrites:0}));
 }finally{if(mf)await mf.dispose();await rm(dir,{recursive:true,force:true});}
}
