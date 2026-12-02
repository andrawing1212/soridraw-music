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
const now=Date.now();
const db='/d1/database/217ef5b1-5d80-4f7c-afc7-9e07eb05c06b/query';
const digest=rows=>createHash('sha256').update(JSON.stringify(rows)).digest('hex');
const rows=await api(db,"SELECT cp.track_id,t.title,cp.updated_at FROM curated_picks cp JOIN tracks t ON t.id=cp.track_id WHERE cp.collection_key=? AND t.is_public=1 AND LOWER(t.status)='published' AND (cp.starts_at IS NULL OR cp.starts_at<=?) AND (cp.ends_at IS NULL OR cp.ends_at>?) ORDER BY cp.sort_order ASC,cp.updated_at DESC,cp.track_id ASC LIMIT 40",['soridraw',now,now]);
const cards=rows.map(x=>[x.track_id,x.title]);
assert.equal(digest(cards),'794e99fa3d52ad607e7869059c809495ca9ca6cb3fa081298e94eedf52008ce5','new data since the confirmed three-way projection snapshot');
const prior='15be6d910d37db165b850f43daac15f8ee2bee5a548a6c2efc7a6f38e840b68c';
const added=rows.filter((_,i)=>digest(cards.filter((_,j)=>i!==j))===prior);
assert.equal(added.length,1,'not a single addition to the baseline');
const normalized=(v)=>v.normalize('NFKC').replace(/[^\p{L}\p{N}]/gu,'');
const at=Number(added[0].updated_at);
console.log('REQUESTED_SINGLE_ADDITION='+JSON.stringify({count:cards.length,original15Untouched:true,title:added[0].title,
 displayEquivalent:normalized(added[0].title)===normalized('언덕 너머 너의 이름'),updatedAt:new Date(at).toISOString()}));
