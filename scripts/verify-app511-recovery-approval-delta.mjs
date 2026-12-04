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

let f=fixture();await f.start();await f.until('OFF_READY');
await f.c.requestRecovery(f.attempt);
const original=f.ports.verifyApproval;
let allowRecovery=false,requests=[];
f.ports.verifyApproval=async x=>{requests.push(x.phase);return x.phase==='RECOVER'&&!allowRecovery?null:original(x)};
const n=f.writes.length;
await assert.rejects(f.step,/APPROVAL/);
assert.deepEqual(requests,['RECOVER']);assert.equal(f.writes.length,n);
allowRecovery=true;await f.until('RECOVERED');
assert(requests.every(x=>x==='RECOVER'));
assert((await f.state()).targets.every(t=>t.live.version===t.baseline.version));
assert((await f.state()).approved.RECOVER);
f=fixture();await f.start();await f.until('OFF_READY');await f.c.openAdmission(f.attempt);
await f.until('ON_READY_FENCED');await f.c.requestRecovery(f.attempt);
const original2=f.ports.verifyApproval;requests=[];allowRecovery=false;
f.ports.verifyApproval=async x=>{requests.push(x.phase);return x.phase==='RECOVER'&&!allowRecovery?null:original2(x)};
const n2=f.writes.length;
await assert.rejects(f.step,/APPROVAL/);assert.equal(f.writes.length,n2);
allowRecovery=true;await f.until('RECOVERED_FENCED');
assert(requests.every(x=>x==='RECOVER'));
assert((await f.state()).targets.every(t=>t.live.version===t.off.version&&t.live.version!==t.baseline.version));
console.log('APP511_ACTUAL_CONTROLLER_RECOVERY_APPROVAL_PHASE=PASS; SYNTHETIC_PORTS; CLOUD_WRITES=0');
