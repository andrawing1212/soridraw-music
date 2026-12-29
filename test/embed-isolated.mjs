// LOCAL UI only. Use a fresh offline browser context with loopback as its only allowed origin.
// No credentials. Real authentication, remote flags, data sync and audio are outside this test.
import { createServer } from 'vite';
import assert from 'node:assert/strict';
const user = { uid:'local-owner', displayName:'LOCAL', emailVerified:true, providerData:[], metadata:{lastSignInTime:"2025-01-01T00:00:00Z",creationTime:"2025-01-01T00:00:00Z"} };
const url = 'https://suno.com/song/00000000-1111-4222-8333-444444444444';
const songs = Array.from({length:24},(_,i)=>({
  id:'fixture-'+i, uid:user.uid, ownerUid:user.uid, title:'LOCAL '+(i+1), displayName:'LOCAL',
  ownerHandle:'local', appliedKeywords:{}, lyrics:'Fixture', createdAt:1700000000000+i, openUrl:url, sunoUrlPrimary:url,
  sunoShareUrl:url, sunoLinks:[{url,title:'LOCAL '+(i+1)}], likeCount:0, isPublic:true
}));
// Explicit local-only candidate check. Default fixture remains OFF.
const hiddenFlag = process.argv.includes('--compact') ? 'member' : 'off';
const csp = "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; connect-src 'self'; frame-src 'self'; worker-src 'none'";
function replace(code, anchor, value) {
  assert(code.includes(anchor),'Missing fixture anchor: '+anchor);
  return code.replace(anchor,()=>value);
}
const files = {
  'App.tsx': s=>replace(s,'const unsubscribe = onAuthStateChanged(auth, (currentUser) => {',
    'const unsubscribe = () => {}; { setUser('+JSON.stringify(user)+'); setIsAuthReady(true); setIsUserRoleReady(true); setIsFavoritesLoading(false); setFavorites('+JSON.stringify(songs)+'); } false && onAuthStateChanged(auth, (currentUser) => {'),
  'pages/ExplorePage.tsx': s=>{
    s=replace(s,'const [error, setError] = useState(\'\');', "const error='', setError=()=>{};");
    s=replace(s,'useEffect(() => onAuthStateChanged(auth, (currentUser) => {',
      'useEffect(() => ((cb)=>{ cb('+JSON.stringify(user)+'); return ()=>{}; })((currentUser) => {');
    return replace(replace(s,'const [tracks, setTracks] = useState<ExploreTrack[]>([]);',
    'const [tracks] = useState('+JSON.stringify(songs)+'); const setTracks = () => {};'),
    'const [loading, setLoading] = useState(true);','const loading=false, setLoading=()=>{};');
  },
  'services/featureFlagService.ts': s=>replace(s,'return env ? readCached(getFeatureFlagCacheKey(env)).value : null;', 'return localFlags;')+
    '\nconst localFlags=parseFeatureFlagPayload(JSON.stringify({v:1,rev:1,flags:{"explore.sunoEmbedPlayback":"public","explore.sunoResponsivePlayer":"member","musicNote.sunoEmbedPlayback":"member","explore.sunoHiddenPlayback":'+JSON.stringify(hiddenFlag)+'}}));',
  'firebase.js': s=>{
    s=replace(s,'export const auth = initializeAuth(app, {','const localSdkAuth = initializeAuth(app, {');
    s=replace(s,'void auth.authStateReady()', 'export const auth = new Proxy(localSdkAuth,{ get(target,key){ return key==="currentUser" ? localUser : Reflect.get(target,key); }}); const localUser='+JSON.stringify(user)+'; void localSdkAuth.authStateReady()');
    return replace(s,s.slice(s.indexOf('const firebaseConfig ='),s.indexOf('const app = initializeApp')),
    'const firebaseConfig={projectId:"demo-embed",apiKey:"local-only",appId:"1:1:web:local",databaseURL:"https://demo-embed-default-rtdb.firebaseio.com"};\n');
  },
  'components/explore/ExploreSunoPlayer.tsx': s=>{assert.equal(s.split('src={target.frame}').length-1,2);return s.replaceAll('src={target.frame}', 'src="/__fixture_frame"');},
};
const server=await createServer({
  mode:'test',envFile:false,
  optimizeDeps:process.argv.includes('--check') ? {noDiscovery:true,include:[]} : {},
  server:{host:'127.0.0.1',port:5186,strictPort:true,hmr:false,open:false,
    headers:{'Content-Security-Policy':csp,'X-DNS-Prefetch-Control':'off'}},
  plugins:[{name:'isolated-embed-only',enforce:'pre',
    configureServer(v){v.middlewares.use((req,res,next)=>{
      if(req.method!=='GET'||req.headers.host!=='127.0.0.1:5186'){res.statusCode=403;return res.end()}
      if(req.url==='/__fixture_frame'){
        res.setHeader('Content-Type','text/html');
        res.setHeader('Content-Security-Policy',"default-src 'none'");
        return res.end('<button>LOCAL iframe fixture</button>');
      }
      next();
    })},
    transform(code,id){
      const file=id.replaceAll('\\','/').split('/src/').at(-1).split('?')[0];
      if(Object.hasOwn(files,file))return files[file](code);
    }
  }]
});
if(process.argv.includes('--check')){
  try {
    await server.listen();
    const origin='http://127.0.0.1:5186';
    for(const path of ['/studio','/explore','/history','/suno-library']){
      const res=await fetch(origin+path,{headers:{Accept:'text/html'}});
      assert.equal(res.headers.get('content-security-policy'),csp);
      assert((await res.text()).includes('/src/main.tsx'));
    }
    assert.equal((await fetch(origin+'/',{method:'POST'})).status,403);
    assert((await (await fetch(origin+'/__fixture_frame')).text()).includes('LOCAL iframe'));
    for(const file of Object.keys(files)){
      const res=await fetch(origin+'/src/'+file);
      assert.equal(res.status,200,file);
      const code=await res.text();
      assert(code.length>0);
      if(file==='App.tsx') assert(code.includes(user.metadata.lastSignInTime) && code.includes('appliedKeywords'));
      if(file==='firebase.js') assert(code.includes('localUser') && code.includes('demo-embed'));
      if(file==='pages/ExplorePage.tsx') assert(code.includes(user.uid) && !code.includes('onAuthStateChanged(auth,'));
    }
    console.log('Fixture transforms PASS');
  } finally {await server.close()}
} else {
  await server.listen();
  console.log('LOCAL only http://127.0.0.1:5186/explore');
}
