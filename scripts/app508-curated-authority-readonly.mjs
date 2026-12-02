// Exact active PREVIEW core only; no cloud writes. Preserve all other modules,
 // SQL fences, existing binding aliases, schedules, and TEST/PRODUCTION.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

import {spawnSync} from 'node:child_process';
const hash=s=>createHash('sha256').update(s).digest('hex');
export const activePreviewSignalBase1526=Object.freeze({
 version:'f9d0076b-e3b6-4743-b06f-a6ac4aa4f473',
 module:'preview-entry.mjs',
 sha256:'1a04794f666e524734f548ec153c062401bfbd4024ff9dbb45fab036b40c41f4',
});
function exact(source,pattern,replacement){
 const matches=[...source.matchAll(pattern)];assert.equal(matches.length,1,'APP1526 anchor '+pattern.source);
 return source.replace(pattern,replacement);
}
export function buildActivePreviewSignal1526(source){
 assert.equal(hash(source),activePreviewSignalBase1526.sha256,'APP1526 active core drift');
 const helper="// APP1526: the existing PREVIEW APP468 journal is the sole publisher.\n// A settled R2 projection and its durable outbox are distinct from delivery.\n// No page visit, idle timer, D1 mutation or new queue is introduced here.\nconst CURATED_SIGNAL_STATE_1526 = 'curated-revision-signal-1526';\nconst CURATED_TICKETS_1526 = 'curated-projection-repair-468';\nconst CURATED_ENDPOINT_1526 = 'https://asia-northeast3-soridraw-app-866a5.cloudfunctions.net/publicationRelease431Candidate';\nconst CURATED_DOMAIN_1526 = 'soridraw-curated-revision-v1\\n';\nconst digestHex1526 = bytes => Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2,'0')).join('');\nconst revision1526 = value => String(value || '').trim().replace(/^\"|\"$/g,'');\nconst validRevision1526 = value => /^[a-f0-9]{32}(?:-[0-9]+)?$/.test(value);\nfunction curatedSignalEnabled1526(env) {\n  return env?.SORIDRAW_ENVIRONMENT === 'preview' &&\n    String(env?.SORIDRAW_CURATED_SIGNAL_1526 || '') === '1' &&\n    String(env?.SORIDRAW_CURATED_SHARED_V466 || '') === '1' &&\n    String(env?.SORIDRAW_CURATED_ALL_WRITERS_READY466 || '') === '1';\n}\nasync function curatedFingerprint1526(items) {\n  if (!Array.isArray(items) || items.length > 40) throw Error('CURATED_SIGNAL_ITEMS_1526');\n  const rows = items.slice(0,20).map(item => {\n    const track = item?.track ?? item;\n    if (typeof track?.id !== 'string' || !track.id || typeof track.title !== 'string')\n      throw Error('CURATED_SIGNAL_CARD_1526');\n    return [track.id,track.title];\n  });\n  return digestHex1526(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(rows))));\n}\n// Caller already holds the existing journal transaction. Preserve all other\n// reservations; ACK is now projection-ready, not notification-delivered.\nasync function markCuratedProjectionReady1526(tx,generation,now=Date.now()) {\n  const state=await tx.get(CURATED_TICKETS_1526);\n  const ticket=state?.tickets?.find(x=>x.generation===generation);\n  if(!ticket)return {acknowledged:false,missing:true};\n  if(!ticket.projectionVerified || !ticket.confirmedAt){\n    const tickets=state.tickets.map(x=>x.generation===generation\n      ? {...x,confirmedAt:x.confirmedAt||now,projectionVerified:true}:x);\n    await tx.put(CURATED_TICKETS_1526,{...state,tickets});\n  }\n  return {acknowledged:true,projectionReady:true};\n}\nfunction unresolvedCuratedTracks1526(eligible) {\n  if(!Array.isArray(eligible))throw Error('CURATED_SIGNAL_TICKETS_1526');\n  return [...new Set(eligible.filter(x=>x.projectionVerified!==true).flatMap(x=>x.trackIds||[]))];\n}\nconst validSignal1526 = value => value && Number.isSafeInteger(value.observedAt) &&\n  value.observedAt>0 && validRevision1526(value.revision) && /^[a-f0-9]{64}$/.test(value.fingerprint);\n// Same durable state is retained across crashes and response loss. A newer\n// projection supersedes uncertain delivery with a strictly newer version.\nasync function deliverCuratedProjection1526(storage,env,result,eligible,\n  {now=()=>Date.now(),send=fetch}={}) {\n  if(result?.ok!==true)return result;\n  const revision=revision1526(result.object?.etag||result.object?.httpEtag);\n  if(result.snapshot?.schemaVersion!==466||!validRevision1526(revision))\n    throw Error('CURATED_SIGNAL_UNVERIFIED_PROJECTION_1526');\n  const fingerprint=await curatedFingerprint1526(result.snapshot.payload?.data?.items);\n  const generations=new Set(eligible.map(x=>x.generation));\n  const claim=await storage.transaction(async tx=>{\n    const state=await tx.get(CURATED_TICKETS_1526);\n    if(!state?.tickets?.some(x=>generations.has(x.generation)))return null;\n    const tickets=state.tickets.map(x=>generations.has(x.generation)&&x.projectionVerified!==true\n      ? {...x,projectionVerified:true}:x);\n    if(tickets.some((x,i)=>x!==state.tickets[i]))\n      await tx.put(CURATED_TICKETS_1526,{...state,tickets});\n    const outbox=await tx.get(CURATED_SIGNAL_STATE_1526)||{};\n    if((outbox.pending&&!validSignal1526(outbox.pending))||(outbox.last&&!validSignal1526(outbox.last)))\n      throw Error('CURATED_SIGNAL_OUTBOX_CORRUPT_1526');\n    if(outbox.pending?.fingerprint===fingerprint)return outbox.pending;\n    if(!outbox.pending&&outbox.last?.fingerprint===fingerprint)return null;\n    const observedAt=Math.max(now(),(outbox.pending?.observedAt||0)+1,(outbox.last?.observedAt||0)+1);\n    const pending={revision,fingerprint,observedAt};\n    if(!validSignal1526(pending))throw Error('CURATED_SIGNAL_VERSION_1526');\n    await tx.put(CURATED_SIGNAL_STATE_1526,{...outbox,pending});\n    return pending;\n  });\n  if(!claim)return result;\n  const secret=env?.SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET;\n  if(env?.SORIDRAW_PUBLICATION_RELEASE431_ENDPOINT!==CURATED_ENDPOINT_1526||\n      typeof secret!=='string'||secret.length<32)throw Error('CURATED_SIGNAL_BINDING_1526');\n  // observedAt is the persisted publication order, not the retry arrival time.\n  const raw=JSON.stringify({...claim,signedAt:now()});\n  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),\n    {name:'HMAC',hash:'SHA-256'},false,['sign']);\n  const signature=digestHex1526(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(CURATED_DOMAIN_1526+raw)));\n  const response=await send(CURATED_ENDPOINT_1526,{\n    method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),\n    headers:{'Content-Type':'application/json','X-Soridraw-Curated-Revision-Signature':signature},body:raw,\n  });\n  const ack=await response.json().catch(()=>null);\n  if(!response.ok||ack?.ok!==true||ack?.data?.stale!==false||\n      typeof ack?.data?.changed!=='boolean')throw Error('CURATED_SIGNAL_DELIVERY_PENDING_1526');\n  await storage.transaction(async tx=>{\n    const outbox=await tx.get(CURATED_SIGNAL_STATE_1526);\n    if(outbox?.pending?.observedAt!==claim.observedAt ||\n      outbox.pending.revision!==claim.revision || outbox.pending.fingerprint!==claim.fingerprint)\n      throw Error('CURATED_SIGNAL_DELIVERY_SUPERSEDED_1526');\n    await tx.put(CURATED_SIGNAL_STATE_1526,{last:claim,pending:null});\n  });\n  return result;\n}\n";
 let out=exact(source,/const result = await reconcile\(eligibleIds\);/g,
   'const result = await reconcile(eligibleIds, eligible);');
 const start=out.indexOf('  async runCuratedRepair468() {'),end=out.indexOf('\n  async runAggregate194()',start);
 assert(start>=0&&end>start,'APP1526 alarm boundary');
 let alarm=out.slice(start,end);
 alarm=exact(alarm,/const result = await drainCuratedRepair468\(/g,
   'const publishSignal1526 = curatedSignalEnabled1526(this.env);\n    const result = await drainCuratedRepair468(');
 alarm=exact(alarm,/async \(trackIds\) => \{/g,'async (trackIds, eligible1526) => {');
 // Both live readers are v466. Avoid a new legacy PRODUCTION cache rebuild
 // for each successful notification; OFF/rollback keeps the old repair path.
 alarm=exact(alarm,/if \(this\.env\?\.SORIDRAW_ENVIRONMENT === ["']preview["']\) \{/g,
   'if (this.env?.SORIDRAW_ENVIRONMENT === "preview" && !publishSignal1526) {');
 alarm=exact(alarm,/return reconcileCuratedShared466\(/g,'const projection1526 = await reconcileCuratedShared466(');
 alarm=exact(alarm,/\{ forceTrackIds: trackIds \},?\s*\);/g,
   '{ forceTrackIds: publishSignal1526 ? unresolvedCuratedTracks1526(eligible1526) : trackIds });\n        return publishSignal1526 ? deliverCuratedProjection1526(this.ctx.storage,this.env,projection1526,eligible1526) : projection1526;');
 out=out.slice(0,start)+alarm+out.slice(end);
 out=exact(out,/const result = await this\.ctx\.storage\.transaction\(\(tx\) =>\s*acknowledgeCuratedRepair468\(tx, Number\(body\?\.generation \|\| 0\)\)\);/g,
   'const signal1526 = curatedSignalEnabled1526(this.env);\n          const result = await this.ctx.storage.transaction((tx) => signal1526 ? markCuratedProjectionReady1526(tx, Number(body?.generation || 0)) : acknowledgeCuratedRepair468(tx, Number(body?.generation || 0)));\n          if (result.projectionReady) await armCuratedRepairAlarm468(this.ctx.storage, Date.now() + CURATED_REPAIR_WAKE_MS_468);');
 out=helper+'\n'+out;
 const syntax=spawnSync(process.execPath,['--input-type=module','--check'],{input:out,encoding:'utf8',maxBuffer:4096});assert.equal(syntax.status,0,String(syntax.stderr).slice(0,600));
 return {source:out,sha256:hash(out)};
}

const token=process.env.CF_TOKEN;
assert(token&&process.env.GITHUB_ACTIONS==='true'&&process.env.GITHUB_RUN_ATTEMPT==='1');
const root='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers';
async function get(path){
 const r=await fetch(root+path,{headers:{Authorization:'Bearer '+token,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(15000)});
 const j=await r.json();assert(r.ok&&j.success===true,'read-only GET '+r.status);return j.result;
}
const worker='soridraw-explore-preview';
const pin=activePreviewSignalBase1526;
const deployment=await get('/scripts/'+worker+'/deployments?per_page=1');
assert.deepEqual(deployment.deployments[0].versions.map(x=>[x.version_id,Number(x.percentage)]),[[pin.version,100]]);
const [meta,bundle]=await Promise.all([get('/scripts/'+worker+'/versions/'+pin.version),get('/workers/'+worker+'/versions/'+pin.version+'?include=modules')]);
assert.equal(meta.id,pin.version);assert.equal(bundle.id,pin.version);
const bs=meta.resources.bindings;
const binding=name=>bs.find(x=>x.name===name);
for(const name of ['SORIDRAW_CURATED_SHARED_V466','SORIDRAW_CURATED_ALL_WRITERS_READY466'])
 assert.equal(binding(name)?.text??binding(name)?.value,'1');
assert.equal(binding('SORIDRAW_PUBLICATION_RELEASE431_ENDPOINT')?.text??binding('SORIDRAW_PUBLICATION_RELEASE431_ENDPOINT')?.value,
 'https://asia-northeast3-soridraw-app-866a5.cloudfunctions.net/publicationRelease431Candidate');
assert.equal(binding('SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET')?.type,'secret_text');
assert.equal(binding('PROFILE_MEDIA')?.bucket_name,'soridraw-profile-media');
assert.equal(binding('SORIDRAW_CURATED_SIGNAL_1526'),undefined);
const core=bundle.modules.filter(x=>x.name===pin.module);assert.equal(core.length,1);
const source=Buffer.from(core[0].content_base64,'base64').toString('utf8');
// Bundling may rename local variables; inspect only exact scoped source.
for(const name of ['async function drainCuratedRepair468','async runCuratedRepair468()','/curated-repair-468/ack']){
 const i=source.indexOf(name);
 assert(i>=0,name+' not found');
 const snippet=source.slice(i,i+(name.includes('/ack')?700:3500));
 console.log('APP1526_ACTIVE_ANCHORS='+JSON.stringify({name,snippet}));
}
const candidate=buildActivePreviewSignal1526(source);
assert.notEqual(candidate.sha256,pin.sha256);
console.log('APP1526_EXACT_ACTIVE_CORE_PATCH='+JSON.stringify({version:pin.version,old:pin.sha256,candidate:candidate.sha256,unchangedCompanions:bundle.modules.length-1,bindings:'verified existing; no change'}));
console.log('APP1526_READ_ONLY_BUILD_NO_CLOUD_MUTATION=PASS');
