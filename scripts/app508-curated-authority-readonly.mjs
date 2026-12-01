// PR #1521: one-shot RATE_DB metadata and exact active source check.
// GET only; no D1 SQL, Worker route calls, R2 access, resource or binding mutation.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const base='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45';
const token=process.env.CF_TOKEN;
assert(token,'existing token unavailable');
let gets=0;
async function get(path){
  assert(path.startsWith('/d1/database?')||path.startsWith('/workers/'),'unexpected metadata path');
  gets++;
  const r=await fetch(base+path,{method:'GET',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+token,Accept:'application/json'}});
  assert(r.ok,'metadata GET HTTP '+r.status);
  const j=await r.json();
  assert(j.success===true&&j.result!=null,'metadata unavailable');
  return j;
}
const inv=await get('/d1/database?per_page=100&page=1');
assert(Array.isArray(inv.result),'D1 inventory unavailable');
assert(inv.result.length<100,'D1 inventory incomplete');
if(inv.result_info?.total_pages!=null)assert(Number(inv.result_info.total_pages)<=1,'D1 inventory incomplete');
console.log('RATE_DB_INVENTORY='+JSON.stringify(inv.result.map(x=>({name:x.name,id:x.uuid||x.id}))));
const targets=[
 ['preview','soridraw-explore-preview','46ee1e86-19a4-4ddc-966d-1f65704606ea'],
 ['test','soridraw-explore-test','b76770b7-eb12-44f3-b693-2fb3b8471b3c'],
 ['production','soridraw-explore-api','7597cf2c-02ff-44f9-83b3-24a9c1fa3e3e']
];
for(const [name,worker,pin] of targets){
 const path='/workers/scripts/'+worker;
 const deployment=(await get(path+'/deployments')).result;
 const versions=deployment.deployments?.[0]?.versions;
 assert(versions?.length===1&&versions[0].version_id===pin&&Number(versions[0].percentage)===100,name+' active version drift');
 const metadata=(await get('/workers/workers/'+worker+'/versions/'+pin+(name==='production'?'?include=modules':''))).result;
 const bindings=metadata.resources?.bindings??metadata.bindings;
 assert(Array.isArray(bindings),name+' bindings unavailable');
 console.log('RATE_DB_BINDINGS='+JSON.stringify({name,version:pin,d1:bindings.filter(x=>x.type==='d1').map(x=>({name:x.name,id:x.id??x.database_id??x.uuid})),limiter:bindings.filter(x=>x.name==='LIKE_RATE_LIMITER').map(x=>({type:x.type,namespaceId:x.namespace_id??null,simple:x.simple??null}))}));
 if(name!=='production')continue;
 const mod=metadata.modules?.find(x=>x.name==='production-main.mjs');
 assert(typeof mod?.content_base64==='string','production core unavailable');
 const bytes=Buffer.from(mod.content_base64,'base64');
 assert.equal(createHash('sha256').update(bytes).digest('hex'),'d3ac4acff3dda96da1bb893afe3396d72694bea6209f52e3fe2c5adf9dd94e1c','production source drift');
 const s=bytes.toString('utf8');
 function body(name){const m=new RegExp('(?:async )?function '+name+'\\(').exec(s);assert(m,'missing '+name);const end=s.indexOf('\n}',m.index);assert(end>m.index,'function boundary '+name);return s.slice(m.index,end+2);}
 const fallback=body('exploreRateDb031');
 const rate=body('enforceUserRateLimit');
 const curation=body('handleCurationWrite');
 const main=body('handleCurationMutation307');
 console.log('RATE_DB_SOURCE='+JSON.stringify({fallbackToCanonical:/env\?\.RATE_DB\s*\|\|\s*env\?\.DB/.test(fallback),rateWritesCanonicalTable:rate.includes('INSERT INTO api_rate_limits')&&rate.includes('exploreRateDb031(env)'),legacyCurationUsesDbRate:curation.includes('enforceUserRateLimit('),wrapperUsesAuthTest:main.includes('validateExploreAuth307('),wrapperUsesDbRate:main.includes('enforceUserRateLimit('),authTestRoutePresent:s.includes('/auth-test')}));
}
console.log('APP1521_RATE_METADATA_COMPLETE GETS='+gets+' D1_SQL=0 RUNTIME_MUTATIONS=0');
