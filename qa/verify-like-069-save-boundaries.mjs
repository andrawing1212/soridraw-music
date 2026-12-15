// Node 24. Archived PREVIEW contract only. No live bindings, alarms or release.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const root = new URL('../server-source/recovery/preview-971b666f078a/cloudflare/explore-worker/canonical/', import.meta.url);

// Keep the original SQL and response logic. Only load named top-level functions
// from the recovery bundle, without evaluating its Worker bootstrap.
function archived(file, names) {
  const source = readFileSync(new URL(file, root), 'utf8').replaceAll('\r\n', '\n');
  return names.map(name => {
    const matches = [...source.matchAll(new RegExp('^(?:async )?function ' + name + '\\(', 'gm'))];
    assert.equal(matches.length, 1, name);
    const start = matches[0].index;
    const end = source.indexOf('\n}', start);
    assert.ok(end > start, name);
    return source.slice(start, end + 2);
  }).join('\n');
}

function localD1(db) {
  return {
    prepare(sql) {
      const statement = db.prepare(sql);
      let args = [];
      return {
        bind(...values) { args = values; return this; },
        first() { return statement.get(...args); },
        execute() {
          const results = statement.all(...args);
          const changes = db.prepare('SELECT changes() AS n').get().n;
          return { success: true, results, meta: { changes } };
        },
      };
    },
    batch(statements) {
      db.exec('BEGIN');
      try {
        const rows = statements.map(statement => statement.execute());
        db.exec('COMMIT');
        return rows;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

test('069 scheduler failure preserves intake, 448 relation drain defers public counts', async t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(`
    CREATE TABLE explore_like_cutover_control_174(id INTEGER PRIMARY KEY, phase TEXT);
    INSERT INTO explore_like_cutover_control_174 VALUES(1,'open');
    CREATE TABLE explore_like_batches_069(batch_id TEXT PRIMARY KEY, user_uid TEXT,
      created_at INTEGER, mutation_count INTEGER, mutations_json TEXT);
    CREATE TABLE explore_like_batches_035 AS SELECT * FROM explore_like_batches_069 WHERE 0;
    CREATE TABLE likes(track_id TEXT, user_uid TEXT, created_at INTEGER, PRIMARY KEY(track_id,user_uid));
    CREATE TABLE track_stats(track_id TEXT PRIMARY KEY, like_count INTEGER);
    INSERT INTO track_stats VALUES('track-A',0);
  `);
  const uid = 'actor-A', trackId = 'track-A', route = '/v1/me/likes/batch';
  const worker = archived('preview-worker.js', [
    'handleLikeBatch034', 'enqueueExploreLikeBatch035', 'exploreLikeW1Batch040',
    'exploreLikeCutoffKey069040', 'exploreLikeQueueSource039',
    'selectExploreLikeAggregateBoundary039', 'exploreLikeAggregateSnapshotCte039',
    'processExploreLikeAggregateWave035',
  ]);
  const entry = archived('preview-entry.js', [
    'scheduleExploreLikeAggregate103', 'ensureQueuedLikeBatchScheduled103',
  ]);
  const { intake, schedule, drain } = runInNewContext(worker + '\n' + entry + `
    ({ intake: handleLikeBatch034, schedule: ensureQueuedLikeBatchScheduled103,
       drain: processExploreLikeAggregateWave035 })`, {
    crypto, TextEncoder, URL, Headers, Response,
    EXPLORE_LIKE_BATCH_ROUTE_103: route, EXPLORE_LIKE_BATCH_SCHEDULER_NAME_103: 'shared-like-batch',
    EXPLORE_LIKE_BATCH_MAX_034: 50, EXPLORE_LIKE_AGGREGATE_MAX_MUTATIONS_035: 50000,
    requireExploreAuth: () => ({ uid }), enforceExploreLikeBatchEdgeRateLimit054() {},
    assertLegacyLikeIntakeOpen165() {}, clampExploreSocialCount: Number,
    syncExploreLikeR2AfterBatch074: () => ({ ok: true }), // personal snapshot only
    json: (body, status) => Response.json(body, { status }),
  });
  const attempts = [];
  const writes = [];
  const env = {
    DB: localD1(db), __SORIDRAW_COMMON_PUBLIC_LIKE_WINDOW_ACTIVE: true,
    PROFILE_MEDIA: { put(key) { writes.push(key); }, delete(key) { writes.push(key); } },
    EXPLORE_LIKE_BATCH_SCHEDULER: {
      idFromName: name => name,
      get: id => ({ fetch(url, init) {
        attempts.push([id, url, init.method, JSON.parse(init.body)]);
        return new Response(null, { status: 503 });
      } }),
    },
  };
  const request = new Request('https://local.invalid' + route, {
    method: 'POST', body: JSON.stringify({ mutations: [{ trackId, liked: true, likeCount: 0 }] }),
  });
  const queued = db.prepare('SELECT * FROM explore_like_batches_069');
  const relation = db.prepare('SELECT 1 FROM likes WHERE user_uid=? AND track_id=?');
  const ack = await intake(request, env, {});
  const { data } = await ack.clone().json();
  assert.equal(ack.status, 200);
  assert.equal(data.queued, true);
  assert.equal(data.batchInserted418, true);
  assert.equal(data.canonicalD1, 'queued');
  const row = queued.get();
  assert.equal(row.batch_id, data.batchId);
  assert.equal(row.user_uid, uid);
  assert.deepEqual(JSON.parse(row.mutations_json), [{ trackId, liked: true }]);
  assert.equal(relation.get(uid, trackId), undefined);

  const failed = await schedule(request, env, ack, {});
  assert.deepEqual(attempts, [['shared-like-batch', 'https://soridraw.internal/schedule', 'POST',
    { expectedBatchId418: row.batch_id, expectedTrackIds448: [trackId] }]]);
  assert.equal(failed.status, 503);
  const result = await failed.json();
  assert.equal(result.error.code, 'LIKE_BATCH_SCHEDULER_UNAVAILABLE');
  assert.deepEqual(result.data, { queued: true, retryable: true });
  assert.deepEqual(queued.all(), [row]);
  assert.equal(relation.get(uid, trackId), undefined);

  // Simulate a later drain explicitly. This does not prove an alarm fired.
  const settled = await drain(env, row.created_at, row.created_at + 1, false, true);
  assert.deepEqual([...settled.settledBatchIds418], [row.batch_id]);
  assert.equal(settled.insertedLikes, 1);
  assert.equal(relation.all(uid, trackId).length, 1);
  assert.equal(queued.all().length, 0);
  assert.equal(settled.commonPublicDeferred448, true);
  assert.deepEqual([...settled.commonPublicChangedTrackIds448], [trackId]);
  assert.equal(db.prepare('SELECT like_count FROM track_stats WHERE track_id=?').get(trackId).like_count, 0);
  assert.deepEqual(writes, [], 'no public card or curated R2 write during settlement');
});
