// Only approved 355/091 graph; reuse exact staged versions. No upload or data repair.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,randomBytes} from 'node:crypto';
import {composePinnedLikes} from './lead2-like-pinned-composition.mjs';
import {verifyDeploymentReadback,trafficEqual,executePinnedTraffic,verifyRegistrationProbe,registrationDeploymentMarker} from './owner-follow-p0-registration-release.mjs';
import {invokeRegistrationProbe} from './owner-follow-p0-registration-runner.mjs';
const plan=JSON.parse(readFileSync('scripts/app511-pinned-release-plan.json','utf8')).plan;
const pins={preview:{version:'5391ba11-ce71-41e3-a28c-08e092f4812a',deployment:'4a2575bd-7c0d-48aa-aceb-fda4233b8de9',candidate:'8e3295fe-a71d-4896-b1ae-d19d329da232',main:'owner-follow-replay-registration-p0.mjs'},production:{version:'b19828b2-e6d4-4b70-8b5b-2afe2bccfc32',deployment:'5f39b4b8-318f-4594-bb2e-6197e85a2e82',candidate:'aa4468a9-c7e2-42bd-b557-c7864f71ad62',main:'entry.mjs'}};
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
async function prepare(t){
 const {environment,p,pin,script,active,snapshot}=t;
 const before=await active();
 assert(trafficEqual(before.versions,[{version_id:pin.version,percentage:100}]),'ACTIVE_VERSION_DRIFT');
 assert(before.id===pin.deployment,'ACTIVE_DEPLOYMENT_DRIFT');
 const original=await snapshot(pin.version);
 assert(original.main===pin.main,'MAIN_SELECTION_HOLD');
 const composed=composePinnedLikes({environment,main:original.main,modules:original.modules});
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
 console.log('LIKES_EXACT_ACTIVE_COMPOSITION_PASS',JSON.stringify({environment,original:pin.version,deployment:before.id,main:original.main,modules:original.modules.length,bindings:original.bindings.length,changedModule:composed.changedModule,changedHash:composed.changedHash,cronCount:crons.length}));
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
async function reuse(t){
 await verifyOriginal(t);
 await verifySnapshot(t,t.pin.candidate,false);
 await verifyOriginal(t);
 console.log('LIKES_EXACT_STAGED_REUSE_PASS',JSON.stringify({environment:t.environment,version:t.pin.candidate,original:t.pin.version,deployment:t.before.id}));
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
     console.log('LIKES_DEPLOY_INTENT',JSON.stringify({environment:t.environment,original,candidate,previousId,marker,versions}));
     const ack=await cf(t.script+'/deployments',{strategy:'percentage',versions,annotations:{'workers/message':marker}});
     assert(uuid.test(ack?.id||''),'DEPLOYMENT_ACK_ID_HOLD');
     console.log('LIKES_DEPLOY_ACK',JSON.stringify({environment:t.environment,id:ack.id,marker}));
     return ack;
   },
   verify:(deployment,id)=>verifyLive(t,deployment,id)
 };
 const result=await executePinnedTraffic(port,{original,candidate,initial:t.before,trace,
   beforePromote:async(v,tr)=>{
     if(t.environment==='preview'){
       const evidence=await invokeRegistrationProbe(v,tr,{wrangler:process.env.P0_WRANGLER_PATH});
       verifyRegistrationProbe(v,tr,evidence.httpStatus,evidence.rows);
       console.log('LIKES_PREVIEW_REGISTRATION_PRESERVED_PASS',v);
     }else{
       assert(t.environment==='production'&&v===t.pin.candidate,'ENVIRONMENT_HOLD');
       console.log('LIKES_PRODUCTION_ZERO_METADATA_PASS; no live business request');
     }
   }
 });
 const live=await t.active();
 assert(live.id===result.deployment&&trafficEqual(live.versions,[{version_id:candidate,percentage:100}]),'FINAL_TRAFFIC_HOLD');
 console.log('LIKES_ACTUAL_RELEASE_PASS',JSON.stringify({environment:t.environment,version:candidate,deployment:live.id}));
 return live;
}
if(process.argv[1]?.endsWith('lead1-liked-guard-stage.mjs')){
 assert(process.argv[2]==='--activate-staged','EXACT_ACTIVATION_MODE_HOLD');
 assert(process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music'&&process.env.GITHUB_REF==='refs/heads/qa/owner-p0-private-route-preflight-20261211','EXACT_RUN_CONTEXT_HOLD');
 assert(process.env.P0_LIKES_ACTIVATION_APPROVED==='true','ACTIVATION_APPROVAL_HOLD');
 const a=await prepare(target('preview')),b=await prepare(target('production'));
 // Both exact staged candidates checked before any traffic POST.
 await reuse(a);await reuse(b);
 const preview=await activate(a);
 // Never change production unless PREVIEW verified and still exact active.
 await verifyLive(a,preview,a.pin.candidate);
 await verifyOriginal(b);
 const production=await activate(b);
 await verifyLive(a,preview,a.pin.candidate);
 await verifyLive(b,production,b.pin.candidate);
 console.log('LIKES_BOTH_ACTUAL_RELEASE_PASS');
}
