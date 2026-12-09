// APP511 mutation transport candidate. No CLI, credentials or default live authority.
// Only the existing controller may supply a journaled command and verified lease.
// Production wiring of authorizeMutation and provider audit proof is still required.
import {createHash} from 'node:crypto';
import {assertPinnedPlan511} from './app511-release-pin.mjs';
import {makeVersionPayload511,verifyVersion511} from './app511-worker-release-controller.mjs';
import {cloudflareObservationPorts511} from './app511-cloudflare-observation.mjs';
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const canonical=x=>Array.isArray(x)?x.map(canonical):x!==null&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const hash=x=>createHash('sha256').update(JSON.stringify(canonical(x))).digest('hex');
const check=(x,why)=>{if(!x)throw Error('APP511_CF_MUTATION_HOLD_'+why)};
const same=(a,b)=>hash(a)===hash(b);
export function cloudflareMutationPorts511({plan,digest,accountId,token,readJournal,authorizeMutation,fetchImpl=fetch}){
 check(assertPinnedPlan511(plan,digest)===true,'PIN');
 check(typeof readJournal==='function'&&typeof authorizeMutation==='function','TRUSTED_PORTS');
 const read=cloudflareObservationPorts511({accountId,token,fetchImpl});
 const root='https://api.cloudflare.com/client/v4/accounts/'+accountId+'/workers';
 const targets=[plan.preview,plan.production];
 async function context(command,lease,kind){
  check(command?.kind===kind&&uuid(command.attempt)&&hex(command.operationId)&&command.planDigest===digest&&['OFF','ON'].includes(command.admission),'COMMAND');
  const {operationId,...fields}=command;check(hash(fields)===operationId,'OPERATION_ID');
  const target=targets.find(t=>t.worker===command.worker);check(target,'TARGET');
  const s=structuredClone(await readJournal(command.attempt));
  check(s?.status==='INTENT'&&s.planDigest===digest&&same(s.pending,command),'JOURNAL_INTENT');
  const i=targets.indexOf(target),t=s.targets[i];
  check(t&&uuid(t.live?.version)&&uuid(t.live?.deployment),'JOURNAL_TARGET');
  check(await authorizeMutation({command,lease,state:s})===true,'AUTHORITY');
  return {s,t,target,i};
 }
 async function current(s){
  const live=await Promise.all(targets.map(t=>read.observeLive(t.worker)));
  check(live.every((x,i)=>x.version===s.targets[i].live.version&&x.deployment===s.targets[i].live.deployment&&same(x.schedules,targets[i].schedules)),'ACTIVE_DRIFT');
 }
 async function revalidate(command,lease,kind,original){
  const fresh=await context(command,lease,kind);
  check(same(fresh.s,original),'JOURNAL_DRIFT');
 }
 async function post(path,body){
  const response=await fetchImpl(root+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(45000),body:JSON.stringify(body)});
  // Ambiguous network failures deliberately propagate. Never retry a POST.
  const j=await response.json();check(response.ok&&j.success===true,'HTTP_'+response.status);return j.result;
 }
 async function stage({command,payload,lease}){
  const {s,t,target}=await context(command,lease,'stage');
  check(!s.recovery&&command.version===null&&s.phase===command.admission,'STAGE_PHASE');
  const baseline={...await read.observeVersion(target.worker,t.baseline.version),deployment:t.baseline.deployment};
  const modules=payload.modules.map(m=>{const b=Buffer.from(m.content_base64,'base64');check(b.toString('base64')===m.content_base64&&Buffer.from(b.toString('utf8')).equals(b),'MODULE_ENCODING');return {name:m.name,source:b.toString('utf8')}});
  const exact=makeVersionPayload511(target,baseline,modules,command.admission);
  check(same(payload,exact),'PAYLOAD');
  await current(s);await revalidate(command,lease,'stage',s);
  const result=await post('/workers/'+target.worker+'/versions?deploy=false',{...exact,annotations:{'workers/message':'APP511 '+command.operationId}});
  check(uuid(result?.id)&&result.id!==t.baseline.version&&result.id!==t.off?.version&&result.id!==t.on?.version,'STAGE_ACK');
  verifyVersion511(target,baseline,await read.observeVersion(target.worker,result.id),command.admission);
  await current(s);
  await revalidate(command,lease,'stage',s);
  return {operationId:command.operationId,worker:target.worker,kind:'stage',version:result.id};
 }
 async function activate({command,expectedLive,lease}){
  const {s,t,target}=await context(command,lease,'activate');
  check(uuid(command.version)&&same(expectedLive,t.live),'EXPECTED_LIVE');
  const baseline={...await read.observeVersion(target.worker,t.baseline.version),deployment:t.baseline.deployment};
  if(command.version===t.baseline.version)check(s.recovery&&!s.everOnIntent&&command.admission==='OFF','OLD_ROLLBACK');
  else{
   const want=t[command.admission.toLowerCase()];
   check(want?.version===command.version&&(!s.recovery?s.phase===command.admission:command.admission==='OFF'),'TARGET_VERSION');
   check(verifyVersion511(target,baseline,await read.observeVersion(target.worker,command.version),command.admission)===want.digest,'TARGET_DIGEST');
  }
  await current(s);await revalidate(command,lease,'activate',s);
  const result=await post('/scripts/'+target.worker+'/deployments',{strategy:'percentage',versions:[{version_id:command.version,percentage:100}],annotations:{'workers/message':'APP511 '+command.operationId}});
  check(uuid(result?.id)&&result.id!==t.live.deployment,'ACTIVATE_ACK');
  const expected=structuredClone(s);
  expected.targets[targets.indexOf(target)].live={version:command.version,deployment:result.id};
  await current(expected);
  await revalidate(command,lease,'activate',s);
  return {operationId:command.operationId,worker:target.worker,kind:'activate',version:command.version,deployment:result.id};
 }
 // A lost response cannot be proved by matching active version alone.
 async function proveOperationAck(){return {verified:false}}
 return {...read,stage,activate,proveOperationAck};
}
