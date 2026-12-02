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
 const path='/workers/scripts/'+worker;
 const [meta,bundle]=await Promise.all([api(path+'/versions/'+staged),api('/workers/workers/'+worker+'/versions/'+staged+'?include=modules')]);
 assert.equal(meta.id,staged);assert.equal(bundle.id,staged);
 const flags=meta.resources.bindings.filter(b=>b.name.startsWith('SORIDRAW_CURATED_')).map(b=>[b.name,b.type,b.text]);
 console.log('CURATED_READER_BINDINGS='+JSON.stringify({stage,flags}));
 for(const m of bundle.modules){
  const body=Buffer.from(m.content_base64,'base64').toString('utf8');
  const snippets=body.split('\n').filter(line=>line.includes('curatedFlagEnabled466')||line.includes('curatedAllWritersReady466')||
    line.includes('SORIDRAW_CURATED_SHARED_V466')||line.includes('SORIDRAW_CURATED_ALL_WRITERS_READY466')||
    line.includes('handleCuratedSharedPublic466(')||line.includes('handleCuratedPublic307(')).filter(line=>line.length<600).slice(0,40);
  if(snippets.length) console.log('CURATED_READER_SWITCH='+JSON.stringify({stage,module:m.name,snippets}));
 }
 const live=await api(path+'/deployments?per_page=1');
 console.log('CURATED_ACTIVE_AFTER_ROLLBACK='+JSON.stringify({stage,versions:live.deployments[0].versions}));
}
