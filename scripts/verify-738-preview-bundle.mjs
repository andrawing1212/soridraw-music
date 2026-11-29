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
const journal={read:()=>({sha:id,state}),compareAppend:(expected,next)=>{assert.equal(expected,id);state=structuredClone(next);id=(++n).toString(16).padStart(40,'0');return id;}};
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
assert.equal(state.phase,'idle');assert.equal(stageCalls+releaseCalls,0);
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
const proofJob=wf.slice(wf.indexOf('  journal-proof:'),wf.indexOf('  writer-authority-proof:'));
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

// The historic Viewer proof stays retired; the temporary authority proof is
// a separate owner-dispatched job, not the writer or journal execution path.
assert.doesNotMatch(wf,/wif-main-readonly|id: wif-main|steps\.wif-main\.outputs/);
assert.match(wf,/options: \[journal-proof, production, writer-authority-proof\]/);
const writerOnly=wf.slice(wf.indexOf('  writer:'),wf.indexOf('  journal-proof:'));
const authority=wf.slice(wf.indexOf('  writer-authority-proof:'));
assert.equal((wf.match(/^\s*id-token: write\s*$/gm)||[]).length,2);
assert.equal((wf.match(/google-github-actions\/auth@/g)||[]).length,2);
assert.equal((writerOnly.match(/google-github-actions\/auth@/g)||[]).length,1);
assert.match(writerOnly,/environment: hosting-writer/);
assert.match(writerOnly,/github\.ref == 'refs\/heads\/main' && github\.run_attempt == 1/);
assert.match(writerOnly,/inputs\.mode == 'production'/);
assert.doesNotMatch(writerOnly,/writer-authority-proof/);
assert.ok(writerOnly.indexOf('assertApp738ProductionWriteAuthority()')<writerOnly.indexOf('google-github-actions/auth@'));
assert.match(authority,/github\.repository_id == '1188157610'/);
assert.match(authority,/github\.repository_owner_id == '268937716'/);
assert.match(authority,/github\.ref == 'refs\/heads\/main'/);
assert.match(authority,/github\.sha == github\.workflow_sha/);
assert.match(authority,/github\.event_name == 'workflow_dispatch'/);
assert.match(authority,/github\.actor_id == '268937716'/);
assert.match(authority,/github\.run_attempt == 1/);
assert.match(authority,/inputs\.mode == 'writer-authority-proof'/);
assert.match(authority,/inputs\.writer_proof_approval == 'VERIFY_HOSTING_WRITER_NO_DEPLOY'/);
assert.match(authority,/environment: hosting-writer/);
assert.match(authority,/access_token_lifetime: 600s/);
assert.match(authority,/create_credentials_file: false/);
assert.match(authority,/export_environment_variables: false/);
assert.equal((authority.match(/^\s+uses:/gm)||[]).length,1);
assert.match(authority,/uses: google-github-actions\/auth@c200f3691d83b41bf9bbd8638997a462592937ed/);
assert.doesNotMatch(authority,/secrets\.|actions\/checkout|create-github-app-token|contents: write|firebase deploy|app738-wif-writer-cli|download-artifact/);
// A queued first attempt must still be the current main immediately before auth.
assert.match(authority,/contents: read\s+id-token: write/);
assert.match(authority,/GH_REF_TOKEN: \$\{\{ github\.token \}\}/);
assert.ok(authority.indexOf("node --input-type=module <<'REF_CHECK'")<authority.indexOf('google-github-actions/auth@'));
assert.match(authority,/ {10}REF_CHECK\n {6}- name: Authenticate fixed dedicated Writer identity\n/);
const refCheck=authority.match(/node --input-type=module <<'REF_CHECK'\n([\s\S]*?)\n {10}REF_CHECK\n/)?.[1];
assert.ok(refCheck,'current main check missing');
const refMock=String.raw`
const fixtureRefSha='a'.repeat(40), scenario=process.env.SCENARIO;
let calls=0;
globalThis.fetch=async(url,options)=>{
  calls++;
  if(url!=='https://api.github.com/repos/andrawing1212/soridraw-music/git/ref/heads/main'||options.method!=='GET'||options.redirect!=='error'||options.cache!=='no-store'||options.headers.Authorization!=='Bearer synthetic-ref-token')throw Error('UNEXPECTED_REF_TRANSPORT');
  if(scenario==='network')throw Error('NETWORK');
  if(scenario==='http')return {ok:false,status:403};
  if(scenario==='malformed')return {ok:true,json:async()=>{throw Error('BAD_JSON');}};
  return {ok:true,json:async()=>({ref:scenario==='wrong-ref'?'refs/heads/other':'refs/heads/main',object:{type:scenario==='wrong-type'?'tag':'commit',sha:scenario==='stale'?'b'.repeat(40):fixtureRefSha}})};
};
process.on('exit',code=>{if(code===0&&calls!==1)process.exitCode=9;});
`;
for(const scenario of ['ok','stale','http','network','malformed','wrong-ref','wrong-type','missing-token','bad-sha']){
 const env={GH_REF_TOKEN:scenario==='missing-token'?'':'synthetic-ref-token',GITHUB_WORKFLOW_SHA:scenario==='bad-sha'?'bad':'a'.repeat(40),SCENARIO:scenario};
 const run=spawnSync(process.execPath,['--input-type=module','-e',refMock+'\n'+refCheck],{env,encoding:'utf8',timeout:5000});
 assert.equal(run.status===0,scenario==='ok',run.stderr);
 assert.equal(run.stdout.includes('APP738_CURRENT_MAIN_BEFORE_AUTH=PASS'),scenario==='ok');
}
console.log('APP738_CURRENT_MAIN_BEFORE_AUTH_STALE_AND_FAILURE_DENIED=PASS_SYNTHETIC');
// Execute the exact inline proof source with a mocked fetch and no cloud token.
// Strict ordered allowlist: one IAM query then four GETs; no mutation/redirect.
const inline=authority.match(/node --input-type=module <<'NODE'\n([\s\S]*?)\n {10}NODE\n?$/)?.[1];
assert.ok(inline,'authority proof heredoc missing');
const mock=String.raw`
const scenarios=process.env.SCENARIO;
const want=['firebasehosting.sites.get','firebasehosting.sites.list','firebasehosting.sites.create','firebasehosting.sites.update','firebasehosting.sites.delete'];
const urls=['https://cloudresourcemanager.googleapis.com/v1/projects/soridraw:testIamPermissions','https://firebasehosting.googleapis.com/v1beta1/projects/450781969193/sites/soridraw-preview','https://firebasehosting.googleapis.com/v1beta1/sites/soridraw-preview/channels/live/releases?pageSize=1','https://firebasehosting.googleapis.com/v1beta1/projects/450781969193/sites/soridraw','https://firebasehosting.googleapis.com/v1beta1/sites/soridraw/channels/live/releases?pageSize=1'];
let calls=0;
globalThis.fetch=async(url,options)=>{
  const n=calls++;
  if(url!==urls[n]||options.redirect!=='error'||(options.method??'GET')!==(n===0?'POST':'GET')||options.headers.Authorization!=='Bearer synthetic-only')throw Error('UNEXPECTED_TRANSPORT');
  if(n===0){
    const requested=JSON.parse(options.body).permissions;
    if(!want.every(p=>requested.includes(p))||!requested.includes('resourcemanager.projects.setIamPolicy'))throw Error('INCOMPLETE_QUERY');
    if(scenarios==='http')return {ok:false,status:403};
    return {ok:true,json:async()=>({permissions:scenarios==='missing'?want.slice(0,-1):scenarios==='extra'?[...want,'resourcemanager.projects.setIamPolicy']:want})};
  }
  const site=n<3?'soridraw-preview':'soridraw';
  if(n%2===1)return {ok:true,json:async()=>({name:'projects/450781969193/sites/'+(scenarios==='foreign'?'foreign':site)})};
  return {ok:true,json:async()=>({releases:[{name:'sites/'+site+'/channels/live/releases/live',version:{name:'sites/'+site+'/versions/current'}}]})};
};
process.on('exit',code=>{if(code===0&&calls!==5)process.exitCode=9;});
`;
for(const scenario of ['ok','missing','extra','http','foreign']){
 const run=spawnSync(process.execPath,['--input-type=module','-e',mock+'\n'+inline],{env:{TOKEN:'synthetic-only',SCENARIO:scenario},encoding:'utf8',timeout:5000});
 assert.equal(run.status===0,scenario==='ok',run.stderr);
 assert.equal(run.stdout.includes('APP738_WRITER_AUTHORITY_PROOF=PASS'),scenario==='ok');
}
console.log('APP738_WRITER_AUTHORITY_PROOF_TRANSPORT_AND_DENIAL=PASS_SYNTHETIC');
