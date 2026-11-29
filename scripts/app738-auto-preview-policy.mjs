// Standing PREVIEW coordination is deliberately separate from one-shot consent.
// No approval is inferred from a build, a prior successful release or a token.
import {canonicalPreviewRelease,PREVIEW_COORDINATION} from './app738-first-preview-approval.mjs';
const REPO='andrawing1212/soridraw-music',SITE='soridraw-preview';
const SHA=/^[a-f0-9]{40}$/,HASH=/^[a-f0-9]{64}$/,ID=/^[1-9][0-9]{0,15}$/;
const VERSION=/^sites\/soridraw-preview\/versions\/[A-Za-z0-9_-]{4,128}$/;
const fail=x=>{throw Error('APP738_AUTO_PREVIEW_HOLD_'+x);};
export const STANDING_COORDINATION='STANDING_PREVIEW_CONTROLLER_ONLY_ACCEPT_NONATOMIC_RACE';
// One physical rollback drill, pinned to the previously verified identical
// artifact and exact active receipt. No arbitrary historical target or replay.
export const DRILL=Object.freeze({
 source:'918c28e54c5afb4d5697d407d6ae7f6b23476cf1',
 run:'46305360677',artifact:15326689746,
 zipDigest:'sha256:69d3bf7f82c179de446e19f9284ced67ac3944e4881dcc7d792168018088cfdd',
 bundleDigest:'140f92e0de310b2828fc2b51bebcbfadaa591bdf2c7659427bde8de5da0dc351',
 journal:'d7837f218b28bbd98d687fa23d0bdc6071b5e250',
 version:'sites/soridraw-preview/versions/35304be2b8ce412c',
 release:'sites/soridraw-preview/channels/live/releases/1795983372324000',
 filesSha256:'3cf712524ee346aedd0b889b50ae9ce0e9b08adec3c44f2fae958c219e183835',
 configSha256:'74c802507c20257c75ce216bdd872131178b3c1248bb9f6673907bf7124b7bb7'
});
export function autoPreviewContext(env,event){
 if(env.APP738_AUTO_PREVIEW_COORDINATION!==STANDING_COORDINATION)fail('STANDING_COORDINATION_REQUIRED');
 if(env.GITHUB_REPOSITORY!==REPO||env.GITHUB_REPOSITORY_ID!=='1188157610'||env.GITHUB_REPOSITORY_OWNER_ID!=='268937716'||
    env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_WORKFLOW_REF!==REPO+'/.github/workflows/app738-hosting-writer.yml@refs/heads/main'||
    !['workflow_run','workflow_dispatch'].includes(env.GITHUB_EVENT_NAME)||env.GITHUB_RUN_ATTEMPT!=='1'||
    !SHA.test(env.GITHUB_WORKFLOW_SHA||'')||env.GITHUB_WORKFLOW_SHA!==env.GITHUB_SHA||
    !SHA.test(env.APP738_CONTROLLER_SHA||''))fail('CALLER_CONTEXT');
 if(env.GITHUB_EVENT_NAME==='workflow_dispatch'){
  if(env.GITHUB_ACTOR_ID!=='268937716'||event?.inputs?.mode!=='preview-rollback-drill')fail('DRILL_OWNER_MODE');
  return Object.freeze({main:env.GITHUB_WORKFLOW_SHA,controller:env.APP738_CONTROLLER_SHA,
    source:DRILL.source,run:DRILL.run,event:'workflow_dispatch',rollbackDrill:true});
 }
 const r=event?.workflow_run;
 if(!r||!ID.test(String(r.id))||!SHA.test(r.head_sha||'')||
    r.head_branch!=='preview'||String(r.head_repository?.id)!=='1188157610'||
    String(r.repository?.id)!=='1188157610'||r.path!=='.github/workflows/app738-preview-artifact.yml'||
    !['push','workflow_dispatch'].includes(r.event)||
    r.event==='workflow_dispatch'&&String(r.actor?.id)!=='268937716'||
    r.run_attempt!==1||r.status!=='completed'||r.conclusion!=='success')fail('BUILD_EVENT_PROVENANCE');
 return Object.freeze({main:env.GITHUB_WORKFLOW_SHA,controller:env.APP738_CONTROLLER_SHA,source:r.head_sha,run:String(r.id),event:r.event});
}
export function verifyAutoPreviewRun(ctx,r){
 if(String(r?.id)!==ctx.run||r.head_sha!==ctx.source||r.head_branch!=='preview'||
    String(r.head_repository?.id)!=='1188157610'||String(r.repository?.id)!=='1188157610'||
    r.path!=='.github/workflows/app738-preview-artifact.yml'||r.event!==ctx.event||
    r.event==='workflow_dispatch'&&String(r.actor?.id)!=='268937716'||
    r.run_attempt!==1||r.status!=='completed'||r.conclusion!=='success')fail('BUILD_API_PROVENANCE');
}
export function verifyAutoPreviewArtifact(ctx,list){
 const name='preview-bundle-'+ctx.source+'-1';
 if(list?.total_count!==1||!Array.isArray(list.artifacts)||list.artifacts.length!==1)fail('ARTIFACT_COUNT');
 const a=list.artifacts[0];
 if(a.name!==name||a.expired!==false||!ID.test(String(a.id))||
    !Number.isSafeInteger(a.size_in_bytes)||a.size_in_bytes<1||a.size_in_bytes>260*1024*1024||
    String(a.workflow_run?.id)!==ctx.run||a.workflow_run?.head_sha!==ctx.source||
    String(a.workflow_run?.repository_id)!=='1188157610'||String(a.workflow_run?.head_repository_id)!=='1188157610')fail('ARTIFACT_PROVENANCE');
 if(!Number.isSafeInteger(a.id)||typeof a.digest!=='string'||!/^sha256:[a-f0-9]{64}$/.test(a.digest))fail('ARTIFACT_DIGEST_REQUIRED');
 if(ctx.rollbackDrill&&(a.id!==DRILL.artifact||a.digest!==DRILL.zipDigest))fail('DRILL_ARTIFACT_DRIFT');
 return Object.freeze({id:a.id,digest:a.digest,size:a.size_in_bytes});
}
export function autoPreviewRequest({ctx,record,bundleDigest,live}){
 if(!HASH.test(bundleDigest||'')||!SHA.test(record?.sha||'')||record.state?.schema!==1||record.state.phase!=='idle')fail('IDLE_JOURNAL_REQUIRED');
 const r=record.state.result;
 if(!r||!VERSION.test(r.version||'')||!HASH.test(r.filesSha256||'')||!HASH.test(r.configSha256||''))fail('VERIFIED_BASELINE_RECEIPT_REQUIRED');
 const release=canonicalPreviewRelease(r.release);
 if(ctx.rollbackDrill&&(record.sha!==DRILL.journal||bundleDigest!==DRILL.bundleDigest||
    r.version!==DRILL.version||release!==DRILL.release||r.sourceSha!==DRILL.source||
    r.evidenceSha256!==DRILL.bundleDigest||r.filesSha256!==DRILL.filesSha256||r.configSha256!==DRILL.configSha256))fail('DRILL_RECEIPT_DRIFT_OR_ALREADY_RUN');
 if(live&&(live.site!==SITE||live.version!==r.version||canonicalPreviewRelease(live.release)!==release||
    live.filesSha256!==r.filesSha256||live.configSha256!==r.configSha256))fail('LIVE_BASELINE_RECEIPT_DRIFT');
 return Object.freeze({...ctx,coordination:PREVIEW_COORDINATION,journal:record.sha,digest:bundleDigest,
    before:Object.freeze({version:r.version,release}),baselineFiles:r.filesSha256,baselineConfig:r.configSha256});
}
export function validatedAutoPreviewApproval({env,event,approved}){
 const ctx=autoPreviewContext(env,event);
 if(!approved||approved.main!==ctx.main||approved.controller!==ctx.controller||approved.source!==ctx.source||approved.run!==ctx.run||
    approved.event!==ctx.event||approved.rollbackDrill!==ctx.rollbackDrill||approved.coordination!==PREVIEW_COORDINATION||
    !SHA.test(approved.journal||'')||!HASH.test(approved.digest||'')||!HASH.test(approved.baselineFiles||'')||!HASH.test(approved.baselineConfig||'')||
    !VERSION.test(approved.before?.version||'')||canonicalPreviewRelease(approved.before?.release)!==approved.before.release)fail('APPROVAL_PIN_REQUIRED');
 if(ctx.rollbackDrill&&(approved.journal!==DRILL.journal||approved.digest!==DRILL.bundleDigest||
    approved.before.version!==DRILL.version||approved.before.release!==DRILL.release||
    approved.baselineFiles!==DRILL.filesSha256||approved.baselineConfig!==DRILL.configSha256))fail('DRILL_APPROVAL_DRIFT');
 return Object.freeze({...approved,before:Object.freeze({...approved.before})});
}
