// SOURCE ONLY. Alternate private default ingress after native named binding failure.
// Deployment is HOLD until exact Owner Worker exposure (all routes/domains),
// independent review, unchanged bindings and same-version restore are proven.
// Uses existing probe helper; no DO, reservation, alarm or storage operation.
import {probeOwnerBridgeReadOnly,PROBE_PATH} from './owner-follow-p0-readonly-probe.mjs';

export function wrapOwnerDefaultProbe(original,{nonceHash,expiresAt,now=Date.now}={}){
 if(typeof original?.fetch!=='function'||!/^[0-9a-f]{64}$/.test(nonceHash||'')||
    !Number.isSafeInteger(expiresAt)||expiresAt<=now()||expiresAt>now()+10*60_000)
   throw Error('P0_DEFAULT_PROBE_SCOPE_HOLD');
 return {...original,async fetch(request,env,ctx){
  // All existing routes/methods and expired diagnostic requests retain
  // exact original behavior. No change to reserve path or any DO entrypoint.
  if(now()>expiresAt||request.method!=='POST'||
     new URL(request.url).pathname!==PROBE_PATH||
     !request.headers.has('X-Soridraw-P0-Probe'))
    return original.fetch.call(original,request,env,ctx);
  // Prior exact probe verifies preview environment, nonce digest, expiry;
  // constant invalid ticket only. Never uses real reservation/UID/epoch.
  return probeOwnerBridgeReadOnly(request,env,nonceHash,expiresAt,now);
 }};
}

// Re-export original named exports (including existing DO class) unchanged.
// No script, route, custom domain, schedule, namespace or binding creation.
export function buildOwnerDefaultProbeEntry({nonceHash,expiresAt,now=Date.now()}={}){
 if(!/^[0-9a-f]{64}$/.test(nonceHash||'')||!Number.isSafeInteger(expiresAt)||
    expiresAt<=now||expiresAt>now+10*60_000)throw Error('P0_DEFAULT_PROBE_SCOPE_HOLD');
 return 'import original from "./worker.js";\n'+
  'export * from "./worker.js";\n'+
  'import {wrapOwnerDefaultProbe} from "./owner-follow-p0-default-probe.mjs";\n'+
  'export default wrapOwnerDefaultProbe(original,{nonceHash:'+JSON.stringify(nonceHash)+',expiresAt:'+expiresAt+'});\n';
}
