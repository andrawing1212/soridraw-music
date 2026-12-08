import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const path='src/services/sunoAudioRecovery.ts';
const source=readFileSync(path,'utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},reportDiagnostics:true});
assert.equal(compiled.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
let payload, archiveResult=null, calls=0, archives=0, events=[];
const exports={};
const sandbox={exports,require(name){
 if(name==='../firebase')return {auth:{currentUser:{uid:'fixture-user',getIdToken:async()=> 'fixture'}},getFirebaseAppCheckToken:async()=> 'fixture'};
 if(name==='./sunoR2Archive')return {archiveOldSunoMp3ToR2:async()=>{archives++;return archiveResult;}};
 throw Error('Unexpected import: '+name);
},fetch:async(url,options)=>{
 assert.equal(url,'https://us-central1-soridraw-app-866a5.cloudfunctions.net/getSunoTrackStatus');
 assert.equal(options.method,'POST');
 assert.equal(JSON.parse(options.body).taskId,'task');
 calls++;return {ok:true,json:async()=>payload};
},window:{dispatchEvent:event=>events.push(event)},CustomEvent:class {constructor(type,options){this.type=type;this.detail=options.detail;}},console};
vm.runInNewContext(compiled.outputText,sandbox,{filename:path});
const {recoverSunoAudioUrl,applyRecoveredSunoAudioUrl}=exports;
const A='https://example.invalid/a.mp3',B='https://example.invalid/b.mp3',C='https://example.invalid/c.mp3';
const track=(index,id)=>({index,...(id?{subTrackId:id}:{}),parent:{id:'parent',taskId:'task'}});
const item=(id,audioUrl)=>({id,audioUrl});
const p=(rows,urls,status='verified')=>({sunoData:rows,audioUrls:urls,audioValidationStatus:status,audioUrl:urls[0]});
const cases=[
 ['reordered ID',p([item('b',B),item('a',A)],[B,A]),track(0,'a'),'',A],
 ['other only legacy',p([item('a',''),item('b',B)],[B],''),track(0,'a'),'',null],
 ['missing ID',p([item('b',B)],[B]),track(0,'a'),'',null],
 ['wrong verified candidate',p([item('a',A),item('b',B)],[B,C]),track(0,'a'),'',null],
 ['same failed URL not sibling',p([item('a',A),item('b',B)],[A,B]),track(0,'a'),A,A],
 ['verified normal',p([item('a',A),item('b',B)],[A,B]),track(1,'b'),'',B],
 ['legacy index',p([item('a',A),item('b',B)],[A,B],''),track(1),'',B],
 ['pending',p([item('a',A)],[A],'pending_or_empty'),track(0,'a'),'',null],
 ['legacy standalone',{audioUrl:A},track(0),'',A],
 ['ambiguous standalone',{audioUrls:[A,B]},track(0),'',null],
 ['no second song',{audioUrl:A},track(1),'',null],
 ['legacy same-song alternate',{sunoData:[{id:'a',audioUrl:A,streamAudioUrl:C},item('b',B)]},track(0,'a'),A,C]
];
for(const [name,response,t,failed,expected] of cases){
 payload=response;events=[];const before=calls, beforeArchive=archives;
 const result=await recoverSunoAudioUrl(t,{failedUrl:failed});
 assert.equal(result?.audioUrl??null,expected,name);
 assert.equal(calls,before+1,name+' status calls');
 assert.equal(archives,beforeArchive+1,name+' archive calls');
 assert.equal(events.length,expected?1:0,name+' UI events');
 if(result)assert.equal(result.index,t.index,name+' original index');
 console.log('PASS',name);
}
const t={...track(1,'b'),parent:{id:'parent',taskId:'task',sunoData:[item('a',A),item('b',B)]}};
const applied=applyRecoveredSunoAudioUrl(t,{index:1,audioUrl:C});
assert.equal(applied.parent.sunoData[0].audioUrl,A);
assert.equal(applied.parent.sunoData[1].audioUrl,C);
assert.equal(t.parent.sunoData[1].audioUrl,B);
archiveResult={audioUrl:C,index:1,trackId:'parent',taskId:'task',sunoData:null,raw:{}};
const before=calls;
assert.equal((await recoverSunoAudioUrl(t)).audioUrl,C);
assert.equal(calls,before);
console.log('PASS R2 short circuit and sibling immutability; no network access');
