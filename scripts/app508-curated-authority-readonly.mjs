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
const now=Date.now();
const q=await cf('/d1/database/217ef5b1-5d80-4f7c-afc7-9e07eb05c06b/query',{sql:"SELECT cp.track_id,t.title,t.is_public,t.status FROM curated_picks cp LEFT JOIN tracks t ON t.id=cp.track_id WHERE cp.collection_key='soridraw' AND (cp.starts_at IS NULL OR cp.starts_at<=?) AND (cp.ends_at IS NULL OR cp.ends_at>?) ORDER BY cp.sort_order ASC,cp.updated_at DESC,cp.track_id ASC LIMIT 40",params:[now,now]});
assert(q.length===1&&q[0].success&&q[0].meta?.rows_written===0);
const canonical=q[0].results.filter(x=>Number(x.is_public)===1&&String(x.status).toLowerCase()==='published').map(x=>[x.track_id,x.title]);
console.log('APP1521_CANONICAL_PUBLIC_COUNT='+canonical.length);
for(const [stage,worker,version,mod,digest,origin] of pins){
 const d=await cf('/workers/scripts/'+worker+'/deployments');
 assert(d.deployments[0].versions.length===1&&d.deployments[0].versions[0].version_id===version&&d.deployments[0].versions[0].percentage===100,'active drift');
 const v=await cf('/workers/workers/'+worker+'/versions/'+version+'?include=modules');
 const m=v.modules.find(m=>m.name===mod);
 const s=Buffer.from(m.content_base64,'base64');assert.equal(hash(s),digest);
 const src=s.toString('utf8');
 const anchor=src.indexOf('if (curatedWriterShadowEnabled471(env) && directCuratedTicket469)');
 const pub=src.indexOf('await syncCuratedPublicationResults307(request, env, results307, ctx');
 const frag=anchor>=0?src.slice(anchor,anchor+2200):'';
 const pf=pub>=0?src.slice(pub,pub+2200):'';
 console.log('APP1521_ACTIVE_ACK_PATH='+JSON.stringify({stage,shadowDirectAck:frag.includes("finalizeDirectCuratedRepair469(directCuratedTicket469, 'ack')")||frag.includes('finalizeDirectCuratedRepair469(directCuratedTicket469, "ack")'),publicationAck:pf.includes('/curated-repair-468/ack'),shadowProjection:frag.includes('refreshCuratedShared466'),publicationProjection:pf.includes('refreshCuratedShared466')}));
 const resp=await fetch('https://'+worker+'.andrawing1212.workers.dev/v1/curated?collection=soridraw&limit=40',{redirect:'error',headers:{Origin:origin,Accept:'application/json'},signal:AbortSignal.timeout(15000)});
 const body=await resp.json();assert(resp.ok&&body.ok===true&&Array.isArray(body.data?.items),'curated unavailable '+stage);
 const items=body.data.items.map(x=>[x.track?.id,x.track?.title]);
 console.log('APP1521_PUBLIC_PARITY='+JSON.stringify({stage,count:items.length,canonical:JSON.stringify(items)===JSON.stringify(canonical),status:resp.status,digest:hash(JSON.stringify(items))}));
}
console.log('APP1521_READ_ONLY_PARITY_COMPLETE');
