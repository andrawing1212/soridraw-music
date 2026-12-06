#!/usr/bin/env node
// 5단계 사전 점검(읽기 전용): 추천곡 즉시 반영(1526)과 Track Catalog Writer(103)를
// 정식에서 켤 수 있는지 조건표를 만든다. 어떤 쓰기도 하지 않는다.
// 결과가 전부 PASS가 아니면 플래그를 켜지 않는다(README 5단계 순서 참고).
//
// 사용: CLOUDFLARE_API_TOKEN=<읽기> node ops/server-s1/40-curated-catalog-readiness.mjs
import {execFileSync} from 'node:child_process';
import {activeVersionId, binding, cf, outDir, plainValue, save, snapshot} from './lib/cf.mjs';
import {scanMarkers} from './lib/markers.mjs';

const PROFILE_MEDIA_BUCKET = 'soridraw-profile-media';
const PROD = 'soridraw-explore-api';
const PREVIEW = 'soridraw-explore-preview';
const PROD_FN = 'https://asia-northeast3-soridraw-app-866a5.cloudfunctions.net/publicationRelease431Production';
const dir = outDir('curated-readiness');

// PROFILE_MEDIA 버킷을 바인딩한 모든 Worker = 공유 writer 후보 집합.
const scripts = await cf('/scripts');
const writers = {};
for (const script of scripts) {
  const name = script.id;
  try {
    const versionId = await activeVersionId(name);
    const snap = await snapshot(name, versionId);
    const r2 = snap.bindings.filter((b) => b.type === 'r2_bucket' && b.bucket_name === PROFILE_MEDIA_BUCKET).map((b) => b.name);
    if (!r2.length) continue;
    const markers = scanMarkers(snap.modules);
    writers[name] = {
      versionId, profileMediaBindings: r2,
      environment: plainValue(snap.bindings, 'SORIDRAW_ENVIRONMENT') ?? null,
      flags: Object.fromEntries(['SORIDRAW_CURATED_SIGNAL_1526', 'SORIDRAW_CURATED_SHARED_V466', 'SORIDRAW_CURATED_ALL_WRITERS_READY466',
        'SORIDRAW_CATALOG_ALL_WRITERS_READY_103', 'SORIDRAW_R2_CATALOG_V1', 'SORIDRAW_PUBLICATION_RELEASE431_ENDPOINT']
        .map((k) => [k, plainValue(snap.bindings, k) ?? null])),
      catalogWriterDO103: binding(snap.bindings, 'EXPLORE_CATALOG_WRITER_103')?.type === 'durable_object_namespace',
      hmacSecret: binding(snap.bindings, 'SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET')?.type === 'secret_text',
      markers,
    };
  } catch (error) {
    writers[name] = {error: String(error?.message || error)};
  }
}

const prod = writers[PROD] || {};
const preview = writers[PREVIEW] || {};
const live = Object.entries(writers).filter(([, w]) => !w.error);
let prodFnCurated = 'unknown';
try {
  // 서명 0 큐레이션 요청: 수락하는 함수면 431_CURATED_* 오류, 아니면 일반 431 오류가 돌아온다(데이터 변경 없음).
  const res = await fetch(PROD_FN, {method: 'POST', body: '{}', signal: AbortSignal.timeout(15_000),
    headers: {'Content-Type': 'application/json', 'X-Soridraw-Curated-Revision-Signature': '0'.repeat(64)}});
  const code = (await res.json().catch(() => null))?.error?.code || `HTTP_${res.status}`;
  prodFnCurated = code.startsWith('431_CURATED_') ? 'accepts' : code === 'HTTP_404' ? 'missing' : `rejects(${code})`;
} catch (error) {
  prodFnCurated = `error(${error.message})`;
}
let mainClientListens = false;
try {
  mainClientListens = execFileSync('git', ['grep', '-l', 'soridrawCuratedRevision', 'origin/main', '--', '*.ts', '*.tsx'], {encoding: 'utf8'}).trim().length > 0;
} catch {}

const gates = {
  // 1526: 정식 publisher 전환 조건
  '1526.a 정식 함수가 큐레이션 서명 수락(acceptCurated=true)': prodFnCurated === 'accepts',
  '1526.b 정식 core에 466 공유 리더 + 468 복구 저널 존재': !!(prod.markers?.curated_shared_466 && prod.markers?.curated_repair_journal_468),
  '1526.c 정식 SORIDRAW_CURATED_SHARED_V466=1': prod.flags?.SORIDRAW_CURATED_SHARED_V466 === '1',
  '1526.d 정식 SORIDRAW_CURATED_ALL_WRITERS_READY466=1': prod.flags?.SORIDRAW_CURATED_ALL_WRITERS_READY466 === '1',
  '1526.e 정식 core에 1526 런타임(정식 허용 게이트) 존재': !!prod.markers?.curated_signal_1526,
  '1526.f 정식 Worker HMAC secret 존재': !!prod.hmacSecret,
  '1526.g 정식 클라이언트(main)가 publicSync/soridrawCuratedRevision 수신': mainClientListens,
  '1526.h 단일 publisher: PREVIEW SORIDRAW_CURATED_SIGNAL_1526 != 1 (전환 직전 OFF)': preview.flags?.SORIDRAW_CURATED_SIGNAL_1526 !== '1',
  // 103: 모든 writer 준비 조건
  '103.a 모든 PROFILE_MEDIA writer에 103 코드 존재': live.length > 0 && live.every(([, w]) => w.markers?.p103_track_catalog_writer),
  '103.b 모든 PROFILE_MEDIA writer에 EXPLORE_CATALOG_WRITER_103 DO 바인딩': live.length > 0 && live.every(([, w]) => w.catalogWriterDO103),
  '103.c 모든 writer의 103 플래그가 같은 값(부분 ON 금지)': new Set(live.map(([, w]) => w.flags?.SORIDRAW_CATALOG_ALL_WRITERS_READY_103 ?? '0')).size === 1,
  '103.d 조회 실패 writer 없음': Object.values(writers).every((w) => !w.error),
};

save(dir, 'readiness.json', {generatedAt: new Date().toISOString(), prodFnCurated, mainClientListens, gates, writers});
console.log(`PROFILE_MEDIA writer: ${Object.keys(writers).join(', ') || '(없음)'}`);
for (const [gate, ok] of Object.entries(gates)) console.log(`${ok ? 'PASS' : 'HOLD'}  ${gate}`);
console.log(`[S1 readiness] 기록: ${dir}`);
