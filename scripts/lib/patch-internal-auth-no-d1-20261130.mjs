// SOURCE-ONLY candidate; no deployment, migration, cloud auth, or data access.
// Retains the public /auth-test 30/600-second DB quota byte-for-byte.
// INTERNAL quota proposal: existing edge limiter 60/60s per location, distinct
// UID key, plus existing pre-auth burst limit. This is NOT equivalent to the
// historical shared DB 30/600s quota. Separate approval is required to activate.
import assert from 'node:assert/strict';

const HELPER = `
async function verifyInternalExploreAuth20261130(request, env) {
  const origin = request.headers.get('Origin') || '';
  if (origin && !ALLOWED_ORIGINS.has(origin)) return {ok:false,status:403};
  try {
    // Same pre-auth gate that the synthetic POST /auth-test previously used.
    enforcePreAuthBurstLimit(request);
    const actor = await requireExploreAuth(request);
    if (typeof actor?.uid !== 'string' || !actor.uid.trim()) return {ok:false,status:401};
    const limiter = env?.LIKE_RATE_LIMITER;
    // Never fall back to D1 or skip protection if the binding is unavailable.
    if (typeof limiter?.limit !== 'function') return {ok:false,status:401};
    const result = await limiter.limit({key:'auth-internal-20261130:'+actor.uid});
    if (result?.success !== true) return {ok:false,status:401};
    return {ok:true,uid:actor.uid,idToken:actor.idToken,appCheckToken:actor.appCheckToken};
  } catch {
    return {ok:false,status:401};
  }
}
`;
function exactlyOne(source, re, replacement, label) {
  const matches=[...source.matchAll(new RegExp(re.source,re.flags.includes('g')?re.flags:re.flags+'g'))];
  assert.equal(matches.length,1,'ANCHOR_'+label);
  return source.replace(re,replacement);
}
function replaceValidator(source, addHelper) {
  const start=source.indexOf('async function validateExploreAuth307(');
  assert.ok(start>=0 && source.indexOf('async function validateExploreAuth307(',start+1)===-1,'VALIDATOR');
  const end=source.indexOf('\n}',start);
  assert.ok(end>start && end-start<2500,'VALIDATOR_END');
  const old=source.slice(start,end+2);
  assert.ok(old.includes('/auth-test')&&/\.fetch\s*\(/.test(old)&&old.includes('AUTH-REJECTED-307'),'OLD_VALIDATOR');
  // Keep the previous rejection body/status and curation response headers.
  const rejection=old.match(/if\s*\(!response\.ok[\s\S]*?\n  \}\n/);
  assert.ok(rejection,'REJECTION_ANCHOR');
  const preserved=exactlyOne(rejection[0],/if\s*\([^\n]+\)\s*\{/,'if (!actor.ok) {','REJECTION_CONDITION')
    .replace('response.status === 403','actor.status === 403');
  assert.ok(preserved.includes('actor.status === 403'));
  const next=(addHelper?HELPER:'')+
    'async function validateExploreAuth307(request, env, ctx) {\n'+
    '  const actor = await verifyInternalExploreAuth20261130(request, env);\n  '+
    preserved+
    '  return {ok:true,uid:actor.uid,idToken:actor.idToken,appCheckToken:actor.appCheckToken};\n}';
  const result=source.slice(0,start)+next+source.slice(end+2);
  assert.equal(result.slice(0,start),source.slice(0,start));
  assert.equal(result.slice(start+next.length),source.slice(end+2));
  return {result,old,next};
}
export function patchPinnedAuthCore(source) {
  for(const anchor of ['async function requireExploreAuth(','function enforcePreAuthBurstLimit(','ALLOWED_ORIGINS','async function verifyFirebaseAppCheck(','async function verifyFirebaseIdToken('])assert.ok(source.includes(anchor),anchor);
  return replaceValidator(source,true).result;
}
export function patchCanonicalAuth(base,entry) {
  // The checked-in base is a prebundled ES module. Export the private helper
  // only to the canonical entry module, not to a public HTTP endpoint.
  assert.ok(base.includes('async function requireExploreAuth('));
  const nextBase=exactlyOne(base,/export\s*\{\s*preview_entry_default2\s+as\s+default\s*\};/,HELPER+'\nexport { preview_entry_default2 as default, verifyInternalExploreAuth20261130 };','BASE_EXPORT');
  const nextEntry=exactlyOne(replaceValidator(entry,false).result,/import baseWorker from '\.\/preview-worker\.js';/,"import baseWorker, {verifyInternalExploreAuth20261130} from './preview-worker.js';",'ENTRY_IMPORT');
  return {base:nextBase,entry:nextEntry};
}
export {HELPER};
