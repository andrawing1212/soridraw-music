import assert from 'node:assert/strict';
import {materializePublicLikeProjection416} from '../cloudflare/explore-worker/runtime/public-like-projection-416.mjs';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../cloudflare/explore-worker/canonical/preview-worker.js';
import {
  executePublicationBatch103,observePublicationCommit103,
} from '../cloudflare/explore-worker/runtime/publication-commit-fence-103.mjs';
import {
  reservePublicationRecovery103,drainPublicationRecovery103,readPublicationRecovery103,
  acknowledgePublicationLocal103,
} from '../cloudflare/explore-worker/runtime/publication-projection-recovery-103.mjs';
import {runTrackCatalogMutation103} from '../cloudflare/explore-worker/runtime/track-catalog-writer-103.mjs';
import * as receipts from '../cloudflare/explore-worker/runtime/publication-projection-receipt-103.mjs';

const sqlite = new DatabaseSync(':memory:');
let now = 10_000;
sqlite.function('unixepoch', mode => {
  assert.equal(mode,'subsec');
  return now / 1000;
});
sqlite.exec(`
 CREATE TABLE tracks(id TEXT PRIMARY KEY,owner_uid TEXT,source_type TEXT,source_id TEXT,
  is_public INTEGER,status TEXT,updated_at INTEGER,title TEXT,primary_genre TEXT,published_at INTEGER,
  share_schema_version INTEGER,share_payload_json TEXT,allow_next_song_apply INTEGER,
  allow_follower_save INTEGER,profile_pinned INTEGER);
 CREATE TABLE track_stats(track_id TEXT PRIMARY KEY,like_count INTEGER,comment_count INTEGER,play_count INTEGER,updated_at INTEGER);
 CREATE TABLE integrity_guard(id INTEGER PRIMARY KEY);
 INSERT INTO integrity_guard VALUES(1);
`);
const ids = ['music_note_owner_a','music_note_owner_b'];
for (const [index,id] of ids.entries()) {
  sqlite.prepare("INSERT INTO tracks VALUES(?,'owner','music_note',?,1,'published',1,?,'rock',1,0,NULL,0,0,0)")
    .run(id,index ? 'b' : 'a',index ? 'Second' : 'First');
}
const d1 = {
  reads:0,writes:0,
  prepare(sql) {
    const statement=sqlite.prepare(sql);
    const make=params => ({
      async first() { d1.reads++; return statement.get(...params); },
      async all() { d1.reads++;return {results:statement.all(...params)}; },
      execute() {
        if (/^\s*SELECT/i.test(sql)) { d1.reads++;return {results:statement.all(...params)}; }
        if (/RETURNING\s+\*/i.test(sql)) {
          const results=statement.all(...params);
          return {results,meta:{changes:results.length}};
        }
        const result=statement.run(...params);
        return {meta:{changes:result.changes}};
      },
    });
    return {...make([]),bind:(...params) => make(params)};
  },
  async batch(statements) {
    sqlite.exec('BEGIN');
    try {
      const results=statements.map(statement=>statement.execute());
      sqlite.exec('COMMIT');
      d1.writes+=results.reduce((total,result)=>total+(result.meta?.changes||0),0);
      return results;
    } catch(error) {
      sqlite.exec('ROLLBACK');
      throw error;
    }
  },
};
function storageMock() {
  let values=new Map();
  let alarm=null;
  function access() {
    return {
      async get(key) {return structuredClone(values.get(key));},
      async put(key,value) {values.set(key,structuredClone(value));},
      async delete(key) {values.delete(key);},
      async setAlarm(at) {alarm=at;},
      async deleteAlarm() {alarm=null;},
    };
  }
  return {...access(),get alarm(){return alarm;},
    async transaction(work) {
      const original=structuredClone(values);
      const at=alarm;
      try { return await work(access()); }
      catch(error) {values=original;alarm=at;throw error;}
    },
    async deleteAll() {values.clear();alarm=null;},
  };
}
function bucketMock() {
  const objects=new Map();
  let seq=0;
  const bucket={objects,reads:0,writes:0,fault:null,
    seed(key,value) {objects.set(key,{etag:String(++seq),value:structuredClone(value)});},
    async get(key) {
      bucket.reads++;
      const record=objects.get(key);
      return record && {etag:record.etag,text:async()=>JSON.stringify(record.value)};
    },
    async head(key) {return this.get(key);},
    async put(key,raw,{onlyIf}={}) {
      const existing=objects.get(key);
      if ((onlyIf?.etagDoesNotMatch==='*'&&existing) ||
          (onlyIf?.etagMatches&&existing?.etag!==onlyIf.etagMatches)) return null;
      bucket.writes++;
      bucket.seed(key,JSON.parse(raw));
      if (bucket.fault===key) {bucket.fault=null;throw Error('projection PUT acknowledgment lost');}
      return {etag:objects.get(key).etag};
    },
    async delete(keys) {
      for (const key of Array.isArray(keys)?keys:[keys]) {bucket.writes++;objects.delete(key);}
    },
  };
  return bucket;
}
const shared=bucketMock(), local=bucketMock();
const sharedProfile='internal/explore/shared-profile-v113/owner.json';
const localProfile='internal/explore/profile-first-view-v1/owner.json';
const ownerBundle='derived/music-note-publications/v1/owner.json';
const stateKey=id=>'internal/explore/publication-state-v429/'+id+'.json';
const cardKey=id=>'internal/explore/shared-track-card-v115/'+id+'.json';
const feedKey=(kind,sort)=>'internal/explore/'+kind+'/'+sort+'-40.json';
const initial=[{id:ids[0],ownerUid:'owner',title:'First'},{id:ids[1],ownerUid:'owner',title:'Second'}];
const profile={schemaVersion:1,revision:1,body:{data:{profile:{uid:'owner',trackCount:2},items:initial}}};
shared.seed(sharedProfile,profile);
local.seed(localProfile,profile);
shared.seed(ownerBundle,{schemaVersion:1,itemCount:2,states:{
  a:{trackId:ids[0],status:'public'},b:{trackId:ids[1],status:'public'},
}});
for (const sort of ['latest','popular']) {
  shared.seed(feedKey('shared-feed-v112',sort),{payload:{data:{items:initial}}});
  local.seed(feedKey('feed-v1',sort),{payload:{data:{items:initial}}});
}
for (const item of initial) {
  shared.seed(cardKey(item.id),{schemaVersion:1,trackId:item.id,card:item});
  shared.seed(stateKey(item.id),{schemaVersion:1,trackId:item.id,ownerUid:'owner',status:'public',updatedAt:1,card:item});
}
const catalogStores=new Map(ids.map(id=>[id,storageMock()]));
const env={
  DB:d1,PROFILE_MEDIA:shared,EXPLORE_CACHE:local,SORIDRAW_R2_CATALOG_V1:'1',
  SORIDRAW_CATALOG_ALL_WRITERS_READY_103:'1',
  EXPLORE_CATALOG_WRITER_103:{
    idFromName(name){return name.slice('track-catalog-103:'.length);},
    get(id){return {async fetch(){
      await runTrackCatalogMutation103(catalogStores.get(id),worker.createTrackCatalogDriver103(env),id);
      return new Response(null,{status:204});
    }};},
  },
};
for(const id of ids) await runTrackCatalogMutation103(catalogStores.get(id),worker.createTrackCatalogDriver103(env),id);

const sharedJournal=storageMock(), localJournal=storageMock();
const notifications=new Map();
let notificationFault=true;
const callbacks={
  project:(scope,claim,row)=>worker.reconcilePublicationProjection103(env,scope,claim,row,receipts),
  async acknowledgeShared(claim,version) {
    await acknowledgePublicationLocal103(sharedJournal,claim.attemptId,version);
    const result=await drainPublicationRecovery103(sharedJournal,d1,callbacks,true,now);
    if (result.status!=='settled') throw Error('shared projection pending');
  },
  async notify(proof) {
    notifications.set(proof.updatedAt,proof.status);
    if(notificationFault){notificationFault=false;throw Error('notification acknowledgment lost');}
  },
};
const target=(index,attemptId,beforePublic,operation='visibility')=>({
  trackId:ids[index],ownerUid:'owner',sourceId:index?'b':'a',attemptId,beforePublic,operation,
});
const readTrack=id=>sqlite.prepare('SELECT * FROM tracks WHERE id=?').get(id);
const setPublic=(claim,value)=>d1.prepare('UPDATE tracks SET is_public=?,updated_at=? WHERE id=?')
  .bind(value,claim.version,claim.trackId);

// Atomic deadline both rejects delayed SQL (not just late Worker responses) and
// preserves rollback across every statement of the existing multi-track batch.
const first=await reservePublicationRecovery103(sharedJournal,target(0,'first',1),'shared',now);
await reservePublicationRecovery103(localJournal,first,'local',now);
assert.equal((await observePublicationCommit103(d1,first)).status,'pending');
await assert.rejects(executePublicationBatch103(d1,[first],[
  setPublic(first,0),d1.prepare('INSERT INTO integrity_guard VALUES(1)'),
]),/UNIQUE/);
assert.equal(readTrack(ids[0]).is_public,1);
now=first.deadline;
await assert.rejects(executePublicationBatch103(d1,[first],[setPublic(first,0)]),/JSON/);
assert.equal(d1.writes,0);
assert.equal((await drainPublicationRecovery103(sharedJournal,d1,callbacks,true,now)).status,'not-committed');
assert.equal((await drainPublicationRecovery103(localJournal,d1,callbacks,true,now)).status,'not-committed');

now+=100;
const second=await reservePublicationRecovery103(sharedJournal,target(0,'second',1),'shared',now);
await reservePublicationRecovery103(localJournal,second,'local',now);
await executePublicationBatch103(d1,[second],[setPublic(second,0)]);
assert.equal(d1.writes,1);
assert.equal((await observePublicationCommit103(d1,second)).status,'committed');
const beforePause={reads:d1.reads,shared:shared.writes,local:local.writes};
assert.equal((await drainPublicationRecovery103(sharedJournal,d1,callbacks,false,now)).status,'paused');
assert.deepEqual({reads:d1.reads,shared:shared.writes,local:local.writes},beforePause);
assert.equal((await readPublicationRecovery103(sharedJournal)).claim.attemptId,'second');
assert.ok(sharedJournal.alarm>now);

shared.fault=sharedProfile;
await assert.rejects(drainPublicationRecovery103(sharedJournal,d1,callbacks,true,now),/PUT acknowledgment lost/);
assert.equal(shared.objects.get(sharedProfile).value.body.data.profile.trackCount,1);
assert.equal(local.objects.get(localProfile).value.body.data.profile.trackCount,2,'shared authority cannot alter local cache');
assert.ok(await readPublicationRecovery103(sharedJournal));
assert.equal((await drainPublicationRecovery103(sharedJournal,d1,callbacks,true,now)).status,'waiting-for-local');
assert.equal(shared.objects.get(sharedProfile).value.body.data.profile.trackCount,1);
assert.equal(shared.objects.has(cardKey(ids[0])),false);
assert.equal(shared.objects.get(stateKey(ids[0])).value.status,'private');
await assert.rejects(drainPublicationRecovery103(localJournal,d1,callbacks,true,now),/notification acknowledgment lost/);
assert.deepEqual([...notifications.values()],['private']);
assert.equal(local.objects.get(localProfile).value.body.data.profile.trackCount,1);
assert.equal((await drainPublicationRecovery103(localJournal,d1,callbacks,true,now)).status,'settled');
assert.deepEqual([...notifications.values()],['private']);
assert.equal(await readPublicationRecovery103(sharedJournal),undefined);
assert.equal(await readPublicationRecovery103(localJournal),undefined);
assert.equal(d1.writes,1,'projection and acknowledgment retries never repeat the canonical write');
for (const sort of ['latest','popular']) {
  for (const [bucket,kind] of [[shared,'shared-feed-v112'],[local,'feed-v1']]) {
    assert.deepEqual(bucket.objects.get(feedKey(kind,sort)).value.payload.data.items.map(item=>item.id),[ids[1]]);
  }
}

// A warm and a cold reservation can share one two-row D1 batch. Rebuild a
// local cache and drop the previous shared profile receipt to exercise exact
// rebasing, then recover the two accepted tracks in the opposite order.
now+=100;
const sharedB=storageMock(),localB=storageMock();
const a=await reservePublicationRecovery103(sharedJournal,target(0,'republish',0),'shared',now);
const b=await reservePublicationRecovery103(sharedB,{
  ...target(1,'hide-second',1),previousVersion:readTrack(ids[1]).updated_at,
},'shared',now);
await reservePublicationRecovery103(localJournal,a,'local',now);
await reservePublicationRecovery103(localB,b,'local',now);
const beforeBatchWrites=d1.writes;
await executePublicationBatch103(d1,[a,b],[setPublic(a,1),setPublic(b,0)]);
assert.equal(d1.writes-beforeBatchWrites,2);
const oldRank=shared.objects.get(sharedProfile).value;
delete oldRank.publicationProjection103;
shared.seed(sharedProfile,oldRank);
local.objects.delete(localProfile);
local.objects.delete(feedKey('feed-v1','popular'));
const callbacksB={
  ...callbacks,
  async acknowledgeShared(claim,version) {
    await acknowledgePublicationLocal103(sharedB,claim.attemptId,version);
    assert.equal((await drainPublicationRecovery103(sharedB,d1,callbacksB,true,now)).status,'settled');
  },
};
assert.equal((await drainPublicationRecovery103(sharedB,d1,callbacksB,true,now)).status,'waiting-for-local');
assert.equal((await drainPublicationRecovery103(localB,d1,callbacksB,true,now)).status,'settled');
assert.equal((await drainPublicationRecovery103(sharedJournal,d1,callbacks,true,now)).status,'waiting-for-local');
assert.equal((await drainPublicationRecovery103(localJournal,d1,callbacks,true,now)).status,'settled');
assert.equal(shared.objects.get(sharedProfile).value.body.data.profile.trackCount,1);
assert.equal(local.objects.get(localProfile).value.body.data.profile.trackCount,1);
assert.equal(shared.objects.get(stateKey(ids[0])).value.status,'public');
assert.equal(shared.objects.get(stateKey(ids[1])).value.status,'private');
await assert.rejects(executePublicationBatch103(d1,[first],[setPublic(first,0)]),/JSON/);
assert.equal(readTrack(ids[0]).is_public,1,'expired visibility write cannot undo a newer commit');
assert.equal(d1.writes-beforeBatchWrites,2);

// Exercise the actual Worker batch entry point, with real SQLite writes and
// the same journal + projection implementation behind its internal binding.
const workerSource=readFileSync(new URL('../cloudflare/explore-worker/canonical/preview-worker.js',import.meta.url),'utf8');
const routeFrom=workerSource.indexOf('async function handleMusicNotePublicationBatch048(');
const routeTo=workerSource.indexOf('// SORIDRAW_EXPLORE_LIKE_EDGE_RATE_LIMIT_054',routeFrom);
const journalByTrack=new Map([[ids[0],[sharedJournal,localJournal,callbacks]],[ids[1],[sharedB,localB,callbacksB]]]);
let useWarm=true,reservations=0;
const service={
  async reserve(targets) {
    return Promise.all(targets.map(async target=>{
      const [sharedStore,localStore]=journalByTrack.get(target.trackId);
      const claim=await reservePublicationRecovery103(sharedStore,{...target,attemptId:'route-'+(++reservations)},'shared',now);
      await reservePublicationRecovery103(localStore,claim,'local',now);
      return claim;
    }));
  },
  async execute(db,claims,statements) {return executePublicationBatch103(db,claims,statements);},
  async settle(claims) {
    for(const claim of claims){
      const [sharedStore,localStore,roleCallbacks]=journalByTrack.get(claim.trackId);
      assert.equal((await drainPublicationRecovery103(sharedStore,d1,roleCallbacks,true,now)).status,'waiting-for-local');
      assert.equal((await drainPublicationRecovery103(localStore,d1,roleCallbacks,true,now)).status,'settled');
    }
  },
};
const forbidden=()=>{throw Error('bypassed durability to use an original projection');};
const dependencies={
  requireExploreAuth:async()=>({uid:'owner'}),
  readMusicNotePublicationR2Payload:async()=>useWarm ? shared.objects.get(ownerBundle).value : null,
  normalizePublicationSourceMedia093:()=>null,
  pageSyncPublicationOptions048:()=>({allowNextSongApply:false,allowFollowerSave:false,profilePinned:false}),
  publicationRecoveryFor103:()=>service,
  publicationTarget103(trackId,ownerUid,sourceId,beforePublic,operation,previous) {
    return {trackId,ownerUid,sourceId,beforePublic:Number(beforePublic),operation,
      ...(previous?.id ? {previousVersion:previous.updated_at} : {})};
  },
  settlePublication103:(recovery,claims)=>recovery.settle(claims),
  readExploreProfileCanonicalR2Bundle020:async()=>profile,
  mapTrackRow:row=>({id:row.id,ownerUid:row.owner_uid,sourceId:row.source_id,title:row.title}),
  syncExploreFeedR2Publication043:forbidden,syncExploreFeedR2Private043:forbidden,
  patchExploreProfileR2Publication043:forbidden,syncMusicNotePublicationR2Batch049:forbidden,
  invalidateExploreFeedEdgeCache:async()=>{},invalidatePublicationProfileCaches017:async()=>{},
  musicNotePublicationR2Key:()=>ownerBundle,
  throwApi:(code,message)=>{throw Error(code+': '+message);},
  json:payload=>payload,
};
const batchRoute=new Function(...Object.keys(dependencies),workerSource.slice(routeFrom,routeTo)+
  '\nreturn handleMusicNotePublicationBatch048;')(...Object.values(dependencies));
const driveRoute=statuses=>batchRoute(new Request('https://synthetic.invalid/batch',{
  method:'POST',body:JSON.stringify({mutations:ids.map((trackId,index)=>({
    trackId,sourceId:index?'b':'a',registered:true,status:statuses[index],
  }))}),
}),env,{});
now+=100;
const warm=await driveRoute(['private','public']);
assert.deepEqual(warm.data.results.map(x=>x.mutation),['written','written']);
assert.equal(reservations,2);
assert.equal(shared.objects.get(sharedProfile).value.body.data.profile.trackCount,1);
now+=100;
useWarm=false;
const cold=await driveRoute(['public','private']);
assert.deepEqual(cold.data.results.map(x=>x.mutation),['written','written']);
assert.equal(reservations,4);
const beforeNoopWrites=d1.writes;
const unchanged=await driveRoute(['public','private']);
assert.deepEqual(unchanged.data.results.map(x=>x.mutation),['idempotent','idempotent']);
assert.equal(reservations,4);
assert.equal(d1.writes,beforeNoopWrites);

const loadRoute=(name,end,context)=>{
  const start=workerSource.indexOf('async function '+name+'(');
  const stop=workerSource.indexOf(end,start);
  assert.ok(start>=0&&stop>start,name);
  return new Function(...Object.keys(context),workerSource.slice(start,stop)+
    '\nreturn '+name+';')(...Object.values(context));
};
const directDependencies={
  ...dependencies,
  publicationBool016:(value,fallback)=>Number(value ?? fallback),
  publicationResolveProfileHandle023:async()=> '',
  catalogOwnerFieldsChanged103:(before,after)=>before.title!==after.title,
  normalizePublicationOptions:body=>body,
  hasPublicationOptionChanges:()=>true,
  sharedTrackCatalogWriter103:()=>true,
  reserveSinglePublication103:async (recovery,target)=>(await recovery.reserve([target]))[0],
  publicationRun103:async (env,recovery,claims,statement)=>
    (await recovery.execute(env.DB,claims,[statement]))[0],
  syncMusicNotePublicationR2AfterMutation:forbidden,
  syncExploreFeedR2OptionPatch043:forbidden,
};
const optionsRoute=loadRoute('handleMusicNotePublicationOptions017',
  '__name(handleMusicNotePublicationOptions017',directDependencies);
const actor=new Request('https://synthetic.invalid/options');
now+=100;
const omittedFeed=feedKey('shared-feed-v112','latest');
shared.seed(omittedFeed,{payload:{data:{items:[]}}});
const feedBeforeOption=shared.objects.get(omittedFeed).etag;
const option=await optionsRoute(actor,env,{}, {uid:'owner'}, {profilePinned:true},readTrack(ids[0]));
assert.equal(shared.objects.get(omittedFeed).etag,feedBeforeOption,'an options edit cannot insert an absent feed item');
assert.equal(option.data.profilePinned,true);
assert.equal(readTrack(ids[0]).profile_pinned,1);
assert.equal(reservations,5);
const transition=loadRoute('applyPublicationVisibilityTransition021',
  '__name(applyPublicationVisibilityTransition021',directDependencies);
const privateRoute=loadRoute('handleMusicNotePrivate017Core045',
  'async function handleMusicNotePrivate017(...args)',{
    ...directDependencies,applyPublicationVisibilityTransition021:transition,
  });
now+=100;
const hidden=await privateRoute(actor,env,{},{uid:'owner'},readTrack(ids[0]));
assert.equal(hidden.data.isPublic,false);
assert.equal(readTrack(ids[0]).is_public,0);
assert.equal(shared.objects.get(sharedProfile).value.body.data.profile.trackCount,0);
assert.equal(reservations,6);

const single=loadRoute('handleMusicNotePublicationSingleWrite016',
  '__name(handleMusicNotePublicationSingleWrite016',{
    ...directDependencies,
    publicationReadState016:async(_env,_uid,id)=>readTrack(id),
    publicationPrimaryGenre016:()=> 'rock',
    publicationReadProfileR2024:async()=>({nickname:'Owner'}),
    publicationCanonicalUnchanged016:row=>Number(row?.is_public)===1,
    publicationRepublishSemanticUnchanged022:()=>false,
    publicationBuildFeedItem016:source=>({id:source.id,title:'First'}),
    isExploreR2FirstPublisherEnabled066:()=>false,isExploreR2CatalogEnabled066:()=>true,
  });
now+=100;
const republished=await single(actor,env,{}, {uid:'owner'},
  {id:ids[0],sourceType:'music_note',sourceId:'a'}, {});
assert.equal(republished.data.published,true);
assert.equal(reservations,7);
assert.equal(readTrack(ids[0]).is_public,1);

for(const column of ['description','lyrics','style','prompt','search_text']) {
  sqlite.exec('ALTER TABLE tracks ADD COLUMN '+column+' TEXT');
}
env.__SORIDRAW_PUBLICATION_RECOVERY_103=service;
const contentRoute=loadRoute('handleMusicNotePublicationContent511',
  'async function handleMusicNotePublicationSingleWrite016(',{
    ...directDependencies,
    readJsonBody:async()=>({sourceType:'music_note',sourceId:'a'}),
    isPublicMusicNoteContentRow511:(row,uid,sourceId,id)=>row?.is_public===1&&row.id===id&&row.owner_uid===uid&&row.source_id===sourceId,
    publicationReadState016:async(_env,_uid,id)=>readTrack(id),
    resolvePublicationSource:async()=>({id:ids[0],sourceType:'music_note',sourceId:'a',title:'First edited'}),
    publicationPrimaryGenre016:()=> 'rock',
    readSharedTrackCard062:async(_env,id)=>shared.objects.get(cardKey(id)).value.card,
  });
now+=100;
const ownerVersionBefore=shared.objects.get(ownerBundle).etag;
const edited=await contentRoute(actor,env,{});
assert.equal(edited.data.outcome,'updated');
assert.equal(edited.data.snapshotItem.title,'First edited');
assert.equal(shared.objects.get(ownerBundle).etag,ownerVersionBefore,'content edits do not write owner visibility');
assert.equal(shared.objects.get(sharedProfile).value.body.data.profile.trackCount,1);
assert.equal(reservations,8);
// The precommit fence must preserve APP511's terminal private response if
// visibility changed after its original read. No guarded content may land.
sqlite.prepare('UPDATE tracks SET title=? WHERE id=?').run('Concurrent title',ids[0]);
const beforeRace=d1.writes;
const racedEnv={...env,__SORIDRAW_PUBLICATION_RECOVERY_103:{
  ...service,
  async execute(db,claims,statements) {
    sqlite.prepare('UPDATE tracks SET is_public=0,updated_at=? WHERE id=?').run(now+2,ids[0]);
    return executePublicationBatch103(db,claims,statements);
  },
}};
now+=100;
const raced=await contentRoute(actor,racedEnv,{});
assert.equal(raced.data.outcome,'not-public');
assert.equal(readTrack(ids[0]).title,'Concurrent title');
assert.equal(d1.writes,beforeRace);
// Reproduce a legacy OFF write that drops the owner receipt while the profile
// keeps its old revision. Resume the same source and keep non-note tracks.
const offWriter=loadRoute('syncMusicNotePublicationR2AfterMutationCore044',
  'async function syncMusicNotePublicationR2AfterMutation(...args)',{
    MUSIC_NOTE_PUBLICATION_R2_SCHEMA_VERSION:1,
    readMusicNotePublicationR2Payload:async()=>shared.objects.get(ownerBundle).value,
    writeMusicNotePublicationR2Payload:async(_env,_uid,next)=>shared.seed(ownerBundle,next),
  });
assert.equal((await offWriter(env,'owner','a',{status:'private',trackId:ids[0]})).ok,true);
assert.equal(shared.objects.get(ownerBundle).value.publicationProjection103,undefined);
for(const [bucket,key] of [[shared,sharedProfile],[local,localProfile]]){
  const bundle=structuredClone(bucket.objects.get(key).value);
  bundle.body.data.profile.trackCount=0;
  assert.ok(bundle.publicationProjection103.revision>1);
  bucket.seed(key,bundle);
}
sqlite.prepare('UPDATE tracks SET is_public=1,updated_at=? WHERE id=?').run(now+5,ids[0]);
const staleRow={...readTrack(ids[0]),like_count:2};
const attempt=target(0,'rollback-republish',0,'publish');
const keys=[cardKey(ids[0]),sharedProfile,...['latest','popular'].map(sort=>feedKey('shared-feed-v112',sort))];
const updateLikes=(key,bundle,count)=>{
  const field=key===keys[0]?[bundle.card]:key===sharedProfile?bundle.body.data.items:bundle.payload.data.items;
  if(!field.some(item=>item.id===ids[0])) field.push({id:ids[0],ownerUid:'owner'});
  const card=field.find(item=>item.id===ids[0]);
  card.likeCount=count;
  card.stats={...card.stats,likeCount:count};
  return card;
};
for(const count of [3,1]){
  for(const key of keys){
    const bundle=structuredClone(shared.objects.get(key).value);
    updateLikes(key,bundle,count);
    shared.seed(key,bundle);
  }
  await worker.reconcilePublicationProjection103(env,'shared',attempt,staleRow,receipts);
  await worker.reconcilePublicationProjection103(env,'local',attempt,staleRow,receipts);
  for(const key of keys){
    const bundle=shared.objects.get(key).value;
    const items=key===keys[0]?[bundle.card]:key===sharedProfile?bundle.body.data.items:bundle.payload.data.items;
    const card=items.find(item=>item.id===ids[0]);
    assert.deepEqual([card.likeCount,card.stats.likeCount],[count,count]);
  }
  for(const [bucket,key] of [[shared,sharedProfile],[local,localProfile]]){
    const bundle=bucket.objects.get(key).value;
    assert.equal(bundle.body.data.profile.trackCount,1);
    assert.deepEqual(bundle.publicationProjection103,shared.objects.get(ownerBundle).value.publicationProjection103);
  }
}
console.log('OFF_ON_PROFILE_RECEIPT_AND_448_LIKE_INTERLEAVING=PASS');
// Pause publication after its card read, let the real 448 projector complete
// the entire release, then resume with the obsolete 3-like canonical row.
sqlite.exec('CREATE TABLE explore_derived_tracks(id TEXT PRIMARY KEY,likes INTEGER,published_at INTEGER); CREATE INDEX idx_explore_rank_popular ON explore_derived_tracks(likes DESC,published_at DESC,id DESC)');
const competitors=Array.from({length:40},(_,index)=>({
  id:'competitor-'+String(index).padStart(2,'0'),ownerUid:'other',publishedAt:1,likeCount:2,stats:{likeCount:2},
})).reverse();
for(const other of competitors){
  sqlite.prepare("INSERT INTO tracks(id,is_public,status) VALUES(?,1,'published')").run(other.id);
  sqlite.prepare('INSERT INTO explore_derived_tracks VALUES(?,2,1)').run(other.id);
  shared.seed(cardKey(other.id),{trackId:other.id,card:other});
}
sqlite.prepare('INSERT INTO explore_derived_tracks VALUES(?,1,1)').run(ids[0]);
sqlite.prepare('INSERT OR REPLACE INTO track_stats(track_id,like_count,updated_at) VALUES(?,1,?)').run(ids[0],now+7);
for(const key of keys){
  const bundle=structuredClone(shared.objects.get(key).value);
  const card=updateLikes(key,bundle,3);
  if(key===keys[3])bundle.payload.data.items=[card,...competitors.slice(0,39)];
  shared.seed(key,bundle);
}
const normalGet=shared.get.bind(shared);
let released=false;
shared.get=async key=>{
  if(!released && key===ownerBundle){
    released=true;
    const result=await materializePublicLikeProjection416({db:d1,r2:shared,trackIds:[ids[0]]});
    assert.equal(result.r2Writes,4);
  }
  return normalGet(key);
};
const observed={...staleRow,updated_at:now+8,like_count:3};
await worker.reconcilePublicationProjection103(env,'shared',attempt,observed,receipts);
await worker.reconcilePublicationProjection103(env,'local',attempt,observed,receipts);
assert.equal(released,true);
for(const [bucket,kind,profileKey] of [[shared,'shared-feed-v112',sharedProfile],[local,'feed-v1',localProfile]]){
  const ranked=bucket.objects.get(feedKey(kind,'popular')).value.payload.data.items;
  assert.deepEqual(ranked.map(card=>card.id),competitors.map(card=>card.id));
  const latest=bucket.objects.get(feedKey(kind,'latest')).value.payload.data.items;
  const items=bucket.objects.get(profileKey).value.body.data.items;
  for(const list of [latest,items]){
    const card=list.find(card=>card.id===ids[0]);
    assert.deepEqual([card.likeCount,card.stats.likeCount],[1,1]);
  }
}
for(const key of [cardKey(ids[0]),stateKey(ids[0])]){
  const card=shared.objects.get(key).value.card;
  assert.deepEqual([card.likeCount,card.stats.likeCount],[1,1]);
}
// While the bounded rank still excludes the target, a card count alone
// must not evict the last member. Also lose the card ETag during state PUT.
const originalPut=shared.put.bind(shared);
let stateRace=false;
const setCardCount=count=>{
  const bundle=structuredClone(shared.objects.get(keys[0]).value);
  updateLikes(keys[0],bundle,count);
  shared.seed(keys[0],bundle);
};
setCardCount(3);
shared.put=async (key,...args)=>{
  if(key===stateKey(ids[0]) && !stateRace){stateRace=true;setCardCount(1);}
  return originalPut(key,...args);
};
await worker.reconcilePublicationProjection103(env,'shared',attempt,{...observed,updated_at:now+9},receipts);
assert.equal(stateRace,true);
assert.deepEqual(shared.objects.get(keys[3]).value.payload.data.items.map(x=>x.id),competitors.map(x=>x.id));
assert.equal(shared.objects.get(stateKey(ids[0])).value.card.likeCount,1);
console.log('PUBLICATION_RECOVERY_AFTER_448_TOP40_EVICTION=PASS');
// Publication proof stays at 3. The normal 448 writer changes the shared
// projections after proof was committed, without refreshing publication state.
const localRow={...observed,updated_at:now+10};
setCardCount(3);
await worker.reconcilePublicationProjection103(env,'shared',attempt,localRow,receipts);
const releaseCount=async count=>{
  sqlite.prepare('UPDATE track_stats SET like_count=?,updated_at=updated_at+1 WHERE track_id=?').run(count,ids[0]);
  sqlite.prepare('UPDATE explore_derived_tracks SET likes=? WHERE id=?').run(count,ids[0]);
  await materializePublicLikeProjection416({db:d1,r2:shared,trackIds:[ids[0]]});
  assert.equal(shared.objects.get(stateKey(ids[0])).value.card.likeCount,3);
};
await releaseCount(1);
const localLatest=feedKey('feed-v1','latest');
const latestBundle=local.objects.get(localLatest).value;
local.seed(localLatest,{...latestBundle,payload:{data:{items:[]}}});
local.objects.delete(localProfile);
const runLocal=()=>worker.reconcilePublicationProjection103(env,'local',attempt,localRow,receipts);
const assertLocalLikes=count=>{
  for(const items of [local.objects.get(localLatest).value.payload.data.items,
      local.objects.get(localProfile).value.body.data.items]){
    const card=items.find(item=>item.id===ids[0]);
    assert.deepEqual([card.likeCount,card.stats.likeCount],[count,count]);
  }
};
local.fault=localProfile;
await assert.rejects(runLocal(),/acknowledgment lost/);
assertLocalLikes(1);
const writesBeforeReplay=local.writes;
await runLocal();
assertLocalLikes(1);
assert.equal(local.writes,writesBeforeReplay);

// A conflicting PUT changes the local ETag while a second release changes
// the shared count. The next CAS attempt must obtain the new count.
await releaseCount(4);
const priorLocalPut=local.put.bind(local);
let collided=false;
local.put=async(key,...args)=>{
  if(!collided && key===localLatest){
    collided=true;
    await releaseCount(2);
    local.seed(key,{...local.objects.get(key).value,concurrent:true});
  }
  return priorLocalPut(key,...args);
};
await runLocal();
assert.equal(collided,true);
assertLocalLikes(2);
assert.equal(local.objects.get(localLatest).value.concurrent,true);

// A release between successful destination writes cannot settle a split snapshot.
await releaseCount(5);
let changedBetween=false;
local.put=async(key,...args)=>{
  const saved=await priorLocalPut(key,...args);
  if(saved && !changedBetween && key===localLatest){changedBetween=true;await releaseCount(1);}
  return saved;
};
await assert.rejects(runLocal(),/PUBLICATION_LOCAL_LIKE_SNAPSHOT_CHANGED/);
await runLocal();
assertLocalLikes(1);
console.log('LOCAL_448_FIRST_REPLAY_CAS_AND_LOST_ACK=PASS');

/* 448 writes card before the popular page. A local publish must not settle
 * against either a partially released page or a page changed after copying. */
local.put=priorLocalPut;
const localPopular=feedKey('feed-v1','popular');
const sharedPopular=feedKey('shared-feed-v112','popular');
await releaseCount(4);
await runLocal();
let duringPopular=false;
shared.put=async(key,...args)=>{
  if(key===sharedPopular && !duringPopular){
    duringPopular=true;
    await assert.rejects(runLocal(),/PUBLICATION_LOCAL_LIKE_SNAPSHOT_CHANGED/);
  }
  return originalPut(key,...args);
};
await releaseCount(1);
assert.equal(duringPopular,true);
shared.put=originalPut;
await runLocal();
assertLocalLikes(1);
assert.deepEqual(local.objects.get(localPopular).value.payload.data.items.map(x=>x.id),competitors.map(x=>x.id));
// Inverse crossing: absence is not proof when the full page has not yet
// admitted a newly ranked track.
duringPopular=false;
shared.put=async(key,...args)=>{
  if(key===sharedPopular && !duringPopular){
    duringPopular=true;
    await assert.rejects(runLocal(),/PUBLICATION_LOCAL_LIKE_SNAPSHOT_CHANGED/);
  }
  return originalPut(key,...args);
};
await releaseCount(4);
assert.equal(duringPopular,true);
shared.put=originalPut;
await runLocal();
assertLocalLikes(4);
assert.equal(local.objects.get(localPopular).value.payload.data.items.find(x=>x.id===ids[0]).likeCount,4);
// The card can remain identical while the authority page changes after
// local PUT. A page ETag change must leave the durable claim unsettled.
const previousRank=structuredClone(local.objects.get(localPopular).value);
local.seed(localPopular,{...previousRank,payload:{data:{items:[]}}});
let rankChanged=false;
local.put=async(key,...args)=>{
  const saved=await priorLocalPut(key,...args);
  if(saved && key===localPopular && !rankChanged){
    rankChanged=true;
    const latestRank=structuredClone(shared.objects.get(sharedPopular).value);
    shared.seed(sharedPopular,{...latestRank,updatedAt:Date.now()+1});
  }
  return saved;
};
await assert.rejects(runLocal(),/PUBLICATION_LOCAL_LIKE_SNAPSHOT_CHANGED/);
assert.equal(rankChanged,true);
local.put=priorLocalPut;
await runLocal();
const settledWrites=local.writes;
await runLocal();
assert.equal(local.writes,settledWrites);
console.log('LOCAL_448_POPULAR_PARTIAL_RELEASE_AND_ETAG=PASS');
sqlite.close();
console.log('PUBLICATION_PROJECTION_FENCE_AND_FULL_RECOVERY_SQLITE_STORAGE_FIXTURES=PASS');
