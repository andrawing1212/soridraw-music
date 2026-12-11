// Source-only read composition. No runtime import, route, migration or write.
export const FOLLOW_NOTICE_MERGE_COMPILED_OPEN=false;
const WINDOW=7200000, DAY=86400000, RETENTION=30*DAY;
const int=x=>Number.isSafeInteger(x)&&x>=0;
const id=(x,max)=>typeof x==='string'&&x.length>0&&x.length<=max&&x.trim()===x&&!/[\u0000-\u001f]/.test(x);
const epoch=x=>typeof x==='string'&&/^[0-9a-f]{32}$/.test(x)&&x!=='0'.repeat(32);
const hold=status=>({status});
const bucket=x=>Math.floor(x/WINDOW)*WINDOW;
// Same recipient PK prefix, cutoff, bucket order and bounded LIMIT as active
// 001. Only add bucket_ms to the projection; do not infer legacy like buckets.
export const LEGACY_NOTICE_READ_SQL=`SELECT bucket_ms AS bucketMs, category,
 actor_uid AS actorUid, subject_id AS subjectId, actor_name AS actorName,
 subject_title AS subjectTitle, created_at AS createdAt
 FROM soridraw_notification_inbox_001
 WHERE receiver_uid = ? AND bucket_ms >= ? AND created_at >= ?
 ORDER BY bucket_ms DESC LIMIT ?`;
// Trusted server adapter only. Neither recipient nor cutover comes from a
// client body. Proof callback must attest actual all-writer fence and historical
// follow partition, not just a timestamp or observed sample. No such live
// callback is supplied by this candidate.
export async function readMergedFollowNoticeW2({db,authenticate,verifyCutover,
 readOwnerDO,assertOwnerGeneration,limit=30,now=Date.now(),
 enabled=FOLLOW_NOTICE_MERGE_COMPILED_OPEN}={}){
 if(enabled!==true)return hold('HOLD_NOT_ACTIVE');
 if(!db?.prepare||typeof authenticate!=='function'||typeof verifyCutover!=='function'||
 typeof readOwnerDO!=='function'||typeof assertOwnerGeneration!=='function'||
 !int(now)||now<=0||!int(limit)||limit<1||limit>30)return hold('HOLD_READ_CONFIGURATION');
 try{
  const auth=await authenticate();
  if(!id(auth?.uid,128)||!epoch(auth?.epoch)||await assertOwnerGeneration(auth.uid,auth.epoch)!==true)return hold('HOLD_AUTH');
  const p=await verifyCutover(auth.uid,auth.epoch);
  if(p?.verified!==true||p.ownerUid!==auth.uid||p.ownerEpoch!==auth.epoch||
   p.allWritersFenced!==true||p.legacyFollowPartitionVerified!==true||
   !int(p.cutoverAt)||p.cutoverAt%WINDOW!==0||p.cutoverAt>now||
   !id(p.cutoverToken,128))return hold('HOLD_CUTOVER');
  const cut=now-RETENTION;
  const old=await db.prepare(LEGACY_NOTICE_READ_SQL).bind(auth.uid,cut-DAY,cut,limit).all();
  if(!Array.isArray(old?.results)||old.results.length>limit)return hold('HOLD_LEGACY_READ');
  const fresh=await readOwnerDO({verifiedUid:auth.uid,verifiedEpoch:auth.epoch,limit,cutoverToken:p.cutoverToken});
  if(fresh?.status!=='OK'||!Array.isArray(fresh.items)||fresh.items.length>limit)return hold('HOLD_DO_READ');
  const output=[],seen=new Set();
  for(const [source,rows] of [['legacy',old.results],['do',fresh.items]]){
   let prior=Infinity;
   for(const row of rows){
    const b=source==='legacy'?row?.bucketMs:bucket(row?.createdAt);
    if(!row||!['like','follow'].includes(row.category)||!id(row.actorUid,256)||
     row.actorUid===auth.uid||!id(row.subjectId,512)||!int(row.createdAt)||
     row.createdAt<cut||row.createdAt>now+300000||!int(b)||b>row.createdAt||
     row.createdAt-b>=DAY||b>prior||typeof row.actorName!=='string'||
     typeof row.subjectTitle!=='string')return hold('HOLD_INVALID_ROW');
    prior=b;
    if(row.category==='follow'&&(row.subjectId!==auth.uid||b!==bucket(row.createdAt)))return hold('HOLD_FOLLOW_IDENTITY');
    if(source==='legacy'&&row.category==='follow'&&b>=p.cutoverAt)return hold('HOLD_WRITER_OVERLAP');
    if(source==='do'&&(row.category!=='follow'||b<p.cutoverAt))return hold('HOLD_WRITER_OVERLAP');
    const key=JSON.stringify([b,row.category,row.actorUid,row.subjectId]);
    if(seen.has(key))return hold('HOLD_DUPLICATE_SOURCE');
    seen.add(key);
    output.push({b,category:row.category,actorUid:row.actorUid,subjectId:row.subjectId,
     actorName:row.actorName,subjectTitle:row.subjectTitle,createdAt:row.createdAt});
   }
  }
  // Stable bucket ordering preserves each source's bounded ordering, including
  // legacy unspecified tie order. It is NOT a global created_at top-N promise.
  // On equal bucket legacy precedes DO, preserving legacy relative order.
  output.sort((a,b)=>b.b-a.b);
  // Recheck authority after both asynchronous reads; no partial-success output.
  const end=await verifyCutover(auth.uid,auth.epoch);
  if(end?.verified!==true||end.ownerUid!==auth.uid||end.ownerEpoch!==auth.epoch||
   end.allWritersFenced!==true||end.legacyFollowPartitionVerified!==true||
   end.cutoverToken!==p.cutoverToken||end.cutoverAt!==p.cutoverAt||
   await assertOwnerGeneration(auth.uid,auth.epoch)!==true)return hold('HOLD_AUTHORITY_DRIFT');
  return {status:'ok',items:output.slice(0,limit).map(({b,...item})=>item)};
 }catch{return hold('HOLD_READ_UNAVAILABLE')}
}
