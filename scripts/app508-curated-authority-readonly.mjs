import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const token=process.env.CF_TOKEN;
assert(token&&process.env.GITHUB_ACTIONS==='true'&&process.env.GITHUB_RUN_ATTEMPT==='1');
const root='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45';
const targets=[
 {stage:'PREVIEW',worker:'soridraw-explore-preview',version:'f9d0076b-e3b6-4743-b06f-a6ac4aa4f473',origin:'https://preview.soridraw.com'},
 {stage:'PRODUCTION',worker:'soridraw-explore-api',version:'b19828b2-e6d4-4b70-8b5b-2afe2bccfc32',origin:'https://soridraw.com'},
];
const titleMatch=t=>String(t||'').replace(/[“”"'‘’]/g,'').trim()==='언덕 너머 너의 이름';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const norm=x=>String(x||'').trim().replace(/^W\//,'').replace(/^"|"$/g,'');
const cards=items=>items.map(x=>[String(x.track.id),x.track.title]);
async function cf(path,select){
 const res=await fetch(root+path,{method:select?'POST':'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json',...(select?{'Content-Type':'application/json'}:{})},...(select?{body:JSON.stringify(select)}:{}),redirect:'error',signal:AbortSignal.timeout(15000)});
 const j=await res.json();assert(res.ok&&j.success===true,'Cloudflare read-only HTTP '+res.status);return j.result;
}
const now=Date.now();
const q=await cf('/d1/database/217ef5b1-5d80-4f7c-afc7-9e07eb05c06b/query',{sql:"SELECT cp.track_id,t.title,t.is_public,t.status FROM curated_picks cp LEFT JOIN tracks t ON t.id=cp.track_id WHERE cp.collection_key=? AND (cp.starts_at IS NULL OR cp.starts_at<=?) AND (cp.ends_at IS NULL OR cp.ends_at>?) ORDER BY cp.sort_order ASC,cp.updated_at DESC,cp.track_id ASC LIMIT 40",params:['soridraw',now,now]});
assert(q.length===1&&q[0].success&&q[0].meta.rows_written===0);
const rows=q[0].results.filter(x=>Number(x.is_public)===1&&String(x.status).toLowerCase()==='published').map(x=>[String(x.track_id),x.title]);
const r=await fetch(root+'/r2/buckets/soridraw-profile-media/objects/'+encodeURIComponent('internal/explore/shared-curated-v466/soridraw-40.json'),{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(15000)});
assert(r.ok);const etag=norm(r.headers.get('etag'));const obj=await r.json();assert(obj.schemaVersion===466);
const shared=cards(obj.payload.data.items);console.log('APP1521_POST_CUTOVER_CANONICAL='+JSON.stringify({count:rows.length,target:rows.some(x=>titleMatch(x[1])),hash:hash(rows),sharedCount:shared.length,sharedTarget:shared.some(x=>titleMatch(x[1])),sharedEqual:hash(rows)===hash(shared),revision:etag}));
for(const t of targets){
 const deploy=await cf('/workers/scripts/'+t.worker+'/deployments?per_page=1');
 const vs=deploy.deployments[0].versions;assert(vs.length===1&&vs[0].version_id===t.version&&Number(vs[0].percentage)===100,t.stage+' version drift');
 const response=await fetch('https://'+t.worker+'.andrawing1212.workers.dev/v1/curated?collection=soridraw&limit=20',{headers:{Origin:t.origin,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(15000)});
 const body=await response.json();assert(response.ok&&body.ok);
 const list=cards(body.data.items);
 console.log('APP1521_POST_CUTOVER_PUBLIC='+JSON.stringify({stage:t.stage,count:list.length,target:list.some(x=>titleMatch(x[1])),equal:hash(list)===hash(shared.slice(0,20)),revisionEqual:norm(body.data.revision)===etag,source:response.headers.get('x-soridraw-curated-source'),d1Read:response.headers.get('x-soridraw-d1-read'),d1Write:response.headers.get('x-soridraw-d1-write'),r2A:response.headers.get('x-soridraw-r2-a')}));
}
console.log('APP1521_READONLY_OBSERVATION_COMPLETE');
