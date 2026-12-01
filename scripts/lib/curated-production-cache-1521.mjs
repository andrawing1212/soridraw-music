// #1521 source-only adapter. Never accesses Cloudflare or D1.
// Requires a separately verified, seeded PRIVATE Standard R2 bucket bound
// to PRODUCTION and the existing PREVIEW repair owner. No general Explore
// cache or scheduler changes; no new periodic tasks.
// Do not deploy until exact active modules, bindings, APP477 and rollback pass.
export const productionCuratedCache1521 = 'soridraw-profile-media-production-curated';
export const productionCuratedBinding1521 = 'CURATED_PRODUCTION_CACHE_1521';

export function patchProductionCuratedCache1521(source) {
  if (typeof source !== 'string' || source.includes(productionCuratedBinding1521))
    throw Error('CURATED_1521_CACHE_SOURCE_INVALID_OR_ALREADY_PATCHED');
  function once(s, from, to, label) {
    if (s.split(from).length !== 2) throw Error('CURATED_1521_CACHE_ANCHOR_' + label);
    return s.replace(from, to);
  }
  let out = once(source,
    'const curatedBucket307 = (env) => env?.EXPLORE_CACHE || env?.PROFILE_MEDIA || null;',
    'const curatedBucket307 = (env) => env?.SORIDRAW_ENVIRONMENT === "production" && env?.CURATED_PRODUCTION_CACHE_1521 ? env.CURATED_PRODUCTION_CACHE_1521 : env?.EXPLORE_CACHE || env?.PROFILE_MEDIA || null;',
    'BUCKET');
  const start = out.indexOf('async function materializeCuratedR2FromBase307(');
  const end = out.indexOf('\n}',start)+2;
  if (start < 0 || end <= start) throw Error('CURATED_1521_CACHE_MATERIALIZE_BOUNDARY');
  let fn = out.slice(start,end);
  fn = once(fn,'async function materializeCuratedR2FromBase307(request, env, ctx) {',
    'async function materializeCuratedR2FromBase307(request, env, ctx, explicitRepairBucket1521 = null) {','MATERIALIZE_ARGUMENT');
  fn = once(fn,'const bucket = curatedBucket307(env);',
    'const bucket = explicitRepairBucket1521 || curatedBucket307(env);','MATERIALIZE_BUCKET');
  fn = once(fn,'const shadow475 = curatedWriterShadowEnabled471(env);',
    'const shadow475 = Boolean(explicitRepairBucket1521) || curatedWriterShadowEnabled471(env);','EXPLICIT_CAS');
  const titles = 'JSON.stringify((actual475?.payload?.data?.items || []).map((x) => [String(x?.track?.id || "").trim(), x?.track?.title])) !== JSON.stringify(currentRows475.filter((r) => Number(r?.is_public) === 1 && String(r?.status || "").toLowerCase() === "published").map((r) => [String(r?.track_id || "").trim(), r?.track_title]))';
  fn = once(fn,'|| JSON.stringify(actualIds475) !== JSON.stringify(visibleCuratedIds466(currentRows475)))',
    '|| JSON.stringify(actualIds475) !== JSON.stringify(visibleCuratedIds466(currentRows475))\n      || (explicitRepairBucket1521 && ('+titles+')))', 'TITLE_VERIFY');
  const precheck = '  if (explicitRepairBucket1521) {\n    const current = await readCanonicalCurated466(env);\n    const actual = items.map((x) => [String(x?.track?.id || "").trim(), x?.track?.title]);\n    const expected = current.filter((r) => Number(r?.is_public) === 1 && String(r?.status || "").toLowerCase() === "published").map((r) => [String(r?.track_id || "").trim(), r?.track_title]);\n    if (JSON.stringify(memberIds) !== JSON.stringify(canonicalCuratedIds466(current)) || JSON.stringify(actual) !== JSON.stringify(expected))\n      return { object: null, payload: null, memberIds, d1Read, source: "CURATED_1521_PRODUCTION_PREWRITE_PENDING" };\n  }\n';
  fn = once(fn,'  const saved475 = await bucket.put(',precheck+'  const saved475 = await bucket.put(','PREWRITE');
  out=out.slice(0,start)+fn+out.slice(end);
  const a=out.indexOf('  async runCuratedRepair468() {'), b=out.indexOf('\n  }',a)+4;
  if(a<0||b<=a)throw Error('CURATED_1521_CACHE_ALARM_BOUNDARY');
  let alarm=out.slice(a,b);
  // The old ticket format has no target identity. The PREVIEW owner must
  // therefore also settle the production destination on pending repair.
  // Do not stop doing this merely because PREVIEW's reader is already on.
  const repair = '        if (this.env?.SORIDRAW_ENVIRONMENT === "preview") {\n          const target = this.env.CURATED_PRODUCTION_CACHE_1521;\n          if (!target) return { ok: false, reason: "CURATED_1521_PRODUCTION_CACHE_REQUIRED" };\n          const request = new Request("https://soridraw-explore-api.andrawing1212.workers.dev/v1/curated?collection=soridraw");\n          const legacy = await materializeCuratedR2FromBase307(request, this.env, this.ctx, target);\n          if (!legacy?.object || !Array.isArray(legacy?.payload?.data?.items))\n            return { ok: false, reason: "CURATED_1521_PRODUCTION_REPAIR_PENDING" };\n        }\n';
  alarm=once(alarm,'        return reconcileCuratedShared466(',repair+'        return reconcileCuratedShared466(','REPAIR_BEFORE_ACK');
  return out.slice(0,a)+alarm+out.slice(b);
}
