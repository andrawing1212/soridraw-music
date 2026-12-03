import fs from 'node:fs';

const page = fs.readFileSync('src/pages/FavoritesPage.tsx', 'utf8');
const detailCache = fs.readFileSync('src/lib/musicNoteDetailCache.ts', 'utf8');
const draft = fs.readFileSync('src/lib/musicNoteDetailDraft.ts', 'utf8');

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

const block = (start, end) => {
  const from = page.indexOf(start);
  assert(from >= 0, `missing block start: ${start}`);
  const to = page.indexOf(end, from);
  assert(to > from, `missing block end: ${end}`);
  return page.slice(from, to);
};

assert(!page.includes("flushFavoriteDetailPendingPatch('idle')"), 'idle server flush must stay disabled in 081');
assert(page.includes('favoriteDetailPendingPatchRef'), 'pending patch ref missing');
assert(page.includes('favoriteDetailServerBaselineRef'), 'server baseline ref missing');
assert(page.includes('pruneFavoriteDetailPatchAgainstBaseline'), 'net-change pruning missing');
assert(!page.includes("flushFavoriteDetailPendingPatch('detail-close')"), 'detail modal close must stay local-only');
assert(page.includes("flushFavoriteDetailPendingPatch('page-exit')"), 'page exit flush missing');
assert(page.includes('registerPageSyncHandler'), 'page sync coordinator registration missing');
assert(page.includes("prompt: catalogSummary ? prev.prompt"), 'catalog summary prompt preservation missing');
assert(page.includes('favoriteEditorReadySongIdRef.current === selectedSongId'), 'same-song editor reinit guard missing');
assert(page.includes('void openFavoriteDetail(song);'), 'Suno URL detail path bypasses hydration');
assert(page.includes('inspectMusicNoteDetailDraft(uid,sourceId)'), 'IndexedDB draft recovery missing');
assert(page.includes('favoriteDetailServerBaselineRef.current = { songId: sourceId, data: hydrated };'), 'hydrated server baseline missing');

const memo = block('  const saveMusicNoteMemo = async', '\n\n  const copyTextWithFallback');
assert(memo.includes('queueFavoriteDetailPatch(song.id'), 'memo does not use batched detail queue');
assert(!memo.includes('updateFavorite('), 'memo still writes Firestore immediately');

const commit = block('  const commitFavoriteDraftIfNeeded = async', '\n\n  const handleSave');
assert(commit.includes('queueFavoriteDetailPatch(payload.targetSongId, payload.updates)'), 'title/lyrics/prompt do not use batched detail queue');
assert(!commit.includes('await updateFavorite('), 'title/lyrics/prompt still write Firestore immediately');

const sunoSave = block('  const saveFavoriteSunoShareUrls = async', '\n\n  const saveFavoriteSunoShareUrl');
assert(
  sunoSave.includes("if (source === 'detail') await queueFavoriteDetailPatch(song.id, updates);"),
  'detail Suno URL save does not use batch queue'
);
assert(
  sunoSave.includes('else {') && sunoSave.includes('await updateFavorite(song.id, updates);'),
  'non-detail Suno URL behavior changed unexpectedly'
);

const sunoRemove = block('  const removeFavoriteSunoShareUrl = async', '\n\n  const COLOR_SYNC_USAGE_KEY');
assert(
  sunoRemove.includes("if (source === 'detail')") && sunoRemove.includes('queueFavoriteDetailPatch(song.id, updates);'),
  'detail Suno URL remove does not use batch queue'
);

const queue = block('  const queueFavoriteDetailPatch = async (songId: string', '\n\n  const flushAllMusicNoteLocalChangesForPageExit');
assert(queue.includes('writeMusicNoteDetailDraft(user.uid'), 'pending changes are not persisted to IndexedDB');
assert(queue.includes('Object.keys(updates).length === 0'), 'net-zero edits do not collapse to zero writes');
assert(!queue.includes('patchMusicNoteDetailCache({'), 'pre-flush detail cache is mutated asynchronously');
assert(queue.includes('syncFavoriteSunoCardMedia(safeSongId, patch);'), 'Suno URL draft does not update its Music Note list cover');
assert(queue.includes('syncFavoriteSunoCardMedia(safeSongId, baselineEntry.data)'), 'reverting Suno URL does not restore list cover');

const cardSync = block('  const syncFavoriteSunoCardMedia = (songId: string', '\n\n  const queueFavoriteDetailPatch');
assert(cardSync.includes("'sunoLinks'") && cardSync.includes("'sunoCoverUrl'") && cardSync.includes("'mainSunoIndex'"), 'Suno list preview must preserve both URLs and chosen cover');
assert(cardSync.includes('favoritesStore.setFavorites(next);'), 'Suno list preview does not notify the existing local-first store');
assert(!cardSync.includes('updateFavorite(') && !cardSync.includes('getDoc('), 'Suno list preview must not add Firestore reads/writes');

const detailOpen = block('  const openFavoriteDetail = async', '\n\n  const executeFavoriteMenuAction');
assert(detailOpen.includes('syncFavoriteSunoCardMedia(sourceId, nextSong);'), 'a hydrated existing Suno cover is not reused for its list row');

const draftOverlay = block('  // A full R2 catalog can arrive after a local URL edit', '\n\n  const queueFavoriteDetailPatch');
assert(draftOverlay.includes('listMusicNoteDetailDrafts(uid)'), 'a reload does not recover local Suno media drafts');
assert(draftOverlay.includes('getMusicNoteDetailSourceVersion(song)'), 'local draft compatibility is not checked');
assert(draftOverlay.includes('sourceVersion <= draft.baseVersion'), 'a stale local draft could override newer server media');
assert(draftOverlay.includes('syncFavoriteSunoCardMedia(draft.sourceId, draft.updates);'), 'incoming catalog summary hides the unflushed Suno cover');
assert(!draftOverlay.includes('getDoc(') && !draftOverlay.includes('updateFavorite('), 'list draft overlay must stay local-only');

const coordinator = fs.readFileSync('src/lib/pageSyncCoordinator.ts', 'utf8');
const handlerFlush = coordinator.indexOf('for (const handler of pending.handlers) jobs.push(Promise.resolve(handler.flush()));');
const catalogFlush = coordinator.indexOf('await flushPendingCatalogPublishes(uid);');
assert(handlerFlush >= 0 && catalogFlush > handlerFlush, 'catalog delta can publish before Music Note Firestore draft flush');
assert(coordinator.includes('if (!failed && getPendingCatalogPublishCount(uid) > 0)'), 'catalog must be checked after mutation success, not only at page-exit entry');

const flush = block('  const flushFavoriteDetailPendingPatch = async', '\n\n  const scheduleFavoriteDetailFlush');
assert(flush.includes('await updateFavorite(pending.songId, pending.updates);'), 'single batched Firestore flush missing');
assert(flush.includes('await patchMusicNoteDetailCache({'), 'detail cache is not updated after successful flush');
assert(flush.includes('await cleanupMusicNoteDraftSettlement'), 'successful flush does not clean the acknowledged receipt');
assert(flush.indexOf('await beginMusicNoteDraftSettlement(')<flush.indexOf('await updateFavorite('), 'server request must follow durable replay fence');
assert(flush.indexOf('await acknowledgeMusicNoteDraftSettlement(')<flush.indexOf('await cleanupMusicNoteDraftSettlement('), 'ACK must be durable before cleanup');
assert(flush.includes('withMusicNoteDraftLock(uid, id') && queue.includes('withMusicNoteDraftLock(uid, safeSongId'), 'admission and settlement must share the same song lock');
assert(queue.indexOf('requireMusicNoteDraftStored(result)') < queue.indexOf('favoriteDetailPendingPatchRef.current.set(uid,safeSongId,pending);'), 'unavailable storage must not admit a memory-only successor');

assert(draft.includes("indexedDB.open(DB_NAME, DB_VERSION)"), 'detail draft is not IndexedDB-backed');
assert(draft.includes('mergeMusicNoteDetailDraft'), 'detail draft merge helper missing');
assert(detailCache.includes('export const patchMusicNoteDetailCache'), 'detail cache patch API missing');
assert(detailCache.includes('sourceVersion: Math.max'), 'detail cache version is not advanced after flush');

console.log('VERIFY_031_MUSIC_NOTE_DETAIL_BATCHED_DRAFT=PASS');
