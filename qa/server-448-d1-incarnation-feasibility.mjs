// Isolated D1-shaped candidate. Hypothetical columns; no migration or live invocation.
// Requires coordinated writers and an immutable, non-reused incarnation established at creation.
const safe=n=>Number.isSafeInteger(n)&&n>=0;
const hex=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const track=s=>typeof s==='string'&&s.length>0&&s.length<=512&&s.trim()===s;
const hold=code=>{throw Error(code)};
export const SQL448=`UPDATE track_stats SET like_count=?,like_version=COALESCE(like_version,0)+1,like_plan_id=?,updated_at=MAX(COALESCE(updated_at,0)+1,?) WHERE track_id=? AND like_incarnation=? AND like_version IS ? AND like_count=? AND like_plan_id IS ? AND like_count<>? RETURNING track_id,like_count,like_version,like_plan_id,like_incarnation`;
const fields='track_id,like_count,like_version,like_plan_id,like_incarnation';
export async function makeIncarnationPlan448(windowId,rows){
 if(!track(windowId)||!Array.isArray(rows))hold('PLAN_INPUT_HOLD');
 const seen=new Set();
 const normalized=rows.map(r=>{
  const {trackId,incarnation,expectedVersion,expectedCount,expectedPlanId,targetCount}=r;
  const initial=expectedVersion===null&&expectedPlanId===null;
  if(!track(trackId)||seen.has(trackId)||!hex(incarnation)||!safe(expectedCount)||!safe(targetCount)||(!initial&&(!safe(expectedVersion)||expectedVersion<1||expectedVersion>=Number.MAX_SAFE_INTEGER||!hex(expectedPlanId))))hold('PLAN_ROW_HOLD');
  seen.add(trackId);return Object.freeze({trackId,incarnation,expectedVersion,expectedCount,expectedPlanId,targetCount});
 }).filter(r=>r.expectedCount!==r.targetCount).sort((a,b)=>a.trackId<b.trackId?-1:a.trackId>b.trackId?1:0);
 Object.freeze(normalized);
 const payload=JSON.stringify({schema:2,windowId,rows:normalized});
 const id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(payload))),n=>n.toString(16).padStart(2,'0')).join('');
 return Object.freeze({windowId,id,rows:normalized});
}
const exact=(p,r,v)=>v?.track_id===r.trackId&&v.like_incarnation===r.incarnation&&v.like_count===r.targetCount&&v.like_version===(r.expectedVersion??0)+1&&v.like_plan_id===p.id;
// Only provider-supplied meta is counted. Invalid/unknown execution is not zero cost.
export function createD1Port448(db){
 if(typeof db?.prepare!=='function'||typeof db?.batch!=='function')hold('D1_PORT_HOLD');
 let uncertain=false;const totals={batchCalls:0,readCalls:0,rowsRead:0,rowsWritten:0};
 function account(list){
  for(const v of list){
   if(!safe(v?.meta?.rows_read)||!safe(v?.meta?.rows_written)){uncertain=true;hold('D1_METADATA_UNKNOWN_HOLD');}
   totals.rowsRead+=v.meta.rows_read;totals.rowsWritten+=v.meta.rows_written;
   if(!safe(totals.rowsRead)||!safe(totals.rowsWritten)){uncertain=true;hold('D1_METADATA_OVERFLOW_HOLD');}
  }
 }
 const resultOK=v=>v?.success===true&&Array.isArray(v.results);
 return Object.freeze({metrics:()=>({...totals,uncertain}),async updateBatch(args){
  if(!Array.isArray(args)||!args.length||args.length>80||args.some(a=>!Array.isArray(a)||a.length!==9))hold('D1_BATCH_BIND_HOLD');
  const statements=args.map(a=>db.prepare(SQL448).bind(...a));totals.batchCalls++;
  try{
   const out=await db.batch(statements);
   if(!Array.isArray(out)||out.length!==args.length){uncertain=true;hold('D1_BATCH_SHAPE_HOLD');}
   account(out);
   if(out.some(v=>!resultOK(v)||v.results.length>1))hold('D1_BATCH_RESULT_HOLD');
   return out.map(v=>v.results[0]??null);
  }catch(e){uncertain=true;throw e;}
 },async readMany(ids){
  if(!Array.isArray(ids)||!ids.length||ids.length>80||ids.some(id=>!track(id))||new Set(ids).size!==ids.length)hold('D1_READ_BIND_HOLD');
  const statement=db.prepare('SELECT '+fields+' FROM track_stats WHERE track_id IN ('+ids.map(()=>'?').join(',')+')').bind(...ids);totals.readCalls++;
  try{const out=await statement.all();account([out]);if(!resultOK(out)||out.meta.rows_written!==0)hold('D1_READ_RESULT_HOLD');return out.results;}catch(e){uncertain=true;throw e;}
 }});
}
export async function applyIncarnationPlan448(plan,now,port){
 if(!safe(now)||now===0||typeof port?.updateBatch!=='function'||typeof port?.readMany!=='function')hold('APPLY_INPUT_HOLD');
 // Copy all external values before the first await. No mutable caller reads afterwards.
 const suppliedId=plan.id,windowId=plan.windowId,rows=plan.rows.map(r=>({...r}));
 const suppliedRows=JSON.stringify(rows);
 const p=await makeIncarnationPlan448(windowId,rows);
 if(p.id!==suppliedId||JSON.stringify(p.rows)!==suppliedRows)hold('PLAN_DIGEST_HOLD');
 const applied=[],replayed=[];
 for(let i=0;i<p.rows.length;i+=80){
  const chunk=p.rows.slice(i,i+80);
  const out=await port.updateBatch(chunk.map(r=>[r.targetCount,p.id,now,r.trackId,r.incarnation,r.expectedVersion,r.expectedCount,r.expectedPlanId,r.targetCount]));
  if(!Array.isArray(out)||out.length!==chunk.length)hold('RETURNING_SHAPE_HOLD');
  const missing=[];
  for(let j=0;j<chunk.length;j++){if(out[j]===null)missing.push(chunk[j].trackId);else if(!exact(p,chunk[j],out[j]))hold('RETURNING_DRIFT_HOLD');}
  const found=missing.length?await port.readMany(missing):[];
  if(!Array.isArray(found)||found.length>missing.length)hold('RECEIPT_SHAPE_HOLD');
  const requested=new Set(missing),receipts=new Map();
  for(const v of found){if(!requested.has(v?.track_id)||receipts.has(v.track_id))hold('RECEIPT_IDENTITY_HOLD');receipts.set(v.track_id,v);}
  const held=[];
  for(let j=0;j<chunk.length;j++){const r=chunk[j];if(out[j]!==null)applied.push(r.trackId);else if(exact(p,r,receipts.get(r.trackId)))replayed.push(r.trackId);else held.push(r.trackId);}
  if(held.length)return {status:'HOLD',applied,replayed,held};
 }
 return {status:p.rows.length?'EXACT_PLAN_COMPLETE':'NO_CHANGE',applied,replayed,held:[]};
}
