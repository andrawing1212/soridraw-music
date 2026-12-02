// Exact active PREVIEW core only; no cloud writes. Preserve all other modules,
 // SQL fences, existing binding aliases, schedules, and TEST/PRODUCTION.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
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
 const helper=readFileSync('cloudflare/explore-worker/runtime/curated-revision-signal-1526.mjs','utf8').replace(/^export /gm,'');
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
 const ast=ts.createSourceFile('preview-entry.mjs',out,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
 assert.equal(ast.parseDiagnostics.length,0,'APP1526 candidate syntax');
 return {source:out,sha256:hash(out)};
}
