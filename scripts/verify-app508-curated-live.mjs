import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const fingerprint = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const sites = [
  ['preview','https://soridraw-explore-preview.andrawing1212.workers.dev','https://preview.soridraw.com'],
  ['production','https://soridraw-explore-api.andrawing1212.workers.dev','https://soridraw.com'],
];
async function read(site,path) {
  const response=await fetch(site[1]+path,{headers:{Accept:'application/json',Origin:site[2]},signal:AbortSignal.timeout(15000)});
  assert(response.ok,site[0]+' HTTP '+response.status);
  const payload=await response.json();
  assert(payload?.ok===true,site[0]+' invalid payload');
  const writes=response.headers.get('x-soridraw-d1-write');
  const a=response.headers.get('x-soridraw-r2-a');
  assert(writes===null||Number(writes)===0,site[0]+' unexpected D1 write');
  return {data:payload.data,headers:response.headers,reportedA:a};
}
const snapshots=[];
for(const site of sites){
  const rev=await read(site,'/v1/curated-revision?collection=soridraw');
  const revision=String(rev.data?.revision||'');
  // Never request a body when the already-published snapshot is missing.
  assert(rev.data?.exists===true&&revision,site[0]+' no existing snapshot; no bootstrap');
  const body=await read(site,'/v1/curated?collection=soridraw&limit=20');
  const rows=body.data?.items;
  assert(Array.isArray(rows)&&rows.length<=20,site[0]+' invalid list');
  const ids=rows.map(x=>String(x?.track?.id||''));
  assert(ids.every(Boolean)&&new Set(ids).size===ids.length,site[0]+' invalid identity');
  const bodyRevision=String(body.headers.get('x-soridraw-curated-revision')||body.data?.revision||'');
  assert.equal(bodyRevision,revision,site[0]+' revision changed or unavailable');
  const result={site:site[0],count:ids.length,revision:fingerprint(revision),membership:fingerprint(ids),titles:fingerprint(rows.map(x=>[x?.track?.id,x?.track?.title]))};
  snapshots.push(result);console.log(JSON.stringify(result));
}
console.log('CURATED_LIVE_PARITY='+ (snapshots[0].revision===snapshots[1].revision&&snapshots[0].membership===snapshots[1].membership&&snapshots[0].titles===snapshots[1].titles?'MATCH':'DRIFT'));
