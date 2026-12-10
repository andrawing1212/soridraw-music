// SOURCE-ONLY/OFF candidate. SERVER owns 103 runtime/entry wiring. Nothing is
// exported from the active Worker. Both existing authority gates must be ON.
// This endpoint authenticates Firebase reads and reconstructs source evidence
// directly from the EXISTING shared DO, canonical D1 PK and exact R2 objects.
const DOMAIN='soridraw-note-103-evidence-read-v1';
const PATH='/internal/note-103/evidence';
const DO_PATH='/internal/note-103/journal';
const JOURNAL_KEY='music-note-publication-recovery-103';
const MAX_REQUEST=4096,MAX_RESPONSE=65536,MAX_R2=256000;
const id=s=>typeof s==='string'&&s.length>0&&s.length<=180&&s!=='.'&&s!=='..'&&!s.includes('/');
const row=v=>v&&typeof v==='object'&&!Array.isArray(v);
const version=v=>Number.isSafeInteger(v)&&v>0;
const epoch=v=>Number.isSafeInteger(v)&&v>=0;
const exact=(a,b)=>a?.uid===b.uid&&a.sourceId===b.sourceId&&a.operationId===b.operationId&&a.target===b.target&&a.epoch===b.epoch&&a.expectedEpoch===b.expectedEpoch;
const hex=a=>Array.from(a,v=>v.toString(16).padStart(2,'0')).join('');
const unhex=s=>Uint8Array.from(s.match(/../g)||[],x=>parseInt(x,16));
const enc=new TextEncoder();
const error=code=>{throw Error(code)};
const deny=()=>new Response(JSON.stringify({code:'FENCE_ACK_UNKNOWN'}),{status:503,headers:{'content-type':'application/json','cache-control':'no-store'}});
const isReady=(env,enabled)=>enabled===true&&env?.SORIDRAW_CATALOG_ALL_WRITERS_READY_103==='1'&&env?.SORIDRAW_NOTE_EVIDENCE_READ_P0_CONNECTED==='1';
async function readBounded(request,max){
  const length=request.headers.get('content-length');
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>max))return error('FENCE_BAD_REQUEST');
  const reader=request.body?.getReader();
  if(!reader)return error('FENCE_BAD_REQUEST');
  let size=0,raw='';const decoder=new TextDecoder('utf-8',{fatal:true});
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;
    if(size>max){await reader.cancel().catch(()=>{});return error('FENCE_BAD_REQUEST')}
    raw+=decoder.decode(value,{stream:true});}
  return raw+decoder.decode();
}
async function auth(env,request,raw,{now=Date.now,subtle=globalThis.crypto?.subtle}={}){
  const secret=env?.SORIDRAW_NOTE_EVIDENCE_READ_P0_HMAC_SECRET;
  const audience=env?.SORIDRAW_NOTE_EVIDENCE_READ_P0_AUDIENCE;
  if(typeof secret!=='string'||enc.encode(secret).length<32||
     typeof audience!=='string'||!/^[A-Za-z0-9._-]{1,100}$/.test(audience)||!subtle)
    return error('FENCE_UNAVAILABLE');
  const m=/^EvidenceReadV1 (\d{13})\.([0-9a-f]{32})\.([0-9a-f]{64})$/.exec(request.headers.get('authorization')||'');
  if(!m||Math.abs(now()-Number(m[1]))>30000)return error('FENCE_AUTH_REQUIRED');
  const key=await subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify','sign']);
  const tuple=purpose=>payload=>enc.encode(JSON.stringify([DOMAIN,audience,purpose,m[1],m[2],raw,payload]));
  const valid=await subtle.verify('HMAC',key,unhex(m[3]),tuple('request')(''));
  if(!valid)return error('FENCE_AUTH_REQUIRED');
  const sign=async payload=>hex(new Uint8Array(await subtle.sign('HMAC',key,tuple('response')(payload))));
  return {header:async payload=>'EvidenceReadV1 '+m[1]+'.'+m[2]+'.'+await sign(payload)};
}
const parseTicket=raw=>{
  let body;try{body=JSON.parse(raw)}catch{return error('FENCE_BAD_REQUEST')}
  const t=body?.ticket;
  if(!row(body)||Object.keys(body).length!==2||body.action!=='read-publication-evidence-v1'||
     !row(t)||Object.keys(t).length!==6||!id(t.uid)||!id(t.sourceId)||!id(t.operationId)||
     !['public','private'].includes(t.target)||!epoch(t.expectedEpoch)||!epoch(t.epoch)||
     t.epoch!==t.expectedEpoch+1)return error('FENCE_BAD_REQUEST');
  return t;
};
const trimJournal=(j,t,trackId)=>{
  const c=j?.claim;
  if(j?.scope!=='shared'||j?.complete!==true||j.localAcknowledged!==true||
     !row(c)||!row(c.noteFenceTicketP0)||!exact(c.noteFenceTicketP0,t)||
     c.attemptId!==t.operationId||c.ownerUid!==t.uid||c.sourceId!==t.sourceId||
     c.trackId!==trackId||!version(c.version)||!version(c.deadline)||
     c.version>=c.deadline||j.projectedVersion!==c.version)
    return error('FENCE_ACK_UNKNOWN');
  return {scope:'shared',complete:true,localAcknowledged:true,projectedVersion:c.version,
    claim:{attemptId:c.attemptId,ownerUid:c.ownerUid,sourceId:c.sourceId,trackId:c.trackId,
      version:c.version,deadline:c.deadline,noteFenceTicketP0:{uid:t.uid,sourceId:t.sourceId,
        operationId:t.operationId,target:t.target,epoch:t.epoch,expectedEpoch:t.expectedEpoch}}};
};
async function readObject(bucket,key){
  const o=await bucket.get(key);
  if(!o?.etag||!Number.isFinite(o.size)||o.size>MAX_R2||typeof o.text!=='function')return error('FENCE_ACK_UNKNOWN');
  const raw=await o.text();if(enc.encode(raw).length>MAX_R2)return error('FENCE_ACK_UNKNOWN');
  let value;try{value=JSON.parse(raw)}catch{return error('FENCE_ACK_UNKNOWN')}
  if(!row(value))return error('FENCE_ACK_UNKNOWN');
  return {etag:o.etag,value};
}
const ownerKey=uid=>'derived/music-note-publications/v1/'+encodeURIComponent(uid)+'.json';
const profileKey=uid=>'internal/explore/shared-profile-v113/'+encodeURIComponent(uid)+'.json';

// Hook into the existing shared DO fetch() ONLY after the SERVER owner reviews
// the exact route/ID and keeps its compile-time gate OFF until approved.
export async function readMusicNoteEvidenceJournalInsideDoP0(env,ctx,request,trackId,{enabled=false,now,subtle}={}){
  if(!isReady(env,enabled))return deny();
  try{
    const url=new URL(request.url);
    if(url.pathname!==DO_PATH||url.search||request.method!=='POST'||!id(trackId)||
       !ctx?.id?.equals||!ctx.storage?.get||!env.EXPLORE_CATALOG_WRITER_103?.idFromName||
       !ctx.id.equals(env.EXPLORE_CATALOG_WRITER_103.idFromName('music-note-publication-103:shared:'+trackId)))return deny();
    const raw=await readBounded(request,MAX_REQUEST);
    await auth(env,request,raw,{now,subtle});
    const t=parseTicket(raw);
    const journal=trimJournal(await ctx.storage.get(JOURNAL_KEY),t,trackId);
    return Response.json(journal,{headers:{'cache-control':'no-store'}});
  }catch{return deny()}
}

// This is the actual HTTP handler body, not an active Worker route.
// A trusted Cloudflare Worker must explicitly route only PATH to this function.
export function createMusicNoteEvidenceHttpResponderP0(env,{enabled=false,now,subtle}={}){
  return async request=>{
    if(!isReady(env,enabled))return deny();
    try{
      const url=new URL(request.url);
      if(url.protocol!=='https:'||url.pathname!==PATH||url.search||url.hash||
         request.method!=='POST'||!request.headers.get('content-type')?.startsWith('application/json')||
         !env.PROFILE_MEDIA?.get||!env.DB?.prepare||!env.EXPLORE_CATALOG_WRITER_103?.get)
        return deny();
      const raw=await readBounded(request,MAX_REQUEST);
      const signer=await auth(env,request,raw,{now,subtle});
      const t=parseTicket(raw);
      // R2 owner state is only an UNTRUSTED LOOKUP HINT for the track PK.
      // This avoids the post-373 partial owner/source index D1 table scan.
      const owner=await readObject(env.PROFILE_MEDIA,ownerKey(t.uid));
      const state=owner.value?.states?.[t.sourceId];
      if(!row(state)||!id(state.trackId))return deny();
      const trackId=state.trackId;
      const namespace=env.EXPLORE_CATALOG_WRITER_103;
      if(!namespace.idFromName)return deny();
      const stub=namespace.get(namespace.idFromName('music-note-publication-103:shared:'+trackId));
      if(!stub?.fetch)return deny();
      const journalResponse=await stub.fetch('https://soridraw.internal'+DO_PATH,{
        method:'POST',headers:{authorization:request.headers.get('authorization'),'content-type':'application/json',
          // Internal lookup hint; DO ID, ticket and canonical claim validate it.
          'x-soridraw-note-track-id':trackId},body:raw});
      if(journalResponse?.status!==200)return deny();
      const journal=trimJournal(await journalResponse.json(),t,trackId);
      // Exact D1 PK, not owner/source partial index or any catalog scan.
      const d=await env.DB.prepare('SELECT id,owner_uid,source_id,source_type,updated_at,is_public,status FROM tracks WHERE id=? AND owner_uid=? AND source_id=? AND source_type=? LIMIT 1')
        .bind(trackId,t.uid,t.sourceId,'music_note').first();
      if(!row(d)||d.id!==trackId||d.owner_uid!==t.uid||d.source_id!==t.sourceId||
         d.source_type!=='music_note'||Number(d.updated_at)!==journal.claim.version||
         (t.target==='public'?(Number(d.is_public)!==1||d.status!=='published'):
           Number(d.is_public)!==0))return deny();
      const profile=await readObject(env.PROFILE_MEDIA,profileKey(t.uid));
      const ownerProjection=owner.value.publicationProjection103;
      const profileProjection=profile.value.publicationProjection103;
      if(!row(ownerProjection)||!row(profileProjection)||!id(ownerProjection.generation)||
         ownerProjection.generation!==profileProjection.generation||
         !version(ownerProjection.revision)||!version(profileProjection.revision)||
         profileProjection.revision<ownerProjection.revision||
         state.trackId!==trackId||state.status!==t.target||state.publicationVersion103!==journal.claim.version)return deny();
      // Transmit only the evidence fields used by the existing Firebase verifier.
      // No lyrics, private note content, raw owner/profiles or full D1 row.
      const snapshot={ticket:t,journal,observed:{status:'committed',row:{
        id:d.id,owner_uid:d.owner_uid,source_id:d.source_id,source_type:d.source_type,
        updated_at:d.updated_at,is_public:d.is_public,status:d.status}},
      owner:{etag:owner.etag,value:{states:{[t.sourceId]:{
        trackId:state.trackId,status:state.status,publicationVersion103:state.publicationVersion103}},
        publicationProjection103:{generation:ownerProjection.generation,revision:ownerProjection.revision}}},
      profile:{etag:profile.etag,value:{publicationProjection103:{
        generation:profileProjection.generation,revision:profileProjection.revision}}}};
      const payload=JSON.stringify(snapshot);
      if(enc.encode(payload).length>MAX_RESPONSE)return deny();
      const signature=await signer.header(payload);
      return new Response(payload,{status:200,headers:{'content-type':'application/json',
        'cache-control':'no-store','x-soridraw-note-evidence-auth':signature}});
    }catch{return deny()}
  };
}
