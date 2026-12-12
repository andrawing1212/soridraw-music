// OFFLINE stage-connection candidate for the 466 like-count composition (#1889).
//
// Pure local transform: reads an explicit manifest + the exact active module bytes
// from LOCAL files, applies patchCuratedLikeCount466 to the core module, verifies
// that every companion module is byte-identical, and writes the result artifacts.
// It has NO network, NO provider token use, NO upload/activation/traffic code, and
// does not reuse the old execution branch, approval token or trigger of
// qa/lead1-liked-guard-stage.mjs (reference only, commit d71d61f4c1, blob fb7f6644).
// A later, separately approved and reviewed stage/activation path may consume the
// artifacts; nothing here grants that authority.
//
// Fail closed: no default pin, no inferred pin, no "close enough" input. Missing or
// mismatching manifest/core/inventory/recovery identity => HOLD, nothing written.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';
import {resolve,basename,dirname,join,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {patchCuratedLikeCount466,ACTIVE_466_CORE_PINS} from './server-466-like-count-composition.mjs';

const here=dirname(fileURLToPath(import.meta.url));
const repoRoot=resolve(here,'..');
const sha256=x=>createHash('sha256').update(x).digest('hex');
const gitBlobSha1=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const hold=code=>{throw Error(code)};
const need=(ok,code)=>{if(!ok)hold(code)};
const HEX64=/^[0-9a-f]{64}$/,HEX40=/^[0-9a-f]{40}$/,UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const ENVIRONMENTS=new Set(['preview','production']);

// Stated, fixed limits of this candidate (recorded in every result).
export const STAGE_LIMITATIONS=Object.freeze([
 'R2_ETAG_FENCE_ONLY: only a writer that changes the curated R2 object is fenced; a D1-only track_stats settlement from another environment/legacy writer that leaves the ETag unchanged is NOT fenced and converges at the next 448 window of that track',
 'D1_WRITER_RACE_UNRESOLVED: no extra D1 re-read is added (cost rule); live writer authority/concurrency is not proven here',
 'INPUT_BYTES_UNVERIFIED_UNTIL_PROVIDED: only a manifest + bytes supplied by the integrator can make a live-eligible result; fixture results are never live-eligible',
 'NO_PROVIDER_ACTION: this tool performs no upload, deployment, traffic change, restore or provider read',
]);

export const MANIFEST_TEMPLATE=Object.freeze({
 schema:1,
 environment:null,            // 'preview' | 'production'
 activeVersionId:null,        // exact active Worker version id (recorded, not queried)
 coreModule:null,             // exact core module name inside the active version
 mainModule:null,             // exact main module name
 coreInputSha256:null,        // exact sha256 of the ACTIVE core bytes supplied by the integrator
 inventory:null,              // [{name,sha256}] COMPLETE module inventory of the active version
 expectedOutputCoreSha256:null,// optional pin of the composed core; null => record only
 recoveryIdentity:null,       // [{path,gitBlobSha1}] repo recovery files that must be unchanged
});

export function validateManifest(m){
 need(m&&typeof m==='object'&&!Array.isArray(m)&&m.schema===1,'STAGE_MANIFEST_SCHEMA_HOLD');
 const keys=Object.keys(MANIFEST_TEMPLATE);
 need(keys.every(k=>Object.hasOwn(m,k))&&Object.keys(m).every(k=>keys.includes(k)),'STAGE_MANIFEST_KEYS_HOLD');
 need(ENVIRONMENTS.has(m.environment),'STAGE_MANIFEST_ENV_HOLD');
 need(UUID.test(String(m.activeVersionId||'')),'STAGE_MANIFEST_VERSION_HOLD');
 for(const k of ['coreModule','mainModule'])
  need(typeof m[k]==='string'&&m[k]&&m[k]===basename(m[k])&&!m[k].includes('\\'),'STAGE_MANIFEST_MODULE_NAME_HOLD');
 need(HEX64.test(String(m.coreInputSha256||'')),'STAGE_MANIFEST_CORE_PIN_HOLD');
 need(m.expectedOutputCoreSha256===null||HEX64.test(String(m.expectedOutputCoreSha256)),'STAGE_MANIFEST_OUTPUT_PIN_HOLD');
 need(Array.isArray(m.inventory)&&m.inventory.length>=2,'STAGE_MANIFEST_INVENTORY_HOLD');
 const names=new Set();
 for(const row of m.inventory){
  need(row&&typeof row.name==='string'&&row.name===basename(row.name)&&HEX64.test(String(row.sha256||''))&&!names.has(row.name),'STAGE_MANIFEST_INVENTORY_ROW_HOLD');
  names.add(row.name);
 }
 need(names.has(m.coreModule)&&names.has(m.mainModule),'STAGE_MANIFEST_INVENTORY_SCOPE_HOLD');
 need(m.inventory.find(r=>r.name===m.coreModule).sha256===m.coreInputSha256,'STAGE_MANIFEST_CORE_INVENTORY_MISMATCH_HOLD');
 need(Array.isArray(m.recoveryIdentity)&&m.recoveryIdentity.length>=1,'STAGE_MANIFEST_RECOVERY_HOLD');
 for(const r of m.recoveryIdentity)
  need(r&&typeof r.path==='string'&&r.path.startsWith('server-source/recovery/')&&!r.path.includes('..')&&HEX40.test(String(r.gitBlobSha1||'')),'STAGE_MANIFEST_RECOVERY_ROW_HOLD');
 return m;
}

// modules: [{name,bytes:Buffer}] exactly as provided by the integrator (private bytes).
export function stageOffline(manifest,modules,{pins=ACTIVE_466_CORE_PINS,fixtureMode=false,repo=repoRoot}={}){
 const m=validateManifest(manifest);
 need(Array.isArray(modules)&&modules.every(x=>x&&typeof x.name==='string'&&Buffer.isBuffer(x.bytes)),'STAGE_MODULES_SHAPE_HOLD');
 // (a) input pin: explicit, exact, never replaced or guessed
 const byName=new Map();
 for(const x of modules){need(!byName.has(x.name),'STAGE_MODULES_DUPLICATE_HOLD');byName.set(x.name,x.bytes)}
 need(byName.size===m.inventory.length&&m.inventory.every(r=>byName.has(r.name)&&sha256(byName.get(r.name))===r.sha256),'STAGE_INPUT_INVENTORY_MISMATCH_HOLD');
 const coreBytes=byName.get(m.coreModule);
 need(sha256(coreBytes)===m.coreInputSha256,'STAGE_INPUT_CORE_MISMATCH_HOLD');
 const pinsAreActive=pins===ACTIVE_466_CORE_PINS;
 need(fixtureMode===true||pinsAreActive,'STAGE_PIN_OVERRIDE_REQUIRES_FIXTURE_HOLD');
 need(HEX64.test(String(pins?.[m.environment]||'')),'STAGE_PIN_MISSING_HOLD');
 need(m.coreInputSha256===pins[m.environment],'STAGE_INPUT_PIN_NOT_ACTIVE_466_HOLD');
 // (c) recovery/original identity: archive sources must be exactly the recorded blobs
 const verified=[];
 for(const r of m.recoveryIdentity){
  const abs=resolve(repo,r.path);
  need(abs.startsWith(resolve(repo,'server-source','recovery')+sep)&&existsSync(abs),'STAGE_RECOVERY_MISSING_HOLD');
  const actual=gitBlobSha1(readFileSync(abs));
  need(actual===r.gitBlobSha1,'STAGE_RECOVERY_DRIFT_HOLD');
  verified.push({path:r.path,gitBlobSha1:actual});
 }
 // compose through the reviewed composition; its own pin check stays ON for live input
 const composed=patchCuratedLikeCount466(coreBytes,{environment:m.environment,allowUnpinned:fixtureMode===true});
 need(composed.inputHash===m.coreInputSha256&&sha256(composed.bytes)===composed.hash,'STAGE_COMPOSE_HASH_HOLD');
 // deterministic: a second pure run gives identical bytes
 need(patchCuratedLikeCount466(coreBytes,{environment:m.environment,allowUnpinned:fixtureMode===true}).hash===composed.hash,'STAGE_NONDETERMINISTIC_HOLD');
 const checked=spawnSync(process.execPath,['--input-type=module','--check'],{input:composed.bytes,encoding:'utf8',maxBuffer:8*1024*1024});
 need(checked.status===0&&!checked.error,'STAGE_CORE_SYNTAX_HOLD');
 // (b) output pin
 need(m.expectedOutputCoreSha256===null||m.expectedOutputCoreSha256===composed.hash,'STAGE_OUTPUT_PIN_MISMATCH_HOLD');
 need(composed.hash!==m.coreInputSha256,'STAGE_EMPTY_DELTA_HOLD');
 // companions: everything except the core is byte-identical (also the main module)
 const outModules=modules.map(x=>x.name===m.coreModule?{name:x.name,bytes:composed.bytes}:x);
 const companions=outModules.filter(x=>x.name!==m.coreModule);
 need(companions.length===m.inventory.length-1&&companions.every(x=>sha256(x.bytes)===m.inventory.find(r=>r.name===x.name).sha256),'STAGE_COMPANION_DRIFT_HOLD');
 const result={
  schema:1,environment:m.environment,liveEligible:fixtureMode!==true&&pinsAreActive,fixtureMode:fixtureMode===true,
  input:{activeVersionId:m.activeVersionId,coreModule:m.coreModule,mainModule:m.mainModule,coreInputSha256:m.coreInputSha256,
   inventorySha256:sha256(JSON.stringify([...m.inventory].sort((a,b)=>a.name.localeCompare(b.name))))},
  output:{coreModule:m.coreModule,coreOutputSha256:composed.hash,deltaBytes:composed.bytes.length-coreBytes.length,
   expectedOutputCoreSha256:m.expectedOutputCoreSha256,syntax:'PASS'},
  companions:{unchangedCount:companions.length,names:companions.map(x=>x.name).sort()},
  recoveryIdentity:verified,
  composition:{
   compositionSha256:sha256(readFileSync(join(here,'server-466-like-count-composition.mjs'))),
   helperSha256:sha256(readFileSync(join(here,'server-curated-like-count-466.mjs')))},
  limitations:[...STAGE_LIMITATIONS],
  notDone:['no upload','no deployment/traffic/restore','no provider read','no activation approval or token used'],
 };
 return {result,coreBytes:composed.bytes,originalCoreBytes:coreBytes,outModules};
}

// Never overwrites: the output dir must not exist or must be empty; files use flag 'wx'.
export function writeStageArtifacts(out,done){
 need(typeof out==='string'&&out,'STAGE_OUT_HOLD');
 need(!existsSync(out)||readdirSync(out).length===0,'STAGE_OUT_NOT_EMPTY_HOLD');
 mkdirSync(out,{recursive:true});
 const core=done.result.input.coreModule;
 writeFileSync(join(out,'composed-core.'+core),done.coreBytes,{flag:'wx'});
 writeFileSync(join(out,'original-core.'+core),done.originalCoreBytes,{flag:'wx'});
 writeFileSync(join(out,'stage-result.json'),JSON.stringify(done.result,null,1)+'\n',{flag:'wx'});
}
// Local-file CLI (live mode only: bytes must match the active-466 pin).
function cli(argv){
 const arg=name=>{const i=argv.indexOf(name);return i>=0?argv[i+1]:undefined};
 const manifestPath=arg('--manifest'),modulesDir=arg('--modules-dir'),out=arg('--out');
 need(manifestPath&&modulesDir&&out,'STAGE_CLI_ARGS_HOLD');
 const manifest=JSON.parse(readFileSync(manifestPath,'utf8'));
 const modules=readdirSync(modulesDir,{withFileTypes:true}).map(d=>{
  need(d.isFile(),'STAGE_MODULES_DIR_ENTRY_HOLD');return {name:d.name,bytes:readFileSync(join(modulesDir,d.name))}});
 const done=stageOffline(manifest,modules);
 writeStageArtifacts(out,done);
 console.log('466_LIKE_COUNT_STAGE_OFFLINE_DONE',JSON.stringify({environment:done.result.environment,liveEligible:done.result.liveEligible,
  input:done.result.input.coreInputSha256,output:done.result.output.coreOutputSha256}));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))cli(process.argv.slice(2));
