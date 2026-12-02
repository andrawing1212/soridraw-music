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
 const [settings,deployed,meta,bundle]=await Promise.all([api(path+'/subdomain'),api(path+'/deployments?per_page=1'),api(path+'/versions/'+staged),api('/workers/workers/'+worker+'/versions/'+staged+'?include=modules')]);
 assert.equal(meta.id,staged);assert.equal(bundle.id,staged);
 const suffix=settings.preview_url_suffix;
 const flags=Object.fromEntries(meta.resources.bindings.filter(b=>b.name.startsWith('SORIDRAW_CURATED_')).map(b=>[b.name,b.text]));
 console.log('READER_IDENTITY='+JSON.stringify({stage,active:deployed.deployments[0].versions,hasPreview:meta.metadata?.has_preview??null,bundlePreview:bundle.metadata?.has_preview??null,previewsEnabled:settings.previews_enabled,suffix:suffix??null,flags}));
 const source=Buffer.from(bundle.modules.find(m=>m.name===(stage==='PREVIEW'?'preview-entry.mjs':'production-main.mjs')).content_base64,'base64').toString('utf8');
 const lines=source.split('\n');const snippets=[];
 for(const [i,line] of lines.entries())if((line.includes('"/v1/curated"')&&line.includes('curatedCollection307'))||/var (?:sharedCuratedEnabled466\d*|curatedAllWritersReady466) =/.test(line)||line.includes('return handleCuratedSharedPublic466(request'))snippets.push(...lines.slice(Math.max(0,i-1),i+4));
 for(const [i,line] of lines.entries())if(/\b(?:env|env2) = (?:new Proxy|\{|Object\.assign)|async fetch\(request, env|export \{/.test(line)&&i>lines.length-500)snippets.push(line);
 console.log('READER_DISPATCH='+JSON.stringify({stage,snippets:snippets.map(x=>x.slice(0,260)).slice(-40)}));
 async function probe(label,host){
  const url='https://'+host+'/v1/curated-revision?collection=soridraw&probe=1521-binding';
  const r=await fetch(url,{redirect:'manual',headers:{'Cache-Control':'no-cache',Accept:'application/json'},signal:AbortSignal.timeout(12000)});
  const body=r.ok?await r.json().catch(()=>null):null;
  console.log('READER_HTTP='+JSON.stringify({stage,label,status:r.status,source:r.headers.get('x-soridraw-curated-source'),age:r.headers.get('age'),cfCache:r.headers.get('cf-cache-status'),cacheControl:r.headers.get('cache-control'),knownRevision:Boolean(body?.data?.revision)}));
 }
 await probe('active',worker+'.andrawing1212.workers.dev');
 if(settings.previews_enabled&&typeof suffix==='string'&&/^-[a-z0-9.-]+\.workers\.dev$/.test(suffix)&&meta.metadata?.has_preview!==false)
   await probe('staged',staged.slice(0,8)+suffix);
}
