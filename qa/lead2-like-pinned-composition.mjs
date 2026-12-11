// Pure composition of the already-tested 355/091 source delta into the
// existing APP511 graph. Not a deployment adapter, no cloud access.
// The integrator owns version/binding/runtime/traffic/rollback validation.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {patchPinnedPublication091} from './lead2-profile-like-publication-guard.mjs';
const plan=JSON.parse(readFileSync(new URL('../scripts/app511-pinned-release-plan.json',import.meta.url),'utf8')).plan;
const digest=x=>createHash('sha256').update(x).digest('hex');
const rootName='owner-follow-replay-registration-p0.mjs';
const rootHash='6cc65b643c58cfc6b94f9dd0ad5bacbec269ee3ff7197b51af535f1dda901824';
const targets={
 preview:{name:'preview-entry.mjs',main:'preview-entry.mjs',patched:'0aa1931f59e7a7182d2b3ed49f546e00172cdad2c0213361c32b013bd366331f'},
 production:{name:'production-main.mjs',main:'entry.mjs',patched:'1d2030c568778638f107098fb22091b6b8568707c93bce40e7c7b7f1f384b61f'}
};
const check=(ok,code)=>{if(!ok)throw Error(code)};
function inventory(modules){
 check(Array.isArray(modules),'MODULES_HOLD');
 const map=new Map();
 for(const m of modules){
  check(typeof m?.name==='string'&&m.name&&!map.has(m.name)&&typeof m.content_base64==='string','MODULE_IDENTITY_HOLD');
  const bytes=Buffer.from(m.content_base64,'base64');
  check(bytes.toString('base64')===m.content_base64,'MODULE_ENCODING_HOLD');
  map.set(m.name,digest(bytes));
 }
 return map;
}
export function composePinnedLikes({environment,main,modules}){
 const t=targets[environment];check(Object.hasOwn(targets,environment)&&t,'ENVIRONMENT_HOLD');
 const original=inventory(modules);
 const expected=new Map(plan[environment].originalModules.map(m=>[m.name,m.sha256]));
 if(environment==='preview'&&main===rootName)expected.set(rootName,rootHash);
 else check(main===t.main,'MAIN_SELECTION_HOLD');
 check(original.size===expected.size&&[...expected].every(([k,v])=>original.get(k)===v),'ORIGINAL_GRAPH_DRIFT_HOLD');
 const next=modules.map(m=>{
  if(m.name!==t.name)return m;
  const source=Buffer.from(m.content_base64,'base64').toString('utf8');
  const {patched}=patchPinnedPublication091(source);
  check(digest(patched)===t.patched,'PATCHED_CORE_HASH_HOLD');
  return {...m,content_base64:Buffer.from(patched,'utf8').toString('base64')};
 });
 const out=inventory(next);
 check(out.size===original.size&&[...original].every(([k,v])=>out.get(k)===(k===t.name?t.patched:v)),'COMPANION_DRIFT_HOLD');
 return {main,modules:next,changedModule:t.name,changedHash:t.patched};
}
export function verifyComposition(environment,main,modules){
 const result=composePinnedLikes({environment,main,modules});
 assert.equal(result.main,main);
 assert.equal(result.modules.length,modules.length);
 for(let i=0;i<modules.length;i++){
  const m=modules[i],n=result.modules[i];
  if(m.name!==result.changedModule)assert.equal(n,m);
  else assert.deepEqual({...n,content_base64:m.content_base64},m);
 }
 // No provider payload, credential, bindings, or module content in logs.
 console.log('COMPOSITION_PASS',environment,main,result.changedModule,result.changedHash,modules.length);
 return result;
}
