import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const read=p=>readFileSync(p,'utf8');
const modules={};
function compile(name){
 const p='functions/src/'+name+'.ts';
 const mod={exports:{}};
 vm.runInNewContext(ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,
 {module:mod,exports:mod.exports,require:id=>{if(Object.hasOwn(modules,id))return modules[id];throw Error('unexpected '+id);},Error,Number,Array,Date},{timeout:2500});
 return mod.exports;
}
modules['./exploreLikeEnvironment416']=compile('exploreLikeEnvironment416');
modules['./exploreLikeBatchSettings416']=compile('exploreLikeBatchSettings416');
const paths=[];let value={privateMinutes:3,publicMinutes:20,version:17,updatedAtMs:42},fail=false;
modules['firebase-functions/v2/https']={onRequest:(_opts,handler)=>handler};
modules['firebase-admin/database']={getDatabase:()=>({ref:path=>({get:async()=>{paths.push(path);if(fail)throw Error('unavailable');return {val:()=>value};}})})};
const api=compile('exploreLikePublicConfig448');
async function invoke(handler,method='GET'){
 let status,body,cache;
 await handler({method},{status(n){status=n;return this;},json(v){body=v;return this;},set(k,v){assert.equal(k,'Cache-Control');cache=v;return this;}});
 return {status,body:JSON.parse(JSON.stringify(body)),cache};
}
for(const fn of [api.publicLikeWindowConfig448Candidate,api.publicLikeWindowConfig448Production]){
 const r=await invoke(fn);assert.equal(r.status,200);assert.deepEqual(r.body,{ok:true,data:{publicMinutes:20,version:17}});assert.equal(r.cache,'no-store');
 assert.equal((await invoke(fn,'POST')).status,405);
}
assert.deepEqual(paths,['likeBatchTiming416/current','likeBatchTiming416/current']);
value={...value,publicMinutes:1,version:18};
assert.equal((await invoke(api.publicLikeWindowConfig448Production)).body.data.publicMinutes,1);
fail=true;assert.equal((await invoke(api.publicLikeWindowConfig448Production)).status,503);fail=false;
value={...value,publicMinutes:2};assert.equal((await invoke(api.publicLikeWindowConfig448Production)).status,503);
assert.ok(paths.every(p=>p==='likeBatchTiming416/current'));
const entry=read('cloudflare/explore-worker/canonical/preview-entry.js');
const constants=entry.match(/const COMMON_PUBLIC_LIKE_CONFIG_ENDPOINT_448 =[\s\S]*?(?=const EXPLORE_LIKE_BATCH_ROUTE_103)/)[0];
const helper=entry.match(/async function readCommonPublicLikeMinutes448\([\s\S]*?\n\}(?=\n\nasync function scheduleExploreLikeAggregate103)/)[0];
const ctx={Set,Number,Error};vm.createContext(ctx);
vm.runInContext(constants+helper+'\nthis.read448=readCommonPublicLikeMinutes448;',ctx);
const calls=[];const http=async(url,opts)=>{calls.push(url);assert.equal(opts.method,'GET');return {ok:true,json:async()=>({ok:true,data:{publicMinutes:20}})}};
assert.equal(await ctx.read448({SORIDRAW_ENVIRONMENT:'preview'},http),20);
assert.equal(await ctx.read448({SORIDRAW_ENVIRONMENT:'production'},http),20);
assert.deepEqual(calls,[
'https://asia-northeast3-soridraw-app-866a5.cloudfunctions.net/publicLikeWindowConfig448Candidate',
'https://asia-northeast3-soridraw-app-866a5.cloudfunctions.net/publicLikeWindowConfig448Production']);
for(const env of [{SORIDRAW_ENVIRONMENT:'test'},{},undefined])await assert.rejects(ctx.read448(env,http),/448_PUBLIC_CONFIG_UNAVAILABLE/);
assert.equal(calls.length,2);
await assert.rejects(ctx.read448({SORIDRAW_ENVIRONMENT:'production'},async()=>({ok:false,json:async()=>({ok:false})})),/448_PUBLIC_CONFIG_UNAVAILABLE/);
await assert.rejects(ctx.read448({SORIDRAW_ENVIRONMENT:'production'},async()=>({ok:true,json:async()=>({ok:true,data:{publicMinutes:2}})})),/448_PUBLIC_CONFIG_UNAVAILABLE/);
assert.equal((entry.match(/await readCommonPublicLikeMinutes448\(this\.env\)/g)||[]).length,2);
assert.match(entry,/currentCommonOpen448\s*\?Number\(currentPublicWindow416\.publicMinutes\)/);
assert.match(entry,/open448\s*\?Number\(current448\.publicMinutes\)/);
assert.match(read('functions/src/index.ts'),/export \{ publicLikeWindowConfig448Candidate, publicLikeWindowConfig448Production \}/);
console.log('APP396_448_SINGLE_MASTER_ROOT_GET_ONLY=PASS');
console.log('APP396_448_EXACT_ENV_URL_TEST_OFF_FAILURE_CLOSED=PASS');
console.log('APP396_448_OPEN_WINDOW_CADENCE_PRESERVED=PASS');
console.log('CLOUD_WRITES=0; DEPLOYMENT=0');
