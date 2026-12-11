// Approved exact single shared scheduler. No automatic invocation; review and one-shot release required.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,randomBytes} from 'node:crypto';
import {composeGuardedSharedCadence,guardedSharedPins} from './server-guarded-shared-cadence-composition.mjs';
import {verifyDeploymentReadback,trafficEqual,executePinnedTraffic,verifyRegistrationProbe,registrationDeploymentMarker} from './owner-follow-p0-registration-release.mjs';
import {invokeRegistrationProbe} from './owner-follow-p0-registration-runner.mjs';
const plan=JSON.parse(readFileSync('scripts/app511-pinned-release-plan.json','utf8')).plan;
const pins={preview:guardedSharedPins};
const root='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers';
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const canon=v=>Array.isArray(v)?v.map(canon):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canon(v[k])])):v;
const same=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
const hash=x=>createHash('sha256').update(x).digest('hex');
const inventory=ms=>ms.map(m=>({name:m.name,sha256:hash(Buffer.from(m.content_base64,'base64')),type:m.content_type??null})).sort((a,b)=>a.name.localeCompare(b.name));
const normalize=bs=>bs.map(b=>{const c={...b};if(c.type==='d1'){const ids=[c.id,c.database_id,c.uuid].filter(x=>x!==undefined);assert(ids.length&&ids.every(x=>x===ids[0]),'BINDING_ID_HOLD');delete c.database_id;delete c.uuid;c.id=ids[0];}if(c.type==='plain_text'&&c.value!==undefined){assert(c.text===undefined||c.text===c.value,'BINDING_VALUE_HOLD');c.text=c.value;delete c.value;}return canon(c)}).sort((a,b)=>a.name.localeCompare(b.name));
const safeRuntime=(original,candidate)=>{const {migration_tag:a,...x}=original;const {migration_tag:b,...y}=candidate;return same(x,y)&&(!Object.hasOwn(candidate,'migration_tag')||a===b)};
const token=process.env.CLOUDFLARE_API_TOKEN;
async function cf(path,body){
 assert(!body||path==='/workers/soridraw-explore-preview/versions?deploy=false'||path==='/scripts/soridraw-explore-preview/deployments','WRITE_SCOPE_HOLD');
 assert(token,'EXISTING_AUTH_MISSING');
 const response=await fetch(root+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(45000),...(body?{body:JSON.stringify(body)}:{})});
 const j=await response.json().catch(()=>null);
 assert(response.ok&&j?.success===true,'CF_HTTP_'+response.status+'_'+JSON.stringify(j?.errors?.map(e=>e.code)||[]));
 return j.result;
}
function target(environment){
 const p=plan[environment],pin=pins[environment];assert(environment==='preview'&&p?.worker==='soridraw-explore-preview'&&pin&&Object.hasOwn(pins,environment),'ENVIRONMENT_HOLD');
 const script='/scripts/'+p.worker,versions='/workers/'+p.worker+'/versions';
 async function active(){
   const row=(await cf(script+'/deployments?per_page=1')).deployments[0];
   assert(uuid.test(row?.id||''),'DEPLOYMENT_ID_HOLD');
   return verifyDeploymentReadback(row,await cf(script+'/deployments/'+row.id));
 }
 async function snapshot(id){
   const [m,b]=await Promise.all([cf(script+'/versions/'+id),cf(versions+'/'+id+'?include=modules')]);
   assert(m.id===id&&b.id===id,'SNAPSHOT_ID_HOLD');
   const bindings=m.resources.bindings,rt=m.resources.script_runtime,modules=b.modules,meta=m.resources.script;
   assert(Array.isArray(bindings)&&Array.isArray(modules)&&rt&&meta,'SNAPSHOT_SHAPE_HOLD');
   assert(new Set(bindings.map(x=>x.name)).size===bindings.length&&new Set(modules.map(x=>x.name)).size===modules.length,'SNAPSHOT_DUPLICATE_HOLD');
   return {bindings,rt,modules,main:b.main_module,handlers:meta.named_handlers,defaultHandlers:meta.handlers};
 }
 return {environment,p,pin,script,versions,active,snapshot};
}
async function prepare(t){
 const {environment,p,pin,script,active,snapshot}=t;
 const before=await active();
 assert(trafficEqual(before.versions,[{version_id:pin.version,percentage:100}]),'ACTIVE_VERSION_DRIFT');
 if(pin.deployment)assert(before.id===pin.deployment,'ACTIVE_DEPLOYMENT_DRIFT');
 const original=await snapshot(pin.version);
 assert(original.main===pin.main,'MAIN_SELECTION_HOLD');
 const composed=composeGuardedSharedCadence({environment,version:pin.version,deployment:before.id,main:original.main,modules:original.modules});
 assert(original.modules.length===16&&original.bindings.length===45,'GRAPH_SIZE_HOLD');
 assert(Array.isArray(original.handlers)&&original.handlers.some(x=>(typeof x==='string'?x:x?.name||x?.entrypoint)==='OwnerFollowReplayEntrypoint607'),'NAMED_HANDLER_HOLD');
 assert(original.modules.every(m=>typeof m.content_type==='string'&&m.content_type.length>0),'MODULE_TYPE_HOLD');
 assert(same(original.modules.map(m=>[m.name,m.content_type]),composed.modules.map(m=>[m.name,m.content_type])),'MODULE_TYPE_DRIFT');
 assert(original.bindings.length===p.inheritedBindings,'BINDING_COUNT_HOLD');
 assert(same(original.bindings.map(b=>b.name).sort(),p.proposedBindings.filter(b=>b.type==='inherit').map(b=>b.name).sort()),'BINDING_NAME_HOLD');
 assert(same(normalize((await cf(script+'/settings')).bindings),normalize(original.bindings)),'LIVE_SETTINGS_BINDING_DRIFT');
 assert(original.rt.compatibility_date===p.compatibilityDate&&same(original.rt.compatibility_flags??[],p.compatibilityFlags),'COMPATIBILITY_DRIFT');
 const schedules=await cf(script+'/schedules');
 const crons=(Array.isArray(schedules)?schedules:schedules?.schedules||[]).map(s=>typeof s==='string'?s:s.cron).sort();
 assert(same(crons,[...p.schedules].sort()),'SCHEDULE_DRIFT');
 const listed=await cf(script+'/versions?per_page=100');
 const rows=Array.isArray(listed)?listed:listed?.items??listed?.versions;
 assert(Array.isArray(rows)&&rows.findIndex(x=>x.id===pin.version)>=0&&rows.findIndex(x=>x.id===pin.version)<99,'ORIGINAL_RESTORE_RETENTION_HOLD');
 assert(same(await active(),before),'ACTIVE_DRIFT');
 console.log('GUARDED_EXACT_ACTIVE_COMPOSITION_PASS',JSON.stringify({environment,original:pin.version,deployment:before.id,main:original.main,modules:original.modules.length,bindings:original.bindings.length,changedModule:composed.changedModule,changedHash:composed.changedHash,cronCount:crons.length}));
 return {...t,before,original,composed,schedules};
}
async function verifyOriginal(t){assert(same(await t.active(),t.before),'ACTIVE_DRIFT');assert(same(await cf(t.script+'/schedules'),t.schedules),'SCHEDULE_DRIFT')}

async function verifySnapshot(t,id,deployed){
 assert(id===t.pin.version||id===t.pin.candidate,'SNAPSHOT_SCOPE_HOLD');
 const c=await t.snapshot(id);
 const expected=id===t.pin.version?t.original.modules:t.composed.modules;
 assert(c.main===t.original.main&&same(inventory(c.modules),inventory(expected)),'MODULE_OR_MAIN_DRIFT');
 assert(same(normalize(c.bindings),normalize(t.original.bindings)),'BINDING_PARITY_HOLD');
 // Omission is permitted only for these exact inactive candidates; deployed metadata must be exact.
 assert(deployed?same(c.rt,t.original.rt):id===t.pin.candidate&&safeRuntime(t.original.rt,c.rt),'RUNTIME_OR_MIGRATION_DRIFT');
 assert(same(c.handlers,t.original.handlers)&&same(c.defaultHandlers,t.original.defaultHandlers),'HANDLER_DRIFT');
}

async function verifyLive(t,deployment,id){
 const live=await t.active();
 assert(same(live,deployment),'DEPLOYMENT_DRIFT');
 assert(same(await cf(t.script+'/schedules'),t.schedules),'SCHEDULE_DRIFT');
 await verifySnapshot(t,id,true);
 assert(same(await t.active(),live),'DEPLOYMENT_DRIFT_AFTER_VERIFY');
}
async function activate(t){
 await verifyOriginal(t);
 await verifySnapshot(t,t.pin.candidate,false);
 await verifyOriginal(t);
 const trace='p0-registration-'+process.env.GITHUB_RUN_ID+'-'+process.env.GITHUB_RUN_ATTEMPT+'-'+randomBytes(16).toString('hex');
 const candidate=t.pin.candidate,original=t.pin.version;
 const port={
   read:t.active,
   async deploy(versions,marker,previousId){
     assert(uuid.test(previousId)&&['zero','full','restore'].some(phase=>marker===registrationDeploymentMarker(trace,phase,candidate)),'DEPLOYMENT_INTENT_HOLD');
     console.log('GUARDED_DEPLOY_INTENT',JSON.stringify({environment:t.environment,original,candidate,previousId,marker,versions}));
     const ack=await cf(t.script+'/deployments',{strategy:'percentage',versions,annotations:{'workers/message':marker}});
     assert(uuid.test(ack?.id||''),'DEPLOYMENT_ACK_ID_HOLD');
     console.log('GUARDED_DEPLOY_ACK',JSON.stringify({environment:t.environment,id:ack.id,marker}));
     return ack;
   },
   verify:(deployment,id)=>verifyLive(t,deployment,id)
 };
 const result=await executePinnedTraffic(port,{original,candidate,initial:t.before,trace,
   beforePromote:async(v,tr)=>{
     assert(t.environment==='preview'&&v===t.pin.candidate,'ENVIRONMENT_HOLD');
     const evidence=await invokeRegistrationProbe(v,tr,{wrangler:process.env.P0_WRANGLER_PATH});
     verifyRegistrationProbe(v,tr,evidence.httpStatus,evidence.rows);
     console.log('GUARDED_NAMED_METHOD_GATE_PASS',v);
   }
 });
 const live=await t.active();
 assert(live.id===result.deployment&&trafficEqual(live.versions,[{version_id:candidate,percentage:100}]),'FINAL_TRAFFIC_HOLD');
 console.log('GUARDED_ACTUAL_RELEASE_PASS',JSON.stringify({environment:t.environment,version:candidate,deployment:live.id}));
 return live;
}
// Exactly one immutable inactive upload. No retry on uncertain response.
async function stage(t){
 await verifyOriginal(t);
 console.log('GUARDED_INACTIVE_UPLOAD_INTENT',JSON.stringify({worker:t.p.worker,original:t.pin.version,deployment:t.before.id,core:t.composed.changedHash}));
 const u=await cf(t.versions+'?deploy=false',{main_module:t.original.main,compatibility_date:t.original.rt.compatibility_date,compatibility_flags:t.original.rt.compatibility_flags??[],bindings:t.original.bindings.map(b=>({name:b.name,type:'inherit',version_id:t.pin.version})),modules:t.composed.modules,annotations:{'workers/message':'Approved guarded first-window cadence only; inactive stage'}});
 assert(uuid.test(u?.id||'')&&u.id!==t.pin.version,'STAGED_ID_HOLD');
 // Pin the returned ID within this execution; no operator-supplied arbitrary version.
 const staged={...t,pin:Object.freeze({...t.pin,candidate:u.id})};
 console.log('GUARDED_INACTIVE_CANDIDATE_ID',JSON.stringify({version:u.id,original:t.pin.version,deployment:t.before.id}));
 await verifySnapshot(staged,u.id,false);
 await verifyOriginal(staged);
 console.log('GUARDED_INACTIVE_STAGE_PASS',u.id);
 return staged;
}

if(process.argv[1]?.endsWith('lead1-guarded-shared-release.mjs')){
 assert(process.argv[2]==='--stage-and-activate','EXACT_ACTIVATION_MODE_HOLD');
 assert(process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music'&&process.env.GITHUB_REF==='refs/heads/qa/lead1-guarded-shared-release-20261212'&&process.env.GITHUB_RUN_ATTEMPT==='1','EXACT_RUN_CONTEXT_HOLD');
 assert(process.env.GUARDED_SHARED_RELEASE_APPROVED==='7626574351','SCOPED_APPROVAL_HOLD');
 assert(/^\d+$/.test(process.env.GITHUB_RUN_ID||'')&&typeof process.env.P0_WRANGLER_PATH==='string'&&process.env.P0_WRANGLER_PATH.startsWith('/'),'RUNNER_PRECONDITION_HOLD');
 const prepared=await prepare(target('preview'));
 const staged=await stage(prepared);
 await activate(staged);
}
