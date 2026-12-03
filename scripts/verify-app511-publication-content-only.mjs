import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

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
