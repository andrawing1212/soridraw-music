// APP1526: the existing PREVIEW APP468 journal is the sole publisher.
// A settled R2 projection and its durable outbox are distinct from delivery.
// No page visit, idle timer, D1 mutation or new queue is introduced here.
const CURATED_SIGNAL_STATE_1526 = 'curated-revision-signal-1526';
const CURATED_TICKETS_1526 = 'curated-projection-repair-468';
const CURATED_ENDPOINT_1526 = 'https://asia-northeast3-soridraw-app-866a5.cloudfunctions.net/publicationRelease431Candidate';
const CURATED_DOMAIN_1526 = 'soridraw-curated-revision-v1\n';
const digestHex1526 = bytes => Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2,'0')).join('');
const revision1526 = value => String(value || '').trim().replace(/^"|"$/g,'');
const validRevision1526 = value => /^[a-f0-9]{32}(?:-[0-9]+)?$/.test(value);
export function curatedSignalEnabled1526(env) {
  return env?.SORIDRAW_ENVIRONMENT === 'preview' &&
    String(env?.SORIDRAW_CURATED_SIGNAL_1526 || '') === '1' &&
    String(env?.SORIDRAW_CURATED_SHARED_V466 || '') === '1' &&
    String(env?.SORIDRAW_CURATED_ALL_WRITERS_READY466 || '') === '1';
}
export async function curatedFingerprint1526(items) {
  if (!Array.isArray(items) || items.length > 40) throw Error('CURATED_SIGNAL_ITEMS_1526');
  const rows = items.slice(0,20).map(item => {
    const track = item?.track ?? item;
    if (typeof track?.id !== 'string' || !track.id || typeof track.title !== 'string')
      throw Error('CURATED_SIGNAL_CARD_1526');
    return [track.id,track.title];
  });
  return digestHex1526(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(rows))));
}
// Caller already holds the existing journal transaction. Preserve all other
// reservations; ACK is now projection-ready, not notification-delivered.
export async function markCuratedProjectionReady1526(tx,generation,now=Date.now()) {
  const state=await tx.get(CURATED_TICKETS_1526);
  const ticket=state?.tickets?.find(x=>x.generation===generation);
  if(!ticket)return {acknowledged:false,missing:true};
  if(!ticket.projectionVerified || !ticket.confirmedAt){
    const tickets=state.tickets.map(x=>x.generation===generation
      ? {...x,confirmedAt:x.confirmedAt||now,projectionVerified:true}:x);
    await tx.put(CURATED_TICKETS_1526,{...state,tickets});
  }
  return {acknowledged:true,projectionReady:true};
}
export function unresolvedCuratedTracks1526(eligible) {
  if(!Array.isArray(eligible))throw Error('CURATED_SIGNAL_TICKETS_1526');
  return [...new Set(eligible.filter(x=>x.projectionVerified!==true).flatMap(x=>x.trackIds||[]))];
}
const validSignal1526 = value => value && Number.isSafeInteger(value.observedAt) &&
  value.observedAt>0 && validRevision1526(value.revision) && /^[a-f0-9]{64}$/.test(value.fingerprint);
// Same durable state is retained across crashes and response loss. A newer
// projection supersedes uncertain delivery with a strictly newer version.
export async function deliverCuratedProjection1526(storage,env,result,eligible,
  {now=()=>Date.now(),send=fetch}={}) {
  if(result?.ok!==true)return result;
  const revision=revision1526(result.object?.etag||result.object?.httpEtag);
  if(result.snapshot?.schemaVersion!==466||!validRevision1526(revision))
    throw Error('CURATED_SIGNAL_UNVERIFIED_PROJECTION_1526');
  const fingerprint=await curatedFingerprint1526(result.snapshot.payload?.data?.items);
  const generations=new Set(eligible.map(x=>x.generation));
  const claim=await storage.transaction(async tx=>{
    const state=await tx.get(CURATED_TICKETS_1526);
    if(!state?.tickets?.some(x=>generations.has(x.generation)))return null;
    const tickets=state.tickets.map(x=>generations.has(x.generation)&&x.projectionVerified!==true
      ? {...x,projectionVerified:true}:x);
    if(tickets.some((x,i)=>x!==state.tickets[i]))
      await tx.put(CURATED_TICKETS_1526,{...state,tickets});
    const outbox=await tx.get(CURATED_SIGNAL_STATE_1526)||{};
    if((outbox.pending&&!validSignal1526(outbox.pending))||(outbox.last&&!validSignal1526(outbox.last)))
      throw Error('CURATED_SIGNAL_OUTBOX_CORRUPT_1526');
    if(outbox.pending?.fingerprint===fingerprint)return outbox.pending;
    if(!outbox.pending&&outbox.last?.fingerprint===fingerprint)return null;
    const observedAt=Math.max(now(),(outbox.pending?.observedAt||0)+1,(outbox.last?.observedAt||0)+1);
    const pending={revision,fingerprint,observedAt};
    if(!validSignal1526(pending))throw Error('CURATED_SIGNAL_VERSION_1526');
    await tx.put(CURATED_SIGNAL_STATE_1526,{...outbox,pending});
    return pending;
  });
  if(!claim)return result;
  const secret=env?.SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET;
  if(env?.SORIDRAW_PUBLICATION_RELEASE431_ENDPOINT!==CURATED_ENDPOINT_1526||
      typeof secret!=='string'||secret.length<32)throw Error('CURATED_SIGNAL_BINDING_1526');
  // observedAt is the persisted publication order, not the retry arrival time.
  const raw=JSON.stringify({...claim,signedAt:now()});
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),
    {name:'HMAC',hash:'SHA-256'},false,['sign']);
  const signature=digestHex1526(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(CURATED_DOMAIN_1526+raw)));
  const response=await send(CURATED_ENDPOINT_1526,{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
    headers:{'Content-Type':'application/json','X-Soridraw-Curated-Revision-Signature':signature},body:raw,
  });
  const ack=await response.json().catch(()=>null);
  if(!response.ok||ack?.ok!==true||ack?.data?.stale!==false||
      typeof ack?.data?.changed!=='boolean')throw Error('CURATED_SIGNAL_DELIVERY_PENDING_1526');
  await storage.transaction(async tx=>{
    const outbox=await tx.get(CURATED_SIGNAL_STATE_1526);
    if(outbox?.pending?.observedAt!==claim.observedAt ||
      outbox.pending.revision!==claim.revision || outbox.pending.fingerprint!==claim.fingerprint)
      throw Error('CURATED_SIGNAL_DELIVERY_SUPERSEDED_1526');
    await tx.put(CURATED_SIGNAL_STATE_1526,{last:claim,pending:null});
  });
  return result;
}
