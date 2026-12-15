// Source-only composition: exact current shared core, not the cadence candidate.
// Never emits the private input or patched bundle to logs/artifacts.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
export const originalCuratedCoreHash466='0aa1931f59e7a7182d2b3ed49f546e00172cdad2c0213361c32b013bd366331f';
const hash=x=>createHash('sha256').update(x).digest('hex');
const need=(ok,code)=>{if(!ok)throw Error(code)};
const once=(s,re,replacement,code)=>{
 const m=[...s.matchAll(new RegExp(re.source,re.flags.includes('g')?re.flags:re.flags+'g'))];
 need(m.length===1,code);
 return s.replace(re,replacement);
};
export function extractCuratedFunction466(s,name){
 const anchor='async function '+name+'(';
 need(s.split(anchor).length===2,'FUNCTION_ANCHOR_'+name);
 const start=s.indexOf(anchor),end=s.indexOf('\n}\n',start)+2;
 need(end>start&&end-start<50000,'FUNCTION_END_'+name);
 return s.slice(start,end);
}
export function patchCuratedActiveCore466(bytes){
 need(hash(bytes)===originalCuratedCoreHash466,'ORIGINAL_CORE_HOLD');
 let s=Buffer.from(bytes).toString('utf8');
 const projection=extractCuratedFunction466(s,'materializePublicLikeProjection416');
 const release=extractCuratedFunction466(s,'releaseDueCommonPublicLikeWindow448');
 need(!/curat/i.test(projection)&&!/curat/i.test(release),'ALREADY_CHANGED_HOLD');
 need(s.includes('internal/explore/shared-curated-v466/soridraw-40.json'),'CURATED_KEY_HOLD');
 need(s.includes('SORIDRAW_CURATED_SHARED_V466')&&s.includes('SORIDRAW_CURATED_ALL_WRITERS_READY466'),'FLAGS_HOLD');
 need(projection.includes('patchExactPublicCards416')&&projection.includes('patchExactPublicProfiles416')&&projection.includes('patchLatestPublicFeed416')&&projection.includes('rebuildPopularPublicFeed416'),'PROJECTION_GRAPH_HOLD');
 const helper=readFileSync(new URL('./server-curated-like-count-466.mjs',import.meta.url),'utf8').replace(/^export /gm,'');
 need(!/^\s*(?:import|export)\s/m.test(helper),'HELPER_SCOPE_HOLD');
 let p=once(projection,/async function materializePublicLikeProjection416\(\{/, 'async function materializePublicLikeProjection416({curatedEnv466,','PROJECTION_SIGNATURE_HOLD');
 p=once(p,/const canonical = await readCanonicalPublicLikeStates416\(/,'const curatedPrepared466 = await serverCuratedLike466.prepareCuratedLikeCount466({env:curatedEnv466,trackIds});\n  const canonical = await readCanonicalPublicLikeStates416(','CANONICAL_READ_HOLD');
 p=once(p,/const releaseRows = /,'const curatedResult466 = await serverCuratedLike466.applyCuratedLikeCount466(curatedPrepared466,canonical.states);\n  const releaseRows = ','RELEASE_ORDER_HOLD');
 p=once(p,/r2Reads:\s*cards\.reads\s*\+\s*profiles\.reads\s*\+\s*latest\.reads\s*\+\s*popular\.reads/,'r2Reads: cards.reads + profiles.reads + latest.reads + popular.reads + curatedResult466.reads','READ_ACCOUNTING_HOLD');
 p=once(p,/r2Writes:\s*cards\.writes\s*\+\s*profiles\.writes\s*\+\s*latest\.writes\s*\+\s*popular\.writes/,'r2Writes: cards.writes + profiles.writes + latest.writes + popular.writes + curatedResult466.writes','WRITE_ACCOUNTING_HOLD');
 let r=once(release,/async function releaseDueCommonPublicLikeWindow448\(\{/, 'async function releaseDueCommonPublicLikeWindow448({curatedEnv466,','RELEASE_SIGNATURE_HOLD');
 r=once(r,/await materializePublicLikeProjection416\(\{/, 'await materializePublicLikeProjection416({curatedEnv466,','RELEASE_PROJECTION_CALL_HOLD');
 s=s.replace(projection,'const serverCuratedLike466 = (()=>{\n'+helper+'\nreturn {prepareCuratedLikeCount466,applyCuratedLikeCount466};\n})();\n'+p).replace(release,r);
 s=once(s,/await releaseDueCommonPublicLikeWindow448\(\{\s*db:\s*this\.env\.DB,/,'await releaseDueCommonPublicLikeWindow448({curatedEnv466: this.env, db: this.env.DB,','ALARM_CALL_HOLD');
 return {bytes:Buffer.from(s),hash:hash(s),projection:p,release:r};
}
