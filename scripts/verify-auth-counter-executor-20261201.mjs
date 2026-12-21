// New execution wiring only. Mock HTTP and temporary local journal; no network.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {executeCounterStep,inspectPendingCounterStep,reconcilePendingCounterStep} from './lib/auth-counter-executor-20261201.mjs';
import {createCounterTable,createCounterIndex} from './lib/auth-counter-layout-migration-20261201.mjs';
const R='rowid',W='without-rowid',P='preview-rate',C='canonical';
const root=mkdtempSync(join(tmpdir(),'rate-executor-'));
let tick=1700000000000,serial=0;
const clock=()=>++tick;
function scenario({preview=R,canonical=R,mode='normal'}={}){
 const path=join(root,'journal-'+(++serial)+'.json'),layouts={[P]:preview,[C]:canonical},rows={[P]:4,[C]:53},calls=[];
 const attemptId='fixture-'+serial;
 const send=async(url,options)=>{
  const role=url.includes('aaaa0fd9-1f34-4c97-9a41-11ef75d31f0f')?P:C;
  assert.equal(url,'https://pr1508.invalid/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/d1/database/'+(role===P?'aaaa0fd9-1f34-4c97-9a41-11ef75d31f0f':'217ef5b1-5d80-4f7c-afc7-9e07eb05c06b')+(options.body?'/query':''));
  assert.equal(options.redirect,'error');
  const body=options.body?JSON.parse(options.body):null;
  const writes=body?.batch?.some(q=>q.sql.startsWith('CREATE TABLE'));
  calls.push({role,write:!!writes});
  const ok=result=>({ok:true,json:async()=>({success:true,result})});
  const row=x=>({success:true,meta:{rows_written:0,rows_read:1},results:[x]});
  if(!body)return ok({file_size:1000000});
  if(!writes)return ok([row({n:rows[role],keyBytes:41,expired:0,tableSql:createCounterTable('api_rate_limits',layouts[role]===W)}),row({sql:createCounterIndex}),row({n:0})]);
  assert.ok(JSON.parse(readFileSync(path,'utf8')).pending,'WRITE_AHEAD_JOURNAL_MISSING');
  assert.equal(body.batch.length,11);
  if(mode==='timeout-before'&&calls.filter(x=>x.write).length===1)throw Error('simulated transport lost');
  layouts[role]=layouts[role]===R?W:R;
  if(mode==='timeout-after'&&calls.filter(x=>x.write).length===1)throw Error('simulated acknowledgement lost');
  if(mode==='post-drift')rows[role]++;
  return ok(body.batch.map(()=>({success:true,meta:{rows_read:2,rows_written:2}})));
 };
 const auth=async()=>true;
 const proof=async()=>({asOf:clock(),inventoryComplete:true,compatibleVersionsConfirmed:true,exclusiveMigrationWindowConfirmed:true,temporarySpaceAndQuotaConfirmed:true,cleanupOwnerRuntimeConfirmed:true,growthBoundConfirmed:true,accountUsageFreshAndComplete:true,accountBytes:5000000,remainingReadRows:1000000,remainingWriteRows:100000,growth:{[P]:{rollbackGrowthBound:100,hourlyArrivalBound:100},[C]:{rollbackGrowthBound:100,hourlyArrivalBound:100}}});
 const args={attemptId,simulation:true,journalPath:path,token:'mock-token-not-a-real-credential',authorize:auth,operationalEvidence:proof,clock,send};
 return {args,layouts,calls,path,run:(role,direction,extra={})=>executeCounterStep({...args,role,direction,...extra}),writes:()=>calls.filter(x=>x.write).length};
}
try{
 const s=scenario();
 await assert.rejects(s.run(P,'forward',{authorize:async()=>false}),/STEP_NOT_AUTHORIZED/);assert.equal(s.calls.length,0);
 await assert.rejects(s.run(C,'forward'),/INITIAL_LAYOUT/);assert.equal(s.writes(),0);
 await assert.rejects(s.run(P,'forward',{operationalEvidence:async()=>({asOf:clock()})}),/UNCONFIRMED|NOT_ACTIVE/);assert.equal(s.writes(),0);
 await s.run(P,'forward');const first=JSON.parse(readFileSync(s.path,'utf8')).firstStartedAt;
 await s.run(C,'forward');assert.equal(JSON.parse(readFileSync(s.path,'utf8')).firstStartedAt,first);
 await s.run(C,'rollback');await s.run(P,'rollback');assert.deepEqual(s.layouts,{[P]:R,[C]:R});assert.equal(s.writes(),4);
 await assert.rejects(s.run(P,'forward'),/RECOVERY_ONLY/);
 const inv=scenario({canonical:W});await assert.rejects(inv.run(P,'forward'),/INITIAL_LAYOUT/);await inv.run(C,'rollback');assert.equal(inv.writes(),1);
 for(const [mode,status] of [['timeout-before','POSSIBLE_NO_CHANGE'],['timeout-after','POSSIBLE_COMMIT'],['post-drift','UNKNOWN']]){
  const z=scenario({mode});await assert.rejects(z.run(P,'forward'));
  assert.equal(z.writes(),1);
  await assert.rejects(z.run(P,'forward'),/PENDING_OUTCOME/);
  await assert.rejects(z.run(C,'rollback'),/PENDING_OUTCOME/);
  assert.equal((await inspectPendingCounterStep(z.args)).status,status);
  assert.equal(z.writes(),1);assert.ok(JSON.parse(readFileSync(z.path,'utf8')).pending);
  const reconcile=(proof)=>reconcilePendingCounterStep({...z.args,verifyReconciliation:proof});
  const verified=async({proposedStatus})=>({status:proposedStatus,requestDrained:true,exclusiveMigrationWindowConfirmed:true,atomicIntegrityConfirmed:true,asOf:clock()});
  if(mode==='post-drift'){
   await assert.rejects(reconcile(verified),/UNRESOLVED_ACTUAL_STATE/);
   assert.ok(JSON.parse(readFileSync(z.path,'utf8')).pending);
  }else{
   await assert.rejects(reconcile(async()=>({requestDrained:false})),/RECONCILIATION_EVIDENCE_REQUIRED/);
   const receipt=await reconcile(verified);assert.equal(receipt.status,mode==='timeout-after'?'COMMIT_CONFIRMED':'NO_CHANGE_CONFIRMED');
   await assert.rejects(z.run(P,'forward'),/RECOVERY_ONLY/);
   if(mode==='timeout-after'){await z.run(P,'rollback');assert.equal(z.layouts[P],R);assert.equal(z.writes(),2);}
   else assert.equal(z.writes(),1);
  }
 }
 console.log('EXECUTOR_HTTP_JOURNAL_SEQUENCE_RECONCILIATION=PASS; MOCK_HTTP_ONLY=1; LIVE_WRITES=0; DEPLOY=0');
}finally{rmSync(root,{recursive:true,force:true});}
