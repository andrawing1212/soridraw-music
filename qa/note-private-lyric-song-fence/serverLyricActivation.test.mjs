// Isolated end-to-end check of the activation candidate (no deploy, no emulator, no network
// beyond 127.0.0.1, no credentials):
//   real client transport (src/services/musicNoteFenceCandidate.ts)
//     -> real Firebase HTTP wrapper -> real SaveP0 handler -> Firestore double
//   real server admission (functions/src/musicNotePrivateLyricAdmissionP0.ts) -> fake Explore track route
// Harness pattern reused from #1882 serverChain.test.mjs (Admin SDK transaction semantics:
// reads-before-writes, optimistic conflict detection and callback retry).
// Requires `npm ci` in functions/. Run: node --test qa/note-private-lyric-song-fence/serverLyricActivation.test.mjs
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createRequire,register} from 'node:module';
import {fileURLToPath} from 'node:url';
register('./tsResolveHook.mjs',import.meta.url);
const root=new URL('../../',import.meta.url);
const fn=p=>new URL('functions/src/'+p,root).href;
const {createMusicNotePrivateLyricHttpP0}=await import(fn('musicNotePrivateLyricHttpP0.ts'));
const {createMusicNotePrivateLyricAdmissionP0,MUSIC_NOTE_EXPLORE_API_PRODUCTION}=await import(fn('musicNotePrivateLyricAdmissionP0.ts'));
const {LAZY_GATE_ADMISSION}=await import(fn('musicNotePrivateLyricSaveP0.ts'));
const {musicNoteLyricFingerprint}=await import(fn('musicNoteCanonicalHistoryP0.ts'));
const client=await import(new URL('src/services/musicNoteFenceCandidate.ts',root).href);
const express=createRequire(fileURLToPath(new URL('functions/package.json',root)))('express');

const SONG='favorites/song',GATE='_musicNoteSongFences/song';
const T0=1700000000000;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const clone=v=>structuredClone(v);
const noUndefined=(v,path='')=>{
  if(v===undefined)throw Error('Firestore rejects undefined at '+path);
  if(v&&typeof v==='object')for(const [k,x] of Object.entries(v))noUndefined(x,path+'/'+k);
};
const baseSong=()=>({uid:'owner',saved:true,title:'Song',prompt:'p',koreanTitle:'가나다',englishTitle:'Title',
  lyrics:{korean:'old',english:'old en'},appliedKeywords:{genre:'ballad'},updatedAtMs:T0,
  favoriteColorTag:'yellow',folderId:'f1',isLocked:false,soridrawSongId:'sd_1',createdAtMs:T0-5});

function createFirestoreDouble(){
  const data=new Map(),version=new Map();
  const s={data,songWrites:0,gateWrites:0,reads:0,retries:0,barrier:null};
  const ver=k=>version.get(k)||0;
  s.reset=(song=baseSong(),gate)=>{
    data.clear();version.clear();Object.assign(s,{songWrites:0,gateWrites:0,reads:0,retries:0,barrier:null});
    if(song)data.set(SONG,song);if(gate)data.set(GATE,gate);
  };
  s.db={
    collection:name=>({doc:id=>name+'/'+id}),
    async runTransaction(work){
      for(let attempt=0;attempt<6;attempt++){
        const reads=new Map(),staged=new Map();let snap=null;
        const tx={
          async get(key){
            if(staged.size)throw Error('Firestore requires all reads before writes');
            s.reads++;
            if(!snap&&s.barrier){const b=s.barrier;if(++b.count>=b.n)b.release();await Promise.race([b.promise,sleep(2000).then(()=>{throw Error('barrier timeout');})]);}
            snap??={data:new Map(data),version:new Map(version)};
            reads.set(key,snap.version.get(key)||0);
            const v=snap.data.get(key);return {exists:v!==undefined,data:()=>v===undefined?undefined:clone(v)};
          },
          set(key,v){noUndefined(v,key);staged.set(key,clone(v));},
          update(key,v){noUndefined(v,key);const b=staged.get(key)??data.get(key);if(!b)throw Error('NOT_FOUND '+key);staged.set(key,{...b,...clone(v)});},
        };
        const result=await work(tx);
        if([...reads].every(([k,v])=>ver(k)===v)){
          for(const [k,v] of staged){data.set(k,v);version.set(k,ver(k)+1);if(k===SONG)s.songWrites++;if(k===GATE)s.gateWrites++;}
          return result;
        }
        s.retries++;
      }
      throw Error('ABORTED');
    },
  };
  s.reset();
  return s;
}
function listen(handler){
  const app=express();
  app.use((req,res,next)=>{const c=[];req.on('data',x=>c.push(x));req.on('end',()=>{req.rawBody=Buffer.concat(c);next();});});
  app.all('/',handler);
  return new Promise(r=>{const server=http.createServer(app).listen(0,'127.0.0.1',()=>r({server,url:'http://127.0.0.1:'+server.address().port+'/'}));});
}

// Fake Explore track route: the only network dependency of admission.
const explore={public:new Set(),down:false,calls:[]};
const exploreFetch=async(url,init)=>{
  explore.calls.push({url,init});
  if(explore.down)throw Error('network');
  const id=decodeURIComponent(new URL(url).pathname.split('/').pop());
  if(explore.public.has(id))return {status:200,json:async()=>({ok:true,data:{track:{id}}})};
  return {status:404,json:async()=>({ok:false,code:'NOT_FOUND',message:'x'})};
};
const admission=createMusicNotePrivateLyricAdmissionP0({fetchImpl:exploreFetch});

const fs=createFirestoreDouble();
const auth={async verifyIdToken(token,revoked){assert.equal(revoked,true);if(token==='token-owner')return {uid:'owner'};if(token==='token-other')return {uid:'other'};throw Error('invalid');}};
const state={enabled:true};
const userFn=createMusicNotePrivateLyricHttpP0({get enabled(){return state.enabled;},admission,getResolvedGenre:s=>String(s.appliedKeywords?.genre||''),services:()=>({db:fs.db,auth})});
let srv;
before(async()=>{srv=await listen(userFn);});
after(()=>srv.server.close());

const userOf=(uid,token)=>({uid,getIdToken:async()=>token});
const owner=userOf('owner','token-owner');
const transportFor=(user)=>client.createMusicNoteFenceHttpTransport({endpoint:'https://qa.invalid/save',currentUid:()=>user.uid,
  fetchImpl:(url,init)=>{assert.equal(url,'https://qa.invalid/save');const {signal,...rest}=init;return fetch(srv.url,rest);}});
const fresh=(song,gate)=>{fs.reset(song,gate);explore.public.clear();explore.down=false;explore.calls=[];state.enabled=true;};
const save=(operationId,expectedEpoch,patch={lyrics:{korean:'new'}},user=owner)=>
  client.savePrivateMusicNoteFence(user,'song',musicNoteLyricFingerprint(fs.data.get(SONG)),patch,{operationId,expectedEpoch},transportFor(user));
const eligibility=(user=owner)=>client.readPrivateMusicNoteFenceEpoch(user,'song',transportFor(user));
const rejectionOf=async p=>{try{await p;}catch(e){return {message:e.message,code:e.fenceCode,definite:client.isMusicNoteFenceDefiniteRejection(e)};}return null;};

test('admission: exact production route, 404 NOT_FOUND only, fails closed otherwise',async()=>{
  explore.calls=[];explore.public.clear();explore.down=false;
  assert.equal(await admission('owner','song'),true);
  assert.equal(explore.calls[0].url,MUSIC_NOTE_EXPLORE_API_PRODUCTION+'/v1/tracks/'+encodeURIComponent('music_note_owner_song'));
  assert.equal(explore.calls[0].init.redirect,'error');assert.equal(explore.calls[0].init.cache,'no-store');assert.equal(explore.calls[0].init.method,'GET');
  assert.equal(Object.hasOwn(explore.calls[0].init.headers,'authorization'),false,'no user credential is forwarded');
  explore.public.add('music_note_owner_song');assert.equal(await admission('owner','song'),false);
  explore.public.clear();explore.down=true;assert.equal(await admission('owner','song'),false);explore.down=false;
  const variants=[{status:500,json:async()=>({})},{status:404,json:async()=>({ok:false,code:'OTHER'})},{status:404,json:async()=>{throw Error('bad json');}},{status:302,json:async()=>({})}];
  for(const v of variants)assert.equal(await createMusicNotePrivateLyricAdmissionP0({fetchImpl:async()=>v})('owner','song'),false);
  const stalled=createMusicNotePrivateLyricAdmissionP0({timeoutMs:500,fetchImpl:(u,init)=>new Promise((_,rej)=>init.signal.addEventListener('abort',()=>rej(Error('aborted'))))});
  assert.equal(await stalled('owner','song'),false);
  let calls=0;const counting=createMusicNotePrivateLyricAdmissionP0({fetchImpl:async()=>{calls++;return variants[0];}});
  for(const [u,s] of [['','song'],['owner',''],['owner','a/b'],['owner','..'],['o/x','song']])assert.equal(await counting(u,s),false);
  assert.equal(calls,0,'malformed identity never reaches the network');
  for(const bad of ['http://x.invalid','https://u:p@x.invalid','https://x.invalid/path','https://x.invalid?q=1'])
    assert.throws(()=>createMusicNotePrivateLyricAdmissionP0({apiBase:bad,fetchImpl:exploreFetch}),/admission-config/);
});

test('lazy gate: eligibility never writes; first save creates the gate in the same transaction',async()=>{
  fresh();
  assert.equal(await eligibility(),0);
  assert.equal(fs.gateWrites+fs.songWrites,0,'eligibility is read-only');
  assert.equal(fs.data.has(GATE),false);
  const before=fs.data.get(SONG);
  const ack=await save('op-1',0);
  assert.equal(ack.lyrics.korean,'new');
  const g=fs.data.get(GATE);
  assert.deepEqual({uid:g.uid,sourceId:g.sourceId,visibility:g.visibility,pending:g.pending,epoch:g.epoch,allWritersVerified:g.allWritersVerified,admission:g.admission},
    {uid:'owner',sourceId:'song',visibility:'private',pending:null,epoch:1,allWritersVerified:false,admission:LAZY_GATE_ADMISSION});
  assert.equal(g.lastLyric.operationId,'op-1');assert.equal(g.createdAtMs,ack.updatedAtMs);
  assert.deepEqual({songWrites:fs.songWrites,gateWrites:fs.gateWrites},{songWrites:1,gateWrites:1});
  // User data: only the requested lyric patch plus the existing derived fields change.
  const after=fs.data.get(SONG);
  const changed=Object.keys({...before,...after}).filter(k=>JSON.stringify(before[k])!==JSON.stringify(after[k])).sort();
  assert.deepEqual(changed,['lyrics','searchTokens','updatedAtMs']);
  assert.equal(after.lyrics.english,'old en');
});

test('replay of the same operation is exact and writes nothing; next save advances the epoch',async()=>{
  fresh();
  const ack=await save('op-1',0);
  const writes={...fs};
  const replayBody={action:'save',sourceId:'song',operationId:'op-1',expectedEpoch:0,expectedFingerprint:'whatever',patch:{lyrics:{korean:'new'}}};
  const raw=await fetch(srv.url,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer token-owner'},body:JSON.stringify(replayBody)});
  assert.equal(raw.status,409,'same id with a different request digest is a mismatch, never a second write');
  assert.equal(fs.songWrites,writes.songWrites);
  assert.equal(await eligibility(),1);
  const second=await save('op-2',1,{lyrics:{korean:'newer'}});
  assert.equal(second.lyrics.korean,'newer');assert.equal(fs.data.get(GATE).epoch,2);
  assert.ok(ack.updatedAtMs<second.updatedAtMs);
});

test('two first saves racing on a gate-less song: exactly one commits, the other is a definite conflict',async()=>{
  fresh();
  let release;const promise=new Promise(r=>release=r);fs.barrier={n:2,count:0,promise,release};
  const results=await Promise.allSettled([save('a',0,{lyrics:{korean:'A'}}),save('b',0,{lyrics:{korean:'B'}})]);
  fs.barrier=null;
  const ok=results.filter(r=>r.status==='fulfilled');const bad=results.filter(r=>r.status==='rejected');
  assert.equal(ok.length,1);assert.equal(bad.length,1);
  assert.equal(bad[0].reason.fenceCode,'FENCE_LYRIC_CONFLICT');assert.equal(client.isMusicNoteFenceDefiniteRejection(bad[0].reason),true);
  assert.equal(fs.data.get(GATE).epoch,1);assert.equal(fs.songWrites,1);
});

test('public or unverifiable state is a definite pre-write rejection; nothing is read or written',async()=>{
  for(const setup of [()=>explore.public.add('music_note_owner_song'),()=>{explore.down=true;}]){
    fresh();setup();
    const r=await rejectionOf(save('op-1',0));
    assert.deepEqual(r,{message:'music-note-private-state-unverified',code:'FENCE_NOT_PRIVATE',definite:true});
    assert.deepEqual({reads:fs.reads,songWrites:fs.songWrites,gateWrites:fs.gateWrites},{reads:0,songWrites:0,gateWrites:0});
    assert.equal((await rejectionOf(eligibility())).code,'FENCE_NOT_PRIVATE');
  }
});

test('ownership and song state: foreign user, missing/hidden/trashed/deleted/read-only songs never create a gate',async()=>{
  fresh();
  const other=userOf('other','token-other');
  const r=await rejectionOf(client.savePrivateMusicNoteFence(other,'song','fp',{lyrics:{korean:'x'}},{operationId:'x',expectedEpoch:0},transportFor(other)));
  assert.equal(r.code,'FENCE_SONG_UNAVAILABLE');assert.equal(r.definite,true);
  assert.equal(fs.data.has(GATE),false);assert.equal(fs.songWrites,0);
  for(const song of [null,{...baseSong(),hidden:true},{...baseSong(),favoriteHidden:true},{...baseSong(),trashedAt:1},{...baseSong(),deletedAt:1},{...baseSong(),favoriteRemoved:true},{...baseSong(),saved:false},{...baseSong(),sharedReadOnly:true}]){
    fresh(song);
    const e=await rejectionOf(eligibility());
    assert.equal(e.code,'FENCE_SONG_UNAVAILABLE');assert.equal(fs.data.has(GATE),false);assert.equal(fs.gateWrites+fs.songWrites,0);
  }
});

test('existing gates: foreign uid or unknown authority is refused; a writer-maintained public gate is respected',async()=>{
  fresh(baseSong(),{uid:'someone',sourceId:'song',visibility:'private',pending:null,epoch:3,admission:LAZY_GATE_ADMISSION});
  assert.deepEqual(await rejectionOf(eligibility()),{message:'music-note-fence-ack-unknown',code:'FENCE_ACK_UNKNOWN',definite:false},'FENCE_UNAVAILABLE is 503 => unknown, never replayed');
  fresh(baseSong(),{uid:'owner',sourceId:'song',visibility:'private',pending:null,epoch:3});
  assert.equal((await rejectionOf(save('op',3))).message,'music-note-fence-ack-unknown');
  fresh(baseSong(),{uid:'owner',sourceId:'song',visibility:'public',pending:null,epoch:3,allWritersVerified:true});
  assert.equal((await rejectionOf(save('op',3))).code,'FENCE_NOT_PRIVATE');
  fresh(baseSong(),{uid:'owner',sourceId:'song',visibility:'private',pending:{epoch:4},epoch:4,allWritersVerified:true});
  assert.equal((await rejectionOf(save('op',4))).code,'FENCE_NOT_PRIVATE');
  assert.equal(fs.songWrites,0);
});

test('kill switch: enabled=false answers 503 before admission, reads or writes',async()=>{
  fresh();state.enabled=false;
  const r=await rejectionOf(save('op-1',0));
  assert.equal(r.message,'music-note-fence-ack-unknown');
  assert.deepEqual({calls:explore.calls.length,reads:fs.reads,writes:fs.songWrites+fs.gateWrites},{calls:0,reads:0,writes:0});
});
