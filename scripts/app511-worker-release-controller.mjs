// APP511 immutable version controller: transport-neutral, no Cloudflare calls.
// The actual authority/approval and durable journal ports MUST be wired and
// independently verified before use. This module cannot itself deploy.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {assertPinnedPlan511} from './app511-release-pin.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
const HEX=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const NAMES=['soridraw-explore-preview','soridraw-explore-api'];
const FLAG='SORIDRAW_CATALOG_ALL_WRITERS_READY_103',ALIAS='EXPLORE_CATALOG_WRITER_103';
const ENDPOINT431='SORIDRAW_PUBLICATION_RELEASE431_ENDPOINT';
const OLD431='https://asia-northeast3-soridraw-app-866a5.cloudfunctions.net/publicationRelease431Candidate';
const NEW431='https://asia-northeast3-soridraw-app-866a5.cloudfunctions.net/publicationRelease431Production';
const require=(ok,why)=>{if(!ok)throw Error('APP511_CONTROLLER_HOLD_'+why);};
const canonical=v=>Array.isArray(v)?v.map(canonical):v!==null&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const hash=v=>sha(JSON.stringify(canonical(v)));
const eq=(a,b)=>hash(a)===hash(b);
const clone=x=>structuredClone(x);
const map=xs=>{require(Array.isArray(xs),'INVENTORY');const m=new Map(xs.map(x=>[x.name,x]));require(m.size===xs.length&&xs.every(x=>typeof x.name==='string'&&x.name),'DUPLICATE_NAME');return m;};
const ns=x=>x?.namespace_id??x?.id??null;
const listModules=mods=>mods.map(m=>({name:m.name,sha256:sha(m.source)})).sort((a,b)=>a.name.localeCompare(b.name));
function normalizedModules(xs){map(xs);require(xs.every(m=>HEX.test(m.sha256)),'MODULE_HASH');return [...xs].sort((a,b)=>a.name.localeCompare(b.name));}
const is431Override=(target,b)=>target.worker===NAMES[1]&&eq(b,{name:ENDPOINT431,type:'plain_text',text:NEW431});
function checkProposedBindings(target){
 const bindings=map(target.proposedBindings);
 require([...bindings.values()].slice(0,-1).every(x=>(x.type==='inherit'&&x.version_id===target.activeVersion&&x.name!==ALIAS)||is431Override(target,x)),'INHERIT');
}
function gate(plan,digest,fixture){
 require(sha(JSON.stringify(plan))===digest,'PLAN_DIGEST');
 if(!fixture)require(assertPinnedPlan511(plan,digest),'PINNED_PLAN');
 require(plan.schema===511&&plan.mode==='PREPARATION_ONLY'&&plan.releaseAllowed===false&&plan.approval===null,'PREPARATION_CONTRACT');
 require(eq([plan.preview.worker,plan.production.worker],NAMES),'TARGETS');
 for(const p of [plan.preview,plan.production]){
  require(UUID.test(p.activeVersion)&&p.admission==='OFF'&&p.rollback?.previousVersion===p.activeVersion,'BASELINE');
  require(p.rollback.oldVersionAllowedOnlyBeforeAdmissionEverOpened===true&&p.rollback.requiresOwnedActiveVersion===true,'ROLLBACK_CONTRACT');
  require(p.proposedBindings.at(-1)?.name===ALIAS&&p.proposedBindings.at(-1)?.type==='durable_object_namespace'&&ns(p.proposedBindings.at(-1)),'ALIAS');
  checkProposedBindings(p);
  normalizedModules(p.originalModules);normalizedModules(p.candidateModules);
 }
 require(ns(plan.preview.proposedBindings.at(-1))===ns(plan.production.proposedBindings.at(-1)),'SHARED_AUTHORITY');
}
function checkBaseline(target,before){
 require(before.version===target.activeVersion&&UUID.test(before.deployment),'BASELINE_VERSION');
 require(eq(normalizedModules(before.modules),normalizedModules(target.originalModules)),'BASELINE_MODULES');
 require(eq([...before.schedules].sort(),target.schedules),'BASELINE_SCHEDULES');
 require(before.runtime.compatibility_date===target.compatibilityDate&&eq(before.runtime.compatibility_flags||[],target.compatibilityFlags),'BASELINE_RUNTIME');
 checkProposedBindings(target);
 const bindings=map(before.bindings);
 if(target.proposedBindings.some(b=>is431Override(target,b)))require(eq(bindings.get(ENDPOINT431),{name:ENDPOINT431,type:'plain_text',text:OLD431}),'BASELINE_431_ENDPOINT');
 require(!bindings.has(ALIAS)&&(!bindings.has(FLAG)||bindings.get(FLAG).type==='plain_text'&&bindings.get(FLAG).text==='0'),'BASELINE_ADMISSION');
 require(eq([...bindings.keys()].sort(),target.proposedBindings.slice(0,-1).map(x=>x.name).sort()),'BASELINE_BINDINGS');
}
export function makeVersionPayload511(target,baseline,modules,admission){
 checkBaseline(target,baseline);require(['OFF','ON'].includes(admission),'ADMISSION');
 require(eq(listModules(modules),normalizedModules(target.candidateModules)),'CANDIDATE_BYTES');
 require(modules.every(m=>/^[a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)*\.mjs$/.test(m.name)),'MODULE_PATH');
 const bindings=clone(target.proposedBindings);
 if(admission==='ON'){
  const at=bindings.findIndex(x=>x.name===FLAG);if(at>=0)bindings.splice(at,1);
  bindings.push({name:FLAG,type:'plain_text',text:'1'});
 }
 return {main_module:target.entry,compatibility_date:target.compatibilityDate,compatibility_flags:clone(target.compatibilityFlags),
  bindings,modules:modules.map(m=>({name:m.name,content_type:'application/javascript+module',content_base64:Buffer.from(m.source).toString('base64')}))};
}
// Compare read-back metadata. Never log bindings or module bytes.
export function verifyVersion511(target,baseline,observed,admission){
 require(UUID.test(observed.version)&&observed.version!==baseline.version,'STAGED_VERSION');
 require(eq(normalizedModules(observed.modules),normalizedModules(target.candidateModules)),'STAGED_MODULES');
 // Inactive versions may omit the migration tag (existing exact upload contract).
 // A supplied tag must still match, and every other runtime field is exact.
 const {migration_tag:baseTag,...baseRuntime}=baseline.runtime;
 const {migration_tag:observedTag,...observedRuntime}=observed.runtime;
 require((observedTag===undefined||observedTag===baseTag)&&eq(observedRuntime,baseRuntime),'STAGED_RUNTIME');
 require(eq([...observed.schedules].sort(),target.schedules),'STAGED_SCHEDULES');
 const before=map(baseline.bindings),after=map(observed.bindings),alias=after.get(ALIAS);
 require(alias?.type==='durable_object_namespace'&&ns(alias)===ns(target.proposedBindings.at(-1)),'STAGED_ALIAS');
 const expected=new Set([...before.keys(),ALIAS,...(admission==='ON'?[FLAG]:[])]);
 require(after.size===expected.size&&[...after.keys()].every(k=>expected.has(k)),'STAGED_BINDING_COUNT');
 checkProposedBindings(target);
 for(const [k,b] of before){
  if(k===FLAG&&admission==='ON')continue;
  const override=target.proposedBindings.find(x=>x.name===k&&is431Override(target,x));
  if(override){require(eq(b,{name:ENDPOINT431,type:'plain_text',text:OLD431}),'BASELINE_431_ENDPOINT');require(eq(after.get(k),override),'STAGED_431_ENDPOINT');}
  else require(eq(after.get(k),b),'STAGED_INHERITED_BINDING');
 }
 if(admission==='ON')require(after.get(FLAG)?.type==='plain_text'&&after.get(FLAG)?.text==='1','STAGED_ON');
 else require(!after.has(FLAG)||after.get(FLAG)?.type==='plain_text'&&after.get(FLAG)?.text==='0','STAGED_OFF');
 return hash({version:observed.version,modules:normalizedModules(observed.modules),runtime:observed.runtime,bindings:[...after.values()].sort((a,b)=>a.name.localeCompare(b.name)),schedules:target.schedules});
}
const baselineDigest=b=>hash({version:b.version,deployment:b.deployment,modules:normalizedModules(b.modules),runtime:b.runtime,bindings:[...map(b.bindings).values()].sort((a,b)=>a.name.localeCompare(b.name)),schedules:[...b.schedules].sort()});
const liveIdentity=x=>({version:x.version,deployment:x.deployment});
const sameLive=(a,b)=>a.version===b.version&&a.deployment===b.deployment;
function operation(s,kind,i,version,admission){
 const command={attempt:s.attempt,planDigest:s.planDigest,sequence:s.revision+1,kind,worker:NAMES[i],version,admission};
 return {...command,operationId:hash(command)};
}
function targetFor(plan,i){return i===0?plan.preview:plan.production;}
function approvedPhase(s){return s.recovery?'RECOVER':s.phase==='OFF'?'COMPATIBLE_OFF':s.phase==='ON'?'ADMISSION_ON':'RECOVER';}
function nextCommand(s){
 if(s.recovery){
  // After ANY ON intent, the old binary is unsafe even if ON ACK was lost.
  // Recover to verified compatible OFF versions, not to old code. A missing
  // ownership ACK or an unknown/concurrent deployment never permits a write.
  for(const i of [1,0]){
   const t=s.targets[i],want=s.everOnIntent?t.off:t.baseline;
   if(!want)return null;
   if(t.live.version!==want.version)return operation(s,'activate',i,want.version,'OFF');
  }
  return null;
 }
 const admission=s.phase==='OFF'?'OFF':'ON',key=admission.toLowerCase();
 for(const i of [0,1])if(!s.targets[i][key])return operation(s,'stage',i,null,admission);
 for(const i of [0,1])if(s.targets[i].live.version!==s.targets[i][key].version)return operation(s,'activate',i,s.targets[i][key].version,admission);
 return null;
}
// Trusted ports contract: acquireAuthority must coordinate ALL writers and
// hold an exclusive fenced lease over both Worker versions and journal. The
// provider lacks atomic GET->deployment CAS; a boolean in a file is NOT proof.
// No implementation of a live authority port is supplied by this module.
// releaseAuthority releases only the per-operation lease, NEVER the separate
// durable admission fence; reopening writers is an external handoff.
// The trusted inventory port must cover all writers, queues, in-flight events
// and namespaces under the same held fence. A single DO receipt is insufficient.
// Exact inventory and receipts from a trusted, continuously fenced port.
// These are structural evidence checks, NOT proof of an actual live fence.
// Each category, including an empty category, needs a sealed inventory digest.
const GLOBAL_WORK_511=['aggregate035-066-069','user075','public-window416-448','track-catalog103','publication103','other-inflight'];
export function globalHandoffEvidence511(proof,attempt,digest,fenceId){
 const g=proof?.globalWork;
 if(!g||g.attempt!==attempt||g.planDigest!==digest||g.fenceId!==fenceId||!Array.isArray(g.scopes)||!Array.isArray(g.receipts)||g.scopes.length!==GLOBAL_WORK_511.length)return null;
 const categories=new Set(GLOBAL_WORK_511),expected=new Map();
 for(const s of g.scopes){
  if(!categories.delete(s?.kind)||!HEX.test(s.inventoryDigest)||!Array.isArray(s.work)||s.work.length>10000)return null;
  for(const w of s.work){
   if(!HEX.test(w?.identity)||!HEX.test(w?.obligationDigest)||expected.has(w.identity))return null;
   expected.set(w.identity,{kind:s.kind,obligationDigest:w.obligationDigest});
  }
 }
 if(g.receipts.length!==expected.size)return null;
 for(const r of g.receipts){
  const w=expected.get(r?.identity);
  if(!w||r.kind!==w.kind||r.obligationDigest!==w.obligationDigest||r.done!==true||!HEX.test(r.effect))return null;
  // A 075 D1 or R2 intermediate checkpoint is not a signal receipt.
  if(r.kind==='user075'&&r.phase!=='SIGNAL_VERIFIED')return null;
  if(r.kind!=='user075'&&r.phase!=='SETTLED_VERIFIED')return null;
  expected.delete(r.identity);
 }
 return hash({attempt,digest,fenceId,scopes:g.scopes.map(s=>({kind:s.kind,inventoryDigest:s.inventoryDigest,work:[...s.work].sort((a,b)=>a.identity.localeCompare(b.identity))})).sort((a,b)=>a.kind.localeCompare(b.kind)),receipts:[...g.receipts].sort((a,b)=>a.identity.localeCompare(b.identity))});
}
export function verifyLegacyHandoff511(proof,attempt,digest,fenceId){
 if(!proof||proof.attempt!==attempt||proof.planDigest!==digest||proof.fenceId!==fenceId||
    proof.inventoryClosed!==true||proof.externalWritersFenced!==true||proof.otherWorkSettled!==true||
    !Array.isArray(proof.curatedTickets)||!Array.isArray(proof.receipts))return false;
 const expected=new Set();
 for(const ticket of proof.curatedTickets){
  if(!/^[a-f0-9]{64}$/.test(ticket?.owner)||!Number.isSafeInteger(ticket.generation)||ticket.generation<1)return false;
  expected.add(JSON.stringify([attempt,digest,fenceId,ticket.owner,ticket.generation]));
 }
 if(expected.size!==proof.curatedTickets.length||proof.receipts.length!==expected.size)return false;
 return proof.receipts.every(r=>r?.done===true&&(r.effect===null||HEX.test(r.effect))&&expected.delete(r.identity));
}
export function createController511({plan,digest,ports,fixture=false}){
 gate(plan,digest,fixture);
 const required=['readJournal','compareAndSwapJournal','observeLive','observeVersion','readSourceHead','verifyApproval','verifyPreconditions','readAdmissionFence','acquireAuthority','assertAuthority','releaseAuthority','stage','activate','smoke','proveOperationAck'];
 require(ports&&required.every(k=>typeof ports[k]==='function'),'PORTS');
 // Fixture switch is deliberately not a CLI or a live adapter; real wiring
 // must independently pin trusted code, approval and exclusive authority.
 async function checkContext(s,lease,phase){
  require(await ports.readSourceHead()===plan.sourceSha,'SOURCE_DRIFT');
  require(await ports.assertAuthority(lease,{attempt:s.attempt,planDigest:digest,phase})===true,'AUTHORITY_LOST');
  // OFF requires proven old-client/write compatibility. ON requires exact
  // runtime and all writers drained. The durable fence outlives leases.
  require(await ports.verifyPreconditions({attempt:s.attempt,planDigest:digest,phase,lease})===true,'PRECONDITIONS');
  if(phase==='ADMISSION_ON'||s.everOnIntent||s.fenceId){
   const f=await ports.readAdmissionFence({attempt:s.attempt,planDigest:digest,lease});
   require(f?.verified===true&&f.held===true&&f.attempt===s.attempt&&f.planDigest===digest&&HEX.test(f.id),'DURABLE_ADMISSION_FENCE');
   require(!s.fenceId||s.fenceId===f.id,'ADMISSION_FENCE_DRIFT');
   let handoffDigest=null;
   if(!s.recovery&&phase==='ADMISSION_ON'&&(!fixture||ports.readLegacyHandoff||s.legacyHandoffDigest)){
    require(typeof ports.readLegacyHandoff==='function','LEGACY_HANDOFF_INCOMPLETE');
    const proof=await ports.readLegacyHandoff({attempt:s.attempt,planDigest:digest,fenceId:f.id,lease});
    require(verifyLegacyHandoff511(proof,s.attempt,digest,f.id),'LEGACY_HANDOFF_INCOMPLETE');
    // Pin the exact verified owner/generation and receipt set. A reordered
    // equivalent proof is allowed; dropping or replacing a receipt is not.
    // This is continuity of the trusted port's evidence, not proof that
    // actual external writers are fenced.
    // Previous synthetic fixture cases remain reusable; a real controller
    // or any fixture providing globalWork must pass the new exact inventory.
    // Never let the former otherWorkSettled boolean authorize real ON.
    const globalDigest=(!fixture||proof.globalWork!==undefined)?globalHandoffEvidence511(proof,s.attempt,digest,f.id):null;
    require(fixture&&proof.globalWork===undefined||globalDigest,'GLOBAL_HANDOFF_INCOMPLETE');
    const curated=proof.receipts.map(r=>({identity:r.identity,effect:r.effect})).sort((a,b)=>a.identity.localeCompare(b.identity));
    handoffDigest=globalDigest?hash({curated,globalDigest}):hash(curated);
    require(!s.legacyHandoffDigest||s.legacyHandoffDigest===handoffDigest,'LEGACY_HANDOFF_DRIFT');
    require(s.legacyHandoffDigest||(!s.pending&&!s.everOnIntent),'LEGACY_HANDOFF_UNPINNED');
   }
   return {fenceId:f.id,handoffDigest};
  }
  return {fenceId:null,handoffDigest:null};
 }
 async function current(s){
  const observed=await Promise.all(NAMES.map(n=>ports.observeLive(n)));
  for(let i=0;i<2;i++){
   require(sameLive(observed[i],s.targets[i].live),'CONCURRENT_ACTIVE_VERSION');
   require(eq([...observed[i].schedules].sort(),targetFor(plan,i).schedules),'SCHEDULE_DRIFT');
  }
  return observed;
 }
 async function save(s,patch){
  const next={...s,...patch,revision:s.revision+1};
  require(await ports.compareAndSwapJournal(s.attempt,s.revision,clone(next))===true,'JOURNAL_CAS');
  return next;
 }
 async function start(attempt){
  require(UUID.test(attempt),'ATTEMPT_ID');require(await ports.readJournal(attempt)===null,'ATTEMPT_REUSED');
  const before=await Promise.all(NAMES.map(n=>ports.observeLive(n)));
  const targets=before.map((b,i)=>{
   checkBaseline(targetFor(plan,i),b);
   return {baseline:{...liveIdentity(b),digest:baselineDigest(b)},live:liveIdentity(b),off:null,on:null};
  });
  const s={attempt,planDigest:digest,revision:0,phase:'OFF',status:'PENDING_APPROVAL',targets,pending:null,needsSmoke:null,fenceId:null,legacyHandoffDigest:null,recovery:false,everOnIntent:false,approved:{},usedApprovals:[]};
  require(await ports.compareAndSwapJournal(attempt,null,clone(s))===true,'JOURNAL_CREATE');return s;
 }
 async function checkApproval(s,phase){
  const proof=await ports.verifyApproval({attempt:s.attempt,planDigest:digest,phase,sourceSha:plan.sourceSha});
  require(proof?.verified===true&&proof.phase===phase&&proof.attempt===s.attempt&&proof.planDigest===digest&&proof.sourceSha===plan.sourceSha&&HEX.test(proof.evidenceDigest)&&HEX.test(proof.approvalId),'APPROVAL');
  if(s.approved[phase])require(eq(s.approved[phase],proof),'APPROVAL_DRIFT');
  else require(!s.usedApprovals.includes(proof.approvalId),'APPROVAL_REPLAY');
  return proof;
 }
 async function baseline(s,i){
  const b=await ports.observeVersion(NAMES[i],s.targets[i].baseline.version);
  // Version snapshot may not include old deployment ID; use the original
  // acknowledged live deployment identity fixed in the journal.
  const snap={...b,deployment:s.targets[i].baseline.deployment};
  checkBaseline(targetFor(plan,i),snap);
  require(baselineDigest(snap)===s.targets[i].baseline.digest,'BASELINE_METADATA_DRIFT');
  return snap;
 }
 async function acceptAck(s,cmd,ack){
  require(s.pending?.operationId===cmd.operationId&&ack?.operationId===cmd.operationId&&ack.worker===cmd.worker&&ack.kind===cmd.kind&&UUID.test(ack.version),'ACK_IDENTITY');
  const i=NAMES.indexOf(cmd.worker),t=clone(s.targets),p=targetFor(plan,i);
  if(cmd.kind==='stage'){
   require(![t[i].baseline.version,t[i].off?.version,t[i].on?.version].includes(ack.version),'STAGED_VERSION_REUSED');
   const b=await baseline(s,i),observed=await ports.observeVersion(cmd.worker,ack.version);
   require(observed.version===ack.version,'STAGED_READBACK_IDENTITY');
   const proof=verifyVersion511(p,b,observed,cmd.admission);
   t[i][cmd.admission.toLowerCase()]={version:ack.version,digest:proof};
   await current(s); // staging must not activate anything.
  }else{
   require(ack.version===cmd.version&&UUID.test(ack.deployment)&&ack.deployment!==t[i].live.deployment,'ACTIVATE_ACK');
   const observed=await Promise.all(NAMES.map(n=>ports.observeLive(n)));
   for(let j=0;j<2;j++){
    require(eq([...observed[j].schedules].sort(),targetFor(plan,j).schedules),'SCHEDULE_DRIFT');
    require(j===i?sameLive(observed[j],ack):sameLive(observed[j],t[j].live),'ACTIVATION_READBACK');
   }
   t[i].live=liveIdentity(ack);
  }
  // Persist ownership ACK before smoke or any further operation.
  return save(s,{targets:t,pending:null,needsSmoke:cmd.kind==='activate'?{worker:cmd.worker,admission:cmd.admission}:null,status:'IN_PROGRESS'});
 }
 async function verifyPendingSmoke(s,lease,phase){
  if(!s.needsSmoke)return s;
  const ok=await ports.smoke({attempt:s.attempt,planDigest:digest,...s.needsSmoke,targets:clone(s.targets),lease,recovery:s.recovery});
  await checkContext(s,lease,phase);await current(s);
  if(ok!==true)return save(s,{needsSmoke:null,status:s.recovery?'RECOVERY_SMOKE_HOLD':'RECOVERY_REQUIRED',recovery:true});
  return save(s,{needsSmoke:null});
 }
 async function advance(attempt,modulesByWorker){
  let s=await ports.readJournal(attempt);
  require(s&&s.planDigest===digest&&!s.pending,'PENDING_OR_UNKNOWN_OPERATION');
  require(['PENDING_APPROVAL','IN_PROGRESS','RECOVERY_REQUIRED'].includes(s.status),'TERMINAL_STATE');
  if(s.status==='RECOVERY_REQUIRED')require(s.recovery===true,'RECOVERY_NOT_REQUESTED');
  const phase=approvedPhase(s);
  const proof=await checkApproval(s,phase);
  const lease=await ports.acquireAuthority({attempt,planDigest:digest,phase});
  require(lease,'EXCLUSIVE_AUTHORITY');
  try{
   const {fenceId,handoffDigest}=await checkContext(s,lease,phase);await current(s);
   if((fenceId&&!s.fenceId)||(handoffDigest&&!s.legacyHandoffDigest))s=await save(s,{fenceId:fenceId||s.fenceId,legacyHandoffDigest:handoffDigest||s.legacyHandoffDigest||null});
   if(!s.approved[phase])s=await save(s,{approved:{...s.approved,[phase]:proof},usedApprovals:[...s.usedApprovals,proof.approvalId]});
   // Verify both existing active versions before any operation, including
   // the exact previously staged runtime, metadata and module hashes.
   for(let i=0;i<2;i++){
    const b=await baseline(s,i),t=s.targets[i],live=await ports.observeVersion(NAMES[i],t.live.version);
    if(t.live.version===t.baseline.version)require(baselineDigest({...live,deployment:t.baseline.deployment})===t.baseline.digest,'ACTIVE_BASELINE_DRIFT');
    else {
     const key=t.live.version===t.off?.version?'off':t.live.version===t.on?.version?'on':null;
     require(key&&verifyVersion511(targetFor(plan,i),b,live,key.toUpperCase())===t[key].digest,'ACTIVE_STAGED_DRIFT');
    }
   }
   // Resume the exact acknowledged smoke before another provider mutation.
   if(s.needsSmoke)return await verifyPendingSmoke(s,lease,phase);
   const cmd=nextCommand(s);
   if(!cmd){
    if(s.recovery){
     require(await ports.smoke({attempt,planDigest:digest,admission:'OFF',targets:clone(s.targets),recovery:true,lease})===true,'RECOVERY_SMOKE');
     await checkContext(s,lease,phase);await current(s);
     return save(s,{status:s.fenceId?'RECOVERED_FENCED':'RECOVERED',phase:'RECOVER'});
    }
    require(await ports.smoke({attempt,planDigest:digest,admission:s.phase,targets:clone(s.targets),lease})===true,'PHASE_SMOKE');
    await checkContext(s,lease,phase);await current(s);
    return save(s,{status:s.phase==='OFF'?'OFF_READY':'ON_READY_FENCED'});
   }
   const i=NAMES.indexOf(cmd.worker),t=s.targets[i],b=await baseline(s,i);
   let payload=null;
   if(cmd.kind==='stage')payload=makeVersionPayload511(targetFor(plan,i),b,modulesByWorker[cmd.worker],cmd.admission);
   else if(cmd.version!==t.baseline.version){
    const observed=await ports.observeVersion(cmd.worker,cmd.version);
    const expected=t[cmd.admission.toLowerCase()];
    require(expected?.version===cmd.version&&verifyVersion511(targetFor(plan,i),b,observed,cmd.admission)===expected.digest,'TARGET_READBACK_DRIFT');
   }else require(s.recovery&&!s.everOnIntent,'OLD_ROLLBACK_AFTER_ON');
   // ON risk is recorded BEFORE a possibly successful provider mutation.
   s=await save(s,{pending:cmd,everOnIntent:s.everOnIntent||(cmd.kind==='activate'&&cmd.admission==='ON'),status:'INTENT'});
   await checkContext(s,lease,phase);await current(s);
   const ack=cmd.kind==='stage'?await ports.stage({command:cmd,payload,lease}):await ports.activate({command:cmd,expectedLive:t.live,lease});
   await checkContext(s,lease,phase);
   s=await acceptAck(s,cmd,ack);
   return await verifyPendingSmoke(s,lease,phase);
  }finally{await ports.releaseAuthority(lease);}
 }
 async function openAdmission(attempt){
  const s=await ports.readJournal(attempt);
  require(s?.planDigest===digest&&s.status==='OFF_READY'&&!s.recovery&&!s.pending&&!s.everOnIntent,'OFF_NOT_READY');
  // No authorization is inherited from the first phase. advance() checks
  // exact separate ON approval and fenced writer closure before any write.
  return save(s,{phase:'ON',status:'PENDING_APPROVAL'});
 }
 async function requestRecovery(attempt){
  const s=await ports.readJournal(attempt);
  require(s?.planDigest===digest&&!s.pending&&['IN_PROGRESS','OFF_READY','ON_READY_FENCED','RECOVERY_REQUIRED','PENDING_APPROVAL'].includes(s.status),'RECOVERY_UNKNOWN_OR_TERMINAL');
  return save(s,{recovery:true,needsSmoke:null,status:'RECOVERY_REQUIRED'});
 }
 async function reconcileUnknown(attempt){
  const s=await ports.readJournal(attempt);
  require(s?.planDigest===digest&&s.pending&&s.status==='INTENT','NO_UNKNOWN_INTENT');
  const phase=approvedPhase(s);
  await checkApproval(s,phase);
  const lease=await ports.acquireAuthority({attempt,planDigest:digest,phase});
  require(lease,'EXCLUSIVE_AUTHORITY');
  try{
   await checkContext(s,lease,phase);
   // Provider observation alone does not identify our operation. Require an
   // authenticated provider/audit ACK for this exact attempt and operation.
   const proof=await ports.proveOperationAck({command:s.pending,lease});
   require(proof?.verified===true&&proof.operationId===s.pending.operationId&&proof.ack,'UNKNOWN_ACK_HOLD');
   const settled=await acceptAck(s,s.pending,proof.ack);
   return save(settled,{needsSmoke:null,status:'RECOVERY_REQUIRED',recovery:true});
  }finally{await ports.releaseAuthority(lease);}
 }
 return {start,advance,openAdmission,requestRecovery,reconcileUnknown};
}
