// #47170548545 and #47173041361 are reused. Only declaration-level active-core overlap resolution.
// No cloud mutations or user data access. A partial merge is never a releasable artifact.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {posix,resolve} from 'node:path';
import {createRequire} from 'node:module';
import {runtimeModules,stripNewImports} from './app511-split-runtime-bundle.mjs';
import {resolveDeclarations,selfTest} from './app511-worker-declaration-merge.mjs';
import {verifyMergedCurated511} from './app511-curated-live-merge.mjs';
import {checkReleaseBindings,verifyExactCandidateRuntime} from './verify-app511-exact-runtime-release-safety.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const PRE='soridraw-explore-preview',PRO='soridraw-explore-api';
const PRE_PIN='f9d0076b-e3b6-4743-b06f-a6ac4aa4f473',PRO_PIN='b19828b2-e6d4-4b70-8b5b-2afe2bccfc32';
const CORE='preview-entry.mjs',MAIN='owner-follow-entry-607.mjs';
const CORE_SHA='1a04794f666e524734f548ec153c062401bfbd4024ff9dbb45fab036b40c41f4';
async function linked(mods){
 const ctx=vm.createContext({}),map=new Map();
 for(const m of mods){assert(!map.has(m.name));map.set(m.name,new vm.SourceTextModule(m.source,{context:ctx,identifier:m.name}));}
 const cloud=new vm.SyntheticModule(['DurableObject','WorkerEntrypoint','RpcTarget','env','ctx','waitUntil','exports'],function(){},{context:ctx});
 const resolve=(spec,ref)=>{
  if(spec==='cloudflare:workers')return cloud;
  assert(spec.startsWith('./')||spec.startsWith('../'),'UNEXPECTED_MODULE_IMPORT');
  const name=posix.normalize(posix.join(posix.dirname(ref.identifier),spec));
  assert(map.has(name),'MISSING_MODULE_IMPORT');return map.get(name);
 };
 for(const m of map.values())if(m.status==='unlinked')await m.link(resolve);
 return Object.getOwnPropertyNames(map.get(CORE).namespace).sort();
}
async function main(){
 // Reuse #47176886364; materialize its exact candidate without rerunning old fixtures.
 const [oldPath,newPath]=process.argv.slice(2);
 const old=readFileSync(oldPath,'utf8'),newBundle=readFileSync(newPath,'utf8');
 assert.equal(sha(old),'deb3122bcccb897e832de1be4e659438029a700e7ea3d0300c8d65473713fc6d','SPLIT_BASE_DRIFT');
 assert.equal(sha(newBundle),'d4f48fa0f1f19cf6eeedf6594a89d3b82fd2400d028a321ff9604a61353ce77f','SPLIT_CANDIDATE_DRIFT');
 const ts=createRequire(import.meta.url)(process.env.APP511_TYPESCRIPT_PATH);
 const split=stripNewImports(newBundle,ts),next=split.source;
 const extra=runtimeModules(resolve('cloudflare/explore-worker'));
 const token=process.env.CLOUDFLARE_API_TOKEN;assert(token&&token.length>10,'TOKEN_REQUIRED');
 const root='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers';
 const get=async path=>{
  const r=await fetch(root+path,{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(30000)});
  assert(r.ok,'CF_GET_HTTP_'+r.status);const j=await r.json();assert(j.success===true&&j.result,'CF_GET_RESPONSE');return j.result;
 };
 const active=async(name,pin)=>{
  const v=(await get('/scripts/'+name+'/deployments?per_page=1')).deployments?.[0]?.versions;
  assert(v?.length===1&&v[0].version_id===pin&&Number(v[0].percentage)===100,'ACTIVE_VERSION_DRIFT');
 };
 await Promise.all([active(PRE,PRE_PIN),active(PRO,PRO_PIN)]);
 const bundle=await get('/workers/'+PRE+'/versions/'+PRE_PIN+'?include=modules');
 const mods=bundle.modules?.map(m=>({name:m.name,source:Buffer.from(m.content_base64,'base64').toString('utf8')}));
 assert(mods?.length===15&&new Set(mods.map(m=>m.name)).size===15&&mods.some(m=>m.name===MAIN),'MODULE_INVENTORY');
 const core=mods.find(m=>m.name===CORE);assert(core&&sha(core.source)===CORE_SHA,'ACTIVE_CORE_PIN');
 const r=resolveDeclarations(core.source,old,next);
 console.log(JSON.stringify({status:r.source===null?'APP511_DECLARATION_OVERLAP_HOLD':'APP511_DECLARATION_COMPOSITION_CANDIDATE',stats:r.stats,conflicts:r.conflicts}));
 if(r.source!==null){
  // Imports are explicit audited modules, never pasted into the live global scope.
  const composed=split.preamble+r.source;
  const candidate=mods.map(m=>m.name===CORE?{...m,source:composed}:m).concat(extra);
  assert.equal(sha(composed),'a906e00df4533f149f19cf1b56987a85fabae817e33f8c8882132a9b9d20592e','REUSED_PASS_HASH_DRIFT');
  assert(r.source.includes('/v1/music-note-publication-content')&&r.source.includes('SORIDRAW_CATALOG_ALL_WRITERS_READY_103'),'MISSING_NEW_CONTRACT');
  const [preMeta,prodMeta,preSchedule,prodSchedule,prodBundle]=await Promise.all([
   get('/scripts/'+PRE+'/versions/'+PRE_PIN),get('/scripts/'+PRO+'/versions/'+PRO_PIN),
   get('/scripts/'+PRE+'/schedules'),get('/scripts/'+PRO+'/schedules'),
   get('/workers/'+PRO+'/versions/'+PRO_PIN+'?include=modules')]);
  assert(preMeta.id===PRE_PIN&&prodMeta.id===PRO_PIN,'VERSION_METADATA_PIN');
  const productionModules=prodBundle.modules.map(m=>({name:m.name,source:Buffer.from(m.content_base64,'base64').toString('utf8')}));
  // The metadata and scheduler identity checks from #47178290620 are reused.
  // Inspect only the actual production cache access contract against the
  // immutable active module. Never bind a substitute to a shared data bucket.
  const prodCore=productionModules.find(m=>m.name==='production-main.mjs');
  assert(prodCore,'PRODUCTION_CORE_MODULE_MISSING');
  const sf=ts.createSourceFile('active.mjs',prodCore.source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
  assert.equal(sf.parseDiagnostics.length,0);
  const cacheHelpers=[];
  for(const node of sf.statements){
   const code=node.getText(sf);
   if(code.length<3000&&code.includes('EXPLORE_CACHE')&&code.includes('PROFILE_MEDIA')&&(ts.isVariableStatement(node)||ts.isFunctionDeclaration(node))){
    const name=ts.isFunctionDeclaration(node)?node.name?.text:node.declarationList.declarations[0]?.name.getText(sf);
    if(name&&/^[\w$]+$/.test(name))cacheHelpers.push({name,profileFallback:/EXPLORE_CACHE[\s\S]{0,160}(?:\|\||\?\?)[\s\S]{0,160}PROFILE_MEDIA/.test(code),environmentGuard:code.includes('SORIDRAW_ENVIRONMENT')});
   }
  }
  console.log(JSON.stringify({status:'APP511_PRODUCTION_CACHE_CONTRACT',activeCore:sha(prodCore.source),helpers:cacheHelpers}));
  const meta=checkReleaseBindings(preMeta,prodMeta,preSchedule,prodSchedule,productionModules);
  // A later run must not expose live credentials to the isolated runtime.
  delete process.env.CLOUDFLARE_API_TOKEN;
  try{await verifyExactCandidateRuntime(candidate,mods,meta);}catch(e){console.log('APP511_RUNTIME_HOLD',e?.name,e?.code??'NO_CODE',e?.code==='ERR_ASSERTION'?e.message.split('\n')[0]:'');throw e;}
  console.log('APP511_RELEASE_HOLD: catalog binding absent; all-writers readiness and in-flight drain unproven; old APP481 release gate not authorized; rollback must retain compatible Worker and journals');
 }
 await Promise.all([active(PRE,PRE_PIN),active(PRO,PRO_PIN)]);
 console.log('APP511_TARGETED_DECLARATION_PREPARATION=COMPLETE;RELEASE=HOLD;CLOUD_WRITES=0');
}
await main().catch(e=>{console.error('APP511_DECLARATION_HOLD',e?.code==='ERR_ASSERTION'?e.message.split('\n')[0]:e?.name||'ERROR');process.exitCode=1;});
