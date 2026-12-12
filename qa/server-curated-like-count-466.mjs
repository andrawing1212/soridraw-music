// SORIDRAW_CURATED_LIKE_COUNT_466 — bounded curated count-only projection helper.
// Spliced (export keywords stripped, no imports) into the ACTIVE 466 core by
// qa/server-466-like-count-composition.mjs. Not an archive file.
// Provenance: ported from qa/server-curated-like-count-466.mjs @7b610e933 plus
// retryable-vs-HOLD error classification. Deployed bytes of the original helper
// are NOT re-verified here; behaviour is covered by the isolated verifier.
//
// Concurrency boundary (explicit limit): the only fence is the curated object's
// own R2 ETag (read before the canonical SELECT, conditional PUT). It protects
// against another writer that CHANGED that object. It does NOT fence a D1-only
// track_stats change that leaves the object's ETag untouched (another environment
// or legacy writer settling between our SELECT and PUT); that case is converged
// only by the next 448 window of the track (its plan sees published!=membership)
// and is not proven closed here. No extra D1 re-read is added (cost rule).
// Rules kept from the original: OFF unless both 466 flags are "1"; the existing
// shared curated object is read BEFORE the canonical public SELECT; the write is
// a single conditional PUT on that object's ETag; no blind retry with a stale
// canonical map; membership/order/visibility stay the curated writer's job.
export const CURATED_LIKE_KEY466='internal/explore/shared-curated-v466/soridraw-40.json';
export const CURATED_LIKE_CAS_RETRY466='466_LIKE_CAS_RETRY';
// Deterministic derived-data defects (shape/binding/identity). Anything else
// (transient R2 get/put errors, lost CAS, unconfirmed PUT) is retryable and must
// NOT be swallowed by a caller that would otherwise clear its retry window.
export const isCuratedDerivedHold466=error=>/^466_LIKE_[A-Z_]+_HOLD$/.test(String(error?.message||''));
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const id=x=>typeof x==='string'&&x.length>0&&x.length<=512;
const count=x=>Number.isSafeInteger(x)&&x>=0;
const need=(ok,code)=>{if(!ok)throw Error(code)};

export async function prepareCuratedLikeCount466({env,trackIds}){
 if(String(env?.SORIDRAW_CURATED_SHARED_V466||'')!=='1'||
    String(env?.SORIDRAW_CURATED_ALL_WRITERS_READY466||'')!=='1')return {status:'OFF',reads:0};
 need(Array.isArray(trackIds)&&trackIds.every(id),'466_LIKE_IDS_HOLD');
 const ids=new Set(trackIds);
 if(!ids.size)return {status:'NO_IDS',reads:0};
 const bucket=env.PROFILE_MEDIA;
 need(typeof bucket?.get==='function'&&typeof bucket?.put==='function','466_LIKE_BINDING_HOLD');
 const object=await bucket.get(CURATED_LIKE_KEY466);
 if(!object)return {status:'COLD',reads:1};
 need(typeof object.etag==='string'&&object.etag.trim()===object.etag&&object.etag,'466_LIKE_ETAG_HOLD');
 let snapshot;
 try{snapshot=JSON.parse(await object.text())}catch{throw Error('466_LIKE_SNAPSHOT_HOLD')}
 const members=snapshot?.memberIds,versions=snapshot?.rowVersions,items=snapshot?.payload?.data?.items;
 need(snapshot?.schemaVersion===466&&snapshot.collection==='soridraw'&&
      snapshot.payload?.ok===true&&snapshot.payload?.data?.collection==='soridraw'&&
      Array.isArray(members)&&members.length<=40&&members.every(id)&&new Set(members).size===members.length&&
      Array.isArray(versions)&&versions.length===members.length&&versions.every((v,i)=>Array.isArray(v)&&v[0]===members[i])&&
      Array.isArray(items)&&items.length<=40,'466_LIKE_SHAPE_HOLD');
 let previous=-1;
 const matched=new Set();
 for(const item of items){
  const t=item?.track,index=members.indexOf(t?.id);
  need(record(item)&&record(t)&&id(t.id)&&index>previous,'466_LIKE_MEMBERSHIP_HOLD');
  previous=index;
  if(ids.has(t.id))matched.add(t.id);
 }
 return {status:'READY',reads:1,bucket,object,snapshot,matched};
}

// states: Map(trackId -> {trackId,ownerUid,likeCount}) built ONLY from canonical
// D1 public/published reads (track_stats). Never personal optimistic counts,
// never cached public counts. Missing rows are not added or revived.
export async function applyCuratedLikeCount466(prepared,states,now=Date.now()){
 const reads=prepared?.reads??0;
 if(prepared?.status!=='READY')return {status:prepared?.status??'HOLD',reads,writes:0};
 need(states instanceof Map&&Number.isSafeInteger(now)&&now>0,'466_LIKE_STATES_HOLD');
 const {bucket,object,snapshot,matched}=prepared;
 let changed=0;
 const items=snapshot.payload.data.items.map(item=>{
  const t=item.track;
  if(!matched.has(t.id)||!states.has(t.id))return item;
  const s=states.get(t.id);
  need(s?.trackId===t.id&&id(s.ownerUid)&&s.ownerUid===t.ownerUid&&count(s.likeCount),'466_LIKE_PUBLIC_IDENTITY_HOLD');
  need(t.stats===undefined||record(t.stats),'466_LIKE_STATS_HOLD');
  if(t.likeCount===s.likeCount&&(!record(t.stats)||t.stats.likeCount===s.likeCount))return item;
  changed++;
  return {...item,track:{...t,likeCount:s.likeCount,...(record(t.stats)?{stats:{...t.stats,likeCount:s.likeCount}}:{})}};
 });
 if(!changed)return {status:'UNCHANGED',reads,writes:0,changed:0};
 const next={...snapshot,payload:{...snapshot.payload,data:{...snapshot.payload.data,items}},updatedAt:now};
 const saved=await bucket.put(CURATED_LIKE_KEY466,JSON.stringify(next),{
  onlyIf:{etagMatches:object.etag},
  httpMetadata:{...(object.httpMetadata||{}),contentType:'application/json'},
  customMetadata:{...(object.customMetadata||{}),updatedAt:String(now)}
 });
 // No blind re-read/retry using a stale canonical map. The existing 448
 // window must retry the whole plan/projection with a fresh canonical read.
 need(saved!==null&&saved!==undefined,CURATED_LIKE_CAS_RETRY466);
 need(Boolean(saved.etag||saved.httpEtag),'466_LIKE_PUT_UNCONFIRMED');
 return {status:'PATCHED',reads,writes:1,changed};
}
