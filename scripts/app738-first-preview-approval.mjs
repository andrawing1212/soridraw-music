// Explicit first PREVIEW request; all values are treated as data.
const SHA=/^[a-f0-9]{40}$/,DIGEST=/^[a-f0-9]{64}$/;
const REPO='andrawing1212/soridraw-music';
export const PREVIEW_COORDINATION='PAUSED_EXTERNAL_WRITERS_ACCEPT_NONATOMIC_PREVIEW';
const fail=x=>{throw Error('APP738_FIRST_PREVIEW_HOLD_'+x)};
// Firebase POST releases.create returns a site-scoped name, whereas GET
// channels/live returns the live-channel name for the same release ID.
// Only these exact PREVIEW names are equivalent; other channels/sites fail.
export function canonicalPreviewRelease(name){
 const match=typeof name==='string'&&/^sites\/soridraw-preview\/(?:channels\/live\/)?releases\/([A-Za-z0-9_-]+)$/.exec(name);
 if(!match)fail('PREVIEW_RELEASE_NAME');
 return 'sites/soridraw-preview/channels/live/releases/'+match[1];
}
export function firstPreviewApproval(env=process.env){
 if(env.GITHUB_REPOSITORY!==REPO||env.GITHUB_REPOSITORY_ID!=='1188157610'||env.GITHUB_REPOSITORY_OWNER_ID!=='268937716'||
    env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_WORKFLOW_REF!==REPO+'/.github/workflows/app738-hosting-writer.yml@refs/heads/main'||
    env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_ACTOR_ID!=='268937716'||env.GITHUB_RUN_ATTEMPT!=='1'||
    env.APP738_FIRST_MODE!=='first-preview'||env.APP738_FIRST_APPROVAL!=='DEPLOY_FIRST_PREVIEW_AND_ROLLBACK_IF_FAILED'||
    !SHA.test(env.GITHUB_WORKFLOW_SHA||'')||env.GITHUB_SHA!==env.GITHUB_WORKFLOW_SHA)fail('CONTEXT');
 if(env.APP738_FIRST_COORDINATION!==PREVIEW_COORDINATION)fail('COORDINATION_AND_RESIDUAL_RISK_APPROVAL_REQUIRED');
 const x={coordination:PREVIEW_COORDINATION,main:env.GITHUB_WORKFLOW_SHA,source:env.APP738_FIRST_SOURCE,run:env.APP738_FIRST_RUN,
  digest:env.APP738_FIRST_DIGEST,journal:env.APP738_FIRST_JOURNAL,
  before:{version:env.APP738_FIRST_BASE_VERSION,release:env.APP738_FIRST_BASE_RELEASE}};
 if(!SHA.test(x.source||'')||!SHA.test(x.journal||'')||!DIGEST.test(x.digest||'')||!/^[1-9][0-9]{0,15}$/.test(x.run||'')||
    !/^sites\/soridraw-preview\/versions\/[A-Za-z0-9_-]{4,128}$/.test(x.before.version||'')||
    !/^sites\/soridraw-preview\/(?:channels\/live\/)?releases\/[A-Za-z0-9_-]+$/.test(x.before.release||''))fail('PIN_REQUIRED');
 x.before.release=canonicalPreviewRelease(x.before.release);
 return Object.freeze({...x,before:Object.freeze(x.before)});
}
export async function verifyFirstPreviewRun(x,read){
 const run=await read('/actions/runs/'+x.run);
 if(String(run.id)!==x.run||run.head_sha!==x.source||run.head_branch!=='preview'||String(run.head_repository?.id)!=='1188157610'||
    String(run.repository?.id)!=='1188157610'||run.path!=='.github/workflows/app738-preview-artifact.yml'||
    run.event!=='workflow_dispatch'||String(run.actor?.id)!=='268937716'||run.run_attempt!==1||run.status!=='completed'||run.conclusion!=='success')
   fail('BUILD_PROVENANCE');
}
export async function verifyFirstPreviewRefs(x,read){
 for(const [ref,sha] of [['preview',x.source],['hosting-release-journal',x.journal],['main',x.main]]){
  const data=await read('/git/ref/heads/'+ref);
  if(data.ref!=='refs/heads/'+ref||data.object?.type!=='commit'||data.object.sha!==sha)fail('REF_DRIFT_'+ref);
 }
}
