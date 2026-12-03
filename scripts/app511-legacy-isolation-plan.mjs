// APP511 planning-only decision contract; NO live adapter or deployment.
 // Evidence must eventually be collected/authenticated by an independent
 // verifier. Plain JSON or synthetic fixtures are never real authority.
import {createHash} from 'node:crypto';
const PLAN='f88fa1d63b4840f0c34b6f64f1c00c3d6f7c673943fd1a5dff29befeaac83d4f';
const LEGACY='fc9763d0-017e-4865-a172-ff92881de41e';
const PRE='f9d0076b-e3b6-4743-b06f-a6ac4aa4f473',PRO='b19828b2-e6d4-4b70-8b5b-2afe2bccfc32';
const sha=x=>createHash('sha256').update(x).digest('hex');
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const exactZero=x=>integer(x)&&x===0;
const canon=v=>Array.isArray(v)?v.map(canon):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canon(v[k])])):v;
const digest=v=>sha(JSON.stringify(canon(v)));
const eq=(a,b)=>digest(a)===digest(b);
export const observedBaseline511=Object.freeze({
 source:'0c65c73665c516c7ab548b1634ae10430be2598a',
 plan:PLAN,legacyVersion:LEGACY,previewVersion:PRE,productionVersion:PRO,
 evidenceRuns:[47182879133,47183373045,47184639118],
 workersDev:true,previewUrls:true,cronCount:0,legacyNamespaces:1,
 serviceBinding:'EXPLORE_MIRROR_TEST',externalAuthorityMetadata:'403',drainVerified:false
});
// Do not assume direct property reference absence proves unused service.
// A later authorized change must retain namespace identity, bindings and
// exact old version until accepted work is settled. No forced cancellation.
// All public paths must be closed BEFORE declaring a drain, including preview
// URLs and historical endpoints. No arbitrary sleep/zero traffic substitute.
export function isolationPlan511(){
 return {
  mode:'DESIGN_ONLY',source:observedBaseline511.source,plan:PLAN,
  preserve:['legacy Worker and versions','all existing DO namespaces and pending records','shared D1/R2 originals','current PREVIEW and PRODUCTION features'],
  steps:[
   {id:'A',action:'Independently inventory ingress, writers, credential scope and pending mechanisms; confirm exact TEST namespace and known pending owners; no app requests.'},
   {id:'B',action:'With separate approval, fence all new legacy invocations (workers.dev, preview URLs, custom/route, queue, service and indirect ingress). Keep existing code/namespace and bindings for accepted work; do not remove a production service binding unless independently proven unused or safely routed.'},
   {id:'C',action:'Under continuous fence, prove previously admitted requests/waitUntil, legacy DO alarms/retries, pending like batches and shared projection obligations have settled or have exact verified compatible ownership transfer. No delete, forced alarm clear or broad data scan; if proof cannot be obtained, stop.'},
   {id:'D',action:'Independently certify exclusion and external writer control; then stage both APP511 candidates OFF using separate exact approval and existing release controller.'},
   {id:'E',action:'Keep durable fence across transition. Verify all shared writers, old flights and exact runtime, then obtain separate admission approval. After any ON intent never reopen old writer or restore old incompatible binary.'}
  ],
  fallback:'If a finite drain cannot be proved, do not claim isolation: prepare a compatible legacy drain/parking adapter preserving the existing DO class and state, only with separate scope approval. Keep APP511 OFF until it is independently verified. No TEST deployment or change authorized by this plan.',
  costs:'No new server resource, cron, polling, migration, full scan or routine per-user reads.',
  serverChangesAllowed:false,releaseAllowed:false
 };
}
function receipt(r,kind,attempt,now){
 return r&&r.kind===kind&&r.plan===PLAN&&r.attempt===attempt&&hex(r.digest)&&
  integer(r.checkedAt)&&r.checkedAt<=now&&now-r.checkedAt<=120000;
}
// This pure predicate only describes missing evidence. Even a complete
// synthetic input returns releaseAllowed=false. Verification of provenance,
// live exclusive authority, controller approvals and actual transport are
// deliberately outside the planning function.
export function evaluateIsolation511(input={}){
 const {attempt,now,ingress,drain,authority,rollback,baseline}=input;
 const missing=[];
 if(!uuid(attempt)||!integer(now)||!eq(baseline,observedBaseline511))missing.push('EXACT_BASELINE');
 if(!receipt(ingress,'INGRESS',attempt,now)||
    ingress.version!==LEGACY||!hex(ingress.fenceId)||ingress.continuouslyHeld!==true||
    !integer(ingress.closedAt)||ingress.closedAt>ingress.checkedAt||
    ingress.workersDev!==false||ingress.previewUrls!==false||
    ingress.completeRouteInventory!==true||!exactZero(ingress.customDomains)||!exactZero(ingress.routes)||
    ingress.completeQueueInventory!==true||!exactZero(ingress.queueConsumers)||
    !exactZero(ingress.crons)||ingress.serviceAndIndirectIngressExcluded!==true)
   missing.push('ALL_NEW_LEGACY_INGRESS_FENCED');
 if(!receipt(drain,'DRAIN',attempt,now)||drain.version!==LEGACY||
    !ingress||drain.fenceId!==ingress.fenceId||drain.startedAfterClosure!==true||
    !integer(drain.startedAt)||drain.startedAt<ingress.closedAt||drain.startedAt>drain.checkedAt||
    drain.exactNamespaceCoverage!==true||!hex(drain.namespaceInventoryDigest)||
    drain.allAdmittedFlightsRetired!==true||drain.waitUntilRetired!==true||
    !exactZero(drain.pendingAlarms)||!exactZero(drain.pendingRetries)||
    !exactZero(drain.pendingLikeBatches)||!exactZero(drain.pendingProjectionObligations)||
    drain.acceptedWorkSettledOrVerifiedHandoff!==true||drain.noDeletionOrForcedCancellation!==true)
   missing.push('LEGACY_WORK_AND_ALARMS_DRAINED');
 if(!receipt(authority,'AUTHORITY',attempt,now)||!ingress||authority.fenceId!==ingress.fenceId||
    authority.externalD1WritersExcluded!==true||authority.externalR2S3WritersExcluded!==true||
    authority.allServiceAndDeploymentWritersCoordinated!==true||
    authority.credentialInventoryComplete!==true||authority.exclusiveDeploymentAuthority!==true)
   missing.push('EXTERNAL_AND_DEPLOYMENT_AUTHORITY');
 if(!receipt(rollback,'ROLLBACK',attempt,now)||!ingress||rollback.fenceId!==ingress.fenceId||
    rollback.oldCodeRetained!==true||rollback.namespaceAndAcceptedRecordsPreserved!==true||
    rollback.sharedDataBindingsPreserved!==true||rollback.reopenOnlyBeforeAnyAdmissionIntent!==true||
    rollback.compatibleOffAfterAdmission!==true)
   missing.push('ROLLBACK_AND_RECORD_PROTECTION');
 return {status:missing.length?'HOLD':'EVIDENCE_SHAPE_COMPLETE_ONLY',missing,releaseAllowed:false,serverChangesAllowed:false,
  requiredIndependentVerification:true,designDigest:digest(isolationPlan511())};
}
