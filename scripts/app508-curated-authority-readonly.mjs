import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const root='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45';
const token=process.env.CF_TOKEN;
assert(token,'existing read credential unavailable');
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const expected=[
 {name:'soridraw-explore-preview',version:'46ee1e86-19a4-4ddc-966d-1f65704606ea',origin:'https://preview.soridraw.com',membership:'7b13324f7b5414ecae25bf935dbc03fa9d3f2d4a69cf81398a4e0e7536ebc891',revision:'32416f970a3279e38f0c317c8b8091d112ba5924e85029ae5e9aefb361474a8d'},
 {name:'soridraw-explore-api',version:'7597cf2c-02ff-44f9-83b3-24a9c1fa3e3e',origin:'https://soridraw.com',membership:'95658bbb0d6ca0e4704a0756d9f0bdd025771aef9f71cb3b1c415c7737762dea',revision:'dc32ae9faf2df602d7cb1569e475e8983f5b5c994982493dab8cd1896312af82'}
];
async function api(path,body){
 const r=await fetch(root+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
 assert(r.ok,'Cloudflare read HTTP '+r.status);
 const j=await r.json();assert(j.success===true,'Cloudflare read denied');
 return j.result;
}
const scopes=[];
for(const e of expected){
 const deployment=await api('/workers/scripts/'+e.name+'/deployments');
 const versions=deployment?.deployments?.[0]?.versions||[];
 assert(versions.length===1&&versions[0].version_id===e.version&&Number(versions[0].percentage)===100,e.name+' active drift');
 const v=await api('/workers/workers/'+e.name+'/versions/'+e.version);
 const rows=[v.bindings,v.resources?.bindings,v.metadata?.bindings,v.settings?.bindings].find(Array.isArray);
 assert(rows?.length,e.name+' active binding metadata unavailable');
 const find=n=>rows.find(b=>b.name===n);
 const db=find('DB'),media=find('PROFILE_MEDIA'),cache=find('EXPLORE_CACHE');
 assert(db?.type==='d1'&&media?.type==='r2_bucket',e.name+' canonical binding mismatch');
 const flags={};
 for(const k of ['SORIDRAW_CURATED_WRITER_SHADOW471','SORIDRAW_CURATED_SHARED_V466','SORIDRAW_CURATED_ALL_WRITERS_READY466']){
   const b=find(k);flags[k]=!b?'ABSENT_OFF':b.type==='plain_text'?String(b.text??b.value??'')==='1'?'ON':'OFF':'UNVERIFIED';
 }
 assert(!Object.values(flags).includes('UNVERIFIED'),e.name+' flag unknown');
 const bucket=b=>String(b?.bucket_name||b?.bucket||'');
 scopes.push({name:e.name,db:String(db.id||db.database_id||''),profile:bucket(media),cache:bucket(cache),flags});
}
assert(scopes[0].db&&scopes[0].db===scopes[1].db&&scopes.every(x=>x.profile==='soridraw-profile-media'),'canonical D1 or profile binding mismatch');
// Single bounded read of public curated membership; no private source rows or titles.
const sql="SELECT cp.track_id AS track_id,t.is_public AS is_public,t.status AS status FROM curated_picks cp LEFT JOIN tracks t ON t.id=cp.track_id WHERE cp.collection_key=? AND (cp.starts_at IS NULL OR cp.starts_at<=?) AND (cp.ends_at IS NULL OR cp.ends_at>?) ORDER BY cp.sort_order ASC,cp.updated_at DESC,cp.track_id ASC LIMIT 40";
assert(/^SELECT /i.test(sql)&&!/\b(INSERT|UPDATE|DELETE|DROP|ALTER|REPLACE)\b/i.test(sql));
const now=Date.now(),result=await api('/d1/database/'+encodeURIComponent(scopes[0].db)+'/query',{sql,params:['soridraw',now,now]});
const rows=result?.[0]?.results;assert(Array.isArray(rows)&&rows.length<=40,'bounded query mismatch');
const ids=rows.filter(x=>Number(x.is_public)===1&&String(x.status||'').toLowerCase()==='published').map(x=>String(x.track_id||'')).slice(0,20);
assert(ids.every(Boolean)&&new Set(ids).size===ids.length,'invalid canonical membership');
const fp=digest(ids);
for(let i=0;i<expected.length;i++){
 const e=expected[i],s=scopes[i];
 const response=await fetch('https://'+e.name+'.andrawing1212.workers.dev/v1/curated-revision?collection=soridraw',{headers:{Accept:'application/json',Origin:e.origin},signal:AbortSignal.timeout(10000)});
 assert(response.ok,e.name+' revision HTTP '+response.status);
 const j=await response.json(),rev=String(j.data?.revision||'');
 assert(j.ok===true&&j.data?.exists===true&&rev,e.name+' missing revision');
 const unchanged=digest(rev)===e.revision;
 console.log(JSON.stringify({site:e.name,activeVersion:e.version,profileBucket:s.profile,isolatedCacheBucket:s.cache||null,flags:s.flags,priorRevisionStillCurrent:unchanged,canonicalMatchesPriorMembership:unchanged?fp===e.membership:null}));
}
console.log(JSON.stringify({canonicalVisibleCount:ids.length,canonicalMembershipDigest:fp,selectedRows:rows.length,canonicalWrites:0,r2MutationsRequested:0,deployments:0,testCalls:0}));
