// Trusted immutable controller checkout. The producer artifact is data only.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {autoPreviewContext,verifyAutoPreviewRun,verifyAutoPreviewArtifact,autoPreviewRequest} from './app738-auto-preview-policy.mjs';
import {downloadVerifiedArchive,extractVerifiedBundle} from './app738-auto-preview-archive.mjs';
import {createApp738HostingApi,createApp738AutoPreviewApi} from './app738-firebase-hosting-runtime.mjs';
import {createHostingJournal} from './app738-hosting-writer-candidate.mjs';
import {inspectPreviewBundle} from './app738-preview-bundle.mjs';
import {runFirstPreviewRelease} from './app738-first-preview-release.mjs';
const repo='andrawing1212/soridraw-music',env=process.env;
const sha=x=>createHash('sha256').update(x).digest('hex');
const fail=x=>{throw Error('APP738_AUTO_PREVIEW_HOLD_'+x);};
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',timeout:20000,stdio:['ignore','pipe','pipe']}).trim();
const ref=branch=>git('ls-remote','--exit-code','origin','refs/heads/'+branch).split(/\s+/)[0];
async function read(path){
 if(!env.GH_REF_TOKEN)fail('REF_TOKEN');
 const r=await fetch('https://api.github.com/repos/'+repo+path,{headers:{Authorization:'Bearer '+env.GH_REF_TOKEN,Accept:'application/vnd.github+json','Cache-Control':'no-cache'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
 if(!r.ok)fail('GITHUB_HTTP_'+r.status);return r.json();
}
function refs(ctx){
 if(git('rev-parse','HEAD')!==ctx.controller||ref('main')!==ctx.main||ref('preview')!==ctx.source)fail('SOURCE_OR_CONTROLLER_DRIFT');
}
async function preflight(ctx,path,mode){
 refs(ctx);
 verifyAutoPreviewRun(ctx,await read('/actions/runs/'+ctx.run));
 const pin=verifyAutoPreviewArtifact(ctx,await read('/actions/runs/'+ctx.run+'/artifacts?per_page=100'));
 git('fetch','--no-tags','origin',ctx.source);
 for(const file of ['.github/workflows/app738-preview-artifact.yml','scripts/app738-preview-bundle.mjs','firebase.hosting-preview.json']){
   if(sha(execFileSync('git',['show',ctx.source+':'+file]))!==sha(readFileSync(file)))fail('PRODUCER_OR_CONFIG_DRIFT');
 }
 let bytes;
 if(mode==='check'){
   bytes=await downloadVerifiedArchive({pin,token:env.GH_REF_TOKEN});
   writeFileSync(path,bytes,{flag:'wx',mode:0o600});
   writeFileSync(path+'.pin',JSON.stringify(pin),{flag:'wx',mode:0o600});
 }else if(mode==='release'){
   if(readFileSync(path+'.pin','utf8')!==JSON.stringify(pin))fail('ARTIFACT_PIN_DRIFT');
   bytes=readFileSync(path);
 }else fail('MODE');
 const raw=extractVerifiedBundle(pin,bytes);
 const triggerRaw=execFileSync('git',['show',ctx.source+':.deploy/preview-app-release.trigger'],{encoding:'utf8'});
 const bundle=inspectPreviewBundle({raw,sourceSha:ctx.source,configRaw:readFileSync('firebase.hosting-preview.json','utf8'),triggerRaw});
 refs(ctx);
 return bundle;
}
const hosts=['https://preview.soridraw.com','https://soridraw-preview.web.app'];
async function readDomain(host){
 const opts={headers:{'Cache-Control':'no-cache'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)};
 const [a,v]=await Promise.all([fetch(host+'/?app738='+Date.now(),opts),fetch(host+'/app-version.json?app738='+Date.now(),opts)]);
 if(!a.ok||!v.ok)fail('DOMAIN_RESPONSE');
 const bytes=Buffer.from(await a.arrayBuffer()),version=String((await v.json()).version||'');
 if(!bytes.length||!version)fail('DOMAIN_RESPONSE');
 return {indexSha:sha(bytes),version};
}
async function baselineSmoke(){
 const [a,b]=await Promise.all(hosts.map(readDomain));
 if(a.indexSha!==b.indexSha||a.version!==b.version)fail('BASELINE_DOMAIN_DRIFT');
 return a;
}
async function smoke(b){
 for(let n=0;n<5;n++){
  try{const a=await baselineSmoke();if(a.indexSha===b.indexSha&&a.version===b.version)return true;}catch{}
  await new Promise(r=>setTimeout(r,2000));
 }
 return false;
}
async function main(){
 const event=JSON.parse(readFileSync(env.GITHUB_EVENT_PATH,'utf8')),ctx=autoPreviewContext(env,event);
 const mode=process.argv[2],bundle=await preflight(ctx,process.argv[3],mode);
 const readJournal=createHostingJournal({cwd:process.cwd()});
 const record=readJournal.read();
 const request=autoPreviewRequest({ctx,record,bundleDigest:bundle.evidenceSha256});
 if(mode==='check'){
   console.log('APP738_AUTO_PREVIEW_PREAUTH=PASS');return;
 }
 if(mode!=='release'||!env.HOSTING_JOURNAL_APP_TOKEN||!env.FIREBASE_ACCESS_TOKEN)fail('MODE_OR_TOKEN');
 const viewer=createApp738HostingApi(env.FIREBASE_ACCESS_TOKEN);
 const live=await viewer.snapshotLive('soridraw-preview');
 const approved=autoPreviewRequest({ctx,record,bundleDigest:bundle.evidenceSha256,live});
 if(request.journal!==approved.journal)fail('JOURNAL_DRIFT');
 refs(ctx);
 if(readJournal.read().sha!==approved.journal)fail('JOURNAL_DRIFT');
 const api=createApp738AutoPreviewApi(env.FIREBASE_ACCESS_TOKEN,{env,event,approved});
 const journal=createHostingJournal({cwd:process.cwd(),pushToken:env.HOSTING_JOURNAL_APP_TOKEN});
 const result=await runFirstPreviewRelease({approved,journal,api,bundle,readCurrentPreviewSha:async()=>{
   refs(ctx);return ctx.source;
 },smoke,readBaselineSmoke:baselineSmoke,smokeRestored:smoke});
 if(approved.rollbackDrill){
   const final=journal.read(),receipt=final.state;
   if(receipt.phase!=='idle'||receipt.lastAttempt!==result.attempt||
      receipt.checkpoints?.at(-1)?.kind!=='rollback-ack'||receipt.result?.version!==approved.before.version||
      receipt.result?.release!==receipt.checkpoints.at(-1).release||receipt.result?.release===approved.before.release||
      receipt.result?.filesSha256!==approved.baselineFiles||receipt.result?.configSha256!==approved.baselineConfig)
     fail('DRILL_FINAL_RECEIPT');
   console.log(JSON.stringify({status:'PREVIEW_IDENTICAL_CONTENT_PHYSICAL_ROLLBACK_PASS',journalSha:final.sha,
     version:receipt.result.version,release:receipt.result.release,checkpoints:receipt.checkpoints.map(x=>x.kind),
     externalWriterExclusionVerified:false,productionTouched:false,testTouched:false}));
 }else console.log(JSON.stringify({...result,externalWriterExclusionVerified:false,authority:'STANDING_COORDINATED_PREVIEW_ONLY'}));
}
main().catch(e=>{console.error(String(e.message||e).replace(/Bearer \S+/g,'Bearer [REDACTED]'));process.exitCode=2;});
