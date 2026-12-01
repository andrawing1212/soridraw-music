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


const version = await get('/workers/workers/' + worker + '/versions/' + pinnedVersion + '?include=modules');
assert(version.id === pinnedVersion && version.modules?.length === 1 && version.modules[0].name === 'worker.js');
const bytes = Buffer.from(version.modules[0].content_base64, 'base64');
const digest = createHash('sha256').update(bytes).digest('hex');
assert.equal(digest, 'f95ccb6225a668b8d26ea2d5e126d8269f63fca98be08b54ea092061be14de78', 'TEST source does not match the previously verified active file');

const { mkdtempSync, writeFileSync, readFileSync, rmSync } = await import('node:fs');
const { tmpdir } = await import('node:os');
const { join } = await import('node:path');
const { execFileSync } = await import('node:child_process');
const scratch = mkdtempSync(join(tmpdir(), 'curated-exact-test-'));
const { CF_TOKEN: _readToken, ...childEnv } = process.env;
const command = (binary, args) => execFileSync(binary, args, {
  cwd: scratch, env: childEnv, stdio: 'inherit', timeout: 120000,
});
try {
  command('git', ['init', '-q']);
  command('git', ['fetch', '-q', '--no-tags', '--depth=1', 'https://github.com/andrawing1212/soridraw-music.git', '74cc49ce451804e71002c585783449a1c8160f56']);
  command('git', ['checkout', '-q', '--detach', '74cc49ce451804e71002c585783449a1c8160f56']);
  command('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund']);
  const old = join(scratch,'original-worker.mjs');
  const candidate = join(scratch,'candidate-worker.mjs');
  const patch = join(scratch,'apply-curated-overlay.mjs');
  writeFileSync(old, bytes);
  writeFileSync(patch, "import assert from 'node:assert/strict';\nimport { readFileSync, writeFileSync } from 'node:fs';\nimport { join, resolve } from 'node:path';\nimport { pathToFileURL } from 'node:url';\nimport { execFileSync } from 'node:child_process';\n\nconst [root, livePath, output] = process.argv.slice(2);\nconst { default: ts } = await import(pathToFileURL(resolve(root, 'node_modules/typescript/lib/typescript.js')));\nconst worker = 'cloudflare/explore-worker';\nconst oldText = readFileSync(livePath, 'utf8');\nconst newText = readFileSync(join(root, worker, 'canonical/preview-entry.js'), 'utf8');\nconst parse = (text) => {\n  const file = ts.createSourceFile('worker.mjs', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);\n  assert.equal(file.parseDiagnostics.length, 0, 'Worker syntax');\n  return file;\n};\nconst old = parse(oldText), fresh = parse(newText);\nconst one = (nodes, description) => {\n  assert.equal(nodes.length, 1, description);\n  return nodes[0];\n};\nconst nodeName = (node) => node.name?.text;\nconst named = (file, name) => one(file.statements.filter(n => ts.isFunctionDeclaration(n) && nodeName(n) === name), name);\nfunction deepMethods(file, name) {\n  const nodes = [];\n  const visit = (node) => {\n    if (ts.isMethodDeclaration(node) && nodeName(node) === name) nodes.push(node);\n    ts.forEachChild(node, visit);\n  };\n  visit(file);\n  return nodes;\n}\nconst wrapper = (file) => one(deepMethods(file, 'fetch').filter(n => n.body?.statements.some(s => /^(const|let|var) isTrackVisibilityMutation307\\b/.test(s.getText(file)))), 'exact public wrapper');\nfunction scheduler(file) {\n  const classes = [];\n  for (const stmt of file.statements) {\n    if (ts.isClassDeclaration(stmt) && nodeName(stmt) === 'ExploreLikeBatchScheduler103') classes.push(stmt);\n    if (ts.isVariableStatement(stmt)) for (const d of stmt.declarationList.declarations) {\n      if (nodeName(d) === 'ExploreLikeBatchScheduler103' && d.initializer && ts.isClassExpression(d.initializer)) classes.push(d.initializer);\n    }\n  }\n  return one(classes, 'exact ExploreLikeBatchScheduler103');\n}\nconst edits = [];\nconst change = (node, text) => edits.push({ start: node.getStart(old), end: node.end, text });\nconst insert = (at, text) => edits.push({ start: at, end: at, text });\n\nconst oldBody = wrapper(old).body.statements;\nconst newBody = wrapper(fresh).body.statements;\nconst base = one(oldBody.filter(n => /^(const|let|var) response = await [\\w$]+\\.fetch\\(request, env, ctx\\);$/.test(n.getText(old))), 'exact base fetch boundary');\nconst baseName = base.getText(old).match(/await ([\\w$]+)\\.fetch/)[1];\nconst adapt = (s) => s.replace(/\\bbaseWorker\\b/g, baseName);\nconst curatedFns = ['materializeCuratedR2FromBase307', 'handleCuratedPublic307', 'writeCuratedSnapshot307', 'syncCuratedPublicationResults307', 'handleCurationMutation307', 'handleManagedCurated307'];\nfor (const name of curatedFns) change(named(old, name), adapt(named(fresh, name).getText(fresh)));\nfor (const name of ['handleCuratedRevision307', 'handleCuratedPublic307', 'handleCurationMutation307']) {\n  const find = (body, file) => one(body.filter(n => ts.isIfStatement(n) && n.getText(file).includes(name + '(')), name + ' dispatch');\n  change(find(oldBody, old), adapt(find(newBody, fresh).getText(fresh)));\n}\nconst visibility = (body,file) => body.findIndex(s => /^(const|let|var) isTrackVisibilityMutation307\\b/.test(s.getText(file)));\nconst before = visibility(oldBody, old);\nconst gateStart = visibility(newBody, fresh);\nconst legacyEnd = oldBody.indexOf(base);\nassert.equal(legacyEnd-before, 2, 'legacy visibility and batch declaration boundary');\nconst newPreflight = newBody.findIndex((n,i) => i > gateStart && n.getText(fresh).includes('CURATED_REPAIR_PREFLIGHT_REQUIRED_468'));\nassert(newPreflight > gateStart, 'exact new preflight');\nedits.push({ start: oldBody[before].getStart(old), end: oldBody[legacyEnd-1].end, text: adapt(newBody.slice(gateStart,newPreflight+1).map(n=>n.getText(fresh)).join('\\n')) });\nconst afterCall = (body,file) => one(body.filter(n=>ts.isIfStatement(n)&&n.getText(file).includes('await syncCuratedPublicationResults307')), 'publication after canonical response');\nconst newConfirm = one(newBody.filter(n=>ts.isIfStatement(n)&&n.getText(fresh).includes('curated-repair-468/confirm')), 'journal confirm');\nchange(afterCall(oldBody,old), adapt(newConfirm.getText(fresh) + '\\n' + afterCall(newBody,fresh).getText(fresh)));\n\nconst a = scheduler(old), b = scheduler(fresh);\nconst method = (cl,name) => one(cl.members.filter(n => ts.isMethodDeclaration(n) && nodeName(n) === name), 'DO ' + name);\nfor(const name of ['runCuratedRepair468', 'ensurePendingCuratedAlarm470']) {\n  assert(!a.members.some(n => nodeName(n) === name));\n  insert(a.members.end, '\\n' + adapt(method(b,name).getText(fresh)) + '\\n');\n}\nconst curFetch = one(method(b,'fetch').body.statements.filter(n=>ts.isIfStatement(n)&&n.getText(fresh).includes('CURATED_REPAIR_UNKNOWN_ROUTE_468')), 'exact DO repair route');\nconst oldFetch = method(a,'fetch');\nconst url = one(oldFetch.body.statements.filter(n=>/^(const|let|var) url = new URL\\(request.url\\);$/.test(n.getText(old))), 'exact DO request URL');\ninsert(url.end, '\\n' + curFetch.getText(fresh));\nconst finalize = method(a,'finalizeAggregate195');\nconst deleteAlarms = [];\nconst visits = n => {\n  if (ts.isExpressionStatement(n) && n.getText(old).includes('await this.ctx.storage.deleteAlarm()')) deleteAlarms.push(n);\n  ts.forEachChild(n, visits);\n};\nvisits(finalize);\nconst cleared = one(deleteAlarms,'exact like finalizer alarm delete');\ninsert(cleared.end, '\\n      await this.ensurePendingCuratedAlarm470();');\n\nconst oldAlarm = method(a,'alarm');\nconst origAlarm = oldAlarm.body.getText(old).slice(1,-1);\nassert(origAlarm.includes('await this.runAggregate194()') && origAlarm.includes('await this.finalizeAggregate195()'), 'legacy like alarm anchors');\nassert(!/releaseDue|ensurePublic|\\/public-release/.test(origAlarm), 'legacy alarm has an independently active public Window');\nchange(oldAlarm.body, `{\n    const configured = curatedSharedWriterEnabled471(this.env);\n    if (!configured) { ${origAlarm} }\n    else {\n      const hasCurated = Boolean(await this.ctx.storage.get(CURATED_REPAIR_KEY_468));\n      const activeLikeMarker = hasCurated && await this.ctx.storage.get(EXPLORE_LIKE_ACTIVE_SCHEDULE_KEY_194);\n      let likeFailure = null;\n      try {\n        if (!hasCurated || activeLikeMarker) { ${origAlarm} }\n      } catch (error) { likeFailure = error; }\n      try {\n        if (hasCurated) await this.runCuratedRepair468();\n      } catch (error) {\n        await this.ensurePendingCuratedAlarm470().catch(() => {});\n        if (!likeFailure) throw error;\n      }\n      if (likeFailure) throw likeFailure;\n    }\n  }`);\n\nconst scopedRuntime = (name, rename = {}) => {\n  const text = readFileSync(join(root, worker, 'runtime', name),'utf8');\n  const exports = [...text.matchAll(/^export (?:async )?(?:const|function) (\\w+)\\b/gm)].map(m=>m[1]);\n  assert(exports.length>=6, 'expected runtime exports');\n  const exposed = exports.map(n=>rename[n]??n).join(', ');\n  return `const { ${exposed} } = (() => {\\n${text.replace(/^export /gm,'')}\\nreturn { ${exports.map(n=>rename[n]?rename[n]+': '+n:n).join(', ')} };\\n})();\\n`;\n};\nconst curatedStart = newText.indexOf('const sharedCuratedEnabled466 = (env)');\nconst curatedEnd = newText.indexOf('async function validateExploreAuth307(',curatedStart);\nassert(curatedStart>=0&&curatedEnd>curatedStart,'exact standalone curated handlers');\nconst added = [scopedRuntime('curated-shared-canonical-466.mjs',{sharedCuratedEnabled466:'curatedFlagEnabled466'}), scopedRuntime('curated-projection-repair-468.mjs'), newText.slice(curatedStart,curatedEnd), named(fresh,'reserveDirectCuratedRepair469').getText(fresh),named(fresh,'finalizeDirectCuratedRepair469').getText(fresh)];\ninsert(oldText.length,'\\n'+adapt(added.join('\\n')));\nedits.sort((a,b)=>b.start-a.start || b.end-a.end);\nlet cursor = oldText.length, compiled = oldText;\nfor(const e of edits) {\n  assert(e.end<=cursor,'patch overlaps a previous region');\n  compiled=compiled.slice(0,e.start)+e.text+compiled.slice(e.end);\n  cursor=e.start;\n}\nparse(compiled);\nwriteFileSync(output,compiled);\nexecFileSync(process.execPath,['--check',output]);\nconst { verifyCuratedDirectPublicationRouting } = await import(pathToFileURL(resolve(root, 'scripts/lib/verify-curated-direct-publication-routing-20261128.mjs')));\nawait verifyCuratedDirectPublicationRouting(compiled);\nconsole.log('TEST_SCOPED_OVERLAY_SYNTAX_AND_PUBLICATION_ROUTING=PASS');\n");
  command(process.execPath, [patch, scratch, old, candidate]);
  console.log(JSON.stringify({ 
    worker, version: pinnedVersion, originalSha256: digest, 
    candidateSha256: createHash('sha256').update(readFileSync(candidate)).digest('hex'),
    productCommit: '74cc49ce451804e71002c585783449a1c8160f56', stage: 'offline exact candidate', 
    cloudflareWorkerGets: 1, deployments: 0, d1Queries: 0, runtimeMutations: 0
  }));
} finally {
  rmSync(scratch,{recursive:true,force:true});
}
