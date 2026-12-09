import {createAdminFirestorePort,createAuthenticatedLyricEndpoint,createGuardedClientPort} from './ports.mjs';
async function adapterTests(createAdminFirestorePort,createAuthenticatedLyricEndpoint,createGuardedClientPort) {
  const assert=(x,m)=>{if(!x)throw Error(m);};
  const rejects=async(fn,code)=>{let error;try{await fn()}catch(e){error=e}assert(error?.message===code,`expected ${code}`);};
  const seen=[];
  const db={collection:c=>({doc:id=>`${c}/${id}`}),runTransaction:async f=>f({
    get:async ref=>{seen.push(["get",ref]);return {exists:true,data:()=>({uid:"u"})}},
    set:(ref,v)=>seen.push(["set",ref,v]),update:(ref,v)=>seen.push(["update",ref,v])})};
  const tx=createAdminFirestorePort(db);
  await tx("u","s",async p=>{await p.getGate();await p.getSong();p.updateSong({lyrics:"x"});p.setGate({epoch:1});});
  assert(seen.map(x=>x.slice(0,2).join(" ")).join("|")==="get _musicNoteSongFences/s|get favorites/s|update favorites/s|set _musicNoteSongFences/s","transaction paths/order");
  let saved=null;
  const endpoint=createAuthenticatedLyricEndpoint({verifyUser:async token=>token==="ok"?{uid:"u"}:null,
    fence:{readPrivateEligibility:async r=>r,saveLyrics:async r=>{saved=r;return {ok:true}}}});
  await rejects(()=>endpoint({authorization:"bad",body:{action:"save",sourceId:"s"}}),"FENCE_AUTH_REQUIRED");
  await rejects(()=>endpoint({authorization:"ok",body:{action:"save",uid:"other",sourceId:"s"}}),"FENCE_AUTH_REQUIRED");
  await endpoint({authorization:"ok",body:{action:"save",sourceId:"s",operationId:"op",expectedEpoch:0,expectedFingerprint:"old",patch:{lyrics:{korean:"new"}}}});
  assert(saved.uid==="u"&&saved.sourceId==="s"&&saved.operationId==="op","auth routing");
  const request={uid:"u",sourceId:"s",operationId:"op",expectedEpoch:0,expectedFingerprint:"old",patch:{}};
  let sent,checks=0;
  const client=createGuardedClientPort({send:async body=>{sent=body;return {ok:true}},requireExactLyricAck:(a,r)=>{checks++;assert(r.uid==="u"&&r.operationId==="op","ack identity");return a;}});
  await client(request);assert(!Object.hasOwn(sent,"uid")&&sent.operationId==="op"&&checks===1,"request");
  const broken=createGuardedClientPort({send:async()=>{throw Error("network")},requireExactLyricAck:()=>{throw Error("should not run")}});
  await rejects(()=>broken(request),"network");
  return 5;
}
console.log('PASS adapter checks:',await adapterTests(createAdminFirestorePort,createAuthenticatedLyricEndpoint,createGuardedClientPort));
