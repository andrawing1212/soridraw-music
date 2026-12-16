import {test} from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {createFenceHmac,createFirebaseFenceHandlers,createWorkerFenceConnection,createClientFenceConnection} from './httpConnection.mjs';
const secret='isolated-test-secret-not-a-real-credential-1234567890',audience='isolated-fence';
const domain='soridraw-note-song-fence-v1';
let clock=1700000000000;
const now=()=>clock;
const subtle=webcrypto.subtle;
test('real HMAC rejects modified body, domain, audience, expiry and signature',async()=>{
 const a=createFenceHmac({subtle,secret,audience,now}),b=createFenceHmac({subtle,secret,audience:'other',now});
 const raw='{"action":"epoch"}',h=await a.sign(raw,domain);
 assert.equal((await a.verify(h,raw,domain)).role,'publication-writer');
 assert.equal(await a.verify(h,raw+' ',domain),null);
 assert.equal(await a.verify(h,raw,'other'),null);
 assert.equal(await b.verify(h,raw,domain),null);
 const last=h.slice(-1);assert.equal(await a.verify(h.slice(0,-1)+(last==='0'?'1':'0'),raw,domain),null);
 clock+=30001;assert.equal(await a.verify(h,raw,domain),null);clock-=30001;
});
function fixture(){
 const copy=x=>structuredClone(x);
 const data=new Map([['_musicNoteSongFences/s',{uid:'u',sourceId:'s',visibility:'private',epoch:0,pending:null,allWritersVerified:true}],['favorites/s',{uid:'u',lyrics:{korean:'old'}}]]);
 let tail=Promise.resolve(),songWrites=0,d1Writes=0;
 const db={collection:name=>({doc:id=>name+'/'+id}),runTransaction:fn=>{
  const task=tail.then(async()=>{
   const staged=new Map();
   const result=await fn({get:async key=>({exists:data.has(key),data:()=>copy(data.get(key))}),set:(key,v)=>staged.set(key,copy(v)),update:(key,v)=>staged.set(key,{...copy(data.get(key)),...copy(v)})});
   for(const [key,v] of staged){data.set(key,v);if(key==='favorites/s')songWrites++;}
   return result;
  });tail=task.catch(()=>{});return task;
 }};
 const auth={verifyIdToken:async(token,revoked)=>{assert.equal(revoked,true);if(token!=='token-u')throw Error('invalid');return {uid:'u'};}};
 const h=createFirebaseFenceHandlers({db,auth,subtle,secret,audience,now,fingerprint:s=>s.lyrics.korean,prepareLyricPatch:(s,p)=>({...p,lyrics:{...s.lyrics,...p.lyrics},updatedAtMs:Math.max(1700000000000,Number(s.updatedAtMs||0)+1)})});
 const fakeFetch=async(url,init)=>{
  assert.equal(init.redirect,'error');
  const handler=url.endsWith('/worker')?h.worker:h.user;
  let status=200,out;
  const res={set(){},status(x){status=x;return this;},json(x){out=x;return this;}};
  await handler({method:init.method,rawBody:Buffer.from(init.body),get:k=>init.headers[k]},res);
  return {ok:status===200,status,json:async()=>out};
 };
 const browserAuth={currentUser:{uid:'u',getIdToken:async()=>'token-u'}};
 const client=createClientFenceConnection({auth:browserAuth,endpoint:'https://qa.invalid/user',fetchImpl:fakeFetch});
 const worker=createWorkerFenceConnection({subtle,secret,audience,now,endpoint:'https://qa.invalid/worker',fetchImpl:fakeFetch,performExistingPublication:async t=>{d1Writes++;return {...t,outcome:'committed'};}});
 const req={uid:'u',sourceId:'s',operationId:'lyric1',expectedEpoch:0,expectedFingerprint:'old',patch:{lyrics:{korean:'new'}}};
 return {data,client,worker,req,fakeFetch,browserAuth,stats:()=>({songWrites,d1Writes})};
}
test('HTTP integration: canonical lyric save, exact ACK replay, then publication',async()=>{
 const x=fixture();assert.equal((await x.client.eligibility('u','s')).epoch,0);
 const ack=await x.client.save(x.req);assert.equal(ack.epoch,1);
 assert.deepEqual(ack.committedUpdates,{lyrics:{korean:'new'},updatedAtMs:1700000000000});
 const replay=await x.client.save(x.req);assert.equal(replay.replayed,true);assert.deepEqual(replay.committedUpdates,ack.committedUpdates);
 const state=await x.worker.readPublicationEpoch({uid:'u',sourceId:'s'});
 const p={uid:'u',sourceId:'s',operationId:'pub1',target:'public',expectedEpoch:state.epoch};
 await x.worker.guardedPublication(p);await x.worker.guardedPublication(p);
 assert.deepEqual(x.stats(),{songWrites:1,d1Writes:1});
 assert.equal(x.data.get('_musicNoteSongFences/s').visibility,'public');
});
test('HTTP integration: publication wins and old lyric request rejected',async()=>{
 const x=fixture();await x.worker.guardedPublication({uid:'u',sourceId:'s',operationId:'pub1',target:'public',expectedEpoch:0});
 await assert.rejects(()=>x.client.save(x.req),/FENCE_ACK_UNKNOWN/);
 assert.deepEqual(x.stats(),{songWrites:0,d1Writes:1});
});
test('HTTP integration: user token cannot call Worker endpoint; identity drift fails',async()=>{
 const x=fixture();const a=await x.fakeFetch('https://qa.invalid/worker',{method:'POST',redirect:'error',headers:{authorization:'Bearer token-u'},body:JSON.stringify({action:'epoch',uid:'u',sourceId:'s'})});
 assert.equal(a.status,401);
 x.browserAuth.currentUser={uid:'other',getIdToken:async()=>'token-u'};
 await assert.rejects(()=>x.client.save(x.req),/FENCE_AUTH_REQUIRED/);
 assert.deepEqual(x.stats(),{songWrites:0,d1Writes:0});
});
test('HTTP eligibility rejects missing, wrong-owner, hidden, trashed, deleted and read-only canonical songs',async()=>{
 const states=[null,{uid:'other'},{uid:'u',hidden:true},{uid:'u',favoriteHidden:true},{uid:'u',sharedReadOnly:true},{uid:'u',deletedAt:1},{uid:'u',trashedAt:1},{uid:'u',favoriteRemoved:true},{uid:'u',saved:false}];
 for(const song of states){
  const x=fixture();if(song===null)x.data.delete('favorites/s');else x.data.set('favorites/s',song);
  await assert.rejects(()=>x.client.eligibility('u','s'),/FENCE_ACK_UNKNOWN/);
  assert.deepEqual(x.stats(),{songWrites:0,d1Writes:0});
 }
});
