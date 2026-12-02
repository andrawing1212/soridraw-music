// One explicitly approved production transaction. No standing authority;
// ordinary auto PREVIEW and old generic writer remain unchanged.
import {createHash} from 'node:crypto';
const SHA=/^[a-f0-9]{40}$/,DIGEST=/^[a-f0-9]{64}$/;
const fail=x=>{throw Error('APP738_PRODUCTION_HOLD_'+x)};
const repo='andrawing1212/soridraw-music';
export const COORDINATION='PAUSED_EXTERNAL_WRITERS_ACCEPT_NONATOMIC_PRODUCTION';
const sha=x=>createHash('sha256').update(x).digest('hex');
const version=(x,site)=>typeof x==='string'&&new RegExp('^sites/'+site+'/versions/[A-Za-z0-9_-]{4,128}$').test(x);
function release(x,site){
 const m=typeof x==='string'&&new RegExp('^sites/'+site+'/(?:channels/live/)?releases/([A-Za-z0-9_-]+)$').exec(x);
 if(!m)fail('RELEASE_SCOPE');return 'sites/'+site+'/releases/'+m[1];
}
// A delegated owner comment is an explicit, one-candidate request, not standing
// production authority. No comment content is interpreted as shell or code.
function productionInputs(env,event){
 if(env.GITHUB_EVENT_NAME==='workflow_dispatch')return event?.inputs;
 if(env.GITHUB_EVENT_NAME!=='issue_comment'||event?.action!=='created'||
    event?.repository?.id!==1188157610||event?.repository?.owner?.id!==268937716||
    event?.sender?.id!==268937716||event?.comment?.user?.id!==268937716||
    event?.comment?.author_association!=='OWNER'||!event?.issue?.pull_request||
    !Number.isSafeInteger(event?.comment?.id)||event.comment.id<=0)
  fail('EXPLICIT_OWNER_COORDINATED_APPROVAL');
 const m=typeof event.comment.body==='string'&&
  /^\/app738-production DEPLOY_PRODUCTION ([a-f0-9]{40}) ([a-f0-9]{64}) ([a-f0-9]{40}) PAUSED_EXTERNAL_WRITERS_ACCEPT_NONATOMIC_PRODUCTION$/.exec(event.comment.body);
 if(!m||m[0]!==event.comment.body)fail('EXPLICIT_OWNER_COORDINATED_APPROVAL');
 return {mode:'production',production_approval:'DEPLOY_PRODUCTION',preview_sha:m[1],
  evidence_sha256:m[2],preview_journal_sha:m[3],preview_coordination:COORDINATION};
}
export function productionContext(env,event,raw){
 const i=productionInputs(env,event);
 if(env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!=='1188157610'||
    env.GITHUB_REPOSITORY_OWNER_ID!=='268937716'||env.GITHUB_ACTOR_ID!=='268937716'||
    env.GITHUB_REF!=='refs/heads/main'||!['workflow_dispatch','issue_comment'].includes(env.GITHUB_EVENT_NAME)||
    env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_WORKFLOW_REF!==repo+'/.github/workflows/app738-hosting-writer.yml@refs/heads/main'||
    !SHA.test(env.GITHUB_WORKFLOW_SHA||'')||env.GITHUB_SHA!==env.GITHUB_WORKFLOW_SHA||
    !SHA.test(env.APP738_PRODUCTION_CONTROLLER_SHA||'')||
    i?.mode!=='production'||i.production_approval!=='DEPLOY_PRODUCTION'||
    i.preview_coordination!==COORDINATION)fail('EXPLICIT_OWNER_COORDINATED_APPROVAL');
 if(!SHA.test(i.preview_sha||'')||!DIGEST.test(i.evidence_sha256||'')||
    !SHA.test(i.preview_journal_sha||'')||typeof raw!=='string'||sha(raw)!==i.evidence_sha256)
  fail('EXACT_APPROVED_EVIDENCE');
 const item=JSON.parse(raw),e=item?.app737Evidence;
 if(item.kind!=='APP738_DIRECT_RELEASE_EVIDENCE_V1'||item.reviewedForActualProductionDeployment!==true||
    item.verifiedByIndependentQa!==true||item.approvedPreviewSha!==i.preview_sha||
    e?.previewSha!==i.preview_sha||!SHA.test(e?.source?.previewSha||'')||
    !SHA.test(item.productionCodeHead||'')||item.productionChangesIncludedOrReviewed!==true||
    item.approvedJournalSha!==i.preview_journal_sha||
    !/^\d+$/.test(String(item.appVersion||''))||!DIGEST.test(item.previewIndexSha256||'')||
    !DIGEST.test(item.previewVersionFileSha256||'')||!DIGEST.test(item.productionIndexSha256||'')||
    !DIGEST.test(item.productionVersionFileSha256||''))fail('EVIDENCE_SCOPE');
 const snapshot=(x,site)=>{
  if(x?.site!==site||!version(x.version,site)||!DIGEST.test(x.filesSha256||'')||!DIGEST.test(x.configSha256||''))fail('HOSTING_PIN');
  return Object.freeze({site,version:x.version,release:release(x.release,site),filesSha256:x.filesSha256,configSha256:x.configSha256});
 };
 return Object.freeze({main:env.GITHUB_WORKFLOW_SHA,controller:env.APP738_PRODUCTION_CONTROLLER_SHA,
  source:i.preview_sha,deployed:e.source.previewSha,productionHead:item.productionCodeHead,journal:i.preview_journal_sha,
  digest:i.evidence_sha256,preview:snapshot(e.hosting?.preview,'soridraw-preview'),
  before:snapshot(e.hosting?.production,'soridraw'),coordination:COORDINATION});
}
export function verifyProductionJournal(ctx,record){
 const r=record?.state?.result,p=ctx.preview;
 if(record?.sha!==ctx.journal||record.state?.schema!==1||record.state.phase!=='idle'||
    r?.sourceSha!==ctx.deployed||!DIGEST.test(r?.evidenceSha256||'')||
    r.version!==p.version||release(r.release,p.site)!==p.release||
    r.filesSha256!==p.filesSha256||r.configSha256!==p.configSha256)fail('PREVIEW_RECEIPT_DRIFT');
 return true;
}
export function matchProductionSnapshot(actual,expected){
 if(actual?.site!==expected.site||actual.version!==expected.version||
    release(actual.release,expected.site)!==expected.release||
    actual.filesSha256!==expected.filesSha256||actual.configSha256!==expected.configSha256)
   fail('LIVE_PIN_DRIFT');
 return true;
}

 // Exact same normalized fingerprint previously compared against the full
 // worker object. The public approval file contains only the four aggregate
 // digests, not individual plain_text hashes (which may represent secrets).
const workerNames=Object.freeze({previewExplore:'soridraw-explore-preview',productionExplore:'soridraw-explore-api',previewMedia:'soridraw-media-preview',productionMedia:'soridraw-media'});
const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).filter(([,v])=>v!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,stable(v)])):x;
export function productionWorkerFingerprint(w){
 return sha(JSON.stringify(stable({name:w.name,activeVersion:w.activeVersion,trafficPercent:w.trafficPercent,
 compatibilityDate:w.compatibilityDate,pinnedBindingsVerified:w.pinnedBindingsVerified,schedulesVerified:w.schedulesVerified,
 hasUnexpectedMigration:w.hasUnexpectedMigration,bindings:[...(w.bindings||[])].sort((a,b)=>a.name.localeCompare(b.name)),
 schedules:[...(w.schedules||[])].sort((a,b)=>a.cron.localeCompare(b.cron))})));
}
export function resolveProductionWorkerEvidence(e,actual){
 const names=Object.keys(workerNames).sort(),keys=x=>Object.keys(x||{}).sort().join(',');
 if(!e||Object.hasOwn(e,'workers')||keys(e.workerFingerprints)!==names.join(',')||keys(actual)!==names.join(','))
  fail('EXACT_WORKER_FINGERPRINT_SET');
 for(const key of names){
  const w=actual[key],pin=e.workerFingerprints[key];
  if(!DIGEST.test(pin||'')||w?.name!==workerNames[key]||w.pinnedBindingsVerified!==true||w.schedulesVerified!==true||w.trafficPercent!==100||w.hasUnexpectedMigration!==false||
     !Array.isArray(w.bindings)||!Array.isArray(w.schedules)||productionWorkerFingerprint(w)!==pin)
   fail('WORKER_PIN_DRIFT_'+key);
 }
 // Use the actual verified metadata for all existing parity gates. Never log it.
 return {...e,workers:structuredClone(actual)};
}
