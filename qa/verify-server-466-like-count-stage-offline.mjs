// Isolated verification of qa/server-466-like-count-stage-offline.mjs.
// FIXTURE inputs only: the exact active core bytes (PREVIEW d6f0a4e6… / PROD 5381398c…) and the
// private companion bytes are not available, so the live-eligible positive path is UNVERIFIED by
// construction. Fixtures use the REAL nested module names/counts/ids of each environment profile
// (app605/…, app607/…; PROD 15/11, PREVIEW 16/13) with fixture bytes/hashes. No network.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync,existsSync,readdirSync,symlinkSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
const here=dirname(fileURLToPath(import.meta.url));
const repo=resolve(here,'..');
const stagePath=process.env.STAGE_MODULE?resolve(process.env.STAGE_MODULE):resolve(here,'server-466-like-count-stage-offline.mjs');
const {stageOffline,validateManifest,writeStageArtifacts,loadModulesDir,isSafeModuleName,MANIFEST_TEMPLATE,STAGE_LIMITATIONS}=await import(pathToFileURL(stagePath).href);
const {ACTIVE_466_CORE_PINS}=await import(pathToFileURL(resolve(here,'server-466-like-count-composition.mjs')).href);
const {ACTIVE_466_PROFILES}=await import(pathToFileURL(resolve(here,'server-466-like-count-stage-pins.mjs')).href);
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
const core=coreFixture();
const recoveryDir='server-source/recovery/explore-active-20261212/466-reconstruction/';
const recoveryIdentity=readdirSync(resolve(repo,recoveryDir)).sort().map(f=>({path:recoveryDir+f,
 gitBlobSha1:createHash('sha1').update('blob '+readFileSync(resolve(repo,recoveryDir+f)).length+'\0').update(readFileSync(resolve(repo,recoveryDir+f))).digest('hex')}));
const refuses=(code,fn)=>assert.throws(fn,new RegExp('^Error: '+code+'$'),code);

// ---- per-environment fixture: REAL names/ids/counts, fixture bytes/hashes ----
const fixtureModules=env=>{
 const real=ACTIVE_466_PROFILES[env];
 return real.inventory.map(r=>({name:r.name,bytes:r.name===real.coreModule?core:Buffer.from('// fixture companion\nexport const n='+JSON.stringify(r.name)+';\n')}));
};
const fixtureProfile=env=>{
 const real=ACTIVE_466_PROFILES[env],mods=fixtureModules(env);
 return {...real,coreSha256:sha(core),inventory:mods.map(m=>({name:m.name,sha256:sha(m.bytes)}))};
};
const FIXTURE_PROFILES={preview:fixtureProfile('preview'),production:fixtureProfile('production')};
const FIX={fixtureMode:true,profiles:FIXTURE_PROFILES};
const manifestFor=(env,mods,over={})=>{
 const real=ACTIVE_466_PROFILES[env];
 const coreMod=mods.find(m=>m.name===real.coreModule);
 return {schema:2,environment:env,activeVersionId:real.versionId,activeDeploymentId:real.deploymentId,
  coreModule:real.coreModule,mainModule:real.mainModule,coreInputSha256:coreMod?sha(coreMod.bytes):sha(core),
  inventory:mods.map(m=>({name:m.name,sha256:sha(m.bytes)})),expectedOutputCoreSha256:null,recoveryIdentity,...over};
};
const go=(env,{mods=fixtureModules(env),over={},opts=FIX,manifest}={})=>stageOffline(manifest||manifestFor(env,mods,over),mods,opts);
const without=(mods,name)=>mods.filter(m=>m.name!==name);
const rename=(mods,from,to)=>mods.map(m=>m.name===from?{...m,name:to}:m);

// ---- 0. pins module is exactly the specified identity ----
{
 const P=ACTIVE_466_PROFILES,V=P.production,W=P.preview;
 assert.equal(V.versionId,'533084d3-3e9b-43ad-a448-95946bf3e984');assert.equal(V.deploymentId,'1024d81f-275e-4b96-923b-289e095981e3');
 assert.equal(V.mainModule,'entry.mjs');assert.equal(V.coreModule,'production-main.mjs');
 assert.equal(V.coreSha256,'5381398c2155ae9c4b160a6fbfbe31234ff9a7174d4b3af1064cc1e85fefc6c3');
 assert.equal(V.inventory.length,15);assert.equal(V.inventory.filter(r=>r.name.includes('/')).length,11);
 assert.equal(V.inventory.find(r=>r.name==='entry.mjs').sha256,'77a115467f34a80dfbe8b11aa9f186d561dddc7796035d4add96b9293f2749b1');
 assert.equal(W.versionId,'ee109820-06bd-4555-a0ac-e5ff73cdb83c');assert.equal(W.deploymentId,'cdbce989-7f0d-43c8-99a3-c0c892867d16');
 assert.equal(W.mainModule,'owner-follow-replay-registration-p0.mjs');assert.equal(W.coreModule,'preview-entry.mjs');
 assert.equal(W.coreSha256,'d6f0a4e66979db77cb17c344a375bd5af8dfd1787c1235b23de7500d0454f708');
 assert.equal(W.inventory.length,16);assert.equal(W.inventory.filter(r=>r.name.includes('/')).length,13);
 assert.equal(W.inventory.find(r=>r.name===W.mainModule).sha256,'6cc65b643c58cfc6b94f9dd0ad5bacbec269ee3ff7197b51af535f1dda901824');
 for(const [env,p] of Object.entries(P)){
  assert.equal(p.coreSha256,ACTIVE_466_CORE_PINS[env],env+' core pin agrees with the #1889 composition pin');
  assert.equal(p.inventory.find(r=>r.name===p.coreModule).sha256,p.coreSha256);
  assert.ok(p.inventory.every(r=>isSafeModuleName(r.name)));
  assert.equal(new Set(p.inventory.map(r=>r.name.toLowerCase())).size,p.inventory.length);
  assert.ok(Object.isFrozen(p)&&Object.isFrozen(p.inventory));
 }
 // cross-check the read-only reference when the old commit is present locally (companions identical, only core replaced / registration root added)
 const ref=spawnSync('git',['show','d71d61f4c1534508b6fe6cedf7b0712dc8939e6b:scripts/app511-pinned-release-plan.json'],{cwd:repo,encoding:'utf8',maxBuffer:64*1024*1024});
 if(ref.status===0){
  const plan=JSON.parse(ref.stdout).plan;
  for(const [env,p] of Object.entries(P)){
   const orig=new Map(plan[env].originalModules.map(r=>[r.name,r.sha256]));
   for(const r of p.inventory){
    if(r.name===p.coreModule)assert.notEqual(r.sha256,orig.get(r.name),env+' core digest replaced');
    else if(orig.has(r.name))assert.equal(r.sha256,orig.get(r.name),env+' companion '+r.name+' equals reference');
    else assert.equal(env+':'+r.name,'preview:'+W.mainModule,'only the preview registration root is added');
   }
   assert.equal(p.inventory.length,orig.size+(env==='preview'?1:0));
  }
  console.log('PASS pins: identity exact; companions equal the read-only reference plan (core replaced, preview registration root added)');
 }else console.log('PASS pins: identity exact (reference commit not present locally: companion cross-check SKIPPED)');
}

// ---- 1. positive on fixtures with the real nested names (never live-eligible) ----
for(const env of ['preview','production']){
 const real=ACTIVE_466_PROFILES[env],done=go(env);
 assert.equal(done.result.liveEligible,false);assert.equal(done.result.fixtureMode,true);
 assert.equal(done.result.input.activeVersionId,real.versionId);assert.equal(done.result.input.activeDeploymentId,real.deploymentId);
 assert.equal(done.result.input.totalModules,real.totalModules);assert.equal(done.result.input.nestedModules,real.nestedModules);
 assert.equal(done.result.input.coreInputSha256,sha(core));
 assert.match(done.result.output.coreOutputSha256,/^[0-9a-f]{64}$/);assert.equal(done.result.output.coreOutputSha256,sha(done.coreBytes));
 assert.notEqual(done.result.output.coreOutputSha256,sha(core));assert.equal(done.result.output.syntax,'PASS');
 assert.deepEqual(done.result.companions.names,real.inventory.map(r=>r.name).filter(n=>n!==real.coreModule).sort());
 assert.ok(done.result.companions.names.some(n=>n.startsWith('app605/'))&&done.result.companions.names.some(n=>n.startsWith('app607/')||env==='production'),'directories preserved');
 assert.deepEqual(done.outModules.map(m=>m.name).sort(),real.inventory.map(r=>r.name).sort(),'no flattening/renaming');
 assert.equal(done.result.recoveryIdentity.length,recoveryIdentity.length);
 for(const text of STAGE_LIMITATIONS)assert.ok(done.result.limitations.includes(text));
 assert.ok(done.result.limitations.some(x=>/R2_ETAG_FENCE_ONLY/.test(x))&&done.result.limitations.some(x=>/D1_WRITER_RACE_UNRESOLVED/.test(x)));
 assert.ok(done.result.notDone.includes('no upload'));
 assert.equal(sha(done.originalCoreBytes),sha(core));
 for(const m of done.outModules)if(m.name!==real.coreModule)assert.equal(sha(m.bytes),sha(fixtureModules(env).find(x=>x.name===m.name).bytes),'companion byte-identical');
 assert.equal(go(env).result.output.coreOutputSha256,done.result.output.coreOutputSha256,'deterministic');
 assert.equal(go(env,{over:{expectedOutputCoreSha256:done.result.output.coreOutputSha256}}).result.output.expectedOutputCoreSha256,done.result.output.coreOutputSha256);
}
console.log('PASS fixture compose with the REAL nested inventories (PREVIEW 16/13, PROD 15/11): input/output pins recorded, directories preserved, companions identical, never liveEligible, deterministic');

// ---- 2. manifest ----
refuses('STAGE_MANIFEST_SCHEMA_HOLD',()=>validateManifest(null));
refuses('STAGE_MANIFEST_SCHEMA_HOLD',()=>validateManifest({...manifestFor('preview',fixtureModules('preview')),schema:1}));
refuses('STAGE_MANIFEST_ENV_HOLD',()=>validateManifest(MANIFEST_TEMPLATE));
const tpl=JSON.parse(readFileSync(resolve(here,'server-466-like-count-stage-manifest.template.json'),'utf8'));
assert.deepEqual(Object.keys(tpl).sort(),Object.keys(MANIFEST_TEMPLATE).sort());
refuses('STAGE_MANIFEST_ENV_HOLD',()=>validateManifest(tpl));
assert.deepEqual(tpl.recoveryIdentity,recoveryIdentity,'template recovery blobs equal the current archive');
{const m=manifestFor('preview',fixtureModules('preview'));delete m.activeDeploymentId;refuses('STAGE_MANIFEST_KEYS_HOLD',()=>go('preview',{manifest:m}));}
refuses('STAGE_MANIFEST_KEYS_HOLD',()=>go('preview',{over:{extra:1}}));
refuses('STAGE_MANIFEST_ENV_HOLD',()=>go('preview',{over:{environment:'staging'}}));
refuses('STAGE_MANIFEST_VERSION_HOLD',()=>go('preview',{over:{activeVersionId:'not-a-uuid'}}));
refuses('STAGE_MANIFEST_DEPLOYMENT_HOLD',()=>go('preview',{over:{activeDeploymentId:null}}));
refuses('STAGE_MANIFEST_CORE_PIN_HOLD',()=>go('preview',{over:{coreInputSha256:null}}));
refuses('STAGE_MANIFEST_OUTPUT_PIN_HOLD',()=>go('preview',{over:{expectedOutputCoreSha256:'zz'}}));
refuses('STAGE_MANIFEST_INVENTORY_HOLD',()=>go('preview',{over:{inventory:null}}));
refuses('STAGE_MANIFEST_MODULE_NAME_HOLD',()=>go('preview',{over:{coreModule:'app605/preview-entry.mjs'}}));
refuses('STAGE_MANIFEST_MODULE_NAME_HOLD',()=>go('preview',{over:{mainModule:'../owner-follow-replay-registration-p0.mjs'}}));
refuses('STAGE_MANIFEST_RECOVERY_HOLD',()=>go('preview',{over:{recoveryIdentity:[]}}));
refuses('STAGE_MANIFEST_RECOVERY_ROW_HOLD',()=>go('preview',{over:{recoveryIdentity:[{path:'qa/x.mjs',gitBlobSha1:'a'.repeat(40)}]}}));
{const inv=manifestFor('preview',fixtureModules('preview')).inventory;
 refuses('STAGE_MANIFEST_INVENTORY_ROW_HOLD',()=>go('preview',{over:{inventory:[...inv,inv[0]]}}));
 refuses('STAGE_MANIFEST_INVENTORY_SCOPE_HOLD',()=>go('preview',{over:{inventory:inv.filter(r=>r.name!=='owner-follow-replay-registration-p0.mjs')}}));
 refuses('STAGE_MANIFEST_CORE_INVENTORY_MISMATCH_HOLD',()=>go('preview',{over:{inventory:inv.map(r=>r.name==='preview-entry.mjs'?{...r,sha256:'b'.repeat(64)}:r)}}));
 refuses('STAGE_MANIFEST_INVENTORY_ROW_HOLD',()=>go('preview',{over:{inventory:inv.map(r=>({...r,extra:1}))}}));}
console.log('PASS manifest (schema 2): template/missing/extra keys, env, version, deployment, pins, module names, inventory, recovery rows refused');

// ---- 3. safe module names (shared by manifest, loader and byte list) ----
const BAD_NAMES=['../x.mjs','app605/../x.mjs','app605/./x.mjs','/abs.mjs','C:/x.mjs','C:\\x.mjs','app605\\x.mjs','app605//x.mjs','app605/','.hidden.mjs','app605/x.mjs.','app605/ x.mjs','con.mjs','app605/NUL.mjs','a b.mjs','a/b/c/d/e.mjs','x\u0000.mjs','','é.mjs','app605/x~1.mjs'];
for(const n of BAD_NAMES)assert.equal(isSafeModuleName(n),false,JSON.stringify(n));
for(const n of ['entry.mjs','app605/owner-follow-auth-epoch-532.mjs','app607/owner-follow-precommit-557.mjs','a/b/c/d.mjs'])assert.equal(isSafeModuleName(n),true,n);
assert.equal(isSafeModuleName(undefined),false);assert.equal(isSafeModuleName(5),false);
for(const bad of BAD_NAMES.filter(n=>n!=='')){
 const mods=[...fixtureModules('production'),{name:bad,bytes:Buffer.from('x')}];
 assert.throws(()=>stageOffline(manifestFor('production',mods),mods,FIX),/^Error: STAGE_(MANIFEST_INVENTORY_ROW|MODULES_NAME)_HOLD$/,'traversal/alias '+JSON.stringify(bad));
 const plain=fixtureModules('production');
 assert.throws(()=>stageOffline(manifestFor('production',plain),[...plain,{name:bad,bytes:Buffer.from('x')}]),/^Error: STAGE_MODULES_NAME_HOLD$/,'unsafe byte-list name '+JSON.stringify(bad));
}
{ // aliases / duplicates / file-vs-directory conflicts
 const mods=fixtureModules('production');
 const first=mods.find(m=>m.name.startsWith('app605/'));
 refuses('STAGE_MODULES_DUPLICATE_HOLD',()=>go('production',{mods:[...mods,first],manifest:manifestFor('production',mods)}));
 refuses('STAGE_MODULES_DUPLICATE_HOLD',()=>go('production',{mods:[...mods,{...first,name:first.name.toUpperCase().replace('.MJS','.mjs')}],manifest:manifestFor('production',mods)}));
 refuses('STAGE_MANIFEST_INVENTORY_ROW_HOLD',()=>go('production',{mods:[...mods,{name:'app605',bytes:Buffer.from('x')}]}));
}
console.log('PASS names: traversal, absolute, drive, backslash, dot segments, device/alias names, case aliases, file/dir conflicts, duplicates refused');

// ---- 4. exact environment identity (version/deployment/main/core/inventory), same code path as live ----
for(const env of ['preview','production']){
 const real=ACTIVE_466_PROFILES[env],other=env==='preview'?'production':'preview';
 const valid='11111111-2222-4333-8444-555555555555';
 refuses('STAGE_VERSION_PIN_HOLD',()=>go(env,{over:{activeVersionId:valid}}));
 refuses('STAGE_VERSION_PIN_HOLD',()=>go(env,{over:{activeVersionId:ACTIVE_466_PROFILES[other].versionId}}));
 refuses('STAGE_DEPLOYMENT_PIN_HOLD',()=>go(env,{over:{activeDeploymentId:valid}}));
 refuses('STAGE_DEPLOYMENT_PIN_HOLD',()=>go(env,{over:{activeDeploymentId:real.versionId}}));
 // another valid, internally consistent main/core name pair is still not this environment's
 const renMain=rename(fixtureModules(env),real.mainModule,'other-main.mjs');
 refuses('STAGE_MODULE_PIN_HOLD',()=>go(env,{mods:renMain,over:{mainModule:'other-main.mjs'}}));
 const renCore=rename(fixtureModules(env),real.coreModule,'other-core.mjs');
 refuses('STAGE_MODULE_PIN_HOLD',()=>go(env,{mods:renCore,over:{coreModule:'other-core.mjs'}}));
 // companion digest drift: bytes AND manifest agree with each other, but not with the environment pin
 const mods=fixtureModules(env),victim=mods.find(m=>m.name.startsWith('app605/'));
 const drift=mods.map(m=>m===victim?{...m,bytes:Buffer.from('// tampered\n')}:m);
 refuses('STAGE_INVENTORY_PIN_HOLD',()=>go(env,{mods:drift}));
 // extra / missing / flattened modules, self-consistent with the manifest
 refuses('STAGE_INVENTORY_PIN_HOLD',()=>go(env,{mods:[...mods,{name:'app605/extra.mjs',bytes:Buffer.from('x')}]}));
 refuses('STAGE_INVENTORY_PIN_HOLD',()=>go(env,{mods:without(mods,victim.name)}));
 refuses('STAGE_INVENTORY_PIN_HOLD',()=>go(env,{mods:rename(mods,victim.name,victim.name.split('/').pop())}));          // flattened
 refuses('STAGE_INVENTORY_PIN_HOLD',()=>go(env,{mods:rename(mods,victim.name,victim.name.replace('app605/','app999/'))})); // wrong directory
 // manifest vs bytes disagreement
 refuses('STAGE_INPUT_INVENTORY_MISMATCH_HOLD',()=>go(env,{mods:drift,manifest:manifestFor(env,mods)}));
 refuses('STAGE_INPUT_INVENTORY_MISMATCH_HOLD',()=>go(env,{mods:without(mods,victim.name),manifest:manifestFor(env,mods)}));
 refuses('STAGE_INPUT_INVENTORY_MISMATCH_HOLD',()=>go(env,{mods:[...mods,{name:'extra.mjs',bytes:Buffer.from('x')}],manifest:manifestFor(env,mods)}));
 // core drift (bytes, manifest and a fixture profile all agree on a core that is not the profile's)
 refuses('STAGE_INPUT_PIN_NOT_ACTIVE_466_HOLD',()=>go(env,{opts:{fixtureMode:true,profiles:{...FIXTURE_PROFILES,[env]:{...FIXTURE_PROFILES[env],
  coreSha256:'c'.repeat(64),inventory:FIXTURE_PROFILES[env].inventory.map(r=>r.name===real.coreModule?{...r,sha256:'c'.repeat(64)}:r)}}}}));
}
console.log('PASS identity: wrong valid UUID version/deployment, wrong main/core name, drifted/extra/missing/flattened/relocated module, manifest-vs-bytes disagreement all refused');

// ---- 5. LIVE mode with fixture bytes can never succeed; profiles can only be overridden for fixtures ----
for(const env of ['preview','production']){
 const mods=fixtureModules(env);
 refuses('STAGE_INPUT_PIN_NOT_ACTIVE_466_HOLD',()=>stageOffline(manifestFor(env,mods),mods));           // real ids/names, fixture bytes
 refuses('STAGE_PIN_OVERRIDE_REQUIRES_FIXTURE_HOLD',()=>stageOffline(manifestFor(env,mods),mods,{profiles:FIXTURE_PROFILES}));
 refuses('STAGE_VERSION_PIN_HOLD',()=>stageOffline(manifestFor(env,mods,{activeVersionId:'11111111-2222-4333-8444-555555555555'}),mods));
 // an extra module is also refused live (core pin is checked first with fixture bytes; the inventory-pin check itself runs the same code in section 4)
 refuses('STAGE_INPUT_PIN_NOT_ACTIVE_466_HOLD',()=>stageOffline(manifestFor(env,[...mods,{name:'app605/extra.mjs',bytes:Buffer.from('x')}]),
  [...mods,{name:'app605/extra.mjs',bytes:Buffer.from('x')}]));
}
refuses('STAGE_PROFILE_MISSING_HOLD',()=>go('preview',{opts:{fixtureMode:true,profiles:{preview:null,production:null}}}));
refuses('STAGE_PROFILE_MISSING_HOLD',()=>go('preview',{opts:{fixtureMode:true,profiles:{production:FIXTURE_PROFILES.production}}}));
refuses('STAGE_PROFILE_MISSING_HOLD',()=>go('preview',{opts:{fixtureMode:true,profiles:{...FIXTURE_PROFILES,preview:{...FIXTURE_PROFILES.preview,totalModules:99}}}}));
// the composition's own anchors still HOLD (nothing partially written)
{const broken=Buffer.from(core.toString('utf8').replace('await releaseDueCommonPublicLikeWindow448({','await releaseDueCommonPublicLikeWindow448Z({'));
 const mods=fixtureModules('production').map(m=>m.name==='production-main.mjs'?{...m,bytes:broken}:m);
 const prof={...FIXTURE_PROFILES,production:{...FIXTURE_PROFILES.production,coreSha256:sha(broken),inventory:mods.map(m=>({name:m.name,sha256:sha(m.bytes)}))}};
 refuses('466_LIKE_ALARM_CALL_HOLD',()=>go('production',{mods,opts:{fixtureMode:true,profiles:prof}}));}
refuses('STAGE_OUTPUT_PIN_MISMATCH_HOLD',()=>go('production',{over:{expectedOutputCoreSha256:'e'.repeat(64)}}));
console.log('PASS live mode: fixture bytes refused; override only for fixtures; incomplete/inconsistent profile, anchor failure, output-pin mismatch refused');

// ---- 6. recovery identity ----
{const drift=recoveryIdentity.map((r,i)=>i===0?{...r,gitBlobSha1:'f'.repeat(40)}:r);
 refuses('STAGE_RECOVERY_DRIFT_HOLD',()=>go('preview',{over:{recoveryIdentity:drift}}));
 refuses('STAGE_RECOVERY_MISSING_HOLD',()=>go('preview',{over:{recoveryIdentity:[...recoveryIdentity,{path:recoveryDir+'does-not-exist.mjs',gitBlobSha1:'a'.repeat(40)}]}}));}
console.log('PASS recovery identity: drifted or missing archive blob refused');

// ---- 7. recursive exact loader (real filesystem) ----
const tmp=mkdtempSync(join(tmpdir(),'s466-'));
try{
 const materialize=(root,mods)=>{for(const m of mods){const p=join(root,...m.name.split('/'));mkdirSync(dirname(p),{recursive:true});writeFileSync(p,m.bytes)}};
 const tree=join(tmp,'prod');
 materialize(tree,fixtureModules('production'));
 const loaded=loadModulesDir(tree);
 assert.deepEqual(loaded.map(m=>m.name),fixtureModules('production').map(m=>m.name).sort(),'nested names preserved, no flattening');
 assert.ok(loaded.every((m,i)=>sha(m.bytes)===sha(fixtureModules('production').find(x=>x.name===m.name).bytes)));
 assert.equal(stageOffline(manifestFor('production',loaded),loaded,FIX).result.input.nestedModules,11,'loader output feeds the stage unchanged');
 // extra file in a nested directory / at the root is loaded verbatim and then refused by the exact inventory
 const extra=join(tmp,'extra');materialize(extra,fixtureModules('production'));writeFileSync(join(extra,'app605','sneaky.mjs'),'x');
 refuses('STAGE_INPUT_INVENTORY_MISMATCH_HOLD',()=>stageOffline(manifestFor('production',fixtureModules('production')),loadModulesDir(extra),FIX));
 refuses('STAGE_INVENTORY_PIN_HOLD',()=>stageOffline(manifestFor('production',loadModulesDir(extra)),loadModulesDir(extra),FIX));
 // unsafe names / special entries / empty dirs / too deep
 const badName=join(tmp,'badname');materialize(badName,fixtureModules('production'));writeFileSync(join(badName,'with space.mjs'),'x');
 refuses('STAGE_MODULES_NAME_HOLD',()=>loadModulesDir(badName));
 const empty=join(tmp,'empty');materialize(empty,fixtureModules('production'));mkdirSync(join(empty,'app605','hollow'));
 refuses('STAGE_MODULES_EMPTY_DIR_HOLD',()=>loadModulesDir(empty));
 const deep=join(tmp,'deep');mkdirSync(join(deep,'a','b','c','d'),{recursive:true});writeFileSync(join(deep,'a','b','c','d','x.mjs'),'x');
 refuses('STAGE_MODULES_DEPTH_HOLD',()=>loadModulesDir(deep));
 refuses('STAGE_MODULES_ROOT_HOLD',()=>loadModulesDir(join(tree,'entry.mjs')));
 // symlinks (file, directory/junction) are refused; skipped (and reported) only if the OS forbids creating one
 let linked=0;
 const sl=join(tmp,'sl');materialize(sl,fixtureModules('production'));
 try{symlinkSync(join(sl,'entry.mjs'),join(sl,'alias.mjs'),'file');linked++;refuses('STAGE_MODULES_SYMLINK_HOLD',()=>loadModulesDir(sl))}catch(e){if(linked)throw e}
 const sd=join(tmp,'sd');materialize(sd,fixtureModules('production'));
 try{symlinkSync(join(sd,'app605'),join(sd,'app608'),'junction');linked++;refuses('STAGE_MODULES_SYMLINK_HOLD',()=>loadModulesDir(sd))}catch(e){if(e?.message==='STAGE_MODULES_SYMLINK_HOLD'||/assert/i.test(String(e?.name)))throw e}
 console.log('PASS loader: nested exact tree preserved; extra/bad-name/empty-dir/too-deep/non-directory refused; symlink/junction refused ('+linked+' of 2 link kinds creatable here'+(linked?'':' — SYMLINK CASES SKIPPED, OS refused link creation')+')');

 // ---- 8. artifacts + CLI ----
 const done=go('preview');
 const out=join(tmp,'out');
 writeStageArtifacts(out,done);
 assert.deepEqual(readdirSync(out).sort(),['composed-core.preview-entry.mjs','original-core.preview-entry.mjs','stage-result.json']);
 assert.equal(sha(readFileSync(join(out,'composed-core.preview-entry.mjs'))),done.result.output.coreOutputSha256);
 assert.equal(JSON.parse(readFileSync(join(out,'stage-result.json'),'utf8')).liveEligible,false);
 refuses('STAGE_OUT_NOT_EMPTY_HOLD',()=>writeStageArtifacts(out,done));
 // CLI is live-only: nested fixture bytes are read (no directory rejection) but refused by the environment pin; nothing is created
 const pm=join(tmp,'preview');materialize(pm,fixtureModules('preview'));
 const mpath=join(tmp,'manifest.json');writeFileSync(mpath,JSON.stringify(manifestFor('preview',fixtureModules('preview'))));
 const res=spawnSync(process.execPath,[stagePath,'--manifest',mpath,'--modules-dir',pm,'--out',join(tmp,'o')],{encoding:'utf8'});
 assert.notEqual(res.status,0);assert.match(res.stderr,/STAGE_INPUT_PIN_NOT_ACTIVE_466_HOLD/);assert.equal(existsSync(join(tmp,'o')),false);
 const none=spawnSync(process.execPath,[stagePath],{encoding:'utf8'});assert.notEqual(none.status,0);assert.match(none.stderr,/STAGE_CLI_ARGS_HOLD/);
 console.log('PASS artifacts: wx-only/new-or-empty dir; CLI loads nested trees, refuses non-active input and creates nothing');
}finally{rmSync(tmp,{recursive:true,force:true})}

// ---- 9. offline hygiene: the stage modules cannot reach a provider or use an approval ----
for(const file of ['server-466-like-count-stage-offline.mjs','server-466-like-count-stage-pins.mjs']){
 const src=readFileSync(resolve(here,file),'utf8').replace(/\/\/[^\n]*/g,'');
 for(const forbidden of [/\bfetch\s*\(/,/api\.cloudflare/,/CLOUDFLARE/i,/process\.env/,/ACTIVATION_APPROVAL/,/SORIDRAW_466/,/deployments\//,/versions\?deploy/,/executePinnedTraffic/,/GITHUB_/,/\bhttps?:\/\//])
  assert.equal(forbidden.test(src),false,file+' forbidden token '+forbidden);
}
{const src=readFileSync(resolve(here,'server-466-like-count-stage-offline.mjs'),'utf8').replace(/\/\/[^\n]*/g,'');
 assert.deepEqual([...src.matchAll(/from '([^']+)'/g)].map(m=>m[1]).sort(),
  ['./server-466-like-count-composition.mjs','./server-466-like-count-stage-pins.mjs','node:child_process','node:crypto','node:fs','node:path','node:url']);}
console.log('PASS offline hygiene: no network/provider/token/approval/traffic code, allowed imports only');
console.log('ALL PASS');
