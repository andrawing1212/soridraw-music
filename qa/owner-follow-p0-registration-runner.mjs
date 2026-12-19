// Actual private invocation adapter, deliberately not triggered by any workflow.
// Existing Wrangler remote service binding and filtered tail path reused.
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {randomBytes} from 'node:crypto';
import {buildRegistrationProbeRequest,runReviewedRegistration} from './owner-follow-p0-registration-release.mjs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function freePort(){
 const s=createServer();
 await new Promise((resolve,reject)=>{s.once('error',reject);s.listen(0,'127.0.0.1',resolve)});
 const p=s.address().port;
 await new Promise((resolve,reject)=>s.close(e=>e?reject(e):resolve()));return p;
}
export async function invokeRegistrationProbe(candidate,trace,{wrangler}){
 const req=buildRegistrationProbeRequest(candidate,trace);
 assert(typeof wrangler==='string'&&wrangler.startsWith('/'),'PINNED_WRANGLER_REQUIRED');
 const dir=await mkdtemp(join(tmpdir(),'soridraw-registration-'));
 const children=[];
 const stop=async child=>{
   if(child.exitCode!==null||child.signalCode!==null)return;
   child.kill('SIGTERM');
   await Promise.race([new Promise(r=>child.once('exit',r)),sleep(1500)]);
   if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');
 };
 const start=(args,collect)=>{
   const child=spawn(wrangler,args,{cwd:dir,env:{...process.env,WRANGLER_SEND_METRICS:'false',CI:'true'},stdio:['ignore','pipe','pipe']});
   children.push(child);child.on('error',()=>{});
   child.stdout.on('data',collect||(()=>{}));child.stderr.on('data',()=>{});
   return child;
 };
 try{
   const port=await freePort();
   await writeFile(join(dir,'wrangler.json'),JSON.stringify({name:'p0-local-binding-preflight',main:'local.mjs',compatibility_date:'2026-09-01',services:[{binding:'REPLAY',service:'soridraw-explore-preview',entrypoint:'OwnerFollowReplayEntrypoint607',remote:true}]}),{mode:0o600});
   // The localhost adapter accepts one exact trace and no arbitrary remote input.
   await writeFile(join(dir,'local.mjs'),`let called=false;
export default {async fetch(request,env){
 const p=new URL(request.url).pathname;
 if(p==='/ready')return new Response('ready');
 if(p!=='/p0-preflight'||request.method!=='GET'||called||request.headers.get('X-Soridraw-P0-Trace')!==${JSON.stringify(trace)})return new Response('',{status:404});
 called=true;
 try{const r=await env.REPLAY.fetch(new Request(${JSON.stringify(req.url)},{method:'GET',headers:${JSON.stringify(Object.fromEntries(req.headers))}}));return Response.json({httpStatus:r.status});}
 catch{return Response.json({httpStatus:0});}
}};`,{mode:0o600});
   const proxy=start(['dev','--ip','127.0.0.1','--port',String(port)]);
   const local='http://127.0.0.1:'+port;
   let ready=false;
   for(let i=0;i<25;i++){
     if(proxy.exitCode!==null||proxy.signalCode!==null)break;
     try{const r=await fetch(local+'/ready',{signal:AbortSignal.timeout(1000)});if(r.ok&&await r.text()==='ready'){ready=true;break}}catch{}
     await sleep(1000);
   }
   assert(ready,'PRIVATE_PROXY_READY_HOLD');
   let raw='',overflow=false;
   const tail=start(['tail','soridraw-explore-preview','--format','json','--method','GET','--header','X-Soridraw-P0-Trace: '+trace],b=>{
     if(raw.length+b.length>256*1024){overflow=true;return}
     if(!overflow)raw+=b.toString('utf8');
   });
   await sleep(4000);
   assert(tail.exitCode===null&&tail.signalCode===null,'TAIL_START_HOLD');
   // Exactly one business request. No retry on timeout or version fallback.
   const response=await fetch(local+'/p0-preflight',{method:'GET',headers:{'X-Soridraw-P0-Trace':trace},signal:AbortSignal.timeout(25000)});
   assert(response.ok,'PRIVATE_PROXY_RESPONSE_HOLD');
   const {httpStatus}=await response.json();
   await sleep(6000);
   await stop(tail);
   assert(!overflow,'TAIL_LIMIT_HOLD');
   // Wrangler JSON may be pretty printed; parse full objects without logging.
   const rows=[];let depth=0,startAt=-1,quoted=false,escaped=false;
   for(let i=0;i<raw.length;i++){
     const ch=raw[i];
     if(startAt<0){if(ch==='{'){startAt=i;depth=1}continue}
     if(quoted){if(escaped)escaped=false;else if(ch==='\\')escaped=true;else if(ch==='"')quoted=false;continue}
     if(ch==='"'){quoted=true;continue}
     if(ch==='{')depth++;
     if(ch==='}'&&--depth===0){try{rows.push(JSON.parse(raw.slice(startAt,i+1)))}catch{}startAt=-1;}
   }
   return {httpStatus,rows};
 }finally{
   for(const child of children.reverse())await stop(child);
   await rm(dir,{recursive:true,force:true});
 }
}
if(process.argv[1]?.endsWith('owner-follow-p0-registration-runner.mjs')){
 // This gate is not itself independent review; a later reviewed release
 // workflow must set it explicitly, pin source and hold the existing lock.
 assert(process.env.P0_REGISTRATION_EXECUTION_APPROVED==='true','REVIEWED_EXECUTION_HOLD');
 const wrangler=process.env.P0_WRANGLER_PATH;
 const trace='p0-registration-'+process.env.GITHUB_RUN_ID+'-'+process.env.GITHUB_RUN_ATTEMPT+'-'+randomBytes(16).toString('hex');
 const result=await runReviewedRegistration({trace,probe:(v,t)=>invokeRegistrationProbe(v,t,{wrangler})});
 console.log(result.status,JSON.stringify({version:result.version,deployment:result.deployment}));
}
