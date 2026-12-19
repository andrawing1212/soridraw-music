import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const js = ts.transpileModule(readFileSync('src/services/geminiAdminTrial.ts','utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const {setGeminiTrial, takeGeminiTrial, hasGeminiTrial} = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));

test('manual first request only, isolated by user, one shot', () => {
  for (const model of ['gemini-4-hydrogen','gemini-3.8-flash','gemini-3.6-flash']) {
    setGeminiTrial('a', true);
    for (const models of [null, [], [model, model], ['gemini-3.5-flash-lite']])
      assert.equal(takeGeminiTrial('a','generateSong',models), false);
    assert.equal(takeGeminiTrial('b','generateSong',[model]), false);
    assert.equal(takeGeminiTrial('a','generateSongCompactFallback',[model]), false);
    assert.equal(takeGeminiTrial('a','generateSong',[model]), true);
    assert.equal(takeGeminiTrial('a','generateSong',[model]), false);
  }
});

test('restore and expiry', t => {
  t.mock.method(Date,'now',()=>100);
  setGeminiTrial('a',true);
  setGeminiTrial('a',false);
  assert.equal(hasGeminiTrial('a'),false);
  setGeminiTrial('a',true);
  Date.now.mock.mockImplementation(()=>600100);
  assert.equal(hasGeminiTrial('a'),false);
});
