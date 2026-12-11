// Only the newly discovered TEST binding and SQL references in already pinned
// candidate cores. GET metadata/immutable modules, never request the TEST app.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {patchPinnedCore} from './lib/patch-auth-counter-cleanup-20261130.mjs';
const root='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/';
assert.ok(process.env.CF_TOKEN&&process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music'&&process.env.GITHUB_RUN_ATTEMPT==='1');
const hash=s=>createHash('sha256').update(s).digest('hex');
async function get(path){
 const r=await fetch(root+path,{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+process.env.CF_TOKEN,'Cache-Control':'no-cache'},signal:AbortSignal.timeout(25000)});
 const j=await r.json();assert.ok(r.ok&&j.success,'READ_ONLY_METADATA_HTTP_'+r.status);return j.result;
}
const pins=[
 ['soridraw-explore-preview','0c437089-d431-4ab4-b872-27029c906048','preview-entry.mjs','bfc1f195228e8fbcb6ed12270315c06b9d58d61c29e860de3f4c1eadda95316c'],
 ['soridraw-explore-api','6ef25207-a1ea-482a-81d4-5df620660b28','production-main.mjs','a1671fa71c1314ff018cb2baa0d6c334b87fdebc0673f69757993f5c57defc7c'],
 ['soridraw-explore-test','ddd2255a-75cc-4db9-8905-b47338558cb0',null,null]
];
function snippets(src){
 // SQL templates containing the exact counter table only. Avoid source or secret
 // logging; emit normalized SQL shape plus rowid detection and counts.
 const all=[...src.matchAll(/\x60([^\x60]*\bapi_rate_limits\b[^\x60]*)\x60/g)];
 const ranges=all.map(m=>({start:m.index,end:m.index+m[0].length}));
 const refs=[...src.matchAll(/\bapi_rate_limits\b/g)];
 const covered=refs.filter(m=>ranges.some(r=>r.start<m.index&&m.index<r.end)).length;
 const shapes=all.map(m=>{
   const q=m[1].replace(/\s+/g,' ').trim();
   // Expected SQL template only; reject arbitrary JS/strings.
   const safe=/^(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|WITH)\b/i.test(q)&&q.length<1500&&!/\$\{|https?:|Bearer|token|secret/i.test(q);
   return {kind:q.match(/^\w+/)?.[0]||'unknown',rowid:/\b(?:rowid|_rowid_|oid)\b/i.test(q),sql:safe?q:null,sha:hash(q)};
 });
 return {references:refs.length,covered,unclassified:refs.length-covered,shapes};
}
for(const [name,id,main,digest] of pins){
 const d=await get('workers/scripts/'+name+'/deployments?per_page=1');
 const v=d.deployments?.[0]?.versions;
 assert.ok(v?.length===1&&v[0].version_id===id&&Number(v[0].percentage)===100,'ACTIVE_DRIFT');
 const c=await get('workers/workers/'+name+'/versions/'+id+'?include=modules');
 assert.ok(Array.isArray(c.modules)&&c.modules.length);
 const results=[];
 for(const m of c.modules){
  const src=Buffer.from(m.content_base64||'','base64').toString('utf8');
  if(!src.includes('api_rate_limits')&&m.name!==main)continue;
  if(m.name===main){assert.equal(hash(src),digest);results.push({module:m.name,active:snippets(src),candidate:snippets(patchPinnedCore(src).source)});}
  else results.push({module:m.name,active:snippets(src)});
 }
 console.log('COUNTER_SQL_REVIEW',JSON.stringify({name,id,results}));
 if(!main){const s=await get('workers/scripts/'+name+'/schedules');console.log('TEST_SCHEDULE_METADATA',JSON.stringify((Array.isArray(s)?s:s.schedules||[]).map(x=>x.cron)));}
}
console.log('COUNTER_SQL_REVIEW_COLLECTED; TEST_APP_REQUESTS=0; LIVE_WRITES=0; DEPLOY=0; ACTIVATION=HOLD');
