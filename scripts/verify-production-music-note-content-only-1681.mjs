import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const candidatePath=process.env.SORIDRAW_PRODUCTION_CANDIDATE;
assert(candidatePath,'SORIDRAW_PRODUCTION_CANDIDATE_REQUIRED');
const worker=fs.readFileSync(candidatePath,'utf8');
const candidateHash=(await import('node:crypto')).createHash('sha256').update(worker).digest('hex');
assert.equal(candidateHash,'fa4f54a06ea42f2d9dfeadba19030ba8ee006505a703cae4a7849ed5758b5d5a');
const block=(start,end)=>{const i=worker.indexOf(start);const j=worker.indexOf(end,i+start.length);assert(i>=0&&j>i,`${start}..${end}`);return worker.slice(i,j)};
function extractFn(name){
  let i=worker.indexOf('async function '+name+'('); if(i<0)i=worker.indexOf('function '+name+'('); assert(i>=0,name);
  const brace=worker.indexOf('{',i); let depth=0, quote=null, esc=false;
  for(let j=brace;j<worker.length;j++){const ch=worker[j];if(quote){if(esc)esc=false;else if(ch==='\\')esc=true;else if(ch===quote)quote=null;continue;}if(ch==='\"'||ch==="'"||ch==='`'){quote=ch;continue;}if(ch==='{')depth++;else if(ch==='}'&&--depth===0)return worker.slice(i,j+1);}
  throw Error('unterminated '+name);
}
const helpers=[extractFn('isPublicMusicNoteContentRow511'),extractFn('catalogOwnerFieldsChanged103')].join('\n');
const handlerSource=extractFn('handleMusicNotePublicationContent511');

const db=new DatabaseSync(':memory:');
db.exec("CREATE TABLE tracks(id TEXT PRIMARY KEY,owner_uid TEXT,source_type TEXT,source_id TEXT,is_public INTEGER,status TEXT,updated_at INTEGER,title TEXT,description TEXT,lyrics TEXT,style TEXT,prompt TEXT,search_text TEXT,share_schema_version INTEGER,share_payload_json TEXT,primary_genre TEXT,allow_next_song_apply INTEGER,allow_follower_save INTEGER,profile_pinned INTEGER,published_at INTEGER)");
const id='music_note_owner_song';
const insert=db.prepare('INSERT INTO tracks VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
const seed=(pub=1)=>{db.exec('DELETE FROM tracks');insert.run(id,'owner','music_note','song',pub,'published',5,'old','memo','old lyric','folk','old prompt','old search',1,'{}','folk',0,1,0,1)};
const row=()=>db.prepare('SELECT * FROM tracks WHERE id=?').get(id);
const mapTrackRow=r=>({id:r?.id,ownerUid:r?.owner_uid,title:r?.title,primaryGenre:r?.primary_genre,profilePinned:Number(r?.profile_pinned||0)===1,updatedAt:Number(r?.updated_at||0)});
const catalogGenreFromCard066=x=>String(x?.primaryGenre||'').trim().toLowerCase();
let sourceMode='lyrics';
const resolvePublicationSource=async()=>({id,sourceType:'music_note',sourceId:'song',title:sourceMode==='title'?'new title':'old',description:'memo',lyrics:'new lyric',style:'folk',prompt:'old prompt',searchText:'old search',shareSchemaVersion:1,sharePayloadJson:'{}'});
let writes=0,projections=0,beforeUpdate=null,privateAfterUpdate=false,catalogEnabled=true;
const env={DB:{prepare(sql){return {bind(...args){return {async first(){beforeUpdate?.();const got=db.prepare(sql).get(...args);if(got)writes++;if(privateAfterUpdate)db.prepare('UPDATE tracks SET is_public=0 WHERE id=?').run(id);return got;}}}}}},PROFILE_MEDIA:{}};
const deps={
 requireExploreAuth:async()=>({uid:'owner'}),readJsonBody:async()=>({sourceType:'music_note',sourceId:'song'}),
 publicationReadState016:async(_env,uid,trackId)=>db.prepare('SELECT * FROM tracks WHERE id=? AND owner_uid=?').get(trackId,uid),
 resolvePublicationSource,publicationPrimaryGenre016:()=> 'folk',
 json:(payload,status)=>({payload,status}),throwApi:(code,message,status)=>{throw Object.assign(new Error(message),{code,status});},
 isExploreR2CatalogEnabled066:()=>catalogEnabled,mapTrackRow,catalogGenreFromCard066,
 readPublicationState429:async()=>null,publishPublicationInvalidation431:async()=>{},console,
 patchMusicNotePublicProjections511:async(_req,_env,current)=>{projections++;return {card:{id:current.id,updatedAt:Number(current.updated_at)},state:null};},
};
const handler=new Function(...Object.keys(deps),helpers+'\n'+handlerSource+'\nreturn handleMusicNotePublicationContent511;')(...Object.values(deps));
const run=()=>handler({},env,{});

// private before source resolution => W0
seed(0);sourceMode='lyrics';catalogEnabled=true;assert.equal((await run()).payload.data.outcome,'not-public');assert.equal(writes,0);assert.equal(projections,0);
// lyrics-only => exact one D1 write, no visibility/share mutation
seed();writes=0;projections=0;assert.equal((await run()).payload.data.outcome,'updated');assert.equal(writes,1);assert.equal(projections,1);assert.equal(row().lyrics,'new lyric');assert.equal(row().is_public,1);assert.equal(row().allow_next_song_apply,0);assert.equal(row().allow_follower_save,1);assert.equal(row().title,'old');
// unchanged => W0
assert.equal((await run()).payload.data.outcome,'unchanged');assert.equal(writes,1);
// title changes while catalog writer isn't installed => fail closed before D1
seed();writes=0;projections=0;sourceMode='title';await assert.rejects(run(),e=>e.code==='TRACK_CATALOG_WRITER_CUTOVER_REQUIRED'&&e.status===503);assert.equal(writes,0);assert.equal(projections,0);assert.equal(row().title,'old');
sourceMode='lyrics';
// public->private race before UPDATE => not-public and W0
seed();writes=0;projections=0;beforeUpdate=()=>{db.prepare('UPDATE tracks SET is_public=0,updated_at=6 WHERE id=?').run(id);beforeUpdate=null};assert.equal((await run()).payload.data.outcome,'not-public');assert.equal(writes,0);assert.equal(projections,0);assert.equal(row().title,'old');
// optimistic version conflict while still public => 409, W0 for candidate request
seed();writes=0;projections=0;beforeUpdate=()=>{db.prepare('UPDATE tracks SET allow_next_song_apply=1,updated_at=6 WHERE id=?').run(id);beforeUpdate=null};await assert.rejects(run(),e=>e.code==='PUBLICATION_CONTENT_CONFLICT');assert.equal(writes,0);assert.equal(projections,0);assert.equal(row().allow_next_song_apply,1);
// becomes private immediately after update => no derived projection
seed();writes=0;projections=0;privateAfterUpdate=true;assert.equal((await run()).payload.data.outcome,'not-public');assert.equal(writes,1);assert.equal(projections,0);privateAfterUpdate=false;

// Actual existing-object CAS: deletion/private tombstone cannot be resurrected.
const casSource=extractFn('patchExistingPublicObject511');
const cas=new Function(casSource+'\nreturn patchExistingPublicObject511;')();
let stored={etag:'a',body:{status:'public',card:{title:'old'}}},puts=0,inject=null;
const bucket={async get(){const cur=stored;return cur&&{etag:cur.etag,customMetadata:{},text:async()=>JSON.stringify(cur.body)}},async put(_k,raw,opt){puts++;if(inject){const f=inject;inject=null;f()}if(!stored||opt.onlyIf.etagMatches!==stored.etag)return null;stored={etag:String(puts),body:JSON.parse(raw)};return {etag:stored.etag}}};
const transform=x=>x.status==='public'?{...x,card:{title:'new'}}:null;
inject=()=>{stored=null};assert.equal(await cas(bucket,'k',transform),null);assert.equal(stored,null);
stored={etag:'b',body:{status:'public',card:{title:'old'}}};inject=()=>{stored={etag:'private',body:{status:'private'}}};assert.equal(await cas(bucket,'k',transform),null);assert.equal(stored.body.status,'private');
stored={etag:'c',body:{status:'public',card:{title:'old'}}};assert.equal((await cas(bucket,'k',transform)).value.card.title,'new');

// Projection ACK requires all four derived projections and exact public state.
const projSource=extractFn('patchMusicNotePublicProjections511');
let downstream=[{ok:true},{ok:true},{ok:true},{ok:true}],stateWrites=0,invalidations=0;
const projDeps={
 mapTrackRow:r=>({id:r.id,ownerUid:r.owner_uid,sourceType:'music_note',sourceId:r.source_id,title:r.title,description:r.description,lyrics:r.lyrics,style:r.style,primaryGenre:r.primary_genre,shareBundle:null,updatedAt:r.updated_at}),
 patchMusicNoteContentCatalog511:async()=>{},exploreSharedTrackCardKey062:()=> 'card',publicationStateKey429:()=> 'state',
 patchExistingPublicObject511:async(_b,key,fn)=>{if(key==='state'){stateWrites++;const value=fn({trackId:id,ownerUid:'owner',status:'public',card:{id,updatedAt:5}});return value?{value,changed:false}:null}const value=fn({trackId:id,card:{id,ownerUid:'owner',sourceType:'music_note',sourceId:'song',updatedAt:5}});return value?{value,changed:false}:null},
 mergeMusicNotePublicContent511:(a,p)=>({...a,...p}),syncExploreFeedR2OptionPatch043Core044:async()=>downstream[0],syncExploreSharedFeedTargeted069:async()=>downstream[1],patchExploreProfileR2Publication043Core044:async()=>downstream[2],patchExploreSharedProfilePublication091:async()=>downstream[3],invalidatePublicationProfileCaches017:async()=>{invalidations++}
};
const projection=new Function(...Object.keys(projDeps),projSource+'\nreturn patchMusicNotePublicProjections511;')(...Object.values(projDeps));
const projRow={id,owner_uid:'owner',source_id:'song',title:'old',description:'memo',lyrics:'new lyric',style:'folk',primary_genre:'folk',updated_at:5};
for(let i=0;i<4;i++){downstream=[{ok:true},{ok:true},{ok:true},{ok:true}];downstream[i]={ok:false,repairNeeded:true};stateWrites=0;invalidations=0;assert.equal(await projection({}, {PROFILE_MEDIA:{}}, projRow),null);assert.equal(stateWrites,0);assert.equal(invalidations,0)}
downstream=[{ok:true},{ok:true},{ok:true},{ok:true}];stateWrites=0;invalidations=0;assert((await projection({}, {PROFILE_MEDIA:{}}, projRow))?.card);assert.equal(stateWrites,1);assert.equal(invalidations,1);

// Wrapper/static route contract: no fallback publication, not-public result excluded from curated mutation.
assert.match(worker,/url\.pathname === "\/v1\/music-note-publication-content" && request\.method === "POST"/);
assert.match(worker,/results=results\.filter\(item=>!\(item\?\.contentOnly511&&item\.status==='private'\)\)/);
assert.match(worker,/if \(result\.contentOnly511 && !previous\) continue/);
assert.match(worker,/if\(isContentOnly511\)return Response\.json\(\{ok:false,error:\{code:'PUBLICATION_CONTENT_PROJECTION_PENDING'/);

console.log('PROD_CONTENT_ONLY_LYRICS_W1_UNCHANGED_W0=PASS');
console.log('PROD_CONTENT_ONLY_INDEX_CHANGE_FAILS_BEFORE_D1=PASS');
console.log('PROD_CONTENT_ONLY_PRIVATE_AND_VERSION_RACE=PASS');
console.log('PROD_CONTENT_ONLY_R2_DELETE_TOMBSTONE_CAS=PASS');
console.log('PROD_CONTENT_ONLY_PARTIAL_PROJECTION_NO_ACK=PASS');
console.log('PROD_CONTENT_ONLY_WRAPPER_NO_PRIVATE_REINSERT=PASS');
