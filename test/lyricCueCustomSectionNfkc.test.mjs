import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const source = readFileSync('src/lib/lyricCueProjection.ts', 'utf8');
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const module = { exports: {} };
runInNewContext(js, { module, exports: module.exports });
const { projectLyricCues } = module.exports;

test('full-width custom lyric section survives display cue filtering', () => {
  const lyric = '[Ｍｙ　Ｓｅｃｔｉｏｎ]\n오늘도 너와 함께';
  assert.equal(projectLyricCues(lyric, false, ['My Section']), lyric);
});

test('numbered full-width custom section preserves custom base label', () => {
  const lyric = '[Ｍｙ　Ｓｅｃｔｉｏｎ 2]\n다음 절';
  assert.equal(projectLyricCues(lyric, false, ['My Section']), lyric);
});

test('unknown and production cue filtering is unchanged', () => {
  const lyric = '[Unknown Stage]\n[Drums: clap]\n[Verse]\n지금 여기';
  assert.equal(projectLyricCues(lyric, false, ['My Section']), '[Verse]\n지금 여기');
});

test('explicit show-cues mode and standard tags remain intact', () => {
  const lyric = '[Ｍｙ　Ｓｅｃｔｉｏｎ]\n[Chorus]\n노래';
  assert.equal(projectLyricCues(lyric, true, ['My Section']), lyric);
  assert.equal(projectLyricCues('[Chorus]\n노래', false), '[Chorus]\n노래');
});
