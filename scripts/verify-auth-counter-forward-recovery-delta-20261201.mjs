// Only forward-response loss and recovery after non-target row growth. Mock HTTP, no network.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {executeCounterStep,inspectPendingCounterStep,reconcilePendingCounterStep,takeoverCounterJournal} from './lib/auth-counter-executor-20261201.mjs';
import {createCounterTable,createCounterIndex} from './lib/auth-counter-layout-migration-20261201.mjs';
const P='preview-rate',C='canonical',R='rowid',W='without-rowid';
let time=1700000000000,serial=0;
const clock=()=>++time;
const read=path=>JSON.parse(readFileSync(path,'utf8'));
function fixture(path,{preview=R,canonical=R,otherRows=53,mode='normal'}={}){
 const attemptId='fixture-audit',layouts={[P]:preview,[C]:canonical},rows={[P]:4,[C]:otherRows},indexes={[P]:createCounterIndex,[C]:createCounterIndex};
 let writes=0,reads=0;
 const send=async(url,opt)=>{
  const role=url.includes('aaaa0fd9-1f34-4c97-9a41-11ef75d31f0f')?P:C;
  assert.equal(url,'https://pr1508.invalid/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/d1/database/'+(role===P?'aaaa0fd9-1f34-4c97-9a41-11ef75d31f0f':'217ef5b1-5d80-4f7c-afc7-9e07eb05c06b')+(opt.body?'/query':''));
  const body=opt.body?JSON.parse(opt.body):null;
  const ok=result=>({ok:true,json:async()=>({success:true,result})});
  const row=x=>({success:true,meta:{rows_written:0,rows_read:1},results:[x]});
  if(!body)return ok({file_size:1000000});
  if(!body.batch.some(q=>q.sql.startsWith('CREATE TABLE'))){
   reads++;
   return ok([row({n:Math.min(1001,rows[role]),keyBytes:41,expired:0,tableSql:createCounterTable('api_rate_limits',layouts[role]===W)}),row({sql:indexes[role]}),row({n:0})]);
  }
  writes++;assert.ok(read(path).pending);
  if(mode==='kill')process.kill(process.pid,'SIGKILL');
  if(mode==='lost-before'&&writes===1)throw Error('ack lost before commit');
  layouts[role]=layouts[role]===R?W:R;
  if(mode==='grow-other'||mode==='lost-after-grow')rows[C]+=700;
  if(mode==='lost-after-grow'&&writes===1)throw Error('ack lost after commit');
  return ok(body.batch.map(()=>({success:true,meta:{rows_read:2,rows_written:2}})));
 };
 const auth=async()=>true;
 const operationalEvidence=async()=>({asOf:clock(),inventoryComplete:true,compatibleVersionsConfirmed:true,exclusiveMigrationWindowConfirmed:true,temporarySpaceAndQuotaConfirmed:true,cleanupOwnerRuntimeConfirmed:true,growthBoundConfirmed:true,accountUsageFreshAndComplete:true,accountBytes:5000000,remainingReadRows:1000000,remainingWriteRows:100000,growth:{[P]:{rollbackGrowthBound:100,hourlyArrivalBound:100},[C]:{rollbackGrowthBound:100,hourlyArrivalBound:100}}});
 const args={attemptId,simulation:true,journalPath:path,token:'mock-token-not-real-credential',authorize:auth,operationalEvidence,clock,send};
 const proof=({attemptId,stepId,proposedStatus})=>({attemptId,stepId,status:proposedStatus,requestDrained:true,exclusiveMigrationWindowConfirmed:true,atomicIntegrityConfirmed:true,previousExecutorTerminated:true,evidenceId:'fixture-proof',fenceId:'fixture-fence',asOf:clock(),fenceValidUntil:time+60000});
 return {args,layouts,rows,indexes,proof,writes:()=>writes,reads:()=>reads,run:(role,direction,extra={})=>executeCounterStep({...args,role,direction,...extra}),inspect:()=>inspectPendingCounterStep(args),reconcile:fn=>reconcilePendingCounterStep({...args,verifyReconciliation:fn}),takeover:fn=>takeoverCounterJournal({...args,verifyTakeover:fn})};
}
const root=mkdtempSync(join(tmpdir(),'rate-forward-recovery-'));
const next=opts=>fixture(join(root,'journal-'+(++serial)+'.json'),opts);
try{
 // Forward committed, response lost. Non-target grows before the first read
 // and again during evidence acquisition, crossing the bounded aggregate cap.
 const a=next({mode:'lost-after-grow'});
 await assert.rejects(a.run(P,'forward'),/ack lost/);
 assert.equal(a.layouts[P],W);assert.equal(a.writes(),1);
 assert.equal((await a.inspect()).status,'POSSIBLE_COMMIT');
 const receipt=await a.reconcile(async q=>{a.rows[C]+=500;return a.proof(q);});
 assert.equal(receipt.status,'COMMIT_CONFIRMED');
 assert.equal(receipt.observed.find(d=>d.role===C).rows,753);
 assert.equal(receipt.confirmed.find(d=>d.role===C).capped,true);
 assert.equal(read(a.args.journalPath).pending,null);
 await assert.rejects(a.run(C,'forward'),/RECOVERY_ONLY/);
 await a.run(P,'rollback');
 assert.equal(a.writes(),2);assert.deepEqual(a.layouts,{[P]:R,[C]:R});
 // Uncommitted forward; non-target grows before and between observations.
 const b=next({mode:'lost-before'});
 await assert.rejects(b.run(P,'forward'),/ack lost/);
 b.rows[C]+=1000;
 assert.equal((await b.inspect()).status,'POSSIBLE_NO_CHANGE');
 assert.equal((await b.reconcile(async q=>{b.rows[C]+=100;return b.proof(q);})).status,'NO_CHANGE_CONFIRMED');
 assert.equal(b.writes(),1);assert.equal(read(b.args.journalPath).mode,'recovery-only');
 // Normal acknowledged forward must still reject non-target row drift.
 const c=next({mode:'grow-other'});
 await assert.rejects(c.run(P,'forward'),/POSTCHECK_RECONCILIATION_REQUIRED/);
 assert.ok(read(c.args.journalPath).pending);
 assert.equal((await c.reconcile(async q=>c.proof(q))).status,'COMMIT_CONFIRMED');
 await c.run(P,'rollback');assert.equal(c.layouts[P],R);
 // Negative controls: target drift, non-target index drift before/after proof,
 // and missing request-drain evidence must not clear pending.
 for(const kind of ['target-before','target-after','index-before','index-after','missing-drain']){
  const z=next({mode:'lost-after-grow'});
  await assert.rejects(z.run(P,'forward'),/ack lost/);
  const pending=read(z.args.journalPath).pending;
  if(kind==='target-before')z.rows[P]++;
  if(kind==='index-before')z.indexes[C]='CREATE INDEX changed';
  await assert.rejects(z.reconcile(async q=>{
   if(kind==='target-after')z.rows[P]++;
   if(kind==='index-after')z.indexes[C]='CREATE INDEX changed';
   return {...z.proof(q),requestDrained:kind!=='missing-drain'};
  }),/UNRESOLVED_ACTUAL_STATE|RECONCILIATION_STATE_CHANGED|RECONCILIATION_EVIDENCE_REQUIRED/);
  assert.deepEqual(read(z.args.journalPath).pending,pending);
  assert.equal(z.writes(),1);
 }
 console.log('FORWARD_RESPONSE_LOSS_NON_TARGET_GROWTH_RECOVERY=PASS; NORMAL_FORWARD_GUARD=PASS; TARGET_STRUCTURE_DRAIN_GUARDS=PASS; MOCK_HTTP_ONLY=1; LIVE_WRITES=0; DEPLOY=0');
}finally{rmSync(root,{recursive:true,force:true});}
