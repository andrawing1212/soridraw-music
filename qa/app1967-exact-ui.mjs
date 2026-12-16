// QA-only: actual PR #1967 React component rendered and clicked in Chromium.
// No Firebase, real user account, AI provider, or network to production.
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {resolve,join} from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const pinned='e610ef0439b7155095c14a83cc3ae22821bd8589';
const source=readFileSync('src/pages/FavoritesPage.tsx','utf8');
const start=source.indexOf('  const renderNoteLyricBody=(slot:MusicNoteLyricSlot)=>{');
const end=source.indexOf('\n\n  // Existing UID-scoped signal;',start);
assert(start>=0&&end>start&&end-start<5000,'APP1967_EXACT_RENDER_SLICE_MISSING');
const snippet=source.slice(start,end);
assert(snippet.includes("onGenerate={lang=>void generateNoteLyric('korean',lang)}"));
const prefix=[
  "import React from 'react';",
  "import {createRoot} from 'react-dom/client';",
  "import {Music} from 'lucide-react';",
  "import LyricLanguageAddCard from '../src/components/music/LyricLanguageAddCard';",
  "window.qa1967Calls=[];",
  "function QAApp(){",
  "  const [state,setState]=React.useState({korean:'',english:'Foreign original song lyrics',readonly:false,verified:true});",
  "  React.useEffect(()=>{window.qa1967SetState=setState;},[]);",
  "  const selectedSong={id:'qa1967-synthetic-song',lyrics:{korean:state.korean,english:state.english}};",
  "  const isSelectedSongReadOnly=state.readonly;",
  "  const notePrivateLyricVerified=state.verified;",
  "  const isEditing=false,isFavoriteDetailOpening=false,noteLyricBusy=null;",
  "  const noteLyricIsBusy=()=>false;",
  "  const getFavoriteDocumentId=s=>s.id;",
  "  const musicNoteLyricSlots=s=>({korean:{text:s.lyrics.korean,lang:'ko'},english:{text:s.lyrics.english,lang:'en'}});",
  "  const readNoteLyricView=(s,slot)=>{const entry={text:s.lyrics[slot],lang:slot==='korean'?'ko':'en',title:'Synthetic Title'};return {entry,current:entry,index:0,entries:[entry]};};",
  "  const noteKoreanSource=()=>null;",
  "  const noteLanguageLabels={ko:{ko:'한글',api:'Korean'},en:{ko:'영어',api:'English'},ja:{ko:'일본어',api:'Japanese'}};",
  "  const isLyricLanguageChoiceBlocked=()=>false;",
  "  const generateNoteLyric=(slot,lang)=>window.qa1967Calls.push(slot+':'+lang);",
  "  const noteLyricGenerationHoldMessage='가사 생성은 서버 저장 검증 후 사용할 수 있습니다.';",
  "  const noteLyricText=slot=>readNoteLyricView(selectedSong,slot).entry.text;",
  "  const projectLyricCues=text=>text;",
  "  const noteLyricCardCues={korean:[],english:[]},noteCueCustomNames=()=>[];",
].join('\n');
const suffix=[
  "  return <main style={{background:'#161617',color:'white',minHeight:'650px',padding:'24px',fontFamily:'sans-serif'}}>",
  "    <h1>APP1967 synthetic Music Note lyric card rendering</h1>",
  "    <section aria-label='한글 가사' style={{padding:20,border:'1px solid #888',maxWidth:500,marginBottom:18}}><h2>한글 가사</h2>{renderNoteLyricBody('korean')}</section>",
  "    <section aria-label='외국어 가사' style={{padding:20,border:'1px solid #888',maxWidth:500}}><h2>외국어 가사</h2>{renderNoteLyricBody('english')}</section>",
  "  </main>;",
  "}",
  "createRoot(document.getElementById('root')).render(<QAApp/>);",
].join('\n');
mkdirSync('.qa1967',{recursive:true});
writeFileSync('.qa1967/entry.tsx',prefix+'\n'+snippet+'\n'+suffix+'\n');
await build({entryPoints:['.qa1967/entry.tsx'],outfile:'.qa1967/bundle.js',bundle:true,format:'iife',platform:'browser',jsx:'automatic',target:['chrome120'],logLevel:'error'});
const html='<!doctype html><html lang="ko"><head><meta charset="utf-8"/></head><body style="margin:0"><div id="root"></div><script src="/bundle.js"></script></body></html>';
const js=readFileSync('.qa1967/bundle.js');
const server=createServer((req,res)=>{
  if(req.url==='/'||req.url==='/index.html'){res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});res.end(html);return;}
  if(req.url==='/bundle.js'){res.writeHead(200,{'Content-Type':'application/javascript','Cache-Control':'no-store'});res.end(js);return;}
  res.writeHead(404);res.end();
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const base='http://127.0.0.1:'+server.address().port;
const require=createRequire(import.meta.url);
const {chromium}=require(resolve(process.env.RUNNER_TEMP,'app1967-tools/node_modules/playwright-core'));
const execPath=['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium'].find(p=>{try{return !!readFileSync(p)}catch{return false}});
assert(execPath,'APP1967_RUNNER_CHROMIUM_NOT_FOUND');
const browser=await chromium.launch({executablePath:execPath,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
let checks=0;
try{
  const context=await browser.newContext({viewport:{width:420,height:900},serviceWorkers:'block'});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    return url.origin===base?route.continue():route.abort();
  });
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(base+'/',{waitUntil:'load',timeout:30000});
  const korean=page.getByRole('region',{name:'한글 가사'});
  const foreign=page.getByRole('region',{name:'외국어 가사'});
  await korean.getByRole('button',{name:'한글 추가 생성'}).waitFor({state:'visible',timeout:15000});
  assert.equal(await korean.getByRole('button',{name:'한글 추가 생성'}).isEnabled(),true);
  assert.equal(await korean.getByRole('combobox',{name:'추가할 가사 언어'}).inputValue(),'ko');
  assert.deepEqual(await page.evaluate(()=>window.qa1967Calls),[],'no auto AI call on opening card');
  console.log('APP1967_UI_FOREIGN_ONLY_KOREAN_ADD_CARD_AND_ZERO_AUTO_CALL=PASS');checks++;
  mkdirSync(join(process.env.RUNNER_TEMP,'app1967-screens'),{recursive:true});
  await page.screenshot({path:join(process.env.RUNNER_TEMP,'app1967-screens/foreign-only.png')});
  await korean.getByRole('button',{name:'한글 추가 생성'}).click();
  await page.waitForFunction(()=>window.qa1967Calls.length===1);
  assert.deepEqual(await page.evaluate(()=>window.qa1967Calls),['korean:ko']);
  console.log('APP1967_UI_EXPLICIT_CLICK_DISPATCHES_KOREAN_KO_ONCE=PASS');checks++;
  await page.evaluate(()=>window.qa1967SetState({korean:'Korean lyric',english:'',readonly:false,verified:true}));
  await foreign.getByRole('button',{name:'외국어 추가 생성'}).waitFor({state:'visible'});
  assert.equal(await korean.getByRole('button',{name:'한글 추가 생성'}).count(),0);
  console.log('APP1967_UI_KOREAN_ONLY_FOREIGN_ADD_UNCHANGED=PASS');checks++;
  await page.evaluate(()=>window.qa1967SetState({korean:'Korean lyric',english:'Foreign lyric',readonly:false,verified:true}));
  await page.waitForFunction(()=>document.querySelectorAll('button').length===0);
  assert.equal(await page.getByRole('button',{name:'한글 추가 생성'}).count(),0);
  console.log('APP1967_UI_BOTH_PRESENT_NO_ADD_CARD=PASS');checks++;
  await page.evaluate(()=>window.qa1967SetState({korean:'',english:'Foreign lyric',readonly:true,verified:true}));
  await korean.locator('.soridraw-musicnote-lyric-body').waitFor({state:'visible'});
  assert.equal(await korean.getByRole('button',{name:'한글 추가 생성'}).count(),0);
  console.log('APP1967_UI_READ_ONLY_NO_ADD_BUTTON=PASS');checks++;
  await page.evaluate(()=>window.qa1967SetState({korean:'',english:'Foreign lyric',readonly:false,verified:false}));
  await korean.getByRole('button',{name:'한글 추가 생성'}).waitFor({state:'visible'});
  assert.equal(await korean.getByRole('button',{name:'한글 추가 생성'}).isDisabled(),true);
  assert.equal(await korean.getByRole('status').count(),1);
  console.log('APP1967_UI_NO_VERIFIED_OWNER_NO_GENERATION=PASS');checks++;
  assert.deepEqual(errors,[],'React runtime page errors');
  assert.deepEqual(await page.evaluate(()=>window.qa1967Calls),['korean:ko'],'no unexpected generator dispatch');
  await context.close();
  console.log('APP1967_EXACT_HEAD='+pinned+'; REACT_BROWSER_UI='+checks+'/6_PASS; REMOTE_AUTH_AI_STORAGE=NOT_TESTED; NETWORK_USER_WRITES=0');
}finally{await browser.close();await new Promise(ok=>server.close(ok));}
