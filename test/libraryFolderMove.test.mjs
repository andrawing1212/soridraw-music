import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const { outputText } = ts.transpileModule(readFileSync('src/lib/libraryFolderMove.ts', 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
});
const { applyLibraryFolderMove } = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));

const first = { id: 'first', sourceId: 'original-1', addedAt: 10, updatedAt: 20 };
const second = { id: 'second', sourceId: 'original-2' };

test('move confirms each distinct destination before deleting the source', async () => {
  const calls = [];
  const { completed, failures } = await applyLibraryFolderMove(
    [first], 'source', ['A', 'A', 'B'],
    async (folder, data) => calls.push([folder, data]),
    async (...args) => calls.push(args),
  );
  assert.deepEqual(calls, [
    ['A', { sourceId: 'original-1' }],
    ['B', { sourceId: 'original-1' }],
    ['source', 'first'],
  ]);
  assert.equal(completed, 1);
  assert.equal(failures.size, 0);
});

test('a checked source stays in place, and zero new destinations causes no writes', async () => {
  const calls = [];
  const add = async (folder) => calls.push(folder);
  const remove = async () => assert.fail('source must be kept');
  assert.equal((await applyLibraryFolderMove([first], 'source', [], add, remove)).completed, 0);
  assert.equal((await applyLibraryFolderMove([first], 'source', ['source'], add, remove)).completed, 0);
  await applyLibraryFolderMove([first], 'source', ['source', 'A', 'B'], add, remove);
  assert.deepEqual(calls, ['A', 'B']);
});

test('a partially saved song keeps its source while another selected song can finish', async () => {
  const calls = [];
  const failure = new Error('UNAVAILABLE');
  const { completed, failures } = await applyLibraryFolderMove(
    [first, second], 'source', ['A', 'B'],
    async (folder, data) => {
      calls.push([folder, data.sourceId]);
      if (folder === 'B' && data.sourceId === first.sourceId) throw failure;
    },
    async (...args) => calls.push(args),
  );
  assert.deepEqual(calls, [
    ['A', first.sourceId], ['B', first.sourceId],
    ['A', second.sourceId], ['B', second.sourceId], ['source', second.id],
  ]);
  assert.equal(completed, 1);
  assert.deepEqual([...failures], [[first, failure]]);
});

test('retry accepts an existing copy and reports a failed source removal', async () => {
  const calls = [];
  const failure = new Error('UNAVAILABLE');
  const { completed, failures } = await applyLibraryFolderMove(
    [first], 'source', ['A', 'B'],
    async (folder) => {
      calls.push(folder);
      if (folder === 'A') throw new Error('DUPLICATE');
    },
    async (...args) => {
      calls.push(args);
      throw failure;
    },
  );
  assert.deepEqual(calls, ['A', 'B', ['source', 'first']]);
  assert.equal(completed, 0);
  assert.deepEqual([...failures], [[first, failure]]);
});
