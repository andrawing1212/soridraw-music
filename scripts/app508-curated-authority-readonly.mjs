import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const worker = 'soridraw-explore-test';
const pinnedVersion = 'ddd2255a-75cc-4db9-8905-b47338558cb0';
const canonicalDb = '217ef5b1-5d80-4f7c-afc7-9e07eb05c06b';
const account = 'https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45';
const token = process.env.CF_TOKEN;
assert(token, 'existing read credential unavailable');

async function get(path) {
  const response = await fetch(account + path, {
    method: 'GET',
    redirect: 'error',
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
    signal: AbortSignal.timeout(20000),
  });
  assert(response.ok, 'Cloudflare Worker GET HTTP ' + response.status);
  const payload = await response.json();
  assert(payload.success === true, 'Cloudflare Worker metadata unavailable');
  return payload.result;
}

const {mkdtempSync,writeFileSync,rmSync} = await import('node:fs');
const {tmpdir} = await import('node:os');
const {join} = await import('node:path');
const {pathToFileURL} = await import('node:url');
const {execFileSync} = await import('node:child_process');
const cwd = mkdtempSync(join(tmpdir(),'qa1521-exact-'));
const {CF_TOKEN:unused,...env}=process.env;
const cmd=(c,args)=>execFileSync(c,args,{cwd,env,stdio:'inherit',timeout:100000});
try{
 cmd('git',['init','-q']);
 cmd('git',['fetch','-q','--no-tags','--depth=1','https://github.com/andrawing1212/soridraw-music.git','29e5e44e0f03dfdf609f247f1423e24d0712158d']);
 cmd('git',['checkout','-q','--detach','29e5e44e0f03dfdf609f247f1423e24d0712158d']);
 cmd('npm',['ci','--ignore-scripts','--no-audit','--no-fund']);
 const builder=join(cwd,'scripts/lib/curated-active-writers-1521.mjs');
 writeFileSync(builder,"import assert from 'node:assert/strict';\nimport { createHash } from 'node:crypto';\nimport ts from 'typescript';\nimport { patchCuratedRowFence1521 } from './curated-row-version-1521.mjs';\n\nexport const activeWriters1521 = [\n  { name: 'soridraw-explore-preview', version: '46ee1e86-19a4-4ddc-966d-1f65704606ea', module: 'preview-entry.mjs', sha256: '9307ff8b67db97d5a515e4dc5634e871ff33632583ae09702d51077508a26bf2' },\n  { name: 'soridraw-explore-test', version: 'b76770b7-eb12-44f3-b693-2fb3b8471b3c', module: 'worker.js', sha256: 'c4348a0d92225e2f580b78a70cf9e43ae4ba2d50d8aaa6aba029fa65f58dd6e3' },\n  { name: 'soridraw-explore-api', version: '7597cf2c-02ff-44f9-83b3-24a9c1fa3e3e', module: 'production-main.mjs', sha256: 'd3ac4acff3dda96da1bb893afe3396d72694bea6209f52e3fe2c5adf9dd94e1c' },\n];\nconst digest = (s) => createHash('sha256').update(s).digest('hex');\nconst pick = (nodes, label) => {\n  assert.equal(nodes.length, 1, label);\n  return nodes[0];\n};\nfunction parse(source) {\n  const file = ts.createSourceFile('worker.mjs', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);\n  assert.equal(file.parseDiagnostics.length, 0, 'Worker syntax');\n  return file;\n}\nfunction all(file, predicate) {\n  const found = [];\n  function visit(node) {\n    if (predicate(node)) found.push(node);\n    ts.forEachChild(node, visit);\n  }\n  visit(file);\n  return found;\n}\nconst declaration = (file, name) => pick(all(file, (n) =>\n  (ts.isFunctionDeclaration(n) || ts.isVariableDeclaration(n)) && n.name?.text === name), name);\nconst code = (file, node) => node.getText(file);\nconst visibility = (file, node) => ts.isVariableStatement(node) && code(file, node).includes('isTrackVisibilityMutation307 =');\nconst wrapper = (file) => pick(all(file, (n) =>\n  ts.isMethodDeclaration(n) && n.name?.text === 'fetch' && n.body?.statements.some((s) => visibility(file, s))), 'curation fetch wrapper');\n\nfunction updateProjection(original, auditedTest) {\n  const previous = parse(original);\n  const current = parse(auditedTest);\n  const edits = [];\n  const replace = (target, value) => edits.push([target.getStart(previous), target.end, value]);\n  const helpers = ['matchesCanonicalCurated466', 'readCanonicalCurated466', 'buildSnapshot466', 'reconcileCuratedShared466'];\n  const visibilityHelper = declaration(current, 'isVisibleCuratedRow466');\n  for (const name of helpers) {\n    const target = declaration(previous, name);\n    let value = code(current, declaration(current, name)).replace(/\\bCOLLECTION\\b/g, \"'soridraw'\");\n    if (name === helpers[0]) value = 'const ' + code(current, visibilityHelper) + ';\\n' + value;\n    replace(target, value);\n  }\n  replace(declaration(previous, 'syncCuratedPublicationResults307'), code(current, declaration(current, 'syncCuratedPublicationResults307')));\n  const oldBody = wrapper(previous).body.statements;\n  const newBody = wrapper(current).body.statements;\n  const span = (file, statements) => {\n    const start = statements.findIndex((n) => visibility(file, n));\n    const end = statements.findIndex((n, i) => i > start && ts.isIfStatement(n) && code(file, n).includes('CURATED_REPAIR_PREFLIGHT_REQUIRED_468'));\n    assert(start >= 0 && end > start, 'curation mutation preflight boundary');\n    return statements.slice(start, end + 1);\n  };\n  const oldPre = span(previous, oldBody);\n  const newPre = span(current, newBody);\n  edits.push([oldPre[0].getStart(previous), oldPre.at(-1).end, newPre.map((n) => code(current, n)).join('\\n')]);\n  const post = (file, body) => pick(body.filter((n) =>\n    ts.isIfStatement(n) && code(file, n).includes('await syncCuratedPublicationResults307')), 'curation mutation postflight');\n  replace(post(previous, oldBody), code(current, post(current, newBody)));\n  const route = (file, body) => pick(body.filter((n) =>\n    ts.isIfStatement(n) && code(file, n).includes('return handleCurationMutation307(')), 'curation route');\n  const targetRoute = route(previous, oldBody);\n  const normal = code(previous, targetRoute).replace(/decodeURIComponent\\(segments307\\[2\\]\\)\\.toLowerCase\\(\\)/, 'decodeURIComponent(segments307[2]).trim().toLowerCase()');\n  assert(normal !== code(previous, targetRoute), 'curation normalization anchor');\n  replace(targetRoute, normal);\n  let out = original;\n  let next = original.length;\n  for (const [start, end, value] of edits.sort((a, b) => b[0] - a[0])) {\n    assert(end <= next, 'overlapping curation edits');\n    out = out.slice(0, start) + value + out.slice(end);\n    next = start;\n  }\n  return out;\n}\n\n// Pure candidate preparation on exact audited sources. No Cloudflare or D1 clients.\nexport function buildCuratedWriterCandidates1521(bundles) {\n  assert.equal(bundles.length, activeWriters1521.length);\n  const modules = activeWriters1521.map((pin) => {\n    const bundle = pick(bundles.filter((b) => b.name === pin.name && b.version === pin.version), pin.name);\n    const mod = pick(bundle.modules.filter((m) => m.name === pin.module), pin.module);\n    const source = Buffer.from(mod.content_base64, 'base64').toString('utf8');\n    assert.equal(digest(source), pin.sha256, pin.name + ' immutable module');\n    return { pin, bundle, mod, source };\n  });\n  const test = modules[1].source;\n  return modules.map(({ pin, bundle, mod, source }) => {\n    const integrated = pin === activeWriters1521[1] ? source : updateProjection(source, test);\n    const patched = patchCuratedRowFence1521(integrated, integrated);\n    assert.equal(patched.changed.length, 8, 'fenced SQL writer count');\n    assert.equal(patched.entry, patched.base);\n    parse(patched.entry);\n    return {\n      name: pin.name, sourceVersion: pin.version, sha256: digest(patched.entry),\n      changed: patched.changed.map((edit) => edit.name),\n      modules: bundle.modules.map((m) => m === mod\n        ? { ...m, content_base64: Buffer.from(patched.entry).toString('base64') } : m),\n    };\n  });\n}\n");
 const {activeWriters1521,buildCuratedWriterCandidates1521}=await import(pathToFileURL(builder));
 const actual=await Promise.all(activeWriters1521.map(async p=>{
  const d=await get('/workers/scripts/'+p.name+'/deployments');
  const versions=d?.deployments?.[0]?.versions;
  assert(versions?.length===1&&Number(versions[0].percentage)===100&&versions[0].version_id===p.version,p.name+' active drift');
  const data=await get('/workers/workers/'+p.name+'/versions/'+p.version+'?include=modules');
  assert.equal(data.id,p.version);
  const bindings=data.resources?.bindings??data.bindings??(await get('/workers/scripts/'+p.name+'/versions/'+p.version)).resources?.bindings;
  assert(Array.isArray(bindings),p.name+' bindings');
  console.log(JSON.stringify({worker:p.name,cache:bindings.find(b=>b.name==='EXPLORE_CACHE')?.bucket_name??null,scheduler:bindings.filter(b=>b.name.includes('SCHEDULER')&&b.type==='durable_object_namespace').map(b=>({name:b.name,owner:b.script_name??p.name}))}));
  assert(!bindings.some(b=>b.name.startsWith('SORIDRAW_CURATED_')&&(b.type!=='plain_text'||b.text==='1')),p.name+' flags');
  return {name:p.name,version:p.version,modules:data.modules};
 }));
 const result=buildCuratedWriterCandidates1521(actual);
 const {verifyCuratedDirectPublicationRouting}=await import(pathToFileURL(join(cwd,'scripts/lib/verify-curated-direct-publication-routing-20261128.mjs')));
 for(let i=0;i<result.length;i++){
  const r=result[i],p=activeWriters1521[i],before=actual[i].modules;
  assert.deepEqual(r.modules.filter(m=>m.name!==p.module),before.filter(m=>m.name!==p.module));
  const modified=Buffer.from(r.modules.find(m=>m.name===p.module).content_base64,'base64');
  const dest=join(cwd,'candidate.mjs');writeFileSync(dest,modified);
  cmd(process.execPath,['--check',dest]);
  if(i!==1)await verifyCuratedDirectPublicationRouting(modified.toString('utf8'));
  console.log(JSON.stringify({candidate:r.name,sourceVersion:r.sourceVersion,sha256:r.sha256,writers:r.changed,otherModulesUnchanged:true}));
 }
 console.log('CURATED_1521_EXACT_PREPARATION_PASS_NO_DEPLOY_NO_D1');
}finally{rmSync(cwd,{recursive:true,force:true});}
