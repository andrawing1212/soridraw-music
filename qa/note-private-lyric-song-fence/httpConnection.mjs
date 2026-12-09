// Candidate HTTP transport. No deployed exports, credentials, or live requests.
import {createSongFence,requireExactLyricAck,createWorkerPublicationAdapter} from './songFence.mjs';
import {createAdminFirestorePort,createAuthenticatedLyricEndpoint,createAuthenticatedWorkerFenceEndpoint,createWorkerFenceRpcPort,createGuardedClientPort} from './ports.mjs';

const DOMAIN='soridraw-note-song-fence-v1';
const MAX_BODY=256000;
const encoder=new TextEncoder();
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const validAudience=a=>typeof a==='string'&&/^[a-zA-Z0-9._-]{1,100}$/.test(a);
export function createFenceHmac({subtle,secret,audience,now=Date.now}){
  if(!subtle||typeof secret!=='string'||encoder.encode(secret).length<32||!validAudience(audience))throw Error('FENCE_AUTH_CONFIG');
  const key=subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
  const bytes=(timestamp,raw)=>encoder.encode(JSON.stringify([DOMAIN,audience,timestamp,raw]));
  return {
    async sign(raw,domain){
      if(domain!==DOMAIN||typeof raw!=='string'||encoder.encode(raw).length>MAX_BODY)throw Error('FENCE_AUTH_INPUT');
      const ts=String(now());if(!/^\d{13}$/.test(ts))throw Error('FENCE_AUTH_CLOCK');
      return 'FenceV1 '+ts+'.'+hex(await subtle.sign('HMAC',await key,bytes(ts,raw)));
    },
    async verify(header,raw,domain){
      if(domain!==DOMAIN||typeof raw!=='string'||encoder.encode(raw).length>MAX_BODY)return null;
      const m=typeof header==='string'&&/^FenceV1 (\d{13})\.([0-9a-f]{64})$/.exec(header);
      if(!m||Math.abs(now()-Number(m[1]))>30000)return null;
      const signature=Uint8Array.from(m[2].match(/../g),x=>parseInt(x,16));
      return await subtle.verify('HMAC',await key,signature,bytes(m[1],raw))?{role:'publication-writer'}:null;
    }
  };
}
export function createFirebaseFenceHandlers({db,auth,subtle,secret,audience,fingerprint,prepareLyricPatch,now}){
  const hmac=createFenceHmac({subtle,secret,audience,now});
  const fence=createSongFence({transaction:createAdminFirestorePort(db),fingerprint,prepareLyricPatch,
    digest:async value=>hex(await subtle.digest('SHA-256',encoder.encode(JSON.stringify(value))))});
  const user=createAuthenticatedLyricEndpoint({fence,verifyUser:async header=>{
    const m=typeof header==='string'&&/^Bearer ([^\s]+)$/.exec(header);
    if(!m)return null;
    try{return await auth.verifyIdToken(m[1],true);}catch{return null;}
  }});
  const worker=createAuthenticatedWorkerFenceEndpoint({fence,verifyWorker:hmac.verify});
  // Express/Firebase onRequest compatible; no public export or initialization.
  const wrap=(fn,isWorker)=>async(req,res)=>{
    res.set('Cache-Control','no-store');
    if(req.method!=='POST'){res.status(405).json({ok:false,code:'FENCE_METHOD'});return;}
    try{
      const raw=req.rawBody;
      if(!raw||raw.length>MAX_BODY)throw Error('FENCE_BAD_BODY');
      const rawBody=new TextDecoder('utf-8',{fatal:true}).decode(raw);
      const authorization=req.get('authorization');
      const result=await fn(isWorker?{authorization,rawBody}:{authorization,body:JSON.parse(rawBody)});
      res.status(200).json(result);
    }catch(e){
      const code=typeof e?.message==='string'&&/^FENCE_[A-Z_]+$/.test(e.message)?e.message:'FENCE_ACK_UNKNOWN';
      const status=code.includes('AUTH')?401:code==='FENCE_ACK_UNKNOWN'?503:409;
      res.status(status).json({ok:false,code});
    }
  };
  return {user:wrap(user,false),worker:wrap(worker,true)};
}
function requireEndpoint(url){
  const x=new URL(url);
  if(x.protocol!=='https:'||x.username||x.password||x.hash||x.search)throw Error('FENCE_ENDPOINT_CONFIG');
  return x.href;
}
export function createWorkerFenceConnection({subtle,secret,audience,endpoint,fetchImpl,performExistingPublication,now}){
  const url=requireEndpoint(endpoint),hmac=createFenceHmac({subtle,secret,audience,now});
  const fence=createWorkerFenceRpcPort({sign:hmac.sign,send:async({authorization,rawBody})=>{
    const res=await fetchImpl(url,{method:'POST',headers:{authorization,'content-type':'application/json'},body:rawBody,redirect:'error',cache:'no-store'});
    if(!res.ok)throw Error('FENCE_ACK_UNKNOWN');
    return res.json();
  }});
  return {readPublicationEpoch:fence.readPublicationEpoch,guardedPublication:createWorkerPublicationAdapter({fence,performExistingPublication})};
}
export function createClientFenceConnection({auth,endpoint,fetchImpl}){
  const url=requireEndpoint(endpoint);
  const sendFor=async(uid,body)=>{
    const user=auth.currentUser;
    if(!user||user.uid!==uid)throw Error('FENCE_AUTH_REQUIRED');
    const token=await user.getIdToken();
    if(auth.currentUser?.uid!==uid)throw Error('FENCE_AUTH_REQUIRED');
    const res=await fetchImpl(url,{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body),redirect:'error',cache:'no-store'});
    if(!res.ok)throw Error('FENCE_ACK_UNKNOWN');
    const ack=await res.json();
    if(auth.currentUser?.uid!==uid)throw Error('FENCE_ACK_UNKNOWN');
    return ack;
  };
  return {
    async eligibility(uid,sourceId){
      const a=await sendFor(uid,{action:'eligibility',sourceId});
      if(a.uid!==uid||a.sourceId!==sourceId||!Number.isSafeInteger(a.epoch)||a.epoch<0)throw Error('FENCE_ACK_UNKNOWN');
      return a;
    },
    save:request=>createGuardedClientPort({send:body=>sendFor(request.uid,body),requireExactLyricAck})(request)
  };
}
