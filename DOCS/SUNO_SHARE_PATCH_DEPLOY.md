# #1604 운영 media Worker 정확 패치 배포 워크플로 (후보 · 미실행)

`.github/workflows/media-worker-suno-share-exact-patch.yml` — 운영 `soridraw-media` 1개에 `GET /v1/suno-share/{code}` 만 삽입합니다. 이미 올라간 비활성 후보를 쓰는 경로는 아래 '기존 비활성 후보 재사용'입니다. 패치 내용·SHA 는 `DOCS/SUNO_SHARE_EXACT_PATCH.md`(#2356) 그대로입니다. 그 문서의 "업로드·활성화 workflow 는 없습니다"는 #2356 시점 기준입니다.

**이 파일이 있어도 배포가 승인된 것은 아닙니다.** 병합·environment 설정·secret 등록·dispatch 는 각각 별도 승인이 필요합니다.

## 실행 차단
| 조건 | 동작 |
|---|---|
| 트리거 | `workflow_dispatch` 뿐. push·schedule·`.deploy` 없음. `main` 에 병합되기 전에는 dispatch 대상이 아님 |
| ref 가 `main` 아님 | `guard` 첫 step 에서 실패, `patch` job 은 skip. 스크립트도 다시 거부 |
| 확인 문구 | `DRYRUN-SUNO-SHARE-<OLD>` 또는 `APPLY-SUNO-SHARE-<OLD>` (`OLD` = `8d75386b-83fa-4256-9335-347bcce99b2e`) |
| 승인 댓글 | #1604 의 디렉터 계정 댓글이고, `MEDIA-WORKER-APPROVAL: ` 뒤에 확인 문구를 붙인 줄이 정확히 있어야 함 |
| environment | `production-media-worker` 에 필수 승인자 + 배포 브랜치 `main` 단독이 없으면 실패. 정책 응답의 `total_count` 1, 목록 1건, `type: branch`, 이름 `main` 이 모두 명시돼야 함 |
| secret | environment secret `CLOUDFLARE_MEDIA_WORKER_TOKEN` 만 사용. 없으면 preflight 에서 중단 |

댓글 작성자 확인은 보조 장치입니다(에이전트도 같은 GitHub 계정을 씁니다). 실제 사람 승인은 environment 필수 승인자입니다.

## 활성화 전 준비 (별도 승인 · 이 PR 에서는 하지 않음)
1. environment `production-media-worker` 생성: 필수 승인자 = 디렉터, Deployment branches = `main` 만. (없는 상태로 참조하면 GitHub 이 보호 없이 자동 생성하므로 `guard` 가 보호 설정을 확인합니다.)
2. 그 environment 의 secret `CLOUDFLARE_MEDIA_WORKER_TOKEN` 등록. 저장소 secret 으로 만들지 않습니다.
3. 토큰 권한: **Account › Workers Scripts › Edit** 하나, 대상 계정 1개로 제한. Zone·R2 Storage·D1·KV·계정 설정 권한은 넣지 않습니다.
   - Cloudflare 는 이 권한을 Worker 하나로 좁힐 수 없어 같은 계정의 다른 Worker 도 편집 가능한 토큰입니다. 스크립트의 대상은 `soridraw-media` 로 고정돼 있고, 사용 후 폐기를 권장합니다.
   - 이 권한만으로 R2 binding 을 가진 버전 업로드가 되는지는 미검증입니다. 부족하면 업로드 단계에서 실패하며(트래픽 변경 없음) 권한 추가는 다시 승인받습니다.
4. 순서: `dry-run` 실행 → 결과 확인 → `apply` 실행. 각각 확인 문구와 승인 줄이 따로 필요합니다.

## 절차
1. **preflight (읽기 전용)**: 활성 배포 단일 `OLD` 100% · 모듈 목록 `index.js` 1개 · 모듈 SHA `8f1032cb…` · settings 와 버전의 binding 전체(이름·타입·R2 대상·평문값, secret 은 이름·타입만) · compatibility date/flags(아래 'flags 판정') — `scripts/media-worker-suno-share.expected.json` 과 대조. 추가·누락·불일치·값 없음(미확인)은 즉시 중단.
   - **같은 버전 확인**(flags 유무와 무관): `GET …/workers/scripts/soridraw-media/versions/{id}` 응답의 `id` 가 요청한 버전 ID 와 같아야 하며(누락·불일치 중단), 모듈 메타에 `compatibility_date` 가 있으면 문자열이고 버전·매니페스트 date 와 같아야 합니다. 이미 받는 응답 필드만 쓰며 추가 호출은 없습니다.
   - **flags 판정**: 버전 응답에 `compatibility_flags` 가 있으면 문자열 배열이며 매니페스트와 같아야 합니다(null·타입 오류·불일치는 중단). 키 자체가 없을 때만, 매니페스트가 `[]` 이고 같은 실행의 `GET …/workers/scripts/soridraw-media/settings` 가 `[]` 를 명시하며 date 가 버전과 같고, 같은 버전 ID 의 모듈 메타(`…/workers/workers/soridraw-media/versions/{id}`)와 모순이 없으면 0개로 인정합니다(`COMPAT_FLAGS_EVIDENCE` 로그). 누락을 그냥 `[]` 로 바꾸지 않습니다.
   - 근거: Cloudflare 공식 API 문서 [Get Version](https://developers.cloudflare.com/api/workers/legacy/scripts/versions/methods/get/) · [Versions get](https://developers.cloudflare.com/api/workers/versions/methods/get/) — "Responses omit the field when the list is empty, so a missing field means the version sets zero flags." (2026-12-28 확인). [settings 조회](https://developers.cloudflare.com/api/workers/legacy/scripts/script-and-version-settings/methods/get/) 문서에는 생략 규칙도, 어느 버전 기준인지도 없어 보조 근거로만 씁니다.
2. **patch**: 읽어 온 활성 모듈에만 삽입, 결과 SHA `775f90be…` 일치 필수. `main` 소스 재번들 없음. 패치 전후 모듈의 동작 비교를 네트워크 없이 한 번 더 실행.
3. **upload**: `wrangler@4.147.0 versions upload --no-bundle`(`keep_vars`, 트래픽 0%). 업로드 버전의 모듈 SHA·binding·compatibility(date/flags 는 기존 활성 버전과 정확히 일치), settings 전체 보존, `OLD` 100% 유지를 확인한 뒤에만 다음 단계.
   - **설정 보존**: 업로드 전(preflight ↔ apply 시작)에는 `annotations` 까지 완전히 같아야 합니다. 이 실행의 업로드 뒤(업로드 확인·활성화 확인·복원 확인)에만 `annotations` 의 아래 변화를 인정하며, 어떤 변화든 `workers/message` 가 이 실행의 업로드 문구여야 합니다.

     | 키 | 인정 조건 | 근거 |
     |---|---|---|
     | `workers/message` | 값이 `#1604 suno-share exact patch` | 이 실행의 `versions upload --message` 값 |
     | `workers/tag` | 사라짐(추가·변경은 중단) | `--tag` 를 보내지 않음 · annotations 는 상속되지 않음 |
     | `workers/triggered_by` | 있어야 함(아래 형식 검사 적용) | 서버가 설정하는 읽기 전용 값(값 목록은 문서에 없음) |

     **형식 검사는 변화 판정과 별개**이며 바뀌지 않은 값에도 적용합니다. `annotations` 는 생략하거나 객체여야 하고(null·배열·문자열 중단), 위 세 키는 있으면 문자열이어야 하며 `workers/triggered_by` 는 공백만일 수 없습니다. preflight 에서 걸리면 업로드하지 않습니다.

     그 밖의 키 변화와 다른 settings 항목의 차이도 모두 중단입니다. 오류 문구에는 키 이름만 씁니다.
   - 근거: [settings 조회](https://developers.cloudflare.com/api/resources/workers/subresources/scripts/subresources/script_and_version_settings/methods/get/) — "Annotations are not inherited across settings updates; omitting this field means the new version will have no annotations.", `workers/triggered_by` "This is read-only and set by the server." (2026-12-28 확인). 문서에는 annotations 의 런타임 영향 설명이 없습니다. wrangler 4.147.0 업로드 요청의 annotations 는 message·tag·alias 뿐입니다.
4. **activate**: `versions deploy <NEW>@100%`.
5. **사후 확인**: 활성 버전·모듈 SHA·설정 보존, `/health` 필드·키 동일, 비인증 Catalog 401, App Check 없는 `/v1/suno-share/x`(Origin `https://soridraw.com`) 401 `APP_CHECK_REQUIRED`.
6. **롤백**: 활성화 시작 뒤 실패하면 `OLD@100%` 재배포 후 모듈 SHA·설정·health 재확인. 취소·timeout 은 마지막 step 이 처리(러너 자체가 종료되면 보장할 수 없음). 복원을 쓰기 직전에 활성 상태를 다시 조회해(실패 시 최대 12회) 이 실행의 `NEW` 또는 `OLD` 단일 100% 일 때만 씁니다. 끝까지 미확인이거나 다른 버전·분할 트래픽이면 덮어쓰지 않고 실패하며, 현재 활성 배포를 확인한 뒤 사람이 판단합니다. 조회와 배포 명령 사이의 짧은 간격에 들어온 배포는 막을 수 없습니다(Cloudflare 조건부 배포 없음). `AUTO_RESTORE_OLD=FAILED_MANUAL_RESTORE_REQUIRED` 가 나오면 수동 복원:
   `wrangler versions deploy 8d75386b-83fa-4256-9335-347bcce99b2e@100% --name soridraw-media`

업로드 뒤 활성화 전에 중단되면 트래픽 0% 버전 1개가 남습니다(서비스 영향 없음).

## 기존 비활성 후보 재사용 (업로드 없음)

Run 52183510891 이 올리고 활성화하지 않은 버전 `014c0c06-8bae-484b-8854-92047f5d1a13` 만 활성화합니다. 같은 workflow 의 mode 두 개이며, 두 mode 모두 업로드 step 을 실행하지 않습니다.

| mode | 쓰기 | 확인 문구(= 승인 줄의 문구) |
|---|---|---|
| `reuse-dry-run` | 없음 | `DRYRUN-ACTIVATE-SUNO-SHARE-014c0c06-8bae-484b-8854-92047f5d1a13` |
| `activate` | `versions deploy` 1회(롤백 시 +1) | `ACTIVATE-SUNO-SHARE-014c0c06-8bae-484b-8854-92047f5d1a13` |

guard(ref·승인 댓글·environment 보호)·secret·concurrency 는 위 '실행 차단'과 같습니다. **활성화 실행은 별도 승인입니다.** 이 경로를 쓰는 동안 `apply` 는 실행하지 않습니다(새 버전을 하나 더 올립니다. 올라가면 후보가 최신이 아니게 되어 재사용 경로는 중단합니다).

1. **preflight-reuse (읽기 전용)** — 하나라도 불일치·미확인이면 중단합니다.
   - 활성 배포 단일 `OLD` 100%, `OLD` 모듈 SHA `8f1032cb…`·binding·compatibility
   - 후보 모듈 SHA `775f90be…`·binding, compatibility date/flags 가 `OLD` 와 같음
   - **settings 결속**: settings 응답에는 버전 ID 가 없습니다. 아래가 모두 맞을 때만 후보의 값으로 봅니다.
     1. `GET …/workers/scripts/soridraw-media/versions` 의 첫 항목이 후보이고 `number` 가 가장 큼(공식 [List Versions](https://developers.cloudflare.com/api/resources/workers/subresources/scripts/subresources/versions/methods/list/): "The first version in the list is the latest version.", 2026-12-28 확인). 첫 페이지만 읽습니다.
     2. 후보 버전 조회의 `annotations` 와 settings 의 `annotations` 가 둘 다 있고, `workers/message` 가 `#1604 suno-share exact patch`, 키는 `workers/message`·`workers/tag`·`workers/triggered_by` 밖이 없으며 형식이 맞음
     3. 그 세 키의 값이 양쪽에서 같음
     4. 같은 버전의 두 조회 응답(`…/workers/workers/…`·`…/workers/scripts/…` versions)의 `annotations` 가 서로 모순되지 않음(`OLD`·후보 모두). 필드 생략은 모순이 아니며, 버전 응답에만 있는 키는 3번 대조에 포함합니다.
     5. `OLD` 의 어느 응답에도 승인 업로드 문구가 없음. 문구는 버전 고유 값이 아니므로, `OLD` 에도 있으면 귀속 불명확으로 중단합니다.
     - 2·3번은 후보 모듈 응답(`…/workers/workers/…`)의 `annotations` 만으로 성립해야 합니다.
   - **후보 모듈 응답의 명시값**: `number` 가 있으면 버전 목록의 후보 번호와 같고, `bindings` 가 있으면 이름·타입이 매니페스트와 같으며 명시된 `text`·`bucket_name` 도 같아야 합니다. 생략은 허용합니다.
   - settings 의 date·flags·binding 이 매니페스트와 같음, `/health`·비인증 확인
   - 상태 폴더에 `OLD` 와 **후보에서 받은** 모듈을 저장해, 다음 step 의 오프라인 동작 비교가 후보 바이트를 검사합니다.
2. **activate** — 배포 명령 직전에 후보가 여전히 최신 업로드인지, settings 가 preflight 와 완전히 같은지, `OLD` 단일 100% 인지 다시 확인합니다.
3. **사후 확인·롤백** — 위 4~6 과 같습니다. 다만 이 경로의 settings 대조는 `annotations` 까지 **완전 일치**입니다(업로드가 없어 바뀔 이유가 없습니다).

한계:
- 업로드 전 settings 스냅샷은 남아 있지 않습니다. 매니페스트에 없는 항목(logpush·observability 등)은 Run 52183510891 의 값과 비교할 수 없고, 이번 실행의 preflight 이후 변화만 잡습니다.
- `OLD` 버전 응답이 flags 를 생략하면 보조 근거인 settings 는 후보를 반영한 값입니다. 생략 = 0개는 위 'flags 판정'의 공식 문서 계약에 따릅니다.
- 실제 버전 조회가 `annotations` 를 돌려주는지, 그 값이 settings 와 같은 형식인지, 버전 목록 응답 형식은 미검증입니다(List Versions 문서에는 지원 중단 표시가 있습니다). 다르면 쓰기 전에 중단하므로, 승인된 읽기 전용 조회 결과로 먼저 확인합니다.
- `OLD` 응답이 `annotations` 를 생략하면 업로드 문구가 없는 것으로 봅니다.
- 활성화 뒤 settings 의 `annotations` 가 달라지면 `OLD` 로 배포를 되돌리지만 설정 대조가 실패해 `AUTO_RESTORE_OLD=FAILED_MANUAL_RESTORE_REQUIRED` 로 남습니다. 이 경우 현재 활성 배포를 사람이 확인합니다.

## 비용·범위
- 실행당 Cloudflare API GET 수십 건, 버전 업로드 1·배포 1(롤백 시 +1), 운영 Worker 비인증 요청 수 건. R2 객체 읽기·쓰기, Firestore·D1 접근, 사용자 데이터 변경 없음.
- 배포 후 런타임 비용: `/v1/suno-share/` 요청만 Worker 요청·App Check 검증·`suno.com` 조회 1건(Worker 내 캐시·제한은 #2354). 기존 라우트 비용 변화 없음.

## 검사
`node --test test/sunoSharePatchDeploy.test.mjs test/sunoShareExactPatch.test.mjs` (대역만 사용, 외부 호출 0)

## 미검증
- 실제 운영의 `MEDIA` 대상·평문값·secret 이름·compatibility·모듈 이름이 매니페스트와 같은지(다르면 preflight 중단). 매니페스트 근거는 배포에 쓴 `wrangler.jsonc`(blob `909ea53b…`)입니다.
- 실제 Cloudflare API 응답 형식, `versions upload/deploy` 의 실동작, 토큰 권한 범위, `GITHUB_TOKEN`(`actions: read`)의 environment 조회 — 모두 실패 시 중단 쪽으로 동작합니다.
- Run 52175525382 의 로그에는 응답 원문이 없어, 당시 버전 응답이 필드를 생략한 것인지 `null`·타입 오류였는지 확정할 수 없습니다(이제 오류 문구로 구분).
- 실제 settings 응답이 `compatibility_flags: []` 를 명시하는지. 생략하면 preflight 가 쓰기 전에 중단합니다.
- settings 응답에는 버전 ID 가 없어 활성 버전 전용 값이라는 보장은 없습니다. 버전별 근거는 위 문서 계약입니다.
- Run 52183510891 은 업로드 직후 settings 의 `annotations` 만 달라져 중단했습니다(활성 배포는 `OLD`). settings 가 활성 버전이 아니라 최근 업로드 버전을 반영한다고 **추정**됩니다. 달라진 키·값은 로그에 없어 미확인이며, 위 인정 조건 밖이면 다시 활성화 전에 중단합니다.
- 실제 버전 조회 응답이 `id` 를 돌려주는지. 없으면 preflight 가 쓰기 전에 중단합니다.
- Cloudflare 출발 `suno.com` 307, 실제 App Check 토큰, 실기기.
