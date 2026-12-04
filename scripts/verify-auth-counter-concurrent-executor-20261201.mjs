// Only new concurrent executor wiring; no real network/Git/DB credentials.
import assert from 'node:assert/strict';
import {executeConcurrentCounterStep,settlePendingConcurrentCounterStep,executeCounterStep} from './lib/auth-counter-executor-20261201.mjs';
import {createCounterSimulationStore} from './lib/auth-counter-git-journal-20261201.mjs';
import {createCounterIndex,createCounterTable} from './lib/auth-counter-layout-migration-20261201.mjs';
const P='preview-rate',C='canonical',R='rowid',W='without-rowid';
const variant='CREATE INDEX idx_api_rate_limits_updated_at\n ON api_rate_limits ( updated_at )';
let now=1700000000000,serial=0;
const clock=()=>++now;
function fixture(mode='normal'){
 const store=createCounterSimulationStore(),attemptId='concurrent-fixture-'+(++serial),layouts={[P]:R,[C]:R},indices={[P]:variant,[C]:createCounterIndex},rows={[P]:4,[C]:53},receipts=new Map(),calls=[];
 let n=0,auth=0;
 const id=()=>('00000000-0000-4000-8000-'+String(++n).padStart(12,'0'));
 const table=r=>createCounterTable('api_rate_limits',layouts[r]===W);
 const row=(x,w=0)=>({success:true,meta:{rows_written:w,rows_read:1},results:x?[x]:[]});
 const send=async(url,opt)=>{
  const role=url.includes('aaaa0fd9-1f34-4c97-9a41-11ef75d31f0f')?P:C;
  assert.ok(url.startsWith('https://pr1508.invalid/'));assert.equal(opt.headers.Authorization,'Bearer simulation-no-live-credential');
  const b=opt.body?JSON.parse(opt.body).batch:null;
  const write=b?.some(q=>q.sql.startsWith('CREATE TABLE'));
  calls.push({role,write:!!write});
  const ok=result=>({ok:true,json:async()=>({success:true,result})});
  if(!b)return ok({file_size:1000000});
  if(!write)return ok([row({n:Math.min(rows[role],1001),keyBytes:41,expired:0,tableSql:table(role)}),row({sql:indices[role]}),row({n:0})]);
  const pending=store.peek().state.journal.pending;
  assert.ok(pending&&pending.role===role,'PENDING_BEFORE_WRITE');
  const q=b.find(q=>q.sql.startsWith('INSERT INTO soridraw_counter_transition_20261201 '));
  assert.ok(q);assert.deepEqual(q.params,[pending.stepId,attemptId,pending.direction]);
  const settling=q.sql.includes("'cancelled'");
  if(settling)assert.ok(pending.settlement&&store.peek().state.journal.mode==='recovery-only');
  if(!settling&&mode==='lost-before')throw Error('MOCK_LOST_BEFORE');
  let status=receipts.get(pending.stepId);
  if(!status){
   status=settling?'cancelled':'committed';receipts.set(pending.stepId,status);
   if(!settling){layouts[role]=layouts[role]===R?W:R;indices[role]=createCounterIndex;}
  }
  rows[role]+=2;rows[role===P?C:P]+=3;
  if(!settling&&mode==='lost-after')throw Error('MOCK_LOST_AFTER');
  const out={step_id:pending.stepId,attempt_id:attemptId,direction:pending.direction,status,tableSql:table(role),indexSql:indices[role]};
  return ok(b.map(x=>x.sql.startsWith('SELECT step_id,')?row(out):row(null,1)));
 };
 const authorize=async()=>{auth++;return true};
 const proof=async({step})=>({...step,asOf:clock(),fenceValidUntil:clock()+120000,evidenceId:'fixture-evidence',fenceId:'fixture-admin-fence',administrativeFenceConfirmed:true,compatibleDmlOnlyConfirmed:true,receiptIntegrityConfirmed:true,inventoryComplete:true,compatibleVersionsConfirmed:true,temporarySpaceAndQuotaConfirmed:true,cleanupOwnerRuntimeConfirmed:true,growthBoundConfirmed:true,accountUsageFreshAndComplete:true,accountBytes:5000000,remainingReadRows:1000000,remainingWriteRows:100000,growth:{[P]:{rollbackGrowthBound:100,hourlyArrivalBound:100},[C]:{rollbackGrowthBound:100,hourlyArrivalBound:100}}});
 const args=()=>({attemptId,simulation:true,journal:store.journal(store.peek().sha,clock),authorize,operationalEvidence:proof,clock,send});
 const run=(role,direction,stepId=id(),extra={})=>executeConcurrentCounterStep({...args(),role,direction,stepId,...extra});
 const settle=(role,direction,stepId,extra={})=>settlePendingConcurrentCounterStep({...args(),role,direction,stepId,...extra});
 const takeover=async()=>{
  const state=store.peek(),pending=state.state.journal.pending;
  await store.journal(state.sha,clock).takeover({attemptId,authorize,verifyTakeover:async s=>({...s,previousExecutorTerminated:true,requestDrained:true,exclusiveMigrationWindowConfirmed:true,asOf:clock(),fenceValidUntil:clock()+120000,evidenceId:'takeover',fenceId:'fixture-fence'})});
  assert.deepEqual(store.peek().state.journal.pending,pending);
 };
 return {store,args,run,settle,takeover,layouts,rows,indices,calls,id,proof,writes:()=>calls.filter(x=>x.write).length};
}
const a=fixture();
await assert.rejects(a.run(P,'forward',a.id(),{authorize:async()=>false}),/STEP_NOT_AUTHORIZED/);assert.equal(a.calls.length,0);
await a.run(P,'forward');await a.run(C,'forward');await a.run(C,'rollback');await a.run(P,'rollback');
assert.deepEqual(a.layouts,{[P]:R,[C]:R});assert.equal(a.writes(),4);
const legacy=fixture();await legacy.run(P,'forward');
await assert.rejects(executeCounterStep({...legacy.args(),role:C,direction:'forward'}),/JOURNAL_PROTOCOL_MISMATCH/);assert.equal(legacy.writes(),1);
for(const [mode,status] of [['lost-before','cancelled'],['lost-after','committed']]){
 const b=fixture(mode),stepId=b.id();
 await assert.rejects(b.run(P,'forward',stepId),/MOCK_LOST_/);
 assert.equal(b.writes(),1);assert.equal(b.store.peek().state.journal.pending.expectedIndexSql,variant);
 await b.takeover();
 // Non-target ordinary growth (including snapshot cap) must not block settlement.
 b.rows[C]=1200;
 const outcome=await b.settle(P,'forward',stepId);
 assert.equal(outcome.status,status);assert.equal(b.store.peek().state.journal.pending,null);
 assert.equal(b.store.peek().state.journal.mode,'recovery-only');assert.equal(b.writes(),2);
 assert.equal(b.indices[P],status==='cancelled'?variant:createCounterIndex);
 await assert.rejects(b.run(P,'forward'),/RECOVERY_ONLY|INITIAL_LAYOUT/);
 assert.equal(b.writes(),2);
}
for(const kind of ['fence','budget','ack']){
 const b=fixture();
 if(kind==='ack')b.store.failAppendAt(2);
 const proof=async x=>({...await b.proof(x),...(kind==='fence'?{administrativeFenceConfirmed:false}:kind==='budget'?{remainingWriteRows:40000}:{})});
 await assert.rejects(b.run(P,'forward',b.id(),{operationalEvidence:proof}),/CONCURRENT_OPERATIONAL_EVIDENCE_REQUIRED|CONCURRENT_SETTLEMENT_BUDGET_REQUIRED|ACK_LOST/);
 assert.equal(b.writes(),0);
}
console.log('CONCURRENT_EXECUTOR_ORDER_AND_DML=PASS; PENDING_ACK_BEFORE_DISPATCH=PASS; RESPONSE_LOSS_CANCEL_AND_COMMIT=PASS; ORIGINAL_INDEX_PIN=PASS; NON_TARGET_GROWTH_RECOVERY=PASS; PROTOCOL_FENCE_BUDGET_GUARDS=PASS; MOCK_ONLY=1; LIVE_WRITES=0; DEPLOY=0');
