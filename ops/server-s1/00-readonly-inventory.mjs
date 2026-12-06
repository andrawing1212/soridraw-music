#!/usr/bin/env node
// 0단계(읽기 전용): 정식/PREVIEW Worker 활성 버전, 모듈 해시, bindings(비밀 값 제외),
// S1 관련 코드 마커, Firebase 함수 목록을 한 번에 저장한다. 어떤 쓰기도 하지 않는다.
//
// 사용: CLOUDFLARE_API_TOKEN=<읽기 토큰> node ops/server-s1/00-readonly-inventory.mjs [--no-firebase]
import {spawnSync} from 'node:child_process';
import {activeVersionId, deployment, moduleBytes, moduleInventory, outDir, redactBindings, save, snapshot, sortTraffic} from './lib/cf.mjs';
import {scanMarkers} from './lib/markers.mjs';

const WORKERS = (process.env.S1_WORKERS || 'soridraw-explore-api,soridraw-explore-preview,soridraw-media,soridraw-media-preview')
  .split(',').map((x) => x.trim()).filter(Boolean);

const dir = outDir('inventory');
const summary = {generatedAt: new Date().toISOString(), workers: {}, firebase: null};

for (const worker of WORKERS) {
  try {
    const dep = await deployment(worker);
    const versionId = await activeVersionId(worker);
    const snap = await snapshot(worker, versionId);
    const bindings = redactBindings(snap.bindings);
    summary.workers[worker] = {
      deploymentId: dep.id,
      traffic: sortTraffic(dep.versions),
      versionId,
      mainModule: snap.mainModule,
      compatibility: {date: snap.runtime.compatibility_date, flags: snap.runtime.compatibility_flags || []},
      modules: moduleInventory(snap.modules),
      bindings,
      markers: scanMarkers(snap.modules),
    };
    // 라이브 코드 원문은 비교용으로 로컬 임시 폴더에만 저장한다(저장소에 넣지 않는다).
    for (const m of snap.modules) save(dir, `${worker}__${m.name.replace(/[\\/]/g, '__')}`, moduleBytes(m));
    console.log(`[S1 inventory] ${worker} version=${versionId} modules=${snap.modules.length} bindings=${bindings.length}`);
  } catch (error) {
    summary.workers[worker] = {error: String(error?.message || error)};
    console.log(`[S1 inventory] ${worker} 조회 실패: ${summary.workers[worker].error}`);
  }
}

if (!process.argv.includes('--no-firebase')) {
  const result = spawnSync('firebase', ['functions:list', '--project', 'soridraw-app-866a5', '--json'],
    {encoding: 'utf8', shell: process.platform === 'win32', maxBuffer: 32 * 1024 * 1024});
  try {
    const rows = JSON.parse(result.stdout).result || [];
    summary.firebase = rows.map((f) => ({id: f.id, region: f.region, platform: f.platform, runtime: f.runtime}))
      .sort((a, b) => `${a.region}/${a.id}`.localeCompare(`${b.region}/${b.id}`));
    console.log(`[S1 inventory] Firebase 함수 ${rows.length}개, 431 Production 존재=${rows.some((f) => f.id === 'publicationRelease431Production')}`);
  } catch {
    summary.firebase = {error: 'firebase functions:list 실패(로그인 필요)'};
  }
}

const path = save(dir, 'inventory.json', summary);
console.log(`[S1 inventory] 저장: ${path}`);
for (const [worker, row] of Object.entries(summary.workers)) {
  if (row.error) continue;
  const flags = Object.fromEntries(row.bindings
    .filter((b) => /^SORIDRAW_(ENVIRONMENT|PUBLICATION_RELEASE431_ENDPOINT|CURATED_|CATALOG_|R2_CATALOG|NOTIFICATION_|SHARED_CATALOG)/.test(b.name) ||
      b.name === 'SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET')
    .map((b) => [b.name, b.type === 'secret_text' ? '(secret 있음)' : b.text]));
  console.log(`\n== ${worker} ==\n플래그: ${JSON.stringify(flags, null, 1)}\n마커: ${JSON.stringify(row.markers)}`);
}
