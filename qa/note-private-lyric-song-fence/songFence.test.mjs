import {createSongFence,createWorkerPublicationAdapter,requireExactLyricAck} from './songFence.mjs';
async function runFocusedTests(createSongFence,createWorkerPublicationAdapter,requireExactLyricAck) {
  const copy=x=>JSON.parse(JSON.stringify(x));
  const assert=(condition,msg)=>{if(!condition)throw Error(msg);};
  const reject=async(fn,code)=>{let got="";try{await fn();}catch(e){got=e.message;}assert(got===code,`expected ${code}, got ${got}`);};
  const fresh=()=>{
    let gate={uid:"u",sourceId:"s",visibility:"private",epoch:0,pending:null,allWritersVerified:true},song={uid:"u",lyrics:{korean:"old"}},tail=Promise.resolve(),songWrites=0,gateWrites=0,d1Writes=0,d1Visibility="private";
    const transaction=(uid,id,fn)=>{
      const task=tail.then(async()=>{
        let g=copy(gate),s=copy(song),gw=0,sw=0;
        const result=await fn({getGate:async()=>copy(g),getSong:async()=>copy(s),setGate:x=>{g=copy(x);gw++;},updateSong:x=>{s={...s,...copy(x)};sw++;}});
        gate=g;song=s;gateWrites+=gw;songWrites+=sw;return result;
      });tail=task.catch(()=>{});return task;
    };
    const fence=createSongFence({transaction,fingerprint:s=>s.lyrics.korean,prepareLyricPatch:(s,p)=>p,digest:async x=>JSON.stringify(x)});
    const request={uid:"u",sourceId:"s",operationId:"lyric1",expectedEpoch:0,expectedFingerprint:"old",patch:{lyrics:{korean:"new"}}};
    const pub={uid:"u",sourceId:"s",operationId:"pub1",target:"public",expectedEpoch:0};
    const apply=async t=>{d1Writes++;d1Visibility=t.target;return {...t,outcome:"committed"};};
    return {fence,request,pub,apply,stats:()=>({gate,song,songWrites,gateWrites,d1Writes,d1Visibility}),changeGate:x=>{gate={...gate,...x};}};
  };
  const results=[];
  const test=async(name,fn)=>{try{await fn();results.push({name,pass:true});}catch(e){results.push({name,pass:false,error:e.message});}};
  await test("publication wins: stale private save rejected",async()=>{const x=fresh();const t=await x.fence.beginPublication(x.pub);await reject(()=>x.fence.saveLyrics(x.request),"FENCE_NOT_PRIVATE");await x.fence.settlePublication(t,await x.apply(t));assert(x.stats().songWrites===0&&x.stats().d1Writes===1,"writes");});
  await test("lyric wins: publication reads committed lyric after admission",async()=>{const x=fresh();const a=await x.fence.saveLyrics(x.request);requireExactLyricAck(a,x.request);const worker=createWorkerPublicationAdapter({fence:x.fence,performExistingPublication:async t=>{assert(x.stats().song.lyrics.korean==="new","stale source");return x.apply(t);}});await worker({...x.pub,expectedEpoch:1});assert(x.stats().songWrites===1&&x.stats().d1Writes===1,"writes");});
  await test("lost publication ACK: persistent pending, no repeat",async()=>{const x=fresh();const worker=createWorkerPublicationAdapter({fence:x.fence,performExistingPublication:async t=>{await x.apply(t);throw Error("lost");}});await reject(()=>worker(x.pub),"lost");await reject(()=>worker(x.pub),"FENCE_PUBLICATION_PENDING");await reject(()=>x.fence.saveLyrics(x.request),"FENCE_NOT_PRIVATE");assert(x.stats().d1Writes===1&&x.stats().songWrites===0,"replay");});
  await test("lost lyric ACK: exact replay no second canonical write",async()=>{const x=fresh();await x.fence.saveLyrics(x.request);const a=await x.fence.saveLyrics(x.request);requireExactLyricAck(a,x.request);assert(a.replayed&&x.stats().songWrites===1&&x.stats().gateWrites===1&&x.stats().d1Writes===0,"replay");});
  await test("reused operation with different payload blocked",async()=>{const x=fresh();await x.fence.saveLyrics(x.request);await reject(()=>x.fence.saveLyrics({...x.request,patch:{lyrics:{korean:"other"}}}),"FENCE_REPLAY_MISMATCH");});
  await test("public-private ABA invalidates old eligibility",async()=>{const x=fresh();let t=await x.fence.beginPublication(x.pub);await x.fence.settlePublication(t,await x.apply(t));t=await x.fence.beginPublication({...x.pub,operationId:"pub2",target:"private",expectedEpoch:1});await x.fence.settlePublication(t,await x.apply(t));await reject(()=>x.fence.saveLyrics(x.request),"FENCE_NOT_PRIVATE");});
  await test("unverified writers fail closed",async()=>{const x=fresh();x.changeGate({allWritersVerified:false});await reject(()=>x.fence.saveLyrics(x.request),"FENCE_UNAVAILABLE");await reject(()=>x.fence.beginPublication(x.pub),"FENCE_UNAVAILABLE");});
  await test("owner and source mismatch",async()=>{const x=fresh();await reject(()=>x.fence.saveLyrics({...x.request,uid:"other"}),"FENCE_UNAVAILABLE");await reject(()=>x.fence.saveLyrics({...x.request,sourceId:"other"}),"FENCE_UNAVAILABLE");});
  await test("stale fingerprint and forbidden patch rejected",async()=>{const x=fresh();await reject(()=>x.fence.saveLyrics({...x.request,expectedFingerprint:"stale"}),"FENCE_LYRIC_CONFLICT");await reject(()=>x.fence.saveLyrics({...x.request,patch:{uid:"other"}}),"FENCE_PATCH_INVALID");assert(x.stats().songWrites===0,"write");});
  await test("bad publication ACK cannot release fence",async()=>{const x=fresh();const t=await x.fence.beginPublication(x.pub);await reject(()=>x.fence.settlePublication(t,{...t,sourceId:"wrong",outcome:"committed"}),"FENCE_ACK_UNKNOWN");assert(x.stats().gate.pending!==null,"released");});
  await test("definitively unsent publication permits new eligibility only",async()=>{const x=fresh();const t=await x.fence.beginPublication(x.pub);await x.fence.settlePublication(t,{...t,outcome:"definitively-unsent"});await reject(()=>x.fence.saveLyrics(x.request),"FENCE_NOT_PRIVATE");const e=await x.fence.readPrivateEligibility(x.request);await x.fence.saveLyrics({...x.request,expectedEpoch:e.epoch});assert(x.stats().d1Writes===0,"D1 write");});
  await test("malformed client ACK fails closed",async()=>{const x=fresh();await reject(async()=>requireExactLyricAck({ok:true,operationId:"lyric1"},x.request),"FENCE_ACK_UNKNOWN");});
  await test("simultaneous save/publication uses one transaction order",async()=>{const x=fresh();const [a,b]=await Promise.allSettled([x.fence.beginPublication(x.pub),x.fence.saveLyrics(x.request)]);assert(a.status==="fulfilled"&&b.status==="rejected"&&b.reason.message==="FENCE_NOT_PRIVATE"&&x.stats().songWrites===0,"race");});
  await test("settled publication replay does not issue a second D1 write",async()=>{const x=fresh();const worker=createWorkerPublicationAdapter({fence:x.fence,performExistingPublication:x.apply});const a=await worker(x.pub);const b=await worker(x.pub);assert(a.epoch===b.epoch&&x.stats().d1Writes===1,"duplicate D1 write");});
  await test("older publication request rejected after later operation",async()=>{const x=fresh();const worker=createWorkerPublicationAdapter({fence:x.fence,performExistingPublication:x.apply});await worker(x.pub);await worker({...x.pub,operationId:"pub2",target:"private",expectedEpoch:1});await reject(()=>worker(x.pub),"FENCE_PUBLICATION_STALE");assert(x.stats().d1Writes===2,"stale replay");});
  await test("lost settlement response permits exact ACK replay without write",async()=>{const x=fresh();const ticket=await x.fence.beginPublication(x.pub);const proof=await x.apply(ticket);const a=await x.fence.settlePublication(ticket,proof);const b=await x.fence.settlePublication(ticket,proof);assert(a.epoch===b.epoch&&x.stats().gateWrites===2&&x.stats().d1Writes===1,"duplicate settlement");});
  return results;
}
const results=await runFocusedTests(createSongFence,createWorkerPublicationAdapter,requireExactLyricAck);
for(const r of results) console.log(r.pass?'PASS':'FAIL',r.name,r.error||'');
if(results.some(r=>!r.pass))process.exitCode=1;
