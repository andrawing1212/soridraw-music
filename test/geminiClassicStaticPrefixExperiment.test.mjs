import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

const base = '4aef9754c7efeb69e54d6330511f3fd5c1792657';
const path = 'src/services/geminiService.ts';
const original = execFileSync('git',['show',base+':'+path],{encoding:'utf8',maxBuffer:16*1024*1024});
const candidate = readFileSync(path,'utf8');
const technical = original.match(/const TECHNICAL_DIRECTION_LYRICS_GUARD = `([\s\S]*?)`;/)[1].trim();
const title = original.slice(original.indexOf('TITLE RULES (CRITICAL):',original.indexOf('  const systemInstruction = `\nYou are a professional music composer and lyricist.'))).split('\n\n${\n  params.isNoLyrics')[0];
assert.ok(title.startsWith('TITLE RULES (CRITICAL):') && title.length < 2000);
const entry = 'You are a professional music composer and lyricist.\n\n';
const marker = '${TECHNICAL_DIRECTION_LYRICS_GUARD}';

test('source-only movement of two independent blocks, no other source changes',()=>{
  const start=original.indexOf('  const systemInstruction = `\n'+entry);
  const end=original.indexOf('`.trim();',start)+9;
  assert.ok(start>=0 && end>start);
  const moved=original.slice(start,end).replace(title+'\n\n','').replace(marker,'').replace(entry,entry+marker+'\n\n'+title+'\n\n');
  assert.equal(candidate,original.slice(0,start)+moved+original.slice(end));
});

const require = createRequire(import.meta.url);
async function load(source){
  const result=await build({
    absWorkingDir:process.cwd(),entryPoints:[path],bundle:true,write:false,platform:'node',format:'cjs',
    packages:'external',logLevel:'silent',define:{'import.meta.env':'{}'},
    plugins:[{name:'isolated-prompt-capture',setup(b){
      b.onResolve({filter:/^\.{1,2}\/firebase$/},()=>({path:'firebase',namespace:'mock'}));
      b.onResolve({filter:/^\.\/geminiProxyClient$/},()=>({path:'proxy',namespace:'mock'}));
      b.onResolve({filter:/^\.\/geminiModelPreferences$/},()=>({path:'prefs',namespace:'mock'}));
      b.onLoad({filter:/.*/,namespace:'mock'},({path:p})=>({loader:'js',contents:p==='firebase'
        ? "export const auth={currentUser:{uid:'synthetic-test'}}; export const db={}; export const getFirebaseAppCheckToken=async()=>null;"
        : p==='prefs'
        ? "export const clearGeminiModelCooldown=()=>{}; export const getGeminiModelCooldown=()=>null; export const readGeminiAutoModelFallback=()=>true; export const readGeminiFixedModels=()=>['gemini-3.5-flash-lite']; export const setGeminiModelCooldown=()=>{};"
        : "export function createGeminiServerProxy(){return {models:{async generateContent(p){globalThis.__p1Captured.push(p);throw Object.assign(new Error('HTTP 400 INVALID_ARGUMENT response_schema synthetic stop'),{status:400,code:400});}}}}"}));
      b.onLoad({filter:/geminiService\.ts$/},args=>args.path===resolve(path)?{contents:source,loader:'ts',resolveDir:resolve('src/services')}:null);
    }}],
  });
  const module={exports:{}};
  new Function('require','module','exports',result.outputFiles[0].text)(require,module,module.exports);
  return module.exports.generateSong;
}

const cases=[
  ['ko',{lyricLanguages:['ko']}],
  ['ko-en',{lyricLanguages:['ko'],isKoreanEnglishMix:true,englishMixRatio:30,languageMixTargetLanguages:['en']}],
  ['ko-ja',{lyricLanguages:['ko'],isKoreanEnglishMix:true,englishMixRatio:30,languageMixTargetLanguages:['ja']}],
  ['multi-vocal-rap',{vocal:{male:1,female:1,rap:true}}],
  ['custom',{songStructure:'custom',customStructure:['Intro','Verse','Chorus','Outro'].map((section,i)=>({id:String(i),section,tags:[]}))}],
  ['ja',{lyricLanguages:['ja']}],
  ['instrumental',{includeLyrics:false,isNoLyrics:true}],
];
const common={genre:null,moods:[],themes:[],styles:[],instrumentSounds:[],userInput:'친구와 함께 걷던 길',lyricLanguages:['ko'],generationEngineVersion:'classic',vocal:{male:1,female:0,rap:false}};
const normalizeBlankLines=s=>s.split('\n').filter(l=>l.trim()).join('\n');
const withoutMoved=s=>normalizeBlankLines(s.replace(technical,'').replace(title,''));
const count=(s,part)=>s.split(part).length-1;
const commonPrefix=arr=>{let i=0;const first=arr[0];while(i<first.length&&arr.every(s=>s[i]===first[i]))i++;return first.slice(0,i)};

test('real generated requests preserve all unmoved lines, config/schema and contents; prefix grows',async()=>{
  const prevFetch=globalThis.fetch, prevRandom=Math.random, prevNow=Date.now;
  globalThis.fetch=async()=>{throw new Error('NETWORK FORBIDDEN IN P1 QA')};
  Math.random=()=>0.314159; Date.now=()=>1766000000000;
  try{
    const before=await load(original),after=await load(candidate);
    const oldPrompts=[],newPrompts=[];
    for(const [name,patch] of cases){
      async function capture(generate){
        globalThis.__p1Captured=[];
        await assert.rejects(generate(structuredClone({...common,...patch})));
        assert.equal(globalThis.__p1Captured.length,1,name+' exactly one mock attempt');
        const p=globalThis.__p1Captured[0];
        assert.equal(p.__soridrawMeta?.context,'generateSong');
        assert.ok(p.config.systemInstruction.includes('SECTION PERFORMANCE PLAN OUTPUT')||patch.isNoLyrics);
        return p;
      }
      const a=await capture(before),b=await capture(after);
      const ap=a.config.systemInstruction,bp=b.config.systemInstruction;
      assert.equal(count(ap,technical),1,name+' original guard');
      assert.equal(count(bp,technical),1,name+' candidate guard');
      assert.equal(count(ap,title),1,name+' original title');
      assert.equal(count(bp,title),1,name+' candidate title');
      assert.equal(withoutMoved(ap),withoutMoved(bp),name+' remaining lines');
      assert.deepEqual({...a.config,systemInstruction:undefined},{...b.config,systemInstruction:undefined},name+' config/schema');
      assert.deepEqual(a.contents,b.contents,name+' contents');
      assert.equal(a.model,b.model,name+' model');
      assert.deepEqual(a.__soridrawMeta.modelChain,b.__soridrawMeta.modelChain,name+' model chain');
      oldPrompts.push(ap);newPrompts.push(bp);
      console.log('P1 scenario',name,'old chars',ap.length,'new chars',bp.length);
    }
    const old=commonPrefix(oldPrompts),next=commonPrefix(newPrompts);
    console.log('P1 COMMON PREFIX UTF16 CHARS',old.length,'->',next.length,'UTF8 BYTES',Buffer.byteLength(old),'->',Buffer.byteLength(next));
    assert.ok(next.length>old.length+3000,'common prefix must materially increase');
  } finally {globalThis.fetch=prevFetch; Math.random=prevRandom; Date.now=prevNow; delete globalThis.__p1Captured;}
});
