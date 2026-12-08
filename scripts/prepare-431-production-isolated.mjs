// Offline preparation only. No cloud credentials, calls, deployment or IAM writes.
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,copyFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const SHA='971b666f078a310b79971da518b18a4fde4d26af';
const blobs={
 'functions/src/explorePublicationRelease431.ts':'328763fa9ee5bc430b011f0a9ff29a00e76e6c83',
 'functions/src/explorePublicationReleaseEndpoint431.ts':'1fde881bd4a2eada46894e1b7e9d3a1ab29ff920',
 'functions/package.json':'34012584e2aad236be4165c07892dd68c904e962',
 'functions/package-lock.json':'c6e9e9089483ccfde31d33739c9228b50d3f8cce'
};
const root=resolve(process.argv[2]||'.');
const stage=resolve(process.argv[3]||'');
if(!process.argv[3]||existsSync(stage))throw Error('Require a new staging directory');
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
if(git('rev-parse','HEAD')!==SHA)throw Error('Exact source required');
for(const [file,sha] of Object.entries(blobs)){
 if(git('hash-object',file)!==sha)throw Error('Source drift: '+file);
}
if(git('status','--porcelain','--untracked-files=no'))throw Error('Tracked source modified');
const lock=JSON.parse(readFileSync(resolve(root,'functions/package-lock.json'),'utf8'));
const dependencies=Object.fromEntries(['firebase-admin','firebase-functions'].map(n=>{
 const v=lock.packages?.['node_modules/'+n]?.version;
 if(!/^\d+\.\d+\.\d+$/.test(v||''))throw Error('Dependency drift');
 return [n,v];
}));
const mods=['explorePublicationReleaseEndpoint431','explorePublicationRelease431'];
// Fresh source-only workspace; never trust pre-existing compiled modules.
const build=stage+'-build';
if(existsSync(build))throw Error('Build directory already exists');
mkdirSync(resolve(build,'src'),{recursive:true});
for(const m of mods)copyFileSync(resolve(root,'functions/src',m+'.ts'),resolve(build,'src',m+'.ts'));
for(const f of ['package.json','package-lock.json'])copyFileSync(resolve(root,'functions',f),resolve(build,f));
const env={PATH:process.env.PATH,HOME:process.env.HOME,SystemRoot:process.env.SystemRoot,USERPROFILE:process.env.USERPROFILE,APPDATA:process.env.APPDATA,LOCALAPPDATA:process.env.LOCALAPPDATA,TEMP:process.env.TEMP,CI:'true',npm_config_ignore_scripts:'true'};
const run=(cmd,args,cwd)=>execFileSync(cmd,args,{cwd,env,stdio:'inherit'});
if(process.versions.node.split('.')[0]!=='22')throw Error('Node 22 required');
const npm=(args,cwd)=>process.env.npm_execpath?run(process.execPath,[process.env.npm_execpath,...args],cwd):run('npm',args,cwd);
npm(['ci','--ignore-scripts','--no-audit','--no-fund'],build);
run(process.execPath,['node_modules/typescript/bin/tsc','--target','ES2022','--module','commonjs','--moduleResolution','node','--strict','--esModuleInterop','--skipLibCheck','--outDir','lib',...mods.map(m=>'src/'+m+'.ts')],build);

mkdirSync(resolve(stage,'lib'),{recursive:true});
for(const m of mods){
 const src=resolve(build,'lib',m+'.js');
 const bytes=readFileSync(src);
 if(!bytes.length||bytes.includes('SORIDRAW_LIKE_GUARD_HMAC_V1_SECRET'))throw Error('Unexpected module');
 copyFileSync(src,resolve(stage,'lib',m+'.js'));
}
const entry=`'use strict';
const admin=require('firebase-admin');
admin.initializeApp({databaseURL:'https://soridraw-app-866a5-default-rtdb.firebaseio.com'});
const entry=require('./explorePublicationReleaseEndpoint431');
exports.publicationRelease431Production=entry.publicationRelease431Production;
if(Object.keys(exports).join(',')!=='publicationRelease431Production'||typeof exports.publicationRelease431Production!=='function')throw Error('431 export mismatch');
`;
writeFileSync(resolve(stage,'lib/index.js'),entry);
writeFileSync(resolve(stage,'package.json'),JSON.stringify({name:'soridraw-production-publication431',private:true,main:'lib/index.js',engines:{node:'22'},dependencies},null,2)+'\n');
// Retain the complete original dependency resolution, with only root metadata
// adjusted; npm ci validates the lock without resolving newer dependencies.
const pkg=JSON.parse(readFileSync(resolve(stage,'package.json'),'utf8'));
const stagedLock=structuredClone(lock);
stagedLock.name=pkg.name;
stagedLock.packages['']={name:pkg.name,dependencies:pkg.dependencies,engines:pkg.engines};
writeFileSync(resolve(stage,'package-lock.json'),JSON.stringify(stagedLock,null,2)+'\n');
if(process.argv[4]!=='--archive-input-only'){
  npm(['ci','--omit=dev','--ignore-scripts','--no-audit','--no-fund'],stage);
  run(process.execPath,['-e',"const x=require('./lib/index.js');if(Object.keys(x).join(',')!=='publicationRelease431Production')process.exit(1)"],stage);
}
const files=['package.json','package-lock.json','lib/index.js',...mods.map(m=>'lib/'+m+'.js')];
writeFileSync(resolve(stage,'PREPARATION.json'),JSON.stringify({source:SHA,files:Object.fromEntries(files.map(f=>[f,createHash('sha256').update(readFileSync(resolve(stage,f))).digest('hex')])),target:'publicationRelease431Production',runtimeServiceAccount:'91309780603-compute@developer.gserviceaccount.com',secretVersion:'1',releaseAllowed:false,compiledArtifactProvenanceVerified:true,buildIdentityVerified:false,approval:null},null,2)+'\n');
console.log(process.argv[4]==='--archive-input-only' ? '431_ARCHIVE_INPUT_CREATED; RELEASE_HOLD' : '431_OFFLINE_STAGING_CREATED; RELEASE_HOLD; BUILD_IAM_UNVERIFIED');
