// First PREVIEW only, using the existing durable journal and scoped API.
import {createHash} from 'node:crypto';
import {runHostingWriterCandidate} from './app738-hosting-writer-candidate.mjs';
const SITE='soridraw-preview';
const sha=x=>createHash('sha256').update(x).digest('hex');
const fail=x=>{throw Error('APP738_FIRST_PREVIEW_HOLD_'+x)};
const exact=(a,b)=>a?.site===SITE&&a.version===b?.version&&a.release===b?.release;
const contents=(a,b)=>a?.site===SITE&&a.filesSha256===b?.filesSha256&&a.configSha256===b?.configSha256;
// Physical evidence #46300028311: Firebase adds these two initialization
// resources. Preserve their exact live baseline hashes, never ignore paths or
// accept an unexpected file. The approved artifact remains byte-for-byte pinned.
const RESERVED=['/__/firebase/init.js','/__/firebase/init.json'];
const HEX=/^[a-f0-9]{64}$/;
function verifiedRows(rows,digest){
 if(!Array.isArray(rows)||!rows.length||rows.length>25000||
    rows.some(r=>!Array.isArray(r)||r.length!==2||typeof r[0]!=='string'||!r[0].startsWith('/')||!HEX.test(r[1]||''))||
    new Set(rows.map(r=>r[0])).size!==rows.length)fail('SERVING_FILE_ROWS_INVALID');
 const sorted=rows.slice().sort(([a],[b])=>a.localeCompare(b));
 if(sha(JSON.stringify(sorted))!==digest)fail('SERVING_FILE_DIGEST_INVALID');
 return sorted;
}
export function expectedPreviewServingDigest(bundle,baseline){
 const files=verifiedRows(bundle.files,bundle.filesSha256);
 const old=verifiedRows(baseline.fileRows,baseline.filesSha256);
 if(files.some(([p])=>p.startsWith('/__/')))fail('BUNDLE_RESERVED_PATH');
 const byPath=new Map(old);
 const extra=RESERVED.map(path=>{
  if(!byPath.has(path))fail('RESERVED_BASELINE_MISSING');
  return [path,byPath.get(path)];
 });
 const all=[...files,...extra].sort(([a],[b])=>a.localeCompare(b));
 if(all.length>25000)fail('SERVING_FILE_COUNT_LIMIT');
 return sha(JSON.stringify(all));
}
export async function runFirstPreviewRelease({approved,journal,api,bundle,readCurrentPreviewSha,smoke,readBaselineSmoke,smokeRestored}){
 const authority=async()=>{if(await api.assertCoordinatedPreviewAuthority()!==true)fail('COORDINATED_WRITER_UNVERIFIED');};
 await authority();
 if(bundle.evidenceSha256!==approved.digest)fail('AUTHORITY_OR_BUNDLE');
 if(typeof readBaselineSmoke!=='function'||typeof smokeRestored!=='function')fail('ROLLBACK_DOMAIN_PROOF_REQUIRED');
 const before=await api.snapshotLive(SITE,{includeFileRows:true});
 if(!exact(before,approved.before))fail('APPROVED_BASELINE_DRIFT');
 const saved=await api.snapshotVersion(before.version);
 if(saved.version!==before.version||!contents(saved,before))fail('ROLLBACK_BASELINE_UNAVAILABLE');
 const baselineSmoke=await readBaselineSmoke();
 if(!/^[a-f0-9]{64}$/.test(baselineSmoke?.indexSha||'')||typeof baselineSmoke?.version!=='string'||!baselineSmoke.version)fail('ROLLBACK_DOMAIN_BASELINE');
 if(await readCurrentPreviewSha()!==approved.source||!exact(await api.live(SITE),before))fail('SOURCE_OR_BASELINE_DRIFT');
 let initial=true;
 const pinnedJournal={read:async()=>{
  const row=await journal.read();
  if(initial){initial=false;if(row.sha!==approved.journal||row.state?.phase!=='idle')fail('APPROVED_JOURNAL_DRIFT');}
  return row;
 },compareAppend:(...args)=>journal.compareAppend(...args)};
 const req={mode:'preview',site:SITE,stageFromBundle:true,sourceSha:approved.source,filesSha256:expectedPreviewServingDigest(bundle,before),
  configSha256:before.configSha256,evidenceSha256:bundle.evidenceSha256,before:{version:before.version,release:before.release}};
 const target={site:SITE,filesSha256:req.filesSha256,configSha256:req.configSha256};
 const drill=approved.rollbackDrill===true;
 // A planned rollback drill never serves a different app or intentionally
 // fails health checks. It uses the exact already-active content and config.
 if(drill&&(!contents(before,target)||approved.baselineFiles!==before.filesSha256||
    approved.baselineConfig!==before.configSha256||
    baselineSmoke.indexSha!==bundle.indexSha||baselineSmoke.version!==bundle.version))fail('DRILL_IDENTICAL_CONTENT_REQUIRED');
 const checkBase=async()=>{await authority();if(await readCurrentPreviewSha()!==approved.source||!exact(await api.live(SITE),before))fail('SOURCE_OR_BASELINE_DRIFT');};
 return runHostingWriterCandidate({journal:pinnedJournal,request:req,guardedMutationProtocol:true,
 async execute(_req,checkpoint){
  await checkBase();await checkpoint('baseline',before);
  await checkpoint('stage-intent',{version:before.version});await checkBase();
  await authority();
  const name=await api.stagePreview(bundle,before.config),staged=await api.snapshotVersion(name);
  if(name===before.version||staged.version!==name||!contents(staged,target))fail('STAGED_CONTENT_MISMATCH');
  await checkBase();await checkpoint('release-intent',{version:name});await checkBase();
  await authority();
  const ack=await api.releasePreview(name,'APP738 preview '+approved.source);
  if(ack.version?.name!==name||!ack.name||ack.name===before.release)fail('RELEASE_ACK_UNVERIFIED');
  await checkpoint('release-ack',{version:name,release:ack.name});
  const owned={version:name,release:ack.name};
  const actual=await api.snapshotLive(SITE);
  if(!exact(actual,owned)||!contents(actual,target))fail('UNOWNED_OR_UNVERIFIED_RELEASE');
  let healthy=false;try{healthy=await smoke(bundle)===true;}catch{}
  if(!healthy||drill){
   // Only an acknowledged, still-owned exact release may be rolled back.
   const current=await api.snapshotLive(SITE),restore=await api.snapshotVersion(before.version);
   if(!exact(current,owned)||!contents(current,target)||restore.version!==before.version||!contents(restore,before))fail('ROLLBACK_FOREIGN_OR_BASELINE_DRIFT');
   await authority();
   await checkpoint('rollback-intent',{version:before.version});
   if(!exact(await api.live(SITE),owned))fail('ROLLBACK_FOREIGN_RELEASE');
   await authority();
   const rolled=await api.rollbackPreview(before.version);
   if(rolled.version?.name!==before.version||!rolled.name||[before.release,owned.release].includes(rolled.name))fail('ROLLBACK_ACK_UNVERIFIED');
   await checkpoint('rollback-ack',{version:before.version,release:rolled.name});
   const restored=await api.snapshotLive(SITE);
   if(!exact(restored,{version:before.version,release:rolled.name})||!contents(restored,before))fail('ROLLBACK_OUTCOME_UNVERIFIED');
   if(await smokeRestored(baselineSmoke)!==true)fail('ROLLBACK_DOMAIN_UNVERIFIED');
   await authority();
   const final=await api.snapshotLive(SITE);
   if(!exact(final,{version:before.version,release:rolled.name})||!contents(final,before))fail('ROLLBACK_FINAL_DRIFT');
   // Ordinary failed deployment remains pending even after safe recovery.
   // Only an explicitly planned, healthy identical-content drill can finish
   // as success, with both physical release receipts preserved in the journal.
   if(drill&&healthy)return {version:before.version,release:rolled.name};
   fail('ROLLED_BACK_REVIEW_REQUIRED');
  }
  return owned;
 },async verify(result,normalized){
  const live=await api.snapshotLive(SITE);
  if(!exact(live,result)||!contents(live,target))fail('POST_RELEASE_UNVERIFIED');
  return {...live,requestDigest:sha(JSON.stringify(normalized))};
 },async confirm(observed){await authority();const live=await api.snapshotLive(SITE);return exact(live,observed)&&contents(live,target);}
 });
}
