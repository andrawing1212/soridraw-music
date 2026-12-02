// Owner-approved, journal-only production recovery. Never call a Hosting
// mutation adapter. Use original approved bytes and exact authenticated
// GitHub run + Firebase release records, not a caller-supplied PASS callback.
import {createHash} from 'node:crypto';
import {normalizeHostingRequest} from './app738-hosting-writer-candidate.mjs';
import {canonicalProductionRelease} from './app738-firebase-hosting-runtime.mjs';
import {COORDINATION,verifyProductionJournal} from './app738-production-policy.mjs';
import {canonicalPreviewRelease} from './app738-first-preview-approval.mjs';
const REPO='andrawing1212/soridraw-music',PATH='.github/workflows/app738-hosting-writer.yml';
const SHA=/^[a-f0-9]{40}$/,DIGEST=/^[a-f0-9]{64}$/;
const fail=x=>{throw Error('APP738_PRODUCTION_RECOVERY_HOLD_'+x)};
const sha=x=>createHash('sha256').update(x).digest('hex'),hash=x=>sha(JSON.stringify(x));
const canonical=x=>canonicalProductionRelease(x);
const owner=268937716;
export function productionRecoveryContext(env,event){
 let i;
 if(env.GITHUB_EVENT_NAME==='workflow_dispatch'){
  const x=event?.inputs;
  if(x?.mode!=='reconcile-production'||x.production_approval!=='RECONCILE_PRODUCTION'||x.preview_coordination!==COORDINATION)
   fail('OWNER_RECOVERY_COMMAND');
  i={pending:x.preview_journal_sha,review:x.evidence_sha256};
 }else{
  if(env.GITHUB_EVENT_NAME!=='issue_comment'||event?.action!=='created'||event?.repository?.id!==1188157610||
     event?.repository?.owner?.id!==owner||event?.sender?.id!==owner||event?.comment?.user?.id!==owner||
     event?.comment?.author_association!=='OWNER'||!event?.issue?.pull_request||
     !Number.isSafeInteger(event?.comment?.id)||event.comment.id<=0)fail('OWNER_RECOVERY_COMMAND');
  const m=typeof event.comment.body==='string'&&/^\/app738-production-recovery RECONCILE_PRODUCTION ([a-f0-9]{40}) ([a-f0-9]{64}) PAUSED_EXTERNAL_WRITERS_ACCEPT_NONATOMIC_PRODUCTION$/.exec(event.comment.body);
  if(!m||m[0]!==event.comment.body)fail('OWNER_RECOVERY_COMMAND');
  i={pending:m[1],review:m[2]};
 }
 if(env.GITHUB_REPOSITORY!==REPO||env.GITHUB_REPOSITORY_ID!=='1188157610'||env.GITHUB_REPOSITORY_OWNER_ID!==String(owner)||
    env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_ACTOR_ID!==String(owner)||env.GITHUB_RUN_ATTEMPT!=='1'||
    env.GITHUB_WORKFLOW_REF!==REPO+'/'+PATH+'@refs/heads/main'||!SHA.test(env.GITHUB_WORKFLOW_SHA||'')||
    env.GITHUB_SHA!==env.GITHUB_WORKFLOW_SHA||!SHA.test(env.APP738_PRODUCTION_CONTROLLER_SHA||'')||
    !/^[1-9][0-9]{0,15}$/.test(env.GITHUB_RUN_ID||'')||!SHA.test(i.pending||'')||!DIGEST.test(i.review||''))
  fail('OWNER_RECOVERY_CONTEXT');
 return Object.freeze({...i,main:env.GITHUB_WORKFLOW_SHA,controller:env.APP738_PRODUCTION_CONTROLLER_SHA,currentRun:env.GITHUB_RUN_ID});
}
export function verifyRecoveryScope({ctx,record,priorIdle,approvedRaw,reviewRaw}){
 const s=record?.state,req=normalizeHostingRequest(s?.request);
 if(record?.sha!==ctx.pending||s?.schema!==1||s.phase!=='pending'||s.checkpointProtocol!==2||
    !req.postActivationPlan||!req.productionRun||req.mode!=='production'||hash(req)!==s.requestDigest||
    req.productionRun.id===ctx.currentRun||!['release-intent','release-ack'].includes(s.checkpoints?.at(-1)?.kind))
   fail('PENDING_SCOPE');
 if(typeof approvedRaw!=='string'||sha(approvedRaw)!==req.evidenceSha256||typeof reviewRaw!=='string'||sha(reviewRaw)!==ctx.review)
   fail('EVIDENCE_HASH');
 const item=JSON.parse(approvedRaw),e=item.app737Evidence,p=e?.hosting?.preview,b=e?.hosting?.production;
 if(item.kind!=='APP738_DIRECT_RELEASE_EVIDENCE_V1'||item.reviewedForActualProductionDeployment!==true||
    item.verifiedByIndependentQa!==true||item.productionChangesIncludedOrReviewed!==true||
    item.approvedPreviewSha!==req.sourceSha||e?.previewSha!==req.sourceSha||e.source?.previewSha!==req.deployedPreviewSha||
    !e.phasedRelease||item.approvedJournalSha!==priorIdle?.sha||p?.site!=='soridraw-preview'||b?.site!=='soridraw'||
    p.filesSha256!==req.filesSha256||b.configSha256!==req.configSha256||
    b.version!==req.before.version||canonical(b.release)!==canonical(req.before.release))
   fail('ORIGINAL_APPROVED_SCOPE');
 const base=s.checkpoints[0];
 if(base?.kind!=='baseline'||base.version!==b.version||canonical(base.release)!==canonical(b.release)||
    base.filesSha256!==b.filesSha256||base.configSha256!==b.configSha256)fail('ROLLBACK_BASELINE_DRIFT');
 const root={journal:item.approvedJournalSha,deployed:req.deployedPreviewSha,preview:{...p,release:canonicalPreviewRelease(p.release).replace('/channels/live','')}};
 verifyProductionJournal(root,priorIdle);
 const review=JSON.parse(reviewRaw);
 if(review.kind!=='APP738_JOURNAL_RECONCILIATION_V1'||review.journalSha!==record.sha||review.attempt!==s.attempt||
    review.requestDigest!==s.requestDigest||review.verifiedByIndependentQa!==true||
    review.noInFlightRequestOrRunner!==true||review.externalWritersPaused!==true||
    !DIGEST.test(review.independentReviewSha256||'')||!DIGEST.test(review.hostingReleaseEvidenceSha256||''))
   fail('EXACT_INDEPENDENT_REVIEW');
 return {req,root,review,record,reviewSha256:ctx.review,priorIdleSha:priorIdle.sha};
}
export function verifyOriginalProductionRun(scope,run){
 const pin=scope.req.productionRun;
 if(String(run?.id)!==pin.id||run?.head_sha!==pin.workflowSha||run?.head_branch!=='main'||
    run?.repository?.id!==1188157610||run?.head_repository?.id!==1188157610||
    run?.actor?.id!==owner||run?.triggering_actor?.id!==owner||run?.run_attempt!==1||
    run?.path!==PATH||run?.event!==pin.event||run?.status!=='completed'||typeof run.conclusion!=='string'||!run.conclusion||
    !Number.isFinite(Date.parse(run.created_at))||!Number.isFinite(Date.parse(run.updated_at))||
    Date.parse(run.updated_at)<Date.parse(run.created_at))fail('ORIGINAL_RUN_NOT_TERMINAL');
 return {id:pin.id,workflowSha:pin.workflowSha,event:pin.event,createdAt:run.created_at,completedAt:run.updated_at,conclusion:run.conclusion};
}
// Provider GET proves the exact release resource, creator and attempt
// marker; original-run completion and independent review remain required.
// A publicly visible marker is not a secret or technical writer exclusion.
export function verifyRecoveryReleaseEvidence(scope,report,row,run){
 const {req,record,review}=scope;
 const original=verifyOriginalProductionRun(scope,run);
 const s=record.state,expected='APP738 direct PREVIEW '+req.deployedPreviewSha+' rollback='+req.before.version.split('/').pop()+
  ' attempt='+s.attempt+' request='+s.requestDigest+' run='+req.productionRun.id;
 if(report.journalSha!==record.sha||report.attempt!==s.attempt||report.requestDigest!==s.requestDigest||
    !['OWNED_RELEASE_OBSERVED','UNACKNOWLEDGED_PHASED_TARGET_OBSERVED'].includes(report.outcome)||
    row?.release!==canonical(report.observed?.release)||row?.version!==report.observed.version||
    row?.message!==expected||row?.releaseUserEmail!=='soridraw-hosting-writer@soridraw.iam.gserviceaccount.com'||
    !Number.isFinite(Date.parse(row.releaseTime))||Date.parse(row.releaseTime)<Date.parse(original.createdAt)||
    Date.parse(row.releaseTime)>Date.parse(original.completedAt))fail('AUTHORITATIVE_RELEASE_RECORD');
 const proof=hash({kind:'APP738_HOSTING_RELEASE_RECORD_V1',original,release:row.release,version:row.version,
  message:row.message,releaseTime:row.releaseTime,releaseUserEmail:row.releaseUserEmail});
 if(proof!==review.hostingReleaseEvidenceSha256)fail('REVIEWED_PROVIDER_EVIDENCE_DRIFT');
 if(report.outcome==='UNACKNOWLEDGED_PHASED_TARGET_OBSERVED'&&
    (review.lostAckOwnership?.source!=='HOSTING_RELEASE_RECORD'||review.lostAckOwnership?.evidenceSha256!==proof))
   fail('LOST_ACK_PROVIDER_PROOF_REQUIRED');
 return true;
}
// The only adapter exposed to the operational recovery coordinator is GET
// plus exact original-journal authority. No clone/release/rollback methods.
export function scopedProductionRecoveryReader(viewer,scope){
 return Object.freeze({
  snapshotLive:site=>{if(site!=='soridraw')fail('RECOVERY_SITE');return viewer.snapshotLive(site);},
  readProductionReleaseRecord:name=>viewer.readProductionReleaseRecord(name),
  assertCoordinatedProductionReconciliationAuthority:(req,prior)=>{
   verifyProductionJournal(scope.root,prior);
   return prior.sha===scope.priorIdleSha&&hash(req)===scope.record.state.requestDigest;
  }
 });
}
