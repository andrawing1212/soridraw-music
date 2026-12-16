// OFFLINE only: reuse the pinned PREVIEW 102 content-only recipe against an
// exact historical Worker466 core inside the existing approved private workspace.
// No provider calls, filesystem writes, runtime flag changes, or deployment.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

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
  for (const [offset, [before, after]] of pairs.entries()) {
    requireCondition(occurrences(candidate, before) === 1, `ANCHOR_${offset + 2}`);
    candidate = candidate.replace(before, after);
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
  for (let offset = pairs.length - 1; offset >= 0; offset--) {
    const [before, after] = pairs[offset];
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
