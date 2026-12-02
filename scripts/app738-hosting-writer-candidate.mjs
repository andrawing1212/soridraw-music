// APP738 source-only common Hosting writer preparation. No cloud auth or
// live Hosting transport is wired here. Existing real APP738 HOLD is unchanged.
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {runApp738HostingPromotion,verifyApp738ReleaseGate} from './app738-production-hosting-transaction.mjs';
import {resolveProductionWorkerEvidence} from './app738-production-policy.mjs';
import {normalizePostActivationPlan,makePendingPostActivation,assessPostActivationReceipt} from './app738-phased-release.mjs';
import {canonicalPreviewRelease} from './app738-first-preview-approval.mjs';
import {canonicalProductionRelease,assertHostingTransactionAuthority} from './app738-firebase-hosting-runtime.mjs';

const REPO='andrawing1212/soridraw-music';
const REPO_ID='1188157610', OWNER_ID='268937716';
const WORKFLOW=REPO+'/.github/workflows/app738-hosting-writer.yml@refs/heads/main';
const ENV='hosting-writer';
const REF='refs/heads/hosting-release-journal';
// Existing pinned PREVIEW writers inherit the parent tree unchanged.
const POSTCHECK_FILE='app738-production-postcheck.json';
const SHA=/^[0-9a-f]{40}$/, DIGEST=/^[0-9a-f]{64}$/;
const fail=x=>{throw Error('APP738_WRITER_HOLD_'+x)};
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');

// Configuration candidate only; no provider, IAM binding or key is created.
// Pin the reviewed controller SHA at cutover, not an arbitrary branch input.
export function buildHostingWifPlan({projectNumber,controllerSha}={}){
 if(String(projectNumber)!=='450781969193'||!SHA.test(controllerSha||''))
   fail('UNVERIFIED_HOSTING_PROJECT_OR_CONTROLLER');
 const pool='soridraw-hosting-github',provider='app738-writer';
 const checks={
  repository:REPO,repository_id:REPO_ID,repository_owner_id:OWNER_ID,
  ref:'refs/heads/main',workflow_ref:WORKFLOW,workflow_sha:controllerSha,
  environment:ENV,runner_environment:'github-hosted',
 };
 return {status:'CONFIGURATION_CANDIDATE_ONLY',projectId:'soridraw',
  projectNumber:String(projectNumber),pool,provider,
  issuer:'https://token.actions.githubusercontent.com',
  attributeMapping:{'google.subject':'assertion.sub','attribute.repository_id':'assertion.repository_id'},
  attributeCondition:Object.entries(checks).map(([k,v])=>"assertion."+k+" == '"+v+"'").join(' && ')+" && (assertion.event_name == 'workflow_run' || (assertion.event_name == 'workflow_dispatch' && assertion.actor_id == '268937716'))",
  principalSet:'principalSet://iam.googleapis.com/projects/'+projectNumber+
   '/locations/global/workloadIdentityPools/'+pool+'/attribute.repository_id/'+REPO_ID,
  serviceAccount:'soridraw-hosting-writer@soridraw.iam.gserviceaccount.com',
  workloadIdentityProvider:'projects/'+projectNumber+'/locations/global/workloadIdentityPools/'+pool+'/providers/'+provider,
  serviceAccountRole:'roles/iam.workloadIdentityUser',tokenLifetime:'600s',
  requiredEnvironment:ENV,checks,liveAuthorityVerified:false};
}

// A request specifies a fixed operation, not a shell command or arbitrary URL.
// The existing APP738 feature/approval gate must still be used for production.
export function normalizeHostingRequest(x={}){
 const mode=x.mode;
 const sites={preview:'soridraw-preview',production:'soridraw',rollback:'soridraw'};
 if(!Object.hasOwn(sites,mode)||x.site!==sites[mode])fail('DESTINATION_MISMATCH');
 if(!SHA.test(x.sourceSha||'')||!DIGEST.test(x.filesSha256||'')||
    !DIGEST.test(x.configSha256||'')||!DIGEST.test(x.evidenceSha256||''))
   fail('ARTIFACT_IDENTITY_REQUIRED');
 if(mode!=='preview'&&x.approval!==(mode==='production'?'DEPLOY_PRODUCTION':'ROLLBACK_PRODUCTION'))
   fail('DIRECTOR_APPROVAL_REQUIRED');
 if(x.deployedPreviewSha!==undefined&&(mode!=='production'||!SHA.test(x.deployedPreviewSha)))fail('DEPLOYED_SOURCE_INVALID');
 if(x.postActivationPlan!==undefined&&(mode!=='production'||!SHA.test(x.deployedPreviewSha||'')))fail('POST_ACTIVATION_REQUEST_SCOPE');
 const postActivationPlan=x.postActivationPlan===undefined?undefined:normalizePostActivationPlan(x.postActivationPlan);
 const run=x.productionRun;
 if(run!==undefined&&(mode!=='production'||!postActivationPlan||!SHA.test(run?.workflowSha||'')||
    !/^[1-9][0-9]{0,15}$/.test(run?.id||'')||!['workflow_dispatch','issue_comment'].includes(run?.event)))
   fail('PRODUCTION_RUN_PIN_INVALID');
 if(!validRelease(x.before,sites[mode]))fail('ROLLBACK_BASELINE_REQUIRED');
 if(x.stageFromBundle===true&&mode!=='preview')fail('BUNDLE_PREVIEW_ONLY');
 if(mode!=='production'&&x.stageFromBundle!==true&&!validVersion(x.targetVersion,sites[mode]))fail('TARGET_VERSION_REQUIRED');
 return {mode,site:sites[mode],sourceSha:x.sourceSha,filesSha256:x.filesSha256,
  configSha256:x.configSha256,evidenceSha256:x.evidenceSha256,
  ...(x.deployedPreviewSha!==undefined?{deployedPreviewSha:x.deployedPreviewSha}:{}),
  ...(postActivationPlan?{postActivationPlan}:{}),
  ...(run?{productionRun:{id:run.id,workflowSha:run.workflowSha,event:run.event}}:{}),
  approval:mode==='preview'?null:x.approval,
  targetVersion:mode==='production'||x.stageFromBundle===true?null:x.targetVersion,
  stageFromBundle:x.stageFromBundle===true,
  before:{version:x.before.version,release:x.before.release}};
}
function validVersion(version,site){
 return typeof version==='string'&&new RegExp('^sites/'+site+'/versions/[A-Za-z0-9_-]{4,128}$').test(version);
}
function validRelease(x,site){
 return !!x&&typeof x.version==='string'&&typeof x.release==='string'&&
  new RegExp('^sites/'+site+'/versions/[A-Za-z0-9_-]{4,128}$').test(x.version)&&
  new RegExp('^sites/'+site+'/(?:channels/live/)?releases/[A-Za-z0-9_-]+$').test(x.release);
}

// The already deployed immutable PREVIEW controller reads state.result.
// Keep that field the last verified PREVIEW receipt even after a production
// transaction. Pending production verification is preserved across PREVIEW.
function preservedPreview(state){
 const r=state?.result;
 if(!validRelease(r,'soridraw-preview')||!DIGEST.test(r.filesSha256||'')||
    !DIGEST.test(r.configSha256||'')||!SHA.test(r.sourceSha||'')||
    !DIGEST.test(r.evidenceSha256||''))fail('PRESERVED_PREVIEW_RECEIPT_REQUIRED');
 return structuredClone(r);
}
function receiptSource(req){
 if(req.mode==='production'){
  if(!SHA.test(req.deployedPreviewSha||''))fail('DEPLOYED_SOURCE_REQUIRED');
  return {sourceSha:req.deployedPreviewSha,approvedPreviewHead:req.sourceSha,evidenceSha256:req.evidenceSha256};
 }
 return {sourceSha:req.sourceSha,evidenceSha256:req.evidenceSha256};
}
function pendingProduction(state){
 const r=state?.productionResult;
 if(!r?.postActivation)return null;
 const p=r.postActivation;
 if(!validRelease(r,'soridraw')||!SHA.test(r.sourceSha||'')||
    !SHA.test(r.approvedPreviewHead||'')||!DIGEST.test(r.evidenceSha256||'')||
    !DIGEST.test(r.filesSha256||'')||!DIGEST.test(r.configSha256||'')||
    p.state!=='PENDING'||p.sourceSha!==r.sourceSha||p.version!==r.version||
    canonicalProductionRelease(p.release)!==canonicalProductionRelease(r.release)||
    !validRelease(p.rollback,'soridraw')||!DIGEST.test(p.rollback.filesSha256||'')||
    !DIGEST.test(p.rollback.configSha256||'')||p.rollback.version===r.version||
    canonicalProductionRelease(p.rollback.release)===canonicalProductionRelease(r.release))
   fail('PENDING_PRODUCTION_RECEIPT_INVALID');
 normalizePostActivationPlan({status:'READY_FOR_CONTROLLED_ACTIVATION',reviewSha256:p.reviewSha256,requiredChecks:p.requiredChecks});
 if(p.activationReceiptKind!==undefined&&(p.activationReceiptKind!=='AUTHORITATIVE_RECOVERY_WITHOUT_ACK'||!DIGEST.test(p.lostAckOwnershipEvidenceSha256||'')||!DIGEST.test(p.reconciliationReviewSha256||'')||p.automaticRollbackAllowed!==false))fail('PENDING_RECOVERY_PROOF_INVALID');
 return structuredClone(r);
}
function terminalResult(req,observed,preserved,previousProduction){
 if(req.site==='soridraw-preview')return {result:observed,...(previousProduction?{productionResult:previousProduction}:{})};
 return {result:preservedPreview({result:preserved}),productionResult:observed};
}
function postActivationFromAck(req,entries,observed){
 if(!req.postActivationPlan)return null;
 const base=entries[0],ack=entries.at(-1);
 if(base?.kind!=='baseline'||ack?.kind!=='release-ack'||
    ack.version!==observed.version||canonicalProductionRelease(ack.release)!==canonicalProductionRelease(observed.release))
   fail('POST_ACTIVATION_ACK_REQUIRED');
 return makePendingPostActivation({plan:req.postActivationPlan,sourceSha:req.deployedPreviewSha,
  version:ack.version,release:canonicalProductionRelease(ack.release),before:base});
}
function matchPreviewReceipt(receipt,expected){
 if(expected&&(receipt.sourceSha!==expected.sourceSha||receipt.version!==expected.version||
    canonicalPreviewRelease(receipt.release)!==canonicalPreviewRelease(expected.release)||
    receipt.filesSha256!==expected.filesSha256||receipt.configSha256!==expected.configSha256))
   fail('PRODUCTION_SOURCE_RECEIPT_DRIFT');
}
// Durable journal adapter: a dedicated already-initialized Git branch holds
// append-only metadata (no secrets, source files or user data).
// A unique child of the observed parent is pushed without force. Two
// competing children cannot both fast-forward the same branch. Unknown push
// outcomes stop the caller; no retry/force/reset/deletion/timeout unlock.
// Not called by any live workflow in this candidate.
export function createHostingJournal({cwd,pushToken}={}){
 if(typeof cwd!=='string'||!cwd)fail('JOURNAL_WORKSPACE_REQUIRED');
 const git=(args,input)=>execFileSync('git',args,{cwd,input,encoding:'utf8',
  timeout:20000,stdio:[input===undefined?'ignore':'pipe','pipe','pipe']}).trim();
 // Keep schema 1 commit messages compatible with the immutable PREVIEW
 // writer. The same Git commit tree carries the durable pending receipt.
 function stateAt(sha){
  const state=JSON.parse(git(['show','-s','--format=%B',sha]));
  const entry=git(['ls-tree',sha,'--',POSTCHECK_FILE]);
  if(entry){
   if(!/^100644 blob [a-f0-9]{40}\tapp738-production-postcheck\.json$/.test(entry))
     fail('POSTCHECK_TREE_ENTRY_INVALID');
   const stored=pendingProduction({productionResult:JSON.parse(git(['show',sha+':'+POSTCHECK_FILE]))});
   if(!stored)fail('POSTCHECK_TREE_RECEIPT_INVALID');
   if(state.productionResult&&hash(state.productionResult)!==hash(stored))
     fail('POSTCHECK_TREE_MESSAGE_DRIFT');
   state.productionResult=stored;
  }else if(state.productionResult?.postActivation)fail('POSTCHECK_TREE_RECEIPT_MISSING');
  return state;
 }
 const read=()=>{
  const line=git(['ls-remote','--exit-code','origin',REF]).split(/\s+/);
  if(line.length!==2||!SHA.test(line[0])||line[1]!==REF)fail('JOURNAL_REF_INVALID');
  const sha=line[0];
  git(['fetch','--no-tags','origin',sha]);
  const state=stateAt(sha);
  if(state?.schema!==1||!['idle','pending'].includes(state.phase)||
    (state.phase==='pending'&&(!state.attempt||!DIGEST.test(state.requestDigest||''))))
   fail('JOURNAL_STATE_INVALID');
  return {sha,state};
 };
 // The old immutable PREVIEW writer does not store a baseline source in
 // pending records. Resolve it from the immediately preceding idle commit,
 // never from the new request or an arbitrary older matching version.
 function readPriorIdle(record){
  if(read().sha!==record.sha||record.state?.phase!=='pending')fail('RECOVERY_HISTORY_DRIFT');
  let at=record.sha;
  for(let n=0;n<8;n++){
   const line=git(['rev-list','--parents','-n','1',at]).split(/\s+/);
   if(line.length!==2||line[0]!==at||!SHA.test(line[1]))fail('RECOVERY_HISTORY_PARENT');
   at=line[1];
   const state=stateAt(at);
   if(state?.schema!==1)fail('RECOVERY_HISTORY_SCHEMA');
   if(state.phase==='idle')return {sha:at,state};
   if(state.phase!=='pending'||state.attempt!==record.state.attempt||
      state.requestDigest!==record.state.requestDigest||hash(state.request)!==record.state.requestDigest)
      fail('RECOVERY_HISTORY_ATTEMPT');
  }
  fail('RECOVERY_HISTORY_LIMIT');
 }
 return {read,readPriorIdle,compareAppend(expected,state){
  if(!SHA.test(expected||''))fail('JOURNAL_PARENT_INVALID');
  const current=read();
  if(current.sha!==expected)fail('JOURNAL_CONCURRENT_UPDATE');
  const priorPending=pendingProduction(current.state),nextPending=pendingProduction(state);
  const closure=state.postActivationClosure;
  if(priorPending&&(!nextPending||hash(priorPending)!==hash(nextPending))){
   if(nextPending||state.phase!=='idle'||closure?.kind!=='APP738_POSTCHECK_VERIFIED_V1'||
      closure.priorReceiptSha256!==hash(priorPending)||closure.release!==priorPending.release||
      !DIGEST.test(closure.reviewSha256||'')||state.productionResult?.postActivation||
      hash(state.productionResult)!==hash(Object.fromEntries(Object.entries(priorPending).filter(([k])=>k!=='postActivation'))))
     fail('PENDING_PRODUCTION_RECEIPT_PROTECTED');
  }
  let tree=git(['rev-parse',expected+'^{tree}']);
  if(nextPending||priorPending&&closure){
   const entries=git(['ls-tree',tree]).split('\n').filter(x=>x&&!x.endsWith('\t'+POSTCHECK_FILE));
   if(nextPending){
    const blob=git(['hash-object','-w','--stdin'],JSON.stringify(nextPending)+'\n');
    if(!SHA.test(blob))fail('POSTCHECK_BLOB_INVALID');
    entries.push('100644 blob '+blob+'\t'+POSTCHECK_FILE);
   }
   tree=git(['mktree'],entries.length?entries.join('\n')+'\n':'');
  }
  const next=git(['-c','user.name=APP738 journal','-c','user.email=app738@invalid.local',
   'commit-tree',tree,'-p',expected],JSON.stringify({...state,nonce:randomUUID()})+'\n');
  if(!SHA.test(next)||next===expected)fail('JOURNAL_CHILD_INVALID');
  // Git rejects non-fast-forward sibling updates at the remote.
  if(pushToken!==undefined){
   if(typeof pushToken!=='string'||!pushToken||git(['remote','get-url','--push','origin'])!=='https://github.com/'+REPO+'.git'&&
      git(['remote','get-url','--push','origin'])!=='https://github.com/'+REPO)fail('JOURNAL_APP_TOKEN_OR_ORIGIN');
   // Override the checkout read credential only for the fixed journal push.
   // No token in argv, remote URL, repository config, stdout or error text.
   const header='AUTHORIZATION: basic '+Buffer.from('x-access-token:'+pushToken).toString('base64');
   try{execFileSync('git',['push','--porcelain','origin',next+':'+REF],{
    cwd,timeout:20000,stdio:['ignore','pipe','pipe'],
    env:{...process.env,GIT_TERMINAL_PROMPT:'0',GIT_CONFIG_COUNT:'2',
     GIT_CONFIG_KEY_0:'http.https://github.com/.extraheader',GIT_CONFIG_VALUE_0:'',
     GIT_CONFIG_KEY_1:'http.https://github.com/.extraheader',GIT_CONFIG_VALUE_1:header}
   });}catch{fail('JOURNAL_APP_PUSH_UNCERTAIN');}
  }else git(['push','--porcelain','origin',next+':'+REF]);
  if(read().sha!==next)fail('JOURNAL_ACK_UNVERIFIED');
  return next;
 }};
}

// Offline transaction coordinator. A pending journal survives runner death.
// Never clear it in finally, on a failed/unknown operation or on timeout.
// Future trusted workflow must wire authenticated transport and separately
// reviewed reconciliation; current real adapter remains permanently HOLD.
export async function runHostingWriterCandidate({journal,request,execute,verify,confirm,guardedMutationProtocol=false,expectedPreviewReceipt,expectedJournalSha}={}){
 const req=normalizeHostingRequest(request);
 if(!journal||typeof journal.read!=='function'||typeof journal.compareAppend!=='function'||
   typeof execute!=='function'||typeof verify!=='function')fail('WRITER_COMPONENT_MISSING');
 const start=await journal.read();
 if(start.state?.schema!==1||start.state.phase!=='idle')fail('PENDING_OR_UNKNOWN_ATTEMPT');
 if(expectedJournalSha!==undefined&&start.sha!==expectedJournalSha)fail('APPROVED_JOURNAL_DRIFT');
 if(req.mode==='production'&&!req.deployedPreviewSha)fail('DEPLOYED_SOURCE_REQUIRED');
 const previousPreview=req.site==='soridraw'?preservedPreview(start.state):null;
 const previousProduction=pendingProduction(start.state);
 if(previousProduction&&req.site==='soridraw')fail('PRODUCTION_POSTCHECK_PENDING');
 if(previousPreview)matchPreviewReceipt(previousPreview,expectedPreviewReceipt);
 const attempt=randomUUID(),requestDigest=hash(req);
 // Only the integrated, checkpoint-fenced mutation paths opt into the
 // no-write recovery protocol. Older records and generic fixtures cannot.
 if(guardedMutationProtocol&&typeof confirm!=='function')fail('FINAL_CONFIRM_REQUIRED');
 let pending={schema:1,phase:'pending',attempt,requestDigest,request:req,checkpoints:[],checkpointProtocol:guardedMutationProtocol?2:1,...(previousPreview?{preservedPreviewResult:previousPreview}:{}),...(previousProduction?{productionResult:previousProduction}:{})};
 let owned=await journal.compareAppend(start.sha,pending);
 const locked=await journal.read();
 if(locked.sha!==owned||locked.state?.attempt!==attempt||
   locked.state?.requestDigest!==requestDigest||locked.state?.phase!=='pending'||
   (previousPreview&&hash(locked.state.preservedPreviewResult)!==hash(previousPreview)))
   fail('JOURNAL_OWNERSHIP_UNVERIFIED');
 // Each acknowledged append pins the next ownership check. Never continue
 // after an uncertain journal append, even if the Hosting request succeeded.
 let journalFault=false;
 async function checkpoint(kind,detail){
  if(journalFault)fail('JOURNAL_CHECKPOINT_UNCERTAIN');
  try{
   const current=await journal.read();
   if(current.sha!==owned||current.state?.phase!=='pending'||current.state.attempt!==attempt||
      current.state.requestDigest!==requestDigest||
      (previousPreview&&hash(current.state.preservedPreviewResult)!==hash(previousPreview)))fail('JOURNAL_OWNERSHIP_LOST');
   const entry=validateCheckpoint(req,pending.checkpoints,kind,detail);
   const next={...pending,checkpoints:[...pending.checkpoints,entry]};
   const nextSha=await journal.compareAppend(owned,next);
   const ack=await journal.read();
   if(ack.sha!==nextSha||ack.state?.attempt!==attempt||ack.state?.requestDigest!==requestDigest||
      hash(ack.state.checkpoints)!==hash(next.checkpoints)||
      (previousPreview&&hash(ack.state.preservedPreviewResult)!==hash(previousPreview)))fail('JOURNAL_CHECKPOINT_ACK_UNVERIFIED');
   owned=nextSha;pending=next;
  }catch(e){journalFault=true;throw e;}
 }
 const result=await execute(Object.freeze({...req,before:Object.freeze({...req.before})}),checkpoint,Object.freeze({attempt,requestDigest}));
 if(journalFault)fail('JOURNAL_CHECKPOINT_UNCERTAIN');
 const observed=await verify(result,req);
 const postActivation=postActivationFromAck(req,pending.checkpoints,observed);
 if(hash(postActivation)!==hash(observed.postActivation??null))fail('POST_ACTIVATION_RECEIPT_DRIFT');
 if(!validRelease(observed,req.site)||observed.release===req.before.release||
   observed.filesSha256!==req.filesSha256||observed.configSha256!==req.configSha256||
   observed.requestDigest!==requestDigest)
   fail('OUTCOME_UNVERIFIED');
 const end=await journal.read();
 if(end.sha!==owned||end.state?.attempt!==attempt)fail('JOURNAL_OWNERSHIP_LOST');
 // The smoke check may take time. Confirm the exact live release again
 // immediately before writing success; exclusive writer is still required.
 if(confirm&&await confirm(observed,req)!==true)fail('FINAL_LIVE_OUTCOME_DRIFT');
 await journal.compareAppend(owned,{schema:1,phase:'idle',lastAttempt:attempt,
   requestDigest,checkpoints:pending.checkpoints,...terminalResult(req,{version:observed.version,release:observed.release,filesSha256:observed.filesSha256,configSha256:observed.configSha256,...receiptSource(req),...(postActivation?{postActivation}:{})},previousPreview,previousProduction)});
 return {status:req.mode==='production'&&observed.postActivation?'ACTIVATED_POSTCHECK_PENDING':'CANDIDATE_TRANSACTION_VERIFIED',attempt,site:req.site,
  release:observed.release,liveAuthorityVerified:false,...(req.mode==='production'&&observed.postActivation?{postActivation:observed.postActivation}:{})};
}


// Connect the existing APP738 transaction to the common journal. This is a
// source-only adapter, not a live writer or credential issuer. The real
// APP738 API still unconditionally denies writes; no env/evidence bypass.
// PREVIEW takes an already-finalized, verified artifact (future isolated
// trusted uploader), never builds or executes arbitrary candidate code here.
export async function runCommonHostingCandidate({
 journal,api,request,evidenceRaw,readCurrentPreviewSha,smokeProduction,smokeRollback,expectedJournalSha,actualProductionWorkers,productionRun,
}={}){
 let req=normalizeHostingRequest(request);
 if(req.stageFromBundle)fail('USE_PREVIEW_BUNDLE_ENTRYPOINT');
 if(typeof evidenceRaw!=='string'||createHash('sha256').update(evidenceRaw).digest('hex')!==req.evidenceSha256)
   fail('EVIDENCE_DIGEST_MISMATCH');
 const item=JSON.parse(evidenceRaw);
 if(req.mode==='production'){
  if(item.kind!=='APP738_DIRECT_RELEASE_EVIDENCE_V1'||item.reviewedForActualProductionDeployment!==true||
    item.verifiedByIndependentQa!==true||item.approvedPreviewSha!==req.sourceSha||
    item.app737Evidence?.hosting?.preview?.filesSha256!==req.filesSha256||
    item.app737Evidence?.hosting?.production?.configSha256!==req.configSha256||
    item.app737Evidence?.hosting?.production?.version!==req.before.version)
   fail('PRODUCTION_EVIDENCE_SCOPE');
  // The new live CLI supplies actual metadata matched to the reviewed digest.
  // Preserve old source-only/offline fixtures, never allow the legacy evidence
  // representation on the actual coordinated production adapter.
  if(Object.hasOwn(item.app737Evidence,'workerFingerprints')||actualProductionWorkers!==undefined||typeof api?.assertCoordinatedProductionAuthority==='function')
   item.app737Evidence=resolveProductionWorkerEvidence(item.app737Evidence,actualProductionWorkers);
  const {phased}=verifyApp738ReleaseGate({evidence:item.app737Evidence,previewSha:req.sourceSha,approval:req.approval,mode:'deploy'});
  if(req.postActivationPlan&&(!phased||hash(req.postActivationPlan)!==hash(phased)))fail('POST_ACTIVATION_PLAN_DRIFT');
  const deployed=item.app737Evidence.source.previewSha;
  if(req.deployedPreviewSha!==undefined&&req.deployedPreviewSha!==deployed)fail('DEPLOYED_SOURCE_DRIFT');
  req=normalizeHostingRequest({...req,deployedPreviewSha:deployed,...(phased?{postActivationPlan:phased,...(productionRun?{productionRun}:{})}:{})});
  if(typeof api.assertPhasedProductionRun==='function'&&phased&&!api.assertPhasedProductionRun(req.productionRun))
   fail('PRODUCTION_RUN_PIN_MISMATCH');
 }else{
  if(item.kind!=='APP738_FINALIZED_ARTIFACT_CANDIDATE_V1'||item.mode!==req.mode||
    item.sourceSha!==req.sourceSha||item.site!==req.site||item.version!==req.targetVersion||
    item.filesSha256!==req.filesSha256||item.configSha256!==req.configSha256||
    item.before?.version!==req.before.version||item.before?.release!==req.before.release)
   fail('FINALIZED_ARTIFACT_EVIDENCE_SCOPE');
 }
 // Before touching even the journal, fail closed with the actual adapter.
 if(!await assertHostingTransactionAuthority(api,req.mode))fail('LIVE_WRITER_UNVERIFIED');
 if(typeof api.assertCoordinatedProductionAuthority==='function'&&(!SHA.test(expectedJournalSha||'')||expectedJournalSha!==item.approvedJournalSha))fail('APPROVED_JOURNAL_REQUIRED');
 const exact=(a,b)=>a?.version===b.version&&a?.release===b.release;
 const contents=x=>x?.site===req.site&&x.filesSha256===req.filesSha256&&x.configSha256===req.configSha256;
 const expectedPreviewReceipt=req.mode==='production'?{...item.app737Evidence.hosting.preview,sourceSha:item.app737Evidence.source.previewSha}:undefined;
 return runHostingWriterCandidate({journal,request:req,guardedMutationProtocol:true,expectedPreviewReceipt,expectedJournalSha,
  async execute(_request,checkpoint,identity){
   if(!await assertHostingTransactionAuthority(api,req.mode))fail('LIVE_WRITER_UNVERIFIED');
   const before=await api.snapshotLive(req.site);
   if(!exact(before,req.before))fail('BASELINE_DRIFT');
   if(req.mode==='production'){
    // All APP737/738 feature, clone, source pin, smoke and auto-rollback
    // checks remain inside the durable lock. Unknown/failure holds journal.
    const result=await runApp738HostingPromotion({
     api,previewSha:req.sourceSha,evidence:item.app737Evidence,approval:req.approval,
     readCurrentPreviewSha,smokeProduction,smokeRollback,expectedBefore:req.before,checkpoint,
     ...(req.productionRun?{releaseAttemptIdentity:{...identity,runId:req.productionRun.id}}:{}),
    });
    if(result.deployedPreviewSha!==req.deployedPreviewSha||result.pinnedPreviewHead!==req.sourceSha)fail('DEPLOYED_SOURCE_DRIFT');
    return {version:result.releasedProductionVersion,release:result.releasedProductionRelease,...(result.postActivation?{postActivation:result.postActivation}:{})};
   }
   const candidate=await api.snapshotVersion(req.targetVersion);
   if(candidate.version!==req.targetVersion||!contents(candidate))fail('FINALIZED_ARTIFACT_DRIFT');
   if(req.mode==='preview'){
    if(typeof readCurrentPreviewSha!=='function'||await readCurrentPreviewSha()!==req.sourceSha)
     fail('PREVIEW_SOURCE_DRIFT');
   }
   if(!exact(await api.live(req.site),req.before))fail('BASELINE_DRIFT');
   // These scoped operations are future trusted-adapter ports. No actual
   // preview upload, credential issuance or live release is wired here.
   const release=req.mode==='preview'?api.releasePreview:api.release;
   if(typeof release!=='function')fail('SCOPED_RELEASE_ADAPTER_MISSING');
   await checkpoint('baseline',before);
   await checkpoint('release-intent',{version:req.targetVersion});
   const ack=await release.call(api,req.targetVersion,req.mode==='preview'
     ?'APP738 preview '+req.sourceSha:'APP738 rollback to '+req.targetVersion.split('/').pop());
   const result={version:ack?.version?.name,release:req.site==='soridraw'?canonicalProductionRelease(ack?.name):ack?.name};
   if(!validRelease(result,req.site)||result.version!==req.targetVersion||result.release===req.before.release)
    fail('RELEASE_ACK_UNVERIFIED');
   await checkpoint('release-ack',result);
   return result;
  },
  async verify(result){
   const actual=await api.snapshotLive(req.site);
   if(!exact(actual,result)||!contents(actual))fail('LIVE_OUTCOME_DRIFT');
   return {...actual,requestDigest:hash(req),...(req.mode==='production'&&result.postActivation?{postActivation:result.postActivation}:{})};
  },
  async confirm(observed){
   const current=await api.snapshotLive(req.site);
   return exact(current,observed)&&contents(current);
  },
 });
}


// Ordered, metadata-only receipts. A lost response is NOT a release receipt.
// A pending attempt may only be reviewed, never automatically replayed.
function validateCheckpoint(req,entries,kind,detail){
 if(!Array.isArray(entries)||entries.length>5||!detail||typeof detail!=='object')fail('CHECKPOINT_INVALID');
 const previous=entries.at(-1);
 const expected={baseline:[undefined],'stage-intent':['baseline'],'release-intent':['baseline','stage-intent'],'release-ack':['release-intent'],'rollback-intent':['release-ack'],'rollback-ack':['rollback-intent']};
 if(!Object.hasOwn(expected,kind)||!expected[kind].includes(previous?.kind))fail('CHECKPOINT_ORDER');
 const entry={kind,version:detail.version};
 if(!validVersion(entry.version,req.site))fail('CHECKPOINT_SITE');
 if(kind==='baseline'){
  if(!validRelease(detail,req.site)||detail.version!==req.before.version||detail.release!==req.before.release||
     !DIGEST.test(detail.filesSha256||'')||!DIGEST.test(detail.configSha256||''))fail('CHECKPOINT_BASELINE');
  Object.assign(entry,{release:detail.release,filesSha256:detail.filesSha256,configSha256:detail.configSha256});
 }else if(kind==='stage-intent'){
  if((req.mode!=='production'&&!req.stageFromBundle)||entry.version!==req.before.version)fail('CHECKPOINT_STAGE_TARGET');
 }else if(kind==='release-intent'){
  if(entry.version===req.before.version||(req.targetVersion&&entry.version!==req.targetVersion))fail('CHECKPOINT_RELEASE_TARGET');
 }else if(kind==='rollback-intent'){
  if((req.mode!=='production'&&!(req.mode==='preview'&&req.stageFromBundle))||entry.version!==req.before.version)fail('CHECKPOINT_ROLLBACK_TARGET');
 }else{
  if(!validRelease(detail,req.site)||entry.version!==previous.version||detail.release===req.before.release||
     entries.some(x=>x.release===detail.release))fail('CHECKPOINT_RELEASE_RECEIPT');
  entry.release=detail.release;
 }
 return entry;
}

// Read-only classification for a separately approved reconciliation. Never
// writes Firebase, never unlocks the journal and never infers ownership from
// a matching version alone. Unknown ACK/in-flight operations remain HOLD.
export function inspectPendingHostingOutcome({record,observed}={}){
 const state=record?.state;
 if(!SHA.test(record?.sha||'')||state?.phase!=='pending'||state.schema!==1||!state.attempt)
  fail('PENDING_RECORD_REQUIRED');
 const req=normalizeHostingRequest(state.request);
 if(hash(req)!==state.requestDigest)fail('JOURNAL_REQUEST_DIGEST_DRIFT');
 const entries=[];
 for(const x of state.checkpoints||[])entries.push(validateCheckpoint(req,entries,x.kind,x));
 const last=entries.at(-1),base=entries[0];
 const current=validRelease(observed,req.site)&&observed.site===req.site&&
  DIGEST.test(observed.filesSha256||'')&&DIGEST.test(observed.configSha256||'');
 let outcome='UNKNOWN_OR_FOREIGN_HOLD';
 // No write is possible on the integrated v2 paths until a durable
 // stage-intent or release-intent exists. Require unchanged exact baseline;
 // a legacy record, staging intent, lost ACK or foreign release never qualifies.
 if(current&&state.checkpointProtocol===2&&Array.isArray(state.checkpoints)&&
    (entries.length===0||last?.kind==='baseline')&&observed.version===req.before.version&&observed.release===req.before.release&&
    (!base||(observed.filesSha256===base.filesSha256&&observed.configSha256===base.configSha256)))outcome='NO_HOSTING_WRITE_BASELINE_OBSERVED';
 if(current&&last?.kind==='release-ack'&&last.release===observed.release&&last.version===observed.version&&
    observed.filesSha256===req.filesSha256&&observed.configSha256===req.configSha256)outcome='OWNED_RELEASE_OBSERVED';
 if(current&&last?.kind==='rollback-ack'&&last.release===observed.release&&last.version===observed.version&&
    observed.filesSha256===base.filesSha256&&observed.configSha256===base.configSha256)outcome='OWNED_ROLLBACK_OBSERVED';
 // A matching staged version and hashes are NOT ownership. Make the exact
 // candidate and baseline visible to independent review, with the lock held.
 // Legacy non-phased release attempts keep their original unknown HOLD.
 const unacknowledgedTarget=current&&req.mode==='production'&&req.postActivationPlan&&
    state.checkpointProtocol===2&&base?.kind==='baseline'&&last?.kind==='release-intent'&&
    last.version===observed.version&&canonicalProductionRelease(observed.release)!==canonicalProductionRelease(req.before.release)&&
    observed.filesSha256===req.filesSha256&&observed.configSha256===req.configSha256;
 if(unacknowledgedTarget)outcome='UNACKNOWLEDGED_PHASED_TARGET_OBSERVED';
 const pendingObservation=unacknowledgedTarget?{
  ownershipVerified:false,sourceSha:req.deployedPreviewSha,version:observed.version,
  release:canonicalProductionRelease(observed.release),
  requiredChecks:[...req.postActivationPlan.requiredChecks],
  rollback:{version:base.version,release:base.release,filesSha256:base.filesSha256,configSha256:base.configSha256}
 }:null;
 return {status:'MANUAL_RECONCILIATION_HOLD',outcome,journalSha:record.sha,attempt:state.attempt,requestDigest:state.requestDigest,
  site:req.site,observed:current?{version:observed.version,release:observed.release,filesSha256:observed.filesSha256,configSha256:observed.configSha256}:null,
  ...(pendingObservation?{pendingObservation}:{}),writes:0,canAutoUnlock:false};
}

// A new acknowledged release belongs to the exact hashed request. A
// no-write abort or rollback belongs to the previously active release,
// which must have a complete receipt in the immediate prior idle record.
// Do not attribute old content to the failed attempt's new source.
async function recoveryReceipt({journal,record,req,report,review,reviewSha256}){
 if(report.outcome==='OWNED_RELEASE_OBSERVED'){
  const postActivation=postActivationFromAck(req,record.state.checkpoints,report.observed);
  return {...report.observed,...receiptSource(req),...(postActivation?{postActivation}:{})};
 }
 if(report.outcome==='UNACKNOWLEDGED_PHASED_TARGET_OBSERVED'){
  // Independent authoritative evidence, not an invented release ACK.
  // The review verifier must actually authenticate and verify the original
  // successful create response or Hosting audit record and no in-flight
  // request. No automatic release, rollback, retry or ownership inference.
  const proof=review?.lostAckOwnership;
  if(!report.pendingObservation||proof?.kind!=='APP738_AUTHORITATIVE_RELEASE_CREATE_PROOF_V1'||
     !['ORIGINAL_HOSTING_CREATE_RESPONSE','HOSTING_RELEASE_CREATE_AUDIT','HOSTING_RELEASE_RECORD'].includes(proof.source)||
     proof.release!==report.pendingObservation.release||proof.version!==report.pendingObservation.version||
     proof.attempt!==record.state.attempt||proof.requestDigest!==record.state.requestDigest||
     proof.noInFlightRequestOrRunner!==true||proof.ownerReleaseVerified!==true||
     !DIGEST.test(proof.evidenceSha256||''))
    fail('LOST_ACK_AUTHORITATIVE_OWNERSHIP_REQUIRED');
  const postActivation=makePendingPostActivation({plan:req.postActivationPlan,
   sourceSha:req.deployedPreviewSha,version:report.pendingObservation.version,
   release:report.pendingObservation.release,before:report.pendingObservation.rollback});
  return {...report.observed,...receiptSource(req),postActivation:{...postActivation,
   activationReceiptKind:'AUTHORITATIVE_RECOVERY_WITHOUT_ACK',lostAckOwnershipEvidenceSha256:proof.evidenceSha256,reconciliationReviewSha256:reviewSha256,automaticRollbackAllowed:false}};
 }
 if(!['NO_HOSTING_WRITE_BASELINE_OBSERVED','OWNED_ROLLBACK_OBSERVED'].includes(report.outcome)||
    typeof journal.readPriorIdle!=='function')fail('RECOVERY_SOURCE_UNVERIFIED');
 const prior=await journal.readPriorIdle(record);
 const r=req.site==='soridraw-preview'?prior?.state?.result:prior?.state?.productionResult;
 const canonical=req.site==='soridraw-preview'?canonicalPreviewRelease:canonicalProductionRelease;
 if(prior?.state?.phase!=='idle'||!validRelease(r,req.site)||
    !SHA.test(r.sourceSha||'')||!DIGEST.test(r.evidenceSha256||'')||
    r.version!==req.before.version||canonical(r.release)!==canonical(req.before.release)||
    r.version!==report.observed.version||r.filesSha256!==report.observed.filesSha256||
    r.configSha256!==report.observed.configSha256)fail('RECOVERY_SOURCE_UNVERIFIED');
 if(req.site==='soridraw'&&!SHA.test(r.approvedPreviewHead||''))fail('RECOVERY_SOURCE_UNVERIFIED');
 return {...report.observed,sourceSha:r.sourceSha,evidenceSha256:r.evidenceSha256,
  ...(r.approvedPreviewHead?{approvedPreviewHead:r.approvedPreviewHead}:{})};
}
// Candidate journal-only reconciliation. Real transport hard-HOLD applies;
// no production workflow or CLI calls this. The external review port must
// be independently authenticated at cutover, not an input boolean or timer.
// A missing ACK remains HOLD unless separately authenticated authoritative
// ownership evidence establishes the exact phased release, with no in-flight
// request. Merely matching live bytes cannot unlock the journal.
export async function reconcileHostingJournalCandidate({journal,api,reviewRaw,reviewSha256,approval,verifyIndependentReview}={}){
 if(approval!=='RECONCILE_HOSTING_JOURNAL'||typeof reviewRaw!=='string'||hashRaw(reviewRaw)!==reviewSha256||
    typeof verifyIndependentReview!=='function')fail('RECONCILIATION_APPROVAL_REQUIRED');
 const record=await journal.read(),req=normalizeHostingRequest(record.state.request);
 const authority=async()=>{
  if(req.mode==='production'&&(typeof api?.assertCoordinatedProductionAuthority==='function'||typeof api?.assertCoordinatedProductionReconciliationAuthority==='function')){
   if(typeof api.assertCoordinatedProductionReconciliationAuthority!=='function'||typeof journal.readPriorIdle!=='function')return false;
   return await api.assertCoordinatedProductionReconciliationAuthority(req,await journal.readPriorIdle(record))===true;
  }
  return typeof api?.assertExclusiveReleaseAuthority==='function'&&await api.assertExclusiveReleaseAuthority()===true;
 };
 if(!await authority())fail('LIVE_WRITER_UNVERIFIED');
 const previousPreview=req.site==='soridraw'?preservedPreview({result:record.state.preservedPreviewResult}):null;
 const previousProduction=pendingProduction(record.state);
 if(previousProduction&&req.site==='soridraw')fail('PRODUCTION_POSTCHECK_PENDING');
 const first=inspectPendingHostingOutcome({record,observed:await api.snapshotLive(req.site)});
 if(first.outcome==='UNKNOWN_OR_FOREIGN_HOLD')fail('UNACKNOWLEDGED_OR_FOREIGN_OUTCOME');
 const evidence=JSON.parse(reviewRaw);
 if(evidence.kind!=='APP738_JOURNAL_RECONCILIATION_V1'||evidence.journalSha!==first.journalSha||
    evidence.attempt!==first.attempt||evidence.requestDigest!==first.requestDigest||
    evidence.outcome!==first.outcome||hash(evidence.observed)!==hash(first.observed)||
    await verifyIndependentReview({raw:reviewRaw,sha256:reviewSha256,report:first})!==true)
    fail('INDEPENDENT_TERMINAL_REVIEW_REQUIRED');
 const receipt=await recoveryReceipt({journal,record,req,report:first,review:evidence,reviewSha256});
 // Review must establish no in-flight request/runner and actual feature
 // health for the exact release. Re-read before append; no Firebase writes.
 const again=await journal.read();
 if(again.sha!==record.sha)fail('RECONCILIATION_JOURNAL_DRIFT');
 const second=inspectPendingHostingOutcome({record:again,observed:await api.snapshotLive(req.site)});
 if(hash(first)!==hash(second)||!await authority())fail('RECONCILIATION_LIVE_DRIFT');
 const finalReceipt=await recoveryReceipt({journal,record:again,req,report:second,review:evidence,reviewSha256});
 if(hash(receipt)!==hash(finalReceipt))fail('RECOVERY_SOURCE_DRIFT');
 await journal.compareAppend(record.sha,{schema:1,phase:'idle',lastAttempt:first.attempt,requestDigest:first.requestDigest,
  ...terminalResult(req,finalReceipt,previousPreview,previousProduction),reconciliation:{outcome:first.outcome,reviewSha256,previousJournalSha:record.sha,...(first.outcome==='UNACKNOWLEDGED_PHASED_TARGET_OBSERVED'?{lostAckOwnershipEvidenceSha256:evidence.lostAckOwnership.evidenceSha256}:{})}});
 return {status:'CANDIDATE_JOURNAL_RECONCILED',hostingWrites:0,liveAuthorityVerified:false};
}
const hashRaw=x=>createHash('sha256').update(x).digest('hex');

 // Journal-only completion port; no cloud write. Failed/incomplete checks
 // retain the pending receipt and rollback target.
export async function completeProductionPostcheckCandidate({journal,api,reviewRaw,reviewSha256,approval,verifyIndependentReview}={}){
 if(approval!=='COMPLETE_PRODUCTION_POSTCHECK'||typeof reviewRaw!=='string'||hashRaw(reviewRaw)!==reviewSha256||
    typeof verifyIndependentReview!=='function')fail('POSTCHECK_REVIEW_REQUIRED');
 const start=await journal.read(),r=pendingProduction(start.state);
 if(start.state.phase!=='idle'||!r)fail('POSTCHECK_PENDING_REQUIRED');
 const review=JSON.parse(reviewRaw);
 if(review.kind!=='APP738_POSTCHECK_REVIEW_V1'||review.journalSha!==start.sha||
    review.priorReceiptSha256!==hash(r))fail('POSTCHECK_REVIEW_SCOPE');
 async function inspect(){
  const live=await api.snapshotLive('soridraw');
  if(live.site!=='soridraw'||live.filesSha256!==r.filesSha256||live.configSha256!==r.configSha256)
   fail('POSTCHECK_LIVE_DIGEST_DRIFT');
  return assessPostActivationReceipt(r.postActivation,review.receipt,{version:live.version,release:canonicalProductionRelease(live.release)});
 }
 const result=await inspect();
 if(result.status!=='USER_VALIDATION_PASS')return result;
 if(await verifyIndependentReview({raw:reviewRaw,sha256:reviewSha256,report:result})!==true)
   fail('POSTCHECK_INDEPENDENT_REVIEW_REQUIRED');
 if((await journal.read()).sha!==start.sha||hash(await inspect())!==hash(result))fail('POSTCHECK_LIVE_DRIFT');
 const {postActivation,...productionResult}=r;
 await journal.compareAppend(start.sha,{...start.state,productionResult,postActivationClosure:{
  kind:'APP738_POSTCHECK_VERIFIED_V1',priorReceiptSha256:hash(r),release:r.release,reviewSha256}});
 return result;
}
