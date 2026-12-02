import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {runCommonHostingCandidate,inspectPendingHostingOutcome,reconcileHostingJournalCandidate} from './app738-hosting-writer-candidate.mjs';
import {createApp738HostingApi,compareHostingArtifacts,reviewHostingCacheDifference,canonicalProductionRelease} from './app738-firebase-hosting-runtime.mjs';
import {runApp738HostingPromotion,verifyApp738ReleaseGate,verifyApp738GitSourcePin} from './app738-production-hosting-transaction.mjs';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const SHA='f'.repeat(40),SUM='a'.repeat(64);
const PF='1'.repeat(64),PC='2'.repeat(64),OF='3'.repeat(64),OC='4'.repeat(64);
const security={glob:'**',headers:{'X-Content-Type-Options':'nosniff'}};
const versionRule={glob:'/app-version.json',headers:{'Cache-Control':'no-store, must-revalidate'}};
const prodConfig={headers:[security,versionRule],rewrites:[{glob:'**',path:'/index.html'}]};
const previewConfig={...prodConfig,headers:[{glob:'**',headers:{...security.headers,'Cache-Control':'no-store'}},versionRule]};
const SOURCE='sites/soridraw-preview/versions/preview507';
const OLD='sites/soridraw/versions/oldprod';
const NEW='sites/soridraw/versions/newrelease';
const worker=(id,bindings=[])=>({activeVersion:id,trafficPercent:100,
 pinnedBindingsVerified:true,schedulesVerified:true,schedules:[],bindings,hasUnexpectedMigration:false});
const shared=[{name:'DB',type:'d1',id:'shared'},{
 name:'PROFILE_MEDIA',type:'r2_bucket',bucket:'shared'}];
const srcEnv={name:'SORIDRAW_ENVIRONMENT',type:'plain_text',plainHash:'a'};
const prodEnv={...srcEnv,plainHash:'b'};
const checks=[
'exactFrontendSourceAndRoutes','exploreWorkerCodeAndFeatureFlags',
'mediaWorkerCodeAndRoutes','functionsReceiverParity',
'firebaseRulesAndAuthAppCheck','allPreviewUserFeaturesInventoryComplete',
'previewPcRealUsePass','previewMobileRealUsePass',
'productionExistingUserUpgradeCompatible','productionEnvironmentAndLegacyBindingsCompatible',
'rollbackSnapshotAndRehearsalPass','costAndNoPassiveWritesVerified',
];
const evidence=()=>({
 previewSha:SHA,currentPreviewHead:SHA,
 source:{previewSha:SHA,distSha256:SUM,previewLiveDistSha256:SUM,noBuildTimeEnvironmentDrift:true},
 hosting:{
 preview:{site:'soridraw-preview',version:SOURCE,release:'sites/soridraw-preview/channels/live/releases/latest',filesSha256:PF,configSha256:PC},
 production:{site:'soridraw',version:OLD,release:'sites/soridraw/channels/live/releases/old',filesSha256:OF,configSha256:OC},
 sourceLiveMatchesPinnedBuild:true,cloneHeadersAndCacheReviewed:true,
 },
 workers:{
 previewExplore:worker('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',[...shared,srcEnv]),
 productionExplore:worker('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',[...shared,prodEnv]),
 previewMedia:worker('cccccccc-cccc-cccc-cccc-cccccccccccc',[]),
 productionMedia:worker('dddddddd-dddd-dddd-dddd-dddddddddddd',[]),
 },
 verification:Object.fromEntries(checks.map(k=>[k,true])),
 featureMatrix:[
 ...[
 'studio-prompt','lyrics','suno-integration','music-note','library',
 'recent-songs','explore-feed','likes','following','public-sharing',
 'profile','login','media-playback','admin','pc-mobile-sync',
 ].map(id=>({id,previewPass:true,productionEquivalentVerified:true})),
 ],
 bindingDisposition:{},testEnvironmentTouched:false,sharedUserDataMutationRequested:false,
 productionBackendChangeRequired:false,
});
assert.equal(verifyApp738ReleaseGate({evidence:evidence(),previewSha:SHA}).verdict.status,
 'READY_FOR_DIRECTOR_APPROVAL');
await assert.throws(()=>verifyApp738ReleaseGate({
 evidence:evidence(),previewSha:SHA,mode:'deploy',approval:'NO',
}),/DIRECTOR_PRODUCTION_APPROVAL_REQUIRED/);
const uncovered=evidence();
uncovered.featureMatrix=uncovered.featureMatrix.filter(x=>x.id!=='lyrics');
assert.throws(()=>verifyApp738ReleaseGate({
 evidence:uncovered,previewSha:SHA,mode:'deploy',approval:'DEPLOY_PRODUCTION'
}),/ESSENTIAL_USER_FEATURE_NOT_PROVEN_lyrics/);
let bad=evidence();bad.verification.functionsReceiverParity=false;
assert.throws(()=>verifyApp738ReleaseGate({
 evidence:bad,previewSha:SHA,mode:'deploy',approval:'DEPLOY_PRODUCTION',
}),/APP737_FUNCTION_PARITY_NOT_VERIFIED/);

const snap=(site,version,files=PF,config=PC,serving=previewConfig)=>({
 site,version,assetCount:20,filesSha256:files,configSha256:config,config:serving,
 release:site==='soridraw'?'sites/soridraw/releases/old':'sites/soridraw-preview/releases/latest',
});
function mock({failSmoke=false,filesMismatch=false,concurrent=false,brokenRollback=false,
 unknownAfterFail=false,sourceMoved=false,ackLost=false,sameVersionConcurrent=false,exclusiveWriter=true}={}){
 let current=OLD,releaseCount=0,cloneCount=0,currentRelease='sites/soridraw/releases/old';
 const source=snap('soridraw-preview',SOURCE);
 const before=snap('soridraw',OLD,OF,OC,prodConfig);
 const candidate=snap('soridraw',NEW,filesMismatch?'wrong':source.filesSha256,before.configSha256,prodConfig);
 const events=[];
 const api={
 async assertExclusiveReleaseAuthority(){return exclusiveWriter;},
 async snapshotLive(site){
  events.push('snapshot:'+site);
  if(site==='soridraw-preview')return source;
  if(current===NEW)return {...candidate,release:currentRelease};
  return {...before,release:currentRelease};
 },
 async clone(v,options){assert.equal(v,SOURCE);assert.deepEqual(options,{productionConfig:prodConfig,rollbackVersion:OLD});cloneCount++;events.push('clone');return NEW;},
 async snapshotVersion(v){events.push('version:'+v);return v===NEW?candidate:before;},
 async live(site){
  events.push('live:'+site);
  if(site==='soridraw-preview')return {version:SOURCE,release:source.release};
  if(concurrent&&cloneCount>0&&releaseCount===0)
   return {version:'sites/soridraw/versions/outsider',release:'sites/soridraw/releases/out'};
  if(unknownAfterFail&&releaseCount===1&&current===NEW)
   return {version:'sites/soridraw/versions/outsider',release:'sites/soridraw/releases/out'};
  if(sameVersionConcurrent&&releaseCount===1&&current===NEW&&events.filter(e=>e==='live:soridraw').length>=3)
   return {version:NEW,release:'sites/soridraw/releases/foreign-same-version'};
  return {version:current,release:currentRelease};
 },
 async release(v,msg){
  assert.match(msg,/^APP738 /);releaseCount++;events.push('release:'+v);
  if(brokenRollback&&releaseCount===2)throw Error('rollback backend error');
  current=v;
  currentRelease=releaseCount===1?'sites/soridraw/releases/new':'sites/soridraw/releases/restored';
  if(ackLost&&releaseCount===1)throw Error('response lost after applied');
  return {name:currentRelease.replace('/releases/','/channels/live/releases/'),version:{name:v}};
 },
 };
 return {api,events,metrics:()=>({releaseCount,cloneCount,current})};
}
const args={evidence:evidence(),previewSha:SHA,approval:'DEPLOY_PRODUCTION',
 readCurrentPreviewSha:async()=>SHA,smokeProduction:async()=>true};
const happy=mock();
const output=await runApp738HostingPromotion({api:happy.api,...args});
assert.equal(output.status,'HOSTING_PROMOTION_PASS');
assert.deepEqual(happy.metrics(),{releaseCount:1,cloneCount:1,current:NEW});
assert.equal(output.backendWasModified,false);
assert.equal(output.testWasTouched,false);
const noApproval=mock();
await assert.rejects(()=>runApp738HostingPromotion({...args,api:noApproval.api,approval:'not-approved'}),
 /DIRECTOR_PRODUCTION_APPROVAL_REQUIRED/);
assert.equal(noApproval.events.length,0);
const noSource=mock();
await assert.rejects(()=>runApp738HostingPromotion({...args,api:noSource.api,readCurrentPreviewSha:async()=>SHA.replace('f','e')}),
 /SOURCE_BRANCH_MOVED/);
assert.equal(noSource.events.includes('clone'),false);
const files=mock({filesMismatch:true});
await assert.rejects(()=>runApp738HostingPromotion({...args,api:files.api}),
 /CLONED_ASSET_OR_HOSTING_CONFIG_MISMATCH/);
assert.equal(files.metrics().releaseCount,0);
const conflict=mock({concurrent:true});
await assert.rejects(()=>runApp738HostingPromotion({...args,api:conflict.api}),
 /PRODUCTION_CONCURRENT_RELEASE_DETECTED/);
assert.equal(conflict.metrics().releaseCount,0);
const restored=mock({failSmoke:true});
await assert.rejects(()=>runApp738HostingPromotion({
 ...args,api:restored.api,smokeProduction:async()=>false,
}),/AUTOMATIC_ROLLBACK_PASS/);
assert.equal(restored.metrics().current,OLD);
assert.equal(restored.metrics().releaseCount,2);
const failRestore=mock({brokenRollback:true});
await assert.rejects(()=>runApp738HostingPromotion({
 ...args,api:failRestore.api,smokeProduction:async()=>false,
}),/ROLLBACK_FAILED_MANUAL_HOLD/);
const outOfBand=mock({unknownAfterFail:true});
await assert.rejects(()=>runApp738HostingPromotion({
 ...args,api:outOfBand.api,smokeProduction:async()=>false,
}),/STATE_UNKNOWN_OR_CONCURRENT_RELEASE/);
assert.equal(outOfBand.metrics().releaseCount,1,'never overwrite concurrent release');
const lost=mock({ackLost:true});
await assert.rejects(()=>runApp738HostingPromotion({...args,api:lost.api}),/STATE_UNKNOWN_OR_CONCURRENT_RELEASE/);
assert.equal(lost.metrics().releaseCount,1,'lost acknowledgement cannot authorize rollback');
const sameVersion=mock({sameVersionConcurrent:true});
await assert.rejects(()=>runApp738HostingPromotion({...args,api:sameVersion.api,smokeProduction:async()=>false}),/STATE_UNKNOWN_OR_CONCURRENT_RELEASE/);
assert.equal(sameVersion.metrics().releaseCount,1,'never rollback foreign release of same version');
console.log('APP738_RELEASE_ACK_AND_SAME_VERSION_CONCURRENT_ROLLBACK_FENCE=PASS');
// Without proof of exclusive execution the transaction cannot start.
const unproven=mock({exclusiveWriter:false});
await assert.rejects(()=>runApp738HostingPromotion({...args,api:unproven.api}),/PRODUCTION_EXCLUSIVE_WRITER_UNVERIFIED/);
assert.deepEqual(unproven.events,[]);
assert.equal(unproven.metrics().releaseCount,0);
const missingGuard=mock();
delete missingGuard.api.assertExclusiveReleaseAuthority;
await assert.rejects(()=>runApp738HostingPromotion({...args,api:missingGuard.api}),/PRODUCTION_EXCLUSIVE_WRITER_UNVERIFIED/);
assert.deepEqual(missingGuard.events,[]);

// Fake exact Hosting REST shows fileCount and config matching after pagination.
const calls=[];
const fakeSend=async(uri,opts)=>{
 calls.push({uri,method:opts.method});
 assert(uri.startsWith('https://firebasehosting.googleapis.com/v1beta1/'));
 assert.equal(opts.method,'GET','GET-only artifact inspection must never POST');
 const path=new URL(uri).pathname;
 const result=path.endsWith('/channels/live')?
  {name:'sites/soridraw-preview/channels/live',release:{name:'sites/soridraw-preview/channels/live/releases/abc',
   version:{name:SOURCE}}}:
 path.endsWith('/files')?
  {files:[{path:'/index.html',hash:'A'.repeat(64),status:'ACTIVE'}]}:
  {name:SOURCE,status:'FINALIZED',config:{headers:[{glob:'**',headers:{'Cache-Control':'no-store'}}]},fileCount:'1'};
 return {ok:true,status:200,json:async()=>result};
};
const rest=createApp738HostingApi('synthetic-test',{send:fakeSend,sleep:async()=>{}});
const l=await rest.snapshotLive('soridraw-preview');
assert.equal(l.assetCount,1);
assert.match(l.filesSha256,/^[0-9a-f]{64}$/);
assert.equal(calls.length,4);
assert.throws(()=>compareHostingArtifacts(l,l),/ARTIFACT_SITE_WRONG/);
const brokenApi=createApp738HostingApi('synthetic-test',{send:async()=>({
 ok:false,status:403,json:async()=>({}),
})});
await assert.rejects(()=>brokenApi.snapshotLive('soridraw'),/API_GET_HTTP_403/);
console.log('APP738_HOSTING_PROD_APPROVAL_FENCE=PASS');
console.log('APP738_CLONE_FILE_CONFIG_PARITY_AND_CONCURRENCY=PASS');
console.log('APP738_HOSTING_ROLLBACK_REHEARSAL=PASS_SYNTHETIC');
console.log('APP738_TEST_PROD_SHARED_BACKEND_MUTATIONS=0; LIVE_DEPLOY=NOT_RUN');

// Prior clone/config fixture PASS is retained. Real transport is now
// read-only even with an injected sender; no credentials or option bypass.
assert.equal(reviewHostingCacheDifference(previewConfig,prodConfig).compatible,true);
assert.equal(reviewHostingCacheDifference({...previewConfig,rewrites:[]},prodConfig).compatible,false);
assert.equal(reviewHostingCacheDifference(previewConfig,{...prodConfig,headers:[security]}).compatible,false);
assert.equal(reviewHostingCacheDifference(previewConfig,{...prodConfig,headers:[{...security,headers:{'X-Content-Type-Options':'wrong'}},versionRule]}).compatible,false);
const drift=mock(), driftEvidence=evidence();
driftEvidence.hosting.preview.filesSha256='9'.repeat(64);
await assert.rejects(()=>runApp738HostingPromotion({...args,evidence:driftEvidence,api:drift.api}),/REVIEWED_HOSTING_DIGEST_DRIFT_OR_MISSING/);
assert.equal(drift.metrics().cloneCount,0);
const blockedCalls=[];
const blockedApi=createApp738HostingApi('synthetic-test',{send:async(uri,opts)=>{
 blockedCalls.push({uri,method:opts.method});
 throw Error('network must never be reached');
}});
await assert.rejects(()=>blockedApi.clone(SOURCE,{productionConfig:prodConfig,rollbackVersion:OLD}),/PRODUCTION_EXCLUSIVE_WRITER_UNVERIFIED/);
await assert.rejects(()=>blockedApi.clone(SOURCE),/PRODUCTION_EXCLUSIVE_WRITER_UNVERIFIED/);
await assert.rejects(()=>blockedApi.release(NEW,'APP738 direct PREVIEW '+SHA+' rollback=oldprod'),/PRODUCTION_EXCLUSIVE_WRITER_UNVERIFIED/);
await assert.rejects(()=>blockedApi.release(OLD,'APP738 rollback to oldprod'),/PRODUCTION_EXCLUSIVE_WRITER_UNVERIFIED/);
assert.deepEqual(blockedCalls,[],'no live activation, clone or rollback request');
await assert.rejects(()=>runApp738HostingPromotion({...args,api:blockedApi}),/PRODUCTION_EXCLUSIVE_WRITER_UNVERIFIED/);
assert.deepEqual(blockedCalls,[]);
const directWorkflow=readFileSync('.github/workflows/app738-direct-hosting-promotion.yml','utf8');
const legacyWorkflow=readFileSync('.github/workflows/soridraw-release-promotion.yml','utf8');
for(const workflow of [directWorkflow,legacyWorkflow]){
 assert.match(workflow,/concurrency:\s*\n  group: soridraw-release-controller\n  cancel-in-progress: false/);
}
const directHold=directWorkflow.indexOf('APP738_PRODUCTION_EXCLUSIVE_WRITER_UNVERIFIED_HOLD');
assert.ok(directHold>=0&&directHold<directWorkflow.indexOf('Authenticate existing Firebase Hosting only'));
assert.ok(legacyWorkflow.indexOf('LEGACY_TEST_DISABLED_NO_TEST_POLICY')<legacyWorkflow.indexOf('node scripts/update-release-control-status.mjs create REQUESTED'));
const legacyHold=legacyWorkflow.indexOf('LEGACY_PRODUCTION_DISABLED_USE_APP738');
assert.ok(legacyHold>=0&&legacyHold<legacyWorkflow.indexOf('node scripts/update-release-control-status.mjs create REQUESTED'));
assert.match(legacyWorkflow,/if: failure\(\) && steps\.request\.outputs\.mode == 'test'/);
console.log('APP738_REAL_TRANSPORT_CLONE_ACTIVATION_ROLLBACK_BLOCKED_WITHOUT_EXCLUSIVE_WRITER=PASS');
console.log('APP738_SHARED_GITHUB_QUEUE_AND_LEGACY_PRODUCTION_FENCE=PASS_SOURCE');
console.log('APP738_PRODUCTION_CACHE_POLICY_PRESERVED_AND_NON_CACHE_DRIFT_DENIED=PASS');

// Actual local Git history: exact deployment identity survives only the
// explicitly reviewed policy-doc change, never code/config or hidden paths.
const repo=mkdtempSync(join(tmpdir(),'app738-source-pin-'));
try{
 const git=(...args)=>execFileSync('git',args,{cwd:repo,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 git('init','-q');git('config','user.email','qa@example.invalid');git('config','user.name','QA');
 mkdirSync(join(repo,'DOCS'));mkdirSync(join(repo,'src'));
 writeFileSync(join(repo,'AGENTS.md'),'original\n');writeFileSync(join(repo,'src','app.js'),'original\n');
 git('add','.');git('commit','-qm','deployed source');const deployed=git('rev-parse','HEAD');
 writeFileSync(join(repo,'AGENTS.md'),'director policy\n');
 writeFileSync(join(repo,'DOCS','APP750_BIDIRECTIONAL_RELEASE_FLOW.md'),'release policy\n');
 git('add','.');git('commit','-qm','policy only');const docHead=git('rev-parse','HEAD');
 const source={previewSha:deployed,documentationOnlyAdvance:{fromSha:deployed,toSha:docHead,reviewed:true,paths:['AGENTS.md','DOCS/APP750_BIDIRECTIONAL_RELEASE_FLOW.md']}};
 assert.deepEqual(verifyApp738GitSourcePin({head:docHead,source,cwd:repo}),{deployedPreviewSha:deployed,pinnedPreviewHead:docHead,documentationOnlyAdvance:true});
 assert.throws(()=>verifyApp738GitSourcePin({head:docHead,source:{previewSha:deployed},cwd:repo}),/INVALID_SOURCE_PROVENANCE/);
 assert.throws(()=>verifyApp738GitSourcePin({head:docHead,source:{...source,documentationOnlyAdvance:{...source.documentationOnlyAdvance,paths:['AGENTS.md']}},cwd:repo}),/DOC_HISTORY_PATH_MISMATCH/);
 const e=evidence();e.previewSha=docHead;e.currentPreviewHead=docHead;Object.assign(e.source,source);
 assert.equal(verifyApp738ReleaseGate({evidence:e,previewSha:docHead}).verdict.exactPreviewSource,deployed);
 assert.equal(verifyApp738ReleaseGate({evidence:e,previewSha:docHead}).verdict.pinnedPreviewHead,docHead);
 const validDoc=mock();
 const result=await runApp738HostingPromotion({...args,api:validDoc.api,evidence:e,previewSha:docHead,readCurrentPreviewSha:async()=>docHead});
 assert.equal(result.deployedPreviewSha,deployed);assert.equal(result.pinnedPreviewHead,docHead);
 const wrong=evidence();wrong.source.previewSha=deployed;
 assert.throws(()=>verifyApp738ReleaseGate({evidence:wrong,previewSha:SHA}),/APP737_FUNCTION_PARITY_NOT_VERIFIED/);
 writeFileSync(join(repo,'src','app.js'),'changed app\n');git('add','.');git('commit','-qm','app change');
 const changed=git('rev-parse','HEAD');
 assert.throws(()=>verifyApp738GitSourcePin({head:changed,source:{...source,documentationOnlyAdvance:{...source.documentationOnlyAdvance,toSha:changed}},cwd:repo}),/DOC_HISTORY_PATH_MISMATCH/);
 git('checkout','--detach',deployed);writeFileSync(join(repo,'AGENTS.md'),'other branch\n');git('add','.');git('commit','-qm','not ancestor');
 const unrelated=git('rev-parse','HEAD');
 assert.throws(()=>verifyApp738GitSourcePin({head:docHead,source:{previewSha:unrelated,documentationOnlyAdvance:{fromSha:unrelated,toSha:docHead,reviewed:true,paths:['AGENTS.md']}},cwd:repo}),/DOC_HISTORY_GIT_PROOF_UNAVAILABLE/);
 assert.deepEqual(verifyApp738GitSourcePin({head:deployed,source:{previewSha:deployed},cwd:repo}),{deployedPreviewSha:deployed,pinnedPreviewHead:deployed});
}finally{rmSync(repo,{recursive:true,force:true})}
console.log('APP738_EXACT_DEPLOYED_SOURCE_AND_POLICY_ONLY_HEAD_ADVANCE=PASS');


// Common writer integration exercises real existing APP738 logic with
// isolated mocks only. Both modes share one durable journal contract.
const sum=x=>createHash('sha256').update(x).digest('hex');
const previewReceipt={version:SOURCE,release:'sites/soridraw-preview/channels/live/releases/latest',filesSha256:PF,configSha256:PC,sourceSha:SHA,evidenceSha256:SUM};
function memoryJournal(result=previewReceipt){
 let state={schema:1,phase:'idle',result},sha='0'.repeat(40),n=0,priorIdle=null;
 return {read:()=>({sha,state}),readPriorIdle(record){assert.equal(record.sha,sha);assert.equal(state.phase,'pending');return structuredClone(priorIdle);},compareAppend(expected,next){
  assert.equal(expected,sha);if(state.phase==='idle'&&next.phase==='pending')priorIdle=structuredClone({sha,state});state=structuredClone(next);sha=(++n).toString(16).padStart(40,'0');return sha;
 }};
}
const prodRaw=JSON.stringify({kind:'APP738_DIRECT_RELEASE_EVIDENCE_V1',reviewedForActualProductionDeployment:true,
 verifiedByIndependentQa:true,approvedPreviewSha:SHA,app737Evidence:evidence()});
const prodReq={mode:'production',site:'soridraw',sourceSha:SHA,filesSha256:PF,configSha256:OC,
 evidenceSha256:sum(prodRaw),approval:'DEPLOY_PRODUCTION',before:{version:OLD,release:'sites/soridraw/releases/old'}};
const cp=mock(),journal=memoryJournal();
const prodOptions={journal,api:cp.api,request:prodReq,evidenceRaw:prodRaw,
 readCurrentPreviewSha:async()=>SHA,smokeProduction:async()=>true};
const integrated=await runCommonHostingCandidate(prodOptions);
assert.equal(integrated.release,'sites/soridraw/releases/new');
assert.deepEqual(journal.read().state.result,previewReceipt);
assert.equal(journal.read().state.productionResult.version,NEW);
assert.equal(journal.read().state.productionResult.sourceSha,SHA);
assert.equal(journal.read().state.productionResult.approvedPreviewHead,SHA);
assert.equal(journal.read().state.productionResult.release,'sites/soridraw/releases/new');
assert.equal(journal.read().state.phase,'idle');
assert.deepEqual(journal.read().state.checkpoints.map(x=>x.kind),['baseline','stage-intent','release-intent','release-ack']);
assert.deepEqual(cp.metrics(),{releaseCount:1,cloneCount:1,current:NEW});
const rejected=mock(),rejectedJournal=memoryJournal();
await assert.rejects(()=>runCommonHostingCandidate({...prodOptions,journal:rejectedJournal,api:rejected.api,
 request:{...prodReq,evidenceSha256:'9'.repeat(64)}}),/EVIDENCE_DIGEST_MISMATCH/);
assert.equal(rejectedJournal.read().state.phase,'idle');
assert.equal(rejected.events.length,0);
await assert.rejects(()=>runCommonHostingCandidate({...prodOptions,journal:rejectedJournal,api:blockedApi}),
 /PRODUCTION_EXCLUSIVE_WRITER_UNVERIFIED/);
assert.equal(rejectedJournal.read().state.phase,'idle');
const badBaseline=mock(),badJournal=memoryJournal();
await assert.rejects(()=>runCommonHostingCandidate({...prodOptions,journal:badJournal,api:badBaseline.api,
 request:{...prodReq,before:{...prodReq.before,release:'sites/soridraw/releases/foreign'}}}),/BASELINE_DRIFT/);
assert.equal(badBaseline.metrics().releaseCount,0);
assert.equal(badJournal.read().state.phase,'pending');
const loss=mock({ackLost:true}),lostJournal=memoryJournal();
await assert.rejects(()=>runCommonHostingCandidate({...prodOptions,journal:lostJournal,api:loss.api}),/MANUAL_HOLD/);
assert.equal(lostJournal.read().state.phase,'pending');
assert.equal(lostJournal.read().state.checkpoints.at(-1).kind,'release-intent');
assert.equal(loss.metrics().releaseCount,1);
const previewTarget='sites/soridraw-preview/versions/newpreview';
const previewBefore={version:SOURCE,release:'sites/soridraw-preview/releases/latest'};
const previewRaw=JSON.stringify({kind:'APP738_FINALIZED_ARTIFACT_CANDIDATE_V1',mode:'preview',site:'soridraw-preview',
 sourceSha:SHA,version:previewTarget,filesSha256:PF,configSha256:PC,before:previewBefore});
const previewReq={mode:'preview',site:'soridraw-preview',sourceSha:SHA,targetVersion:previewTarget,
 filesSha256:PF,configSha256:PC,evidenceSha256:sum(previewRaw),before:previewBefore};
let pv=previewBefore,previewWrites=0;
const previewApi={
 assertExclusiveReleaseAuthority:async()=>true,
 snapshotLive:async()=>({...snap('soridraw-preview',pv.version),...pv}),
 snapshotVersion:async(v)=>snap('soridraw-preview',v),
 live:async()=>pv,
 releasePreview:async(v)=>{previewWrites++;pv={version:v,release:'sites/soridraw-preview/releases/next'};
  return {name:pv.release,version:{name:v}};},
 release:async()=>{throw Error('wrong production adapter');}
};
const previewOptions={journal:lostJournal,api:previewApi,request:previewReq,evidenceRaw:previewRaw,readCurrentPreviewSha:async()=>SHA};
await assert.rejects(()=>runCommonHostingCandidate(previewOptions),/PENDING_OR_UNKNOWN_ATTEMPT/);
assert.equal(previewWrites,0);
const previewJournal=memoryJournal();
await runCommonHostingCandidate({...previewOptions,journal:previewJournal});
assert.equal(previewWrites,1);assert.equal(previewJournal.read().state.phase,'idle');
const rollbackMock=mock(),rollbackJournal=memoryJournal();
const rollbackBefore={version:OLD,release:'sites/soridraw/releases/old'};
const rbRaw=JSON.stringify({kind:'APP738_FINALIZED_ARTIFACT_CANDIDATE_V1',mode:'rollback',site:'soridraw',
 sourceSha:SHA,version:NEW,filesSha256:PF,configSha256:OC,before:rollbackBefore});
await runCommonHostingCandidate({journal:rollbackJournal,api:rollbackMock.api,evidenceRaw:rbRaw,
 request:{mode:'rollback',site:'soridraw',sourceSha:SHA,targetVersion:NEW,filesSha256:PF,configSha256:OC,
 evidenceSha256:sum(rbRaw),approval:'ROLLBACK_PRODUCTION',before:rollbackBefore}});
assert.equal(rollbackMock.metrics().releaseCount,1);
assert.equal(rollbackJournal.read().state.phase,'idle');
assert.deepEqual(rollbackJournal.read().state.result,previewReceipt);
assert.equal(rollbackJournal.read().state.productionResult.version,NEW);
console.log('APP738_COMMON_WRITER_EXISTING_PROD_TRANSACTION_AND_SCOPED_PREVIEW_ROLLBACK=PASS_SYNTHETIC');
console.log('APP738_COMMON_WRITER_EVIDENCE_BASELINE_AND_CROSS_SITE_UNKNOWN_HOLD=PASS_SYNTHETIC');

for(const name of ['sites/soridraw/releases/abc','sites/soridraw/channels/live/releases/abc'])assert.equal(canonicalProductionRelease(name),'sites/soridraw/releases/abc');
for(const name of ['sites/soridraw-preview/releases/abc','sites/soridraw/channels/test/releases/abc','sites/soridraw/releases/abc/other',null])assert.throws(()=>canonicalProductionRelease(name),/PRODUCTION_RELEASE_IDENTITY/);
const aliasApi=createApp738HostingApi('synthetic',{send:async(_url,opt)=>{assert.equal(opt.method,'GET');return {ok:true,json:async()=>({name:'sites/soridraw/channels/live',release:{name:'sites/soridraw/channels/live/releases/abc',version:{name:OLD}}})};}});
assert.equal((await aliasApi.live('soridraw')).release,'sites/soridraw/releases/abc');
for(const changed of ['preview','production']){
 const ev=evidence();ev.hosting[changed].release=ev.hosting[changed].release.replace(/\/(latest|old)$/,'/foreign');
 const a=mock();await assert.rejects(()=>runApp738HostingPromotion({...args,evidence:ev,api:a.api}),/REVIEWED_RELEASE_IDENTITY_DRIFT/);assert.equal(a.metrics().cloneCount,0);
}
const unrelated=mock(),otherJournal=memoryJournal({...previewReceipt,release:'sites/soridraw-preview/channels/live/releases/foreign'});
await assert.rejects(()=>runCommonHostingCandidate({...prodOptions,api:unrelated.api,journal:otherJournal}),/PRODUCTION_SOURCE_RECEIPT_DRIFT/);
assert.equal(otherJournal.read().state.phase,'idle');assert.equal(unrelated.metrics().cloneCount,0);
await assert.rejects(()=>runCommonHostingCandidate({...prodOptions,api:unrelated.api,journal:memoryJournal({})}),/PRESERVED_PREVIEW_RECEIPT_REQUIRED/);
const {autoPreviewRequest}=await import('./app738-auto-preview-policy.mjs');
const resumed=autoPreviewRequest({ctx:{source:SHA},record:journal.read(),bundleDigest:SUM,live:{site:'soridraw-preview',...previewReceipt}});
assert.equal(resumed.before.version,previewReceipt.version);
pv=previewBefore; // fresh isolated PREVIEW fixture after successful production transaction
await runCommonHostingCandidate({...previewOptions,journal});
assert.equal(journal.read().state.result.version,previewTarget);
console.log('APP738_PRODUCTION_RECEIPT_PRESERVES_ACTIVE_PREVIEW_AND_RELEASE_ALIAS=PASS_SYNTHETIC');

const deployedSha='d'.repeat(40),docEvidence=evidence();
docEvidence.source={...docEvidence.source,previewSha:deployedSha,documentationOnlyAdvance:{fromSha:deployedSha,toSha:SHA,reviewed:true,paths:['AGENTS.md']}};
const docRaw=JSON.stringify({kind:'APP738_DIRECT_RELEASE_EVIDENCE_V1',reviewedForActualProductionDeployment:true,verifiedByIndependentQa:true,approvedPreviewSha:SHA,app737Evidence:docEvidence});
const docJournal=memoryJournal({...previewReceipt,sourceSha:deployedSha});
const docOptions={...prodOptions,journal:docJournal,api:mock().api,evidenceRaw:docRaw,request:{...prodReq,evidenceSha256:sum(docRaw)}};
await runCommonHostingCandidate(docOptions);
assert.equal(docJournal.read().state.productionResult.sourceSha,deployedSha);
assert.equal(docJournal.read().state.productionResult.approvedPreviewHead,SHA);
assert.equal(docJournal.read().state.productionResult.evidenceSha256,sum(docRaw));
assert.equal(docJournal.read().state.result.sourceSha,deployedSha);
await assert.rejects(()=>runCommonHostingCandidate({...docOptions,journal:memoryJournal({...previewReceipt,sourceSha:deployedSha}),api:mock().api,request:{...docOptions.request,deployedPreviewSha:SHA}}),/DEPLOYED_SOURCE_DRIFT/);
console.log('APP738_DOCUMENTATION_ADVANCED_HEAD_DISTINCT_DEPLOYED_SOURCE=PASS_SYNTHETIC');

const {productionContext,verifyProductionJournal,COORDINATION,productionWorkerFingerprint}=await import('./app738-production-policy.mjs');
const {createApp738CoordinatedProductionApi}=await import('./app738-firebase-hosting-runtime.mjs');
const ownerEnv={GITHUB_REPOSITORY:'andrawing1212/soridraw-music',GITHUB_REPOSITORY_ID:'1188157610',GITHUB_REPOSITORY_OWNER_ID:'268937716',GITHUB_ACTOR_ID:'268937716',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_WORKFLOW_REF:'andrawing1212/soridraw-music/.github/workflows/app738-hosting-writer.yml@refs/heads/main',GITHUB_WORKFLOW_SHA:SHA,GITHUB_SHA:SHA,APP738_PRODUCTION_CONTROLLER_SHA:'8'.repeat(40)};
const physicalDigest=x=>sum(JSON.stringify(x));
const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,stable(v)])):x;
const cd=physicalDigest(stable(prodConfig)),pd=physicalDigest(stable(previewConfig));
const rows1=[['/index.html','a'.repeat(64)]],rows2=[['/index.html','b'.repeat(64)]];
const fd=physicalDigest(rows1),od=physicalDigest(rows2);
const pEvidence=evidence();Object.assign(pEvidence.hosting.preview,{filesSha256:fd,configSha256:pd});Object.assign(pEvidence.hosting.production,{filesSha256:od,configSha256:cd});
const actualProductionWorkers=pEvidence.workers;
const expectedWorkerNames={previewExplore:'soridraw-explore-preview',productionExplore:'soridraw-explore-api',previewMedia:'soridraw-media-preview',productionMedia:'soridraw-media'};
for(const [k,name] of Object.entries(expectedWorkerNames)){
 actualProductionWorkers[k].name=name;
 actualProductionWorkers[k].hasUnexpectedMigration=false;
}
const {workers:unusedWorkerObjects,...publicProductionEvidence}=pEvidence;
publicProductionEvidence.workerFingerprints=Object.fromEntries(Object.entries(actualProductionWorkers).map(([k,w])=>[k,productionWorkerFingerprint(w)]));
const productionItem={kind:'APP738_DIRECT_RELEASE_EVIDENCE_V1',reviewedForActualProductionDeployment:true,verifiedByIndependentQa:true,approvedPreviewSha:SHA,productionCodeHead:'9'.repeat(40),productionChangesIncludedOrReviewed:true,approvedJournalSha:'0'.repeat(40),appVersion:'507',previewIndexSha256:SUM,previewVersionFileSha256:SUM,productionIndexSha256:SUM,productionVersionFileSha256:SUM,app737Evidence:publicProductionEvidence};
const productionRaw=JSON.stringify(productionItem),productionEvent={inputs:{mode:'production',production_approval:'DEPLOY_PRODUCTION',preview_coordination:COORDINATION,preview_sha:SHA,preview_journal_sha:productionItem.approvedJournalSha,evidence_sha256:sum(productionRaw)}};
const prodCtx=productionContext(ownerEnv,productionEvent,productionRaw);
const commentEnv={...ownerEnv,GITHUB_EVENT_NAME:'issue_comment'};
const commentEvent={action:'created',repository:{id:1188157610,owner:{id:268937716}},
 sender:{id:268937716},issue:{pull_request:{}},comment:{id:123456,user:{id:268937716},
 author_association:'OWNER',body:'/app738-production DEPLOY_PRODUCTION '+SHA+' '+sum(productionRaw)+' '+productionItem.approvedJournalSha+' '+COORDINATION}};
assert.deepEqual(productionContext(commentEnv,commentEvent,productionRaw),prodCtx);
for(const mutate of [
 x=>{x.action='edited'},x=>{x.sender.id=1},x=>{x.comment.user.id=1},
 x=>{x.comment.author_association='MEMBER'},x=>{x.repository.id=1},
 x=>{x.repository.owner.id=1},x=>{delete x.issue.pull_request},
 x=>{x.comment.id=0},x=>{x.comment.body+='\n'},x=>{x.comment.body+=' && echo unsafe'},
 x=>{x.comment.body=x.comment.body.replace('DEPLOY_PRODUCTION','NO')},
 x=>{x.comment.body=x.comment.body.replace(COORDINATION,'NO')},
 x=>{x.comment.body=x.comment.body.replace(sum(productionRaw),'7'.repeat(64))},
]){const e=structuredClone(commentEvent);mutate(e);assert.throws(()=>productionContext(commentEnv,e,productionRaw),/HOLD/);}
for(const patch of [{GITHUB_ACTOR_ID:'1'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_REF:'refs/heads/preview'}])
 assert.throws(()=>productionContext({...commentEnv,...patch},commentEvent,productionRaw),/HOLD/);
console.log('APP738_OWNER_COMMENT_AND_MANUAL_SAME_EXACT_AUTHORITY=PASS_SYNTHETIC');
const prior={...previewReceipt,filesSha256:fd,configSha256:pd};
const proofJournal=memoryJournal(prior);
assert.equal(verifyProductionJournal(prodCtx,proofJournal.read()),true);
for(const patch of [{GITHUB_ACTOR_ID:'1'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_REF:'refs/heads/preview'},{GITHUB_EVENT_NAME:'workflow_run'}])assert.throws(()=>productionContext({...ownerEnv,...patch},productionEvent,productionRaw),/HOLD/);
for(const patch of [{production_approval:'NO'},{preview_coordination:'NO'},{preview_journal_sha:'7'.repeat(40)},{evidence_sha256:'7'.repeat(64)}])assert.throws(()=>productionContext(ownerEnv,{inputs:{...productionEvent.inputs,...patch}},productionRaw),/HOLD/);
assert.throws(()=>verifyProductionJournal(prodCtx,{...proofJournal.read(),sha:'7'.repeat(40)}),/PREVIEW_RECEIPT_DRIFT/);
function physicalMock({lost=false,foreign=false,evidenceRaw=productionRaw,event=productionEvent,env=ownerEnv}={}){
 let active=OLD,activeRelease='sites/soridraw/releases/old',created=false,finalized=false,writes=[],releaseRecord=null;
 const send=async(url,opt)=>{
  const u=new URL(url),p=u.pathname.replace('/v1beta1/',''),method=opt.method,body=opt.body?JSON.parse(opt.body):undefined;
  if(method!=='GET')writes.push([method,p]);
  let result;
  if(method==='GET'&&p.endsWith('/channels/live')){
   const pv=p.startsWith('sites/soridraw-preview/');
   result={name:p,release:{name:pv?'sites/soridraw-preview/channels/live/releases/latest':activeRelease,version:{name:pv?SOURCE:active}}};
  }else if(method==='POST'&&p==='sites/soridraw/versions:clone'){
   assert.equal(body.sourceVersion,SOURCE);assert.equal(body.finalize,false);created=true;result={name:'projects/soridraw/operations/clone1',done:true,response:{name:NEW}};
  }else if(method==='PATCH'&&p===NEW){assert.equal(created,true);assert.deepEqual(body.config,prodConfig);finalized=true;result={name:NEW,status:'FINALIZED',config:prodConfig};
  }else if(method==='POST'&&p==='sites/soridraw/releases'){
   const v=u.searchParams.get('versionName');assert([NEW,OLD].includes(v));active=v;activeRelease='sites/soridraw/releases/'+(v===NEW?'new':'restored');
   releaseRecord={name:activeRelease,version:{name:v},message:body.message,releaseTime:'2026-12-02T18:00:01Z',releaseUser:{email:'soridraw-hosting-writer@soridraw.iam.gserviceaccount.com'}};
   if(lost&&v===NEW)throw Error('lost ACK');
   result={name:activeRelease.replace('/releases/','/channels/live/releases/'),version:{name:v}};
   if(foreign&&v===NEW)activeRelease='sites/soridraw/releases/foreign';
  }else if(method==='GET'&&releaseRecord&&p===releaseRecord.name){result=releaseRecord;
  }else if(method==='GET'&&p.endsWith('/files')){
   const v=p.slice(0,-6);result={files:(v===OLD?rows2:rows1).map(([path,hash])=>({path,hash,status:'ACTIVE'}))};
  }else if(method==='GET'&&[SOURCE,OLD,NEW].includes(p)){
   result={name:p,status:p===NEW&&!finalized?'CREATED':'FINALIZED',fileCount:1,config:p===SOURCE?previewConfig:prodConfig};
  }else throw Error('UNEXPECTED_REQUEST_'+method+'_'+p);
  return {ok:true,json:async()=>result};
 };
 const freshApi=()=>createApp738CoordinatedProductionApi('synthetic',{env,event,evidenceRaw,send,sleep:async()=>{}});
 return {api:freshApi(),freshApi,writes,active:()=>active};
}
const requestProd={...prodReq,filesSha256:fd,configSha256:cd,evidenceSha256:sum(productionRaw)};
const pOptions={request:requestProd,evidenceRaw:productionRaw,actualProductionWorkers,expectedJournalSha:productionItem.approvedJournalSha,readCurrentPreviewSha:async()=>SHA,smokeProduction:async()=>true,smokeRollback:async()=>true};
const scoped=physicalMock();
await assert.rejects(()=>scoped.api.release(OLD,'APP738 rollback to oldprod'),/WITHOUT_CLONE/);
await assert.rejects(()=>scoped.api.releasePreview(SOURCE,'APP738 preview '+SHA),/HOLD/);
await assert.rejects(()=>scoped.api.clone('sites/soridraw-preview/versions/foreign'),/CLONE_SCOPE/);
assert.equal(scoped.writes.length,0);
const scopedJournal=memoryJournal(prior);
// A missing or drifted exact live-worker pin must stop before even a journal
// reservation, using the actual coordinated production adapter.
for(const actual of [undefined,{...actualProductionWorkers,productionExplore:{...actualProductionWorkers.productionExplore,trafficPercent:99}}]){
 const reject=physicalMock(),j=memoryJournal(prior),before=j.read();
 await assert.rejects(()=>runCommonHostingCandidate({...pOptions,actualProductionWorkers:actual,api:reject.api,journal:j}),/EXACT_WORKER_FINGERPRINT_SET|WORKER_PIN_DRIFT/);
 assert.equal(reject.writes.length,0);assert.deepEqual(j.read(),before);
}
await runCommonHostingCandidate({...pOptions,api:scoped.api,journal:scopedJournal});
assert.deepEqual(scoped.writes.map(x=>x[0]),['POST','PATCH','POST']);
assert.equal(scoped.active(),NEW);assert.deepEqual(scopedJournal.read().state.result,prior);
assert.equal(scopedJournal.read().state.productionResult.sourceSha,SHA);
for(const opt of [{lost:true},{foreign:true}]){
 const t=physicalMock(opt),j=memoryJournal(prior);
 await assert.rejects(()=>runCommonHostingCandidate({...pOptions,api:t.api,journal:j}),/HOLD/);
 assert.equal(j.read().state.phase,'pending');assert.equal(t.writes.filter(x=>x[1]==='sites/soridraw/releases').length,1);
}
const rolled=physicalMock(),rolledJournal=memoryJournal(prior);
await assert.rejects(()=>runCommonHostingCandidate({...pOptions,api:rolled.api,journal:rolledJournal,smokeProduction:async()=>false}),/AUTOMATIC_ROLLBACK_PASS/);
assert.equal(rolled.active(),OLD);assert.equal(rolledJournal.read().state.phase,'pending');
assert.equal(rolledJournal.read().state.checkpoints.at(-1).kind,'rollback-ack');
console.log('APP738_EXPLICIT_COORDINATED_PRODUCTION_SCOPE_AND_ACK_FENCE=PASS_SYNTHETIC; LIVE_NOT_RUN');

// APP511 exact known traffic-only restoration. The generic reader still rejects
// any unrelated uploaded-vs-active settings drift. No cloud calls in this test.
const {verifyApp511RestoredWorker}=await import('./app728-direct-preflight.mjs');
const restoredOff511='f9d0076b-e3b6-4743-b06f-a6ac4aa4f473',restoredOn511='b4ac6a14-fb99-487d-bd10-d141434d1070';
const restoredBindings511=[{name:'DB',type:'d1',id:'fixture-db'},{name:'PROFILE_MEDIA',type:'r2_bucket',bucket_name:'fixture-bucket'},{name:'DO',type:'durable_object_namespace',namespace_id:'fixture-ns',class_name:'Scheduler'},{name:'ENV',type:'plain_text',text:'preview'}];
const restoredCompanions511=Array.from({length:14},(_,i)=>['module-'+i,SUM]);
const restoredRuntime511={compatibility_date:'2026-08-06',compatibility_flags:['nodejs_compat']};
const offMeta511={id:restoredOff511,core:'1a04794f666e524734f548ec153c062401bfbd4024ff9dbb45fab036b40c41f4',bindings:restoredBindings511,companions:restoredCompanions511,runtime:restoredRuntime511};
const onMeta511={...offMeta511,id:restoredOn511,core:'c02f773ef20bd991b4b91b26fee9cd898922127f69eca2f549fb5f3a91a74c9c',bindings:[...restoredBindings511,{name:'SORIDRAW_CURATED_SIGNAL_1526',type:'plain_text',text:'1'},{name:'APP1526_EXECUTION_VERSION',type:'version_metadata'}]};
const deploy511={id:'owned-restoration',versions:[{version_id:restoredOff511,percentage:100}]};
const restoreProof511={name:'soridraw-explore-preview',active:offMeta511,uploaded:onMeta511,betaBindings:restoredBindings511,before:deploy511,after:deploy511,settings:{compatibility_date:restoredRuntime511.compatibility_date,bindings:onMeta511.bindings}};
assert.deepEqual(verifyApp511RestoredWorker(restoreProof511).bindings,restoredBindings511);
for(const invalid of [
 {...restoreProof511,name:'soridraw-explore-api'},
 {...restoreProof511,after:{...deploy511,id:'foreign'}},
 {...restoreProof511,after:{...deploy511,versions:[{version_id:restoredOff511,percentage:99},{version_id:restoredOn511,percentage:1}]}},
 {...restoreProof511,active:{...offMeta511,core:SUM}},
 {...restoreProof511,uploaded:{...onMeta511,companions:onMeta511.companions.slice(1)}},
 {...restoreProof511,settings:{...restoreProof511.settings,bindings:[...onMeta511.bindings,{name:'foreign',type:'plain_text',text:'1'}]}},
 {...restoreProof511,betaBindings:restoredBindings511.map(b=>b.name==='DO'?{...b,namespace_id:'wrong'}:b)},
 {...restoreProof511,uploaded:{...onMeta511,runtime:{...restoredRuntime511,compatibility_flags:[]}}},
]) assert.throws(()=>verifyApp511RestoredWorker(invalid),/APP511_RESTORED_VERSION_METADATA_HOLD/);
console.log('APP511_EXACT_RESTORED_WORKER_METADATA_AND_DRIFT_FENCE=PASS_SYNTHETIC');

 // Explicit phased activation: never convert incomplete evidence to PASS.
const {assessPostActivationReceipt}=await import('./app738-phased-release.mjs');
function phasedFixture(){
 const e=evidence();
 e.verification.productionExistingUserUpgradeCompatible=false;
 e.featureMatrix.find(x=>x.id==='login').productionEquivalentVerified=false;
 e.phasedRelease={kind:'APP738_PHASED_USER_VERIFICATION_V1',knownBlockingRegression:false,
  preActivationCompatibilityReviewSha256:SUM,
  recovery:{method:'EXACT_EXISTING_HOSTING_ROLLBACK',operatorReady:true,authorizationEvidenceSha256:SUM,
   priorVersion:e.hosting.production.version,priorRelease:e.hosting.production.release},
  upgradeCompatibility:{sourceStorageSchemaCompatible:true,pendingWorkContractReviewed:true,
   rollbackDataCompatibilityReviewed:true,evidenceSha256:SUM},
  deferredFeatures:[{id:'login',compatibilityReviewSha256:SUM}]};
 return e;
}
const staged=phasedFixture(),gate=verifyApp738ReleaseGate({evidence:staged,previewSha:SHA,approval:'DEPLOY_PRODUCTION',mode:'deploy'});
assert.equal(gate.verdict.status,'HOLD');
assert.equal(gate.phased.status,'READY_FOR_CONTROLLED_ACTIVATION');
assert.equal(staged.verification.productionExistingUserUpgradeCompatible,false);
assert.equal(staged.featureMatrix.find(x=>x.id==='login').productionEquivalentVerified,false);
for(const key of checks.filter(k=>k!=='productionExistingUserUpgradeCompatible')){
 const x=phasedFixture();x.verification[key]=false;
 assert.throws(()=>verifyApp738ReleaseGate({evidence:x,previewSha:SHA}),/PRE_ACTIVATION_BLOCKERS/);
}
for(const mutate of [
 e=>e.phasedRelease.knownBlockingRegression=true,
 e=>e.phasedRelease.upgradeCompatibility.pendingWorkContractReviewed=false,
 e=>e.phasedRelease.recovery.operatorReady=false,
 e=>e.phasedRelease.recovery.priorVersion=NEW,
 e=>e.phasedRelease.deferredFeatures=[],
 e=>e.phasedRelease.deferredFeatures.push({id:'unknown',compatibilityReviewSha256:SUM}),
 e=>e.featureMatrix.find(x=>x.id==='login').previewPass=false,
 e=>e.sharedUserDataMutationRequested=true,
 e=>e.testEnvironmentTouched=true,
 e=>e.workers.productionExplore.trafficPercent=99,
]){
 const x=phasedFixture();mutate(x);
 assert.throws(()=>verifyApp738ReleaseGate({evidence:x,previewSha:SHA}),/APP738_PHASED_RELEASE_HOLD/);
}
const stagedMock=mock();
const activated=await runApp738HostingPromotion({...args,evidence:staged,api:stagedMock.api});
assert.equal(activated.status,'HOSTING_ACTIVATED_POSTCHECK_PENDING');
assert.equal(activated.postActivation.state,'PENDING');
assert.equal(activated.postActivation.rollback.version,OLD);
assert.equal(activated.postActivation.release,activated.releasedProductionRelease);
const pp=activated.postActivation,live={version:pp.version,release:pp.release};
const receipt={sourceSha:pp.sourceSha,version:pp.version,release:pp.release,
 checks:pp.requiredChecks.map(id=>({id,result:'PASS',evidenceSha256:SUM}))};
assert.equal(assessPostActivationReceipt(pp,receipt,live).status,'USER_VALIDATION_PASS');
assert.equal(assessPostActivationReceipt(pp,{...receipt,checks:receipt.checks.slice(1)},live).status,'POST_ACTIVATION_PENDING');
assert.equal(assessPostActivationReceipt(pp,{...receipt,checks:[{...receipt.checks[0],result:'FAIL'}]},live).status,'ROLLBACK_OR_DATA_INCIDENT_REQUIRED');
assert.throws(()=>assessPostActivationReceipt(pp,receipt,{...live,release:'sites/soridraw/releases/other'}),/RELEASE_DRIFT/);
assert.throws(()=>assessPostActivationReceipt(pp,{...receipt,checks:[...receipt.checks,receipt.checks[0]]},live),/RECEIPT_INVALID/);
const stagedFail=mock();
await assert.rejects(()=>runApp738HostingPromotion({...args,evidence:staged,api:stagedFail.api,smokeProduction:async()=>false}),/AUTOMATIC_ROLLBACK_PASS/);
assert.equal(stagedFail.metrics().current,OLD);
console.log('APP738_PHASED_ACTIVATION_HARD_GATES_AND_POSTCHECK_RECEIPT=PASS_SYNTHETIC');

const stagedRaw=JSON.stringify({kind:'APP738_DIRECT_RELEASE_EVIDENCE_V1',reviewedForActualProductionDeployment:true,
 verifiedByIndependentQa:true,approvedPreviewSha:SHA,app737Evidence:staged});
const stagedJournal=memoryJournal(),stagedIntegrated=mock();
const stagedResult=await runCommonHostingCandidate({...prodOptions,journal:stagedJournal,api:stagedIntegrated.api,
 evidenceRaw:stagedRaw,request:{...prodReq,evidenceSha256:sum(stagedRaw)}});
assert.equal(stagedResult.status,'ACTIVATED_POSTCHECK_PENDING');
assert.equal(stagedJournal.read().state.phase,'idle');
assert.deepEqual(stagedJournal.read().state.result,previewReceipt);
assert.deepEqual(stagedJournal.read().state.productionResult.postActivation,stagedResult.postActivation);
assert.equal(stagedJournal.read().state.productionResult.postActivation.state,'PENDING');
assert.equal(stagedJournal.read().state.productionResult.release,stagedResult.postActivation.release);
assert.deepEqual(stagedIntegrated.metrics(),{releaseCount:1,cloneCount:1,current:NEW});
const stagedDenied=mock(),stagedDeniedJournal=memoryJournal();
const unsafeStaged=phasedFixture();unsafeStaged.verification.firebaseRulesAndAuthAppCheck=false;
const unsafeRaw=JSON.stringify({...JSON.parse(stagedRaw),app737Evidence:unsafeStaged});
await assert.rejects(()=>runCommonHostingCandidate({...prodOptions,journal:stagedDeniedJournal,api:stagedDenied.api,
 evidenceRaw:unsafeRaw,request:{...prodReq,evidenceSha256:sum(unsafeRaw)}}),/PRE_ACTIVATION_BLOCKERS/);
assert.equal(stagedDeniedJournal.read().state.phase,'idle');
assert.equal(stagedDenied.events.length,0);
console.log('APP738_PHASED_PENDING_JOURNAL_AND_PREAUTH_DENIAL=PASS_SYNTHETIC');


 // Audit delta: actual coordinated adapter + crash both before and after ACK.
 // All HTTP is isolated in physicalMock. No credentials or live deployment.
const phasedPhysical=phasedFixture();
phasedPhysical.hosting=structuredClone(pEvidence.hosting);
phasedPhysical.phasedRelease.recovery.priorVersion=phasedPhysical.hosting.production.version;
phasedPhysical.phasedRelease.recovery.priorRelease=phasedPhysical.hosting.production.release;
delete phasedPhysical.workers;
phasedPhysical.workerFingerprints=publicProductionEvidence.workerFingerprints;
const physicalPhasedRaw=JSON.stringify({...productionItem,app737Evidence:phasedPhysical});
const phasedEvent={inputs:{...productionEvent.inputs,evidence_sha256:sum(physicalPhasedRaw)}};
const phasedOptions={...pOptions,evidenceRaw:physicalPhasedRaw,request:{...requestProd,evidenceSha256:sum(physicalPhasedRaw)}};
function recoveryRaw(record,report,ownership){
 return JSON.stringify({kind:'APP738_JOURNAL_RECONCILIATION_V1',journalSha:record.sha,attempt:report.attempt,
  requestDigest:report.requestDigest,outcome:report.outcome,observed:report.observed,...(ownership?{lostAckOwnership:ownership}:{})});
}
function recoveryOptions(j,api,raw,verify=async()=>true){
 return {journal:j,api,reviewRaw:raw,reviewSha256:sum(raw),approval:'RECONCILE_HOSTING_JOURNAL',verifyIndependentReview:verify};
}
const beforeAck=physicalMock({lost:true,evidenceRaw:physicalPhasedRaw,event:phasedEvent}),beforeAckJournal=memoryJournal(prior);
await assert.rejects(()=>runCommonHostingCandidate({...phasedOptions,api:beforeAck.api,journal:beforeAckJournal}),/HOLD/);
const lostRecord=beforeAckJournal.read(),lostReport=inspectPendingHostingOutcome({record:lostRecord,observed:await beforeAck.api.snapshotLive('soridraw')});
assert.equal(lostRecord.state.checkpoints.at(-1).kind,'release-intent');
assert.equal(lostReport.outcome,'UNACKNOWLEDGED_PHASED_TARGET_OBSERVED');
assert.equal(lostReport.pendingObservation.ownershipVerified,false);
assert.equal(lostReport.pendingObservation.rollback.version,OLD);
assert.equal(lostReport.canAutoUnlock,false);
const lostNoProof=recoveryRaw(lostRecord,lostReport);
await assert.rejects(()=>reconcileHostingJournalCandidate(recoveryOptions(beforeAckJournal,beforeAck.api,lostNoProof)),/AUTHORITATIVE_OWNERSHIP_REQUIRED/);
const proof={kind:'APP738_AUTHORITATIVE_RELEASE_CREATE_PROOF_V1',source:'HOSTING_RELEASE_CREATE_AUDIT',release:lostReport.observed.release,
 version:lostReport.observed.version,attempt:lostRecord.state.attempt,requestDigest:lostRecord.state.requestDigest,
 noInFlightRequestOrRunner:true,ownerReleaseVerified:true,evidenceSha256:SUM};
const lostReviewed=recoveryRaw(lostRecord,lostReport,proof);
await assert.rejects(()=>reconcileHostingJournalCandidate(recoveryOptions(beforeAckJournal,beforeAck.api,lostReviewed,async()=>false)),/INDEPENDENT_TERMINAL_REVIEW_REQUIRED/);
await assert.rejects(()=>reconcileHostingJournalCandidate(recoveryOptions(beforeAckJournal,beforeAck.api,recoveryRaw(lostRecord,lostReport,{...proof,release:'sites/soridraw/releases/foreign'}))),/AUTHORITATIVE_OWNERSHIP_REQUIRED/);
await assert.rejects(()=>reconcileHostingJournalCandidate(recoveryOptions(beforeAckJournal,scoped.api,lostReviewed)),/LIVE_WRITER_UNVERIFIED/);
const wrongPrior={...beforeAckJournal,readPriorIdle:record=>({...beforeAckJournal.readPriorIdle(record),sha:'7'.repeat(40)})};
await assert.rejects(()=>reconcileHostingJournalCandidate(recoveryOptions(wrongPrior,beforeAck.freshApi(),lostReviewed)),/PREVIEW_RECEIPT_DRIFT/);
assert.equal(beforeAckJournal.read().sha,lostRecord.sha);
const lostWrites=beforeAck.writes.length;
const freshLost=beforeAck.freshApi();
await reconcileHostingJournalCandidate(recoveryOptions(beforeAckJournal,freshLost,lostReviewed));
await assert.rejects(()=>freshLost.release(OLD,'APP738 rollback to oldprod'),/WITHOUT_CLONE/);
assert.equal(beforeAckJournal.read().state.productionResult.postActivation.activationReceiptKind,'AUTHORITATIVE_RECOVERY_WITHOUT_ACK');
assert.equal(beforeAckJournal.read().state.productionResult.postActivation.lostAckOwnershipEvidenceSha256,SUM);
assert.equal(beforeAckJournal.read().state.productionResult.postActivation.automaticRollbackAllowed,false);
assert.equal(beforeAckJournal.read().state.productionResult.postActivation.state,'PENDING');
assert.equal(beforeAckJournal.read().state.productionResult.postActivation.rollback.version,OLD);
assert.equal(beforeAckJournal.read().state.reconciliation.lostAckOwnershipEvidenceSha256,SUM);
assert.equal(beforeAck.writes.length,lostWrites);
assert.equal(beforeAck.writes.filter(x=>x[1]==='sites/soridraw/releases').length,1);
// Crash after ACK before terminal journal append, using actual adapter.
const afterAck=physicalMock({evidenceRaw:physicalPhasedRaw,event:phasedEvent}),afterAckBacking=memoryJournal(prior);
const interruptedJournal={...afterAckBacking,compareAppend(expected,next){
 if(next.phase==='idle'&&next.productionResult?.postActivation)throw Error('simulated process death before terminal append');
 return afterAckBacking.compareAppend(expected,next);
}};
await assert.rejects(()=>runCommonHostingCandidate({...phasedOptions,api:afterAck.api,journal:interruptedJournal}),/simulated process death/);
const ackRecord=afterAckBacking.read(),ackReport=inspectPendingHostingOutcome({record:ackRecord,observed:await afterAck.api.snapshotLive('soridraw')});
assert.equal(ackReport.outcome,'OWNED_RELEASE_OBSERVED');
const ackWrites=afterAck.writes.length;
await reconcileHostingJournalCandidate(recoveryOptions(afterAckBacking,afterAck.freshApi(),recoveryRaw(ackRecord,ackReport)));
assert.deepEqual(afterAckBacking.read().state.productionResult.postActivation.requiredChecks,beforeAckJournal.read().state.productionResult.postActivation.requiredChecks);
assert.equal(afterAckBacking.read().state.productionResult.postActivation.rollback.version,OLD);
assert.equal(afterAck.writes.length,ackWrites);
console.log('APP738_PHASED_ACTUAL_ADAPTER_ACK_AND_LOST_ACK_REVIEW_FENCE=PASS_SYNTHETIC');

 // Operational recovery proof uses actual adapter GET with a durable
 // original run/attempt marker, not a synthetic always-true reviewer.
const {productionRecoveryContext,verifyRecoveryScope,verifyOriginalProductionRun,verifyRecoveryReleaseEvidence,scopedProductionRecoveryReader}=await import('./app738-production-recovery-policy.mjs');
const originalEnv={...ownerEnv,GITHUB_RUN_ID:'123456789'};
const originalRunPin={id:originalEnv.GITHUB_RUN_ID,workflowSha:SHA,event:'workflow_dispatch'};
const operational=physicalMock({lost:true,evidenceRaw:physicalPhasedRaw,event:phasedEvent,env:originalEnv}),operationalJournal=memoryJournal(prior);
await assert.rejects(()=>runCommonHostingCandidate({...phasedOptions,api:operational.api,journal:operationalJournal,productionRun:originalRunPin}),/HOLD/);
const opRecord=operationalJournal.read(),opReport=inspectPendingHostingOutcome({record:opRecord,observed:await operational.api.snapshotLive('soridraw')});
assert.equal(opReport.outcome,'UNACKNOWLEDGED_PHASED_TARGET_OBSERVED');
assert.deepEqual(opRecord.state.request.productionRun,originalRunPin);
const originalRun={id:123456789,head_sha:SHA,head_branch:'main',repository:{id:1188157610},head_repository:{id:1188157610},
 actor:{id:268937716},triggering_actor:{id:268937716},run_attempt:1,path:'.github/workflows/app738-hosting-writer.yml',
 event:'workflow_dispatch',status:'completed',conclusion:'failure',created_at:'2026-12-02T18:00:00Z',updated_at:'2026-12-02T18:00:02Z'};
const providerRow=await operational.freshApi().readProductionReleaseRecord(opReport.observed.release);
assert.match(providerRow.message,/ attempt=[a-f0-9-]{36} request=[a-f0-9]{64} run=123456789$/);
const originalIdentity={id:originalRunPin.id,workflowSha:SHA,event:'workflow_dispatch',createdAt:originalRun.created_at,completedAt:originalRun.updated_at,conclusion:originalRun.conclusion};
const providerHash=sum(JSON.stringify({kind:'APP738_HOSTING_RELEASE_RECORD_V1',original:originalIdentity,
 release:providerRow.release,version:providerRow.version,message:providerRow.message,releaseTime:providerRow.releaseTime,releaseUserEmail:providerRow.releaseUserEmail}));
const opProof={...proof,source:'HOSTING_RELEASE_RECORD',release:opReport.observed.release,version:opReport.observed.version,
 attempt:opRecord.state.attempt,requestDigest:opRecord.state.requestDigest,evidenceSha256:providerHash};
const opReview=JSON.stringify({...JSON.parse(recoveryRaw(opRecord,opReport,opProof)),verifiedByIndependentQa:true,
 noInFlightRequestOrRunner:true,externalWritersPaused:true,independentReviewSha256:SUM,hostingReleaseEvidenceSha256:providerHash});
const recoveryEnv={...ownerEnv,GITHUB_RUN_ID:'123456790'};
const recoveryEvent={inputs:{mode:'reconcile-production',production_approval:'RECONCILE_PRODUCTION',preview_coordination:COORDINATION,
 preview_journal_sha:opRecord.sha,evidence_sha256:sum(opReview)}};
const recoveryCtx=productionRecoveryContext(recoveryEnv,recoveryEvent);
const opScopeArgs={ctx:recoveryCtx,record:opRecord,priorIdle:operationalJournal.readPriorIdle(opRecord),approvedRaw:physicalPhasedRaw,reviewRaw:opReview};
const opScope=verifyRecoveryScope(opScopeArgs);
assert.throws(()=>verifyRecoveryScope({...opScopeArgs,priorIdle:{...opScopeArgs.priorIdle,sha:'7'.repeat(40)}}),/ORIGINAL_APPROVED_SCOPE/);
assert.throws(()=>verifyRecoveryScope({...opScopeArgs,reviewRaw:opReview+'\n'}),/EVIDENCE_HASH/);
assert.throws(()=>productionRecoveryContext({...recoveryEnv,GITHUB_ACTOR_ID:'1'},recoveryEvent),/OWNER_RECOVERY_CONTEXT/);
assert.throws(()=>verifyOriginalProductionRun(opScope,{...originalRun,status:'in_progress'}),/ORIGINAL_RUN_NOT_TERMINAL/);
assert.throws(()=>verifyOriginalProductionRun(opScope,{...originalRun,run_attempt:2}),/ORIGINAL_RUN_NOT_TERMINAL/);
for(const patch of [{message:'foreign same version'},{releaseUserEmail:'foreign@example.invalid'},{releaseTime:'2026-12-02T18:01:00Z'},{release:'sites/soridraw/releases/foreign'}]){
 assert.throws(()=>verifyRecoveryReleaseEvidence(opScope,opReport,{...providerRow,...patch},originalRun),/AUTHORITATIVE_RELEASE_RECORD/);
}
const readonlyRecovery=scopedProductionRecoveryReader(operational.freshApi(),opScope);
assert.equal(readonlyRecovery.release,undefined);assert.equal(readonlyRecovery.clone,undefined);
const opWrites=operational.writes.length;
await reconcileHostingJournalCandidate(recoveryOptions(operationalJournal,readonlyRecovery,opReview,async({raw,sha256,report})=>{
 assert.equal(raw,opReview);assert.equal(sha256,recoveryCtx.review);
 return verifyRecoveryReleaseEvidence(opScope,report,await readonlyRecovery.readProductionReleaseRecord(report.observed.release),originalRun);
}));
assert.equal(operational.writes.length,opWrites);
assert.equal(operationalJournal.read().state.productionResult.postActivation.lostAckOwnershipEvidenceSha256,providerHash);
assert.equal(operationalJournal.read().state.productionResult.postActivation.reconciliationReviewSha256,sum(opReview));
console.log('APP738_OPERATIONAL_RECOVERY_ORIGINAL_RUN_PROVIDER_RECORD_AND_READONLY_SCOPE=PASS_SYNTHETIC');
