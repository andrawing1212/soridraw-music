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
const overlay466 = followingUids => ({followingUids, source:'overlay348-d1-recovery',
  followProtocol:354, followRevision:7, followingComplete:true, truncated:false, nextCursor:null});
function setup({ storage=memory(), cache=new Map(), origin='page-a', response=['A'], snapshotData, now=NOW }={}) {
  const user={uid,getIdToken:async()=> 'mock-token'};
  const auth={currentUser:user};
  let reads=0, commits=0, sharedClears=0, repairResults=[], handler, nextResponse=response;
  const clock=class extends Date { static now(){return now;} };
  const globals={Date:clock,localStorage:storage,
    window:{localStorage:storage,crypto:{randomUUID:()=>origin},dispatchEvent(){}},
    setTimeout:()=>1,clearTimeout(){}};
  const batch=load('src/services/exploreFollowBatchService380.ts',{},globals);
  const choice=load('src/services/exploreFollowChoice685.ts',{},globals);
  const key=(k,o)=>k+'|'+(o??'');
  let snapshotReads=0;
  const snapshot=snapshotData===undefined?{
    clearExplorePersonalSocialSnapshot(){sharedClears++;},
    getExplorePersonalSocialSnapshot:async()=>{throw Error('shared snapshot read not allowed');},
    patchExplorePersonalSocialFollow(){},
  }:load('src/services/exploreSocialSnapshotService.ts',{
    './exploreCreatorProfileCache':{rememberExploreViewerGenres(){}},
    '../config/exploreEnvironment':{EXPLORE_API_BASE:''},
    '../firebase':{getFirebaseAppCheckToken:async()=> 'mock-app-check'},
    '../lib/cloudflareDiagnostics':{recordCloudflareLocalCacheHit(){},recordCloudflareResponse(){}},
    '../lib/soridrawPersistentCache':{
      readSoridrawPersistentCache:x=>cache.get(key(x.cacheKey,x.uid))??null,
      writeSoridrawPersistentCache:x=>cache.set(key(x.cacheKey,x.uid),{data:plain(x.data)}),
      removeSoridrawPersistentCache:(k,o)=>cache.delete(key(k,o)),
    },
  },{...globals,fetch:async(path)=>{
    assert.equal(path,'/v1/me/social-snapshot');snapshotReads++;
    return {ok:true,json:async()=>({ok:true,data:snapshotData})};
  }});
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
    './exploreSocialSnapshotService':snapshot,
  },{...globals,fetch:async(path,init)=>{
    assert.equal(path,'/v1/me/following-bundle');
    assert.equal(init.method??'GET','GET');reads++;
    const value=typeof nextResponse==='function'?await nextResponse():nextResponse;
    return {ok:true,json:async()=>({ok:true,data:Array.isArray(value)||value===null?overlay466(value):value})};
  }});
  const sync=load('src/services/exploreFollowSyncService.ts',{
    'firebase/database':{
      ref:(_db,path)=>path,
      onValue:(_ref,ok)=>{handler=ok;return()=>{};},
      runTransaction:async(_ref,update)=>({snapshot:{val:()=>update(null)}}),
    },
    '../firebase':{realtimeDb:{}},'./exploreSocialService':social,'./exploreFollowChoice685':choice,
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
    setResponse:value=>{nextResponse=value;}, user,snapshot,snapshotReads:()=>snapshotReads};
}

test('pending late A + own B marker: matching overlay clears debt once', async()=>{
  const h=setup({response:['A','B']}); h.mount(); h.queue('B',true);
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
  const next=setup({storage:h.storage,cache:h.cache,origin:'page-b',response:['A','B']});next.mount();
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

test('recent ACK B BEFORE delayed A detection survives net-zero C and lagging bundle', async()=>{
  const h=setup();h.mount();
  h.choice.rememberExploreFollowLocalChoice685(uid,'B',true,true,NOW-1_000);
  h.social.patchExploreFollowLocalState377(uid,'B',true);
  h.queue('C',false,false);h.deliver(rowA);
  assert.equal(JSON.parse(h.storage.getItem(debtKey)).detectedAt,NOW);
  await h.flush('C');await tick();
  assert.deepEqual(h.results(),[]);
  assert.equal(h.social.readExploreFollowMembership379(uid,'B'),true);
  assert.deepEqual(h.counts(),{reads:1,commits:0,sharedClears:0});
  assert.ok(h.storage.getItem(debtKey));
});

test('settled receipt older than 30 seconds cannot be ordered by actor bundle revision',async()=>{
  const h=setup();h.mount();
  h.choice.rememberExploreFollowLocalChoice685(uid,'B',true,true,NOW-31_000);
  h.social.patchExploreFollowLocalState377(uid,'B',true);
  h.queue('C',false,false);h.deliver(rowA);await h.flush('C');await tick();
  assert.deepEqual(h.results(),[]);
  assert.equal(h.social.readExploreFollowMembership379(uid,'B'),true);
  assert.ok(h.storage.getItem(debtKey));
});

// Execute the actual mounted recovery callback, extracted from the TSX AST.
// React ports are isolated; these are callback/UI-state tests, not real DOM.
function mountedRepair({direction='following', target=uid, items=[{uid:'A'},{uid:'B'}],
  complete=true, fail=false, drift=false}={}) {
  const path='src/pages/ExplorePage.tsx';
  const source=ts.createSourceFile(path,readFileSync(path,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  let initializer;
  function visit(node){
    if(ts.isPropertyAssignment(node)&&node.name.getText(source)==='repair'&&
      node.initializer.getText(source).includes('repairDeferredExploreFollowing377')){
      if(initializer)throw Error('multiple mounted recovery callbacks');initializer=node.initializer;
    }
    ts.forEachChild(node,visit);
  }
  visit(source);assert.ok(initializer);
  const code=ts.transpileModule('module.exports = '+initializer.getText(source),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}
  }).outputText;
  const module={exports:{}}, auth={currentUser:{uid}}, request={current:0},
    opened={current:direction}, activeTarget={current:target};
  const state={following:[], membership:{isFollowing:false,followerCount:17,actorFollowingCount:9},
    cards:[{uid:'previous'}],loading:false,incomplete:false,reads:0,invalidations:0};
  const cache=new Map();
  runInNewContext(code,{module,console,Set,Map,auth,active377:true,viewerUid377:uid,
    repairDeferredExploreFollowing377:async()=>({uids:['A','B'],generation:4}),
    isDeferredExploreFollowingCurrent377:()=>auth.currentUser?.uid===uid,
    followVisitCache715Ref:{current:{invalidate(){}}},
    setFollowingUids312:rows=>{state.following=[...rows];},
    setFollowingLoadedUid312(){},setFollowingError312(){},setFollowingLoading312(){},
    activeProfileUidRef:activeTarget,
    setFollowState:fn=>{state.membership=fn(state.membership);},
    profileConnectionsCache376Ref:{current:cache},profileConnectionsOpen376Ref:opened,
    profileConnectionsRequest376Ref:request,
    setProfileConnectionsOpen376(){throw Error('modal must not be closed');},
    setSocialNotice(){throw Error('must not request reopen');},
    setProfileConnectionsLoading376:v=>{state.loading=v;},
    setProfileConnectionsIncomplete661:v=>{state.incomplete=v;},
    setProfileConnectionsItems376:rows=>{state.cards=plain(rows);},
    setProfileConnectionsNextCursor376(){},
    invalidateExploreProfileConnections377(){state.invalidations++;},
    getExploreProfileConnections:async(owner,dir)=>{
      state.reads++;assert.equal(owner,target);assert.equal(dir,direction);
      if(fail)throw Error('mock list unavailable');
      if(drift)auth.currentUser={uid:'other'};
      return {items,countComplete:complete,nextCursor:complete?null:'next',hasUnresolvedProfiles:false};
    }
  });
  return {run:()=>module.exports({targets:['A'],detectedAt:NOW}),state,opened};
}

test('affected open Following modal refreshes once in place; counts preserved',async()=>{
  const h=mountedRepair();assert.equal(await h.run(),true);
  assert.deepEqual(h.state.following,['A','B']);
  assert.deepEqual(h.state.cards,[{uid:'A'},{uid:'B'}]);
  assert.equal(h.state.reads,1);assert.equal(h.opened.current,'following');
  assert.equal(h.state.membership.followerCount,17);
  assert.equal(h.state.membership.actorFollowingCount,9);
  assert.equal(h.state.loading,false);
});

test('closed modal uses only membership recovery, no card GET',async()=>{
  const h=mountedRepair({direction:null,target:'A'});
  assert.equal(await h.run(),true);assert.equal(h.state.reads,0);
  assert.equal(h.state.membership.isFollowing,true);
  assert.equal(h.state.membership.followerCount,17);
});

test('affected modal contradictory complete page or failed GET keeps existing cards open and debt',async()=>{
  for(const options of [{items:[{uid:'A'}]},{fail:true}]){
    const h=mountedRepair(options);assert.equal(await h.run(),false);
    assert.deepEqual(h.state.cards,[{uid:'previous'}]);
    assert.equal(h.opened.current,'following');assert.equal(h.state.reads,1);
    assert.equal(h.state.incomplete,true);assert.equal(h.state.loading,false);
  }
});

test('affected Followers modal preserves existing verified counters and applies actual cards',async()=>{
  const h=mountedRepair({direction:'followers',target:'A',items:[{uid}]});
  assert.equal(await h.run(),true);assert.equal(h.state.reads,1);
  assert.deepEqual(h.state.cards,[{uid}]);assert.equal(h.opened.current,'followers');
  assert.equal(h.state.membership.isFollowing,true);assert.equal(h.state.membership.followerCount,17);
});

test('account change during card read rejects callback result without replacing visible cards',async()=>{
  const h=mountedRepair({drift:true});
  assert.equal(await h.run(),false);assert.deepEqual(h.state.cards,[{uid:'previous'}]);
});

test('unproven legacy shrunk bundle, explicit truncation or cursor cannot retire debt or delete B',async()=>{
  for(const response of [
    {followingUids:['A'],source:'r2'},
    {followingUids:['A'],followingComplete:false},
    {followingUids:['A'],followingComplete:true,truncated:true},
    {followingUids:['A'],followingComplete:true,nextCursor:'next'},
    {...overlay466(['A']), source:'r2'},
    {...overlay466(['A']), followProtocol:'354'},
    {...overlay466(['A']), followRevision:'7'},
    {...overlay466(['A']), followRevision:undefined},
    {...overlay466(['A']), truncated:true},
    {...overlay466(['A']), nextCursor:'next'},
    {...overlay466(['A']), followingUids:['A','A']},
    {...overlay466([]), source:'d1-recovery'},
  ]){
    const h=setup({response});h.mount();
    h.choice.rememberExploreFollowLocalChoice685(uid,'B',true,true,NOW-31_000);
    h.social.patchExploreFollowLocalState377(uid,'B',true);
    h.queue('C',false,false);h.deliver(rowA);await h.flush('C');await tick();
    assert.equal(h.social.readExploreFollowMembership379(uid,'B'),true);
    assert.deepEqual(h.results(),[]);assert.ok(h.storage.getItem(debtKey));
    assert.equal(h.storage.getItem(seen),null);
    assert.equal(h.counts().reads,1);
  }
});

test('combined snapshot legacy complete=true is unknown; keep confirmed pair and likes, one existing read',async()=>{
  const h=setup({snapshotData:{followingUids:[],followingComplete:true,likedTrackIds:['song']}});
  h.choice.rememberExploreFollowLocalChoice685(uid,'B',true,true,NOW-31_000);
  h.social.patchExploreFollowLocalState377(uid,'B',true);
  h.social.resyncExploreFollowCachesAfterMissedSignal(uid,'A');
  assert.deepEqual(plain(await h.social.getExploreFollowingUids312(h.user)),['B']);
  assert.equal(h.social.readExploreFollowMembership379(uid,'unknown'),null);
  assert.equal(h.social.readExploreFollowingExactCount379(uid),null);
  assert.deepEqual(plain((await h.snapshot.getExplorePersonalSocialSnapshot(h.user)).likedTrackIds),['song']);
  assert.equal(h.snapshotReads(),1);assert.equal(h.counts().reads,0);
});

test('combined overlay has no source; exact valid complete is accepted, malformed metadata is not',async()=>{
  const {source,...valid}=overlay466(['A']);
  for(const [data,expected] of [
    [valid,false], [{...valid,followProtocol:'354'},null],
    [{...valid,followRevision:undefined},null], [{...valid,truncated:true},null],
    [{...valid,nextCursor:'next'},null], [{...valid,followingUids:['A','A']},null],
  ]){
    const h=setup({snapshotData:data});
    assert.deepEqual(plain(await h.social.getExploreFollowingUids312(h.user)),['A']);
    assert.equal(h.social.readExploreFollowMembership379(uid,'unknown'),expected);
    assert.equal(h.snapshotReads(),1);assert.equal(h.counts().reads,0);
  }
});

test('dedicated fallback short list is partial; legacy complete cache cannot certify absence',async()=>{
  const cache=new Map([['explore-follow-state|'+uid,{data:{complete:true,states:{B:true}}}]]);
  const h=setup({cache,response:{followingUids:[],source:'r2'}});
  assert.equal(h.social.readExploreFollowMembership379(uid,'unknown'),null);
  assert.deepEqual(plain(await h.social.getExploreFollowingUids312(h.user)),['B']);
  assert.equal(h.social.readExploreFollowingExactCount379(uid),null);
  assert.equal(h.counts().reads,1);
});

test('unresolved proof survives 10min retention and remount; matching complete list may clear debt',async()=>{
  const h=setup();h.mount();
  h.choice.rememberExploreFollowLocalChoice685(uid,'B',true,true,NOW-31_000);
  h.social.patchExploreFollowLocalState377(uid,'B',true);
  h.deliver(rowA);await tick();
  assert.equal(h.counts().reads,1);assert.deepEqual(h.results(),[]);
  assert.ok(JSON.parse(h.storage.getItem(debtKey)).proofs.some(row=>row.targetUid==='B'&&row.following));
  const next=setup({storage:h.storage,cache:h.cache,origin:'page-b',now:NOW+700_000});
  next.mount();next.deliver(rowA);await tick();
  assert.deepEqual(next.results(),[]);assert.equal(next.social.readExploreFollowMembership379(uid,'B'),true);
  assert.ok(next.storage.getItem(debtKey));assert.equal(next.counts().reads,1);
  const matching=setup({storage:h.storage,cache:h.cache,origin:'page-c',now:NOW+710_000,response:['A','B']});
  matching.mount();matching.deliver(rowA);await tick();
  assert.deepEqual(matching.results(),[['A','B']]);assert.equal(matching.storage.getItem(debtKey),null);
});

test('49 newer receipts cannot evict unresolved false proof; fallback positive cannot reverse it',async()=>{
  const h=setup({response:['A','B']});h.mount();
  h.choice.rememberExploreFollowLocalChoice685(uid,'B',false,true,NOW-31_000);
  h.social.patchExploreFollowLocalState377(uid,'B',false);h.deliver(rowA);await tick();
  for(let i=0;i<49;i++)h.choice.rememberExploreFollowLocalChoice685(uid,'other'+i,false,true,NOW+i);
  assert.equal(h.choice.readExploreFollowLocalChoice685(uid,'B'),null);
  const next=setup({storage:h.storage,cache:h.cache,origin:'page-b',response:['A','B'],
    snapshotData:{followingUids:['A','B'],followingComplete:true}});
  next.mount();next.deliver(rowA);await tick();
  assert.deepEqual(next.results(),[]);assert.ok(next.storage.getItem(debtKey));
  assert.deepEqual(plain(await next.social.getExploreFollowingUids312(next.user)),['A']);
  assert.equal(next.social.readExploreFollowMembership379(uid,'B'),false);
  assert.equal(next.social.readExploreFollowingExactCount379(uid),null);
});

test('overflowed proof debt fails closed without a new GET',async()=>{
  const h=setup();h.mount();h.queue('B',false);h.deliver(rowA);
  const debt=JSON.parse(h.storage.getItem(debtKey));
  debt.proofs=Array.from({length:97},(_,i)=>({targetUid:'p'+i,following:true,at:NOW}));
  h.storage.setItem(debtKey,JSON.stringify(debt));
  await h.flush('B');await tick();
  assert.equal(h.counts().reads,0);assert.ok(h.storage.getItem(debtKey));
  assert.equal(h.storage.getItem(seen),null);
});


test('settled ACK after missed debt detection survives receipt eviction before drain',async()=>{
  const h=setup();h.mount();h.queue('C',false,false);h.deliver(rowA);
  h.choice.rememberExploreFollowLocalChoice685(uid,'B',true,true,NOW);
  h.social.patchExploreFollowLocalState377(uid,'B',true);
  for(let i=0;i<49;i++)h.choice.rememberExploreFollowLocalChoice685(uid,'late'+i,false,true,NOW+i+1);
  assert.equal(h.choice.readExploreFollowLocalChoice685(uid,'B'),null);
  assert.ok(JSON.parse(h.storage.getItem(debtKey)).proofs.some(row=>row.targetUid==='B'&&row.following));
  await h.flush('C');await tick();
  assert.deepEqual(h.results(),[]);assert.ok(h.storage.getItem(debtKey));
  assert.equal(h.social.readExploreFollowMembership379(uid,'B'),true);
  assert.equal(h.counts().reads,1);
});

test('cached complete partial filter prefers newer settled false over retained true',async()=>{
  const {source,...valid}=overlay466(['A','B']);
  const h=setup({snapshotData:valid,response:['A']});
  await h.social.getExploreFollowingUids312(h.user);
  h.choice.rememberExploreFollowLocalChoice685(uid,'B',true,true,NOW-31_000);
  h.mount();h.deliver(rowA);await tick();
  assert.ok(h.storage.getItem(debtKey));
  h.choice.rememberExploreFollowLocalChoice685(uid,'B',false,true,NOW);
  h.social.patchExploreFollowLocalState377(uid,'B',false);
  assert.deepEqual(plain(await h.social.getExploreFollowingUids312(h.user)),['A']);
  assert.equal(h.counts().reads,1);assert.equal(h.snapshotReads(),1);
});
