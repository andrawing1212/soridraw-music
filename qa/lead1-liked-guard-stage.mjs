// SERVER-1: current main #1892 stage-only adapter. Inert, no activation entrypoint.
// Based on b7cab08ed stage-only adapter; no workflow changes. Existing originals are the active 466 versions, not the pre-466 versions.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {stageOffline} from './server-466-like-count-stage-offline.mjs';
import {ACTIVE_466_PROFILES} from './server-466-like-count-stage-pins.mjs';
import {verifyDeploymentReadback,trafficEqual} from './owner-follow-p0-registration-release.mjs';
const plan=JSON.parse(readFileSync('scripts/app511-pinned-release-plan.json','utf8')).plan;
const pins=Object.freeze({
 preview:Object.freeze({output:'73b4aaab2ee73c026739edd970508cdffca610ae6c115050574d99293439773e',inputInventory:'cddac65b9e6c185b8ea0611c1ae3ab7267628dd827222d83fefc0003f3269fb0',outputInventory:'628300eb0f24c6cf090d3daa5c1f8d0def94dc0bbb6c359a9e55a68cebd86a1d'}),
 production:Object.freeze({output:'4155a8afc7dba4293faa3c40f9e35aba382add0f391374214a8288c09e62e4ed',inputInventory:'758b898f48f6c9ec7c9aa5fc15a69d872adfaa941b7894c96468c3e1d0a0320c',outputInventory:'0634f388aea960f2a992f84ab2fbdd8cd005e1127e1471c4251e7892345663fd'})
});
const sourcePins=Object.freeze({
 "qa/server-466-like-count-composition.mjs": "7fdd381a6d623b85aceb061ab548fb4973cb1068",
 "qa/server-curated-like-count-466.mjs": "ce66c7e8c6f05717afedbdc4f1b197b1c3402d20",
 "qa/verify-server-466-like-count-composition.mjs": "fc5c336569d774ee4b069745e41e34a20f0a0ae9",
 "qa/server-466-like-count-stage-pins.mjs": "f8956cec91263e8bb4ce1060decff0cf4a5aea77",
 "qa/server-466-like-count-stage-offline.mjs": "778db32a5ee97603ed2b349db4b72a152caaaedd",
 "qa/server-466-like-count-stage-manifest.template.json": "26c2114304cd0ddf33c1b30d06ebccc41b6ead98",
 "scripts/app511-pinned-release-plan.json": "a13c9ee66154c75f7997958964841d942eb25f8d"
});
const recoveryPins=Object.freeze([
 {
  "path": "server-source/recovery/explore-active-20261212/466-reconstruction/server-416-overflow-retry-composition.mjs",
  "gitBlobSha1": "42c3a73a9b7113c2342b758cf9816ab47817b777"
 },
 {
  "path": "server-source/recovery/explore-active-20261212/466-reconstruction/server-448-callback-identity-composition.mjs",
  "gitBlobSha1": "c380cb0a1ef2a7fba3529ea34bb3f2dee53c1ddc"
 },
 {
  "path": "server-source/recovery/explore-active-20261212/466-reconstruction/server-448-combined-curated-retry-composition.mjs",
  "gitBlobSha1": "e4f001d7305e66c232b74f42ff95ca69de696b88"
 },
 {
  "path": "server-source/recovery/explore-active-20261212/466-reconstruction/server-448-serialized-retry-composition.mjs",
  "gitBlobSha1": "0b9b63264573b4bd2f7de427f06f36b60436612d"
 },
 {
  "path": "server-source/recovery/explore-active-20261212/466-reconstruction/server-466-canonical-writer-count-authority.mjs",
  "gitBlobSha1": "ec951d11ef51404b3011836b14443638be8d18c0"
 },
 {
  "path": "server-source/recovery/explore-active-20261212/466-reconstruction/server-active-curated-count-composition.mjs",
  "gitBlobSha1": "5bb31f85021f1ad815bbfd4445b1cae749c0cb48"
 }
]);
// Deliberately unfilled. A separately approved, reviewed exact source/one-shot trigger is required.
const STAGE_APPROVAL='director-7725743516-stage-only';
const root='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers';
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const canon=v=>Array.isArray(v)?v.map(canon):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canon(v[k])])):v;
const same=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
const hash=x=>createHash('sha256').update(x).digest('hex');
const sortName=(a,b)=>a.name<b.name?-1:a.name>b.name?1:0;
const inventory=ms=>ms.map(m=>({name:m.name,sha256:hash(Buffer.from(m.content_base64,'base64')),type:m.content_type??null})).sort(sortName);
const inventoryHash=ms=>hash(JSON.stringify(inventory(ms).map(({name,sha256})=>({name,sha256}))));
function checkSourcePins(){
 for(const [path,pin] of Object.entries(sourcePins)){
   const b=readFileSync(path);
   const actual=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
   assert(actual===pin,'STAGE_SOURCE_PIN_HOLD');
 }
}
function validModules(ms){
 assert(Array.isArray(ms)&&ms.length>0&&ms.every(m=>typeof m.name==='string'&&m.content_type==='application/javascript+module'&&typeof m.content_base64==='string'&&m.content_base64.length>0&&Buffer.from(m.content_base64,'base64').toString('base64')===m.content_base64),'MODULE_ENCODING_OR_TYPE_HOLD');
}
function checkFlags(bindings){
 for(const name of ['SORIDRAW_CURATED_SHARED_V466','SORIDRAW_CURATED_ALL_WRITERS_READY466']){
   const b=normalize(bindings).find(x=>x.name===name);
   assert(b?.type==='plain_text'&&['0','1'].includes(b.text),'CURATED_FLAG_METADATA_HOLD');
 }
}
const normalize=bs=>bs.map(b=>{const c={...b};if(c.type==='d1'){const ids=[c.id,c.database_id,c.uuid].filter(x=>x!==undefined);assert(ids.length&&ids.every(x=>x===ids[0]),'BINDING_ID_HOLD');delete c.database_id;delete c.uuid;c.id=ids[0];}if(c.type==='plain_text'&&c.value!==undefined){assert(c.text===undefined||c.text===c.value,'BINDING_VALUE_HOLD');c.text=c.value;delete c.value;}return canon(c)}).sort((a,b)=>a.name.localeCompare(b.name));
const safeRuntime=(original,candidate)=>{const {migration_tag:a,...x}=original;const {migration_tag:b,...y}=candidate;return same(x,y)&&(Object.hasOwn(candidate,'migration_tag')?a===b:!Object.hasOwn(original,'migration_tag')||typeof a==='string'&&a.length>0)};
const token=process.env.CLOUDFLARE_API_TOKEN;
async function cf(path,body){
 assert(STAGE_APPROVAL!==null&&process.env.SORIDRAW_466_STAGE_APPROVED===STAGE_APPROVAL,'NEW_466_APPROVAL_HOLD');
 // This preparation exposes no traffic POST, even if a later stage-only approval is filled.
 assert(body===undefined||['/workers/soridraw-explore-preview/versions?deploy=false','/workers/soridraw-explore-api/versions?deploy=false'].includes(path),'466_STAGE_ONLY_WRITE_SCOPE_HOLD');
 assert(token,'EXISTING_AUTH_MISSING');
 const response=await fetch(root+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(45000),...(body?{body:JSON.stringify(body)}:{})});
 const j=await response.json().catch(()=>null);
 assert(response.ok&&j?.success===true,'CF_HTTP_'+response.status+'_'+JSON.stringify(j?.errors?.map(e=>e.code)||[]));
 return j.result;
}
function target(environment){
 assert(Object.hasOwn(pins,environment),'ENVIRONMENT_HOLD');
 const p=plan[environment],profile=ACTIVE_466_PROFILES[environment],outputPin=pins[environment];
 assert(p&&profile&&outputPin&&p.worker===(environment==='preview'?'soridraw-explore-preview':'soridraw-explore-api'),'ENVIRONMENT_HOLD');
 const pin=Object.freeze({...outputPin,version:profile.versionId,deployment:profile.deploymentId,main:profile.mainModule,core:profile.coreModule,base:profile.coreSha256});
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
   assert(Array.isArray(bindings)&&Array.isArray(modules)&&rt&&meta&&Array.isArray(meta.named_handlers)&&Object.hasOwn(meta,'handlers'),'SNAPSHOT_SHAPE_HOLD');
   validModules(modules);
   assert(new Set(bindings.map(x=>x.name)).size===bindings.length&&new Set(modules.map(x=>x.name)).size===modules.length,'SNAPSHOT_DUPLICATE_HOLD');
   return {bindings,rt,modules,main:b.main_module,handlers:meta.named_handlers,defaultHandlers:meta.handlers};
 }
 return {environment,p,pin,script,versions,active,snapshot};
}
function compose466(environment,original,pin){
 const profile=ACTIVE_466_PROFILES[environment];
 validModules(original.modules);
 assert(original.main===profile.mainModule&&pin.version===profile.versionId&&pin.deployment===profile.deploymentId&&pin.core===profile.coreModule&&pin.base===profile.coreSha256,'ACTIVE_PROFILE_HOLD');
 const before=inventory(original.modules);
 assert(before.length===profile.totalModules&&inventoryHash(original.modules)===pin.inputInventory,'ORIGINAL_GRAPH_DRIFT_HOLD');
 const manifest={schema:2,environment,activeVersionId:pin.version,activeDeploymentId:pin.deployment,
   mainModule:original.main,coreModule:pin.core,coreInputSha256:pin.base,
   inventory:before.map(({name,sha256})=>({name,sha256})),expectedOutputCoreSha256:pin.output,recoveryIdentity:recoveryPins};
 const done=stageOffline(manifest,original.modules.map(m=>({name:m.name,bytes:Buffer.from(m.content_base64,'base64')})));
 assert(done.result.liveEligible===true&&done.result.fixtureMode===false&&done.result.input.inventorySha256===pin.inputInventory&&
   done.result.output.coreOutputSha256===pin.output&&done.result.output.expectedOutputCoreSha256===pin.output&&done.result.output.syntax==='PASS'&&
   same(done.result.recoveryIdentity,recoveryPins)&&done.result.companions.unchangedCount===profile.totalModules-1,'466_EXACT_STAGE_RESULT_HOLD');
 const byName=new Map(done.outModules.map(m=>[m.name,m.bytes]));
 assert(done.outModules.length===before.length&&byName.size===before.length&&original.modules.every(m=>byName.has(m.name)),'COMPANION_SCOPE_HOLD');
 const modules=original.modules.map(m=>({...m,content_base64:byName.get(m.name).toString('base64')}));
 const after=inventory(modules);
 assert(after.length===before.length&&after.every((m,i)=>m.name===before[i].name&&m.type===before[i].type&&
   m.sha256===(m.name===pin.core?pin.output:before[i].sha256))&&inventoryHash(modules)===pin.outputInventory,'COMPANION_OR_OUTPUT_DRIFT_HOLD');
 assert(modules.every((m,i)=>m.name===pin.core||m.content_base64===original.modules[i].content_base64),'COMPANION_BYTES_HOLD');
 return {main:original.main,modules,changedModule:pin.core,changedHash:pin.output};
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
 const composed=compose466(environment,original,pin);
 assert(environment!=='preview'||(Array.isArray(original.handlers)&&original.handlers.some(x=>(typeof x==='string'?x:x?.name||x?.entrypoint)==='OwnerFollowReplayEntrypoint607')),'NAMED_HANDLER_HOLD');
 assert(original.bindings.length===p.inheritedBindings,'BINDING_COUNT_HOLD');
 checkFlags(original.bindings);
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
async function verifyOriginal(t){
 assert(same(await t.active(),t.before),'ACTIVE_DRIFT');
 assert(same(await cf(t.script+'/schedules'),t.schedules),'SCHEDULE_DRIFT');
 await verifyRetention(t);
 assert(same(normalize((await cf(t.script+'/settings')).bindings),normalize(t.original.bindings)),'LIVE_SETTINGS_BINDING_DRIFT');
 await verifySnapshot(t,t.pin.version,true);
 assert(same(await t.active(),t.before),'ACTIVE_DRIFT');
}
async function verifySnapshot(t,id,deployed){
 assert(id===t.pin.version||id===t.pin.candidate,'SNAPSHOT_SCOPE_HOLD');
 const c=await t.snapshot(id);
 const expected=id===t.pin.version?t.original.modules:t.composed.modules;
 assert(c.main===t.original.main&&same(inventory(c.modules),inventory(expected))&&inventoryHash(c.modules)===(id===t.pin.version?t.pin.inputInventory:t.pin.outputInventory),'MODULE_OR_MAIN_DRIFT');
 assert(same(normalize(c.bindings),normalize(t.original.bindings)),'BINDING_PARITY_HOLD');
 // Omission is permitted only for these exact inactive candidates; deployed metadata must be exact.
 assert(deployed?same(c.rt,t.original.rt):id===t.pin.candidate&&safeRuntime(t.original.rt,c.rt),'RUNTIME_OR_MIGRATION_DRIFT');
 assert(same(c.handlers,t.original.handlers)&&same(c.defaultHandlers,t.original.defaultHandlers),'HANDLER_DRIFT');
}
async function stage(t,peers){
 for(const peer of peers)await verifyOriginal(peer);
 console.log('466_INACTIVE_UPLOAD_INTENT',JSON.stringify({worker:t.p.worker,original:t.pin.version,deployment:t.before.id,core:t.composed.changedHash}));
 const u=await cf(t.versions+'?deploy=false',{main_module:t.original.main,compatibility_date:t.original.rt.compatibility_date,compatibility_flags:t.original.rt.compatibility_flags??[],bindings:t.original.bindings.map(b=>({name:b.name,type:'inherit',version_id:t.pin.version})),modules:t.composed.modules,annotations:{'workers/message':'Current main #1892 curated count correction; inactive stage only'}});
 assert(uuid.test(u?.id||'')&&u.id!==t.pin.version,'STAGED_ID_HOLD');
 // Pin the returned ID within this execution; no operator-supplied arbitrary version.
 const staged={...t,pin:Object.freeze({...t.pin,candidate:u.id})};
 console.log('466_INACTIVE_CANDIDATE_ID',JSON.stringify({version:u.id,original:t.pin.version,deployment:t.before.id}));
 await verifySnapshot(staged,u.id,false);
 for(const peer of peers)await verifyOriginal(peer);
 console.log('466_INACTIVE_STAGE_PASS',u.id);
 return staged;
}
async function reuse(t){
 await verifyOriginal(t);
 await verifySnapshot(t,t.pin.candidate,false);
 await verifyOriginal(t);
 console.log('466_EXACT_STAGED_REUSE_PASS',JSON.stringify({environment:t.environment,version:t.pin.candidate,original:t.pin.version,deployment:t.before.id}));
}
// No traffic/activation/restore entrypoint in this adapter. A separate reviewed approval is required.
// Unknown POST outcome stops the run; never retry or infer candidate ID.
async function stageOnly(){
 assert(STAGE_APPROVAL!==null&&process.env.SORIDRAW_466_STAGE_APPROVED===STAGE_APPROVAL,'NEW_466_APPROVAL_HOLD');
 assert(process.argv[2]==='--stage-only'&&process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music'&&
   process.env.GITHUB_REF==='refs/heads/qa/server1-466-inert-stage-20261215'&&process.env.GITHUB_RUN_ATTEMPT==='1','EXACT_STAGE_CONTEXT_HOLD');
 checkSourcePins();
 const a=await prepare(target('preview')),b=await prepare(target('production'));
 const peers=[a,b];
 const stagedA=await stage(a,peers);
 const stagedB=await stage(b,peers);
 await reuse(stagedA);await reuse(stagedB);
 for(const peer of peers)await verifyOriginal(peer);
 console.log('466_BOTH_INACTIVE_STAGE_READBACK_PASS');
}
if(process.argv[1]?.endsWith('lead1-liked-guard-stage.mjs')){
 await stageOnly();
}
