import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {prepareLegacyAdapter511} from './app511-legacy-drain-adapter.mjs';
import {fixture as controllerFixture} from './verify-app511-isolated-handoff-controller.mjs';
import {createHash} from 'node:crypto';

const {Miniflare}=createRequire(process.env.APP511_RUNTIME_TOOLS)('miniflare');
const raw=await readFile(process.env.APP511_LOCAL_MODULE,'utf8');
const candidate=prepareLegacyAdapter511(raw,true);
const runtimeVersion=createRequire(process.env.APP511_RUNTIME_TOOLS)('workerd/package.json').version;
const supported=/^1\.(\d{4})(\d{2})(\d{2})\./.exec(runtimeVersion).slice(1).join('-');
const runtimeDate=supported<'2026-08-28'?supported:'2026-08-28';
const dir=await mkdtemp(join(tmpdir(),'owned-511-'));
const target='internal/explore/shared-curated-v466/soridraw-40.json';
const fixture=`
import {ExploreLikeBatchScheduler103 as Legacy} from './legacy.mjs';
export class Scheduler extends Legacy {
 constructor(ctx,env){
  const authority={
   acquire:async owner=>env.AUTH.fetch('https://local/grant/'+owner).then(r=>r.json()),
   assertHeld:async g=>env.AUTH.fetch('https://local/held',{method:'POST',body:JSON.stringify(g)}).then(r=>r.json()),
   release:async (g,r)=>env.AUTH.fetch('https://local/release',{method:'POST',body:JSON.stringify(r)}).then(r=>r.json())
  };
  super(ctx,{...env,APP511_LEGACY_DRAIN_AUTHORITY:authority,PROFILE_MEDIA:{
   get:(...a)=>env.PROFILE_MEDIA.get(...a),
   put:async(...a)=>{const value=await env.PROFILE_MEDIA.put(...a);
    if(await env.AUTH.fetch('https://local/put').then(r=>r.json()))throw Error('lost PUT response');return value;}
  }});
 }
 async fetch(req){
  const path=new URL(req.url).pathname;
  if(path==='/seed'){
   const call=(p,v)=>super.fetch(new Request('https://soridraw.internal/curated-repair-468/'+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(v)})).then(r=>r.json());
   const reservation=await call('reserve',{trackIds:['private-track']});
   const generation=reservation.data?.generation??reservation.generation;
   const confirmation=await call('confirm',{generation});
   if(new URL(req.url).searchParams.has('mixed'))await this.ctx.storage.put('active-scheduled-at-194',12345);
   await this.ctx.storage.setAlarm(Date.now()+3600000);
   return Response.json({reservation,confirmation,generation});
  }
  if(path==='/state')return Response.json(Object.fromEntries(await this.ctx.storage.list()));
  if(path==='/alarm'){await super.alarm();return Response.json(true);}
  return super.fetch(req);
 }
}
export default {fetch(req,env){return env.SCHED.get(env.SCHED.idFromName(new URL(req.url).searchParams.has('mixed')?'mixed':'legacy')).fetch(req);}};
`;
let mf,grant,owner,mixedOwner,receipt,puts=0,releases=0,network=0,allowAck=false;
const firstReceipt=Promise.withResolvers();
const controller=controllerFixture(new Map());
const {attempt,digest:planDigest}=controller;
const fenceId=createHash('sha256').update('durable fence').digest('hex');
const init=async contents=>{
 if(mf)await mf.dispose();
 mf=new Miniflare({name:'fixture',modulesRoot:dir,
  modules:[{type:'ESModule',path:join(dir,'fixture.mjs'),contents:fixture},{type:'ESModule',path:join(dir,'legacy.mjs'),contents}],
  compatibilityDate:runtimeDate,compatibilityFlags:['nodejs_compat'],
  bindings:{SORIDRAW_CURATED_SHARED_V466:'1',SORIDRAW_CURATED_ALL_WRITERS_READY466:'1'},
  durableObjects:{SCHED:{className:'Scheduler',useSQLite:true}},durableObjectsPersist:join(dir,'do'),
  d1Databases:['DB'],d1Persist:join(dir,'db'),r2Buckets:['PROFILE_MEDIA'],r2Persist:join(dir,'r2'),
  outboundService:async()=>{network++;throw Error('outbound');},
  serviceBindings:{AUTH:async req=>{
   const path=new URL(req.url).pathname;
   if(path.startsWith('/grant/')){owner=path.split('/').pop();return Response.json(grant?{...grant,owner}:null);}
   if(path==='/held')return Response.json(JSON.stringify(await req.json())===JSON.stringify({...grant,owner}));
   if(path==='/put')return Response.json(++puts===1);
   assert.equal(path,'/release');const r=await req.json();if(receipt)assert.deepEqual(r,receipt);receipt=r;
   releases++;firstReceipt.resolve();return Response.json(allowAck);
  }}});
 await mf.ready;
};
const run=p=>mf.dispatchFetch('https://fixture.invalid/'+p,{method:'POST'});
const state=async()=> (await run('state')).json();
const waitUntil=when=>new Promise(resolve=>setTimeout(resolve,Math.max(0,when-Date.now()+100)));
try{
 await init(raw);
 const db=await mf.getD1Database('DB');
 const schema=await readFile(new URL('../cloudflare/explore-worker/scripts/fixtures/canonical-schema.sql',import.meta.url),'utf8');
 for(const ddl of schema.match(/^CREATE TABLE .*;$/gm))await db.exec(ddl);
 await db.exec("CREATE TABLE IF NOT EXISTS curated_picks(track_id TEXT,curator_uid TEXT,collection_key TEXT,curator_role TEXT,sort_order INTEGER,starts_at INTEGER,ends_at INTEGER,updated_at INTEGER)");
 await db.prepare("INSERT INTO tracks(id,owner_uid,source_type,source_id,suno_url_primary,is_public,status,published_at,created_at,updated_at) VALUES('private-track','fixture','music_note','fixture','',0,'published',1,1,1)").run();
 await db.prepare("INSERT INTO curated_picks(track_id,curator_uid,collection_key,curator_role,sort_order,updated_at) VALUES('private-track','fixture','soridraw','editor',1,1)").run();
 const mixedSeed=await (await run('seed?mixed')).json();assert.equal(mixedSeed.generation,1);
 const seed=await (await run('seed')).json();
 assert.equal(seed.generation,1,JSON.stringify(seed));
 const ticket='curated-projection-repair-468';
 const initial=(await state())[ticket];assert(initial.tickets[0].confirmedAt>0);
 await init(candidate.candidate);
 assert.equal((await run('alarm')).status,200);
 assert.deepEqual((await state())[ticket],initial);assert.equal(puts,0);
 grant={attempt,planDigest,fenceId,kind:'curated468',generation:1};
 assert.equal((await run('alarm?mixed')).status,200);mixedOwner=owner;
 const mixed=await (await run('state?mixed')).json();
 assert.equal(mixed[ticket].tickets[0].generation,1);assert.equal(mixed['active-scheduled-at-194'],12345);assert.equal(puts,0);assert.equal(releases,0);
 await waitUntil(initial.tickets[0].confirmedAt+5000);
 await run('alarm');
 const afterFirst=await state(),failed=afterFirst[ticket];assert.equal(failed.failures,1);
 assert.equal(puts,1,'exactly one committed R2 write before restart');
 const first=await (await mf.getR2Bucket('PROFILE_MEDIA')).get(target);assert(first);
 const firstVersion=first.version;assert.equal(typeof firstVersion,'string');
 assert.deepEqual(JSON.parse(await first.text()).memberIds,['private-track']);
 await init(candidate.candidate);
 // The real persisted alarm drives the retry. Synchronize on delivery instead
 // of racing a manually invoked alarm against workerd's scheduled event.
 let timeout;
 try{await Promise.race([firstReceipt.promise,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('persisted retry did not deliver')),30000);})]);}
 finally{clearTimeout(timeout);}
 assert(receipt?.done);assert.equal(releases,1);
 await init(candidate.candidate);allowAck=true;assert.equal((await run('alarm')).status,200);
 assert.equal((await run('alarm')).status,200);
 const final=await state();assert.equal(final[ticket],undefined);assert.equal(final['app511-owned-curated-handoff'].released,true);
 assert.equal((await (await mf.getR2Bucket('PROFILE_MEDIA')).head(target)).version,firstVersion);
 assert.equal(puts,1);assert.equal(releases,2);assert.equal(network,0);
 const proof={attempt,planDigest,fenceId,inventoryClosed:true,externalWritersFenced:true,otherWorkSettled:false,
  curatedTickets:[{owner,generation:1}],receipts:[receipt]};
 await controller.start();await controller.until('OFF_READY');await controller.c.openAdmission(attempt);
 controller.ports.readLegacyHandoff=async()=>proof;
 const before=controller.writes.length;await assert.rejects(controller.step,/LEGACY_HANDOFF_INCOMPLETE/);assert.equal(controller.writes.length,before);
 // Even if a global observer reports idle, a known mixed owner with no
 // receipt still blocks the actual controller. The isolated run ends fenced.
 proof.otherWorkSettled=true;proof.curatedTickets.push({owner:mixedOwner,generation:1});
 assert.notEqual(owner,mixedOwner);await assert.rejects(controller.step,/LEGACY_HANDOFF_INCOMPLETE/);
 assert.equal(controller.writes.length,before);
 console.log(JSON.stringify({candidate:candidate.candidateSha,original:candidate.originalSha,runtimeDate,runtimeVersion,puts,releases,network,legacyTicketRecovered:true,mixedWorkHeld:true}));
}finally{if(mf)await mf.dispose();await rm(dir,{recursive:true,force:true});}
