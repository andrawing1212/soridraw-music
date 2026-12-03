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
export class FixtureScheduler extends Scheduler {
  async fetch(req) {
    const path = new URL(req.url).pathname;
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
    const {action,claim,scope,trackId,rollback} = await req.json();
    if (action === 'alarm' || action === 'inspect') {
      const ns = env.EXPLORE_LIKE_BATCH_SCHEDULER;
      return ns.get(ns.idFromName(publicationRecoveryName103(scope,trackId))).fetch('https://fixture.test/test-'+action);
    }
    const service = publicationRecoveryEnv103(env).__SORIDRAW_PUBLICATION_RECOVERY_103;
    if (action === 'reserve') return Response.json((await service.reserve([claim]))[0]);
    if (action === 'execute') {
      const statements = [env.DB.prepare('UPDATE tracks SET is_public=0,updated_at=? WHERE id=?').bind(claim.version,claim.trackId)];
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
const options = enabled => ({
  compatibilityDate:'2025-06-01',modules:true,script:bundle.outputFiles[0].text,
  bindings:{SORIDRAW_R2_CATALOG_V1:'1',SORIDRAW_CATALOG_ALL_WRITERS_READY_103:enabled?'1':'0',
    SORIDRAW_PUBLICATION_RELEASE431_ENDPOINT:endpoint,SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET:secret},
  durableObjects:{EXPLORE_LIKE_BATCH_SCHEDULER:{className:'FixtureScheduler',useSQLite:true},
    EXPLORE_CATALOG_WRITER_103:{className:'FixtureScheduler',useSQLite:true}},
  d1Databases:['DB'],r2Buckets:['PROFILE_MEDIA','EXPLORE_CACHE'],
  durableObjectsPersist:join(directory,'do'),d1Persist:join(directory,'d1'),r2Persist:join(directory,'r2'),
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
const start=async enabled=>{
  if(mf) await mf.dispose();
  mf=new Miniflare(options(enabled));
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
  let db=await mf.getD1Database('DB');
  for(const sql of [
    'CREATE TABLE tracks(id TEXT PRIMARY KEY,owner_uid TEXT,source_type TEXT,source_id TEXT,is_public INTEGER,status TEXT,updated_at INTEGER,title TEXT,primary_genre TEXT,published_at INTEGER,share_schema_version INTEGER,share_payload_json TEXT,allow_next_song_apply INTEGER,allow_follower_save INTEGER,profile_pinned INTEGER)',
    'CREATE TABLE track_stats(track_id TEXT PRIMARY KEY,like_count INTEGER,comment_count INTEGER,play_count INTEGER,updated_at INTEGER)',
    'CREATE TABLE integrity_guard(id INTEGER PRIMARY KEY)','INSERT INTO integrity_guard VALUES (1)',
  ]) await db.prepare(sql).run();
  await db.prepare("INSERT INTO tracks VALUES(?,'owner','music_note','a',1,'published',1,'A','rock',1,0,NULL,0,0,0)").bind(id).run();
  let shared=await mf.getR2Bucket('PROFILE_MEDIA'),local=await mf.getR2Bucket('EXPLORE_CACHE');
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
  const claim=await call('reserve',{claim:target});
  await call('reserve',{claim:target},false);
  await call('execute',{claim,rollback:true},false);
  assert.equal((await db.prepare('SELECT is_public FROM tracks').first()).is_public,1);
  await call('execute',{claim:{...claim,version:2,deadline:3}},false);
  assert.equal((await db.prepare('SELECT updated_at FROM tracks').first()).updated_at,1);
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
  await start(true);
  shared=await mf.getR2Bucket('PROFILE_MEDIA');local=await mf.getR2Bucket('EXPLORE_CACHE');
  await store(shared,feed('shared-feed-v112','popular'),feedBody);
  await call('alarm',{scope:'shared'});
  assert.equal((await read(shared,sharedProfile)).body.data.profile.trackCount,0);
  assert.equal((await read(local,localProfile)).body.data.profile.trackCount,1);
  await call('alarm',{scope:'local'},false);
  assert.equal(signed.length,1);
  assert.equal((await read(local,localProfile)).body.data.profile.trackCount,0);
  await start(true);
  await call('alarm',{scope:'local'});
  assert.deepEqual(signed,[signed[0],signed[0]]);
  assert.equal(signed[0][0],id);
  assert.equal(signed[0][1],'private');
  shared=await mf.getR2Bucket('PROFILE_MEDIA');local=await mf.getR2Bucket('EXPLORE_CACHE');
  for(const [bucket,kind,profileKey] of [[shared,'shared-feed-v112',sharedProfile],[local,'feed-v1',localProfile]]){
    for(const sort of ['latest','popular']) assert.deepEqual((await read(bucket,feed(kind,sort))).payload.data.items,[]);
    const result=await read(bucket,profileKey);
    assert.deepEqual(result.body.data.items,[]);
    assert.equal(result.body.data.profile.trackCount,0);
  }
  assert.equal((await read(shared,metaKey)).public,false);
  assert.equal(await shared.get(cardKey),null);
  assert.equal((await read(shared,stateKey)).updatedAt,signed[0][2]);
  for(const scope of ['shared','local']) assert.equal((await call('inspect',{scope})).journal,null);
  console.log('WORKERD_D1_DO_R2_PUBLICATION_RECOVERY=PASS');
} finally {
  if(mf) await mf.dispose();
  await rm(directory,{recursive:true,force:true});
}
