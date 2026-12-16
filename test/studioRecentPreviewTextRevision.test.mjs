// Studio Recent: a later heart/media update must not roll back an unsettled
// remote text edit. Exercise the actual TS module, not copied guard logic.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const source = readFileSync('src/lib/recentSongCanonicalPreviewGuard453.ts', 'utf8');
const js = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const { protectRecentCanonicalSnapshotFromPreview453: protect } =
  await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
const id = (row) => row.id;

const original = (extra = {}) => ({
  id: 'song-1',
  title: 'Old song',
  lyrics: { korean: '이전 가사', english: 'old words' },
  favoriteFirestoreId: 'favorite-1',
  coverUrl: 'https://example.test/canonical-cover',
  isPublic: true,
  appliedKeywords: { generationBatchId: 'batch-1', editedInStudioAt: 100 },
  updatedAtMs: 120,
  ...extra,
});
const draft = (extra = {}) => ({
  ...original(),
  title: 'New song',
  lyrics: { korean: '새 가사', english: 'new words' },
  favoriteFirestoreId: null,
  coverUrl: null,
  isPublic: false,
  __recentSongEditPreview: true,
  appliedKeywords: { editedInStudioAt: 200 },
  updatedAtMs: 200,
  ...extra,
});

test('a later canonical save-heart/media write cannot discard newer preview lyrics', () => {
  const live = original({
    updatedAtMs: 900,
    appliedKeywords: { generationBatchId: 'batch-1', editedInStudioAt: 100, lyricsByLanguage: { ja: '既存' } },
  });
  const pending = draft({ appliedKeywords: { editedInStudioAt: 200, lyricsByLanguage: { ko: '새 가사' } } });
  const result = protect([live], [pending], id);
  assert.equal(result.hasUnsettledPreview, true);
  assert.equal(result.songs[0].title, 'New song');
  assert.equal(result.songs[0].lyrics.korean, '새 가사');
  assert.equal(result.songs[0].favoriteFirestoreId, 'favorite-1');
  assert.equal(result.songs[0].coverUrl, 'https://example.test/canonical-cover');
  assert.equal(result.songs[0].isPublic, true);
  assert.equal(result.songs[0].appliedKeywords.generationBatchId, 'batch-1');
  assert.equal(result.songs[0].appliedKeywords.editedInStudioAt, 200);
  assert.deepEqual(result.songs[0].appliedKeywords.lyricsByLanguage, { ja: '既存', ko: '새 가사' });
  assert.equal(live.title, 'Old song', 'canonical input remains immutable');
});

test('title-only preview keeps its text edit revision without lyricsByLanguage', () => {
  const live = original({ updatedAtMs: 500 });
  const pending = draft({
    title: 'Only title changed',
    lyrics: live.lyrics,
    appliedKeywords: { editedInStudioAt: 200, titleLanguages: ['ko'] },
  });
  const result = protect([live], [pending], id);
  assert.equal(result.hasUnsettledPreview, true);
  assert.equal(result.songs[0].title, 'Only title changed');
  assert.equal(result.songs[0].appliedKeywords.editedInStudioAt, 200);
  assert.deepEqual(result.songs[0].appliedKeywords.titleLanguages, ['ko']);
  assert.equal(result.songs[0].appliedKeywords.generationBatchId, 'batch-1');
});

test('a genuinely newer canonical text edit still wins over an older preview', () => {
  const live = original({ title: 'Server truly newer', updatedAtMs: 310, appliedKeywords: { editedInStudioAt: 300 } });
  const pending = draft({ updatedAtMs: 800, appliedKeywords: { editedInStudioAt: 200 } });
  const result = protect([live], [pending], id);
  assert.equal(result.hasUnsettledPreview, false);
  assert.equal(result.songs[0].title, 'Server truly newer');
  assert.equal(result.songs[0].lyrics.korean, '이전 가사');
});

test('dedicated preview edit revision wins when canonical only has generic media timestamp', () => {
  const live = original({ updatedAtMs: 700, appliedKeywords: { generationBatchId: 'batch-1' } });
  const result = protect([live], [draft()], id);
  assert.equal(result.hasUnsettledPreview, true);
  assert.equal(result.songs[0].title, 'New song');
  assert.equal(result.songs[0].appliedKeywords.editedInStudioAt, 200);
});

test('legacy rows without text revisions retain generic-time fallback', () => {
  const live = original({ updatedAtMs: 700, appliedKeywords: { generationBatchId: 'batch-1' } });
  const oldDraft = draft({ appliedKeywords: {}, updatedAtMs: 200 });
  const result = protect([live], [oldDraft], id);
  assert.equal(result.hasUnsettledPreview, false);
  assert.equal(result.songs[0].title, 'Old song');
});

test('identical canonical text retires the transient preview without changing metadata', () => {
  const live = original({ title: 'Same', lyrics: { korean: 'same', english: '' }, updatedAtMs: 500 });
  const pending = draft({ title: 'Same', lyrics: live.lyrics, updatedAtMs: 200 });
  const result = protect([live], [pending], id);
  assert.equal(result.hasUnsettledPreview, false);
  assert.equal(result.songs[0].favoriteFirestoreId, 'favorite-1');
  assert.equal(result.songs[0].__recentSongEditPreview, undefined);
});

test('unversioned compact preview cannot undo newer canonical text, even with a later generic timestamp', () => {
  const live = original({
    title: 'Committed newer lyric',
    updatedAtMs: 300,
    appliedKeywords: { editedInStudioAt: 300 },
  });
  const pending = draft({
    title: 'Unversioned stale lyric',
    updatedAtMs: 900,
    appliedKeywords: {},
  });
  const result = protect([live], [pending], id);
  assert.equal(result.hasUnsettledPreview, false);
  assert.equal(result.songs[0].title, 'Committed newer lyric');
  assert.equal(result.songs[0].lyrics.korean, '이전 가사');
  assert.equal(result.songs[0].__recentSongEditPreview, undefined);
});

test('oversized RTDB text-preview keeps its dedicated revision in the compact fallback', () => {
  const syncSource = readFileSync('src/services/userDomainSyncService.ts', 'utf8');
  const begin = syncSource.indexOf('return {\\n      __recentSongSync: true,\\n      __recentSongPartial: true,\\n      __recentSongEditPreview: true'.replaceAll('\\n', '\n'));
  const end = syncSource.indexOf('\\n  }\\n  const full:'.replaceAll('\\n', '\n'), begin);
  assert.ok(begin >= 0 && end > begin, 'compact preview emitter must be present');
  assert.match(syncSource.slice(begin, end), /editedInStudioAt:\\s*applied\\.editedInStudioAt\\s*\\?\\?\\s*null/);
});
