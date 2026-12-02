import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import ts from 'typescript';
import { patchProductionCuratedCache1521 } from './curated-production-cache-1521.mjs';
import { bindCuratedWritesToReceipts1521 } from './curated-reserved-write-1521.mjs';
import { patchCuratedRowFence1521 } from './curated-row-version-1521.mjs';

export const activeWriters1521 = [
  { name: 'soridraw-explore-preview', version: '46ee1e86-19a4-4ddc-966d-1f65704606ea', module: 'preview-entry.mjs', sha256: '9307ff8b67db97d5a515e4dc5634e871ff33632583ae09702d51077508a26bf2' },
  { name: 'soridraw-explore-test', version: 'b76770b7-eb12-44f3-b693-2fb3b8471b3c', module: 'worker.js', sha256: 'c4348a0d92225e2f580b78a70cf9e43ae4ba2d50d8aaa6aba029fa65f58dd6e3' },
  { name: 'soridraw-explore-api', version: '7597cf2c-02ff-44f9-83b3-24a9c1fa3e3e', module: 'production-main.mjs', sha256: 'd3ac4acff3dda96da1bb893afe3396d72694bea6209f52e3fe2c5adf9dd94e1c' },
];
const rowFenceHashes1521 = Object.freeze({
  'soridraw-explore-preview': '3f7851fa3dbc22f36e058809a524d40e38a5b0af3959c12db40a87e660e7e49d',
  'soridraw-explore-test': '897bfd8b7793f34ed74ea16d2249798c6529a48170c4b338f508521f756fd5f3',
  'soridraw-explore-api': '8dc171570d12a7649fa0375f467fb7a84cad98d8c6bcc89bb3b46813badf5fdf',
});
// Previously activated, compatible legacy-reader modules. Keep their exact
// hashes as input assertions, not as the final Shadow-ready identity.
const dedicatedCacheHashes1521 = Object.freeze({
  'soridraw-explore-preview': 'cc87399fab6416f01cd356ca950e9cdbe88409349dd2fe914eab429f2481478b',
  'soridraw-explore-test': '897bfd8b7793f34ed74ea16d2249798c6529a48170c4b338f508521f756fd5f3',
  'soridraw-explore-api': 'f9a2aed2e140fcd37e0343532e8ff2b8bc10c3f48e9522465756f7ff2da43384',
});
// Actual ACK-only candidate hashes from read-only run 46749107589 (62bbe6f6).
export const preparedModuleHashes1521 = Object.freeze({
  'soridraw-explore-preview': '1a04794f666e524734f548ec153c062401bfbd4024ff9dbb45fab036b40c41f4',
  'soridraw-explore-test': '897bfd8b7793f34ed74ea16d2249798c6529a48170c4b338f508521f756fd5f3',
  'soridraw-explore-api': '6c67fce027f438d6e9b68a4e4ec22621c5fe19d94e408d6251c106360b7150e0',
});
const digest = (s) => createHash('sha256').update(s).digest('hex');

// Shadow writes must keep their existing reservation until the existing
// PREVIEW alarm verifies both legacy display destinations and shared R2.
// TEST and non-Shadow publication acknowledgement are unchanged.
function editAck1521(source, pattern, substitute) {
 assert.equal([...source.matchAll(pattern)].length,1,'exact ACK anchor');
 return source.replace(pattern,substitute);
}
export function patchCuratedCrossCacheAck1521(source) {
 const start=source.indexOf('if (curatedWriterShadowEnabled471(env) && directCuratedTicket469)');
 assert(start>=0);
 const begin=source.slice(0,start);
 const rest=editAck1521(source.slice(start),/await finalizeDirectCuratedRepair469\(directCuratedTicket469, (['"])ack\1\);/g,
   'if (env.SORIDRAW_ENVIRONMENT === "test") await finalizeDirectCuratedRepair469(directCuratedTicket469, "ack");');
 return editAck1521(begin+rest,/if \(curatedRepairTicket468\) \{(?=\s*(?:\/\/[^\n]*\n\s*)*const ack468 =)/g,
   'if (curatedRepairTicket468 && (!curatedWriterShadowEnabled471(env) || env.SORIDRAW_ENVIRONMENT === "test")) {');
}

const pick = (nodes, label) => {
  assert.equal(nodes.length, 1, label);
  return nodes[0];
};
function parse(source) {
  const file = ts.createSourceFile('worker.mjs', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  assert.equal(file.parseDiagnostics.length, 0, 'Worker syntax');
  return file;
}
function all(file, predicate) {
  const found = [];
  function visit(node) {
    if (predicate(node)) found.push(node);
    ts.forEachChild(node, visit);
  }
  visit(file);
  return found;
}
const declaration = (file, name) => pick(all(file, (n) =>
  (ts.isFunctionDeclaration(n) || ts.isVariableDeclaration(n)) && n.name?.text === name), name);
const code = (file, node) => node.getText(file);
const visibility = (file, node) => ts.isVariableStatement(node) && code(file, node).includes('isTrackVisibilityMutation307 =');
const wrapper = (file) => pick(all(file, (n) =>
  ts.isMethodDeclaration(n) && n.name?.text === 'fetch' && n.body?.statements.some((s) => visibility(file, s))), 'curation fetch wrapper');

function updateProjection(original, auditedTest) {
  const previous = parse(original);
  const current = parse(auditedTest);
  const edits = [];
  const replace = (target, value) => edits.push([target.getStart(previous), target.end, value]);
  const helpers = ['matchesCanonicalCurated466', 'readCanonicalCurated466', 'buildSnapshot466', 'reconcileCuratedShared466'];
  const visibilityHelper = declaration(current, 'isVisibleCuratedRow466');
  for (const name of helpers) {
    const target = declaration(previous, name);
    let value = code(current, declaration(current, name)).replace(/\bCOLLECTION\b/g, "'soridraw'");
    if (name === helpers[0]) value = 'const ' + code(current, visibilityHelper) + ';\n' + value;
    replace(target, value);
  }
  replace(declaration(previous, 'syncCuratedPublicationResults307'), code(current, declaration(current, 'syncCuratedPublicationResults307')));
  const oldBody = wrapper(previous).body.statements;
  const newBody = wrapper(current).body.statements;
  const span = (file, statements) => {
    const start = statements.findIndex((n) => visibility(file, n));
    const end = statements.findIndex((n, i) => i > start && ts.isIfStatement(n) && code(file, n).includes('CURATED_REPAIR_PREFLIGHT_REQUIRED_468'));
    assert(start >= 0 && end > start, 'curation mutation preflight boundary');
    return statements.slice(start, end + 1);
  };
  const oldPre = span(previous, oldBody);
  const newPre = span(current, newBody);
  edits.push([oldPre[0].getStart(previous), oldPre.at(-1).end, newPre.map((n) => code(current, n)).join('\n')]);
  const post = (file, body) => pick(body.filter((n) =>
    ts.isIfStatement(n) && code(file, n).includes('await syncCuratedPublicationResults307')), 'curation mutation postflight');
  replace(post(previous, oldBody), code(current, post(current, newBody)));
  const route = (file, body) => pick(body.filter((n) =>
    ts.isIfStatement(n) && code(file, n).includes('return handleCurationMutation307(')), 'curation route');
  const targetRoute = route(previous, oldBody);
  const normal = code(previous, targetRoute).replace(/decodeURIComponent\(segments307\[2\]\)\.toLowerCase\(\)/, 'decodeURIComponent(segments307[2]).trim().toLowerCase()');
  assert(normal !== code(previous, targetRoute), 'curation normalization anchor');
  replace(targetRoute, normal);
  let out = original;
  let next = original.length;
  for (const [start, end, value] of edits.sort((a, b) => b[0] - a[0])) {
    assert(end <= next, 'overlapping curation edits');
    out = out.slice(0, start) + value + out.slice(end);
    next = start;
  }
  return out;
}

// Pure candidate preparation on exact audited sources. No Cloudflare or D1 clients.
export function buildCuratedWriterCandidates1521(bundles) {
  assert.equal(bundles.length, activeWriters1521.length);
  const modules = activeWriters1521.map((pin) => {
    const bundle = pick(bundles.filter((b) => b.name === pin.name && b.version === pin.version), pin.name);
    const mod = pick(bundle.modules.filter((m) => m.name === pin.module), pin.module);
    const source = Buffer.from(mod.content_base64, 'base64').toString('utf8');
    assert.equal(digest(source), pin.sha256, pin.name + ' immutable module');
    return { pin, bundle, mod, source };
  });
  const test = modules[1].source;
  return modules.map(({ pin, bundle, mod, source }) => {
    const integrated = pin === activeWriters1521[1] ? source : updateProjection(source, test);
    const patched = patchCuratedRowFence1521(integrated, integrated);
    assert.equal(patched.changed.length, 8, 'fenced SQL writer count');
    assert.equal(patched.entry, patched.base);
    const candidate = bindCuratedWritesToReceipts1521(patched);
    parse(candidate);
    const sha256 = digest(candidate);
    assert.equal(sha256, rowFenceHashes1521[pin.name], pin.name + ' audited row-fence drift');
    // Keep the audited row-fence digest as an input assertion. The new cache
    // adapter touches only PREVIEW and PRODUCTION curation code.
    const target = pin.name === 'soridraw-explore-preview' ? 'preview' : 'production';
    const dedicated = pin.name === 'soridraw-explore-test' ? candidate : patchProductionCuratedCache1521(candidate, target);
    parse(dedicated);
    assert.equal(digest(dedicated), dedicatedCacheHashes1521[pin.name], pin.name + ' dedicated cache candidate drift');
    const result = pin.name === 'soridraw-explore-test' ? dedicated : patchCuratedCrossCacheAck1521(dedicated);
    parse(result);
    const finalSha256 = digest(result);
    assert.equal(finalSha256, preparedModuleHashes1521[pin.name], pin.name + ' cross-cache ACK candidate drift');
    return {
      name: pin.name, sourceVersion: pin.version, sha256: finalSha256,
      changed: patched.changed.map((edit) => edit.name),
      modules: bundle.modules.map((m) => m === mod
        ? { ...m, content_base64: Buffer.from(result).toString('base64') } : m),
    };
  });
}
