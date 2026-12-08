// SORIDRAW follow Functions source closure verifier.
// Read-only local archive check. No Firebase/GCP/network/deploy operations.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read = path => readFileSync(new URL(path,import.meta.url),'utf8');
const gitBlobSha = text => createHash('sha1')
 .update('blob '+Buffer.byteLength(text)+'\0').update(text).digest('hex');
const pin = (path,expected) => assert.equal(gitBlobSha(read(path)),expected,'SOURCE_BLOB_PIN_MISMATCH_'+path);
const mainIndex=read('./main-index.ts');
const previewIndex=read('./src/index.ts');
const mainPkg=JSON.parse(read('./main-package.json'));
const previewPkg=JSON.parse(read('./preview-package.json'));

pin('./main-index.ts','f85b76d1df7cd0e64f5af236bb85fa17d9cb013f');
pin('./src/index.ts','ff8c7d20e512d6713eac27a7bc578571c3aaae05');
pin('./main-package.json','38b6115af9097891b803e1b165dd1470829aeffb');
pin('./preview-package.json','34012584e2aad236be4165c07892dd68c904e962');
pin('./package-lock.json','c6e9e9089483ccfde31d33739c9228b50d3f8cce');
pin('./tsconfig.json','7ce05d039d680e58fcf3c03a64992831537b8bda');

const exportsOf=source=>{
 const names=new Set();
 for(const match of source.matchAll(/export\s+const\s+([A-Za-z0-9_]+)/g))names.add(match[1]);
 for(const match of source.matchAll(/export\s*\{([^}]+)\}/gs))
  for(const token of match[1].split(',')){
   const name=token.trim().split(/\s+as\s+/)[0];
   if(/^[A-Za-z_$][\w$]*$/.test(name))names.add(name);
  }
 return [...names].sort();
};
const mainExports=exportsOf(mainIndex),previewExports=exportsOf(previewIndex);
const previewOnly=previewExports.filter(name=>!mainExports.includes(name));
assert.equal(mainExports.length,31,'MAIN_FUNCTION_EXPORT_BASELINE');
assert.equal(previewExports.length,72,'PREVIEW_FUNCTION_EXPORT_BASELINE');
assert.equal(previewOnly.length,41,'PREVIEW_ONLY_FUNCTION_EXPORT_DELTA');
const followExports=[
 'publishExploreOwnerFollower542',
 'enrollOwnerFollow544Candidate',
 'verifyOwnerFollowEpoch547Candidate',
 'publishExplorePublicFollow669',
 'revokePublicFollowOnAuthDelete669',
 'verifyExploreFollowActor713',
];
for(const name of followExports){
 assert.ok(previewExports.includes(name),'PREVIEW_FOLLOW_EXPORT_MISSING_'+name);
 assert.ok(!mainExports.includes(name),'MAIN_ALREADY_HAS_FOLLOW_EXPORT_'+name);
}

assert.equal(mainPkg.scripts.deploy,previewPkg.scripts.deploy,
 'DO_NOT_ASSUME_MAIN_DEPLOY_SCRIPT_IS_GUARDED');
assert.equal(mainPkg.scripts.deploy,'npm run build && firebase deploy --only functions');
assert.equal(mainPkg.scripts['build:qa578'],undefined);
assert.equal(previewPkg.scripts['build:qa578'],'tsc -p qa577/tsconfig.json');

const modulePins=[
 ['exploreOwnerFollowerWebhook542.ts','35bdd8394f480de97e5216886b7eb2ff02d2e324'],
 ['ownerFollowScope653.ts','3d90b427cb52cb32507246bcdc4ada3902c16a53'],
 ['ownerFollowEnrollment544.ts','53ed59b3e6ae1832cd6f8200b8c5c27313d443b9'],
 ['ownerFollowAuthProof547.ts','f8c1d896a421d8c3b58b1ce25b4c2ffe776b6f31'],
 ['ownerFollowLifecycle534.ts','5a6acc4a2fcebe0cb9245b9384102ff7c21a8fa8'],
 ['explorePublicFollowEndpoint669.ts','4c0c739871b23583f5ea0a5b1701d11d493bc419'],
 ['explorePublicFollowDeletion669.ts','572b3aa7c7bba293f249e4162809f58186d80f00'],
 ['explorePublicFollowAuthGeneration669.ts','d62a331b48a9a844b2bce745031375ef6d2573dc'],
 ['explorePublicFollowSignal667.ts','593f2442d6587871d417585c5341aa7a3fa35aae'],
 ['ownerFollowActorVerify713.ts','57a0272cb22afec8076fa9c7e4821966c61f1d2d'],
];
for(const [file,sha] of modulePins)pin('./src/'+file,sha);

const modules=modulePins.map(([file])=>file);
const moduleSet=new Set(modules);
for(const file of modules){
 const source=read('./src/'+file);
 for(const match of source.matchAll(/from\s+['"]([.][^'"]+)['"]/g)){
  const target=match[1].replace(/^\.\//,'').replace(/\.(?:js|ts)$/,'')+'.ts';
  assert.ok(moduleSet.has(target),'FOLLOW_LOCAL_IMPORT_OUTSIDE_ARCHIVED_CLOSURE_'+file+'_'+target);
  read('./src/'+target);
 }
}
const source=file=>read('./src/'+file);
assert.match(source('exploreOwnerFollowerWebhook542.ts'),/APP542_OWNER_HTTP_COMPILED_OPEN\s*=\s*false/);
assert.match(source('ownerFollowEnrollment544.ts'),/APP544_ENROLLMENT_COMPILED_OPEN\s*=\s*false/);
assert.match(source('ownerFollowAuthProof547.ts'),/APP547_AUTH_PROOF_COMPILED_OPEN\s*=\s*false/);
assert.match(source('explorePublicFollowEndpoint669.ts'),/APP669_PUBLIC_FOLLOW_ENDPOINT_COMPILED_OPEN\s*=\s*false/);
assert.match(source('explorePublicFollowDeletion669.ts'),/APP669_PUBLIC_FOLLOW_DELETION_HOOK_COMPILED_OPEN\s*=\s*false/);
assert.match(source('ownerFollowActorVerify713.ts'),/APP713_ACTOR_PROOF_COMPILED_OPEN\s*=\s*true/);
assert.match(source('ownerFollowActorVerify713.ts'),/APP713_ACTOR_CANARY_UID\s*=\s*['"]rcZ2GZrBndOZzT8C635eiNBjYIJ2['"]/);

console.log('FUNCTIONS_MAIN_PREVIEW_EXPORT_DELTA_31_TO_72=PASS');
console.log('FOLLOW_SIX_EXPORTS_AND_LOCAL_DEPENDENCY_CLOSURE=PASS');
console.log('FOLLOW_542_544_547_669_GATES_REMAIN_COMPILED_OFF=PASS');
console.log('FOLLOW_713_REMAINS_FIXED_CANARY_ONLY=PASS');
console.log('FUNCTIONS_PACKAGE_LOCK_AND_TSCONFIG_BASELINE=PASS');
console.log('NO_FUNCTIONS_DEPLOY_OR_ACTIVATION=PASS');
