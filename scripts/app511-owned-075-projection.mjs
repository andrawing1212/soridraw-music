// Isolated transition-only projection adapter. No live authority, network
// signal sender or normal-intake change. Reuse exact old projection functions
// against a bounded virtual R2 overlay before writing any real fixture object.
const hold=(ok,why)=>{if(!ok)throw Error('HOLD_511_PROJECTION_'+why);};
const hash=async raw=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),x=>x.toString(16).padStart(2,'0')).join('');
const json=JSON.stringify;
const itemId=x=>String(x?.id??x?.trackId??'').trim();
const count=x=>Number(x?.likeCount??x?.like_count??x?.stats?.likeCount??x?.stats?.like_count);
const matches=(x,n)=>count(x)===n&&[x.likeCount,x.like_count,x.stats?.likeCount,x.stats?.like_count].filter(v=>v!==undefined).every(v=>Number(v)===n);
// Separate journal keys per queue family. Never relabel aggregate work as
// a 075 cursor or reuse its signal identity.
export async function projectionScope511(grant,owner){
 hold(grant?.owner===owner&&typeof owner==='string','OWNER');
 const aggregate=grant.kind==='global-like-wave-035-066-069';
 hold(aggregate||grant.kind==='global-like-user-wave075','KIND');
 let tail;
 if(aggregate){
  hold(Array.isArray(grant.batches)&&grant.batches.length>0&&grant.batches.length<=32&&grant.batches.every(x=>['035','066','069'].includes(x?.kind)&&typeof x.id==='string'&&x.id.length>0&&x.id.length<=512),'BATCHES');
  const ids=[...grant.batches].sort((a,b)=>a.kind.localeCompare(b.kind)||a.id.localeCompare(b.id));
  hold(new Set(ids.map(x=>json([x.kind,x.id]))).size===ids.length,'BATCH_DUPLICATE');
  tail=[ids];
 }else tail=[grant.from,grant.rows];
 const identity=await hash(json([grant.attempt,grant.planDigest,grant.fenceId,owner,grant.cutoff,...tail]));
 return {aggregate,identity,sourceKey:aggregate?'app511-owned-like-wave':'app511-owned-user-wave075',projectionKey:aggregate?'app511-owned-aggregate-projection':'app511-owned-075-projection',signalKey:aggregate?'app511-owned-aggregate-signal':'app511-owned-075-signal'};
}
export function validateAggregateProjection511(source,rows){
 if(!Array.isArray(rows)||!Array.isArray(source?.counts)||!Array.isArray(source.projectionTracks)||!rows.length||rows.length>32||source.counts.length!==rows.length||source.projectionTracks.length!==rows.length||!/^[a-f0-9]{64}$/.test(source.rowsDigest))return false;
 const expected=new Map(source.counts.map(x=>[x.track_id,x.target_count]));
 const tracks=new Set(source.projectionTracks);
 return expected.size===rows.length&&tracks.size===rows.length&&new Set(rows.map(x=>x.trackId)).size===rows.length&&rows.every(x=>tracks.has(x.trackId)&&expected.get(x.trackId)===x.likeCount&&Number.isSafeInteger(x.likeCount)&&x.likeCount>=0&&typeof x.ownerUid==='string'&&x.ownerUid.length>0);
}
export async function runOwned075Projection511({db,storage,owner,grant,authority,legacy,cache,shared}){
 hold(cache&&shared&&cache!==shared,'GRANT');
 const {aggregate,identity,sourceKey:SOURCE,projectionKey:KEY}=await projectionScope511(grant,owner);
 const check=async()=>hold(await authority.assertHeld(grant)===true,'AUTHORITY');
 await check();
 const source=await storage.get(SOURCE);
 hold(source?.identity===identity&&source.phase==='D1_SETTLED_PROJECTION_PENDING','SOURCE');
 let rows=source.projection;
 if(aggregate){
  hold(Array.isArray(source.counts)&&source.counts.length>0&&source.counts.length<=32,'AGGREGATE_COUNTS');
  rows=[];
  for(const x of source.counts){
   // A formerly public/deleted/private track needs a separate visibility
   // removal proof. Do not silently omit it or expose it via a signal.
   const t=await db.prepare("SELECT t.owner_uid FROM tracks t JOIN public_profiles p ON p.uid=t.owner_uid AND p.is_public=1 WHERE t.id=? AND t.is_public=1 AND t.status='published'").bind(x.track_id).first();
   hold(t?.owner_uid,'AGGREGATE_VISIBILITY_UNPROVEN');
   rows.push({trackId:x.track_id,ownerUid:t.owner_uid,likeCount:x.target_count});
  }
  hold(validateAggregateProjection511(source,rows),'AGGREGATE_PROJECTION');
 }
 hold(Array.isArray(rows)&&rows.length<=32,'SOURCE_ROWS');
 hold(rows.every(x=>typeof x.trackId==='string'&&x.trackId&&typeof x.ownerUid==='string'&&x.ownerUid&&Number.isSafeInteger(x.likeCount)&&x.likeCount>=0)&&new Set(rows.map(x=>x.trackId)).size===rows.length,'ROWS');
 // Recheck exact canonical public count and owner only at transition.
 for(const x of rows){
  const current=await db.prepare("SELECT t.owner_uid,COALESCE(s.like_count,0) like_count FROM tracks t JOIN public_profiles p ON p.uid=t.owner_uid AND p.is_public=1 LEFT JOIN track_stats s ON s.track_id=t.id WHERE t.id=? AND t.is_public=1 AND t.status='published'").bind(x.trackId).first();
  hold(current?.owner_uid===x.ownerUid&&current.like_count===x.likeCount,'CANONICAL_DRIFT');
 }
 let journal=await storage.get(KEY);
 const projectionDigest=await hash(json(rows));
 hold(!journal||(journal.identity===identity&&journal.projectionDigest===projectionDigest&&(!aggregate||(journal.sourceRowsDigest===source.rowsDigest&&json(journal.projection)===json(rows)))),'SCOPE');
 const buckets={cache,shared};
 if(!journal){
  const slots=new Map();
  const slot=(bucket,key,kind,ownerUid=null,trackId=null)=>{
   const id=json([bucket,key]);const prev=slots.get(id);
   hold(!prev||(prev.kind===kind&&prev.ownerUid===ownerUid&&prev.trackId===trackId),'KEY_COLLISION');
   if(!prev)slots.set(id,{bucket,key,kind,ownerUid,trackId});
  };
  if(rows.length)for(const sort of ['latest','popular']){
   slot('cache',legacy.exploreFeedR2Key(sort),'feed');
   slot('shared',legacy.exploreSharedFeedR2Key059(sort),'feed');
  }
  for(const row of rows){
   slot('cache',legacy.exploreProfileR2Key(row.ownerUid),'profile',row.ownerUid);
   slot('shared',legacy.exploreSharedTrackCardKey062(row.trackId),'card',null,row.trackId);
  }
  const wanted=s=>new Map(rows.filter(x=>s.kind==='profile'?x.ownerUid===s.ownerUid:s.kind==='card'?x.trackId===s.trackId:true).map(x=>[x.trackId,x.likeCount]));
  const items=(s,raw)=>{
   const value=JSON.parse(raw);
   const list=s.kind==='card'?[value.card]:s.kind==='profile'?value.body?.data?.items:value.payload?.data?.items;
   hold(Array.isArray(list)&&list.every(x=>itemId(x))&&new Set(list.map(itemId)).size===list.length,'OBJECT_SHAPE');
   if(s.kind==='card')hold(itemId(list[0])===s.trackId,'CARD_ID');
   return list;
  };
  const virtual={};
  for(const s of slots.values()){
   const object=await buckets[s.bucket].get(s.key);
   // Missing or malformed existing caches need explicit absence/repair
   // evidence; this candidate never materializes them or claims completion.
   hold(object&&typeof object.etag==='string','OBJECT_MISSING');
   const raw=await object.text();items(s,raw);
   s.before=raw;s.etag=object.etag;s.metadata=object.customMetadata??{};
   s.next=raw;s.virtualEtag=s.etag;
  }
  for(const bucket of ['cache','shared']){
   const lookup=key=>{const s=slots.get(json([bucket,key]));hold(s,'R2_SCOPE');return s;};
   const view=s=>({key:s.key,etag:s.virtualEtag,customMetadata:s.options?.customMetadata??s.metadata,text:async()=>s.next});
   virtual[bucket]={
    get:async key=>view(lookup(key)),
    put:async(key,raw,options={})=>{
     const s=lookup(key);hold(typeof raw==='string','R2_PAYLOAD');
     if(options.onlyIf?.etagMatches&&options.onlyIf.etagMatches!==s.virtualEtag)return null;
     items(s,raw);s.next=raw;s.options={httpMetadata:options.httpMetadata,customMetadata:options.customMetadata};s.virtualEtag=await hash(raw);
     return view(s);
    }
   };
  }
  const env={EXPLORE_CACHE:virtual.cache,PROFILE_MEDIA:virtual.shared};
  // Existing helpers are invoked only in the overlay. Even if they swallow
  // errors, readback validation below prevents accepting missing effects.
  for(const row of rows){
   await legacy.patchExploreFeedR2Like044(env,row.trackId,row.likeCount);
   await legacy.patchExploreProfileR2Like044(env,row.ownerUid,row.trackId,row.likeCount);
  }
  if(rows.length)await legacy.patchSharedFeedLikeCounts065(env,rows);
  const effects=[];
  for(const s of slots.values()){
   const before=items(s,s.before),after=items(s,s.next),targets=wanted(s);
   const a=new Map(after.map(x=>[itemId(x),x]));
   hold(a.size===before.length&&before.every(x=>a.has(itemId(x))),'MEMBERSHIP_DRIFT');
   hold(before.every(x=>targets.has(itemId(x))?matches(a.get(itemId(x)),targets.get(itemId(x))):json(x)===json(a.get(itemId(x)))),'PROJECTION_UNPROVEN');
   const needs=before.some(x=>targets.has(itemId(x))&&!matches(x,targets.get(itemId(x))));
   // Old local helpers may bump timestamps/revision on a no-op; don't
   // forward such writes. Exact old payload is retained on real changes.
   if(needs){
    hold(s.before!==s.next&&s.options,'NO_EFFECT');
    effects.push({bucket:s.bucket,key:s.key,etag:s.etag,beforeDigest:await hash(s.before),raw:s.next,digest:await hash(s.next),options:s.options});
   }else effects.push({bucket:s.bucket,key:s.key,etag:s.etag,beforeDigest:await hash(s.before),digest:await hash(s.before),raw:null});
  }
  journal={identity,projectionDigest,phase:'R2_INTENT',effects,...(aggregate?{sourceRowsDigest:source.rowsDigest,projection:rows}:{})};
  hold(new TextEncoder().encode(json(journal)).length<=96000,'JOURNAL_LIMIT');
  await check();await storage.put(KEY,journal);
 }
 // At most one conditional change per key. If an earlier committed PUT lost
 // its ACK, the exact durable body is already there: do not PUT again.
 for(const e of journal.effects){
  await check();
  const object=await buckets[e.bucket].get(e.key);hold(object,'R2_MISSING');
  const current=await hash(await object.text());
  if(current===e.digest)continue;
  hold(journal.phase==='R2_INTENT'&&e.raw!==null&&current===e.beforeDigest&&object.etag===e.etag,'R2_DRIFT');
  const saved=await buckets[e.bucket].put(e.key,e.raw,{...e.options,onlyIf:{etagMatches:e.etag}});
  hold(saved,'R2_CAS');
  const verified=await buckets[e.bucket].get(e.key);
  hold(verified&&await hash(await verified.text())===e.digest,'R2_READBACK');
 }
 await check();
 if(journal.phase!=='R2_VERIFIED_SIGNAL_PENDING'){
  journal={...journal,phase:'R2_VERIFIED_SIGNAL_PENDING'};await storage.put(KEY,journal);
 }
 return {phase:journal.phase,fullHandoff:false};
}
