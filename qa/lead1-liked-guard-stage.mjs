// Standalone 466 connection to the existing dual release path. Inert pending new exact approval; no workflow or traffic entrypoint.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,randomBytes} from 'node:crypto';
import {patchCuratedWriterAuthority466} from './server-466-canonical-writer-count-authority.mjs';
import {spawnSync} from 'node:child_process';
import {verifyDeploymentReadback,trafficEqual,executePinnedTraffic,verifyRegistrationProbe,registrationDeploymentMarker} from './owner-follow-p0-registration-release.mjs';
import {invokeRegistrationProbe} from './owner-follow-p0-registration-runner.mjs';
const plan=JSON.parse(readFileSync('scripts/app511-pinned-release-plan.json','utf8')).plan;
const pins=Object.freeze({
 preview:{version:'8e3295fe-a71d-4896-b1ae-d19d329da232',deployment:'29106e95-6c17-4cc7-829f-ef0d7667d3c2',main:'owner-follow-replay-registration-p0.mjs',core:'preview-entry.mjs',base:'0aa1931f59e7a7182d2b3ed49f546e00172cdad2c0213361c32b013bd366331f',hash:'d6f0a4e66979db77cb17c344a375bd5af8dfd1787c1235b23de7500d0454f708'},
 production:{version:'aa4468a9-c7e2-42bd-b557-c7864f71ad62',deployment:'313dc6a1-a95f-4a52-9efc-e77335757f84',main:'entry.mjs',core:'production-main.mjs',base:'1d2030c568778638f107098fb22091b6b8568707c93bce40e7c7b7f1f384b61f',hash:'5381398c2155ae9c4b160a6fbfbe31234ff9a7174d4b3af1064cc1e85fefc6c3'}
});
// Director approval #7636342309: inactive stage only; exact one-shot trigger required.
const STAGE_APPROVAL='director-7636342309-stage-only';
const PREVIEW_ROOT_HASH='6cc65b643c58cfc6b94f9dd0ad5bacbec269ee3ff7197b51af535f1dda901824';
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
 assert(STAGE_APPROVAL!==null,'NEW_466_APPROVAL_HOLD');
 // This preparation exposes no traffic POST, even if a later stage-only approval is filled.
 assert(!body||['/workers/soridraw-explore-preview/versions?deploy=false','/workers/soridraw-explore-api/versions?deploy=false'].includes(path),'466_STAGE_ONLY_WRITE_SCOPE_HOLD');
 assert(token,'EXISTING_AUTH_MISSING');
 const response=await fetch(root+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(45000),...(body?{body:JSON.stringify(body)}:{})});
 const j=await response.json().catch(()=>null);
 assert(response.ok&&j?.success===true,'CF_HTTP_'+response.status+'_'+JSON.stringify(j?.errors?.map(e=>e.code)||[]));
 return j.result;
}
function target(environment){
 const p=plan[environment],pin=pins[environment];assert(p&&pin&&Object.hasOwn(pins,environment),'ENVIRONMENT_HOLD');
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
function compose466(environment,original,pin,p){
 const expected=new Map(p.originalModules.map(m=>[m.name,m.sha256]));
 assert(expected.has(pin.core),'CORE_ID_HOLD');
 expected.set(pin.core,pin.base);
 if(environment==='preview')expected.set(pin.main,PREVIEW_ROOT_HASH);
 const before=inventory(original.modules);
 assert(before.length===(environment==='preview'?16:15)&&before.length===expected.size&&
   before.every(m=>expected.get(m.name)===m.sha256&&typeof m.type==='string'&&m.type.length>0),'ORIGINAL_GRAPH_DRIFT_HOLD');
 assert(original.modules.every(m=>typeof m.content_base64==='string'&&Buffer.from(m.content_base64,'base64').toString('base64')===m.content_base64),'MODULE_ENCODING_HOLD');
 const modules=original.modules.map(m=>{
   if(m.name!==pin.core)return m;
   const candidate=patchCuratedWriterAuthority466(Buffer.from(m.content_base64,'base64'),{environment,combinePreview:false});
   assert(candidate.hash===pin.hash&&hash(candidate.bytes)===pin.hash,'466_EXACT_CORE_HOLD');
   const checked=spawnSync(process.execPath,['--input-type=module','--check'],{input:candidate.bytes,encoding:'utf8',maxBuffer:1024*1024});
   assert(checked.status===0&&!checked.error,'466_CORE_SYNTAX_HOLD');
   return {...m,content_base64:candidate.bytes.toString('base64')};
 });
 const after=inventory(modules);
 assert(after.length===before.length&&after.every((m,i)=>m.name===before[i].name&&m.type===before[i].type&&
   m.sha256===(m.name===pin.core?pin.hash:before[i].sha256)),'COMPANION_DRIFT_HOLD');
 return {main:original.main,modules,changedModule:pin.core,changedHash:pin.hash};
}
async function verifyRetention(t){
 const listed=await cf(t.script+'/versions?per_page=100');
 const rows=Array.isArray(listed)?listed:listed?.items??listed?.versions;
 assert(Array.isArray(rows)&&rows.findIndex(x=>x.id===t.pin.version)>=0&&rows.findIndex(x=>x.id===t.pin.version)<99,'ORIGINAL_RESTORE_RETENTION_HOLD');
}
async function prepare(t){
 const {environment,p,pin,script,active,snapshot}=t;
 const before=await active();
 assert(trafficEqual(before.versions,[{version_id:pin.version,percentage:100}]),'ACTIVE_VERSION_DRIFT');
 assert(before.id===pin.deployment,'ACTIVE_DEPLOYMENT_DRIFT');
 const original=await snapshot(pin.version);
 assert(original.main===pin.main,'MAIN_SELECTION_HOLD');
 const composed=compose466(environment,original,pin,p);
 assert(environment!=='preview'||(Array.isArray(original.handlers)&&original.handlers.some(x=>(typeof x==='string'?x:x?.name||x?.entrypoint)==='OwnerFollowReplayEntrypoint607')),'NAMED_HANDLER_HOLD');
 assert(original.bindings.length===p.inheritedBindings,'BINDING_COUNT_HOLD');
 assert(same(original.bindings.map(b=>b.name).sort(),p.proposedBindings.filter(b=>b.type==='inherit').map(b=>b.name).sort()),'BINDING_NAME_HOLD');
 assert(same(normalize((await cf(script+'/settings')).bindings),normalize(original.bindings)),'LIVE_SETTINGS_BINDING_DRIFT');
 assert(original.rt.compatibility_date===p.compatibilityDate&&same(original.rt.compatibility_flags??[],p.compatibilityFlags),'COMPATIBILITY_DRIFT');
 const schedules=await cf(script+'/schedules');
 const crons=(Array.isArray(schedules)?schedules:schedules?.schedules||[]).map(s=>typeof s==='string'?s:s.cron).sort();
 assert(same(crons,[...p.schedules].sort()),'SCHEDULE_DRIFT');
 await verifyRetention(t);
 assert(same(await active(),before),'ACTIVE_DRIFT');
 console.log('466_EXACT_ACTIVE_COMPOSITION_PASS',JSON.stringify({environment,original:pin.version,deployment:before.id,main:original.main,modules:original.modules.length,bindings:original.bindings.length,changedModule:composed.changedModule,changedHash:composed.changedHash,cronCount:crons.length}));
 return {...t,before,original,composed,schedules};
}
async function verifyOriginal(t){assert(same(await t.active(),t.before),'ACTIVE_DRIFT');assert(same(await cf(t.script+'/schedules'),t.schedules),'SCHEDULE_DRIFT');await verifyRetention(t);assert(same(normalize((await cf(t.script+'/settings')).bindings),normalize(t.original.bindings)),'LIVE_SETTINGS_BINDING_DRIFT');assert(same(await t.active(),t.before),'ACTIVE_DRIFT')}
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
async function stage(t){
 await verifyOriginal(t);
 console.log('466_INACTIVE_UPLOAD_INTENT',JSON.stringify({worker:t.p.worker,original:t.pin.version,deployment:t.before.id,core:t.composed.changedHash}));
 const u=await cf(t.versions+'?deploy=false',{main_module:t.original.main,compatibility_date:t.original.rt.compatibility_date,compatibility_flags:t.original.rt.compatibility_flags??[],bindings:t.original.bindings.map(b=>({name:b.name,type:'inherit',version_id:t.pin.version})),modules:t.composed.modules,annotations:{'workers/message':'Standalone 466 preventive correction; inactive stage only'}});
 assert(uuid.test(u?.id||'')&&u.id!==t.pin.version,'STAGED_ID_HOLD');
 // Pin the returned ID within this execution; no operator-supplied arbitrary version.
 const staged={...t,pin:Object.freeze({...t.pin,candidate:u.id})};
 console.log('466_INACTIVE_CANDIDATE_ID',JSON.stringify({version:u.id,original:t.pin.version,deployment:t.before.id}));
 await verifySnapshot(staged,u.id,false);
 await verifyOriginal(staged);
 console.log('466_INACTIVE_STAGE_PASS',u.id);
 return staged;
}
async function reuse(t){
 await verifyOriginal(t);
 await verifySnapshot(t,t.pin.candidate,false);
 await verifyOriginal(t);
 console.log('466_EXACT_STAGED_REUSE_PASS',JSON.stringify({environment:t.environment,version:t.pin.candidate,original:t.pin.version,deployment:t.before.id}));
}
async function verifyLive(t,deployment,id){
 const live=await t.active();
 assert(same(live,deployment),'DEPLOYMENT_DRIFT');
 assert(same(await cf(t.script+'/schedules'),t.schedules),'SCHEDULE_DRIFT');
 await verifySnapshot(t,id,true);
 assert(same(await t.active(),live),'DEPLOYMENT_DRIFT_AFTER_VERIFY');
}
async function activate(t){
 await reuse(t);
 const trace='p0-registration-'+process.env.GITHUB_RUN_ID+'-'+process.env.GITHUB_RUN_ATTEMPT+'-'+randomBytes(16).toString('hex');
 const candidate=t.pin.candidate,original=t.pin.version;
 const port={
   read:t.active,
   async deploy(versions,marker,previousId){
     assert(uuid.test(previousId)&&['zero','full','restore'].some(phase=>marker===registrationDeploymentMarker(trace,phase,candidate)),'DEPLOYMENT_INTENT_HOLD');
     console.log('466_DEPLOY_INTENT',JSON.stringify({environment:t.environment,original,candidate,previousId,marker,versions}));
     const ack=await cf(t.script+'/deployments',{strategy:'percentage',versions,annotations:{'workers/message':marker}});
     assert(uuid.test(ack?.id||''),'DEPLOYMENT_ACK_ID_HOLD');
     console.log('466_DEPLOY_ACK',JSON.stringify({environment:t.environment,id:ack.id,marker}));
     return ack;
   },
   verify:(deployment,id)=>verifyLive(t,deployment,id)
 };
 const result=await executePinnedTraffic(port,{original,candidate,initial:t.before,trace,
   beforePromote:async(v,tr)=>{
     if(t.environment==='preview'){
       const evidence=await invokeRegistrationProbe(v,tr,{wrangler:process.env.P0_WRANGLER_PATH});
       verifyRegistrationProbe(v,tr,evidence.httpStatus,evidence.rows);
       console.log('466_PREVIEW_REGISTRATION_PRESERVED_PASS',v);
     }else{
       assert(t.environment==='production'&&v===t.pin.candidate,'ENVIRONMENT_HOLD');
       console.log('466_PRODUCTION_ZERO_METADATA_PASS; no live business request');
     }
   }
 });
 const live=await t.active();
 assert(live.id===result.deployment&&trafficEqual(live.versions,[{version_id:candidate,percentage:100}]),'FINAL_TRAFFIC_HOLD');
 console.log('466_ACTUAL_RELEASE_PASS',JSON.stringify({environment:t.environment,version:candidate,deployment:live.id}));
 return live;
}
// Activation/restore requires its own reviewed allowlist and approval; no invocation here.
// On partial stage failure report only confirmed candidate IDs; never retry unknown POST.
// Existing per-target activation helper is retained uncalled for later separately approved reuse.
async function stageOnly(){
 assert(STAGE_APPROVAL!==null&&process.env.SORIDRAW_466_STAGE_APPROVED===STAGE_APPROVAL,'NEW_466_APPROVAL_HOLD');
 assert(process.argv[2]==='--stage-only'&&process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music'&&
   process.env.GITHUB_REF==='refs/heads/qa/server-p0-callback-log-20261211'&&process.env.GITHUB_RUN_ATTEMPT==='1','EXACT_STAGE_CONTEXT_HOLD');
 const a=await prepare(target('preview')),b=await prepare(target('production'));
 const stagedA=await stage(a);
 const stagedB=await stage(b);
 await reuse(stagedA);await reuse(stagedB);
 console.log('466_BOTH_INACTIVE_STAGE_READBACK_PASS');
}
if(process.argv[1]?.endsWith('lead1-liked-guard-stage.mjs')){
 await stageOnly();
}
