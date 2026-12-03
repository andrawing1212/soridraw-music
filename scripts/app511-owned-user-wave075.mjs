// QA-only adapter around the immutable legacy 075 wave. The authority is
// abstract; no real binding, migration, uploader or normal-intake changes.
const KEY='app511-owned-user-wave075';
const hold=(ok,why)=>{if(!ok)throw Error('HOLD_511_075_'+why);};
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(v)))),b=>b.toString(16).padStart(2,'0')).join('');
const cursorOf=x=>[x.processed_at,x.processed_uid];
export async function runOwnedUserWave075({db,storage,owner,grant,authority,legacy}){
 hold(grant?.kind==='global-like-user-wave075'&&grant.owner===owner&&hex(owner)&&hex(grant.fenceId)&&hex(grant.planDigest)&&
 /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(grant.attempt)&&Number.isSafeInteger(grant.cutoff)&&grant.cutoff>0&&
 Array.isArray(grant.from)&&grant.from.length===2&&Number.isSafeInteger(grant.from[0])&&grant.from[0]>=0&&typeof grant.from[1]==='string'&&
 Array.isArray(grant.rows)&&grant.rows.length>0&&grant.rows.length<=32,'GRANT');
 hold(grant.rows.every(x=>Array.isArray(x)&&x.length===2&&Number.isSafeInteger(x[0])&&x[0]>0&&typeof x[1]==='string'&&x[1].length>0&&x[1].length<=512)&&new Set(grant.rows.map(x=>x[1])).size===grant.rows.length,'ROWS');
 const identity=await hash([grant.attempt,grant.planDigest,grant.fenceId,owner,grant.cutoff,grant.from,grant.rows]);
 const check=async()=>hold(await authority.assertHeld(grant)===true,'AUTHORITY');
 const cursor=async()=>{const row=await db.prepare('SELECT processed_at,processed_uid FROM explore_like_user_queue_state_075 WHERE id=1').first();hold(row,'CURSOR_MISSING');return cursorOf(row);};
 const query=sql=>db.prepare(legacy.exploreLikeUserAggregateCte075()+' '+sql).bind(grant.cutoff,legacy.max075).all().then(x=>x.results);
 const readRows=()=>query('SELECT user_uid,updated_at,pending_count,mutations_json FROM eligible ORDER BY updated_at,user_uid LIMIT 33');
 const readIds=rows=>rows.map(x=>[x.updated_at,x.user_uid]);
 await check();
 let journal=await storage.get(KEY);
 hold(!journal||journal.identity===identity,'JOURNAL_SCOPE');
 if(journal?.phase==='D1_SETTLED_PROJECTION_PENDING')return {phase:journal.phase,projection:journal.projection,fullHandoff:false};
 const fresh=!journal;
 if(fresh){
  hold(equal(await cursor(),grant.from),'CURSOR_DRIFT');
  const rows=await readRows();hold(equal(readIds(rows),grant.rows),'EXACT_WAVE');
  let size=0;
  for(const row of rows){
   const data=JSON.parse(row.mutations_json);hold(data&&typeof data==='object'&&!Array.isArray(data),'MUTATIONS');
   const entries=Object.entries(data);hold(entries.length===row.pending_count&&entries.length>0,'MUTATION_COUNT');
   for(const [id,m] of entries)hold(id&&id.trim()===id&&m&&[true,false,0,1].includes(m.liked)&&Number.isSafeInteger(m.mutationAt)&&m.mutationAt>0,'MUTATION');
   size+=entries.length;
  }
  hold(size<=32,'BOUNDED_MUTATIONS');
  const members=await query('SELECT track_id,user_uid,desired_liked FROM valid ORDER BY track_id,user_uid');
  hold(members.length<=size&&members.every(x=>[0,1].includes(x.desired_liked)),'MEMBERS');
  const counts=await query('SELECT d.track_id,d.owner_uid,MAX(0,COALESCE(s.like_count,0)+SUM(d.delta)) AS like_count,SUM(d.delta) AS net_delta FROM deltas d LEFT JOIN track_stats s ON s.track_id=d.track_id GROUP BY d.track_id,d.owner_uid,s.like_count ORDER BY d.track_id');
  hold(counts.every(x=>Number.isSafeInteger(x.like_count)&&x.like_count>=0&&Number.isSafeInteger(x.net_delta)),'COUNTS');
  journal={identity,phase:'INTENT',from:grant.from,to:grant.rows.at(-1),rowsDigest:await hash(rows),members,counts,projection:counts.filter(x=>x.net_delta!==0).map(x=>({trackId:x.track_id,ownerUid:x.owner_uid,likeCount:x.like_count}))};
  await check();await storage.put(KEY,journal);
 }
 if(fresh){
  hold(equal(await cursor(),journal.from)&&await hash(await readRows())===journal.rowsDigest,'WAVE_DRIFT');
  await check();
  // Deliberately cut execution at the original atomic D1 batch boundary.
  // The original 075 code may swallow R2 projection failures; it must not
  // execute them before we durably know exactly which counts to project.
  // No normal 075 SQL or per-user intake changes.
  let calls=0;const cut=Error('APP511_075_COMMIT_BOUNDARY');
  const guardedDB={prepare:(...args)=>db.prepare(...args),batch:async stmts=>{hold(++calls===1,'SECOND_BATCH');await check();await db.batch(stmts);throw cut;}};
  try{await legacy.processExploreLikeUserQueueWave075({DB:guardedDB},grant.cutoff,Date.now());hold(false,'MISSING_COMMIT_BOUNDARY');}
  catch(e){if(e!==cut)throw e;}
 }
 await check();
 // Exact cursor, not >=: a successor wave cannot stand in for this receipt.
 hold(equal(await cursor(),journal.to),'UNRESOLVED_CURSOR');
 if(journal.members.length){
  const marks=journal.members.map(()=>'(?,?)').join(',');
  const rows=(await db.prepare('SELECT track_id,user_uid FROM likes WHERE (track_id,user_uid) IN ('+marks+')').bind(...journal.members.flatMap(x=>[x.track_id,x.user_uid])).all()).results;
  const set=new Set(rows.map(x=>JSON.stringify([x.track_id,x.user_uid])));
  hold(journal.members.every(x=>set.has(JSON.stringify([x.track_id,x.user_uid]))===(x.desired_liked===1)),'MEMBERSHIP_UNPROVEN');
 }
 if(journal.counts.length){
  const rows=(await db.prepare('SELECT track_id,like_count FROM track_stats WHERE track_id IN ('+journal.counts.map(()=>'?').join(',')+')').bind(...journal.counts.map(x=>x.track_id)).all()).results;
  const map=new Map(rows.map(x=>[x.track_id,x.like_count]));
  hold(journal.counts.every(x=>(map.get(x.track_id)??0)===x.like_count),'COUNT_UNPROVEN');
 }
 await check();journal={...journal,phase:'D1_SETTLED_PROJECTION_PENDING'};await storage.put(KEY,journal);
 return {phase:journal.phase,projection:journal.projection,fullHandoff:false};
}
