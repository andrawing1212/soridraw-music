// Source-only composition: curated like-count projection on top of the ACTIVE 466 core.
//
// Active 466 (PREVIEW ee109820 / PROD 533084d3) is the "standalone" candidate
// produced by patchCuratedWriterAuthority466(bytes,{combinePreview:false}) in
// qa/lead1-liked-guard-stage.mjs: it only fixes counts when the curated snapshot is
// RECONCILED (admin curated mutation/repair). The public like window path
// (materializePublicLikeProjection416 / releaseDueCommonPublicLikeWindow448) still
// omits curated, so a settled count never reaches the curated copy by itself
// (observed curated0 vs canonical2). This composition adds, on that exact core:
//   1. curated count correction in the projection for changed tracks (prepare BEFORE
//      the canonical SELECT, one conditional PUT before releaseRows),
//   2. the same correction for tracks that need no track_stats write (NO_CHANGE /
//      settled), using the already-read plan SELECT (owner/visibility columns only),
//   3. retryable-vs-HOLD error handling and checkpoint retention of settled states,
//   4. curatedEnv466 injection at the single alarm call site.
// Pure function: input and output are private ephemeral bytes; nothing is uploaded,
// deployed or activated here. Every anchor must match exactly once or the whole
// composition HOLDs (fail closed). Regexes tolerate esbuild spacing/formatting.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

export const ACTIVE_466_CORE_PINS=Object.freeze({
 preview:'d6f0a4e66979db77cb17c344a375bd5af8dfd1787c1235b23de7500d0454f708',
 production:'5381398c2155ae9c4b160a6fbfbe31234ff9a7174d4b3af1064cc1e85fefc6c3',
});
const sha=x=>createHash('sha256').update(x).digest('hex');
const need=(ok,code)=>{if(!ok)throw Error(code)};
const count=(s,re)=>[...s.matchAll(new RegExp(re.source,re.flags.includes('g')?re.flags:re.flags+'g'))].length;
const once=(s,re,replacement,code)=>{
 need(count(s,re)===1,code);
 return s.replace(re,()=>typeof replacement==='function'?replacement(s.match(re)[0]):replacement);
};
const keep=(m,add)=>m+add;
function extractFn(s,name,code){
 const re=new RegExp('^(?:async\\s+)?function\\s+'+name+'\\s*\\(','gm');
 const found=[...s.matchAll(re)];
 need(found.length===1,code+'_ANCHOR');
 const start=found[0].index,end=s.indexOf('\n}\n',start)+2;
 need(end>start&&end-start<60000,code+'_BOUNDARY');
 return {start,end,text:s.slice(start,end)};
}
const helperSource=()=>readFileSync(new URL('./server-curated-like-count-466.mjs',import.meta.url),'utf8')
 .replace(/^export /gm,'');

const CHECKPOINT_HELPERS=`
// SORIDRAW_CURATED_LIKE_COUNT_466 checkpoint retention: settled curated members (max 40).
const CURATED_SETTLED_MAX_448 = 40;
function readCheckpointCuratedSettled448(checkpoint) {
  const out = new Map(), rows = checkpoint?.curatedSettled466;
  if (!Array.isArray(rows) || rows.length > CURATED_SETTLED_MAX_448) return out;
  for (const row of rows) {
    const trackId = String(row?.trackId || "").trim(), ownerUid = String(row?.ownerUid || "").trim();
    if (trackId && ownerUid && Number.isSafeInteger(row?.likeCount) && row.likeCount >= 0)
      out.set(trackId, { trackId, ownerUid, likeCount: row.likeCount });
  }
  return out;
}
function compactCuratedSettled448(prepared, settled) {
  if (prepared?.status !== "READY" || !(settled instanceof Map)) return [];
  return [...settled.values()].filter((row) => prepared.matched.has(row.trackId))
    .slice(0, CURATED_SETTLED_MAX_448)
    .map(({ trackId, ownerUid, likeCount }) => ({ trackId, ownerUid, likeCount }));
}
`;

const PREPARE_BEFORE_PLAN=`
    try {
      curatedPrepared466 = await serverCuratedLike466.prepareCuratedLikeCount466({ env: curatedEnv466, trackIds: originalIds });
    } catch (error) {
      curatedPrepareError466 = error;
    }
`;
// Changed window: only RETRYABLE prepare errors (transient R2, ...) abort before the D1 apply.
// A deterministic curated *_HOLD (malformed snapshot, binding/shape) must never block the
// public like-count release: it downgrades to a DEFERRED curated result (0 writes).
const CHANGED_CURATED_PREPARE=`if (curatedPrepareError466) {
      if (!serverCuratedLike466.isCuratedDerivedHold466(curatedPrepareError466)) throw curatedPrepareError466;
      curatedPrepared466 = { status: "DEFERRED", reads: 1, writes: 0, reason: String(curatedPrepareError466?.message || curatedPrepareError466).slice(0, 120) };
    }
`;
const NO_CHANGE_CURATED=`
    let curatedCount466 = { status: "OFF", reads: 0, writes: 0 };
    try {
      if (curatedPrepareError466) throw curatedPrepareError466;
      curatedCount466 = await serverCuratedLike466.applyCuratedLikeCount466(curatedPrepared466, curatedSettled466, nowMs);
    } catch (error) {
      if (!serverCuratedLike466.isCuratedDerivedHold466(error)) throw error;
      curatedCount466 = { status: "DEFERRED", reads: curatedPrepared466 ? Number(curatedPrepared466.reads || 0) : 1, writes: 0,
        reason: String(error?.message || error).slice(0, 120) };
    }
`;

export function patchCuratedLikeCount466(bytes,{environment='preview',allowUnpinned=false}={}){
 need(environment==='preview'||environment==='production','466_LIKE_ENV_HOLD');
 const inputHash=sha(bytes);
 need(allowUnpinned===true||inputHash===ACTIVE_466_CORE_PINS[environment],'466_LIKE_ACTIVE_CORE_HOLD');
 let s=Buffer.from(bytes).toString('utf8');
 need(Buffer.from(s).equals(bytes),'466_LIKE_ENCODING_HOLD');
 // Preconditions on the active standalone 466 and on an untouched like path.
 need(s.includes('canonical_like_count_466')&&s.includes('countMatchesCurated466'),'466_LIKE_AUTHORITY_PRESENT_HOLD');
 need(!s.includes('serverCuratedLike466')&&!s.includes('curatedEnv466'),'466_LIKE_ALREADY_PATCHED_HOLD');
 need(s.includes('SORIDRAW_CURATED_SHARED_V466')&&s.includes('SORIDRAW_CURATED_ALL_WRITERS_READY466'),'466_LIKE_FLAGS_HOLD');

 // --- plan: owner/visibility in the SAME select; settled public states -------------------
 const plan=extractFn(s,'planPublicLikeCountsFromMembership448','466_LIKE_PLAN');
 let p=plan.text;
 p=once(p,/const\s+changedRows\s*=\s*\[\s*\]\s*;/,m=>m+'\n  const settledPublicStates = new Map();','466_LIKE_PLAN_ROWS_HOLD');
 p=once(p,/(SELECT\s+t\.id\s+AS\s+track_id,)(\s*)(COALESCE\(\s*s\.like_count\s*,\s*0\s*\)\s+AS\s+published_like_count,)/,
  (m)=>m.replace(/^(SELECT\s+t\.id\s+AS\s+track_id,)/,'$1 t.owner_uid AS owner_uid, t.is_public AS is_public, t.status AS status,'),'466_LIKE_PLAN_SELECT_HOLD');
 p=once(p,/GROUP\s+BY\s+t\.id\s*,\s*s\.like_count/,'GROUP BY t.id, t.owner_uid, t.is_public, t.status, s.like_count','466_LIKE_PLAN_GROUP_HOLD');
 const PUSH='changedRows\\.push\\(\\s*\\{\\s*trackId\\s*,\\s*targetLikeCount\\s*,\\s*publishedLikeCount\\s*\\}\\s*\\)\\s*;?';
 p=once(p,new RegExp('if\\s*\\(\\s*publishedLikeCount\\s*!==\\s*targetLikeCount\\s*\\)\\s*(?:\\{\\s*'+PUSH+'\\s*\\}|'+PUSH+')'),
  `if (publishedLikeCount !== targetLikeCount) {
        changedRows.push({ trackId, targetLikeCount, publishedLikeCount });
      } else {
        const ownerUid466 = String(row?.owner_uid || "").trim();
        if (ownerUid466 && Number(row?.is_public) === 1 && String(row?.status || "").toLowerCase() === "published")
          settledPublicStates.set(trackId, { trackId, ownerUid: ownerUid466, likeCount: publishedLikeCount });
      }
      `,'466_LIKE_PLAN_PUSH_HOLD');
 p=once(p,/(\bchangedRows\s*,)(\s*d1ReadQueries\s*:\s*readQueries)/,(m)=>m.replace(/^(\bchangedRows\s*,)/,'$1 settledPublicStates,'),'466_LIKE_PLAN_RETURN_HOLD');

 // --- projection ----------------------------------------------------------------------
 const proj=extractFn(s,'materializePublicLikeProjection416','466_LIKE_PROJECTION');
 need(!/curat/i.test(proj.text),'466_LIKE_PROJECTION_ALREADY_CURATED_HOLD');
 need(/patchExactPublicCards416/.test(proj.text)&&/rebuildPopularPublicFeed416/.test(proj.text),'466_LIKE_PROJECTION_GRAPH_HOLD');
 let j=proj.text;
 j=once(j,/async\s+function\s+materializePublicLikeProjection416\s*\(\s*\{/,
  'async function materializePublicLikeProjection416({ curatedEnv466, curatedPrepared466, curatedSettledStates466,','466_LIKE_PROJECTION_SIGNATURE_HOLD');
 j=once(j,/const\s+canonical\s*=\s*await\s+readCanonicalPublicLikeStates416\s*\(/,
  `const curatedSettledP466 = curatedSettledStates466 instanceof Map ? curatedSettledStates466 : new Map();
  // Checkpoint-resume enters here without a release-time prepare; a deterministic curated HOLD
  // must downgrade to DEFERRED exactly like the first attempt. Retryable errors still propagate.
  let curatedPreparedP466 = curatedPrepared466 || null;
  if (!curatedPreparedP466) {
    try {
      curatedPreparedP466 = await serverCuratedLike466.prepareCuratedLikeCount466({
        env: curatedEnv466,
        trackIds: [...new Set([...(Array.isArray(trackIds) ? trackIds : []), ...curatedSettledP466.keys()])],
      });
    } catch (error) {
      if (!serverCuratedLike466.isCuratedDerivedHold466(error)) throw error;
      curatedPreparedP466 = { status: "DEFERRED", reads: 1, writes: 0, reason: String(error?.message || error).slice(0, 120) };
    }
  }
  const canonical = await readCanonicalPublicLikeStates416(`,'466_LIKE_PROJECTION_CANONICAL_HOLD');
 j=once(j,/const\s+releaseRows\s*=\s*/,
  `let curatedResult466;
  try {
    curatedResult466 = await serverCuratedLike466.applyCuratedLikeCount466(curatedPreparedP466, new Map([...curatedSettledP466, ...canonical.states]));
  } catch (error) {
    // Deterministic curated HOLD (identity/stats mismatch) is thrown before any R2 put and must
    // not block the public release; lost CAS / transient R2 / unconfirmed PUT still propagate.
    if (!serverCuratedLike466.isCuratedDerivedHold466(error)) throw error;
    curatedResult466 = { status: "DEFERRED", reads: Number(curatedPreparedP466?.reads || 0), writes: 0, reason: String(error?.message || error).slice(0, 120) };
  }
  const releaseRows = `,'466_LIKE_PROJECTION_RELEASE_ROWS_HOLD');
 j=once(j,/r2Reads\s*:\s*cards\.reads\s*\+\s*profiles\.reads\s*\+\s*latest\.reads\s*\+\s*popular\.reads/,
  m=>m+' + curatedResult466.reads','466_LIKE_PROJECTION_READS_HOLD');
 j=once(j,/r2Writes\s*:\s*cards\.writes\s*\+\s*profiles\.writes\s*\+\s*latest\.writes\s*\+\s*popular\.writes/,
  m=>m+' + curatedResult466.writes','466_LIKE_PROJECTION_WRITES_HOLD');

 // --- release ---------------------------------------------------------------------------
 const rel=extractFn(s,'releaseDueCommonPublicLikeWindow448','466_LIKE_RELEASE');
 need(!/curat/i.test(rel.text),'466_LIKE_RELEASE_ALREADY_CURATED_HOLD');
 for(const name of ['nowMs','originalIds','planRows','checkpoint','clearPublicLikeReleaseStorage416'])
  need(new RegExp('\\b'+name+'\\b').test(rel.text),'466_LIKE_RELEASE_SHAPE_HOLD');
 let r=rel.text;
 r=once(r,/async\s+function\s+releaseDueCommonPublicLikeWindow448\s*\(\s*\{/,
  m=>m+' curatedEnv466,','466_LIKE_RELEASE_SIGNATURE_HOLD');
 r=once(r,/let\s+planRows\s*=\s*\[\s*\]\s*,\s*planReads\s*=\s*0\s*,\s*planRequested\s*=\s*0\s*;/,
  m=>m+'\n  let curatedPrepared466 = null, curatedPrepareError466 = null, curatedSettled466 = new Map();','466_LIKE_RELEASE_DECL_HOLD');
 r=once(r,/planRows\s*=\s*readCheckpointRows448\s*\(\s*checkpoint\s*\)\s*;/,
  m=>m+'\n    curatedSettled466 = readCheckpointCuratedSettled448(checkpoint);','466_LIKE_RELEASE_RESTORE_HOLD');
 r=once(r,/const\s+planned\s*=\s*await\s+planPublicLikeCountsFromMembership448\s*\(\s*db\s*,\s*originalIds\s*\)\s*;/,
  m=>PREPARE_BEFORE_PLAN+'    '+m+'\n    curatedSettled466 = planned.settledPublicStates instanceof Map ? planned.settledPublicStates : new Map();','466_LIKE_RELEASE_PLAN_HOLD');
 r=once(r,/if\s*\(\s*!planned\.changedRows\.length\s*\)\s*\{/,m=>m+NO_CHANGE_CURATED,'466_LIKE_RELEASE_NOCHANGE_HOLD');
 r=once(r,/d1ReadQueries\s*:\s*planReads\s*,\s*d1Writes\s*:\s*0\s*,\s*r2Reads\s*:\s*0\s*,\s*r2Writes\s*:\s*0/,
  `curatedCount466: curatedCount466.status,
      curatedReason466: curatedCount466.reason,
      d1ReadQueries: planReads,
      d1Writes: 0,
      r2Reads: Number(curatedCount466.reads || 0),
      r2Writes: Number(curatedCount466.writes || 0)`,'466_LIKE_RELEASE_NOCHANGE_RETURN_HOLD');
 r=once(r,/planRows\s*=\s*planned\.changedRows\.map\s*\(/,
  m=>CHANGED_CURATED_PREPARE+'    '+m,'466_LIKE_RELEASE_CHANGED_HOLD');
 r=once(r,/claim\s*:\s*\{\s*rows\s*:\s*planRows\s*\}/,
  m=>m+`,
      ...compactCuratedSettled448(curatedPrepared466, curatedSettled466).length
        ? { curatedSettled466: compactCuratedSettled448(curatedPrepared466, curatedSettled466) } : {}`,'466_LIKE_RELEASE_CHECKPOINT_HOLD');
 r=once(r,/await\s+materializePublicLikeProjection416\s*\(\s*\{/,
  m=>m+' curatedEnv466, curatedSettledStates466: curatedSettled466, ...curatedPrepared466 ? { curatedPrepared466 } : {},','466_LIKE_RELEASE_PROJECTION_CALL_HOLD');

 // --- assemble (replace from the back so offsets stay valid) ------------------------------
 const edits=[[plan,p],[proj,j],[rel,r]].sort((a,b)=>b[0].start-a[0].start);
 need(new Set(edits.map(e=>e[0].start)).size===3,'466_LIKE_SPAN_HOLD');
 for(const [span,text] of edits)s=s.slice(0,span.start)+text+s.slice(span.end);
 // helper IIFE + checkpoint helpers go immediately before the projection function.
 const projAt=extractFn(s,'materializePublicLikeProjection416','466_LIKE_PROJECTION').start;
 const helperIife='const serverCuratedLike466 = (() => {\n'+helperSource()+'\nreturn { prepareCuratedLikeCount466, applyCuratedLikeCount466, isCuratedDerivedHold466 };\n})();\n'+CHECKPOINT_HELPERS+'\n';
 need(!/^\s*(?:import|export)\s/m.test(helperIife),'466_LIKE_HELPER_SCOPE_HOLD');
 s=s.slice(0,projAt)+helperIife+s.slice(projAt);
 s=once(s,/await\s+releaseDueCommonPublicLikeWindow448\s*\(\s*\{\s*db\s*:\s*this\.env\.DB\s*,/,
  m=>m.replace(/db(\s*:)/,'curatedEnv466: this.env, db$1'),'466_LIKE_ALARM_CALL_HOLD');
 need(count(s,/\bcuratedEnv466\b/)>=5&&count(s,/curatedEnv466\s*:\s*this\.env/)===1,'466_LIKE_WIRING_HOLD');
 return {bytes:Buffer.from(s),hash:sha(s),inputHash,environment,planBefore:plan.text,planAfter:p,
  projectionBefore:proj.text,projectionAfter:j,releaseBefore:rel.text,releaseAfter:r};
}
