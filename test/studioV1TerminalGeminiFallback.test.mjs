import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../src/services/geminiService.ts', import.meta.url), 'utf8');
const a = source.indexOf('function collectGeminiErrorFragments(');
const b = source.indexOf('function getGeminiFallbackReason(');
const c = source.indexOf('  let responseError: any = null;');
const d = source.indexOf('  let result: any;', c);
assert.ok(a >= 0 && b > a && c >= 0 && d > c);
const helpers = source.slice(a,b);
const handler = source.slice(c,d);
const {outputText}=ts.transpileModule(helpers + '\nasync function run(failure:any) {\nlet calls=0,response:any;\nconst ai={models:{generateContent:async()=>{calls++;return {text:"{}"}}}};\nconst generateContentWithModelFallback=async()=>{throw failure};\nconst generateParams={},systemInstruction="",GEMINI_TEXT_MODEL_CHAIN=["test"],GEMINI_FALLBACK_STABILITY_INSTRUCTION="",withGeminiAuditRequestMeta=(x:any)=>x;\ntry {\n'+handler+'\nreturn {calls,success:true};} catch(error) {return {calls,success:false,message:error.message};}}', {compilerOptions:{target:ts.ScriptTarget.ES2022}});
const run=new Function('console',outputText+'\nreturn run;')({warn(){},error(){}});
for(const [status,code,calls,success] of [
  [429,'GEMINI_RATE_LIMITED',0,false],
  [429,'resource-exhausted',0,false],
  [401,'APP_CHECK_INVALID',0,false],
  [403,'permission-denied',0,false],
  [402,'GEMINI_UPSTREAM_ERROR',0,false],
  [408,'GEMINI_UPSTREAM_ERROR',0,false],
  [503,'GEMINI_UPSTREAM_UNAVAILABLE',0,false],
  [400,'INVALID_ARGUMENT response_schema',0,false],
  [0,'content failure',1,true],
]) {
  test('V1 compact fallback boundary: '+status+' '+code,async()=>{
    const failure=Object.assign(new Error('HTTP '+status+' '+code),{status,code});
    assert.deepEqual(await run(failure),success?{calls,success}:{calls,success,message:failure.message});
  });
}
