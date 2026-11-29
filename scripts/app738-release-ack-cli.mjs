// Fixed one-time journal-only recovery. No Hosting write adapter is reachable.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createApp738HostingApi} from './app738-firebase-hosting-runtime.mjs';
import {createHostingJournal} from './app738-hosting-writer-candidate.mjs';
import {ACK,verifyReleaseAckRun,verifyReleaseAckRecord,reconcileReleaseAck} from './app738-release-ack-reconciliation.mjs';
const e=process.env,repo='andrawing1212/soridraw-music';
const fail=x=>{throw Error('APP738_STAGE_ACK_HOLD_'+x);};
const git=(...a)=>execFileSync('git',a,{encoding:'utf8',timeout:20000,stdio:['ignore','pipe','pipe']}).trim();
const remote=b=>git('ls-remote','--exit-code','origin','refs/heads/'+b).split(/\s+/)[0];
function context(){
 if(e.GITHUB_REPOSITORY!==repo||e.GITHUB_REPOSITORY_ID!=='1188157610'||e.GITHUB_REPOSITORY_OWNER_ID!=='268937716'||
    e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_WORKFLOW_REF!==repo+'/.github/workflows/app738-hosting-writer.yml@refs/heads/main'||
    e.GITHUB_ACTOR_ID!=='268937716'||e.GITHUB_EVENT_NAME!=='workflow_dispatch'||e.GITHUB_RUN_ATTEMPT!=='1'||
    e.APP738_FIRST_MODE!=='reconcile-first-preview-release'||e.APP738_FIRST_APPROVAL!=='RECONCILE_ACKNOWLEDGED_PREVIEW_46301302943'||
    e.APP738_FIRST_COORDINATION!=='PAUSED_EXTERNAL_WRITERS_ACCEPT_NONATOMIC_PREVIEW'||
    !/^[a-f0-9]{40}$/.test(e.GITHUB_WORKFLOW_SHA||'')||e.GITHUB_SHA!==e.GITHUB_WORKFLOW_SHA)fail('CONTEXT');
}
async function refs(){
 if(git('rev-parse','HEAD')!==e.GITHUB_WORKFLOW_SHA||remote('main')!==e.GITHUB_WORKFLOW_SHA||
    remote('preview')!==ACK.source||remote('hosting-release-journal')!==ACK.journal)fail('REF_DRIFT');
}
async function read(path){
 if(!e.GH_REF_TOKEN)fail('REF_TOKEN');
 const r=await fetch('https://api.github.com/repos/'+repo+path,{headers:{Authorization:'Bearer '+e.GH_REF_TOKEN,Accept:'application/vnd.github+json','Cache-Control':'no-cache'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
 if(!r.ok)fail('GITHUB_HTTP_'+r.status);return r.json();
}
async function terminal(){
 const [run,job]=await Promise.all([read('/actions/runs/'+ACK.run),read('/actions/jobs/'+ACK.job)]);
 verifyReleaseAckRun(run,job);
}
async function smoke(){
 for(const host of ['https://preview.soridraw.com','https://soridraw-preview.web.app']){
  for(const [path,expected] of [['/',ACK.indexSha],['/index.html',ACK.indexSha],['/app-version.json',ACK.versionFileSha]]){
   const r=await fetch(host+path+'?app738_ack='+Date.now(),{headers:{'Cache-Control':'no-cache'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
   if(!r.ok||createHash('sha256').update(Buffer.from(await r.arrayBuffer())).digest('hex')!==expected)return false;
  }
 }
 return true;
}
async function main(){
 context();await refs();await terminal();
 const mode=process.argv[2];
 if(mode==='check'){
   const journal=createHostingJournal({cwd:process.cwd()});
   verifyReleaseAckRecord(journal.read());
   console.log('APP738_RELEASE_ACK_PREAUTH=PASS');return;
 }
 if(mode!=='reconcile'||!e.HOSTING_JOURNAL_APP_TOKEN)fail('MODE_OR_TOKEN');
 const api=createApp738HostingApi(e.FIREBASE_ACCESS_TOKEN||'');
 const journal=createHostingJournal({cwd:process.cwd(),pushToken:e.HOSTING_JOURNAL_APP_TOKEN});
 console.log(JSON.stringify(await reconcileReleaseAck({journal,api,verifyTerminal:terminal,verifyRefs:refs,smoke})));
}
main().catch(e=>{console.error(String(e.message||e).replace(/Bearer \S+/g,'Bearer [REDACTED]'));process.exitCode=2;});
