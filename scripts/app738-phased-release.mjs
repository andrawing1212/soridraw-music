// APP738 controlled activation: production-only user observations are not
// proof of pre-activation compatibility. Never rewrite false evidence to true.
// This module is pure: no auth, network, cloud writes or deployment.
const DIGEST=/^[a-f0-9]{64}$/;
const SHA=/^[a-f0-9]{40}$/;
const fail=x=>{throw Error('APP738_PHASED_RELEASE_HOLD_'+x)};
const digest=x=>typeof x==='string'&&DIGEST.test(x);
const baseChecks=Object.freeze(['existing-session','existing-user-data',
 'authenticated-active-media','pc-mobile-changed-paths','live-cost-no-passive-writes']);
const upgradeBlocker='PROMOTION_EVIDENCE_REQUIRED_productionExistingUserUpgradeCompatible';

export function assessPhasedActivation(evidence,verdict){
 const plan=evidence?.phasedRelease;
 if(plan===undefined)return null; // unchanged strict path
 if(plan?.kind!=='APP738_PHASED_USER_VERIFICATION_V1'||
    plan.knownBlockingRegression!==false||
    !digest(plan.preActivationCompatibilityReviewSha256))
  fail('COMPATIBILITY_REVIEW_REQUIRED');
 const h=evidence.hosting?.production,r=plan.recovery;
 if(r?.method!=='EXACT_EXISTING_HOSTING_ROLLBACK'||
    r.operatorReady!==true||!digest(r.authorizationEvidenceSha256)||
    r.priorVersion!==h?.version||r.priorRelease!==h?.release)
  fail('POST_ACTIVATION_RECOVERY_NOT_READY');
 const upgrade=evidence.verification?.productionExistingUserUpgradeCompatible;
 const allowed=new Set();
 if(upgrade!==true){
  const u=plan.upgradeCompatibility;
  if(upgrade!==false||u?.sourceStorageSchemaCompatible!==true||
     u.pendingWorkContractReviewed!==true||u.rollbackDataCompatibilityReviewed!==true||
     !digest(u.evidenceSha256))fail('PRE_ACTIVATION_UPGRADE_COMPATIBILITY_REQUIRED');
  allowed.add(upgradeBlocker);
 }
 const rows=Array.isArray(evidence.featureMatrix)?evidence.featureMatrix:[];
 const deferred=plan.deferredFeatures;
 if(!Array.isArray(deferred)||new Set(deferred.map(x=>x?.id)).size!==deferred.length)
  fail('DEFERRED_FEATURES_INVALID');
 const byId=new Map(deferred.map(x=>[x.id,x]));
 for(const row of rows){
  // No postponing a broken or unverified PREVIEW path.
  if(row.previewPass!==true)fail('PREVIEW_FEATURE_NOT_VERIFIED_'+row.id);
  if(row.productionEquivalentVerified===true){
   if(byId.has(row.id))fail('ALREADY_PROVEN_FEATURE_DEFERRED_'+row.id);
   continue;
  }
  if(row.productionEquivalentVerified!==false||
     !digest(byId.get(row.id)?.compatibilityReviewSha256))
   fail('FEATURE_COMPATIBILITY_REVIEW_REQUIRED_'+row.id);
  allowed.add('FEATURE_PARITY_NOT_PROVEN_'+row.id);
  byId.delete(row.id);
 }
 if(byId.size)fail('UNKNOWN_DEFERRED_FEATURE');
 const actual=new Set(verdict.unproven);
 if([...allowed].some(x=>!actual.has(x)))fail('DEFERRED_EVIDENCE_SCOPE_MISMATCH');
 // All other blockers remain hard, including Auth/App Check, Functions,
 // bindings, data/cost risks, exact source, rollback and feature inventory.
 const hard=verdict.unproven.filter(x=>!allowed.has(x));
 if(hard.length)fail('PRE_ACTIVATION_BLOCKERS_'+hard.join(','));
 return Object.freeze({status:'READY_FOR_CONTROLLED_ACTIVATION',
  reviewSha256:plan.preActivationCompatibilityReviewSha256,
  requiredChecks:Object.freeze([...baseChecks,...deferred.map(x=>'feature:'+x.id).sort()])});
}

export function normalizePostActivationPlan(plan){
 if(plan?.status!=='READY_FOR_CONTROLLED_ACTIVATION'||!digest(plan.reviewSha256)||
    !Array.isArray(plan.requiredChecks)||new Set(plan.requiredChecks).size!==plan.requiredChecks.length||
    baseChecks.some((id,i)=>plan.requiredChecks[i]!==id)||
    plan.requiredChecks.slice(baseChecks.length).some(id=>typeof id!=='string'||!/^feature:[a-z][a-z0-9_-]{1,60}$/.test(id))||
    JSON.stringify(plan.requiredChecks.slice(baseChecks.length))!==JSON.stringify(plan.requiredChecks.slice(baseChecks.length).sort()))
  fail('POST_ACTIVATION_PLAN_INVALID');
 return {status:plan.status,reviewSha256:plan.reviewSha256,requiredChecks:[...plan.requiredChecks]};
}

export function makePendingPostActivation({plan,sourceSha,version,release,before}){
 plan=normalizePostActivationPlan(plan);
 if(!plan||plan.status!=='READY_FOR_CONTROLLED_ACTIVATION'||!SHA.test(sourceSha||'')||
    !/^sites\/soridraw\/versions\/[A-Za-z0-9_-]+$/.test(version||'')||
    !/^sites\/soridraw\/releases\/[A-Za-z0-9_-]+$/.test(release||'')||
    !before?.version||!before?.release||!digest(before.filesSha256)||!digest(before.configSha256))
  fail('POST_ACTIVATION_PIN');
 return {state:'PENDING',sourceSha,version,release,reviewSha256:plan.reviewSha256,
  requiredChecks:[...plan.requiredChecks],rollback:{version:before.version,release:before.release,
   filesSha256:before.filesSha256,configSha256:before.configSha256}};
}

// Receipt evaluation only. No automatic release or data rollback. A late
// data incident must be assessed separately from restoring Hosting bytes.
export function assessPostActivationReceipt(pending,receipt,live){
 if(pending?.state!=='PENDING'||!Array.isArray(pending.requiredChecks)||
    !pending.requiredChecks.length||new Set(pending.requiredChecks).size!==pending.requiredChecks.length||
    live?.version!==pending.version||live?.release!==pending.release||
    receipt?.sourceSha!==pending.sourceSha||receipt?.version!==pending.version||
    receipt?.release!==pending.release||!Array.isArray(receipt.checks))
  fail('POST_ACTIVATION_RELEASE_DRIFT');
 const required=new Set(pending.requiredChecks),seen=new Set();
 for(const x of receipt.checks){
  if(!required.has(x?.id)||seen.has(x.id)||!['PASS','FAIL'].includes(x.result)||!digest(x.evidenceSha256))
   fail('POST_ACTIVATION_RECEIPT_INVALID');
  seen.add(x.id);
 }
 const failed=receipt.checks.filter(x=>x.result==='FAIL').map(x=>x.id);
 const missing=pending.requiredChecks.filter(x=>!seen.has(x));
 return {status:failed.length?'ROLLBACK_OR_DATA_INCIDENT_REQUIRED':
  missing.length?'POST_ACTIVATION_PENDING':'USER_VALIDATION_PASS',failed,missing};
}
