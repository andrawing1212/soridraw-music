import {createFenceHmac,createWorkerFenceRpcPort} from './music-note-publication-fence-p0.mjs';

// OFF-only APP103 adapter to the separately owned Firebase canonical issuer.
// Caller must ALSO enforce the compile-time OFF gate in the generated entry.
// A configured URL/secret is NOT evidence that the issuer was deployed.
const MAX_REPLY=4096;
const hostedIssuer = url =>
  (url.hostname.endsWith('.cloudfunctions.net') || url.hostname.endsWith('.run.app')) &&
  !url.hostname.startsWith('.') && !url.port;

export function createPublicationFenceIssuerTransport103(env,{
  fetchImpl=globalThis.fetch,subtle=globalThis.crypto?.subtle,now=Date.now,
  timeoutMs=5000,
}={}) {
  if(env?.SORIDRAW_CATALOG_ALL_WRITERS_READY_103!=='1' ||
     env?.SORIDRAW_NOTE_FENCE_ISSUER_P0_CONNECTED_103!=='1') return null;
  const endpoint=env?.SORIDRAW_NOTE_FENCE_ISSUER_P0_ENDPOINT;
  const secret=env?.SORIDRAW_NOTE_FENCE_ISSUER_P0_HMAC_SECRET;
  const audience=env?.SORIDRAW_NOTE_FENCE_ISSUER_P0_AUDIENCE;
  if(typeof endpoint!=='string' || typeof fetchImpl!=='function' || !subtle)
    return null;
  let url;
  try {url=new URL(endpoint);} catch{return null;}
  if(url.protocol!=='https:' || url.username || url.password ||
     url.hash || url.search || !hostedIssuer(url)) return null;
  let hmac;
  try{hmac=createFenceHmac({subtle,secret,audience,now});}
  catch{return null;}
  const port=createWorkerFenceRpcPort({
    sign:hmac.sign,
    send:async({authorization,rawBody})=>{
      const controller=new AbortController();
      const timeout=Number.isFinite(timeoutMs)&&timeoutMs>=1
        ? Math.min(timeoutMs,5000) : 5000;
      const timer=setTimeout(()=>controller.abort(),timeout);
      try {
        // A Worker HMAC header must never be forwarded to a redirect target.
        const response=await fetchImpl(url.href,{
          method:'POST',headers:{authorization,'content-type':'application/json'},
          body:rawBody,redirect:'error',cache:'no-store',signal:controller.signal,
        });
        if(!response?.ok) throw Error('FENCE_ACK_UNKNOWN');
        const header=response.headers?.get?.('content-length');
        if(header!=null && (!/^\\d+$/.test(header)||Number(header)>MAX_REPLY))
          throw Error('FENCE_ACK_UNKNOWN');
        // Do not call response.text(): chunked/length-less bodies must be
        // bounded BEFORE allocation, not only checked after materialization.
        const reader=response.body?.getReader?.();
        if(!reader) throw Error('FENCE_ACK_UNKNOWN');
        const decoder=new TextDecoder('utf-8',{fatal:true});
        let count=0,payload='';
        try {
          for(;;) {
            const {done,value}=await reader.read();
            if(done)break;
            if(!(value instanceof Uint8Array)) throw Error('FENCE_ACK_UNKNOWN');
            count+=value.byteLength;
            if(count>MAX_REPLY) throw Error('FENCE_ACK_UNKNOWN');
            payload+=decoder.decode(value,{stream:true});
          }
          payload+=decoder.decode();
        } catch {
          await reader.cancel().catch(()=>{});
          throw Error('FENCE_ACK_UNKNOWN');
        } finally {
          reader.releaseLock();
        }
        let result;
        try{result=JSON.parse(payload);}catch{throw Error('FENCE_ACK_UNKNOWN')}
        if(!result||typeof result!=='object'||Array.isArray(result))
          throw Error('FENCE_ACK_UNKNOWN');
        return result;
      } finally {clearTimeout(timer)}
    },
  });
  // All actions are authenticated and validated by the *existing* Worker RPC.
  // Nothing here mints an ACK, writes D1, or substitutes a proof for a receipt.
  return Object.freeze(port);
}
