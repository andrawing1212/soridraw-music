// APP511 Cloudflare read ports. No mutations, no authority claims, no CLI.
import {createHash} from 'node:crypto';
function createCloudflareObservation511({request,sha256,decodeModule}){
 const fail=()=>{throw Error('APP511_CF_OBSERVATION_HOLD')};
 const check=x=>{if(!x)fail()};
 const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
 const names=['soridraw-explore-preview','soridraw-explore-api'];
 const script=n=>{check(names.includes(n));return '/scripts/'+n};
 const unique=rows=>{check(Array.isArray(rows)&&rows.every(x=>typeof x?.name==='string'&&x.name)&&new Set(rows.map(x=>x.name)).size===rows.length);return rows};
 async function active(n){const x=await request(script(n)+'/deployments?per_page=1');const d=x?.deployments?.[0];check(uuid(d?.id)&&Array.isArray(d.versions)&&d.versions.length===1&&d.versions[0].percentage===100&&uuid(d.versions[0].version_id));return {version:d.versions[0].version_id,deployment:d.id}}
 async function observeVersion(n,id){
  const s=script(n);check(uuid(id));
  const [m,b,c]=await Promise.all([request(s+'/versions/'+id),request('/workers/'+n+'/versions/'+id+'?include=modules'),request(s+'/schedules')]);
  check(m?.id===id&&b?.id===id);
  const runtime=m.resources?.script_runtime;check(typeof runtime?.compatibility_date==='string');
  const bindings=unique(m.resources?.bindings).map(row=>{
   const x={...row};if(x.type==='plain_text'&&x.value!==undefined){check(x.text===undefined||x.text===x.value);x.text=x.value;delete x.value}
   if(x.type==='d1'){const ids=[x.id,x.database_id,x.uuid].filter(v=>v!==undefined);check(ids.length&&ids.every(v=>v===ids[0]));x.id=ids[0];delete x.database_id;delete x.uuid}
   if(x.type==='secret_text'){check(Object.keys(x).every(k=>['name','type'].includes(k)))}
   return x
  });
  const modules=unique(b.modules);check(modules.length>0);
  const hashes=await Promise.all(modules.map(async x=>{check(typeof x.content_base64==='string'&&x.content_base64.length>0);const hash=await sha256(decodeModule(x.content_base64));check(/^[a-f0-9]{64}$/.test(hash));return {name:x.name,sha256:hash}}));
  const rows=Array.isArray(c)?c:c?.schedules;check(Array.isArray(rows)&&rows.every(x=>typeof x?.cron==='string'&&x.cron)&&new Set(rows.map(x=>x.cron)).size===rows.length);
  return {version:id,modules:hashes,bindings,runtime,schedules:rows.map(x=>x.cron).sort()}
 }
 async function observeLive(n){const before=await active(n);const snap=await observeVersion(n,before.version);const after=await active(n);check(before.version===after.version&&before.deployment===after.deployment);return {...snap,...before}}
 return {observeLive,observeVersion}
}
export {createCloudflareObservation511};
export function cloudflareObservationPorts511({accountId,token,fetchImpl=fetch}) {
 if(!/^[a-f0-9]{32}$/.test(accountId)||typeof token!=='string'||!token||/\s|\\/.test(token))throw Error('APP511_CF_AUTH_HOLD');
 const root='https://api.cloudflare.com/client/v4/accounts/'+accountId+'/workers';
 return createCloudflareObservation511({request:async path=>{
  const res=await fetchImpl(root+path,{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(45000)});
  const body=await res.json();if(!res.ok||body.success!==true)throw Error('APP511_CF_GET_HOLD_'+res.status);
  return body.result;
 },sha256:bytes=>createHash('sha256').update(bytes).digest('hex'),decodeModule:s=>{const b=Buffer.from(s,'base64');if(!b.length||b.toString('base64')!==s)throw Error('APP511_CF_MODULE_ENCODING_HOLD');return b}});
}
