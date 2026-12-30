import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import serverCore from '../functions/src/adminFeatureFlagsCore.ts';
import {FEATURE_DEFINITIONS,FEATURE_STATES} from '../src/constants/featureRegistry.ts';
import {CANDIDATE_ONLY_KEYS,isPublishSupported,canSelectState,buildExplicitOffChanges,getPublishBlockNote,buildFeatureFlagPublishPreview,buildFeatureFlagPublishRequest,getFeatureAudience} from '../src/lib/featureFlagAdmin.ts';
import {resolveResponsiveSession} from '../src/components/explore/sunoFeatureGates.ts';
const SUNO='explore.sunoEmbedPlayback';
const LIB='page.library';
const NEW=['explore.sunoResponsivePlayer','musicNote.sunoEmbedPlayback'];
const HIDDEN='explore.sunoHiddenPlayback';
test('deployed contract matches full registry; emergency OFF includes only publishable keys',async()=>{
 const {SERVER_FEATURE_DEFINITIONS,FLAG_PARAMS,handleFeatureFlagRequest}=serverCore;
 assert.deepEqual(FEATURE_DEFINITIONS,SERVER_FEATURE_DEFINITIONS);
 assert.deepEqual(CANDIDATE_ONLY_KEYS,[]);
 assert(NEW.every(isPublishSupported));
 for(const flags of [{[SUNO]:'public'}, {[SUNO]:'public',[LIB]:'public',...Object.fromEntries([...NEW,HIDDEN].map(k=>[k,'public']))}]){
  const snapshot={rev:3,flags};
  const changes=buildExplicitOffChanges(snapshot);
  assert.deepEqual(changes,[SUNO,...NEW,HIDDEN].map(key=>({key,from:flags[key]??'off',to:'off'})));
  assert.equal(getPublishBlockNote(snapshot,changes),null);
  const request=buildFeatureFlagPublishRequest('production',{snapshot,etag:'e1',value:''},changes);
  let writes=0;
  const param=FLAG_PARAMS.production;
  const parameters={[param]:{defaultValue:{value:JSON.stringify({v:1,...snapshot})}}};
  const result=await handleFeatureFlagRequest({uid:'m',origin:'https://soridraw.com',data:request},{
   enabledEnvironments:['production'],getUserData:async()=>({staffRole:'master'}),
   getTemplate:async()=>({etag:'e1',parameters:structuredClone(parameters)}),
   publishTemplate:async t=>{writes++; assert.deepEqual(JSON.parse(t.parameters[param].defaultValue.value).flags,{...flags,...Object.fromEntries([SUNO,...NEW,HIDDEN].map(k=>[k,'off']))});return {etag:'e2'};}
  });
  assert.equal(result.rev,4);assert.equal(writes,1);
  assert.equal(buildFeatureFlagPublishPreview(snapshot,{[SUNO]:'off'}).changes.length,1);
  for(const key of CANDIDATE_ONLY_KEYS){
   const definition=FEATURE_DEFINITIONS.find(d=>d.key===key);
   for(const next of FEATURE_STATES)assert(!canSelectState({definition,current:flags[key]??'off',next,legacyVerified:true}));
   const to=flags[key]==='public'?'off':'public';
   const invalid=[{key,from:flags[key]??'off',to}];
   assert.match(getPublishBlockNote(snapshot,invalid),/게시 불가/);
   assert.equal(buildFeatureFlagPublishPreview(snapshot,{[key]:to}).json,null);
   assert.throws(()=>buildFeatureFlagPublishRequest('production',{snapshot,etag:'e1',value:''},invalid),/게시할 수 없는/);
  }
  assert.match(getPublishBlockNote(snapshot,[{key:LIB,from:'public',to:'off'}]),/전체 공개/);
 }
 for(const key of NEW){
  const snapshot={rev:3,flags:{[SUNO]:'off'}};
  const definition=FEATURE_DEFINITIONS.find(d=>d.key===key);
  for(const to of ['admin','member','public']){
   assert(canSelectState({definition,current:'off',next:to,legacyVerified:false}));
   const preview=buildFeatureFlagPublishPreview(snapshot,{[key]:to});
   assert.equal(preview.changes.length,1);assert(preview.json);
   assert.equal(getPublishBlockNote(snapshot,preview.changes),null);
   assert.deepEqual(buildFeatureFlagPublishRequest('production',{snapshot,etag:'e1',value:''},preview.changes).changes,[{key,from:'off',to}]);
  }
 }
 const hidden=FEATURE_DEFINITIONS.find(d=>d.key===HIDDEN);
 assert.equal(getFeatureAudience({definition:hidden,states:{[hidden.key]:'public'}}).audience,'off');
});
test('current session does not remount on admin success, next request can use responsive; revoke immediately',()=>{
 const one={},two={};
 let pin=resolveResponsiveSession(null,one,false);
 pin=resolveResponsiveSession(pin,one,true); assert(!pin.responsive);
 pin=resolveResponsiveSession(pin,two,true); assert(pin.responsive);
 pin=resolveResponsiveSession(pin,two,false); assert(!pin.responsive);
 pin=resolveResponsiveSession(pin,two,true); assert(!pin.responsive);
});
test('actual feature hooks reuse on-demand store; cached admin makes one read, ordinary member zero; revoke closes',async()=>{
 // Hook runner models context and effects, never starts Firebase or a real browser.
 const {outputFiles}=await build({
  stdin:{contents:`export {FeatureUserProvider} from './src/hooks/useFeatureAccess'; export {adminRoleChecks} from './src/lib/adminRoleVerification'; export {useNotePlaybackAccess,useResponsivePlayback} from './src/components/explore/sunoFeatureGates'; export {ingestFeatureFlagValue} from './src/services/featureFlagService';`,resolveDir:process.cwd(),loader:'ts'},
  bundle:true,write:false,format:'cjs',platform:'node',plugins:[{name:'react-mock',setup(b){
   b.onResolve({filter:/^react$/},()=>({path:'react',namespace:'test-react'}));
   b.onLoad({filter:/.*/,namespace:'test-react'},()=>({contents:`
    export const createContext=v=>({Provider:{},value:v});
    export const createElement=(type,props,children)=>{globalThis.__featureContext=props.value;return null;};
    export const useContext=()=>globalThis.__featureContext;
    export const useEffect=fn=>globalThis.__effects.push(fn);
    export const useMemo=fn=>fn();
    export const useRef=v=>({current:v});
    export const useSyncExternalStore=(_,get)=>get();
   `,loader:'js'}));
  }}]
 });
 const mod={exports:{}};new Function('module','exports','require',outputFiles[0].text)(mod,mod.exports,createRequire(import.meta.url));
 const api=mod.exports,storage=new Map(),oldWindow=globalThis.window,oldStorage=globalThis.localStorage;
 globalThis.window={location:{hostname:'test.soridraw.com'},dispatchEvent(){}};
 globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
 let reads=0;
 const identity={uid:'cached',authReady:true,signedIn:true,isAdminVerified:false};
 const probe=(user,cachedAdmin,listenerStarted=false)=>{
  globalThis.__effects=[];
  api.FeatureUserProvider({user,admin:{cachedAdmin,listenerStarted,adminCheckPending:false,readIsAdmin:async()=>{reads++;return true;}}});
  const note=api.useNotePlaybackAccess(true),responsive=api.useResponsivePlayback(false,true);
  globalThis.__effects.forEach(fn=>fn());
  return [note.allowed,responsive.allowed];
 };
 try{
  api.ingestFeatureFlagValue(JSON.stringify({v:1,rev:1,flags:{[SUNO]:'public','musicNote.sunoEmbedPlayback':'admin','explore.sunoResponsivePlayer':'admin'}}));
  assert.deepEqual(probe({...identity,uid:'member'},false),[false,false]);assert.equal(reads,0);
  assert.deepEqual(probe(identity,true),[false,false]);assert.equal(reads,1);
  await Promise.resolve();await Promise.resolve();
  assert.deepEqual(probe(identity,true),[true,true]);assert.equal(reads,1);
  assert.deepEqual(probe(identity,true,true),[false,false]);assert.equal(reads,1);
  api.adminRoleChecks.syncSession(null);
  assert.deepEqual(probe({...identity,uid:'guest',signedIn:false},false),[false,false]);assert.equal(reads,1);
 }finally{api.adminRoleChecks.syncSession(null);globalThis.window=oldWindow;globalThis.localStorage=oldStorage;delete globalThis.__effects;delete globalThis.__featureContext;}
});
test('update tab enables admin-only hidden publish actions',async()=>{
 const {outputFiles}=await build({
  stdin:{contents:"export {default as Tab} from './src/components/admin/featureFlag/UpdateTab'; export {buildFeatureFlagRows, FEATURE_DISPLAY} from './src/lib/featureFlagAdmin';",resolveDir:process.cwd(),loader:'ts'},
  bundle:true,write:false,format:'cjs',platform:'node',jsx:'automatic',external:['react','react/jsx-runtime','lucide-react']
 });
 const require=createRequire(import.meta.url),mod={exports:{}};
 new Function('module','exports','require',outputFiles[0].text)(mod,mod.exports,require);
 const {createElement}=require('react'),{renderToStaticMarkup}=require('react-dom/server');
 const snapshot={rev:3,flags:{[SUNO]:'public',...Object.fromEntries([...NEW,HIDDEN].map(k=>[k,'public']))}};
 const view={rows:mod.exports.buildFeatureFlagRows(snapshot),registry:FEATURE_DEFINITIONS,display:mod.exports.FEATURE_DISPLAY,states:snapshot.flags,draft:{},menuModes:{},hasSnapshot:true,setState(){},getAudience:()=>({audience:'public',blockedBy:null})};
 const html=renderToStaticMarkup(createElement(mod.exports.Tab,{view}));
 const row=k=>html.split(`data-testid="update-row-${k}"`)[1].split('data-testid="update-row-')[0];
 for(const key of CANDIDATE_ONLY_KEYS){
  assert.match(row(key),/게시 불가/);
  const buttons=[...row(key).matchAll(/<button[^>]*aria-pressed="[^"]+"[^>]*>[\s\S]*?<\/button>/g)].map(m=>m[0]);
  assert.equal(buttons.length,4);
  assert(buttons.every(tag=>tag.includes('disabled=""')));
 }
 for(const key of NEW){
  assert(!row(key).includes('게시 불가'));
  const buttons=[...row(key).matchAll(/<button[^>]*aria-pressed="[^"]+"[^>]*>[\s\S]*?<\/button>/g)].map(m=>m[0]);
  assert.equal(buttons.length,4);
  assert(buttons.slice(0,3).every(tag=>!tag.includes('disabled=""')));
 }
 assert.match(row(SUNO),/<button[^>]*aria-pressed="false"[^>]*>보류<\/button>/);
 const hiddenButtons=[...row(HIDDEN).matchAll(/<button[^>]*aria-pressed="[^"]+"[^>]*>[\s\S]*?<\/button>/g)].map(m=>m[0]);
 assert.equal(hiddenButtons.length,4);
 assert.deepEqual(hiddenButtons.map(tag=>!tag.includes('disabled=""')),[true,true,false,false]);
 assert.match(row(HIDDEN),/비공개·관리자 테스트만 게시/);
 assert.match(row(HIDDEN),/테스트 미허용/);
});

test('hidden contract candidate: off/admin only, parent/preview/request/rollback guards',()=>{
 const definition=FEATURE_DEFINITIONS.find(d=>d.key===HIDDEN);
 assert.equal(definition.codeDefault,'off');
 const parent=NEW[0], snapshot={v:1,rev:7,flags:{[parent]:'admin',[LIB]:'public',unknown:'member'}};
 const server={snapshot,etag:'e7',value:''};
 for(const current of FEATURE_STATES)for(const next of FEATURE_STATES){
  assert.equal(canSelectState({definition,current,next,legacyVerified:false}),next==='off'||next==='admin');
 }
 for(const from of FEATURE_STATES)for(const to of ['member','public']){
  const invalid=[{key:HIDDEN,from,to}];
  assert.match(getPublishBlockNote(snapshot,invalid),/관리자 테스트만/);
  assert.throws(()=>buildFeatureFlagPublishRequest('production',server,invalid),/게시할 수 없는/);
  const current={...snapshot,flags:{...snapshot.flags,[HIDDEN]:from}};
  assert.equal(buildFeatureFlagPublishPreview(current,{[HIDDEN]:to}).json,null);
 }
 const change={key:HIDDEN,from:'off',to:'admin'};
 assert.equal(getPublishBlockNote(snapshot,[change]),null);
 assert.match(getPublishBlockNote({...snapshot,flags:{...snapshot.flags,[parent]:'off'}},[change]),/상위/);
 const preview=buildFeatureFlagPublishPreview(snapshot,{[HIDDEN]:'admin'});
 assert.deepEqual(JSON.parse(preview.json),{v:1,rev:8,flags:{...snapshot.flags,[HIDDEN]:'admin'}});
 assert.deepEqual(buildFeatureFlagPublishRequest('production',server,[change]),{action:'publish',environment:'production',expectedRevision:7,expectedEtag:'e7',changes:[change]});
 for(const state of FEATURE_STATES){
  assert.equal(getFeatureAudience({definition,states:{[parent]:'admin',[HIDDEN]:state}}).audience,state==='admin'?'admin':'off');
 }
 assert.equal(getFeatureAudience({definition,states:{[parent]:'off',[HIDDEN]:'admin'}}).audience,'off');
 assert.deepEqual(buildExplicitOffChanges({...snapshot,flags:{...snapshot.flags,[HIDDEN]:'admin'}}).find(c=>c.key===HIDDEN),{key:HIDDEN,from:'admin',to:'off'});
});

test('release tab disables member/public even for an invalid received public state',async()=>{
 const {outputFiles}=await build({
  stdin:{contents:"export {default as Tab} from './src/components/admin/featureFlag/ReleaseTab'; export {buildFeatureFlagRows, FEATURE_DISPLAY} from './src/lib/featureFlagAdmin';",resolveDir:process.cwd(),loader:'ts'},
  bundle:true,write:false,format:'cjs',platform:'node',jsx:'automatic',external:['react','react/jsx-runtime','lucide-react']
 });
 const require=createRequire(import.meta.url),mod={exports:{}};
 new Function('module','exports','require',outputFiles[0].text)(mod,mod.exports,require);
 const {createElement}=require('react'),{renderToStaticMarkup}=require('react-dom/server');
 for(const current of FEATURE_STATES){
  const snapshot={rev:3,flags:{[HIDDEN]:current}};
  // A single row uses the orphan rendering path, which shares ReleaseRow with the expanded page.
  const view={rows:mod.exports.buildFeatureFlagRows(snapshot).filter(r=>r.definition.key===HIDDEN),registry:FEATURE_DEFINITIONS,display:mod.exports.FEATURE_DISPLAY,states:snapshot.flags,draft:{},menuModes:{},hasSnapshot:true,setState(){},getAudience:()=>({audience:'off',blockedBy:null})};
  const html=renderToStaticMarkup(createElement(mod.exports.Tab,{view}));
  const buttons=Object.fromEntries([...html.matchAll(/<button[^>]*data-state="(\w+)"[^>]*>/g)].map(([tag,state])=>[state,!tag.includes('disabled=""')]));
  assert.deepEqual(buttons,{public:false,member:false,admin:true,off:true});
 }
});
