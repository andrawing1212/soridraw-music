import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createHmac} from 'node:crypto';
import vm from 'node:vm';
import ts from 'typescript';

const require=createRequire(import.meta.url);
const source=name=>readFileSync('functions/src/'+name+'.ts','utf8');
const compile=(name,modules={},sourceText=source(name))=>{
 const mod={exports:{}};
 vm.runInNewContext(ts.transpileModule(sourceText,{compilerOptions:{
  module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,
  {module:mod,exports:mod.exports,Buffer,Date,JSON,Number,Set,Map,Error,
   require:id=>{if(Object.hasOwn(modules,id))return modules[id];
    if(id==='node:crypto')return require(id);
    throw Error('unexpected synthetic dependency '+id);}}, {timeout:2500});
 return mod.exports;
};
const env=compile('exploreLikeEnvironment416');
const core=compile('exploreLikePublicRelease416');
const secret='synthetic-stage416-public-receipt-key-32';
const marker='publicLikeRelease416',signal='publicSync/exploreLike';
const map=new Map(),writes=new Map(),access=[];
let failSignal=false;
const db={ref:path=>{
 assert([marker,signal].includes(path),'unexpected marker/signal root '+path);
 return {async transaction(update){
  const prev=map.get(path)??null;
  if(path===signal&&failSignal)throw Error('synthetic signal unavailable');
  const next=update(prev);
  if(next===undefined)return {committed:false,snapshot:{val:()=>prev}};
  map.set(path,next);writes.set(path,(writes.get(path)||0)+1);
  return {committed:true,snapshot:{val:()=>next}};
 }};
}};
const modules={
 'firebase-functions/v2/https':{onRequest:(_options,handler)=>handler},
 'firebase-functions/params':{defineSecret:()=>({value:()=>secret})},
 'firebase-admin/database':{getDatabase:()=>{access.push('db');return db;}},
 './exploreLikeEnvironment416':env,
 './exploreLikePublicRelease416':core,
};
const now=Date.now();
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const claim=n=>({windowId:id(n),releaseToken:'stage416-public-'+id(n),
 deadlineAtMs:now-1000+n,signedAtMs:now,rows:[{trackId:'song',ownerUid:'owner'}]});
const invoke=async(handler,data,valid=true)=>{
 const raw=JSON.stringify(data),signature=createHmac('sha256',secret).update(raw).digest('hex');
 let status=0,body=null;
 await handler({method:'POST',rawBody:Buffer.from(raw),header:()=>valid?signature:'0'.repeat(64)},
  {status(n){status=n;return this;},json(x){body=x;return this;}});
 return {status,body};
};
const name='exploreLikePublicReleaseEndpoint416';
const off=compile(name,modules);
assert.equal((await invoke(off.publicLikeRelease416Production,claim(1))).status,503);
assert.equal((await invoke(off.publicLikeRelease416Test,claim(1))).status,503);
assert.equal(access.length,0);
assert.equal(writes.size,0);
assert.equal((await invoke(off.publicLikeRelease416Candidate,claim(1))).body.data.status,'PUBLISHED');
assert.equal(writes.get(marker),2);assert.equal(writes.get(signal),1);
// Simulate a future authorized cutover in memory only. Source remains OFF.
const flag='STAGE416_PRODUCTION_PUBLIC_RELEASE_ENDPOINT_ACTIVE=false';
assert.equal(source(name).split(flag).length,2);
const on=compile(name,modules,source(name).replace(flag,flag.replace('false','true')));
assert.equal((await invoke(on.publicLikeRelease416Production,claim(1))).body.data.status,'DUPLICATE');
assert.equal(writes.get(marker),2);assert.equal(writes.get(signal),1);
assert.equal((await invoke(on.publicLikeRelease416Test,claim(2))).status,503);
assert.equal((await invoke(on.publicLikeRelease416Production,claim(2),false)).status,403);
assert.equal(writes.get(marker),2);assert.equal(writes.get(signal),1);
failSignal=true;
assert.equal((await invoke(off.publicLikeRelease416Candidate,claim(2))).status,503);
assert.equal(map.get(marker).status,'PENDING');
failSignal=false;
assert.equal((await invoke(on.publicLikeRelease416Production,claim(2))).body.data.status,'PUBLISHED');
assert.equal(writes.get(marker),4);assert.equal(writes.get(signal),2);
assert.equal((await invoke(on.publicLikeRelease416Production,claim(1))).body.data.status,'STALE');
assert.equal(writes.get(marker),4);assert.equal(writes.get(signal),2);
assert.equal(map.has('stage416Transient/production/publicLikeRelease'),false);

const sequence=[];
const privateEndpoint=compile('exploreLikePrivateFinalEndpoint416',{
 ...modules,
 'firebase-admin/database':{getDatabase:()=>{sequence.push('db');return {};}},
 './exploreLikePrivateFinal416':{
  publishAuthenticatedPrivateFinal416:async(_db,_raw,_sig,_secret,_now,root,defer)=>{
   assert.equal(root,env.STAGE416_ENVIRONMENTS.preview.finalRoot);
   assert.equal(defer,true);sequence.push('private');return {status:'PUBLISHED',changedTrackIds:['song']};},
  markPublicWindowRegistered416:async()=>{sequence.push('checkpoint');}},
 './exploreLikeBatchSettings416':{readLikeBatchTimingAt416:async()=>({publicMinutes:5})},
 './exploreLikePublicWindowRegister416':{
  deliverPublicLikeWindow416:async()=>{sequence.push('register');return {opened:true,windowId:id(1),scheduleAtMs:now+1000};},
  ackPublicLikeWindow416:async()=>{sequence.push('ack');}},
 './exploreLikePublicTask416':{schedulePublicLikeRelease416:async()=>{sequence.push('task');}},
});
const privateClaim={uid:'synthetic',windowId:id(1),version:1,batchIds:['l069_'+now+'_synthetic']};
assert.equal((await invoke(privateEndpoint.privateLikeFinalReceipt416Production,privateClaim)).status,503);
assert.equal((await invoke(privateEndpoint.privateLikeFinalReceipt416Test,privateClaim)).status,503);
assert.deepEqual(sequence,[]);
assert.equal((await invoke(privateEndpoint.privateLikeFinalReceipt416Candidate,privateClaim)).status,200);
assert.deepEqual(sequence,['db','private','register','task','checkpoint','ack']);
assert.match(source('index'),/export \{ publicLikeRelease416Production \} from "\.\/exploreLikePublicReleaseEndpoint416"/);
assert.match(source('exploreLikePublicTask416'),/config\.environment==='preview'&&STAGE416_PREVIEW_PUBLIC_RELEASE_TASK_ACTIVE/);
assert.doesNotMatch(source('index'),/export \{ stage416ReleasePublicWindowProduction/);
console.log('APP396_416_PRODUCTION_DEFAULT_OFF_TEST_OFF_NO_IO=PASS');
console.log('APP396_416_SHARED_MARKER_CROSS_RECEIVER_DUPLICATE_PENDING_STALE_W0=PASS');
console.log('APP396_416_PRIVATE_LEGACY_FAIL_CLOSED_PREVIEW_DEFERRED_ORDER=PASS');
console.log('D1_WRITES=0; CLOUD_WRITES=0; DEPLOYMENT=0');
