// Run: node --experimental-vm-modules scripts/verify-app511-cloudflare-mutation-delta.mjs
// Real adapter + observation + crypto. Only existing pin/payload helpers and
// external journal/authority/Cloudflare are fixture ports. No network or secrets.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {SourceTextModule,SyntheticModule,createContext} from 'node:vm';
const sha=s=>createHash('sha256').update(s).digest('hex');
const canonical=x=>Array.isArray(x)?x.map(canonical):x!==null&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const digestOf=x=>sha(JSON.stringify(canonical(x)));
const id=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0');
const plan={preview:{worker:'soridraw-explore-preview',schedules:[]},production:{worker:'soridraw-explore-api',schedules:[]}};
const digest=digestOf(plan),versionProof='a'.repeat(64);
const payload={main_module:'entry.mjs',modules:[{name:'entry.mjs',content_base64:Buffer.from('export default {};').toString('base64')}],bindings:[]};
const ctx=createContext({Buffer,structuredClone,AbortSignal,fetch:()=>{throw Error('NETWORK_FORBIDDEN')}});
const synthetic=(exports)=>new SyntheticModule(Object.keys(exports),function(){for(const [k,v] of Object.entries(exports))this.setExport(k,v)},{context:ctx});
const crypto=synthetic({createHash});
const pin=synthetic({assertPinnedPlan511:(p,d)=>digestOf(p)===digest&&d===digest});
const controller=synthetic({makeVersionPayload511:()=>structuredClone(payload),verifyVersion511:()=>versionProof});
const moduleAt=n=>new SourceTextModule(readFileSync(new URL(n,import.meta.url),'utf8'),{context:ctx});
const observation=moduleAt('./app511-cloudflare-observation.mjs');
const mutation=moduleAt('./app511-cloudflare-mutation.mjs');
await mutation.link(spec=>{const m={'node:crypto':crypto,'./app511-release-pin.mjs':pin,'./app511-worker-release-controller.mjs':controller,'./app511-cloudflare-observation.mjs':observation}[spec];assert.ok(m);return m});
await mutation.evaluate();
const {cloudflareMutationPorts511}=mutation.namespace;
function fixture(kind, fault=''){
 const workers=[plan.preview.worker,plan.production.worker];
 const versions=[id(1),id(2)],deployments=[id(11),id(12)];
 const targetVersion=id(3),newDeployment=id(13);
 const command={attempt:id(99),planDigest:digest,sequence:2,kind,worker:workers[1],version:kind==='stage'?null:targetVersion,admission:'OFF'};
 command.operationId=digestOf(command);
 const state={status:'INTENT',phase:'OFF',planDigest:digest,revision:2,pending:command,recovery:false,everOnIntent:false,targets:workers.map((_,i)=>({live:{version:versions[i],deployment:deployments[i]},baseline:{version:versions[i],deployment:deployments[i]},off:i===1?{version:targetVersion,digest:versionProof}:null}))};
 if(kind==='stage')state.targets[1].off=null;
 let reads=0,auth=0,posts=0;
 const live=state.targets.map(t=>structuredClone(t.live));
 const ok=result=>({ok:true,status:200,json:async()=>({success:true,result})});
 const fetchImpl=async(url,opts)=>{
  const u=new URL(url);assert.equal(u.origin,'https://api.cloudflare.com');
  const i=workers.findIndex(w=>u.pathname.includes('/'+w+'/'));assert.ok(i>=0);
  if(opts.method==='POST'){
   posts++;assert.equal(i,1);
   if(fault==='lost-response')throw Error('NETWORK_LOST');
   const body=JSON.parse(opts.body);assert.equal(body.annotations['workers/message'],'APP511 '+command.operationId);
   if(kind==='stage'){assert.equal(u.searchParams.get('deploy'),'false');return ok({id:targetVersion})}
   assert.equal(body.versions[0].version_id,targetVersion);assert.equal(body.versions[0].percentage,100);
   live[1]={version:targetVersion,deployment:newDeployment};
   if(fault==='other-worker-drift')live[0]={version:id(7),deployment:id(17)};
   return ok({id:newDeployment});
  }
  assert.equal(opts.method,'GET');
  if(u.pathname.endsWith('/deployments'))return ok({deployments:[{id:live[i].deployment,versions:[{version_id:live[i].version,percentage:100}]}]});
  if(u.pathname.endsWith('/schedules'))return ok({schedules:[]});
  const v=u.pathname.split('/').at(-1);
  if(u.searchParams.has('include'))return ok({id:v,modules:[{name:'entry.mjs',content_base64:'YWJj'}]});
  return ok({id:v,resources:{bindings:[{name:'X',type:'plain_text',text:'1'}],script_runtime:{compatibility_date:'2026-08-28'}}});
 };
 const ports=cloudflareMutationPorts511({plan,digest,accountId:'1'.repeat(32),token:'fixture',fetchImpl,
  readJournal:async()=>{reads++;if((fault==='journal-drift'&&reads===2)||(fault==='post-journal-drift'&&posts>0))state.revision++;return state},
  authorizeMutation:async()=>{auth++;return !((fault==='authority-lost'&&auth===2)||(fault==='post-authority-lost'&&posts>0))}
 });
 const run=()=>kind==='stage'?ports.stage({command,payload,lease:{}}):ports.activate({command,expectedLive:state.targets[1].live,lease:{}});
 return {run,posts:()=>posts,ports};
}
let pass=0;
for(const [kind,fault,expectedPosts,pattern] of [
 ['stage','',1,null],['activate','',1,null],
 ['stage','journal-drift',0,/JOURNAL_DRIFT/],['activate','journal-drift',0,/JOURNAL_DRIFT/],
 ['stage','authority-lost',0,/AUTHORITY/],['activate','authority-lost',0,/AUTHORITY/],
 ['activate','other-worker-drift',1,/ACTIVE_DRIFT/],['activate','post-authority-lost',1,/AUTHORITY/],
 ['activate','post-journal-drift',1,/JOURNAL_DRIFT/],['activate','lost-response',1,/NETWORK_LOST/],
 ['stage','post-authority-lost',1,/AUTHORITY/],['stage','post-journal-drift',1,/JOURNAL_DRIFT/]
]){
 const f=fixture(kind,fault);
 if(pattern)await assert.rejects(f.run,pattern,kind+'/'+fault);else assert.equal((await f.run()).kind,kind);
 assert.equal(f.posts(),expectedPosts);assert.equal((await f.ports.proveOperationAck()).verified,false);pass++;
 console.log('PASS',kind,fault||'normal','fixture POST',expectedPosts);
}
console.log('APP511_MUTATION_DELTA_PASS cases='+pass+' CLOUD_REQUESTS=0');
