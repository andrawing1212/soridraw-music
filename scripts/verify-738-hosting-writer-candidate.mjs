import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {buildHostingWifPlan,normalizeHostingRequest,createHostingJournal,runHostingWriterCandidate,inspectPendingHostingOutcome,reconcileHostingJournalCandidate,completeProductionPostcheckCandidate} from './app738-hosting-writer-candidate.mjs';

const sha='a'.repeat(40),digest='b'.repeat(64);
const plan=buildHostingWifPlan({projectNumber:'450781969193',controllerSha:sha});
assert.equal(plan.liveAuthorityVerified,false);
assert.equal(plan.projectId,'soridraw');
assert.match(plan.attributeCondition,/assertion.repository_id == '1188157610'/);
assert.match(plan.attributeCondition,/assertion.repository_owner_id == '268937716'/);
assert.match(plan.attributeCondition,/assertion.workflow_sha == 'a{40}'/);
assert.match(plan.attributeCondition,/assertion.ref == 'refs\/heads\/main'/);
assert.match(plan.attributeCondition,/assertion.event_name == 'workflow_dispatch'/);
assert.match(plan.attributeCondition,/assertion.event_name == 'workflow_run'/);
assert.match(plan.attributeCondition,/assertion.environment == 'hosting-writer'/);
assert.match(plan.attributeCondition,/assertion.runner_environment == 'github-hosted'/);
assert.match(plan.attributeCondition,/assertion.workflow_ref == 'andrawing1212\/soridraw-music\/.github\/workflows\/app738-hosting-writer.yml@refs\/heads\/main'/);
assert.throws(()=>buildHostingWifPlan({projectNumber:'1083981050742',controllerSha:sha}),/UNVERIFIED/);
assert.throws(()=>buildHostingWifPlan({projectNumber:'450781969193',controllerSha:'main'}),/UNVERIFIED/);
assert.throws(()=>buildHostingWifPlan({projectNumber:'999999999999',controllerSha:sha}),/UNVERIFIED/);
const request=(mode='preview')=>{
 const site=mode==='preview'?'soridraw-preview':'soridraw';
 return {mode,site,sourceSha:sha,filesSha256:digest,configSha256:digest,evidenceSha256:digest,...(mode==='production'?{deployedPreviewSha:'d'.repeat(40)}:{ }),
  approval:mode==='production'?'DEPLOY_PRODUCTION':mode==='rollback'?'ROLLBACK_PRODUCTION':null,
  targetVersion:mode==='production'?null:'sites/'+site+'/versions/newv',
  before:{version:'sites/'+site+'/versions/oldv',release:'sites/'+site+'/releases/old'}};
};
assert.throws(()=>normalizeHostingRequest({...request(),site:'soridraw'}),/DESTINATION/);
assert.throws(()=>normalizeHostingRequest({...request(),mode:'test',site:'soridraw-test'}),/DESTINATION/);
assert.throws(()=>normalizeHostingRequest({...request('production'),approval:'YES'}),/APPROVAL/);
assert.throws(()=>normalizeHostingRequest({...request('rollback'),approval:'DEPLOY_PRODUCTION'}),/APPROVAL/);
assert.throws(()=>normalizeHostingRequest({...request(),filesSha256:'latest'}),/IDENTITY/);
assert.throws(()=>normalizeHostingRequest({...request(),before:request('production').before}),/BASELINE/);
const previewReceipt={version:'sites/soridraw-preview/versions/oldv',release:'sites/soridraw-preview/channels/live/releases/old',filesSha256:digest,configSha256:digest,sourceSha:sha,evidenceSha256:digest};
const root=mkdtempSync(join(tmpdir(),'app738-writer-'));
const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
const ref='refs/heads/hosting-release-journal';
try{
 const bare=join(root,'remote.git'),a=join(root,'a'),b=join(root,'b');
 git(root,'init','--bare',bare);
 git(root,'clone',bare,a);
 git(a,'-c','user.name=QA','-c','user.email=qa@invalid.local','commit','--allow-empty','-m',JSON.stringify({schema:1,phase:'idle'}));
 git(a,'push','origin','HEAD:'+ref);
 git(root,'clone','--branch','hosting-release-journal',bare,b);
 const ja=createHostingJournal({cwd:a}),jb=createHostingJournal({cwd:b});
 const r=ja.read();
 ja.compareAppend(r.sha,{schema:1,phase:'idle'});
 assert.throws(()=>jb.compareAppend(r.sha,{schema:1,phase:'idle'}),/CONCURRENT_UPDATE/);
 // Exercise actual Git non-fast-forward rejection for sibling commits,
 // even if the second writer passed its pre-push read.
 const parent=ja.read().sha;
 const tree=git(a,'rev-parse',parent+'^{tree}');
 const child1=git(a,'-c','user.name=QA','-c','user.email=qa@invalid.local','commit-tree',tree,'-p',parent,'-m',JSON.stringify({schema:1,phase:'idle',nonce:'one'}));
 const child2=git(a,'-c','user.name=QA','-c','user.email=qa@invalid.local','commit-tree',tree,'-p',parent,'-m',JSON.stringify({schema:1,phase:'idle',nonce:'two'}));
 git(a,'push','origin',child1+':'+ref);
 assert.throws(()=>git(a,'push','origin',child2+':'+ref));
 assert.equal(jb.read().sha,child1);
 const good=async(req)=>({
  version:'sites/'+req.site+'/versions/newv',release:'sites/'+req.site+'/releases/new',
  filesSha256:req.filesSha256,configSha256:req.configSha256,
  requestDigest:createHash('sha256').update(JSON.stringify(req)).digest('hex')
 });
 const verify=async(x)=>x;
 for(const mode of ['preview','production','rollback']){
  const x=await runHostingWriterCandidate({journal:ja,request:request(mode),execute:good,verify});
  assert.equal(x.status,'CANDIDATE_TRANSACTION_VERIFIED');
  assert.equal(jb.read().state.phase,'idle');
  assert.match(jb.read().state.result.version,/^sites\/soridraw-preview\//);
  if(mode!=='preview')assert.match(jb.read().state.productionResult.version,/^sites\/soridraw\//);
 }
 // Crash / lost acknowledgement leaves durable pending state. A fresh
 // runner cannot write even for the other site.
 await assert.rejects(()=>runHostingWriterCandidate({journal:ja,request:request('production'),
   execute:async()=>{throw Error('lost ACK');},verify}),/lost ACK/);
 let writes=0;
 await assert.rejects(()=>runHostingWriterCandidate({journal:jb,request:request(),
   execute:async()=>{writes++;},verify}),/PENDING_OR_UNKNOWN_ATTEMPT/);
 assert.equal(writes,0);
 assert.equal(jb.read().state.phase,'pending');
 assert.equal(jb.read().state.request.mode,'production');
}finally{rmSync(root,{recursive:true,force:true});}
console.log('APP738_WIF_PINNED_CONFIGURATION_ONLY=PASS');
console.log('APP738_FIXED_SITE_AND_APPROVAL_FENCE=PASS');
console.log('APP738_GIT_JOURNAL_SIBLING_RACE_AND_CROSS_RUN_PENDING_HOLD=PASS_LOCAL');
console.log('APP738_COMMON_WRITER_CANDIDATE_ONLY; LIVE_AUTH=NOT_RUN; LIVE_DEPLOY=NOT_RUN');


// Recovery records are bound to exact release identity, not version alone.
const sum=x=>createHash('sha256').update(x).digest('hex');
const rroot=mkdtempSync(join(tmpdir(),'app738-recovery-'));
try{
 const bare=join(rroot,'remote.git'),a=join(rroot,'a'),b=join(rroot,'b');
 git(rroot,'init','--bare',bare);git(rroot,'clone',bare,a);
 git(a,'-c','user.name=QA','-c','user.email=qa@invalid.local','commit','--allow-empty','-m',JSON.stringify({schema:1,phase:'idle',result:previewReceipt}));git(a,'push','origin','HEAD:'+ref);
 git(rroot,'clone','--branch','hosting-release-journal',bare,b);
 const ja=createHostingJournal({cwd:a}),jb=createHostingJournal({cwd:b}),req=request('production');
 const baseline={site:req.site,...req.before,filesSha256:'c'.repeat(64),configSha256:digest};
 const live={site:req.site,version:'sites/soridraw/versions/newv',release:'sites/soridraw/releases/new',filesSha256:digest,configSha256:digest};
 const execute=async(_r,checkpoint)=>{
  await checkpoint('baseline',baseline);
  await checkpoint('release-intent',{version:live.version});
  await checkpoint('release-ack',live);
  throw Error('runner lost after acknowledged release');
 };
 await assert.rejects(()=>runHostingWriterCandidate({journal:ja,request:req,execute,verify:async()=>{}}),/runner lost/);
 let record=jb.read(),report=inspectPendingHostingOutcome({record,observed:live});
 assert.equal(report.outcome,'OWNED_RELEASE_OBSERVED');assert.equal(report.canAutoUnlock,false);
 assert.equal(inspectPendingHostingOutcome({record,observed:{...live,release:'sites/soridraw/releases/foreign'}}).outcome,'UNKNOWN_OR_FOREIGN_HOLD');
 const reviewRaw=JSON.stringify({kind:'APP738_JOURNAL_RECONCILIATION_V1',journalSha:record.sha,attempt:report.attempt,requestDigest:report.requestDigest,outcome:report.outcome,observed:report.observed});
 const api={assertExclusiveReleaseAuthority:async()=>true,snapshotLive:async()=>live};
 const opts={journal:jb,api,reviewRaw,reviewSha256:sum(reviewRaw),approval:'RECONCILE_HOSTING_JOURNAL',verifyIndependentReview:async()=>true};
 await assert.rejects(()=>reconcileHostingJournalCandidate({...opts,verifyIndependentReview:async()=>false}),/INDEPENDENT_TERMINAL_REVIEW_REQUIRED/);
 assert.equal(jb.read().sha,record.sha);
 await assert.rejects(()=>reconcileHostingJournalCandidate({...opts,api:{...api,assertExclusiveReleaseAuthority:async()=>false}}),/LIVE_WRITER_UNVERIFIED/);
 let reads=0;await assert.rejects(()=>reconcileHostingJournalCandidate({...opts,api:{...api,snapshotLive:async()=>++reads===1?live:{...live,release:'sites/soridraw/releases/foreign'}}}),/RECONCILIATION_LIVE_DRIFT/);
 assert.equal(jb.read().sha,record.sha);
 assert.equal((await reconcileHostingJournalCandidate(opts)).hostingWrites,0);assert.equal(ja.read().state.phase,'idle');
 assert.deepEqual(ja.read().state.result,previewReceipt);assert.deepEqual(ja.read().state.productionResult,{...report.observed,sourceSha:req.deployedPreviewSha,approvedPreviewHead:req.sourceSha,evidenceSha256:req.evidenceSha256});
 await assert.rejects(()=>runHostingWriterCandidate({journal:ja,request:req,execute:async(_r,checkpoint)=>{
  await checkpoint('baseline',baseline);await checkpoint('release-intent',{version:live.version});throw Error('ACK lost');
 },verify:async()=>{}}),/ACK lost/);
 record=jb.read();assert.equal(inspectPendingHostingOutcome({record,observed:live}).outcome,'UNKNOWN_OR_FOREIGN_HOLD');
 await assert.rejects(()=>reconcileHostingJournalCandidate(opts),/UNACKNOWLEDGED_OR_FOREIGN_OUTCOME/);
 assert.equal(jb.read().state.phase,'pending');
}finally{rmSync(rroot,{recursive:true,force:true});}
console.log('APP738_RECEIPT_BOUND_RECOVERY_NO_ACK_HOLD=PASS_LOCAL');

 // Use an actual local append-only Git journal, as the already-pinned
 // auto writer does: old pending records have no embedded baseline source.
 const recoveryRoot=mkdtempSync(join(tmpdir(),'app738-preview-provenance-'));
 try{
  const bare=join(recoveryRoot,'remote.git'),a=join(recoveryRoot,'a');
  git(recoveryRoot,'init','--bare',bare);git(recoveryRoot,'clone',bare,a);
  git(a,'-c','user.name=QA','-c','user.email=qa@invalid.local','commit','--allow-empty','-m',JSON.stringify({schema:1,phase:'idle',result:previewReceipt}));
  git(a,'push','origin','HEAD:'+ref);
  const journal=createHostingJournal({cwd:a});
  const site='soridraw-preview',source='e'.repeat(40),ev='f'.repeat(64);
  const req={...request(),sourceSha:source,evidenceSha256:ev,stageFromBundle:true,filesSha256:'9'.repeat(64),before:{version:previewReceipt.version,release:previewReceipt.release}};
  const base={site,...previewReceipt},target={site,version:'sites/'+site+'/versions/newv',release:'sites/'+site+'/channels/live/releases/new',filesSha256:req.filesSha256,configSha256:req.configSha256};
  async function pending(request,kind){
   await assert.rejects(()=>runHostingWriterCandidate({journal,request,guardedMutationProtocol:true,confirm:async()=>true,verify:async()=>{},execute:async(_r,checkpoint)=>{
    if(kind==='abort')throw Error('simulated');
    await checkpoint('baseline',base);await checkpoint('stage-intent',{version:base.version});
    await checkpoint('release-intent',target);await checkpoint('release-ack',target);
    if(kind==='rollback'){
     await checkpoint('rollback-intent',{version:base.version});
     await checkpoint('rollback-ack',{version:base.version,release:'sites/'+site+'/channels/live/releases/restored'});
    }
    throw Error('simulated');
   }}),/simulated/);
   return journal.read();
  }
  function options(record,observed,j=journal){
   const report=inspectPendingHostingOutcome({record,observed});
   const reviewRaw=JSON.stringify({kind:'APP738_JOURNAL_RECONCILIATION_V1',journalSha:record.sha,attempt:report.attempt,requestDigest:report.requestDigest,outcome:report.outcome,observed:report.observed});
   return {journal:j,api:{assertExclusiveReleaseAuthority:async()=>true,snapshotLive:async()=>observed},reviewRaw,reviewSha256:sum(reviewRaw),approval:'RECONCILE_HOSTING_JOURNAL',verifyIndependentReview:async()=>true};
  }
  let record=await pending(req,'abort');
  await assert.rejects(()=>reconcileHostingJournalCandidate(options(record,base,{...journal,readPriorIdle:()=>({state:{schema:1,phase:'idle',result:{...previewReceipt,evidenceSha256:undefined}}})})),/RECOVERY_SOURCE_UNVERIFIED/);
  await assert.rejects(()=>reconcileHostingJournalCandidate(options(record,{...base,filesSha256:'8'.repeat(64)})),/RECOVERY_SOURCE_UNVERIFIED/);
  assert.equal(journal.read().sha,record.sha);
  await reconcileHostingJournalCandidate(options(record,base));assert.deepEqual(journal.read().state.result,previewReceipt);
  record=await pending(req,'rollback');
  const restored={...base,release:'sites/'+site+'/channels/live/releases/restored'};
  await reconcileHostingJournalCandidate(options(record,restored));
  assert.deepEqual(journal.read().state.result,{...previewReceipt,release:restored.release});
  // Actual next acknowledged release gets the new request's source, never the old baseline.
  const next={...req,before:{version:restored.version,release:restored.release}};
  await assert.rejects(()=>runHostingWriterCandidate({journal,request:next,guardedMutationProtocol:true,confirm:async()=>true,verify:async()=>{},execute:async(_r,checkpoint)=>{
   await checkpoint('baseline',restored);await checkpoint('stage-intent',{version:restored.version});
   await checkpoint('release-intent',target);await checkpoint('release-ack',target);throw Error('simulated');
  }}),/simulated/);
  record=journal.read();await reconcileHostingJournalCandidate(options(record,target));
  assert.equal(journal.read().state.result.sourceSha,source);assert.equal(journal.read().state.result.evidenceSha256,ev);
 }finally{rmSync(recoveryRoot,{recursive:true,force:true});}
 console.log('APP738_RECOVERY_EXACT_PRIOR_IDLE_SOURCE_AND_NEW_ACK_PROVENANCE=PASS_LOCAL');

 // P1 fixes: actual local Git journal, interruption after acknowledged release.
 const phasedRoot=mkdtempSync(join(tmpdir(),'app738-phased-journal-'));
 try{
  const bare=join(phasedRoot,'remote.git'),a=join(phasedRoot,'a'),b=join(phasedRoot,'b');
  git(phasedRoot,'init','--bare',bare);git(phasedRoot,'clone',bare,a);
  git(a,'-c','user.name=QA','-c','user.email=qa@invalid.local','commit','--allow-empty','-m',JSON.stringify({schema:1,phase:'idle',result:previewReceipt}));
  git(a,'push','origin','HEAD:'+ref);git(phasedRoot,'clone','--branch','hosting-release-journal',bare,b);
  const ja=createHostingJournal({cwd:a}),jb=createHostingJournal({cwd:b});
  const checks=['existing-session','existing-user-data','authenticated-active-media','pc-mobile-changed-paths','live-cost-no-passive-writes','feature:login'];
  const req={...request('production'),postActivationPlan:{status:'READY_FOR_CONTROLLED_ACTIVATION',reviewSha256:digest,requiredChecks:checks}};
  const baseline={site:req.site,...req.before,filesSha256:'c'.repeat(64),configSha256:digest};
  const live={site:req.site,version:'sites/soridraw/versions/newv',release:'sites/soridraw/releases/new',filesSha256:digest,configSha256:digest};
  await assert.rejects(()=>runHostingWriterCandidate({journal:ja,request:req,guardedMutationProtocol:true,confirm:async()=>true,
   verify:async()=>{},execute:async(_r,checkpoint)=>{
    await checkpoint('baseline',baseline);await checkpoint('stage-intent',baseline);await checkpoint('release-intent',live);
    throw Error('runner interrupted after ACK');
   }}),/runner interrupted/);
  const record=jb.read();
  assert.deepEqual(record.state.request.postActivationPlan,req.postActivationPlan);
  const report=inspectPendingHostingOutcome({record,observed:live});
  assert.equal(report.outcome,'UNACKNOWLEDGED_PHASED_TARGET_OBSERVED');
  const reviewRaw=JSON.stringify({kind:'APP738_JOURNAL_RECONCILIATION_V1',journalSha:record.sha,attempt:report.attempt,requestDigest:report.requestDigest,outcome:report.outcome,observed:report.observed,lostAckOwnership:{kind:'APP738_AUTHORITATIVE_RELEASE_CREATE_PROOF_V1',source:'HOSTING_RELEASE_RECORD',release:live.release,version:live.version,attempt:record.state.attempt,requestDigest:record.state.requestDigest,noInFlightRequestOrRunner:true,ownerReleaseVerified:true,evidenceSha256:digest}});
  const api={assertExclusiveReleaseAuthority:async()=>true,snapshotLive:async()=>live};
  await reconcileHostingJournalCandidate({journal:jb,api,reviewRaw,reviewSha256:sum(reviewRaw),approval:'RECONCILE_HOSTING_JOURNAL',verifyIndependentReview:async()=>true});
  const pending=ja.read().state.productionResult,receipt=pending.postActivation;
  assert.equal(receipt.state,'PENDING');assert.deepEqual(receipt.requiredChecks,checks);
  assert.equal(receipt.lostAckOwnershipEvidenceSha256,digest);assert.equal(receipt.reconciliationReviewSha256,sum(reviewRaw));
  assert.equal(receipt.automaticRollbackAllowed,false);
  assert.equal(receipt.sourceSha,req.deployedPreviewSha);assert.equal(receipt.release,live.release);
  assert.deepEqual(receipt.rollback,{version:baseline.version,release:baseline.release,filesSha256:baseline.filesSha256,configSha256:baseline.configSha256});
  // Pinned old PREVIEW algorithm: new commit message, unchanged tree.
  for(let i=0;i<2;i++){
   const parent=ja.read().sha,tree=git(a,'rev-parse',parent+'^{tree}');
   const nextPreview={...previewReceipt,sourceSha:String(i+1).repeat(40)};
   const child=git(a,'-c','user.name=QA','-c','user.email=qa@invalid.local','commit-tree',tree,'-p',parent,'-m',JSON.stringify({schema:1,phase:'idle',result:nextPreview}));
   git(a,'push','origin',child+':'+ref);
   assert.equal(git(a,'rev-parse',child+'^{tree}'),tree);
   assert.deepEqual(jb.read().state.productionResult,pending);
   assert.deepEqual(JSON.parse(git(a,'show',child+':app738-production-postcheck.json')),pending);
  }
  const previewReq=request(),previewLive={site:previewReq.site,version:previewReq.targetVersion,release:'sites/soridraw-preview/releases/new',filesSha256:digest,configSha256:digest};
  await runHostingWriterCandidate({journal:ja,request:previewReq,execute:async normalized=>({...previewLive,requestDigest:sum(JSON.stringify(normalized))}),verify:async x=>x});
  assert.deepEqual(jb.read().state.productionResult,pending);
  assert.throws(()=>ja.compareAppend(ja.read().sha,{schema:1,phase:'idle',result:previewReceipt}),/PENDING_PRODUCTION_RECEIPT_PROTECTED/);
  await assert.rejects(()=>runHostingWriterCandidate({journal:ja,request:req,execute:async()=>{throw Error('must not execute')},verify:async()=>{}}),/PRODUCTION_POSTCHECK_PENDING/);
  const closeRecord=ja.read();
  const makeReview=checks=>JSON.stringify({kind:'APP738_POSTCHECK_REVIEW_V1',journalSha:closeRecord.sha,priorReceiptSha256:sum(JSON.stringify(pending)),
   receipt:{sourceSha:receipt.sourceSha,version:receipt.version,release:receipt.release,checks}});
  const complete=raw=>completeProductionPostcheckCandidate({journal:ja,api,reviewRaw:raw,reviewSha256:sum(raw),approval:'COMPLETE_PRODUCTION_POSTCHECK',verifyIndependentReview:async()=>true});
  assert.equal((await complete(makeReview([{id:checks[0],result:'FAIL',evidenceSha256:digest}]))).status,'ROLLBACK_OR_DATA_INCIDENT_REQUIRED');
  assert.equal(ja.read().sha,closeRecord.sha);
  assert.equal((await complete(makeReview(checks.map(id=>({id,result:'PASS',evidenceSha256:digest}))))).status,'USER_VALIDATION_PASS');
  assert.equal(jb.read().state.productionResult.postActivation,undefined);
  assert.equal(git(b,'ls-tree',jb.read().sha,'--','app738-production-postcheck.json'),'');
 }finally{rmSync(phasedRoot,{recursive:true,force:true});}
 console.log('APP738_PHASED_PENDING_SURVIVES_LEGACY_PREVIEW_AND_ACK_RECOVERY=PASS_LOCAL');
