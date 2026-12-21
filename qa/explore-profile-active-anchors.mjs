// #1603 / run 50880432869. Offsets are UTF-8 bytes, not Acorn string indices.
// The caller pins the complete inventory before entering this in-memory transform.
import { createRequire } from 'node:module';

const boundaries = [
  ['handleMyProfileUpdate', 792432, 804854],
  ['handleProfileMediaUpload', 821886, 825615],
  ['handleProfileMediaBatchUpload248', 833041, 837741],
  ['handleProfileMediaGet', 837820, 839208],
];
const family = /^(?:handleMyProfileUpdate|handleProfileMedia(?:Upload|BatchUpload|Get))\d*$/;
const dependencies = [
  'throwApi', 'json', 'parseProfileGenres', 'patchPublicProfileBundle245',
  'isExploreR2CatalogEnabled066', 'syncExploreCatalogArtist066',
  'invalidatePublicProfileFirstViewEdgeCache', 'fetchFirestoreDocument',
  'firstNonEmptyString', 'requireExploreAuth', 'enforceUserRateLimit',
  'getProfileMediaKey', 'refreshOrPrebuildPublicProfileFirstView',
];

function visit(node, callback) {
  if (!node?.type) return;
  callback(node);
  for (const child of Object.values(node)) {
    if (Array.isArray(child)) child.forEach(item => visit(item, callback));
    else if (child?.type) visit(child, callback);
  }
}

export function rewriteActive(source, canonical, check) {
  // Same integrity-pinned parser as the read-only probe. Never evaluate active JS.
  const { parse, tokenizer } = createRequire(import.meta.url)('acorn');
  let tree;
  try {
    tree = parse(source, { sourceType: 'module', ecmaVersion: 'latest' });
  } catch {
    check(false, 'CORE_SYNTAX');
  }
  const offset = i => Buffer.byteLength(source.slice(0, i));
  const text = node => source.slice(node.start, node.end);
  const functions = [];
  visit(tree, node => {
    if (node.type === 'FunctionDeclaration' && family.test(node.id?.name)) functions.push(node);
  });
  check(functions.length === boundaries.length, 'ACTIVE_FUNCTION_COUNT');
  boundaries.forEach(([name, start, end], i) => {
    const fn = functions[i];
    check(fn.id.name === name && tree.body.includes(fn) && fn.async && !fn.generator &&
      offset(fn.start) === start && offset(fn.end) === end, 'ACTIVE_FUNCTION_BOUNDARY');
  });
  const [update, upload, batch] = functions;
  const registration = tree.body[tree.body.indexOf(upload) + 1];
  check(registration?.type === 'ExpressionStatement' && offset(registration.start) === 825616 &&
    text(registration) === '__name(handleProfileMediaUpload, "handleProfileMediaUpload");', 'ACTIVE_REGISTRATION');
  const globals = tree.body.filter(s => s.type === 'FunctionDeclaration').map(s => s.id.name);
  const vars = tree.body.filter(s => s.type === 'VariableDeclaration').flatMap(s => s.declarations.map(d => d.id.name));
  for (const name of dependencies) check(globals.filter(n => n === name).length === 1, 'ACTIVE_DEPENDENCY');
  for (const name of ['RATE_LIMITS', '__name']) check(vars.filter(n => n === name).length === 1, 'ACTIVE_DEPENDENCY');

  function pivot(fn, name, position) {
    const hits = [];
    for (const handler of functions) {
      for (const stmt of handler.body.body) {
        if (stmt.type !== 'VariableDeclaration') continue;
        for (const decl of stmt.declarations) if (decl.id.name === name) hits.push(stmt);
      }
    }
    check(hits.length === 1 && fn.body.body.includes(hits[0]) && hits[0].declarations.length === 1 &&
      offset(hits[0].start) === position, 'ACTIVE_PIVOT_' + name);
    return hits[0];
  }
  const delegated = pivot(update, 'delegatedAuth252', 792513);
  const media = pivot(update, 'media252', 792897);
  const nickname = pivot(update, 'nickname', 793004);
  const guards = update.body.body.filter(stmt => {
    if (stmt.type !== 'IfStatement') return false;
    let found = false;
    visit(stmt.test, n => { if (n.type === 'Identifier' && n.name === 'nickname') found = true; });
    return found;
  });
  check(guards.length === 1 && offset(guards[0].start) === 793080 &&
    text(guards[0].test) === '!nickname || nickname.length > 40', 'ACTIVE_NICKNAME_GUARD');
  for (const [fn, baseline, warm, recovery, a, b, c] of [
    [upload, 'baseline251', 'writeMediaWarm251', 'writeMediaRecovery251', 823887, 824087, 824352],
    [batch, 'baselineBatch251', 'writeProfile248', 'writeProfileRecovery251', 835811, 836031, 836328],
  ]) {
    check(text(pivot(fn, baseline, a)) === 'let ' + baseline + ' = null;', 'ACTIVE_BASELINE');
    const safe = text(pivot(fn, warm, b));
    const fallback = text(pivot(fn, recovery, c));
    check(safe.includes('UPDATE public_profiles') && !safe.includes('is_public') &&
      fallback.includes('UPDATE public_profiles') && fallback.includes('is_public = 1'), 'ACTIVE_WRITERS');
  }

  // Resolve the active lexical bindings, including shortened local names. Keep
  // delegated saves, authentication and the complete legacy 40-character path.
  const [request, env, cors, mutation] = update.params;
  const [first, auth, limit, body, mediaStmt, nicknameStmt, guard] = update.body.body;
  check(update.params.length === 4 && mutation.type === 'AssignmentPattern' && text(mutation.right) === 'null' &&
    first === delegated && limit?.type === 'IfStatement' && mediaStmt === media && nicknameStmt === nickname && guard === guards[0] &&
    auth?.declarations?.length === 1 && body?.declarations?.length === 1, 'ACTIVE_UPDATE_LAYOUT');
  const bindings = { request, env, cors, mutation252: mutation.left,
    authContext: auth.declarations[0].id, body: body.declarations[0].id };
  for (const node of Object.values(bindings)) check(node.type === 'Identifier', 'ACTIVE_BINDING');
  const adapt = code => code.replace(/(?<!\.)\b(request|env|cors|mutation252|authContext|body)\b/g, name => bindings[name].name);
  const tokens = code => [...tokenizer(code, { ecmaVersion: 'latest' })].map(t => code.slice(t.start, t.end)).join(' ');
  check(tokens(text(delegated)) === tokens(adapt('const delegatedAuth252 = mutation252?.authContext || null;')) &&
    tokens(text(auth)) === tokens(adapt('const authContext = delegatedAuth252 || await requireExploreAuth(request);')) &&
    tokens(text(body)) === tokens(adapt('const body = mutation252?.body && typeof mutation252.body === "object" ? mutation252.body : await readJsonBody(request, 8192);')) &&
    tokens(text(nickname)).startsWith(tokens(adapt('const nickname = String(body.nickname || "").trim()'))), 'ACTIVE_UPDATE_BINDINGS');

  // Only take code from the fully reproduced #2144 + #2146 Git reference.
  // Preserve all name registrations between handlers and every byte of GET.
  function between(start, end, from = 0) {
    const left = canonical.indexOf(start, from);
    const right = canonical.indexOf(end, left + start.length);
    check(left >= from && right > left, 'REFERENCE_BOUNDARY');
    return canonical.slice(left, right);
  }
  const marker = '// SORIDRAW_PROFILE_NICKNAME_ONLY_097_20261222';
  const updateStart = 'async function handleMyProfileUpdate(';
  const helper = between(marker, updateStart);
  const mode = between(marker, 'const nickname = ', canonical.indexOf(updateStart));
  const single = between('// SORIDRAW_PROFILE_MEDIA_PRIVATE_SAFE_098_20261222\nconst PROFILE_MEDIA_CONTRACT_098',
    '\n__name(handleProfileMediaUpload,');
  const dual = between('async function handleProfileMediaBatchUpload248(', '\n\nasync function handleProfileMediaGet(');
  return source.slice(0, update.start) + helper + source.slice(update.start, nickname.start) + adapt(mode) +
    source.slice(nickname.start, upload.start) + single + source.slice(upload.end, batch.start) +
    dual + source.slice(batch.end);
}
