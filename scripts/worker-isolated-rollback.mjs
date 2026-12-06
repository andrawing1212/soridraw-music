import assert from 'node:assert/strict';
const name=process.env.PROBE_NAME,token=process.env.CLOUDFLARE_API_TOKEN;
assert(/^soridraw-rollback-\d+-\d+$/.test(name)&&token);
const root='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers';
const script='/scripts/'+name,dp=script+'/deployments';
async function api(p,method='GET',body,allowMissing=false){
 const h={Authorization:'Bearer '+token};
 if(body&&!(body instanceof FormData))h['Content-Type']='application/json';
 const res=await fetch(root+p,{method,headers:h,redirect:'error',signal:AbortSignal.timeout(45000),...(body?{body:body instanceof FormData?body:JSON.stringify(body)}:{})});
 const j=await res.json();
 if(allowMissing&&res.status===404)return null;
 if(!res.ok||!j.success)throw Error(method+' '+res.status+' '+JSON.stringify(j.errors?.map(x=>({code:x.code,message:x.message}))));
 return j.result;
}
assert.equal(await api(script+'/settings','GET',null,true),null,'NAME_COLLISION');
let owned=false;
try{
 const form=new FormData();
 form.append('metadata',new Blob([JSON.stringify({main_module:'worker.mjs',compatibility_date:'2025-01-01'})],{type:'application/json'}));
 form.append('worker.mjs',new Blob(['export default {fetch(){return new Response("synthetic A")}}'],{type:'application/javascript+module'}),'worker.mjs');
 await api(script,'PUT',form);owned=true;
 const current=async()=>{const d=(await api(dp+'?per_page=1')).deployments[0];assert(d.versions.length===1&&d.versions[0].percentage===100);return d.versions[0].version_id;};
 const a=await current();console.log('WORKER_INITIAL_DEPLOY=PASS '+a);
 const b=await api('/workers/'+name+'/versions?deploy=false','POST',{main_module:'worker.mjs',compatibility_date:'2025-01-01',bindings:[],modules:[{name:'worker.mjs',content_type:'application/javascript+module',content_base64:Buffer.from('export default {fetch(){return new Response("synthetic B")}}').toString('base64')}]});
 assert(b.id&&b.id!==a);assert.equal(await current(),a);
 await api(dp,'POST',{strategy:'percentage',versions:[{version_id:b.id,percentage:100}]});
 assert.equal(await current(),b.id);console.log('WORKER_ACTIVATE=PASS '+b.id);
 await api(dp,'POST',{strategy:'percentage',versions:[{version_id:a,percentage:100}]});
 assert.equal(await current(),a);console.log('WORKER_ROLLBACK=PASS '+a);
}finally{
 if(owned){await api(script,'DELETE');assert.equal(await api(script+'/settings','GET',null,true),null);console.log('WORKER_CLEANUP=PASS');}
}
