// Exact immutable core composition. All DB/R2/detail ports are synthetic.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {patchCuratedWriterAuthority466} from './server-466-canonical-writer-count-authority.mjs';
const token=process.env.CLOUDFLARE_API_TOKEN;
assert(token,'AUTH_HOLD');
const root='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers/workers/';
const targets=[['preview','soridraw-explore-preview','8e3295fe-a71d-4896-b1ae-d19d329da232','preview-entry.mjs'],['production','soridraw-explore-api','aa4468a9-c7e2-42bd-b557-c7864f71ad62','production-main.mjs']];
const sha=x=>createHash('sha256').update(x).digest('hex');
const COLLECTION='soridraw',CURATED_SHARED_KEY_466='internal/explore/shared-curated-v466/soridraw-40.json',CURATED_SHARED_MAX_466=40;
const ids=rows=>rows.map(r=>String(r.track_id||'').trim()).filter(Boolean);
const versions=rows=>rows.map(r=>[String(r.track_id||'').trim(),Number(r.updated_at||0),String(r.curator_role||''),Number(r.sort_order||0),r.starts_at??null,r.ends_at??null]);
const visible=rows=>ids(rows.filter(r=>Number(r.is_public)===1&&String(r.status||'').toLowerCase()==='published'));
const row=(count)=>({title:'retain title',track_title:'retain title',canonical_title:'retain title',track_id:'synthetic-a',curator_uid:'curator',curator_role:'admin',sort_order:1,starts_at:null,ends_at:null,updated_at:5,is_public:1,status:'published',canonical_like_count_466:count});
const track=count=>({id:'synthetic-a',ownerUid:'owner',title:'retain title',likeCount:count,stats:{likeCount:count,playCount:11}});
const snapshot=count=>({schemaVersion:466,collection:COLLECTION,memberIds:['synthetic-a'],rowVersions:versions([row(count)]),payload:{ok:true,data:{collection:COLLECTION,items:[{track:track(count),curation:{curatorUid:'curator',curatorRole:'admin',sortOrder:1,startsAt:null,endsAt:null}}]}},updatedAt:1});
for(const [environment,worker,version,moduleName] of targets){
 const response=await fetch(root+worker+'/versions/'+version+'?include=modules',{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(30000)});
 const result=await response.json();assert(response.ok&&result.success===true,'IMMUTABLE_READ_HOLD');
 const module=result.result.modules.find(x=>x.name===moduleName);assert(module?.content_base64,'MODULE_HOLD');
 const bytes=Buffer.from(module.content_base64,'base64'),candidate=patchCuratedWriterAuthority466(bytes,{environment});
 const dir=mkdtempSync(join(tmpdir(),'curated-authority-'));
 try{const p=join(dir,'candidate.mjs');writeFileSync(p,candidate.bytes,{mode:0o600});execFileSync(process.execPath,['--check',p],{stdio:'pipe'})}
 finally{rmSync(dir,{recursive:true,force:true})}
 console.log('CURATED_AUTHORITY_COMPOSITION',JSON.stringify({environment,base:sha(bytes),candidate:candidate.hash}));
 const original=bytes.toString('utf8');
 // Reuse exact bundled visibility predicate, not a guessed replacement.
 function purePredicate(name){
   const decl=new RegExp('(?:^|\\n)(?:var|const|let) '+name+'\\s*=','g');
   const assignments=[...original.matchAll(decl)];
   const functions=[...original.matchAll(new RegExp('(?:^|\\n)function '+name+'\\(','g'))];
   assert.equal(assignments.length+functions.length,1,'CURATED_AUTHORITY_PREDICATE_ANCHOR_HOLD');
   const start=(assignments[0]||functions[0]).index;
   const stop=assignments.length?original.slice(start).search(/;\n(?=(?:var|const|let|(?:async )?function|\/\/|\n))/):original.slice(start).indexOf('\n}\n')+1;
   const end=start+stop+1;
   assert(end>start&&end-start<1500,'CURATED_AUTHORITY_PREDICATE_BOUNDARY_HOLD');
   const src=original.slice(start,end);
   assert(!/\b(?:fetch|await|import|export|eval|Function|storage)\b/.test(src),'CURATED_AUTHORITY_PREDICATE_SCOPE_HOLD');
   return src;
 }
 const predicate=purePredicate('isVisibleCuratedRow466');
 const titleFields=[...new Set([...candidate.build.matchAll(/(?:\?\.|\.)([A-Za-z_][A-Za-z0-9_]*title[A-Za-z0-9_]*|title)/gi)].map(m=>m[1]))];
 console.log('CURATED_AUTHORITY_TITLE_SHAPE',JSON.stringify({environment,fields:titleFields,sqlTitle:/\bt\.title\b/i.test(candidate.read)}));
 assert(/\bt\.title\b/i.test(candidate.read),'CURATED_AUTHORITY_SQL_TITLE_HOLD');
 const pure=['canonicalCuratedIds466','canonicalCuratedRowVersions466','visibleCuratedIds466'].map(purePredicate);
 const source=[predicate,...pure,candidate.helper,candidate.read,candidate.matches,candidate.build,candidate.reconcile].join('\n');
 console.log('CURATED_AUTHORITY_VISIBILITY_PORT',JSON.stringify({environment,hash:sha(predicate)}));
 const aliases=[...new Set(source.match(/\bCOLLECTION\d+\b/g)||[])];
 console.log('CURATED_AUTHORITY_PORT_SHAPE',JSON.stringify({environment,collectionAliases:aliases,usesNameHelper:source.includes('__name(')}));
 const make=new Function('ports','const {__name,COLLECTION,CURATED_SHARED_KEY_466,CURATED_SHARED_MAX_466,getCuratedShared466}=ports;'+aliases.map(n=>'const '+n+'=COLLECTION;').join('\n')+source+'\nreturn {readCanonicalCurated466,matchesCanonicalCurated466,reconcileCuratedShared466,isVisibleCuratedRow466,canonicalCuratedIds466,canonicalCuratedRowVersions466,visibleCuratedIds466};');
 function scenario({count=7,prior=0,race=false,baseline=false,detailCount=0}={}){
  let canonical=count,stored,etag=1,reads=0,writes=0,detailReads=0,r2Reads=0,late=race;
  const env={DB:{prepare(sql){assert.equal(sql.includes('LEFT JOIN track_stats s ON s.track_id=t.id'),!baseline);assert(sql.includes('LIMIT 40'));return {bind(...args){assert.equal(args[0],COLLECTION);return {all:async()=>{reads++;return {results:[row(canonical)]}}}}}}},PROFILE_MEDIA:{async put(key,body,opts){assert.equal(key,CURATED_SHARED_KEY_466);assert.equal(opts.onlyIf.etagMatches,'e'+etag);stored=JSON.parse(body);etag++;writes++;if(late){late=false;canonical=9}return {etag:'e'+etag}}}};
  const f=(baseline?baselineMake:make)({__name:fn=>fn,COLLECTION,CURATED_SHARED_KEY_466,CURATED_SHARED_MAX_466,canonicalCuratedIds466:ids,canonicalCuratedRowVersions466:versions,visibleCuratedIds466:visible,getCuratedShared466:async()=>{r2Reads++;return {object:{etag:'e'+etag},snapshot:structuredClone(stored)}}});
  const fixtureRow=row(prior);
  stored={...snapshot(prior),memberIds:f.canonicalCuratedIds466([fixtureRow]),rowVersions:f.canonicalCuratedRowVersions466([fixtureRow])};
  console.log('CURATED_AUTHORITY_FIXTURE_SHAPE',JSON.stringify({environment,visible:f.isVisibleCuratedRow466(fixtureRow),predicateFields:[...new Set([...predicate.matchAll(/(?:\?\.|\.)([A-Za-z_][A-Za-z0-9_]*)/g)].map(m=>m[1]))].slice(0,25),versionFields:stored.rowVersions[0]?.length??null}));
  return {run:async opts=>{try{return await f.reconcileCuratedShared466(env,async()=>{detailReads++;return track(detailCount)},opts)}catch(e){const n=String(e?.message||'').match(/^([A-Za-z_$][\w$]*) is not defined$/)?.[1];if(n)console.log('CURATED_AUTHORITY_MISSING_PORT',n);const code=String(e?.message||'').match(/^[A-Z][A-Z0-9_]{3,100}$/)?.[0];console.log('CURATED_AUTHORITY_FIXTURE_ERROR',JSON.stringify({environment,name:e?.name,code:code??null,missing:n??null,type:typeof e}));throw e}},state:()=>({canonical,stored,reads,writes,detailReads,r2Reads})};
 }
 // Compare against actual unmodified writer, not historical query counts.
 // Only synthetic ports are used; original code never calls a live endpoint.
 const extractFn=name=>{
   const anchor='async function '+name+'(';
   assert.equal(original.split(anchor).length,2,'CURATED_BASELINE_FUNCTION_HOLD');
   const i=original.indexOf(anchor),j=original.indexOf('\n}\n',i)+2;
   assert(j>i&&j-i<30000,'CURATED_BASELINE_BOUNDARY_HOLD');
   return original.slice(i,j);
 };
 const matchAnchor='function matchesCanonicalCurated466(';
 const mi=original.indexOf(matchAnchor),mj=original.indexOf('\n}\n',mi)+2;
 assert(mi>=0&&mj>mi&&mj-mi<30000,'CURATED_BASELINE_MATCH_HOLD');
 const baselineSource=[predicate,...pure,extractFn('readCanonicalCurated466'),original.slice(mi,mj),extractFn('buildSnapshot466'),extractFn('reconcileCuratedShared466')].join('\n');
 const baselineMake=new Function('ports','const {__name,COLLECTION,CURATED_SHARED_KEY_466,CURATED_SHARED_MAX_466,getCuratedShared466}=ports;'+aliases.map(n=>'const '+n+'=COLLECTION;').join('\n')+baselineSource+'\nreturn {readCanonicalCurated466,matchesCanonicalCurated466,reconcileCuratedShared466,isVisibleCuratedRow466,canonicalCuratedIds466,canonicalCuratedRowVersions466,visibleCuratedIds466};');
 const metrics=v=>({canonical:v.canonical,like:v.stored.payload.data.items[0]?.track?.likeCount,nested:v.stored.payload.data.items[0]?.track?.stats?.likeCount,reads:v.reads,writes:v.writes,detailReads:v.detailReads,r2Reads:v.r2Reads});
 const log=(label,v)=>console.log('CURATED_AUTHORITY_METRICS',JSON.stringify({environment,label,...metrics(v)}));
 const baselineNoop=scenario({count:7,prior:7,baseline:true});assert((await baselineNoop.run()).unchanged);const noOpBase=baselineNoop.state();log('original-noop',noOpBase);
 const baselineForced=scenario({count:7,prior:7,baseline:true,detailCount:0});assert((await baselineForced.run({forceTrackIds:['synthetic-a']})).ok);const forceBase=baselineForced.state();log('original-forced-change',forceBase);
 assert.equal(forceBase.writes,1,'ORIGINAL_FORCED_WRITE_HOLD');
 const stale=scenario();assert((await stale.run()).ok);let v=stale.state();log('stale-reuse',v);
 assert.equal(v.stored.payload.data.items[0].track.likeCount,7);assert.equal(v.stored.payload.data.items[0].track.stats.likeCount,7);
 assert.equal(v.stored.payload.data.items[0].track.stats.playCount,11);assert.equal(v.detailReads,0);assert.equal(v.writes,1);assert.equal(v.reads,forceBase.reads,'STALE_EXISTING_READ_COUNT_HOLD');
 console.log('CURATED_AUTHORITY_STALE_REUSED_COUNT_REPAIRED_PASS',environment);
 const forced=scenario();assert((await forced.run({forceTrackIds:['synthetic-a']})).ok);v=forced.state();log('forced',v);
 assert.equal(v.detailReads,1);assert.equal(v.stored.payload.data.items[0].track.likeCount,7);assert.equal(v.stored.payload.data.items[0].track.title,'retain title');assert.equal(v.reads,forceBase.reads,'FORCED_EXISTING_READ_COUNT_HOLD');
 console.log('CURATED_AUTHORITY_STALE_DETAIL_OVERRIDDEN_PASS',environment);
 const noop=scenario({count:7,prior:7});const same=await noop.run();assert(same.ok&&same.unchanged);v=noop.state();log('noop',v);
 assert.equal(v.reads,noOpBase.reads,'NOOP_EXISTING_READ_COUNT_HOLD');assert.equal(v.writes,0);assert.equal(v.detailReads,0);assert.equal(v.r2Reads,noOpBase.r2Reads);
 console.log('CURATED_AUTHORITY_UNCHANGED_NO_EXTRA_CALL_PASS',environment);
 const concurrent=scenario({race:true});assert((await concurrent.run()).ok);v=concurrent.state();log('post-confirm-race',v);
 assert.equal(v.canonical,9);assert.equal(v.stored.payload.data.items[0].track.likeCount,9);assert.equal(v.writes,2);assert.equal(v.reads,2*forceBase.reads,'RETRY_EXISTING_READ_COUNT_HOLD');assert.equal(v.detailReads,0);
 console.log('CURATED_AUTHORITY_EXISTING_POST_CONFIRM_RETRY_PASS',environment);
 const invalid=scenario({count:-1});await assert.rejects(invalid.run(),/466_AUTH_COUNT_HOLD/);assert.equal(invalid.state().writes,0);
 console.log('CURATED_AUTHORITY_INVALID_COUNT_HOLD_PASS',environment);
}
console.log('SCOPE: exact immutable cores with synthetic DB/R2; existing 466 queries only, no global atomicity or live cost proof');
