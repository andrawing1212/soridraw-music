import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {inspectPendingHostingOutcome,reconcileHostingJournalCandidate} from './app738-hosting-writer-candidate.mjs';
import {mkdtempSync,writeFileSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {makePreviewBundle,inspectPreviewBundle,stagePreviewVersion,runPreviewBundleCandidate} from './app738-preview-bundle.mjs';
import {createApp738HostingApi} from './app738-firebase-hosting-runtime.mjs';
const sha='a'.repeat(40),configRaw='{}',config={headers:[]};
const triggerRaw='deploy_hosting=true\ndeploy_shared_rtdb_rules=false\nfunctions_deploy=false\nworker_deploy=false\nrelease_shared_d1_migration=false\nrelease_shared_user_data_change=false\nmain_test_change=false\nproduction_change=false';
const dir=mkdtempSync(join(tmpdir(),'app738-bundle-'));
let raw;
try{writeFileSync(join(dir,'index.html'),'hello');writeFileSync(join(dir,'app-version.json'),'{"version":"1"}');raw=makePreviewBundle({dir,sourceSha:sha,configRaw,triggerRaw});}finally{rmSync(dir,{recursive:true,force:true});}
const inputs={raw,sourceSha:sha,configRaw,triggerRaw},bundle=inspectPreviewBundle(inputs);
assert.equal(bundle.files.length,2);
assert.throws(()=>inspectPreviewBundle({...inputs,sourceSha:'b'.repeat(40)}),/PROVENANCE/);
assert.throws(()=>inspectPreviewBundle({...inputs,triggerRaw:triggerRaw.replace('functions_deploy=false','functions_deploy=true')}),/NOT_HOSTING_ONLY/);
const bad=JSON.parse(raw);bad.files[0].path='/../evil';assert.throws(()=>inspectPreviewBundle({...inputs,raw:JSON.stringify(bad)}),/FILE_IDENTITY/);
bad.files[0].path='/ok';bad.files[0].data='YWJj';assert.throws(()=>inspectPreviewBundle({...inputs,raw:JSON.stringify(bad)}),/FILE_BYTES/);
const version='sites/soridraw-preview/versions/newv';
let writes=[];
const request=async(method,path,body)=>{
 writes.push([method,path]);
 if(path==='sites/soridraw-preview/versions')return {name:version,status:'CREATED'};
 if(path===version+':populateFiles')return {uploadRequiredHashes:Object.values(body.files),uploadUrl:'https://upload-firebasehosting.googleapis.com/upload/'+version+'/files'};
 return {name:version,status:'FINALIZED',config};
};
const uploads=[];
assert.equal(await stagePreviewVersion({bundle,config,request,upload:async(url,bytes)=>{uploads.push(url);assert.ok(gunzipSync(bytes).length);}}),version);
assert.equal(writes.length,3);assert.equal(uploads.length,2);
await assert.rejects(()=>stagePreviewVersion({bundle,config,request:async(m,p,b)=>p.endsWith(':populateFiles')?{uploadRequiredHashes:['c'.repeat(64)],uploadUrl:'https://evil.invalid'}:request(m,p,b),upload:async()=>{throw Error('must not upload')}}),/UPLOAD_HASH_SCOPE/);
const block=createApp738HostingApi('fake',{send:async()=>{throw Error('must not reach network')}});
await assert.rejects(()=>block.stagePreview(bundle,config),/PRODUCTION_EXCLUSIVE_WRITER_UNVERIFIED/);
await assert.rejects(()=>block.releasePreview(version,'APP738 preview '+sha),/PRODUCTION_EXCLUSIVE_WRITER_UNVERIFIED/);
const cfgHash=createHash('sha256').update(JSON.stringify(config)).digest('hex');
let state={schema:1,phase:'idle'},id='0'.repeat(40),n=0;
const journal={read:()=>({sha:id,state}),readPriorIdle:()=>({sha:'0'.repeat(40),state:{schema:1,phase:'idle',result:priorReceipt}}),compareAppend:(expected,next)=>{assert.equal(expected,id);state=structuredClone(next);id=(++n).toString(16).padStart(40,'0');return id;}};
let live={site:'soridraw-preview',version:'sites/soridraw-preview/versions/oldv',release:'sites/soridraw-preview/releases/old',config,filesSha256:'c'.repeat(64),configSha256:cfgHash};
const api={assertExclusiveReleaseAuthority:async()=>true,snapshotLive:async()=>live,live:async()=>live,
 stagePreview:async()=>{assert.equal(state.phase,'pending');return version;},
 snapshotVersion:async()=>({site:'soridraw-preview',version,filesSha256:bundle.filesSha256,configSha256:cfgHash}),
 releasePreview:async()=>{assert.equal(state.phase,'pending');live={...live,version,release:'sites/soridraw-preview/releases/new',filesSha256:bundle.filesSha256};return {name:live.release,version:{name:version}};}};
const opts={journal,api,bundle,sourceSha:sha,readCurrentPreviewSha:async()=>sha,smoke:async()=>true};
// Independent audit regression 1: source changes after acquiring the
// lock but before any Hosting mutation. Only an exact, reviewed no-write
// outcome can release the pending journal (not an automatic timeout).
let stageCalls=0,releaseCalls=0;
const original=structuredClone(live);
const priorReceipt={version:original.version,release:original.release,filesSha256:original.filesSha256,configSha256:original.configSha256,sourceSha:'7'.repeat(40),evidenceSha256:'8'.repeat(64)};
state.result=priorReceipt;
const noWriteApi={...api,stagePreview:async()=>{stageCalls++;throw Error('unexpected staging');},
 releasePreview:async()=>{releaseCalls++;throw Error('unexpected release');}};
await assert.rejects(()=>runPreviewBundleCandidate({...opts,api:noWriteApi,readCurrentPreviewSha:async()=>'b'.repeat(40)}),/SOURCE_OR_BASELINE_CHANGED/);
assert.equal(stageCalls+releaseCalls,0);assert.equal(state.phase,'pending');
const record=journal.read(),report=inspectPendingHostingOutcome({record,observed:live});
assert.equal(report.outcome,'NO_HOSTING_WRITE_BASELINE_OBSERVED');
assert.equal(report.canAutoUnlock,false);
assert.equal(inspectPendingHostingOutcome({record:{...record,state:{...record.state,checkpointProtocol:1}},observed:live}).outcome,'UNKNOWN_OR_FOREIGN_HOLD');
assert.equal(inspectPendingHostingOutcome({record,observed:{...live,release:'sites/soridraw-preview/releases/foreign'}}).outcome,'UNKNOWN_OR_FOREIGN_HOLD');
const reviewRaw=JSON.stringify({kind:'APP738_JOURNAL_RECONCILIATION_V1',journalSha:record.sha,attempt:report.attempt,requestDigest:report.requestDigest,outcome:report.outcome,observed:report.observed});
const reconcile={journal,api:noWriteApi,reviewRaw,reviewSha256:createHash('sha256').update(reviewRaw).digest('hex'),approval:'RECONCILE_HOSTING_JOURNAL',verifyIndependentReview:async()=>true};
await assert.rejects(()=>reconcileHostingJournalCandidate({...reconcile,verifyIndependentReview:async()=>false}),/INDEPENDENT_TERMINAL_REVIEW_REQUIRED/);
assert.equal(state.phase,'pending');
assert.equal((await reconcileHostingJournalCandidate(reconcile)).hostingWrites,0);
assert.equal(state.phase,'idle');assert.equal(stageCalls+releaseCalls,0);assert.deepEqual(state.result,priorReceipt);
// Independent audit regression 2: a foreign release becomes active
// during the smoke test. No success and no automatic overwrite/unlock.
await assert.rejects(()=>runPreviewBundleCandidate({...opts,smoke:async()=>{
 live={...live,release:'sites/soridraw-preview/releases/foreign'};return true;
}}),/FINAL_LIVE_OUTCOME_DRIFT/);
assert.equal(state.phase,'pending');
assert.equal(inspectPendingHostingOutcome({record:journal.read(),observed:live}).outcome,'UNKNOWN_OR_FOREIGN_HOLD');
// Independent fixture reset only; no live journal reset path.
state={schema:1,phase:'idle'};live=structuredClone(original);
await runPreviewBundleCandidate(opts);assert.equal(state.phase,'idle');
await assert.rejects(()=>runPreviewBundleCandidate({...opts,api:{...api,stagePreview:async()=>{throw Error('unknown staging ACK')}}}),/unknown staging ACK/);
assert.equal(state.phase,'pending');
assert.equal(state.checkpoints.at(-1).kind,'stage-intent');
assert.equal(inspectPendingHostingOutcome({record:journal.read(),observed:live}).outcome,'UNKNOWN_OR_FOREIGN_HOLD');
let ran=0;await assert.rejects(()=>runPreviewBundleCandidate({...opts,api:{...api,stagePreview:async()=>{ran++}}}),/PENDING_OR_UNKNOWN_ATTEMPT/);assert.equal(ran,0);
const wf=readFileSync('.github/workflows/app738-hosting-writer.yml','utf8'),producer=readFileSync('.github/workflows/app738-preview-artifact.yml','utf8');
assert.ok(wf.indexOf('assertApp738ProductionWriteAuthority()')<wf.indexOf('google-github-actions/auth@'));
assert.ok(!producer.includes('id-token: write')&&!producer.includes('secrets.')&&!producer.includes('firebase deploy'));
assert.match(wf,/head_repository.id == 1188157610/);assert.match(wf,/github.event.workflow_run.path == '.github\/workflows\/app738-preview-artifact.yml'/);
console.log('APP738_PREVIEW_BUNDLE_UPLOAD_SCOPE_JOURNAL_AND_AUTH_HOLD=PASS_SYNTHETIC');

console.log('APP738_PREWRITE_REVIEWED_RECOVERY_AND_FINAL_RELEASE_DRIFT=PASS_SYNTHETIC');

assert.ok(wf.indexOf('assertApp738ProductionWriteAuthority()')<wf.indexOf('actions/create-github-app-token@'));
assert.doesNotMatch(wf,/^\s*contents: write\s*$/m);
assert.match(wf,/app-id: '5968461'/);
assert.match(wf,/permission-contents: write/);
const proofJob=wf.slice(wf.indexOf('  journal-proof:'));
assert.ok(!proofJob.includes('google-github-actions/auth@')&&!proofJob.includes('id-token: write')&&!proofJob.includes('FIREBASE_ACCESS_TOKEN'));
assert.match(proofJob,/inputs.mode == 'journal-proof'/);
assert.match(proofJob,/node scripts\/app738-journal-app-proof.mjs/);
assert.match(proofJob,/github\.actor_id == '268937716' &&\s+github\.run_attempt == 1 &&\s+inputs\.mode == 'journal-proof'/);
assert.ok(proofJob.indexOf('github.run_attempt == 1')<proofJob.indexOf('actions/create-github-app-token@'));
// Original actor identity remains the owner on reruns. Reject before any Git or journal access.
for(const attempt of [undefined,'2','3']){
 const env={GITHUB_REPOSITORY_ID:'1188157610',GITHUB_REF:'refs/heads/main',GITHUB_ACTOR_ID:'268937716',GITHUB_EVENT_NAME:'workflow_dispatch',HOSTING_JOURNAL_APP_TOKEN:'synthetic-not-a-real-token'};
 if(attempt!==undefined)env.GITHUB_RUN_ATTEMPT=attempt;
 const child=spawnSync(process.execPath,['scripts/app738-journal-app-proof.mjs'],{env,encoding:'utf8',timeout:5000});
 assert.equal(child.status,2);assert.equal(child.stderr.trim(),'JOURNAL_PROOF_CONTEXT');assert.equal(child.stdout,'');
}
console.log('APP738_JOURNAL_APP_SCOPE_AND_PROOF_ISOLATION=PASS_SOURCE');
console.log('APP738_JOURNAL_PROOF_RERUN_DENIED=PASS_SYNTHETIC');

// The historical main Viewer proof is preserved in its exact prior SHA and
// Actions #46178373025. The cutover candidate must not mint prospective
// writer tokens through that proof after role elevation.
assert.doesNotMatch(wf,/wif-main-readonly|id: wif-main|steps\.wif-main\.outputs/);
assert.match(wf,/options: \[journal-proof, production, reconcile-production, first-preview, reconcile-first-preview-release, preview-rollback-drill\]/);
const writerOnly=wf.slice(wf.indexOf('  writer:'),wf.indexOf('  journal-proof:'));
assert.equal((writerOnly.match(/^\s*id-token: write\s*$/gm)||[]).length,1);
assert.equal((wf.match(/google-github-actions\/auth@/g)||[]).length,1);
assert.match(writerOnly,/environment: hosting-writer/);
assert.match(writerOnly,/github\.ref == 'refs\/heads\/main' && github\.run_attempt == 1/);
assert.match(writerOnly,/inputs\.mode == 'production'/);
assert.ok(writerOnly.indexOf('assertApp738ProductionWriteAuthority()')<writerOnly.indexOf('google-github-actions/auth@'));
console.log('APP738_MAIN_WIF_VIEWER_PROOF_RETIRED_WRITER_HOLD=PASS_SOURCE');

await import('./verify-738-first-preview.mjs');

await import('./verify-738-auto-preview.mjs');

const autoCaller=wf.slice(wf.indexOf('  auto-preview:'),wf.indexOf('  preview-rollback-drill:'));
const drillCaller=wf.slice(wf.indexOf('  preview-rollback-drill:'),wf.indexOf('  writer:'));
const trustedAuto=readFileSync('.github/workflows/app738-preview-auto-trusted.yml','utf8');
assert.match(autoCaller,/github.event_name == 'workflow_run'/);
assert.match(autoCaller,/vars.APP738_AUTO_PREVIEW_COORDINATION == 'STANDING_PREVIEW_CONTROLLER_ONLY_ACCEPT_NONATOMIC_RACE'/);
assert.match(autoCaller,/uses: andrawing1212\/soridraw-music\/\.github\/workflows\/app738-preview-auto-trusted\.yml@bba0c1bd8617fc42cda909857377abc0520e717b/);
assert.doesNotMatch(autoCaller,/steps:|secrets: inherit|google-github-actions\/auth/);
assert.match(writerOnly,/vars.APP738_AUTO_PREVIEW_COORDINATION != 'STANDING_PREVIEW_CONTROLLER_ONLY_ACCEPT_NONATOMIC_RACE'/);
assert.equal((trustedAuto.match(/google-github-actions\/auth@/g)||[]).length,1);
assert.match(trustedAuto,/on:\n  workflow_call:/);
assert.doesNotMatch(trustedAuto,/workflow_dispatch:|pull_request:|secrets: inherit/);
assert.match(trustedAuto,/APP738_CONTROLLER_SHA: '563ca7c228c3132ad04240d4eb5e5eb310aeee2a'/);
assert.match(trustedAuto,/ref: '563ca7c228c3132ad04240d4eb5e5eb310aeee2a'/);
assert.ok(trustedAuto.indexOf('app738-auto-preview-cli.mjs check')<trustedAuto.indexOf('google-github-actions/auth@'));
assert.ok(trustedAuto.indexOf('app738-auto-preview-cli.mjs check')<trustedAuto.indexOf('actions/create-github-app-token@'));
assert.match(trustedAuto,/environment: hosting-writer/);
assert.match(trustedAuto,/app738-auto-preview-cli.mjs release/);
console.log('APP738_IMMUTABLE_REUSABLE_AUTO_WORKFLOW_SOURCE=PASS');

assert.doesNotMatch(trustedAuto,/actions\/download-artifact@/);
assert.match(trustedAuto,/app738-auto-preview-cli\.mjs check "\$RUNNER_TEMP\/app738-bundle\.zip"/);
assert.match(trustedAuto,/app738-auto-preview-cli\.mjs release "\$RUNNER_TEMP\/app738-bundle\.zip"/);

assert.match(drillCaller,/github.event_name == 'workflow_dispatch' && inputs.mode == 'preview-rollback-drill'/);
assert.match(drillCaller,/uses: andrawing1212\/soridraw-music\/\.github\/workflows\/app738-preview-auto-trusted\.yml@e0de0c04e1d7418033a0694f9d7457724799ae44/);
assert.doesNotMatch(drillCaller,/steps:|secrets: inherit|google-github-actions\/auth/);
assert.match(trustedAuto,/github.event.inputs.mode == 'preview-rollback-drill'/);
console.log('APP738_DRILL_SEPARATE_IMMUTABLE_REF_EXISTING_AUTO_UNCHANGED=PASS_SOURCE');

const prodCaller=wf.slice(wf.indexOf('  coordinated-production:'),wf.indexOf('  coordinated-production-comment:'));
const commentCaller=wf.slice(wf.indexOf('  coordinated-production-comment:'),wf.indexOf('  coordinated-production-recovery:'));
const recoveryCaller=wf.slice(wf.indexOf('  coordinated-production-recovery:'),wf.indexOf('  auto-preview:'));
const prodTrusted=readFileSync('.github/workflows/app738-production-trusted.yml','utf8');
assert.match(prodCaller,/uses: andrawing1212\/soridraw-music\/\.github\/workflows\/app738-production-trusted\.yml@a51a9c76f4a99c04d24b225cd74b893815d54607/);
assert.match(commentCaller,/uses: andrawing1212\/soridraw-music\/\.github\/workflows\/app738-production-trusted\.yml@a51a9c76f4a99c04d24b225cd74b893815d54607/);
assert.match(prodCaller,/github.event_name == 'workflow_dispatch'/);
assert.doesNotMatch(prodCaller,/issue_comment/);
assert.doesNotMatch(commentCaller,/workflow_dispatch/);
assert.match(prodCaller,/github.actor_id == '268937716'/);
assert.match(wf,/issue_comment:\n    types: \[created\]/);
for(const route of [commentCaller,prodTrusted]){
 assert.match(route,/github.event_name == 'issue_comment'/);
 assert.match(route,/github.event.action == 'created'/);
 assert.match(route,/github.event.comment.user.id == 268937716/);
 assert.match(route,/github.event.sender.id == 268937716/);
 assert.match(route,/github.event.comment.author_association == 'OWNER'/);
 assert.match(route,/github.event.issue.pull_request != null/);
 assert.match(route,/startsWith\(github.event.comment.body, '\/app738-production DEPLOY_PRODUCTION '\)/);
}
assert.match(wf,/app738-ignored-comment-/);
assert.match(prodCaller,/inputs.production_approval == 'DEPLOY_PRODUCTION'/);
assert.match(prodCaller,/inputs.preview_coordination == 'PAUSED_EXTERNAL_WRITERS_ACCEPT_NONATOMIC_PRODUCTION'/);
assert.match(writerOnly,/inputs.preview_coordination != 'PAUSED_EXTERNAL_WRITERS_ACCEPT_NONATOMIC_PRODUCTION'/);
assert.match(prodTrusted,/on:\n  workflow_call:/);
assert.doesNotMatch(prodTrusted,/workflow_dispatch:|pull_request:|secrets: inherit/);
assert.match(prodTrusted,/ref: 'e5a90bf8ffa37c723120d0af40ad1cc84e36ef6f'/);
assert.ok(prodTrusted.indexOf('app738-production-cli.mjs check')<prodTrusted.indexOf('google-github-actions/auth@'));
assert.ok(prodTrusted.indexOf('app738-production-cli.mjs check')<prodTrusted.indexOf('actions/create-github-app-token@'));
assert.match(prodTrusted,/app738-production-cli.mjs release/);
assert.match(recoveryCaller,/inputs\.production_approval == 'RECONCILE_PRODUCTION'/);
assert.match(recoveryCaller,/github\.actor_id == '268937716'/);
assert.match(recoveryCaller,/startsWith\(github\.event\.comment\.body, '\/app738-production-recovery RECONCILE_PRODUCTION '\)/);
assert.match(recoveryCaller,/app738-production-trusted\.yml@a51a9c76f4a99c04d24b225cd74b893815d54607/);
assert.match(recoveryCaller,/actions: read/);
assert.match(prodTrusted,/APP738_RECOVERY_MODE/);
assert.ok(prodTrusted.indexOf('app738-production-recovery-cli.mjs check')<prodTrusted.indexOf('google-github-actions/auth@'));
assert.match(prodTrusted,/if: env\.APP738_RECOVERY_MODE == 'true'[\s\S]*?app738-production-recovery-cli\.mjs reconcile/);
assert.match(prodTrusted,/if: env\.APP738_RECOVERY_MODE != 'true'[\s\S]*?app738-production-cli\.mjs release/);
console.log('APP738_PRODUCTION_SEPARATE_IMMUTABLE_OWNER_ROUTE=PASS_SOURCE');
