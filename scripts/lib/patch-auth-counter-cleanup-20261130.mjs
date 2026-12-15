// Source-only patch: move legacy rate-counter expiry off request paths.
// No activation, schema change, new cron, additional store, or deployment.
import assert from 'node:assert/strict';
import {RATE_EXPIRY_SQL} from './auth-counter-layout-migration-20261201.mjs';
export const LEGACY_ROWID_EXPIRY_SQL='DELETE FROM api_rate_limits WHERE rowid IN (SELECT rowid FROM api_rate_limits INDEXED BY idx_api_rate_limits_updated_at WHERE updated_at < ? ORDER BY updated_at ASC LIMIT ?)';
const INLINE=/\n  if\s*\(count\s*===\s*1\s*&&\s*Math\.floor\(windowStart\s*\/\s*windowMs\)\s*%\s*6\s*===\s*0\)\s*\{\s*await exploreRateDb031\(env\)\.prepare\(\x60([\s\S]*?)\x60\)\.bind\(now\s*-\s*48\s*\*\s*60\s*\*\s*60\s*\*\s*1e3\)\.run\(\);\s*\}/g;
const SCHEDULE_RETURN=/return (runNotificationScheduled013\w*)\(\{\s*controller,\s*env,\s*compiledOpen:\s*true\s*\}\);/g;
function single(source,re,label){
 const m=[...source.matchAll(re)];assert.equal(m.length,1,label);return m[0];
}
export function removeInlineExpiry(source,expirySql=RATE_EXPIRY_SQL){
 assert.ok(expirySql===RATE_EXPIRY_SQL||expirySql===LEGACY_ROWID_EXPIRY_SQL,'UNKNOWN_EXPIRY_SQL');
 const start=source.indexOf('async function enforceUserRateLimit(');
 const end=source.indexOf('\n}',start);
 assert.ok(start>=0&&end>start&&end-start<4500,'RATE_FUNCTION_BOUNDARY');
 const old=source.slice(start,end+2),m=single(old,INLINE,'EXACT_INLINE_EXPIRY');
 assert.match(m[1],/DELETE FROM api_rate_limits/);
 assert.match(m[1],/WHERE updated_at < \?/);
 assert.match(m[1],/ORDER BY updated_at ASC\s+LIMIT 8/);
 const next=old.slice(0,m.index)+old.slice(m.index+m[0].length);
 assert.match(next,/ON CONFLICT[\s\S]*?RETURNING count/);
 assert.match(next,/if \(count > limit\)/);
 return {source:source.slice(0,start)+next+source.slice(end+2),old,next,expirySql};
}
export function maintenanceSource(expirySql){
 return `
async function runRateExpiry20261130(controller, env) {
  // Existing PREVIEW-only hourly maintenance owner. No fallback to DB when
  // the preview-local binding is missing; two distinct live DB IDs required.
  if (controller?.cron !== '37 * * * *' ||
      env?.SORIDRAW_ENVIRONMENT !== 'preview' ||
      env?.SORIDRAW_NOTIFICATION_RETENTION_013 !== '1' ||
      env?.SORIDRAW_NOTIFICATION_SCHEMA_READY_013 !== '1') return;
  const scheduled = Number(controller.scheduledTime);
  const now = Math.min(Date.now(), scheduled);
  if (!Number.isSafeInteger(now) || now <= 172800000 ||
      !env.DB?.prepare || !env.RATE_DB?.prepare || env.DB === env.RATE_DB)
    throw Error('RATE_EXPIRY_SCOPE_UNAVAILABLE_20261130');
  const sql = ${JSON.stringify(expirySql)};
  const results = [];
  // Fixed finite cap: 8 x 5000 per database per existing hourly tick.
  // Production activation requires a suitable expiry index and capacity proof.
  for (const [name,db] of [['canonical',env.DB],['preview-rate',env.RATE_DB]]) {
    let rows = 0, backlogPossible = false, failed = false;
    try {
      for (let pass=0; pass<8; pass++) {
        const result = await db.prepare(sql).bind(now-172800000,5000).run();
        const n = result?.meta?.changes;
        if (!Number.isSafeInteger(n) || n<0 || n>5000)
          throw Error('RATE_EXPIRY_RESULT_INVALID_20261130');
        rows += n;
        backlogPossible = n===5000;
        if (n<5000) break;
      }
    } catch { failed = true; }
    results.push({name,rows,backlogPossible,failed});
  }
  console.log('RATE_EXPIRY_20261130',JSON.stringify(results));
  if (results.some(x=>x.failed)) throw Error('RATE_EXPIRY_PARTIAL_FAILURE_20261130');
  return results;
}
`;
}
export function wireMaintenance(source,expirySql){
 const m=single(source,SCHEDULE_RETURN,'EXISTING_RETENTION_OWNER');
 const call=m[0].replace(/^return /,'return await ');
 const replacement='try {\n        '+call+'\n      } finally {\n        try { await runRateExpiry20261130(controller,env); }\n        catch { console.warn("RATE_EXPIRY_MAINTENANCE_FAILED_20261130"); }\n      }';
 const updated=source.slice(0,m.index)+replacement+source.slice(m.index+m[0].length);
 return maintenanceSource(expirySql)+'\n'+updated;
}
export function patchPinnedCore(source,expirySql=RATE_EXPIRY_SQL){
 const x=removeInlineExpiry(source,expirySql);
 return {...x,source:wireMaintenance(x.source,x.expirySql)};
}
export function patchCanonical(base,entry,expirySql=RATE_EXPIRY_SQL){
 const x=removeInlineExpiry(base,expirySql);
 return {base:x.source,entry:wireMaintenance(entry,x.expirySql)};
}
