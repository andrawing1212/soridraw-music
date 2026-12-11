// Source-only 466 external writer count authority. Use the existing bounded
// canonical curated SELECT and its existing post-CAS confirmation. Do not
// trust cached track detail for likeCount, or change membership/order/version.
import {createHash} from 'node:crypto';
import {patchCombinedPublicLike448} from './server-448-combined-curated-retry-composition.mjs';
const hash=x=>createHash('sha256').update(x).digest('hex');
const need=(ok,code)=>{if(!ok)throw Error(code)};
function extract(s,name){
 const anchor='function '+name+'(';
 need(s.split(anchor).length===2,'466_AUTH_FN_ANCHOR_HOLD');
 let i=s.indexOf(anchor);if(s.slice(i-6,i)==='async ')i-=6;
 const end=s.indexOf('\n}\n',i)+2;
 need(end>i&&end-i<30000,'466_AUTH_FN_BOUNDARY_HOLD');
 return s.slice(i,end);
}
const once=(s,re,replacement,code)=>{
 need([...s.matchAll(new RegExp(re.source,'g'))].length===1,code);
 return s.replace(re,replacement);
};
export function patchCuratedWriterAuthority466(bytes,{environment='preview',combinePreview=true}={}){
 const base=hash(bytes),original=Buffer.from(bytes).toString('utf8');
 need((environment==='preview'&&base==='0aa1931f59e7a7182d2b3ed49f546e00172cdad2c0213361c32b013bd366331f')||
      (environment==='production'&&base==='1d2030c568778638f107098fb22091b6b8568707c93bce40e7c7b7f1f384b61f'),'466_AUTH_CORE_HOLD');
 const combined=environment==='preview'&&combinePreview?patchCombinedPublicLike448(bytes):null;
 if(combined)need(combined.hash==='8888035f64f00cf9e2f27d8732c4a179c08fd6b1752a153f12610ab3bc686ce3','466_AUTH_COMBINED_HOLD');
 let s=combined?combined.bytes.toString('utf8'):original;
 const read=extract(s,'readCanonicalCurated466'),matches=extract(s,'matchesCanonicalCurated466'),build=extract(s,'buildSnapshot466'),reconcile=extract(s,'reconcileCuratedShared466');
 need(reconcile.includes('matchesCanonicalCurated466(confirmedRows, after.snapshot)')&&reconcile.includes('readRows()'),'466_AUTH_EXISTING_CONFIRM_HOLD');
 const statusAnchor=/\bSELECT\s+(?=cp\.)/gi,joinAnchor=/\bLEFT\s+JOIN\s+tracks\s+(?:AS\s+)?t\s+ON\s+t\.id\s*=\s*cp\.track_id\b/gi;
 const selectShape={statusCount:[...read.matchAll(statusAnchor)].length,joinCount:[...read.matchAll(joinAnchor)].length,curatedTable:/\bFROM\s+curated_picks\s+(?:AS\s+)?cp\b/i.test(read),existingStats:/\btrack_stats\b/i.test(read),bounded:/\bLIMIT\s+40\b/i.test(read)};
 console.log('CURATED_AUTHORITY_SELECT_SHAPE',JSON.stringify({environment,...selectShape}));
 need(selectShape.statusCount===1&&selectShape.joinCount===1&&selectShape.curatedTable&&!selectShape.existingStats&&selectShape.bounded,'466_AUTH_SELECT_HOLD');
 let nextRead=read.replace(statusAnchor,m=>m+'COALESCE(s.like_count,0) AS canonical_like_count_466,').replace(joinAnchor,m=>m+' LEFT JOIN track_stats s ON s.track_id=t.id');
 const countHelper=`function canonicalLikeCount466(row){
 const n=row?.canonical_like_count_466;
 if(!Number.isSafeInteger(n)||n<0)throw Error('466_AUTH_COUNT_HOLD');
 return n;
}
function countMatchesCurated466(rows,items){
 const byId=new Map(rows.map(row=>[String(row.track_id||'').trim(),row]));
 return items.every(item=>{
   const track=item?.track,row=byId.get(String(track?.id||'').trim());
   if(!row)return false;
   const n=canonicalLikeCount466(row);
   return track.likeCount===n&&(!track.stats||track.stats.likeCount===n);
 });
}
function withCanonicalCuratedCount466(track,row){
 const n=canonicalLikeCount466(row);
 if(track.stats!==undefined&&(track.stats===null||typeof track.stats!=='object'||Array.isArray(track.stats)))
   throw Error('466_AUTH_STATS_HOLD');
 if(track.likeCount===n&&(!track.stats||track.stats.likeCount===n))return track;
 return {...track,likeCount:n,...(track.stats?{stats:{...track.stats,likeCount:n}}:{})};
}`;
 let nextMatches=once(matches,/JSON\.stringify\(canonicalCuratedRowVersions466\(rows\)\)\s*===\s*JSON\.stringify\(snapshot\.rowVersions\)/,
   '$& && countMatchesCurated466(rows,payloadItems)','466_AUTH_MATCHES_HOLD');
 // Do not guess the bundled local item construction. Preserve the exact
 // function, including metadata/reuse/visibility logic, then normalize only
 // the count fields of its returned visible tracks.
 const buildCalls=[...s.matchAll(/\bbuildSnapshot466\s*\(/g)].length-1;
 const buildShape={environment,buildCalls,hasPayload:build.includes('payload:'),hasItems:build.includes('items'),async:build.startsWith('async function'),hasMatchItems:/\b(?:const|let|var)\s+payloadItems\s*=/.test(matches)};
 console.log('CURATED_AUTHORITY_BUILD_SHAPE',JSON.stringify(buildShape));
 need(buildCalls===1&&buildShape.hasPayload&&buildShape.hasItems&&buildShape.async&&buildShape.hasMatchItems&&!s.includes('buildSnapshotCountBase466'),'466_AUTH_BUILD_BOUNDARY_HOLD');
 let nextBuild=build.replace('async function buildSnapshot466(','async function buildSnapshotCountBase466(')+`\nasync function buildSnapshot466(rows,...args){
 const next=await buildSnapshotCountBase466(rows,...args);
 const items=next?.payload?.data?.items;
 if(!Array.isArray(items)||items.length>40)throw Error('466_AUTH_OUTPUT_HOLD');
 const byId=new Map(rows.map(row=>[String(row.track_id||'').trim(),row]));
 const visible=items.map(item=>{
   const row=byId.get(String(item?.track?.id||'').trim());
   if(!row||Number(row.is_public)!==1||String(row.status||'').toLowerCase()!=='published')throw Error('466_AUTH_OUTPUT_ID_HOLD');
   return {...item,track:withCanonicalCuratedCount466(item.track,row)};
 });
 return {...next,payload:{...next.payload,data:{...next.payload.data,items:visible}}};
}`;
 // Preserve all existing detail resolution, flags, CAS, bounded read and
 // post-commit reread. A matching membership with outdated counts no longer
 // exits the reconcile path as unchanged.
 for(const [before,after] of [[read,nextRead],[matches,countHelper+'\n'+nextMatches],[build,nextBuild]]){
   need(s.split(before).length===2,'466_AUTH_REPLACE_HOLD');s=s.replace(before,after);
 }
 return {bytes:Buffer.from(s),hash:hash(s),environment,read:nextRead,matches:nextMatches,build:nextBuild,reconcile,helper:countHelper};
}
