# PR1508 — 운영 전환 안전 계약 (후보, 활성화 금지)

기존 #46451602383의 작은 QA 전환/복구 PASS와 #46445573102 W2/만료 삭제 PASS를 재사용한다. 새로운 증거는 두 실제 DB의 제한 집계/크기/최근 전체 쓰기, Worker 연결과 예약 소유자만 수집한다. 실제 사용자 행 반환·DDL·배포 없음.

## 1. 순서 (각 단계 실패 시 다음 단계 금지)
- 먼저 정확한 실제 버전 및 모든 DB 접근자(Worker, DO, 예약 작업, 외부 관리 도구)를 목록화한다. 알 수 없는 접근자 또는 코드가 있으면 HOLD. PREVIEW DB=canonical, RATE_DB=preview-local; PROD DB=canonical, RATE_DB 없음은 증거로 확인. 기존 단일 시간당 정리 소유자 유지.
- 모든 접근자가 기존 rowid 및 WITHOUT ROWID 구조 양쪽에서 안전한 코드를 사용하도록 후보를 검토한다. 특히 기존 inline expiry SQL, 예약 정리, 관리/복구 도구, 다른 모듈의 rowid 참조를 확인한다. 호환 Worker를 PROD 먼저, PREVIEW 정리 소유자 다음 순으로 활성화하는 것은 향후 별도 승인 대상이다. 양쪽 모두 100% 버전 확인, 새/옛 버전 요청이 남지 않았음을 확인하고 외부 접근/배포를 잠근다. 읽기 전용 inventory만으로 외부 접근 부재를 확정하지 않는다.
- 각 DB별 한 번의 원자적 배치에 정확한 스키마/인덱스 pin, 행 상한, 양방향 동일성 검사 적용. preview-local 먼저, canonical 다음. 첫 DB 완료·실검증/복구 여유 확인 전 두 번째 금지. 두 DB가 서로 다른 구조인 중간 상태에도 동일한 호환 코드 유지. 승인되지 않은 실시간 마이그레이션 실행 도구 없음.
- 오류/시간 초과는 성공으로 추정 금지. 실제 스키마·기록·활성 버전 확인까지 정지, 재실행 금지. 복구는 변경된 DB 역순으로 최신 기록을 그대로 복사하는 reverse batch. 두 DB 모두 구 구조 및 검증 완료 이후에만 기존 Worker를 복원. 이전 백업으로 최신 기록 덮어쓰기 금지.

## 2. DB별 상한과 예산
- 10,001행까지 제한 집계. 상한 도달은 실제 총량 미확인으로 HOLD. 이는 **관찰 상한**이지 승인된 migration 상한이 아니다. 실제 파일 크기·남은 저장 공간/요금 한도·읽기/쓰기 여유 확인.
- 전환/복구 각각 운영 상한 이상을 반영한 대표 길이/분포의 합성 QA로 전체 배치(스키마 변경, 복사, 양방향 대조, 인덱스 포함)의 끝까지 시간/읽기/쓰기/임시 공간을 검증해야 한다. 실제 D1 API 30초 제한에 대해 제안 안전선은 전체 요청 15초 이하; 관찰한 최대치에 여유가 없으면 HOLD. QA의 4행 결과로 큰 운영 DB 시간이나 비용을 추정해 승인하지 않는다. 별도 유료 자원 금지.
- 복구 상한 >= 전환 직전 최대 행 + 예상 증가분(승인된 복구 대기 시간 동안의 보수적 상한). 두 DB별 maxRows를 해당 실제 측정과 승인된 예산으로 고정하기 전 HOLD. DB 전체 파일 크기만으로 임시 공간을 보장하지 못한다. 전체 복사/인덱스/임시 작업 공간을 감당할 용량과 일회성 읽기·쓰기 예산 확인 전 HOLD.

## 3. 만료 정리
- 기존 37분 시간당 1회, DB당 8*5000=40,000행 이론상 최대. 실제 물리 QA full batch의 삭제 비용 R20,000/W5,000은 재사용. 두 DB 각각 비교.
- 최근 일별 전체 DB 쓰기량은 해당 일에 기록된 신규 인증 행의 보수적 역사적 envelope이지 만료 유입의 직접 측정도 미래 보장도 아니다. 누락 날짜 0으로 채우지 않음. 현재 만료 적체는 제한 집계; 전환 시점 다시 확인.
- 제안 운영 안전 기준: 정상 시간당 유입 상한 A<=10,000행, 전환 직전 적체 B<=20,000행, 한 번의 누락 뒤 B+2A<=40,000행. 정상 처리 용량 C는 실제 8배치/두 DB 완료와 시간/비용 예산을 검증한 값이어야 하며 단순 이론 상한을 사용하지 않는다. C>A, B+2A<=C가 모두 성립해야 함. 향후 유입 상한과 실패 후 복구 시간의 운영 근거가 없으면 HOLD.
- 기존 로그의 backlogPossible/failed를 운영 확인에 사용; 누락/실패 시 다음 기존 tick 확인, 반복 실패/기준 초과 시 적용/승격 중단. 새 폴링·Cron·자동 용량 확대 금지. 정리 비용은 사라지는 것이 아니며 W2는 인증 counter만 의미함.

## 현재 상태
읽기 전용 증거 수집은 활성화 승인 아님. 실제 운영용 상한, 모든 외부 접근자, 실물 QA 규모 검증, 전체 요청 비용이 모두 확정될 때까지 HOLD.

## 4. 2026-12-01 좁은 범위의 보완 증거 및 전환 상한
- #46455209658: 실제 canonical 4행/만료 0/2,777,088B, preview-rate 53행/만료 53/512,000B; 11/23~29 전체 DB 일별 관측 최대 W76/W243, preview 2일 미관측. #46455480044: PREVIEW/PROD의 기존·후보 SQL 및 TEST active ddd2255a의 기존 tuple-key SQL은 rowid 의존 없음. TEST 예약 없음. TEST 앱 호출·변경 없음. 9개 Worker inventory에서 canonical 접근 TEST 확인. 계정 목록 완전성/외부 클라이언트 접근자는 별도 승인 전 확인 필요. 기존 like 관련 inline expiry는 변경 범위 밖이며 그대로 보존; 전체 사용자 행동 W2로 주장하지 않음.
- #46455811792: 동일 실제 QA D1에서 forward 500행, R4308/W1022/벽시계 502ms, reverse 1000행 R8194/W3023/619ms. 합성 key 길이 최소 1056 bytes. QA DB 스냅샷 최대 9,404,416B; 순간 임시 공간 최대치는 계측 불가. 이 증거로 제안 상한 두 DB 각각 forward 500/reverse 1000, 최대 key 1024 UTF-8 bytes, 복구 여유 최대 500행, 복구 창 최대 1시간, 전체 배치 목표 15초 이내를 고정한다. 한도는 관찰된 성능보다 보수적인 입장 조건이지 미래 성공 보장 아님.
- DB별 파일 크기 16MB 이하, 여유 예약 64MB/DB(계정 128MB). QA 측정 스냅샷 최대치보다 큰 보수적 예약 정책이며 실제 최대 임시 사용량이 아님. Cloudflare Free의 DB 500MB/계정 5GB 및 전체 배치 30초 한도(https://developers.cloudflare.com/d1/platform/limits/)보다 여유 있게 제한. 실제 사용 플랜/남은 quota/임시 공간 및 비용 확인이 없으면 HOLD. 전환+복구 예약 DB당 R30000/W10000, 두 DB R60000/W20000. 정리 2회분을 추가 예약. 실제 지출은 청구 내역 아님.
- 만료 처리의 보수적 인정 용량은 DB당 한 번의 물리 QA 성공 배치 5,000행만 사용(40,000 이론값에 의존하지 않음). 정상 시간당 유입 최대 500, 적체 1,000 이하, 누락 1회 후 B+2A<=5000. 5,000행 삭제 관측 비용 R20000/W5000, 두 DB·두 주기 여유 R80080/W20000. 현재 집계는 기준 안에 있으나 누락 날짜와 미래 유입은 미확정. 실제 기존 예약 소유자의 실행·회복 및 비용 예산이 확인될 때까지 HOLD. 초과/실패 시 추가 Cron·새 폴링 없이 다음 기존 tick 확인, 승인된 전환 및 승격 중지.
- 신규 source-only admission guard는 증거 미확인/유효기간 5분 초과, 순서 위반, 저장 공간/비용/증가분 여유 및 행/키 한도 위반 시 차단한다. width guard는 기존 원자적 batch의 row cap 이후, 복사 이전에 삽입되어 stale width snapshot에 의존하지 않는다. 기존 batch의 데이터 보존 PASS는 그대로 유지하되 새 width guard는 독립 로컬 delta만 검증. remote migration executor, DDL, 실제 활성화 없음. 다음 실제 적용은 별도 명확한 승인 및 운영 증거, 독립 감사 필요. 전체 릴리스 HOLD.

### 최종 admission/복구 분리 보완
- #46457545011 PASS: 두 운영 DB의 실제 최대 key 41B, 전체 계정 DB 3개 합계 3,772,416B. 당일 관측 R5811/W22는 지연/부분 일자 수치이므로 실제 남은 한도 보장 아님. 실제 최대 임시 공간, 외부 writer fencing, 미래 증가 한도, 예약 작업 실운영 및 남은 quota는 여전히 미확인. 운영 activation HOLD.
- 복구 조건을 forward와 분리한다. 정리 장애·미래 증가 예측 실패가 이미 변경된 DB의 복구를 가로막지 않는다. 복구는 compatible Worker 유지, writer fence, 신선한 스키마/행/키/공간 및 양쪽 복구 예산 확인은 계속 필수. 변경하지 않은 DB가 커졌다는 이유로 대상 DB 복구를 막지 않는다. 기존 순서 및 최신 데이터 보존 계약 유지. 이 변경은 offline guard delta만 검증하며 기존 운영 조회 및 D1 PASS 반복 금지.

### 2차 독립 재감사 FAIL 3건 보완 (2026-12-01)
- 실제 구조: 기존 제한 집계 SELECT에 sqlite_schema의 실제 table SQL을 동일 statement로 포함하고 두 승인된 정확한 스키마 중 하나로 판정한다. 누락/기타 구조는 중단. 대상 migration의 기존 atomic schema pin은 유지한다. 두 DB의 새로운 snapshot과 writer/deploy fence 없이 다음 단계 금지.
- 남은 예산: 실제 rowid DB 수만큼 forward, 실제 변경 DB 수만큼 rollback. forward 단계에는 아직 변경되지 않은 DB의 향후 rollback 비용까지 예약하고 기존 정리 2주기 여유를 유지한다. 마지막 하나의 복구는 R20,000/W7,000만 요구한다. 전체 사용량은 최신 확정 snapshot으로 확인해야 하며 완료 단계 비용을 다시 요구하지 않는다.
- 첫 전환 dispatch 직전에 기존 별도 승인된 운영 실행자가 firstStartedAt 및 두 DB의 초기 행 수를 변경 불가능한 시도 기록에 고정한다. 실제 첫 커밋보다 이른 보수적 시작점. identityConfirmed는 동일한 기록을 검증한 경우에만 true; 이후 갱신/재시작으로 1시간을 리셋하지 않는다. 현재까지 사용된 순증가분 + 남은 시간 동안의 보수적 증가 상한 <=500, 현재+남은 증가 <=1000, 소진 시 추가 forward 금지. 남은 시간에는 예정 forward 및 reverse 각각 15초 여유를 확보. 시간 만료/증가 여유 소진 자체는 이미 변경된 DB의 reverse 차단 사유가 아니다. 실제 reverse 행/키/공간/예산/fence는 여전히 확인한다. 영속 기록 및 검증 책임은 향후 별도 승인된 실행자이며 이 소스에는 실행자/운영 승인 없음.
- 이전 물리 QA·TEST 호환·정리 기준 PASS는 재사용. 실제 접근 통제, 임시 공간, 비용 한도, 정리 실행/미래 유입량은 여전히 미확인. 운영 적용 HOLD.

### 실행 경로 후보 — 활성화 금지
- 개발 독립 감사 PASS 후보 c40d3ac7의 기존 admission/atomic batch는 변경하지 않는다. 신규 executor는 정확한 두 DB endpoint만 지원하며 한 단계씩 동일 atomic batch를 전달한다. 실제 live 실행 CLI/배포 trigger/secret-enabled workflow는 연결하지 않았다.
- 실제 운영 연결 전 별도 승인된 신뢰 launcher가 정확한 단계 승인 검증, 외부 쓰기·배포 fence 및 잔여 quota/성장/정리 근거를 제공해야 한다. caller boolean을 운영 증거로 취급하지 않는다. 고정된 영속 journal 및 단일 실행자 통제 필수; CI 임시 workspace 금지. 현재 권한/증거 미확인으로 운영 실행 금지.
- 두 DB 실제 구조와 제한 집계/인덱스/잔여 staging을 조회하고 기존 admission을 통과한 한 단계만 수행. 최초 시각과 baseline, 실행 전 pending을 fsync/rename으로 기록. 결과/실제 구조/집계 확인 후 receipt 기록. 복구 시작 후 같은 시도에서 추가 전환 금지. 오류/timeout/불명확 응답은 재전송 없이 pending 유지. 읽기 전용 상태 분류는 가능하나 in-flight 종료 및 독립 확인 없이 pending 해제 금지. 명시적 reconcile 함수는 별도 권한과 실제 요청 종료·외부 fence·원자적 무결성의 독립 증거가 모두 있을 때만 pending을 해제한다. 해제 후에는 복구 전용이며 전환 재시도 금지. 실제 운영 launcher의 권한/증거 검증 연결은 아직 미구현.
- 새 검사 범위는 mock HTTP와 임시 local journal의 execution wiring만. 기존 물리 D1 PASS 재사용. 공유 서버 연결·변경·배포·구독 조회 없음.

### 실행 코드 독립 감사 3건 보완
- pending 해제 전 요청 종료 및 유효한 외부 fence 증거를 확인한 뒤 실제 DB를 재조회. 단계 ID/시도 ID와 증거 ID/fence ID/유효기간을 결합하고 상태 변경 시 pending 유지. 최종 영수증에 최초/중간/확정 집계와 확인 근거를 기록한다.
- reverse 완료·미확정 판정은 대상 DB의 전체 제한 집계/구조를 확인하고 비대상 DB의 구조·인덱스만 고정한다. 비대상 행 증가/1001행 관측 상한은 복구 차단 사유가 아니다. forward 판정은 기존 조건 유지.
- 신뢰된 Linux 단일 실행 호스트의 동일 영속 경로에 inode 고정 flock을 사용한다. mutex 파일 삭제/교체 및 구 버전과 동시 실행 금지. SIGKILL 후 커널 잠금은 해제되지만 .lock marker와 pending은 유지. 별도 승인된 takeover는 실제 기존 실행자 및 원격 요청 종료, 유효한 외부 fence 증거가 있을 때만 marker 해제; pending 유지, 복구 전용으로 제한. 이후 별도 reconcile. 실제 launcher/운영 증거 연결은 미구현. 운영 HOLD.
- 신규 3건에 한정한 mock HTTP 및 로컬 SIGKILL 검사; 기존 물리 QA와 독립 감사 PASS 재사용. 운영 서버 접근/변경 없음.

### GitHub 영속 저널 후보 (운영 연결 HOLD)
- 최종 독립 감사 e28431c0의 SQL/admission/복구 판정은 변경하지 않으며, 저장 경로에만 명시적 비동기 adapter를 추가한다. 기존 로컬 저장 기본 경로 유지. APP738의 non-force append/CAS/read-back 패턴을 별도 refs/heads/journal/pr1508-auth-counter에 적용; 기존 Hosting 저널은 접근/변경 금지.
- 실행자 예약 및 pending 기록의 원격 저장 확인 전에 D1 배치 dispatch 불가. 응답/저널 ACK 불명확·runner 종료 시 owned 유지. 별도 승인된 실제 이전 실행 종료/원격 요청 drain/external fence 확인 후 CAS 인계, pending 보존 및 recovery-only. 처음 저장 전 장애는 새 forward 금지 tombstone. 자동 reset/retry/force push 없음.
- 신규 전용 ref는 초기화하지 않음. 기존 GitHub 인증의 해당 ref 쓰기 권한과 브랜치 보호, 신뢰 launcher 및 실제 external fence/운영 proof 검증은 여전히 미확인. 활성 secret workflow/CLI 없음. 모의 CAS/HTTP 검증만 수행. 추가 서버/유료 자원/공유 서버 변경 없음.

### 영속 기록 독립 감사 2건 보완
- 운영 기본 경로는 고정 GitHub transport에서 생성된 원격 adapter만 허용. local/mock은 simulation:true, 명시적 mock HTTP, .invalid URL 및 비운영 credential로 격리. 배치 직전 pending 및 원격 소유권 재확인. 로컬 takeover는 simulation 전용.
- 전용 ref 갱신은 exact expected parent lease 및 단일 직계 자식 검증으로 제한. 브랜치 삭제/되감기/경쟁 변경 시 거부하며 초기화 또는 강제 복원하지 않는다. 기존 Hosting ref 미변경. 실제 GitHub 초기화, launcher 연결, 운영 권한/외부 fence 확인은 별도 승인 전 HOLD.

## 5. 운영 연결 준비 — 실제 기록 연결 PASS / 운영 실행 HOLD (2026-12-01 KST)
- 개발 최종 독립 감사 결과(디렉터 전달): `f10746a1ca14dbf8bfbca935d38bc9ab6e0b6c7f` PASS; #46491562421 PASS. 기존 executor, Git journal, SQL migration/admission 및 Worker candidate 변경 없음.
- 실제 GitHub 기록 초기화/append/read-back #46493927194 PASS, `7fbe6c5c92ff55c086b8dcba5674ad537507f349`의 일회성 초기화 workflow만 변경. 전용 ref `refs/heads/journal/pr1508-auth-counter` genesis `133a7fb4119caac3735dc8611cc0db2fd55324b9`, terminal idle receipt `0d96c05f69cd56af7b04f49517f427d2f9d58ffe` (empty tree, direct child, purpose PR1508_AUTH_COUNTER, journal:null). 기존 GitHub Actions 기본 token의 실제 append 확인. 추가 저장/초기화/기존 검사의 재실행 금지. 이 증거는 writer exclusivity 또는 D1 권한을 증명하지 않는다.
- 실제 GitHub rulesets read-only 확인: 22889511/25138620은 release branches, 28299375(삭제/non-fast-forward 금지)/28300090(전용 Integration만 update)는 `refs/heads/hosting-release-journal`에만 적용된다. PR1508 ref에는 이 네 규칙이 적용되지 않는다. 현재 journal 보호/전용 writer는 HOLD. Hosting journal 및 App 권한은 변경/재사용하지 않는다. 새 비용 자원 금지. 향후 별도 승인된 PR1508 ref 전용 삭제/non-fast-forward 방지 및 허용 writer 제한 필요; 범용 Actions token 성공만으로 다른 workflow/관리자의 쓰기 차단을 주장할 수 없다. 별도 전용 인증이 필요하면 무상 범위와 기존 운영 권한 분리 가능성을 먼저 확인한다.

### 준비된 실행 연결 계약 (실행 금지)
- 정확한 독립 감사 source f10746a1의 `scripts/lib/auth-counter-executor-20261201.mjs`와 `scripts/lib/auth-counter-git-journal-20261201.mjs`를 그대로 사용한다. 실제 launcher는 신뢰된 승인 경로에서 immutable source, repo ID 1188157610, owner ID 268937716, operator approval, run_attempt=1, 승인 시점 journal parent SHA, attemptId, role/direction/action을 함께 고정해야 한다. 승인된 한 단계씩만 수행. 초기화용 workflow 또는 과거 run을 재실행하지 않는다.
- 기존 Actions 인증으로 고정 transport `createCounterGitTransport({cwd,pushToken})` 및 `createCounterPersistentJournal({transport,expectedJournalSha})`를 구성한다. 운영에서는 simulation/send override/journalPath fallback 없음. 기존 Cloudflare 인증 연결은 향후 승인된 신뢰 launcher에서만 `executeCounterStep({role,direction,attemptId,journal,token,authorize,operationalEvidence})` 호출에 전달한다. 실제 외부 사실에 근거한 authorize/operationalEvidence 검증자 없이는 호출 금지. 오류 시 재시도하지 않는다. `inspectPendingCounterStep`, `journal.takeover`, `reconcilePendingCounterStep`는 별도 승인/동일 ref pin/기존 외부 proof 계약을 사용한다. 실제 DB 쿼리·worker deployment·secret-enabled 실행 workflow는 활성화하지 않는다.
- 현재 공용 D1 release group `soridraw-shared-d1-release`와 PREVIEW Worker release group `soridraw-preview-explore-worker-release`는 다르다. Actions concurrency는 다른 그룹, Cloudflare dashboard/API, 실행 중 Worker/DO/cron/외부 client를 제어하지 못한다. Native Git deploy block도 외부 권한에 대한 fence가 아니다. 084/174 좋아요 전환 control은 likes 계열 전용이며 api_rate_limits를 보호하지 않는다. 그 테이블/정상 기능 재사용 또는 변경 금지.
- 실제 외부 fence의 최소 성립 조건: 호환 PREVIEW/PROD 활성 버전 및 old/in-flight 요청 종료, 모든 대상 DB 접근자 식별, 다른 DDL/관리 API/배포 권한과 진행 중 작업 차단 및 복원 경로 확보, 인증 counter/expiry 쓰기의 전환 창 내 중지 또는 동등하게 입증된 DB 단위 통제. TEST 기존 canonical binding 및 tuple-key SQL 호환 증거 #46455480044 재사용; TEST 변경/호출 금지. TEST binding 존재 때문에 PREVIEW/PROD 배포 잠금만으로 canonical writer fence를 주장하지 않는다. 외부 token inventory의 기존 403은 해결되지 않았으며 재조회하지 않는다.
- DB 자체의 일시적 쓰기 차단을 대안으로 검토할 수 있으나 현 atomic batch가 추가 trigger/dependency를 거부하고 DROP/rename이 기존 table trigger를 제거할 수 있으므로 기존 audited batch에 임의 적용 금지. 별도 승인된 설계/실물 QA 전에는 해당 대안도 HOLD. 정상 auth quota와 사용자 기능을 무단 중지하거나 TEST를 수정하지 않는다. GitHub journal fence, 실제 Cloudflare writer fence, fresh quota/growth/cleanup evidence가 확보되지 않은 현재는 runnable live launcher 연결 불가. 미확인 boolean을 true로 만들거나 단순 승인 manifest로 대체하지 않는다.
- 이번 준비 범위: 실제 GitHub ruleset/기록 및 기존 source 연결 계약 확인, 본 문서 갱신만. 새로운 코드·검사·신규 workflow·유료 자원·공유 DB·권한/ruleset·Worker·Hosting·TEST·병합/배포 변경 없음. 기존 PASS 재사용. 다음 작업은 운영 fence를 실질적으로 확보할 수 있는지 결정하는 것; 단순 반복 검사/구독 재확인 금지.

### 전용 기록 보호/전용 App 실제 연결 완료 (2026-12-01 KST)
- 디렉터가 전용 ref만 대상으로 GitHub ruleset 28421383(삭제/non-fast-forward 금지, bypass 없음), 28423537(update 제한, App 5997759만 always bypass) 적용. 두 규칙 active 및 정확한 ref 확인. Hosting 전용 규칙 28299375/28300090와 기존 App 5968461 unchanged.
- 전용 App은 metadata read/contents write, soridraw-music 1개 저장소 설치. 디렉터가 별도 `PR1508_JOURNAL_APP_PRIVATE_KEY` Secret 등록; 키 원문 미조회/미출력. 기존 Hosting Secret 미사용. 실제 인증 proof #46503217524/job142146485995 PASS: 설치 토큰 repository/permission scope 확인, 기본 Actions contents-write 토큰의 exact-parent idle append가 GH013 규칙으로 거부, ref unchanged, 전용 App으로 idle metadata 직계 자식 append/read-back, 단기 token revoke PASS. 현재 전용 기록 HEAD `0b8b2a9e935642d9a4ab463a411d4d30485e5e25`, 부모 `0d96c05f69cd56af7b04f49517f427d2f9d58ffe`, empty tree, idle/journal:null. 이전 초기화 및 감사 증거 재사용. 실제 executor/admission/SQL 코드 변경 없음.
- 이 결과는 PR1508 journal의 정상 쓰기와 기본 Actions writer 거부에 관한 증거다. App의 contents 권한은 저장소 단위이고 repository secret 접근을 허용하는 다른 신뢰되지 않은 workflow/관리자의 권한 변경까지 차단한다는 의미는 아니다. 운영 launcher는 별도 승인 및 신뢰된 실행 경로/비밀키 사용 통제 필요. 외부 Cloudflare writer fence, 호환 Worker 활성화, 실제 운영 증거는 HOLD. 공유 D1/Hosting/TEST/Worker 변경 및 배포 없음. 기존 운영 비밀키·권한 변경 없음.

### 정상 사용자 DML 동시 전환 후보 — 물리 QA PASS / 운영 연결 HOLD
- `scripts/lib/auth-counter-concurrent-migration-20261201.mjs`는 기존 감사 통과 migrationBatch 및 폭/행 상한을 재사용하는 별도 source-only 후보. 기존 executor/admission/Worker/저널의 감사 통과 코드는 변경하지 않음. D1의 같은 DB 내 순차 트랜잭션을 활용하고, 스키마 전환과 동일 트랜잭션에 정확한 step/attempt/direction의 committed receipt를 기록한다. 별도 승인된 pending settlement에서 cancelled를 먼저 확정하면 지연된 동일 step 요청은 UNIQUE guard로 전체 rollback. committed가 먼저 확정되면 취소로 덮어쓰지 않는다. receipt는 일회성 전환/복구 기록용 소형 테이블로 정상 요청 경로에 추가 읽기/쓰기 없음. 임의 DDL/관리자 변조까지 차단하는 장치는 아니며 실제 운영의 관리 DDL 배타 통제/호환 접근자/예산/성장/정리 증거는 계속 필요하다.
- #46503986978 첫 물리 QA는 합성 receipt 이름에 counter 이름이 포함되어 기존 dependency guard가 reverse를 차단; 합성 fixture 정리 PASS. 실제 후보와 동일하게 QA 이름을 분리하고 재검사한 #46504226962/job142150033401 PASS (source `be88740d6978ddb93ea54595e0fee6d5ea754a67`): 기존 독립 QA D1에서 concurrent UPSERT/신규 insert/expiry와 forward, concurrent UPSERT/insert와 reverse, 완료 receipt 재조회, 취소 선행 후 지연된 동일 요청, DROP 뒤 SQL 실패와 receipt 동시 rollback, reverse 뒤 동일 step replay 및 identity 충돌 차단, 전체 합성 fixture 정리 확인. 응답 유실은 성공 응답을 복구 판정에 사용하지 않는 방식으로 검증; 실제 네트워크 단절 실험 아님. 동시 요청 발행 순서는 제어하지 않았고 모든 가능한 부하/순서 보장은 아님. 소규모 batch R287/W32 forward, R286/W36 reverse (전환 전체 비용; 정상 사용자 단위 비용 아님). 기존 물리 QA/독립 감사 PASS 재사용. 신규 DB/유료 자원 없음. shared D1/TEST/Worker/Hosting 변경·병합·배포 없음.
- 신규 receipt 후보의 독립 감사 및 기존 실행기와 안전한 연결은 미완료. 특히 정상 DML과 구별되는 외부 관리/DDL 변경 차단, pending journal identity와 동일 DB receipt의 연결, 기존 quota/growth/rollback budget 및 receipt table lifecycle은 실제 운영 전 확인 필요. 현재 승인된 운영 실행 없음. HOLD.

### 동시 전환 실행기 연결 후보 — offline delta PASS (2026-12-01 KST)
- 독립 감사 결과(디렉터 전달): index pin 수정 `1a4181db7d79666071bc2942d4f5df431a5de47b` PASS; #46505624288 PASS. 취소는 pending에 고정된 원본 index SQL, 완료는 생성된 index SQL과 대조. 물리 QA #46504226962와 기존 journal/App proof 재사용.
- 신규 `executeConcurrentCounterStep` / `settlePendingConcurrentCounterStep`는 기존 executor의 fixed account/DB endpoint, remote journal brand 및 save/read-back, admission 및 방향별 순서/예산 검사, 별도 감사 통과 concurrent batch/receipt를 연결한다. exact stepId/attemptId/role/direction/account/databaseId/action에 대한 신뢰 launcher 승인 및 실제 외부 증거가 필요하다. legacy journal과 concurrent-receipt-v1 혼용 차단. 첫 dispatch 전에 원본 SQL pin과 pending을 영속 저장하고 확인. 정상 DML로 aggregate가 달라져도 원자적 receipt와 양쪽 schema를 확인한다. 취소는 원본 table/index pin 유지, 완료는 생성 schema와 대조, 비대상 DB 구조는 유지한다. 불확실 결과는 자동 재시도 없이 pending 유지. settlement는 동일 step에 대한 별도 승인/영속 저장 후에만 실행하고 recovery-only로 전환한다.
- 기존 전환 R/W 상한 및 성장/복구 순서 유지. forward transaction-local cap은 최초 행 수와 남은 성장 reserve로 더 엄격하게 제한한다. 신규 settlement 예산은 1회당 보수적 R10000/W1000 예약(실제 측정값/보장 아님); 남은 전환/복구 수만큼 별도 확보하며 승인된 settlement마다 최신 quota 필요. 운영 비용 및 저장 공간 검증은 미완료. 정상 사용자 SQL, Worker, TEST, shared data 및 기존 journal module 미변경.
- #46506921326/job142159545009 PASS, source `83a03af3022e2a6529862653eb9ff42862418845`: private simulation store + .invalid mock HTTP only, normal DML/방향 순서, pending ACK 전 dispatch 차단, 응답 유실 전후 settlement 및 original index pin, 비대상 증가/관측 상한, legacy protocol 차단 및 fence/budget 미확인 차단. 실제 네트워크 단절이나 운영 DB 검사가 아님. 별도의 이전 diagnose-069-live-like workflow failure는 변경 범위 밖이며 이번 검사 결과로 간주하지 않음. 새 유료 자원/실제 journal append/공유 DB/Worker/Hosting/TEST 변경 및 병합/배포 없음.
- **운영 activation HOLD:** 신규 연결 delta 독립 감사 미완료. 실제 신뢰 launcher에서 immutable code/approval pin/App credential isolation/운영 증거 검증 연결은 미완료. 임의 caller boolean을 운영 proof로 인정하지 않는다. 특히 관리자 DDL/외부 API/배포 권한 통제, compatible active accessors, receipt 무결성, fresh quota/temporary space/growth/cleanup 증거 및 fence를 journal release까지 유지하는 운영 절차가 필요하다. 기존 Git journal takeover의 previousExecutorTerminated/requestDrained/exclusive fence 조건은 변경하지 않았으므로 실제 요청 drain 증거 없이 takeover할 수 없다. 새 receipt table은 늦은 동일 요청이 있을 수 있는 동안 삭제 금지. 실제 운영 승인은 별도. 이 변경은 코드 연결 준비이며 활성 운영 시스템 PASS가 아니다.
