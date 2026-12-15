// SERVER-1: current #1892 exact staged activation preparation. INERT pending new distinct approval.
// No upload, stage replay or workflow change. Current 466 originals are the only restore targets.
// Prior executePinnedTraffic owns bounded lost-ACK observation and same-target restore; no automatic cross-target restore.
// Remaining risk: R2 ETag does not fence a D1-only competing writer. Activation is not physical-cost or P0 convergence proof.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,randomBytes} from 'node:crypto';
import {ACTIVE_466_PROFILES} from './server-466-like-count-stage-pins.mjs';
import {verifyDeploymentReadback,trafficEqual,executePinnedTraffic,verifyRegistrationProbe,registrationDeploymentMarker} from './owner-follow-p0-registration-release.mjs';
import {invokeRegistrationProbe} from './owner-follow-p0-registration-runner.mjs';
const plan=JSON.parse(readFileSync('scripts/app511-pinned-release-plan.json','utf8')).plan;
const pins=Object.freeze({
 preview:Object.freeze({candidate:'6a7966eb-e289-431d-b77b-9f4bbe716021',output:'73b4aaab2ee73c026739edd970508cdffca610ae6c115050574d99293439773e',inputInventory:'cddac65b9e6c185b8ea0611c1ae3ab7267628dd827222d83fefc0003f3269fb0',outputInventory:'628300eb0f24c6cf090d3daa5c1f8d0def94dc0bbb6c359a9e55a68cebd86a1d'}),
 production:Object.freeze({candidate:'227e329c-a1e2-40fb-b7c9-116a490ab3c2',output:'4155a8afc7dba4293faa3c40f9e35aba382add0f391374214a8288c09e62e4ed',inputInventory:'758b898f48f6c9ec7c9aa5fc15a69d872adfaa941b7894c96468c3e1d0a0320c',outputInventory:'0634f388aea960f2a992f84ab2fbdd8cd005e1127e1471c4251e7892345663fd'})
});
const sourcePins=Object.freeze({
 "qa/server-466-like-count-composition.mjs": "7fdd381a6d623b85aceb061ab548fb4973cb1068",
 "qa/server-curated-like-count-466.mjs": "ce66c7e8c6f05717afedbdc4f1b197b1c3402d20",
 "qa/verify-server-466-like-count-composition.mjs": "fc5c336569d774ee4b069745e41e34a20f0a0ae9",
 "qa/server-466-like-count-stage-pins.mjs": "f8956cec91263e8bb4ce1060decff0cf4a5aea77",
 "qa/server-466-like-count-stage-offline.mjs": "778db32a5ee97603ed2b349db4b72a152caaaedd",
 "qa/server-466-like-count-stage-manifest.template.json": "26c2114304cd0ddf33c1b30d06ebccc41b6ead98",
 "scripts/app511-pinned-release-plan.json": "a13c9ee66154c75f7997958964841d942eb25f8d",
 "qa/owner-follow-p0-registration-release.mjs": "9df4f27659a3025db7b06c88e85755c3c5b5ffbb",
 "qa/owner-follow-p0-registration-runner.mjs": "9833f4f9241975fd45ee14002aa8677157096852",
 "qa/owner-follow-p0-replay-registration.mjs": "83b6f40926a486d915df7216522662b970eb7bc6",
 "scripts/app728-direct-preflight.mjs": "616668dfd30092a935bc3906078f88d1d6a2a372",
 "scripts/app728-release-plan.mjs": "cffbf2daaa767b67c905ac7c8a7cd6c43a0ed0d8"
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
// Deliberately unfilled. The prior inactive stage approval is exhausted.
// A distinct exact activation approval must include the bodyless PREVIEW private GET and same-target owned restore.
const ACTIVATION_APPROVAL='director-7727336982-activation-only';
const PROBE_APPROVAL='director-7727336982-preview-private-get-only';
function assertApproval(){
 assert(ACTIVATION_APPROVAL!==null&&process.env.SORIDRAW_466_ACTIVATION_APPROVED===ACTIVATION_APPROVAL,'NEW_466_ACTIVATION_APPROVAL_HOLD');
 assert(PROBE_APPROVAL!==null&&process.env.SORIDRAW_466_PREVIEW_PROBE_APPROVED===PROBE_APPROVAL,'NEW_466_PREVIEW_PROBE_APPROVAL_HOLD');
}
const root='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers';
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const canon=v=>Array.isArray(v)?v.map(canon):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canon(v[k])])):v;
const same=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
const hash=x=>createHash('sha256').update(x).digest('hex');
const sortName=(a,b)=>a.name<b.name?-1:a.name>b.name?1:0;
const inventory=ms=>ms.map(m=>({name:m.name,sha256:hash(Buffer.from(m.content_base64,'base64')),type:m.content_type??null})).sort(sortName);
const inventoryHash=ms=>hash(JSON.stringify(inventory(ms).map(({name,sha256})=>({name,sha256}))));
function checkSourcePins(){
 for(const [path,pin] of [...Object.entries(sourcePins),...recoveryPins.map(r=>[r.path,r.gitBlobSha1])]){
   const b=readFileSync(path);
   const actual=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
   assert(actual===pin,'ACTIVATION_SOURCE_PIN_HOLD');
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
 assertApproval();
 // No version registration, settings, schedule, binding, user data or other POST.
 assert(body===undefined||['/scripts/soridraw-explore-preview/deployments','/scripts/soridraw-explore-api/deployments'].includes(path),'466_ACTIVATION_ONLY_WRITE_SCOPE_HOLD');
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
 assert(uuid.test(pin.candidate)&&pin.candidate!==pin.version,'STAGED_CANDIDATE_PIN_HOLD');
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
// No recomposition or stage: verify the registered immutable candidate against the exact original graph.
function checkGraph(t,snapshot,id){
 const {pin,environment}=t,profile=ACTIVE_466_PROFILES[environment];
 assert(id===pin.version||id===pin.candidate,'SNAPSHOT_SCOPE_HOLD');
 validModules(snapshot.modules);
 const expected=profile.inventory.map(r=>({name:r.name,sha256:r.name===pin.core&&id===pin.candidate?pin.output:r.sha256})).sort(sortName);
 const actual=inventory(snapshot.modules);
 assert(snapshot.main===pin.main&&actual.length===profile.totalModules&&
   same(actual.map(({name,sha256})=>({name,sha256})),expected)&&
   inventoryHash(snapshot.modules)===(id===pin.version?pin.inputInventory:pin.outputInventory),'MODULE_OR_MAIN_DRIFT');
}
async function verifyRetention(t){
 const listed=await cf(t.script+'/versions?per_page=100');
 const rows=Array.isArray(listed)?listed:listed?.items??listed?.versions;
 assert(Array.isArray(rows)&&rows.findIndex(x=>x.id===t.pin.version)>=0&&rows.findIndex(x=>x.id===t.pin.version)<99,'ORIGINAL_RESTORE_RETENTION_HOLD');
 assert(rows.some(x=>x.id===t.pin.candidate),'STAGED_RETENTION_HOLD');
}
async function prepare(t){
 const {environment,p,pin,script,active,snapshot}=t;
 const before=await active();
 assert(trafficEqual(before.versions,[{version_id:pin.version,percentage:100}]),'ACTIVE_VERSION_DRIFT');
 assert(before.id===pin.deployment,'ACTIVE_DEPLOYMENT_DRIFT');
 const original=await snapshot(pin.version);
 assert(original.main===pin.main,'MAIN_SELECTION_HOLD');
 checkGraph(t,original,pin.version);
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
 const prepared={...t,before,original,schedules};
 await verifySnapshot(prepared,pin.candidate,false);
 await verifyOriginal(prepared);
 console.log('466_EXACT_STAGED_REUSE_PASS',JSON.stringify({environment,original:pin.version,candidate:pin.candidate,deployment:before.id,main:original.main,modules:original.modules.length,bindings:original.bindings.length,core:pin.output,cronCount:crons.length}));
 return prepared;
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
 checkGraph(t,c,id);
 const orig=new Map(t.original.modules.map(m=>[m.name,m]));
 assert(c.modules.every(m=>orig.has(m.name)&&m.content_type===orig.get(m.name).content_type&&
   (m.name===t.pin.core&&id===t.pin.candidate||m.content_base64===orig.get(m.name).content_base64)),'COMPANION_BYTES_OR_TYPE_DRIFT');
 assert(same(normalize(c.bindings),normalize(t.original.bindings)),'BINDING_PARITY_HOLD');
 // Omission is permitted only for these exact inactive candidates; deployed metadata must be exact.
 assert(deployed?same(c.rt,t.original.rt):id===t.pin.candidate&&safeRuntime(t.original.rt,c.rt),'RUNTIME_OR_MIGRATION_DRIFT');
 assert(same(c.handlers,t.original.handlers)&&same(c.defaultHandlers,t.original.defaultHandlers),'HANDLER_DRIFT');
}
async function verifyLive(t,deployment,id){
 const current=await t.active();
 assert(same(current,deployment),'DEPLOYMENT_DRIFT');
 assert(same(await cf(t.script+'/schedules'),t.schedules),'SCHEDULE_DRIFT');
 assert(same(normalize((await cf(t.script+'/settings')).bindings),normalize(t.original.bindings)),'LIVE_SETTINGS_BINDING_DRIFT');
 await verifyRetention(t);
 await verifySnapshot(t,id,true);
 assert(same(await t.active(),current),'DEPLOYMENT_DRIFT_AFTER_VERIFY');
}
function allowedTraffic(t,versions,marker,trace){
 const {version,candidate}=t.pin;
 const base=[{version_id:version,percentage:100}];
 const zero=[...base,{version_id:candidate,percentage:0}];
 const full=[{version_id:candidate,percentage:100}];
 const phases=[['zero',zero],['full',full],['restore',base]];
 return phases.some(([phase,expected])=>marker===registrationDeploymentMarker(trace,phase,candidate)&&trafficEqual(versions,expected));
}
async function activate(t){
 await verifyOriginal(t);
 await verifySnapshot(t,t.pin.candidate,false);
 const trace='p0-registration-'+process.env.GITHUB_RUN_ID+'-'+process.env.GITHUB_RUN_ATTEMPT+'-'+randomBytes(16).toString('hex');
 const {version:original,candidate}=t.pin;
 const port={
  read:t.active,
  async deploy(versions,marker,previousId){
   assertApproval();
   assert(uuid.test(previousId)&&allowedTraffic(t,versions,marker,trace),'DEPLOYMENT_INTENT_HOLD');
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
   assert(v===candidate&&tr===trace,'PROBE_SCOPE_HOLD');
   assertApproval();
   if(t.environment==='preview'){
    // Exact preserved named handler graph: activeFor607 is env/hash-only;
    // 671 wrapper's bodyless GET cannot contain public-only ticket, and
    // 601 method gate returns 405 before replay/capability/body operations.
    // No arbitrary business GET/POST, no fallback or retry. This one probe
    // needs explicit new scope even though the prior version probe passed.
    const evidence=await invokeRegistrationProbe(v,tr,{wrangler:process.env.P0_WRANGLER_PATH});
    verifyRegistrationProbe(v,tr,evidence.httpStatus,evidence.rows);
    console.log('466_PREVIEW_REGISTRATION_PRESERVED_PASS',v);
   }else{
    assert(t.environment==='production','ENVIRONMENT_HOLD');
    console.log('466_PRODUCTION_ZERO_METADATA_PASS; no live business request');
   }
  }
 });
 const live=await t.active();
 assert(live.id===result.deployment&&trafficEqual(live.versions,[{version_id:candidate,percentage:100}]),'FINAL_TRAFFIC_HOLD');
 await verifyLive(t,live,candidate);
 console.log('466_ACTUAL_RELEASE_PASS',JSON.stringify({environment:t.environment,version:candidate,deployment:live.id}));
 return live;
}
async function activateStaged(){
 assertApproval();
 assert(process.argv[2]==='--activate-staged'&&process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music'&&
   process.env.GITHUB_REF==='refs/heads/qa/server1-466-inert-activation-20261215'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&
   /^[0-9]+$/.test(process.env.GITHUB_RUN_ID||''),'EXACT_ACTIVATION_CONTEXT_HOLD');
 // The later separately reviewed one-shot must pin the exact existing Wrangler
 // runner/version before any traffic change. Missing probe setup fails early.
 assert(typeof process.env.P0_WRANGLER_PATH==='string'&&process.env.P0_WRANGLER_PATH.startsWith('/'),'PINNED_WRANGLER_REQUIRED');
 checkSourcePins();
 const a=await prepare(target('preview')),b=await prepare(target('production'));
 await verifyOriginal(a);await verifyOriginal(b);
 const liveA=await activate(a);
 // Do not enter PROD after a foreign PREVIEW drift or any PREVIEW failure.
 await verifyLive(a,liveA,a.pin.candidate);
 await verifyOriginal(b);
 const liveB=await activate(b);
 // Final metadata checks; if unknown/drift, fail, never blindly restore a
 // previously completed target. Separate final GET-only workflow step required.
 await verifyLive(a,liveA,a.pin.candidate);
 await verifyLive(b,liveB,b.pin.candidate);
 console.log('466_BOTH_ACTUAL_RELEASE_PASS');
}
if(process.argv[1]?.endsWith('lead1-liked-guard-stage.mjs')){
 await activateStaged();
}
