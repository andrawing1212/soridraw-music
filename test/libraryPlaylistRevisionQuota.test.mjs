import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

function fixture(quota = true) {
  let now = 1000, sequence = 0, server = 0, reads = 0, writes = 0, fail = false;
  const timers = new Map(), storage = new Map();
  const code = readFileSync('src/services/libraryPlaylistRevisionBatch.ts', 'utf8').replace(/^import .*;\s*$/gm, '').replace(/^export /gm, '');
  const api = runInNewContext(ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText +
    '\n({queue:queueLibraryPlaylistRevisionBatch,flush:flushLibraryPlaylistRevisionBatch,pending:getPendingLibraryPlaylistRevisionBatch,signal:noteLibraryPlaylistRevisionSignal});', {
    Date: { now: () => now }, console: { warn() {} },
    window: { setTimeout(fn, delay) { const id=++sequence; timers.set(id,{fn,at:now+delay}); return id; }, clearTimeout(id) { timers.delete(id); } },
    localStorage: { setItem(k,v) { if(quota) throw Error('quota'); storage.set(k,v); }, getItem(k) { return storage.get(k) ?? null; }, removeItem(k) { storage.delete(k); } },
    db: {}, realtimeDb: {}, doc: () => ({}), ref: () => ({}), get: async () => ({val:()=>({syncVersion:0})}),
    readUserProfileCache: () => null,
    runTransaction: async (_db, fn) => { if(fail) throw Error('offline'); await fn({get:async()=>{reads++;return {exists:()=>true,data:()=>({syncVersions:{playlists:server}})};},update(_ref,data){writes++;server=data['syncVersions.playlists'];}}); }
  });
  return {api, setTime(v){now=v;}, setFail(v){fail=v;}, counts:()=>[reads,writes,server], next:()=>Math.min(...Array.from(timers.values(),v=>v.at))};
}
test('quota: five separate ACKs settle once immediately and once at fixed deadline',async()=>{
  const f=fixture();
  for(let i=1;i<=5;i++){f.setTime(i*1000);f.api.signal('owner',i);f.api.queue('owner',i);await f.api.flush('owner');}
  assert.deepEqual(f.counts(),[1,1,1]);assert.equal(f.api.pending('owner').latestVersion,5);assert.equal(f.next(),61000);
  f.setTime(61000);await f.api.flush('owner');assert.deepEqual(f.counts(),[2,2,5]);assert.equal(f.api.pending('owner'),null);
});
test('healthy storage: queue remains trailing 60 seconds',async()=>{
  const f=fixture(false);f.api.queue('owner',1);assert.equal(f.next(),61000);f.setTime(2000);f.api.queue('owner',2);assert.equal(f.next(),62000);assert.deepEqual(f.counts(),[0,0,0]);
});
test('quota: failed first attempt preserves newest pending and retry is bounded',async()=>{
  const f=fixture();f.setFail(true);f.api.queue('owner',1);await f.api.flush('owner');assert.equal(f.next(),61000);
  f.setTime(2000);f.api.queue('owner',2);await f.api.flush('owner');assert.equal(f.next(),61000);assert.equal(f.api.pending('owner').latestVersion,2);
  f.setTime(61000);f.setFail(false);await f.api.flush('owner');assert.deepEqual(f.counts(),[1,1,2]);assert.equal(f.api.pending('owner'),null);
});
