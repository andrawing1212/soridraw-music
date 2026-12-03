import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';

// Test-only dependencies can live outside the project. All bindings point to
// temporary local storage. Every outbound Worker fetch is intercepted.
const requireTool = createRequire(process.env.PUBLICATION_TEST_TOOLS || import.meta.url);
const {Miniflare} = requireTool('miniflare');
const {build} = requireTool('esbuild');
const directory = await mkdtemp(join(tmpdir(),'publication-103-'));
const id = 'music_note_owner_a';
const secret = 'synthetic-publication-test-secret-103';
const endpoint = 'https://fixture.run.app/publication';
const sharedProfile = 'internal/explore/shared-profile-v113/owner.json';
const localProfile = 'internal/explore/profile-first-view-v1/owner.json';
const ownerKey = 'derived/music-note-publications/v1/owner.json';
const stateKey = 'internal/explore/publication-state-v429/'+id+'.json';
const cardKey = 'internal/explore/shared-track-card-v115/'+id+'.json';
const metaKey = 'internal/explore/catalog-v1/meta/'+id+'.json';
const profile = {schemaVersion:1,revision:1,body:{data:{
  profile:{uid:'owner',trackCount:1},items:[{id,ownerUid:'owner',title:'A'}],
}}};
const code = `
import {ExploreLikeBatchScheduler103 as Scheduler} from './cloudflare/explore-worker/canonical/preview-entry.js';
import {publicationRecoveryEnv103,publicationRecoveryName103} from './cloudflare/explore-worker/runtime/publication-recovery-client-103.mjs';
import {readPublicationRecovery103} from './cloudflare/explore-worker/runtime/publication-projection-recovery-103.mjs';
import {releaseDueCommonPublicLikeWindow448} from './cloudflare/explore-worker/runtime/common-public-like-release-448.mjs';
import {joinPublicLikeChangedTracks416} from './cloudflare/explore-worker/runtime/public-like-window-416.mjs';
export class FixtureScheduler extends Scheduler {
  constructor(ctx,env) {
    const bucket=env.PROFILE_MEDIA;
    let armed=env.QA_LOSE_PROFILE_ACK==='1';
    const proxy=new Proxy(bucket,{get(target,key) {
      if(key==='put') return async (path,...args)=>{
        const object=await target.put(path,...args);
        if(object && armed && path==='internal/explore/shared-profile-v113/owner.json'){
          armed=false;
          throw Error('test lost acknowledgment after R2 commit');
        }
        return object;
      };
      const value=target[key];
      return typeof value==='function'?value.bind(target):value;
    }});
    super(ctx,{...env,PROFILE_MEDIA:proxy});
  }
  async fetch(req) {
    const path = new URL(req.url).pathname;
    if(path==='/like-window'){
      const {trackId,join,fail}=await req.json();
      if(join) await joinPublicLikeChangedTracks416(this.ctx.storage,[trackId],Date.now()-21*60000,20);
      const ns=this.env.EXPLORE_CATALOG_WRITER_103;
      const syncCatalog=this.env.SORIDRAW_CATALOG_ALL_WRITERS_READY_103==='1'?async (id,likeChange)=>{
        if(fail) throw Error('fixture catalog handoff interrupted');
        const result=await ns.get(ns.idFromName('track-catalog-103:'+id)).fetch('https://fixture.test/track-catalog-103',{
          method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({trackId:id,likeChange})});
        if(result.status!==204) throw Error('catalog pending');
      }:undefined;
      const result=await releaseDueCommonPublicLikeWindow448({db:this.env.DB,r2:this.env.PROFILE_MEDIA,
        storage:this.ctx.storage,nowMs:Date.now(),syncCatalog,releaseEndpoint:'https://fixture.run.app/likes',
        releaseSecret:this.env.SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET,
        http:async()=>Response.json({ok:true,data:{status:'PUBLISHED'}})});
      return Response.json(result);
    }
    if (path === '/test-alarm') { await super.alarm(); return Response.json(true); }
    if (path === '/test-inspect') return Response.json({
      journal:await readPublicationRecovery103(this.ctx.storage) || null,
      alarm:await this.ctx.storage.getAlarm(),
    });
    return super.fetch(req);
  }
}
export default {async fetch(req,env) {
  try {
    const input=await req.json();
    const {action,claim,scope,trackId,rollback,isPublic=0} = input;
    if(action==='likes'){
      const ns=env.EXPLORE_LIKE_BATCH_SCHEDULER;
      return await ns.get(ns.idFromName('fixture-like-window')).fetch('https://fixture.test/like-window',{
        method:'POST',body:JSON.stringify(input)});
    }
    if (action === 'alarm' || action === 'inspect') {
      const ns = scope==='shared'?env.EXPLORE_CATALOG_WRITER_103:env.EXPLORE_LIKE_BATCH_SCHEDULER;
      return ns.get(ns.idFromName(publicationRecoveryName103(scope,trackId))).fetch('https://fixture.test/test-'+action);
    }
    const service = publicationRecoveryEnv103(env).__SORIDRAW_PUBLICATION_RECOVERY_103;
    if (action === 'reserve') return Response.json((await service.reserve([claim]))[0]);
    if (action === 'execute') {
      const statements = [env.DB.prepare('UPDATE tracks SET is_public=?,updated_at=? WHERE id=?').bind(isPublic,claim.version,claim.trackId)];
      if (rollback) statements.push(env.DB.prepare('INSERT INTO integrity_guard VALUES (1)'));
      const [result] = await service.execute(env.DB,[claim],statements);
      return Response.json(result.meta);
    }
    if (action === 'settle') {await service.settle([claim]);return Response.json(true);}
    return new Response(null,{status:404});
  } catch(error) {return new Response(String(error),{status:409});}
}};
`;
const bundle = await build({stdin:{contents:code,resolveDir:process.cwd()},bundle:true,format:'esm',
  platform:'browser',target:'es2022',external:['cloudflare:*','node:*'],write:false,logLevel:'silent'});
const signed = [];
let loseReceipt = true;
let mf;
const workerOptions = (name,enabled,loseProfileAck) => ({
  name,
  compatibilityDate:'2025-06-01',modules:true,script:bundle.outputFiles[0].text,
  bindings:{SORIDRAW_R2_CATALOG_V1:'1',SORIDRAW_CATALOG_ALL_WRITERS_READY_103:enabled?'1':'0',
    SORIDRAW_PUBLICATION_RELEASE431_ENDPOINT:endpoint,SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET:secret,
    QA_LOSE_PROFILE_ACK:loseProfileAck?'1':'0'},
  durableObjects:{EXPLORE_LIKE_BATCH_SCHEDULER:{className:'FixtureScheduler',useSQLite:true},
    EXPLORE_CATALOG_WRITER_103:{className:'FixtureScheduler',scriptName:'authority',useSQLite:true}},
  d1Databases:{DB:'qa-db'},r2Buckets:{PROFILE_MEDIA:'qa-shared',EXPLORE_CACHE:'cache-'+name},
  outboundService:async request=>{
    assert.equal(request.url,endpoint);
    const raw=await request.text();
    assert.equal(request.headers.get('X-Soridraw-431-Publication-Signature'),
      createHmac('sha256',secret).update(raw).digest('hex'));
    const data=JSON.parse(raw);
    signed.push([data.trackId,data.status,data.stateUpdatedAt]);
    if(loseReceipt){loseReceipt=false;return new Response(null,{status:503});}
    return Response.json({ok:true,data:{status:'DUPLICATE'}});
  },
});
const start=async (enabled,loseProfileAck=false)=>{
  if(mf) await mf.dispose();
  mf=new Miniflare({workers:['origin','authority'].map(name=>workerOptions(name,enabled,loseProfileAck)),
    durableObjectsPersist:join(directory,'do'),d1Persist:join(directory,'d1'),r2Persist:join(directory,'r2')});
  await mf.ready;
};
const call=async (action,parameters={},success=true)=>{
  const response=await mf.dispatchFetch('https://fixture.test/',{method:'POST',body:JSON.stringify({action,trackId:id,...parameters})});
  const body=await response.text();
  assert.equal(response.ok,success,action+' '+response.status+' '+body);
  return success?JSON.parse(body):body;
};
const read=async (bucket,key)=>(await bucket.get(key))?.json();
const store=(bucket,key,value)=>bucket.put(key,JSON.stringify(value));
const target={trackId:id,ownerUid:'owner',sourceId:'a',beforePublic:1,previousVersion:1,operation:'private'};
try {
  await start(true);
  let db=await mf.getD1Database('DB','origin');
  for(const sql of [
    'CREATE TABLE tracks(id TEXT PRIMARY KEY,owner_uid TEXT,source_type TEXT,source_id TEXT,is_public INTEGER,status TEXT,updated_at INTEGER,title TEXT,primary_genre TEXT,published_at INTEGER,share_schema_version INTEGER,share_payload_json TEXT,allow_next_song_apply INTEGER,allow_follower_save INTEGER,profile_pinned INTEGER)',
    'CREATE TABLE track_stats(track_id TEXT PRIMARY KEY,like_count INTEGER,comment_count INTEGER,play_count INTEGER,updated_at INTEGER)',
    'CREATE TABLE likes(track_id TEXT,user_uid TEXT,PRIMARY KEY(track_id,user_uid))',
    'CREATE TABLE explore_derived_tracks(id TEXT PRIMARY KEY,likes INTEGER,published_at INTEGER)',
    'CREATE INDEX idx_explore_rank_popular ON explore_derived_tracks(likes DESC,published_at DESC,id DESC)',
    'CREATE TABLE integrity_guard(id INTEGER PRIMARY KEY)','INSERT INTO integrity_guard VALUES (1)',
  ]) await db.prepare(sql).run();
  await db.prepare("INSERT INTO tracks VALUES(?,'owner','music_note','a',1,'published',1,'A','rock',1,0,NULL,0,0,0)").bind(id).run();
  let shared=await mf.getR2Bucket('PROFILE_MEDIA','origin'),local=await mf.getR2Bucket('EXPLORE_CACHE','origin');
  await store(shared,sharedProfile,profile);
  await store(local,localProfile,profile);
  await store(shared,ownerKey,{schemaVersion:1,itemCount:1,states:{a:{status:'public',trackId:id}}});
  await store(shared,cardKey,{trackId:id,card:profile.body.data.items[0]});
  const feed=(scope,sort)=>'internal/explore/'+scope+'/'+sort+'-40.json';
  const feedBody={payload:{data:{items:profile.body.data.items}}};
  for(const sort of ['latest','popular']){
    await store(shared,feed('shared-feed-v112',sort),feedBody);
    await store(local,feed('feed-v1',sort),feedBody);
  }
  const expired=await call('reserve',{claim:target});
  await call('reserve',{claim:target},false);
  await call('execute',{claim:expired,rollback:true},false);
  assert.equal((await db.prepare('SELECT is_public FROM tracks').first()).is_public,1);
  await new Promise(resolve=>setTimeout(resolve,Math.max(0,expired.deadline-Date.now()+200)));
  await call('execute',{claim:expired},false);
  for(const scope of ['shared','local']){
    if((await call('inspect',{scope})).journal) await call('alarm',{scope});
  }
  assert.equal((await db.prepare('SELECT updated_at FROM tracks').first()).updated_at,1);
  const claim=await call('reserve',{claim:target});
  assert.equal((await call('execute',{claim})).changes,1);

  // A missing shared feed interrupts projection after the owner bundle PUT.
  await shared.delete(feed('shared-feed-v112','popular'));
  await call('settle',{claim},false);
  assert.equal((await read(shared,ownerKey)).publicationProjection103.publicNotes,0);
  assert.equal((await read(local,localProfile)).body.data.profile.trackCount,1);
  await start(false);
  for(const scope of ['shared','local']){
    await call('alarm',{scope});
    const state=await call('inspect',{scope});
    assert.equal(state.journal.claim.attemptId,claim.attemptId);
    assert.ok(state.alarm>Date.now());
  }
  await start(true,true);
  shared=await mf.getR2Bucket('PROFILE_MEDIA','origin');local=await mf.getR2Bucket('EXPLORE_CACHE','origin');
  await store(shared,feed('shared-feed-v112','popular'),feedBody);
  await call('alarm',{scope:'shared'},false);
  assert.equal((await read(shared,sharedProfile)).body.data.profile.trackCount,0);
  assert.equal((await read(local,localProfile)).body.data.profile.trackCount,1);
  await start(true);
  shared=await mf.getR2Bucket('PROFILE_MEDIA','origin');local=await mf.getR2Bucket('EXPLORE_CACHE','origin');
  await call('alarm',{scope:'shared'});
  assert.equal((await read(shared,sharedProfile)).body.data.profile.trackCount,0);
  await call('alarm',{scope:'local'},false);
  assert.equal(signed.length,1);
  assert.equal((await read(local,localProfile)).body.data.profile.trackCount,0);
  await start(true);
  await call('alarm',{scope:'local'});
  assert.deepEqual(signed,[signed[0],signed[0]]);
  assert.equal(signed[0][0],id);
  assert.equal(signed[0][1],'private');
  shared=await mf.getR2Bucket('PROFILE_MEDIA','origin');local=await mf.getR2Bucket('EXPLORE_CACHE','origin');
  for(const [bucket,kind,profileKey] of [[shared,'shared-feed-v112',sharedProfile],[local,'feed-v1',localProfile]]){
    for(const sort of ['latest','popular']) assert.deepEqual((await read(bucket,feed(kind,sort))).payload.data.items,[]);
    const result=await read(bucket,profileKey);
    assert.deepEqual(result.body.data.items,[]);
    assert.equal(result.body.data.profile.trackCount,0);
  }
  assert.equal((await read(shared,metaKey)).public,false);
  assert.equal(await shared.get(cardKey),null);
  assert.equal((await read(shared,stateKey)).updatedAt,signed[0][2]);
  const otherCache=await mf.getR2Bucket('EXPLORE_CACHE','authority');
  assert.equal(await otherCache.get(localProfile),null);
  for(const scope of ['shared','local']) assert.equal((await call('inspect',{scope})).journal,null);
  // A rollback writer can move the canonical version after shared projection
  // and before the origin cache acknowledges. Wake the origin first.
  const publish=await call('reserve',{claim:{...target,beforePublic:0,previousVersion:claim.version,operation:'publish'}});
  await call('execute',{claim:publish,isPublic:1});
  await call('alarm',{scope:'shared'});
  assert.equal((await read(shared,stateKey)).status,'public');
  db=await mf.getD1Database('DB','origin');
  await db.prepare('INSERT INTO explore_derived_tracks VALUES(?,0,1)').bind(id).run();
  assert.equal((await db.prepare('INSERT INTO likes VALUES(?,?)').bind(id,'fixture-listener').run()).meta.changes,1);
  await call('likes',{join:true,fail:true},false);
  const stats=await db.prepare('SELECT like_count,updated_at FROM track_stats WHERE track_id=?').bind(id).first();
  assert.equal(stats.like_count,1);
  await start(false);
  assert.match(await call('likes',{},false),/448_CATALOG_RECOVERY_PAUSED/);
  await start(true);
  const resumed=await call('likes');
  assert.equal(resumed.status,'RELEASED');
  assert.equal(resumed.d1Writes,0);
  shared=await mf.getR2Bucket('PROFILE_MEDIA','origin');
  assert.equal((await read(shared,metaKey)).track.likeCount,1);
  await start(false);
  db=await mf.getD1Database('DB','origin');
  await db.prepare('UPDATE tracks SET is_public=0,updated_at=? WHERE id=?').bind(publish.version+1,id).run();
  await call('alarm',{scope:'local'});
  await start(true);
  await call('alarm',{scope:'local'});
  for(const scope of ['shared','local']) assert.equal((await call('inspect',{scope})).journal,null);
  shared=await mf.getR2Bucket('PROFILE_MEDIA','origin');local=await mf.getR2Bucket('EXPLORE_CACHE','origin');
  assert.equal((await read(shared,stateKey)).publicationVersion103,publish.version+1);
  assert.equal((await read(shared,stateKey)).status,'private');
  assert.equal((await read(shared,sharedProfile)).body.data.profile.trackCount,0);
  assert.equal((await read(local,localProfile)).body.data.profile.trackCount,0);
  assert.equal(signed.at(-1)[1],'private');
  db=await mf.getD1Database('DB','origin');
  assert.deepEqual(await db.prepare('SELECT like_count,updated_at FROM track_stats WHERE track_id=?').bind(id).first(),stats);
  const zero=await call('likes',{join:true});
  assert.equal(zero.status,'NO_CHANGE');
  assert.deepEqual([zero.d1Writes,zero.r2Reads,zero.r2Writes],[0,0,0]);
  console.log('WORKERD_D1_DO_R2_PUBLICATION_RECOVERY=PASS');
} finally {
  if(mf) await mf.dispose();
  await rm(directory,{recursive:true,force:true});
}
