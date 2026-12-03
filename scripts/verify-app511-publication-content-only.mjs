import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import {runTrackCatalogMutation103, parkTrackCatalogMutation103} from '../cloudflare/explore-worker/runtime/track-catalog-writer-103.mjs';

const worker=fs.readFileSync('cloudflare/explore-worker/canonical/preview-worker.js','utf8');
const client=fs.readFileSync('src/services/explorePublicationService.ts','utf8');
const entry=fs.readFileSync('cloudflare/explore-worker/canonical/preview-entry.js','utf8');
const start=worker.indexOf('function isPublicMusicNoteContentRow511(');
const end=worker.indexOf('async function handleMusicNotePublicationSingleWrite016(',start);
assert(start>=0&&end>start);
const actual=worker.slice(start,end);
const db=new DatabaseSync(':memory:');
db.exec("CREATE TABLE tracks(id TEXT PRIMARY KEY,owner_uid TEXT,source_type TEXT,source_id TEXT,is_public INTEGER,status TEXT,updated_at INTEGER,title TEXT,description TEXT,lyrics TEXT,style TEXT,prompt TEXT,search_text TEXT,share_schema_version INTEGER,share_payload_json TEXT,primary_genre TEXT,allow_next_song_apply INTEGER,allow_follower_save INTEGER,profile_pinned INTEGER,published_at INTEGER)");
const id='music_note_owner_song';
const put=db.prepare("INSERT INTO tracks VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
function seed(pub=1){db.exec('DELETE FROM tracks');put.run(id,'owner','music_note','song',pub,'published',5,'old','memo','old lyric','folk','old prompt','old',1,'{}','folk',0,1,1,1);}
const read=()=>db.prepare('SELECT * FROM tracks WHERE id=?').get(id);
let writes=0,projections=0,sourceReads=0,beforeUpdate=null,privateAfterUpdate=false;
const env={DB:{prepare(sql){return {bind(...args){return {async first(){if(beforeUpdate)beforeUpdate();const row=db.prepare(sql).get(...args);if(row)writes++;if(privateAfterUpdate)db.prepare('UPDATE tracks SET is_public=0 WHERE id=?').run(id);return row;}};}};}}};
const deps={
 requireExploreAuth:async()=>({uid:'owner'}),readJsonBody:async()=>({sourceType:'music_note',sourceId:'song'}),
 publicationReadState016:async(_env,uid,trackId)=>db.prepare('SELECT * FROM tracks WHERE id=? AND owner_uid=?').get(trackId,uid),
 resolvePublicationSource:async()=>{sourceReads++;return {id,sourceType:'music_note',sourceId:'song',title:'new',description:'memo',lyrics:'new lyric',style:'folk',prompt:'new prompt',searchText:'new',shareSchemaVersion:1,sharePayloadJson:'{}'};},
 publicationPrimaryGenre016:()=> 'folk',
 json:(payload,status)=>({payload,status}),throwApi:(code,message,status)=>{throw Object.assign(new Error(message),{code,status});}
};
const real=new Function(actual+'\nreturn {patchExistingPublicObject511,mergeMusicNotePublicContent511};')();
// Actual SQL and route; inject only the projection boundary.
const handle=new Function(...Object.keys(deps),'patchMusicNotePublicProjections511',actual.slice(actual.indexOf('async function handleMusicNotePublicationContent511('))+'\n'+actual.slice(0,actual.indexOf('function mergeMusicNotePublicContent511('))+'\nreturn handleMusicNotePublicationContent511;')(...Object.values(deps),async(_r,_e,row)=>{projections++;return {card:{id:row.id,title:row.title},state:null};});
const run=()=>handle({},env,{});
seed(0);assert.equal((await run()).payload.data.outcome,'not-public');assert.equal(sourceReads,0);assert.equal(writes,0);assert.equal(projections,0);
seed();beforeUpdate=()=>db.prepare('UPDATE tracks SET is_public=0,updated_at=6 WHERE id=?').run(id);
assert.equal((await run()).payload.data.outcome,'not-public');assert.equal(read().is_public,0);assert.equal(read().title,'old');assert.equal(writes,0);assert.equal(projections,0);
seed();beforeUpdate=null;assert.equal((await run()).payload.data.outcome,'updated');assert.equal(read().title,'new');assert.equal(read().lyrics,'new lyric');assert.equal(read().is_public,1);assert.equal(read().allow_next_song_apply,0);assert.equal(read().allow_follower_save,1);assert.equal(read().profile_pinned,1);assert.equal(read().published_at,1);assert.equal(writes,1);assert.equal(projections,1);
assert.equal((await run()).payload.data.outcome,'unchanged');assert.equal(writes,1);
seed();beforeUpdate=()=>db.prepare('UPDATE tracks SET allow_next_song_apply=1,updated_at=6 WHERE id=?').run(id);
await assert.rejects(run(),err=>err.code==='PUBLICATION_CONTENT_CONFLICT');assert.equal(read().allow_next_song_apply,1);assert.equal(read().title,'old');assert.equal(writes,1);
seed();beforeUpdate=null;privateAfterUpdate=true;const previousProjections=projections;assert.equal((await run()).payload.data.outcome,'not-public');assert.equal(read().is_public,0);assert.equal(projections,previousProjections);
db.close();
// Actual existing-object CAS against deterministic R2 ETag interleavings.
let stored={etag:'a',body:{status:'public',card:{title:'old'}}},puts=0,inject=null;
const bucket={async get(){const current=stored;return current&&{etag:current.etag,text:async()=>JSON.stringify(current.body)};},async put(_k,raw,options){puts++;if(inject){const fn=inject;inject=null;fn();}if(!stored||options.onlyIf.etagMatches!==stored.etag)return null;stored={etag:String(puts),body:JSON.parse(raw)};return {etag:stored.etag};}};
const change=old=>old.status==='public'?{...old,card:{title:'new'}}:null;
inject=()=>{stored=null};assert.equal(await real.patchExistingPublicObject511(bucket,'k',change),null);assert.equal(stored,null);
stored={etag:'b',body:{status:'public',card:{title:'old'}}};inject=()=>{stored={etag:'private',body:{status:'private'}}};assert.equal(await real.patchExistingPublicObject511(bucket,'k',change),null);assert.equal(stored.body.status,'private');
stored={etag:'c',body:{status:'public',card:{title:'old'}}};assert.equal((await real.patchExistingPublicObject511(bucket,'k',change)).value.card.title,'new');
const merged=real.mergeMusicNotePublicContent511({allowNextSongApply:false,stats:{likeCount:8},updatedAt:1},{title:'new',updatedAt:2,shareBundle:{selectedKeywords:{},nextSong:{secret:'x'}}});
assert.equal(merged.shareBundle.nextSong,null);assert.equal(merged.stats.likeCount,8);assert.equal(merged.allowNextSongApply,false);
// Actual shared-feed transformation does not insert an absent track.
const feedStart=worker.indexOf('function sharedFeedNext069(');
const feedEnd=worker.indexOf('async function catalogAllowsSharedMutation069(',feedStart);
assert(feedStart>=0&&feedEnd>feedStart);
const feed=new Function('sharedFeedId069','mergeMusicNotePublicContent511','sortExploreFeedItems012','EXPLORE_R2_FEED_LIMIT',worker.slice(feedStart,feedEnd)+'\nreturn sharedFeedNext069;')(item=>item?.id,real.mergeMusicNotePublicContent511,items=>items,40);
const feedBundle={payload:{data:{items:[{id:'other'}]}}};
assert.equal(feed(feedBundle,'latest',{kind:'options',trackId:id,patch:{title:'new'},contentOnly511:true}),null);
const auto=client.slice(client.indexOf('export const refreshExploreMusicNotePublicationContent428 ='),client.indexOf('export const publishExploreMusicNoteTitleAndOptions428 ='));
assert.match(auto,/\/v1\/music-note-publication-content/);assert.doesNotMatch(auto,/\/v1\/publications|upsertExplore|publishPublicationSyncBestEffort|patchPublicationStateBySourceId/);
assert.match(worker,/if \(url\.pathname === "\/v1\/music-note-publication-content" && request\.method === "POST"\)/);
assert.match(entry,/if \(result\.contentOnly511 && !previous\) continue/);
assert.match(worker,/if \(change\?\.contentOnly511 && !existing\) return null/);
assert.match(worker,/if \(change\?\.contentOnly511 && !existing\) return \{ ok: true, changed: false \}/);
console.log('APP511_CONTENT_ONLY_REAL_SQLITE_PRIVATE_RACE=PASS');
console.log('APP511_EXISTING_ONLY_R2_DELETE_AND_TOMBSTONE_CAS=PASS');
console.log('APP511_CONTENT_ONLY_NO_LEGACY_PUBLICATION_FALLBACK=PASS');


async function testContentProjection511(workerSource) {
  const extract=name=>{let i=workerSource.indexOf('async function '+name+'(');if(i<0)i=workerSource.indexOf('function '+name+'(');assert(i>=0);return workerSource.slice(i,workerSource.indexOf('\n}',i)+2);};
  const item={id:'song',sourceId:'original',sourceType:'music_note',ownerUid:'owner',title:'new',description:'memo',lyrics:'lyric',style:'folk',primaryGenre:'folk',updatedAt:7,shareBundle:null};
  const patch={title:'new',description:'memo',lyrics:'lyric',style:'folk',primaryGenre:'folk',shareBundle:null,updatedAt:7};
  const feed={payload:{data:{items:[item]}}},profile={revision:9,body:{data:{profile:{trackCount:1},items:[item],revision:9}}};
  let writes=0,stateWrites=0,invalidations=0,results=[{ok:true},{ok:true},{ok:true},{ok:true}];
  const helpers=['mergeMusicNotePublicContent511','syncExploreFeedR2OptionPatch043Core044','patchExploreProfileR2Publication043Core044','patchExploreSharedProfilePublication091'].map(extract).join('\n');
  const deps={
    mutateExploreR2Cache052:async(_e,key,transform)=>{const previous=key==='profile'?profile:feed;const next=await transform(previous);if(next){writes++;return {ok:true,changed:true};}return {ok:true,changed:false};},
    exploreFeedR2Key:sort=>sort,getExploreFeedItemId012:o=>o.id,
    sortExploreFeedItems012:items=>items,EXPLORE_R2_FEED_LIMIT:40,
    exploreProfileR2Key:()=> 'profile',validExploreProfileR2Bundle020:b=>Array.isArray(b?.body?.data?.items),
    getProfileTrackId019:o=>o.id,sortProfileTracks019:items=>items,PUBLIC_PROFILE_FIRST_VIEW_LIMIT:40,
    exploreSharedProfileR2Key060:()=> 'shared'
  };
  const actual=new Function(...Object.keys(deps),helpers+'\nreturn {syncExploreFeedR2OptionPatch043Core044,patchExploreProfileR2Publication043Core044,patchExploreSharedProfilePublication091};')(...Object.values(deps));
  const env={PROFILE_MEDIA:{get:async()=>({etag:'p',text:async()=>JSON.stringify(profile)}),put:async()=>{writes++;return {etag:'q'};}}};
  const change={trackId:'song',contentOnly511:true,patch,trackCountDelta:0};
  assert((await actual.syncExploreFeedR2OptionPatch043Core044(env,'song',patch,true)).ok);
  assert((await actual.patchExploreProfileR2Publication043Core044(env,'owner',change)).ok);
  assert((await actual.patchExploreSharedProfilePublication091(env,'owner',change)).ok);
  assert(writes===0,'unchanged R2 writes/revisions');
  await actual.syncExploreFeedR2OptionPatch043Core044(env,'song',{...patch,title:'next'},true);
  await actual.patchExploreProfileR2Publication043Core044(env,'owner',{...change,patch:{...patch,title:'next'}});
  await actual.patchExploreSharedProfilePublication091(env,'owner',{...change,patch:{...patch,title:'next'}});
  assert(writes===4,'actual changes retained');
  const run=new Function('mapTrackRow','exploreSharedTrackCardKey062','publicationStateKey429','patchExistingPublicObject511','patchMusicNoteContentCatalog511','syncExploreFeedR2OptionPatch043Core044','syncExploreSharedFeedTargeted069','patchExploreProfileR2Publication043Core044','patchExploreSharedProfilePublication091','mergeMusicNotePublicContent511','invalidatePublicationProfileCaches017',extract('patchMusicNotePublicProjections511')+'\nreturn patchMusicNotePublicProjections511;')(
    ()=>item,()=> 'card',()=> 'state',async(_b,key,fn)=>{if(key==='state'){stateWrites++;return {value:fn({trackId:'song',ownerUid:'owner',status:'public',card:item}),changed:false};}return {value:fn({trackId:'song',card:item}),changed:false};},async()=>{},async()=>results[0],async()=>results[1],async()=>results[2],async()=>results[3],(existing,p)=>({...existing,...p}),async()=>{invalidations++;}
  );
  for(const bad of [{ok:false},{ok:true,repairNeeded:true},{ok:true,results:[{ok:true,skippedNewerState:true}]},{ok:true,results:[{ok:false}]}]){
    for(let i=0;i<4;i++){
      results=[{ok:true},{ok:true},{ok:true},{ok:true}];results[i]=bad;
      assert(await run({},env,{id:'song',owner_uid:'owner',source_id:'original'})===null,'false ACK');
    }
  }
  assert(stateWrites===0&&invalidations===0,'partial failure finalized');
  results=[{ok:true},{ok:true},{ok:true},{ok:true}];
  assert((await run({},env,{id:'song',owner_uid:'owner',source_id:'original'})).card.id==='song','healthy projection');
  assert(stateWrites===1&&invalidations===1,'healthy finalize');
}
await testContentProjection511(worker);
console.log('APP511_PARTIAL_PROJECTION_HOLD_AND_UNCHANGED_R2_ZERO_WRITES=PASS');

// Run the materialized catalog writer and the same DO serialization used by
// the entry point. Only storage and the already-committed track row are faked.
const catalogStart = worker.indexOf('const EXPLORE_R2_CATALOG_SCHEMA_066');
const catalogEnd = worker.indexOf('async function syncExploreCatalogTrack066(', catalogStart);
const catalog = new Function('readPublicShareBundle015', worker.slice(catalogStart, catalogEnd) +
  '\nreturn {createTrackCatalogDriver103, catalogMarkerKeys066, catalogMetaKey066};')(() => null);
const makeCatalog = () => {
  const objects = new Map();
  const storageRows = new Map();
  let alarm = null, revision = 0;
  const effects = {gets: 0, puts: 0, deletes: 0, canonicalReads: 0, doWrites: 0};
  const faults = {beforeDelete: null, beforePut: null, beforeRead: null};
  const bucket = {
    async get(key) {
      effects.gets++;
      const object = objects.get(key);
      return object ? {...object, text: async () => object.raw} : null;
    },
    async put(key, raw, options) {
      effects.puts++;
      await faults.beforePut?.(key);
      const previous = objects.get(key);
      if (options.onlyIf?.etagMatches && previous?.etag !== options.onlyIf.etagMatches) return null;
      if (options.onlyIf?.etagDoesNotMatch === '*' && previous) return null;
      const etag = String(++revision);
      objects.set(key, {raw, etag});
      return {etag};
    },
    async delete(keys) {
      effects.deletes++;
      await faults.beforeDelete?.(keys);
      keys.forEach(key => objects.delete(key));
    },
  };
  const storage = {
    async get(key) { return structuredClone(storageRows.get(key)); },
    async deleteAll() { effects.doWrites++; storageRows.clear(); alarm = null; },
    async setAlarm(at) { alarm = at; },
    async transaction(callback) {
      await callback({
        async put(key, value) { effects.doWrites++; storageRows.set(key, structuredClone(value)); },
        async setAlarm(at) { alarm = at; },
      });
    },
  };
  const row = {id, owner_uid: 'owner', title: 'alpha', primary_genre: 'folk',
    published_at: 10, like_count: 0, like_updated_at: 20, profile_pinned: 0, is_public: 1, status: 'published'};
  const catalogEnv = {PROFILE_MEDIA: bucket, DB: {prepare(sql) {
    assert.match(sql, /FROM tracks t LEFT JOIN track_stats s ON s.track_id=t.id WHERE t.id=\?/);
    return {bind(trackId) {
      assert.equal(trackId, id);
      return {async first() {
        effects.canonicalReads++;
        await faults.beforeRead?.();
        return {...row};
      }};
    }};
  }}};
  const driver = catalog.createTrackCatalogDriver103(catalogEnv);
  const lockBody = entry.slice(entry.indexOf('  runTrackCatalog103('),
    entry.indexOf('  // One global durable curated repair journal'));
  const newOwner = () => {
    const executor = new Function('runTrackCatalogMutation103', 'baseWorker',
      'return {' + lockBody + '};')(runTrackCatalogMutation103, catalog);
    return {...executor, ctx: {storage, waitUntil() {}}, env: catalogEnv};
  };
  const metaKey = catalog.catalogMetaKey066(id);
  const meta = () => JSON.parse(objects.get(metaKey).raw);
  const markerKeys = () => [...objects.keys()].filter(key => key !== metaKey).sort();
  const assertSettled = () => {
    assert.deepEqual(markerKeys(), meta().markerKeys);
    assert.equal(storageRows.size, 0);
    assert.equal(alarm, null);
  };
  return {driver, storage, storageRows, faults, effects, row, meta, metaKey, assertSettled, newOwner, alarmAt:()=>alarm};
};

const journal = makeCatalog();
let owner = journal.newOwner();
await owner.runTrackCatalog103(id);
journal.row.title = 'beta';
journal.faults.beforeDelete = () => { throw Error('R2 delete unavailable'); };
await assert.rejects(owner.runTrackCatalog103(id), /R2 delete unavailable/);
assert.equal(journal.storageRows.size, 1);
assert.equal(journal.meta().track.title, 'alpha');
const parkedJournal=structuredClone([...journal.storageRows]);
const parkedEffects={...journal.effects};
const oldAlarm=journal.alarmAt();
assert.equal(await parkTrackCatalogMutation103(journal.storage, oldAlarm),true);
assert.equal(journal.alarmAt(),oldAlarm+15*60_000);
assert.deepEqual([...journal.storageRows],parkedJournal);
assert.deepEqual(journal.effects,parkedEffects);
journal.faults.beforeDelete = null;
owner = journal.newOwner(); // Restart with only the same durable storage.
await owner.runTrackCatalog103();
assert.equal(journal.meta().track.title, 'beta');
journal.assertSettled();

// Delete succeeds, metadata commit fails, and the current title reuses an old
// key. Recovery must recreate that exact key even though meta still lists it.
journal.row.title = 'gamma';
journal.faults.beforePut = key => {
  if (key === journal.metaKey) throw Error('R2 metadata unavailable');
};
await assert.rejects(owner.runTrackCatalog103(id), /R2 metadata unavailable/);
journal.row.title = 'beta';
journal.faults.beforePut = null;
await journal.newOwner().runTrackCatalog103();
assert.equal(journal.meta().track.title, 'beta');
journal.assertSettled();

let releaseDelete, beganDelete;
const blocked = new Promise(resolve => { releaseDelete = resolve; });
const entered = new Promise(resolve => { beganDelete = resolve; });
journal.row.title = 'delta';
journal.faults.beforeDelete = async () => {
  journal.faults.beforeDelete = null;
  beganDelete();
  await blocked;
};
const edit = owner.runTrackCatalog103(id);
await entered;
journal.row.is_public = 0;
const hiding = owner.runTrackCatalog103(id);
const readsBeforeRelease = journal.effects.canonicalReads;
await Promise.resolve();
assert.equal(journal.effects.canonicalReads, readsBeforeRelease, 'private waits for the in-flight marker delete');
releaseDelete();
await Promise.all([edit, hiding]);
assert.equal(journal.meta().public, false);
journal.assertSettled();

// A delayed unlike notification cannot restore a private track. A real
// republish and pin/count changes then share one catalog and exact marker set.
journal.row.like_count = 3;
await owner.runTrackCatalog103(id);
assert.equal(journal.meta().public, false);
journal.row.is_public = 1;
journal.row.title = 'beta';
journal.row.profile_pinned = 1;
await owner.runTrackCatalog103(id);
assert.equal(journal.meta().track.likeCount, 3);
assert.equal(journal.meta().track.profilePinned, true);
journal.assertSettled();
const noOpWrites = {...journal.effects};
await owner.runTrackCatalog103(id);
for (const key of ['puts', 'deletes', 'doWrites']) assert.equal(journal.effects[key], noOpWrites[key]);

journal.row.like_count = 4;
journal.faults.beforeRead = () => { throw Error('canonical read unavailable'); };
await assert.rejects(owner.runTrackCatalog103(id), /canonical read unavailable/);
assert.equal(journal.storageRows.size, 1);
journal.faults.beforeRead = null;
await journal.newOwner().runTrackCatalog103();
assert.equal(journal.meta().track.likeCount, 4);
journal.assertSettled();

journal.row.is_public = 0;
journal.faults.beforeDelete = () => { throw Error('private cleanup unavailable'); };
await assert.rejects(owner.runTrackCatalog103(id), /private cleanup unavailable/);
assert.equal(journal.meta().public, false, 'hide immediately even during marker cleanup trouble');
journal.row.is_public = 1;
journal.faults.beforeDelete = null;
await journal.newOwner().runTrackCatalog103();
assert.equal(journal.meta().public, true);
journal.assertSettled();

journal.row.like_count = 5;
journal.row.like_updated_at = 25;
const beforeRankRead = journal.effects.canonicalReads;
await owner.runTrackCatalog103(id, {before: 4, count: 5, updatedAt: 25});
assert.equal(journal.effects.canonicalReads, beforeRankRead, '448 reuses the exact public count on a matching version');
assert.equal(journal.meta().track.likeCount, 5);
journal.row.like_count = 7;
journal.row.like_updated_at = 27;
await owner.runTrackCatalog103(id, {before: 4, count: 6, updatedAt: 26});
assert.equal(journal.effects.canonicalReads, beforeRankRead + 1, 'a conflicting rank request reads only this track');
assert.equal(journal.meta().track.likeCount, 7, 'a stale request cannot move the rank backwards');
journal.assertSettled();
journal.row.like_updated_at = 29;
await owner.runTrackCatalog103(id, {before: 8, count: 7, updatedAt: 29});
assert.equal(journal.meta().likeUpdatedAt, 29, 'a count that returned to the indexed value still fences the earlier move');
await owner.runTrackCatalog103(id, {before: 7, count: 8, updatedAt: 28});
assert.equal(journal.meta().track.likeCount, 7);
journal.assertSettled();
console.log('APP511_SHARED_CATALOG_ORDER_AND_DURABLE_EXACT_KEY_RECOVERY=PASS');

const triggerStart = worker.indexOf('async function patchMusicNoteContentCatalog511(');
const triggerEnd = worker.indexOf('async function patchMusicNotePublicProjections511(', triggerStart);
const contentCatalog = new Function('readPublicShareBundle015',
  worker.slice(catalogStart, catalogEnd) + worker.slice(triggerStart, triggerEnd) +
  '\nreturn patchMusicNoteContentCatalog511;')(() => null);
const matching = journal.meta();
let probeReads = 0, requests = 0, responseStatus = 204;
const triggerEnv = {
  SORIDRAW_R2_CATALOG_V1: '1',
  SORIDRAW_CATALOG_ALL_WRITERS_READY_103: '1',
  PROFILE_MEDIA: {async get() {
    probeReads++;
    return {text: async () => JSON.stringify(matching)};
  }},
  EXPLORE_CATALOG_WRITER_103: {
    idFromName(name) { assert.equal(name, 'track-catalog-103:' + id); return name; },
    get() { return {async fetch(url, init) {
      assert.equal(url, 'https://soridraw.internal/track-catalog-103');
      assert.equal(init.body, id);
      requests++;
      return new Response(null, {status: responseStatus});
    }}; },
  },
};
const matchingCard = {id, ownerUid: 'owner', title: matching.track.title, primaryGenre: 'folk'};
await contentCatalog(triggerEnv, matchingCard, false);
assert.equal(probeReads, 1, 'unchanged settlement reuses its existing catalog read');
assert.equal(requests, 0, 'unchanged settlement must not contact the DO');

responseStatus = 202;
await assert.rejects(contentCatalog(triggerEnv, {...matchingCard, title: 'epsilon'}, true),
  /TRACK_CATALOG_MUTATION_PENDING/);
assert.equal(probeReads, 1, 'known changes skip the old preflight read');
assert.equal(requests, 1);

triggerEnv.SORIDRAW_CATALOG_ALL_WRITERS_READY_103 = '0';
await assert.rejects(contentCatalog(triggerEnv, {...matchingCard, title: 'epsilon'}, true),
  /TRACK_CATALOG_WRITER_CUTOVER_REQUIRED/);
assert.equal(requests, 1, 'mixed-version gate prevents direct content writes');
console.log('APP511_CATALOG_NOOP_COST_AND_MIXED_WRITER_FENCE=PASS');
