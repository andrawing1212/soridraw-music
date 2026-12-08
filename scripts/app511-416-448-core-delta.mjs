import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const sha=s=>createHash('sha256').update(s).digest('hex');
const OLD='COMMON_PUBLIC_LIKE_CONFIG_ENDPOINT_448',NEW='COMMON_PUBLIC_LIKE_CONFIG_PRODUCTION_ENDPOINT_448',FN='readCommonPublicLikeMinutes448';
const PINS={'preview-entry.mjs':'a906e00df4533f149f19cf1b56987a85fabae817e33f8c8882132a9b9d20592e','production-main.mjs':'76738138b8330032a67fde38c3091da45de8fcbebb2f88567ecc878f842c0f43'};
const parse=(ts,s)=>{const f=ts.createSourceFile('core.mjs',s,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);assert.equal(f.parseDiagnostics.length,0,'SYNTAX');return f;};
function find(ts,f,name){
 const a=f.statements.filter(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name||ts.isVariableStatement(n)&&n.declarationList.declarations.some(d=>d.name.getText(f)===name));
 assert.equal(a.length,1,'DECLARATION_'+name);return a[0];
}
export function patch448(ts,name,source,canonical){
 assert.equal(sha(source),PINS[name],'EXACT_BASE_CORE');
 const f=parse(ts,source),c=parse(ts,canonical),old=find(ts,f,OLD),fn=find(ts,f,FN),newDecl=find(ts,c,NEW),newFn=find(ts,c,FN);
 assert(old.getText(f).includes('publicLikeWindowConfig448Candidate'),'OLD_URL');
 assert(newDecl.getText(c).includes('publicLikeWindowConfig448Production'),'NEW_URL');
 assert(!source.includes(NEW),'ALREADY_PATCHED');
 assert(fn.getText(f).includes(OLD),'OLD_HELPER');
 const calls=[];function walk(n){if(ts.isCallExpression(n)&&ts.isIdentifier(n.expression)&&n.expression.text===FN)calls.push(n);ts.forEachChild(n,walk);}walk(f);
 assert.equal(calls.length,2,'EXACT_CALL_COUNT');assert(calls.every(n=>n.arguments.length===0),'OLD_CALL_SHAPE');
 const edits=[{start:old.end,end:old.end,text:'\n'+newDecl.getText(c)},{start:fn.getStart(f),end:fn.end,text:newFn.getText(c)},...calls.map(n=>({start:n.getStart(f),end:n.end,text:FN+'(this.env)'}))].sort((a,b)=>b.start-a.start);
 let result=source;for(const e of edits)result=result.slice(0,e.start)+e.text+result.slice(e.end);
 parse(ts,result);return result;
}
export async function verify448Core(ts,Miniflare,modules,meta,name){
 const core=modules.find(m=>m.name===name);assert(core);
 const source=core.source+'\nexport {readCommonPublicLikeMinutes448 as fixtureRead448};';
 const worker={name:'fixture',modulesRoot:'/fixture',modules:[{type:'ESModule',path:'/fixture/driver.mjs',contents:'import {fixtureRead448} from "./'+name+'";export default {async fetch(req){try{return Response.json({minutes:await fixtureRead448(await req.json())})}catch(e){return Response.json({error:String(e.message)},{status:503})}}};'},...modules.map(m=>({type:'ESModule',path:'/fixture/'+m.name,contents:m.name===name?source:m.source}))],compatibilityDate:meta.resources.script_runtime.compatibility_date,compatibilityFlags:meta.resources.script_runtime.compatibility_flags||[]};
 const calls=[];let fail=false;worker.outboundService=async req=>{assert.equal(req.method,'GET');assert(/^https:\/\/asia-northeast3-soridraw-app-866a5\.cloudfunctions\.net\/publicLikeWindowConfig448(Candidate|Production)$/.test(req.url),'OUTBOUND_DENIED');calls.push(req.url);return Response.json(fail?{ok:false}:{ok:true,data:{publicMinutes:20}},{status:fail?503:200});};
 const mf=new Miniflare(worker);
 try{await mf.ready;const call=env=>mf.dispatchFetch('https://fixture.invalid/',{method:'POST',body:JSON.stringify(env)});
 for(const e of ['preview','production']){const r=await call({SORIDRAW_ENVIRONMENT:e});assert.equal(r.status,200);assert.equal((await r.json()).minutes,20);}
 assert(calls[0].endsWith('Candidate')&&calls[1].endsWith('Production'));
 for(const e of ['test','unknown'])assert.equal((await call({SORIDRAW_ENVIRONMENT:e})).status,503);
 assert.equal(calls.length,2);fail=true;assert.equal((await call({SORIDRAW_ENVIRONMENT:'production'})).status,503);
 }finally{await mf.dispose();}
 console.log('APP511_448_WORKERD_CONFIG_DELTA_PASS='+name);
}
