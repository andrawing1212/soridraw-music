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
const names=['selectExploreLikeAggregateBoundary039','exploreLikeAggregateSnapshotCte039','processExploreLikeAggregateWave035'];
for(const n of names)assert.equal(ast.statements.filter(s=>ts.isFunctionDeclaration(s)&&s.name?.text===n).length,1,'missing exact '+n);
const wave=ast.statements.find(s=>ts.isFunctionDeclaration(s)&&s.name?.text===names[2]).getText(ast);
assert.doesNotMatch(wave,/__SORIDRAW_COMMON_PUBLIC_LIKE_WINDOW_ACTIVE/);
assert.match(wave,/INSERT INTO track_stats/);
assert.match(wave,/UPDATE track_stats/);
assert.match(wave,/env\.DB\.batch\(statements\)/);
assert.match(raw,/EXPLORE_LIKE_AGGREGATE_MAX_MUTATIONS_035/);
const legacy=raw+'\nexport {'+names.join(',')+',EXPLORE_LIKE_AGGREGATE_MAX_MUTATIONS_035 as max};';
const adapter=await readFile(new URL('./app511-owned-like-wave.mjs',import.meta.url),'utf8');
const {Miniflare}=createRequire(process.env.APP511_RUNTIME_TOOLS)('miniflare');
const runtimeVersion=createRequire(process.env.APP511_RUNTIME_TOOLS)('workerd/package.json').version;
const supported=/^1\.(\d{4})(\d{2})(\d{2})\./.exec(runtimeVersion).slice(1).join('-');
const runtimeDate=supported<'2026-08-28'?supported:'2026-08-28';
const dir=await mkdtemp(join(tmpdir(),'app511-like-wave-'));
const fixture=`
import {DurableObject} from 'cloudflare:workers';
import * as legacy from './legacy.mjs';
import {runOwnedLikeWave511} from './adapter.mjs';
export class Scheduler extends DurableObject {
 async fetch(req){
  const u=new URL(req.url);
  if(u.pathname==='/state')return Response.json(await this.ctx.storage.get('app511-owned-like-wave')??null);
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
   try{return Response.json(await runOwnedLikeWave511({db,storage:this.ctx.storage,owner:grant.owner,grant,authority:{assertHeld:async()=>!u.searchParams.has('deny')},legacy}));}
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
const ids=[{kind:'035',id:'old-a'},{kind:'066',id:'old-b'},{kind:'069',id:'l069_0000000000102_a'}];
const grant={kind:'global-like-wave-035-066-069',attempt:'00000000-0000-4000-8000-000000000511',planDigest:'a'.repeat(64),fenceId:'b'.repeat(64),cutoff:1000,batches:ids};
const run=(query='',g=grant)=>mf.dispatchFetch('https://fixture.invalid/wave'+query,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(g)});
const state=async()=> (await mf.dispatchFetch('https://fixture.invalid/state')).json();
const checkMembership=async()=>{const db=await mf.getD1Database('DB');return (await db.prepare('SELECT track_id,user_uid FROM likes ORDER BY track_id,user_uid').all()).results;};
try{
 await init();
 const db=await mf.getD1Database('DB');
 await db.exec('CREATE TABLE likes(track_id TEXT,user_uid TEXT,created_at INTEGER,PRIMARY KEY(track_id,user_uid))');
 await db.exec('CREATE TABLE track_stats(track_id TEXT PRIMARY KEY,like_count INTEGER,comment_count INTEGER,play_count INTEGER,updated_at INTEGER)');
 await db.prepare("INSERT INTO track_stats VALUES('song',7,0,0,1)").run();
 await db.prepare("INSERT INTO likes VALUES('song','remove-me',1)").run();
 for(const [i,x] of ids.entries()){
  await db.exec('CREATE TABLE explore_like_batches_'+x.kind+'(batch_id TEXT PRIMARY KEY,user_uid TEXT,created_at INTEGER,mutation_count INTEGER,mutations_json TEXT)');
  await db.prepare('INSERT INTO explore_like_batches_'+x.kind+' VALUES(?,?,?,?,?)').bind(x.id,i===1?'remove-me':'user-'+i,100+i,1,JSON.stringify([{trackId:'song',liked:i!==1}])).run();
 }
 const baseline=await checkMembership();
 let response=await run('?deny');assert.equal(response.status,503,await response.clone().text());assert.equal(await state(),null);assert.deepEqual(await checkMembership(),baseline);
 response=await run('',{...grant,batches:ids.slice(1)});assert.equal(response.status,503);assert.equal(await state(),null);assert.deepEqual(await checkMembership(),baseline);
 response=await run('?lose');assert.equal(response.status,503);assert.match((await response.json()).error,/lost committed D1 ACK/);
 const intent=await state();assert.equal(intent.phase,'INTENT');assert.deepEqual(intent.projectionTracks,['song']);
 for(const x of ids)assert.equal((await db.prepare('SELECT COUNT(*) n FROM explore_like_batches_'+x.kind).first()).n,0);
 const members=[{track_id:'song',user_uid:'user-0'},{track_id:'song',user_uid:'user-2'}];
 assert.deepEqual(await checkMembership(),members);
 assert.equal((await db.prepare("SELECT like_count FROM track_stats WHERE track_id='song'").first()).like_count,8);
 await init();
 response=await run('',{...grant,fenceId:'c'.repeat(64)});assert.equal(response.status,503);assert.equal((await state()).phase,'INTENT');
 response=await run();assert.equal(response.status,200);assert.deepEqual(await response.json(),{phase:'D1_SETTLED_PROJECTION_PENDING',projectionTracks:['song'],fullHandoff:false});
 await init();response=await run();assert.equal(response.status,200);assert.equal((await state()).phase,'D1_SETTLED_PROJECTION_PENDING');assert.deepEqual(await checkMembership(),members);
 // Verify one batch invocation survived across restarts, without using
 // an exposed completion route or counting an absent row as a public ACK.
 assert.equal(await (await mf.dispatchFetch('https://fixture.invalid/batch-count')).json(),1);
 // An intent with surviving work is not automatically replayed. This is
 // a separate synthetic owner, with no concurrent operation in the fixture.
 const db2=await mf.getD1Database('DB');
 const unknownGrant={...grant,batches:[{kind:'069',id:'l069_0000000000200_b'}]};
 await db2.prepare('INSERT INTO explore_like_batches_069 VALUES(?,?,?,?,?)').bind(unknownGrant.batches[0].id,'unknown-user',200,1,JSON.stringify([{trackId:'song',liked:true}])).run();
 response=await run('?unknown&before',unknownGrant);assert.equal(response.status,503);assert.match((await response.json()).error,/fixture precommit response unknown/);
 await init();response=await run('?unknown',unknownGrant);assert.equal(response.status,503);assert.match((await response.json()).error,/UNRESOLVED_INTENT/);
 const db3=await mf.getD1Database('DB');assert.equal((await db3.prepare('SELECT COUNT(*) n FROM explore_like_batches_069 WHERE batch_id=?').bind(unknownGrant.batches[0].id).first()).n,1);
 assert.deepEqual(await checkMembership(),members);
 assert.equal(network,0);
 console.log(JSON.stringify({status:'APP511_LEGACY_LIKE_WAVE_ACK_LOSS_RECOVERY_PASS',runtimeDate,runtimeVersion,threeQueueKinds:true,membershipVerified:true,canonicalCountVerified:true,unknownIntentHeld:true,publicProjectionPending:true,network,releaseAllowed:false}));
}finally{if(mf)await mf.dispose();await rm(dir,{recursive:true,force:true});}
