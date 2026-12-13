// Actual follow modules transpiled with isolated storage/RTDB/HTTP ports.
// No provider, auth credential, production data or browser execution.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const NOW = 2_000_000_000_000;
const uid = 'viewer';
const seen = 'soridraw:explore:follow-signal-seen:377:' + uid;
const debtKey = seen + ':deferred';
const rowA = { version: NOW - 700_000, at: NOW - 700_000,
  originDeviceId: 'follow_other', targetUid: 'A', following: true,
  actorFollowingCount: 1, targetFollowerCount: 2 };
const rowB = { ...rowA, version: NOW, at: NOW, originDeviceId: 'follow_page-a',
  targetUid: 'B', actorFollowingCount: 2 };
const plain = value => JSON.parse(JSON.stringify(value));
const tick = () => new Promise(resolve => setImmediate(resolve));
const memory = () => {
  const rows = new Map();
  return { rows, failRead:false,
    getItem(k) { if(this.failRead) throw Error('read'); return rows.get(k) ?? null; },
    setItem(k,v) { rows.set(k,String(v)); }, removeItem(k) { rows.delete(k); } };
};
function load(path, stubs, globals) {
  const code = ts.transpileModule(readFileSync(path,'utf8'),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},
  }).outputText;
  const module={exports:{}};
  runInNewContext(code,{module,exports:module.exports,console,Map,Set,Promise,
    Number,String,Boolean,Object,Array,JSON,Math,URLSearchParams,Error,
    CustomEvent:class {}, require:name=>{
      if(!(name in stubs)) throw Error('unexpected import '+name); return stubs[name];
    },...globals});
  return module.exports;
}
function setup({ storage=memory(), cache=new Map(), origin='page-a', response=['A'] }={}) {
  const user={uid,getIdToken:async()=> 'mock-token'};
  const auth={currentUser:user};
  let reads=0, commits=0, sharedClears=0, repairResults=[], handler, nextResponse=response;
  const clock=class extends Date { static now(){return NOW;} };
  const globals={Date:clock,localStorage:storage,
    window:{localStorage:storage,crypto:{randomUUID:()=>origin},dispatchEvent(){}},
    setTimeout:()=>1,clearTimeout(){}};
  const batch=load('src/services/exploreFollowBatchService380.ts',{},globals);
  const choice=load('src/services/exploreFollowChoice685.ts',{},globals);
  const key=(k,o)=>k+'|'+(o??'');
  const social=load('src/services/exploreSocialService.ts',{
    '../config/exploreEnvironment':{EXPLORE_API_BASE:''},
    '../firebase':{auth,getFirebaseAppCheckToken:async()=> 'mock-app-check'},
    '../lib/cloudflareDiagnostics':{recordCloudflareLocalCacheHit(){},recordCloudflareResponse(){}},
    '../lib/soridrawPersistentCache':{
      readSoridrawPersistentCache:x=>cache.get(key(x.cacheKey,x.uid))??null,
      writeSoridrawPersistentCache:x=>cache.set(key(x.cacheKey,x.uid),{data:plain(x.data)}),
      removeSoridrawPersistentCache:(k,o)=>cache.delete(key(k,o)),
    },
    './exploreFollowOrdering354':{}, './exploreFollowingPopupConsistency682':{},
    './exploreFollowBatchService380':batch,'./exploreFollowChoice685':choice,
    './exploreSocialSnapshotService':{
      clearExplorePersonalSocialSnapshot(){sharedClears++;},
      getExplorePersonalSocialSnapshot:async()=>{throw Error('shared snapshot read not allowed');},
      patchExplorePersonalSocialFollow(){},
    },
  },{...globals,fetch:async(path,init)=>{
    assert.equal(path,'/v1/me/following-bundle');
    assert.equal(init.method??'GET','GET');reads++;
    const value=typeof nextResponse==='function'?await nextResponse():nextResponse;
    return {ok:true,json:async()=>({ok:true,data:{followingUids:value,followingComplete:true}})};
  }});
  const sync=load('src/services/exploreFollowSyncService.ts',{
    'firebase/database':{
      ref:(_db,path)=>path,
      onValue:(_ref,ok)=>{handler=ok;return()=>{};},
      runTransaction:async(_ref,update)=>({snapshot:{val:()=>update(null)}}),
    },
    '../firebase':{realtimeDb:{}},'./exploreSocialService':social,
  },globals);
  const mount=()=>sync.subscribeExploreFollowSync377(uid,()=>{},undefined,{
    registerDrain:cb=>batch.registerExploreFollowQueueDrain380(uid,cb),
    isDrained:()=>auth.currentUser?.uid===uid&&batch.isExploreFollowQueueDrained380(uid),
    repair:async debt=>{
      const result=await social.repairDeferredExploreFollowing377(user,debt);
      if(!result||!social.isDeferredExploreFollowingCurrent377(uid,result.generation))return false;
      repairResults.push(plain(result.uids).sort());return true;
    },
  });
  const queue=(target, desired, base=false)=>batch.queueExploreFollowFinalState380({
    viewerUid:uid,targetUid:target,desiredFollowing:desired,immediate:true,
    baseFollowing:base,baseTargetFollowerCount:0,baseTargetFollowingCount:0,
    baseActorFollowingCount:0,targetProfile:{uid:target,nickname:target,avatarUrl:'',handle:''},
    commit:async following=>{commits++;return {isFollowing:following,followerCount:1,followingCount:0};},
    onSettled:settlement=>{
      // Same existing receipt/patch order as mounted ExplorePage.
      choice.rememberExploreFollowLocalChoice685(uid,target,settlement.result.isFollowing,true);
      social.patchExploreFollowLocalState377(uid,target,settlement.result.isFollowing);
    },
    onError:()=>{throw Error('unexpected follow failure');},
  });
  return {storage,cache,auth,sync,social,batch,choice,mount,queue,
    deliver:row=>handler({val:()=>row}),
    flush:target=>batch.flushExploreFollowPair380(JSON.stringify([uid,target])),
    counts:()=>({reads,commits,sharedClears}),results:()=>repairResults,
    setResponse:value=>{nextResponse=value;}};
}

test('pending late A + own B marker: debt survives, one post-ACK read protects new B', async()=>{
  const h=setup(); h.mount(); h.queue('B',true);
  h.deliver(rowA); h.deliver(rowB);
  assert.equal(h.counts().reads,0);
  assert.equal(h.storage.getItem(seen),null);
  assert.deepEqual(JSON.parse(h.storage.getItem(debtKey)).targets,['A']);
  await h.flush('B');await tick();
  assert.deepEqual(h.results(),[['A','B']]);
  assert.deepEqual(h.counts(),{reads:1,commits:1,sharedClears:0});
  assert.equal(h.storage.getItem(debtKey),null);
  assert.equal(h.storage.getItem(seen),String(rowB.version));
  h.deliver(rowB);h.deliver(rowA);await tick();
  assert.equal(h.counts().reads,1);
});

test('net-zero without any own marker drains and repairs exactly once', async()=>{
  const h=setup();h.mount();h.queue('B',false,false);h.deliver(rowA);
  assert.equal(h.counts().reads,0);
  await h.flush('B');await tick();
  assert.deepEqual(h.results(),[['A']]);
  assert.deepEqual(h.counts(),{reads:1,commits:0,sharedClears:0});
  assert.equal(h.storage.getItem(debtKey),null);
});

test('durable deferred interval survives unmount and own latest marker; after success remount is cold-read free', async()=>{
  const h=setup();const stop=h.mount();h.queue('B',true);
  h.deliver(rowA);h.deliver(rowB);stop();await h.flush('B');await tick();
  assert.equal(h.counts().reads,0);
  assert.ok(h.storage.getItem(debtKey));
  const next=setup({storage:h.storage,cache:h.cache,origin:'page-b'});next.mount();
  next.deliver(rowB);await tick();
  assert.deepEqual(next.results(),[['A','B']]);
  assert.equal(next.counts().reads,1);
  assert.equal(next.storage.getItem(debtKey),null);
  const again=setup({storage:h.storage,cache:h.cache,origin:'page-c'});again.mount();
  again.deliver(rowB);await tick();assert.equal(again.counts().reads,0);
});

test('bad bounded response does not discard debt or repeat in same subscription', async()=>{
  const h=setup({response:null});h.mount();h.queue('B',false);h.deliver(rowA);
  await h.flush('B');await tick();
  assert.equal(h.counts().reads,1);assert.deepEqual(h.results(),[]);
  assert.ok(h.storage.getItem(debtKey));assert.equal(h.storage.getItem(seen),null);
  h.deliver(rowA);h.deliver(rowB);await tick();assert.equal(h.counts().reads,1);
});

test('new pending click during repair prevents result, no extra read or watermark', async()=>{
  let release;const wait=new Promise(resolve=>{release=resolve;});
  const h=setup({response:()=>wait});h.mount();h.queue('B',false);h.deliver(rowA);
  await h.flush('B');await tick();assert.equal(h.counts().reads,1);
  h.queue('C',true);release(['A']);await tick();
  assert.deepEqual(h.results(),[]);assert.ok(h.storage.getItem(debtKey));
  assert.equal(h.storage.getItem(seen),null);assert.equal(h.counts().reads,1);
});

test('unreadable durable queue is not a genuine drain',()=>{
  const h=setup();assert.equal(h.batch.isExploreFollowQueueDrained380(uid),true);
  h.storage.failRead=true;assert.equal(h.batch.isExploreFollowQueueDrained380(uid),false);
});
