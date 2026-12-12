// 좋아요 W1 큐(069) 접수·집계 SQL 의 "같은 의도 재전송" 의미 증명 (오프라인, 로컬 SQLite).
//
// 목적: 클라이언트가 실패/고아 전송을 같은 operationId 로 재전송(#1884)할 때 서버의 실제
// 배치 경로(handleLikeBatch034 -> enqueueExploreLikeBatch035 -> 069 큐 -> 집계)에서 무엇이
// 보장되는지 코드 근거로 확인한다. 저장소의 canonical/preview-worker.js 에서 함수를 그대로
// 추출해 실행한다(복사 구현 아님). 원격·공유 TEST·운영 데이터 접근 없음. 비밀 값 불필요.
//
// 결론(이 스크립트가 고정하는 현재 서버 동작):
//  1) 같은 payload 를 같은 ms 에 두 번 접수하면 batch_id 가 같아 INSERT OR IGNORE 로 1행.
//  2) 서버 수신 시각이 다른 재전송은 별도 큐 행(+W1)이지만 집계는 곡·사용자별 "최신 의도" 한
//     건만 보므로 같은 의도의 재전송은 집계 결과(delta)를 바꾸지 않는다(멱등).
//  3) operationId/expectedRevision 은 이 경로에서 읽기만 하고 중복·순서 방어에 쓰이지 않는다.
//     따라서 첫 시도가 서버에 도달한 뒤 다른 기기가 반대로 바꾸고 나서 재전송이 도착하면
//     더 늦은 수신 시각 때문에 재전송이 이긴다(알려진 잔여 위험, 서버 dedupe 도입 시 갱신).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const source = readFileSync('cloudflare/explore-worker/canonical/preview-worker.js', 'utf8');

const extract = (name) => {
  const re = new RegExp(`(?:async )?function ${name}\\(`);
  const match = re.exec(source);
  assert.ok(match, `${name} not found`);
  const end = source.indexOf('\n}\n', match.index);
  assert.ok(end > match.index && end - match.index < 12000, `${name} boundary`);
  return source.slice(match.index, end + 2);
};

const names = ['exploreLikeCutoffKey069040', 'exploreLikeQueueSource039',
  'exploreLikeAggregateSnapshotCte039', 'exploreLikeW1Batch040'];
const load = new Function(`${names.map(extract).join('\n')}\nreturn { ${names.join(', ')} };`);
const server = load();

// 접수 SQL 은 enqueueExploreLikeBatch035Core174 의 INSERT OR IGNORE 와 동일 형태(정확히 추출해 대조).
const intakeSql = /INSERT OR IGNORE INTO explore_like_batches_069\(\s*batch_id, user_uid, created_at, mutation_count, mutations_json\s*\) VALUES \(\?, \?, \?, \?, \?\)/;
assert.match(extract('enqueueExploreLikeBatch035Core174'), intakeSql);
const handler = extract('handleLikeBatch034');
assert.match(handler, /status: 'legacy-queued'/, '활성 배치 경로 응답은 legacy-queued');
assert.ok(!/applyAtomically|duplicate|revision-conflict/.test(handler),
  '배치 경로는 operationId/revision 판정을 하지 않는다(171 단건 경로와 다름)');

const makeDb = () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE explore_like_batches_035(batch_id TEXT, user_uid TEXT, created_at INTEGER, mutation_count INTEGER, mutations_json TEXT);
    CREATE TABLE explore_like_batches_069(batch_id TEXT PRIMARY KEY, user_uid TEXT NOT NULL, created_at INTEGER NOT NULL, mutation_count INTEGER NOT NULL, mutations_json TEXT NOT NULL) WITHOUT ROWID;
    CREATE TABLE likes(track_id TEXT, user_uid TEXT, created_at INTEGER, PRIMARY KEY(track_id, user_uid));
  `);
  return db;
};

const enqueue = async (db, uid, mutations, now) => {
  const next = await server.exploreLikeW1Batch040(uid, mutations, now);
  const result = db.prepare(`INSERT OR IGNORE INTO explore_like_batches_069(
    batch_id, user_uid, created_at, mutation_count, mutations_json) VALUES (?, ?, ?, ?, ?)`)
    .run(next.batchId, uid, next.batchAt, next.payload.length, JSON.stringify(next.payload));
  return { inserted: Number(result.changes) > 0, batchId: next.batchId };
};

// processExploreLikeAggregateWave035 와 같은 boundary/CTE 로 곡별 delta 를 읽는다.
const aggregateDeltas = (db, cutoff) => {
  const boundary = db.prepare(`
    WITH all_batches AS (${server.exploreLikeQueueSource039(false, true, cutoff)})
    SELECT created_at, batch_id, queue_kind FROM all_batches
    WHERE created_at <= ? ORDER BY created_at DESC, batch_id DESC, queue_kind DESC LIMIT 1`).get(cutoff);
  if (!boundary) return {};
  const cte = server.exploreLikeAggregateSnapshotCte039(false, true, cutoff);
  const rows = db.prepare(`${cte} SELECT track_id, SUM(delta) AS delta FROM deltas GROUP BY track_id`)
    .all(boundary.created_at, boundary.batch_id, boundary.queue_kind, cutoff);
  return Object.fromEntries(rows.map((row) => [row.track_id, Number(row.delta)]));
};
const applyLikes = (db, uid, desired) => { // 집계 반영(최종 상태만): likes 멤버십
  for (const [trackId, liked] of Object.entries(desired)) {
    if (liked) db.prepare('INSERT OR IGNORE INTO likes(track_id, user_uid, created_at) VALUES (?, ?, 1)').run(trackId, uid);
    else db.prepare('DELETE FROM likes WHERE track_id = ? AND user_uid = ?').run(trackId, uid);
  }
};
const queueRows = (db) => Number(db.prepare('SELECT COUNT(*) AS n FROM explore_like_batches_069').get().n);

const UID = 'qa_viewer';
const T = 1_900_000_000_000;
const like = (liked) => [{ trackId: 'trackA', liked, mutationAt: T }];

// 1) 같은 ms 같은 payload: batch_id 동일 → 1행
{
  const db = makeDb();
  assert.equal((await enqueue(db, UID, like(true), T)).inserted, true);
  assert.equal((await enqueue(db, UID, like(true), T)).inserted, false);
  assert.equal(queueRows(db), 1);
}

// 2) 다른 시각 재전송: 큐 행 +1(W1 추가) 이지만 집계 delta 는 그대로(멱등)
{
  const db = makeDb();
  await enqueue(db, UID, like(true), T);
  const once = aggregateDeltas(db, T + 120_000);
  assert.deepEqual(once, { trackA: 1 });
  await enqueue(db, UID, like(true), T + 31_000); // 재전송(클라이언트 30초 뒤)
  assert.equal(queueRows(db), 2, '재전송은 큐 행 1개를 더 쓴다(곡당 최악 W2)');
  assert.deepEqual(aggregateDeltas(db, T + 120_000), { trackA: 1 }, '같은 의도 재전송은 delta 를 두 번 올리지 않는다');
  // 첫 시도가 이미 집계된 뒤 재전송이 와도 delta 0(이미 멤버)
  const db2 = makeDb();
  await enqueue(db2, UID, like(true), T);
  applyLikes(db2, UID, { trackA: true });
  await enqueue(db2, UID, like(true), T + 31_000);
  assert.deepEqual(aggregateDeltas(db2, T + 120_000), { trackA: 0 }, '이미 반영된 의도의 재전송은 delta 0');
}

// 3) 도달하지 못한 첫 시도(재전송이 유일한 접수): 재전송이 정상 반영
{
  const db = makeDb();
  await enqueue(db, UID, like(true), T + 31_000);
  assert.deepEqual(aggregateDeltas(db, T + 200_000), { trackA: 1 });
}

// 4) 알려진 잔여 위험(특성 기록): 첫 시도 도달 → 다른 기기 반대 변경 → 늦은 재전송이 최신으로 이김
{
  const db = makeDb();
  await enqueue(db, UID, like(true), T);                       // A: like (도달, ACK 유실)
  applyLikes(db, UID, aggregateDeltas(db, T + 1000) ? { trackA: true } : {});
  const phone = [{ trackId: 'trackA', liked: false, mutationAt: T + 10_000 }];
  await enqueue(db, UID, phone, T + 10_000);                   // 폰: unlike
  assert.deepEqual(aggregateDeltas(db, T + 20_000), { trackA: -1 }, '폰 취소가 최신이면 -1');
  await enqueue(db, UID, like(true), T + 31_000);              // A: 30초 뒤 재전송(동일 의도)
  assert.deepEqual(aggregateDeltas(db, T + 40_000), { trackA: 0 },
    'KNOWN_RISK: 재전송이 폰의 더 새로운 취소를 되돌린다(서버가 operationId/revision 으로 막지 않음). ' +
    '서버 dedupe 도입 시 이 기대값을 갱신하고 #1884 재전송 정책 재검토');
}

console.log('verify-like-queue-replay-semantics: PASS (idempotent same-intent replay; stale-replay risk characterized)');
