import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const plan=JSON.parse(readFileSync('scripts/app511-pinned-release-plan.json','utf8')).plan.production;
const name='soridraw-explore-api',root='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers';
assert(process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music'&&process.env.GITHUB_REF==='refs/heads/main');
const token=process.env.CLOUDFLARE_API_TOKEN;assert(token);
async function cf(path,body){
 const response=await fetch(root+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(60000),...(body?{body:JSON.stringify(body)}:{})});
 const j=await response.json();assert(response.ok&&j.success===true,'CF_HTTP_'+response.status+'_'+JSON.stringify(j.errors?.map(e=>e.code)||[]));return j.result;
}
const script='/scripts/'+name,version='/workers/'+name+'/versions';
const active=async()=>{const row=(await cf(script+'/deployments?per_page=1')).deployments[0];assert(row.id&&row.versions.length===1&&Number(row.versions[0].percentage)===100);return {id:row.id,version:row.versions[0].version_id};};
const normalize=bs=>bs.map(b=>{const c={...b};if(c.type==='d1'){const ids=[c.id,c.database_id,c.uuid].filter(x=>x!==undefined);assert(ids.length&&ids.every(x=>x===ids[0]));delete c.database_id;delete c.uuid;c.id=ids[0];}if(c.type==='plain_text'&&c.value!==undefined){assert(c.text===undefined||c.text===c.value);c.text=c.value;delete c.value;}return c;}).sort((a,b)=>a.name.localeCompare(b.name));
const inventory=ms=>ms.map(m=>({name:m.name,sha256:createHash('sha256').update(Buffer.from(m.content_base64,'base64')).digest('hex')})).sort((a,b)=>a.name.localeCompare(b.name));
const runtime=r=>{const c={...r};delete c.migration_tag;return c;};
async function snapshot(id){const [m,b]=await Promise.all([cf(script+'/versions/'+id),cf(version+'/'+id+'?include=modules')]);assert(m.id===id&&b.id===id);const bindings=m.resources.bindings,rt=m.resources.script_runtime,modules=b.modules;assert(Array.isArray(bindings)&&Array.isArray(modules)&&rt);assert(new Set(bindings.map(x=>x.name)).size===bindings.length&&new Set(modules.map(x=>x.name)).size===modules.length);return {bindings,rt,modules};}
const before=await active();assert.equal(before.version,plan.activeVersion,'ACTIVE_VERSION_DRIFT');
const original=await snapshot(before.version);
assert.deepEqual(inventory(original.modules),[...plan.originalModules].sort((a,b)=>a.name.localeCompare(b.name)));
assert.equal(original.bindings.length,plan.inheritedBindings);
assert(original.bindings.some(b=>b.name==='RELEASE_SHARED_LIKE_SCHEDULER'&&b.type==='durable_object_namespace'));
assert.deepEqual(normalize((await cf(script+'/settings')).bindings),normalize(original.bindings));
assert.equal(original.rt.compatibility_date,plan.compatibilityDate);
assert.deepEqual(original.rt.compatibility_flags??[],plan.compatibilityFlags);
const schedules=await cf(script+'/schedules');
assert.deepEqual(await active(),before);
console.log('EXPLORE_PINNED_ACTIVE_SOURCE_AND_BINDINGS=PASS');
const staged=await cf(version+'?deploy=false',{main_module:plan.entry,compatibility_date:original.rt.compatibility_date,compatibility_flags:original.rt.compatibility_flags??[],bindings:original.bindings.map(b=>({name:b.name,type:'inherit',version_id:before.version})),modules:original.modules,annotations:{'workers/message':'Exact active source upload capability only; no traffic'}});
assert(staged.id&&staged.id!==before.version);
const candidate=await snapshot(staged.id);
assert.deepEqual(inventory(candidate.modules),inventory(original.modules));
assert.deepEqual(normalize(candidate.bindings),normalize(original.bindings));
assert.deepEqual(runtime(candidate.rt),runtime(original.rt));
assert(candidate.rt.migration_tag===undefined||candidate.rt.migration_tag===original.rt.migration_tag);
assert.deepEqual(await active(),before);
assert.deepEqual(await cf(script+'/schedules'),schedules);
console.log('EXPLORE_EXACT_INACTIVE_UPLOAD=PASS version='+staged.id+' active='+before.version+' bindings='+candidate.bindings.length);
