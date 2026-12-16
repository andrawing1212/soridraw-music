// Focus ONLY on the new APP103 DO connection; prior recovery 6/6 PASS reused.
// Run: node --test scripts/verify-note-103-do-connection.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {createFenceHmac} from '../cloudflare/explore-worker/runtime/music-note-publication-fence-p0.mjs';
import {createPublicationFenceIssuerTransport103} from '../cloudflare/explore-worker/runtime/music-note-fence-issuer-transport-103.mjs';
import {readFileSync} from 'node:fs';
import {
  isPublicationRecoveryDoTarget103,
  assertPublicationFenceIssuerReady103,
  readPublicationFenceBundles103,
  deliverPublicationFenceReceipt103,
} from '../cloudflare/explore-worker/runtime/publication-recovery-do-connection-103.mjs';
import {buildNote103DoCandidate,RECOVERY_ARCHIVE_103} from './build-note-103-do-candidate.mjs';

const ticket={uid:'owner',sourceId:'song',operationId:'operation1',epoch:2,target:'private'};
const proof={...ticket,outcome:'committed'};
const env=(ready='1')=>({
 SORIDRAW_CATALOG_ALL_WRITERS_READY_103:ready,
 EXPLORE_CATALOG_WRITER_103:{idFromName:x=>'S:'+x},
 EXPLORE_LIKE_BATCH_SCHEDULER:{idFromName:x=>'L:'+x},
});
const id=name=>({equals:x=>x===name});

test('OFF cannot target existing DO routes',()=>{
 assert.equal(isPublicationRecoveryDoTarget103(env('0'),id('S:music-note-publication-103:shared:track'),'shared','track'),false);
 assert.equal(isPublicationRecoveryDoTarget103({},id('any'),'shared','track'),false);
});
test('shared and local namespaces are not interchangeable',()=>{
 assert.equal(isPublicationRecoveryDoTarget103(env(),id('S:music-note-publication-103:shared:track'),'shared','track'),true);
 assert.equal(isPublicationRecoveryDoTarget103(env(),id('L:music-note-publication-103:local:track'),'local','track'),true);
 assert.equal(isPublicationRecoveryDoTarget103(env(),id('L:music-note-publication-103:shared:track'),'shared','track'),false);
 assert.equal(isPublicationRecoveryDoTarget103(env(),id('S:music-note-publication-103:local:track'),'local','track'),false);
 assert.equal(isPublicationRecoveryDoTarget103(env(),id('S:music-note-publication-103:shared:other'),'shared','track'),false);
});
test('shared fenced drain rejects unavailable issuer before any D1/R2 read',()=>{
 const active={scope:'shared',claim:{noteFenceTicketP0:ticket}};
 assert.throws(()=>assertPublicationFenceIssuerReady103(active,undefined),
  /FENCE_ACK_PROVIDER_UNAVAILABLE/);
 assert.throws(()=>assertPublicationFenceIssuerReady103(active,null),
  /FENCE_ACK_PROVIDER_UNAVAILABLE/);
 assert.doesNotThrow(()=>assertPublicationFenceIssuerReady103(active,()=>{}));
 assert.doesNotThrow(()=>assertPublicationFenceIssuerReady103({scope:'local',claim:active.claim},null));
 assert.doesNotThrow(()=>assertPublicationFenceIssuerReady103({scope:'shared',claim:{}},null));
 const source=buildNote103DoCandidate(readFileSync(RECOVERY_ARCHIVE_103,'utf8'));
 const guardAt=source.indexOf('assertPublicationFenceIssuerReady103(activeFence,this.getPublicationIssuerPort103()?.settlePublication)');
 const proofAt=source.indexOf('return drainPublicationRecovery103(this.ctx.storage,this.env.DB,');
 assert.ok(guardAt>=0 && proofAt>guardAt,'trusted issuer check must precede D1/R2 proof');
});
test('exact already-durable external terminal receipt survives issuer outage for notify replay',()=>{
 const claim={attemptId:ticket.operationId,ownerUid:ticket.uid,sourceId:ticket.sourceId,
   trackId:'track',version:12,noteFenceTicketP0:ticket};
 const receipt={trackId:'track',version:12,target:ticket.target,
   ack:{uid:ticket.uid,sourceId:ticket.sourceId,operationId:ticket.operationId,
     epoch:ticket.epoch,outcome:'committed'}};
 const journal={scope:'shared',claim,complete:true,localAcknowledged:true,
   terminalReceiptP0:receipt};
 assert.doesNotThrow(()=>assertPublicationFenceIssuerReady103(journal,null));
 for(const invalid of [
   {...receipt,version:13},
   {...receipt,ack:{...receipt.ack,epoch:3}},
   {...receipt,ack:{...receipt.ack,operationId:'different'}},
   {...receipt,ack:{...receipt.ack,outcome:'pending'}},
 ]){
   assert.throws(()=>assertPublicationFenceIssuerReady103({...journal,terminalReceiptP0:invalid},null),
     /FENCE_ACK_PROVIDER_UNAVAILABLE/);
 }
 assert.throws(()=>assertPublicationFenceIssuerReady103({...journal,terminalReceiptP0:null},null),
   /FENCE_ACK_PROVIDER_UNAVAILABLE/);
 // An exact unrelated track receipt must not be used for a new reservation.
 const otherClaim={...claim,attemptId:'new-op',noteFenceTicketP0:{...ticket,operationId:'new-op'}};
 assert.throws(()=>assertPublicationFenceIssuerReady103(
   {scope:'shared',claim:otherClaim,terminalReceiptP0:receipt},null),
   /FENCE_ACK_PROVIDER_UNAVAILABLE/);
});
test('new fenced shared reserve fails before persistent journal or D1 commit admission',()=>{
 const source=buildNote103DoCandidate(readFileSync(RECOVERY_ARCHIVE_103,'utf8'));
 const route=source.slice(source.indexOf("async fetch(request) {",source.indexOf('export class ExploreLikeBatchScheduler103')));
 const at=route.indexOf('assertPublicationFenceIssuerReady103({scope,claim},this.getPublicationIssuerPort103()?.settlePublication)');
 const reserve=route.indexOf("return Response.json(await reservePublicationRecovery103(this.ctx.storage,claim,scope));");
 assert.ok(at>=0 && reserve>at,'issuer must be checked before reservePublicationRecovery103 writes journal');
 assert.match(route.slice(Math.max(0,at-340),at),/scope === 'shared' && claim\?\.noteFenceTicketP0/);
 assert.throws(()=>assertPublicationFenceIssuerReady103({scope:'shared',claim:{noteFenceTicketP0:ticket}},null),
  /FENCE_ACK_PROVIDER_UNAVAILABLE/);
 assert.doesNotThrow(()=>assertPublicationFenceIssuerReady103({scope:'local',claim:{noteFenceTicketP0:ticket}},null));
 assert.doesNotThrow(()=>assertPublicationFenceIssuerReady103({scope:'shared',claim:{}},null));
});
test('reads exact existing owner and shared profile R2 objects; no DB access',async()=>{
 const keys=[];
 const bucket={get:async key=>{keys.push(key);return {etag:'immutable-etag',
  text:async()=>JSON.stringify(key.includes('music-note-publications')?{states:{song:{status:'private'}}}:{publicationProjection103:{generation:'g',revision:1}})};}};
 const {ownerBundle,profileBundle}=await readPublicationFenceBundles103({...env(),PROFILE_MEDIA:bucket},{ownerUid:'owner',sourceId:'song',noteFenceTicketP0:ticket});
 assert.equal(ownerBundle.states.song.status,'private');
 assert.equal(profileBundle.publicationProjection103.generation,'g');
 assert.deepEqual(keys,[
  'derived/music-note-publications/v1/owner.json',
  'internal/explore/shared-profile-v113/owner.json',
 ]);
});
test('missing R2 source or mismatched claim fails closed',async()=>{
 await assert.rejects(readPublicationFenceBundles103({...env(),PROFILE_MEDIA:{get:async()=>null}},{ownerUid:'owner',sourceId:'song',noteFenceTicketP0:ticket}),/FENCE_PROJECTION_UNAVAILABLE/);
 await assert.rejects(readPublicationFenceBundles103(env(),{ownerUid:'another',sourceId:'song',noteFenceTicketP0:ticket}),/FENCE_PROJECTION_UNAVAILABLE/);
});
test('invalid projection object or missing ETag fails closed',async()=>{
 for(const object of [{text:async()=>'{"ok":true}'},{etag:'x',text:async()=>'{'}]){
  await assert.rejects(readPublicationFenceBundles103({...env(),PROFILE_MEDIA:{get:async()=>object}},{ownerUid:'owner',sourceId:'song',noteFenceTicketP0:ticket}),/FENCE_PROJECTION_UNAVAILABLE/);
 }
});
test('absent trusted external delivery never invents an ACK',async()=>{
 await assert.rejects(deliverPublicationFenceReceipt103(ticket,proof,null),/FENCE_ACK_PROVIDER_UNAVAILABLE/);
 await assert.rejects(deliverPublicationFenceReceipt103(ticket,{...proof,operationId:'other'},async()=>proof),/FENCE_ACK_PROVIDER_UNAVAILABLE/);
});
test('only exact independently provided terminal receipt is returned',async()=>{
 let called=0;
 const ack=await deliverPublicationFenceReceipt103(ticket,proof,async(t,p)=>{called++;assert.equal(t.operationId,p.operationId);return {...p}});
 assert.equal(called,1);
 assert.deepEqual(ack,proof);
 for(const changed of [{...proof,operationId:'other'},{...proof,epoch:3},{...proof,outcome:'pending'},null]){
  await assert.rejects(deliverPublicationFenceReceipt103(ticket,proof,async()=>changed),/FENCE_ACK_UNKNOWN/);
 }
});

const issuerEnv=(overrides={})=>({...env(),
 SORIDRAW_NOTE_FENCE_ISSUER_P0_CONNECTED_103:'1',
 SORIDRAW_NOTE_FENCE_ISSUER_P0_ENDPOINT:'https://qa-issuer.asia-northeast3.run.app/',
 SORIDRAW_NOTE_FENCE_ISSUER_P0_HMAC_SECRET:'server-issuer-focus-only-secret-0123456789',
 SORIDRAW_NOTE_FENCE_ISSUER_P0_AUDIENCE:'note-issuer-qa',
 ...overrides,
});
test('issuer adapter remains OFF without all explicit configuration gates',()=>{
 assert.equal(createPublicationFenceIssuerTransport103(issuerEnv({SORIDRAW_CATALOG_ALL_WRITERS_READY_103:'0'})),null);
 assert.equal(createPublicationFenceIssuerTransport103(issuerEnv({SORIDRAW_NOTE_FENCE_ISSUER_P0_CONNECTED_103:'0'})),null);
 assert.equal(createPublicationFenceIssuerTransport103(issuerEnv({SORIDRAW_NOTE_FENCE_ISSUER_P0_HMAC_SECRET:''})),null);
 assert.equal(createPublicationFenceIssuerTransport103(issuerEnv({SORIDRAW_NOTE_FENCE_ISSUER_P0_AUDIENCE:'invalid audience'})),null);
});
test('issuer HMAC cannot be sent to localhost, arbitrary host, redirect or URL credentials',()=>{
 for(const bad of ['http://qa-issuer.asia-northeast3.run.app/',
   'https://localhost/', 'https://example.com/',
   'https://evil.example.com/?token=1',
   'https://user:pass@qa-issuer.asia-northeast3.run.app/',
   'https://qa-issuer.asia-northeast3.run.app/#fragment']){
   assert.equal(createPublicationFenceIssuerTransport103(issuerEnv({SORIDRAW_NOTE_FENCE_ISSUER_P0_ENDPOINT:bad})),null,bad);
 }
});
test('issuer adapter sends exact existing Worker HMAC and accepts only durable receiver ACK',async()=>{
 const now=()=>1800000000000,options=issuerEnv();
 const verifier=createFenceHmac({subtle:webcrypto.subtle,secret:options.SORIDRAW_NOTE_FENCE_ISSUER_P0_HMAC_SECRET,
  audience:options.SORIDRAW_NOTE_FENCE_ISSUER_P0_AUDIENCE,now});
 let sent=0;
 const makePort=(fetchImpl,extra={})=>createPublicationFenceIssuerTransport103(options,{fetchImpl,subtle:webcrypto.subtle,now,...extra});
 const signedTicket={...ticket,expectedEpoch:1};
 const client=makePort(async(url,request)=>{
  sent++;
  assert.equal(url,options.SORIDRAW_NOTE_FENCE_ISSUER_P0_ENDPOINT);
  assert.equal(request.method,'POST');
  assert.equal(request.redirect,'error');
  assert.equal(request.cache,'no-store');
  assert.equal(request.headers['content-type'],'application/json');
  assert.deepEqual(await verifier.verify(request.headers.authorization,request.body,'soridraw-note-song-fence-v1'),{role:'publication-writer'});
  assert.deepEqual(JSON.parse(request.body),{action:'settle',ticket:signedTicket,proof});
  return new Response(JSON.stringify(proof),{status:200,headers:{'content-type':'application/json'}});
 });
 assert.deepEqual(await client.settlePublication(signedTicket,proof),proof);
 assert.equal(sent,1);
 for(const returned of [{...proof,epoch:3},{...proof,outcome:'pending'}]){
  const invalid=makePort(async()=>new Response(JSON.stringify(returned),{status:200}));
  await assert.rejects(invalid.settlePublication(signedTicket,proof),/FENCE_ACK_UNKNOWN/);
 }
 const unavailable=makePort(async()=>new Response('{}',{status:503}));
 await assert.rejects(unavailable.settlePublication(signedTicket,proof),/FENCE_ACK_UNKNOWN/);
 const oversized=makePort(async()=>new Response(JSON.stringify(proof),{status:200,headers:{'content-length':'65536'}}));
 await assert.rejects(oversized.settlePublication(signedTicket,proof),/FENCE_ACK_UNKNOWN/);
});
test('chunked oversized issuer reply is cancelled without buffering the full response',async()=>{
 const opts=issuerEnv();
 const t={...ticket,expectedEpoch:1};
 let pulls=0,cancelled=false;
 const stream=new ReadableStream({
  pull(controller){pulls++;controller.enqueue(new Uint8Array(3072));},
  cancel(){cancelled=true;},
 });
 const port=createPublicationFenceIssuerTransport103(opts,{
  fetchImpl:async()=>new Response(stream,{status:200}),
  subtle:webcrypto.subtle,now:()=>1800000000000});
 await assert.rejects(port.settlePublication(t,proof),/FENCE_ACK_UNKNOWN/);
 assert.equal(cancelled,true,'remote body stream must be cancelled on byte limit');
 assert.ok(pulls<8,'remote producer should not be fully drained');
});
test('malformed reply length or 5 second max timeout cannot be treated as ACK',async()=>{
 const opts=issuerEnv();
 const t={...ticket,expectedEpoch:1};
 const malformed=createPublicationFenceIssuerTransport103(opts,{
  fetchImpl:async()=>new Response(JSON.stringify(proof),{headers:{'content-length':'not-a-number'}}),
  subtle:webcrypto.subtle,now:()=>1800000000000});
 await assert.rejects(malformed.settlePublication(t,proof),/FENCE_ACK_UNKNOWN/);
 let aborted=false;
 const stalled=createPublicationFenceIssuerTransport103(opts,{
  fetchImpl:async(_url,req)=>new Promise((_resolve,reject)=>{
   req.signal.addEventListener('abort',()=>{aborted=true;reject(Error('TEST_ABORT'))},{once:true});
  }),
  subtle:webcrypto.subtle,now:()=>1800000000000,timeoutMs:20,
 });
 await assert.rejects(stalled.settlePublication(t,proof));
 assert.equal(aborted,true,'the issuer request must be aborted on timeout');
});
test('patch exactly existing archived route and preserve original source in memory',()=>{
 const original=readFileSync(RECOVERY_ARCHIVE_103,'utf8');
 const generated=buildNote103DoCandidate(original);
 assert.notEqual(generated,original);
 assert.match(generated,/settlePublicationRecoveryClaim103\(/);
 assert.match(generated,/readFenceProjectionBundlesP0:claim=>readPublicationFenceBundles103/);
 assert.match(generated,/deliverFenceReceiptP0:\(ticket,proof\)=>deliverPublicationFenceReceipt103/);
 assert.match(generated,/isPublicationRecoveryDoTarget103\(this.env,this.ctx.id,scope,trackId\)/);
 assert.doesNotMatch(generated,/if \(!active \|\| active.claim.attemptId !== claim.attemptId\) return Response.json\(\{status:'settled'\}\)/);
 assert.match(generated,/SORIDRAW_CATALOG_ALL_WRITERS_READY_103 === '1'/);
 assert.match(generated,/APP103_NOTE_ISSUER_TRANSPORT_COMPILED_OPEN=false/);
 assert.match(generated,/createPublicationFenceIssuerTransport103/);
 assert.doesNotMatch(generated,/baseWorker\\.deliverMusicNoteFenceReceiptP0/);
 assert.equal(readFileSync(RECOVERY_ARCHIVE_103,'utf8'),original);
 assert.throws(()=>buildNote103DoCandidate(generated),/103_CANDIDATE_ANCHOR_DRIFT/);
});
