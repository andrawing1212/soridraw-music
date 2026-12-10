import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {createMusicNotePublicationIssuerP0} from '../functions/src/musicNotePublicationIssuerP0.ts';
const now=()=>1800000000000;
const secret='isolated-test-only-issuer-terminal-reply-secret-0123456789';
const audience='qa-note-terminal-reply';
const init={uid:'owner',sourceId:'song',operationId:'operation-1',target:'public',expectedEpoch:4};
function fixture({missingVerifier=false}={}){
 let gate={uid:'owner',sourceId:'song',epoch:4,visibility:'private',allWritersVerified:true};
 let writes=0,reads=0,verifyCalls=0,retired=false,admissionAllowed=true;
 const db={collection:(_name)=>({doc:(_id)=>'_musicNoteSongFences/song'}),
  runTransaction:async fn=>{
   let staged;
   const out=await fn({get:async()=>{reads++;return {data:()=>structuredClone(gate)}},
     set:(_ref,value)=>{staged=structuredClone(value)}});
   if(staged){gate=staged;writes++}return out;
  }};
 const opts={db,secret,audience,enabled:true,now,
   admission:async()=>admissionAllowed,
   verifySettlementProof:async(_ticket,proof)=>{
     verifyCalls++;
     if(retired)throw Error('FENCE_ACK_UNKNOWN');
     return {...proof,authoritativeNonMutation:proof.outcome==='definitively-unsent'};
   }};
 if(missingVerifier)opts.verifySettlementProof=undefined;
 const issuer=createMusicNotePublicationIssuerP0(opts);
 const call=(body,{tamper=false}={})=>{
   const raw=JSON.stringify(body),stamp=String(now());
   const mac=createHmac('sha256',secret).update(JSON.stringify(['soridraw-note-song-fence-v1',audience,stamp,raw])).digest('hex');
   return issuer(`FenceV1 ${stamp}.${mac}`,tamper?raw+' ':raw);
 };
 return {call,retire:()=>{retired=true},revoke:()=>{gate.allWritersVerified=false},
   disallow:()=>{admissionAllowed=false},stats:()=>({gate,writes,reads,verifyCalls})};
}
const proof=t=>({uid:t.uid,sourceId:t.sourceId,operationId:t.operationId,epoch:t.epoch,target:t.target,outcome:'committed'});
const settle=(t,p)=>({action:'settle',ticket:t,proof:p??proof(t)});
async function settled(){const f=fixture(),t=await f.call({action:'begin',...init});const p=proof(t);const ack=await f.call(settle(t,p));return {f,t,p,ack};}
test('first settle keeps exactly one Firestore transaction; no added fallback read',async()=>{
 const f=fixture(),t=await f.call({action:'begin',...init});
 assert.deepEqual(f.stats().reads,1);
 await f.call(settle(t));
 assert.deepEqual({reads:f.stats().reads,writes:f.stats().writes,verifyCalls:f.stats().verifyCalls},{reads:2,writes:2,verifyCalls:1});
});
test('durable ACK replays after HTTP reply loss and DO terminal journal retirement: no extra write',async()=>{
 const {f,t,p,ack}=await settled();const before=f.stats();f.retire();
 const replay=await f.call(settle(t,p));
 assert.deepEqual(replay,ack);
 assert.equal(f.stats().writes,before.writes);
 assert.equal(f.stats().reads,before.reads+1);
 assert.equal(f.stats().verifyCalls,before.verifyCalls+1);
 assert.equal(f.stats().gate.pending,null);
});
test('retired journal without existing ACK cannot certify a new settle',async()=>{
 const f=fixture(),t=await f.call({action:'begin',...init});f.retire();
 await assert.rejects(f.call(settle(t)),/FENCE_ACK_UNKNOWN/);
 assert.equal(f.stats().writes,1);
 assert.equal(f.stats().gate.pending.operationId,t.operationId);
});
test('terminal replay rejects wrong operation, target, epoch, outcome and never writes',async()=>{
 const {f,t}=await settled();f.retire();
 const pairs=[
   [{...t,operationId:'other-op'},proof({...t,operationId:'other-op'})],
   [{...t,target:'private'},proof({...t,target:'private'})],
   [{...t,epoch:t.epoch+1,expectedEpoch:t.expectedEpoch+1},proof({...t,epoch:t.epoch+1,expectedEpoch:t.expectedEpoch+1})],
   [t,{...proof(t),outcome:'definitively-unsent'}],
 ];
 for(const [ticket,p] of pairs)await assert.rejects(f.call(settle(ticket,p)),/FENCE_ACK_UNKNOWN/);
 assert.equal(f.stats().writes,2);
});
test('HMAC and admission still precede durable receipt fallback',async()=>{
 const {f,t}=await settled();f.retire();let reads=f.stats().reads;
 await assert.rejects(f.call(settle(t),{tamper:true}),/FENCE_WORKER_AUTH_REQUIRED/);
 assert.equal(f.stats().reads,reads);
 f.disallow();await assert.rejects(f.call(settle(t)),/FENCE_UNAVAILABLE/);
 assert.equal(f.stats().reads,reads);
});
test('revoked all-writers authorization does not replay a prior ACK',async()=>{
 const {f,t}=await settled();f.retire();f.revoke();
 await assert.rejects(f.call(settle(t)),/FENCE_ACK_UNKNOWN/);
 assert.equal(f.stats().writes,2);
});
test('missing verifier cannot issue new ACK and does not activate replay fallback',async()=>{
 const f=fixture({missingVerifier:true}),t=await f.call({action:'begin',...init});
 await assert.rejects(f.call(settle(t)),/FENCE_UNAVAILABLE/);
 assert.equal(f.stats().writes,1);
});
test('invalid proof identity is denied before fallback transaction',async()=>{
 const {f,t}=await settled();f.retire();const before=f.stats().reads;
 await assert.rejects(f.call(settle(t,{...proof(t),uid:'stranger'})),/FENCE_ACK_UNKNOWN/);
 assert.equal(f.stats().reads,before);
});
