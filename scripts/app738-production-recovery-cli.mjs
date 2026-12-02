// Immutable owner recovery entrypoint. No Hosting POST/PATCH is reachable.
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createApp738HostingApi} from './app738-firebase-hosting-runtime.mjs';
import {createHostingJournal,reconcileHostingJournalCandidate} from './app738-hosting-writer-candidate.mjs';
import {productionRecoveryContext,verifyRecoveryScope,verifyOriginalProductionRun,verifyRecoveryReleaseEvidence,scopedProductionRecoveryReader} from './app738-production-recovery-policy.mjs';
const env=process.env,fail=x=>{throw Error('APP738_PRODUCTION_RECOVERY_CLI_HOLD_'+x)};
const git=(...a)=>execFileSync('git',a,{encoding:'utf8',timeout:20000,stdio:['ignore','pipe','pipe']}).trim();
const ref=b=>git('ls-remote','--exit-code','origin','refs/heads/'+b).split(/\s+/)[0];
const show=(sha,path)=>execFileSync('git',['show',sha+':'+path],{encoding:'utf8',timeout:20000,stdio:['ignore','pipe','pipe']});
async function getRun(id){
 if(!env.GH_REF_TOKEN||!/^[1-9][0-9]{0,15}$/.test(id))fail('RUN_READ_TOKEN');
 const res=await fetch('https://api.github.com/repos/andrawing1212/soridraw-music/actions/runs/'+id,{
  headers:{Authorization:'Bearer '+env.GH_REF_TOKEN,Accept:'application/vnd.github+json','Cache-Control':'no-cache'},
  redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
 if(!res.ok)fail('RUN_HTTP_'+res.status);return res.json();
}
async function main(){
 const mode=process.argv[2],event=JSON.parse(readFileSync(env.GITHUB_EVENT_PATH,'utf8'));
 const ctx=productionRecoveryContext(env,event);
 function refs(){
  if(git('rev-parse','HEAD')!==ctx.controller||ref('main')!==ctx.main||
     ref('hosting-release-journal')!==ctx.pending)fail('REF_DRIFT');
 }
 refs();
 git('fetch','--no-tags','origin',ctx.main);
 const raw=show(ctx.main,'DOCS/APP738_APPROVED_PRODUCTION_RECOVERY.json');
 const journal=createHostingJournal({cwd:process.cwd(),...(mode==='reconcile'?{pushToken:env.HOSTING_JOURNAL_APP_TOKEN}:{})});
 const record=journal.read(),priorIdle=journal.readPriorIdle(record);
 const original=record.state.request?.productionRun;
 if(!/^[a-f0-9]{40}$/.test(original?.workflowSha||''))fail('ORIGINAL_RUN_SOURCE');
 git('fetch','--no-tags','origin',original.workflowSha);
 const approvedRaw=show(original.workflowSha,'DOCS/APP738_APPROVED_DIRECT_RELEASE_EVIDENCE.json');
 const scope=verifyRecoveryScope({ctx,record,priorIdle,approvedRaw,reviewRaw:raw});
 verifyOriginalProductionRun(scope,await getRun(scope.req.productionRun.id));
 refs();
 if(mode==='check'){console.log('APP738_PRODUCTION_RECOVERY_PREAUTH=PASS; NO_CLOUD_WRITE');return;}
 if(mode!=='reconcile'||!env.FIREBASE_ACCESS_TOKEN||!env.HOSTING_JOURNAL_APP_TOKEN)fail('MODE_OR_TOKEN');
 const api=scopedProductionRecoveryReader(createApp738HostingApi(env.FIREBASE_ACCESS_TOKEN),scope);
 const result=await reconcileHostingJournalCandidate({journal,api,reviewRaw:raw,reviewSha256:ctx.review,
  approval:'RECONCILE_HOSTING_JOURNAL',async verifyIndependentReview({raw:reviewRaw,sha256,report}){
   refs();
   if(reviewRaw!==raw||sha256!==ctx.review)fail('REVIEW_DRIFT');
   const [row,run]=await Promise.all([api.readProductionReleaseRecord(report.observed.release),getRun(scope.req.productionRun.id)]);
   const ok=verifyRecoveryReleaseEvidence(scope,report,row,run);
   refs();return ok;
  }});
 console.log(JSON.stringify(result));
}
main().catch(e=>{console.error(String(e.message||e).replace(/Bearer \S+/g,'Bearer [REDACTED]'));process.exitCode=2;});
