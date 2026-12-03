// APP511 version-specific dry-run release plan. APP481 remains immutable.
// No deployment transport, no trigger, no live mutation. The plan is NOT an
// approval or readiness claim. Existing credentials are never serialized.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const sha=x=>createHash('sha256').update(x).digest('hex');
const PRE='soridraw-explore-preview',PRO='soridraw-explore-api';
const pins={[PRE]:'f9d0076b-e3b6-4743-b06f-a6ac4aa4f473',[PRO]:'b19828b2-e6d4-4b70-8b5b-2afe2bccfc32'};
const sourceSha='0c65c73665c516c7ab548b1634ae10430be2598a';
const flag='SORIDRAW_CATALOG_ALL_WRITERS_READY_103',alias='EXPLORE_CATALOG_WRITER_103';
const id=x=>x?.namespace_id??x?.id??null;
const byName=xs=>{assert(Array.isArray(xs));const m=new Map(xs.map(x=>[x.name,x]));assert.equal(m.size,xs.length,'DUPLICATE_NAME');return m;};
const digestModules=modules=>modules.map(x=>({name:x.name,sha256:sha(x.source)})).sort((a,b)=>a.name.localeCompare(b.name));
function target(name,meta,original,candidate,schedules,main,core,authority){
 assert.equal(meta.id,pins[name],'ACTIVE_PIN_DRIFT');
 const bindings=byName(meta.resources.bindings),before=byName(original),after=byName(candidate);
 assert(before.has(main)&&after.has(main)&&before.get(main).source===after.get(main).source,'ENTRY_DRIFT');
 assert(!bindings.has(alias),'ALIAS_ALREADY_PRESENT');
 assert(!bindings.has(flag)||bindings.get(flag)?.text==='0','ADMISSION_ALREADY_OPEN');
 const existing=bindings.get(authority);
 assert(existing?.type==='durable_object_namespace'&&id(existing),'AUTHORITY_MISSING');
 assert(Array.isArray(schedules.schedules),'CRON_METADATA');
 const allowed=new Set(name===PRE?[core]:[core,'release-shared-like-scheduler.mjs']);
 const added=candidate.filter(x=>!before.has(x.name));
 assert.equal(added.length,5,'ADDITIVE_MODULE_COUNT');
 assert(added.every(x=>/^app511\/[a-z0-9-]+\.mjs$/.test(x.name)),'ADDITIVE_MODULE_SCOPE');
 for(const [key,x] of before){assert(after.has(key),'MODULE_REMOVED');if(!allowed.has(key))assert.equal(after.get(key).source,x.source,'UNRELATED_MODULE_CHANGED');}
 assert.notEqual(before.get(core).source,after.get(core).source,'CORE_UNCHANGED');
 const runtime=meta.resources.script_runtime;
 assert(runtime&&typeof runtime.compatibility_date==='string','RUNTIME_MISSING');
 // Only inherit from the exact target version. Alias is a reference to the
 // existing PREVIEW namespace, not a new class, namespace or migration.
 const proposedBindings=[...bindings.keys()].sort().map(name=>({name,type:'inherit',version_id:meta.id}));
 proposedBindings.push({name:alias,type:'durable_object_namespace',namespace_id:id(existing)});
 return {worker:name,activeVersion:meta.id,entry:main,core,
  compatibilityDate:runtime.compatibility_date,compatibilityFlags:runtime.compatibility_flags||[],
  inheritedBindings:proposedBindings.filter(x=>x.type==='inherit').length,proposedBindings,
  originalModules:digestModules(original),candidateModules:digestModules(candidate),
  schedules:schedules.schedules.map(x=>x.cron).sort(),admission:'OFF',
  rollback:{previousVersion:meta.id,oldVersionAllowedOnlyBeforeAdmissionEverOpened:true,afterAdmission:'PARK_AND_RETAIN_COMPATIBLE_CODE_ALIAS_AND_JOURNALS',requiresOwnedActiveVersion:true}};
}
export function prepareVersionPlan511({preMeta,prodMeta,preMods,prodMods,preCandidate,prodCandidate,preSchedule,prodSchedule}){
 const preview=target(PRE,preMeta,preMods,preCandidate,preSchedule,'owner-follow-entry-607.mjs','preview-entry.mjs','EXPLORE_LIKE_BATCH_SCHEDULER');
 const production=target(PRO,prodMeta,prodMods,prodCandidate,prodSchedule,'entry.mjs','production-main.mjs','RELEASE_SHARED_LIKE_SCHEDULER');
 assert.equal(preview.proposedBindings.at(-1).namespace_id,production.proposedBindings.at(-1).namespace_id,'SHARED_ALIAS_MISMATCH');
 const plan={schema:511,sourceSha,preview,production,mode:'PREPARATION_ONLY',approval:null,
  releaseAllowed:false,hardHolds:['INDEPENDENT_REVIEW','EXACT_RUNTIME_COMPATIBILITY','ALL_WRITERS_AND_IN_FLIGHT_DRAIN','POST_ADMISSION_COMPATIBLE_ROLLBACK','DIRECTOR_EXACT_APPROVAL'],
  activationOrder:['STAGE_COMPATIBLE_OFF_BOTH','VERIFY_EXACT_MODULES_BINDINGS_AND_RUNTIME','VERIFY_WRITER_CLOSURE_AND_DRAIN','SEPARATE_APPROVED_ADMISSION','HOSTING_ONLY_AFTER_BACKEND_READY']};
 const digest=sha(JSON.stringify(plan));
 console.log(JSON.stringify({status:'APP511_VERSION_RELEASE_PLAN_PASS',sourceSha,planSha256:digest,previewModules:preview.candidateModules.length,productionModules:production.candidateModules.length,previewInherited:preview.inheritedBindings,productionInherited:production.inheritedBindings,previewCron:preview.schedules.length,productionCron:production.schedules.length,oldApp481GateUnmodified:true,approval:null,releaseAllowed:false,cloudWrites:0}));
 return {plan,digest};
}
export function assertActivationHold511(plan){
 assert(plan.releaseAllowed===false&&plan.approval===null&&plan.mode==='PREPARATION_ONLY','PREPARATION_ONLY');
 assert(plan.preview.admission==='OFF'&&plan.production.admission==='OFF','ADMISSION_NOT_OFF');
 assert(plan.preview.rollback.oldVersionAllowedOnlyBeforeAdmissionEverOpened&&plan.production.rollback.oldVersionAllowedOnlyBeforeAdmissionEverOpened,'OLD_ROLLBACK_UNSAFE');
 assert(plan.hardHolds.length>=5,'HARD_HOLD_REMOVED');
 return false;
}
