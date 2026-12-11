// Registration-only release adapter. Default invocation is read-only prepare.
// Apply is deliberately not wired to the QA workflow until independent review.
// Reuses the exact-version upload method proven in #1618 and rollback method #1627.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {verifyApp511RestoredWorker} from '../scripts/app728-direct-preflight.mjs';
import {buildReplayRegistration,ORIGINAL_VERSION,NEW_MAIN,REPLAY_EXPORT} from './owner-follow-p0-replay-registration.mjs';
const plan=JSON.parse(readFileSync('scripts/app511-pinned-release-plan.json','utf8')).plan.preview;
const name='soridraw-explore-preview',root='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers';
const script='/scripts/'+name,version='/workers/'+name+'/versions';
const sha=x=>createHash('sha256').update(x).digest('hex');
const inventory=ms=>ms.map(m=>({name:m.name,sha256:sha(Buffer.from(m.content_base64,'base64'))})).sort((a,b)=>a.name.localeCompare(b.name));
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const normalize=bs=>bs.map(b=>{const c={...b};if(c.type==='d1'){const ids=[c.id,c.database_id,c.uuid].filter(x=>x!==undefined);assert(ids.length&&ids.every(x=>x===ids[0]));delete c.database_id;delete c.uuid;c.id=ids[0];}if(c.type==='plain_text'&&c.value!==undefined){assert(c.text===undefined||c.text===c.value);c.text=c.value;delete c.value;}return canonical(c)}).sort((a,b)=>a.name.localeCompare(b.name));
const named=x=>{assert(Array.isArray(x));const a=x.map(y=>typeof y==='string'?y:y?.name||y?.entrypoint);assert(a.every(y=>typeof y==='string'&&y));return a.sort()};
// Never include a full binding object or a digest of a credential in assertion output.
const sameOpaque=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const token=process.env.CLOUDFLARE_API_TOKEN;
async function cf(p,body){
 assert(token,'EXISTING_AUTH_MISSING');
 const response=await fetch(root+p,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(45000),...(body?{body:JSON.stringify(body)}:{})});
 const j=await response.json().catch(()=>null);
 assert(response.ok&&j?.success===true,'CF_HTTP_'+response.status+'_'+JSON.stringify(j?.errors?.map(e=>e.code)||[]));return j.result;
}
function deploymentSummary(x){
 assert(typeof x?.id==='string'&&versionId.test(x.id)&&validRegistrationTraffic(x.versions),'MALFORMED_PROVIDER_TRAFFIC_HOLD');
 return {id:x.id,versions:x.versions.map(v=>({version_id:v.version_id,percentage:v.percentage})),marker:readRegistrationMarker(x.annotations)};
}
async function latestDeployment(){return (await cf(script+'/deployments?per_page=1')).deployments[0]}
export function verifyDeploymentReadback(listed,detail){
 const a=deploymentSummary(listed),b=deploymentSummary(detail);
 assert(a.id===b.id&&trafficEqual(a.versions,b.versions)&&a.marker===b.marker,'DEPLOYMENT_DETAIL_MISMATCH_HOLD');
 // Compare opaque annotations without printing them, including prior non-P0 message.
 assert(sameOpaque(listed.annotations??{},detail.annotations??{}),'DEPLOYMENT_ANNOTATION_DRIFT_HOLD');
 return a;
}
async function active(){
 const row=await latestDeployment();
 const current=deploymentSummary(row);
 const detail=await cf(script+'/deployments/'+current.id);
 return verifyDeploymentReadback(row,detail);
}
// Read-only actual provider endpoint validation. No upload or traffic change.
export async function verifyExistingRegistrationDeployment(){
 const before=await active();
 assert(trafficEqual(before.versions,baseTraffic),'ORIGINAL_TRAFFIC_DRIFT_HOLD');
 const after=await active();
 assert(before.id===after.id&&trafficEqual(before.versions,after.versions)&&before.marker===after.marker,'ORIGINAL_DEPLOYMENT_DRIFT_HOLD');
 console.log('REGISTRATION_ACTUAL_LIST_DETAIL_PARITY_PASS',JSON.stringify({id:before.id,versions:before.versions}));
 return before;
}
async function snapshot(id){
 const [m,b]=await Promise.all([cf(script+'/versions/'+id),cf(version+'/'+id+'?include=modules')]);
 assert(m.id===id&&b.id===id);
 const bindings=m.resources.bindings,rt=m.resources.script_runtime,modules=b.modules;
 assert(Array.isArray(bindings)&&Array.isArray(modules)&&rt);
 assert(new Set(bindings.map(x=>x.name)).size===bindings.length&&new Set(modules.map(x=>x.name)).size===modules.length);
 return {bindings,rt,modules,main:b.main_module,handlers:named(m.resources.script.named_handlers),defaultHandlers:m.resources.script.handlers,betaBindings:[b.bindings,b.resources?.bindings,b.metadata?.bindings,b.settings?.bindings].find(Array.isArray)};
}
export async function prepare(){
 assert.equal(plan.activeVersion,ORIGINAL_VERSION);assert.equal(plan.worker,name);
 const before=await active();
 assert.deepEqual(before.versions,[{version_id:ORIGINAL_VERSION,percentage:100}],'ACTIVE_VERSION_DRIFT');
 const original=await snapshot(ORIGINAL_VERSION);
 assert.deepEqual(inventory(original.modules),[...plan.originalModules].sort((a,b)=>a.name.localeCompare(b.name)));
 assert.equal(original.bindings.length,plan.inheritedBindings);
 const pinnedNames=plan.proposedBindings.filter(b=>b.type==='inherit').map(b=>b.name).sort();
 assert.deepEqual(original.bindings.map(b=>b.name).sort(),pinnedNames);
 const settings=await cf(script+'/settings');
 const currentSettings=normalize(settings.bindings),activeBindings=normalize(original.bindings);
 if(!sameOpaque(currentSettings,activeBindings)){
   // Reuse the audited exact APP511 ON->OFF restoration case. No generic exception.
   const onId='b4ac6a14-fb99-487d-bd10-d141434d1070';
   const on=await snapshot(onId);
   const pack=(id,s)=>({id,core:inventory(s.modules).find(x=>x.name==='preview-entry.mjs')?.sha256,companions:inventory(s.modules).filter(x=>x.name!=='preview-entry.mjs').map(x=>[x.name,x.sha256]),bindings:s.bindings,runtime:s.rt});
   verifyApp511RestoredWorker({name,settings,active:pack(ORIGINAL_VERSION,original),uploaded:pack(onId,on),betaBindings:original.betaBindings,before,after:await active()});
   console.log('EXACT_APP511_RESTORED_BINDINGS_PASS; existing verifier reused; inactive ON flags not inherited');
 }
 const sources=original.modules.map(m=>Buffer.from(m.content_base64,'base64').toString('utf8'));
 console.log('BOOTSTRAP_REFERENCE_CLASS',JSON.stringify({bindingSymbolInActiveModules:sources.some(s=>/\bBOOTSTRAP_TOKEN\b/.test(s)),bootstrapRouteLiteralInActiveModules:sources.some(s=>s.includes('__soridraw_env_bootstrap'))}));
 assert.equal(original.rt.compatibility_date,plan.compatibilityDate);
 assert.deepEqual(original.rt.compatibility_flags??[],plan.compatibilityFlags);
 const schedules=await cf(script+'/schedules');
 const actualCrons=(Array.isArray(schedules)?schedules:schedules?.schedules||[]).map(s=>typeof s==='string'?s:s.cron).sort();
 assert.deepEqual(actualCrons,[...plan.schedules].sort(),'SCHEDULE_DRIFT');
 const candidate=buildReplayRegistration({version:ORIGINAL_VERSION,main:original.main,modules:new Map(original.modules.map(m=>[m.name,Buffer.from(m.content_base64,'base64').toString('utf8')])),registeredHandlers:original.handlers});
 const added={name:NEW_MAIN,content_type:'application/javascript+module',content_base64:Buffer.from(candidate.entry).toString('base64')};
 assert.equal(sha(Buffer.from(candidate.entry)),'6cc65b643c58cfc6b94f9dd0ad5bacbec269ee3ff7197b51af535f1dda901824');
 const modules=[...original.modules,added];
 assert.deepEqual(await active(),before);
 console.log('REGISTRATION_PINNED_PREPARE_PASS',JSON.stringify({original:ORIGINAL_VERSION,modules:original.modules.length,bindings:original.bindings.length,main:NEW_MAIN,oldHandlers:original.handlers,schedules:actualCrons.length}));
 return {before,original,schedules,modules,candidate};
}
// Exact candidate already uploaded and independently accepted in #7612255197.
// No additional upload or migration request is permitted in this resume path.
const ACCEPTED_STAGED_ID='5391ba11-ce71-41e3-a28c-08e092f4812a';
const ACCEPTED_ORIGINAL_DEPLOYMENT='0b1d8242-3466-4dad-b4e7-ceefbf700194';
export function acceptedInactiveRuntime(original,staged,id){
 if(id!==ACCEPTED_STAGED_ID||typeof original?.migration_tag!=='string'||!staged)return false;
 const {migration_tag:originalTag,...originalRest}=original;
 const {migration_tag:stagedTag,...stagedRest}=staged;
 return sameOpaque(originalRest,stagedRest)&&(!Object.hasOwn(staged,'migration_tag')||stagedTag===originalTag);
}
async function reuseStagedRegistration(p){
 assert.equal(p.before.id,ACCEPTED_ORIGINAL_DEPLOYMENT,'ORIGINAL_DEPLOYMENT_DRIFT_HOLD');
 assert.deepEqual(await active(),p.before,'ACTIVE_DRIFT_BEFORE_REUSE');
 const staged=await snapshot(ACCEPTED_STAGED_ID);
 assert.equal(staged.main,NEW_MAIN);assert.deepEqual(inventory(staged.modules),inventory(p.modules));
 assert.ok(sameOpaque(normalize(staged.bindings),normalize(p.original.bindings)),'BINDING_PARITY_HOLD');
 assert.ok(acceptedInactiveRuntime(p.original.rt,staged.rt,ACCEPTED_STAGED_ID),'RUNTIME_OR_MIGRATION_DRIFT');
 assert.deepEqual(canonical(staged.defaultHandlers),canonical(p.original.defaultHandlers));
 assert.deepEqual(staged.handlers,[...p.original.handlers,REPLAY_EXPORT].sort(),'PROVIDER_NAMED_REGISTRATION_HOLD');
 assert.deepEqual(await cf(script+'/schedules'),p.schedules,'SCHEDULE_DRIFT');
 assert.deepEqual(await active(),p.before,'ACTIVE_DRIFT_BEFORE_REUSE');
 console.log('EXACT_STAGED_CANDIDATE_REUSED',ACCEPTED_STAGED_ID);
 return ACCEPTED_STAGED_ID;
}
// Private named binding request and exact version evidence; no provider calls here.
// A version override can silently fall back; HTTP 405 alone is not sufficient.
const versionId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const probePath='/owner-follow/replay557-internal';
function assertProbeIdentity(candidate,trace){
 assert(versionId.test(candidate||'')&&candidate!==ORIGINAL_VERSION,'PROBE_VERSION_HOLD');
 assert(/^p0-registration-[0-9]+-[0-9]+-[a-f0-9]{32}$/.test(trace||''),'PROBE_TRACE_HOLD');
}
export function buildRegistrationProbeRequest(candidate,trace){
 assertProbeIdentity(candidate,trace);
 return new Request('https://internal.invalid'+probePath,{method:'GET',headers:{
  'Cloudflare-Workers-Version-Overrides':name+'="'+candidate+'"',
  'X-Soridraw-P0-Trace':trace
 }});
}
export function verifyRegistrationProbe(candidate,trace,httpStatus,rows){
 assertProbeIdentity(candidate,trace);
 assert(Array.isArray(rows),'PROBE_TAIL_MISSING');
 const matches=rows.filter(row=>{
  const req=row?.event?.request;
  if(req?.method!=='GET'||typeof req.url!=='string'||!req.headers)return false;
  let url;try{url=new URL(req.url)}catch{return false}
  const headers=Object.entries(req.headers).filter(([k])=>k.toLowerCase()==='x-soridraw-p0-trace');
  return url.pathname===probePath&&headers.length===1&&headers[0][1]===trace;
 });
 assert(matches.length===1,'PROBE_EXACTLY_ONE_TRACE_HOLD');
 const event=matches[0];
 assert(event.scriptName===name,'PROBE_WRONG_WORKER_HOLD');
 assert(event.scriptVersion?.id===candidate,'PROBE_VERSION_NOT_PROVEN');
 assert(event.outcome==='ok'&&Array.isArray(event.exceptions)&&event.exceptions.length===0,'PROBE_RUNTIME_HOLD');
 assert(httpStatus===405&&event.event?.response?.status===405,'PROBE_METHOD_GATE_HOLD');
 return {status:'NAMED_REPLAY_VERSION_AND_METHOD_GATE_PASS',version:candidate};
}
// Existing deployment REST mechanism (#1627), same endpoint/body as pinned Wrangler 4.147.0 createDeployment (force omitted); no force, new resource or route.
const baseTraffic=[{version_id:ORIGINAL_VERSION,percentage:100}];
export function validRegistrationTraffic(rows){
 if(!Array.isArray(rows)||rows.length<1||rows.length>2)return false;
 const ids=new Set();let sum=0;
 for(const v of rows){
   if(!v||typeof v.version_id!=='string'||!versionId.test(v.version_id)||ids.has(v.version_id)||
      typeof v.percentage!=='number'||!Number.isFinite(v.percentage)||v.percentage<0||v.percentage>100)return false;
   ids.add(v.version_id);sum+=v.percentage;
 }
 return sum===100;
}
export const trafficEqual=(a,b)=>validRegistrationTraffic(a)&&validRegistrationTraffic(b)&&a.length===b.length&&b.every(v=>a.some(x=>x.version_id===v.version_id&&x.percentage===v.percentage));
const markerPattern=/^p0-registration-[0-9]+-[0-9]+-[a-f0-9]{32}:(?:zero|full|restore):[0-9a-f-]{36}$/;
export function readRegistrationMarker(annotations){
 const m=annotations?.['workers/message'];
 return typeof m==='string'&&markerPattern.test(m)?m:null;
}
export function registrationDeploymentMarker(trace,phase,candidate){
 assertProbeIdentity(candidate,trace);
 assert(['zero','full','restore'].includes(phase),'DEPLOYMENT_PHASE_HOLD');
 return trace+':'+phase+':'+candidate;
}
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function pinnedTraffic(original,candidate){
 assert(versionId.test(original||'')&&versionId.test(candidate||'')&&candidate!==original,'CANDIDATE_ID_HOLD');
 const base=[{version_id:original,percentage:100}];
 return {base,zero:[...base.map(v=>({...v})),{version_id:candidate,percentage:0}],full:[{version_id:candidate,percentage:100}]};
}
export function registrationTraffic(candidate){return pinnedTraffic(ORIGINAL_VERSION,candidate)}
// No silent success after an ambiguous write. Observe known state, reject unknown
// concurrent deployment, and never blindly retry a POST. The recovery operation
// itself uses the original immutable version, not latest settings.
export async function executePinnedTraffic(port,{original,candidate,initial,trace,beforePromote,wait=pause,attempts=8}){
 const states=pinnedTraffic(original,candidate);
 assertProbeIdentity(candidate,trace);
 assert(Number.isInteger(attempts)&&attempts>=2&&attempts<=12,'READBACK_BOUND_HOLD');
 assert(initial?.id&&trafficEqual(initial.versions,states.base),'BASE_TRAFFIC_HOLD');
 assert(typeof beforePromote==='function','PROMOTE_GATE_HOLD');
 const known=x=>Object.values(states).some(s=>trafficEqual(x?.versions,s));
 async function readBounded(target,previousId,ackId,marker){
   let last;
   for(let i=0;i<attempts;i++){
     try{last=await port.read()}catch{if(i+1<attempts)await wait(1500);continue}
     assert(known(last),'CONCURRENT_TRAFFIC_HOLD');
     if(last.id!==previousId){
       assert(trafficEqual(last.versions,target)&&last.marker===marker&&(!ackId||last.id===ackId),'DEPLOYMENT_OWNERSHIP_HOLD');
       return last;
     }
     if(i+1<attempts)await wait(1500);
   }
   throw Error('DEPLOYMENT_READBACK_HOLD');
 }
 let current=await port.read();
 assert(current.id===initial.id&&trafficEqual(current.versions,states.base),'BASE_DEPLOYMENT_DRIFT');
 let attempted=false,completed=false;
 const owned=new Set([initial.id]);
 let pending=null;
 async function move(target,phase){
   const seen=await port.read();
   assert(seen.id===current.id&&trafficEqual(seen.versions,current.versions),'DEPLOYMENT_LEASE_DRIFT');
   attempted=true;
   const marker=registrationDeploymentMarker(trace,phase,candidate);
   pending={target,previous:seen.id,ack:null,marker};
   try{
     const ack=await port.deploy(target,marker,seen.id);
     assert(typeof ack?.id==='string'&&ack.id,'DEPLOYMENT_ACK_HOLD');
     pending.ack=ack.id;
   }catch{/* request outcome may be unknown; resolve by readback only */}
   current=await readBounded(target,seen.id,pending.ack,marker);
   owned.add(current.id);
   pending=null;
 }
 async function restore(){
   // Resolve a possibly accepted POST before rollback, including a lost ACK.
   if(pending){
     current=await readBounded(pending.target,pending.previous,pending.ack,pending.marker);
     owned.add(current.id);pending=null;
   }
   const live=await port.read();
   assert(known(live)&&owned.has(live.id)&&live.id===current.id,'RESTORE_CONCURRENT_DRIFT_HOLD');
   if(!trafficEqual(live.versions,states.base))await move(states.base,'restore');
   const final=await port.read();
   assert(final.id===current.id&&trafficEqual(final.versions,states.base),'RESTORE_READBACK_HOLD');
   await port.verify(final,original);
   return final;
 }
 try{
   await move(states.zero,'zero');
   await port.verify(current,original);
   await port.verify(current,candidate);
   await beforePromote(candidate,trace);
   await move(states.full,'full');
   await port.verify(current,candidate);
   completed=true;
   return {version:candidate,deployment:current.id,status:'REGISTRATION_RELEASE_READBACK_PASS'};
 }catch{
   if(attempted&&!completed){
     try{const restored=await restore();console.log('REGISTRATION_RESTORE_CONFIRMED',restored.id)}
     catch{throw Error('REGISTRATION_RESTORE_UNCONFIRMED_OPERATOR_ACTION_REQUIRED')}
   }
   throw Error('REGISTRATION_RELEASE_FAILED_NO_SUCCESS_CLAIM');
 }
}
// Preserve the previously reviewed registration contract, including mandatory exact private GET.
export async function executeRegistrationTraffic(port,{candidate,initial,trace,probe,wait=pause,attempts=8}){
 assert(typeof probe==='function','PROBE_PORT_HOLD');
 return executePinnedTraffic(port,{original:ORIGINAL_VERSION,candidate,initial,trace,wait,attempts,
   beforePromote:async(v,t)=>{
     const evidence=await probe(v,t);
     verifyRegistrationProbe(v,t,evidence.httpStatus,evidence.rows);
     console.log('NAMED_REPLAY_VERSION_AND_METHOD_GATE_PASS',v);
   }
 });
}
// Called only by an explicitly authorized, independently reviewed execution step.
export async function runReviewedRegistration({probe,trace}){
 assert(process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music'&&
   process.env.GITHUB_REF==='refs/heads/qa/owner-p0-private-route-preflight-20261211','EXACT_RUN_CONTEXT_HOLD');
 assert(process.env.P0_REGISTRATION_EXECUTION_APPROVED==='true','REVIEWED_EXECUTION_HOLD');
 const p=await prepare();
 const listed=await cf(script+'/versions?per_page=100');
 const versions=Array.isArray(listed)?listed:listed?.items??listed?.versions;
 assert(Array.isArray(versions)&&versions.findIndex(x=>x.id===ORIGINAL_VERSION)>=0&&
   versions.findIndex(x=>x.id===ORIGINAL_VERSION)<99,'ORIGINAL_RESTORE_RETENTION_HOLD');
 const candidate=await reuseStagedRegistration(p);
 assertProbeIdentity(candidate,trace);
 const port={
   read:active,
   async deploy(versions,marker,previousId){
     // Existing Actions log is a durable recovery reference; fixed public IDs only.
     // Never emit arbitrary provider annotations or credentials.
     assert(markerPattern.test(marker)&&versionId.test(previousId),'DEPLOYMENT_INTENT_HOLD');
     console.log('REGISTRATION_DEPLOY_INTENT',JSON.stringify({original:ORIGINAL_VERSION,candidate,previousId,marker,versions}));
     const result=await cf(script+'/deployments',{strategy:'percentage',versions,annotations:{'workers/message':marker}});
     assert(versionId.test(result?.id||''),'DEPLOYMENT_ACK_ID_HOLD');
     console.log('REGISTRATION_DEPLOY_ACK',JSON.stringify({id:result.id,marker}));
     return result;
   },
   async verify(deployment,id){
     const live=await active();
     assert.deepEqual(live,deployment,'DEPLOYMENT_DRIFT');
     assert.ok(sameOpaque(await cf(script+'/schedules'),p.schedules),'SCHEDULE_DRIFT');
     const snap=await snapshot(id);
     const expected=id===ORIGINAL_VERSION?p.original.modules:p.modules;
     assert.deepEqual(inventory(snap.modules),inventory(expected));
     assert.ok(sameOpaque(normalize(snap.bindings),normalize(p.original.bindings)),'BINDING_PARITY_HOLD');
     // Once deployed (including 0%), require the original migration tag and full runtime parity.
     assert.ok(sameOpaque(snap.rt,p.original.rt),'RUNTIME_DRIFT');
     assert.equal(snap.main,id===ORIGINAL_VERSION?p.original.main:NEW_MAIN);
     assert.deepEqual(snap.handlers,id===ORIGINAL_VERSION?p.original.handlers:[...p.original.handlers,REPLAY_EXPORT].sort());
     assert.ok(sameOpaque(snap.defaultHandlers,p.original.defaultHandlers),'DEFAULT_HANDLER_DRIFT');
     assert.deepEqual(await active(),live,'DEPLOYMENT_DRIFT_AFTER_VERIFY');
   }
 };
 return executeRegistrationTraffic(port,{candidate,initial:p.before,trace,probe});
}
// Default CLI remains prepare-only. The actual reviewed workflow must explicitly
// call runReviewedRegistration; no automatic deployment is enabled here.
if(process.argv[1]?.endsWith('owner-follow-p0-registration-release.mjs')){
 assert.equal(process.argv[2],'--prepare-only','NO_ACTIVATION_OR_UPLOAD_ALLOWED');
 const p=await prepare();
 const output=process.env.P0_MODULE_EVAL_INPUT;
 if(output)writeFileSync(output,JSON.stringify({main:NEW_MAIN,modules:p.modules.map(m=>({name:m.name,source:Buffer.from(m.content_base64,'base64').toString('utf8')}))}),{mode:0o600});
}
