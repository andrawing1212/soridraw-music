// Only persistent journal integration delta, no GitHub/Cloudflare network.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createCounterPersistentJournal,initialCounterJournalState} from './lib/auth-counter-git-journal-20261201.mjs';
import {executeCounterStep,reconcilePendingCounterStep} from './lib/auth-counter-executor-20261201.mjs';
import {createCounterTable,createCounterIndex} from './lib/auth-counter-layout-migration-20261201.mjs';
const P='preview-rate',C='canonical',R='rowid',W='without-rowid',attemptId='fixture-remote';
const clone=v=>JSON.parse(JSON.stringify(v));
const hash=v=>createHash('sha1').update(JSON.stringify(v)).digest('hex');
let tick=1700000000000;const clock=()=>++tick;
function fixture(mode='normal'){
 let remote={sha:'a'.repeat(40),state:initialCounterJournalState()},writes=0,appends=0,failAppendAt=0;
 const layouts={[P]:R,[C]:R};
 const transport={read:async()=>clone(remote),compareAppend:async(parent,state)=>{
  assert.equal(parent,remote.sha,'CAS_CONFLICT');
  appends++;remote={sha:hash([parent,state]),state:clone(state)};
  if(appends===failAppendAt)throw Error('ACK_LOST');
  return remote.sha;
 }};
 const adapter=(pin=remote.sha)=>createCounterPersistentJournal({transport,expectedJournalSha:pin,clock});
 const send=async(url,opt)=>{
  const role=url.includes('aaaa0fd9-1f34-4c97-9a41-11ef75d31f0f')?P:C;
  const body=opt.body?JSON.parse(opt.body):null;
  const ok=result=>({ok:true,json:async()=>({success:true,result})});
  const row=x=>({success:true,meta:{rows_written:0,rows_read:1},results:[x]});
  if(!body)return ok({file_size:1000000});
  if(!body.batch.some(q=>q.sql.startsWith('CREATE TABLE')))return ok([row({n:4,keyBytes:41,expired:0,tableSql:createCounterTable('api_rate_limits',layouts[role]===W)}),row({sql:createCounterIndex}),row({n:0})]);
  assert.equal(remote.state.phase,'owned');assert.ok(remote.state.journal.pending);
  writes++;layouts[role]=layouts[role]===R?W:R;
  if(mode==='lost'&&writes===1)throw Error('REMOTE_ACK_LOST');
  return ok(body.batch.map(()=>({success:true,meta:{rows_read:2,rows_written:2}})));
 };
 const auth=async()=>true;
 const operationalEvidence=async()=>({asOf:clock(),inventoryComplete:true,compatibleVersionsConfirmed:true,exclusiveMigrationWindowConfirmed:true,temporarySpaceAndQuotaConfirmed:true,cleanupOwnerRuntimeConfirmed:true,growthBoundConfirmed:true,accountUsageFreshAndComplete:true,accountBytes:5000000,remainingReadRows:1000000,remainingWriteRows:100000,growth:{[P]:{rollbackGrowthBound:100,hourlyArrivalBound:100},[C]:{rollbackGrowthBound:100,hourlyArrivalBound:100}}});
 const args={attemptId,simulation:true,token:'mock-token-not-real-credential',authorize:auth,operationalEvidence,clock,send};
 const proof=q=>({...q,requestDrained:true,previousExecutorTerminated:true,exclusiveMigrationWindowConfirmed:true,atomicIntegrityConfirmed:true,status:q.proposedStatus,evidenceId:'fixture-proof',fenceId:'fixture-fence',asOf:clock(),fenceValidUntil:tick+60000});
 return {adapter,args,proof,remote:()=>clone(remote),writes:()=>writes,fail:n=>{failAppendAt=n;},run:(role,direction,journal=adapter())=>executeCounterStep({...args,journal,role,direction})};
}
const a=fixture();
const stale=a.adapter();
await a.run(P,'forward');assert.equal(a.writes(),1);assert.equal(a.remote().state.phase,'idle');
await assert.rejects(a.run(C,'forward',stale),/APPROVED_JOURNAL_DRIFT/);
await a.run(C,'forward');await a.run(C,'rollback');await a.run(P,'rollback');
assert.equal(a.writes(),4);
const b=fixture('lost');
await assert.rejects(b.run(P,'forward'),/REMOTE_ACK_LOST/);
const pending=b.remote().state.journal.pending;assert.ok(pending);
await assert.rejects(b.run(P,'forward'),/PERSISTENT_OWNER_TAKEOVER_REQUIRED/);
await assert.rejects(b.adapter().takeover({attemptId,authorize:async()=>true,verifyTakeover:async q=>({...b.proof(q),requestDrained:false})}),/TAKEOVER_EVIDENCE_REQUIRED/);
await b.adapter().takeover({attemptId,authorize:async()=>true,verifyTakeover:async q=>b.proof(q)});
assert.deepEqual(b.remote().state.journal.pending,pending);
const receipt=await reconcilePendingCounterStep({...b.args,journal:b.adapter(),verifyReconciliation:async q=>b.proof(q)});
assert.equal(receipt.status,'COMMIT_CONFIRMED');await b.run(P,'rollback');assert.equal(b.writes(),2);
// Unknown append after recording pending must never dispatch a D1 write.
const c=fixture();c.fail(2);await assert.rejects(c.run(P,'forward'),/ACK_LOST/);
assert.equal(c.writes(),0);assert.ok(c.remote().state.journal.pending);
await assert.rejects(c.run(P,'forward'),/PERSISTENT_OWNER_TAKEOVER_REQUIRED/);
// Competing children of the same idle journal: only one can execute.
const d=fixture(),x=d.adapter(),y=d.adapter();
const r=await Promise.allSettled([d.run(P,'forward',x),d.run(P,'forward',y)]);
assert.equal(r.filter(x=>x.status==='fulfilled').length,1);assert.equal(d.writes(),1);
// Crash before pending: tombstone blocks a new forward from resetting baseline.
const e=fixture();e.fail(1);await assert.rejects(e.run(P,'forward'),/ACK_LOST/);assert.equal(e.writes(),0);
await e.adapter().takeover({attemptId,authorize:async()=>true,verifyTakeover:async q=>e.proof(q)});
assert.equal(e.remote().state.journal.mode,'recovery-only');
await assert.rejects(e.run(P,'forward'),/JOURNAL_LAYOUT_DRIFT|RECOVERY_ONLY/);assert.equal(e.writes(),0);
console.log('PR1508_PERSISTENT_JOURNAL_DELTA=PASS; MOCK_CAS_HTTP=1; LIVE_WRITES=0; DEPLOY=0');
