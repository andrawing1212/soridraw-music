// #47170548545 and #47173041361 are reused. Only declaration-level active-core overlap resolution.
// No cloud mutations or user data access. A partial merge is never a releasable artifact.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import vm from 'node:vm';
import {posix,resolve} from 'node:path';
import {createRequire} from 'node:module';
import {runtimeModules,stripNewImports} from './app511-split-runtime-bundle.mjs';
import {resolveDeclarations,selfTest} from './app511-worker-declaration-merge.mjs';
import {verifyMergedCurated511} from './app511-curated-live-merge.mjs';
import {patchProductionCache103} from './app511-production-cache-compat.mjs';
import {patchProductionAdapter103,patchLocalClient103} from './app511-production-publication-bridge.mjs';
import {prepareVersionPlan511,assertActivationHold511} from './app511-version-release-plan.mjs';
import {rebasePinnedPlan511,APP511_RELEASE_PIN_SHA256} from './app511-release-pin.mjs';
import {patch448} from './app511-416-448-core-delta.mjs';
import {verifyIntegratedCost448} from './verify-app511-448-integrated-cost.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const PRE='soridraw-explore-preview',PRO='soridraw-explore-api';
const PRE_PIN='f9d0076b-e3b6-4743-b06f-a6ac4aa4f473',PRO_PIN='b19828b2-e6d4-4b70-8b5b-2afe2bccfc32';
const CORE='preview-entry.mjs',MAIN='owner-follow-entry-607.mjs';
const CORE_SHA='1a04794f666e524734f548ec153c062401bfbd4024ff9dbb45fab036b40c41f4';
async function linkedNamed(mods,coreName=CORE){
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
 return Object.getOwnPropertyNames(map.get(coreName).namespace).sort();
}
async function main(){
 // Reuse #47176886364; materialize its exact candidate without rerunning old fixtures.
 const [oldPath,newPath,mode,out,canonicalPath,basePlanPath]=process.argv.slice(2);
 const materialize=mode==='--materialize-only';
 assert(materialize&&out&&canonicalPath&&basePlanPath&&process.argv.length===8,'MODE');
 let prepared=null;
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
  // Reuse #47178584247's existing PREVIEW runtime and binding PASS.
  const prodCore=productionModules.find(m=>m.name==='production-main.mjs');
  assert(prodCore&&sha(prodCore.source)==='6c67fce027f438d6e9b68a4e4ec22621c5fe19d94e408d6251c106360b7150e0','PRODUCTION_CORE_PIN');
  const prod=resolveDeclarations(prodCore.source,old,next);
  console.log(JSON.stringify({status:'APP511_PRODUCTION_COMPOSITION',conflicts:prod.conflicts,stats:prod.stats}));
  assert(prod.source!==null,'PRODUCTION_COMPOSITION_HOLD');
  const prodComposed=patchProductionCache103(prodCore.source,split.preamble+prod.source);
  assert.equal(sha(prodComposed),'204260d05c1befe0dfd06abf86da38a1070eaf24aec48afcbd53709b0bfad8af','PRODUCTION_103_EXACT_CORE');
  console.log('PRODUCTION_103_EXACT_CORE=PASS');
  const ast=ts.createSourceFile('candidate.mjs',prodComposed,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
  const names=['handleMusicNotePublicationContent511','syncCuratedPublicationResults307','catalogOwnerFieldsChanged103'];
  const found=Object.fromEntries(names.map(name=>[name,ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name)]));
  assert(found[names[0]]&&found[names[1]],'CONTENT_OR_CURATED_CONTRACT_MISSING');
  const curated=found[names[1]].getText(ast);
  const note1681Contract={contentRoute:prodComposed.includes('/v1/music-note-publication-content'),writerFence:prodComposed.includes('SORIDRAW_CATALOG_ALL_WRITERS_READY_103'),curatedContentOnly:curated.includes('contentOnly511'),curatedMissingObjectGuard:curated.includes('CURATED_LEGACY_OBJECT_PENDING_475'),curatedInvalidObjectGuard:curated.includes('CURATED_LEGACY_OBJECT_INVALID_475'),curatedConflictGuard:curated.includes('CURATED_LEGACY_CONFLICT_475'),curatedFunctionSha256:sha(curated)};
  console.log('NOTE1681_EXACT_CONTRACT='+JSON.stringify(note1681Contract));
  assert(note1681Contract.contentRoute&&note1681Contract.writerFence,'CONTENT_WRITER_CONTRACT_MISSING');
  const original=curated;
  const walk=n=>{const out=[n];ts.forEachChild(n,x=>{out.push(...walk(x));});return out;};
  const nodes=walk(found[names[1]]);
  const guards=nodes.filter(n=>ts.isIfStatement(n)&&n.thenStatement.getText(ast).includes('throw Error(')&&/CURATED_(LEGACY_(BUCKET|OBJECT)|PUBLIC_DETAIL)_/.test(n.thenStatement.getText(ast)));
  const edits=[];
  const isStrict='results.some(item => item?.ok === true && item?.contentOnly511 === true && item?.status === "public")';
  for(const g of guards){
    const condition=g.expression.getText(ast);
    if(condition!=='curatedWriterShadowEnabled471(env)')continue;
    edits.push({start:g.expression.getStart(ast)-found[names[1]].getStart(ast),end:g.expression.end-found[names[1]].getStart(ast),text:'('+condition+' || '+isStrict+')'});
  }
  const absent=nodes.filter(n=>ts.isIfStatement(n)&&n.expression.getText(ast).replace(/\s+/g,'')==='result.contentOnly511&&!previous');
  assert.equal(absent.length,1,'CURATED_ABSENT_GUARD_ANCHOR');
  edits.push({start:absent[0].thenStatement.getStart(ast)-found[names[1]].getStart(ast),end:absent[0].thenStatement.end-found[names[1]].getStart(ast),text:'throw Error("CURATED_CONTENT_MEMBER_DETAIL_PENDING_1681");'});
  assert(edits.length>=5,'CURATED_MINIMAL_GUARD_ANCHORS');
  let fixed=original;for(const e of edits.sort((a,b)=>b.start-a.start))fixed=fixed.slice(0,e.start)+e.text+fixed.slice(e.end);
  assert.equal(sha(fixed),'beda024b3cc5290b68809fa990d97c091cd3695c563db9b2b14eeffd40f5e9ab','REUSED_CURATED_FIX');
  const repairedCore=prodComposed.slice(0,found[names[1]].getStart(ast))+fixed+prodComposed.slice(found[names[1]].end);
  assert.equal(sha(repairedCore),'76738138b8330032a67fde38c3091da45de8fcbebb2f88567ecc878f842c0f43','REUSED_CORE_PIN');
  const prodCandidate=productionModules.map(m=>m.name==='production-main.mjs'?{...m,source:repairedCore}:m.name==='release-shared-like-scheduler.mjs'?{...m,source:patchProductionAdapter103(m.source)}:m).concat(extra.map(m=>m.name==='app511/publication-recovery-client-103.mjs'?{...m,source:patchLocalClient103(m.source)}:m));
  // Link existing production ingress + new exact modules; do not evaluate live data.
  if(!materialize)await linkedNamed(prodCandidate,'production-main.mjs');
  const result=prepareVersionPlan511({preMeta,prodMeta,preMods:mods,prodMods:productionModules,preCandidate:candidate,prodCandidate,preSchedule,prodSchedule});
  assert.equal(assertActivationHold511(result.plan),false);
  assert.equal(result.digest,'fdf44a672449aa48584e2fb7c95421fc9e8fbf27cd0b914686834afe758a7962','PLAN_DRIFT');
  const latest=rebasePinnedPlan511(result.plan);
  const baseline=JSON.parse(readFileSync(basePlanPath,'utf8'));
  assert.equal(baseline.digest,'500ade02d88a232f5668c0368a12e3b772b41ff9ae3faa197f248e894a1a9cd4');
  assert.equal(sha(JSON.stringify(baseline.plan)),baseline.digest);
  assert.deepEqual(latest.plan,baseline.plan,'EXACT_BASE_PLAN');
  const canonical=readFileSync(canonicalPath,'utf8');
  const patch=(mods,name)=>mods.map(m=>m.name===name?{...m,source:patch448(ts,name,m.source,canonical)}:m);
  const pre448=patch(candidate,CORE),prod448=patch(prodCandidate,'production-main.mjs');
  await linkedNamed(pre448,CORE);await linkedNamed(prod448,'production-main.mjs');
  const plan=structuredClone(baseline.plan);
  for(const [target,mods,name] of [[plan.preview,pre448,CORE],[plan.production,prod448,'production-main.mjs']]){
   const hashes=mods.map(m=>({name:m.name,sha256:sha(m.source)})).sort((a,b)=>a.name.localeCompare(b.name));
   assert.deepEqual(hashes.filter(m=>m.name!==name),target.candidateModules.filter(m=>m.name!==name),'OTHER_MODULE_DRIFT');
   target.candidateModules=hashes;
  }
  assert.equal(assertActivationHold511(plan),false);
  prepared={plan,digest:sha(JSON.stringify(plan))};
  assert.equal(prepared.digest,'475b15ef57060e388f3d42ce4b67be59d51d5a2e155bf594f6e5b390fcd29156');
  console.log('APP511_416_448_DERIVED_PLAN='+JSON.stringify(prepared));
  const require=createRequire(process.env.APP511_RUNTIME_TOOLS);
  assert.equal(require('workerd/package.json').version,'1.20260828.1');
  assert.equal(require('miniflare/package.json').version,'4.20260730.0');
  const {Miniflare}=require('miniflare');
  // Reconfirm pins before isolating tests. The only authenticated transport is GET.
  await Promise.all([active(PRE,PRE_PIN),active(PRO,PRO_PIN)]);
  delete process.env.CLOUDFLARE_API_TOKEN;
  for(const [mods,meta,name] of [[pre448,preMeta,CORE],[prod448,prodMeta,'production-main.mjs']]){
   assert.equal(meta.resources.script_runtime.compatibility_date,'2026-08-28');
   try{await verifyIntegratedCost448(Miniflare,mods,meta,name);}catch(e){console.error('ISOLATED_QA_FAILURE',e.name,String(e.message).slice(0,600),String(e.stack).split('\n').filter(x=>x.includes('verify-app511-448-integrated-cost')).slice(0,3).join('\n'));throw e;}
  }

 }
 if(materialize){
  assert(prepared,'PLAN_NOT_MATERIALIZED');
  // Publish only the derived plan (hashes, metadata pins), never raw provider responses.
  writeFileSync(out,JSON.stringify(prepared,null,2)+'\n',{flag:'wx',mode:0o600});
  console.log('APP511_MATERIALIZED_PLAN_SHA256='+prepared.digest+'; PRIOR_TESTS_REUSED; RELEASE=HOLD; CLOUD_WRITES=0');
 }else console.log('APP511_TARGETED_DECLARATION_PREPARATION=COMPLETE;RELEASE=HOLD;CLOUD_WRITES=0');
}
await main().catch(e=>{console.error('APP511_DECLARATION_HOLD',e?.code==='ERR_ASSERTION'?e.message.split('\n')[0]:e?.name||'ERROR');process.exitCode=1;});
