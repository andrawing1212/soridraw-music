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
const names=['exploreLikeUserAggregateCte075','processExploreLikeUserQueueWave075'];
for(const n of names)assert.equal(ast.statements.filter(s=>ts.isFunctionDeclaration(s)&&s.name?.text===n).length,1,'missing '+n);
const wave=ast.statements.find(s=>ts.isFunctionDeclaration(s)&&s.name?.text===names[1]).getText(ast);
assert.doesNotMatch(wave,/__SORIDRAW_COMMON_PUBLIC_LIKE_WINDOW_ACTIVE/);
assert.match(wave,/env\.DB\.batch/);assert.match(wave,/explore_like_user_queue_state_075/);
assert.match(raw,/EXPLORE_LIKE_USER_QUEUE_MAX_MUTATIONS_075/);
const legacy=raw+'\nexport {'+names.join(',')+',EXPLORE_LIKE_USER_QUEUE_MAX_MUTATIONS_075 as max075};';
// Record only known function presence, never dump immutable source or values.
console.log(JSON.stringify({legacyProjectionFunctions:['patchExploreFeedR2Like044','patchExploreProfileR2Like044','patchSharedFeedLikeCounts065'].map(n=>({name:n,present:ast.statements.some(s=>ts.isFunctionDeclaration(s)&&s.name?.text===n),calledBy075:wave.includes(n+'(')}))}));
const adapter=await readFile(new URL('./app511-owned-user-wave075.mjs',import.meta.url),'utf8');
const {Miniflare}=createRequire(process.env.APP511_RUNTIME_TOOLS)('miniflare');
const runtimeVersion=createRequire(process.env.APP511_RUNTIME_TOOLS)('workerd/package.json').version;
const supported=/^1\.(\d{4})(\d{2})(\d{2})\./.exec(runtimeVersion).slice(1).join('-');
const runtimeDate=supported<'2026-08-28'?supported:'2026-08-28';
const dir=await mkdtemp(join(tmpdir(),'app511-user-wave075-'));
const fixture=`
import {DurableObject} from 'cloudflare:workers';
import * as legacy from './legacy.mjs';
import {runOwnedUserWave075} from './adapter.mjs';
export class Scheduler extends DurableObject {
 async fetch(req){
  const u=new URL(req.url);
  if(u.pathname==='/state')return Response.json(await this.ctx.storage.get('app511-owned-user-wave075')??null);
  if(u.pathname==='/batch-count')return Response.json(await this.ctx.storage.get('fixture-batch-count')??0);
  const grant={...await req.json(),owner:this.ctx.id.toString()};
  const db={prepare:(...a)=>this.env.DB.prepare(...a),batch:async stmts=>{
    if(u.searchParams.has('before'))throw Error('fixture precommit response unknown');
    const response=await this.env.DB.batch(stmts);
    await this.ctx.storage.put('fixture-batch-count',1+(await this.ctx.storage.get('fixture-batch-count')??0));
    if(u.searchParams.has('lose'))throw Error('lost committed D1 ACK');
    return response;
  }};
  return this.ctx.blockConcurrencyWhile(async()=>{
   try{return Response.json(await runOwnedUserWave075({db,storage:this.ctx.storage,owner:grant.owner,grant,authority:{assertHeld:async()=>!u.searchParams.has('deny')},legacy}));}
   catch(e){return Response.json({error:String(e.message)},{status:503});}
  });
 }
}
export default {fetch(req,env){const owner=new URL(req.url).searchParams.has('unknown')?'unknown-fixture':'shared-like-batch';return env.SCHED.get(env.SCHED.idFromName(owner)).fetch(req);}};
`;
let mf,network=0;
async function init(){
 if(mf)await mf.dispose();
 mf=new Miniflare({name:'fixture',modulesRoot:dir,modules:[{type:'ESModule',path:join(dir,'fixture.mjs'),contents:fixture},{type:'ESModule',path:join(dir,'legacy.mjs'),contents:legacy},{type:'ESModule',path:join(dir,'adapter.mjs'),contents:adapter}],compatibilityDate:runtimeDate,compatibilityFlags:['nodejs_compat'],durableObjects:{SCHED:{className:'Scheduler',useSQLite:true}},durableObjectsPersist:join(dir,'do'),d1Databases:['DB'],d1Persist:join(dir,'db'),outboundService:async()=>{network++;throw Error('network denied');}});
 await mf.ready;
}
const grant={kind:'global-like-user-wave075',attempt:'00000000-0000-4000-8000-000000000511',planDigest:'a'.repeat(64),fenceId:'b'.repeat(64),cutoff:1000,from:[0,''],rows:[[100,'A'],[100,'B'],[101,'C']]};
const run=(query='',g=grant)=>mf.dispatchFetch('https://fixture.invalid/wave'+query,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(g)});
const state=async()=> (await mf.dispatchFetch('https://fixture.invalid/state')).json();
const membership=async()=> (await (await mf.getD1Database('DB')).prepare('SELECT track_id,user_uid FROM likes ORDER BY track_id,user_uid').all()).results;
const cursor=async()=> (await mf.getD1Database('DB')).prepare('SELECT processed_at,processed_uid FROM explore_like_user_queue_state_075 WHERE id=1').first();
try{
 await init();
 const db=await mf.getD1Database('DB');
 for(const ddl of [
 'CREATE TABLE tracks(id TEXT PRIMARY KEY,owner_uid TEXT,is_public INTEGER,status TEXT)',
 'CREATE TABLE public_profiles(uid TEXT PRIMARY KEY,is_public INTEGER)',
 'CREATE TABLE likes(track_id TEXT,user_uid TEXT,created_at INTEGER,PRIMARY KEY(track_id,user_uid))',
 'CREATE TABLE track_stats(track_id TEXT PRIMARY KEY,like_count INTEGER,comment_count INTEGER,play_count INTEGER,updated_at INTEGER)',
 'CREATE TABLE explore_like_user_queue_075(user_uid TEXT PRIMARY KEY,updated_at INTEGER,pending_count INTEGER,mutations_json TEXT)',
 'CREATE TABLE explore_like_user_queue_state_075(id INTEGER PRIMARY KEY,processed_at INTEGER,processed_uid TEXT)'])await db.exec(ddl);
 await db.prepare("INSERT INTO tracks VALUES('song','owner',1,'published'),('private','owner',0,'published')").run();
 await db.prepare("INSERT INTO public_profiles VALUES('owner',1)").run();
 await db.prepare("INSERT INTO track_stats VALUES('song',1,0,0,1)").run();
 await db.prepare("INSERT INTO likes VALUES('song','B',1)").run();
 await db.prepare("INSERT INTO explore_like_user_queue_state_075 VALUES(1,0,'')").run();
 for(const [uid,time,data] of [['A',100,{song:{liked:1,mutationAt:90}}],['B',100,{song:{liked:0,mutationAt:91}}],['C',101,{song:{liked:1,mutationAt:92},private:{liked:1,mutationAt:93}}]])await db.prepare('INSERT INTO explore_like_user_queue_075 VALUES(?,?,?,?)').bind(uid,time,Object.keys(data).length,JSON.stringify(data)).run();
 let response=await run('?deny');assert.equal(response.status,503,await response.clone().text());assert.equal(await state(),null);
 response=await run('',{...grant,rows:grant.rows.slice(1)});assert.equal(response.status,503,await response.clone().text());assert.equal(await state(),null);
 response=await run('?lose');assert.equal(response.status,503,await response.clone().text());assert.match((await response.json()).error,/lost committed D1 ACK/);
 const journal=await state();assert.equal(journal.phase,'INTENT');assert.deepEqual(journal.projection,[{trackId:'song',ownerUid:'owner',likeCount:2}]);
 const expected=[{track_id:'song',user_uid:'A'},{track_id:'song',user_uid:'C'}];
 assert.deepEqual(await membership(),expected);assert.deepEqual(await cursor(),{processed_at:101,processed_uid:'C'});
 assert.equal((await db.prepare("SELECT like_count FROM track_stats WHERE track_id='song'").first()).like_count,2);
 assert.equal((await db.prepare('SELECT COUNT(*) n FROM explore_like_user_queue_075').first()).n,3);
 await init();
 response=await run('',{...grant,fenceId:'c'.repeat(64)});assert.equal(response.status,503);
 response=await run();assert.equal(response.status,200,await response.clone().text());assert.deepEqual(await response.json(),{phase:'D1_SETTLED_PROJECTION_PENDING',projection:journal.projection,fullHandoff:false});
 await init();response=await run();assert.equal(response.status,200);assert.equal(await (await mf.dispatchFetch('https://fixture.invalid/batch-count')).json(),1);assert.deepEqual(await membership(),expected);
 // Separate owner with unresolved precommit intent. Never replay blindly.
 const db2=await mf.getD1Database('DB');await db2.prepare('INSERT INTO explore_like_user_queue_075 VALUES(?,?,?,?)').bind('D',200,1,JSON.stringify({song:{liked:1,mutationAt:199}})).run();
 const next={...grant,from:[101,'C'],rows:[[200,'D']]};
 response=await run('?unknown&before',next);assert.equal(response.status,503,await response.clone().text());assert.match((await response.json()).error,/fixture precommit response unknown/);
 await init();response=await run('?unknown',next);assert.equal(response.status,503);assert.match((await response.json()).error,/UNRESOLVED_CURSOR/);
 assert.deepEqual(await membership(),expected);assert.deepEqual(await cursor(),{processed_at:101,processed_uid:'C'});
 assert.equal(network,0);
 console.log(JSON.stringify({status:'APP511_075_EXACT_CURSOR_D1_ACK_RECOVERY_PASS',runtimeDate,runtimeVersion,atomicBatchInvocations:1,projectionPreserved:true,privateExcluded:true,unknownIntentHeld:true,network,fullHandoff:false}));
}finally{if(mf)await mf.dispose();await rm(dir,{recursive:true,force:true});}
