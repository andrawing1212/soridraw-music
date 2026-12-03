// QA-only, exact legacy wave adapter. No live authority or uploader.
// The trusted grant must hold ALL producers and processors fenced until
// the outstanding public-projection obligation has been acknowledged.
// No changes to the existing intake or aggregate SQL/write budget.
const KEY='app511-owned-like-wave';
const kinds=['035','066','069'];
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const hold=(ok,why)=>{if(!ok)throw Error('HOLD_511_LIKE_'+why);};
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(v)))),b=>b.toString(16).padStart(2,'0')).join('');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sortIds=a=>[...a].sort((x,y)=>x.kind.localeCompare(y.kind)||x.id.localeCompare(y.id));
export async function runOwnedLikeWave511({db,storage,owner,grant,authority,legacy}){
 hold(grant?.kind==='global-like-wave-035-066-069'&&grant.owner===owner&&hex(owner)&&hex(grant.fenceId)&&hex(grant.planDigest)&&
 /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(grant.attempt)&&Number.isSafeInteger(grant.cutoff)&&grant.cutoff>0&&
 Array.isArray(grant.batches)&&grant.batches.length>0&&grant.batches.length<=32,'GRANT');
 const ids=sortIds(grant.batches);
 hold(ids.every(x=>kinds.includes(x.kind)&&typeof x.id==='string'&&x.id.length>0&&x.id.length<=512)&&new Set(ids.map(x=>JSON.stringify([x.kind,x.id]))).size===ids.length,'IDS');
 const identity=await hash([grant.attempt,grant.planDigest,grant.fenceId,owner,grant.cutoff,ids]);
 const check=async()=>hold(await authority.assertHeld(grant)===true,'AUTHORITY');
 const readRows=async()=>{
  const boundary=await legacy.selectExploreLikeAggregateBoundary039({DB:db},grant.cutoff,legacy.max,true,true);
  if(!boundary)return [];
  const cte=legacy.exploreLikeAggregateSnapshotCte039(true,true,grant.cutoff);
  const args=[boundary.createdAt,boundary.batchId,boundary.queueKind,grant.cutoff];
  const {results}=await db.prepare(cte+' SELECT queue_kind,batch_id,user_uid,created_at,mutation_count,mutations_json FROM eligible ORDER BY queue_kind,batch_id LIMIT 33').bind(...args).all();
  hold(results.length<=32,'BOUNDED_WAVE');
  return results;
 };
 await check();
 let j=await storage.get(KEY);
 hold(!j||j.identity===identity,'JOURNAL_SCOPE');
 if(j?.phase==='D1_SETTLED_PROJECTION_PENDING')return {phase:j.phase,projectionTracks:j.projectionTracks,fullHandoff:false};
 // An interrupted call must not recalculate a new aggregate boundary and
 // accidentally consume a successor wave. No retry of unknown mutations.
 const fresh=!j;
 if(fresh){
  const rows=await readRows();
  hold(same(sortIds(rows.map(x=>({kind:x.queue_kind,id:x.batch_id}))),ids),'EXACT_WAVE');
  const pairs=new Set(),tracks=new Set();let mutations=0;
  for(const row of rows){
   const parsed=JSON.parse(row.mutations_json);
   hold(Array.isArray(parsed)&&parsed.length===row.mutation_count&&parsed.length>0,'MUTATIONS');
   for(const m of parsed){
    hold(typeof m.trackId==='string'&&m.trackId.trim()===m.trackId&&m.trackId.length>0&&typeof m.liked==='boolean','MUTATION');
    pairs.add(JSON.stringify([m.trackId,row.user_uid]));tracks.add(m.trackId);mutations++;
   }
  }
  hold(mutations<=32,'BOUNDED_MUTATIONS');
  const boundary=await legacy.selectExploreLikeAggregateBoundary039({DB:db},grant.cutoff,legacy.max,true,true);
  hold(boundary,'BOUNDARY');
  const latest=(await db.prepare(legacy.exploreLikeAggregateSnapshotCte039(true,true,grant.cutoff)+' SELECT track_id,user_uid,desired_liked FROM latest ORDER BY track_id,user_uid').bind(boundary.createdAt,boundary.batchId,boundary.queueKind,grant.cutoff).all()).results;
  hold(latest.length===pairs.size&&latest.every(x=>pairs.has(JSON.stringify([x.track_id,x.user_uid]))&&[0,1].includes(x.desired_liked)),'LATEST');
  const counts=(await db.prepare(legacy.exploreLikeAggregateSnapshotCte039(true,true,grant.cutoff)+' SELECT d.track_id,MAX(0,COALESCE(s.like_count,0)+SUM(d.delta)) AS target_count FROM deltas d LEFT JOIN track_stats s ON s.track_id=d.track_id GROUP BY d.track_id,s.like_count ORDER BY d.track_id').bind(boundary.createdAt,boundary.batchId,boundary.queueKind,grant.cutoff).all()).results;
  hold(counts.length===tracks.size&&counts.every(x=>tracks.has(x.track_id)&&Number.isSafeInteger(x.target_count)&&x.target_count>=0),'COUNT_PLAN');
  j={identity,phase:'INTENT',rowsDigest:await hash(rows),latest,counts,projectionTracks:[...tracks].sort()};
  // This durable obligation is BEFORE the first D1 mutation, including the
  // all-rows-consumed but response-lost case. Never infer public delivery.
  await check();await storage.put(KEY,j);
 }
 if(fresh){
  const rows=await readRows();
  hold(same(sortIds(rows.map(x=>({kind:x.queue_kind,id:x.batch_id}))),ids)&&await hash(rows)===j.rowsDigest,'QUEUE_DRIFT');
  await check();
  // The immutable old version settles track_stats and memberships together.
  // Do not substitute the newer APP448 common public window mode.
  const result=await legacy.processExploreLikeAggregateWave035({DB:db},grant.cutoff,Date.now(),true,true);
  hold(result.processedBatches===ids.length,'WAVE_RESULT');
 }
 // Under the same continuously held exclusive grant, a completely missing
 // wave plus exact canonical membership proves D1 settlement only. Check the
 // named rows themselves, not a generic empty queue or a capped RETURNING list.
 await check();
 for(const kind of kinds){
  const selected=ids.filter(x=>x.kind===kind).map(x=>x.id);
  if(!selected.length)continue;
  const marks=selected.map(()=>'?').join(',');
  const left=await db.prepare('SELECT batch_id FROM explore_like_batches_'+kind+' WHERE batch_id IN ('+marks+') LIMIT 1').bind(...selected).first();
  hold(!left,fresh?'BATCH_STILL_PENDING':'UNRESOLVED_INTENT');
 }
 const tuples=j.latest.map(()=>'(?,?)').join(',');
 const actual=(await db.prepare('SELECT track_id,user_uid FROM likes WHERE (track_id,user_uid) IN ('+tuples+')').bind(...j.latest.flatMap(x=>[x.track_id,x.user_uid])).all()).results;
 const present=new Set(actual.map(x=>JSON.stringify([x.track_id,x.user_uid])));
 hold(j.latest.every(x=>present.has(JSON.stringify([x.track_id,x.user_uid]))===(x.desired_liked===1)),'MEMBERSHIP_UNPROVEN');
 const actualCounts=(await db.prepare('SELECT track_id,like_count FROM track_stats WHERE track_id IN ('+j.counts.map(()=>'?').join(',')+')').bind(...j.counts.map(x=>x.track_id)).all()).results;
 const byTrack=new Map(actualCounts.map(x=>[x.track_id,x.like_count]));
 hold(j.counts.every(x=>(byTrack.get(x.track_id)??0)===x.target_count),'COUNT_UNPROVEN');
 await check();
 j={...j,phase:'D1_SETTLED_PROJECTION_PENDING'};await storage.put(KEY,j);
 return {phase:j.phase,projectionTracks:j.projectionTracks,fullHandoff:false};
}
