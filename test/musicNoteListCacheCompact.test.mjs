import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = join(mkdtempSync(join(tmpdir(), 'mn-compact-')), 'm.mjs');
await build({ entryPoints: [join(root, 'src/lib/musicNoteListCacheCompact.ts')], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
const m = await import(pathToFileURL(out).href);

const song = () => ({
  id: 's1', title: 't', lyrics: 'l',
  appliedKeywords: {
    genre: ['k-pop'], hookBlueprint: { a: 1 }, lyricsByLanguage: { ko: 'x' }, vocal: { male: 1 },
    lyricArchitectureAudit: { big: 'x'.repeat(500) }, languageMixRewritePlan: [1], sectionIntegrityAudit: { s: 1 },
    languageMixAudit: { m: 1 }, sectionIntegrityRepair: { r: 1 },
  },
});

test('default is OFF and returns the same list instance', () => {
  assert.equal(m.MUSIC_NOTE_LIST_CACHE_COMPACT_ENABLED, false);
  const list = [song()];
  assert.equal(m.compactMusicNoteListForLocalCache(list), list);
});

test('enabled: drops only diagnostic keys, keeps display fields, never mutates input', () => {
  const list = [song(), { id: 's2' }, { id: 's3', appliedKeywords: null }];
  const before = JSON.stringify(list);
  const outList = m.compactMusicNoteListForLocalCache(list, true);
  assert.equal(JSON.stringify(list), before, 'input untouched');
  const k = outList[0].appliedKeywords;
  for (const key of m.MUSIC_NOTE_LIST_CACHE_DIAGNOSTIC_KEYS) assert.ok(!(key in k), key);
  assert.deepEqual(k.hookBlueprint, { a: 1 });
  assert.deepEqual(k.lyricsByLanguage, { ko: 'x' });
  assert.deepEqual(k.genre, ['k-pop']);
  assert.equal(outList[0].lyrics, 'l');
  assert.equal(outList[1], list[1]);
  assert.equal(outList[2], list[2]);
  assert.ok(JSON.stringify(outList).length < before.length);
});

test('App cache write uses the compactor only for the localStorage serialization', () => {
  const app = readFileSync(join(root, 'src/App.tsx'), 'utf8');
  assert.equal((app.match(/compactMusicNoteListForLocalCache\(/g) || []).length, 1);
  assert.match(app, /const serialized = JSON\.stringify\(compactMusicNoteListForLocalCache\(safeList\)\);/);
  assert.match(app, /favoritesInMemoryCache\.set\(uid, safeList\);/);
});
