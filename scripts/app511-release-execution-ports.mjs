// Connect the existing APP511 controller, exact live read adapter and durable
// journal. No CLI, workflow, credentials, authority creation or auto-activation.
// Provider mutations require the controller's persisted intent AND the actual
// independently supplied authority/approval/fence ports. No default allow.
import {createHash} from 'node:crypto';
import {createController511,makeVersionPayload511,verifyLegacyHandoff511,globalHandoffEvidence511} from './app511-worker-release-controller.mjs';
import {createWorkerJournal511} from './app511-worker-journal.mjs';
import {makeReadonlyPorts511} from './app511-release-readonly-ports.mjs';
import {assertPinnedPlan511} from './app511-release-pin.mjs';
const ROOT='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers';
const NAMES=['soridraw-explore-preview','soridraw-explore-api'];
const GENESIS='6d691ba5770688153f9b93e20244be526d7e6af2';
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const HEX=/^[a-f0-9]{64}$/;
const need=(ok,why)=>{if(!ok)throw Error('APP511_EXECUTION_HOLD_'+why);};
const canonical=v=>Array.isArray(v)?v.map(canonical):v!==null&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const hash=v=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
const same=(a,b)=>hash(a)===hash(b);
const CONTROL=['verifyApproval','verifyPreconditions','readAdmissionFence','acquireAuthority','assertAuthority','releaseAuthority','smoke','proveOperationAck','readLegacyHandoff'];
export function makeWorkerMutationPorts511({plan,digest,token,request=fetch,journal,reads,controls}){
 need(assertPinnedPlan511(plan,digest),'PLAN');
 need(typeof token==='string'&&token.length>10&&typeof request==='function','AUTH');
 need(['readJournal','compareAndSwapJournal'].every(k=>typeof journal?.[k]==='function')&&['readSourceHead','observeLive','observeVersion'].every(k=>typeof reads?.[k]==='function')&&CONTROL.every(k=>typeof controls?.[k]==='function'),'PORTS');
 async function guard(command,lease,kind){
  need(command&&command.kind===kind&&NAMES.includes(command.worker)&&UUID.test(command.attempt)&&command.planDigest===digest&&Number.isSafeInteger(command.sequence)&&command.sequence>0&&['OFF','ON'].includes(command.admission),'COMMAND');
  const {operationId,...intent}=command;
  need(HEX.test(operationId)&&operationId===hash(intent)&&(kind==='stage'?command.version===null:UUID.test(command.version)),'OPERATION');
  const s=await journal.readJournal(command.attempt);
  need(s?.status==='INTENT'&&s.revision===command.sequence&&s.planDigest===digest&&same(s.pending,command),'INTENT');
  const phase=s.recovery?'RECOVER':s.phase==='ON'?'ADMISSION_ON':s.phase==='OFF'?'COMPATIBLE_OFF':null;
  need(phase&&s.approved?.[phase]?.verified===true&&(s.recovery?kind==='activate'&&command.admission==='OFF':s.phase===command.admission),'PHASE');
  const context={attempt:command.attempt,planDigest:digest,phase,lease};
  const approval=await controls.verifyApproval({attempt:command.attempt,planDigest:digest,phase,sourceSha:plan.sourceSha});
  need(approval?.verified===true&&same(s.approved[phase],approval),'APPROVAL');
  need(await reads.readSourceHead()===plan.sourceSha,'SOURCE');
  need(await controls.assertAuthority(lease,context)===true&&await controls.verifyPreconditions(context)===true,'AUTHORITY');
  if(phase==='ADMISSION_ON'||s.everOnIntent||s.fenceId){
   const f=await controls.readAdmissionFence(context);
   need(f?.verified===true&&f.held===true&&f.attempt===command.attempt&&f.planDigest===digest&&HEX.test(f.id)&&s.fenceId===f.id,'FENCE');
  }
  const observed=await Promise.all(NAMES.map(n=>reads.observeLive(n)));
  need(observed.every((v,i)=>v.version===s.targets[i].live.version&&v.deployment===s.targets[i].live.deployment),'ACTIVE_DRIFT');
  need(same((await journal.readJournal(command.attempt)),s),'JOURNAL_DRIFT');
  return s;
 }
 async function post(path,body){
  // One submission only. Any response ambiguity leaves the durable INTENT.
  // No blind retries or rollback; controller reconciliation owns recovery.
  try{
   const res=await request(ROOT+path,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(60000)});
   const data=await res.json();
   need(res.ok&&data?.success===true&&UUID.test(data.result?.id),'ACK');
   return data.result.id;
  }catch{throw Error('APP511_EXECUTION_HOLD_ACK_UNKNOWN_NO_RETRY');}
 }
 return {
  async stage({command,payload,lease}){
   const s=await guard(command,lease,'stage'),i=NAMES.indexOf(command.worker),t=s.targets[i],target=i===0?plan.preview:plan.production;
   need(!t[command.admission.toLowerCase()]&&Array.isArray(payload?.modules),'STAGE_STATE');
   const baseline={...await reads.observeVersion(command.worker,t.baseline.version),deployment:t.baseline.deployment};
   const modules=payload.modules.map(m=>({name:m.name,source:Buffer.from(m.content_base64,'base64').toString('utf8')}));
   need(same(payload,makeVersionPayload511(target,baseline,modules,command.admission)),'PAYLOAD');
   await guard(command,lease,'stage');
   const version=await post('/workers/'+command.worker+'/versions?deploy=false',{...payload,annotations:{'workers/message':'APP511 '+command.operationId}});
   return {operationId:command.operationId,worker:command.worker,kind:'stage',version};
  },
  async activate({command,expectedLive,lease}){
   const s=await guard(command,lease,'activate'),t=s.targets[NAMES.indexOf(command.worker)];
   const want=s.recovery?(s.everOnIntent?t.off:t.baseline):t[command.admission.toLowerCase()];
   need(want?.version===command.version&&same(expectedLive,t.live)&&command.version!==t.live.version,'ACTIVATION_STATE');
   const deployment=await post('/scripts/'+command.worker+'/deployments',{strategy:'percentage',versions:[{version_id:command.version,percentage:100}],annotations:{'workers/message':'APP511 '+command.operationId}});
   return {operationId:command.operationId,worker:command.worker,kind:'activate',version:command.version,deployment};
  }
 };
}
export function createApp511Execution({plan,digest,cwd,pushToken,cloudflareToken,githubReadToken,controls}){
 need(assertPinnedPlan511(plan,digest),'PLAN');
 need(typeof githubReadToken==='string'&&githubReadToken.length>20,'READ_AUTH');
 need(CONTROL.every(k=>typeof controls?.[k]==='function'),'CONTROL_PORTS');
 const readSourceHead=async()=>{
  const response=await fetch('https://api.github.com/repos/andrawing1212/soridraw-music/git/ref/heads/preview',{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+githubReadToken,Accept:'application/vnd.github+json'},signal:AbortSignal.timeout(20000)});
  need(response.ok,'SOURCE_GET');return (await response.json()).object?.sha;
 };
 const journal=createWorkerJournal511({cwd,sourceSha:plan.sourceSha,planDigest:digest,genesisSha:GENESIS,pushToken});
 const reads=makeReadonlyPorts511({token:cloudflareToken,readSourceHead});
 const transport=makeWorkerMutationPorts511({plan,digest,token:cloudflareToken,journal,reads,controls});
 const ports={...reads,...Object.fromEntries(CONTROL.map(k=>[k,controls[k].bind(controls)])),...journal,...transport};
 const controller=createController511({plan,digest,ports});
 return {...controller,runPhase:createPhaseRunner511({plan,digest,journal,controller,reads,controls})};
}

// Run an already approved phase in one bounded call. Do not infer approval
// for another phase, restart a pending operation or recover without approval.
// Real authority/fence/receipt ports are required from the authenticated caller.
export function createPhaseRunner511({plan,digest,journal,controller,reads,controls}){
 need(assertPinnedPlan511(plan,digest),'PLAN');
 need(typeof journal?.readJournal==='function'&&typeof controller?.start==='function'&&typeof controller?.advance==='function'&&typeof controller?.openAdmission==='function'&&typeof controller?.requestRecovery==='function','RUNNER_PORTS');
 const phaseOf=s=>s.recovery?'RECOVER':s.phase==='ON'?'ADMISSION_ON':s.phase==='OFF'?'COMPATIBLE_OFF':null;
 const checkProof=(p,attempt,phase)=>p?.verified===true&&p.attempt===attempt&&p.planDigest===digest&&p.sourceSha===plan.sourceSha&&p.phase===phase&&HEX.test(p.evidenceDigest)&&HEX.test(p.approvalId);
 async function prepare(attempt,phase,s,fn){
  const context={attempt,planDigest:digest,phase};
  const proof=await controls.verifyApproval({...context,sourceSha:plan.sourceSha});
  need(checkProof(proof,attempt,phase),'RUNNER_APPROVAL');
  need(!s?.approved?.[phase]||same(s.approved[phase],proof),'RUNNER_APPROVAL_DRIFT');
  need(s?.approved?.[phase]||!s?.usedApprovals?.includes(proof.approvalId),'RUNNER_APPROVAL_REPLAY');
  need(await reads.readSourceHead()===plan.sourceSha,'RUNNER_SOURCE');
  const lease=await controls.acquireAuthority(context);
  need(lease,'RUNNER_AUTHORITY');
  try{
   const live={...context,lease};
   need(await controls.assertAuthority(lease,live)===true&&await controls.verifyPreconditions(live)===true,'RUNNER_PRECONDITIONS');
   if(phase==='ADMISSION_ON'||s?.everOnIntent||s?.fenceId){
    const f=await controls.readAdmissionFence(live);
    need(f?.verified===true&&f.held===true&&f.attempt===attempt&&f.planDigest===digest&&HEX.test(f.id)&&(!s?.fenceId||f.id===s.fenceId),'RUNNER_FENCE');
    if(phase==='ADMISSION_ON'){
     const handoff=await controls.readLegacyHandoff({...live,fenceId:f.id});
     need(verifyLegacyHandoff511(handoff,attempt,digest,f.id)&&globalHandoffEvidence511(handoff,attempt,digest,f.id),'RUNNER_HANDOFF');
    }
   }
   need(same(await journal.readJournal(attempt),s),'RUNNER_JOURNAL_DRIFT');
   return await fn();
  }finally{await controls.releaseAuthority(lease);}
 }
 return async function runPhase({attempt,phase,modulesByWorker}){
  need(UUID.test(attempt)&&['COMPATIBLE_OFF','ADMISSION_ON','RECOVER'].includes(phase),'RUNNER_PHASE');
  let s=await journal.readJournal(attempt);
  need(!s||s.attempt===attempt&&s.planDigest===digest&&!s.pending,'RUNNER_PENDING_OR_UNKNOWN');
  const terminal=phase==='COMPATIBLE_OFF'?'OFF_READY':phase==='ADMISSION_ON'?'ON_READY_FENCED':null;
  const done=x=>terminal?x.status===terminal:['RECOVERED','RECOVERED_FENCED'].includes(x.status);
  if(s&&done(s))return s;
  if(!s){
   need(phase==='COMPATIBLE_OFF','RUNNER_OFF_FIRST');
   s=await prepare(attempt,phase,null,()=>controller.start(attempt));
  }else if(phase==='ADMISSION_ON'&&s.status==='OFF_READY'){
   s=await prepare(attempt,phase,s,()=>controller.openAdmission(attempt));
  }else if(phase==='RECOVER'&&!s.recovery){
   s=await prepare(attempt,phase,s,()=>controller.requestRecovery(attempt));
  }
  for(let i=0;i<8;i++){
   need(s&&!s.pending&&phaseOf(s)===phase,'RUNNER_STATE');
   if(done(s))return s;
   need(['PENDING_APPROVAL','IN_PROGRESS','RECOVERY_REQUIRED'].includes(s.status)&&(!s.recovery||phase==='RECOVER'),'RUNNER_RECOVERY_OR_HOLD');
   const old=s.revision;
   s=await controller.advance(attempt,modulesByWorker);
   need(s?.attempt===attempt&&s.planDigest===digest&&s.revision>old&&!s.pending,'RUNNER_PROGRESS');
   if(done(s))return s;
   need(!s.recovery||phase==='RECOVER','RUNNER_SEPARATE_RECOVERY_APPROVAL');
  }
  throw Error('APP511_EXECUTION_HOLD_RUNNER_STEP_LIMIT');
 };
}
