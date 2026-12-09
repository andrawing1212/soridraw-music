// APP396/448: source-only standalone Production GET receiver package.
// No credentials, provider calls, IAM, data access, deploy, or workflow dispatch.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT=fileURLToPath(new URL('../',import.meta.url));
const FUNCTIONS=join(ROOT,'functions');
const SOURCE_REF='e4e72bf4c12d5adb2fbc7de59d048edcdc0bc019';
const TARGET='publicLikeWindowConfig448Production';
const SOURCES={
 'exploreLikePublicConfig448':'acecfa024868b6560ec65db42f4361eb0d3cf55d',
 'exploreLikeBatchSettings416':'10da9366e5874b104e188595027382643282cbc6',
 'exploreLikeEnvironment416':'cf304e076836d7b377ffcbe52c574a5408d6885e',
};
const LOCK='c6e9e9089483ccfde31d33739c9228b50d3f8cce';
const gitBlob=data=>createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex');
const sha256=data=>createHash('sha256').update(data).digest('hex');

assert.equal(process.argv.length,4,'USAGE: node scripts/prepare-app396-448-production-single-receiver.mjs --out <new-temp-directory>');
assert.equal(process.argv[2],'--out','OUTPUT_FLAG');
const output=resolve(process.argv[3]);
const projectRoot=resolve(ROOT);
assert(output!==projectRoot&&!output.startsWith(projectRoot+'/'),'OUTSIDE_REPO_ONLY');
assert(!existsSync(output),'OUTPUT_MUST_NOT_EXIST');
const lockBytes=readFileSync(join(FUNCTIONS,'package-lock.json'));
assert.equal(gitBlob(lockBytes),LOCK,'FUNCTIONS_LOCK_DRIFT');
const lock=JSON.parse(lockBytes.toString('utf8'));
const version=p=>{
 const v=lock.packages?.['node_modules/'+p]?.version;
 assert.match(String(v||''),/^\d+\.\d+\.\d+$/,'DEPENDENCY_'+p);
 return v;
};
assert.equal(version('typescript'),'5.9.3','TYPESCRIPT_PIN');
assert.equal(version('firebase-admin'),'12.7.0','FIREBASE_ADMIN_PIN');
assert.equal(version('firebase-functions'),'4.9.0','FIREBASE_FUNCTIONS_PIN');
const require=createRequire(join(FUNCTIONS,'package.json'));
const ts=require('typescript');
assert.equal(ts.version,version('typescript'),'INSTALLED_COMPILER_PIN');
const compiled={};
for(const [name,expected] of Object.entries(SOURCES)){
 const bytes=readFileSync(join(FUNCTIONS,'src',name+'.ts'));
 assert.equal(gitBlob(bytes),expected,'SOURCE_DRIFT_'+name);
 const output=ts.transpileModule(bytes.toString('utf8'),{
  fileName:name+'.ts',
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2017},
  reportDiagnostics:true,
 });
 assert.equal((output.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,'TRANSPILE_'+name);
 compiled[name+'.js']=output.outputText;
}
const configSrc=readFileSync(join(FUNCTIONS,'src','exploreLikePublicConfig448.ts'),'utf8');
assert.match(configSrc,/publicLikeWindowConfig448Production\s*=\s*makeCommonPublicLikeConfig448\(\)/);
assert.match(configSrc,/STAGE416_ENVIRONMENTS\.preview\.timingPath/);
assert.match(configSrc,/readLikeBatchTimingAt416\(/);
const entry=[
 "'use strict';",
 "const admin=require('firebase-admin');",
 "admin.initializeApp({databaseURL:'https://soridraw-app-866a5-default-rtdb.firebaseio.com'});",
 "exports.publicLikeWindowConfig448Production=require('./exploreLikePublicConfig448').publicLikeWindowConfig448Production;",
 "if(typeof exports.publicLikeWindowConfig448Production!=='function'||Object.keys(exports).join(',')!=='publicLikeWindowConfig448Production')throw Error('APP448_EXACT_ONE_EXPORT_REQUIRED');",
 '',
].join('\n');
const pkg={name:'soridraw-448-production-single-receiver',private:true,
 main:'lib/index.js',engines:{node:'22'},
 dependencies:{'firebase-admin':'^12.0.0','firebase-functions':'^4.5.0'}};
// Derive the complete transitive npm lock from the exact audited Functions lock.
// Keep every resolved/integrity record, including optional and dev records;
// npm ci --omit=dev --ignore-scripts uses only the needed pinned packages.
assert.equal(lock.lockfileVersion,3,'LOCKFILE_V3_REQUIRED');
assert.equal(lock.packages?.['']?.name,'functions','BASE_ROOT_LOCK_DRIFT');
const originalPackages=Object.keys(lock.packages);
assert(originalPackages.length>200,'TRANSITIVE_LOCK_INCOMPLETE');
const locked=structuredClone(lock);
locked.name=pkg.name;
locked.packages['']={
 name:pkg.name,
 engines:{node:'22'},
 dependencies:{'firebase-admin':'^12.0.0','firebase-functions':'^4.5.0'},
};
for(const name of Object.keys(locked.packages).filter(k=>k)){
 const item=locked.packages[name];
 assert.equal(typeof item.version,'string','TRANSITIVE_VERSION_MISSING_'+name);
 if(item.resolved)assert.match(String(item.integrity||''),/^sha(1|256|384|512)-/,'TRANSITIVE_INTEGRITY_MISSING_'+name);
}
assert.deepEqual(pkg.dependencies,locked.packages[''].dependencies,'ROOT_DEPENDENCIES_LOCK_MATCH');
assert.equal(Object.keys(locked.packages).length,originalPackages.length,'TRANSITIVE_PACKAGES_UNCHANGED');
const lockText=JSON.stringify(locked,null,2)+'\\n';
const lockDigest=sha256(Buffer.from(lockText));
const manifest={schema:448,mode:'PREPARATION_ONLY',releaseAllowed:false,approval:null,
 target:TARGET,region:'asia-northeast3',project:'soridraw-app-866a5',
 sourceRef:SOURCE_REF,sourceBlobs:SOURCES,functionsLockBlob:LOCK,
 masterPath:'likeBatchTiming416/current',otherExportsIncluded:false,
 lockedDirectVersions:{'firebase-admin':version('firebase-admin'),'firebase-functions':version('firebase-functions')},
 transitivePackageRecords:originalPackages.length-1,generatedPackageLockSha256:lockDigest,codeHashes:
 Object.fromEntries(Object.entries(compiled).map(([n,s])=>[n,sha256(s)]))};
mkdirSync(join(output,'lib'),{recursive:true});
for(const [n,s] of Object.entries(compiled))writeFileSync(join(output,'lib',n),s);
writeFileSync(join(output,'lib','index.js'),entry);
writeFileSync(join(output,'package.json'),JSON.stringify(pkg,null,2)+'\n');
writeFileSync(join(output,'package-lock.json'),lockText);
writeFileSync(join(output,'app448-preparation-manifest.json'),JSON.stringify(manifest,null,2)+'\n');
assert.deepEqual(Object.keys(pkg.dependencies).sort(),['firebase-admin','firebase-functions']);
assert.equal(sha256(readFileSync(join(output,'package-lock.json'))),lockDigest,'OUTPUT_LOCK_HASH');
console.log('APP396_448_PRODUCTION_SINGLE_RECEIVER_SOURCE_ONLY=PASS');
console.log('APP396_448_PINNED_TRANSITIVE_LOCK=PASS; RECORDS='+String(originalPackages.length-1));
console.log('TARGET='+TARGET+'; PREPARATION_ONLY; RELEASE=HOLD; CLOUD_WRITES=0');
