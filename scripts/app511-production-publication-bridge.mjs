// Source-only candidate delta: no deployment, no cloud writes.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,writeFileSync,copyFileSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const sha=s=>createHash('sha256').update(s).digest('hex');
const LOCAL='__SORIDRAW_LOCAL_PUBLICATION_SCHEDULER_103';
const OLD='EXPLORE_LIKE_BATCH_SCHEDULER';
const ALIAS='RELEASE_SHARED_LIKE_SCHEDULER';
const PIN='e6a8da734db817bfb127399a35ba6f3790cfef8c9b67a57b44ab6feb724ed23a';
function once(s,a,b){assert.equal(s.split(a).length,2,'ADAPTER_EXACT_ANCHOR_HOLD');return s.replace(a,b);}
export function patchLocalClient103(source){
 const regex=/scope\s*===\s*(['"])shared\1\s*\?\s*env\?\.EXPLORE_CATALOG_WRITER_103\s*:\s*env\?\.EXPLORE_LIKE_BATCH_SCHEDULER\b/g;
 const matches=[...source.matchAll(regex)];
 assert.equal(matches.length,1,'LOCAL_PUBLICATION_CLIENT_ANCHOR_HOLD');
 const match=matches[0][0];
 return once(source,match,match.replace(/env\?\.EXPLORE_LIKE_BATCH_SCHEDULER$/, '(env?.'+LOCAL+' ?? env?.'+OLD+')'));
}
export function patchProductionAdapter103(source){
 assert.equal(sha(source),PIN,'ACTIVE_ADAPTER_PIN_HOLD');
 let next=once(source,
 "const projected=new Proxy(env,{get(obj,key,receiver){return key===EXISTING?target:Reflect.get(obj,key,receiver)}});",
 "const projected=new Proxy(env,{get(obj,key,receiver){if(key==='"+
 LOCAL+"')return Reflect.get(obj,EXISTING,receiver);return key===EXISTING?target:Reflect.get(obj,key,receiver)}});");
 next=once(next,"export function legacySchedulerClass(Original){",[
 "function localPublicationClaim103(ctx,env,claim){",
 " const trackId=claim?.trackId;",
 " return typeof trackId==='string'&&trackId.length>0&&trackId.length<=512&&trackId.trim()===trackId&&",
 "  !!ctx?.id&&typeof ctx.id.equals==='function'&&",
 "  !!env?.[EXISTING]&&ctx.id.equals(env[EXISTING].idFromName('music-note-publication-103:local:'+trackId));",
 "}",
 "export function legacySchedulerClass(Original){"].join('\n'));
 next=once(next,"  async fetch(request){",[
 "  async fetch(request){",
 "   const publicationPath=new URL(request.url).pathname;",
 "   if(publicationPath.startsWith('/music-note-publication-103/')){",
 "    if(request.method!=='POST'||!['/music-note-publication-103/reserve','/music-note-publication-103/settle'].includes(publicationPath))return new Response(null,{status:404});",
 "    const body=await request.clone().json().catch(()=>null);",
 "    if(body?.scope!=='local'||!localPublicationClaim103(this.ctx,this.env,body.claim))return new Response(null,{status:503});",
 "    return super.fetch(request);",
 "   }"].join('\n'));
 next=once(next,"  async alarm(){",[
 "  async alarm(){",
 "   if(this.ctx?.id&&!this.ctx.id.equals(this.env[EXISTING].idFromName(NAME))){",
 "    const journal=await this.ctx.storage.get('music-note-publication-recovery-103');",
 "    if(!journal)return;",
 "    if(journal.scope!=='local'||!localPublicationClaim103(this.ctx,this.env,journal.claim))throw Error('LOCAL_PUBLICATION_ALARM_IDENTITY_HOLD');",
 "    return super.alarm();",
 "   }"].join('\n'));
 return next;
}
export async function testProductionAdapter103(activeSource,clientSource){
 const adapter=patchProductionAdapter103(activeSource),client=patchLocalClient103(clientSource);
 const dir=mkdtempSync(join(tmpdir(),'app511-local-publication-'));
 try{
  writeFileSync(join(dir,'adapter.mjs'),adapter);writeFileSync(join(dir,'client.mjs'),client);
  copyFileSync('cloudflare/explore-worker/runtime/publication-commit-fence-103.mjs',join(dir,'publication-commit-fence-103.mjs'));
  const {legacySchedulerClass,composeSharedScheduler}=await import(pathToFileURL(join(dir,'adapter.mjs')));
  const {publicationRecoveryEnv103}=await import(pathToFileURL(join(dir,'client.mjs')));
  const calls=[];
  const id=(ns,name)=>({ns,name,equals(other){return this.ns===other?.ns&&this.name===other?.name;}});
  const namespace=ns=>({idFromName:name=>id(ns,name),get(identity){assert.equal(identity.ns,ns);return {async fetch(input,init){
   const req=new Request(input,init);
   const route=new URL(req.url).pathname,body=await req.json();
   calls.push({ns,name:identity.name,route,scope:body.scope});
   if(route.endsWith('/reserve'))return Response.json(body.claim);
   if(route.endsWith('/settle'))return Response.json({status:'settled'});
   return Response.json({ok:true,scheduledAt:123,newlyScheduled:false});
  }};}});
  const local=namespace('production-local'),shared=namespace('preview-shared');
  const env={SORIDRAW_ENVIRONMENT:'production',[OLD]:local,[ALIAS]:shared,EXPLORE_CATALOG_WRITER_103:shared,SORIDRAW_CATALOG_ALL_WRITERS_READY_103:'1'};
  const claim={trackId:'synthetic-track',ownerUid:'synthetic-owner',sourceId:'synthetic-source',beforePublic:1};
  const request=(action,scope='local',trackId=claim.trackId)=>new Request('https://soridraw.internal/music-note-publication-103/'+action,{method:'POST',body:JSON.stringify({scope,claim:{...claim,trackId}})});
  let originalFetch=0,originalAlarm=0,journal={scope:'local',claim};
  class Original{
   constructor(ctx,env){this.ctx=ctx;this.env=env;}
   async fetch(req){originalFetch++;assert.equal(this.env[OLD],local);assert.equal((await req.json()).scope,'local');return Response.json({ok:true});}
   async alarm(){originalAlarm++;assert.equal(this.env[OLD],local);}
  }
  const Adapted=legacySchedulerClass(Original);
  const obj=new Adapted({id:local.idFromName('music-note-publication-103:local:'+claim.trackId),storage:{async get(key){assert.equal(key,'music-note-publication-recovery-103');return journal;}}},env);
  assert.equal((await obj.fetch(request('reserve'))).status,200);
  assert.equal((await obj.fetch(request('settle'))).status,200);
  assert.equal((await obj.fetch(request('reserve','shared'))).status,503);
  assert.equal((await obj.fetch(request('reserve','local','other'))).status,503);
  assert.equal((await obj.fetch(request('ack'))).status,404);
  await obj.alarm();assert.equal(originalAlarm,1);assert.equal(originalFetch,2);
  journal=null;await obj.alarm();assert.equal(originalAlarm,1);assert.equal(calls.length,0);
  journal={scope:'shared',claim};await assert.rejects(()=>obj.alarm(),/IDENTITY_HOLD/);
  const wrapped=composeSharedScheduler({async fetch(req,e){
   assert.equal(e[OLD],shared);assert.equal(e[LOCAL],local);
   const service=publicationRecoveryEnv103(e).__SORIDRAW_PUBLICATION_RECOVERY_103;
   const claims=await service.reserve([claim]);await service.settle(claims);return new Response('ok');
  }});
  assert.equal((await wrapped.fetch(new Request('https://example.invalid/'),env,{})).status,200);
  assert.deepEqual(calls.map(({ns,scope,route,name})=>[ns,scope,route.split('/').at(-1),name]),[
   ['preview-shared','shared','reserve','music-note-publication-103:shared:synthetic-track'],
   ['production-local','local','reserve','music-note-publication-103:local:synthetic-track'],
   ['preview-shared','shared','settle','music-note-publication-103:shared:synthetic-track'],
   ['production-local','local','settle','music-note-publication-103:local:synthetic-track'],
  ]);
  calls.length=0;
  const global=new Adapted({id:local.idFromName('shared-like-batch'),storage:{async get(key){assert.equal(key,'active-scheduled-at-194');return undefined;}}},env);
  assert((await global.fetch(new Request('https://soridraw.internal/schedule',{method:'POST',body:'{}'}))).ok);
  await global.alarm();assert(calls.length===2&&calls.every(x=>x.ns==='preview-shared'&&x.name==='shared-like-batch'));
  assert.equal(env[OLD],local);assert.equal(env[LOCAL],undefined);
  console.log(JSON.stringify({status:'APP511_PRODUCTION_LOCAL_PUBLICATION_BRIDGE_PASS',activeAdapter:PIN,candidateAdapter:sha(adapter),candidateClient:sha(client),sharedAndLocalSeparated:true,globalLikeForwardingPreserved:true,wrongIdentityRejected:true,localAlarmIsolated:true,cloudWrites:0}));
  return {adapter,client};
 }finally{rmSync(dir,{recursive:true,force:true});}
}

async function verifyExactLiveAdapter(){
 const token=process.env.CLOUDFLARE_API_TOKEN;
 assert(token&&token.length>10,'TOKEN_REQUIRED');
 const root='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers';
 const pre='soridraw-explore-preview',prod='soridraw-explore-api';
 const prePin='f9d0076b-e3b6-4743-b06f-a6ac4aa4f473',prodPin='b19828b2-e6d4-4b70-8b5b-2afe2bccfc32';
 const get=async path=>{
  const res=await fetch(root+path,{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(30000)});
  assert(res.ok,'CF_GET_HTTP_'+res.status);
  const j=await res.json();assert(j.success===true&&j.result,'CF_GET_RESPONSE');return j.result;
 };
 const active=async(name,pin)=>{
  const v=(await get('/scripts/'+name+'/deployments?per_page=1')).deployments?.[0]?.versions;
  assert(v?.length===1&&v[0].version_id===pin&&Number(v[0].percentage)===100,'ACTIVE_VERSION_DRIFT');
 };
 await Promise.all([active(pre,prePin),active(prod,prodPin)]);
 const bundle=await get('/workers/'+prod+'/versions/'+prodPin+'?include=modules');
 const matches=bundle.modules?.filter(m=>m.name==='release-shared-like-scheduler.mjs');
 assert.equal(matches?.length,1,'ACTIVE_ADAPTER_MODULE_HOLD');
 const source=Buffer.from(matches[0].content_base64,'base64').toString('utf8');
 // Test errors contain only local synthetic inputs. Do not log live source or token.
 try{await testProductionAdapter103(source,readFileSync('cloudflare/explore-worker/runtime/publication-recovery-client-103.mjs','utf8'));}
 catch(e){console.error('SYNTHETIC_FIXTURE_FAILURE',e?.name,e?.stack?.split('\n').filter(x=>x.includes('app511-production-publication-bridge.mjs')).slice(0,4).join('\n'));throw Error('LOCAL_BRIDGE_FIXTURE_HOLD');}
 await Promise.all([active(pre,prePin),active(prod,prodPin)]);
 console.log('APP511_TARGETED_PRODUCTION_BRIDGE=COMPLETE;RELEASE=HOLD;CLOUD_WRITES=0');
}
if(process.argv[2]==='--verify-live')await verifyExactLiveAdapter();
