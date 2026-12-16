import {createAdminFirestorePort,createAuthenticatedLyricEndpoint,createGuardedClientPort,createAuthenticatedWorkerFenceEndpoint,createWorkerFenceRpcPort} from './ports.mjs';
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

async function workerPortTests(createAuthenticatedWorkerFenceEndpoint,createWorkerFenceRpcPort) {
  const assert=(x,m)=>{if(!x)throw Error(m);};
  const rejects=async(fn,code)=>{let error;try{await fn()}catch(e){error=e}assert(error?.message===code,`expected ${code}, got ${error?.message}`);};
  const signed=(body,domain)=>domain+"|"+body; // mock only; not real cryptography
  const request={uid:"u",sourceId:"s",operationId:"op",target:"public",expectedEpoch:4};
  let count=0;
  const endpoint=createAuthenticatedWorkerFenceEndpoint({
    verifyWorker:async(auth,raw,domain)=>auth===signed(raw,domain)?{role:"publication-writer"}:null,
    fence:{readPublicationEpoch:async r=>({...r,epoch:4}),beginPublication:async r=>{count++;return {...r,epoch:5}},settlePublication:async(t,p)=>({...t,outcome:p.outcome})}
  });
  const rpc=createWorkerFenceRpcPort({sign:async(b,d)=>signed(b,d),send:endpoint});
  const state=await rpc.readPublicationEpoch({uid:"u",sourceId:"s"});assert(state.epoch===4,"epoch");
  const ticket=await rpc.beginPublication(request);assert(ticket.epoch===5&&count===1,"begin");
  const ack=await rpc.settlePublication(ticket,{...ticket,outcome:"committed"});assert(ack.outcome==="committed","settle");
  await rejects(()=>endpoint({authorization:"user-token",rawBody:JSON.stringify({action:"begin",...request})}),"FENCE_WORKER_AUTH_REQUIRED");
  const wrong=createWorkerFenceRpcPort({sign:async(b,d)=>signed(b,d),send:async()=>({...ticket,sourceId:"other"})});
  await rejects(()=>wrong.beginPublication(request),"FENCE_ACK_UNKNOWN");
  assert(count===1,"unexpected begin");
  return 5;
}
console.log('PASS Worker port checks:',await workerPortTests(createAuthenticatedWorkerFenceEndpoint,createWorkerFenceRpcPort));
