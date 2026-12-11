import {patchActiveCadence,hash,ACTIVE_SHA} from './server-active-public-like-cadence-patch.mjs';
import assert from 'node:assert/strict';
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
 const patched=patchActiveCadence(bytes);
 if(hash(patched)!=='c11c59f1520fc22a815d2e191483cfcc45166c25f76979dd295c6bae6c62427b')fail('CANDIDATE_HASH_HOLD');
 const s=bytes.toString('utf8');
 const unique=(re)=>{const m=[...s.matchAll(new RegExp(re.source,'g'))];if(m.length!==1)fail('MANIFEST_ANCHOR_HOLD');return m[0]};
 const inline=unique(/(?:var|const|let) PUBLIC_LIKE_INLINE_MAX_416\s*=\s*(\d+)\s*;/);
 const ring=unique(/(?:var|const|let) PUBLIC_LIKE_MANIFEST_RING_416\s*=\s*(\d+)\s*;/);
 const threshold=Number(inline[1]),slots=Number(ring[1]);
 if(threshold!==256||slots!==8)fail('MANIFEST_LIMIT_DRIFT_HOLD');
 const slotStart=s.indexOf('publicLikeManifestSlot416 ='),slotEnd=s.indexOf('publicLikeManifestKey416 =',slotStart);
 if(slotStart<0||slotEnd<=slotStart||slotEnd-slotStart>3000)fail('SLOT_BOUNDARY_HOLD');
 const slotSource=s.slice(slotStart,slotEnd);
 if(!/Math\.floor\(deadlineAtMs\s*\/\s*(?:6e4|60_?000)\)\s*%\s*PUBLIC_LIKE_MANIFEST_RING_416/.test(slotSource))fail('SLOT_ARITHMETIC_HOLD');
 const range=(name,next)=>{const a=s.indexOf('async function '+name+'('),b=s.indexOf('\nasync function '+next+'(',a+1);if(a<0||b<=a||b-a>30000)fail('MANIFEST_METHOD_BOUNDARY_HOLD');return s.slice(a,b)};
 const prep=range('preparePublicLikeManifest416','readPublicLikeManifest416');
 if(!/normalized\.length\s*<=\s*PUBLIC_LIKE_INLINE_MAX_416/.test(prep)||!/publicLikeManifestKey416\(slot\)/.test(prep)||!/r2\.put\(key,/.test(prep)||!/etagMatches/.test(prep)||!/prior\?\.windowId\s*===\s*windowId/.test(prep))fail('MANIFEST_WRITE_CONTRACT_HOLD');
 const readStart=s.indexOf('async function readPublicLikeManifest416('),readEnd=s.indexOf('\nfunction intersectPublicLikeManifest416(',readStart);
 if(readStart<0||readEnd<=readStart||readEnd-readStart>15000)fail('MANIFEST_READ_BOUNDARY_HOLD');
 const read=s.slice(readStart,readEnd);
 if(!/r2\.get\(publicLikeManifestKey416\(meta\.slot\)\)/.test(read)||!/payload\?\.windowId\s*!==\s*meta\.windowId/.test(read)||!/rows:\s*null/.test(read))fail('MANIFEST_READ_CONTRACT_HOLD');
 // Existing active module predicates above, not a live R2 request.
 const base=1800000000000,slot=t=>Math.floor(t/60000)%slots;
 const previous=base+5000,receipt=base+6000;
 assert.equal(slot(previous),slot(receipt+30000));
 assert.notEqual(slot(previous),slot(receipt+60000));
 // No new persistent state or lookup: next-minute floor protects against
 // a prior due window released at/before this new server receipt.
 const guarded=t=>Math.max(t+30000,(Math.floor(t/60000)+1)*60000);
 for(let t=base;t<base+120000;t+=100){
  assert.ok(guarded(t)-t>=30000&&guarded(t)-t<=60000);
  for(const prior of [t,t-1,t-30000,t-59999]){
   assert.notEqual(slot(prior),slot(guarded(t)));
  }
 }
 await active();
 console.log('ACTIVE_OVERFLOW_CONTRACT',JSON.stringify({baseVersion:id,coreHash:hash(bytes),candidateHash:hash(patched),threshold,slots,minuteSlot:true,oneSlotCas:true,exactIdentityRead:true,shortenedSameSlotCounterexample:true,guardedNextMinuteModel:true,trafficUnchanged:true}));
 console.log('HOLD: current first-window candidate can reduce overflow retention; next-minute floor model trades nominal first-click 60s for 60-90s, not chosen or deployed. No live R2 or user event.');
}
try{await main()}catch(e){const code=String(e?.message||'');console.error(/^[A-Z0-9_]+$/.test(code)?code:'UNEXPECTED_PRIVATE_HOLD');process.exitCode=1}
