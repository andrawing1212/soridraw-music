// PR #1521 — source-only row fence candidate generator. Never deploys or accesses D1.
// Run only on separately verified immutable modules. Generated SQL requires the
// additive curated_write_version columns; do not activate without schema/rollout approval.
// No runtime flag or migration is supplied by this helper.
// This helper is not a substitute for exact active module and schema verification.
// Existing QA D1 witness: Actions 46706223156.
export function patchCuratedRowFence1521(entry, base) {
  if(typeof entry!=='string'||typeof base!=='string'||!entry||!base||
     entry.includes('curated_write_version')||base.includes('curated_write_version'))
    throw Error('CURATED_ROW_FENCE_1521_SOURCE_INVALID_OR_ALREADY_PATCHED');
  const combined = entry === base;
  const changed = [];
  const fail = message => { throw Error('CURATED_ROW_FENCE_1521_' + message); };
  function once(body, from, to, label, expected=1) {
    const re = typeof from === 'string' ? new RegExp(from.replace(/[.*+?^$\{\}()|[\]\\]/g,'\\$&'),'g') : new RegExp(from.source,from.flags.includes('g')?from.flags:from.flags+'g');
    const count = [...body.matchAll(re)].length;
    if (count !== expected) fail(label + '_COUNT_' + count);
    return body.replace(re,to);
  }
  function edit(source,name,fn) {
    const start=source.indexOf('async function '+name+'(');
    if(start<0 || source.indexOf('async function '+name+'(',start+1)>=0) fail('FUNCTION_'+name);
    const end=source.indexOf('\n}',start)+2;
    if(end<start) fail('BOUNDARY_'+name);
    const old=source.slice(start,end), next=fn(old);
    if(next===old) fail('NO_CHANGE_'+name);
    changed.push({name,old,next});
    return source.slice(0,start)+next+source.slice(end);
  }
  const bump='curated_write_version=curated_write_version+1, ';
  const update=(s,n,label)=>once(s,/\bUPDATE tracks\s+SET\s+/g,m=>m+bump,label,n);
  const trackUpsert=(s,label)=> {
    // Existing rows must advance the marker; new rows retain the column default.
    // This requires separately verifying the actual foreign-key/insert contract.
    s=once(s,/ON CONFLICT\(id\) DO UPDATE SET\s+/g,m=>m+'curated_write_version=tracks.curated_write_version+1, ',label);
    return s;
  };
  // Fixed SORIDRAW wrapper. The legacy handler retains other collections' SQL.
  entry=edit(entry,'handleCurationMutation307',s=>{
    s=once(s,'created_at,updated_at)\n      VALUES (?,?,?,?,0,NULL,NULL,?,?)','created_at,updated_at,curated_write_version)\n      VALUES (?,?,?,?,0,NULL,NULL,?,?,1)','WRAPPER_INSERT');
    s=once(s,'ON CONFLICT(collection_key,track_id) DO UPDATE SET','ON CONFLICT(collection_key,track_id) DO UPDATE SET curated_write_version=curated_picks.curated_write_version+1,','WRAPPER_UPSERT');
    return once(s,'DELETE FROM curated_picks WHERE collection_key=? AND track_id=?','UPDATE curated_picks SET curated_write_version=-curated_write_version-1 WHERE collection_key=? AND track_id=? AND curated_write_version>=0','WRAPPER_DELETE');
  });
  if(combined) base=entry;
  base=edit(base,'handleCurationWrite',s=>{
    const tick=String.fromCharCode(96);
    const expr = value => '$'+'{'+value+'}';
    s=once(s,tick+'DELETE FROM curated_picks WHERE collection_key=? AND track_id=?'+tick,
      "(collection === 'soridraw' ? 'UPDATE curated_picks SET curated_write_version=-curated_write_version-1 WHERE collection_key=? AND track_id=? AND curated_write_version>=0' : 'DELETE FROM curated_picks WHERE collection_key=? AND track_id=?')",'BASE_DELETE');
    s=once(s,'created_at,updated_at)\n    VALUES (?,?,?,?,?,?,?,?,?)','created_at,updated_at'+expr("collection === 'soridraw' ? ',curated_write_version' : ''") + ')\n    VALUES (?,?,?,?,?,?,?,?,?'+expr("collection === 'soridraw' ? ',1' : ''")+')','BASE_INSERT');
    return once(s,'ON CONFLICT(collection_key,track_id) DO UPDATE SET','ON CONFLICT(collection_key,track_id) DO UPDATE SET '+expr("collection === 'soridraw' ? 'curated_write_version=curated_picks.curated_write_version+1,' : ''"),'BASE_UPSERT');
  });
  base=edit(base,'applyPublicationVisibilityTransition021',s=>update(s,3,'VISIBILITY_TRANSITIONS'));
  base=edit(base,'handleMusicNotePublicationSingleWrite016',s=>trackUpsert(update(s,1,'SINGLE_VISIBILITY'),'SINGLE_UPSERT'));
  base=edit(base,'handlePublicationR2CoreLegacy016',s=>trackUpsert(s,'LEGACY_UPSERT'));
  base=edit(base,'handleMusicNoteVisibility047',s=>update(s,1,'NOTE_VISIBILITY'));
  base=edit(base,'handleVisibilityR2CoreLegacy017',s=>{
    s=update(s,1,'LIBRARY_VISIBILITY');
    return once(s,'env.DB.prepare("DELETE FROM curated_picks WHERE track_id = ?").bind(trackId)',
      'env.DB.prepare("UPDATE curated_picks SET curated_write_version=-curated_write_version-1 WHERE track_id = ? AND collection_key=\\\'soridraw\\\' AND curated_write_version>=0").bind(trackId),\n      env.DB.prepare("DELETE FROM curated_picks WHERE track_id = ? AND collection_key<>\\\'soridraw\\\'").bind(trackId)','LIBRARY_REMOVE');
  });
  base=edit(base,'handleMusicNotePublicationBatch048',s=>update(s,2,'BATCH_VISIBILITY'));
  if(combined) entry=base;
  return {entry,base,changed};
}
