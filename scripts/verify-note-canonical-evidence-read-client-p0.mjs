import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {registerHooks} from 'node:module';
// Node 22 strip-types preserves TS extensionless ESM imports; resolve only
// this local verified source module for focused no-build QA.
registerHooks({resolve(specifier,ctx,next){
 if(specifier.endsWith('/musicNoteCanonicalEvidenceVerifierP0')) return next(specifier+'.ts',ctx);
 return next(specifier,ctx);
}});
const {createMusicNoteCanonicalEvidenceReadClientP0}=await import('../functions/src/musicNoteCanonicalEvidenceReadClientP0.ts');
const subt=webcrypto.subtle, enc=new TextEncoder();
const url='https://proof.soridraw.com/internal/note-103/evidence';
const origin='https://proof.soridraw.com';
const audience='note-read-p0-test',secret='isolated-candidate-secret-not-for-live-abcdefghijklmnopqrstuvwxyz';
const now=()=>1800000000000;
const ticket={uid:'owner',sourceId:'song',operationId:'operation-1',target:'public',epoch:5,expectedEpoch:4};
const proof={uid:'owner',sourceId:'song',operationId:'operation-1',target:'public',epoch:5,outcome:'committed'};
const snapshot=()=>({ticket:{...ticket},
 journal:{scope:'shared',complete:true,localAcknowledged:true,projectedVersion:101,claim:{attemptId:'operation-1',ownerUid:'owner',sourceId:'song',trackId:'track-1',version:101,deadline:131,noteFenceTicketP0:{...ticket}}},
 observed:{status:'committed',row:{id:'track-1',owner_uid:'owner',source_id:'song',source_type:'music_note',updated_at:101,is_public:1,status:'published'}},
 owner:{etag:'etag-owner',value:{states:{song:{trackId:'track-1',status:'public',publicationVersion103:101}},publicationProjection103:{generation:'generation_1',revision:7}}},
 profile:{etag:'etag-profile',value:{publicationProjection103:{generation:'generation_1',revision:7}}}
});
const hex=a=>Buffer.from(a).toString('hex');
const keyP=subt.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
async function sign(purpose,ts,nonce,raw,payload){
 const k=await keyP;
 return hex(await subt.sign('HMAC',k,enc.encode(JSON.stringify(['soridraw-note-103-evidence-read-v1',audience,purpose,ts,nonce,raw,payload]))));
}
function setup({modify=()=>{},unsigned=false,tamper=false,large=false,override=()=>{},networkError=false}={}){
 const calls=[];
 const fetchImpl=async (target,request)=>{
   calls.push({target,method:request.method,redirect:request.redirect,cache:request.cache});
   if(networkError)throw Error('NETWORK');
   assert.equal(target,url);assert.equal(request.method,'POST');assert.equal(request.redirect,'error');assert.equal(request.cache,'no-store');
   const m=/^EvidenceReadV1 (\d{13})\.([0-9a-f]{32})\.([0-9a-f]{64})$/.exec(request.headers.authorization);
   assert.ok(m);assert.equal(m[3],await sign('request',m[1],m[2],request.body,''));
   const evidence=snapshot();modify(evidence);
   const payload=large?'a'.repeat(70000):JSON.stringify(evidence);
   const signature=await sign('response',m[1],m[2],request.body,payload);
   const response=new Response(payload,{status:200,headers:{'content-type':'application/json','cache-control':'no-store','x-soridraw-note-evidence-auth':unsigned?'':'EvidenceReadV1 '+m[1]+'.'+m[2]+'.'+signature}});
   if(tamper){return new Response(JSON.stringify({...evidence,observed:{status:'pending'}}),{status:200,headers:response.headers});}
   override(response);
   return response;
 };
 const args={enabled:true,endpoint:url,pinnedOrigin:origin,secret,audience,fetchImpl,subtle:subt,
  getRandomValues:a=>(a.fill(7),a),now};
 return {run:createMusicNoteCanonicalEvidenceReadClientP0(args),args,calls};
}
const fail=async x=>assert.rejects(x,/FENCE_ACK_UNKNOWN|FENCE_UNAVAILABLE/);
test('single authenticated evidence snapshot passes all DO D1 and R2 checks',async()=>{const f=setup();assert.deepEqual(await f.run(ticket,proof),proof);assert.equal(f.calls.length,1)});
test('OFF fails before network access',async()=>{const f=setup();await fail(createMusicNoteCanonicalEvidenceReadClientP0({...f.args,enabled:false})(ticket,proof));assert.equal(f.calls.length,0)});
test('unpinned redirect origin and bad endpoint path fail',async()=>{for(const changes of [{pinnedOrigin:'https://foreign.example'},{endpoint:'http://proof.soridraw.com/internal/note-103/evidence'},{endpoint:'https://proof.soridraw.com/other'},{endpoint:url+'?force=1'}]){const f=setup();await fail(createMusicNoteCanonicalEvidenceReadClientP0({...f.args,...changes})(ticket,proof));assert.equal(f.calls.length,0)}});
test('missing key or reader injected conditions fail closed',async()=>{for(const changes of [{secret:'tiny'},{subtle:undefined},{fetchImpl:undefined},{getRandomValues:undefined}]){const f=setup();await fail(createMusicNoteCanonicalEvidenceReadClientP0({...f.args,...changes})(ticket,proof));assert.equal(f.calls.length,0)}});
test('missing response signature fails before core verification',async()=>await fail(setup({unsigned:true}).run(ticket,proof)));
test('tampered response fails response MAC check',async()=>await fail(setup({tamper:true}).run(ticket,proof)));
test('bounded reader rejects chunked oversized response',async()=>await fail(setup({large:true}).run(ticket,proof)));
test('network errors never become terminal ACK',async()=>await fail(setup({networkError:true}).run(ticket,proof)));
test('different journal operation cannot certify same proof',async()=>await fail(setup({modify:x=>{x.journal.claim.attemptId='foreign'}}).run(ticket,proof)));
test('superseded primary D1 commit is rejected',async()=>await fail(setup({modify:x=>{x.observed.row.updated_at=102}}).run(ticket,proof)));
test('different R2 revision/generation rejected',async()=>await fail(setup({modify:x=>{x.profile.value.publicationProjection103.generation='another'}}).run(ticket,proof)));
test('sender cannot request definitively unsent without durable nonmutation',async()=>{const f=setup();await fail(f.run(ticket,{...proof,outcome:'definitively-unsent'}));assert.equal(f.calls.length,0)});
test('different client proof operation blocked before network access',async()=>{const f=setup();await fail(f.run({...ticket,epoch:9},proof));assert.equal(f.calls.length,0)});
