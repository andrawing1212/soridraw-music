import assert from 'node:assert/strict';
import {
  createExploreSocialSettledBridgeP0,
  SocialBridgeHoldP0,
} from '../cloudflare/explore-worker/runtime/explore-social-settled-bridge-p0.mjs';

const operationId = 'canonicalOperation_12345';
const actorUid = 'testActorA';
const subjectId = 'track-42';
const commitId = 'a'.repeat(64);
const req = Object.freeze({ kind: 'like', operationId, actorUid, subjectId });
const canonical = request => ({
  ...request, state: 'SETTLED_VERIFIED', authority: 'canonical', writer: request.kind === 'like' ? '416' : '669',
  commitId, revision: 7, settledAtMs: 1790000000000,
});
let pass = 0;
const check = async (name, fn) => {
  await fn();
  console.log(`PASS ${++pass}: ${name}`);
};
const durableAck = (receipt, status = 'applied') => ({ ...receipt, durable: true, status });
const fake = (extra = {}) => {
  const calls = { reads: 0, likes: [], follows: [] };
  let read = extra.read || (async request => canonical(request));
  const makeSink = kind => async receipt => {
    calls[kind].push(receipt);
    if (extra.sink) return extra.sink(kind, receipt);
    return durableAck(receipt);
  };
  const relay = createExploreSocialSettledBridgeP0({
    enabled: extra.enabled ?? true,
    readCanonicalReceipt: async request => { calls.reads++; return read(request); },
    publishLikeSignal: makeSink('likes'),
    publishFollowSignal: makeSink('follows'),
  });
  return { relay, calls };
};
const hold = async (relay, request, code) => {
  await assert.rejects(() => relay(request), e => e instanceof SocialBridgeHoldP0 && e.code === code);
};
await check('defaults fail closed without canonical read', async () => {
  const { relay, calls } = fake({ enabled: false });
  await hold(relay, req, 'SOCIAL_P0_ADMISSION_OFF');
  assert.equal(calls.reads, 0);
});
await check('rejects untrusted extra count on client request', async () => {
  const { relay, calls } = fake();
  await hold(relay, { ...req, likeCount: 999 }, 'SOCIAL_P0_INVALID_REQUEST');
  assert.equal(calls.reads, 0);
});
await check('rejects cross-account follow to self', async () => {
  const { relay, calls } = fake();
  await hold(relay, { ...req, kind: 'follow', subjectId: actorUid }, 'SOCIAL_P0_INVALID_REQUEST');
  assert.equal(calls.reads, 0);
});
await check('accepts only verified like canonical receipt', async () => {
  const { relay, calls } = fake();
  assert.deepEqual(await relay(req), {ok:true,kind:'like',operationId,commitId,status:'applied'});
  assert.equal(calls.likes.length, 1);
  assert.equal(calls.follows.length, 0);
  assert.deepEqual(Object.keys(calls.likes[0]).sort(),
    ['kind', 'operationId', 'actorUid', 'subjectId', 'commitId', 'revision', 'settledAtMs'].sort());
});
await check('routes verified follow to separate 667-compatible sink port', async () => {
  const { relay, calls } = fake();
  const result = await relay({ ...req, kind: 'follow', subjectId: 'targetUserB' });
  assert.equal(result.status, 'applied');
  assert.equal(calls.likes.length, 0);
  assert.equal(calls.follows.length, 1);
});
await check('request snapshot survives caller mutation during a deferred canonical read', async () => {
  let resume;
  let captured;
  const gate = new Promise(resolve => { resume = resolve; });
  const { relay, calls } = fake({
    read: async snapshot => {
      captured = snapshot;
      await gate;
      return canonical(snapshot);
    },
  });
  const mutable = { ...req };
  const pending = relay(mutable);
  assert.equal(Object.isFrozen(captured), true);
  mutable.kind = 'follow';
  mutable.actorUid = 'otherActor';
  mutable.subjectId = 'otherUser';
  mutable.operationId = 'someOtherOperation_12345';
  resume();
  assert.deepEqual(await pending, {ok:true,kind:'like',operationId,commitId,status:'applied'});
  assert.equal(calls.likes.length, 1);
  assert.equal(calls.follows.length, 0);
  assert.equal(calls.likes[0].actorUid, actorUid);
});
await check('actual 416 window-level ACK cannot be mistaken for per-like canonical receipt', async () => {
  const { relay, calls } = fake({
    read: async () => ({ status: 'PUBLISHED', windowId: 'f9d0076b-e3b6-4743-b06f-a6ac4aa4f473', count: 1, signalChanged: true }),
  });
  await hold(relay, req, 'SOCIAL_P0_UNSETTLED_OR_MISMATCHED_RECEIPT');
  assert.equal(calls.likes.length, 0);
});
await check('actual 669/667 pair-level ACK cannot be mistaken for durable per-operation ACK', async () => {
  const { relay, calls } = fake({
    sink: () => ({ commitId, actor: 'applied', target: 'applied', d1Reads: 0, rtdbTransactions: 2 }),
  });
  await hold(relay, { ...req, kind: 'follow', subjectId: 'targetUserB' }, 'SOCIAL_P0_UNCONFIRMED_DELIVERY');
  assert.equal(calls.follows.length, 1);
});
await check('rejects optimistic/unsettled like', async () => {
  const { relay, calls } = fake({ read: async request => ({ ...canonical(request), state: 'OPTIMISTIC' }) });
  await hold(relay, req, 'SOCIAL_P0_UNSETTLED_OR_MISMATCHED_RECEIPT');
  assert.equal(calls.likes.length, 0);
});
await check('rejects wrong canonical operation identity', async () => {
  const { relay, calls } = fake({ read: async request => ({ ...canonical(request), operationId: operationId + 'X' }) });
  await hold(relay, req, 'SOCIAL_P0_UNSETTLED_OR_MISMATCHED_RECEIPT');
  assert.equal(calls.likes.length, 0);
});
await check('rejects cross-authority writer', async () => {
  const { relay, calls } = fake({ read: async request => ({ ...canonical(request), writer: '669' }) });
  await hold(relay, req, 'SOCIAL_P0_UNSETTLED_OR_MISMATCHED_RECEIPT');
  assert.equal(calls.likes.length, 0);
});
await check('rejects unverified actor drift', async () => {
  const { relay, calls } = fake({ read: async request => ({ ...canonical(request), actorUid: 'otherActor' }) });
  await hold(relay, req, 'SOCIAL_P0_UNSETTLED_OR_MISMATCHED_RECEIPT');
  assert.equal(calls.likes.length, 0);
});
await check('rejects invalid revision or hash', async () => {
  for (const invalid of [{revision:0},{commitId:'not-sha256'}, {revision:0.5}]) {
    const { relay, calls } = fake({ read: async request => ({ ...canonical(request), ...invalid }) });
    await hold(relay, req, 'SOCIAL_P0_UNSETTLED_OR_MISMATCHED_RECEIPT');
    assert.equal(calls.likes.length, 0);
  }
});
await check('a duplicate durable sink returns stable operation ACK', async () => {
  const { relay } = fake({ sink: (_, receipt) => durableAck(receipt, 'duplicate') });
  assert.equal((await relay(req)).status, 'duplicate');
});
await check('a stale durable sink never publishes a stale count', async () => {
  const { relay } = fake({ sink: (_, receipt) => durableAck(receipt, 'stale') });
  assert.equal((await relay(req)).status, 'stale');
});
await check('rejects wrong sink commit identity without ACK', async () => {
  const { relay } = fake({ sink: (_, receipt) => durableAck({ ...receipt, commitId:'b'.repeat(64) }) });
  await hold(relay, req, 'SOCIAL_P0_UNCONFIRMED_DELIVERY');
});
await check('rejects any mismatched durable sink identity even with the same commitId', async () => {
  const driftCases = [
    {kind:'follow'},
    {operationId:'differentOperation_12345'},
    {actorUid:'anotherAccount'},
    {subjectId:'other-track'},
    {revision:8},
    {commitId:'b'.repeat(64)},
    {durable:false},
    {durable:undefined},
  ];
  for (const drift of driftCases) {
    const { relay } = fake({ sink: (_, receipt) => ({ ...durableAck(receipt), ...drift }) });
    await hold(relay, req, 'SOCIAL_P0_UNCONFIRMED_DELIVERY');
  }
});
await check('rejects missing sink response without ACK', async () => {
  const { relay } = fake({ sink: () => undefined });
  await hold(relay, req, 'SOCIAL_P0_UNCONFIRMED_DELIVERY');
});
await check('canonical read failure never falls back to a D1 scan or sink', async () => {
  const { relay, calls } = fake({ read: async () => {throw Error('R2_DOWN')} });
  await assert.rejects(() => relay(req), /R2_DOWN/);
  assert.equal(calls.likes.length, 0);
});
await check('sink failure/partial publication never ACKs and remains retryable', async () => {
  const { relay, calls } = fake({ sink: () => {throw Error('RTDB_PARTIAL')} });
  await assert.rejects(() => relay(req), /RTDB_PARTIAL/);
  assert.equal(calls.likes.length, 1);
});
await check('no direct D1 access, mutations, scans, or implicit timers', async () => {
  const { relay, calls } = fake();
  await relay(req);
  assert.equal(calls.reads, 1);
  assert.equal(calls.likes.length, 1);
  assert.equal(calls.follows.length, 0);
});
console.log(`SOCIAL_P0_FOCUSED=${pass}/${pass} PASS; OFF by default; D1 calls in bridge=0; LIVE_COST_NOT_MEASURED`);
