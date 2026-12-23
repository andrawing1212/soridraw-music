// #1603 Catalog Worker titleRevision 보존 계약 시험.
// 범위: Music Note Catalog 허용목록(MUSIC_NOTE_CATALOG_FIELDS)에 titleRevision 한 필드를 추가한 변경만 검증한다.
// 운영·실계정·실제 R2/Firestore 접근 없음(전부 메모리 가짜).
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import { createEmptyCatalogJournal } from '../src/catalogJournal.js';

const uid = 'catalog-title-revision-fixture';
const baseKey = `catalog/v5/${uid}/musicNote.json`;
const journalKey = `catalog/v5/${uid}/musicNote/journal.json`;
const project = 'fixture-project';

const authFixture = `
  export const createRemoteJWKSet = () => null;
  export const decodeProtectedHeader = () => ({ alg: 'RS256', typ: 'JWT', kid: 'fixture' });
  export const importX509 = async () => null;
  export const jwtVerify = async () => ({ payload: { sub: '${uid}' } });
`;
const authFixtureUrl = `data:text/javascript,${encodeURIComponent(authFixture)}`;
let worker;
if (typeof nodeModule.registerHooks === 'function') {
  const hooks = nodeModule.registerHooks({
    resolve(specifier, context, next) {
      if (specifier === 'jose') return { url: authFixtureUrl, shortCircuit: true };
      return next(specifier, context);
    },
  });
  ({ default: worker } = await import('../src/index.js').finally(() => hooks.deregister()));
} else {
  const loader = `export async function resolve(specifier, context, next) {
    if (specifier === 'jose') return { url: ${JSON.stringify(authFixtureUrl)}, shortCircuit: true };
    return next(specifier, context);
  }`;
  nodeModule.register(`data:text/javascript,${encodeURIComponent(loader)}`);
  ({ default: worker } = await import('../src/index.js'));
}

// 메모리 R2: put 의 onlyIf(etagMatches / etagDoesNotMatch)를 실제처럼 평가한다.
const makeBucket = (objects, operations) => ({
  async get(key) {
    operations.push(['GET', key]);
    const record = objects.get(key);
    return record ? { etag: record.etag, text: async () => JSON.stringify(record.body) } : null;
  },
  async put(key, value, options = {}) {
    operations.push(['PUT', key]);
    const current = objects.get(key);
    if (options.onlyIf?.etagMatches && current?.etag !== options.onlyIf.etagMatches) return null;
    if (options.onlyIf?.etagDoesNotMatch === '*' && current) return null;
    const record = { etag: `etag-${operations.length}`, body: JSON.parse(value) };
    objects.set(key, record);
    return record;
  },
});

const headers = { Authorization: 'Bearer fixture', 'X-Firebase-AppCheck': 'fixture' };
const route = 'https://catalog.example/v1/catalog/musicNote';
const call = (env, path, init = {}) => worker.fetch(new Request(`${route}${path}`, {
  ...init,
  headers: { ...headers, ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(init.headers || {}) },
}), env);
const json = (value) => JSON.stringify(value);
const bytes = (value) => new TextEncoder().encode(json(value)).length;

const originalFetch = globalThis.fetch;
let firestoreQueries = [];
globalThis.fetch = async (url, init = {}) => {
  const target = String(url);
  if (target === 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com') {
    return Response.json({ fixture: 'fixture-cert' });
  }
  if (target.endsWith('/documents:runQuery')) {
    const body = JSON.parse(init.body);
    firestoreQueries.push(body);
    return Response.json([
      // 제목을 한 번 저장해 revision 이 생긴 곡(Firestore integerValue 는 문자열로 온다).
      { document: { name: `projects/${project}/databases/(default)/documents/favorites/rev3`, fields: {
        uid: { stringValue: uid }, title: { stringValue: 'Edited' }, titleRevision: { integerValue: '3' },
        createdAtMs: { integerValue: '30' },
      } } },
      // 실제 문서에 0 이 저장된 경우: 0 도 값이므로 보존한다.
      { document: { name: `projects/${project}/databases/(default)/documents/favorites/rev0`, fields: {
        uid: { stringValue: uid }, title: { stringValue: 'Zero' }, titleRevision: { integerValue: '0' },
        createdAtMs: { integerValue: '20' },
      } } },
      // revision 이 없는 기존 문서.
      { document: { name: `projects/${project}/databases/(default)/documents/favorites/legacy`, fields: {
        uid: { stringValue: uid }, title: { stringValue: 'Legacy' }, createdAtMs: { integerValue: '10' },
      } } },
    ]);
  }
  if (target.includes('/user_recent_songs/')) return new Response('{}', { status: 404 });
  throw new Error(`unexpected network call: ${target}`);
};

try {
  // ── 1. 델타/GET: 제목+revision 한 쌍 보존, revision 없는 행은 필드 부재 유지 ─────────────────────
  {
    const legacy = { id: 'legacy', firestoreId: 'legacy', uid, title: 'Legacy', createdAtMs: 2 };
    const paired = { id: 'paired', firestoreId: 'paired', uid, title: 'Old', titleRevision: 1, createdAtMs: 3 };
    const base = {
      schemaVersion: 4, authority: 'server', kind: 'musicNote', revision: 100,
      items: [paired, legacy], itemCount: 2, complete: true, generatedAtMs: 100,
    };
    const objects = new Map([
      [baseKey, { etag: 'base-etag', body: base }],
      [journalKey, { etag: 'journal-etag', body: createEmptyCatalogJournal({ kind: 'musicNote', baseKey, baseRevision: 100, itemCount: 2, now: 100 }) }],
    ]);
    const operations = [];
    const env = { SORIDRAW_SHARED_CATALOG_V1: '1', CATALOG: makeBucket(objects, operations) };

    const renamed = { ...paired, title: 'New title', titleRevision: 2 };
    const zeroRow = { id: 'zero', firestoreId: 'zero', uid, title: 'Zero', titleRevision: 0, createdAtMs: 4 };
    const untouchedLegacyUpsert = { ...legacy, noteColor: 'red' }; // 구 클라이언트 델타: titleRevision 없음
    const delta = {
      schemaVersion: 4, kind: 'musicNote', mutationId: 'title-pair',
      baseRevision: 100, revision: 101, baseItemCount: 2, nextItemCount: 3,
      upserts: [renamed, zeroRow, untouchedLegacyUpsert], deletedIds: [],
    };
    const acceptedResponse = await call(env, '/delta', { method: 'POST', body: json(delta) });
    assert.equal(acceptedResponse.status, 200);
    const accepted = await acceptedResponse.json();
    assert.deepEqual(operations.splice(0), [['GET', journalKey], ['GET', baseKey], ['PUT', journalKey]]);

    const stored = objects.get(journalKey).body.deltas[0].upserts;
    assert.deepEqual(stored[0], { ...renamed, __catalogSummary: true });
    assert.equal(stored[0].titleRevision, 2);
    assert.equal(stored[1].titleRevision, 0, '저장된 0 은 값이므로 보존');
    assert.equal(Object.hasOwn(stored[2], 'titleRevision'), false, 'revision 없는 델타 행에 필드를 만들지 않는다');

    // 증분 응답(known revision)과 전체 응답 모두 같은 행을 돌려준다.
    const syncResponse = await call(env, '', { headers: { 'X-Soridraw-Known-Revision': '100' } });
    const sync = await syncResponse.json();
    assert.equal(sync.mode, 'delta');
    assert.deepEqual(sync.deltas[0].upserts, stored);
    assert.deepEqual(operations.splice(0), [['GET', journalKey], ['GET', baseKey]]);

    const full = await (await call(env, '')).json();
    operations.length = 0;
    const byId = new Map(full.items.map((item) => [item.id, item]));
    assert.equal(byId.get('paired').title, 'New title');
    assert.equal(byId.get('paired').titleRevision, 2);
    assert.equal(byId.get('zero').titleRevision, 0);
    assert.equal(Object.hasOwn(byId.get('legacy'), 'titleRevision'), false);
    // revision 이 없는 행은 변경 전과 같은 키 집합·값(필드 추가 없음).
    assert.deepEqual(byId.get('legacy'), { ...untouchedLegacyUpsert, __catalogSummary: true });
    assert.deepEqual(Object.keys(byId.get('legacy')).sort(), ['__catalogSummary', 'createdAtMs', 'firestoreId', 'id', 'noteColor', 'title', 'uid']);
    assert.deepEqual(objects.get(baseKey).body, base, '기본 객체(R2)는 이 요청들로 바뀌지 않는다');

    // 구 클라이언트 호환: titleRevision 을 모르는 델타만 쓰는 흐름은 응답 형태가 변경 전과 같다.
    const legacyOnly = { ...legacy, title: 'Renamed by old client' };
    const legacyProjected = await (async () => {
      const second = { ...delta, mutationId: 'legacy-old-client', baseRevision: accepted.revision, revision: accepted.revision + 1, baseItemCount: 3, nextItemCount: 3, upserts: [legacyOnly] };
      const response = await call(env, '/delta', { method: 'POST', body: json(second) });
      assert.equal(response.status, 200);
      return (await (await call(env, '')).json()).items.find((item) => item.id === 'legacy');
    })();
    assert.deepEqual(legacyProjected, { ...legacyOnly, __catalogSummary: true });
  }

  // ── 2. 부트스트랩: Firestore select 마스크에 titleRevision 이 정확히 1개 추가, 행에는 있는 그대로만 ─────
  {
    const objects = new Map();
    const operations = [];
    const env = { SORIDRAW_SHARED_CATALOG_V1: '1', FIREBASE_PROJECT_ID: project, CATALOG: makeBucket(objects, operations) };
    firestoreQueries = [];
    const bootstrap = await call(env, '/bootstrap', { method: 'POST', body: json({ requiredRevision: 0 }) });
    assert.equal(bootstrap.status, 200);
    assert.equal(firestoreQueries.length, 1, 'Firestore runQuery 는 1회(요청 수 증가 없음)');
    const selected = firestoreQueries[0].structuredQuery.select.fields.map((field) => field.fieldPath);
    assert.equal(selected.filter((name) => name === 'titleRevision').length, 1);
    assert.equal(selected.length, new Set(selected).size, '중복 필드 없음');
    assert.deepEqual(firestoreQueries[0].structuredQuery.from, [{ collectionId: 'favorites' }]);

    const full = await (await call(env, '')).json();
    const byId = new Map(full.items.map((item) => [item.id, item]));
    assert.equal(byId.get('rev3').titleRevision, 3, 'integerValue 문자열 → 숫자');
    assert.equal(byId.get('rev0').titleRevision, 0);
    assert.equal(Object.hasOwn(byId.get('legacy'), 'titleRevision'), false, '없는 문서는 없는 채로 통과(0 으로 만들지 않음)');
  }

  // ── 3. 허용목록 계약: 기존 필드는 그대로, 추가는 titleRevision 하나 ─────────────────────────────────
  {
    const source = (await import('node:fs')).readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
    const match = source.match(/const MUSIC_NOTE_CATALOG_FIELDS = \[([\s\S]*?)\];/);
    assert.ok(match);
    const fields = [...match[1].replace(/\/\/[^\n]*/g, '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
    assert.equal(fields.filter((name) => name === 'titleRevision').length, 1);
    assert.equal(fields.length, new Set(fields).size);
    const withoutRevision = fields.filter((name) => name !== 'titleRevision');
    // 변경 전(df4bac24) 허용목록 길이. 이 값이 바뀌면 의도하지 않은 필드 추가/삭제다.
    assert.equal(withoutRevision.length, 78);
    for (const required of ['title', 'koreanTitle', 'englishTitle', 'noteFolderIds', 'sharedNoteFolderUpdatedAt', 'sunoLinks', 'creatorNickname']) {
      assert.ok(withoutRevision.includes(required), required);
    }
    assert.equal(fields.indexOf('titleRevision'), fields.indexOf('searchTokens') + 1, '제목 필드군 바로 뒤(클라이언트 MUSIC_NOTE_SUMMARY_KEYS 와 같은 위치)');
  }

  // ── 4. 비용 숫자: revision 이 있는 행만 +바이트, 없는 행은 +0, 요청/읽기 수 불변 ───────────────────────
  {
    const row = { id: 'x'.repeat(20), firestoreId: 'x'.repeat(20), uid, title: 'T', createdAtMs: 1700000000000, __catalogSummary: true };
    const withRevision = (value) => ({ ...row, titleRevision: value });
    const perRow = (value) => bytes(withRevision(value)) - bytes(row);
    assert.equal(perRow(0), 18, '`,"titleRevision":0`');
    assert.equal(perRow(7), 18);
    assert.equal(perRow(12), 19);
    assert.equal(perRow(1234), 21);
    console.log(`titleRevision 행당 추가 바이트: 0→${perRow(0)}B, 7→${perRow(7)}B, 12→${perRow(12)}B, 1234→${perRow(1234)}B (revision 없는 행 +0B)`);
  }
} finally {
  globalThis.fetch = originalFetch;
}

console.log('Music Note Catalog Worker: titleRevision 보존·필드 부재 유지·0 보존·select 마스크 1필드·R2 operation 수 불변 PASS');
