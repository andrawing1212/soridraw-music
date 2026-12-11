import {hash,ACTIVE_SHA} from './server-active-public-like-cadence-patch.mjs';
import {patchGuardedActiveCadence} from './server-active-public-like-cadence-guarded.mjs';
import {writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
const root='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers/';
const token=process.env.CLOUDFLARE_API_TOKEN;
const name='soridraw-explore-preview',id='8e3295fe-a71d-4896-b1ae-d19d329da232';
const fail=x=>{throw Error(x)};
async function get(path){const r=await fetch(root+path,{method:'GET',headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(30000)});const j=await r.json().catch(()=>null);if(!r.ok||!j?.success)fail('READ_HOLD_'+r.status);return j.result}
async function active(){const a=(await get('scripts/'+name+'/deployments?per_page=1'))?.deployments?.[0]?.versions;if(a?.length!==1||a[0].version_id!==id||a[0].percentage!==100)fail('ACTIVE_DRIFT_HOLD')}
async function main(){
 if(!token)fail('EXISTING_CREDENTIAL_UNAVAILABLE');
 await active();
 const v=await get('workers/'+name+'/versions/'+id+'?include=modules'),mods=v?.modules||[];
 if(mods.length!==16||new Set(mods.map(m=>m.name)).size!==16)fail('MODULE_GRAPH_HOLD');
 const core=mods.find(m=>m.name==='preview-entry.mjs');
 if(!core?.content_base64)fail('CORE_MISSING_HOLD');
 const bytes=Buffer.from(core.content_base64,'base64');
 if(hash(bytes)!==ACTIVE_SHA)fail('ACTIVE_CORE_HASH_HOLD');
 const patched=patchGuardedActiveCadence(bytes);
 const d=mkdtempSync(join(tmpdir(),'cadence-private-'));
 try{
  const path=join(d,'candidate.mjs');writeFileSync(path,patched,{mode:0o600});
  const syntax=spawnSync(process.execPath,['--check',path],{stdio:'ignore'});
  if(syntax.status!==0)fail('CANDIDATE_SYNTAX_HOLD');
  await active();
  console.log('EXACT_GUARDED_CANDIDATE',JSON.stringify({baseVersion:id,baseHash:hash(bytes),candidateHash:hash(patched),moduleCount:mods.length,changedModuleCount:1,deltaBytes:patched.length-bytes.length,syntax:'PASS',trafficUnchanged:true}));
  console.log('PRIVATE_EPHEMERAL_ONLY: no raw source, artifact, upload, config write, or deploy; guarded alternative only; actual runtime/cost HOLD');
 }finally{rmSync(d,{recursive:true,force:true})}
}
try{await main()}catch(e){const code=String(e?.message||'');console.error(/^[A-Z0-9_]+$/.test(code)?code:'UNEXPECTED_PRIVATE_HOLD');process.exitCode=1}
