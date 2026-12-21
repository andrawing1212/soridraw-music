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

// Count bindings, not references or object keys. Include nested blocks, patterns,
// function parameters and catch bindings even when they shadow an outer pivot.
function declares(pattern, name) {
  switch (pattern?.type) {
    case 'Identifier': return pattern.name === name;
    case 'AssignmentPattern': return declares(pattern.left, name);
    case 'RestElement': return declares(pattern.argument, name);
    case 'ArrayPattern': return pattern.elements.some(p => declares(p, name));
    case 'ObjectPattern': return pattern.properties.some(p => declares(p.type === 'Property' ? p.value : p, name));
    default: return false;
  }
}

// Use only the reproduced 95f2d4d77 reference's own AST boundaries. A later
// statement, nested declaration or comment must never stand in for a missing one.
function referenceParts(canonical, parse, check) {
  const tree = parse(canonical, { sourceType: 'module', ecmaVersion: 'latest' });
  const top = tree.body;
  const requireBoundary = ok => check(ok, 'REFERENCE_BOUNDARY');
  const text = node => canonical.slice(node.start, node.end);
  function uniqueAt(scope, needle, position) {
    const segment = text(scope);
    const offset = position - scope.start;
    requireBoundary(offset >= 0 && segment.startsWith(needle, offset) &&
      segment.indexOf(needle) === offset && segment.lastIndexOf(needle) === offset);
  }
  function handler(name) {
    const hits = top.filter(n => n.type === 'FunctionDeclaration' && n.id.name === name);
    requireBoundary(hits.length === 1);
    uniqueAt(tree, 'async function ' + name + '(', hits[0].start);
    return hits[0];
  }
  function registration(fn) {
    const next = top[top.indexOf(fn) + 1];
    const name = fn.id.name;
    const call = '__name(' + name + ', "' + name + '");';
    requireBoundary(next?.type === 'ExpressionStatement' && next.start === fn.end + 1 && text(next) === call);
    uniqueAt(tree, '__name(' + name + ',', next.start);
  }
  const nick = handler('handleMyProfileNicknameOnly097');
  const update = handler('handleMyProfileUpdate');
  const ensure = handler('ensureOwnProfileRowForMedia098');
  const upload = handler('handleProfileMediaUpload');
  const batch = handler('handleProfileMediaBatchUpload248');
  const get = handler('handleProfileMediaGet');
  registration(nick);
  registration(ensure);
  registration(upload);
  requireBoundary(top[top.indexOf(nick) + 2] === update && top[top.indexOf(ensure) + 2] === upload &&
    top[top.indexOf(batch) + 1] === get && canonical.slice(batch.end, get.start) === '\n\n');

  const marker = '// SORIDRAW_PROFILE_NICKNAME_ONLY_097_20261222';
  const previous = top[top.indexOf(nick) - 1];
  const helperStart = previous.end + 2;
  uniqueAt({ start: previous.end, end: update.start }, marker, helperStart);
  requireBoundary(helperStart < nick.start && canonical.split(marker).length - 1 === 2);
  const [media, mode, nickname, guard] = update.body.body.slice(4, 8);
  requireBoundary(media?.declarations?.[0]?.id.name === 'media252' && mode?.type === 'IfStatement' &&
    nickname?.declarations?.length === 1 && nickname.declarations[0].id.name === 'nickname' &&
    guard?.type === 'IfStatement' && text(guard.test) === '!nickname || nickname.length > 40');
  const modeStart = media.end + 3;
  uniqueAt(update, marker, modeStart);
  const condition = 'if (!mutation252 && body && Object.prototype.hasOwnProperty.call(body, "mode"))';
  uniqueAt(update, condition, mode.start);
  uniqueAt(tree, condition, mode.start);
  uniqueAt(update, 'const nickname = ', nickname.start);
  // Six other functions in the reviewed blob legitimately declare nickname.
  // None may substitute for the update boundary or introduce an extra match.
  requireBoundary(canonical.split('const nickname = ').length - 1 === 7);
  requireBoundary(mode.start === modeStart + marker.length + 3 && nickname.start === mode.end + 3);

  const contract = top[top.indexOf(ensure) - 1];
  const contractMarker = '// SORIDRAW_PROFILE_MEDIA_PRIVATE_SAFE_098_20261222\n';
  const singleStart = contract.start - contractMarker.length;
  requireBoundary(contract.type === 'VariableDeclaration' && text(contract) === 'const PROFILE_MEDIA_CONTRACT_098 = "private-safe-098";' &&
    contract.end + 1 === ensure.start && top[top.indexOf(contract) - 1].end + 2 === singleStart);
  uniqueAt(tree, contractMarker + 'const PROFILE_MEDIA_CONTRACT_098', singleStart);
  uniqueAt(tree, 'const PROFILE_MEDIA_CONTRACT_098', contract.start);
  return {
    helper: canonical.slice(helperStart, update.start),
    mode: canonical.slice(modeStart, nickname.start),
    single: canonical.slice(singleStart, upload.end),
    dual: text(batch),
  };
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

  // Starts from the probe. Exclusive ends and lengths from the independently
  // reconstructed keepNames fixture, checked before replacing any code.
  function pinned(stmt, start, end, length) {
    return offset(stmt.start) === start && offset(stmt.end) === end && Buffer.byteLength(text(stmt)) === length;
  }
  function pivot(fn, name, start, end, length) {
    const hits = [];
    for (const handler of functions) {
      visit(handler, stmt => {
        if (stmt.type === 'VariableDeclaration') {
          for (const decl of stmt.declarations) if (declares(decl.id, name)) hits.push({ handler, stmt });
        } else if (declares(stmt.param, name) || stmt.params?.some(p => declares(p, name)) ||
          (stmt.type !== 'VariableDeclarator' && declares(stmt.id, name))) {
          hits.push({ handler, stmt });
        }
      });
    }
    // The existing full-save recovery is a separate nested binding in update.
    // Only its exact statement is allowed alongside the batch pivot.
    if (name === 'writeProfileRecovery251') {
      const other = hits.shift();
      check(other?.handler === update && other.stmt.type === 'VariableDeclaration' &&
        other.stmt.declarations.length === 1 && other.stmt.declarations[0].id.name === name &&
        !update.body.body.includes(other.stmt) && pinned(other.stmt, 801800, 802428, 628), 'ACTIVE_PIVOT_' + name);
    }
    const stmt = hits[0]?.stmt;
    check(hits.length === 1 && hits[0].handler === fn && fn.body.body.includes(stmt) &&
      stmt.type === 'VariableDeclaration' && stmt.declarations.length === 1 &&
      stmt.declarations[0].id.name === name && pinned(stmt, start, end, length), 'ACTIVE_PIVOT_' + name);
    return stmt;
  }
  const delegated = pivot(update, 'delegatedAuth252', 792513, 792571, 58);
  const media = pivot(update, 'media252', 792897, 793001, 104);
  const nickname = pivot(update, 'nickname', 793004, 793077, 73);
  const guards = [];
  visit(update, stmt => {
    if (stmt.type !== 'IfStatement') return;
    let found = false;
    visit(stmt.test, n => { if (n.type === 'Identifier' && n.name === 'nickname') found = true; });
    if (found) guards.push(stmt);
  });
  check(guards.length === 1 && pinned(guards[0], 793080, 793246, 166) &&
    text(guards[0].test) === '!nickname || nickname.length > 40', 'ACTIVE_NICKNAME_GUARD');
  const tokens = code => [...tokenizer(code, { ecmaVersion: 'latest' })].map(t => code.slice(t.start, t.end)).join(' ');
  check(text(pivot(upload, 'baseline251', 823887, 823910, 23)) === 'let baseline251 = null;' &&
    text(pivot(batch, 'baselineBatch251', 835811, 835839, 28)) === 'let baselineBatch251 = null;', 'ACTIVE_BASELINE');
  function writer(fn, name, start, end, length, recovery) {
    const stmt = pivot(fn, name, start, end, length);
    const env = fn.params[1]?.name;
    const auth = fn.body.body[0]?.declarations?.[0]?.id.name;
    check(env && auth, 'ACTIVE_WRITERS');
    const columns = fn === upload ? '${column} = ?' : 'avatar_url = ?, background_url = ?';
    const urls = fn === upload ? 'publicUrl' : 'avatarUrl, backgroundUrl';
    const expected = 'const ' + name + ' = __name(async () => await ' + env + '.DB.prepare(`\n' +
      '    UPDATE public_profiles\n    SET ' + columns + ', profile_customized = 1, ' +
      (recovery ? 'is_public = 1, ' : '') + 'updated_at = ?\n    WHERE uid = ?\n  `)' +
      '.bind(' + urls + ', now, ' + auth + '.uid).run(), "' + name + '");';
    check(tokens(text(stmt)) === tokens(expected), 'ACTIVE_WRITERS');
  }
  writer(upload, 'writeMediaWarm251', 824087, 824349, 262, false);
  writer(upload, 'writeMediaRecovery251', 824352, 824637, 285, true);
  writer(batch, 'writeProfile248', 836031, 836325, 294, false);
  writer(batch, 'writeProfileRecovery251', 836328, 836653, 325, true);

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
  check(tokens(text(delegated)) === tokens(adapt('const delegatedAuth252 = mutation252?.authContext || null;')) &&
    tokens(text(auth)) === tokens(adapt('const authContext = delegatedAuth252 || await requireExploreAuth(request);')) &&
    tokens(text(body)) === tokens(adapt('const body = mutation252?.body && typeof mutation252.body === "object" ? mutation252.body : await readJsonBody(request, 8192);')) &&
    tokens(text(media)) === tokens(adapt('const media252 = mutation252?.media && typeof mutation252.media === "object" ? mutation252.media : null;')) &&
    tokens(text(nickname)) === tokens(adapt('const nickname = String(body.nickname || "").trim().replace(/\\s+/g, " ");')), 'ACTIVE_UPDATE_BINDINGS');

  const { helper, mode, single, dual } = referenceParts(canonical, parse, check);
  return source.slice(0, update.start) + helper + source.slice(update.start, nickname.start) + adapt(mode) +
    source.slice(nickname.start, upload.start) + single + source.slice(upload.end, batch.start) +
    dual + source.slice(batch.end);
}
