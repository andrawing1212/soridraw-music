// Isolated feasibility only. Hypothetical columns; NEVER a migration or live adapter.
// Preserve one logical row update per real settlement, no receipt table.
import {createHash} from 'node:crypto';
const hex=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const safe=x=>Number.isSafeInteger(x)&&x>=0;
const fail=code=>{throw Error(code)};
export function makePlan448(windowId,rows){
 if(typeof windowId!=='string'||!windowId||!Array.isArray(rows))fail('PLAN_INPUT_HOLD');
 const seen=new Set();
 const normalized=rows.map(r=>{
  const {trackId,expectedVersion,expectedCount,expectedPlanId,targetCount}=r;
  if(typeof trackId!=='string'||!trackId||trackId.length>512||seen.has(trackId)||!safe(expectedVersion)||expectedVersion<1||expectedVersion===Number.MAX_SAFE_INTEGER||!safe(expectedCount)||!safe(targetCount)||!hex(expectedPlanId))fail('PLAN_ROW_HOLD');
  seen.add(trackId);
  return {trackId,expectedVersion,expectedCount,expectedPlanId,targetCount};
 }).filter(r=>r.expectedCount!==r.targetCount).sort((a,b)=>a.trackId<b.trackId?-1:a.trackId>b.trackId?1:0);
 const id=createHash('sha256').update(JSON.stringify({schema:1,windowId,rows:normalized})).digest('hex');
 return {windowId,id,rows:normalized};
}
export const UPDATE448=`UPDATE track_stats SET like_count=?, like_version=like_version+1, like_plan_id=?, updated_at=MAX(COALESCE(updated_at,0)+1,?) WHERE track_id=? AND like_version=? AND like_count=? AND like_plan_id=? AND like_count<>? RETURNING track_id,like_count,like_version,like_plan_id`;
export const READ448=`SELECT track_id,like_count,like_version,like_plan_id FROM track_stats WHERE track_id=?`;
export function binds448(plan,row,now){
 if(!safe(now)||now===0||!hex(plan.id)||row.expectedCount===row.targetCount)fail('APPLY_INPUT_HOLD');
 return [row.targetCount,plan.id,now,row.trackId,row.expectedVersion,row.expectedCount,row.expectedPlanId,row.targetCount];
}
export function exactReceipt448(plan,row,actual){
 return actual?.track_id===row.trackId&&actual.like_count===row.targetCount&&actual.like_version===row.expectedVersion+1&&actual.like_plan_id===plan.id;
}
// The port must perform a guarded SQL update and report its actual RETURNING row.
// Missing return is not success; read exact row to disambiguate, otherwise HOLD.
// No projection/callback on a partial or uncertain plan. Never auto-rebase.
async function applyChunk448(plan,rows,now,port){
 const outcome=await port.updateBatch(rows.map(row=>binds448(plan,row,now)));
 if(!Array.isArray(outcome)||outcome.length!==rows.length)fail('BATCH_RESULT_UNKNOWN_HOLD');
 const applied=[],replayed=[],held=[];
 const missing=[];
 for(let i=0;i<rows.length;i++){
  if(outcome[i]===null||outcome[i]===undefined)missing.push(rows[i].trackId);
  else if(!exactReceipt448(plan,rows[i],outcome[i]))fail('RETURNING_DRIFT_HOLD');
 }
 let receipts=null;
 if(missing.length&&typeof port.readMany==='function'){
  const requested=new Set(missing);
  const found=await port.readMany(Object.freeze([...missing]));
  if(!Array.isArray(found)||found.length>missing.length)fail('RECEIPT_BATCH_SHAPE_HOLD');
  receipts=new Map();
  for(const value of found){
   if(!requested.has(value?.track_id)||receipts.has(value.track_id))fail('RECEIPT_BATCH_IDENTITY_HOLD');
   receipts.set(value.track_id,value);
  }
 }
 for(let i=0;i<rows.length;i++){
  const row=rows[i],result=outcome[i];
  if(result!==null&&result!==undefined){applied.push(row.trackId);continue;}
  const current=receipts?receipts.get(row.trackId):await port.read(row.trackId);
  if(exactReceipt448(plan,row,current))replayed.push(row.trackId);else held.push(row.trackId);
 }
 return {applied,replayed,held};
}
export async function applyPlan448(plan,now,port,chunkSize=80){
 const rebuilt=makePlan448(plan.windowId,plan.rows);
 if(rebuilt.id!==plan.id||JSON.stringify(rebuilt.rows)!==JSON.stringify(plan.rows)||!Number.isSafeInteger(chunkSize)||chunkSize<1||chunkSize>80)fail('PLAN_DIGEST_HOLD');
 // The validated canonical snapshot is private across all async port calls.
 const snapshot=Object.freeze({...rebuilt,rows:Object.freeze(rebuilt.rows.map(row=>Object.freeze(row)))});
 const applied=[],replayed=[];
 for(let i=0;i<snapshot.rows.length;i+=chunkSize){
  const result=await applyChunk448(snapshot,snapshot.rows.slice(i,i+chunkSize),now,port);
  applied.push(...result.applied);replayed.push(...result.replayed);
  if(result.held.length)return {status:'HOLD',applied,replayed,held:result.held};
 }
 return {status:snapshot.rows.length?'EXACT_PLAN_COMPLETE':'NO_CHANGE',applied,replayed,held:[]};
}
