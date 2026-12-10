import {createMusicNoteProjectionReceiptReaderP0} from './music-note-projection-proof-p0.mjs';
// Exact existing HMAC and RPC contracts; no live invocation or deployment.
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

export function createWorkerFenceRpcPort({sign,send}) {
  const call=async body=>{
    const rawBody=JSON.stringify(body);
    const authorization=await sign(rawBody,"soridraw-note-song-fence-v1");
    const result=await send({authorization,rawBody});
    if(!result||typeof result!=="object")throw Error("FENCE_ACK_UNKNOWN");
    return result;
  };
  return {
    readPublicationEpoch:async r=>{
      const a=await call({action:"epoch",...r});
      if(a.uid!==r.uid||a.sourceId!==r.sourceId||!Number.isSafeInteger(a.epoch)||a.epoch<0)throw Error("FENCE_ACK_UNKNOWN");
      return a;
    },
    beginPublication:async r=>{
      const a=await call({action:"begin",...r});
      const identity=x=>x?.uid===r.uid&&x.sourceId===r.sourceId&&x.operationId===r.operationId&&x.epoch===r.expectedEpoch+1;
      if(a.replayed===true){
        if(!identity(a.ack)||!["committed","definitively-unsent"].includes(a.ack.outcome))throw Error("FENCE_ACK_UNKNOWN");
        return a;
      }
      if(!identity(a)||a.target!==r.target||a.expectedEpoch!==r.expectedEpoch)throw Error("FENCE_ACK_UNKNOWN");
      return a;
    },
    settlePublication:async(ticket,proof)=>{
      const a=await call({action:"settle",ticket,proof});
      if(a.uid!==ticket.uid||a.sourceId!==ticket.sourceId||a.operationId!==ticket.operationId||a.epoch!==ticket.epoch||a.outcome!==proof.outcome)throw Error("FENCE_ACK_UNKNOWN");
      return a;
    }
  };
}

export function createMusicNotePublicationFencePortP0({subtle,secret,audience,endpoint,fetchImpl,readVerifiedProjectionReceipt,now}) {
  const url = new URL(endpoint);
  if(url.protocol!=='https:' || url.username || url.password || url.hash || url.search ||
     typeof readVerifiedProjectionReceipt!=='function' || typeof fetchImpl!=='function') throw Error('FENCE_UNAVAILABLE');
  const hmac=createFenceHmac({subtle,secret,audience,now});
  const fence=createWorkerFenceRpcPort({sign:hmac.sign,send:async({authorization,rawBody})=>{
    const res=await fetchImpl(url.href,{method:'POST',headers:{authorization,'content-type':'application/json'},body:rawBody,redirect:'error',cache:'no-store'});
    if(!res.ok)throw Error('FENCE_ACK_UNKNOWN');
    return res.json();
  }});
  return {...fence,readVerifiedProjectionReceipt:createMusicNoteProjectionReceiptReaderP0(readVerifiedProjectionReceipt)};
}
