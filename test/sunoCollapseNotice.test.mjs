// Isolated markup regression: no Firebase or actual embed navigation.
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import test from 'node:test';
import assert from 'node:assert/strict';
const {outputFiles}=await build({
 stdin:{contents:"export {SunoEmbedPlayer} from './src/components/explore/ExploreSunoPlayer';",resolveDir:process.cwd(),loader:'ts'},
 bundle:true,write:false,format:'cjs',platform:'node',jsx:'automatic',external:['react','react/jsx-runtime'],
 plugins:[{name:'isolation',setup(b){
  b.onResolve({filter:/sunoShareResolveService$|\.css$/},a=>({path:a.path,namespace:'mock'}));
  b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:a.path.endsWith('.css')?'':'export const resolveSunoShare=async()=>null',loader:'js'}));
 }}]
});
const mod={exports:{}};
new Function('module','exports','require',outputFiles[0].text)(mod,mod.exports,createRequire(import.meta.url));
const {SunoEmbedPlayer}=mod.exports;
const request={id:'fixture',title:'LOCAL',selected:'https://suno.com/song/00000000-1111-4222-8333-444444444444'};
test('legacy expanded button visibly states collapse ends playback',()=>{
 for(const legacy of [true]){
  const markup=renderToStaticMarkup(createElement(SunoEmbedPlayer,{request,legacy,close(){}}));
  assert.match(markup,/<button[^>]*aria-expanded="true"[^>]*aria-label="[^"]*접기 \(재생 종료\)"[^>]*><span>접기<\/span><span>재생 종료<\/span><\/button>/);
  assert.equal((markup.match(/<iframe/g)||[]).length,1);
 }
});
test('legacy collapsed markup omits frame without claiming it still plays',()=>{
 for(const legacy of [true]){
  const markup=renderToStaticMarkup(createElement(SunoEmbedPlayer,{request,legacy,mini:true,close(){}}));
  assert.match(markup,/aria-expanded="false"/);
  assert(!markup.includes('<iframe'));
  assert(!markup.includes('<span>재생 종료</span>'));
 }
});

test('responsive player without hidden grant always retains visible iframe and no collapse controls',()=>{
 for (const mini of [false,true]) {
  const markup=renderToStaticMarkup(createElement(SunoEmbedPlayer,{request,mini,close(){}}));
  assert.equal((markup.match(/<iframe/g)||[]).length,1);
  assert(!markup.includes('접기'));
  assert(!markup.includes('suno-thumb'));
  assert.match(markup,/aria-label="닫기"/);
  assert.match(markup,/aria-label="더보기"/);
 }
});

test('granted compact markup keeps the same single official iframe and explicit expand/close',()=>{
 const props={request:{...request,coverUrl:'/fixture-cover.png'},canRetainMini:true,close(){}};
 const expanded=renderToStaticMarkup(createElement(SunoEmbedPlayer,{...props,mini:false}));
 const compact=renderToStaticMarkup(createElement(SunoEmbedPlayer,{...props,mini:true}));
 assert.match(expanded,/aria-label="플레이어 접기"/);
 assert.match(expanded,/data-mini="false"/);
 assert.match(compact,/data-mini="true"/);
 assert.match(compact,/class="suno-frame" hidden=""/);
 assert.match(compact,/class="suno-thumb"/);
 assert.match(compact,/aria-label="플레이어 펼치기"/);
 assert.match(compact,/aria-label="닫기"/);
 const frame=markup=>markup.match(/<iframe[^>]*>/g);
 assert.deepEqual(frame(compact),frame(expanded));
 assert.equal(frame(compact).length,1);
 const revoked=renderToStaticMarkup(createElement(SunoEmbedPlayer,{...props,mini:true,canRetainMini:false}));
 assert.match(revoked,/data-mini="false"/);
 assert(!revoked.includes('class="suno-frame" hidden'));
 assert(!revoked.includes('플레이어 접기'));
});

test('closed rail never collapses on its own; only an explicit granted collapse hides the frame',()=>{
 for(const grant of [false,true]) for(const mini of [false,true]){
  const html=renderToStaticMarkup(createElement(SunoEmbedPlayer,{request,mini,railClosed:true,canRetainMini:grant,close(){}}));
  const small=grant&&mini;
  assert.equal((html.match(/<iframe/g)||[]).length,1);
  assert.equal(html.includes('class="suno-frame" hidden'),small);
  assert.equal(html.includes('data-requires-rail="true"'),!small);
  assert(!html.includes('suno-rail-request'));
  assert.equal(html.includes('suno-thumb'),small);
  assert.match(html,/aria-label="닫기"/);
 }
});

// 드래그 접기 영역: 접을 수 있고 펼쳐진 하단 플레이어에만 있고, 터치 화면·비레일에서만 보인다.
test('grab strip exists only for a granted open player and is touch only', async () => {
 const render=props=>renderToStaticMarkup(createElement(SunoEmbedPlayer,{request,close(){},...props}));
 assert.match(render({canRetainMini:true}),/class="suno-grab" aria-hidden="true"/);
 for(const props of [{canRetainMini:true,mini:true},{canRetainMini:false},{legacy:true}]) assert(!render(props).includes('suno-grab'));
 const css=(await import('node:fs')).readFileSync('src/components/explore/exploreSunoPlayer.css','utf8').replace(/\r\n/g,'\n');
 assert.match(css,/\.suno-grab \{ display:none; \}\n@media \(pointer:coarse\) \{\n  body:not\(:has\(\.soridraw-detail-modal-frame\)\) \.suno-dock:not\(\[data-suno-rail\]\) \.suno-grab \{/);
});
