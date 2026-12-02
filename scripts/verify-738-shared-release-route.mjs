import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {classifySharedRelease,verifyRulesOnlyApproval} from './app738-shared-release-route.mjs';
import {verifyHostingOnlyTrigger} from './app738-preview-bundle.mjs';
import {verifyCuratedRulesApproval1526} from './app1526-curated-rules-only.mjs';
const flags='functions_deploy=false\nworker_deploy=false\nrelease_shared_d1_migration=false\nrelease_shared_user_data_change=false\nmain_test_change=false\nproduction_change=false';
const input=(h,r)=>'deploy_hosting='+h+'\ndeploy_shared_rtdb_rules='+r+'\n'+flags;
const hosting=input(true,false),rules=input(false,true);
assert.equal(classifySharedRelease(hosting),'hosting');assert.doesNotThrow(()=>verifyHostingOnlyTrigger(hosting));
assert.equal(classifySharedRelease(rules),'rules');assert.throws(()=>verifyHostingOnlyTrigger(rules),/NOT_HOSTING_ONLY/);
for(const raw of [input(true,true),input(false,false),hosting+'\ndeploy_hosting=false',rules.replace('functions_deploy=false','functions_deploy=true'),rules.replace('worker_deploy=false',''),rules.replace('production_change=false','production_change=true'),rules.replace('deploy_hosting=false','deploy_hosting=maybe')]){
 assert.throws(()=>classifySharedRelease(raw),/APP738_RELEASE_ROUTE_HOLD/);
}
const approval='APPLY_SHARED_RTDB_RULES_ONLY',triggerSha256=createHash('sha256').update(rules).digest('hex');
assert.equal(verifyRulesOnlyApproval({raw:rules,approval,triggerSha256}),true);
for(const opts of [{raw:hosting,approval,triggerSha256},{raw:rules,approval:'',triggerSha256},{raw:rules,approval,triggerSha256:'0'.repeat(64)},{raw:rules+'\n',approval,triggerSha256}]){
 assert.throws(()=>verifyRulesOnlyApproval(opts),/APP738_RELEASE_ROUTE_HOLD/);
}
const candidate=readFileSync('.deploy/app738-shared-rtdb-rules.candidate.yml','utf8');
const producer=readFileSync('.github/workflows/app738-preview-artifact.yml','utf8');
assert.match(candidate,/if: \$\{\{ false \}\}/);
assert.ok(candidate.indexOf('exit 2')<candidate.indexOf('google-github-actions/auth@'));
assert.ok(candidate.indexOf('node scripts/app738-shared-release-route.mjs rules')<candidate.indexOf('google-github-actions/auth@'));
assert.match(candidate,/GITHUB_RUN_ATTEMPT" = '1'/);
assert.match(candidate,/GITHUB_ACTOR_ID" = '268937716'/);
assert.match(candidate,/GITHUB_WORKFLOW_SHA" = "\$APPROVED_SHA"/);
assert.doesNotMatch(candidate,/--only hosting|hosting:clone|firebase deploy|FIREBASE_ACCESS_TOKEN|HOSTING_JOURNAL_APP_PRIVATE_KEY/);
for(const marker of ['verify-studio-heart-handoff-live-additive.mjs','verify-418-rtdb-rules-delta.mjs','verify-434-publication-rtdb-additive.mjs','STUDIO_HEART_SHARED_RTDB_POST_DEPLOY_DRIFT_STOP','SHARED_RTDB_RULES_EXACT_MATCH=PASS','NO_USER_DATA_MIGRATION=true'])assert.ok(candidate.includes(marker));
assert.doesNotMatch(producer,/secrets\.|google-github-actions\/auth|firebase deploy|--only hosting/);
console.log('APP738_RELEASE_ROUTE_HOSTING_RULES_MIXED_APPROVAL_AND_HARD_HOLD=PASS_SYNTHETIC');

// Preserve the former manual exact-current-SHA Hosting-only request, without
// adding a credential or bypassing the trusted main receiver's HOLD.
const writer=readFileSync('.github/workflows/app738-hosting-writer.yml','utf8');
const writerJob=writer.slice(writer.indexOf('  writer:'),writer.indexOf('  journal-proof:'));
assert.match(producer,/workflow_dispatch:\n    inputs:\n      target_sha:/);
assert.match(producer,/github\.ref == 'refs\/heads\/preview' && github\.run_attempt == 1/);
assert.match(producer,/github\.actor_id == '268937716' && inputs\.target_sha == github\.sha/);
assert.match(producer,/test "\$APPROVED_SHA" = "\$GITHUB_SHA"/);
assert.ok(producer.indexOf('verifyHostingOnlyTrigger')<producer.indexOf('npm ci'));
assert.match(writerJob,/github\.ref == 'refs\/heads\/main' && github\.run_attempt == 1/);
assert.match(writerJob,/github\.event\.workflow_run\.event == 'workflow_dispatch' &&\s+github\.event\.workflow_run\.actor\.id == 268937716/);
assert.match(writerJob,/github\.event\.workflow_run\.run_attempt == 1/);
assert.ok(writerJob.indexOf('assertApp738ProductionWriteAuthority()')<writerJob.indexOf('google-github-actions/auth@'));
assert.ok(writerJob.indexOf('assertApp738ProductionWriteAuthority()')<writerJob.indexOf('actions/create-github-app-token@'));
console.log('APP738_PINNED_MANUAL_HOSTING_AND_RECEIVER_HOLD=PASS_SOURCE');

const separated=readFileSync('.github/workflows/app738-shared-rtdb-rules.yml','utf8');
const fence=readFileSync('.deploy/app738-legacy-preview-fence.candidate.yml','utf8');
const plan=JSON.parse(readFileSync('.deploy/app738-cutover-preparation.json','utf8'));
assert.equal(plan.approvedScope,'SOURCE_PREPARATION_ONLY');
assert.equal(plan.source.main,'96e38a20608ea22d872bf53d97616e83868cd275');
assert.equal(plan.source.preview,'918c28e54c5afb4d5697d407d6ae7f6b23476cf1');
assert.equal(plan.source.production,'fa81b02b695a8e935cdbbf8cab1efe1b2c9387f4');
assert.ok(separated.includes("if: ${{ inputs.release_kind == 'curated1526' && inputs.approval == 'APPLY_CURATED_REVISION_1526_RULES_ONLY' }}"));
assert.ok(separated.includes("CURATED_ACTIVATION: 'DIRECTOR_AUTHORIZED_CURATED_ONLY'"));
assert.match(separated,/test "\$GITHUB_REF" = refs\/heads\/main/);
assert.match(separated,/test "\$GITHUB_RUN_ATTEMPT" = 1/);
assert.match(separated,/test "\$GITHUB_ACTOR_ID" = '268937716'/);
assert.match(separated,/path: controller/);assert.match(separated,/path: source/);
assert.ok(separated.indexOf('APP738_SHARED_RULES_CUTOVER_HOLD')<separated.indexOf('google-github-actions/auth@'));
assert.ok(separated.indexOf('verifyCuratedRulesApproval1526')<separated.indexOf('google-github-actions/auth@'));
assert.ok(separated.indexOf('APP1526_CURATED_RULES_ACTIVATION_HOLD')<separated.indexOf('google-github-actions/auth@'));
assert.doesNotMatch(separated,/^\s*push:|^\s*pull_request:|\.deploy\/preview-app-release\.trigger|--only hosting|hosting:clone|firebase deploy|HOSTING_JOURNAL_APP_PRIVATE_KEY|FIREBASE_ACCESS_TOKEN/m);
// Scope-specific trigger and negative approval tests. No cloud credential.
const curatedTrigger=readFileSync('.deploy/app1526-curated-rules-release.trigger','utf8');
const curatedApproval='APPLY_CURATED_REVISION_1526_RULES_ONLY';
const curatedDigest=createHash('sha256').update(curatedTrigger).digest('hex');
const curatedOptions={raw:curatedTrigger,approval:curatedApproval,triggerSha256:curatedDigest};
assert.equal(verifyCuratedRulesApproval1526(curatedOptions),true);
for(const invalid of [
  {...curatedOptions,approval:'APPLY_SHARED_RTDB_RULES_ONLY'},
  {...curatedOptions,triggerSha256:'0'.repeat(64)},
  {...curatedOptions,raw:curatedTrigger+'\n'},
  {...curatedOptions,raw:rules,triggerSha256},
  {...curatedOptions,raw:curatedTrigger.replace('worker_deploy=false','worker_deploy=true'),triggerSha256:createHash('sha256').update(curatedTrigger.replace('worker_deploy=false','worker_deploy=true')).digest('hex')},
]) assert.throws(()=>verifyCuratedRulesApproval1526(invalid));
const preauth=separated.slice(0,separated.indexOf('google-github-actions/auth@'));
assert.ok(preauth.includes('if [ "$RELEASE_KIND" != curated1526 ]; then\n            echo APP738_SHARED_RULES_CUTOVER_HOLD\n            exit 2\n          fi'));
assert.ok(preauth.includes('if [ "$CURATED_ACTIVATION" != DIRECTOR_AUTHORIZED_CURATED_ONLY ]; then\n            echo APP1526_CURATED_RULES_ACTIVATION_HOLD\n            exit 2\n          fi'));
assert.equal(separated.split("request='.deploy/app1526-curated-rules-release.trigger'").length,3);
assert.equal(separated.split('git -C controller hash-object --no-filters "$request"').length,3);
assert.equal(separated.split('test "$RELEASE_KIND" = curated1526').length,3);
assert.equal(separated.split('test "$CURATED_ACTIVATION" = DIRECTOR_AUTHORIZED_CURATED_ONLY').length,3);
console.log('APP1526_CURATED_APPROVAL_TRIGGER_AND_LEGACY_DENIAL=PASS_SOURCE');
const expectedBody=candidate.slice(candidate.indexOf('          # Use the same proven official REST rule path')).replaceAll('.deploy/preview-app-release.trigger','.deploy/shared-rtdb-rules-release.trigger').replace('approval=director_yes_studio_heart_shared_rules_and_preview_hosting','approval=director_yes_studio_heart_shared_rules_only').replace('          python3 -m pip install --quiet google-auth requests\n','').replace(/\bpython3\b/g,"\"$RUNNER_TEMP/app738-rules-venv/bin/python\" -I").trimEnd();
// Validate the new scope separately, then retain the full byte-for-byte
// legacy release-body comparison. The new branch is never ignored by tests.
const curatedBegin=separated.indexOf('          # APP1526_CURATED_TRANSACTION_BEGIN\n');
const curatedEnd=separated.indexOf('          # APP1526_CURATED_TRANSACTION_END\n')+'          # APP1526_CURATED_TRANSACTION_END\n'.length;
assert.ok(curatedBegin>0&&curatedEnd>curatedBegin);
const curatedBody=separated.slice(curatedBegin,curatedEnd);
const reviewedCuratedBody="          # APP1526_CURATED_TRANSACTION_BEGIN\n          # This branch stays unreachable while the existing controller HOLDs\n          # are in effect. Once independently reviewed, only a scoped owner\n          # dispatch may enable it; the legacy branches remain unchanged.\n          if [ \"$RELEASE_KIND\" = curated1526 ]; then\n            planner=\"$GITHUB_WORKSPACE/controller/scripts/app1526-curated-rules-only.mjs\"\n            node \"$planner\" --candidate database.rules.json \"$RUNNER_TEMP/rtdb-rules-before.json\" \"$RUNNER_TEMP/app1526-candidate.json\" \"$RUNNER_TEMP/app1526-mode.txt\"\n            code=\"$(curl -sS --max-time 30 -o \"$RUNNER_TEMP/app1526-recheck.json\" -w '%{http_code}' \"$auth_url\")\"\n            test \"$code\" = '200'\n            node \"$planner\" --candidate database.rules.json \"$RUNNER_TEMP/app1526-recheck.json\" \"$RUNNER_TEMP/app1526-preput.json\" \"$RUNNER_TEMP/app1526-preput-mode.txt\"\n            cmp \"$RUNNER_TEMP/app1526-candidate.json\" \"$RUNNER_TEMP/app1526-preput.json\"\n            cmp \"$RUNNER_TEMP/app1526-mode.txt\" \"$RUNNER_TEMP/app1526-preput-mode.txt\"\n            mode=\"$(cat \"$RUNNER_TEMP/app1526-preput-mode.txt\")\"\n            if [ \"$mode\" = ADD_ONLY_CURATED_REVISION_1526 ]; then\n              check_request\n              code=\"$(curl -sS --max-time 30 -X PUT -H 'Content-Type: application/json' --data-binary @\"$RUNNER_TEMP/app1526-preput.json\" -o \"$RUNNER_TEMP/app1526-put.json\" -w '%{http_code}' \"$auth_url\")\"\n              test \"$code\" = '200'\n            elif [ \"$mode\" != ALREADY_EXACT ]; then\n              exit 2\n            fi\n            code=\"$(curl -sS --max-time 30 -o \"$RUNNER_TEMP/app1526-after.json\" -w '%{http_code}' \"$auth_url\")\"\n            test \"$code\" = '200'\n            node \"$planner\" --postflight database.rules.json \"$RUNNER_TEMP/app1526-after.json\"\n            echo APP1526_CURATED_RULES_EXACT_ONE_CHILD=PASS\n            echo NO_USER_DATA_MIGRATION=true\n            exit 0\n          fi\n          # APP1526_CURATED_TRANSACTION_END\n";
assert.equal(curatedBody,reviewedCuratedBody,'APP1526 exact scoped transaction contract');
assert.equal((curatedBody.match(/-X PUT/g)||[]).length,1);
assert.ok(curatedBody.indexOf('check_request')<curatedBody.indexOf('-X PUT'));
assert.ok(separated.indexOf('APP738_SHARED_RULES_CUTOVER_HOLD')<separated.indexOf('google-github-actions/auth@'));
assert.ok(separated.includes("if: ${{ inputs.release_kind == 'curated1526' && inputs.approval == 'APPLY_CURATED_REVISION_1526_RULES_ONLY' }}"));
assert.ok(separated.includes("CURATED_ACTIVATION: 'DIRECTOR_AUTHORIZED_CURATED_ONLY'"));
assert.ok(curatedBody.indexOf('--postflight')>curatedBody.indexOf('-X PUT'));
const legacySeparated=separated.slice(0,curatedBegin)+separated.slice(curatedEnd);
const actualBody=legacySeparated.slice(legacySeparated.indexOf('          # Use the same proven official REST rule path')).replace(/^\s*check_request\n/gm,'').replaceAll('"$GITHUB_WORKSPACE/source/.deploy/shared-rtdb-rules-release.trigger"','.deploy/shared-rtdb-rules-release.trigger').trimEnd();
assert.equal(actualBody,expectedBody);
assert.equal((legacySeparated.match(/^\s*check_request\s*$/gm)||[]).length,2);
assert.equal((curatedBody.match(/^\s*check_request\s*$/gm)||[]).length,1);
assert.doesNotMatch(fence,/secrets\.|auth@|checkout@|firebase deploy|hosting:clone|https?:\/\//);
assert.match(fence,/LEGACY_PREVIEW_HOSTING_AND_RULES_DISABLED/);assert.match(fence,/exit 2/);
assert.equal(plan.rules.status,'HARD_HOLD');
assert.match(writerJob,/assertApp738ProductionWriteAuthority\(\)/);
console.log('APP738_CUTOVER_RULES_BODY_LEGACY_FENCE_AND_HARD_HOLD=PASS_SOURCE');

const inventoryWorkflow=readFileSync('.github/workflows/verify-738-shared-release-route.yml','utf8');
assert.match(inventoryWorkflow,/firebasehosting\[\.\]googleapis\[\.\]com/);
assert.match(inventoryWorkflow,/git -C "\$fixture" grep --cached -l -E "\$pattern"/);
assert.match(inventoryWorkflow,/git grep -l -E "\$pattern" "\$sha"/);
assert.match(separated,/REVIEWED_RULES_SHA: \$\{\{ inputs\.release_kind == 'curated1526' && '7046163db68ca675f9c22a56b1968eff63a18e60' \|\| '918c28e54c5afb4d5697d407d6ae7f6b23476cf1' \}\}/);
assert.match(separated,/ref: \$\{\{ env\.REVIEWED_RULES_SHA \}\}\n\s+path: reviewed-rules/);
assert.match(separated,/working-directory: reviewed-rules/);
assert.doesNotMatch(separated,/working-directory: source/);
const checkedClosure=["database.rules.json","scripts/emulator/app550.additive.database.rules.json","scripts/verify-studio-heart-handoff-live-additive.mjs","scripts/verify-418-rtdb-rules-delta.mjs","scripts/verify-434-publication-rtdb-additive.mjs","scripts/build-416-private-server-rules.mjs","scripts/lib/public-follow-rules-667.mjs","scripts/verify-450-shared-rtdb-additive.mjs"];
for(const path of checkedClosure)assert.equal(separated.split(path).length>=3,true);
assert.equal((separated.match(/cmp "reviewed-rules\/\$path" "source\/\$path"/g)||[]).length,2);
assert.equal((separated.match(/hash-object --no-filters "\$path"/g)||[]).length,2);
assert.ok(separated.indexOf('cmp "reviewed-rules/$path" "source/$path"')<separated.indexOf('google-github-actions/auth@'));
assert.equal((separated.match(/\n\s+working-directory: reviewed-rules/g)||[]).length,1);
console.log('APP738_AUDIT_PINNED_RULES_VALIDATORS_AND_INVENTORY=PASS_SOURCE');

const lockText=readFileSync('.deploy/app738-rtdb-python.lock.txt','utf8');
const lockLines=lockText.split('\n').filter(line=>line&&!line.startsWith('#'));
assert.equal(lockLines.length,11);
for(const line of lockLines)assert.match(line,/^[A-Za-z0-9_.-]+==[0-9][A-Za-z0-9.]* --hash=sha256:[a-f0-9]{64}$/);
assert.equal(new Set(lockLines.map(line=>line.split('==')[0].toLowerCase().replaceAll('_','-'))).size,11);
assert.ok(lockLines.some(line=>line.startsWith('google-auth==2.63.1 ')));
assert.ok(lockLines.some(line=>line.startsWith('requests==2.34.2 ')));
const authIndex=separated.indexOf('google-github-actions/auth@');
assert.ok(separated.indexOf('--require-hashes --only-binary=:all:')>separated.indexOf('APP738_SHARED_RULES_CUTOVER_HOLD'));
assert.ok(separated.indexOf('--require-hashes --only-binary=:all:')<authIndex);
assert.ok(separated.indexOf('controller/.deploy/app738-rtdb-python.lock.txt')<authIndex);
assert.doesNotMatch(separated.slice(authIndex),/\bpip\b.*\binstall\b/);
assert.doesNotMatch(writer,/wif-main-readonly|id: wif-main|steps\.wif-main\.outputs/);
assert.equal((writerJob.match(/id-token: write/g)||[]).length,1);
assert.ok(writerJob.indexOf('assertApp738ProductionWriteAuthority()')<writerJob.indexOf('google-github-actions/auth@'));
console.log('APP738_RULES_HASH_LOCK_AND_VIEWER_PROOF_RETIRED=PASS_SOURCE');
