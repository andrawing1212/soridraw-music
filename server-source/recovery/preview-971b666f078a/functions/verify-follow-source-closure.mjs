// SORIDRAW follow Functions source closure verifier.
// Read-only local archive check. No Firebase/GCP/network/deploy operations.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read = path => readFileSync(new URL(path,import.meta.url),'utf8');
const gitBlobSha = text => createHash('sha1')
 .update('blob '+Buffer.byteLength(text)+'\\0').update(text).digest('hex');
const pin = (path,expected) => assert.equal(gitBlobSha(read(path)),expected,'SOURCE_BLOB_PIN_MISMATCH_'+path);
const mainIndex=read('./main-index.ts');
const previewIndex=read('./src/index.ts');
const mainPkg=JSON.parse(read('./main-package.json'));
const previewPkg=JSON.parse(read('./preview-package.json'));
const lock=read('./package-lock.json');
const tsconfig=read('./tsconfig.json');

pin('./main-index.ts','f85b76d1df7cd0e64f5af236bb85fa17d9cb013f');
pin('./src/index.ts','ff8c7d20e512d6713eac27a7bc578571c3aaae05');
pin('./main-package.json','38b6115af9097891b803e1b165dd1470829aeffb');
pin('./preview-package.json','34012584e2aad236be4165c07892dd68c904e962');
pin('./package-lock.json','c6e9e9089483ccfde31d33739c9228b50d3f8cce');
pin('./tsconfig.json','7ce05d039d680e58fcf3c03a64992831537b8bda');

const exportsOf=source=>{
 const names=new Set();
 for(const match of source.matchAll(/export\\s+const\\s+([A-Za-z0-9_]+)/g))names.add(match[1]);
 for(const match of source.matchAll(/export\\s*\\{([^}]+)\\}/gs))
  for(const token of match[1].split(',')){
   const name=token.trim().split(/\\s+as\\s+/)[0];
   if(/^[A-Za-z_$][\\w$]*$/.test(name))names.add(name);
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
assert.equal(lock,read('./package-lock.json'));
assert.equal(tsconfig,read('./tsconfig.json'));

const modules=[
 'exploreOwnerFollowerWebhook542.ts',
 'ownerFollowScope653.ts',
 'ownerFollowEnrollment544.ts',
 'ownerFollowAuthProof547.ts',
 'ownerFollowLifecycle534.ts',
 'explorePublicFollowEndpoint669.ts',
 'explorePublicFollowDeletion669.ts',
 'explorePublicFollowAuthGeneration669.ts',
 'explorePublicFollowSignal667.ts',
 'ownerFollowActorVerify713.ts',
];
const moduleSet=new Set(modules);
for(const file of modules){
 const source=read('./src/'+file);
 for(const match of source.matchAll(/from\\s+['"]([.][^'"]+)['"]/g)){
  const target=match[1].replace(/^\\.\\//,'').replace(/\\.(?:js|ts)$/,'')+'.ts';
  assert.ok(moduleSet.has(target),'FOLLOW_LOCAL_IMPORT_OUTSIDE_ARCHIVED_CLOSURE_'+file+'_'+target);
  assert.ok(read('./src/'+target),'FOLLOW_LOCAL_IMPORT_FILE_MISSING_'+target);
 }
}
const source=(file)=>read('./src/'+file);
assert.match(source('exploreOwnerFollowerWebhook542.ts'),/APP542_OWNER_HTTP_COMPILED_OPEN\\s*=\\s*false/);
assert.match(source('ownerFollowEnrollment544.ts'),/APP544_ENROLLMENT_COMPILED_OPEN\\s*=\\s*false/);
assert.match(source('ownerFollowAuthProof547.ts'),/APP547_AUTH_PROOF_COMPILED_OPEN\\s*=\\s*false/);
assert.match(source('explorePublicFollowEndpoint669.ts'),/APP669_PUBLIC_FOLLOW_ENDPOINT_COMPILED_OPEN\\s*=\\s*false/);
assert.match(source('explorePublicFollowDeletion669.ts'),/APP669_PUBLIC_FOLLOW_DELETION_HOOK_COMPILED_OPEN\\s*=\\s*false/);
assert.match(source('ownerFollowActorVerify713.ts'),/APP713_ACTOR_PROOF_COMPILED_OPEN\\s*=\\s*true/);
assert.match(source('ownerFollowActorVerify713.ts'),/APP713_ACTOR_CANARY_UID\\s*=\\s*['"]rcZ2GZrBndOZzT8C635eiNBjYIJ2['"]/);

console.log('FUNCTIONS_MAIN_PREVIEW_EXPORT_DELTA_31_TO_72=PASS');
console.log('FOLLOW_SIX_EXPORTS_AND_LOCAL_DEPENDENCY_CLOSURE=PASS');
console.log('FOLLOW_542_544_547_669_GATES_REMAIN_COMPILED_OFF=PASS');
console.log('FOLLOW_713_REMAINS_FIXED_CANARY_ONLY=PASS');
console.log('FUNCTIONS_PACKAGE_LOCK_AND_TSCONFIG_BASELINE=PASS');
console.log('NO_FUNCTIONS_DEPLOY_OR_ACTIVATION=PASS');
