// APP1526 Rules-only release planner. Runs without cloud credentials.
// Reviewed product snapshot is DATA ONLY. No code from the PREVIEW tree runs.
// Baseline: Actions 46786320550, exact variant
// additive-server-only-416-with-owner-private-532-with-exact-public-follow-667-before-curated-revision-1526.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {verifyRulesOnlyApproval} from './app738-shared-release-route.mjs';
export const reviewedCuratedRulesSHA1526='7046163db68ca675f9c22a56b1968eff63a18e60';
const exactRule={'.read':'auth != null','.write':false};
const exactOwner={
  "$uid": {
    ".read": "auth != null && auth.uid === $uid && auth.token.soridrawFollowEpoch532 != null && (!data.exists() || auth.token.soridrawFollowEpoch532 === data.child('authEpoch').val())",
    ".write": false
  }
};
const exactFollow={
  "$uid": {
    ".read": "auth != null && (!data.exists() || data.child('public').val() === true)",
    ".write": false,
    ".validate": "newData.hasChildren(['profileUid','generation','revision','followerCount','followingCount','public','commitId','at'])",
    "profileUid": {
      ".validate": "newData.isString() && newData.val() === $uid && newData.val().matches(/^[A-Za-z0-9_-]{1,128}$/)"
    },
    "generation": {
      ".validate": "newData.isString() && newData.val().matches(/^[a-f0-9]{32}$/)"
    },
    "revision": {
      ".validate": "newData.isNumber() && newData.val() > 0 && newData.val() <= 9007199254740991"
    },
    "followerCount": {
      ".validate": "newData.isNumber() && newData.val() >= 0 && newData.val() <= 1000000000"
    },
    "followingCount": {
      ".validate": "newData.isNumber() && newData.val() >= 0 && newData.val() <= 1000000000"
    },
    "public": {
      ".validate": "newData.isBoolean() && newData.val() === true"
    },
    "commitId": {
      ".validate": "newData.isString() && newData.val().matches(/^[a-f0-9]{64}$/)"
    },
    "at": {
      ".validate": "newData.isNumber() && newData.val() > 0 && newData.val() <= 9007199254740991"
    },
    "$other": {
      ".validate": false
    }
  }
};
export function approvedCuratedRules1526(source){
  const expected=structuredClone(source);
  assert.equal(expected.rules['.read'],false);
  assert.equal(expected.rules['.write'],false);
  for(const key of ['.read','.write'])
    assert([undefined,false].includes(expected.rules.publicSync[key]),'unsafe inherited grant');
  for(const parent of [expected.rules,expected.rules.publicSync])
    for(const [name,child] of Object.entries(parent))
      if(name.startsWith('$')&&child&&typeof child==='object')
        for(const key of ['.read','.write'])
          assert([undefined,false].includes(child[key]),'unsafe wildcard grant');
  assert.deepEqual(expected.rules.publicSync.soridrawCuratedRevision,exactRule);
  for(const name of ['ownerFollowerSync532','privateLikeBatch416','privateLikeFinal416'])
    assert(!Object.hasOwn(expected.rules,name),'unexpected source root '+name);
  assert(!Object.hasOwn(expected.rules.publicSync,'exploreFollowProfiles667'));
  expected.rules.ownerFollowerSync532=structuredClone(exactOwner);
  expected.rules.publicSync.exploreFollowProfiles667=structuredClone(exactFollow);
  const before=structuredClone(expected);
  delete before.rules.publicSync.soridrawCuratedRevision;
  return {before,after:expected};
}
export function buildCuratedRulesOnly1526(source,live){
  const {before,after}=approvedCuratedRules1526(source);
  if (isDeepEqual(live,after)) return {mode:'ALREADY_EXACT',candidate:structuredClone(live)};
  assert.deepEqual(live,before,'APP1526_LIVE_RULES_DRIFT_STOP');
  const candidate=structuredClone(live);
  candidate.rules.publicSync.soridrawCuratedRevision=structuredClone(exactRule);
  assert.deepEqual(candidate,after);
  return {mode:'ADD_ONLY_CURATED_REVISION_1526',candidate};
}
function isDeepEqual(a,b){try{assert.deepEqual(a,b);return true;}catch{return false;}}
export function verifyCuratedRulesRequest1526(raw){
  const rows=raw.trim().split(/\r?\n/);
  const exact=(key,value)=>assert.deepEqual(rows.filter(x=>x.startsWith(key+'=')),[key+'='+value]);
  exact('release','curated_revision_1526');
  exact('source_pr','1526');
  assert.equal(rows.length,10,'unexpected or duplicate request fields');
  exact('deploy_hosting','false');
  exact('deploy_shared_rtdb_rules','true');
  for(const key of ['functions_deploy','worker_deploy','release_shared_d1_migration','release_shared_user_data_change','main_test_change','production_change'])exact(key,'false');
}
// Separate explicit approval; retain the existing APP738 exact SHA256 and scope verifier.
export function verifyCuratedRulesApproval1526({raw,approval,triggerSha256}={}){
  assert.equal(approval,'APPLY_CURATED_REVISION_1526_RULES_ONLY','APP1526_EXACT_CURATED_APPROVAL_REQUIRED');
  verifyCuratedRulesRequest1526(raw);
  return verifyRulesOnlyApproval({raw,approval:'APPLY_SHARED_RTDB_RULES_ONLY',triggerSha256});
}
export function selfTest1526(source){
  const {before,after}=approvedCuratedRules1526(source);
  const result=buildCuratedRulesOnly1526(source,before);
  assert.equal(result.mode,'ADD_ONLY_CURATED_REVISION_1526');
  assert.deepEqual(result.candidate,after);
  const reduced=structuredClone(result.candidate);
  delete reduced.rules.publicSync.soridrawCuratedRevision;
  assert.deepEqual(reduced,before);
  assert.equal(buildCuratedRulesOnly1526(source,after).mode,'ALREADY_EXACT');
  for(const mutate of [
    x=>{x.rules['.write']=true;},
    x=>{x.rules.publicSync['.read']=true;},
    x=>{x.rules.userSync.$uid['.read']='auth != null';},
    x=>{x.rules.ownerFollowerSync532.$uid['.write']='auth != null';},
    x=>{x.rules.publicSync.exploreFollowProfiles667.$uid['.read']=true;},
    x=>{x.rules.privateLikeBatch416={'.read':true};},
  ]){
    const changed=structuredClone(before);mutate(changed);
    assert.throws(()=>buildCuratedRulesOnly1526(source,changed),/APP1526_LIVE_RULES_DRIFT_STOP/);
  }
  for(const patch of [{'.read':true},{'.write':'auth != null'},{extra:{'.validate':true}}]){
    const changed=structuredClone(after);Object.assign(changed.rules.publicSync.soridrawCuratedRevision,patch);
    assert.throws(()=>buildCuratedRulesOnly1526(source,changed),/APP1526_LIVE_RULES_DRIFT_STOP/);
  }
  const request=['release=curated_revision_1526','source_pr=1526','deploy_hosting=false',
    'deploy_shared_rtdb_rules=true',...['functions_deploy','worker_deploy','release_shared_d1_migration',
    'release_shared_user_data_change','main_test_change','production_change'].map(k=>k+'=false')].join('\n');
  verifyCuratedRulesRequest1526(request);
  for(const invalid of [request+'\nworker_deploy=false',request+'\nextra=1',
    request.replace('functions_deploy=false','functions_deploy=true'),
    request.replace('source_pr=1526','source_pr=1521')])
    assert.throws(()=>verifyCuratedRulesRequest1526(invalid));
  console.log('APP1526_RULES_ONLY_EXACT_DELTA_DRIFT_IDEMPOTENCY=PASS');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [mode,sourcePath,livePath,outPath,modePath]=process.argv.slice(2);
  if(mode==='--request')verifyCuratedRulesRequest1526(readFileSync(sourcePath,'utf8'));
  else{
    const source=JSON.parse(readFileSync(sourcePath,'utf8'));
    if(mode==='--self-test')selfTest1526(source);
    else if(mode==='--postflight'){
      const result=buildCuratedRulesOnly1526(source,JSON.parse(readFileSync(livePath,'utf8')));
      assert.equal(result.mode,'ALREADY_EXACT','APP1526_POSTFLIGHT_NOT_APPLIED');
    }else{
      assert.equal(mode,'--candidate');
      const result=buildCuratedRulesOnly1526(source,JSON.parse(readFileSync(livePath,'utf8')));
      writeFileSync(outPath,JSON.stringify(result.candidate,null,2)+'\n',{flag:'wx'});
      writeFileSync(modePath,result.mode+'\n',{flag:'wx'});
    }
  }
}
