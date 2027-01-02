// OFFLINE only: reuse the pinned PREVIEW 102 content-only recipe against an
// exact historical Worker466 core inside the existing approved private workspace.
// No provider calls, filesystem writes, runtime flag changes, or deployment.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createRequire } from 'node:module';

const corePins = Object.freeze({
  preview: '73b4aaab2ee73c026739edd970508cdffca610ae6c115050574d99293439773e',
  production: '4155a8afc7dba4293faa3c40f9e35aba382add0f391374214a8288c09e62e4ed',
});
const recipeBlobPin = '23f915030102d8377cbba4c6ad7d59aebec780ba';
const recipeUrl = new URL('../../preview-971b666f078a/cloudflare/explore-worker/patches/102-music-note-content-only-511.mjs', import.meta.url);
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const requireCondition = (ok, reason) => { if (!ok) throw Error(`CONTENT102_${reason}_HOLD`); };
const occurrences = (source, value) => source.split(value).length - 1;

// The archived patch is a pinned array of literal before/after pairs. Read only
// that expression, never execute the original script (which writes worker.js).
const readPinnedRecipe = () => {
  const recipe = readFileSync(recipeUrl, 'utf8');
  const content = Buffer.from(recipe, 'utf8');
  const blob = createHash('sha1').update(`blob ${content.length}\0`).update(content).digest('hex');
  requireCondition(blob === recipeBlobPin, 'RECIPE_PIN');
  const begin = 'const changes=[';
  const end = '\nfor(const [a,b] of changes){';
  requireCondition(occurrences(recipe, begin) === 1 && occurrences(recipe, end) === 1, 'RECIPE_BOUNDARY');
  const expression = recipe.slice(recipe.indexOf(begin), recipe.indexOf(end));
  requireCondition(expression.includes('changes.push(...['), 'RECIPE_SHAPE');
  const pairs = runInNewContext(`${expression}\nchanges;`, Object.create(null), { timeout: 1500 });
  requireCondition(Array.isArray(pairs) && pairs.length === 17 &&
    pairs.every(pair => Array.isArray(pair) && pair.length === 2 &&
      pair.every(s => typeof s === 'string' && s.length > 0)), 'RECIPE_PAIRS');
  // 102 also contained unrelated catalog genre/search fixes; those are not
  // authorized parts of the content-only 466 port and must not be imported.
  requireCondition(pairs[0][0].includes('catalogCursorPayload066') &&
    pairs[1][0].includes('artistTrackLists.flat()'), 'RECIPE_UNRELATED_FENCE');
  const contentPairs = pairs.slice(2);
  requireCondition(contentPairs.length === 15, 'RECIPE_CONTENT_COUNT');
  return contentPairs;
};

export const inspectPinnedContentRecipe102 = () => {
  const pairs = readPinnedRecipe();
  return {
    contentPairs: pairs.length, excludedUnrelatedPairs: 2,
    route: pairs.some(([, after]) => after.includes('handleMusicNotePublicationContent511')),
    readOnly: true, deployable: false,
  };
};

// Nonsecret diagnostic for the exact already-pinned 466 core. This never guesses
// a replacement or relaxes patchPinned466ContentOnly102's one-anchor contract.
// Counts allow the approved private runner to distinguish an absent/rewritten
// source anchor from duplicates without logging any private Worker source.
export function inspectPinned466ContentAnchors102(environment, bytes) {
  requireCondition(typeof environment === 'string' && Object.hasOwn(corePins, environment), 'ENV');
  requireCondition(Buffer.isBuffer(bytes), 'BYTES');
  const input = Buffer.from(bytes);
  requireCondition(sha256(input) === corePins[environment], 'CORE_PIN');
  const original = input.toString('utf8');
  requireCondition(Buffer.from(original).equals(input), 'UTF8');
  const pairs = readPinnedRecipe();
  const counts = pairs.map(([before, after], offset) => ({
    index: offset + 2,
    before: occurrences(original, before),
    after: occurrences(original, after),
  }));
  const first = counts[0];
  const firstFragments = {
    sharedFeedNext069: occurrences(original, 'function sharedFeedNext069('),
    optionsBranch: occurrences(original, "operation.kind === 'options'"),
    patchObjectBranch: occurrences(original, "operation.patch && typeof operation.patch === 'object'"),
    sharedFeedItemMerge: occurrences(original, 'sharedFeedId069(item) === trackId ? { ...item, ...patch } : item'),
  };
  return {
    environment, inputSha256: corePins[environment],
    firstAnchor: first, firstFragments,
    firstAnchorStatus: first.before === 1 ? 'EXACT' :
      first.before === 0 ? 'MISSING_OR_SOURCE_DRIFT' : 'DUPLICATE',
    otherAnchorsObservedInOriginal: counts.slice(1),
    // Later recipe pairs can depend on earlier replacements; zero on raw core
    // is NOT proof that those later replacements are incompatible.
    readOnly: true, privateSourceIncluded: false, deployable: false,
  };
}

// Index 2 on the historical 466 core has the same options-only merge but
// different comments, quote style, and local-variable suffixes. Port ONLY
// the pinned recipe's original merge expression when the surrounding
// single-function / private-card / options contract is exact.
const sharedFeedMergeBefore102 = 'sharedFeedId069(item) === trackId ? { ...item, ...patch } : item';
const sharedFeedMergeAfter102 = 'sharedFeedId069(item) === trackId ? (operation.contentOnly511 ? mergeMusicNotePublicContent511(item, patch) : { ...item, ...patch }) : item';

// Resolve the existing repository TypeScript parser only on this offline path.
// It must see the whole source, otherwise a marker inside an already-open
// comment or string can masquerade as a function declaration.
function requireActualSharedFeedFunction102(source, start, position) {
  let ts;
  try { ts = createRequire(import.meta.url)('typescript'); }
  catch { requireCondition(false, 'INDEX2_PARSER_UNAVAILABLE'); }
  const file = ts.createSourceFile('worker.js', source, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
  requireCondition(file.parseDiagnostics.length === 0, 'INDEX2_SOURCE_SYNTAX');
  const find = node => {
    if (node.pos > start || node.end <= start) return undefined;
    if (ts.isFunctionDeclaration(node) && node.name?.text === 'sharedFeedNext069' &&
        node.getStart(file) === start && node.body) return node;
    return ts.forEachChild(node, find);
  };
  const declaration = find(file);
  requireCondition(!!declaration && declaration.body.getStart(file) < position &&
    position < declaration.body.end, 'INDEX2_FUNCTION_SCOPE');
}

// Mask strings/comments so braces are only interpreted as actual source code.
// Unsupported template syntax is refused rather than guessed.
function maskSharedFeedGuardCode102(source, start, end) {
  const text = source.slice(start, end), masked = text.split('');
  let mode = 'code', quote = '', escaped = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i], next = text[i + 1];
    if (mode === 'line') {
      if (ch === '\n') mode = 'code';
      else masked[i] = ' ';
      continue;
    }
    if (mode === 'block') {
      if (ch === '*' && next === '/') {
        masked[i] = masked[++i] = ' ';
        mode = 'code';
      } else if (ch !== '\n') masked[i] = ' ';
      continue;
    }
    if (mode === 'quoted') {
      if (ch !== '\n') masked[i] = ' ';
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) { mode = 'code'; quote = ''; }
      continue;
    }
    if (ch === '/' && next === '/') { masked[i] = masked[++i] = ' '; mode = 'line'; continue; }
    if (ch === '/' && next === '*') { masked[i] = masked[++i] = ' '; mode = 'block'; continue; }
    if (ch === "'" || ch === '"') { masked[i] = ' '; quote = ch; mode = 'quoted'; continue; }
    requireCondition(ch.charCodeAt(0) !== 96, 'INDEX2_COMPLEX_SYNTAX');
  }
  requireCondition(mode === 'code' || mode === 'line', 'INDEX2_UNCLOSED_LITERAL');
  return masked.join('');
}
function requireSharedFeedOpenBlock102(code, open, end, reason) {
  let depth = 0;
  requireCondition(code[open] === '{' && open < end, reason);
  for (let i = open; i < end; i++) {
    if (code[i] === '{') depth++;
    else if (code[i] === '}') depth--;
    requireCondition(depth > 0, reason);
  }
  return depth;
}
export function selectPinnedSharedFeedOptionsPair102(source, before, after) {
  requireCondition(typeof source === 'string' && typeof before === 'string' &&
    typeof after === 'string', 'INDEX2_TYPE');
  requireCondition(occurrences(before, sharedFeedMergeBefore102) === 1 &&
    before.replace(sharedFeedMergeBefore102, sharedFeedMergeAfter102) === after,
  'INDEX2_RECIPE_DELTA');
  requireCondition(occurrences(source, 'function sharedFeedNext069(') === 1,
    'INDEX2_FUNCTION');
  requireCondition(occurrences(source, sharedFeedMergeBefore102) === 1 &&
    occurrences(source, sharedFeedMergeAfter102) === 0, 'INDEX2_MERGE');
  const start = source.indexOf('function sharedFeedNext069(');
  const position = source.indexOf(sharedFeedMergeBefore102);
  requireCondition(position > start && position - start < 12000, 'INDEX2_SCOPE');
  requireActualSharedFeedFunction102(source, start, position);
  const masked = maskSharedFeedGuardCode102(source, start, position + sharedFeedMergeBefore102.length);
  const relativePosition = position - start;
  requireCondition(masked.slice(relativePosition, relativePosition + sharedFeedMergeBefore102.length) === sharedFeedMergeBefore102, 'INDEX2_MERGE_CODE');
  const prefix = source.slice(start, position);
  const functionHeader = /^function\s+sharedFeedNext069\s*\([^)]*\)\s*\{/.exec(masked);
  requireCondition(!!functionHeader, 'INDEX2_FUNCTION_SCOPE');
  const functionOpen = functionHeader[0].length - 1;
  requireSharedFeedOpenBlock102(masked, functionOpen, relativePosition, 'INDEX2_FUNCTION_SCOPE');
  const matches = [...prefix.matchAll(/if\s*\(\s*operation\.kind\s*===\s*(['"])options\1\s*\)\s*\{/g)]
    .filter(match => masked.slice(match.index, match.index + 2) === 'if' && masked[match.index + match[0].length - 1] === '{');
  requireCondition(matches.length === 1, 'INDEX2_OPTIONS_KIND');
  const open = matches[0].index + matches[0][0].length - 1;
  requireCondition(open > functionOpen && relativePosition - open < 1200, 'INDEX2_OPTIONS_SCOPE');
  requireSharedFeedOpenBlock102(masked, open, relativePosition, 'INDEX2_OPTIONS_SCOPE');
  const code = masked.slice(open + 1, relativePosition);
  const original = prefix.slice(open + 1);
  const guard = /if\s*\(\s*!existing\s*\)\s*return\s+null\s*;/.exec(code);
  requireCondition(!!guard, 'INDEX2_NO_UPSERT');
  const patchGuard = /operation\.patch\s*&&\s*typeof\s+operation\.patch\s*===/.exec(code);
  requireCondition(!!patchGuard &&
    /operation\.patch\s*&&\s*typeof\s+operation\.patch\s*===\s*(['"])object\1/.test(original),
    'INDEX2_PATCH_SCOPE');
  // The source guard and patch declaration must belong directly to the same
  // options block, not nested dead code or a sibling branch.
  requireCondition(requireSharedFeedOpenBlock102(masked, open, open + 1 + guard.index,
    'INDEX2_NO_UPSERT') === 1, 'INDEX2_NO_UPSERT');
  requireCondition(patchGuard.index > guard.index &&
    requireSharedFeedOpenBlock102(masked, open, open + 1 + patchGuard.index,
      'INDEX2_PATCH_SCOPE') === 1, 'INDEX2_PATCH_SCOPE');
  // The returned exact old/new expression is a subset of the pinned recipe,
  // not an inferred or generalized patch. Caller keeps full SHA and reversal.
  return [sharedFeedMergeBefore102, sharedFeedMergeAfter102];
}

// Index 3: the historical core inserts a build name assignment between the
// functions. Change only the exact declaration, after checking its direct
// guard and feed targets against the pinned recipe's parsed prefix.
const feedDeclarationBefore102 = 'async function syncExploreFeedR2OptionPatch043Core044(env, trackId, patch) {';
const feedDeclarationAfter102 = 'async function syncExploreFeedR2OptionPatch043Core044(env, trackId, patch, contentOnly511 = false) {';
export function selectPinnedFeedDeclarationPair102(source, before, after) {
  requireCondition(occurrences(before, feedDeclarationBefore102) === 1 &&
    before.replace(feedDeclarationBefore102, feedDeclarationAfter102) === after, 'INDEX3_RECIPE_DELTA');
  requireCondition(occurrences(source, feedDeclarationBefore102) === 1 &&
    occurrences(source, feedDeclarationAfter102) === 0, 'INDEX3_DECLARATION');
  let ts;
  try { ts = createRequire(import.meta.url)('typescript'); }
  catch { requireCondition(false, 'INDEX3_PARSER_UNAVAILABLE'); }
  const parse = text => {
    const file = ts.createSourceFile('worker.js', text, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
    requireCondition(file.parseDiagnostics.length === 0, 'INDEX3_SOURCE_SYNTAX');
    return file;
  };
  const file = parse(source);
  const name = 'syncExploreFeedR2OptionPatch043Core044';
  const declarations = [];
  const visit = node => {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) declarations.push(node);
    ts.forEachChild(node, visit);
  };
  visit(file);
  const target = declarations[0];
  requireCondition(declarations.length === 1 && target.body &&
    target.getStart(file) === source.indexOf(feedDeclarationBefore102) &&
    target.body.getStart(file) === target.getStart(file) + feedDeclarationBefore102.length - 1 &&
    target.parameters.length === 3 && target.parameters.every((p, i) =>
      ts.isIdentifier(p.name) && p.name.text === ['env', 'trackId', 'patch'][i] && !p.initializer && !p.dotDotDotToken),
    'INDEX3_FUNCTION_SCOPE');
  // Complete only the public recipe's unfinished callback for syntax parsing.
  // Compare tokens within the three direct statements up to its arrow; quote
  // spelling and trivia are not semantic, no other source is rewritten.
  const reference = parse(before.slice(before.indexOf(feedDeclarationBefore102)) + 'null)));\n}');
  const expected = reference.statements[0];
  const prefix = (fn, parsed) => {
    const [guardInit, guard, results] = fn.body.statements;
    requireCondition(guardInit && guard && results && ts.isVariableStatement(results) &&
      results.declarationList.declarations.length === 1, 'INDEX3_DIRECT_PREFIX');
    const awaitCall = results.declarationList.declarations[0].initializer;
    const outer = awaitCall && ts.isAwaitExpression(awaitCall) ? awaitCall.expression : undefined;
    const map = outer && ts.isCallExpression(outer) && outer.arguments.length === 1 ? outer.arguments[0] : undefined;
    const arrow = map && ts.isCallExpression(map) && map.arguments.length === 1 ? map.arguments[0] : undefined;
    requireCondition(arrow && ts.isArrowFunction(arrow), 'INDEX3_SORT_CALLBACK');
    const tokens = [];
    const collect = node => {
      if (node.getStart(parsed) >= arrow.equalsGreaterThanToken.end) return;
      const children = node.getChildren(parsed);
      if (children.length) { children.forEach(collect); return; }
      const raw = node.getText(parsed);
      if (raw) tokens.push([node.kind, ts.isStringLiteral(node) ? node.text : raw]);
    };
    [guardInit, guard, results].forEach(collect);
    return JSON.stringify(tokens);
  };
  requireCondition(prefix(target, file) === prefix(expected, reference), 'INDEX3_DIRECT_PREFIX');
  return [feedDeclarationBefore102, feedDeclarationAfter102];
}

export function patchPinned466ContentOnly102(environment, bytes) {
  requireCondition(typeof environment === 'string' && Object.hasOwn(corePins, environment), 'ENV');
  requireCondition(Buffer.isBuffer(bytes), 'BYTES');
  const input = Buffer.from(bytes);
  requireCondition(sha256(input) === corePins[environment], 'CORE_PIN');
  const original = input.toString('utf8');
  requireCondition(Buffer.from(original).equals(input), 'UTF8');
  requireCondition(!original.includes('handleMusicNotePublicationContent511'), 'ALREADY_PRESENT');
  let candidate = original;
  const pairs = readPinnedRecipe();
  const appliedPairs = [];
  for (const [offset, [before, after]] of pairs.entries()) {
    const [selectedBefore, selectedAfter] = occurrences(candidate, before) === 0 && offset === 0
      ? selectPinnedSharedFeedOptionsPair102(candidate, before, after)
      : occurrences(candidate, before) === 0 && offset === 1
        ? selectPinnedFeedDeclarationPair102(candidate, before, after)
        : [before, after];
    requireCondition(occurrences(candidate, selectedBefore) === 1, `ANCHOR_${offset + 2}`);
    candidate = candidate.replace(selectedBefore, selectedAfter);
    appliedPairs.push([selectedBefore, selectedAfter]);
  }
  requireCondition(candidate !== original, 'EMPTY_DELTA');
  requireCondition(occurrences(candidate, 'async function handleMusicNotePublicationContent511(') === 1 &&
    occurrences(candidate, 'if (url.pathname === "/v1/music-note-publication-content" && request.method === "POST")') === 1 &&
    candidate.includes("AND is_public=1 AND status='published' AND updated_at IS ? RETURNING *"), 'CONTENT_ROUTE');
  // This patch never grants public visibility or shares options; private-core
  // executable/cost/visibility tests remain prerequisites before any rollout.
  const output = Buffer.from(candidate, 'utf8');
  requireCondition(!output.equals(input), 'REVERSAL');
  let reversed = candidate;
  for (let offset = appliedPairs.length - 1; offset >= 0; offset--) {
    const [before, after] = appliedPairs[offset];
    requireCondition(occurrences(reversed, after) === 1, `REVERSE_ANCHOR_${offset + 2}`);
    reversed = reversed.replace(after, before);
  }
  requireCondition(reversed === original, 'REVERSAL');
  return {
    bytes: output, environment, originalSha256: sha256(input), candidateSha256: sha256(output),
    contentPairs: pairs.length, excludedUnrelatedPairs: 2,
    // Private approved runner must confirm current traffic, exact dependencies,
    // syntax, integration, idempotence, actual settlement and physical cost.
    currentTrafficVerified: false, sourceDependenciesVerified: false,
    settlementVerified: false, physicalCostVerified: false, deployable: false,
  };
}
