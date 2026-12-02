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
 ['PREVIEW','soridraw-explore-preview','5429ef39-5fa4-4675-8b97-341ba9e4f98a'],
 ['TEST','soridraw-explore-test','fc9763d0-017e-4865-a172-ff92881de41e'],
 ['PRODUCTION','soridraw-explore-api','10c309f9-46e1-4ddf-932c-8eedf55f1c51'],
];
const requestedTitle='언덕 너머 너의 이름';
const now=Date.now();
const sql='SELECT cp.track_id,t.title,t.is_public,t.status FROM curated_picks cp LEFT JOIN tracks t ON t.id=cp.track_id WHERE cp.collection_key=? AND (cp.starts_at IS NULL OR cp.starts_at<=?) AND (cp.ends_at IS NULL OR cp.ends_at>?) ORDER BY cp.sort_order ASC,cp.updated_at DESC,cp.track_id ASC LIMIT 40';
const db='/d1/database/217ef5b1-5d80-4f7c-afc7-9e07eb05c06b/query';
const digest=rows=>createHash('sha256').update(JSON.stringify(rows)).digest('hex');
const status=await Promise.all(versions.map(async ([stage,worker,version])=>{
 const p='/workers/scripts/'+worker;
 const [d,m]=await Promise.all([api(p+'/deployments?per_page=1'),api(p+'/versions/'+version)]);
 assert(d.deployments[0].versions.length===1&&d.deployments[0].versions[0].version_id===version&&d.deployments[0].versions[0].percentage===100,stage+' deployment drift');
 const bindings=Object.fromEntries(m.resources.bindings.map(x=>[x.name,x]));
 const val=k=>bindings['SORIDRAW_CURATED_'+k]?.text??'0';
 assert.equal(val('WRITER_SHADOW471'),'1');
 assert.equal(val('SHARED_V466'),'0');assert.equal(val('ALL_WRITERS_READY466'),'0');
 return {stage,version,shadow:true,reader:false};
}));
console.log('SHADOW_ACTIVE='+JSON.stringify(status));
const [rows,triggers]=await Promise.all([api(db,sql,['soridraw',now,now]),api(db,"SELECT name FROM sqlite_schema WHERE type='trigger' AND name GLOB 'curated1521_*' ORDER BY name")]);
assert.deepEqual(triggers.map(x=>x.name),['curated1521_atomic_delete']);
const canonical=rows.filter(x=>x.is_public===1&&String(x.status).toLowerCase()==='published').map(x=>[x.track_id,x.title]);
const memberIds=rows.map(x=>x.track_id);
const matches=canonical.filter(([id,title])=>title===requestedTitle);
const prior=canonical.filter(([id])=>!matches.some(([testId])=>testId===id));
console.log('PROMOTION_EVIDENCE='+JSON.stringify({targetCount:matches.length,
 original15Untouched:digest(prior)==='15be6d910d37db165b850f43daac15f8ee2bee5a548a6c2efc7a6f38e840b68c'}));
console.log('SHADOW_CANONICAL='+JSON.stringify({count:canonical.length,digest:digest(canonical),enforce:false}));
const buckets=[
 ['PREVIEW','soridraw-profile-media-preview','curated-v307',1],
 ['PRODUCTION','soridraw-profile-media-production-curated','curated-v307',1],
 ['SHARED','soridraw-profile-media','shared-curated-v466',466],
];
for(const [stage,bucket,folder,schema] of buckets){
 const r=await request('/r2/buckets/'+bucket+'/objects/'+encodeURIComponent('internal/explore/'+folder+'/soridraw-40.json'));
 if(r.status===404){console.log('SHADOW_CACHE='+JSON.stringify({stage,exists:false}));continue;}
 assert(r.ok,'R2 read '+r.status);
 const fresh=await r.json();assert.equal(fresh.schemaVersion,schema);assert.equal(fresh.collection,'soridraw');
 const cards=fresh.payload.data.items.map(x=>[x.track.id,x.track.title]);
 console.log('SHADOW_CACHE='+JSON.stringify({stage,exists:true,count:cards.length,digest:digest(cards),
   targetMatch:matches.length===1 && cards.some(([id,title])=>id===matches[0][0]&&title===requestedTitle),membersMatch:digest(fresh.memberIds)===digest(memberIds),parity:digest(cards)===digest(canonical),updatedAt:fresh.updatedAt,etagPresent:Boolean(r.headers.get('etag'))}));
}
