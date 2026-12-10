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
      // Never follow a redirect with a private Worker HMAC header.
      const response=await fetchImpl(url.href,{
        method:'POST',headers:{authorization,'content-type':'application/json'},
        body:rawBody,redirect:'error',cache:'no-store',
      });
      if(!response?.ok) throw Error('FENCE_ACK_UNKNOWN');
      const length=Number(response.headers?.get?.('content-length'));
      if(Number.isFinite(length) && length>MAX_REPLY)
        throw Error('FENCE_ACK_UNKNOWN');
      const payload=await response.text();
      if(typeof payload!=='string'||payload.length>MAX_REPLY)
        throw Error('FENCE_ACK_UNKNOWN');
      let result;
      try{result=JSON.parse(payload);}catch{throw Error('FENCE_ACK_UNKNOWN')}
      if(!result||typeof result!=='object'||Array.isArray(result))
        throw Error('FENCE_ACK_UNKNOWN');
      return result;
    },
  });
  // All actions are authenticated and validated by the *existing* Worker RPC.
  // Nothing here mints an ACK, writes D1, or substitutes a proof for a receipt.
  return Object.freeze(port);
}
