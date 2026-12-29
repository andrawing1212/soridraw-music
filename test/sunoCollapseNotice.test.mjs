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

test('responsive player always retains one official iframe and no collapse controls',()=>{
 for (const mini of [false,true]) {
  const markup=renderToStaticMarkup(createElement(SunoEmbedPlayer,{request,mini,close(){}}));
  assert.equal((markup.match(/<iframe/g)||[]).length,1);
  assert(!markup.includes('접기'));
  assert(!markup.includes('suno-thumb'));
  assert.match(markup,/aria-label="닫기"/);
  assert.match(markup,/aria-label="더보기"/);
 }
});
