# PR #1521 추천곡 쓰기 차단 전환

이 절차는 적용 후보를 준비하는 단계입니다. Cloudflare API에 쓰거나 D1에서 SQL을 실행하기 전에 별도 적용 승인이 필요합니다. [독립 QA D1 #46706223156](https://github.com/andrawing1212/soridraw-music/actions/runs/46706223156)의 행수 및 원자 삭제 시험을 재사용합니다.

## 적용 순서

1. **출처 고정**. PREVIEW, TEST, PRODUCTION의 현재 단일 활성 버전과 모듈 SHA-256을 확인합니다. scripts/lib/curated-active-writers-1521.mjs가 고정한 출처에서만 후보를 생성합니다. 세 환경에서 여덟 SQL 함수의 패치 목록, 후보 해시, 나머지 모듈의 정확한 일치, 바인딩·스케줄·롤백 버전을 확보합니다. APP718의 0% 업로드와 활성 버전 확인 절차를 사용합니다.
2. **스키마 선행**. 운영 대상 DB ID와 기존 테이블·인덱스·외래 키·삭제 트리거를 대조합니다. 모든 공통 Reader, ready 및 Writer shadow가 OFF이고 두 열과 관련 트리거가 예상한 미설치 상태일 때 prepare 세 문장을 단일 D1 batch로 적용합니다. 두 기존 테이블에 버전 열을 추가하고, 음수 표식을 남기려는 UPDATE 안에서 DELETE를 끝내는 AFTER 트리거를 설치합니다. 삭제가 무시되거나 실패하면 문장 전체가 실패합니다. SQLite 스키마와 음수 표식 부재를 확인한 후에만 다음 단계에 들어갑니다. 구버전 차단 트리거는 이 단계에 설치하지 않습니다.
3. **Writer 우선 교체**. APP718로 변경한 모듈만 순서대로 전환합니다. v307 표시 방식을 유지합니다. 변경된 버전의 100% 활성 상태, 모듈·바인딩·런타임·스케줄, 기존 목록과 인증 경로를 확인합니다. 세 후보가 모두 활성이고 환경별 캐시 및 복구 경로가 확인되면 Reader와 ready를 OFF로 유지한 채 Writer shadow만 활성화합니다. 그 상태에서 APP468 예약, 성공 처리와 실패 시 재처리가 환경별 대상까지 도달한다는 증거를 확보합니다. PRODUCTION의 공유 스케줄러가 PREVIEW로 전달하므로 정상 응답만으로 PRODUCTION v307 재처리를 판단하지 않습니다. APP477이 요구하는 별도 캐시 바인딩도 확인합니다.
4. **구버전 커밋 차단**. 세 Writer 모두에서 shadow ON 및 실제 쓰기/복구 경로가 확인되면 enforce 네 트리거를 단일 D1 batch로 설치합니다. prepare 트리거와 열이 정확히 유지되는지, 구버전의 직접 INSERT·UPDATE·DELETE와 트랙 공개 상태·제목 변경이 커밋 시 차단되는 조건이 모두 존재하는지 독립 확인합니다. 성공한 신규 요청과 실패 후 후속 요청의 복구 증거는 승인된 격리 시험을 사용합니다.
5. **공통 목록 복구 및 사용 전환**. 차단이 확인되면 기존 APP466/468에서 원본의 공개곡을 최대 40개 범위로 비교하여 해당 R2 객체만 CAS로 복구합니다. 원본·PREVIEW·PRODUCTION의 동등한 곡 ID·순서·제목과 기존 비용 경계를 확인합니다. APP477이 독립적으로 증거를 검증한 뒤에만 Reader를 켭니다. 현재 APP477의 종료 증거 검증 미구현 상태에서는 이 단계가 보류됩니다. 배포 비율, 시간 경과, 문서의 승인 표시를 증거로 대체하지 않습니다.

## 복구 순서

Reader를 모두 OFF로 전환하고 실제 v307 응답 및 ready OFF를 확인합니다. 차단 트리거 네 개가 아직 설치되기 전 중단했다면 그 부재를 확인합니다. 이미 설치했다면 relax 네 문장을 단일 D1 batch로 적용하고 차단 트리거만 제거됐는지 확인합니다. 세 환경에서 Writer shadow도 OFF로 확인한 뒤 필요한 Worker를 APP718 방식으로 이전 정확한 버전으로 돌립니다. 두 버전 열과 원자 삭제 트리거를 유지해 이전에 시작한 신규 Writer 요청도 음수 표식을 남기지 않게 합니다. 롤백 도중 버전, 트리거, 바인딩이 예상과 다르면 다음 상태 전환을 멈춥니다.

## 승인 근거 범위

scripts/lib/curated-cutover-plan-1521.mjs는 SQL 묶음, 단계 순서 검사, Reader 전환 직전 APP477 호출을 제공합니다. APP718 단계에서 확보한 배포 ID와 복구 확인값을 이 경로에 전달합니다. 최초 반영 전에는 세 후보 해시, 대상 스키마·기존 트리거의 읽기 전용 대조, 환경별 복구 소유자 증거, 롤백 버전, APP477의 독립 판정이 필요합니다.

## 읽기 전용 출처 검증

[Actions #46710794552](https://github.com/andrawing1212/soridraw-music/actions/runs/46710794552)에서 세 활성 모듈로부터 후보를 만들고 구문, 변경된 PREVIEW·PRODUCTION 게시 경로, 나머지 모듈의 동일성을 확인했습니다. PRODUCTION 활성 설정에서 EXPLORE_CACHE가 없고 공유 스케줄러의 소유자가 PREVIEW임을 확인했습니다. 표시 캐시와 재처리 검증의 차단 조건입니다. 적용 시에는 D1 원본 테이블의 외래 키와 기존 삭제 트리거도 검토하여 QA 합성 스키마와 같은 보호를 입증합니다.

## 추천 추가와 비공개 저장이 겹칠 때

APP468이 반환한 예약 세대와 곡 ID 배열을 확인합니다. 같은 요청에서도 예약된 곡 ID만 실제 SQL의 버전을 올립니다. 일반곡으로 시작한 비공개 요청이 추천 추가 뒤에 도착하면 D1 트리거가 그 변경을 거절합니다. 일반곡은 기존 SQL 한 번으로 저장됩니다. 실패 응답이나 혼합 배치를 통째로 재실행하지 않습니다. 이미 커밋된 항목의 표시 복구는 기존 예약이 담당합니다. [PR의 신규 격리 재현](https://github.com/andrawing1212/soridraw-music/pull/1521#issuecomment-7320518622)

[Actions #46718260392](https://github.com/andrawing1212/soridraw-music/actions/runs/46718260392)에서 정확한 세 활성 번들로 후보를 생성하고, 각 후보에서 추출한 공개 상태 저장 함수와 예약 검사를 메모리 SQLite에서 실행했습니다. 예약 전 추천 추가, 다른 곡의 예약, 예약된 곡, 일반곡의 결과와 버전을 확인했습니다. 후보 SHA-256은 scripts/lib/curated-active-writers-1521.mjs에 고정했습니다. 운영 HTTP 요청, 운영 D1 실행, 실기기 목록 일치는 이 시험의 범위 밖입니다.

혼합 배치의 두 SQL 경로는 로컬 격리 시험에서 추가 확인했습니다. 예약된 곡의 제목을 먼저 수정한 뒤 예약을 받지 못한 추천곡에서 거절되면 해당 배치의 제목 및 버전 변경이 함께 롤백됩니다. 승인 검토 시 생성한 모듈에 대해 `node scripts/verify-curated-reservation-race-1521.mjs <후보-모듈>`을 사용할 수 있습니다. 전환 및 복구 순서는 `node scripts/verify-curated-rollout-1521.mjs`로 검사합니다.

## 운영 D1 대조와 APP477 커밋 경계 증거

[Actions #46720514332](https://github.com/andrawing1212/soridraw-music/actions/runs/46720514332)의 `CURATED_SCHEMA=` 로그는 고정 공유 D1의 `sqlite_schema` 메타데이터 SELECT 결과입니다. `curated_picks`의 복합 기본 키와 `tracks(id) ON DELETE CASCADE`를 확인했습니다. 운영에는 QA에 없던 추천 행의 INSERT·UPDATE·DELETE 공유 리비전 트리거가 있습니다. 기존 두 버전 열과 신규 차단 트리거는 아직 운영에 설치되지 않았습니다.

기존 검증 스크립트에 `node scripts/verify-curated-rollout-1521.mjs --production-catalog <catalog.json>`을 추가했습니다. 로그의 `CURATED_SCHEMA=` 뒤 JSON 한 줄을 개행과 함께 저장하면 됩니다. 스크립트는 이 관측값의 SHA-256을 확인한 후 메모리 SQLite에서만 실행합니다. 실제 테이블, 인덱스, 관련 트리거와 합성 행을 사용했습니다. 스키마 변경 전 준비한 구버전 추천 추가·순서 변경·삭제, 곡 제목·공개 변경, FK 연쇄 삭제 및 REPLACE가 차단 설치 후 모두 거절됐습니다. 예약 버전으로 저장하고 원자적으로 추천을 해제하는 경로는 성공했고 좋아요·미디어를 보존했습니다.

추천 1곡 해제는 격리 SQLite에서 기존 2행 및 리비전 +1, 후보 4행 및 리비전 +2였습니다. 음수 표식 UPDATE와 후속 DELETE가 운영 트리거를 각각 실행하기 때문입니다. 이 값은 SQLite의 `total_changes()`와 합성 리비전 차이이며, D1 청구 행수 관측은 기존 독립 QA 실행에 해당합니다.

APP477의 배포 판정은 계속 HOLD입니다. 격리 재현은 D1 커밋 경계의 동등성 근거로 사용합니다. 실제 Reader 개방 시에는 동일한 운영 DB에 해당 DDL이 정확히 설치됐는지, 세 활성 Writer가 승인 후보인지, 각 복구 경로가 올바른 캐시에 도달하는지를 신뢰할 수 있는 운영 조회로 확인해야 합니다. 적용 전 로그나 운영자 입력을 실제 설치 증거로 사용할 수 없습니다.

## PRODUCTION 표시 캐시와 PREVIEW 스케줄러

`soridraw-profile-media-production-curated`를 운영 계정에 생성했습니다. Standard 저장 등급과 관리 공개 URL 비활성, 사용자 지정 도메인 부재를 확인했습니다. [Actions #46723376959](https://github.com/andrawing1212/soridraw-music/actions/runs/46723376959)

기존 PREVIEW APP468 알람은 목적지 정보가 없는 예약도 처리합니다. 기존 PREVIEW 경로와 함께 전용 PRODUCTION v307 표시본을 조건부로 저장하고, 정본의 멤버·공개 순서·제목 및 저장된 ETag를 확인한 뒤 공유 목록을 복구합니다. PRODUCTION CAS가 실패하면 같은 예약 세대를 보존해 기존 스케줄러의 재시도를 사용합니다. 표시용 읽기는 PRODUCTION의 추천곡 처리에서만 전용 바인딩을 선택합니다.

활성 버전 전환 전, PREVIEW와 PRODUCTION의 후보에 같은 전용 버킷을 `CURATED_PRODUCTION_CACHE_1521`로 연결하고, 원본 순서·제목을 확인한 v307 표시본을 초기화합니다. 배포 단계 검사에는 이 검증이 필요합니다. 구버전으로 복구할 때는 Reader OFF를 먼저 확인한 뒤 기존 계획에 따라 D1 차단을 완화하고 후보를 되돌립니다. 새 버킷은 복구 과정에서도 보존합니다.

APP477은 이 전용 바인딩, PREVIEW 스케줄러 소유권, 세 후보 모듈의 SHA-256, Reader OFF 플래그를 확인합니다. Shadow 단계는 `--shadow`로 확인합니다. 기존 구버전 커밋 경계의 격리 PASS를 재사용하며, 실제 설치·Writer 전환·대상별 복구 확인이 있기 전에는 Reader 운영 판정이 HOLD입니다. 이번 작업에서 버킷 초기화와 Worker 버전 전환은 수행하지 않았습니다.

고정 활성 모듈에서 세 호환 후보를 생성하고 패치를 검사했습니다. PREVIEW 후보에서 기존 예약의 PRODUCTION CAS 실패, 예약 유지, 재시도 성공 후 완료를 격리 재현했습니다. 공개 카드의 정본 제목과 좋아요 값을 확인하고 비공개 카드가 제외되는지 검증했습니다. TEST는 이전 호환 후보의 해시를 재사용했습니다. [활성 모듈 통합 검증](https://github.com/andrawing1212/soridraw-music/actions/runs/46725205177)

## APP477 운영 쓰기 차단 확인

승인된 적용에서 기존 순서대로 원자 삭제를 준비하고 호환 Writer를 전환합니다. Shadow·복구 확인 후 승인된 차단 SQL을 적용하고 정본과 표시본의 일치를 확인합니다. 첫 Reader 전환 직전에 기존 단계 모듈의 `verifyCuratedReaderTransition1521(observed)`를 실행합니다. 이 함수는 APP477을 직접 호출하고, 실제 Writer 버전이 표시본·복구 확인 당시 버전과 일치할 때만 기존 `activateReader` 단계 검사를 통과시킵니다.

APP477은 고정 Cloudflare 계정의 실제 버전·바인딩과 승인 후보의 모듈을 확인합니다. 동일한 공유 D1에 대해 읽기 전용 SELECT로 두 버전 열, 원자 삭제 트리거와 쓰기 차단 트리거 네 개의 정확한 정의를 확인하고, 추가 DDL을 제외한 카탈로그를 기존 운영 관측값과 비교합니다. 음수 삭제 표식이 남아 있거나 조회 중 활성 버전·플래그가 바뀌면 보류합니다. 검증 결과는 호출 프로세스 안에서 한 번만 사용할 수 있습니다.

운영 적용 후 `node scripts/verify-477-curated-active-writer-gate.mjs --shadow`로 쓰기 차단 증거만 읽기 전용 확인할 수 있습니다. 이 명령의 성공은 Reader 전환이나 목록 일치 확인을 대신하지 않습니다. 기존 전용 R2와 APP468 경로를 사용하며, 실행 중 D1·Worker·R2 변경을 이 검증 코드에서 수행하지 않습니다. [수정된 APP478 CI](https://github.com/andrawing1212/soridraw-music/actions/runs/46727044953/job/142927809046)
