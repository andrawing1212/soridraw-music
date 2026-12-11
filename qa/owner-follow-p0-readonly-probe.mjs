// SOURCE ONLY. Temporary probe for existing Owner Worker c71d7c12.
// No data reads/writes, no valid reservation, no alarm or real replay.
// Named entrypoint ONLY, existing default export / DO class unchanged.
// Deployment/remote invocation not implemented here: independent review first.
export const OWNER_BASE_VERSION='c71d7c12-ace4-4405-ab1a-d8c651c90559';
export const REPLAY_BASE_VERSION='f9d0076b-e3b6-4743-b06f-a6ac4aa4f473';
export const PROBE_PATH='/internal/p0-owner-bridge-probe';
export const REPLAY_PATH='/owner-follow/replay557-internal';
const reply=(status,code)=>Response.json({code},{status,headers:{'Cache-Control':'private,no-store'}});
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const equal=(a,b)=>{let d=a.length^b.length;for(let i=0;i<b.length;i++)d|=(a.charCodeAt(i)||0)^b.charCodeAt(i);return d===0;};
export async function probeOwnerBridgeReadOnly(request,env,expectedHash,expiresAt,now=Date.now){
 if(env?.SORIDRAW_ENVIRONMENT!=='preview'||env?.SORIDRAW_OWNER_FOLLOW_SOURCE_BOUNDARY_653!=='preview-only'||
    !/^[0-9a-f]{64}$/.test(expectedHash||'')||!Number.isSafeInteger(expiresAt)||now()>expiresAt)
  return reply(404,'PROBE_OFF');
 if(request.method!=='POST'||new URL(request.url).pathname!==PROBE_PATH)return reply(404,'PROBE_OFF');
 const nonce=request.headers.get('X-Soridraw-P0-Probe')||'';
 if(!/^[a-f0-9]{64}$/.test(nonce))return reply(403,'DENIED');
 const actual=hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(nonce)));
 if(!equal(actual,expectedHash))return reply(403,'DENIED');
 const secret=env.SORIDRAW_OWNER_DO_BRIDGE_SECRET_600;
 const service=env.OWNER_FOLLOW_CANONICAL_REPLAY_600;
 if(typeof service?.fetch!=='function')return reply(200,'REPLAY_SERVICE_ABSENT');
 if(!/^[A-Za-z0-9_-]{32,256}$/.test(secret||''))return reply(200,'OWNER_BRIDGE_FORMAT_INVALID');
 // A constant INVALID ticket (no owner, actor, epoch, operation ID or desired).
 // The pinned APP601 validates capability and validTicket BEFORE any D1/R2 or
 // Firebase call. APP671 sees no zero epoch and uses the exact ownerHandler.
 // Never supply a real or syntactically complete reservation.
 const invalidBody='{"diagnosticOnly":true}';
 try{
  const response=await service.fetch(new Request('https://internal.invalid'+REPLAY_PATH,{
   method:'POST',headers:{'Content-Type':'application/json','X-Soridraw-Owner-Bridge-600':secret},body:invalidBody
  }));
  if(response.status===403)return reply(200,'REPLAY_CAPABILITY_DENIED');
  if(response.status===404)return reply(200,'REPLAY_ROUTE_NOT_FOUND');
  if(response.status===503){
   let r;try{r=await response.json()}catch{}
   return reply(200,r?.status==='disabled'?'REPLAY_DISABLED':'REPLAY_OTHER_503');
  }
  if(response.status===400){
   let r;try{r=await response.json()}catch{}
   return reply(200,r?.status==='invalid-reservation'?'BRIDGE_AUTH_AND_TICKET_GATE_PASS':'REPLAY_OTHER_400');
  }
  return reply(200,'UNEXPECTED_RESPONSE_NO_RETRY');
 }catch{return reply(200,'REPLAY_TRANSPORT_FAILED')}
}
// Generate a separate module; re-export only its named entrypoint from the
// exact owner main module after review. No new DO or default route.
// Nonce is generated locally at invocation; only digest and short deadline
// are compiled. Secret value is never read from provider management API,
// returned, logged, sent to another origin or stored in GitHub.
export function buildTemporaryOwnerProbeModule({nonceHash,expiresAt,now=Date.now()}={}){
 if(!/^[0-9a-f]{64}$/.test(nonceHash||'')||!Number.isSafeInteger(expiresAt)||expiresAt<=now||expiresAt>now+10*60_000)
  throw Error('P0_PROBE_SCOPE_HOLD');
 return '\nimport {WorkerEntrypoint as P0WorkerEntrypoint} from "cloudflare:workers";\n'+
  'const PROBE_PATH='+JSON.stringify(PROBE_PATH)+';const REPLAY_PATH='+JSON.stringify(REPLAY_PATH)+';\n'+
  'const reply='+reply.toString()+';const hex='+hex.toString()+';const equal='+equal.toString()+';\n'+
  probeOwnerBridgeReadOnly.toString()+'\n'+
  'export class OwnerFollowP0ReadOnlyProbe extends P0WorkerEntrypoint {async fetch(request){return probeOwnerBridgeReadOnly(request,this.env,'+
  JSON.stringify(nonceHash)+','+expiresAt+');}}\n';
}
