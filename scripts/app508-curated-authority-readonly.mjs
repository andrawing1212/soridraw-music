import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const base='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45';
const token=process.env.CF_TOKEN;assert(token);
async function request(path,sql,params) {
 const r=await fetch(base+path,{method:sql?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(15000),
   headers:{Authorization:'Bearer '+token,Accept:'application/json','Content-Type':'application/json'},
   ...(sql?{body:JSON.stringify({sql,...(params?{params}:{})})}:{})});
 return r;
}
async function api(path,sql,params) {
 assert(!sql || sql.startsWith('SELECT '));
 const r=await request(path,sql,params), j=await r.json();
 assert(r.ok&&j.success===true,'Cloudflare read '+r.status);
 if(!sql)return j.result;
 assert(j.result.length===1&&j.result[0].success&&j.result[0].meta.rows_written===0);
 return j.result[0].results;
}

const versions=[
 ['PREVIEW','soridraw-explore-preview','f9d0076b-e3b6-4743-b06f-a6ac4aa4f473'],
 ['PRODUCTION','soridraw-explore-api','b19828b2-e6d4-4b70-8b5b-2afe2bccfc32'],
];

for(const [stage,worker,staged] of versions){
 const settings=await api('/workers/scripts/'+worker+'/subdomain');
 console.log('CURATED_VERSION_URL_CONFIG='+JSON.stringify({stage,previewsEnabled:settings.previews_enabled??null,enabled:settings.enabled}));
 if(settings.previews_enabled===false)continue;
 const url='https://'+staged.slice(0,8)+'-'+worker+'.andrawing1212.workers.dev';
 const r=await fetch(url+'/v1/curated-revision?collection=soridraw',{redirect:'manual',signal:AbortSignal.timeout(12000)});
 const body=r.ok?await r.json().catch(()=>null):null;
 console.log('CURATED_VERSION_URL_RESULT='+JSON.stringify({stage,status:r.status,source:r.headers.get('x-soridraw-curated-source'),revisionPresent:Boolean(body?.data?.revision)}));
}
