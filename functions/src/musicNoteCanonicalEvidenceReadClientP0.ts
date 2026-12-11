// OFF-only Firebase-side authenticated client for an explicitly pinned,
// read-only Cloudflare 103 evidence endpoint. The Cloudflare service must
// independently authenticate the request and read the existing DO/D1/R2
// authoritative bindings. This source NEVER treats a Worker-supplied proof,
// transport status, or unsigned JSON as primary settlement evidence.
import { createMusicNoteCanonicalEvidenceVerifierP0 } from './musicNoteCanonicalEvidenceVerifierP0';
type Row = Record<string, any>;
type Options = {
  enabled:boolean;
  endpoint:string;
  pinnedOrigin:string;
  secret:string;
  audience:string;
  fetchImpl?:typeof fetch;
  subtle?:SubtleCrypto;
  getRandomValues?:(a:Uint8Array)=>Uint8Array;
  now?:()=>number;
};
const DOMAIN='soridraw-note-103-evidence-read-v1';
const MAX_REPLY=65536;
const fail=(code:'FENCE_UNAVAILABLE'|'FENCE_ACK_UNKNOWN'):never=>{throw Error(code)};
const row=(v:unknown):v is Row=>!!v&&typeof v==='object'&&!Array.isArray(v);
const enc=new TextEncoder();
const hex=(a:Uint8Array)=>Array.from(a,v=>v.toString(16).padStart(2,'0')).join('');
const equal=(a:string,b:string)=>a.length===b.length&&
  a.split('').reduce((x,ch,i)=>x|(ch.charCodeAt(0)^b.charCodeAt(i)),0)===0;
const id=(s:unknown):s is string=>typeof s==='string'&&s.length>0&&s.length<=180&&!s.includes('/')&&s!=='.'&&s!=='..';
const epoch=(s:unknown):s is number=>typeof s==='number'&&Number.isSafeInteger(s)&&s>=0;

export function createMusicNoteCanonicalEvidenceReadClientP0(o:Options){
  // A returned function is safe to inject in the issuer even if still OFF.
  return async(ticket:Row,proof:Row):Promise<Row>=>{
    if(o.enabled!==true)return fail('FENCE_UNAVAILABLE');
    const fetcher=o.fetchImpl,subtle=o.subtle,random=o.getRandomValues;
    if(typeof fetcher!=='function'||!subtle||typeof random!=='function'||
       typeof o.secret!=='string'||enc.encode(o.secret).length<32||
       !/^[A-Za-z0-9._-]{1,100}$/.test(o.audience))return fail('FENCE_UNAVAILABLE');
    let endpoint:URL,origin:URL;
    try{endpoint=new URL(o.endpoint);origin=new URL(o.pinnedOrigin)}
    catch{return fail('FENCE_UNAVAILABLE')}
    if(endpoint.protocol!=='https:'||origin.protocol!=='https:'||
       endpoint.origin!==origin.origin||origin.pathname!=='/'||origin.search||origin.hash||
       endpoint.username||endpoint.password||endpoint.hash||endpoint.search||
       endpoint.pathname!=='/internal/note-103/evidence'||
       endpoint.port||origin.username||origin.password)return fail('FENCE_UNAVAILABLE');
    if(!row(ticket)||!id(ticket.uid)||!id(ticket.sourceId)||!id(ticket.operationId)||
       !['public','private'].includes(ticket.target)||!epoch(ticket.epoch)||
       !epoch(ticket.expectedEpoch)||ticket.epoch!==ticket.expectedEpoch+1)
      return fail('FENCE_ACK_UNKNOWN');
    const t={uid:ticket.uid,sourceId:ticket.sourceId,operationId:ticket.operationId,
      target:ticket.target,epoch:ticket.epoch,expectedEpoch:ticket.expectedEpoch};
    // Invalid/unsent caller assertions must not trigger a paid canonical read.
    // Definitively-unsent is unsupported until separately proven by authority.
    if(!row(proof)||proof.uid!==t.uid||proof.sourceId!==t.sourceId||
       proof.operationId!==t.operationId||proof.epoch!==t.epoch||
       proof.target!==t.target||proof.outcome!=='committed')
      return fail('FENCE_ACK_UNKNOWN');
    const raw=JSON.stringify({action:'read-publication-evidence-v1',ticket:t});
    const timestamp=String((o.now||Date.now)());
    if(!/^\d{13}$/.test(timestamp))return fail('FENCE_UNAVAILABLE');
    let nonce:string;
    try{nonce=hex(random(new Uint8Array(16)))}catch{return fail('FENCE_UNAVAILABLE')}
    if(!/^[0-9a-f]{32}$/.test(nonce))return fail('FENCE_UNAVAILABLE');
    let key:CryptoKey;
    try{key=await subtle.importKey('raw',enc.encode(o.secret),{name:'HMAC',hash:'SHA-256'},false,['sign'])}
    catch{return fail('FENCE_UNAVAILABLE')}
    const mac=async (purpose:'request'|'response',payload:string)=>
      hex(new Uint8Array(await subtle.sign('HMAC',key,enc.encode(JSON.stringify(
        [DOMAIN,o.audience,purpose,timestamp,nonce,raw,payload])))));
    const auth='EvidenceReadV1 '+timestamp+'.'+nonce+'.'+await mac('request','');
    let response:Response;
    try{
      response=await fetcher(endpoint.href,{method:'POST',
        headers:{'authorization':auth,'content-type':'application/json'},
        body:raw,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5000)});
    }catch{return fail('FENCE_ACK_UNKNOWN')}
    if(response.status!==200||!response.headers.get('content-type')?.toLowerCase().startsWith('application/json')||
       response.headers.get('cache-control')?.toLowerCase().includes('no-store')!==true)
      return fail('FENCE_ACK_UNKNOWN');
    const declared=response.headers.get('content-length');
    if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>MAX_REPLY))return fail('FENCE_ACK_UNKNOWN');
    // A fixed content-length is not enough: bound chunked responses BEFORE read-all.
    const reader=response.body?.getReader();
    if(!reader)return fail('FENCE_ACK_UNKNOWN');
    let count=0,payload='';
    const decoder=new TextDecoder('utf-8',{fatal:true});
    try{
      for(;;){const {done,value}=await reader.read();if(done)break;
        count+=value.byteLength;
        if(count>MAX_REPLY){await reader.cancel().catch(()=>{});return fail('FENCE_ACK_UNKNOWN')}
        payload+=decoder.decode(value,{stream:true});
      }
      payload+=decoder.decode();
    }catch{return fail('FENCE_ACK_UNKNOWN')}
    const signature=response.headers.get('x-soridraw-note-evidence-auth');
    const m=/^EvidenceReadV1 (\d{13})\.([0-9a-f]{32})\.([0-9a-f]{64})$/.exec(signature||'');
    if(!m||m[1]!==timestamp||m[2]!==nonce||!equal(m[3],await mac('response',payload)))
      return fail('FENCE_ACK_UNKNOWN');
    let snapshot:Row;
    try{snapshot=JSON.parse(payload)}catch{return fail('FENCE_ACK_UNKNOWN')}
    if(!row(snapshot)||!row(snapshot.ticket)||
       Object.entries(t).some(([k,v])=>snapshot.ticket[k]!==v)||
       !row(snapshot.journal)||!row(snapshot.observed)||
       !row(snapshot.owner)||!row(snapshot.profile))return fail('FENCE_ACK_UNKNOWN');
    // The verifier re-checks DO claim, indexed D1 commit and R2 ETag,
    // generations, state and revision. No fallback to caller proof.
    const verify=createMusicNoteCanonicalEvidenceVerifierP0({enabled:true,readers:{
      readJournal:async()=>snapshot.journal,
      observePrimary:async()=>snapshot.observed,
      readOwner:async()=>snapshot.owner,
      readProfile:async()=>snapshot.profile,
    }});
    return verify(t,proof);
  };
}
