// Only the three audit findings. Mock HTTP + real local Linux SIGKILL/flock.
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
if(process.argv[2]==='--kill-child'){
 const x=fixture(process.argv[3],{mode:'kill'});
 await x.run(P,'forward');
 throw Error('SIGKILL_NOT_DELIVERED');
}
const root=mkdtempSync(join(tmpdir(),'rate-executor-audit-'));
const next=opts=>fixture(join(root,'journal-'+(++serial)+'.json'),opts);
try{
 // 1. Delayed commit while drain proof is acquired must NOT clear pending.
 const x=next({mode:'lost-before'});
 await assert.rejects(x.run(P,'forward'),/ack lost/);
 const original=read(x.args.journalPath).pending;
 await assert.rejects(x.reconcile(async q=>{x.layouts[P]=W;return x.proof(q);}),/RECONCILIATION_STATE_CHANGED/);
 assert.deepEqual(read(x.args.journalPath).pending,original);
 assert.equal(x.writes(),1);
 const receipt=await x.reconcile(async q=>x.proof(q));
 assert.equal(receipt.status,'COMMIT_CONFIRMED');assert.equal(receipt.stepId,original.stepId);
 assert.equal(receipt.proof.evidenceId,'fixture-proof');assert.equal(receipt.confirmed[0].layout,W);
 assert.equal(read(x.args.journalPath).pending,null);
 // Wrong proof binding or expired fence after requery must retain pending.
 const y=next({mode:'lost-before'});await assert.rejects(y.run(P,'forward'));
 await assert.rejects(y.reconcile(async q=>({...y.proof(q),stepId:'other-step'})),/EVIDENCE_REQUIRED/);
 await assert.rejects(y.reconcile(async q=>({...y.proof(q),fenceValidUntil:time+2})),/FENCE_EXPIRED/);
 assert.ok(read(y.args.journalPath).pending);
 console.log('DELAYED_COMMIT_RECHECK_AND_BOUND_RECEIPT=PASS');
 // 2. Non-target capped/growing rollback DB cannot block success or reconciliation.
 const a=next({preview:W,otherRows:1500,mode:'grow-other'});
 await a.run(P,'rollback');assert.equal(a.layouts[P],R);assert.equal(a.writes(),1);
 const b=next({preview:W,otherRows:1500,mode:'lost-after-grow'});
 await assert.rejects(b.run(P,'rollback'),/ack lost/);
 assert.equal((await b.inspect()).status,'POSSIBLE_COMMIT');
 b.rows[C]+=800;assert.equal((await b.reconcile(async q=>{b.rows[C]+=100;return b.proof(q);})).status,'COMMIT_CONFIRMED');
 const c=next({preview:W,otherRows:1500,mode:'lost-before'});
 await assert.rejects(c.run(P,'rollback'));
 assert.equal((await c.inspect()).status,'POSSIBLE_NO_CHANGE');
 c.rows[C]+=800;assert.equal((await c.reconcile(async q=>c.proof(q))).status,'NO_CHANGE_CONFIRMED');
 const z=next({preview:W,otherRows:1500,mode:'lost-before'});await assert.rejects(z.run(P,'rollback'));
 z.indexes[C]='CREATE INDEX changed';assert.equal((await z.inspect()).status,'UNKNOWN');
 await assert.rejects(z.reconcile(async q=>z.proof(q)),/UNRESOLVED_ACTUAL_STATE/);
 const target=next({preview:W,otherRows:1500,mode:'lost-before'});await assert.rejects(target.run(P,'rollback'));target.rows[P]=1001;
 assert.equal((await target.inspect()).status,'UNKNOWN');
 console.log('ROLLBACK_NON_TARGET_CAP_AND_STRUCTURE=PASS');
 // 3. Actual SIGKILL during mock dispatch; kernel lock releases but marker
 // and pending survive. Takeover only with matching independent evidence.
 const path=join(root,'killed-journal.json');
 const child=spawnSync(process.execPath,[fileURLToPath(import.meta.url),'--kill-child',path],{stdio:'ignore'});
 assert.equal(child.signal,'SIGKILL');assert.ok(existsSync(path+'.lock'));
 const originalPending=read(path).pending;assert.ok(originalPending);
 const k=fixture(path);
 await assert.rejects(k.inspect(),/CRASH_MARKER_TAKEOVER_REQUIRED/);
 await assert.rejects(k.takeover(async q=>({...k.proof(q),previousExecutorTerminated:false})),/TAKEOVER_EVIDENCE_REQUIRED/);
 await assert.rejects(k.takeover(async q=>({...k.proof(q),requestDrained:false})),/TAKEOVER_EVIDENCE_REQUIRED/);
 assert.deepEqual(read(path).pending,originalPending);
 const takeover=await k.takeover(async q=>k.proof(q));
 assert.equal(takeover.stepId,originalPending.stepId);assert.equal(takeover.evidenceId,'fixture-proof');
 assert.ok(!existsSync(path+'.lock'));assert.deepEqual(read(path).pending,originalPending);
 assert.equal((await k.inspect()).status,'POSSIBLE_NO_CHANGE');
 await assert.rejects(k.run(P,'forward'),/PENDING_OUTCOME/);
 await k.reconcile(async q=>k.proof(q));await assert.rejects(k.run(P,'forward'),/RECOVERY_ONLY/);
 assert.equal(k.writes(),0);
 // Concurrent takeover cannot displace a live kernel lock.
 const live=next({});let release,entered;
 const started=new Promise(r=>{entered=r}),gate=new Promise(r=>{release=r});
 const task=live.run(P,'forward',{operationalEvidence:async q=>{entered();await gate;return live.args.operationalEvidence(q);}});
 await started;
 try{await assert.rejects(live.takeover(async q=>live.proof(q)),/JOURNAL_MUTEX_UNAVAILABLE_OR_BUSY/);}
 finally{release();await task;}
 console.log('SIGKILL_PENDING_TAKEOVER_AND_LIVE_LOCK=PASS');
 console.log('EXECUTOR_THREE_AUDIT_FIXES=PASS; MOCK_HTTP_ONLY=1; LIVE_WRITES=0; DEPLOY=0');
}finally{rmSync(root,{recursive:true,force:true});}
