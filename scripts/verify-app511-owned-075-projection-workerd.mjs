import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const raw=await readFile(process.env.APP511_LOCAL_MODULE,'utf8');
assert.equal(createHash('sha256').update(raw).digest('hex'),'897bfd8b7793f34ed74ea16d2249798c6529a48170c4b338f508521f756fd5f3');
const ts=createRequire(process.env.APP511_RUNTIME_TOOLS)('typescript');
const ast=ts.createSourceFile('legacy.mjs',raw,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
assert.equal(ast.parseDiagnostics.length,0);
const names=['patchExploreFeedR2Like044','patchExploreProfileR2Like044','patchSharedFeedLikeCounts065','exploreFeedR2Key','exploreProfileR2Key','exploreSharedFeedR2Key059','exploreSharedTrackCardKey062'];
for(const n of names)assert.match(raw,new RegExp('\\b'+n+'\\b'));
const legacy=raw+'\nexport {'+names.join(',')+'};';
const adapter=await readFile(new URL('./app511-owned-075-projection.mjs',import.meta.url),'utf8');
const {Miniflare}=createRequire(process.env.APP511_RUNTIME_TOOLS)('miniflare');
const runtimeVersion=createRequire(process.env.APP511_RUNTIME_TOOLS)('workerd/package.json').version;
const supported=/^1\.(\d{4})(\d{2})(\d{2})\./.exec(runtimeVersion).slice(1).join('-');
const runtimeDate=supported<'2026-08-28'?supported:'2026-08-28';
const dir=await mkdtemp(join(tmpdir(),'app511-075-projection-'));
const fixture=`
import {DurableObject} from 'cloudflare:workers';
import * as legacy from './legacy.mjs';
import {runOwned075Projection511} from './adapter.mjs';
export class Scheduler extends DurableObject {
 async fetch(req){
  const u=new URL(req.url),storage=this.ctx.storage;
  if(u.pathname==='/keys')return Response.json({local:['latest','popular'].map(legacy.exploreFeedR2Key).concat(legacy.exploreProfileR2Key('owner')),shared:['latest','popular'].map(legacy.exploreSharedFeedR2Key059).concat(legacy.exploreSharedTrackCardKey062('song'))});
  if(u.pathname==='/state')return Response.json(await storage.get('app511-owned-075-projection')??null);
  if(u.pathname==='/writes')return Response.json(await storage.get('fixture-writes')??0);
  const grant={...await req.json(),owner:this.ctx.id.toString()};
  if(u.pathname==='/seed'){
   const value=JSON.stringify([grant.attempt,grant.planDigest,grant.fenceId,grant.owner,grant.cutoff,grant.from,grant.rows]);
   const identity=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),x=>x.toString(16).padStart(2,'0')).join('');
   await storage.put('app511-owned-user-wave075',{identity,phase:'D1_SETTLED_PROJECTION_PENDING',projection:[{trackId:'song',ownerUid:'owner',likeCount:2}]});
   return Response.json(true);
  }
  const wrap=bucket=>({get:k=>bucket.get(k),put:async(...args)=>{
   const response=await bucket.put(...args);
   if(response){const n=(await storage.get('fixture-writes')??0)+1;await storage.put('fixture-writes',n);if(u.searchParams.has('lose')&&n===1)throw Error('lost R2 PUT ACK');}
   return response;
  }});
  return this.ctx.blockConcurrencyWhile(async()=>{
   try{return Response.json(await runOwned075Projection511({db:this.env.DB,storage,owner:grant.owner,grant,authority:{assertHeld:async()=>!u.searchParams.has('deny')},legacy,cache:wrap(this.env.CACHE),shared:wrap(this.env.SHARED)}));}
   catch(e){return Response.json({error:String(e.message)},{status:503});}
  });
 }
}
export default {fetch(req,env){return env.SCHED.get(env.SCHED.idFromName('shared-like-batch')).fetch(req);}};
`;
let mf,network=0;
async function init(){
 if(mf)await mf.dispose();
 mf=new Miniflare({name:'fixture',modulesRoot:dir,modules:[{type:'ESModule',path:join(dir,'fixture.mjs'),contents:fixture},{type:'ESModule',path:join(dir,'legacy.mjs'),contents:legacy},{type:'ESModule',path:join(dir,'adapter.mjs'),contents:adapter}],compatibilityDate:runtimeDate,compatibilityFlags:['nodejs_compat'],durableObjects:{SCHED:{className:'Scheduler',useSQLite:true}},durableObjectsPersist:join(dir,'do'),d1Databases:['DB'],d1Persist:join(dir,'db'),r2Buckets:['CACHE','SHARED'],r2Persist:join(dir,'r2'),outboundService:async()=>{network++;throw Error('network denied');}});
 await mf.ready;
}
const grant={kind:'global-like-user-wave075',attempt:'00000000-0000-4000-8000-000000000511',planDigest:'a'.repeat(64),fenceId:'b'.repeat(64),cutoff:1000,from:[0,''],rows:[[101,'C']]};
const run=(path='run',g=grant)=>mf.dispatchFetch('https://fixture.invalid/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(g)});
const read=async p=> (await mf.dispatchFetch('https://fixture.invalid/'+p)).json();
const song={id:'song',trackId:'song',ownerUid:'owner',likeCount:1,stats:{likeCount:1},publishedAt:1};
const other={id:'other',trackId:'other',ownerUid:'owner',likeCount:9,stats:{likeCount:9},publishedAt:2};
const correct={...song,likeCount:2,stats:{likeCount:2}};
const feed=items=>({schemaVersion:1,updatedAt:1,payload:{data:{items}}});
try{
 await init();
 const db=await mf.getD1Database('DB');
 await db.exec('CREATE TABLE tracks(id TEXT PRIMARY KEY,owner_uid TEXT,is_public INTEGER,status TEXT)');
 await db.exec('CREATE TABLE public_profiles(uid TEXT PRIMARY KEY,is_public INTEGER)');
 await db.exec('CREATE TABLE track_stats(track_id TEXT PRIMARY KEY,like_count INTEGER)');
 await db.prepare("INSERT INTO tracks VALUES('song','owner',1,'published')").run();
 await db.prepare("INSERT INTO public_profiles VALUES('owner',1)").run();
 await db.prepare("INSERT INTO track_stats VALUES('song',2)").run();
 const keys=await read('keys');
 let local=await mf.getR2Bucket('CACHE'),shared=await mf.getR2Bucket('SHARED');
 for(const key of keys.local.slice(0,2))await local.put(key,JSON.stringify(feed([song,other])));
 await local.put(keys.local[2],JSON.stringify({schemaVersion:1,revision:1,body:{data:{profile:{uid:'owner'},items:[song,other],revision:1}},updatedAt:1}));
 await shared.put(keys.shared[0],JSON.stringify(feed([song,other])));
 await shared.put(keys.shared[1],JSON.stringify(feed([correct,other])));
 await shared.put(keys.shared[2],JSON.stringify({schemaVersion:1,trackId:'song',updatedAt:1,card:song}));
 const unchanged=(await shared.head(keys.shared[1])).version;
 assert.equal((await run('seed')).status,200);
 let response=await run('run?deny');assert.equal(response.status,503);assert.equal(await read('state'),null);
 response=await run('run?lose');assert.equal(response.status,503,await response.clone().text());assert.match((await response.json()).error,/lost R2 PUT ACK/);
 const intent=await read('state');assert.equal(intent.phase,'R2_INTENT');assert.equal(await read('writes'),1);
 const first=intent.effects.find(e=>e.raw!==null);
 const firstVersion=(await (first.bucket==='cache'?local:shared).head(first.key)).version;
 await init();local=await mf.getR2Bucket('CACHE');shared=await mf.getR2Bucket('SHARED');
 response=await run('run',{...grant,fenceId:'c'.repeat(64)});assert.equal(response.status,503);
 response=await run();assert.equal(response.status,200,await response.clone().text());assert.deepEqual(await response.json(),{phase:'R2_VERIFIED_SIGNAL_PENDING',fullHandoff:false});
 assert.equal(await read('writes'),5);
 assert.equal((await (first.bucket==='cache'?local:shared).head(first.key)).version,firstVersion);
 assert.equal((await shared.head(keys.shared[1])).version,unchanged);
 const versions=await Promise.all(intent.effects.map(async e=>(await (e.bucket==='cache'?local:shared).head(e.key)).version));
 for(const e of intent.effects){
  const value=await (await (e.bucket==='cache'?local:shared).get(e.key)).text();
  assert.equal(createHash('sha256').update(value).digest('hex'),e.digest);
 }
 await init();local=await mf.getR2Bucket('CACHE');shared=await mf.getR2Bucket('SHARED');
 response=await run();assert.equal(response.status,200,await response.clone().text());assert.equal(await read('writes'),5);
 assert.deepEqual(await Promise.all(intent.effects.map(async e=>(await (e.bucket==='cache'?local:shared).head(e.key)).version)),versions);
 assert.equal(network,0);
 console.log(JSON.stringify({status:'APP511_075_LEGACY_R2_PROJECTION_ACK_RECOVERY_PASS',runtimeDate,runtimeVersion,objects:6,changedWrites:5,noOpWrites:0,retryWrites:0,network,signalPending:true,fullHandoff:false}));
}finally{if(mf)await mf.dispose();await rm(dir,{recursive:true,force:true});}
