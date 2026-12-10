// PR #1757 exact product source + real Chromium + Firebase Auth/RTDB emulators.
// Local-only: no production URLs, keys, auth tokens or user data. No app deploy.
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {build} = require('esbuild');


const ROOT = path.resolve(__dirname, '..');
const FIXTURE = path.join(ROOT, 'qa/explore-follow-1757/browser-fixture.ts');
const ALIAS = path.join(ROOT, 'qa/explore-follow-1757/emulator-firebase.ts');
const PRODUCT = path.join(ROOT, 'src/services/exploreFollowSyncService.ts');
const EXPECTED_BLOB = '3d68fe921194fec33af09e1b5df42ca93278679e';
async function bundle() {
  const source = fs.readFileSync(PRODUCT, 'utf8');
  assert(source.includes('window.crypto?.randomUUID'), 'SOURCE_1757_NOT_PRESENT');
  assert(!source.includes('window.sessionStorage') && !source.includes('window.localStorage'), 'STORAGE_ORIGIN_REGRESSION');
  const output = await build({
    entryPoints:[FIXTURE],bundle:true,write:false,format:'iife',platform:'browser',
    target:'es2022',logLevel:'error',
    plugins:[{name:'qa1757-only-firebase-injection',setup(build) {
      build.onResolve({filter:/firebase$/}, args => {
        if (args.path !== '../firebase') return null;
        assert.equal(path.resolve(args.importer), PRODUCT, 'UNEXPECTED_FIREBASE_IMPORTER');
        return {path: ALIAS};
      });
    }}],
  });
  assert.equal(output.outputFiles.length,1);
  const js = output.outputFiles[0].text;
  assert(!js.includes('soridraw-app-866a5') && !js.includes('soridraw-test'), 'PRODUCTION_CONFIG_IMPORTED');
  return js;
}
const waitFor = async (action,label,ms=18000) => {
  const start=Date.now();let last;
  while(Date.now()-start<ms) {
    try {if(await action())return;}catch(e){last=e;}
    await new Promise(resolve=>setTimeout(resolve,150));
  }
  throw Error('QA1757_TIMEOUT_'+label+(last?'_'+String(last.message).slice(0,80):''));
};
const browserCode = fn => fn;
async function main() {
  assert.equal(process.env.QA1757_PROJECT||'', 'demo-soridraw-follow-1757', 'QA_ONLY_PROJECT');
  const bundleJs = await bundle();
  if (process.argv.includes('--check-bundle')) {
    console.log('QA1757_EXACT_PRODUCT_FIREBASE_ALIAS_BUNDLE=PASS');
    return;
  }
  const {chromium} = require('playwright');
  const html = '<!doctype html><html><head><meta charset="utf-8"></head><body><a id="duplicate" href="/" target="_blank" rel="opener">Duplicate tab</a><script src="/fixture.js" defer></script></body></html>';
  const server = http.createServer((req,res)=>{
    if(req.url==='/' || req.url.startsWith('/?')) {res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});res.end(html);}
    else if(req.url==='/fixture.js'){res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'});res.end(bundleJs);}
    else {res.writeHead(404);res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port+'/';
  let browser;const errors=[];
  try {
    browser=await chromium.launch({headless:true});
    const desktop=await browser.newContext({viewport:{width:1440,height:900}});
    const A=await desktop.newPage();
    const protect=page=>{
      page.on('pageerror',e=>errors.push('page:'+e.message.slice(0,140)));
      page.on('request',req=>{
        try {const u=new URL(req.url());
          if(!['127.0.0.1','localhost'].includes(u.hostname))errors.push('NON_LOCAL_REQUEST_'+u.hostname);
        }catch{errors.push('NON_HTTP_REQUEST');}
      });
      page.on('websocket',sock=>{
        const u=new URL(sock.url());
        if(!['127.0.0.1','localhost'].includes(u.hostname))errors.push('NON_LOCAL_WEBSOCKET_'+u.hostname);
      });
    };
    protect(A);
    await A.goto(url);
    await A.waitForFunction(()=>!!window.qa1757);
    const email='qa1757-'+Date.now()+'@example.invalid',password='isolated-demo-pass-1757-ONLY';
    const uid=await A.evaluate(([a,b])=>window.qa1757.signup(a,b),[email,password]);
    assert(uid&&typeof uid==='string');
    await A.evaluate(()=>sessionStorage.setItem('soridraw_explore_follow_tab_377','CLONED_LEGACY_VALUE'));
    await A.evaluate(()=>window.qa1757.subscribe());
    const popup=desktop.waitForEvent('page',{timeout:15000});
    await A.locator('#duplicate').click();
    const B=await popup;protect(B);
    await B.waitForFunction(()=>!!window.qa1757);
    await waitFor(async()=>await B.evaluate(()=>window.qa1757.uid())===uid,'CLONE_AUTH_RESTORE');
    const copied=await B.evaluate(()=>[!!window.opener,sessionStorage.getItem('soridraw_explore_follow_tab_377')]);
    assert.deepEqual(copied,[true,'CLONED_LEGACY_VALUE'],'BROWSER_OPENER_STORAGE_WAS_NOT_CLONED');
    await B.evaluate(()=>window.qa1757.subscribe());
    const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const C=await mobile.newPage();protect(C);await C.goto(url);
    await C.waitForFunction(()=>!!window.qa1757);
    assert.equal(await C.evaluate(([a,b])=>window.qa1757.login(a,b),[email,password]),uid,'MOBILE_UID_MATCH');
    await C.evaluate(()=>window.qa1757.subscribe());
    const other=await browser.newContext();
    const D=await other.newPage();protect(D);await D.goto(url);
    await D.waitForFunction(()=>!!window.qa1757);
    const otherUid=await D.evaluate(()=>window.qa1757.anon());
    assert.notEqual(otherUid,uid,'ISOLATED_UID_REQUIRED');
    await D.evaluate(()=>window.qa1757.subscribe());
    const first=await A.evaluate(()=>window.qa1757.publish('qa-target-1757',true,1,2));
    assert(first?.version>0&&first?.originDeviceId,'FIRST_REAL_RTDB_TRANSACTION');
    await waitFor(async()=>{
      const b=await B.evaluate(()=>window.qa1757.received());
      const c=await C.evaluate(()=>window.qa1757.received());
      return b.some(x=>x.version===first.version)&&c.some(x=>x.version===first.version);
    },'DUPLICATE_AND_MOBILE_REAL_RTDB_RECEIVE');
    assert.equal((await A.evaluate(()=>window.qa1757.received())).length,0,'SENDER_SELF_RECEIVE');
    assert.equal((await D.evaluate(()=>window.qa1757.received())).length,0,'DIFFERENT_UID_RECEIVE');
    const second=await B.evaluate(()=>window.qa1757.publish('qa-target-1757',false,0,1));
    assert(second?.version>first.version,'SECOND_VERSION_NOT_ADVANCED');
    assert.notEqual(second.originDeviceId,first.originDeviceId,'DUPLICATE_TAB_ORIGIN_COLLISION');
    await waitFor(async()=>{
      const a=await A.evaluate(()=>window.qa1757.received());
      const c=await C.evaluate(()=>window.qa1757.received());
      return a.some(x=>x.version===second.version)&&c.some(x=>x.version===second.version);
    },'REVERSE_REAL_RTDB_RECEIVE');
    const bBefore=(await B.evaluate(()=>window.qa1757.received())).length;
    assert.equal(bBefore,1,'DUPLICATE_TAB_SELF_SIGNAL_NOT_SKIPPED');
    await B.reload();await B.waitForFunction(()=>!!window.qa1757);
    await waitFor(async()=>await B.evaluate(()=>window.qa1757.uid())===uid,'RELOAD_AUTH_PERSISTENCE');
    await B.evaluate(()=>window.qa1757.subscribe());
    const retained=(await B.evaluate(()=>window.qa1757.received())).length;
    const third=await A.evaluate(()=>window.qa1757.publish('qa-target-1757',true,1,2));
    await waitFor(async()=> (await B.evaluate(()=>window.qa1757.received())).some(x=>x.version===third.version),'RELOAD_NEW_SIGNAL_RECEIVE');
    assert.equal((await D.evaluate(()=>window.qa1757.received())).length,0,'UID_LEAK_RELOAD');
    assert.equal(errors.length,0,'BROWSER_ERRORS_'+errors.join('|'));
    console.log('QA1757_REAL_CHROMIUM_DUPLICATE_TAB_CLONED_SESSIONSTORAGE=PASS');
    console.log('QA1757_REAL_FIREBASE_AUTH_SAME_UID_DESKTOP_MOBILE=PASS');
    console.log('QA1757_REAL_RTDB_ONVALUE_RUNTRANSACTION_TWO_WAY=PASS');
    console.log('QA1757_SENDER_ECHO_AND_DIFFERENT_UID_ISOLATION=PASS');
    console.log('QA1757_RELOAD_FRESH_RTDB_SIGNAL=PASS');
    console.log('QA1757_RELOAD_RETAINED_SNAPSHOT_CALLBACK_COUNT='+retained+'; CONSUMER_GUARD_E2E_NOT_INCLUDED');
    console.log('QA1757_PROD_FIREBASE_D1_R2_HTTP_CALLS=0');
    console.log('QA1757_QA_PROJECT=demo-soridraw-follow-1757; OPERATIONS_DEPLOY=0');
    await Promise.all([desktop.close(),mobile.close(),other.close()]);
  }finally {
    if(browser)await browser.close();
    await new Promise(resolve=>server.close(resolve));
  }
}
main().catch(e=>{console.error('QA1757_BROWSER_FAIL',e.message);process.exitCode=1;});
