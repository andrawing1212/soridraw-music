// Pure shared scheduler composition. No network, credentials, upload or traffic.
import {readFileSync} from 'node:fs';
import {hash} from './server-active-public-like-cadence-patch.mjs';
import {patchGuardedActiveCadence} from './server-active-public-like-cadence-guarded.mjs';
const plan=JSON.parse(readFileSync(new URL('../scripts/app511-pinned-release-plan.json',import.meta.url),'utf8')).plan;
export const guardedSharedPins=Object.freeze({
 version:'8e3295fe-a71d-4896-b1ae-d19d329da232',
 deployment:'29106e95-6c17-4cc7-829f-ef0d7667d3c2',
 main:'owner-follow-replay-registration-p0.mjs',
 rootHash:'6cc65b643c58cfc6b94f9dd0ad5bacbec269ee3ff7197b51af535f1dda901824',
 core:'preview-entry.mjs',
 originalCore:'0aa1931f59e7a7182d2b3ed49f546e00172cdad2c0213361c32b013bd366331f',
 candidateCore:'0e117b1bdeb33d0efa38d3c4e927d8c04923ce3a73f31c57eb20ceae7b2405e1',
 moduleCount:16
});
const check=(ok,code)=>{if(!ok)throw Error(code)};
function inventory(modules){
 check(Array.isArray(modules),'MODULES_HOLD');
 const map=new Map();
 for(const m of modules){
  check(typeof m?.name==='string'&&m.name&&!map.has(m.name)&&typeof m.content_base64==='string','MODULE_IDENTITY_HOLD');
  const bytes=Buffer.from(m.content_base64,'base64');
  check(bytes.toString('base64')===m.content_base64,'MODULE_ENCODING_HOLD');
  map.set(m.name,hash(bytes));
 }
 return map;
}
export function composeGuardedSharedCadence({environment,version,deployment,main,modules}){
 const p=guardedSharedPins;
 check(environment==='preview','ENVIRONMENT_HOLD');
 check(version===p.version&&deployment===p.deployment,'ACTIVE_IDENTITY_HOLD');
 check(main===p.main,'MAIN_SELECTION_HOLD');
 const expected=new Map(plan.preview.originalModules.map(m=>[m.name,m.sha256]));
 check(expected.size===p.moduleCount-1&&expected.has(p.core)&&!expected.has(p.main),'PLAN_GRAPH_HOLD');
 expected.set(p.core,p.originalCore);
 expected.set(p.main,p.rootHash);
 const original=inventory(modules);
 check(original.size===p.moduleCount&&[...expected].every(([k,v])=>original.get(k)===v),'ORIGINAL_GRAPH_DRIFT_HOLD');
 const next=modules.map(m=>m.name===p.core?{...m,content_base64:patchGuardedActiveCadence(Buffer.from(m.content_base64,'base64')).toString('base64')}:m);
 const out=inventory(next);
 check(out.size===original.size&&[...original].every(([k,v])=>out.get(k)===(k===p.core?p.candidateCore:v)),'CANDIDATE_GRAPH_HOLD');
 return {main,modules:next,changedModule:p.core,changedHash:p.candidateCore};
}
