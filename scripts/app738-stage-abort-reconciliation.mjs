// One-time reconciliation for the second PREVIEW attempt that stopped during
// version staging. No release-intent was durably acknowledged. No Hosting
// mutation or draft cleanup; preserve the complete pending receipt as parent.
import {createHash} from 'node:crypto';
import {normalizeHostingRequest} from './app738-hosting-writer-candidate.mjs';
const fail=x=>{throw Error('APP738_STAGE_ABORT_HOLD_'+x);};
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
export const ABORT=Object.freeze({
 journal:'5418267ad2cdd15c09d5451b8bf97440867b2d39',
 attempt:'ba1ff555-1ab3-42df-9380-5fdbae587c17',
 requestDigest:'21d11d85053a2f14a193c8f73035eef7be34df1642b88103b2c41042599c974e',
 main:'3ac5782e65851e9ab45163ce722d4ca8adeee809',
 source:'918c28e54c5afb4d5697d407d6ae7f6b23476cf1',
 build:46296419915,run:46299836538,job:141461990268,readOnlyRun:46300028311,
 version:'sites/soridraw-preview/versions/5a653e89fb795bf6',
 release:'sites/soridraw-preview/channels/live/releases/1795840187623000',
 filesSha256:'3cf712524ee346aedd0b889b50ae9ce0e9b08adec3c44f2fae958c219e183835',
 configSha256:'74c802507c20257c75ce216bdd872131178b3c1248bb9f6673907bf7124b7bb7',
});
export function verifyStageAbortRecord(record){
 const a=ABORT,s=record?.state;
 if(record?.sha!==a.journal||s?.schema!==1||s.phase!=='pending'||s.attempt!==a.attempt||
    s.requestDigest!==a.requestDigest||s.checkpointProtocol!==2)fail('JOURNAL_IDENTITY');
 const req=normalizeHostingRequest(s.request);
 if(hash(req)!==a.requestDigest||req.mode!=='preview'||req.site!=='soridraw-preview'||
    req.stageFromBundle!==true||req.sourceSha!==a.source||req.before.version!==a.version||req.before.release!==a.release)
   fail('REQUEST_IDENTITY');
 const c=s.checkpoints;
 if(!Array.isArray(c)||c.length!==2||c[0]?.kind!=='baseline'||c[0]?.version!==a.version||
    c[0]?.release!==a.release||c[0]?.filesSha256!==a.filesSha256||c[0]?.configSha256!==a.configSha256||
    c[1]?.kind!=='stage-intent'||c[1]?.version!==a.version)fail('STAGE_ONLY_RECEIPT_REQUIRED');
 return s;
}
export function verifyStageAbortRun(run,job,now=Date.now()){
 const a=ABORT;
 if(run?.id!==a.run||run.head_sha!==a.main||run.head_branch!=='main'||
    run.path!=='.github/workflows/app738-hosting-writer.yml'||run.event!=='workflow_dispatch'||
    String(run.actor?.id)!=='268937716'||String(run.repository?.id)!=='1188157610'||
    String(run.head_repository?.id)!=='1188157610'||run.run_attempt!==1||
    run.status!=='completed'||run.conclusion!=='failure'||
    job?.id!==a.job||job.run_id!==a.run||job.name!=='writer'||job.status!=='completed'||job.conclusion!=='failure')
   fail('ORIGINAL_RUN_NOT_TERMINAL');
 const step=job.steps?.find(x=>x.name==='Run trusted Hosting-only controller');
 if(step?.status!=='completed'||step.conclusion!=='failure')fail('ORIGINAL_STAGE_FAILURE_UNVERIFIED');
 // The original exact writer's 600s token must have drained. No time-only unlock.
 const end=Math.max(Date.parse(run.updated_at),Date.parse(job.completed_at));
 if(!Number.isFinite(end)||!Number.isFinite(now)||now<end+660000)fail('ORIGINAL_TOKEN_DRAIN');
}
export function verifyStageAbortLive(live){
 const a=ABORT;
 if(live?.site!=='soridraw-preview'||live.version!==a.version||live.release!==a.release||
    live.filesSha256!==a.filesSha256||live.configSha256!==a.configSha256)fail('LIVE_BASELINE_DRIFT');
}
export async function reconcileStageAbort({journal,api,verifyTerminal,verifyRefs}){
 await verifyRefs();await verifyTerminal();
 const record=await journal.read(),s=verifyStageAbortRecord(record);
 const first=await api.snapshotLive('soridraw-preview');verifyStageAbortLive(first);
 await verifyTerminal();await verifyRefs();verifyStageAbortRecord(await journal.read());
 const current=await api.live('soridraw-preview');
 if(current.site!=='soridraw-preview'||current.version!==ABORT.version||current.release!==ABORT.release)
   fail('FINAL_LIVE_DRIFT');
 const result={version:ABORT.version,release:ABORT.release,filesSha256:ABORT.filesSha256,configSha256:ABORT.configSha256};
 const receipt={schema:1,phase:'idle',lastAttempt:s.attempt,requestDigest:s.requestDigest,
   checkpoints:s.checkpoints,result,reconciliation:{outcome:'FAILED_STAGE_ONLY_BASELINE_RETAINED',previousJournalSha:record.sha,
     failedRun:ABORT.run,failedJob:ABORT.job,readOnlyRun:ABORT.readOnlyRun,hostingWrites:0}};
 const sha=await journal.compareAppend(record.sha,receipt);
 const after=await journal.read();
 if(after.sha!==sha||after.state.phase!=='idle'||after.state.lastAttempt!==s.attempt||
    after.state.reconciliation?.previousJournalSha!==record.sha)fail('JOURNAL_ACK_UNKNOWN');
 return {status:'FAILED_STAGE_RECONCILED',journalSha:sha,hostingWrites:0,abandonedDraftRetained:true};
}
