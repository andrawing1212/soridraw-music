// Isolated end-to-end check of the REAL server candidates (no deploy, no emulator, no network
// beyond 127.0.0.1, no credentials):
//   QA client -> real Firebase HTTP wrapper -> real SaveP0 handler  \
//   Worker RPC port -> real issuer HTTP wrapper -> real issuer P0   / one shared gate + song document
// The Firestore double reproduces Admin SDK transaction semantics (reads-before-writes, optimistic
// conflict detection, automatic callback retry, no `undefined` values) so races are real races.
// Requires `npm ci` in functions/ (firebase-functions, firebase-admin, express). Run:
//   node --test qa/note-private-lyric-song-fence/serverChain.test.mjs
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync} from 'node:fs';
import {createRequire,register} from 'node:module';
import {fileURLToPath} from 'node:url';
import {webcrypto} from 'node:crypto';
register('./tsResolveHook.mjs',import.meta.url);
const root=new URL('../../',import.meta.url);
const fn=p=>new URL('functions/src/'+p,root).href;
const {createMusicNotePrivateLyricHttpP0}=await import(fn('musicNotePrivateLyricHttpP0.ts'));
const {createMusicNotePublicationIssuerHttpP0}=await import(fn('musicNotePublicationIssuerHttpP0.ts'));
const {musicNoteLyricFingerprint}=await import(fn('musicNoteCanonicalHistoryP0.ts'));
const {createFenceHmac,createWorkerFenceRpcPort}=await import(new URL('cloudflare/explore-worker/runtime/music-note-publication-fence-p0.mjs',root).href);
const {createClientFenceConnection}=await import('./httpConnection.mjs');
const express=createRequire(fileURLToPath(new URL('functions/package.json',root)))('express');

const secret='isolated-test-secret-not-a-real-credential-1234567890',audience='isolated-chain';
const SONG='favorites/song',GATE='_musicNoteSongFences/song';
const T0=1700000000000;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let seed=12345;const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff;};
const clone=v=>structuredClone(v);
const noUndefined=(v,path='')=>{
  if(v===undefined)throw Error('Firestore rejects undefined at '+path);
  if(v&&typeof v==='object')for(const [k,x] of Object.entries(v))noUndefined(x,path+'/'+k);
};

function createFirestoreDouble(){
  const data=new Map(),version=new Map();
  const s={data,songWrites:0,gateWrites:0,retries:0,reads:0,jitter:false};
  const ver=k=>version.get(k)||0;
  s.reset=()=>{
    data.clear();version.clear();Object.assign(s,{songWrites:0,gateWrites:0,retries:0,reads:0,barrier:null});
    data.set(GATE,{uid:'owner',sourceId:'song',visibility:'private',epoch:0,pending:null,allWritersVerified:true});
    data.set(SONG,{uid:'owner',saved:true,title:'Song',koreanTitle:'가나다',englishTitle:'Title',
      lyrics:{korean:'old',english:'old en'},appliedKeywords:{genre:'ballad'},updatedAtMs:T0});
  };
  s.reset();
  s.db={
    collection:name=>({doc:id=>name+'/'+id}),
    async runTransaction(work){
      for(let attempt=0;attempt<6;attempt++){
        const reads=new Map(),staged=new Map();let snap=null; // consistent read snapshot, like a real transaction
        const tx={
          async get(key){
            if(staged.size)throw Error('Firestore requires all reads before writes');
            if(s.jitter)await sleep(rnd()*3);
            s.reads++;
            if(!snap&&s.barrier){const b=s.barrier;if(++b.count>=b.n)b.release();await Promise.race([b.promise,sleep(2000).then(()=>{throw Error('barrier timeout');})]);}
            snap??={data:new Map(data),version:new Map(version)};
            reads.set(key,snap.version.get(key)||0);
            const v=snap.data.get(key);return {exists:v!==undefined,data:()=>v===undefined?undefined:clone(v)};
          },
          set(key,v){noUndefined(v,key);staged.set(key,clone(v));},
          update(key,v){
            noUndefined(v,key);
            const base=staged.get(key)??data.get(key);
            if(!base)throw Error('NOT_FOUND '+key);
            staged.set(key,{...base,...clone(v)});
          },
        };
        const result=await work(tx);
        if([...reads].every(([k,v])=>ver(k)===v)){ // atomic commit (single synchronous section)
          for(const [k,v] of staged){data.set(k,v);version.set(k,ver(k)+1);if(k===SONG)s.songWrites++;if(k===GATE)s.gateWrites++;}
          return result;
        }
        s.retries++;
      }
      throw Error('ABORTED');
    },
  };
  return s;
}

function listen(handler){
  const app=express();
  app.use((req,res,next)=>{const chunks=[];req.on('data',c=>chunks.push(c));req.on('end',()=>{req.rawBody=Buffer.concat(chunks);next();});});
  app.all('/',handler);
  return new Promise(resolve=>{const server=http.createServer(app).listen(0,'127.0.0.1',()=>resolve({server,url:'http://127.0.0.1:'+server.address().port+'/'}));});
}

const fs=createFirestoreDouble();
const auth={async verifyIdToken(token,checkRevoked){
  assert.equal(checkRevoked,true);
  if(token==='token-owner')return {uid:'owner'};
  if(token==='token-other')return {uid:'other'};
  throw Error('invalid token');
}};
const state={admission:async()=>true,enabled:true,performed:0,verifyCalls:0};
const getResolvedGenre=song=>String(song.appliedKeywords?.genre||'');
const userFn=createMusicNotePrivateLyricHttpP0({enabled:true,admission:(u,s)=>state.admission(u,s),getResolvedGenre,services:()=>({db:fs.db,auth})});
const workerFn=createMusicNotePublicationIssuerHttpP0({enabled:true,secret,audience,admission:(u,s)=>state.admission(u,s),db:()=>fs.db,
  verifySettlementProof:async(ticket,proof)=>{state.verifyCalls++;return {...proof,authoritativeNonMutation:proof.outcome==='definitively-unsent'};}});
let user,worker,seen=[];
before(async()=>{user=await listen(userFn);worker=await listen(workerFn);});
after(()=>{user.server.close();worker.server.close();});

const http_=async(url,{method='POST',headers={'content-type':'application/json'},body}={})=>{
  const res=await fetch(url,{method,headers,body});
  return {status:res.status,json:await res.json()};
};
const rawUser=(body,token='token-owner')=>http_(user.url,{headers:{'content-type':'application/json',authorization:'Bearer '+token},body:typeof body==='string'||body instanceof Uint8Array?body:JSON.stringify(body)});
const hmac=createFenceHmac({subtle:webcrypto.subtle,secret,audience});
let lastWorkerReply=null;
const workerPort=createWorkerFenceRpcPort({sign:hmac.sign,send:async({authorization,rawBody})=>{
  const r=await http_(worker.url,{headers:{'content-type':'application/json',authorization},body:rawBody});
  lastWorkerReply=r;
  if(r.status!==200)throw Error('FENCE_ACK_UNKNOWN'); // the real Worker transport hides server codes
  return r.json;
}});
const client=createClientFenceConnection({auth:{currentUser:{uid:'owner',getIdToken:async()=>'token-owner'}},endpoint:'https://qa.invalid/user',
  fetchImpl:(u,init)=>{seen.push(JSON.parse(init.body));return fetch(user.url,init);}});
const song=()=>fs.data.get(SONG),gate=()=>fs.data.get(GATE);
const saveRequest=(over={})=>({uid:'owner',sourceId:'song',operationId:'lyric-1',expectedEpoch:gate().epoch,expectedFingerprint:musicNoteLyricFingerprint(song()),patch:{lyrics:{korean:'new'}},...over});
const wire=r=>({action:'save',sourceId:r.sourceId,operationId:r.operationId,expectedEpoch:r.expectedEpoch,expectedFingerprint:r.expectedFingerprint,patch:r.patch});
const pubRequest=(over={})=>({uid:'owner',sourceId:'song',operationId:'pub-1',target:'public',expectedEpoch:gate().epoch,...over});
const proofOf=(t,outcome='committed')=>({uid:t.uid,sourceId:t.sourceId,operationId:t.operationId,epoch:t.epoch,target:t.target,outcome});
const code=async p=>{try{await p;}catch(e){return e.message;}return 'NO_ERROR';};
const fresh=()=>{fs.reset();state.admission=async()=>true;state.performed=0;state.verifyCalls=0;seen=[];lastWorkerReply=null;};

test('eligibility and save work end to end; uid never sent; exact canonical ACK',async()=>{
  fresh();
  assert.deepEqual(await client.eligibility('owner','song'),{uid:'owner',sourceId:'song',epoch:0});
  const req=saveRequest();const ack=await client.save(req);
  assert.equal(ack.ok,true);assert.equal(ack.epoch,1);assert.equal(ack.operationId,'lyric-1');assert.equal(ack.outcome,'committed');
  assert.equal(song().lyrics.korean,'new');assert.equal(song().lyrics.english,'old en');
  assert.deepEqual(song().searchTokens,ack.committedUpdates.searchTokens);assert.ok(song().searchTokens.includes('ballad'));
  assert.equal(song().updatedAtMs,ack.committedUpdates.updatedAtMs);assert.ok(song().updatedAtMs>T0);
  assert.equal(gate().epoch,1);assert.equal(gate().lastLyric.operationId,'lyric-1');assert.equal(fs.songWrites,1);
  assert.ok(seen.every(b=>!Object.hasOwn(b,'uid')),'client body must never carry uid');
});

test('ownership comes only from the verified token: body uid, other user, missing/invalid token',async()=>{
  fresh();
  assert.equal((await rawUser({...wire(saveRequest()),uid:'owner'})).status,400);
  assert.equal((await rawUser({action:'eligibility',sourceId:'song',uid:'other'},'token-other')).status,400);
  const other=await rawUser(wire(saveRequest()),'token-other');assert.equal(other.status,503);assert.equal(other.json.code,'FENCE_UNAVAILABLE');
  assert.equal((await rawUser(wire(saveRequest()),'garbage')).status,401);
  assert.equal((await http_(user.url,{body:JSON.stringify(wire(saveRequest()))})).status,401);
  assert.equal(fs.songWrites,0);assert.equal(fs.gateWrites,0);assert.equal(song().lyrics.korean,'old');
});

test('default deny: disabled flag, denying admission and non-owner admission perform no Firestore read',async()=>{
  fresh();
  const off=await listen(createMusicNotePrivateLyricHttpP0({enabled:false,admission:async()=>false,getResolvedGenre,services:()=>({db:fs.db,auth})}));
  const body={'content-type':'application/json',authorization:'Bearer token-owner'};
  try{
    const r=await http_(off.url,{headers:body,body:JSON.stringify({action:'eligibility',sourceId:'song'})});
    assert.equal(r.status,503);assert.equal(r.json.code,'FENCE_UNAVAILABLE');
  }finally{off.server.close();}
  state.admission=async()=>false;
  assert.equal((await rawUser({action:'eligibility',sourceId:'song'})).status,503);
  assert.equal((await http_(worker.url,{headers:{'content-type':'application/json',authorization:await hmac.sign('{"action":"epoch","uid":"owner","sourceId":"song"}','soridraw-note-song-fence-v1')},body:'{"action":"epoch","uid":"owner","sourceId":"song"}'})).status,503);
  assert.equal(fs.reads,0);
  // index.ts registration stays OFF and does not export the Worker-facing issuer.
  const index=readFileSync(new URL('functions/src/index.ts',root),'utf8');
  assert.match(index,/saveMusicNotePrivateLyricP0 = createMusicNotePrivateLyricHttpP0\(\{\s*enabled: false,\s*admission: async \(\) => false,/);
  assert.doesNotMatch(index,/createMusicNotePublicationIssuerHttpP0/);
});

test('transport hardening: method, content type, malformed JSON and invalid UTF-8',async()=>{
  fresh();
  assert.equal((await http_(user.url,{method:'POST',headers:{'content-type':'text/plain',authorization:'Bearer token-owner'},body:'{}'})).status,400);
  assert.equal((await rawUser('{not json')).status,400);
  assert.equal((await rawUser(new Uint8Array([0x7b,0xff,0x7d]))).status,400);
  assert.equal((await http_(worker.url,{headers:{'content-type':'application/json',authorization:'x'},body:new Uint8Array([0x7b,0xff,0x7d])})).status,400);
  const get=await fetch(user.url);assert.equal(get.status,405);
  assert.equal(fs.reads,0);
});

test('lost lyric response: same operationId replays the stored ACK with zero extra writes',async()=>{
  fresh();
  const req=saveRequest();
  const first=await rawUser(wire(req));assert.equal(first.status,200);
  const writes=[fs.songWrites,fs.gateWrites];
  const second=await rawUser(wire(req));assert.equal(second.status,200);
  assert.equal(second.json.replayed,true);assert.deepEqual({...second.json,replayed:undefined},{...first.json,replayed:undefined});
  assert.deepEqual([fs.songWrites,fs.gateWrites],writes);
  assert.equal((await client.save(req)).replayed,true); // exact-ACK check on the client side too
  const changed=await rawUser(wire({...req,patch:{lyrics:{korean:'other'}}}));
  assert.equal(changed.status,409);assert.equal(changed.json.code,'FENCE_REPLAY_MISMATCH');
  assert.equal(song().lyrics.korean,'new');assert.deepEqual([fs.songWrites,fs.gateWrites],writes);
  // The stored receipt survives a later publication; replay still never writes again.
  const t=await workerPort.beginPublication(pubRequest());
  assert.equal((await rawUser(wire(req))).json.replayed,true);
  await workerPort.settlePublication(t,proofOf(t));
  assert.equal((await rawUser(wire(req))).json.replayed,true);
  assert.equal(fs.songWrites,1);assert.equal(fs.gateWrites,3); // lyric + begin + settle only
});

test('publication pending or public blocks lyric save; ABA roundtrip invalidates the old epoch',async()=>{
  fresh();
  const old=saveRequest();
  const t=await workerPort.beginPublication(pubRequest());
  assert.equal(t.epoch,1);
  for(const r of [old,{...old,expectedEpoch:1,operationId:'lyric-2'}]){
    const blocked=await rawUser(wire(r));assert.equal(blocked.status,409);assert.equal(blocked.json.code,'FENCE_NOT_PRIVATE');
  }
  assert.equal(await code(client.eligibility('owner','song')),'FENCE_ACK_UNKNOWN');
  await workerPort.settlePublication(t,proofOf(t));
  assert.equal(gate().visibility,'public');
  assert.equal((await rawUser(wire({...old,operationId:'lyric-3',expectedEpoch:1}))).json.code,'FENCE_NOT_PRIVATE');
  const back=await workerPort.beginPublication(pubRequest({operationId:'pub-2',target:'private',expectedEpoch:1}));
  await workerPort.settlePublication(back,proofOf(back));
  assert.equal(gate().visibility,'private');assert.equal(gate().epoch,2);
  assert.equal((await rawUser(wire(old))).json.code,'FENCE_LYRIC_CONFLICT'); // stale epoch from before the roundtrip
  const e=await client.eligibility('owner','song');
  const ok=await client.save(saveRequest({operationId:'lyric-4',expectedEpoch:e.epoch}));
  assert.equal(ok.epoch,e.epoch+1);assert.equal(fs.songWrites,1);
});

test('lost publication ACK: pending persists, Worker-shaped retry never performs the external write twice',async()=>{
  fresh();
  // Mirrors runMusicNotePublicationFenceP0: fresh UUID per attempt, begin, perform once, then settle.
  const attempt=async(op,{perform,failAfterPerform=false})=>{
    const cur=await workerPort.readPublicationEpoch({uid:'owner',sourceId:'song'});
    const request={uid:'owner',sourceId:'song',operationId:op,target:'public',expectedEpoch:cur.epoch};
    const ticket=await workerPort.beginPublication(request);
    if(ticket.replayed===true)throw Error('FENCE_ACK_UNKNOWN');
    await perform();if(failAfterPerform)throw Error('response lost');
    return workerPort.settlePublication(ticket,proofOf(ticket));
  };
  const perform=async()=>{state.performed++;};
  assert.equal(await code(attempt('uuid-1',{perform,failAfterPerform:true})),'response lost');
  assert.equal(state.performed,1);const writes=fs.gateWrites;
  assert.equal(await code(attempt('uuid-2',{perform})),'FENCE_ACK_UNKNOWN'); // epoch read refuses while pending
  assert.equal(lastWorkerReply.json.code,'FENCE_PUBLICATION_PENDING');
  assert.equal(await code(workerPort.beginPublication(pubRequest({operationId:'uuid-3',expectedEpoch:0}))),'FENCE_ACK_UNKNOWN');
  assert.equal(lastWorkerReply.json.code,'FENCE_PUBLICATION_PENDING');
  assert.equal((await rawUser(wire(saveRequest({expectedEpoch:1})))).json.code,'FENCE_NOT_PRIVATE');
  assert.equal(state.performed,1);assert.equal(fs.gateWrites,writes);assert.equal(fs.songWrites,0);
  // Lost BEGIN response with the same operationId: identical durable ticket, no new Firestore write.
  const before=fs.gateWrites;
  const replay=await workerPort.beginPublication(pubRequest({operationId:'uuid-1',expectedEpoch:0}));
  assert.equal(replay.epoch,1);assert.equal(fs.gateWrites,before);
  // Only an authenticated, verified proof can retire the pending ticket.
  const ticket={uid:'owner',sourceId:'song',operationId:'uuid-1',target:'public',epoch:1,expectedEpoch:0};
  assert.equal(await code(workerPort.settlePublication(ticket,{...proofOf(ticket),epoch:2})),'FENCE_ACK_UNKNOWN');
  assert.ok(gate().pending);
  const ack=await workerPort.settlePublication(ticket,proofOf(ticket));
  assert.equal(ack.outcome,'committed');assert.equal(gate().pending,null);assert.equal(gate().visibility,'public');
  assert.deepEqual(await workerPort.settlePublication(ticket,proofOf(ticket)),ack); // lost settle response
  assert.equal(state.verifyCalls,1);assert.equal(state.performed,1);
});

test('definitively-unsent publication reopens private lyric saves only with a fresh eligibility epoch',async()=>{
  fresh();
  const t=await workerPort.beginPublication(pubRequest());
  await workerPort.settlePublication(t,proofOf(t,'definitively-unsent'));
  assert.equal(gate().visibility,'private');assert.equal(gate().pending,null);
  assert.equal((await rawUser(wire(saveRequest({expectedEpoch:0})))).json.code,'FENCE_LYRIC_CONFLICT');
  const e=await client.eligibility('owner','song');
  assert.equal((await client.save(saveRequest({expectedEpoch:e.epoch}))).epoch,e.epoch+1);
});

test('race: lyric save vs publication begin - exactly one wins, loser never writes (both orders, real retries)',async()=>{
  fs.jitter=true;
  const wins={save:0,publication:0};
  try{
    for(let i=0;i<60;i++){
      fresh();fs.jitter=true;
      const req=saveRequest({operationId:'lyric-'+i}),pub=pubRequest({operationId:'pub-'+i});
      const delay=rnd()*6;
      const [saved,began]=await Promise.allSettled([
        sleep(rnd()<0.5?delay:0).then(()=>rawUser(wire(req))),
        sleep(rnd()<0.5?delay:0).then(()=>workerPort.beginPublication(pub)),
      ]);
      const saveOk=saved.value?.status===200,beginOk=began.status==='fulfilled';
      assert.equal(saveOk!==beginOk,true,'exactly one side must win (iteration '+i+')');
      if(saveOk){
        wins.save++;assert.equal(saved.value.json.epoch,1);assert.equal(lastWorkerReply.json.code,'FENCE_PUBLICATION_STALE');
        assert.equal(gate().pending,null);assert.equal(song().lyrics.korean,'new');assert.equal(fs.songWrites,1);
      }else{
        wins.publication++;assert.equal(saved.value.json.code,'FENCE_NOT_PRIVATE');
        assert.ok(gate().pending);assert.equal(song().lyrics.korean,'old');assert.equal(fs.songWrites,0);
      }
      assert.equal(gate().epoch,1);assert.equal(fs.gateWrites,1);
    }
  }finally{fs.jitter=false;}
  assert.ok(wins.save>0&&wins.publication>0,'both interleavings must be exercised: '+JSON.stringify(wins));
});

test('race: duplicate in-flight lyric requests with one operationId write once',async()=>{
  fresh();fs.jitter=true;
  // Deterministic conflict: all four transactions snapshot the pre-commit state before any commit.
  let release;fs.barrier={n:4,count:0,release:()=>release(),promise:new Promise(r=>{release=r;})};
  try{
    const req=wire(saveRequest());
    const replies=await Promise.all([rawUser(req),rawUser(req),rawUser(req),rawUser(req)]);
    assert.ok(replies.every(r=>r.status===200&&r.json.epoch===1),JSON.stringify(replies));
    assert.equal(replies.filter(r=>r.json.replayed!==true).length,1);
    assert.equal(fs.songWrites,1);assert.equal(fs.gateWrites,1);assert.ok(fs.retries>=3,'optimistic conflict path must be exercised: '+fs.retries);
  }finally{fs.jitter=false;fs.barrier=null;}
});
