// Run once from the owner's existing authenticated Windows QA clone.
// Uses a private temporary Function and a non-secret GitHub manifest to start
// the existing Cloudflare QA worker. No IAM grants, no production access.
import assert from 'node:assert/strict';
import {execSync,execFileSync} from 'node:child_process';
import {createHash,randomUUID,randomBytes} from 'node:crypto';
import {readFileSync,writeFileSync,mkdtempSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {stripTypeScriptTypes} from 'node:module';
const project='soridraw-app',number='1083981050742',region='asia-northeast3';
const rtdb='https://soridraw-qa-sg.asia-southeast1.firebasedatabase.app';
const branch='qa/app511-active-worker-bridge-1539',repo='andrawing1212/soridraw-music';
const run=randomUUID(),suffix=run.replaceAll('-',''),name='app511qa'+suffix.slice(0,20),root='app511QaFinal/'+run;
const uid='qa-app511-'+run,track='music_note_'+uid+'_track';
const endpoint='https://'+region+'-'+project+'.cloudfunctions.net/'+name;
const worker='https://soridraw-qa-app511-handoff.soridraw-qa.workers.dev/app511-final/'+run+'/';
const key=randomBytes(32).toString('hex'),keyDigest=createHash('sha256').update(key).digest('hex');
const hold=(v,m)=>{if(!v)throw Error(m);};
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',timeout:60000,stdio:['ignore','pipe','pipe']}).trim();
const gc=(args,timeout=60000)=>{
 for(const s of args)hold(typeof s==='string'&&!/["%!\r\n]/.test(s),'UNSAFE_CLI_ARG');
 const cmd='gcloud '+args.map(s=>'"'+s+'"').join(' ');
 try{return execSync(cmd,{encoding:'utf8',timeout,stdio:['ignore','pipe','pipe'],maxBuffer:8*1024*1024}).trim();}
 catch(e){const detail=String(e.stderr??'').replace(/eyJ[A-Za-z0-9_.-]{30,}/g,'[REDACTED]').replaceAll(key,'[REDACTED]').slice(0,600);throw Error('GCLOUD_'+args.slice(0,2).join('_')+'_FAILED '+detail);}
};
const options=['--project='+project,'--region='+region,'--quiet'];
process.env.CLOUDSDK_CORE_PROJECT=project;
const json=args=>JSON.parse(gc(args));
const list=()=>json(['functions','list','--project='+project,'--regions='+region,'--format=json']);
const describe=n=>json(['functions','describe',n,'--gen2',...options,'--format=json']);
const getName=x=>String(x.name??'').split('/').at(-1);
const pause=ms=>new Promise(r=>setTimeout(r,ms));
let dir=null,owned=false,deployAttempted=false,pushed=false,workerFinished=false,rtCleaned=false,functionCleaned=false,passed=false,artifactCleanup='NOT_CREATED';
let baselineNames=[],access='',idToken='',sourceObject=null,image=null,service='';
async function rt(path,method='GET',tag){
 hold(path===root||[root+'/marker',root+'/signal'].includes(path),'RTDB_SCOPE');
 hold(method==='GET'||(method==='DELETE'&&owned&&path===root&&tag),'RTDB_METHOD');
 const res=await fetch(rtdb+'/'+path+'.json',{method,headers:{Authorization:'Bearer '+access,...(method==='GET'?{'X-Firebase-ETag':'true'}:{'If-Match':tag})},redirect:'error',signal:AbortSignal.timeout(15000)});
 hold(res.ok,'RTDB_'+method+'_HTTP_'+res.status);return {data:await res.json(),tag:res.headers.get('etag')};
}
async function call(action){
 hold(['status','legacy','restart','handoff','replay','finish'].includes(action),'WORKER_SCOPE');
 const body=action==='status'?undefined:JSON.stringify({key,...(['legacy','handoff'].includes(action)?{idToken}:{})});
 const r=await fetch(worker+action,{method:'POST',...(body?{headers:{'Content-Type':'application/json'},body}:{}),redirect:'error',signal:AbortSignal.timeout(action==='status'?5000:45000)});
 return {status:r.status,body:await r.json().catch(()=>null)};
}
function assertSignal(marker,signal){
 hold(marker?.status==='PUBLISHED'&&marker.windowId===run&&signal?.settledAfterProjection416===true&&signal.rows?.length===1&&signal.rows[0].trackId===track&&signal.rows[0].ownerUid===uid,'RTDB_READBACK');
}
async function readSignals(){const [m,s]=await Promise.all([rt(root+'/marker'),rt(root+'/signal')]);assertSignal(m.data,s.data);return [m.data,s.data];}
try{
 hold(git('branch','--show-current')===branch&&git('status','--porcelain')==='','QA_CLONE_OR_DIRTY');
 const remote=git('remote','get-url','origin');
 hold(['https://github.com/'+repo+'.git','https://github.com/'+repo,'git@github.com:'+repo+'.git'].includes(remote),'GIT_REMOTE');
 const head=git('rev-parse','HEAD'),live=git('ls-remote','origin','refs/heads/'+branch).split(/\s/)[0];
 hold(head===live,'PULL_LATEST_QA_FIRST');
 git('var','GIT_AUTHOR_IDENT');git('var','GIT_COMMITTER_IDENT');git('push','--dry-run','origin','HEAD:refs/heads/'+branch);
 console.log('APP511_FINAL_LOCAL_GIT_READY=PASS');
 const p=json(['projects','describe',project,'--format=json']);hold(p.projectId===project&&String(p.projectNumber)===number,'QA_PROJECT');
 const old=list();baselineNames=old.map(getName).sort();
 hold(baselineNames.includes('publishExploreOwnerFollower542')&&!baselineNames.includes(name),'QA_FUNCTION_BASELINE');
 const follow=describe('publishExploreOwnerFollower542');
 const runtimeSA=follow.serviceConfig?.serviceAccountEmail;
 hold(typeof runtimeSA==='string'&&(/^[a-zA-Z0-9-]+@soridraw-app\.iam\.gserviceaccount\.com$/.test(runtimeSA)||runtimeSA===number+'-compute@developer.gserviceaccount.com'||runtimeSA===project+'@appspot.gserviceaccount.com'),'EXISTING_QA_RUNTIME_SA');
 access=gc(['auth','print-access-token']);hold(access.length>30,'LOCAL_QA_LOGIN');
 hold((await rt(root)).data===null,'RTDB_FIXTURE_COLLISION');owned=true;
 dir=mkdtempSync(join(tmpdir(),'soridraw-app511-final-'));
 const stage=join(dir,'source');mkdirSync(stage);
 const publisher=readFileSync('functions/src/exploreLikePublicRelease416.ts','utf8');
 writeFileSync(join(stage,'publisher.mjs'),stripTypeScriptTypes(publisher,{mode:'strip'}));
 writeFileSync(join(stage,'package.json'),JSON.stringify({name:'app511-qa-receiver',version:'1.0.0',private:true,type:'module',main:'index.mjs',engines:{node:'22'},dependencies:{'firebase-admin':'12.7.0','@google-cloud/functions-framework':'^3.4.0'}}));
 const index=`import {initializeApp} from 'firebase-admin/app';
import {getDatabase} from 'firebase-admin/database';
import {publishPublicLikeRelease416} from './publisher.mjs';
const run=process.env.APP511_QA_RUN,key=process.env.APP511_QA_KEY;
const project='soridraw-app',origin='https://soridraw-qa-sg.asia-southeast1.firebasedatabase.app';
if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(run??'')||!/^[a-f0-9]{64}$/.test(key??'')||process.env.K_SERVICE!=='app511qa'+run.replaceAll('-','').slice(0,20))throw Error('QA_RECEIVER_SCOPE');
const app=initializeApp({projectId:project,databaseURL:origin},'app511-qa-final');
const root='app511QaFinal/'+run,uid='qa-app511-'+run,track='music_note_'+uid+'_track';
export async function app511QaReceiver(req,res){
 if(req.method!=='POST'||!Buffer.isBuffer(req.rawBody)||req.rawBody.length>4096){res.status(404).end();return;}
 try{
  const raw=req.rawBody.toString('utf8'),c=JSON.parse(raw);
  if(c.windowId!==run||c.releaseToken!=='stage416-public-'+run||c.manifest416||c.rows?.length!==1||c.rows[0].trackId!==track||c.rows[0].ownerUid!==uid){res.status(400).json({ok:false});return;}
  const data=await publishPublicLikeRelease416(getDatabase(app),raw,String(req.get('X-Soridraw-416-Public-Release-Signature')??''),key,Date.now(),root+'/marker',root+'/signal');
  res.status(200).json({ok:true,data});
 }catch(e){res.status(503).json({ok:false,error:{code:String(e?.message??'HOLD').match(/416_[A-Z0-9_]+/)?.[0]??'QA_RECEIVER_HOLD'}});}
}
`;
 writeFileSync(join(stage,'index.mjs'),index);
 const envPath=join(dir,'env.yaml');writeFileSync(envPath,'APP511_QA_RUN: "'+run+'"\nAPP511_QA_KEY: "'+key+'"\n');
 execFileSync(process.execPath,['--check',join(stage,'index.mjs')],{stdio:'ignore'});execFileSync(process.execPath,['--check',join(stage,'publisher.mjs')],{stdio:'ignore'});
 console.log('APP511_FINAL_DEPLOYING_PRIVATE_QA_RECEIVER');
 deployAttempted=true;
 gc(['functions','deploy',name,'--gen2',...options,'--runtime=nodejs22','--source='+stage,'--entry-point=app511QaReceiver','--trigger-http','--no-allow-unauthenticated','--service-account='+runtimeSA,'--env-vars-file='+envPath,'--update-labels=app511-run='+suffix,'--memory=256MiB','--timeout=30s','--min-instances=0','--max-instances=1'],900000);
 const f=describe(name);
 hold(f.labels?.['app511-run']===suffix&&f.serviceConfig?.serviceAccountEmail===runtimeSA&&f.serviceConfig?.maxInstanceCount===1&&f.serviceConfig?.minInstanceCount!==1,'RECEIVER_DEPLOY_SCOPE');
 sourceObject=f.buildConfig?.source?.storageSource??null;
 service=String(f.serviceConfig?.service??'').split('/').at(-1);
 hold(service===name,'PRIVATE_SERVICE_IDENTITY');
 const policy=json(['run','services','get-iam-policy',service,...options,'--format=json']);
 hold(!(policy.bindings??[]).some(b=>(b.members??[]).some(m=>m==='allUsers'||m==='allAuthenticatedUsers')),'PUBLIC_RECEIVER_FORBIDDEN');
 try{
  const sv=json(['run','services','describe',service,...options,'--format=json']);
  const revision=sv.status?.latestReadyRevisionName;hold(typeof revision==='string'&&revision.startsWith(name+'-'),'REVISION_SCOPE');
  const rev=json(['run','revisions','describe',revision,...options,'--format=json']);image=rev.status?.imageDigest??null;
 }catch{image=null;}
 console.log('APP511_FINAL_PRIVATE_QA_RECEIVER=PASS');
 idToken=gc(['auth','print-identity-token']);hold(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(idToken)&&idToken.length<6000,'QA_ID_TOKEN');
 // Verify existing invocation authorization before starting Cloudflare.
 // An intentionally invalid claim cannot write to RTDB.
 const test=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+idToken,'Content-Type':'application/json'},body:'{}',redirect:'error',signal:AbortSignal.timeout(30000)});
 const testBody=await test.json().catch(()=>null);
 hold(test.status===400&&testBody?.ok===false,'PRIVATE_RECEIVER_PREFLIGHT_HTTP_'+test.status);
 console.log('APP511_FINAL_PRIVATE_RECEIVER_INVOCATION=PASS; NO_SIGNAL_WRITE');
 // Publish only a one-time public digest and exact QA receiver URL. Neither
 // the HMAC secret nor Google credentials are committed, logged or sent to GitHub.
 const manifest='.deploy/app511-qa-final-run.json';
 writeFileSync(manifest,JSON.stringify({run,keyDigest,endpoint,issuedAt:Date.now()},null,2)+'\n');
 git('add','--',manifest);git('commit','-m','qa(app511): run isolated final chain '+suffix,'--',manifest);git('push','origin','HEAD:refs/heads/'+branch);pushed=true;
 console.log('APP511_FINAL_CLOUDFLARE_WORKFLOW_STARTED');
 let ready=false;
 // Actions queue time is separate from the physical runner's forward
 // budget. Keep the receiver alive across the manifest admission window,
 // but still use a fixed deadline and never automatically re-submit.
 const readyDeadline=Date.now()+15*60_000;
 let nextProgress=Date.now()+30_000;
 while(Date.now()<readyDeadline){
  try{const s=await call('status');if(s.status===200&&s.body?.run===run&&s.body.phase==='EMPTY'){ready=true;break;}}catch{}
  if(Date.now()>=nextProgress){console.log('APP511_FINAL_AWAITING_QA_WORKER');nextProgress=Date.now()+30_000;}
  await pause(3000);
 }
 hold(ready,'QA_WORKER_NOT_READY');

 // Only this short-lived Google ID token is forwarded, via TLS, to the
 // pinned user's own QA Worker. It is never persisted or used for admin APIs.
 const before=await call('status');hold(before.status===200&&before.body.phase==='EMPTY','START_PHASE');
 const safeCode=x=>typeof x==='string'&&/^(?:QA511_[A-Z0-9_]+|(?:416|448)_PUBLIC_[A-Z0-9_]+|APP511_EXISTING_HOLD_[A-Z0-9_]+)$/.test(x)?x:'UNKNOWN';
 const lost=await call('legacy');
 if(lost.body?.failure)throw Error('LEGACY_'+safeCode(lost.body.failure)+'_AT_'+String(lost.body.failedAt).replace(/[^A-Z_]/g,'').slice(0,40));
 hold(lost.status===200&&lost.body?.phase==='LEGACY_ACK_LOST'&&lost.body.receiverPublished===true&&typeof lost.body.oldBoot==='string','LEGACY_CHECKPOINT_NOT_PROVEN_HTTP_'+lost.status);
 const first=await readSignals();
 console.log('APP511_FINAL_LIVE_RECEIVER_AND_DURABLE_CHECKPOINT=PASS');
 const restart=await call('restart');
 hold(restart.status===409||restart.status>=500,'EXPECTED_RESTART_HTTP_'+restart.status);
 let state=null,lastPhase='UNKNOWN',lastStatus=0;
 for(let i=0;i<12;i++){
  const s=await call('status');lastStatus=s.status;
  lastPhase=typeof s.body?.phase==='string'&&/^[A-Z_]+$/.test(s.body.phase)?s.body.phase:'UNKNOWN';
  if(s.status===200&&s.body?.phase==='FAILED')throw Error('RESTART_'+safeCode(s.body.failure)+'_AT_'+String(s.body.failedAt).replace(/[^A-Z_]/g,'').slice(0,40));
  if(s.status===200&&s.body?.phase==='LEGACY_ACK_LOST'&&s.body.restartProven===true&&s.body.boot!==lost.body.oldBoot){state=s.body;break;}
  await pause(1000);
 }
 hold(state,'DO_RESTART_NOT_PROVEN_HTTP_'+lastStatus+'_PHASE_'+lastPhase);
 console.log('APP511_FINAL_DURABLE_RESTART=PASS');
 const settled=await call('handoff');
 hold(settled.status===200&&settled.body?.phase==='SETTLED'&&settled.body.d1Writes===0&&settled.body.r2Puts===0&&settled.body.receiverCalls===1&&settled.body.releaseAllowed===false,'HANDOFF_FAILED_'+safeCode(settled.body?.failure??settled.body?.code)+'_HTTP_'+settled.status);
 const replay=await call('replay');hold(replay.status===200&&replay.body?.effect===settled.body.effect&&replay.body.d1Writes===0&&replay.body.r2Puts===0&&replay.body.receiverCalls===0,'REPLAY_FAILED');
 assert.deepEqual(await readSignals(),first,'RTDB_REPLAY_CHANGED_SIGNAL');
 idToken='';
 const finish=await call('finish');hold(finish.status===200&&finish.body?.phase==='FINISHED'&&finish.body.cleaned===true,'WORKER_FIXTURE_CLEANUP');
 workerFinished=true;passed=true;
 console.log('APP511_FINAL_REAL_WORKER_D1_R2_HTTPS_RTDB=PASS; DO_RESTART=PASS; RETRY_D1_W0_R2_W0; RECEIPT_REPLAY_CALLBACK0; RTDB_SIGNAL_UNCHANGED');
}finally{
 idToken='';
 if(deployAttempted){
  try{
   const now=list();const f=now.find(x=>getName(x)===name);
   if(f){const exact=describe(name);hold(exact.labels?.['app511-run']===suffix,'FUNCTION_OWNERSHIP');sourceObject??=exact.buildConfig?.source?.storageSource??null;gc(['functions','delete',name,'--gen2',...options],600000);}
   assert.deepEqual(list().map(getName).sort(),baselineNames,'QA_FUNCTION_LIST_DRIFT');functionCleaned=true;
  }catch(err){console.log('APP511_FINAL_FUNCTION_CLEANUP_HOLD='+String(err.message).slice(0,220));}
 }
 if(owned&&(!deployAttempted||functionCleaned)){
  try{
   access=gc(['auth','print-access-token']);const current=await rt(root);
   if(current.data!==null){hold(Object.keys(current.data).every(k=>['marker','signal'].includes(k)),'RTDB_FOREIGN_CHILD');if(current.data.marker)hold(current.data.marker.windowId===run,'RTDB_FOREIGN_MARKER');if(current.data.signal)hold(current.data.signal.rows?.every(x=>x.trackId===track&&x.ownerUid===uid),'RTDB_FOREIGN_SIGNAL');await rt(root,'DELETE',current.tag);}
   rtCleaned=(await rt(root)).data===null;
  }catch(err){console.log('APP511_FINAL_RTDB_CLEANUP_HOLD='+String(err.message).slice(0,140));}
 }
 // Never delete an unproven shared build artifact. Only uniquely named
 // receiver image/source objects may be removed, after Function deletion.
 if(deployAttempted&&functionCleaned){
  let a=false,b=false;
  // Check independently: a missing image must never skip source cleanup.
  try{
   if(typeof image==='string'&&image.startsWith(region+'-docker.pkg.dev/'+project+'/')&&image.includes(name)&&/@sha256:[a-f0-9]{64}$/.test(image)){
    try{gc(['artifacts','docker','images','delete',image,'--project='+project,'--delete-tags','--quiet']);}
    catch(err){if(!String(err.message).includes('NOT_FOUND'))throw err;}
    a=true;
   }
  }catch(err){console.log('APP511_FINAL_IMAGE_CLEANUP_HOLD='+String(err.message).slice(0,140));}
  try{
   if(sourceObject&&typeof sourceObject.bucket==='string'&&sourceObject.bucket.includes(number)&&typeof sourceObject.object==='string'&&sourceObject.object.includes(name)&&/^\d+$/.test(String(sourceObject.generation))){
    try{gc(['storage','rm','gs://'+sourceObject.bucket+'/'+sourceObject.object+'#'+sourceObject.generation,'--project='+project,'--quiet']);}
    catch(err){if(!String(err.message).includes('NOT_FOUND')&&!String(err.message).includes('No URLs matched'))throw err;}
    b=true;
   }
  }catch(err){console.log('APP511_FINAL_SOURCE_CLEANUP_HOLD='+String(err.message).slice(0,140));}
  artifactCleanup=a&&b?'EXACT_DELETE_OR_ABSENCE':'UNVERIFIED_OR_PARTIAL';
 }
 access='';if(dir)rmSync(dir,{recursive:true,force:true});
 console.log(JSON.stringify({status:'APP511_FINAL_LOCAL',run,passed,workerFinished,functionCleaned,rtCleaned,artifactCleanup,pushed,productionMutations:0,iamGrants:0,newPaidServices:0}));
 if(!passed||!functionCleaned||!rtCleaned)process.exitCode=2;
}
