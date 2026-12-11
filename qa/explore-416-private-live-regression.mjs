import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import ts from 'typescript';
const compiled = Object.fromEntries(['exploreLikeIntent416','exploreLikeService'].map(n=>[n,ts.transpileModule(fs.readFileSync('src/services/'+n+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText]));
let now=1000000, seq=0;
const timers=new Map(), db=new Map(), listeners=new Map(), post=[], privateWrites=[], publicWrites=[];
const held=[], pauses=new Set(), canonical=new Map(), canonicalPatches=[], pendingFetches=[], blockFetch=new Set(), failFetch=new Set();
const copy=v=>v==null?v:JSON.parse(JSON.stringify(v));
const tick=()=>new Promise(r=>setImmediate(r));
const drain=async()=>{for(let i=0;i<8;i++)await tick()};
function deliver(path){
  for(const sub of [...(listeners.get(path)||[])]) {
    const value=copy(db.get(path));
    if(pauses.has(sub.name+'|'+path)) held.push(()=>sub.active&&sub.cb({val:()=>copy(value)}));
    else if(sub.active) sub.cb({val:()=>copy(value)});
  }
}
function origin(){
  const text=new Map(), cache=new Map(), locks=new Map();
  return {text,cache,locks,localStorage:{getItem:k=>text.get(k)??null,setItem:(k,v)=>text.set(k,String(v)),removeItem:k=>text.delete(k)}};
}
function device(name,uid,store=origin(),known=true){
  const user={uid,getIdToken:async()=> 'mock'}, auth={currentUser:user}, authCallbacks=[], modules={}, ui=[], events=[];
  const key=x=>x.uid+':'+x.cacheKey;
  if(known)store.text.set('soridraw:explore:like-baseline:127:'+uid,'1');
  store.text.set('soridraw:explore:like-settlement-attempted:189:'+uid,'1');
  if(known&&!store.cache.has(uid+':explore-liked-state-120')) store.cache.set(uid+':explore-liked-state-120',{data:{x:false,y:false,z:false}});
  const firebase={auth,realtimeDb:{},getFirebaseAppCheckToken:async()=> 'mock'};
  const database={
    ref:(_,path)=>path,
    onValue:(path,cb)=>{const sub={name,cb,active:true};if(!listeners.has(path))listeners.set(path,[]);listeners.get(path).push(sub);cb({val:()=>copy(db.get(path))});return()=>{sub.active=false}},
    runTransaction:async(path,update)=>{
      const value=update(copy(db.get(path)));
      if(value===undefined)return {committed:false,snapshot:{val:()=>copy(db.get(path))}};
      db.set(path,copy(value));privateWrites.push({name,path,value:copy(value)});deliver(path);
      return {committed:true,snapshot:{val:()=>copy(value)}};
    },
    set:async(path,value)=>{db.set(path,copy(value));deliver(path)}
  };
  const mocks={
    '../firebase':firebase,'firebase/database':database,'firebase/auth':{onAuthStateChanged:(_,cb)=>authCallbacks.push(cb)},
    '../config/exploreEnvironment':{EXPLORE_API_BASE:'mock:',COMMON_PUBLIC_LIKE_WINDOW_ACTIVE_448:true},
    './exploreCreatorProfileCache':{rememberExploreViewerGenres:()=>{}},
    './exploreLikedTracksService':{patchExploreLikedTrackMembership:(uid,id,liked)=>canonicalPatches.push({name,uid,id,liked}),reconcileExploreLikedTrackCollectionSnapshot127:()=>{},seedExploreLikedTrackCandidates129:()=>{}},
    '../lib/cloudflareDiagnostics':{recordCloudflareResponse:()=>{}},
    './explorePublicLikeSyncService':{publishExplorePublicLikeInvalidation192:async(...args)=>publicWrites.push(args),hasSettledExplorePublicLikeSignal396:()=>false,readSettledExplorePublicLikeCount396:()=>undefined},
    './exploreEnvironmentParityPolicy':{canAdvancePersonalLikeOriginCertificate357:()=>true,shouldAttemptPersonalLikeOriginRepair358:()=>false,shouldAttemptPersonalLikeOriginSettlement359:()=>false,shouldRepairPersonalLikeOrigin357:()=>false},
    '../lib/soridrawPersistentCache':{readSoridrawPersistentCache:x=>copy(store.cache.get(key(x))),writeSoridrawPersistentCache:x=>store.cache.set(key(x),copy(x)),removeSoridrawPersistentCache:(cacheKey,uid)=>store.cache.delete(uid+':'+cacheKey)}
  };
  const window={localStorage:store.localStorage,setTimeout:(fn,ms)=>{const id=++seq;timers.set(id,{fn,at:now+ms,name});return id},clearTimeout:id=>timers.delete(id),addEventListener:()=>{},dispatchEvent:e=>events.push(e)};
  const navigator={locks:{request:async(k,fn)=>{const prior=store.locks.get(k)||Promise.resolve();const task=prior.catch(()=>{}).then(fn);store.locks.set(k,task);return task}}};
  class Clock extends Date {static now(){return now}}
  const context=vm.createContext({console,Date:Clock,window,navigator,crypto:{randomUUID},CustomEvent:class {constructor(type,init){this.type=type;this.detail=init?.detail}},URLSearchParams,fetch:async(url,init)=>{
    assert.equal(url,'mock:/v1/me/likes/batch','unexpected server read/write');
    assert.equal(init.method,'POST');const mutations=JSON.parse(init.body).mutations;post.push({name,at:now,mutations});
    if(blockFetch.has(name))await new Promise(resolve=>pendingFetches.push(resolve));
    if(failFetch.has(name))throw Error('simulated ambiguous response');
    const results=mutations.map(m=>{const k=uid+':'+m.trackId,old=canonical.get(k)||false;canonical.set(k,m.liked);return {trackId:m.trackId,liked:m.liked,likeCount:Number(old),status:old===m.liked?'already-desired':'applied',revision:post.length,operationId:m.operationId}});
    return {ok:true,json:async()=>({data:{results,publicSignalAcceptedAt:now}})};
  }});
  function load(n){
    if(modules[n])return modules[n].exports;
    const module={exports:{}};modules[n]=module;
    const req=x=>x==='./exploreLikeIntent416'?load('exploreLikeIntent416'):x in mocks?mocks[x]:(()=>{throw Error('unmocked '+x)})();
    vm.runInContext('(function(exports,module,require){'+compiled[n]+'\n})',context)(module.exports,module,req);
    return module.exports;
  }
  const api=load('exploreLikeService'),helper=load('exploreLikeIntent416');
  authCallbacks.forEach(cb=>cb(user));
  const unsub=api.subscribeExploreLikeUiSync139(uid,e=>ui.push(copy(e)));
  return {name,uid,user,auth,api,helper,ui,events,store,unsub,logout(){auth.currentUser=null;authCallbacks.forEach(cb=>cb(null))}};
}
async function advance(ms){
  now+=ms;
  const due=[...timers.entries()].filter(([,t])=>t.at<=now);
  for(const [id,t] of due)if(timers.delete(id))t.fn();
  await drain();
}
const shared=origin(),A=device('A','u',shared),A2=device('A2','u',shared),B=device('B','u'),C=device('C','other');
const membership=(d,id='x')=>d.api.readExploreTrackLikeMembership127(d.uid,id);
const count=(d,id='x',base=0)=>d.api.readExplorePrivateLikeDisplayCount416(d.uid,id)??d.api.overlayExploreLikeDisplayCounts(d.uid,[{id,likeCount:base}])[0].likeCount;
const click=async(d,id,liked,c)=>{await d.api.setExploreTrackLike(d.user,id,liked,c,'owner');await drain()};
const same=(value,expected,msg)=>assert.equal(value,expected,msg);
same(membership(A),false);
await click(A,'x',true,0);
same(membership(A2),true);same(membership(B),true);same(count(B),1);same(membership(C),false);
same(B.api.getPendingExploreLikeMutationCount('u'),0);same(post.length,0);
same(canonicalPatches.length,0,'passive tentative hint cannot patch canonical liked index');
assert.ok(!B.api.getExploreKnownLikeCandidateIds127('u',false).includes('x'));
same(B.api.overlayExploreLikeDisplayCounts('u',[{id:'x',likeCount:0}])[0].likeCount,0,'base card must remain neutral');
assert.ok(B.api.getExploreKnownLikeCandidateIds127('u').includes('x'));
assert.ok(A2.ui.some(e=>e.source==='remote-intent'&&e.liked&&e.likeCount===1));
assert.ok(B.ui.some(e=>e.source==='remote-intent'&&e.liked&&e.likeCount===1));
assert.equal(B.events.length,0,'tentative event must not escape accepted window channel');
await A2.api.getExploreLikedTrackIds(A2.user,['x']);
await advance(29999);same(post.length,0);
await advance(1);same(post.length,1,'one canonical post across same-origin tabs');
same(membership(B),true);same(B.helper.readExploreLikeIntent416('u','x'),undefined);
same(A2.helper.readExploreLikeIntent416('u','x'),undefined);
same(publicWrites.length,0,'448 remains server-only');
await click(B,'x',false,1);
same(membership(A),false);same(membership(A2),false);same(count(A,'x',1),0);
same(post.length,1);
await advance(30000);same(post.length,2);same(membership(A),false);same(A.helper.readExploreLikeIntent416('u','x'),undefined);
assert.ok(!A.api.getExploreKnownLikeCandidateIds127('u').includes('x'));
await click(A,'y',true,0);await click(A,'y',false,1);
same(membership(B,'y'),false);await advance(30001);same(post.length,2,'net zero makes no canonical post');same(B.helper.readExploreLikeIntent416('u','y'),undefined);
await click(A,'y',true,0);await click(B,'y',false,1);
same(A.api.getPendingExploreLikeMutationCount('u'),0,'ordered older unsent local op retired');
same(membership(A,'y'),false);
await advance(30000);same(post.length,3,'only explicit newer remote click submits');same(membership(A,'y'),false);
// Accepted 416 and 127 can arrive in either order. Hold B's confirmed event.
const path='userSync/u/exploreLike';pauses.add('B|'+path);
await click(A,'z',true,0);same(membership(B,'z'),true);await advance(30000);same(post.length,4);
same(B.helper.readExploreLikeIntentDetail416('u','z')?.status,'accepted');
pauses.delete('B|'+path);held.splice(0).forEach(fn=>fn());await drain();
same(B.helper.readExploreLikeIntent416('u','z'),undefined);same(membership(B,'z'),true);
const cold=device('cold','u');same(cold.helper.readExploreLikeIntent416('u','z'),undefined,'initial retained hint never paints');
B.logout();await click(A,'z',false,1);same(B.helper.readExploreLikeIntent416('u','z'),undefined,'logged out recipient stays cleared');
same(membership(C,'z'),false);same(publicWrites.length,0);
assert.ok(privateWrites.every(r=>r.path==='userSync/u/exploreLikeIntent416'));
assert.ok(post.every(r=>r.mutations.length===1));
// Finish the previous logout test's explicitly queued z unlike before
// counting the independent delta account's canonical requests.
await advance(30000);
// Independent REVIEW: A like -> B unlike -> B like, while A retires unsent.
const D=device('D','delta'),E=device('E','delta');
let n=post.length;
await click(D,'x',true,0);await click(E,'x',false,1);await click(E,'x',true,0);
same(D.api.getPendingExploreLikeMutationCount('delta'),0);
same(count(E),1);same(membership(D),true);
await advance(30001);
same(post.length,n+1,'latest explicit click survives tentative baseline equality');
same(canonical.get('delta:x'),true);
same(post.at(-1).mutations[0].baseLiked,false);
// Mirror starting true -> unlike / like / unlike.
n=post.length;await click(D,'x',false,1);await click(E,'x',true,0);await click(E,'x',false,1);
await advance(30001);same(post.length,n+1);same(canonical.get('delta:x'),false);same(count(E),0);
// Partial/unverified receiver: pending does not mutate canonical metadata;
// exact rejected terminal leaves membership unknown and emits reset.
const U=device('U','unknown',origin(),false),K=device('K','unknown');
n=post.length;const patches=canonicalPatches.length;
await click(K,'y',true,0);
same(membership(U,'y'),true);same(count(U,'y'),1);
same(U.api.readCanonicalLikeMembership416('unknown','y'),undefined);
same(U.api.hasExploreRemotePrivateHint416('unknown','y'),true);
same(U.api.reconcileExploreLikedTrackCollectionState('unknown',['y'],false).length,0);
same(canonicalPatches.length,patches);
assert.ok(U.api.getExploreKnownLikeCandidateIds127('unknown').includes('y'));
assert.ok(!U.api.getExploreKnownLikeCandidateIds127('unknown',false).includes('y'));
await click(K,'y',false,1);await advance(30001);
same(post.length,n);same(membership(U,'y'),undefined);
assert.ok(U.ui.some(e=>e.trackId==='y'&&e.privateReset416===true));
same(U.api.readExplorePrivateLikeDisplayCount416('unknown','y'),undefined);
assert.ok(!U.api.getExploreKnownLikeCandidateIds127('unknown').includes('y'));
same(canonicalPatches.length,patches);
// An in-flight predecessor in another same-origin tab must not be retired.
const sh=origin(),F=device('F','flight',sh),F2=device('F2','flight',sh),G=device('G','flight');
await click(F,'x',true,0);blockFetch.add('F');
await advance(30000);same(F.api.getPendingExploreLikeMutationCount('flight'),1);
await click(G,'x',false,1);
same(F2.api.getPendingExploreLikeMutationCount('flight'),1,'in-flight shared row protected');
const beforeFlight=post.length;
blockFetch.delete('F');pendingFetches.splice(0).forEach(fn=>fn());await drain();
await advance(30000);same(post.length,beforeFlight+1);same(canonical.get('flight:x'),false);
// Ambiguous failed predecessor is retained without automatic replay.
const M=device('M','ambiguous'),N=device('N','ambiguous');
await click(M,'x',true,0);failFetch.add('M');await advance(30000);
same(M.api.getPendingExploreLikeMutationCount('ambiguous'),1);
await click(N,'x',false,1);same(M.api.getPendingExploreLikeMutationCount('ambiguous'),1);
n=post.length;await advance(30000);same(post.length,n+1);
failFetch.delete('M');n=post.length;await advance(60000);same(post.length,n,'no ambiguous automatic replay');
// Local-only expiration of unconfirmed overlay (no canonical write).
const P=device('P','expiry'),Q=device('Q','expiry',origin(),false);
await P.helper.publishExploreLikeIntent416('expiry',{trackId:'z',ownerUid:'owner',liked:true,optimisticLikeCount:1,operationId:randomUUID()});
await drain();same(membership(Q,'z'),true);
n=post.length;await advance(3600001);same(post.length,n);same(membership(Q,'z'),undefined);
assert.ok(Q.ui.some(e=>e.trackId==='z'&&e.privateReset416===true));
// Independent review #7615534199: every bounded save that removes a
// live hint must repaint that track, not just the changed incoming track.
const R=device('R','evict'),S=device('S','evict'),T=device('T','evict',origin(),false);
const sendHint=async(d,id)=>{const op=randomUUID();await d.helper.publishExploreLikeIntent416(d.uid,{trackId:id,ownerUid:'owner',liked:true,optimisticLikeCount:1,operationId:op});await drain();return op};
const assertReset=(d,id,known,start)=>{same(membership(d,id),known);same(d.api.readExplorePrivateLikeDisplayCount416(d.uid,id),undefined);const rows=d.ui.slice(start).filter(e=>e.trackId===id);same(rows.length,1,'exactly one eviction reset');if(known===undefined)same(rows[0].privateReset416,true);else same(rows[0].liked,known);};
const startWrites=post.length,startPatches=canonicalPatches.length;
await sendHint(R,'x');same(membership(S),true);same(membership(T),true);
await advance(21*60000);same(membership(S),true);
let si=S.ui.length,ti=T.ui.length;
await sendHint(R,'y');assertReset(S,'x',false,si);assertReset(T,'x',undefined,ti);
same(membership(S,'y'),true);same(membership(T,'y'),true);
// Also prune during the public helper's exact clear, outside onValue.
const zOp=await sendHint(R,'z');await advance(21*60000);
si=S.ui.length;ti=T.ui.length;
S.helper.clearExploreLikeIntent416('evict','z',true,zOp);
T.helper.clearExploreLikeIntent416('evict','z',true,zOp);
assertReset(S,'y',false,si);assertReset(T,'y',undefined,ti);
// The exact clear itself is handled by its caller, never double-notified.
same(S.ui.slice(si).filter(e=>e.trackId==='z').length,0);
same(T.ui.slice(ti).filter(e=>e.trackId==='z').length,0);
const H=device('H','capacity'),I=device('I','capacity'),J=device('J','capacity',origin(),false);
await sendHint(H,'x');
for(let k=0;k<49;k++)await sendHint(H,'card'+k);
same(membership(I,'x'),true);same(membership(J,'x'),true);
const ii=I.ui.length,ji=J.ui.length;
await sendHint(H,'card49');
assertReset(I,'x',false,ii);assertReset(J,'x',undefined,ji);
same(Object.keys(I.helper.listExploreLikeIntents416('capacity')).length,50);
same(Object.keys(J.helper.listExploreLikeIntents416('capacity')).length,50);
same(post.length,startWrites);same(canonicalPatches.length,startPatches);
same(I.api.getPendingExploreLikeMutationCount('capacity'),0);
same(J.api.getPendingExploreLikeMutationCount('capacity'),0);
same(publicWrites.length,0);
console.log('416_EVICTION_DELTA_PASS age/capacity/exact-clear pruning, known/unknown receiver reset, no canonical writes');
const service=fs.readFileSync('src/services/exploreLikeService.ts','utf8'),page=fs.readFileSync('src/pages/ExplorePage.tsx','utf8');
assert.ok(service.includes('EXPLORE_LIKE_IDLE_FLUSH_MS_120 = 30_000'));
assert.ok(service.includes('acceptedForSignal127.length && !COMMON_PUBLIC_LIKE_WINDOW_ACTIVE_448'));
assert.ok(page.includes("if (detail.source === 'remote-intent')"));
assert.ok(page.includes('displayProfileLikedTracks416'));
assert.ok(page.includes('reconcileExploreLikedTrackCollectionState(user.uid, candidates, false)'));
assert.ok(page.includes('readExplorePrivateLikeDisplayCount416(user.uid, authorityTrack217.id)'));
assert.ok(page.includes('delete next[detail.trackId!]'));
assert.equal(page.split('!hasExploreRemotePrivateHint416(user.uid, id)').length-1,2,'both legacy hydration projections fenced');
console.log('416_REVIEW_DELTA_PASS canonical no-op separation / partial reset / in-flight and ambiguous ownership / expiry');
console.log('416_PRIVATE_LIVE_PASS two independent device contexts, two same-origin tabs, 30s/no-op/opposite/settlement order/account isolation, one mocked canonical POST per batch, no receiver-created outbox or client public write');
