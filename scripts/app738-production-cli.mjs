// Immutable trusted production controller. Only the explicitly approved
// evidence file is read from the caller commit; no caller code is executed.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {productionContext,verifyProductionJournal,matchProductionSnapshot,resolveProductionWorkerEvidence} from './app738-production-policy.mjs';
import {createApp738HostingApi,createApp738CoordinatedProductionApi} from './app738-firebase-hosting-runtime.mjs';
import {createHostingJournal,runCommonHostingCandidate} from './app738-hosting-writer-candidate.mjs';
import {verifyApp738GitSourcePin,verifyApp738ReleaseGate,inspectApp738Live} from './app738-production-hosting-transaction.mjs';
import {readWorker} from './app728-direct-preflight.mjs';
const env=process.env,sha=x=>createHash('sha256').update(x).digest('hex');
const fail=x=>{throw Error('APP738_PRODUCTION_CLI_HOLD_'+x)};
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',timeout:20000,stdio:['ignore','pipe','pipe']}).trim();
const ref=name=>git('ls-remote','--exit-code','origin','refs/heads/'+name).split(/\s+/)[0];
const workers={previewExplore:'soridraw-explore-preview',productionExplore:'soridraw-explore-api',previewMedia:'soridraw-media-preview',productionMedia:'soridraw-media'};
function refs(ctx){
 if(git('rev-parse','HEAD')!==ctx.controller||ref('main')!==ctx.main||
    ref('preview')!==ctx.source||ref('production')!==ctx.productionHead)fail('REF_DRIFT');
}
async function verifyWorkers(e){
 if(!env.CLOUDFLARE_API_TOKEN)fail('WORKER_READ_CREDENTIAL_REQUIRED');
 const actual=Object.fromEntries(await Promise.all(Object.entries(workers).map(async ([key,name])=>[key,await readWorker(name,env.CLOUDFLARE_API_TOKEN)])));
 return resolveProductionWorkerEvidence(e,actual);
}
const previewHosts=['https://preview.soridraw.com','https://soridraw-preview.web.app'];
const prodHosts=['https://soridraw.com','https://soridraw.web.app'];
async function smoke(hosts,indexSha,versionSha,version){
 for(let n=0;n<5;n++){
  try{
   const ok=await Promise.all(hosts.map(async host=>{
    const opt={headers:{'Cache-Control':'no-cache'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)};
    const [a,b]=await Promise.all([fetch(host+'/?app738='+Date.now(),opt),fetch(host+'/app-version.json?app738='+Date.now(),opt)]);
    if(a.status!==200||b.status!==200)return false;
    const index=Buffer.from(await a.arrayBuffer()),v=Buffer.from(await b.arrayBuffer());
    return sha(index)===indexSha&&sha(v)===versionSha&&(version===undefined||String(JSON.parse(v.toString('utf8')).version)===String(version));
   }));
   if(ok.every(Boolean))return true;
  }catch{}
  await new Promise(r=>setTimeout(r,2000));
 }
 return false;
}
async function main(){
 const mode=process.argv[2],event=JSON.parse(readFileSync(env.GITHUB_EVENT_PATH,'utf8'));
 if(!/^[a-f0-9]{40}$/.test(env.GITHUB_WORKFLOW_SHA||'')||ref('main')!==env.GITHUB_WORKFLOW_SHA)fail('CALLER_REF');
 git('fetch','--no-tags','origin',env.GITHUB_WORKFLOW_SHA);
 // Do not trim evidence bytes. The owner supplies the exact SHA256.
 const raw=execFileSync('git',['show',env.GITHUB_WORKFLOW_SHA+':DOCS/APP738_APPROVED_DIRECT_RELEASE_EVIDENCE.json'],{encoding:'utf8',timeout:20000,stdio:['ignore','pipe','pipe']});
 const ctx=productionContext(env,event,raw),item=JSON.parse(raw),approved=item.app737Evidence;
 refs(ctx);
 git('fetch','--no-tags','origin',ctx.source);
 verifyApp738GitSourcePin({head:ctx.source,source:approved.source});
 const readJournal=createHostingJournal({cwd:process.cwd()});
 verifyProductionJournal(ctx,readJournal.read());
 const e=await verifyWorkers(approved);
 verifyApp738ReleaseGate({evidence:e,previewSha:ctx.source,approval:'DEPLOY_PRODUCTION',mode:'deploy'});
 refs(ctx);verifyProductionJournal(ctx,readJournal.read());
 if(mode==='check'){console.log('APP738_PRODUCTION_PREAUTH=PASS; NO_CLOUD_WRITE');return;}
 if(mode!=='release'||!env.FIREBASE_ACCESS_TOKEN||!env.HOSTING_JOURNAL_APP_TOKEN)fail('MODE_OR_TOKEN');
 const viewer=createApp738HostingApi(env.FIREBASE_ACCESS_TOKEN);
 const {source,before}=await inspectApp738Live({api:viewer,previewSha:ctx.source,evidence:e,readCurrentPreviewSha:async()=>{refs(ctx);return ctx.source;}});
 matchProductionSnapshot(source,ctx.preview);matchProductionSnapshot(before,ctx.before);
 const oldSmoke=()=>smoke(prodHosts,item.productionIndexSha256,item.productionVersionFileSha256);
 if(!await oldSmoke()||!await smoke(previewHosts,item.previewIndexSha256,item.previewVersionFileSha256,item.appVersion))fail('BASELINE_PUBLIC_BYTES');
 refs(ctx);verifyProductionJournal(ctx,readJournal.read());
 const api=createApp738CoordinatedProductionApi(env.FIREBASE_ACCESS_TOKEN,{env,event,evidenceRaw:raw});
 const journal=createHostingJournal({cwd:process.cwd(),pushToken:env.HOSTING_JOURNAL_APP_TOKEN});
 if(!/^[1-9][0-9]{0,15}$/.test(env.GITHUB_RUN_ID||''))fail('RUN_ID');
 const result=await runCommonHostingCandidate({journal,api,evidenceRaw:raw,expectedJournalSha:ctx.journal,actualProductionWorkers:e.workers,
  productionRun:{id:env.GITHUB_RUN_ID,workflowSha:ctx.main,event:env.GITHUB_EVENT_NAME},
  request:{mode:'production',site:'soridraw',sourceSha:ctx.source,filesSha256:ctx.preview.filesSha256,configSha256:ctx.before.configSha256,
   evidenceSha256:ctx.digest,approval:'DEPLOY_PRODUCTION',before:{version:ctx.before.version,release:ctx.before.release}},
  readCurrentPreviewSha:async()=>{refs(ctx);return ctx.source;},
  smokeProduction:()=>smoke(prodHosts,item.previewIndexSha256,item.previewVersionFileSha256,item.appVersion),
  smokeRollback:oldSmoke});
 console.log(JSON.stringify({...result,authority:'ONE_SHOT_COORDINATED_PRODUCTION',externalWriterExclusionVerified:false}));
}
main().catch(e=>{console.error(String(e.message||e).replace(/Bearer \S+/g,'Bearer [REDACTED]'));process.exitCode=2;});
