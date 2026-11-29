// Fixed owner-only first PREVIEW entrypoint. No source from PREVIEW is executed.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {firstPreviewApproval,verifyFirstPreviewRun,verifyFirstPreviewRefs} from './app738-first-preview-approval.mjs';
import {createApp738FirstPreviewApi,assertApp738FirstPreviewWriteAuthority} from './app738-firebase-hosting-runtime.mjs';
import {createHostingJournal} from './app738-hosting-writer-candidate.mjs';
import {inspectPreviewBundle} from './app738-preview-bundle.mjs';
import {runFirstPreviewRelease} from './app738-first-preview-release.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',timeout:20000,stdio:['ignore','pipe','pipe']}).trim();
const ref=branch=>git('ls-remote','--exit-code','origin','refs/heads/'+branch).split(/\s+/)[0];
const fail=x=>{throw Error('APP738_FIRST_PREVIEW_HOLD_'+x)};
const read=async path=>{
 const token=process.env.GH_REF_TOKEN;if(!token)fail('REF_TOKEN');
 const res=await fetch('https://api.github.com/repos/andrawing1212/soridraw-music'+path,
  {headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','Cache-Control':'no-cache','X-GitHub-Api-Version':'2022-11-28'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
 if(!res.ok)fail('GITHUB_HTTP_'+res.status);return res.json();
};
function bundleFor(x,path){
 if(git('rev-parse','HEAD')!==x.main||ref('preview')!==x.source||ref('main')!==x.main)fail('SOURCE_OR_CONTROLLER_DRIFT');
 git('fetch','--no-tags','origin',x.source);
 for(const file of ['.github/workflows/app738-preview-artifact.yml','scripts/app738-preview-bundle.mjs','firebase.hosting-preview.json']){
  if(sha(execFileSync('git',['show',x.source+':'+file]))!==sha(readFileSync(file)))fail('PRODUCER_OR_CONFIG_DRIFT');
 }
 const raw=readFileSync(path,'utf8');if(sha(raw)!==x.digest)fail('APPROVED_BUNDLE_DIGEST');
 const configRaw=readFileSync('firebase.hosting-preview.json','utf8'),triggerRaw=execFileSync('git',['show',x.source+':.deploy/preview-app-release.trigger'],{encoding:'utf8'});
 return inspectPreviewBundle({raw,sourceSha:x.source,configRaw,triggerRaw});
}
async function readDomainResponse(){
 const options={headers:{'Cache-Control':'no-cache'},redirect:'error',signal:AbortSignal.timeout(10000)};
 const [a,v]=await Promise.all([fetch('https://preview.soridraw.com/?app738='+Date.now(),options),fetch('https://preview.soridraw.com/app-version.json?app738='+Date.now(),options)]);
 if(!a.ok||!v.ok)fail('DOMAIN_RESPONSE');
 const bytes=Buffer.from(await a.arrayBuffer()),version=String((await v.json()).version||'');
 if(!bytes.length||!version)fail('DOMAIN_RESPONSE');
 return {indexSha:sha(bytes),version};
}
async function smoke(b){
 for(let n=0;n<5;n++){
  try{
   const response=await readDomainResponse();
   if(response.indexSha===b.indexSha&&response.version===b.version)return true;
  }catch{}
  await new Promise(r=>setTimeout(r,2000));
 }
 return false;
}
async function main(){
 const x=firstPreviewApproval(),mode=process.argv[2];
 if(mode==='check-run'){await verifyFirstPreviewRun(x,read);await verifyFirstPreviewRefs(x,read);console.log('APP738_FIRST_PREVIEW_RUN_PIN=PASS');return;}
 const bundle=bundleFor(x,process.argv[3]);
 if(mode==='check-bundle'){await verifyFirstPreviewRun(x,read);await verifyFirstPreviewRefs(x,read);assertApp738FirstPreviewWriteAuthority();console.log('APP738_FIRST_PREVIEW_BUNDLE_AND_CURRENT_REFS=PASS');return;}
 if(mode!=='release')fail('MODE');
 assertApp738FirstPreviewWriteAuthority();
 if(ref('main')!==x.main||ref('hosting-release-journal')!==x.journal)fail('CURRENT_REF_DRIFT');
 const api=createApp738FirstPreviewApi(process.env.FIREBASE_ACCESS_TOKEN||'');
 const pushToken=process.env.HOSTING_JOURNAL_APP_TOKEN;if(!pushToken)fail('JOURNAL_TOKEN');
 const journal=createHostingJournal({cwd:process.cwd(),pushToken});
 const result=await runFirstPreviewRelease({approved:x,journal,api,bundle,readCurrentPreviewSha:async()=>ref('preview'),smoke,readBaselineSmoke:readDomainResponse,smokeRestored:smoke});
 console.log(JSON.stringify({...result,externalWriterExclusionVerified:false,authority:'COORDINATED_PREVIEW_ONLY'}));
}
main().catch(e=>{console.error(String(e.message||e).replace(/Bearer \S+/g,'Bearer [REDACTED]'));process.exitCode=2;});
