// QA-branch only: exact SERVER 103 + LEAD 1764 Cloudflare + 1763 Firebase.
// Uses real WebCrypto HMAC, original production source code, fake DO/D1/R2/Firestore.
// Never send a network request or write a deployed resource.
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {registerHooks} from 'node:module';
import {createFenceHmac,createWorkerFenceRpcPort} from
  '../cloudflare/explore-worker/runtime/music-note-publication-fence-p0.mjs';
import {createMusicNoteEvidenceHttpResponderP0,
 readMusicNoteEvidenceJournalInsideDoP0} from
  '../cloudflare/explore-worker/experiments/music-note-103-evidence-responder-p0.mjs';

registerHooks({resolve(specifier,ctx,next){
 if(specifier.endsWith('/musicNoteCanonicalEvidenceVerifierP0'))
   return next(specifier+'.ts',ctx);
 return next(specifier,ctx);
}});
const {createMusicNoteCanonicalEvidenceReadClientP0}=await import(
  '../functions/src/musicNoteCanonicalEvidenceReadClientP0.ts');
const {createMusicNotePublicationIssuerP0}=await import(
  '../functions/src/musicNotePublicationIssuerP0.ts');

const now=()=>1800000000000;
const issuerSecret='QA-ONLY-issuer-secret-aaaaaaaaaaaaaaaaaaaaaaaa';
const evidenceSecret='QA-ONLY-evidence-secret-bbbbbbbbbbbbbbbbbbbbbbbbbb';
const evidenceAudience='qa-canonical-evidence';
const issuerAudience='qa-fence-issuer';
const url='https://proof.soridraw.com/internal/note-103/evidence';
const uid='owner',sourceId='song',trackId='track-1';
const record={id:trackId,owner_uid:uid,source_id:sourceId,
 source_type:'music_note',updated_at:101,is_public:1,status:'published'};
const owner={states:{[sourceId]:{trackId,status:'public',publicationVersion103:101}},
 publicationProjection103:{generation:'generation-1',revision:7}};
const profile={publicationProjection103:{generation:'generation-1',revision:7}};
let gate={uid,sourceId,epoch:4,visibility:'private',allWritersVerified:true};
let journal=null,firestoreWrites=0,primaryReads=0,r2Reads=0,doReads=0;
const db={collection:()=>({doc:()=>sourceId}),runTransaction:async work=>{
 let staged;
 const x=await work({get:async()=>({data:()=>structuredClone(gate)}),
   set:(_,value)=>{staged=structuredClone(value);}});
 if(staged){gate=staged;firestoreWrites++}
 return x;
}};
const env={
 SORIDRAW_CATALOG_ALL_WRITERS_READY_103:'1',
 SORIDRAW_NOTE_EVIDENCE_READ_P0_CONNECTED:'1',
 SORIDRAW_NOTE_EVIDENCE_READ_P0_HMAC_SECRET:evidenceSecret,
 SORIDRAW_NOTE_EVIDENCE_READ_P0_AUDIENCE:evidenceAudience,
 PROFILE_MEDIA:{get:async key=>{
  r2Reads++;
  const isOwner=key.startsWith('derived/music-note-publications/v1/');
  const data=isOwner?owner:profile,raw=JSON.stringify(data);
  return {etag:isOwner?'etag-owner':'etag-profile',
   size:new TextEncoder().encode(raw).length,text:async()=>raw};
 }},
 DB:{prepare:sql=>{
   assert.match(sql,/WHERE id=\? AND owner_uid=\?/);
   return {bind:(track,own,src,type)=>{
     assert.deepEqual([track,own,src,type],[trackId,uid,sourceId,'music_note']);
     return {first:async()=>{primaryReads++;return structuredClone(record);}};
   }};
 }},
};
env.EXPLORE_CATALOG_WRITER_103={
 idFromName:n=>'DO:'+n,
 get:identifier=>({fetch:(target,init)=>
  readMusicNoteEvidenceJournalInsideDoP0(env,{
   id:{equals:x=>x===identifier},
   storage:{get:async()=>{doReads++;return structuredClone(journal)}},
  },new Request(target,init),trackId,{enabled:true,now,subtle:webcrypto.subtle})}),
};
const responder=createMusicNoteEvidenceHttpResponderP0(env,
 {enabled:true,now,subtle:webcrypto.subtle});
const verifier=createMusicNoteCanonicalEvidenceReadClientP0({
 enabled:true,endpoint:url,pinnedOrigin:'https://proof.soridraw.com',
 secret:evidenceSecret,audience:evidenceAudience,now,
 fetchImpl:(target,init)=>responder(new Request(target,init)),
 subtle:webcrypto.subtle,getRandomValues:a=>(a.fill(7),a),
});
const issuer=createMusicNotePublicationIssuerP0({
 db,secret:issuerSecret,audience:issuerAudience,enabled:true,
 admission:async()=>true,verifySettlementProof:verifier,now,
});
const writer=createWorkerFenceRpcPort({
 sign:(await createFenceHmac({subtle:webcrypto.subtle,
    secret:issuerSecret,audience:issuerAudience,now})).sign,
 send:({authorization,rawBody})=>issuer(authorization,rawBody),
});
const begin={uid,sourceId,operationId:'operation-1',target:'public',expectedEpoch:4};
assert.equal((await writer.readPublicationEpoch(begin)).epoch,4);
const t=await writer.beginPublication(begin);
assert.equal(t.epoch,5);
assert.equal(firestoreWrites,1);
journal={scope:'shared',complete:true,localAcknowledged:true,projectedVersion:101,
 claim:{attemptId:t.operationId,ownerUid:uid,sourceId,trackId,
  version:101,deadline:131,noteFenceTicketP0:{...t}}};
const proof={uid,sourceId,operationId:t.operationId,epoch:t.epoch,target:t.target,outcome:'committed'};
const settled=await writer.settlePublication(t,proof);
assert.deepEqual(settled,{uid,sourceId,operationId:t.operationId,epoch:5,outcome:'committed'});
assert.equal(firestoreWrites,2);
assert.equal(gate.visibility,'public');
assert.equal(doReads,1);assert.equal(primaryReads,1);assert.equal(r2Reads,2);
console.log('NOTE_103_FULL_SOURCE_CRYPTO_CHAIN=PASS; DO_READ=1 D1_PRIMARY_READ=1 R2_GET=2; MOCK_BINDINGS_ONLY');

// Once canonical DO retires its journal (as the actual 103 drain does),
// replay should use the issuer's already durable Firestore ACK without
// needing unavailable proof again. New independently reviewed issuer reads the exact durable ACK first.
journal=null;
assert.deepEqual(await writer.settlePublication(t,proof),settled);
assert.equal(firestoreWrites,2);
assert.equal(doReads,1);assert.equal(primaryReads,1);assert.equal(r2Reads,2);
await assert.rejects(writer.settlePublication(t,{...proof,outcome:'definitively-unsent'}),/FENCE_STALE_TICKET/);
assert.equal(firestoreWrites,2);
assert.equal(doReads,1);assert.equal(primaryReads,1);assert.equal(r2Reads,2);
console.log('NOTE_103_LOST_SETTLE_REPLY_REPLAY=PASS; EXACT_DURABLE_ACK; NO_EXTRA_WRITES_OR_REMOTE_READS; MOCK_BINDINGS_ONLY');
