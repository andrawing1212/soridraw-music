const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const { chromium } = require('playwright');
const js = fs.readFileSync(process.env.RECOVERY_MODULE);
const key = 'soridraw_chunk_load_recovery_v1';
const html = '<script type="module">import * as recovery from "/recovery.js"; window.recovery = recovery; recovery.installChunkLoadRecovery();</script>';
async function main() {
  const server = http.createServer((req,res) => {
    res.setHeader('Cache-Control','no-store');
    if (req.url === '/recovery.js') {res.setHeader('Content-Type','text/javascript'); res.end(js);}
    else {res.setHeader('Content-Type','text/html');res.end(html);}
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  let browser;
  try {
    browser = await chromium.launch({headless:true});
    const context = await browser.newContext();
    await context.route('**/*',route => route.request().url().startsWith(url) ? route.continue() : route.abort());
    const page = await context.newPage();
    let navigations=0;
    page.on('framenavigated',frame=>{if(frame===page.mainFrame()) navigations++;});
    const ready=()=>page.waitForFunction(()=>!!window.recovery);
    await page.goto(url); await ready();
    await page.evaluate(()=>sessionStorage.setItem('fixture-user-data','preserved'));
    const initial=navigations;
    const reload = page.waitForEvent('framenavigated',{predicate:f=>f===page.mainFrame()});
    await page.evaluate(()=>{setTimeout(()=>window.recovery.recoverFromStaleChunkError('Failed to fetch dynamically imported module /a.js'),0);});
    await reload; await ready();
    assert.equal(navigations,initial+1);
    assert.equal(await page.evaluate(k=>!!sessionStorage.getItem(k),key),true);
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('fixture-user-data')),'preserved');
    console.log('REAL_FIRST_RELOAD_PASS');
    const before=navigations;
    const blocked=await page.evaluate(()=>{
      const event=new Event('vite:preloadError',{cancelable:true});
      event.payload='Unable to preload CSS /b.css';
      window.dispatchEvent(event);
      return {prevented:event.defaultPrevented,eligible:window.recovery.shouldShowStaleChunkRecovery(event.payload),recovered:window.recovery.recoverFromStaleChunkError(event.payload)};
    });
    assert.deepEqual(blocked,{prevented:false,eligible:false,recovered:false});
    await page.waitForTimeout(300);
    assert.equal(navigations,before);
    console.log('REAL_CROSS_CHUNK_COOLDOWN_PASS');
    await page.evaluate(k=>sessionStorage.setItem(k,JSON.stringify({at:Date.now()-61000})),key);
    const again=page.waitForEvent('framenavigated',{predicate:f=>f===page.mainFrame()});
    await page.evaluate(()=>{setTimeout(()=>window.recovery.recoverFromStaleChunkError('Unable to preload CSS /b.css'),0);});
    await again; await ready();
    assert.equal(navigations,before+1);
    console.log('REAL_EXPIRED_COOLDOWN_PASS');
    assert.equal(await page.evaluate(()=>window.recovery.recoverFromStaleChunkError('ordinary error')),false);
    console.log('ORDINARY_ERROR_PASS');
    await context.close();
  } finally {
    if(browser) await browser.close();
    await new Promise(resolve=>server.close(resolve));
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
