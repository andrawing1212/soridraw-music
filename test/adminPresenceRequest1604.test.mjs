import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAdminPresenceRequestGate, getDeviceRecordCounts } from '../src/lib/adminPresenceRequest1604.ts';
const deferred = () => { let resolve; const promise = new Promise(r => resolve=r); return {promise,resolve}; };
test('same target is coalesced and latest changed target runs once after active read', async () => {
  const gate=createAdminPresenceRequestGate(), block=deferred(), calls=[];
  const first=gate.request('a',async()=>{calls.push('a');await block.promise;});
  await gate.request('a',async()=>calls.push('duplicate'));
  await gate.request('b',async()=>calls.push('b'));
  await gate.request('c',async()=>calls.push('c'));
  block.resolve();await first;
  assert.deepEqual(calls,['a','c']);
});
test('returning to the active target drops stale queued selection', async () => {
  const gate=createAdminPresenceRequestGate(), block=deferred(), calls=[];
  const first=gate.request('a',async()=>{calls.push('a');await block.promise;});
  await gate.request('b',async()=>calls.push('b'));
  await gate.request('a',async()=>calls.push('a2'));
  block.resolve();await first;
  assert.deepEqual(calls,['a']);
});
test('scope reset clears queued work without attempting a server retry', async () => {
  const gate=createAdminPresenceRequestGate(), block=deferred(), calls=[];
  const first=gate.request('old',async()=>{calls.push('old');await block.promise;});
  await gate.request('old-b',async()=>calls.push('old-b'));
  gate.clearPending();await gate.request('new',async()=>calls.push('new'));
  block.resolve();await first;
  assert.deepEqual(calls,['old','new']);
});
test('live browser count differs from history, unlisted records and manual display override',()=>{
  const rows=[{state:'active',connectionCount:3},{state:'offline',connectionCount:0}];
  assert.deepEqual(getDeviceRecordCounts(rows,4,false),{connected:1,historicalShown:1,remaining:2});
  assert.deepEqual(getDeviceRecordCounts(rows,4,true),{connected:0,historicalShown:2,remaining:2});
});
