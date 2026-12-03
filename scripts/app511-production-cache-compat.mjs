// Source-only compatibility: reuse production's existing legacy cache key
// space in PROFILE_MEDIA. Never redirect all EXPLORE_CACHE access or use the
// dedicated curated bucket. PREVIEW must keep its existing separate cache.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
const ts=createRequire(import.meta.url)(process.env.APP511_TYPESCRIPT_PATH||'typescript');
const sha=x=>createHash('sha256').update(x).digest('hex');
const PROD_PIN='6c67fce027f438d6e9b68a4e4ec22621c5fe19d94e408d6251c106360b7150e0';
const parse=s=>{const f=ts.createSourceFile('worker.mjs',s,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);assert.equal(f.parseDiagnostics.length,0,'CACHE_AST');return f;};
const one=(xs,label)=>{assert.equal(xs.length,1,label);return xs[0];};
const fn=(f,name)=>one(f.statements.filter(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name),name);
const compact=s=>s.replace(/\s/g,'').replace(/'/g,'"');
const selector="const bucket = shared ? env.PROFILE_MEDIA : env.EXPLORE_CACHE;";
const compatible="const bucket = shared ? env.PROFILE_MEDIA : (env.SORIDRAW_ENVIRONMENT === 'production' ? exploreCacheBucket031(env) : env.EXPLORE_CACHE);";
function keyCode(f,name){
 const direct=f.statements.filter(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name);
 if(direct.length)return one(direct,name).getText(f);
 const variables=f.statements.filter(n=>ts.isVariableStatement(n)&&n.declarationList.declarations.some(d=>d.name.getText(f)===name));
 return one(variables,name).getText(f);
}
export function patchProductionCache103(active,candidate){
 assert.equal(sha(active),PROD_PIN,'PRODUCTION_ACTIVE_CORE_PIN');
 const a=parse(active),f=parse(candidate);
 const activeHelper=fn(a,'exploreCacheBucket031').getText(a),candidateHelper=fn(f,'exploreCacheBucket031').getText(f);
 assert.equal(compact(activeHelper),compact(candidateHelper),'LEGACY_CACHE_HELPER_DRIFT');
 assert(compact(activeHelper).includes('returnenv?.EXPLORE_CACHE||env?.PROFILE_MEDIA||null;'),'PRODUCTION_LEGACY_CACHE_CONTRACT');
 const keys=['exploreFeedR2Key','exploreProfileR2Key','exploreSharedFeedR2Key059','exploreSharedProfileR2Key060','exploreSharedTrackCardKey062','publicationStateKey429','musicNotePublicationR2Key'];
 const prefixes=['internal/explore/feed-v1/','internal/explore/profile-first-view-v1/','internal/explore/shared-feed-v112/','internal/explore/shared-profile-v113/','internal/explore/shared-track-card-v115/','internal/explore/publication-state-v429/','derived/music-note-publications/v1/'];
 for(let i=0;i<keys.length;i++){
  const before=keyCode(a,keys[i]),after=keyCode(f,keys[i]);
  assert.equal(compact(before),compact(after),'LEGACY_KEY_DRIFT_'+keys[i]);
  assert(after.includes(prefixes[i]),'KEY_PREFIX_'+keys[i]);
 }
 assert(prefixes.every((prefix,i)=>prefixes.every((other,j)=>i===j||!prefix.startsWith(other))),'CACHE_KEY_COLLISION');
 const n=fn(f,'reconcilePublicationProjection103'),raw=n.getText(f);
 const candidates=n.body.statements.filter(s=>ts.isVariableStatement(s)&&compact(s.getText(f))===compact(selector));
 const target=one(candidates,'PROJECTION_CACHE_SELECTOR');
 const at=target.getStart(f),end=target.end,old=candidate.slice(at,end);
 const result=candidate.slice(0,at)+compatible+candidate.slice(end);
 assert.equal(result.slice(0,at)+old+result.slice(at+compatible.length),candidate,'CACHE_EXACT_REVERSE');
 parse(result);
 // Execute the exact selector and existing helper; verify identity and
 // unchanged destinations with synthetic binding objects only.
 const select=vm.runInNewContext(activeHelper+'\n((env,shared)=>{'+compatible+'return bucket;})');
 const shared={},local={},curated={};
 const env={SORIDRAW_ENVIRONMENT:'production',PROFILE_MEDIA:shared,CURATED_PRODUCTION_CACHE_1521:curated};
 assert.equal(select(env,true),shared);assert.equal(select(env,false),shared);
 assert.equal(select({...env,EXPLORE_CACHE:local},false),local);
 assert.equal(select({...env,SORIDRAW_ENVIRONMENT:'preview',EXPLORE_CACHE:local},false),local);
 assert.equal(select({...env,SORIDRAW_ENVIRONMENT:'preview'},false),undefined);
 assert.equal(select({...env,SORIDRAW_ENVIRONMENT:'test'},false),undefined);
 assert(!compatible.includes('CURATED_PRODUCTION_CACHE_1521'));
 console.log(JSON.stringify({status:'APP511_PRODUCTION_CACHE_COMPATIBILITY_PASS',activeCore:PROD_PIN,unmodifiedKeyFamilies:keys.length,productionLegacyFallback:true,previewMissingBindingFailsClosed:true,curatedBucketUnused:true,sourceOnly:true,candidateCore:sha(result)}));
 return result;
}
