// Reconcile only the physically acknowledged third PREVIEW release.
 // No Hosting writes, no replay, no generic unlock. The exact pending commit
 // and its full raw ACK remain in append-only history.
import {createHash} from 'node:crypto';
import {normalizeHostingRequest} from './app738-hosting-writer-candidate.mjs';
import {canonicalPreviewRelease} from './app738-first-preview-approval.mjs';
const fail=x=>{throw Error('APP738_RELEASE_ACK_HOLD_'+x);};
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
export const ACK=Object.freeze({
 journal:'40c74a86a416852809818ace5b28073b19f420db',
 attempt:'64b6fd1f-1170-421a-a95b-88a462399bdb',
 requestDigest:'3ec33d4460187af1f7dc50709a2ef1e528d692cd35eeff34015b3853ee542bfd',
 main:'bcb21635b1af4c720ad5f487a1177e7e0edb66e6',
 source:'918c28e54c5afb4d5697d407d6ae7f6b23476cf1',
 run:46301302943,job:141466617357,readOnlyRun:46301435014,
 evidenceSha256:'140f92e0de310b2828fc2b51bebcbfadaa591bdf2c7659427bde8de5da0dc351',
 beforeVersion:'sites/soridraw-preview/versions/5a653e89fb795bf6',
 beforeRelease:'sites/soridraw-preview/channels/live/releases/1795840187623000',
 version:'sites/soridraw-preview/versions/dda1c66ad9acde8a',
 rawRelease:'sites/soridraw-preview/releases/1795980690083000',
 release:'sites/soridraw-preview/channels/live/releases/1795980690083000',
 filesSha256:'3cf712524ee346aedd0b889b50ae9ce0e9b08adec3c44f2fae958c219e183835',
 configSha256:'74c802507c20257c75ce216bdd872131178b3c1248bb9f6673907bf7124b7bb7',
 indexSha:'e7286f39c2d82932ba5c0fde6717919723b448c0fb283bf00e54acff71883264',
 versionFileSha:'f48378d863047bddb4e7df9f91cfb97662d09272a65ccbb142c6673ed8442e81',
});
export function verifyReleaseAckRecord(record){
 const a=ACK,s=record?.state;
 if(record?.sha!==a.journal||s?.schema!==1||s.phase!=='pending'||s.attempt!==a.attempt||
    s.requestDigest!==a.requestDigest||s.checkpointProtocol!==2)fail('JOURNAL_IDENTITY');
 const req=normalizeHostingRequest(s.request);
 if(hash(req)!==a.requestDigest||req.mode!=='preview'||req.site!=='soridraw-preview'||
    req.stageFromBundle!==true||req.sourceSha!==a.source||req.before.version!==a.beforeVersion||
    req.before.release!==a.beforeRelease||req.filesSha256!==a.filesSha256||
    req.configSha256!==a.configSha256||req.evidenceSha256!==a.evidenceSha256)
   fail('REQUEST_IDENTITY');
 const c=s.checkpoints;
 if(!Array.isArray(c)||c.length!==4||c[0]?.kind!=='baseline'||c[0]?.version!==a.beforeVersion||
    c[0]?.release!==a.beforeRelease||c[0]?.filesSha256!==a.filesSha256||c[0]?.configSha256!==a.configSha256||
    c[1]?.kind!=='stage-intent'||c[1]?.version!==a.beforeVersion||
    c[2]?.kind!=='release-intent'||c[2]?.version!==a.version||
    c[3]?.kind!=='release-ack'||c[3]?.version!==a.version||c[3]?.release!==a.rawRelease||
    canonicalPreviewRelease(c[3].release)!==a.release||a.release===a.beforeRelease||a.version===a.beforeVersion)
   fail('EXACT_ACK_RECEIPT_REQUIRED');
 return s;
}
export function verifyReleaseAckRun(run,job,now=Date.now()){
 const a=ACK;
 if(run?.id!==a.run||run.head_sha!==a.main||run.head_branch!=='main'||
    run.path!=='.github/workflows/app738-hosting-writer.yml'||run.event!=='workflow_dispatch'||
    String(run.actor?.id)!=='268937716'||String(run.repository?.id)!=='1188157610'||
    String(run.head_repository?.id)!=='1188157610'||run.run_attempt!==1||
    run.status!=='completed'||run.conclusion!=='failure'||
    job?.id!==a.job||job.run_id!==a.run||job.name!=='writer'||job.status!=='completed'||job.conclusion!=='failure')
   fail('ORIGINAL_RUN_NOT_TERMINAL');
 const step=job.steps?.find(x=>x.name==='Run trusted Hosting-only controller');
 if(step?.status!=='completed'||step.conclusion!=='failure')fail('ORIGINAL_CONTROLLER_FAILURE_UNVERIFIED');
 const end=Math.max(Date.parse(run.updated_at),Date.parse(job.completed_at));
 if(!Number.isFinite(end)||!Number.isFinite(now)||now<end+660000)fail('ORIGINAL_TOKEN_DRAIN');
}
function verifyLive(live){
 const a=ACK;
 if(live?.site!=='soridraw-preview'||live.version!==a.version||
    canonicalPreviewRelease(live.release)!==a.release||
    live.filesSha256!==a.filesSha256||live.configSha256!==a.configSha256)fail('LIVE_RELEASE_DRIFT');
}
export async function reconcileReleaseAck({journal,api,verifyTerminal,verifyRefs,smoke}){
 await verifyRefs();await verifyTerminal();
 const record=await journal.read(),s=verifyReleaseAckRecord(record);
 verifyLive(await api.snapshotLive('soridraw-preview'));
 const before=await api.snapshotVersion(ACK.beforeVersion);
 if(before.site!=='soridraw-preview'||before.version!==ACK.beforeVersion||
    before.filesSha256!==ACK.filesSha256||before.configSha256!==ACK.configSha256)fail('BASELINE_VERSION_DRIFT');
 if(await smoke()!==true)fail('PUBLIC_ARTIFACT_MISMATCH');
 await verifyTerminal();await verifyRefs();verifyReleaseAckRecord(await journal.read());
 verifyLive(await api.snapshotLive('soridraw-preview'));
 const current=await api.live('soridraw-preview');
 if(current.site!=='soridraw-preview'||current.version!==ACK.version||
    canonicalPreviewRelease(current.release)!==ACK.release)fail('FINAL_LIVE_DRIFT');
 const result={version:ACK.version,release:ACK.release,filesSha256:ACK.filesSha256,configSha256:ACK.configSha256,sourceSha:ACK.source,evidenceSha256:ACK.evidenceSha256};
 const receipt={schema:1,phase:'idle',lastAttempt:s.attempt,requestDigest:s.requestDigest,
   checkpoints:s.checkpoints,result,reconciliation:{outcome:'ACKNOWLEDGED_PREVIEW_RELEASE_VERIFIED',previousJournalSha:record.sha,
     failedRun:ACK.run,failedJob:ACK.job,readOnlyRun:ACK.readOnlyRun,hostingWrites:0}};
 const sha=await journal.compareAppend(record.sha,receipt);
 const after=await journal.read();
 if(after.sha!==sha||after.state.phase!=='idle'||after.state.lastAttempt!==s.attempt||
    after.state.reconciliation?.previousJournalSha!==record.sha||
    after.state.result?.version!==ACK.version||after.state.result?.release!==ACK.release||after.state.result?.sourceSha!==ACK.source||after.state.result?.evidenceSha256!==ACK.evidenceSha256)fail('JOURNAL_ACK_UNKNOWN');
 return {status:'ACKNOWLEDGED_PREVIEW_RELEASE_RECONCILED',journalSha:sha,hostingWrites:0,version:ACK.version,release:ACK.release};
}
