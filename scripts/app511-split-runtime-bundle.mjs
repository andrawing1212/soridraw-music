// Build both frozen repository inputs with identical compiler settings, keeping
// the five new audited modules external. No product source or live mutations.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,join,basename} from 'node:path';
import {createHash} from 'node:crypto';
const require=createRequire(import.meta.url);
const sha=x=>createHash('sha256').update(x).digest('hex');
const files=new Map([
 ['track-catalog-writer-103.mjs','75281d18319301228d8e9034bd5b7b6970dfb7db'],
 ['publication-commit-fence-103.mjs','425fab39859ae1a207922972f0a0fa3eef1c2e27'],
 ['publication-recovery-client-103.mjs','505818c62f5fab1b1de3530aa47db68abc49b2e8'],
 ['publication-projection-recovery-103.mjs','bfa6e5d1d61024d1cc7daa8f7f144e0b4d89dc8e'],
 ['publication-projection-receipt-103.mjs','2dacb0cb30546e7b438241539b5be07517c48a6d'],
]);
// The Git object hash verifies the audited bytes, not a regenerated equivalent.
function gitBlob(bytes){return createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');}
export const moduleNames=[...files.keys()];
export function runtimeModules(root){
 return [...files].map(([name,expected])=>{
  const bytes=readFileSync(join(root,'runtime',name));
  assert.equal(gitBlob(bytes),expected,'AUDITED_RUNTIME_MODULE_DRIFT_'+name);
  return {name:'app511/'+name,source:bytes.toString('utf8')};
 });
}
export async function buildSplit(oldRoot,newRoot,esbuildPath){
 const esbuild=require(esbuildPath);
 const modules=runtimeModules(newRoot);
 const externalized=new Set();
 const plugin={name:'app511-exact-runtime-external',setup(build){
  build.onResolve({filter:/\.mjs$/},args=>{
   const name=basename(args.path);
   if(!files.has(name))return;
   assert.equal(args.kind,'import-statement','RUNTIME_IMPORT_KIND');
   assert.equal(resolve(args.resolveDir,args.path),join(newRoot,'runtime',name),'RUNTIME_IMPORT_PATH');
   externalized.add(name);
   return {path:'./app511/'+name,external:true};
  });
 }};
 const compile=async(root,plugins)=> {
  const result=await esbuild.build({absWorkingDir:root,entryPoints:['canonical/preview-entry.js'],bundle:true,
   platform:'browser',format:'esm',target:'es2022',keepNames:true,legalComments:'none',write:false,
   external:['cloudflare:workers'],plugins,logLevel:'silent'});
  assert.equal(result.outputFiles.length,1,'SPLIT_BUNDLE_COUNT');
  return result.outputFiles[0].text;
 };
 const old=await compile(oldRoot,[]);
 const next=await compile(newRoot,[plugin]);
 // Commit-fence is loaded by the original modules' relative imports.
 assert.equal(externalized.size,4,'DIRECT_RUNTIME_IMPORT_COUNT');
 for(const name of ['track-catalog-writer-103.mjs','publication-recovery-client-103.mjs','publication-projection-recovery-103.mjs','publication-projection-receipt-103.mjs'])assert(externalized.has(name),'DIRECT_RUNTIME_IMPORT_MISSING');
 console.log(JSON.stringify({status:'APP511_SOURCE_MODULE_SPLIT',compiler:esbuild.version,old:sha(old),next:sha(next),modules:modules.map(m=>({name:m.name,sha:sha(m.source)}))}));
 return {old,next,modules};
}
export function stripNewImports(source,ts){
 const sf=ts.createSourceFile('split.mjs',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
 assert.equal(sf.parseDiagnostics.length,0);
 const imports=sf.statements.filter(n=>ts.isImportDeclaration(n)&&n.moduleSpecifier.text.startsWith('./app511/'));
 assert.equal(imports.length,4,'SPLIT_IMPORT_COUNT');
 const bound=[];
 for(const n of imports){
  assert(n.importClause?.namedBindings&&ts.isNamedImports(n.importClause.namedBindings)&&!n.importClause.name,'SPLIT_IMPORT_SHAPE');
  for(const e of n.importClause.namedBindings.elements){assert(!e.propertyName||e.propertyName.text===e.name.text,'SPLIT_IMPORT_ALIAS_HOLD');bound.push(e.name.text);}
 }
 assert.equal(new Set(bound).size,bound.length,'SPLIT_IMPORT_DUPLICATE');
 let rest=source;
 for(const n of imports.slice().reverse())rest=rest.slice(0,n.getStart(sf))+rest.slice(n.end);
 return {source:rest,preamble:imports.map(n=>n.getText(sf)).join('\n')+'\n',bound};
}
if(process.argv[2]==='--build'){
 const [oldRoot,newRoot,esbuildPath,out]=process.argv.slice(3);
 const b=await buildSplit(resolve(oldRoot),resolve(newRoot),esbuildPath);
 mkdirSync(out,{recursive:true});writeFileSync(join(out,'old.js'),b.old);writeFileSync(join(out,'new.js'),b.next);
}
