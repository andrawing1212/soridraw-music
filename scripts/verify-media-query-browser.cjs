const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const {chromium}=require('playwright');
(async()=>{
 const js=fs.readFileSync(process.env.MEDIA_FIXTURE);
 const server=http.createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(req.url==='/fixture.js'){res.setHeader('Content-Type','text/javascript');res.end(js);}
  else{res.setHeader('Content-Type','text/html');res.end('<div id="root"></div><script src="/fixture.js"></script>');}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const url='http://127.0.0.1:'+server.address().port+'/';
  await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
  await page.addInitScript(()=>{
   const original=window.matchMedia.bind(window);
   window.fixtureListeners=0;
   window.matchMedia=query=>{
    const m=original(query),active=new Set();
    const add=m.addEventListener.bind(m),remove=m.removeEventListener.bind(m);
    m.addEventListener=(type,fn,...args)=>{if(type==='change'&&!active.has(fn)){active.add(fn);window.fixtureListeners++;}return add(type,fn,...args);};
    m.removeEventListener=(type,fn,...args)=>{if(type==='change'&&active.delete(fn))window.fixtureListeners--;return remove(type,fn,...args);};
    return m;
   };
  });
  await page.goto(url);await page.waitForFunction(()=>!!window.fixture);
  await page.evaluate(()=>{for(let i=0;i<100;i++)window.fixture.read('(min-width: '+i+'px)');});
  assert.equal(await page.evaluate(()=>window.fixtureListeners),0);
  console.log('READ_ONLY_100_ZERO_LISTENERS_PASS');
  await page.evaluate(()=>window.fixture.mount(2));
  await page.waitForFunction(()=>document.querySelectorAll('[data-match="true"]').length===2&&window.fixtureListeners===1);
  for(const width of [820,390,1440]){
   await page.setViewportSize({width,height:900});
   await page.waitForFunction(expected=>document.querySelectorAll('[data-match="'+expected+'"]').length===2,width>=1081);
   assert.equal(await page.evaluate(()=>window.fixtureListeners),1);
   console.log('RESPONSIVE_'+width+'_PASS');
  }
  await page.evaluate(()=>window.fixture.mount(1));
  await page.waitForFunction(()=>document.querySelectorAll('[data-match]').length===1);
  assert.equal(await page.evaluate(()=>window.fixtureListeners),1);
  await page.evaluate(()=>window.fixture.mount(0));
  await page.waitForFunction(()=>window.fixtureListeners===0);
  assert.equal(await page.evaluate(()=>window.fixture.read('(min-width: 1081px)')),true);
  assert.equal(await page.evaluate(()=>window.fixtureListeners),0);
  await page.evaluate(()=>window.fixture.mount(1));
  await page.waitForFunction(()=>window.fixtureListeners===1);
  await page.evaluate(()=>window.fixture.mount(0));
  await page.waitForFunction(()=>window.fixtureListeners===0);
  console.log('SHARED_SUBSCRIPTION_CLEANUP_RESUBSCRIBE_PASS');
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1;});
