import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const worker = 'soridraw-explore-test';
const pinnedVersion = 'ddd2255a-75cc-4db9-8905-b47338558cb0';
const canonicalDb = '217ef5b1-5d80-4f7c-afc7-9e07eb05c06b';
const account = 'https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45';
const token = process.env.CF_TOKEN;
assert(token, 'existing read credential unavailable');

async function get(path) {
  const response = await fetch(account + path, {
    method: 'GET',
    redirect: 'error',
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
    signal: AbortSignal.timeout(20000),
  });
  assert(response.ok, 'Cloudflare Worker GET HTTP ' + response.status);
  const payload = await response.json();
  assert(payload.success === true, 'Cloudflare Worker metadata unavailable');
  return payload.result;
}

const { patchCuratedRowFence1521 } = await import('data:text/javascript;base64,' + Buffer.from("// PR #1521 — source-only row fence candidate generator. Never deploys or accesses D1.\n// Run only on separately verified immutable modules. Generated SQL requires the\n// additive curated_write_version columns; do not activate without schema/rollout approval.\n// No runtime flag or migration is supplied by this helper.\n// This helper is not a substitute for exact active module and schema verification.\n// Existing QA D1 witness: Actions 46706223156.\nexport function patchCuratedRowFence1521(entry, base) {\n  if(typeof entry!=='string'||typeof base!=='string'||!entry||!base||\n     entry.includes('curated_write_version')||base.includes('curated_write_version'))\n    throw Error('CURATED_ROW_FENCE_1521_SOURCE_INVALID_OR_ALREADY_PATCHED');\n  const combined = entry === base;\n  const changed = [];\n  const fail = message => { throw Error('CURATED_ROW_FENCE_1521_' + message); };\n  function once(body, from, to, label, expected=1) {\n    const re = typeof from === 'string' ? new RegExp(from.replace(/[.*+?^$\\{\\}()|[\\]\\\\]/g,'\\\\$&'),'g') : new RegExp(from.source,from.flags.includes('g')?from.flags:from.flags+'g');\n    const count = [...body.matchAll(re)].length;\n    if (count !== expected) fail(label + '_COUNT_' + count);\n    return body.replace(re,to);\n  }\n  function edit(source,name,fn) {\n    const start=source.indexOf('async function '+name+'(');\n    if(start<0 || source.indexOf('async function '+name+'(',start+1)>=0) fail('FUNCTION_'+name);\n    const end=source.indexOf('\\n}',start)+2;\n    if(end<start) fail('BOUNDARY_'+name);\n    const old=source.slice(start,end), next=fn(old);\n    if(next===old) fail('NO_CHANGE_'+name);\n    changed.push({name,old,next});\n    return source.slice(0,start)+next+source.slice(end);\n  }\n  const bump='curated_write_version=curated_write_version+1, ';\n  const update=(s,n,label)=>once(s,/\\bUPDATE tracks\\s+SET\\s+/g,m=>m+bump,label,n);\n  const trackUpsert=(s,label)=> {\n    // Existing rows must advance the marker; new rows retain the column default.\n    // This requires separately verifying the actual foreign-key/insert contract.\n    s=once(s,/ON CONFLICT\\(id\\) DO UPDATE SET\\s+/g,m=>m+'curated_write_version=tracks.curated_write_version+1, ',label);\n    return s;\n  };\n  // Fixed SORIDRAW wrapper. The legacy handler retains other collections' SQL.\n  entry=edit(entry,'handleCurationMutation307',s=>{\n    s=once(s,'created_at,updated_at)\\n      VALUES (?,?,?,?,0,NULL,NULL,?,?)','created_at,updated_at,curated_write_version)\\n      VALUES (?,?,?,?,0,NULL,NULL,?,?,1)','WRAPPER_INSERT');\n    s=once(s,'ON CONFLICT(collection_key,track_id) DO UPDATE SET','ON CONFLICT(collection_key,track_id) DO UPDATE SET curated_write_version=curated_picks.curated_write_version+1,','WRAPPER_UPSERT');\n    return once(s,'DELETE FROM curated_picks WHERE collection_key=? AND track_id=?','UPDATE curated_picks SET curated_write_version=-curated_write_version-1 WHERE collection_key=? AND track_id=? AND curated_write_version>=0','WRAPPER_DELETE');\n  });\n  if(combined) base=entry;\n  base=edit(base,'handleCurationWrite',s=>{\n    const tick=String.fromCharCode(96);\n    const expr = value => '$'+'{'+value+'}';\n    s=once(s,tick+'DELETE FROM curated_picks WHERE collection_key=? AND track_id=?'+tick,\n      \"(collection === 'soridraw' ? 'UPDATE curated_picks SET curated_write_version=-curated_write_version-1 WHERE collection_key=? AND track_id=? AND curated_write_version>=0' : 'DELETE FROM curated_picks WHERE collection_key=? AND track_id=?')\",'BASE_DELETE');\n    s=once(s,'created_at,updated_at)\\n    VALUES (?,?,?,?,?,?,?,?,?)','created_at,updated_at'+expr(\"collection === 'soridraw' ? ',curated_write_version' : ''\") + ')\\n    VALUES (?,?,?,?,?,?,?,?,?'+expr(\"collection === 'soridraw' ? ',1' : ''\")+')','BASE_INSERT');\n    return once(s,'ON CONFLICT(collection_key,track_id) DO UPDATE SET','ON CONFLICT(collection_key,track_id) DO UPDATE SET '+expr(\"collection === 'soridraw' ? 'curated_write_version=curated_picks.curated_write_version+1,' : ''\"),'BASE_UPSERT');\n  });\n  base=edit(base,'applyPublicationVisibilityTransition021',s=>update(s,3,'VISIBILITY_TRANSITIONS'));\n  base=edit(base,'handleMusicNotePublicationSingleWrite016',s=>trackUpsert(update(s,1,'SINGLE_VISIBILITY'),'SINGLE_UPSERT'));\n  base=edit(base,'handlePublicationR2CoreLegacy016',s=>trackUpsert(s,'LEGACY_UPSERT'));\n  base=edit(base,'handleMusicNoteVisibility047',s=>update(s,1,'NOTE_VISIBILITY'));\n  base=edit(base,'handleVisibilityR2CoreLegacy017',s=>{\n    s=update(s,1,'LIBRARY_VISIBILITY');\n    return once(s,'env.DB.prepare(\"DELETE FROM curated_picks WHERE track_id = ?\").bind(trackId)',\n      'env.DB.prepare(\"UPDATE curated_picks SET curated_write_version=-curated_write_version-1 WHERE track_id = ? AND collection_key=\\\\\\'soridraw\\\\\\' AND curated_write_version>=0\").bind(trackId),\\n      env.DB.prepare(\"DELETE FROM curated_picks WHERE track_id = ? AND collection_key<>\\\\\\'soridraw\\\\\\'\").bind(trackId)','LIBRARY_REMOVE');\n  });\n  base=edit(base,'handleMusicNotePublicationBatch048',s=>update(s,2,'BATCH_VISIBILITY'));\n  if(combined) entry=base;\n  return {entry,base,changed};\n}\n").toString('base64'));
for (const [name, pin] of [
  ['soridraw-explore-preview','46ee1e86-19a4-4ddc-966d-1f65704606ea'],
  ['soridraw-explore-test','b76770b7-eb12-44f3-b693-2fb3b8471b3c'],
  ['soridraw-explore-api','7597cf2c-02ff-44f9-83b3-24a9c1fa3e3e']]) {
  const d=await get('/workers/scripts/'+name+'/deployments');
  const versions=d?.deployments?.[0]?.versions;
  assert(versions?.length===1&&versions[0].percentage===100&&versions[0].version_id===pin, name+' active drift');
  const v=await get('/workers/workers/'+name+'/versions/'+pin+'?include=modules');
  assert.equal(v.id,pin);
  const modules=v.modules.map(m=>[m.name,Buffer.from(m.content_base64,'base64').toString('utf8')]);
  const entry=modules.filter(m=>m[1].includes('async function handleCurationMutation307('));
  const base=modules.filter(m=>m[1].includes('async function handleCurationWrite('));
  const flags=(v.resources?.bindings??[]).filter(b=>b.name.startsWith('SORIDRAW_CURATED_')).map(b=>[b.name,b.type==='plain_text'&&b.text==='1']);
  const digest=s=>createHash('sha256').update(s).digest('hex');
  const out={name,pin,entry:entry.map(x=>x[0]),base:base.map(x=>x[0]),modules:modules.map(([n,s])=>[n,digest(s)]),flags};
  if(entry.length===1&&base.length===1){
    try{const p=patchCuratedRowFence1521(entry[0][1],base[0][1]);out.patch=p.changed.map(x=>x.name);out.fingerprint=[digest(p.entry),digest(p.base)];}
    catch(e){out.patchError=e.message;}
    const s=entry[0][1];out.routeCoverage=['isDirectCuratedPublication','isDirectMusicNotePublication20261128','CURATED_SHARED_PUBLICATION_REPAIR_FAILED_466','/curated-repair-468/'].map(k=>[k,s.includes(k)]);
  }
  console.log(JSON.stringify(out));
}
