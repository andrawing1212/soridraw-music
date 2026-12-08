const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const { chromium } = require('playwright');
const js = 'const __SORIDRAW_APP_VERSION__ = "396";\n' + fs.readFileSync(process.env.NOTICE_MODULE,'utf8');
const html = '<script type="module">import {startAppUpdateNotice} from "/notice.js"; startAppUpdateNotice(); window.ready=true;</script>';
async function main(){
 const server=http.createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(req.url==='/notice.js'){res.setHeader('Content-Type','text/javascript');res.end(js);}
  else {res.setHeader('Content-Type','text/html');res.end(html);}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/';
 let browser;
 try{
  browser=await chromium.launch({headless:true});
  for(const mode of ['old-success','old-failure','old-body']){
   const context=await browser.newContext();
   const requests=[];
   await context.route('**/*',async route=>{
    const u=route.request().url();
    if(u.startsWith(url+'app-version.json?')){requests.push(route);return;}
    if(u.startsWith(url))return route.continue();
    return route.abort();
   });
   const page=await context.newPage();
   await page.addInitScript(()=>{
    const original=window.fetch.bind(window);
    window.fixtureBodyPending=false;
    window.fixtureReleaseBody=null;
    window.fixtureSettled=0;
    window.fetch=async (...args)=>{
     try{
      const result=await original(...args);
      if(result.headers.get('x-fixture-delay')==='yes'){
       const json=result.json.bind(result);
       result.json=async ()=>{
        window.fixtureBodyPending=true;
        await new Promise(resolve=>window.fixtureReleaseBody=resolve);
        return json();
       };
      }
      return result;
     }finally{window.fixtureSettled++;}
    };
   });
   const waitRequests=async n=>{for(let i=0;i<200&&requests.length<n;i++)await new Promise(r=>setTimeout(r,25));assert.ok(requests.length>=n,'missing request');};
   const fulfill=(route,version,headers={})=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({version}),headers});
   await page.goto(url);await page.waitForFunction(()=>window.ready);
   await waitRequests(1);
   const first=requests[0];
   if(mode==='old-body'){
    await fulfill(first,'397',{'x-fixture-delay':'yes'});
    await page.waitForFunction(()=>window.fixtureBodyPending);
   }
   // Chromium may emit focus on navigation; take the newest explicit request.
   const n=requests.length;
   await page.evaluate(()=>window.dispatchEvent(new Event('online')));
   await waitRequests(n+1);
   await fulfill(requests[n],mode==='old-body'?'396':'397');
   const notice=page.locator('#soridraw-app-update-notice');
   if(mode!=='old-body')await notice.waitFor({state:'visible'});
   else await page.waitForFunction(()=>window.fixtureSettled>=2);
   if(mode==='old-success')await fulfill(first,'396');
   if(mode==='old-failure')await first.abort('failed');
   if(mode==='old-body')await page.evaluate(()=>window.fixtureReleaseBody());
   for(const route of requests.slice(1,n))await route.abort('failed');
   await page.waitForFunction(n=>window.fixtureSettled>=n,requests.length);
   // Let pending JSON microtasks and render callbacks complete.
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   assert.equal(await notice.count(),mode==='old-body'?0:1,mode);
   console.log('NOTICE_RACE_'+mode.toUpperCase().replaceAll('-','_')+'_PASS');
   await context.close();
  }
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
