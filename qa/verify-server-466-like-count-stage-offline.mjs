// Isolated verification of qa/server-466-like-count-stage-offline.mjs.
// FIXTURE inputs only: the exact active core bytes (PREVIEW d6f0a4e6… / PROD 5381398c…)
// are not available, so the live-eligible positive path is UNVERIFIED by construction.
// This checks fail-closed behaviour, determinism, companion/recovery preservation,
// output-pin recording and that the module cannot reach any provider. No network.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync,existsSync,readdirSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
const here=dirname(fileURLToPath(import.meta.url));
const repo=resolve(here,'..');
const stagePath=process.env.STAGE_MODULE?resolve(process.env.STAGE_MODULE):resolve(here,'server-466-like-count-stage-offline.mjs');
const {stageOffline,validateManifest,writeStageArtifacts,MANIFEST_TEMPLATE,STAGE_LIMITATIONS}=await import(pathToFileURL(stagePath).href);
const {ACTIVE_466_CORE_PINS}=await import(pathToFileURL(resolve(here,'server-466-like-count-composition.mjs')).href);
const sha=x=>createHash('sha256').update(x).digest('hex');

// ---- active-core-shaped fixture (same construction as qa/verify-server-466-like-count-composition.mjs) ----
const runtime=resolve(repo,'server-source/recovery/preview-971b666f078a/cloudflare/explore-worker/runtime');
const flatten=name=>readFileSync(resolve(runtime,name),'utf8')
 .replace(/^import[\s\S]*?from\s*['"][^'"]+['"];?[ \t]*\r?\n/gm,'').replace(/^export\s+/gm,'');
const MODULES=['public-like-window-416.mjs','public-like-manifest-416.mjs','public-like-release-416.mjs',
 'public-like-projection-416.mjs','public-like-canonical-settle-448.mjs','common-public-like-release-448.mjs'];
const TAIL=`
const __markers = ["canonical_like_count_466", "countMatchesCurated466", "SORIDRAW_CURATED_SHARED_V466", "SORIDRAW_CURATED_ALL_WRITERS_READY466"];
class StubDurableObject {
  async alarm() {
    await releaseDueCommonPublicLikeWindow448({
      db: this.env.DB, r2: this.env.PROFILE_MEDIA, storage: this.ctx.storage,
      releaseEndpoint: this.env.SORIDRAW_PUBLIC_RELEASE416_ENDPOINT, nowMs: Date.now(),
    });
  }
}
export { releaseDueCommonPublicLikeWindow448, StubDurableObject };
`;
const coreFixture=()=>{
 const declared=new Set();
 return Buffer.from(MODULES.map((name,i)=>{
  let text=flatten(name);
  const own=[...text.matchAll(/^(?:async\s+)?(?:function|const|let)\s+([A-Za-z_$][\w$]*)/gm)].map(m=>m[1]);
  for(const id of own)if(declared.has(id))text=text.replace(new RegExp('\\b'+id.replace(/\$/g,'\\$')+'\\b','g'),id+'_m'+i);
  for(const id of own)declared.add(id);
  return text;
 }).join('\n')+TAIL);
};
const CORE='preview-entry.mjs',MAIN='owner-follow-replay-registration-p0.mjs';
const core=coreFixture();
const companions=[
 {name:MAIN,bytes:Buffer.from('// main module fixture\nexport default {};\n')},
 {name:'companion-a.mjs',bytes:Buffer.from('export const a=1;\n')},
 {name:'companion-b.mjs',bytes:Buffer.from('export const b=2;\n')},
];
const modules=[{name:CORE,bytes:core},...companions];
const recoveryDir='server-source/recovery/explore-active-20261212/466-reconstruction/';
const recoveryIdentity=readdirSync(resolve(repo,recoveryDir)).sort().map(f=>({path:recoveryDir+f,
 gitBlobSha1:createHash('sha1').update('blob '+readFileSync(resolve(repo,recoveryDir+f)).length+'\0').update(readFileSync(resolve(repo,recoveryDir+f))).digest('hex')}));
const baseManifest=(over={})=>({schema:1,environment:'preview',activeVersionId:'ee109820-06bd-4555-a0ac-e5ff73cdb83c',
 coreModule:CORE,mainModule:MAIN,coreInputSha256:sha(core),
 inventory:modules.map(m=>({name:m.name,sha256:sha(m.bytes)})),expectedOutputCoreSha256:null,recoveryIdentity,...over});
const FIX={fixtureMode:true,pins:{preview:sha(core),production:'a'.repeat(64)}};
const run=(manifest=baseManifest(),mods=modules,opts=FIX)=>stageOffline(manifest,mods,opts);
const refuses=(code,fn)=>assert.throws(fn,new RegExp('^Error: '+code+'$'),code);

// ---- positive on the fixture (never live-eligible) ----
const done=run();
assert.equal(done.result.liveEligible,false);assert.equal(done.result.fixtureMode,true);
assert.equal(done.result.input.coreInputSha256,sha(core));
assert.match(done.result.output.coreOutputSha256,/^[0-9a-f]{64}$/);
assert.equal(done.result.output.coreOutputSha256,sha(done.coreBytes));
assert.notEqual(done.result.output.coreOutputSha256,sha(core));
assert.equal(done.result.output.syntax,'PASS');
assert.deepEqual(done.result.companions.names,[MAIN,'companion-a.mjs','companion-b.mjs'].sort());
assert.equal(done.result.recoveryIdentity.length,recoveryIdentity.length);
assert.equal(done.result.output.deltaBytes,done.coreBytes.length-core.length);
for(const text of STAGE_LIMITATIONS)assert.ok(done.result.limitations.includes(text));
assert.ok(done.result.limitations.some(x=>/R2_ETAG_FENCE_ONLY/.test(x))&&done.result.limitations.some(x=>/D1_WRITER_RACE_UNRESOLVED/.test(x)));
assert.ok(done.result.notDone.includes('no upload'));
assert.equal(sha(done.originalCoreBytes),sha(core),'original core retained for rollback comparison');
for(const m of done.outModules)if(m.name!==CORE)assert.equal(sha(m.bytes),sha(modules.find(x=>x.name===m.name).bytes),'companion byte-identical');
console.log('PASS fixture compose: input pin recorded, output pin recorded, companions identical, recovery verified, limitations stated, never liveEligible');
// deterministic output + output pin match accepted
assert.equal(run().result.output.coreOutputSha256,done.result.output.coreOutputSha256);
assert.equal(run(baseManifest({expectedOutputCoreSha256:done.result.output.coreOutputSha256})).result.output.expectedOutputCoreSha256,done.result.output.coreOutputSha256);
console.log('PASS deterministic composed hash; matching expected output pin accepted');

// ---- fail-closed: manifest ----
refuses('STAGE_MANIFEST_SCHEMA_HOLD',()=>validateManifest(null));
refuses('STAGE_MANIFEST_ENV_HOLD',()=>validateManifest(MANIFEST_TEMPLATE));           // the template itself is never accepted
const tpl=JSON.parse(readFileSync(resolve(here,'server-466-like-count-stage-manifest.template.json'),'utf8'));
assert.deepEqual(Object.keys(tpl).sort(),Object.keys(MANIFEST_TEMPLATE).sort());
refuses('STAGE_MANIFEST_ENV_HOLD',()=>validateManifest(tpl));
assert.deepEqual(tpl.recoveryIdentity,recoveryIdentity,'template recovery blobs equal the current archive');
{const m=baseManifest();delete m.coreInputSha256;refuses('STAGE_MANIFEST_KEYS_HOLD',()=>run(m));}
refuses('STAGE_MANIFEST_KEYS_HOLD',()=>run({...baseManifest(),extra:1}));
refuses('STAGE_MANIFEST_ENV_HOLD',()=>run(baseManifest({environment:'staging'})));
refuses('STAGE_MANIFEST_VERSION_HOLD',()=>run(baseManifest({activeVersionId:'not-a-uuid'})));
refuses('STAGE_MANIFEST_CORE_PIN_HOLD',()=>run(baseManifest({coreInputSha256:null})));
refuses('STAGE_MANIFEST_CORE_PIN_HOLD',()=>run(baseManifest({coreInputSha256:'abc'})));
refuses('STAGE_MANIFEST_OUTPUT_PIN_HOLD',()=>run(baseManifest({expectedOutputCoreSha256:'zz'})));
refuses('STAGE_MANIFEST_INVENTORY_HOLD',()=>run(baseManifest({inventory:null})));
refuses('STAGE_MANIFEST_INVENTORY_ROW_HOLD',()=>run(baseManifest({inventory:[...baseManifest().inventory,baseManifest().inventory[0]]})));
refuses('STAGE_MANIFEST_INVENTORY_SCOPE_HOLD',()=>run(baseManifest({inventory:baseManifest().inventory.filter(r=>r.name!==MAIN)})));
refuses('STAGE_MANIFEST_CORE_INVENTORY_MISMATCH_HOLD',()=>run(baseManifest({inventory:baseManifest().inventory.map(r=>r.name===CORE?{...r,sha256:'b'.repeat(64)}:r)})));
refuses('STAGE_MANIFEST_MODULE_NAME_HOLD',()=>run(baseManifest({coreModule:'../preview-entry.mjs'})));
refuses('STAGE_MANIFEST_RECOVERY_HOLD',()=>run(baseManifest({recoveryIdentity:[]})));
refuses('STAGE_MANIFEST_RECOVERY_ROW_HOLD',()=>run(baseManifest({recoveryIdentity:[{path:'qa/server-466-like-count-composition.mjs',gitBlobSha1:'a'.repeat(40)}]})));
refuses('STAGE_MANIFEST_RECOVERY_ROW_HOLD',()=>run(baseManifest({recoveryIdentity:[{path:'server-source/recovery/../../package.json',gitBlobSha1:'a'.repeat(40)}]})));
console.log('PASS manifest: template/missing/extra/bad env/version/pins/inventory/recovery rows all refused');

// ---- fail-closed: input bytes ----
refuses('STAGE_INPUT_INVENTORY_MISMATCH_HOLD',()=>run(baseManifest(),modules.slice(1)));                         // module missing
refuses('STAGE_INPUT_INVENTORY_MISMATCH_HOLD',()=>run(baseManifest(),[...modules,{name:'extra.mjs',bytes:Buffer.from('x')}])); // extra module
refuses('STAGE_INPUT_INVENTORY_MISMATCH_HOLD',()=>run(baseManifest(),modules.map(m=>m.name==='companion-a.mjs'?{...m,bytes:Buffer.from('export const a=9;\n')}:m)));
refuses('STAGE_INPUT_INVENTORY_MISMATCH_HOLD',()=>run(baseManifest(),modules.map(m=>m.name===CORE?{...m,bytes:Buffer.concat([m.bytes,Buffer.from('\n')])}:m)));
refuses('STAGE_MODULES_DUPLICATE_HOLD',()=>run(baseManifest(),[...modules,modules[1]]));
refuses('STAGE_MODULES_SHAPE_HOLD',()=>run(baseManifest(),[{name:CORE,bytes:'text'}]));
// a self-consistent manifest/bytes pair that is NOT the active 466 core is refused in live mode
refuses('STAGE_INPUT_PIN_NOT_ACTIVE_466_HOLD',()=>stageOffline(baseManifest(),modules));
refuses('STAGE_INPUT_PIN_NOT_ACTIVE_466_HOLD',()=>stageOffline(baseManifest({environment:'production'}),modules,{pins:ACTIVE_466_CORE_PINS}));
// pins can only be overridden for fixtures; the override never makes a result live-eligible
refuses('STAGE_PIN_OVERRIDE_REQUIRES_FIXTURE_HOLD',()=>stageOffline(baseManifest(),modules,{pins:FIX.pins}));
refuses('STAGE_PIN_MISSING_HOLD',()=>run(baseManifest(),modules,{fixtureMode:true,pins:{preview:null,production:null}}));
refuses('STAGE_INPUT_PIN_NOT_ACTIVE_466_HOLD',()=>run(baseManifest(),modules,{fixtureMode:true,pins:{preview:'c'.repeat(64),production:'d'.repeat(64)}}));
{const broken=Buffer.from(core.toString('utf8').replace('await releaseDueCommonPublicLikeWindow448({','await releaseDueCommonPublicLikeWindow448Z({'));
 const mods=modules.map(m=>m.name===CORE?{...m,bytes:broken}:m);
 refuses('466_LIKE_ALARM_CALL_HOLD',()=>run(baseManifest({coreInputSha256:sha(broken),inventory:mods.map(m=>({name:m.name,sha256:sha(m.bytes)}))}),mods,
  {fixtureMode:true,pins:{preview:sha(broken),production:'a'.repeat(64)}}));}
// output pin mismatch
refuses('STAGE_OUTPUT_PIN_MISMATCH_HOLD',()=>run(baseManifest({expectedOutputCoreSha256:'e'.repeat(64)})));
console.log('PASS input: missing/extra/drifted modules, core drift, duplicate, non-active pin, override misuse, anchor failure, output-pin mismatch all refused');

// ---- recovery / original identity ----
{const drift=recoveryIdentity.map((r,i)=>i===0?{...r,gitBlobSha1:'f'.repeat(40)}:r);
 refuses('STAGE_RECOVERY_DRIFT_HOLD',()=>run(baseManifest({recoveryIdentity:drift})));
 const missing=[...recoveryIdentity,{path:recoveryDir+'does-not-exist.mjs',gitBlobSha1:'a'.repeat(40)}];
 refuses('STAGE_RECOVERY_MISSING_HOLD',()=>run(baseManifest({recoveryIdentity:missing})));}
console.log('PASS recovery identity: drifted or missing archive blob refused');

// ---- artifacts: never overwrite, output dir must be new/empty ----
{const dir=mkdtempSync(join(tmpdir(),'s466-'));
 try{
  const out=join(dir,'out');
  writeStageArtifacts(out,done);
  assert.deepEqual(readdirSync(out).sort(),['composed-core.'+CORE,'original-core.'+CORE,'stage-result.json']);
  assert.equal(sha(readFileSync(join(out,'composed-core.'+CORE))),done.result.output.coreOutputSha256);
  assert.equal(JSON.parse(readFileSync(join(out,'stage-result.json'),'utf8')).liveEligible,false);
  refuses('STAGE_OUT_NOT_EMPTY_HOLD',()=>writeStageArtifacts(out,done));
 }finally{rmSync(dir,{recursive:true,force:true})}}
// CLI is live-mode only: fixture bytes can never produce artifacts through it
{const dir=mkdtempSync(join(tmpdir(),'s466cli-'));
 try{
  const mdir=join(dir,'mods');
  mkdirSync(mdir);
  for(const m of modules)writeFileSync(join(mdir,m.name),m.bytes);
  const mpath=join(dir,'manifest.json');
  writeFileSync(mpath,JSON.stringify(baseManifest()));
  const res=spawnSync(process.execPath,[stagePath,'--manifest',mpath,'--modules-dir',mdir,'--out',join(dir,'o')],{encoding:'utf8'});
  assert.notEqual(res.status,0);assert.match(res.stderr,/STAGE_INPUT_PIN_NOT_ACTIVE_466_HOLD/);assert.equal(existsSync(join(dir,'o')),false);
  const none=spawnSync(process.execPath,[stagePath],{encoding:'utf8'});assert.notEqual(none.status,0);assert.match(none.stderr,/STAGE_CLI_ARGS_HOLD/);
 }finally{rmSync(dir,{recursive:true,force:true})}}
console.log('PASS artifacts: wx-only/new-or-empty dir; CLI refuses non-active input and creates nothing');

// ---- offline hygiene: the stage module cannot reach a provider or use an approval ----
{const src=readFileSync(stagePath,'utf8').replace(/\/\/[^\n]*/g,'');
 for(const forbidden of [/\bfetch\s*\(/,/api\.cloudflare/,/CLOUDFLARE/i,/process\.env/,/ACTIVATION_APPROVAL/,/SORIDRAW_466/,/deployments/,/versions\?deploy/,/executePinnedTraffic/,/GITHUB_/,/\bhttps?:\/\//])
  assert.equal(forbidden.test(src),false,'forbidden token '+forbidden);
 assert.deepEqual([...src.matchAll(/from '([^']+)'/g)].map(m=>m[1]).sort(),
  ['./server-466-like-count-composition.mjs','node:child_process','node:crypto','node:fs','node:path','node:url']);}
console.log('PASS offline hygiene: no network/provider/token/approval/traffic code, allowed imports only');
console.log('ALL PASS');
