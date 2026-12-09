// Controller-only tests. No network, no real credentials, no product QA rerun.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createController511,makeVersionPayload511,verifyVersion511} from './app511-worker-release-controller.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const N=['soridraw-explore-preview','soridraw-explore-api'],F='SORIDRAW_CATALOG_ALL_WRITERS_READY_103',A='EXPLORE_CATALOG_WRITER_103';
const copy=structuredClone;
function fixture(){
 let serial=100,failSmoke=false,loseAck=false,concurrent=false,mutateReadback=false,allow=true,preconditions=true,authority=true,proof=null,ack=null,source='a'.repeat(40);
 let lock=false,writes=[],journals=new Map(),versions=new Map(),live=new Map(),fenceHeld=true,fenceId=sha('durable fence'),crashSmoke=false,smokeCalls=0;
 const mods={},runtime={compatibility_date:'2026-08-28',compatibility_flags:['nodejs_compat'],usage_model:'standard'};
 const target=i=>{
  const name=N[i],id=uid(i+1),entry=i?'entry.mjs':'owner-follow-entry-607.mjs';
  const original=[{name:entry,source:'export default {}'},{name:'core.mjs',source:'old'}];
  const next=original.map(x=>x.name==='core.mjs'?{...x,source:'new'}:x).concat([{name:'app511/recovery.mjs',source:'new recovery'}]);
  const hashes=arr=>arr.map(x=>({name:x.name,sha256:sha(x.source)})).sort((a,b)=>a.name.localeCompare(b.name));
  const b=[{name:'DB',type:'d1',id:'shared'},{name:'PROFILE_MEDIA',type:'r2_bucket',bucket_name:'shared'},{name:'SECRET',type:'secret_text'}];
  const schedules=i?[]:['37 * * * *'];
  const snap={version:id,deployment:uid(10+i),bindings:b,runtime,modules:hashes(original),schedules};
  versions.set(name+id,copy(snap));live.set(name,copy(snap));mods[name]=next;
  return {worker:name,entry,core:'core.mjs',activeVersion:id,compatibilityDate:runtime.compatibility_date,compatibilityFlags:runtime.compatibility_flags,
   proposedBindings:[...b.map(x=>({name:x.name,type:'inherit',version_id:id})),{name:A,type:'durable_object_namespace',namespace_id:'same'}],originalModules:hashes(original),candidateModules:hashes(next),schedules,admission:'OFF',rollback:{previousVersion:id,oldVersionAllowedOnlyBeforeAdmissionEverOpened:true,requiresOwnedActiveVersion:true}};
 };
 const plan={schema:511,sourceSha:source,preview:target(0),production:target(1),mode:'PREPARATION_ONLY',releaseAllowed:false,approval:null};
 const digest=sha(JSON.stringify(plan)),attempt=uid(50);
 const ports={
  readJournal:async id=>copy(journals.get(id)??null),
  compareAndSwapJournal:async(id,rev,next)=>{if((journals.get(id)?.revision??null)!==rev)return false;journals.set(id,copy(next));return true;},
  observeLive:async n=>copy(live.get(n)),observeVersion:async(n,id)=>copy(versions.get(n+id)),
  readSourceHead:async()=>source,
  verifyApproval:async x=>allow?{...x,verified:true,evidenceDigest:sha('review '+x.phase),approvalId:sha('approval '+x.phase)}:null,
  verifyPreconditions:async()=>preconditions,
  readAdmissionFence:async x=>({...x,verified:true,held:fenceHeld,id:fenceId}),
  acquireAuthority:async()=>{if(lock||!authority)return null;lock=true;return 'lease';},
  assertAuthority:async()=>lock&&authority,
  releaseAuthority:async()=>{lock=false;},
  stage:async({command:c,payload})=>{
   assert(lock);assert.equal(journals.get(attempt).pending.operationId,c.operationId);
   const base=live.get(c.worker),id=uid(serial++);
   const bindings=payload.bindings.map(x=>x.type==='inherit'?versions.get(c.worker+x.version_id).bindings.find(b=>b.name===x.name):x);
   const snap={version:id,bindings,runtime:copy(base.runtime),schedules:base.schedules,modules:payload.modules.map(x=>({name:x.name,sha256:sha(Buffer.from(x.content_base64,'base64'))}))};
   if(mutateReadback)snap.bindings.push({name:'UNEXPECTED',type:'plain_text',text:'x'});
   versions.set(c.worker+id,copy(snap));writes.push(c);
   ack={kind:c.kind,operationId:c.operationId,worker:c.worker,version:id};
   if(loseAck)throw Error('lost stage response');return copy(ack);
  },
  activate:async({command:c,expectedLive})=>{
   assert(lock);assert.equal(journals.get(attempt).pending.operationId,c.operationId);
   assert.equal(live.get(c.worker).deployment,expectedLive.deployment);
   const snap=copy(versions.get(c.worker+c.version));snap.deployment=uid(serial++);
   live.set(c.worker,snap);writes.push(c);
   ack={kind:c.kind,operationId:c.operationId,worker:c.worker,version:c.version,deployment:snap.deployment};
   if(concurrent)live.get(c.worker).deployment=uid(serial++);
   if(loseAck)throw Error('lost activation response');return copy(ack);
  },
  smoke:async()=>{smokeCalls++;if(crashSmoke)throw Error('smoke interrupted');return !failSmoke;},
  proveOperationAck:async()=>proof?{verified:true,operationId:ack.operationId,ack:copy(ack)}:null,
 };
 const c=createController511({plan,digest,ports,fixture:true});
 const step=()=>c.advance(attempt,mods),start=()=>c.start(attempt),state=()=>ports.readJournal(attempt);
 const until=async status=>{for(let i=0;i<12;i++){if((await state()).status===status)return;await step();}assert.fail('state not reached '+status);};
 return {c,ports,plan,digest,attempt,step,start,state,until,writes,live,versions,smokeCalls:()=>smokeCalls,set:o=>{if('fenceHeld'in o)fenceHeld=o.fenceHeld;if('fenceId'in o)fenceId=o.fenceId;if('crashSmoke'in o)crashSmoke=o.crashSmoke;if('allow'in o)allow=o.allow;if('authority'in o)authority=o.authority;if('preconditions'in o)preconditions=o.preconditions;if('failSmoke'in o)failSmoke=o.failSmoke;if('loseAck'in o)loseAck=o.loseAck;if('concurrent'in o)concurrent=o.concurrent;if('mutateReadback'in o)mutateReadback=o.mutateReadback;if('proof'in o)proof=o.proof;if('source'in o)source=o.source;}};
}
let f=fixture();await f.start();
await assert.rejects(()=>f.c.start(f.attempt),/ATTEMPT_REUSED/);
f.set({allow:false});await assert.rejects(f.step,/APPROVAL/);assert.equal(f.writes.length,0);
f.set({allow:true,authority:false});await assert.rejects(f.step,/EXCLUSIVE_AUTHORITY/);assert.equal(f.writes.length,0);
f.set({authority:true,preconditions:false});await assert.rejects(f.step,/PRECONDITIONS/);assert.equal(f.writes.length,0);
f.set({preconditions:true,source:'b'.repeat(40)});await assert.rejects(f.step,/SOURCE_DRIFT/);assert.equal(f.writes.length,0);
f.set({source:f.plan.sourceSha});await f.until('OFF_READY');
assert.deepEqual(f.writes.map(x=>[x.kind,x.admission]),[['stage','OFF'],['stage','OFF'],['activate','OFF'],['activate','OFF']]);
await f.c.openAdmission(f.attempt);f.set({allow:false});await assert.rejects(f.step,/APPROVAL/);assert.equal(f.writes.length,4);
f.set({allow:true,preconditions:false});await assert.rejects(f.step,/PRECONDITIONS/);assert.equal(f.writes.length,4);
f.set({preconditions:true});await f.until('ON_READY_FENCED');assert.equal((await f.state()).everOnIntent,true);
await f.c.requestRecovery(f.attempt);await f.until('RECOVERED_FENCED');
const s=await f.state();assert(s.targets.every(t=>t.live.version===t.off.version&&t.live.version!==t.baseline.version));
assert.equal(f.writes.filter(x=>x.kind==='activate').length,6);
console.log('APP511_CONTROLLER_SEPARATE_APPROVAL_OFF_ON_AND_COMPATIBLE_RECOVERY=PASS');
f=fixture();await f.start();await f.step();await f.step();f.set({failSmoke:true});await f.step();
assert.equal((await f.state()).status,'RECOVERY_REQUIRED');f.set({failSmoke:false});await f.until('RECOVERED');
assert((await f.state()).targets.every(t=>t.live.version===t.baseline.version));
console.log('APP511_CONTROLLER_PRE_ADMISSION_OWNED_ROLLBACK=PASS');
f=fixture();await f.start();f.set({mutateReadback:true});
await assert.rejects(f.step,/STAGED_BINDING_COUNT/);assert((await f.state()).pending);await assert.rejects(f.step,/PENDING_OR_UNKNOWN/);
console.log('APP511_CONTROLLER_STAGED_BINDING_DRIFT_FAIL_CLOSED=PASS');
f=fixture();await f.start();await f.step();await f.step();f.set({loseAck:true});await assert.rejects(f.step,/lost activation/);
const count=f.writes.length;await assert.rejects(f.step,/PENDING_OR_UNKNOWN/);await assert.rejects(()=>f.c.reconcileUnknown(f.attempt),/UNKNOWN_ACK_HOLD/);assert.equal(f.writes.length,count);
f.set({loseAck:false,proof:true});await f.c.reconcileUnknown(f.attempt);await f.until('RECOVERED');
console.log('APP511_CONTROLLER_ACK_LOSS_NO_GUESS_OR_RETRY=PASS');
f=fixture();await f.start();await f.step();await f.step();f.set({concurrent:true});await assert.rejects(f.step,/ACTIVATION_READBACK/);
f.set({concurrent:false,proof:true});await assert.rejects(()=>f.c.reconcileUnknown(f.attempt),/ACTIVATION_READBACK/);assert.equal(f.writes.length,3);
console.log('APP511_CONTROLLER_CONCURRENT_DEPLOYMENT_NO_OVERWRITE=PASS');
f=fixture();await f.start();await f.until('OFF_READY');await f.c.openAdmission(f.attempt);await f.step();await f.step();f.set({loseAck:true});
await assert.rejects(f.step,/lost activation/);assert.equal((await f.state()).everOnIntent,true);
f.set({loseAck:false,proof:true});await f.c.reconcileUnknown(f.attempt);await f.until('RECOVERED_FENCED');
assert((await f.state()).targets.every(t=>t.live.version===t.off.version));
console.log('APP511_CONTROLLER_ON_ACK_LOSS_NEVER_OLD_ROLLBACK=PASS');
f=fixture();await f.start();const saved=f.ports.compareAndSwapJournal;f.ports.compareAndSwapJournal=async()=>false;await assert.rejects(f.step,/JOURNAL_CAS/);assert.equal(f.writes.length,0);f.ports.compareAndSwapJournal=saved;
console.log('APP511_CONTROLLER_JOURNAL_CAS_BEFORE_MUTATION=PASS');
assert.throws(()=>createController511({plan:f.plan,digest:f.digest,ports:f.ports}),/PINNED_PLAN/);
console.log('APP511_CONTROLLER_EXACT_PLAN_GUARD=PASS;LIVE_TRANSPORT=NOT_CONNECTED;CLOUD_WRITES=0');

f=fixture();await f.start();await f.until('OFF_READY');await f.c.openAdmission(f.attempt);
f.set({fenceHeld:false});await assert.rejects(f.step,/DURABLE_ADMISSION_FENCE/);assert.equal(f.writes.length,4);
f.set({fenceHeld:true});await f.step();await f.step();await f.step();
assert.equal((await f.state()).everOnIntent,true);
const partialCount=f.writes.length;
f.set({fenceHeld:false});await assert.rejects(f.step,/DURABLE_ADMISSION_FENCE/);assert.equal(f.writes.length,partialCount);
f.set({fenceHeld:true,fenceId:sha('replacement fence')});await assert.rejects(f.step,/ADMISSION_FENCE_DRIFT/);assert.equal(f.writes.length,partialCount);
f.set({fenceId:sha('durable fence')});await f.until('ON_READY_FENCED');
assert.equal((await f.state()).fenceId,sha('durable fence'));
console.log('APP511_CONTROLLER_DURABLE_FENCE_ACROSS_PHASES=PASS');
f=fixture();await f.start();await f.step();await f.step();f.set({crashSmoke:true});
await assert.rejects(f.step,/smoke interrupted/);assert((await f.state()).needsSmoke);assert.equal(f.writes.length,3);
f.set({crashSmoke:false});const before=f.smokeCalls();await f.step();
assert.equal(f.smokeCalls(),before+1);assert.equal(f.writes.length,3);assert.equal((await f.state()).needsSmoke,null);
await f.until('OFF_READY');
console.log('APP511_CONTROLLER_ACK_SMOKE_RESUME_NO_EXTRA_MUTATION=PASS');
f=fixture();await f.start();await f.step();await f.step();f.set({failSmoke:true});await f.step();
await f.step();assert.equal((await f.state()).status,'RECOVERY_SMOKE_HOLD');const n=f.writes.length;
await assert.rejects(f.step,/TERMINAL_STATE/);assert.equal(f.writes.length,n);
console.log('APP511_CONTROLLER_FAILED_RECOVERY_SMOKE_HOLD=PASS');


 // Existing exact-upload API contract: an inactive version may omit migration_tag,
 // but may not introduce/change a tag or any other runtime setting.
 {
  const version=uid(801),newVersion=uid(802);
  const alias={name:A,type:'durable_object_namespace',namespace_id:'same'};
  const modules=[{name:'entry.mjs',sha256:sha('candidate')}];
  const target={worker:N[0],activeVersion:version,candidateModules:modules,schedules:[],proposedBindings:[alias]};
  const runtime={compatibility_date:'2026-08-28',compatibility_flags:[],usage_model:'standard'};
  const baseline={version,bindings:[],runtime:{...runtime,migration_tag:'v4'}};
  const observed={version:newVersion,bindings:[alias],runtime,modules,schedules:[]};
  assert.match(verifyVersion511(target,baseline,observed,'OFF'),/^[a-f0-9]{64}$/);
  assert.match(verifyVersion511(target,baseline,{...observed,runtime:{...runtime,migration_tag:'v4'}},'OFF'),/^[a-f0-9]{64}$/);
  assert.throws(()=>verifyVersion511(target,baseline,{...observed,runtime:{...runtime,migration_tag:'v5'}},'OFF'),/STAGED_RUNTIME/);
  assert.throws(()=>verifyVersion511(target,baseline,{...observed,runtime:{...runtime,usage_model:'other'}},'OFF'),/STAGED_RUNTIME/);
  assert.throws(()=>verifyVersion511(target,{...baseline,runtime},{...observed,runtime:{...runtime,migration_tag:'v4'}},'OFF'),/STAGED_RUNTIME/);
  assert.throws(()=>verifyVersion511(target,baseline,{...observed,runtime:{...runtime,compatibility_flags:['nodejs_compat']}},'OFF'),/STAGED_RUNTIME/);
  console.log('APP511_CONTROLLER_INACTIVE_MIGRATION_TAG_COMPATIBILITY=PASS');
 }
