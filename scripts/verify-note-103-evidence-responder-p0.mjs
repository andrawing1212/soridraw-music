import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {createMusicNoteEvidenceHttpResponderP0,readMusicNoteEvidenceJournalInsideDoP0} from '../cloudflare/explore-worker/experiments/music-note-103-evidence-responder-p0.mjs';
const subtle=webcrypto.subtle,enc=new TextEncoder();
const clock=()=>1800000000000;
const secret='QA-only-independent-note-evidence-read-secret-0123456789abcdef';
const audience='qa-evidence-read-p0';
const DOMAIN='soridraw-note-103-evidence-read-v1';
const ticket={uid:'owner',sourceId:'song',operationId:'operation-1',target:'public',epoch:5,expectedEpoch:4};
const proofJournal={scope:'shared',complete:true,localAcknowledged:true,projectedVersion:101,
  claim:{attemptId:'operation-1',ownerUid:'owner',sourceId:'song',trackId:'track-1',version:101,deadline:131,
    noteFenceTicketP0:{...ticket}}};
const row={id:'track-1',owner_uid:'owner',source_id:'song',source_type:'music_note',updated_at:101,
  is_public:1,status:'published',lyrics:'private lyrics should never leave Cloudflare evidence',password:'secret'};
const owner=()=>({states:{song:{trackId:'track-1',status:'public',publicationVersion103:101}},
  publicationProjection103:{generation:'generation_1',revision:7},privateNotes:'do not reveal'});
const profile=()=>({publicationProjection103:{generation:'generation_1',revision:7},privateProfile:'do not reveal'});
const keyPromise=subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
const hmac=async(purpose,ts,nonce,raw,payload)=>Buffer.from(await subtle.sign('HMAC',await keyPromise,
  enc.encode(JSON.stringify([DOMAIN,audience,purpose,ts,nonce,raw,payload])))).toString('hex');
async function signedRequest(t=ticket,options={}){
  const raw=options.raw??JSON.stringify({action:'read-publication-evidence-v1',ticket:t});
  const ts=options.timestamp||String(clock());
  const nonce='07070707070707070707070707070707';
  const sig=await hmac('request',ts,nonce,raw,'');
  const authorization='EvidenceReadV1 '+ts+'.'+nonce+'.'+(options.badSignature?'0'.repeat(64):sig);
  return {request:new Request('https://proof.soridraw.com/internal/note-103/evidence'+(options.query||''),{
    method:'POST',headers:{'authorization':authorization,'content-type':'application/json'},body:raw}),raw,ts,nonce,authorization};
}
function fixture(mutator=()=>{}){
 const data={journal:structuredClone(proofJournal),row:structuredClone(row),owner:owner(),profile:profile(),
    failId:false,bodySize:0,denyDo:false,throwDb:false};
 mutator(data);
 const trace={r2:[],d1:[],do:[],storageReads:0,writes:0};
 const env={SORIDRAW_CATALOG_ALL_WRITERS_READY_103:'1',
   SORIDRAW_NOTE_EVIDENCE_READ_P0_CONNECTED:'1',
   SORIDRAW_NOTE_EVIDENCE_READ_P0_HMAC_SECRET:secret,
   SORIDRAW_NOTE_EVIDENCE_READ_P0_AUDIENCE:audience,
   PROFILE_MEDIA:{async get(key){trace.r2.push(key);const isOwner=key.startsWith('derived/');
      const value=isOwner?data.owner:data.profile;
      if(!value)return null;
      const body=JSON.stringify(value);return {etag:isOwner?'etag-owner':'etag-profile',size:data.bodySize||enc.encode(body).byteLength,
        text:async()=>body};}},
   DB:{
     prepare(sql){
       assert.match(sql,/WHERE id=\? AND owner_uid=\? AND source_id=\? AND source_type=\? LIMIT 1/);
       trace.d1.push({sql});
       return {bind(...params){
         trace.d1[trace.d1.length-1].params=params;
         return {async first(){if(data.throwDb)throw Error('D1_UNAVAILABLE');return data.row}};
       }};
     }
   },
 };
 env.EXPLORE_CATALOG_WRITER_103={idFromName:n=>'DO:'+n,get:ident=>({
   fetch:async (url,init)=>{trace.do.push({ident,url,init});if(data.denyDo)return new Response('{}',{status:503});
      return readMusicNoteEvidenceJournalInsideDoP0(env,{id:{equals:x=>!data.failId&&x===ident},
        storage:{get:async k=>(trace.storageReads++,assert.equal(k,'music-note-publication-recovery-103'),data.journal)}},
        new Request(url,init),data.journal?.claim?.trackId||'track-1',{enabled:true,now:clock,subtle});}})};
 return {env,data,trace,invoke:(request,extra={})=>createMusicNoteEvidenceHttpResponderP0(env,
   {enabled:true,now:clock,subtle,...extra})(request)};
}
const denied=async(r)=>assert.equal(r.status,503);
test('authenticated exact DO journal + primary D1 PK + owner/profile R2 two GET -> response signature',async()=>{
  const f=fixture();const {request,raw,ts,nonce}=await signedRequest();
  const res=await f.invoke(request);assert.equal(res.status,200);
  assert.equal(res.headers.get('cache-control'),'no-store');
  const payload=await res.text();const sig=await hmac('response',ts,nonce,raw,payload);
  assert.equal(res.headers.get('x-soridraw-note-evidence-auth'),'EvidenceReadV1 '+ts+'.'+nonce+'.'+sig);
  const p=JSON.parse(payload);assert.deepEqual(p.ticket,ticket);
  assert.equal(p.journal.claim.attemptId,'operation-1');assert.equal(p.observed.status,'committed');
  assert.equal(p.owner.etag,'etag-owner');assert.equal(p.profile.etag,'etag-profile');
  assert.ok(!payload.includes('private lyrics'));assert.ok(!payload.includes('privateNotes'));
  assert.equal(f.trace.r2.length,2);assert.equal(f.trace.d1.length,1);assert.equal(f.trace.do.length,1);
  assert.equal(f.trace.storageReads,1,'shared DO journal read is bounded to one after auth');
  assert.deepEqual(f.trace.d1[0].params,['track-1','owner','song','music_note']);assert.equal(f.trace.writes,0);
});
test('default OFF rejects before cost',async()=>{
 const f=fixture();const {request}=await signedRequest();const res=await createMusicNoteEvidenceHttpResponderP0(f.env,{now:clock,subtle})(request);
 await denied(res);assert.equal(f.trace.r2.length,0);
});
test('missing global writer or connect gate rejects before cost',async()=>{
 for(const gate of ['SORIDRAW_NOTE_EVIDENCE_READ_P0_CONNECTED','SORIDRAW_CATALOG_ALL_WRITERS_READY_103']){
  const f=fixture();delete f.env[gate];await denied(await f.invoke((await signedRequest()).request));assert.equal(f.trace.r2.length,0);
 }
});
test('invalid HMAC and stale timestamp rejected before R2 or D1',async()=>{
 for(const opts of [{badSignature:true},{timestamp:'1799999900000'}]){
   const f=fixture();await denied(await f.invoke((await signedRequest(ticket,opts)).request));assert.equal(f.trace.r2.length,0);
 }
});
test('unknown source or malformed ticket rejected before paid read',async()=>{
 for(const t of [{...ticket,sourceId:'../../unsafe'}, {...ticket,epoch:7}, {...ticket,target:'absent'}]){
   const f=fixture();await denied(await f.invoke((await signedRequest(t)).request));assert.equal(f.trace.r2.length,0);
 }
});
test('query string forbidden and request method not POST',async()=>{
 const f=fixture();await denied(await f.invoke((await signedRequest(ticket,{query:'?debug=1'})).request));
 const req=new Request('https://proof.soridraw.com/internal/note-103/evidence',{method:'GET'});
 await denied(await f.invoke(req));assert.equal(f.trace.r2.length,0);
});
test('R2 owner locator cannot spoof D1 row/track owner',async()=>{
 const f=fixture(d=>{d.owner.states.song.trackId='fake-track';});
 await denied(await f.invoke((await signedRequest()).request));assert.equal(f.trace.r2.length,1);
});
test('DO claim not exact operation/ticket/version fails before D1 read',async()=>{
 for(const modify of [d=>d.journal.claim.attemptId='wrong',d=>d.journal.claim.noteFenceTicketP0.epoch=8,
   d=>d.journal.complete=false,d=>d.journal.projectedVersion=100]){
  const f=fixture(modify);await denied(await f.invoke((await signedRequest()).request));assert.equal(f.trace.d1.length,0);
 }
});
test('shared DO identity mismatch or refusal prevents D1 & R2 profile reads',async()=>{
 for(const modify of [d=>d.failId=true,d=>d.denyDo=true]){
  const f=fixture(modify);await denied(await f.invoke((await signedRequest()).request));assert.equal(f.trace.d1.length,0);
 }
});
test('D1 superseded version/private or owner mismatch cannot create evidence',async()=>{
 for(const modify of [d=>d.row.updated_at=102,d=>d.row.owner_uid='other',d=>d.row.is_public=0,d=>d.throwDb=true]){
   const f=fixture(modify);await denied(await f.invoke((await signedRequest()).request));assert.equal(f.trace.r2.length,1);
 }
});
test('R2 profile generation/owner version mismatch is rejected',async()=>{
 for(const modify of [d=>d.profile.publicationProjection103.generation='other',
    d=>d.owner.states.song.publicationVersion103=100,d=>d.profile.publicationProjection103.revision=2]){
   const f=fixture(modify);await denied(await f.invoke((await signedRequest()).request));assert.equal(f.trace.r2.length,2);
 }
});
test('oversized owner R2 object is rejected (no D1 read)',async()=>{
 const f=fixture(d=>d.bodySize=300000);await denied(await f.invoke((await signedRequest()).request));assert.equal(f.trace.d1.length,0);
});
test('private exact operation evidence succeeds without exposing private note data',async()=>{
 const t={...ticket,target:'private'};
 const f=fixture(d=>{d.journal.claim.noteFenceTicketP0.target='private';d.row.is_public=0;d.row.status='unpublished';d.owner.states.song.status='private'});
 const res=await f.invoke((await signedRequest(t)).request);assert.equal(res.status,200);
 const snapshot=await res.json();assert.equal(snapshot.owner.value.states.song.status,'private');assert.equal(snapshot.observed.row.is_public,0);
});
test('DO journal direct request with wrong identity cannot reveal anything',async()=>{
 const f=fixture();const {request,authorization,raw}=await signedRequest();
 const result=await readMusicNoteEvidenceJournalInsideDoP0(f.env,{id:{equals:()=>false},storage:{get:async()=>{throw Error('SHOULD_NOT_READ')}}},
  new Request('https://soridraw.internal/internal/note-103/journal',{method:'POST',headers:{authorization},body:raw}),
 'track-1',{enabled:true,now:clock,subtle});await denied(result);
});

test('internal DO journal fetch auth rejects before any storage read',async()=>{
 const f=fixture();const signed=await signedRequest(ticket,{badSignature:true});
 const result=await readMusicNoteEvidenceJournalInsideDoP0(f.env,{
   id:{equals:x=>x==='DO:music-note-publication-103:shared:track-1'},
   storage:{get:async()=>{f.trace.storageReads++;throw Error('STORAGE_READ_BEFORE_AUTH')}}},
 },new Request('https://soridraw.internal/internal/note-103/journal',{
   method:'POST',headers:{authorization:signed.authorization,
     'x-soridraw-note-track-id':'track-1'},body:signed.raw}),
 'track-1',{enabled:true,now:clock,subtle});
 await denied(result);assert.equal(f.trace.storageReads,0);
});
test('exact Worker-to-DO internal track hint differs from client-supplied ticket',async()=>{
 const f=fixture();
 const {request}=await signedRequest();
 const result=await f.invoke(request);assert.equal(result.status,200);
 const h=f.trace.do[0].init.headers;
 assert.equal(h['x-soridraw-note-track-id'],'track-1');
 assert.equal(f.trace.storageReads,1);
});
