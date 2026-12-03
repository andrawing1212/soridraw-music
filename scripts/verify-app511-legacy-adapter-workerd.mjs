// Execute the exact source adapter only in a temporary Workerd runtime.
// No product credentials/bindings, no data-plane network, no live TEST call.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const EXPECTED='a6c012dbd82c80899fffa401de0ab5f2b6c78d431a007889979ff7b3030c4df1';
const METHODS=['ensurePendingCuratedAlarm470','finalizeAggregate195','runAggregate194','runCuratedRepair468'];
const fixture=String.raw`
import entry,{ExploreLikeBatchScheduler103 as Original} from './legacy.mjs';
export class FixtureScheduler extends Original {
 async fetch(req){
  const p=new URL(req.url).pathname;
  if(p==='/fixture-seed'){
   await this.ctx.storage.put('fixture-existing-work',{accepted:true,revision:7});
   return Response.json(true);
  }
  if(p==='/fixture-inspect'){
   return Response.json({pending:await this.ctx.storage.get('fixture-existing-work'),alarm:await this.ctx.storage.getAlarm()});
  }
  if(p==='/fixture-alarm'){
   await super.alarm();return Response.json(true);
  }
  return super.fetch(req);
 }
}
export default {async fetch(req,env,ctx){
 const p=new URL(req.url).pathname;
 if(p.startsWith('/fixture-do/')){
  const stub=env.SCHED.get(env.SCHED.idFromName('synthetic-existing'));
  const route=p.slice('/fixture-do'.length);
  if(route.startsWith('/rpc/')){
   try{await stub[route.slice('/rpc/'.length)]();return Response.json({blocked:false});}
   catch{return Response.json({blocked:true});}
  }
  return stub.fetch('https://fixture.invalid'+route,{method:'POST'});
 }
 if(p==='/fixture-scheduled'){
  try{await entry.scheduled({cron:'synthetic'},env,ctx);return Response.json({blocked:false});}
  catch{return Response.json({blocked:true});}
 }
 return entry.fetch(req,env,ctx);
}};
`;
export async function verifyLegacyRuntime511(p,runtime){
 assert.equal(p.candidateSha,EXPECTED,'PREVIOUS_CANDIDATE_DRIFT');
 assert.deepEqual(p.privatizedRpcMethods,METHODS);
 const require=createRequire(process.env.APP511_RUNTIME_TOOLS);
 const {Miniflare}=require('miniflare'),version=require('workerd/package.json').version;
 const match=/^1\.(\d{4})(\d{2})(\d{2})\./.exec(version);assert(match,'WORKERD_VERSION');
 const supported=match.slice(1,4).join('-'),actual=runtime.compatibility_date;
 assert(/^\d{4}-\d{2}-\d{2}$/.test(actual),'DATE');
 const date=actual<=supported?actual:supported,exactDate=date===actual;
 const dir=await mkdtemp(join(tmpdir(),'app511-legacy-adapter-'));let mf,network=0;
 const run=async(path,method='POST')=>mf.dispatchFetch('https://fixture.invalid'+path,{method});
 const init=async()=>{
  if(mf)await mf.dispose();
  mf=new Miniflare({name:'fixture',modulesRoot:dir,modules:[{type:'ESModule',path:join(dir,'fixture.mjs'),contents:fixture},{type:'ESModule',path:join(dir,'legacy.mjs'),contents:p.candidate}],
   compatibilityDate:date,compatibilityFlags:runtime.compatibility_flags||[],
   durableObjects:{SCHED:{className:'FixtureScheduler',useSQLite:true}},
   durableObjectsPersist:join(dir,'do'),
   outboundService:async()=>{network++;throw Error('OUTBOUND_FORBIDDEN');}});
  await mf.ready;
 };
 try{
  await init();
  for(const method of ['GET','POST','PATCH','DELETE','OPTIONS']){
   const res=await run('/v1/me/music-note-publications/batch',method);
   assert.equal(res.status,503,'INGRESS_'+method);
  }
  assert.equal((await (await run('/fixture-scheduled')).json()).blocked,true);
  assert.equal((await run('/fixture-do/fixture-seed')).status,200);
  for(const path of ['/schedule','/public-register','/public-ack','/curated-repair-468/reserve'])
   assert.equal((await run('/fixture-do'+path)).status,503,'DO_INGRESS');
  for(const m of METHODS)assert.equal((await (await run('/fixture-do/rpc/'+m)).json()).blocked,true,'RPC_'+m);
  assert.equal((await run('/fixture-do/fixture-alarm')).status,200,'PARK_ALARM');
  let state=await (await run('/fixture-do/fixture-inspect')).json();
  assert.deepEqual(state.pending,{accepted:true,revision:7});assert(state.alarm>Date.now()+60000);
  const savedAlarm=state.alarm;
  await init();state=await (await run('/fixture-do/fixture-inspect')).json();
  assert.deepEqual(state.pending,{accepted:true,revision:7});assert.equal(state.alarm,savedAlarm);
  assert.equal(network,0,'NETWORK');
  console.log(JSON.stringify({status:'APP511_EXACT_LEGACY_ADAPTER_ISOLATED_RUNTIME_PASS',candidate:p.candidateSha,workerd:version,actualDate:actual,testDate:date,exactDate,ingressBlocked:true,internalDoBlocked:true,rpcBlocked:4,storedSyntheticWorkPreserved:true,alarmRetainedAcrossRestart:true,realDrainVerified:false,cloudWrites:0,testRequests:0,externalRequests:network}));
 }finally{if(mf)await mf.dispose();await rm(dir,{recursive:true,force:true});}
}
