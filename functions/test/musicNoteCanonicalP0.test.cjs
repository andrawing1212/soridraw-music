const assert=require('node:assert/strict');
const {test}=require('node:test');
const {createMusicNotePrivateLyricSaveP0,prepareMusicNoteCanonicalPatchP0}=require('../lib/musicNotePrivateLyricSaveP0.js');
const {musicNoteLyricFingerprint}=require('../lib/musicNoteCanonicalHistoryP0.js');
const song={uid:'owner',lyrics:{korean:'old',english:'keep'},koreanTitle:'이전 제목',updatedAtMs:100,appliedKeywords:{genre:['folk'],mood:['calm']}};
const patch={lyrics:{korean:'new'},koreanTitle:'새 제목',appliedKeywords:{lyricLanguages:['ko','en']}};
const resolve=()=> 'Indie Folk';
function setup(overrides={}){
 const state={song:structuredClone(song),gate:{uid:'owner',sourceId:'song',epoch:0,visibility:'private',allWritersVerified:true},writes:0,...overrides};
 const db={collection:n=>({doc:()=>n}),runTransaction:async fn=>fn({get:async n=>({data:()=>structuredClone(n==='favorites'?state.song:state.gate)}),update:(_,v)=>{state.writes++;Object.assign(state.song,v)},set:(_,v)=>{state.writes++;state.gate=v}})};
 const handler=createMusicNotePrivateLyricSaveP0({db,auth:{verifyIdToken:async(t,revoked)=>{assert.equal(revoked,true);if(t!=='ok')throw Error('auth');return {uid:'owner'}}},admission:async()=>true,getResolvedGenre:resolve,now:()=>101});
 const req={action:'save',sourceId:'song',operationId:'op123',expectedEpoch:0,expectedFingerprint:musicNoteLyricFingerprint(song),patch};
 return {state,handler,req};
}
test('canonical merge keeps untouched lyric and keywords, rebuilds title and genre tokens',()=>{
 const v=prepareMusicNoteCanonicalPatchP0(song,patch,resolve,()=>99);
 assert.equal(v.lyrics.english,'keep');assert.equal(v.lyrics.korean,'new');assert.deepEqual(v.appliedKeywords.mood,['calm']);assert.equal(v.updatedAtMs,101);assert(v.searchTokens.includes('새 제목'));assert(v.searchTokens.includes('indie folk'));assert(!v.searchTokens.includes('new'));assert(v.searchTokens.length<=120);
});
test('commit and exact replay write only once',async()=>{const {state,handler,req}=setup();const ack=await handler('Bearer ok',req);assert.equal(ack.epoch,1);assert.equal(state.writes,2);const replay=await handler('Bearer ok',req);assert.equal(replay.replayed,true);assert.deepEqual(replay.committedUpdates,ack.committedUpdates);assert.equal(state.writes,2);await assert.rejects(handler('Bearer ok',{...req,patch:{lyrics:{korean:'different'}}}),/FENCE_REPLAY_MISMATCH/);assert.equal(state.writes,2)});
test('invalid auth, stale fingerprint and epoch rejected without writes',async()=>{const {state,handler,req}=setup();await assert.rejects(handler('Bearer bad',req),/FENCE_AUTH_REQUIRED/);await assert.rejects(handler('Bearer ok',{...req,expectedEpoch:1}),/FENCE_LYRIC_CONFLICT/);await assert.rejects(handler('Bearer ok',{...req,expectedFingerprint:'stale'}),/FENCE_LYRIC_CONFLICT/);assert.equal(state.writes,0)});
test('public and pending gate reject writes',async()=>{for(const change of [{visibility:'public'},{pending:{id:'x'}}]){const {state,handler,req}=setup({gate:{uid:'owner',sourceId:'song',epoch:0,visibility:'private',allWritersVerified:true,...change}});await assert.rejects(handler('Bearer ok',req),/FENCE_NOT_PRIVATE/);assert.equal(state.writes,0)}});
test('history preserves old entries and rejects reused ID with changed content',()=>{const e={id:'one',at:1,lang:'ko',text:'old',title:'old'};const n={id:'two',at:2,lang:'ko',text:'new',title:'new'};const original={...song,lyricGenerationHistoryV1:{ko:{entries:[e],selectedId:'one'}}};const updates=prepareMusicNoteCanonicalPatchP0(original,{...patch,lyricGenerationHistoryV1:{ko:{entries:[n],selectedId:'two'}}},resolve,()=>101);assert.deepEqual(updates.lyricGenerationHistoryV1.ko.entries,[e,n]);assert.throws(()=>prepareMusicNoteCanonicalPatchP0(original,{...patch,lyricGenerationHistoryV1:{ko:{entries:[{...e,text:'bad'}],selectedId:'one'}}},resolve),/lyric-history-id-conflict/)});
