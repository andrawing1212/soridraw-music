// One bounded QA-only management request. No deploy or token enumeration.
// Existing protected APP583 is never a candidate execution target.
const QA='b60fcd62c679c64db19f0b0e0c2f3429';
const PROTECTED='soridraw-owner-qa-583';
const TARGET='soridraw-qa-app511-handoff';
const fail=reason=>{console.log('APP511_QA_RUNTIME_PREFLIGHT=HOLD_'+reason+'; CLOUD_MUTATIONS=0');process.exitCode=2;};
if(process.env.GITHUB_REPOSITORY!=='andrawing1212/soridraw-music'||process.env.GITHUB_REF!=='refs/heads/qa/app511-active-worker-bridge-1539'||process.env.GITHUB_EVENT_NAME!=='push'||process.env.GITHUB_RUN_ATTEMPT!=='1')throw Error('QA_RUN_SCOPE');
const token=process.env.CLOUDFLARE_QA_DEPLOY_TOKEN;
if(!token||token.length<20)fail('EXISTING_QA_DEPLOY_CREDENTIAL_MISSING');
else{
 let response;
 try{response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+QA+'/workers/scripts',{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(20000)});}
 catch{fail('QA_MANAGEMENT_TRANSPORT');}
 if(response){
  if(!response.ok)fail('QA_DEPLOY_CREDENTIAL_METADATA_HTTP_'+response.status);
  else{
   const body=await response.json().catch(()=>null);
   const rows=body?.result,info=body?.result_info;
   if(body?.success!==true||!Array.isArray(rows)||rows.length>100||rows.some(x=>typeof x?.id!=='string')||new Set(rows.map(x=>x.id)).size!==rows.length)fail('QA_INVENTORY_UNVERIFIED');
   else{
    const complete=typeof info?.total_count==='number'&&info.total_count===rows.length&&!(info.cursor||info.cursors?.after||info.total_pages>1);
    const target=rows.some(x=>x.id===TARGET),protectedPresent=rows.some(x=>x.id===PROTECTED);
    console.log(JSON.stringify({status:'APP511_QA_RUNTIME_METADATA',observedWorkers:rows.length,protectedPresent,app511TargetPresent:target,otherWorkers:rows.filter(x=>x.id!==PROTECTED&&x.id!==TARGET).length,complete,deployWritePermissionProven:false,cloudMutations:0}));
    if(!target)fail('NO_EXISTING_APP511_RUNTIME_OBSERVED');
    else fail('APP511_TARGET_BINDINGS_AND_COST_NOT_VERIFIED');
   }
  }
 }
}
