// APP1521 actual public list parity and exact active curated ACK inspection. No mutations.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const root='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45';
const token=process.env.CF_TOKEN;
assert(token);
async function cf(path,body){
 const r=await fetch(root+path,{method:body?'POST':'GET',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
 const j=await r.json();assert(r.ok&&j.success===true,'Cloudflare read failed '+r.status);return j.result;
}
const pins=[
 ['PREVIEW','soridraw-explore-preview','88746c74-249b-44f0-8588-5f8c86871be5','preview-entry.mjs','cc87399fab6416f01cd356ca950e9cdbe88409349dd2fe914eab429f2481478b','https://preview.soridraw.com'],
 ['TEST','soridraw-explore-test','ac1899f1-9e5e-4077-80b9-c0e41f483c5a','worker.js','897bfd8b7793f34ed74ea16d2249798c6529a48170c4b338f508521f756fd5f3','https://test.soridraw.com'],
 ['PRODUCTION','soridraw-explore-api','1057e79b-ff23-446c-91cf-b4951a716fe0','production-main.mjs','f9a2aed2e140fcd37e0343532e8ff2b8bc10c3f48e9522465756f7ff2da43384','https://soridraw.com']
];
const hash=x=>createHash('sha256').update(x).digest('hex');

function edit(source, pattern, substitute) {
 assert.equal([...source.matchAll(pattern)].length,1,'exact ACK anchor');
 return source.replace(pattern,substitute);
}
function patch(source) {
 const start=source.indexOf('if (curatedWriterShadowEnabled471(env) && directCuratedTicket469)');
 assert(start>=0);
 const begin=source.slice(0,start);
 const rest=edit(source.slice(start),/await finalizeDirectCuratedRepair469\(directCuratedTicket469, (['"])ack\1\);/g,
   'if (env.SORIDRAW_ENVIRONMENT === "test") await finalizeDirectCuratedRepair469(directCuratedTicket469, "ack");');
 return edit(begin+rest,/if \(curatedRepairTicket468\) \{(?=\s*(?:\/\/[^\n]*\n\s*)*const ack468 =)/g,
   'if (curatedRepairTicket468 && (!curatedWriterShadowEnabled471(env) || env.SORIDRAW_ENVIRONMENT === "test")) {');
}
for(const [stage,worker,version,mod,digest] of pins){
 if(stage==='TEST') continue;
 const d=await cf('/workers/scripts/'+worker+'/deployments');
 assert(d.deployments[0].versions.length===1&&d.deployments[0].versions[0].version_id===version&&d.deployments[0].versions[0].percentage===100);
 const v=await cf('/workers/workers/'+worker+'/versions/'+version+'?include=modules');
 const s=Buffer.from(v.modules.find(m=>m.name===mod).content_base64,'base64');assert.equal(hash(s),digest);
 const result=patch(s.toString('utf8'));
 const {writeFileSync}=await import('node:fs');
 const {execFileSync}=await import('node:child_process');
 writeFileSync('/tmp/curated1521-ack.mjs',result);
 execFileSync(process.execPath,['--check','/tmp/curated1521-ack.mjs']);
 for(const stage of ['preview','production','test']){
  const ack=new Function('env','curatedRepairTicket468','curatedWriterShadowEnabled471','return Boolean(curatedRepairTicket468 && (!curatedWriterShadowEnabled471(env) || env.SORIDRAW_ENVIRONMENT === "test"));');
  assert.equal(ack({SORIDRAW_ENVIRONMENT:stage},true,()=>true),stage==='test');
  assert.equal(ack({SORIDRAW_ENVIRONMENT:stage},true,()=>false),true);
 }
 console.log('APP1521_SHADOW_ACK_DELTA='+JSON.stringify({stage,version,sha256:hash(result)}));
}
