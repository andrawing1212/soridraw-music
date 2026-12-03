// Only exact local source composition. No cloud mutation and no release authority.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
const sha=s=>createHash('sha256').update(s).digest('hex');
const require=createRequire(import.meta.url);
const ts=require(process.env.APP511_TYPESCRIPT_PATH||'typescript');
const printer=ts.createPrinter({removeComments:true,newLine:ts.NewLineKind.LineFeed});
function parse(source){const sf=ts.createSourceFile('bundle.mjs',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);assert.equal(sf.parseDiagnostics.length,0,'AST_PARSE_HOLD');return sf;}
const norm=(node,sf)=>printer.printNode(ts.EmitHint.Unspecified,node,sf).trim();
function key(n,sf,member=false){
 if(member){
  if(ts.isConstructorDeclaration(n))return 'constructor';
  if(n.name)return ts.SyntaxKind[n.kind]+':'+n.name.getText(sf);
 }else{
  if((ts.isFunctionDeclaration(n)||ts.isClassDeclaration(n))&&n.name)return 'decl:'+n.name.text;
  if(ts.isVariableStatement(n))return 'var:'+n.declarationList.declarations.map(d=>d.name.getText(sf)).join(',');
  if(ts.isExpressionStatement(n)&&ts.isCallExpression(n.expression)&&n.expression.expression.getText(sf)==='__name')return 'name:'+n.expression.arguments[0]?.getText(sf);
  if(ts.isExportAssignment(n))return 'export:default';
  if(ts.isExportDeclaration(n))return 'export:'+String(n.moduleSpecifier?.getText(sf)??'local');
  if(ts.isImportDeclaration(n))return 'import:'+n.moduleSpecifier.getText(sf)+':'+(n.importClause?.getText(sf)??'side-effect');
 }
 return 'raw:'+sha(norm(n,sf));
}
function index(nodes,sf,member=false){
 const map=new Map(),order=[],counts=new Map();
 for(const n of nodes){const k=key(n,sf,member),i=counts.get(k)??0;counts.set(k,i+1);const id=k+'#'+i;map.set(id,{id,k,n,sf,start:n.getStart(sf),end:n.end,raw:n.getText(sf),norm:norm(n,sf)});order.push(id);}
 return {map,order,counts};
}
function mergeText(active,base,next){
 const dir=mkdtempSync(join(tmpdir(),'app511-node-'));
 try{const paths=['a','b','n'].map(n=>join(dir,n));[active,base,next].forEach((v,i)=>writeFileSync(paths[i],v+'\n'));
 const r=spawnSync('git',['merge-file','-p',...paths],{encoding:'utf8',maxBuffer:32*1024*1024});return r.status===0?r.stdout.replace(/\n$/,''):null;}
 finally{rmSync(dir,{recursive:true,force:true});}
}
function apply(source,edits){
 let cursor=0,out='',undo=[];
 for(const e of [...edits].sort((a,b)=>a.start-b.start||a.end-b.end)){
  assert(e.start>=cursor&&e.end>=e.start,'OVERLAP_EDIT');out+=source.slice(cursor,e.start);
  undo.push({start:out.length,end:out.length+e.text.length,text:source.slice(e.start,e.end)});out+=e.text;cursor=e.end;
 }
 return {result:out+source.slice(cursor),undo};
}
function nested(rec){
 let n=rec.n;
 if(ts.isVariableStatement(n)&&n.declarationList.declarations.length===1)n=n.declarationList.declarations[0].initializer;
 if(!n)return null;
 if(ts.isClassDeclaration(n)||ts.isClassExpression(n))return {type:'class',nodes:n.members};
 if(ts.isObjectLiteralExpression(n))return {type:'object',nodes:n.properties};
 return null;
}
function rawOutside(rec,group){const nodes=group.nodes;if(!nodes.length)return null;return [rec.sf.text.slice(rec.start,nodes[0].getStart(rec.sf)),rec.sf.text.slice(nodes.at(-1).end,rec.end)];}
function nestedMerge(a,b,n){
 const groups=[a,b,n].map(nested);if(groups.some(x=>!x)||!groups.every(x=>x.type===groups[0].type))return null;
 const outside=[a,b,n].map((rec,i)=>rawOutside(rec,groups[i]));
 if(outside.some(x=>!x)||JSON.stringify(outside[1])!==JSON.stringify(outside[2]))return null;
 const indexes=[a,b,n].map((rec,i)=>index(groups[i].nodes,rec.sf,true));
 const result=mergeIndexes(...indexes,{member:true,separator:groups[0].type==='object'?',\n':'\n'});
 if(result.conflicts.length)return null;
 const edits=result.edits.map(e=>({...e,start:e.start-a.start,end:e.end-a.start}));
 const patched=apply(a.raw,edits);assert.equal(apply(patched.result,patched.undo).result,a.raw,'NESTED_REVERSE');
 return patched.result;
}
function mergeIndexes(A,B,N,{member=false,separator='\n'}={}){
 const edits=[],conflicts=[],stats={unchanged:0,alreadyPresent:0,replaced:0,merged:0,nestedMerged:0,inserted:0};
 const hold=(id,reason)=>conflicts.push({symbol:id.replace(/#\d+$/,''),reason});
 const ambiguous=x=>[A,B,N].some(m=>(m.counts.get(x.k)??0)>1);
 for(const id of B.order){
  const b=B.map.get(id),a=A.map.get(id),n=N.map.get(id);
  if(n&&b.norm===n.norm){stats.unchanged++;continue;}
  if(ambiguous(b)){hold(id,'DUPLICATE_ID');continue;}
  if(!n){if(!a){stats.alreadyPresent++;continue;}hold(id,'DELETION_REQUIRES_REFERENCE_PROOF');continue;}
  if(!a){hold(id,'LIVE_DECLARATION_ABSENT');continue;}
  if(a.norm===n.norm){stats.alreadyPresent++;continue;}
  let text;
  if(a.norm===b.norm){text=n.raw;stats.replaced++;}
  else{
   text=mergeText(a.raw,b.raw,n.raw);
   if(text!==null&&mergeText(text,n.raw,b.raw)===a.raw){stats.merged++;}
   else{
    // Compiler-only whitespace and line splits may hide disjoint semantic changes.
    // Accept a normalized merge only with an exact normalized reverse proof.
    const normalized=mergeText(a.norm,b.norm,n.norm);
    if(normalized!==null&&mergeText(normalized,n.norm,b.norm)===a.norm){text=normalized;stats.merged++;}
    else text=member?null:nestedMerge(a,b,n);
    if(text!==null)stats.nestedMerged++;
    else{hold(id,'BOTH_EDITED_DECLARATION');continue;}
   }
  }
  edits.push({start:a.start,end:a.end,text});
 }
 const baseCommon=B.order.filter(k=>N.map.has(k)),nextCommon=N.order.filter(k=>B.map.has(k));
 if(JSON.stringify(baseCommon)!==JSON.stringify(nextCommon))hold('bundle-order','BASE_CANDIDATE_DECLARATIONS_REORDERED');
 for(let i=0;i<N.order.length;){
  const k=N.order[i];if(B.map.has(k)){i++;continue;}
  const start=i,group=[];let collision=false;
  while(i<N.order.length&&!B.map.has(N.order[i])){
   const n=N.map.get(N.order[i++]),a=A.map.get(n.id);
   if(ambiguous(n)){hold(n.id,'DUPLICATE_NEW_DECLARATION');collision=true;continue;}
   if(a){if(a.norm!==n.norm){hold(n.id,'NEW_DECLARATION_COLLIDES_WITH_LIVE');collision=true;}else{stats.alreadyPresent++;collision=true;}continue;}
   group.push(n);
  }
  if(!group.length)continue;
  const left=N.order[start-1],right=N.order[i],l=A.map.get(left),r=A.map.get(right);
  if(collision||!l||!r||A.order.indexOf(right)!==A.order.indexOf(left)+1){for(const n of group)hold(n.id,'INSERTION_ANCHORS_NOT_ADJACENT');continue;}
  edits.push({start:r.start,end:r.start,text:group.map(n=>n.raw).join(separator)+separator});stats.inserted+=group.length;
 }
 return {edits,stats,conflicts};
}
export function resolveDeclarations(active,base,next){
 const indexes=[active,base,next].map(s=>{const sf=parse(s);return index(sf.statements,sf);});
 const r=mergeIndexes(...indexes),patched=apply(active,r.edits);
 assert.equal(apply(patched.result,patched.undo).result,active,'LIVE_REVERSE_NOT_EXACT');
 parse(patched.result);
 return {source:r.conflicts.length?null:patched.result,stats:r.stats,conflicts:r.conflicts};
}
export function selfTest(){
 const b='const x=1;\nfunction f(){return x;}\nconst z=3;\n';
 const a='const x=2;\nfunction f(){return x;}\nconst z=3;\n';
 const n='const x=1;\nfunction f(){return x+1;}\nfunction g(){return f();}\nconst z=3;\n';
 let r=resolveDeclarations(a,b,n);assert.equal(r.conflicts.length,0);assert(r.source.includes('x=2')&&r.source.includes('return x+1')&&r.source.includes('function g'));
 assert.equal(resolveDeclarations(a,b,b.replace('x=1','x=4')).source,null);
 const cb='const x=1;\nclass Foo {\n a(){return 1;}\n b(){return 2;}\n}\nconst y=1;\n';
 const ca=cb.replace('return 1','return 3');const cn=cb.replace('return 2','return 4');
 r=resolveDeclarations(ca,cb,cn);assert.equal(r.conflicts.length,0);assert(r.source.includes('return 3')&&r.source.includes('return 4'));
 const ob='const x=1;\nconst foo={\n a(){return 1;},\n b(){return 2;}\n};\nconst y=1;\n';
 r=resolveDeclarations(ob.replace('return 1','return 3'),ob,ob.replace('return 2','return 4'));assert.equal(r.conflicts.length,0);assert(r.source.includes('return 3')&&r.source.includes('return 4'));
 console.log('APP511_DECLARATION_EXACT_LIVE_PRESERVATION_AND_OVERLAP_HOLD=PASS');
}
if(process.argv[2]==='--self-test')selfTest();
