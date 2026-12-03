// One approved QA-only physical run. No automatic retries, no account-level
// configuration changes, no D1/R2, no shared or production bindings.
import assert from 'node:assert/strict';
import {randomBytes,createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const ACCOUNT='b60fcd62c679c64db19f0b0e0c2f3429',TARGET='soridraw-qa-app511-handoff';
const prefix='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/workers';
const script='/scripts/'+TARGET;
const hold=(v,why)=>{if(!v)throw Error(why);};
hold(process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music'&&process.env.GITHUB_REF==='refs/heads/qa/app511-active-worker-bridge-1539'&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_RUN_ATTEMPT==='1','RUN_SCOPE');
const token=process.env.CLOUDFLARE_QA_DEPLOY_TOKEN;
hold(typeof token==='string'&&token.length>=20,'QA_CREDENTIAL_MISSING');
const key=randomBytes(32).toString('hex');
console.log('::add-mask::'+key);
const bundle=readFileSync(process.argv[2]);
hold(bundle.length>0&&bundle.length<1000000,'BUNDLE_SIZE');
console.log('APP511_QA_BUNDLE_SHA256='+createHash('sha256').update(bundle).digest('hex'));
let step='preflight',uploaded=false,routeTouched=false,verified=false,cleanup=false,apiCalls=0,httpCalls=0;
async function api(path,method='GET',payload){
 hold(['/subdomain',script,script+'/settings',script+'/subdomain'].includes(path),'API_TARGET');
 hold(path!=='/subdomain'||method==='GET','ACCOUNT_READ_ONLY');
 hold(++apiCalls<=12,'API_BUDGET');
 const headers={Authorization:'Bearer '+token,Accept:'application/json'};
 let body=payload;
 if(payload&&!(payload instanceof FormData)){headers['Content-Type']='application/json';body=JSON.stringify(payload);}
 const res=await fetch(prefix+path,{method,headers,body,redirect:'error',signal:AbortSignal.timeout(20000)});
 const json=await res.json().catch(()=>null);
 return {status:res.status,ok:res.ok&&json?.success===true,result:json?.result,codes:(json?.errors??[]).map(x=>x.code)};
}
function good(x,label){hold(x.ok,label+'_HTTP_'+x.status+'_CODES_'+x.codes.join(','));return x.result;}
async function route(enabled){routeTouched=true;good(await api(script+'/subdomain','POST',{enabled,previews_enabled:false}),'ROUTE');}
async function readRoute(){return good(await api(script+'/subdomain'),'ROUTE_READBACK');}
try{
 const absent=await api(script+'/settings');
 hold(!absent.ok&&[400,404].includes(absent.status)&&absent.codes.includes(10007),'TARGET_ABSENCE_UNPROVEN_HTTP_'+absent.status+'_CODES_'+absent.codes.join(','));
 const sub=good(await api('/subdomain'),'QA_EXISTING_SUBDOMAIN')?.subdomain;
 hold(typeof sub==='string'&&/^[a-z0-9][a-z0-9-]{0,61}[a-z0-9]$/.test(sub),'EXISTING_SUBDOMAIN_REQUIRED');
 console.log('APP511_QA_EXACT_TARGET_ABSENT=PASS; EXISTING_ACCOUNT_SUBDOMAIN=PASS');
 step='upload';
 const metadata={main_module:'entry.mjs',compatibility_date:'2026-08-28',compatibility_flags:['nodejs_compat'],bindings:[
  {name:'APP511_QA_DO',type:'durable_object_namespace',class_name:'App511QaHandoff'},
  {name:'APP511_QA_RUN_KEY',type:'secret_text',text:key}
 ],migrations:{new_tag:'app511-qa-v1',new_sqlite_classes:['App511QaHandoff']},observability:{enabled:false}};
 const form=new FormData();form.set('metadata',JSON.stringify(metadata));form.set('entry.mjs',new Blob([bundle],{type:'application/javascript+module'}),'entry.mjs');
 good(await api(script,'PUT',form),'QA_NEW_UPLOAD');uploaded=true;
 console.log('APP511_QA_WORKER_CREATED=TRUE');
 step='bindings';
 // Explicitly disable any provider default before checking bindings.
 await route(false);
 const settings=good(await api(script+'/settings'),'QA_SETTINGS');
 const bindings=settings?.bindings;
 hold(Array.isArray(bindings)&&bindings.length===2,'BINDINGS');
 const d=bindings.find(x=>x.name==='APP511_QA_DO'),k=bindings.find(x=>x.name==='APP511_QA_RUN_KEY');
 hold(d?.type==='durable_object_namespace'&&d.class_name==='App511QaHandoff'&&(!d.script_name||d.script_name===TARGET)&&/^[0-9a-f]{32}$/.test(d.namespace_id??'')&&k?.type==='secret_text','BINDING_SCOPE');
 console.log('APP511_QA_ONLY_SQLITE_NAMESPACE_AND_SECRET=PASS');
 step='temporary-ingress';
 await route(true);
 const enabled=await readRoute();
 hold(enabled.enabled===true&&enabled.previews_enabled===false,'ROUTE_SCOPE');
 const base='https://'+TARGET+'.'+sub+'.workers.dev';
 async function call(path,authorized=true){
  hold(['/status','/seed','/proof','/drain-lost-ack','/drain'].includes(path)&&++httpCalls<=10,'HTTP_BUDGET');
  const res=await fetch(base+path,{method:'POST',headers:authorized?{Authorization:'Bearer '+key}:{},redirect:'error',signal:AbortSignal.timeout(40000)});
  return {status:res.status,body:await res.json().catch(()=>null)};
 }
 // A bounded propagation delay, not repeated polling.
 await new Promise(r=>setTimeout(r,6000));
 step='auth';
 hold((await call('/status',false)).status===404,'UNAUTHORIZED_NOT_DENIED');
 step='seed';
 let s=await call('/status');
 hold(s.status===200&&s.body?.phase==='EMPTY'&&s.body.effectWrites===0,'EMPTY');
 const seeded=await call('/seed');
 hold(seeded.status===200&&seeded.body?.phase==='SEALED','SEED');
 s=await call('/status');
 hold(s.status===200&&s.body?.phase==='SEALED'&&s.body.effectWrites===0&&typeof s.body.ownerBoot==='string','SEALED_STATE');
 const boot=s.body.ownerBoot;
 step='incomplete-proof';
 hold((await call('/proof')).status===409,'INCOMPLETE_PROOF_NOT_BLOCKED');
 step='lost-ack';
 const lost=await call('/drain-lost-ack');
 hold(lost.status===409,'LOST_ACK_BOUNDARY');
 step='restart-readback';
 s=await call('/status');
 hold(s.status===200&&s.body?.phase==='SETTLED_VERIFIED'&&s.body.effectWrites===3&&s.body.ownerBoot!==boot,'RESTART_OR_DURABLE_RECEIPT');
 step='retry';
 const repeat=await call('/drain');
 hold(repeat.status===200&&repeat.body?.phase==='SETTLED_VERIFIED'&&repeat.body.done===true,'RETRY_RECEIPT');
 step='proof';
 const proof=await call('/proof');
 hold(proof.status===200&&proof.body?.phase==='QA_PROOF_VERIFIED'&&/^[a-f0-9]{64}$/.test(proof.body.proofDigest)&&proof.body.releaseAllowed===false,'PROOF');
 s=await call('/status');
 hold(s.status===200&&s.body.effectWrites===3&&s.body.phase==='SETTLED_VERIFIED','NO_DUPLICATE_EFFECT');
 verified=true;
 console.log('APP511_QA_REAL_DO_HANDOFF_RESTART_RECEIPT=PASS; SYNTHETIC_CATALOG_ONLY; EFFECT_WRITES=3; RETRY_EFFECT_WRITES=0; HTTP_REQUESTS='+httpCalls+'; RELEASE=HOLD');
}catch(e){
 console.log('APP511_QA_PHYSICAL=HOLD; STEP='+step+'; REASON='+String(e?.message??'UNKNOWN').replace(/[^A-Za-z0-9_,.-]/g,'_').slice(0,220));
}finally{
 if(uploaded){
  try{await route(false);const closed=await readRoute();hold(closed.enabled===false&&closed.previews_enabled===false,'ROUTE_STILL_OPEN');cleanup=true;console.log('APP511_QA_TEMPORARY_INGRESS_CLOSED=PASS');}
  catch{console.log('APP511_QA_TEMPORARY_INGRESS_CLOSED=UNVERIFIED');}
 }
 console.log(JSON.stringify({status:'APP511_QA_FINAL',uploaded,routeTouched,verified,cleanup,apiCalls,httpCalls,paidBindings:0,productionMutations:0}));
 if(!verified||!cleanup)process.exitCode=2;
}
