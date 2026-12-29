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
test('runtime candidate keys excluded from old server contract; explicit OFF and only registered changes still publish',async()=>{
 const {SERVER_FEATURE_DEFINITIONS,FLAG_PARAMS,handleFeatureFlagRequest}=serverCore;
 assert.deepEqual(FEATURE_DEFINITIONS.filter(({key})=>isPublishSupported(key)),SERVER_FEATURE_DEFINITIONS);
 for(const flags of [{[SUNO]:'public'}, {[SUNO]:'public',[LIB]:'public',...Object.fromEntries(CANDIDATE_ONLY_KEYS.map(k=>[k,'public']))}]){
  const snapshot={rev:3,flags};
  const changes=buildExplicitOffChanges(snapshot);
  assert.deepEqual(changes,[{key:SUNO,from:'public',to:'off'}]);
  assert.equal(getPublishBlockNote(snapshot,changes),null);
  const request=buildFeatureFlagPublishRequest('production',{snapshot,etag:'e1',value:''},changes);
  let writes=0;
  const param=FLAG_PARAMS.production;
  const parameters={[param]:{defaultValue:{value:JSON.stringify({v:1,...snapshot})}}};
  const result=await handleFeatureFlagRequest({uid:'m',origin:'https://soridraw.com',data:request},{
   enabledEnvironments:['production'],getUserData:async()=>({staffRole:'master'}),
   getTemplate:async()=>({etag:'e1',parameters:structuredClone(parameters)}),
   publishTemplate:async t=>{writes++; assert.deepEqual(JSON.parse(t.parameters[param].defaultValue.value).flags,{...flags,[SUNO]:'off'});return {etag:'e2'};}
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
   assert.throws(()=>buildFeatureFlagPublishRequest('production',{snapshot,etag:'e1',value:''},invalid),/미등록/);
  }
  assert.match(getPublishBlockNote(snapshot,[{key:LIB,from:'public',to:'off'}]),/전체 공개/);
 }
 const hidden=FEATURE_DEFINITIONS.find(d=>d.key===CANDIDATE_ONLY_KEYS[2]);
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
test('update tab shows candidate-only notice and all candidate publish actions disabled',async()=>{
 const {outputFiles}=await build({
  stdin:{contents:"export {default as Tab} from './src/components/admin/featureFlag/UpdateTab'; export {buildFeatureFlagRows, FEATURE_DISPLAY} from './src/lib/featureFlagAdmin';",resolveDir:process.cwd(),loader:'ts'},
  bundle:true,write:false,format:'cjs',platform:'node',jsx:'automatic',external:['react','react/jsx-runtime','lucide-react']
 });
 const require=createRequire(import.meta.url),mod={exports:{}};
 new Function('module','exports','require',outputFiles[0].text)(mod,mod.exports,require);
 const {createElement}=require('react'),{renderToStaticMarkup}=require('react-dom/server');
 const snapshot={rev:3,flags:{[SUNO]:'public',...Object.fromEntries(CANDIDATE_ONLY_KEYS.map(k=>[k,'public']))}};
 const view={rows:mod.exports.buildFeatureFlagRows(snapshot),registry:FEATURE_DEFINITIONS,display:mod.exports.FEATURE_DISPLAY,states:snapshot.flags,draft:{},menuModes:{},hasSnapshot:true,setState(){},getAudience:()=>({audience:'public',blockedBy:null})};
 const html=renderToStaticMarkup(createElement(mod.exports.Tab,{view}));
 const row=k=>html.split(`data-testid="update-row-${k}"`)[1].split('data-testid="update-row-')[0];
 for(const key of CANDIDATE_ONLY_KEYS){
  assert.match(row(key),/게시 불가/);
  const buttons=[...row(key).matchAll(/<button[^>]*aria-pressed="[^"]+"[^>]*>[\s\S]*?<\/button>/g)].map(m=>m[0]);
  assert.equal(buttons.length,4);
  assert(buttons.every(tag=>tag.includes('disabled=""')));
 }
 assert.match(row(SUNO),/<button[^>]*aria-pressed="false"[^>]*>보류<\/button>/);
 assert.match(row(CANDIDATE_ONLY_KEYS[2]),/정책 확인 전 비활성 고정/);
});
