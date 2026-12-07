# 서버 연결 S1 — 정식 Worker·Functions 배포 준비안 (#1592)

- 작성: 2026-12-06 KST, 기준 main `253f7bd02`, preview `971b666f0`
- 범위: **준비만.** 이 문서를 만들면서 실행한 것은 읽기 조회(`firebase functions:list`, 공개 URL 비인증 GET, GitHub Actions 실행 기록·로그 열람)뿐이다. Cloudflare·Firebase 설정·배포·사용자 데이터 변경 없음.
- 원칙(총괄 지시): 새 배포 시스템·새 워크플로를 만들지 않는다. 정식 Worker는 GitHub Actions(시크릿 `CLOUDFLARE_API_TOKEN`)의 **기존 워크플로**로 배포해 왔으므로 그것을 재사용한다. wrangler 로그인 불필요. 라이브 기준 + 승인된 차이분만 적용하고, main 파일 전체 배포는 하지 않는다. Functions는 단일 함수만.

## 한눈에

| 대상 | 현재 정식 | 할 일 | 재사용 워크플로 | 디렉터 승인 |
|---|---|---|---|---|
| media `soridraw-media` | `230aa3c1` (2026-12-06 16:35 배포, 색상 보존 + 다중 폴더 3필드) | **추가 배포 없음.** main 소스 역이식 PR만 | (완료) `app380-production-worker-source-readonly.yml` @ `diag/app380-worker-active-source` | 없음(코드 PR만). 배포 승인 기록 확인 |
| 함수 `publicationRelease431Production` | 없음(404) | 단일 함수 최초 생성 | `publication-signal-preview-release-431.yml` @ preview (Candidate를 만든 그 워크플로) | **필요** |
| Explore `soridraw-explore-api` (공개 상태 실시간 반영) | 마지막 기록 `b19828b2-e6d4-4b70-8b5b-2afe2bccfc32` | env 1개(+필요 시 secret) 추가 | `app1526-curated-signal-runtime.yml` + `scripts/app1526-curated-worker-release.mjs` (main) | **필요** |
| 추천곡 1526 정식 전환 / Catalog 103 | 정식 비활성 | 이번에는 배포하지 않음. 선행 조건·순서만 | — | 별도 승인 |

순서: 함수(2) → Explore env(3). media는 독립(이미 완료).

---

## 1. media Worker `soridraw-media`

### 1-1. 정확한 소스와 현재 정식 대비 차이

정식 이력(Actions 로그 근거):

| 시각(KST) | 실행 | 소스 | 정식 버전 |
|---|---|---|---|
| 2026-11-04 08:27 | [41739067356](https://github.com/andrawing1212/soridraw-music/actions/runs/41739067356) `cloudflare-media-color-compat-rollout.yml` | preview `71e11ad`(색상 보존) | `a2f49bb0-a75d-428e-bff2-de78e47081a7` |
| 2026-11-24 00:11 | [45202292098](https://github.com/andrawing1212/soridraw-music/actions/runs/45202292098) `app518-media-fence-off-bootstrap.yml` (3개 Worker) | preview `390aa307`(= `71e11ad` + app518 fence-OFF, 색상 보존 유지) | `41b74bf4-812b-4088-878d-f1b24a207869` |
| **2026-12-06 16:35** | [47623639055](https://github.com/andrawing1212/soridraw-music/actions/runs/47623639055) `app380-production-worker-source-readonly.yml`(이름과 달리 정식 릴리스) @ `diag/app380-worker-active-source` | **활성 `41b74bf4` 번들 바이트 그대로** + `MUSIC_NOTE_CATALOG_FIELDS` 허용목록 3필드(`noteFolderIds`, `noteFolderUpdatedAt`, `sharedNoteFolderUpdatedAt`)만 추가, `--no-bundle`로 재번들 없음, 바이트 비교 `EXACT_PATCH=PASS` | **`230aa3c1-d0c2-4b84-a8e8-f50f476098e2`** |

- 2026-12-06 확인: 정식 `/health` 정상(`catalogWriterFence518.sourceInstalled=true`, `canonicalEnabled=false`, `shared-catalog`).
- **#1584 댓글 정정:** 댓글의 “현재 정식 = `71e11ad`/`a2f49bb0`”은 11-24 이전 상태다. 현재 정식은 `230aa3c1`이고, 그 직전은 `41b74bf4`다.
- #1584(다중 폴더) 서버 측 필드 보존은 위 3필드 패치로 **이미 정식 반영**됐다. 이 Issue에서 media 추가 배포는 필요 없다.

main 소스(`cloudflare/media-worker/src`)와 정식의 차이 — **main을 그대로 배포하면 회귀**:

| 항목 | 정식(`230aa3c1`) | main `253f7bd02` |
|---|---|---|
| Catalog 색상 보존(`favoriteColorTag`·`colorTag`, `colorTags`·`favoriteColorTags`, 구 클라이언트 swatch 보존) | 있음 | **없음** |
| `/v1/catalog/{kind}/inspect-exact` | 있음 | **없음** |
| app518 fence(`catalogAuthorityPolicy518.js`, `catalogSharedWriterRolloutGate518.js`, legacy writer 차단) | 있음 | **없음** |
| `catalogCutoverOutbox.js` | 있음(연결 안 됨) | 없음 |
| `.deploy/release-media-worker-runtime.mjs`의 app518 경계 검사, `package.json` 직접 deploy 차단 | 있음(preview) | **없음** |
| 다중 폴더 3필드 | 있음 | 있음 |
| app518 QA 전용 모듈(`app518Qa*.js`) | 없음 | 있음(격리 QA Worker용, 정식 entry 미사용) |

→ main의 media 소스는 정식보다 오래됐다. **main 소스로 `wrangler deploy --env production` 또는 Release Controller 배포 금지.**

### 1-2. 실행할 기존 워크플로와 입력값

- 지금: **실행 없음**(이미 반영).
- 다음 media 변경이 필요할 때 재사용할 기존 경로(새 워크플로 금지):
  1. 단일 정식 Worker의 작은 차이분: `app380-production-worker-source-readonly.yml` 방식 — `OLD=<현재 활성 버전>`, 활성 바이트 SHA-256 고정, 허용 차이분만 정규식 치환, `--no-bundle` 업로드, 바이트 비교 후 활성화, health 실패 시 자동 restore. 트리거는 그 브랜치의 워크플로 파일 push.
  2. 3개 Worker 공동 코드 변경: `cloudflare-media-color-compat-rollout.yml`(preview, `.deploy/media-color-compat-release.trigger` push) 또는 `app518-media-fence-off-bootstrap.yml`(main, `workflow_dispatch`, `commit_sha` + 승인 문구). 둘 다 직전 활성 버전 ID가 워크플로에 고정돼 있어 재사용 시 고정값을 현재 값(`230aa3c1` 등)으로 바꿔야 한다.
- **선행 코드 작업(배포 아님):** main 소스를 정식의 상위집합으로 맞추는 역이식 PR — preview `390aa307`의 `cloudflare/media-worker/src/*`(색상 보존·`inspect-exact`·app518 fence·outbox) + `.deploy/release-media-worker-runtime.mjs` app518 경계 + 3필드. 병합 후 dry-run 번들을 `230aa3c1` 모듈과 비교해 차이가 3필드 외에 없음을 확인. 그 전에는 main 기반 media 배포를 하지 않는다.
- **라이브 코드 보존 판정(오프라인, 클라우드 호출 없음):** `node scripts/verify-s1-media-live-parity.mjs --live <활성 모듈.js> --candidate <후보 번들.js> --live-runtime <script_runtime.json>`
  - 활성 모듈과 runtime은 기존 GET 경로(app380 워크플로의 `/workers/workers/soridraw-media/versions/<id>?include=modules`, `/scripts/soridraw-media/versions/<id>`)로 받은 것을 쓴다.
  - `--candidate`: 라이브 활성 모듈은 wrangler가 묶은 **단일 번들**이므로, 후보도 번들로 비교한다 — `wrangler deploy --dry-run --env production --outdir <폴더>`(또는 `.deploy/release-media-worker-runtime.mjs production dry-run`)의 산출물 `index.js`. 원본 `src/index.js`를 넣으면 번들에 섞인 의존성(jose 등)이 라이브 전용으로 잡혀 HOLD가 난다. 원본 대 원본 비교(예: 회귀 시험의 `71e11ad` vs `253f7bd02`)일 때만 `src/index.js`를 쓴다.
  - `--live-runtime` 형식: Cloudflare API 응답 원문이 아니라 활성 버전 `result.resources.script_runtime` 객체를 펼친 JSON. 최소 `{"compatibility_date":"2026-09-01","compatibility_flags":[]}`(다른 키는 무시).
  - 비교 범위: 0열 최상위 선언(화살표 함수·상수 배열 포함) 본문을 주석·공백 정규화 후 비교, 모든 문자열 리터럴, `compatibility_date`/`compatibility_flags`. 바인딩 값·secret은 범위 밖.
  - **검사 한계:** 주석 제거가 줄 단위이므로 여러 줄 템플릿 리터럴 내부에서 첫 비공백이 `//`인 줄도 주석으로 잘못 제거해 템플릿 내용 차이를 놓칠 수 있다(거짓 PASS 가능). 이 판정기의 PASS만으로 전체 코드 동일성을 보증하지 않으며 정식 배포 전에는 활성 모듈 바이트·변경분·바인딩을 별도 비교한다.
  - 판정: 라이브 전용 선언·문자열 또는 runtime 차이/미제공 → `HOLD`(exit 3, 배포 금지). 같은 이름 선언 본문만 다름 → `HOLD_REVIEW`(exit 4, `changed/*.live.js`·`*.main.js` 사람 검토 전 배포 금지). 모두 같을 때만 `PASS`(exit 0).
  - 회귀 고정 시험 `--self-test`: 실제 사례(정식 배포 소스 preview `71e11ad` vs main `253f7bd02`의 `src/index.js`·`wrangler.jsonc`, 둘 다 커밋 고정이라 이후 역이식·브랜치와 무관)가 반드시 `HOLD`이고 `favoriteColorTag`·`colorTag`·`colorTags`·`favoriteColorTags`·`inspect-exact`를 검출해야 통과. 2026-12-06 결과: HOLD, 라이브 전용 문자열 12·선언 5(`catalogColorFields`, `existingCatalogColorRowsForDelta`, `preserveExistingCatalogColors`, `readStrictCatalogObjectForInspection`, `readStrictCatalogStateForInspection`)·본문 차이 5.

### 1-3. 되돌리기

- 정식만 직전으로: 기존 도구 `RELEASE_MEDIA_WORKER_VERSION=41b74bf4-812b-4088-878d-f1b24a207869 node .deploy/release-media-worker-runtime.mjs production restore` (preview `971b666`의 도구. app518 경계 검사가 canonical OFF를 확인한 뒤 `wrangler versions deploy <id>@100%`). app380 워크플로의 health 실패 분기와 같은 명령.
- 주의: `41b74bf4`로 되돌리면 다중 폴더 3필드 보존이 빠진다. `a2f49bb0` 이전으로는 app518 fence가 빠지므로 되돌리지 않는다.

### 1-4. 디렉터 승인 필요

- 추가 배포 없음 → 새 승인 없음.
- 기록 확인 요청: 2026-12-06 `230aa3c1` 정식 배포(커밋 메시지 “approved production-only exact three-field patch”)의 디렉터 승인 근거를 #1592 또는 해당 PR에 남길 것(브랜치 `diag/app380-worker-active-source`는 PR이 없음).

---

## 2. Firebase 함수 `publicationRelease431Production` (asia-northeast3, 단일)

### 2-1. 정확한 소스와 현재 정식 대비 차이

- 소스: preview **`4032e48fa7f1bdb2669f946c410cc8d440af5841`**. Candidate(`publicationRelease431Candidate`)의 현재 라이브 소스와 같다(APP1526 `app1526-publication-function-update.py`가 Candidate 두 모듈을 이 SHA로 교체, 2026-12-02 12:04 KST run [46799824573](https://github.com/andrawing1212/soridraw-music/actions/runs/46799824573)). 이후 preview HEAD까지 `functions/src/explorePublicationRelease431*.ts`·`functions/package*.json` 변경 0.
- 정식 현재: 함수 없음(2026-12-06 `firebase functions:list` 48개 중 431은 Candidate만, Production URL GET 404). → **최초 생성 1개**, 다른 함수 변경 0.
- 동작 차이: `publicationRelease431Production = makePublicationRelease431()` → 공개 상태 신호만 받고 **추천곡 신호는 받지 않음**(`acceptCurated=false`, Candidate만 `true`). RTDB 경로는 Candidate와 같은 `publicSync/explorePublication`, `publicSync/explorePublicationProfiles/<owner>`. secret `SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET` 사용.
- 로컬 확인: 이 SHA에서 정식 빌드 파이프라인(`npm --prefix functions run build` → prebuild의 `build-secured-index.cjs` 포함 → `tsc`) + `verify-431/432/433/434` 전부 PASS, 431 모듈 2개만 담은 격리 패키지의 단일 export(`publicationRelease431Production`) 확인. 격리 모듈 SHA-256 `explorePublicationRelease431.js 641d92fc…`, `explorePublicationReleaseEndpoint431.js f983ec95…`.

### 2-2. 실행할 기존 워크플로와 입력값

재사용: **`origin/preview:.github/workflows/publication-signal-preview-release-431.yml`** — Candidate를 만든 워크플로. 정식 빌드 → 431 검증 4개 → 431 모듈 2개만 격리 → secret 존재·함수 부재 사전 확인 → `firebase-tools@15.30.1 deploy --only functions:$FUNCTION_NAME` → 배포 전후 `gcloud functions list` 비교(정확히 +1, 나머지 updateTime 동일, main/production ref 불변)를 이미 갖고 있다. securedIndex 전체는 이 프로젝트에 없는 Stage420 secret 파라미터가 섞여 있어 쓰지 않는다는 판단도 워크플로에 들어 있다.

이 워크플로는 Candidate·최초 SHA에 고정돼 있으므로 **같은 파일의 값만** 바꿔 preview 브랜치에 커밋하고 트리거 파일을 push한다(새 워크플로 아님). `workflow_dispatch`는 파일이 main에 없어 쓸 수 없다.

필요한 값 변경(그 외 단계는 그대로):

```diff
-      FUNCTION_NAME: publicationRelease431Candidate
+      FUNCTION_NAME: publicationRelease431Production
@@ Resolve exact audited PREVIEW target
-            test "$release" = 'app434'
+            test "$release" = 's1-production-431'
-            test "$target" = '8eb3264f1c7abaf36a59026248a61c6700e3b9a0'
+            test "$target" = '4032e48fa7f1bdb2669f946c410cc8d440af5841'
@@ Build isolated exact Candidate Function package (index.js)
-          exports.publicationRelease431Candidate=entry.publicationRelease431Candidate;
-          if(Object.keys(exports).join(',')!=='publicationRelease431Candidate')
+          exports.publicationRelease431Production=entry.publicationRelease431Production;
+          if(Object.keys(exports).join(',')!=='publicationRelease431Production')
@@ (export 검증 node 블록)
-          if(Object.keys(exports431).join(',')!=='publicationRelease431Candidate'
-            ||typeof exports431.publicationRelease431Candidate!=='function')
+          if(Object.keys(exports431).join(',')!=='publicationRelease431Production'
+            ||typeof exports431.publicationRelease431Production!=='function')
```

트리거 파일 `.deploy/publication-signal-preview-release-431.trigger`:

```
release=s1-production-431
target_sha=4032e48fa7f1bdb2669f946c410cc8d440af5841
audit_result=PASS
```

- 실행: 위 두 파일을 preview 대상 PR로 올려 검토·병합 → 병합(push)이 워크플로를 실행. (`Lock audit…` 단계가 `target`이 preview 조상인지, `Verify …` 단계가 main/production ref 불변인지 확인.)
- 사전 확인: Actions 시크릿 `FIREBASE_SERVICE_ACCOUNT_SORIDRAW` 유효, `gcloud secrets describe SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET` 성공(워크플로 1단계), 함수 부재(워크플로가 이미 있으면 exit 41로 중단).
- 검증: 워크플로 출력 `431_ONLY_APPROVED_FUNCTION_CHANGED=PASS`, 이후 `GET` 405 / 서명 0 `POST` 403 `431_PUBLICATION_RELEASE_BAD_SIGNATURE`(서명 검사가 RTDB 접근보다 먼저라 데이터 변경 없음).
- 이 시점에는 Worker가 아직 호출하지 않으므로 사용자 영향 0.

### 2-3. 되돌리기

- 3절 Worker env를 먼저 되돌리면 함수는 호출되지 않는다(정지 상태로 남겨도 무해).
- 함수 삭제가 필요하면: `firebase functions:delete publicationRelease431Production --region asia-northeast3 --project soridraw-app-866a5 --force` (이 함수 1개만. 실행 전후 `gcloud functions list`로 -1 확인). 이 삭제용 기존 워크플로는 없어 수동 CLI이며 별도 승인 대상.

### 2-4. 디렉터 승인 필요

1. 정식 서버 자원 생성: Firebase 함수 `publicationRelease431Production` 1개.
2. preview 브랜치 변경: 위 워크플로 값 변경 + 트리거 파일 PR 병합(이 병합이 곧 배포 실행).
3. IAM 가능성: 런타임 서비스 계정이 Candidate와 같으면 secret 접근 권한이 이미 있어 IAM 변경 없음. 다르면 firebase-tools가 `secretmanager.secretAccessor`를 부여한다 → 배포 로그로 확인해 보고.

---

## 3. 정식 Explore Worker `soridraw-explore-api` — 공개 상태 실시간 반영(431/432/433)

### 3-1. 정확한 소스와 현재 정식 대비 차이

- 소스: **현재 정식 활성 버전의 모듈 바이트 그대로**(라이브 기준). 마지막 기록 활성 버전 `b19828b2-e6d4-4b70-8b5b-2afe2bccfc32`(APP1526 적용 run 46799824573이 정식 트래픽 불변으로 확인, `DOCS/APP738_DIRECT_RELEASE_EVIDENCE_DRAFT.json`). 실행 시점 값을 워크플로 1단계(GET)에서 다시 고정한다. main `cloudflare/explore-worker/canonical/*`는 쓰지 않는다.
- 승인 차이분:

| 차이분 | 조건 | 내용 |
|---|---|---|
| A | 항상 | `plain_text SORIDRAW_PUBLICATION_RELEASE431_ENDPOINT = https://asia-northeast3-soridraw-app-866a5.cloudfunctions.net/publicationRelease431Production` |
| B | 정식 Worker에 secret이 없을 때만 | `secret_text SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET` (Firebase Secret Manager 최신 값과 같은 값) |
| (C) | 실행 증명 래퍼 사용 시 | APP1526 스크립트의 `/v1/curated` + 일회 nonce 헤더 응답에만 버전 ID를 붙이는 래퍼(일반 응답 불변) |

- 코드 조사:
  - 패치 `101-publication-live-convergence.mjs`에는 `SORIDRAW_ENVIRONMENT==='preview'` 조건이 **없다**. 공개/비공개 변경 때 endpoint로 HMAC 서명 콜백을 보내고, endpoint가 비면 콜백만 실패하고 경고 로그 후 **사용자 저장은 성공**한다.
  - #1581에서 101이 추가한 경로(`/v1/publication-live-card`, `/v1/publication-cards`)가 정식에서도 PREVIEW와 같은 401로 응답 → 101 코드는 정식에 이미 있을 가능성이 높다. 실행 1단계에서 활성 core에 마커 `SORIDRAW_PUBLICATION_LIVE_CONVERGENCE_432_20261019`와 `SORIDRAW_PUBLICATION_RELEASE431_ENDPOINT` 문자열이 있는지 확인하고, **없으면 중단(HOLD)** 한다. 그 경우 코드 패치가 필요하므로 이 준비안 범위를 넘는다.
  - `SORIDRAW_ENVIRONMENT==='preview'` 조건이 실제로 있는 곳은 1526 런타임·팔로우 QA·알림 보존(013)이다(4·5절).

### 3-2. 실행할 기존 워크플로와 입력값

재사용: **`.github/workflows/app1526-curated-signal-runtime.yml` + `scripts/app1526-curated-worker-release.mjs`**(main). 이 경로가 이미 “활성 버전 모듈 + bindings `inherit` → plain_text 1개 추가 → `deploy=false` 업로드 → 업로드 결과 재조회 비교 → base 100%/후보 0% → 버전 고정 공개 GET 비교(실행 nonce 증명) → 100% → 실패 시 이 실행이 만든 배포만 되돌림”을 PREVIEW에 수행했다(적용 run 46799824573, PREVIEW 후보 `b4ac6a14`, 되돌림 기준 `f9d0076b`). 정식에 쓰려면 같은 스크립트의 **고정값만** 바꾼다(새 워크플로·새 시스템 없음):

| 위치 | 현재(PREVIEW 1526) | 정식 431 endpoint용 |
|---|---|---|
| `name` | `soridraw-explore-preview` | `soridraw-explore-api` |
| base 버전 / 모듈 / core SHA | `activePreviewSignalBase1526` (`f9d0076b…`, `preview-entry.mjs`, `1a04794f…`) | 1단계 GET으로 확인한 정식 활성 버전·main module·SHA를 고정 |
| core 패치 | `buildActivePreviewSignal1526` | **없음**(core 바이트 그대로. 래퍼 C를 쓰면 래퍼만) |
| `flag` | `SORIDRAW_CURATED_SIGNAL_1526=1` | `SORIDRAW_PUBLICATION_RELEASE431_ENDPOINT=…/publicationRelease431Production` |
| 사전 assert | PREVIEW 플래그·Candidate endpoint | `SORIDRAW_ENVIRONMENT=production`, endpoint 미설정, `SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET` 타입 `secret_text`(없으면 HOLD → 차이분 B 별도 승인), core에 101 마커 |
| 반대편 불변 확인 | 정식 트래픽 `b19828b2` 불변 | PREVIEW 트래픽 불변 |
| parity smoke | 정식 vs PREVIEW `/v1/curated` | 후보 고정 vs base의 공개 GET 응답 비교 |
| 승인 입력 | `APPLY_CURATED_1526_RUNTIME_ONLY` | 새 승인 문구(예: `APPLY_PRODUCTION_431_ENDPOINT_ONLY`) |
| 업로드 후 동일성 검사(**바꾸지 않고 유지**) | 모듈 목록·해시, bindings(활성 + 승인 차이분), `script_runtime` 비교(195~196행: `migration_tag` 제외 전체 `deepEqual` — `limits`(cpu_ms)·`usage_model`·compatibility 포함, 후보 `migration_tag`는 없거나 라이브와 같음), 트래픽 불변 | 같음. 업로드 본문에는 compatibility만 들어가므로 정식에 `limits`·`usage_model`·DO `migration_tag`가 있으면 이 검사에서 차이가 나 **트래픽 변경 전에 중단**한다. 그 경우 업로드 본문에 라이브 값을 넣는 변경을 별도 검토 |

- 실행: 위 고정값 변경을 main 대상 PR로 검토·병합(PR 이벤트에서는 오프라인 self-test만 돎) → 디렉터 승인 후 main에서 `workflow_dispatch`(`approval=<승인 문구>`). 함수 단계(2)가 끝난 뒤에만.
- 실사용 검증: 정식에서 테스트 곡 1개 공개→비공개 → 다른 기기 정식 탐색 화면 즉시 반영, `gcloud functions logs read publicationRelease431Production --region asia-northeast3`에 `PUBLISHED`, Worker 로그에 `431_PUBLICATION_RELEASE_CALLBACK_NOT_CONFIRMED` 없음.

### 3-3. 되돌리기

- 스크립트 자동: 단계 실패 시 이 실행이 만든 배포만 base 버전 100%로 복귀(소유 annotation 일치 확인).
- 수동: Cloudflare 대시보드 `soridraw-explore-api` → Deployments → base 버전으로 Rollback(또는 deployments API `{strategy:'percentage', versions:[{version_id:<base>,percentage:100}]}`). endpoint가 사라지면 콜백만 멈추고 공개/비공개 저장은 그대로 동작한다.

### 3-4. 디렉터 승인 필요

1. 정식 Explore Worker 새 버전 활성화(env A).
2. secret B가 필요하면 그 추가(값 복사 포함).
3. 실행 증명 래퍼 C 사용 여부(쓰지 않으면 nonce 증명 대신 응답 코드 비교만).
4. `scripts/app1526-curated-worker-release.mjs` 고정값 변경 PR 병합.

---

## 4. 추천곡 즉시 반영(1526)·Track Catalog Writer(103) — 이번에는 배포하지 않음

- `runtime/curated-revision-signal-1526.mjs`(preview): `SORIDRAW_ENVIRONMENT==='preview'` **그리고** `SORIDRAW_CURATED_SIGNAL_1526`·`SORIDRAW_CURATED_SHARED_V466`·`SORIDRAW_CURATED_ALL_WRITERS_READY466`이 모두 `'1'`일 때만 동작. endpoint 상수가 `…/publicationRelease431Candidate`로 고정돼 있고 env 값이 이와 정확히 같지 않으면 `CURATED_SIGNAL_BINDING_1526`로 전달 보류. 설계상 “PREVIEW APP468 저널이 **유일한 publisher**”, 신호는 공용 RTDB `publicSync/soridrawCuratedRevision` 한 곳.
- **현재 상태:** 2026-12-02 20:18 KST `app1526-curated-signal-runtime.yml`의 `DISABLE_CURATED_1526_SIGNAL_ONLY`(run [46869970051](https://github.com/andrawing1212/soridraw-music/actions/runs/46869970051), `APP511_CURATED_PUBLISHER_OFF_EXACT_READER=PASS`)로 PREVIEW publisher가 꺼졌다. 이후 재적용 기록 없음 → **지금은 어느 환경도 추천곡 신호를 발행하지 않는다.** 추천곡 목록 자체(v466 공유)는 정식·PREVIEW가 같다(16개, 같은 revision).
- 정식 함수는 `acceptCurated=false`(2절) → 정식 Worker에서 1526을 켜도 받을 함수가 없다.
- main 클라이언트에는 `soridrawCuratedRevision` 수신 코드가 없다(#1581 표 16번 `exploreCurationService.ts` 이식 필요).
- 정식 전환에 필요한 것(PREVIEW publisher가 이미 OFF이므로 정식이 유일한 publisher가 되는 구조): ① 클라이언트 이식(수신만, publisher가 없으면 효과 없음) → ② 함수 `publicationRelease431Production`을 `makePublicationRelease431(true)`로 소스 교체(`app1526-publication-function-update.py` 방식) → ③ 정식 core 대상 1526 빌더(환경 조건을 `preview|production`으로, endpoint 상수를 환경별로) 플래그 0으로 stage → ④ PREVIEW publisher OFF 유지 재확인(12-02 OFF 상태) → ⑤ 정식 플래그 ON. publisher가 동시에 둘이 되면 안 되므로 PREVIEW 재적용(`APPLY_CURATED_1526_RUNTIME_ONLY`)은 하지 않는다. 추천곡 RTDB 규칙은 `scripts/app1526-curated-rules-only.mjs`로 이미 라이브 기준 변형에 포함(Rules 전체 배포 금지).
- 103: 패치가 PREVIEW core 해시(`8538d7cf…`→`a648cabb…`)에 고정돼 정식 core에 그대로 못 씀. `SORIDRAW_CATALOG_ALL_WRITERS_READY_103==='1'`일 때 Durable Object `EXPLORE_CATALOG_WRITER_103`로 쓰기를 넘기므로 DO 클래스·migration이 필요. 공유 버킷 `soridraw-profile-media`를 쓰는 **모든** Worker에 코드+DO를 플래그 0으로 먼저 배포 → 전원 확인 → 동시에 1. 일부만 ON 금지.
- 디렉터 승인: 1526 publisher 전환 전체, 103 DO migration·플래그.

## 5. 기타 남은 서버 연결

| 항목 | 현재 | 필요한 것 | 비고 |
|---|---|---|---|
| 알림 inbox `GET /v1/me/notifications/inbox` | 정식 Worker에 있음(403 App Check) | 클라이언트 이식 | 패널 열 때마다 `/auth-test`가 D1 `api_rate_limits` 1회 쓰기 → **비용 게이트 HOLD**(디렉터 결정) |
| 관리자 공지·메시지 발송 `POST /v1/admin/notifications/{message,announcement}` | 런타임 `notification-unified-api-004.mjs`(preview) | D1 알림 표·트리거 `candidates/20261107_01…`, `20261108_01~04…`, `20261109_017…`(migrations 아님) | 공유 D1 스키마 변경 → 별도 승인. preview의 `notification-d1-inert-release.yml`·`notification-d1-triggers-off-release.yml`이 기존 경로 |
| 알림 보존 스케줄러 013 | `SORIDRAW_ENVIRONMENT!=='preview'`면 꺼짐 | 환경 조건 + `SORIDRAW_NOTIFICATION_RETENTION_013`·`SORIDRAW_NOTIFICATION_SCHEMA_READY_013` | 발송 경로 이후 |
| 좋아요 공개 수 빠른 반영 416/448 | `publicLikeRelease416Candidate`·`publicLikeWindowConfig448Candidate`만 | 정식 export 소스부터 작성 | 좋아요 정합 검증 후 |
| 좋아요 Stage416 개인 창 / Stage420 | PREVIEW에서도 OFF | — | 이전 대상 아님(#1581) |
| 팔로우 Candidate 함수(`enrollOwnerFollow544Candidate`, `verifyOwnerFollowEpoch547Candidate`) | 정식 팔로우는 이미 동작 | QA·PREVIEW 전용 런타임 이전 제외 | PREVIEW 종료 시 정리 |

## 6. 후속(리뷰 제안 기록)

- 3절 재사용 스크립트의 0% 단계 실행 버전 확인: `app1526-curated-worker-release.mjs`는 이미 일회 nonce 헤더(`x-soridraw-app1526-challenge` → 응답 `x-soridraw-app1526-execution: <버전>:<nonce>`)로 실제 실행 버전을 증명한다. 정식용 고정값 변경 시 이 확인을 유지한다(차이분 C).
- 이미 반영된 상태에서 재실행 시 안내 출력(현재 스크립트는 사전 assert에서 중단) — 정식용 고정값 PR에서 문구 보강.
- 103 writer 판정에서 조회 실패 Worker가 있으면 HOLD — 103 정식 빌더 PR에서 반영.
- 첫 커밋의 `ops/server-s1/*`(새 배포 스크립트)은 총괄 지시로 삭제됐다. 그 스크립트에 대한 리뷰 지적은 재사용 경로(3-2 runtime 검사 유지)와 위 media 판정기로 반영했다.

## 7. 확인하지 못한 것

- Cloudflare 정식 Explore 활성 버전·bindings(101 마커, HMAC secret 유무)는 이 세션에서 직접 읽지 못했다(로컬 토큰 없음, 새 워크플로 금지). 3-2 실행 1단계(GET)가 확인하고 조건 불충족이면 중단한다. 먼저 읽기만 하려면 같은 스크립트를 업로드 전 단계에서 멈추는 dry 모드로 실행하는 것을 권장.
- 로컬 `gcloud`가 동작하지 않아 secret·서비스 계정은 워크플로 단계에서 확인된다.
