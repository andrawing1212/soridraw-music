import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {createMusicNotePublicationIssuerP0} from '../functions/src/musicNotePublicationIssuerP0.ts';
import {createFenceHmac,createWorkerFenceRpcPort} from '../cloudflare/explore-worker/runtime/music-note-publication-fence-p0.mjs';
const now=()=>1800000000000,secret='isolated-test-only-0123456789abcdef',audience='qa-note-issuer';
const request={uid:'owner',sourceId:'song',operationId:'op1',target:'public',expectedEpoch:4};
function fixture(extra={}){
 let gate={uid:'owner',sourceId:'song',epoch:4,visibility:'private',allWritersVerified:true},writes=0,reads=0;
 const db={collection(name){assert.equal(name,'_musicNoteSongFences');return {doc(id){assert.equal(id,'song');return id}}},async runTransaction(work){let staged;const result=await work({async get(){reads++;return {data:()=>structuredClone(gate)}},set(ref,value){staged=structuredClone(value)}});if(staged){gate=staged;writes++}return result}};
 const run=createMusicNotePublicationIssuerP0({db,secret,audience,enabled:true,admission:async()=>true,verifySettlementProof:async(t,p)=>({...p,authoritativeNonMutation:p.outcome==='definitively-unsent'}),now,...extra});
 const hmac=createFenceHmac({subtle:webcrypto.subtle,secret,audience,now});
 const rpc=createWorkerFenceRpcPort({sign:hmac.sign,send:({authorization,rawBody})=>run(authorization,rawBody)});
 return {rpc,run,hmac,stats:()=>({gate,writes,reads})};
}
const proof=t=>({uid:t.uid,sourceId:t.sourceId,operationId:t.operationId,epoch:t.epoch,target:t.target,outcome:'committed'});
test('exact Worker HMAC + begin + durable settle + identical replay',async()=>{const f=fixture();assert.equal((await f.rpc.readPublicationEpoch(request)).epoch,4);const t=await f.rpc.beginPublication(request);assert.equal(t.epoch,5);assert.equal(f.stats().gate.pending.operationId,'op1');const ack=await f.rpc.settlePublication(t,proof(t));assert.deepEqual(f.stats().gate.lastPublication.ack,ack);assert.equal(f.stats().gate.visibility,'public');assert.equal(f.stats().writes,2);assert.deepEqual(await f.rpc.settlePublication(t,proof(t)),ack);assert.deepEqual((await f.rpc.beginPublication(request)).ack,ack);assert.equal(f.stats().writes,2)});
test('OFF and admission reject before transaction',async()=>{for(const extra of [{enabled:false},{admission:async()=>false}]){const f=fixture(extra);await assert.rejects(f.rpc.beginPublication(request),/FENCE_UNAVAILABLE/);assert.equal(f.stats().reads,0)}});
test('tampered exact body and expired signature reject before transaction',async()=>{const f=fixture();const raw=JSON.stringify({action:'begin',...request});const auth=await f.hmac.sign(raw,'soridraw-note-song-fence-v1');await assert.rejects(f.run(auth,raw+' '),/FENCE_WORKER_AUTH_REQUIRED/);const old=createFenceHmac({subtle:webcrypto.subtle,secret,audience,now:()=>now()-31000});await assert.rejects(f.run(await old.sign(raw,'soridraw-note-song-fence-v1'),raw),/FENCE_WORKER_AUTH_REQUIRED/);assert.equal(f.stats().reads,0)});
test('different owner and stale epoch cannot mutate gate',async()=>{const f=fixture();await assert.rejects(f.rpc.beginPublication({...request,uid:'other'}),/FENCE_UNAVAILABLE/);await assert.rejects(f.rpc.beginPublication({...request,expectedEpoch:3}),/FENCE_PUBLICATION_STALE/);assert.equal(f.stats().writes,0)});
test('pending and mismatched proof fail closed',async()=>{const f=fixture();const t=await f.rpc.beginPublication(request);await assert.rejects(f.rpc.beginPublication({...request,operationId:'op2'}),/FENCE_PUBLICATION_PENDING/);await assert.rejects(f.rpc.settlePublication(t,{...proof(t),epoch:6}),/FENCE_ACK_UNKNOWN/);await assert.rejects(f.rpc.settlePublication({...t,operationId:'op2'},proof({...t,operationId:'op2'})),/FENCE_STALE_TICKET/);assert.equal(f.stats().writes,1);assert.equal(f.stats().gate.pending.operationId,'op1')});
test('definitively unsent preserves old visibility',async()=>{const f=fixture();const t=await f.rpc.beginPublication(request);await f.rpc.settlePublication(t,{...proof(t),outcome:'definitively-unsent'});assert.equal(f.stats().gate.visibility,'private');assert.equal(f.stats().gate.pending,null)});

test('unverified Worker proof cannot create a terminal receipt',async()=>{const f=fixture({verifySettlementProof:undefined});const t=await f.rpc.beginPublication(request);await assert.rejects(f.rpc.settlePublication(t,proof(t)),/FENCE_UNAVAILABLE/);assert.equal(f.stats().writes,1);assert.equal(f.stats().gate.pending.operationId,'op1')});
test('trusted evidence mismatch and unproven unsent cannot clear pending',async()=>{const f=fixture({verifySettlementProof:async(t,p)=>({...p,epoch:t.epoch+1})});const t=await f.rpc.beginPublication(request);await assert.rejects(f.rpc.settlePublication(t,proof(t)),/FENCE_ACK_UNKNOWN/);assert.equal(f.stats().writes,1);const other=fixture({verifySettlementProof:async(t,p)=>({...p})});const u=await other.rpc.beginPublication(request);await assert.rejects(other.rpc.settlePublication(u,{...proof(u),outcome:'definitively-unsent'}),/FENCE_ACK_UNKNOWN/);assert.equal(other.stats().writes,1)});

test('lost begin response: identical pending ticket replays without new Firestore write',async()=>{
  const f=fixture();
  const committed=await f.rpc.beginPublication(request);
  assert.equal(f.stats().writes,1);
  const replay=await f.rpc.beginPublication({...request});
  assert.deepEqual(replay,committed);
  assert.equal(replay.replayed,undefined); // Worker expects a ticket, not terminal ACK.
  assert.equal(f.stats().writes,1);
  assert.equal(f.stats().gate.pending.operationId,request.operationId);
  assert.equal(f.stats().gate.epoch,5);
});
test('pending fence rejects different operation, target and epoch with no extra writes',async()=>{
  const f=fixture();
  const ticket=await f.rpc.beginPublication(request);
  for(const differing of [
    {...request,operationId:'another-op'},
    {...request,target:'private'},
    {...request,expectedEpoch:3},
    {...request,expectedEpoch:5},
  ])await assert.rejects(f.rpc.beginPublication(differing),/FENCE_PUBLICATION_PENDING/);
  assert.equal(f.stats().writes,1);
  assert.deepEqual(f.stats().gate.pending,{operationId:'op1',target:'public',epoch:5,expectedEpoch:4});
  assert.equal(ticket.epoch,5);
});

test('lost settle response after journal retirement replays durable exact ACK with zero extra writes',async()=>{
  let calls=0,retired=false;
  const f=fixture({verifySettlementProof:async(t,p)=>{calls++;if(retired)throw Error('FENCE_ACK_UNKNOWN');return p;}});
  const ticket=await f.rpc.beginPublication(request);
  const ack=await f.rpc.settlePublication(ticket,proof(ticket));
  retired=true;
  assert.deepEqual(await f.rpc.settlePublication(ticket,proof(ticket)),ack);
  assert.equal(calls,1);
  assert.equal(f.stats().writes,2);
  for(const altered of [{...ticket,target:'private'},{...ticket,operationId:'op2'},{...ticket,expectedEpoch:5,epoch:6}]){
    await assert.rejects(f.rpc.settlePublication(altered,proof(altered)),/FENCE_STALE_TICKET/);
  }
  await assert.rejects(f.rpc.settlePublication(ticket,{...proof(ticket),outcome:'definitively-unsent'}),/FENCE_STALE_TICKET/);
  assert.equal(calls,1);assert.equal(f.stats().writes,2);
});
test('pending ticket with retired or unavailable evidence cannot create ACK',async()=>{
  let calls=0;
  const f=fixture({verifySettlementProof:async()=>{calls++;throw Error('FENCE_ACK_UNKNOWN')}});
  const ticket=await f.rpc.beginPublication(request);
  await assert.rejects(f.rpc.settlePublication(ticket,proof(ticket)),/FENCE_ACK_UNKNOWN/);
  assert.equal(calls,1);assert.equal(f.stats().writes,1);assert.equal(f.stats().gate.pending.operationId,'op1');assert.equal(f.stats().gate.lastPublication,undefined);
});
test('durable ACK replay still requires current admission and writer authority',async()=>{
  let allowed=true;
  const f=fixture({admission:async()=>allowed});const t=await f.rpc.beginPublication(request);await f.rpc.settlePublication(t,proof(t));
  allowed=false;await assert.rejects(f.rpc.settlePublication(t,proof(t)),/FENCE_UNAVAILABLE/);
  allowed=true;f.stats().gate.allWritersVerified=false;await assert.rejects(f.rpc.settlePublication(t,proof(t)),/FENCE_UNAVAILABLE/);
  assert.equal(f.stats().writes,2);
});
