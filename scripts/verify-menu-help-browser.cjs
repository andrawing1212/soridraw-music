const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const {chromium}=require('playwright');
(async()=>{
 const source=fs.readFileSync(process.env.MENU_MODULE);
 const server=http.createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(req.url==='/preference.js'){res.setHeader('Content-Type','text/javascript');res.end(source);}
  else{res.setHeader('Content-Type','text/html');res.end('<script type="module">import * as p from "/preference.js";window.preference=p;</script>');}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage();
  const url='http://127.0.0.1:'+server.address().port+'/';
  await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
  await page.goto(url);
  await page.waitForFunction(()=>!!window.preference);
  const result=await page.evaluate(()=>{
   const p=window.preference, key=p.MENU_HELP_TIPS_STORAGE_KEY;
   const get=Storage.prototype.getItem,set=Storage.prototype.setItem;
   const events=[],checks=[];
   const check=(name,value,expected)=>{if(value!==expected)throw Error(name+': '+value+' !== '+expected);checks.push(name)};
   let readDenied=false,writeDenied=false;
   Storage.prototype.getItem=function(k){if(k===key&&readDenied)throw new DOMException('blocked','SecurityError');return get.call(this,k)};
   Storage.prototype.setItem=function(k,v){if(k===key&&writeDenied)throw new DOMException('quota','QuotaExceededError');return set.call(this,k,v)};
   window.addEventListener(p.MENU_HELP_TIPS_EVENT,e=>events.push(e.detail.enabled));
   try{
    check('default ON',p.readMenuHelpTipsEnabled(),true);
    readDenied=true;writeDenied=true;
    p.writeMenuHelpTipsEnabled(false);check('denied OFF',p.readMenuHelpTipsEnabled(),false);
    p.writeMenuHelpTipsEnabled(true);check('denied ON',p.readMenuHelpTipsEnabled(),true);
    readDenied=false;set.call(localStorage,key,'1');
    p.writeMenuHelpTipsEnabled(false);check('quota stale value',p.readMenuHelpTipsEnabled(),false);
    writeDenied=false;check('recovered storage retains unsaved choice',p.readMenuHelpTipsEnabled(),false);
    p.writeMenuHelpTipsEnabled(true);check('successful persistence',get.call(localStorage,key),'1');
    set.call(localStorage,key,'0');check('external change',p.readMenuHelpTipsEnabled(),false);
    readDenied=true;check('last read retained',p.readMenuHelpTipsEnabled(),false);
    p.writeMenuHelpTipsEnabled(true);check('read denied write success',p.readMenuHelpTipsEnabled(),true);
    readDenied=false;p.writeMenuHelpTipsEnabled(false);check('persisted OFF',get.call(localStorage,key),'0');
    check('event sequence',JSON.stringify(events),JSON.stringify([false,true,false,true,true,false]));
    return checks;
   }finally{Storage.prototype.getItem=get;Storage.prototype.setItem=set;}
  });
  for(const name of result)console.log('PASS',name);
  await page.reload();await page.waitForFunction(()=>!!window.preference);
  assert.equal(await page.evaluate(()=>window.preference.readMenuHelpTipsEnabled()),false);
  console.log('PERSISTED_OFF_RELOAD_PASS');
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1;});
