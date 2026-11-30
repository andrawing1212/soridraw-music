// Inert until a separately approved, trusted launcher supplies authorization,
// verified operational evidence, a durable journal path and credentials.
// No CLI, secret-enabled workflow, deployment or automatic retry.
import assert from 'node:assert/strict';
import {openSync,closeSync,writeFileSync,readFileSync,fsyncSync,renameSync,mkdirSync,rmdirSync,existsSync} from 'node:fs';
import {dirname} from 'node:path';
import {randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {ADMISSION_SNAPSHOT_SQL,actualLayout,boundedMigrationBatch,LIMITS} from './auth-counter-rollout-admission-20261201.mjs';
import {isCounterRemoteJournal,isCounterSimulationJournal} from './auth-counter-git-journal-20261201.mjs';
import {createCounterIndex} from './auth-counter-layout-migration-20261201.mjs';
const ACCOUNT='e1a30fc9ef497fda1d34f4ab3dc1da45';
const IDS=Object.freeze({'preview-rate':'aaaa0fd9-1f34-4c97-9a41-11ef75d31f0f',canonical:'217ef5b1-5d80-4f7c-afc7-9e07eb05c06b'});
const ROLES=Object.keys(IDS);
const indexSql="SELECT sql FROM sqlite_schema WHERE type='index' AND name='idx_api_rate_limits_updated_at' AND tbl_name='api_rate_limits'";
const stageSql="SELECT count(*) AS n FROM sqlite_schema WHERE name IN ('api_rate_limits_w2_stage_20261201','api_rate_limits_w2_guard_20261201')";
const int=n=>Number.isSafeInteger(n)&&n>=0;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const shape=ds=>Object.fromEntries(ds.map(d=>[d.role,d.layout]));
const syncDir=path=>{const fd=openSync(dirname(path),'r');try{fsyncSync(fd);}finally{closeSync(fd);}};
function durableWrite(path,value){
 const tmp=path+'.'+randomUUID()+'.tmp',fd=openSync(tmp,'wx',0o600);
 try{writeFileSync(fd,JSON.stringify(value));fsyncSync(fd);}finally{closeSync(fd);}
 renameSync(tmp,path);syncDir(path);
}
// One fixed persistent path on a trusted Linux single-writer host. The
// kernel flock is on the parent's open file description (inherited as fd 3).
// It is released even on SIGKILL; never unlink or replace the mutex inode.
// A crash-left directory is a durable marker, not a lease or a PID timeout.
async function withMutex(path,fn){
 assert.ok(typeof path==='string'&&path.startsWith('/'),'ABSOLUTE_DURABLE_JOURNAL_REQUIRED');
 const fd=openSync(path+'.mutex','a+',0o600);
 try{
  const lock=spawnSync('flock',['-n','3'],{stdio:['ignore','ignore','ignore',fd]});
  assert.ok(!lock.error&&lock.status===0,'JOURNAL_MUTEX_UNAVAILABLE_OR_BUSY');
  return await fn();
 }finally{closeSync(fd);}
}
const loadJournal=path=>existsSync(path)?JSON.parse(readFileSync(path,'utf8')):null;
async function withJournal(path,fn){
 return withMutex(path,async()=>{
  const lock=path+'.lock';
  assert.ok(!existsSync(lock),'CRASH_MARKER_TAKEOVER_REQUIRED');
  mkdirSync(lock,{mode:0o700});syncDir(path);
  try{return await fn(()=>loadJournal(path),value=>durableWrite(path,value));}
  finally{rmdirSync(lock);syncDir(path);}
 });
}
// Production accepts only an adapter built from the fixed GitHub transport.
// Explicit simulation may use local/mock persistence and injected mock HTTP,
// but never receives a production URL or credential.
function executionMode(journal,simulation,send){
 if(simulation===true){
  // Reject real GitHub journals and unrecognized adapters before authorization
  // or ownership acquisition. Only local or factory-created mock journals.
  assert.ok(journal===undefined||isCounterSimulationJournal(journal),'SIMULATION_JOURNAL_ONLY');
  assert.ok(typeof send==='function'&&send!==globalThis.fetch,'EXPLICIT_MOCK_HTTP_REQUIRED');
  return;
 }
 assert.ok(simulation===undefined||simulation===false,'INVALID_EXECUTION_MODE');
 assert.ok(isCounterRemoteJournal(journal),'REMOTE_GITHUB_JOURNAL_REQUIRED');
 assert.ok(send===undefined,'LIVE_HTTP_OVERRIDE_FORBIDDEN');
}
function withExecutionJournal(journal,path,attemptId,fn){
 if(journal===undefined)return withJournal(path,fn);
 assert.ok(journal&&typeof journal.withJournal==='function','PERSISTENT_JOURNAL_REQUIRED');
 return journal.withJournal({attemptId},fn);
}
const pendingId=p=>p?p.stepId??(p.role+':'+p.direction+':'+p.startedAt):null;
const evidenceRef=v=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,160}$/.test(v);
function currentProof(p,clock){
 const now=clock();
 return int(p?.asOf)&&p.asOf<=now&&now-p.asOf<=LIMITS.snapshotMaxAgeMs&&int(p.fenceValidUntil)&&p.fenceValidUntil>=now&&evidenceRef(p.evidenceId)&&evidenceRef(p.fenceId);
}
// Separately authorized takeover of a stale marker. A live holder of the
// kernel lock cannot be displaced. Do not mix legacy and new executors:
// launcher must also verify that all old executors are stopped and fenced.
// Preserve pending exactly; remote outcome is resolved only by reconcile.
export async function takeoverCounterJournal({attemptId,journalPath,authorize,verifyTakeover,clock=Date.now,simulation}){
 assert.equal(simulation,true,'LOCAL_TAKEOVER_SIMULATION_ONLY');
 assert.ok(typeof authorize==='function'&&typeof verifyTakeover==='function'&&typeof attemptId==='string'&&/^[a-zA-Z0-9_-]{8,100}$/.test(attemptId),'TRUSTED_TAKEOVER_REQUIRED');
 assert.equal(await authorize(Object.freeze({attemptId,action:'takeover-crash-marker',account:ACCOUNT})),true,'TAKEOVER_NOT_AUTHORIZED');
 return withMutex(journalPath,async()=>{
  const marker=journalPath+'.lock';assert.ok(existsSync(marker),'NO_CRASH_MARKER');
  const j=loadJournal(journalPath);if(j)validateJournal(j,attemptId);
  const stepId=pendingId(j?.pending);
  const proof=await verifyTakeover({attemptId,stepId,pending:j?.pending??null});
  assert.ok(proof?.attemptId===attemptId&&proof.stepId===stepId&&proof.previousExecutorTerminated===true&&proof.requestDrained===true&&proof.exclusiveMigrationWindowConfirmed===true&&currentProof(proof,clock),'TAKEOVER_EVIDENCE_REQUIRED');
  const receipt={action:'takeover-crash-marker',attemptId,stepId,previousExecutorTerminated:true,requestDrained:true,exclusiveMigrationWindowConfirmed:true,evidenceId:proof.evidenceId,fenceId:proof.fenceId,asOf:proof.asOf,fenceValidUntil:proof.fenceValidUntil,takenOverAt:clock()};
  // Save evidence before removing marker, without altering pending. When no
  // journal exists (crash before first dispatch), retain a separate receipt.
  if(j)durableWrite(journalPath,{...j,mode:'recovery-only',history:[...j.history,receipt]});
  else durableWrite(journalPath+'.takeover-'+randomUUID()+'.json',receipt);
  assert.ok(currentProof(proof,clock),'TAKEOVER_FENCE_EXPIRED');
  rmdirSync(marker);syncDir(journalPath);
  return receipt;
 });
}
function readResult(result){
 assert.ok(result?.success===true&&result.meta?.rows_written===0&&int(result.meta?.rows_read)&&Array.isArray(result.results)&&result.results.length===1,'READ_RESULT_INVALID');
 return result.results[0];
}
function createApi(token,send,simulation){
 if(simulation===true)token='simulation-no-live-credential';
 else send=globalThis.fetch;
 assert.ok(typeof token==='string'&&token.length>=20&&typeof send==='function','CREDENTIAL_REQUIRED');
 return async(role,body)=>{
  assert.ok(own(IDS,role),'ROLE_SCOPE');
  const url=(simulation===true?'https://pr1508.invalid':'https://api.cloudflare.com')+'/client/v4/accounts/'+ACCOUNT+'/d1/database/'+IDS[role]+(body?'/query':'');
  const res=await send(url,{method:body?'POST':'GET',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','Cache-Control':'no-cache'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000)});
  const j=await res.json();assert.ok(res.ok&&j.success===true&&!j.errors?.length,'D1_RESPONSE_UNKNOWN');
  return j.result;
 };
}
async function snapshot(api,clock){
 const out=[];
 for(const role of ROLES){
  const m=await api(role);
  const asOf=clock();
  // All three SELECTs are sent together; no user rows are returned.
  const q=await api(role,{batch:[{sql:ADMISSION_SNAPSHOT_SQL,params:[asOf-172800000]},{sql:indexSql,params:[]},{sql:stageSql,params:[]}]});
  assert.ok(Array.isArray(q)&&q.length===3,'SNAPSHOT_SHAPE');
  const x=readResult(q[0]),idx=readResult(q[1]),stage=readResult(q[2]);
  assert.ok([x.n,x.keyBytes,x.expired].every(int)&&x.n<=1001&&x.expired<=x.n&&stage.n===0,'SNAPSHOT_INVALID_OR_PARTIAL');
  assert.ok(typeof idx.sql==='string'&&idx.sql.length>0,'INDEX_UNKNOWN');
  out.push({role,layout:actualLayout(x.tableSql),tableSql:x.tableSql,indexSql:idx.sql,rows:x.n,capped:x.n===1001,maxKeyBytes:x.keyBytes,expired:x.expired,fileBytes:Number(m.file_size??m.database_size??NaN),asOf,read:q.reduce((n,x)=>n+x.meta.rows_read,0)});
 }
 return out;
}
const opposite=l=>l==='rowid'?'without-rowid':'rowid';
function validateJournal(j,attemptId){
 assert.ok(j&&j.version===1&&j.attemptId===attemptId&&['active','recovery-only'].includes(j.mode)&&Array.isArray(j.history),'JOURNAL_IDENTITY');
 return j;
}
const sameStructure=(a,b)=>a.layout===b.layout&&a.tableSql===b.tableSql&&a.indexSql===b.indexSql;
const sameRows=(a,b)=>a.rows===b.rows&&a.maxKeyBytes===b.maxKeyBytes&&!a.capped&&!b.capped;
function matches(before,after,role,direction,committed){
 return ROLES.every(r=>{
  const b=before.find(d=>d.role===r),a=after.find(d=>d.role===r);
  if(r!==role)return sameStructure(a,b)&&(direction==='rollback'||sameRows(a,b));
  return sameRows(a,b)&&(committed?a.layout===opposite(b.layout)&&a.indexSql===createCounterIndex:sameStructure(a,b));
 });
}
function outcome(before,after,pending){
 // Pending outcomes always enter recovery-only mode, even after a forward dispatch.
 return matches(before,after,pending.role,'rollback',true)?'COMMIT_CONFIRMED':matches(before,after,pending.role,'rollback',false)?'NO_CHANGE_CONFIRMED':null;
}
// Authorization and evidence are NOT inferred from env vars, local booleans,
// analytics, or this module. The trusted launcher must verify external proofs.
// A separately approved invocation authorizes exactly one step.
export async function executeCounterStep({role,direction,attemptId,journalPath,journal,token,authorize,operationalEvidence,clock=Date.now,send,simulation}){
 executionMode(journal,simulation,send);
 assert.ok(own(IDS,role)&&['forward','rollback'].includes(direction)&&typeof attemptId==='string'&&/^[a-zA-Z0-9_-]{8,100}$/.test(attemptId),'STEP_IDENTITY');
 assert.ok(typeof authorize==='function'&&typeof operationalEvidence==='function','TRUSTED_LAUNCHER_REQUIRED');
 const step=Object.freeze({role,direction,attemptId,account:ACCOUNT,databaseId:IDS[role]});
 assert.equal(await authorize(step),true,'STEP_NOT_AUTHORIZED');
 return withExecutionJournal(journal,journalPath,attemptId,async(load,save)=>{
  let j=await load();
  if(j){validateJournal(j,attemptId);assert.ok(!j.pending,'PENDING_OUTCOME_RECONCILIATION_REQUIRED');}
  const api=createApi(token,send,simulation),before=await snapshot(api,clock);
  const now=clock();
  if(!j){
   const initial=ROLES.every(r=>before.find(d=>d.role===r).layout==='rowid');
   assert.ok(direction==='forward'?initial&&role==='preview-rate':!initial,'INITIAL_LAYOUT');
   j={version:1,attemptId,mode:direction==='rollback'?'recovery-only':'active',firstStartedAt:now,initialRows:Object.fromEntries(before.map(d=>[d.role,d.rows])),expected:shape(before),history:[],pending:null};
  }
  assert.deepEqual(shape(before),j.expected,'JOURNAL_LAYOUT_DRIFT');
  assert.ok(direction==='rollback'||j.mode==='active','RECOVERY_ONLY');
  const proof=await operationalEvidence({step,before,firstStartedAt:j.firstStartedAt,initialRows:j.initialRows});
  assert.ok(proof&&typeof proof==='object'&&int(proof.asOf)&&clock()>=proof.asOf&&clock()-proof.asOf<=LIMITS.snapshotMaxAgeMs,'OPERATIONAL_EVIDENCE_STALE');
  const dbs=before.map(d=>({...d,rollbackGrowthBound:proof.growth?.[d.role]?.rollbackGrowthBound,hourlyArrivalBound:proof.growth?.[d.role]?.hourlyArrivalBound}));
  // Only the trusted launcher can supply these external attestations. The
  // actual DB observations and fixed attempt baseline cannot be overridden.
  const evidence={...proof,dbs,rolloutAttempt:{firstStartedAt:j.firstStartedAt,initialRows:j.initialRows,identityConfirmed:true}};
  const d=before.find(x=>x.role===role);
  const batch=boundedMigrationBatch({role,direction,evidence,now:clock(),expectedTableSql:d.tableSql,expectedIndexSql:d.indexSql});
  // Persist before any write, and make rollback a one-way recovery mode.
  j={...j,mode:direction==='rollback'?'recovery-only':j.mode,pending:{stepId:randomUUID(),role,direction,before,startedAt:clock()}};
  await save(j);
  // Re-read exact acknowledged ownership and pending just before dispatch.
  assert.deepEqual(await load(),j,'PENDING_JOURNAL_ACK_UNVERIFIED');
  // No catch/retry of uncertain mutations. A crash, timeout, malformed
  // response, exceeded bound or postcheck failure retains the pending record.
  const start=clock(),result=await api(role,{batch});
  assert.ok(Array.isArray(result)&&result.length===batch.length&&result.every(x=>x.success===true&&int(x.meta?.rows_read)&&int(x.meta?.rows_written)),'BATCH_OUTCOME_UNKNOWN');
  const read=result.reduce((n,x)=>n+x.meta.rows_read,0),write=result.reduce((n,x)=>n+x.meta.rows_written,0),wall=clock()-start;
  const reverse=direction==='rollback';
  assert.ok(read<=(reverse?LIMITS.reverseRead:LIMITS.forwardRead)&&write<=(reverse?LIMITS.reverseWrite:LIMITS.forwardWrite)&&wall>=0&&wall<=LIMITS.qaMaxWallMs,'BATCH_BUDGET_OR_TIME_EXCEEDED');
  const after=await snapshot(api,clock);
  assert.ok(matches(before,after,role,direction,true),'POSTCHECK_RECONCILIATION_REQUIRED');
  const totalRead=read+[...before,...after].reduce((n,x)=>n+x.read,0);
  assert.ok(totalRead<=(reverse?LIMITS.reverseRead:LIMITS.forwardRead),'STEP_READ_BUDGET_EXCEEDED');
  const receipt={role,direction,read:totalRead,batchRead:read,write,wall,completedAt:clock(),layouts:shape(after)};
  await save({...j,expected:shape(after),pending:null,history:[...j.history,receipt]});
  return receipt;
 });
}
// Read-only observation of uncertain outcome; NEVER clears pending or retries.
// A trusted operator must separately prove no in-flight request remains,
// reconcile actual state and approve any further operation.
export async function inspectPendingCounterStep({attemptId,journalPath,journal,token,authorize,clock=Date.now,send,simulation}){
 executionMode(journal,simulation,send);
 assert.equal(await authorize(Object.freeze({attemptId,action:'inspect-pending',account:ACCOUNT})),true,'INSPECTION_NOT_AUTHORIZED');
 return withExecutionJournal(journal,journalPath,attemptId,async(load)=>{
  const j=validateJournal(await load(),attemptId);assert.ok(j.pending,'NO_PENDING_STEP');
  const after=await snapshot(createApi(token,send,simulation),clock),before=j.pending.before;
  const status=outcome(before,after,j.pending);
  return {status:status==='COMMIT_CONFIRMED'?'POSSIBLE_COMMIT':status==='NO_CHANGE_CONFIRMED'?'POSSIBLE_NO_CHANGE':'UNKNOWN',layouts:shape(after),pendingRetained:true};
 });
}

// Explicit recovery-only reconciliation. Authorization is distinct from step
// execution. The trusted launcher MUST verify request drain and external
// fencing, and independently confirm atomic data integrity before returning
// the attestation. Matching aggregates alone are not proof of data integrity.
export async function reconcilePendingCounterStep({attemptId,journalPath,journal,token,authorize,verifyReconciliation,clock=Date.now,send,simulation}){
 executionMode(journal,simulation,send);
 assert.ok(typeof verifyReconciliation==='function','TRUSTED_RECONCILIATION_REQUIRED');
 assert.equal(await authorize(Object.freeze({attemptId,action:'reconcile-recovery-only',account:ACCOUNT})),true,'RECONCILIATION_NOT_AUTHORIZED');
 return withExecutionJournal(journal,journalPath,attemptId,async(load,save)=>{
  const j=validateJournal(await load(),attemptId);assert.ok(j.pending,'NO_PENDING_STEP');
  const pending=j.pending,before=pending.before,api=createApi(token,send,simulation),{role,direction}=pending,stepId=pendingId(pending);
  const observed=await snapshot(api,clock),status=outcome(before,observed,pending);
  assert.ok(status,'UNRESOLVED_ACTUAL_STATE');
  const proof=await verifyReconciliation({attemptId,stepId,pending,observed,proposedStatus:status});
  const valid=()=>proof?.attemptId===attemptId&&proof.stepId===stepId&&proof.requestDrained===true&&proof.exclusiveMigrationWindowConfirmed===true&&proof.atomicIntegrityConfirmed===true&&proof.status===status&&currentProof(proof,clock);
  assert.ok(valid(),'RECONCILIATION_EVIDENCE_REQUIRED');
  // Only AFTER confirmed request drain and an ongoing external fence, reread.
  // A delayed commit or relevant drift retains pending; no automatic retry.
  const after=await snapshot(api,clock);
  assert.ok(valid(),'RECONCILIATION_FENCE_EXPIRED');
  assert.equal(outcome(before,after,pending),status,'RECONCILIATION_STATE_CHANGED');
  assert.ok(ROLES.every(r=>{
   const b=observed.find(d=>d.role===r),a=after.find(d=>d.role===r);
   return sameStructure(a,b)&&(r!==role||sameRows(a,b));
  }),'RECONCILIATION_STATE_CHANGED');
  const receipt={attemptId,stepId,role,direction,startedAt:pending.startedAt,status,reconciledAt:clock(),layouts:shape(after),before:pending.before,observed,confirmed:after,proof:{evidenceId:proof.evidenceId,fenceId:proof.fenceId,asOf:proof.asOf,fenceValidUntil:proof.fenceValidUntil,requestDrained:true,exclusiveMigrationWindowConfirmed:true,atomicIntegrityConfirmed:true}};
  await save({...j,mode:'recovery-only',expected:shape(after),pending:null,history:[...j.history,receipt]});
  return receipt;
 });
}
