// Source-only orchestration contract, not an executable Cloudflare deployer.
// No network, filesystem, credentials, or real data access in this module.
// Runtime adapter and independent review must be approved before use.
const BASE='c71d7c12-ace4-4405-ab1a-d8c651c90559';
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const same=(a,b)=>Array.isArray(a)&&a.length===b.length&&b.every(v=>a.some(x=>x.version_id===v.version_id&&Number(x.percentage)===v.percentage));
const original=[{version_id:BASE,percentage:100}];
export function makeZeroTrafficPlan(candidate){
 if(!UUID.test(candidate||'')||candidate===BASE)throw Error('CANDIDATE_HOLD');
 return [{version_id:BASE,percentage:100},{version_id:candidate,percentage:0}];
}
export async function runZeroTrafficDiagnostic(port,candidate,{reviewPassed=false,privateIngressVerified=false,bindingParityVerified=false,restoreAvailable=false,exclusiveLock=false}={}){
 if(!reviewPassed||!privateIngressVerified||!bindingParityVerified||!restoreAvailable||!exclusiveLock)
   throw Error('PREREQUISITES_HOLD');
 const target=makeZeroTrafficPlan(candidate);
 if(!same(await port.readDeployment(),original))throw Error('BASE_DRIFT');
 let activationAttempted=false, result='NOT_RUN';
 try {
   activationAttempted=true;
   await port.deploy(target,{force:false});
   if(!same(await port.readDeployment(),target))throw Error('ZERO_TRAFFIC_READBACK_HOLD');
   // Exactly one call, no retry. Candidate response must match a fixed code.
   const response=await port.callOnce(candidate);
   const codes=new Set(['REPLAY_SERVICE_ABSENT','OWNER_BRIDGE_FORMAT_INVALID','REPLAY_CAPABILITY_DENIED','REPLAY_ROUTE_NOT_FOUND','REPLAY_DISABLED','REPLAY_OTHER_503','BRIDGE_AUTH_AND_TICKET_GATE_PASS','REPLAY_OTHER_400','UNEXPECTED_RESPONSE_NO_RETRY','REPLAY_TRANSPORT_FAILED']);
   if(!codes.has(response))throw Error('PROBE_RESULT_HOLD');
   result=response;
 }finally{
   if(activationAttempted){
     const live=await port.readDeployment();
     // Do not overwrite an unrelated concurrent deployment even after failure.
     if(!same(live,target)&&!same(live,original))throw Error('RESTORE_CONCURRENT_DRIFT_HOLD');
     if(!same(live,original))await port.deploy(original,{force:false});
     if(!same(await port.readDeployment(),original))throw Error('RESTORE_READBACK_HOLD');
   }
 }
 return {result,restored:true};
}
