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
async function active(){const x=(await cf(script+'/deployments?per_page=1')).deployments[0];assert(x?.id&&Array.isArray(x.versions));return {id:x.id,versions:x.versions.map(v=>({version_id:v.version_id,percentage:Number(v.percentage)}))}}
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
// Exposed for reviewed executor only. No traffic change here, even on failure.
export async function stageRegistration(p){
 assert.deepEqual(await active(),p.before,'ACTIVE_DRIFT_BEFORE_UPLOAD');
 const uploaded=await cf(version+'?deploy=false',{main_module:NEW_MAIN,compatibility_date:p.original.rt.compatibility_date,compatibility_flags:p.original.rt.compatibility_flags??[],bindings:p.original.bindings.map(b=>({name:b.name,type:'inherit',version_id:ORIGINAL_VERSION})),modules:p.modules,annotations:{'workers/message':'P0 private replay entry registration only'}});
 assert(uploaded.id&&uploaded.id!==ORIGINAL_VERSION);
 console.log('INACTIVE_CANDIDATE_ID',uploaded.id);
 const staged=await snapshot(uploaded.id);
 assert.equal(staged.main,NEW_MAIN);assert.deepEqual(inventory(staged.modules),inventory(p.modules));
 assert.ok(sameOpaque(normalize(staged.bindings),normalize(p.original.bindings)),'BINDING_PARITY_HOLD');
 assert.ok(sameOpaque(staged.rt,p.original.rt),'RUNTIME_OR_MIGRATION_DRIFT');
 assert.deepEqual(canonical(staged.defaultHandlers),canonical(p.original.defaultHandlers));
 assert.deepEqual(staged.handlers,[...p.original.handlers,REPLAY_EXPORT].sort(),'PROVIDER_NAMED_REGISTRATION_HOLD');
 assert.deepEqual(await active(),p.before);assert.deepEqual(await cf(script+'/schedules'),p.schedules);
 return uploaded.id;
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
// The separate reviewed activation executor must perform 0% version-specific
// guarded GET, verify actual candidate identity and restore on any failure.
// No deploy endpoint calls are present in this adapter.
if(process.argv[1]?.endsWith('owner-follow-p0-registration-release.mjs')){
 assert.equal(process.argv[2],'--prepare-only','NO_ACTIVATION_OR_UPLOAD_ALLOWED');
 const p=await prepare();
 const output=process.env.P0_MODULE_EVAL_INPUT;
 if(output)writeFileSync(output,JSON.stringify({main:NEW_MAIN,modules:p.modules.map(m=>({name:m.name,source:Buffer.from(m.content_base64,'base64').toString('utf8')}))}),{mode:0o600});
}
