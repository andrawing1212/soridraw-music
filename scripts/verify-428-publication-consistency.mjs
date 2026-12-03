import assert from 'node:assert/strict';
import fs from 'node:fs';

const publication = fs.readFileSync('src/services/explorePublicationService.ts', 'utf8');
const favorites = fs.readFileSync('src/pages/FavoritesPage.tsx', 'utf8');
const title = fs.readFileSync('src/lib/exploreTitleDisplay.ts', 'utf8');

function functionRange(source, name) {
  const needles = [`export const ${name} =`, `const ${name} =`, `function ${name}(`, `async function ${name}(`];
  let start = -1;
  for (const needle of needles) {
    start = source.indexOf(needle);
    if (start >= 0) break;
  }
  assert.ok(start >= 0, `${name} must exist`);
  const brace = source.indexOf('{', start);
  let depth = 0, quote = '', escaped = false, comment = '';
  for (let i = brace; i < source.length; i += 1) {
    const ch = source[i], next = source[i + 1];
    if (comment === 'line') { if (ch === '\n') comment = ''; continue; }
    if (comment === 'block') { if (ch === '*' && next === '/') { comment = ''; i += 1; } continue; }
    if (quote) { if (escaped) escaped = false; else if (ch === '\\') escaped = true; else if (ch === quote) quote = ''; continue; }
    if (ch === '/' && next === '/') { comment = 'line'; i += 1; continue; }
    if (ch === '/' && next === '*') { comment = 'block'; i += 1; continue; }
    if (ch === "'" || ch === '"' || ch === '`') { quote = ch; continue; }
    if (ch === '{') depth += 1;
    if (ch === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`${name} did not terminate`);
}

const overlay = functionRange(publication, 'overlayPendingPublicationStates');
assert.match(overlay, /pending\.baseState/);
assert.doesNotMatch(overlay, /next\[pending\.sourceId\] = \{ \.\.\.pending\.desiredState \}/,
  'pending desired state must not be painted as confirmed');

const queue = functionRange(publication, 'queuePublicationMutation');
assert.match(queue, /persistPublicationOutbox/);
assert.match(queue, /return \{ \.\.\.baseState \}/);
assert.doesNotMatch(queue, /patchPublicationStateBySourceId/,
  'queueing retry intent must not mutate confirmed publication cache');

const flush = functionRange(publication, 'flushPendingExplorePublicationsForPageExit');
assert.match(flush, /states\[pending\.sourceId\] = \{ \.\.\.pending\.baseState \}/,
  'failed row must restore confirmed base');
assert.match(flush, /states\[pending\.sourceId\] = \{ \.\.\.confirmed \}/,
  'successful row must persist only confirmed server state');
assert.match(flush, /if \(confirmed\.status === 'private'\)/);
assert.doesNotMatch(flush, /visibleState/,
  'pending desired state must not drive Feed/Profile cache mutation');

const refresh = functionRange(publication, 'refreshExploreMusicNotePublicationContent428');
assert.match(refresh, /\/v1\/music-note-publication-content/);
assert.match(refresh, /sourceType: 'music_note'/);
assert.match(refresh, /patchExploreFeedSessionCachesRow/);
assert.match(refresh, /patchExplorePublicProfileFirstViewTrack/);
assert.doesNotMatch(refresh, /upsertExplore|publishPublicationSyncBestEffort|patchPublicationStateBySourceId|\/v1\/publications/);
const explicit = functionRange(publication, 'publishExploreMusicNoteTitleAndOptions428');
assert.match(explicit, /\/v1\/publications/);
for (const forbidden of ['getDocs(', 'collection(', 'collectionGroup(', 'writeBatch(']) {
  assert.ok(!refresh.includes(forbidden), `public metadata refresh must remain exact-item: ${forbidden}`);
}

const detailFlush = functionRange(favorites, 'flushFavoriteDetailPendingPatch');
assert.match(detailFlush, /await updateFavorite\(pending\.songId, pending\.updates\)[\s\S]*refreshExploreMusicNotePublicationContent428/,
  'public metadata refresh must happen only after canonical Music Note settlement');
// The shared settlement helper now owns the publication guard. Preserve the
// original canonical-first contract and check that neither a projection error
// nor a failed local ACK can re-enter the canonical mutation.
const projectionStart = favorites.indexOf('const refreshExploreMusicNotePublicationContent428AfterSettlement=async');
const projectionEnd = favorites.indexOf('const restoreDefinitelyRejectedDetailDraft=', projectionStart);
assert.ok(projectionStart >= 0 && projectionEnd > projectionStart);
const projection = favorites.slice(projectionStart, projectionEnd);
assert.match(projection, /if\(recoveringProjection\|\|\(publicationState\?\.status==='public'&&publicationState\.registered\)\)/);
assert.match(projection, /publicationState=recoveringProjection\?null:await getExploreMusicNotePublicationStateForSettlement\(user,sourceId\)/);
assert.match(projection, /await refreshExploreMusicNotePublicationContent428\(user,sourceId,publicationState,\{/);
assert.match(projection, /local\.settlement\?\.attemptId!==attemptId\)throw/);
assert.match(projection, /recoveringProjection=local\.settlement\.publicationStage==='started'/);
assert.match(projection, /await beginMusicNoteDraftPublication\(uid,sourceId,attemptId\)/);
assert.match(projection, /await confirmMusicNoteDraftPublication\(uid,sourceId,attemptId\)/);
assert.doesNotMatch(projection, /\bupdateFavorite\s*\(|\brestoreRejectedMusicNoteDraftSettlement\s*\(/);
assert.match(detailFlush, /canonicalCommitted\s*=\s*true;[\s\S]*await refreshExploreMusicNotePublicationContent428AfterSettlement/);
assert.match(detailFlush, /attemptId&&!canonicalCommitted&&rejected[\s\S]*await restoreDefinitelyRejectedDetailDraft/);
assert.match(detailFlush, /if\(attemptId&&!restored\)favoriteDetailPendingPatchRef\.current\.deleteExact/);
assert.match(projection, /await refreshExploreMusicNotePublicationContent428\([\s\S]*await confirmMusicNoteDraftPublication\(uid,sourceId,attemptId\)[\s\S]*await acknowledgeMusicNoteDraftSettlement\(uid,sourceId,attemptId,proof,true\)/,
  'projection obligation may complete only after the existing refresh');
assert.doesNotMatch(projection, /if\s*\(ackResult\s*!==\s*'stored'\)\s*(?:return|throw)/,
  'unavailable local ACK must not skip the existing projection');

assert.match(title, /stripExploreWrappingQuotes/);
assert.doesNotMatch(title, /updateDoc|setDoc|fetch\(/,
  'title normalization must remain display-only');

console.log('APP428_PUBLICATION_PENDING_CONFIRMED_SEPARATION=PASS');
console.log('APP428_PUBLICATION_FAILED_ROW_BASE_STATE=PASS');
console.log('APP428_PUBLIC_METADATA_EXACT_TRACK_REFRESH=PASS');
console.log('APP428_MUSIC_NOTE_CANONICAL_SAVE_FIRST=PASS');
console.log('APP428_TITLE_DISPLAY_ONLY=PASS');
