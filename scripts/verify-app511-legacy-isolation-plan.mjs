import assert from 'node:assert/strict';
import {observedBaseline511,isolationPlan511,evaluateIsolation511} from './app511-legacy-isolation-plan.mjs';
const clone=structuredClone,h='a'.repeat(64),attempt='00000000-0000-4000-8000-000000000511',now=1800000000000;
const make=kind=>({kind,attempt,plan:observedBaseline511.plan,digest:h,fenceId:h,checkedAt:now});
const sample=()=>({
 attempt,now,baseline:clone(observedBaseline511),
 ingress:{...make('INGRESS'),version:observedBaseline511.legacyVersion,continuouslyHeld:true,closedAt:now-60000,workersDev:false,previewUrls:false,completeRouteInventory:true,customDomains:0,routes:0,completeQueueInventory:true,queueConsumers:0,crons:0,serviceAndIndirectIngressExcluded:true},
 drain:{...make('DRAIN'),version:observedBaseline511.legacyVersion,startedAfterClosure:true,startedAt:now-50000,exactNamespaceCoverage:true,namespaceInventoryDigest:h,allAdmittedFlightsRetired:true,waitUntilRetired:true,pendingAlarms:0,pendingRetries:0,pendingLikeBatches:0,pendingProjectionObligations:0,acceptedWorkSettledOrVerifiedHandoff:true,noDeletionOrForcedCancellation:true},
 authority:{...make('AUTHORITY'),externalD1WritersExcluded:true,externalR2S3WritersExcluded:true,allServiceAndDeploymentWritersCoordinated:true,credentialInventoryComplete:true,exclusiveDeploymentAuthority:true},
 rollback:{...make('ROLLBACK'),oldCodeRetained:true,namespaceAndAcceptedRecordsPreserved:true,sharedDataBindingsPreserved:true,reopenOnlyBeforeAnyAdmissionIntent:true,compatibleOffAfterAdmission:true}
});
function reject(change,code){const x=sample();change(x);const r=evaluateIsolation511(x);assert.equal(r.status,'HOLD');assert(r.missing.includes(code),code);assert.equal(r.releaseAllowed,false);}
const live=evaluateIsolation511({baseline:observedBaseline511});
assert.equal(live.status,'HOLD');assert.equal(live.releaseAllowed,false);
const valid=evaluateIsolation511(sample());
assert.equal(valid.status,'EVIDENCE_SHAPE_COMPLETE_ONLY');assert.equal(valid.releaseAllowed,false);
for(const key of ['workersDev','previewUrls'])reject(x=>x.ingress[key]=true,'ALL_NEW_LEGACY_INGRESS_FENCED');
for(const key of ['completeRouteInventory','completeQueueInventory','serviceAndIndirectIngressExcluded','continuouslyHeld'])reject(x=>x.ingress[key]=false,'ALL_NEW_LEGACY_INGRESS_FENCED');
for(const key of ['customDomains','routes','queueConsumers','crons'])reject(x=>x.ingress[key]=1,'ALL_NEW_LEGACY_INGRESS_FENCED');
console.log('APP511_LEGACY_ISOLATION_ALL_INGRESS_REQUIRED=PASS');
for(const key of ['pendingAlarms','pendingRetries','pendingLikeBatches','pendingProjectionObligations']){
 reject(x=>x.drain[key]=1,'LEGACY_WORK_AND_ALARMS_DRAINED');
 reject(x=>x.drain[key]=null,'LEGACY_WORK_AND_ALARMS_DRAINED');
}
for(const key of ['allAdmittedFlightsRetired','waitUntilRetired','exactNamespaceCoverage','acceptedWorkSettledOrVerifiedHandoff','noDeletionOrForcedCancellation'])reject(x=>x.drain[key]=false,'LEGACY_WORK_AND_ALARMS_DRAINED');
reject(x=>x.drain.startedAt=x.ingress.closedAt-1,'LEGACY_WORK_AND_ALARMS_DRAINED');
reject(x=>x.drain.fenceId='b'.repeat(64),'LEGACY_WORK_AND_ALARMS_DRAINED');
reject(x=>x.drain.checkedAt=now-120001,'LEGACY_WORK_AND_ALARMS_DRAINED');
console.log('APP511_LEGACY_ISOLATION_CONTINUOUS_FENCE_AND_ACCEPTED_WORK=PASS');
for(const key of ['externalD1WritersExcluded','externalR2S3WritersExcluded','allServiceAndDeploymentWritersCoordinated','credentialInventoryComplete','exclusiveDeploymentAuthority'])reject(x=>x.authority[key]=false,'EXTERNAL_AND_DEPLOYMENT_AUTHORITY');
for(const key of ['oldCodeRetained','namespaceAndAcceptedRecordsPreserved','sharedDataBindingsPreserved','reopenOnlyBeforeAnyAdmissionIntent','compatibleOffAfterAdmission'])reject(x=>x.rollback[key]=false,'ROLLBACK_AND_RECORD_PROTECTION');
reject(x=>x.baseline.legacyVersion='unknown','EXACT_BASELINE');
reject(x=>x.ingress.attempt='unknown','ALL_NEW_LEGACY_INGRESS_FENCED');
assert.equal(isolationPlan511().serverChangesAllowed,false);
console.log('APP511_LEGACY_ISOLATION_EXTERNAL_AUTHORITY_AND_ROLLBACK=PASS');
console.log('APP511_LEGACY_ISOLATION_DESIGN_ONLY=PASS;ACTUAL_EXCLUSION=HOLD;CLOUD_WRITES=0;TEST_REQUESTS=0');
