# 서버 연결 S1 — 정식 Worker·Functions 배포 준비 런북 (#1592)

디렉터 승인(2026-12-06): 뮤직노트 media Worker, 공개 상태 실시간 반영, 추천곡 즉시 반영, 기타 남은 서버 연결을 정식에 배포한다.
이 폴더는 **배포 준비물**(절차·스크립트·패치)이다. 실제 실행은 공동 총괄이 단계별로 한다. 이 PR을 만들면서 클라우드에 쓴 것은 없다.

## 원칙

- **라이브 기준 + 승인된 차이분만.** Explore Worker는 정식 활성 버전의 모듈 바이트와 bindings(`inherit`)를 그대로 쓰고, 아래 표의 차이분만 더한다. `cloudflare/explore-worker/canonical/*`(main, 라이브보다 오래됨)은 배포하지 않는다.
- media Worker는 main 소스를 배포하는 기존 도구(`.deploy/release-media-worker-runtime.mjs`)를 쓰되, **라이브에만 있는 코드가 0개일 때만** 진행한다(1단계).
- Functions는 `--only functions:publicationRelease431Production` **단일 함수**만. Rules·Hosting·다른 함수는 배포하지 않는다.
- 모든 쓰기 동작은 `S1_APPROVAL=<정확한 문구>`가 없으면 즉시 멈춘다. 기본 동작은 읽기 전용이다.
- 기록(라이브 코드 사본, 보고서)은 저장소가 아니라 임시 폴더(`$TMPDIR/soridraw-s1/...` 또는 `S1_OUT_DIR`)에 남는다.

## 고정값

| 항목 | 값 |
|---|---|
| Cloudflare 계정 | `e1a30fc9ef497fda1d34f4ab3dc1da45` (기존 스크립트와 동일) |
| 정식 Explore Worker | `soridraw-explore-api` (`SORIDRAW_ENVIRONMENT=production`) |
| 정식 media Worker | `soridraw-media` (`cloudflare/media-worker/wrangler.jsonc` `env.production`) |
| Firebase 프로젝트 / 지역 | `soridraw-app-866a5` / `asia-northeast3` (PREVIEW·정식 공용, RTDB 공용) |
| 함수 소스 고정 SHA | preview `4032e48fa7f1bdb2669f946c410cc8d440af5841` — Candidate 현재 소스(APP1526 함수 소스 갱신 기준)와 같고, 그 뒤로 431 소스·lockfile·패치 101 변경 없음(`git diff --stat 4032e48 origin/preview` 0줄) |
| 정식 함수 URL | `https://asia-northeast3-soridraw-app-866a5.cloudfunctions.net/publicationRelease431Production` |

## 필요한 권한·도구

- `CLOUDFLARE_API_TOKEN`: 0·1·4단계 읽기는 *Workers Scripts:Read*로 충분. 3단계 stage/probe/activate/rollback은 *Workers Scripts:Edit* 필요. 로컬 wrangler 로그인 대신 토큰을 쓴다.
- Firebase/Google: `gcloud`(인증) + `npx firebase-tools@15.30.1`(인증). 2단계 전용.
- Node 22 권장(CI 기준). Windows는 Git Bash에서 `.sh` 실행.

## 실행 순서 한눈에

| 단계 | 내용 | 스크립트 | 쓰기 | 앞 단계 의존 |
|---|---|---|---|---|
| 0 | 라이브 인벤토리 | `00-readonly-inventory.mjs` | 없음 | — |
| 1 | media Worker 라이브↔main 차이 → 배포 | `10-media-live-diff.mjs` → `.deploy/release-media-worker-runtime.mjs production …` | 차이 PASS 후에만 | 0 권장 |
| 2 | 함수 `publicationRelease431Production` 단일 배포 | `30-functions-431-production.sh` | deploy만 | — |
| 3 | 정식 Explore Worker에 431 endpoint 연결 | `20-explore-431-endpoint.mjs` | stage/probe/activate만 | **2 완료 필수** |
| 4 | (읽기) 1526·103 활성화 조건표 | `40-curated-catalog-readiness.mjs` | 없음 | — |
| 5 | 추천곡 1526 정식 전환 / 103 Writer | 이 문서 5절(별도 PR 필요) | — | 4 전부 PASS |
| 6 | 기타 서버 연결 목록 | 이 문서 6절 | — | — |

1단계(media)와 2→3단계(공개 상태)는 서로 독립이다. 어느 쪽을 먼저 해도 된다.

---

## 0단계 — 라이브 인벤토리 (읽기 전용)

```bash
CLOUDFLARE_API_TOKEN=<읽기 토큰> node ops/server-s1/00-readonly-inventory.mjs
```

- 대상: `soridraw-explore-api`, `soridraw-explore-preview`, `soridraw-media`, `soridraw-media-preview` (`S1_WORKERS`로 변경 가능).
- 저장: 활성 버전 ID, 모듈 이름·SHA-256, bindings(비밀 값 제외), S1 관련 코드 마커(`lib/markers.mjs`), Firebase 함수 목록.
- 이 결과의 **활성 버전 ID가 각 단계의 롤백 기준**이다. 실행 전 반드시 보관한다.

## 1단계 — media Worker `soridraw-media`

### 1-1. 차이 확인 (읽기 전용)

```bash
npm --prefix cloudflare/media-worker install --no-audit --no-fund --no-package-lock
CLOUDFLARE_API_TOKEN=<읽기 토큰> node ops/server-s1/10-media-live-diff.mjs
```

- main 번들은 `wrangler deploy --dry-run --env production --outdir`(로컬, 인증 불필요)로 만들고, 라이브 번들은 Cloudflare 활성 버전 모듈(`GET /workers/workers/soridraw-media/versions/<id>?include=modules`)로 가져온다. Issue에 적힌 `GET …/scripts/soridraw-media/content`는 마지막 *업로드* 내용이라 롤백 뒤의 실제 서비스 버전과 다를 수 있어, 활성 버전 API를 쓴다(기존 `prepare-from-dashboard.mjs`의 물리 확정 경로와 같은 이유).
- 비교 단위: 번들 안의 함수/클래스 선언명 + 의미 있는 문자열(경로 `/v1/...`, 오류 코드 `AUTH_TOKEN_MISSING` 같은 대문자 상수, `x-soridraw-*` 헤더, `SORIDRAW_*`). esbuild의 숫자 접미사(`fetch2`)는 같은 이름으로 본다. bindings도 `wrangler.jsonc env.production`과 비교한다.
- 판정
  - `S1_MEDIA_LIVE_SUBSET_OF_MAIN=PASS`(exit 0): 라이브 코드는 모두 main에 있다 → 1-2로.
  - `S1_MEDIA_LIVE_ONLY_CODE=HOLD`(exit 3): 라이브에만 있는 함수 본문이 `live-only-fn__<이름>.js`로 추출된다. **main 배포 금지.** 이 코드를 `cloudflare/media-worker/src`로 옮기는 *보존 PR*을 먼저 병합하고 1-1을 다시 실행해 PASS를 받는다(소스를 라이브의 상위집합으로 만든 뒤 배포 = 라이브 코드 보존).
  - `mainOnly*` 항목은 이번 배포로 새로 정식에 들어가는 코드다(#1584 다중 폴더·Catalog 발행 등). 승인 범위인지 확인한다.
- 시험: `node ops/server-s1/10-media-live-diff.mjs --self-test`

### 1-2. 배포 (기존 도구 재사용, 트래픽 분리)

```bash
export CLOUDFLARE_API_TOKEN=<편집 토큰>
node .deploy/release-media-worker-runtime.mjs production dry-run     # 바인딩·버킷·플래그 고정 검사 + 번들 SHA
node .deploy/release-media-worker-runtime.mjs production upload      # 새 버전 업로드(트래픽 0). 출력의 버전 ID 기록
RELEASE_MEDIA_WORKER_VERSION=<새 버전> node .deploy/release-media-worker-runtime.mjs production activate
node .deploy/release-media-worker-runtime.mjs production verify
```

- 사전 확인: 1-1 PASS, 0단계 활성 버전 ID 보관, `SORIDRAW_SHARED_CATALOG_V1=1`·`MEDIA=soridraw-media`·`CATALOG=soridraw-user-catalog`이 라이브와 같음(도구가 검사).
- 검증: `verify`(바인딩·헬스·CORS), 비인증 `GET https://soridraw-media.andrawing1212.workers.dev/v1/catalog/...` 401 `AUTH_TOKEN_MISSING` 유지, 정식 실기기에서 뮤직노트 폴더 목록·저장 1회.
- 롤백: `RELEASE_MEDIA_WORKER_VERSION=<0단계 버전> node .deploy/release-media-worker-runtime.mjs production restore` (`wrangler versions deploy <id>@100%`).
- 위험: 공유 `soridraw-user-catalog` 버킷을 PREVIEW·TEST와 함께 쓴다. 새 코드가 다중 폴더 필드를 쓰기 시작하면 구 버전으로 롤백해도 데이터는 남는다(구 버전은 기존 단일 폴더 호환 읽기). 도구의 `hashReleaseIdentity`는 `src/index.js`만 해시하고 `src/catalogJournal.js`는 빠져 있다(번들 SHA는 둘 다 포함하므로 실제 동일성 검사는 유효).

## 2단계 — 함수 `publicationRelease431Production` 단일 배포

### Candidate 배포 근거

- `origin/preview:.github/workflows/publication-signal-preview-release-431.yml` (APP434, preview SHA `8eb3264f…` 고정, 독립 감사 PASS 조건)
  1. preview 소스 체크아웃 → `npm --prefix functions ci` → `npm --prefix functions run build`
  2. `verify-431/432/433/434` 검증
  3. 빌드 결과 중 `explorePublicationReleaseEndpoint431.js`·`explorePublicationRelease431.js`만 복사한 **격리 패키지**와 단일 export `index.js` 생성(“전체 Functions 번들에는 이 프로젝트에 없는 secret을 쓰는 Stage420 export가 섞여 있어 스캔하지 않는다”)
  4. `gcloud secrets describe SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET` + 함수 부재 확인
  5. `firebase-tools@15.30.1 deploy --config preview.publication431.firebase.json --only functions:publicationRelease431Candidate`
  6. 배포 전후 `gcloud functions list` 비교: 정확히 +1, 나머지 updateTime 동일, main/production ref 불변
- 이후 `scripts/app1526-publication-function-update.py`(main)가 같은 Candidate의 두 모듈만 `buildConfig.source` 교체(preview `4032e48`).
- 2026-12-06 읽기 조회: 정식 함수 48개(asia-northeast3 13개) 중 `publicationRelease431Candidate`만 있고 `publicationRelease431Production`은 없음(GET 404). Candidate는 GET 405.

### securedIndex 파이프라인과 격리 패키지의 관계

- `functions/package.json`의 `main`은 `lib/securedIndex.js`이고, `npm run build`의 `prebuild`가 `apply-suno-wav-rescue-*.cjs` → `build-secured-index.cjs`(`src/index.ts`를 복사해 Suno 함수 7개에 App Check 가드를 넣은 `src/securedIndex.ts` 생성) → `apply-firestore-usage-export.cjs` → `apply-gemini-latency.cjs` → `tsc` 순으로 돈다.
- 스크립트는 이 파이프라인을 **그대로** 실행해 431 모듈을 컴파일한다. 431 모듈은 securedIndex 가드 대상이 아니므로 컴파일 결과가 같다.
- 배포는 securedIndex가 아니라 격리 패키지로 한다. securedIndex에는 48개 라이브 함수 정의와 이 프로젝트에 없는 Stage420 secret 파라미터가 섞여 있어, `--only`를 써도 Firebase CLI가 전체 코드베이스를 분석한다. 격리 패키지에는 함수가 1개뿐이므로 다른 함수가 배포 대상에 들어갈 수 없다.
- main의 `functions/src`에는 431 소스가 아직 없다. 이 PR은 main Functions 소스를 바꾸지 않는다(정식 배포 소스는 고정 SHA).

### 명령

```bash
bash ops/server-s1/30-functions-431-production.sh build     # 클라우드 접근 없음: 고정 소스 추출·정식 빌드·검증·격리 패키지
bash ops/server-s1/30-functions-431-production.sh plan      # build + secret 존재·함수 부재·함수 목록 저장(읽기)
S1_APPROVAL=DEPLOY_431_PRODUCTION_FUNCTION bash ops/server-s1/30-functions-431-production.sh deploy
bash ops/server-s1/30-functions-431-production.sh verify    # 읽기: 상태·secret·음성 서명 검사
```

- `deploy` 내부의 실제 배포 명령:
  `npx --yes firebase-tools@15.30.1 deploy --project soridraw-app-866a5 --config production.publication431.firebase.json --only functions:publicationRelease431Production --non-interactive`
- **영향 0 증명**(스크립트가 자동 검사): 배포 전후 `gcloud functions list` → 목록이 정확히 +1, 대상 함수 ACTIVE·nodejs22·secret 연결, 기존 모든 함수의 `updateTime` 동일. 하나라도 어긋나면 실패로 끝난다.
- 음성 검사: `GET` → 405, 서명 0으로 채운 `POST` → 403 `431_PUBLICATION_RELEASE_BAD_SIGNATURE`. 서명 검사가 RTDB 접근보다 먼저라 데이터 변경이 없다.
- 이 시점에는 아무도 이 함수를 부르지 않는다(정식 Worker endpoint 미설정) → 사용자 영향 0.
- 롤백(반드시 3단계 Worker를 먼저 되돌린 뒤): `S1_APPROVAL=DELETE_431_PRODUCTION_FUNCTION bash ops/server-s1/30-functions-431-production.sh rollback` — 이 함수 1개만 삭제.
- 위험: 런타임 서비스 계정이 Candidate와 같으면 secret 접근 권한이 이미 있어 IAM 변경이 없다. 다르면 firebase-tools가 secret에 `secretAccessor`를 부여한다(권한 변경). `plan` 출력과 배포 로그에서 확인하고, 부여가 일어나면 보고에 남긴다.
- 로컬 확인(이 PR): Windows/Node 24에서 `build` 실행 PASS — `APP431~434` 검증 전부 PASS, `S1_431_EXACT_SINGLE_EXPORT=PASS`. 격리 모듈 SHA-256: `explorePublicationRelease431.js 641d92fc…`, `explorePublicationReleaseEndpoint431.js f983ec95…`. (npm 11은 루트 `npm ci`가 lockfile 플랫폼 의존성 검사로 실패해, 스크립트가 lock 고정 `typescript@5.8.3`만 따로 설치한다. Node 22/npm 10에서는 `npm ci`가 그대로 통과.)

## 3단계 — 정식 Explore Worker에 공개 상태 실시간 반영 연결

### 조사 결과

- 패치 `101-publication-live-convergence.mjs`(preview)에는 `SORIDRAW_ENVIRONMENT==='preview'` 조건이 **없다**. 공개/비공개 변경 시 R2 상태를 쓰고 `env.SORIDRAW_PUBLICATION_RELEASE431_ENDPOINT`로 HMAC 서명 콜백을 보낸다. endpoint가 비어 있으면 콜백만 실패하고 경고 로그 후 **사용자 변경은 성공**한다(“server invalidation deferred”).
- #1581 조사에서 정식 Worker에 101이 추가한 경로(`/v1/publication-live-card`·`/v1/publication-cards`)가 PREVIEW와 같은 401로 응답했다 → **101 코드는 정식에 이미 있을 가능성이 높다.** 따라서 필요한 것은 보통 env 1개다. 스크립트가 라이브 core에서 마커 `SORIDRAW_PUBLICATION_LIVE_CONVERGENCE_432_20261019`로 직접 확인하고, 없을 때만 `--apply-101`로 패치한다.
- `SORIDRAW_ENVIRONMENT==='preview'` 조건이 실제로 있는 곳은 1526 런타임(`curatedSignalEnabled1526`)과 팔로우 QA·알림 보존(013) 런타임이다(5·6절).
- HMAC secret `SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET`: **필요.** Worker가 서명하고 함수가 같은 이름의 Firebase Secret Manager 값으로 검증한다. 정식 Worker에 이미 있는지는 0단계/`plan`에서 확인한다(Stage416 private 경로용으로 들어가 있을 수 있음). 없으면 Secret Manager 최신 값과 **같은 값**을 넣어야 한다.

### 승인된 차이분

| 차이분 | 조건 | 내용 |
|---|---|---|
| A | 항상 | `plain_text SORIDRAW_PUBLICATION_RELEASE431_ENDPOINT = …/publicationRelease431Production` |
| B | 라이브에 secret 없을 때만 | `secret_text SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET` (`S1_HMAC_SECRET`로 전달, 출력 안 함) |
| C | 라이브 core에 101 마커 없을 때만 | preview `4032e48`의 패치 101을 **라이브 core**에 적용(`--apply-101`). 선행 조건이 없으면 패치가 스스로 중단 |

그 밖의 모든 모듈 바이트·bindings·compatibility는 활성 버전과 같아야 하며, 스크립트가 업로드 직후 다시 읽어 비교한다.

### 명령

```bash
export CLOUDFLARE_API_TOKEN=<토큰>
node ops/server-s1/20-explore-431-endpoint.mjs plan            # 읽기: 필요한 차이분 판정, base 버전 기록
# (B가 필요할 때만) export S1_HMAC_SECRET="$(gcloud secrets versions access latest --secret=SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET --project=soridraw-app-866a5)"
S1_APPROVAL=STAGE_EXPLORE_431_PRODUCTION node ops/server-s1/20-explore-431-endpoint.mjs stage [--apply-101]
S1_APPROVAL=PROBE_EXPLORE_431_PRODUCTION    S1_CANDIDATE_VERSION=<id> node ops/server-s1/20-explore-431-endpoint.mjs probe
S1_APPROVAL=ACTIVATE_EXPLORE_431_PRODUCTION S1_CANDIDATE_VERSION=<id> node ops/server-s1/20-explore-431-endpoint.mjs activate
node ops/server-s1/20-explore-431-endpoint.mjs verify          # 읽기
```

- 사전 확인: 2단계 `verify` PASS(stage가 함수 음성 검사로 다시 확인), 정식 Worker가 단일 100% 버전, `SORIDRAW_ENVIRONMENT=production`, endpoint가 Candidate를 가리키지 않음.
- `stage`: `POST /workers/workers/soridraw-explore-api/versions?deploy=false` — 트래픽 변화 없음(전후 비교).
- `probe`: base 100% + 후보 0% 배포 후 `Cloudflare-Workers-Version-Overrides`로 후보를 고정해 공개 GET/OPTIONS 5개 응답 코드를 base와 비교.
- `activate`: 후보 100%.
- 실사용 검증(3-5): 디렉터 계정으로 정식에서 테스트 곡 1개 공개→비공개 전환 → (1) 다른 기기의 정식 탐색 화면에 새로고침 없이 반영, (2) RTDB `publicSync/explorePublication` 값 갱신(읽기), (3) `gcloud functions logs read publicationRelease431Production --region asia-northeast3`에 `PUBLISHED`, (4) Worker 로그에 `431_PUBLICATION_RELEASE_CALLBACK_NOT_CONFIRMED` 경고 없음.
- 롤백: `S1_APPROVAL=ROLLBACK_EXPLORE_431_PRODUCTION S1_ROLLBACK_VERSION=<base> node ops/server-s1/20-explore-431-endpoint.mjs rollback` → endpoint 없는 이전 버전으로 복귀. 콜백만 멈추고 공개/비공개 저장은 그대로 동작한다.
- 위험: 공개 상태 신호는 PREVIEW와 같은 공용 RTDB 경로를 쓴다(Candidate도 같은 경로에 씀). 신호는 trackId·ownerUid·status·시각만 담고 카드 본문은 R2/Edge에서 읽는다. secret 값이 다르면 함수가 403을 내고 경고 로그만 남는다(사용자 저장은 성공) → 3-5 (3)(4)로 판별.

## 4단계 — 1526·103 활성화 조건표 (읽기 전용)

```bash
CLOUDFLARE_API_TOKEN=<읽기 토큰> node ops/server-s1/40-curated-catalog-readiness.mjs
```

계정의 모든 Worker 중 R2 `soridraw-profile-media`를 바인딩한 것을 **공유 writer 집합**으로 잡고, 아래 조건을 PASS/HOLD로 출력한다.

## 5단계 — 추천곡 즉시 반영(1526)·Track Catalog Writer(103)

### 1526 조사 결과

- `runtime/curated-revision-signal-1526.mjs`(preview)
  - 활성 조건: `SORIDRAW_ENVIRONMENT==='preview'` **그리고** `SORIDRAW_CURATED_SIGNAL_1526`·`SORIDRAW_CURATED_SHARED_V466`·`SORIDRAW_CURATED_ALL_WRITERS_READY466` 모두 `'1'`.
  - endpoint 고정: 상수 `CURATED_ENDPOINT_1526 = …/publicationRelease431Candidate`이고, `env.SORIDRAW_PUBLICATION_RELEASE431_ENDPOINT`가 이 값과 **정확히 같지 않으면** `CURATED_SIGNAL_BINDING_1526` 오류로 전달을 보류한다.
  - 설계: “기존 PREVIEW APP468 저널이 **유일한 publisher**”. 신호는 공용 RTDB `publicSync/soridrawCuratedRevision` 한 곳.
- 함수: `publicationRelease431Production = makePublicationRelease431()` → `acceptCurated=false`. **정식 함수는 추천곡 서명 요청을 받지 않는다**(Candidate만 `true`).
- 정식 Worker에는 1526이 적용되지 않았다: APP1526은 PREVIEW core(`preview-entry.mjs`, SHA `1a04794f…`)에만 해시 고정 빌더(`scripts/lib/curated-signal-worker-1526.mjs`)로 적용했고, 그 실행에서 정식 활성 버전 `b19828b2-…`은 불변으로 검사됐다.
- 정식 클라이언트: main에는 `soridrawCuratedRevision` 수신 코드가 없다(#1581 표 16번 `exploreCurationService.ts` 이식 대상).

### 1526 정식 활성화에 필요한 것 (별도 PR + 별도 승인)

1. **클라이언트**: main에 추천곡 신호 수신 이식(PREVIEW `exploreCurationService.ts`). 이것만 해도 PREVIEW 경유 추천곡 변경은 정식 사용자에게 즉시 반영된다(같은 RTDB 신호, 같은 v466 공유 목록).
2. **함수 코드 차이분**: `publicationRelease431Production = makePublicationRelease431(true)`로 바꾼 소스를 고정 SHA로 만들고, 2단계 스크립트를 *기존 함수 소스 교체* 방식(`app1526-publication-function-update.py`처럼 `buildConfig.source`만 교체)으로 갱신.
3. **Worker 코드 차이분**(정식 core 대상 해시 고정 빌더 새로 작성):
   - `curatedSignalEnabled1526`: `env.SORIDRAW_ENVIRONMENT==='preview'` → `['preview','production'].includes(env.SORIDRAW_ENVIRONMENT)`
   - `CURATED_ENDPOINT_1526` 상수 → 환경별 값(`production` → `…/publicationRelease431Production`)과 env 일치 검사 유지
   - 468 알람 경로의 `if (this.env?.SORIDRAW_ENVIRONMENT === "preview")` 분기(정식 레거시 캐시 재생성 생략)도 정식 동작을 따로 검토
4. **env 플래그**(정식): `SORIDRAW_CURATED_SHARED_V466=1`, `SORIDRAW_CURATED_ALL_WRITERS_READY466=1`(이미 1인지 4단계로 확인), `SORIDRAW_PUBLICATION_RELEASE431_ENDPOINT`(3단계), 마지막에 `SORIDRAW_CURATED_SIGNAL_1526=1`.
5. **순서(단일 publisher 유지)**: ① 클라이언트 이식 배포 → ② 함수 acceptCurated 갱신 → ③ 정식 Worker 1526 코드 stage(플래그 0) → ④ PREVIEW `SORIDRAW_CURATED_SIGNAL_1526` OFF → ⑤ 정식 `SORIDRAW_CURATED_SIGNAL_1526=1` 버전 활성화 → ⑥ 추천곡 1건 변경으로 신호 1회 확인. ④와 ⑤ 사이에는 신호가 잠시 없을 뿐(목록은 다음 조회에 반영), 둘을 동시에 켜면 publisher가 둘이 되므로 금지.
6. **추천곡 RTDB 규칙**은 `scripts/app1526-curated-rules-only.mjs`로 이미 라이브 기준 변형에 포함됐다. Rules 전체 배포 금지.

### 103 Track Catalog Writer — 모든 writer 준비 조건

- 패치 103은 PREVIEW core 해시(`8538d7cf…` → `a648cabb…`)에 고정돼 있어 정식 core에 그대로 쓸 수 없다(`TRACK_CATALOG_BASE_SHA_HOLD`).
- 플래그 `SORIDRAW_CATALOG_ALL_WRITERS_READY_103==='1'`일 때만 Durable Object `EXPLORE_CATALOG_WRITER_103`로 카탈로그 쓰기를 넘긴다. 정식에 적용하려면 DO 클래스·migration 추가가 필요하다(Worker 구조 변경).
- 공유 버킷 `soridraw-profile-media`를 쓰는 **모든** Worker에 (a) 103 코드, (b) DO 바인딩이 먼저 들어가야 하고, (c) 플래그는 모든 writer에서 같은 값이어야 한다(일부만 ON이면 writer 경계가 깨짐). 4단계 표의 `103.*`가 모두 PASS일 때만 동시에 켠다.
- 순서: 모든 writer에 103 코드+DO를 플래그 0으로 배포 → 4단계 재점검 → 모든 writer 플래그 1 → 문제 시 모든 writer 플래그 0(코드는 유지).
- 위험 높음(공유 writer 경계). 이 PR에는 정식용 103 빌더를 넣지 않았다. 4단계 결과로 정식 core 해시를 확인한 뒤 별도 PR로 만든다.

## 6단계 — 기타 남은 서버 연결

| 항목 | 현재 | 정식 연결에 필요한 것 | 비고 |
|---|---|---|---|
| 알림 inbox 읽기 `GET /v1/me/notifications/inbox` | 정식 Worker에 있음(403 App Check) | 클라이언트 이식만 | 패널 열 때마다 `/auth-test`가 D1 `api_rate_limits`에 1회 쓰기 → **비용 게이트 HOLD**(디렉터 결정) |
| 관리자 공지·메시지 발송 `POST /v1/admin/notifications/{message,announcement}` | 런타임 `notification-unified-api-004.mjs`(preview). 정식 존재 여부는 0단계 마커로 확인 | D1 알림 표·트리거: `candidates/20261107_01…`, `20261108_01~04…`, `20261109_017…`(migrations 아님) | 공유 D1 스키마 변경 → 별도 승인 |
| 알림 보존 스케줄러 013 | `SORIDRAW_ENVIRONMENT!=='preview'`면 동작 안 함, `SORIDRAW_NOTIFICATION_RETENTION_013`·`SORIDRAW_NOTIFICATION_SCHEMA_READY_013` 필요 | 환경 조건 완화 + 플래그 | 발송 경로 이후 |
| 좋아요 공개 수 빠른 반영 416/448 | `publicLikeRelease416Candidate`·`publicLikeWindowConfig448Candidate`만 배포 | 정식 export부터 새로 작성(소스 주석: TEST/PRODUCTION unexported) | 좋아요 정합 검증 후 |
| 좋아요 Stage416 개인 창 / Stage420 | PREVIEW에서도 OFF | — | 이전 대상 아님(#1581) |
| 팔로우 Candidate 함수(`enrollOwnerFollow544Candidate`, `verifyOwnerFollowEpoch547Candidate`) | 정식 팔로우는 별도 함수·플래그로 이미 동작 | QA·PREVIEW 전용 런타임(`owner-follow-*-713` 등 preview 조건)은 이전 제외 | PREVIEW 종료 시 정리 대상 |
| media `inspect-exact`·cutover outbox | 비인증으로 판별 불가 | 1단계 차이 보고서의 `mainOnly*`/`liveOnly*`로 판별 | #1580 |

## 이 PR에서 확인한 것 / 못 한 것

- 확인(읽기만): `firebase functions:list`(48개, 431 Production 없음), 431 세 함수 URL 비인증 GET(Candidate 405, Production/Test 404), preview·main 소스와 워크플로 이력, 함수 격리 빌드 로컬 실행 PASS, media main 번들 dry-run 빌드 + 차이 판정 양방향 시험(가짜 라이브 전용 함수 → HOLD, 라이브=main → PASS), 쓰기 가드(승인 문구 없으면 `CF_WRITE_WITHOUT_APPROVAL`), 스크립트 문법·자체 시험.
- 못 한 것: Cloudflare 라이브 조회(로컬 wrangler 미로그인·토큰 없음) → 0·1·4단계와 3단계 `plan`은 토큰 보유자가 먼저 실행해야 한다. 로컬 `gcloud`가 동작하지 않아 2단계 `plan`의 secret·목록 확인도 미실행.
