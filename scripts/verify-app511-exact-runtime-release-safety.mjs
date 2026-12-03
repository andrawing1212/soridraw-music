// Exact active-source candidate only. Workerd is local; all outbound fetches
// are denied. The five audited original modules and fourteen active companion
// modules are carried byte-for-byte. No Cloudflare writes or user data access.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
const sha=s=>createHash('sha256').update(s).digest('hex');
const FLAG='SORIDRAW_CATALOG_ALL_WRITERS_READY_103';
const CATALOG='EXPLORE_CATALOG_WRITER_103',LOCAL='EXPLORE_LIKE_BATCH_SCHEDULER',SHARED='RELEASE_SHARED_LIKE_SCHEDULER';
const CORE='preview-entry.mjs',MAIN='owner-follow-entry-607.mjs';
const PIN='a906e00df4533f149f19cf1b56987a85fabae817e33f8c8882132a9b9d20592e';
const idOf=b=>b?.namespace_id??b?.database_id??b?.id??b?.uuid??null;
function bindingMap(meta){const a=meta.resources?.bindings;assert(Array.isArray(a),'BINDING_METADATA');const m=new Map(a.map(b=>[b.name,b]));assert.equal(m.size,a.length);return m;}
function same(a,b,type){return a?.type===type&&b?.type===type&&idOf(a)&&idOf(a)===idOf(b);}
function sameR2(a,b){return a?.type==='r2_bucket'&&b?.type==='r2_bucket'&&typeof a.bucket_name==='string'&&a.bucket_name===b.bucket_name;}
const flag=(b,n)=>{const v=b.get(n);return !v?'ABSENT':v.type==='plain_text'&&String(v.text??v.value)==='1'?'ON':v.type==='plain_text'&&String(v.text??v.value)==='0'?'OFF':'UNKNOWN';};
export function checkReleaseBindings(pre,prod,preSchedule,prodSchedule,productionModules){
 const a=bindingMap(pre),b=bindingMap(prod);
 assert(same(a.get('DB'),b.get('DB'),'d1'),'SHARED_CANONICAL_D1_DRIFT');
 assert(sameR2(a.get('PROFILE_MEDIA'),b.get('PROFILE_MEDIA')),'SHARED_PROFILE_MEDIA_DRIFT');
 const cacheA=a.get('EXPLORE_CACHE'),cacheB=b.get('EXPLORE_CACHE');
 const cacheIsolated=cacheA?.type==='r2_bucket'&&cacheB?.type==='r2_bucket'&&typeof cacheA.bucket_name==='string'&&typeof cacheB.bucket_name==='string'&&cacheA.bucket_name!==cacheB.bucket_name&&!sameR2(a.get('PROFILE_MEDIA'),cacheA)&&!sameR2(b.get('PROFILE_MEDIA'),cacheB);
 const describeCache=m=>[...m.values()].filter(x=>x.type==='r2_bucket').map(x=>({name:x.name,bucket:x.bucket_name}));
 console.log(JSON.stringify({status:cacheIsolated?'APP511_LOCAL_CACHE_BINDINGS_PASS':'APP511_LOCAL_CACHE_BINDINGS_HOLD',preview:describeCache(a),production:describeCache(b),productionCachePresent:!!cacheB,productionCacheType:cacheB?.type??null,localR2Isolated:cacheIsolated}));
 // Continue isolated runtime testing even when a deployment dependency is
 // missing. Never convert a binding HOLD to a release PASS.
 assert(same(a.get(LOCAL),b.get(SHARED),'durable_object_namespace'),'EXISTING_SHARED_SCHEDULER_DRIFT');
 assert(b.get(LOCAL)?.type==='durable_object_namespace'&&idOf(b.get(LOCAL))&&idOf(a.get(LOCAL))!==idOf(b.get(LOCAL)),'PRODUCTION_LOCAL_DO_ISOLATION');
 assert([a,b].every(m=>flag(m,FLAG)==='ABSENT'||flag(m,FLAG)==='OFF'),'UNAPPROVED_CATALOG_ADMISSION');
 assert([a,b].every(m=>!m.has(CATALOG)),'CATALOG_ALIAS_CHANGED');
 const hasEndpoint=[a,b].map(m=>m.has('SORIDRAW_PUBLICATION_RELEASE431_ENDPOINT')&&m.has('SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET'));
 const oldProd=productionModules.some(m=>m.source.includes('/v1/music-note-publication-content')&&m.source.includes('/music-note-publication-103/'));
 assert(Array.isArray(preSchedule.schedules)&&Array.isArray(prodSchedule.schedules),'SCHEDULE_METADATA');
 // Planned settings only: clone the actual namespace metadata, retain every
 // existing binding and runtime flag; never submit settings to Cloudflare.
 const proposedPreview=new Map(a);proposedPreview.set(CATALOG,{...a.get(LOCAL),name:CATALOG});
 const proposedProduction=new Map(b);proposedProduction.set(CATALOG,{...b.get(SHARED),name:CATALOG});
 assert(same(proposedPreview.get(CATALOG),proposedProduction.get(CATALOG),'durable_object_namespace'),'PLANNED_AUTHORITY_ID');
 assert([...a].every(([k,x])=>proposedPreview.get(k)===x)&&[...b].every(([k,x])=>proposedProduction.get(k)===x),'EXISTING_BINDINGS_CHANGED');
 console.log(JSON.stringify({status:'APP511_SHARED_AUTHORITY_GET_ONLY_PASS',sharedD1:true,sharedR2:true,localR2Isolated:cacheIsolated,localDOIsolated:true,existingCommonScheduler:true,previewBindingCount:a.size,productionBindingCount:b.size,publicationEndpointAndSecretPresent:hasEndpoint,plannedAliasSameAuthority:true,addedBindingPerEnvironment:1,actualAliasPresent:[false,false],admission:[flag(a,FLAG),flag(b,FLAG)],previewCronCount:preSchedule.schedules.length,productionCronCount:prodSchedule.schedules.length,productionHasNewWriter:oldProd,cloudWrites:0}));
 return {compatibilityDate:pre.resources.script_runtime.compatibility_date,compatibilityFlags:pre.resources.script_runtime.compatibility_flags||[],oldProd,hasEndpoint,cacheIsolated};
}
export async function verifyExactCandidateRuntime(candidate,original,meta){
 assert.equal(sha(candidate.find(m=>m.name===CORE).source),PIN,'EXACT_CANDIDATE_DRIFT');
 assert.equal(candidate.length,20,'CANDIDATE_MODULE_COUNT');
 assert(original.filter(m=>m.name!==CORE).every(m=>candidate.find(x=>x.name===m.name)?.source===m.source),'COMPANION_DRIFT');
 const requireTool=createRequire(process.env.APP511_RUNTIME_TOOLS||resolve('cloudflare/explore-worker/node_modules/wrangler/package.json'));
 const workerdInfo=requireTool('workerd/package.json');
 const match=/^1\.(\d{4})(\d{2})(\d{2})\./.exec(workerdInfo.version);
 assert(match,'WORKERD_VERSION_DATE');
 const maxDate=match.slice(1,4).join('-');
 const actualDate=meta.compatibilityDate;
 const exactDate=actualDate<=maxDate;
 const testDate=exactDate?actualDate:maxDate;
 console.log(JSON.stringify({status:exactDate?'APP511_EXACT_RUNTIME_DATE_AVAILABLE':'APP511_RUNTIME_DATE_LIMIT',workerd:workerdInfo.version,actualDate,testDate,exactDate}));
 const {Miniflare}=requireTool('miniflare');
 const directory=await mkdtemp(join(tmpdir(),'app511-exact-workerd-'));
 const fixture=String.raw`
import * as entry from './owner-follow-entry-607.mjs';
import {publicationRecoveryEnv103,publicationRecoveryName103} from './app511/publication-recovery-client-103.mjs';
import {readPublicationRecovery103} from './app511/publication-projection-recovery-103.mjs';
const Actual=entry.ExploreLikeBatchScheduler103;
if(typeof Actual!=='function'||typeof entry.default?.fetch!=='function')throw Error('ACTIVE_ENTRY_EXPORT_MISSING');
export class FixtureScheduler extends Actual {
 async fetch(req){
  const path=new URL(req.url).pathname;
  if(path==='/fixture-inspect')return Response.json({journal:await readPublicationRecovery103(this.ctx.storage)||null,alarm:await this.ctx.storage.getAlarm()});
  if(path==='/fixture-alarm'){await super.alarm();return Response.json(true);}
  return super.fetch(req);
 }
}
export default {async fetch(req,env,ctx){
 const url=new URL(req.url);
 if(url.pathname==='/v1/music-note-publication-content'){
  return entry.default.fetch(req,env,ctx);
 }
 try{
  const input=await req.json(),{action,scope,claim,trackId}=input;
  if(action==='inspect'||action==='alarm'||action==='raw'){
   const ns=scope==='shared'?env.EXPLORE_CATALOG_WRITER_103:env.EXPLORE_LIKE_BATCH_SCHEDULER;
   const stub=ns.get(ns.idFromName(publicationRecoveryName103(scope,trackId)));
   return stub.fetch('https://fixture.invalid/'+(action==='raw'?'music-note-publication-103/reserve':'fixture-'+action),{method:'POST',body:JSON.stringify({scope,claim})});
  }
  const service=publicationRecoveryEnv103(env).__SORIDRAW_PUBLICATION_RECOVERY_103;
  if(action==='reserve')return Response.json((await service.reserve([claim]))[0]);
  if(action==='execute'){
   const [r]=await service.execute(env.DB,[claim],[env.DB.prepare('UPDATE tracks SET is_public=0,updated_at=? WHERE id=?').bind(claim.version,claim.trackId)]);
   return Response.json(r.meta);
  }
  if(action==='settle'){await service.settle([claim]);return Response.json(true);}
  return new Response(null,{status:404});
 }catch(error){return new Response(String(error),{status:409});}
}};
`;
 let mf,network=0;
 const start=async enabled=>{
  if(mf)await mf.dispose();
  const modules=[{name:'fixture.mjs',source:fixture},...candidate].map(m=>({type:'ESModule',path:join(directory,m.name),contents:m.source}));
  mf=new Miniflare({name:'app511-exact',modules,modulesRoot:directory,
   compatibilityDate:testDate,compatibilityFlags:meta.compatibilityFlags,
   bindings:{SORIDRAW_ENVIRONMENT:'preview',SORIDRAW_R2_CATALOG_V1:'1',SORIDRAW_CATALOG_ALL_WRITERS_READY_103:enabled?'1':'0'},
   durableObjects:{[LOCAL]:{className:'FixtureScheduler',useSQLite:true},[CATALOG]:{className:'FixtureScheduler',useSQLite:true}},
   d1Databases:{DB:'fixture-db'},r2Buckets:{PROFILE_MEDIA:'fixture-shared',EXPLORE_CACHE:'fixture-local'},
   durableObjectsPersist:join(directory,'do'),d1Persist:join(directory,'d1'),r2Persist:join(directory,'r2'),
   outboundService:async()=>{network++;throw Error('OUTBOUND_NETWORK_DENIED');}});
  try{await mf.ready;}catch(e){console.log('APP511_WORKERD_START_HOLD',e?.name,e?.code??'NO_CODE');throw e;}
  console.log('APP511_WORKERD_START_PASS',enabled?'ON':'OFF');
 };
 const trackId='music_note_fixture_owner_song';
 const call=async(action,data={},expected=200)=>{
  const response=await mf.dispatchFetch('https://fixture.invalid/',{method:'POST',body:JSON.stringify({action,trackId,...data})});
  const raw=await response.text();
  assert.equal(response.status,expected,'WORKERD_'+action+'_STATUS_'+response.status+'_'+raw.slice(0,120));
  return expected===200?JSON.parse(raw):null;
 };
 try{
  await start(true);
  const db=await mf.getD1Database('DB');
  await db.prepare('CREATE TABLE tracks(id TEXT PRIMARY KEY,owner_uid TEXT,source_type TEXT,source_id TEXT,is_public INTEGER,status TEXT,updated_at INTEGER,title TEXT,profile_pinned INTEGER)').run();
  await db.prepare("INSERT INTO tracks VALUES(?,'fixture_owner','music_note','song',1,'published',1,'Fixture',0)").bind(trackId).run();
  const target={trackId,ownerUid:'fixture_owner',sourceId:'song',beforePublic:1,previousVersion:1,operation:'private'};
  const bad=await mf.dispatchFetch('https://fixture.invalid/v1/music-note-publication-content',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({sourceType:'music_note',sourceId:'song',title:'new'})});
  assert([400,401,403].includes(bad.status),'CONTENT_UNAUTHENTICATED_STATUS_'+bad.status);
  console.log('APP511_WORKERD_CONTENT_AUTH_REJECTION_PASS',bad.status);
  assert.equal((await db.prepare('SELECT updated_at FROM tracks').first()).updated_at,1,'UNAUTHENTICATED_WRITE');
  const claim=await call('reserve',{claim:target});
  for(const scope of ['shared','local']){
   const state=await call('inspect',{scope});assert.equal(state.journal.claim.attemptId,claim.attemptId);assert.equal(state.journal.scope,scope);assert(state.alarm>Date.now());
  }
  // Wrong identity must be rejected by the actual exported scheduler.
  await call('raw',{scope:'shared',claim:{...claim,trackId:'wrong-track'}},503);
  await start(false);
  for(const scope of ['shared','local']){
   await call('alarm',{scope});
   const state=await call('inspect',{scope});
   assert.equal(state.journal.claim.attemptId,claim.attemptId);assert(state.alarm>Date.now()+60000);
  }
  const currentDb=await mf.getD1Database('DB');
  assert.equal((await currentDb.prepare('SELECT updated_at FROM tracks').first()).updated_at,1);
  // Paused old admission is refused; persisted work is not consumed.
  await call('raw',{scope:'shared',claim},503);
  await start(true);
  for(const scope of ['shared','local']){
   const state=await call('inspect',{scope});assert.equal(state.journal.claim.attemptId,claim.attemptId);
  }
  assert.equal(network,0,'UNEXPECTED_EXTERNAL_FETCH');
  console.log(JSON.stringify({status:exactDate?'APP511_EXACT_WORKERD_ENTRY_AND_PAUSE_RESTART_PASS':'APP511_PARTIAL_WORKERD_ENTRY_AND_PAUSE_RESTART_PASS',exactRuntimeDate:exactDate,testDate,actualDate,core:PIN,companionModules:14,addedModules:5,unauthenticatedContentBlocked:true,sharedLocalJournalDistinct:true,wrongIdentityBlocked:true,rollbackFlagOffJournalRetained:true,resumeJournalRetained:true,cloudWrites:0,externalFetches:network}));
 }finally{if(mf)await mf.dispose();await rm(directory,{recursive:true,force:true});}
}
