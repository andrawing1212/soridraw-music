import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const e=process.env;
assert(e.GITHUB_REPOSITORY==='andrawing1212/soridraw-music'&&e.GITHUB_REF==='refs/heads/qa/app511-active-worker-bridge-1539'&&e.GITHUB_EVENT_NAME==='push'&&e.GITHUB_RUN_ATTEMPT==='1');
const manifest=JSON.parse(readFileSync('.deploy/app511-qa-final-run.json','utf8'));
assert.deepEqual(Object.keys(manifest).sort(),['endpoint','issuedAt','keyDigest','run']);
assert.match(manifest.run,/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);assert.match(manifest.keyDigest,/^[a-f0-9]{64}$/);
assert(Number.isSafeInteger(manifest.issuedAt)&&Date.now()-manifest.issuedAt<600000&&manifest.issuedAt<=Date.now()+30000,'RUN_STALE');
const suffix=manifest.run.replaceAll('-',''),target='app511qa'+suffix.slice(0,20);
assert.equal(manifest.endpoint,'https://asia-northeast3-soridraw-app.cloudfunctions.net/'+target);
const account='b60fcd62c679c64db19f0b0e0c2f3429',dataToken=e.CLOUDFLARE_QA_DATA_TOKEN;
assert(typeof dataToken==='string'&&dataToken.length>=20);
const root='https://api.cloudflare.com/client/v4/accounts/'+account;
const tables=['tracks','track_stats','likes','explore_derived_tracks'].map(k=>'app511qaf_'+suffix+'_'+k);
const keys=['card.json','profile.json','latest.json','popular.json'];
const track='music_note_qa-app511-'+manifest.run+'_track',uid='qa-app511-'+manifest.run;
let dbId=null,dataCalls=0,cleanupAllowed=false,cleaned=false,result=null;
async function data(path,method='GET',body){
 assert(++dataCalls<=45,'DATA_API_BUDGET');
 assert(path==='/d1/database'||path==='/d1/database/'+dbId+'/query'||keys.some(k=>path==='/r2/buckets/soridraw-qa-app768-r2/objects/app511-qa-final/'+manifest.run+'/'+k),'DATA_SCOPE');
 return fetch(root+path,{method,headers:{Authorization:'Bearer '+dataToken,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(15000)});
}
async function d1(sql,params=[]){
 const r=await data('/d1/database/'+dbId+'/query','POST',{sql,params}),j=await r.json();
 assert(r.ok&&j.success===true&&j.result?.[0]?.success===true,'D1_HTTP_'+r.status);return j.result[0].results;
}
const listTables=()=>d1("SELECT name FROM sqlite_master WHERE type='table' AND name IN (?,?,?,?)",tables);
const objectPath=k=>'/r2/buckets/soridraw-qa-app768-r2/objects/app511-qa-final/'+manifest.run+'/'+k;
async function absent(k){const r=await data(objectPath(k));if(r.status===404)return true;assert(r.ok,'R2_HTTP_'+r.status);return false;}
async function runPhysicalFinal511({send,hash,base64,bundle,key,token,runId,scenario,sleep,log,clock,timeout,dbId,manifest}){
 const hold=(ok,why)=>{if(!ok)throw Error(why);};
 const account="b60fcd62c679c64db19f0b0e0c2f3429",target="soridraw-qa-app511-handoff",script="/scripts/"+target,version="/workers/"+target+"/versions",deploy=script+"/deployments",routePath=script+"/subdomain",root="https://api.cloudflare.com/client/v4/accounts/"+account+"/workers";
 const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,hex=/^[a-f0-9]{32}$/;
 const marker="APP511_FINAL_QA_"+runId,oldDigest="ac8f2d70743d9bcf84874e675821686877a6d1cf8792951613b576e86ac8bc65";
 hold(/^\d{8,20}$/.test(runId)&&typeof token==="string"&&token.length>=20&&/^[a-f0-9]{64}$/.test(key),"RUN_SCOPE");
 hold(bundle.length>1000&&bundle.length<1000000,"BUNDLE_SIZE");
 const bundleDigest=hash(bundle);
 let calls=0,requests=0,baseline=null,candidate=null,namespace=null,attempted=false,routeTouched=false,verified=false,closed=false,restored=false,step="preflight",failure=null;
 const start=clock(),forward=()=>hold(clock()-start<240000,"FORWARD_BUDGET");
 function allowed(path,method){if(method==="GET")return ["/subdomain",routePath,deploy+"?per_page=1"].includes(path)||[baseline,candidate].filter(Boolean).some(id=>path===script+"/versions/"+id||path===version+"/"+id+"?include=modules");return method==="POST"&&[version+"?deploy=false",deploy,deploy+"?force=true",routePath].includes(path);}
 async function api(path,method="GET",payload,cleanup=false){
  hold(allowed(path,method),"API_SCOPE");hold(++calls<=30,"API_BUDGET");if(!cleanup){forward();hold(calls<=23,"FORWARD_API_BUDGET");}
  const res=await send(root+path,{method,headers:{Authorization:"Bearer "+token,Accept:"application/json",...(payload?{"Content-Type":"application/json"}:{})},...(payload?{body:JSON.stringify(payload)}:{}),redirect:"error",signal:timeout(15000)});
  const j=await res.json();hold(res.ok&&j?.success===true,"CF_HTTP_"+res.status+"_CODES_"+(j?.errors??[]).map(x=>x.code).join("_"));return j.result;
 }
 async function active(cleanup=false){const row=(await api(deploy+"?per_page=1","GET",undefined,cleanup))?.deployments?.[0];hold(row&&uuid.test(row.id)&&row.versions?.length===1&&uuid.test(row.versions[0].version_id)&&Number(row.versions[0].percentage)===100,"TRAFFIC_SCOPE");return row;}
 const liveId=row=>row.versions[0].version_id,owns=row=>liveId(row)===candidate&&row.annotations?.["workers/message"]===marker;
 function bindingScope(bs,expanded=false){hold(Array.isArray(bs)&&bs.length===(expanded?4:2),"BINDINGS_COUNT");const d=bs.find(x=>x.name==="APP511_QA_DO"),s=bs.find(x=>x.name==="APP511_QA_RUN_KEY");hold(d?.type==="durable_object_namespace"&&d.class_name==="App511QaHandoff"&&(!d.script_name||d.script_name===target)&&hex.test(d.namespace_id??"")&&s?.type==="secret_text","BINDINGS_SCOPE");if(expanded){const db=bs.find(x=>x.name==="APP511_QA_DB"),r2=bs.find(x=>x.name==="APP511_QA_R2");hold(db?.type==="d1"&&(db.id??db.database_id)===dbId&&r2?.type==="r2_bucket"&&r2.bucket_name==="soridraw-qa-app768-r2","STORAGE_BINDINGS");}return d.namespace_id;}
 async function snapshot(id,expected){const meta=await api(script+"/versions/"+id),code=await api(version+"/"+id+"?include=modules");hold(meta?.id===id&&code?.id===id,"VERSION_ID");const observedNamespace=bindingScope(meta.resources?.bindings,id===candidate);if(id===baseline&&namespace===null)namespace=observedNamespace;hold(observedNamespace===namespace,"NAMESPACE_DRIFT");const rt=meta.resources?.script_runtime;hold(rt?.compatibility_date==="2026-08-28"&&JSON.stringify(rt.compatibility_flags)===JSON.stringify(["nodejs_compat"]),"RUNTIME_DRIFT");hold(code.modules?.length===1&&code.modules[0].name==="entry.mjs"&&typeof code.modules[0].content_base64==="string"&&hash(base64.decode(code.modules[0].content_base64))===expected,"BUNDLE_DRIFT");}
 async function routeState(cleanup=false){const x=await api(routePath,"GET",undefined,cleanup);hold(typeof x?.enabled==="boolean"&&x.previews_enabled===false,"ROUTE_SCOPE");return x.enabled;}
 async function setRoute(enabled,cleanup=false){await api(routePath,"POST",{enabled,previews_enabled:false},cleanup);}
 async function switchTo(id,annotation,cleanup=false){hold(id===baseline||id===candidate,"SWITCH_TARGET");const r=await api(cleanup?deploy+"?force=true":deploy,"POST",{strategy:"percentage",versions:[{version_id:id,percentage:100}],annotations:{"workers/message":annotation}},cleanup);hold(uuid.test(r?.id??""),"DEPLOY_ACK");return r.id;}
 try{
  const initial=await active();baseline=liveId(initial);hold(baseline==="483fc813-3dcb-4cca-89ed-d76a28090025","ORIGINAL_VERSION");
  // Script-level settings can describe the latest uploaded version rather than
  // the currently deployed version. Use the exact active version metadata.
  closed=await routeState()===false;hold(closed,"INGRESS_NOT_CLOSED");
  const sub=(await api("/subdomain"))?.subdomain;hold(sub==="soridraw-qa","SUBDOMAIN");
  await snapshot(baseline,oldDigest);
  log("APP511_QA_FINAL_ORIGINAL_BUNDLE_NAMESPACE_CLOSED=PASS");
  step="stage";
  const payload={main_module:"entry.mjs",compatibility_date:"2026-08-28",compatibility_flags:["nodejs_compat"],bindings:[{name:"APP511_QA_DO",type:"inherit",version_id:baseline},{name:"APP511_QA_RUN_KEY",type:"inherit",version_id:baseline},{name:"APP511_QA_DB",type:"d1",id:dbId},{name:"APP511_QA_R2",type:"r2_bucket",bucket_name:"soridraw-qa-app768-r2"}],modules:[{name:"entry.mjs",content_type:"application/javascript+module",content_base64:base64.encode(bundle)}],annotations:{"workers/message":marker}};
  const staged=await api(version+"?deploy=false","POST",payload);hold(uuid.test(staged?.id??"")&&staged.id!==baseline,"STAGED_VERSION");candidate=staged.id;
  await snapshot(candidate,bundleDigest);
  const before=await active();hold(before.id===initial.id&&liveId(before)===baseline&&await routeState()===false,"BASELINE_DRIFT");
  log("APP511_QA_FINAL_EXISTING_NAMESPACE_NEW_INACTIVE_VERSION=PASS");
  step="activate";attempted=true;
  const receipt=await switchTo(candidate,marker),live=await active();hold(live.id===receipt&&owns(live),"ACTIVATION_READBACK");
  step="temporary-ingress";routeTouched=true;await setRoute(true);hold(await routeState()===true,"INGRESS_READBACK");
  const base="https://"+target+"."+sub+".workers.dev";
  async function call(){hold(++requests<=42,"HTTP_SCOPE");forward();const r=await send(base+"/app511-final/"+manifest.run+"/status",{method:"POST",redirect:"error",signal:timeout(5000)});return {status:r.status,body:await r.json().catch(()=>null)};}
  await sleep(4000);
  step="scenario";await scenario(call);verified=true;log("APP511_QA_FINAL_CHAIN_CLIENT_CONFIRMED=PASS; RELEASE=HOLD");
 }catch(e){failure=String(e?.message??"UNKNOWN").replace(/[^a-zA-Z0-9_,.-]/g,"_").slice(0,180);log("APP511_QA_FINAL_HOLD="+step+":"+failure);}
 finally{
  if(routeTouched){try{await setRoute(false,true);closed=await routeState(true)===false;hold(closed,"INGRESS_OPEN");log("APP511_QA_FINAL_INGRESS_CLOSED=PASS");}catch{log("APP511_QA_FINAL_INGRESS_CLOSED=UNVERIFIED");}}
  // If no ingress mutation occurred, retain only the actual readback result.
  if(attempted){try{const now=await active(true);if(owns(now)){const ack=await switchTo(baseline,marker+"_RESTORE",true);const end=await active(true);hold(end.id===ack&&liveId(end)===baseline&&end.annotations?.["workers/message"]===marker+"_RESTORE","RESTORE_READBACK");restored=true;}else if(liveId(now)===baseline)restored=true;else hold(false,"EXTERNAL_TRAFFIC_DRIFT");log("APP511_QA_FINAL_ORIGINAL_TRAFFIC_RESTORED=PASS");}catch{log("APP511_QA_FINAL_ORIGINAL_TRAFFIC_RESTORED=UNVERIFIED");}}
  else restored=baseline==="483fc813-3dcb-4cca-89ed-d76a28090025";
  log(JSON.stringify({status:"APP511_QA_FINAL_FINAL",verified,closed,restored,attempted,routeTouched,calls,requests,paidBindings:0,productionMutations:0,baseline,candidate,failure}));
 }
 return {verified,closed,restored,attempted,routeTouched,calls,requests,failure};
}
try{
 const list=await data('/d1/database'),j=await list.json(),dbs=Array.isArray(j.result)?j.result:j.result?.databases;
 assert(list.ok&&j.success===true&&Array.isArray(dbs)&&dbs.length===1&&dbs[0].name==='soridraw-qa-app768-d1','QA_D1_SCOPE');
 dbId=dbs[0].uuid;assert.match(dbId,/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
 assert.equal((await listTables()).length,0,'TABLE_COLLISION');
 for(const k of keys)assert(await absent(k),'OBJECT_COLLISION');
 cleanupAllowed=true;
 result=await runPhysicalFinal511({send:fetch,hash:x=>createHash('sha256').update(x).digest('hex'),base64:{encode:x=>Buffer.from(x).toString('base64'),decode:x=>Buffer.from(x,'base64')},bundle:readFileSync(e.RUNNER_TEMP+'/app511-final.mjs'),key:manifest.keyDigest,token:e.CLOUDFLARE_QA_DEPLOY_TOKEN,runId:e.GITHUB_RUN_ID,scenario:async call=>{
  for(let i=0;i<36;i++){const r=await call();if(r.status===200&&r.body?.run===manifest.run){if(r.body?.finished===true&&r.body.phase==='FINISHED')return;if(r.body.phase==='FAILED'){const failure=String(r.body.failure??'');const stage=String(r.body.failedAt??'');throw Error('CLIENT_FAILED_'+(/^(?:QA511_[A-Z0-9_]+|(?:416|448)_PUBLIC_[A-Z0-9_]+|APP511_EXISTING_HOLD_[A-Z0-9_]+)$/.test(failure)?failure:'UNKNOWN')+'_AT_'+(/^[A-Z_]{1,40}$/.test(stage)?stage:'UNKNOWN'));}}await new Promise(r=>setTimeout(r,5000));}throw Error('LOCAL_CLIENT_DID_NOT_FINISH');
 },sleep:ms=>new Promise(r=>setTimeout(r,ms)),log:console.log,clock:Date.now,timeout:ms=>AbortSignal.timeout(ms),dbId,manifest});
}finally{
 // Never clean while the candidate can still be called. On an uncertain
 // restore, leave exact synthetic objects intact and report HOLD.
 if(cleanupAllowed&&result?.closed&&result?.restored){
  try{
   for(const k of keys){
    const r=await data(objectPath(k));
    if(r.status!==404){assert(r.ok,'R2_CLEANUP_READ');const v=await r.json();
     const item=k==='card.json'?v.card:k==='profile.json'?v.body?.data?.items?.[0]:v.payload?.data?.items?.[0];
     assert(item?.id===track&&item.ownerUid===uid,'R2_FOREIGN_OBJECT');
     const d=await data(objectPath(k),'DELETE');const j=await d.json();assert(d.ok&&j.success===true,'R2_CLEANUP_DELETE');
    }
    assert(await absent(k),'R2_CLEANUP_REMAINS');
   }
   for(const {name} of await listTables()){
    assert(tables.includes(name),'TABLE_SCOPE');const col=name.endsWith('_tracks')?'id':'track_id';
    const foreign=await d1('SELECT COUNT(*) AS n FROM '+name+' WHERE '+col+'<>?',[track]);assert.equal(foreign[0].n,0,'FOREIGN_ROW');
    await d1('DROP TABLE IF EXISTS '+name);
   }
   assert.equal((await listTables()).length,0,'D1_CLEANUP_REMAINS');cleaned=true;
  }catch(err){console.log('APP511_QA_FINAL_CLEANUP_HOLD='+String(err.message).slice(0,120));}
 }
 console.log(JSON.stringify({status:'APP511_QA_FINAL_CHAIN_CLOUD',workerVerified:result?.verified===true,ingressClosed:result?.closed===true,originalRestored:result?.restored===true,fixtureCleaned:cleaned,dataCalls,productionMutations:0,newWorkers:0,newNamespaces:0}));
 if(!result?.verified||!result?.closed||!result?.restored||!cleaned)process.exitCode=2;
}
