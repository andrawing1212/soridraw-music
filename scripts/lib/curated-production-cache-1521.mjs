// #1521 source-only adapter. Never accesses Cloudflare or D1.
// Requires a separately verified, seeded PRIVATE Standard R2 bucket bound
// to PRODUCTION and the existing PREVIEW repair owner. No general Explore
// cache or scheduler changes; no new periodic tasks.
// Do not deploy until exact active modules, bindings, APP477 and rollback pass.
export const productionCuratedCache1521 = 'soridraw-profile-media-production-curated';
export const productionCuratedBinding1521 = 'CURATED_PRODUCTION_CACHE_1521';

export function patchProductionCuratedCache1521(source, owner) {
  if (!['preview', 'production'].includes(owner) || typeof source !== 'string' || source.includes(productionCuratedBinding1521))
    throw Error('CURATED_1521_CACHE_SOURCE_INVALID_OR_ALREADY_PATCHED');
  function once(s, from, to, label) {
    // Wrangler can change declaration style and indentation in bundled modules.
    const pattern = typeof from === 'string'
      ? new RegExp(from.trim().split(/\s+/).map(part => part.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&')).join('\\s*'), 'g')
      : from;
    const matches = [...s.matchAll(pattern)];
    if (matches.length !== 1) throw Error('CURATED_1521_CACHE_ANCHOR_' + owner + '_' + label + '_' + matches.length);
    return s.replace(pattern, typeof to === 'string' ? () => to : to);
  }
  let out = once(source,
    /\b(?:const|var|let)\s+curatedBucket307\s*=\s*(?:\/\* @__PURE__ \*\/\s*__name\(\s*)?(?:\(env\)|env)\s*=>\s*([^;,\n]+)(?:,\s*"curatedBucket307"\))?;/g,
    (_, fallback) => {
      if (!fallback.includes('PROFILE_MEDIA')) throw Error('CURATED_1521_UNEXPECTED_LEGACY_BUCKET');
      return 'const dedicatedCuratedBucket1521 = (env) => env?.SORIDRAW_ENVIRONMENT === "production" ? env?.CURATED_PRODUCTION_CACHE_1521 : null;\n'
        + 'const curatedBucket307 = (env) => dedicatedCuratedBucket1521(env) || (' + fallback + ');';
    }, 'BUCKET');
  const start = out.indexOf('async function materializeCuratedR2FromBase307(');
  const end = out.indexOf('\n}',start)+2;
  if (start < 0 || end <= start) throw Error('CURATED_1521_CACHE_MATERIALIZE_BOUNDARY');
  let fn = out.slice(start,end);
  fn = once(fn,'async function materializeCuratedR2FromBase307(request, env, ctx) {',
    'async function materializeCuratedR2FromBase307(request, env, ctx, explicitRepairBucket1521 = null) {','MATERIALIZE_ARGUMENT');
  fn = once(fn,'const bucket = curatedBucket307(env);',
    'const productionTarget1521 = explicitRepairBucket1521 || dedicatedCuratedBucket1521(env);\n  const bucket = productionTarget1521 || curatedBucket307(env);','MATERIALIZE_BUCKET');
  fn = once(fn,'const shadow475 = curatedWriterShadowEnabled471(env);',
    'const shadow475 = Boolean(productionTarget1521) || curatedWriterShadowEnabled471(env);','EXPLICIT_CAS');
  fn = once(fn, 't.is_public,t.status', 't.is_public,t.status,t.title AS track_title','CANONICAL_TITLE');
  fn = once(fn, '      track,', '      track: productionTarget1521 ? { ...track, title: row.track_title } : track,','TITLE_FROM_D1');
  const titles = 'JSON.stringify((actual475?.payload?.data?.items || []).map((x) => [String(x?.track?.id || "").trim(), x?.track?.title])) !== JSON.stringify(currentRows475.filter((r) => Number(r?.is_public) === 1 && String(r?.status || "").toLowerCase() === "published").map((r) => [String(r?.track_id || "").trim(), r?.track_title]))';
  fn = once(fn,'|| JSON.stringify(actualIds475) !== JSON.stringify(visibleCuratedIds466(currentRows475)))',
    '|| JSON.stringify(actualIds475) !== JSON.stringify(visibleCuratedIds466(currentRows475))\n      || (productionTarget1521 && ('+titles+')))', 'TITLE_VERIFY');
  const precheck = '  if (productionTarget1521) {\n    const current = await readCanonicalCurated466(env);\n    const actual = items.map((x) => [String(x?.track?.id || "").trim(), x?.track?.title]);\n    const expected = current.filter((r) => Number(r?.is_public) === 1 && String(r?.status || "").toLowerCase() === "published").map((r) => [String(r?.track_id || "").trim(), r?.track_title]);\n    if (JSON.stringify(memberIds) !== JSON.stringify(canonicalCuratedIds466(current)) || JSON.stringify(actual) !== JSON.stringify(expected))\n      return { object: null, payload: null, memberIds, d1Read, source: "CURATED_1521_PRODUCTION_PREWRITE_PENDING" };\n  }\n';
  fn = once(fn,'  const saved475 = await bucket.put(',precheck+'  const saved475 = await bucket.put(','PREWRITE');
  out = out.slice(0, start) + fn + out.slice(end);
  // A corrupt dedicated object is repaired by CAS and never force-deleted.
  const readStart = out.indexOf('async function readCuratedObject307(');
  const readEnd = out.indexOf('\n}', readStart) + 2;
  if (readStart < 0 || readEnd <= readStart) throw Error('CURATED_1521_CACHE_READ_BOUNDARY');
  const read = once(out.slice(readStart, readEnd),
    /await bucket\.delete\([^)]+\)/g, call => 'if (!dedicatedCuratedBucket1521(env)) ' + call, 'CORRUPT_READ_CAS');
  out = out.slice(0, readStart) + read + out.slice(readEnd);
  out = once(out, 'if (!curatedWriterShadowEnabled471(env)) {',
    'if (!curatedWriterShadowEnabled471(env) && !dedicatedCuratedBucket1521(env)) {', 'DIRECT_NO_DELETE');
  if (owner === 'production') return out;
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
