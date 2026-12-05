**최상위 디렉터 결정 — SORIDRAW 개발 운영체계 전환 (2026-12-05 KST, 현재 유효):** 아래 과거 지침과 충돌하면 이 항목이 우선한다.

- **개발 흐름:** LOCAL 개발·로컬 미리보기 → GitHub PR/통합 → 고정 TEST 온라인 검증 → 디렉터 승인 후 PRODUCTION 정식 적용.
- **기준 코드:** 새 구현은 최신 `main`에서 분기한 독립 작업 브랜치/로컬 작업공간에서 한다. `main`은 현재 통합 기준이다. 온라인 PREVIEW 및 `preview` 브랜치는 아직 이식하지 않은 기능·UI를 비교하고 가져오는 임시 참조 원본이며, 새 기능의 기본 개발/배포 대상이 아니다.
- **PREVIEW 종료 방향:** 필요한 기능의 비교·이식과 TEST/PRODUCTION 확인이 끝나면 온라인 PREVIEW를 폐지한다. 완료 전에는 의존성을 확인하고 참조용으로만 유지한다. 기존 기능·데이터·복구 근거를 확인하지 않은 채 환경이나 브랜치를 삭제하지 않는다.
- **TEST 유지:** `test.soridraw.com`의 고정 TEST Hosting 환경을 PC·모바일 통합 및 실사용 검증에 계속 사용한다. TEST를 사용 금지 환경으로 취급하지 않는다. 검증 전에 Hosting 대상과 Auth/Firestore/Functions/Worker/D1/R2 연결·격리를 확인한다. 운영 데이터와 공유 자원을 변경하지 않으며, 쓰기 검증은 격리된 합성 계정·데이터로만 한다. 격리가 입증되지 않은 경로는 읽기 전용으로 검증한다.
- **PRODUCTION:** `soridraw.com` 정식 서비스다. TEST에서 확인한 정확한 후보를 기준으로 하며, 정식 적용은 디렉터의 명시 승인과 기존 복구 기준을 따른다. Hosting 배포와 서버/데이터 변경은 별개이며 후자는 별도 승인 범위다.
- **배포 자동화:** 복잡한 PREVIEW 자동 승격·역방향 릴리스 시스템 개발은 중단한다. 기존의 검증된 수동 Hosting 배포 절차를 재사용하고 새 배포 자동화 구조를 만들지 않는다.
- **병렬 개발:** Claude와 Codex가 실제 구현·수정·자체 검사를 맡아 가능한 독립 작업을 병렬로 진행한다. 기본 분배는 Claude의 서버·데이터·관리/통합 의존 작업과 Codex의 기능·화면·Explore·Music Note·Studio/UI 작업이지만, 사용량·난이도·가용성에 따라 GPT가 조정한다. 두 에이전트는 서로 다른 작업공간/브랜치와 명시적 파일 소유권을 사용하고, 기준 SHA·수정 파일·의존성을 공유해 중복·충돌·덮어쓰기를 막는다.
- **GPT 총괄:** GPT가 전체 목표·우선순위·작업 배분·의존성·충돌·통합·최종 검증·배포 가능 여부를 감독한다. GPT는 기본 구현 담당이 아니며, Claude/Codex가 끝내지 못한 잔여 작업이나 GPT가 명확히 더 효율적으로 해결할 수 있는 부분을 직접 처리한다.
- 각 에이전트 작업은 GitHub PR/Issue 번호와 기준 SHA, 소유 파일, 완료 기준, 금지 범위를 명시한다. 완료/중단 시 해당 PR/Issue에 판정·검증 증거·잔여 작업·서버 변경/배포 여부를 기록하고, GPT는 기존 PASS를 재사용해 다음 작업을 이어간다.

**최상위 디렉터 확정 — 에이전트 간 작업 인계 (2026-12-04 KST):** 개발방·Codex·Work·독립 감사방 등 모든 작업에 공통 적용한다. 최신 공통 지침은 `main:AGENTS.md`에서 확인한다.

- 모든 작업 전달 명령에 결과를 저장할 GitHub PR·Issue 번호를 명시한다.
- 완료·실패·중단 시 최종 판정, 기준 SHA, 검증 증거, 미완료 항목, 다음 작업, 서버 변경·배포 여부를 해당 댓글에 직접 기록한다.
- 다음 담당자는 GitHub 기록을 직접 확인하고 기존 PASS를 재사용해 미완료 작업만 이어간다. 사용자에게 복사·붙여넣기를 요구하지 않는다.
- 불필요한 반복 검사·PR·문서 작업을 금지한다. 결과 기록은 서버 변경·배포 승인이 아니다.

**최상위 디렉터 확정 — 정식 배포 전후 검증 분리 (2026-12-03 KST):** 기존 승인·정확한 아티팩트·활성 서버 연결·보안·데이터/비용 호환성·복구 준비는 배포 전 확인한다. 새 정식앱 활성화 후에만 가능한 실제 기존 로그인·데이터 보존·유효 미디어·PC/모바일·실사용 비용 관측은 배포 후 별도 PENDING으로 기록하고 확인한다. 알려진 결함 또는 미확인 사전 안전 조건을 유예하거나 허위 PASS 처리하지 않는다. 기존 검사와 배포기를 재사용하며 반복 전체 검사·추가 도구 개발·작은 승인 요청을 금지한다. 정식 Hosting 복구와 사용자 데이터 사고 대응을 구분한다. 현재 활성 immutable 인증 경로는 독립 검토된 새 후보로 전환하기 전까지 그대로 유지한다.

**[역사적 지침 — 2026-12-05 운영체계 전환으로 TEST 관련 문구 대체] 최상위 디렉터 확정 — 정식 출시 우선 / 기존 인증 카운터 한시적 비용 예외 (2026-12-01 KST):** APP737/738 정식 출시·실제 배포/복구·운영 관리 편의가 최우선이다. 기존 PASS 재사용, 필수 변경을 한 흐름으로 처리하고 작은 기술적 판단마다 승인 요청하지 않는다. 출시 후 개선할 수 있는 최적화·추가 자동화·구조 변경·역방향 고도화는 정방향 최초 출시 이후로 보류한다. 디렉터는 현재 활성 Worker의 기존 인증 카운터(`/auth-test` → `enforceUserRateLimit` → `api_rate_limits`, 기존 정리 포함)에서 이미 발생하는 초과 D1 쓰기만 최초 출시 전 한시적으로 예외 승인했다. 기존 quota/인증/보안과 데이터 보호 유지, 동일 요청의 비용 또는 호출 횟수 신규 증가·신규 passive write·다른 mutation W3+ 금지. W1~W2 일반 기준은 유지되며 전 기능 비용 PASS, 무제한 비용 예외 또는 운영 데이터 변경 승인으로 해석 금지. PR #1508은 현재 후보와 QA/독립 감사 기록을 보존하고 출시 이후로 보류(merge/DDL/운영 연결/추가 검사 금지). 변경 없는 배포기·인증·복구·기능 증거를 재사용하고 최종 APP737/738 증거의 실제 남은 부분만 한 번에 확인한다. 운영 적용 최종 승인은 별도이며, 당시의 TEST 미사용 문구는 2026-12-05 고정 TEST 사용 결정으로 대체한다. 공유 서버 무단 변경은 계속 금지한다. 출시 이후 실제 사용량과 문제 우선순위로 예외 종료 및 #1508 재개 여부를 판단한다. 아래 과거 비용 문구 및 상태 문서와 충돌하면 이 한정 승인과 현재 디렉터 지시 우선.

**[SUPERSEDED 2026-12-05 — PREVIEW 직접 승격/역방향 자동화 개발 중단] 최상위 디렉터 확정 — 양방향 배포·복구 체계 (2026-11-28 KST):** 모든 개발방·Codex·Work 공통. PREVIEW → PRODUCTION 직접 승격과 PRODUCTION → PREVIEW 역방향 변경분 반영을 영구 개발 원칙으로 한다. 먼저 기존 APP737/738 정방향을 완성하고, 기존 APP750 PR-only 코드 동기화를 재사용해 안전한 역방향 검증·PREVIEW 배포까지 완성한다. 일반 개발은 PREVIEW 우선, 정식 긴급 수정은 출처와 양쪽 복구 지점을 고정한 뒤 변경분만 PREVIEW에 반영하고 후속 정방향 승격에서 유실 금지. 미완성 PREVIEW 전체 덮어쓰기·강제 push·전체 Hosting 무조건 복제·TEST 사용·공유 데이터/백엔드 임의 변경 금지. 실제 정식 배포는 명확한 최종 승인과 기존 안전 게이트 필수. 기존 합격 검사 재사용. 세부 계약은 [DOCS/APP750_BIDIRECTIONAL_RELEASE_FLOW.md](DOCS/APP750_BIDIRECTIONAL_RELEASE_FLOW.md), 정방향 계약은 main의 DOCS/PREVIEW_PRODUCTION_DIRECT_PROMOTION.md. 역사적 TEST 기반 지침과 충돌 시 최신 이 원칙 우선. 현재 APP750은 PR 생성까지 구현, 역방향 실제 배포 미검증; 문서 기록은 배포 승인이 아니다.

# SORIDRAW 작업 시작 지침 — 반드시 먼저 읽기

이 저장소에서 코드 수정, 백엔드 수정, 테스트, 배포를 시작하기 전에 **과거 채팅보다 GitHub의 현재 상태를 먼저 확인한다.** 새 채팅에서 사용자가 이전 작업을 다시 설명하게 만들지 않는다.

## 필수 확인 순서
1. `DOCS/CURRENT_RELEASE_STATE.md` — 현재 실제 기준/배포 상태/알려진 문제/다음 작업
2. `DOCS/NEXT_CODEX_TASK.md` — 현재 구현 작업이 있을 때 범위/합격선/중단 조건
3. `DOCS/WORK_AUDIT_CHECKLIST.md` — 구현 완료 후 독립 검증 기준
4. `DOCS/WORKFLOW_GUARDRAILS.md` — 브랜치·배포·데이터·비용·안전 고정 규칙
5. `DOCS/CODEX_USAGE_BUDGET.md` — Codex 사용량 절약 규칙
6. 필요 시 `DOCS/DEPLOYMENT_PROGRESS.md`
7. 과거 원인이 정말 필요할 때만 `DOCS/WORK_LOG.md`
8. 실제 `main` HEAD와 최근 commit을 개발 기준으로 확인하고, `preview`는 남은 기능 이식의 참조 원본으로만 확인한다. TEST 및 PRODUCTION의 실제 Hosting 배포 상태도 각각 확인한다.

## 기능별 스킬
- 좋아요/해제, 개인 좋아요 카탈로그, PC↔모바일 동기화, Explore 좋아요 비용 최적화 작업 전에는 반드시 `.agents/skills/local-first-like-sync/SKILL.md`를 읽는다.
- **현재 좋아요 동결 기준은 `.agents/skills/local-first-like-sync/references/soridraw-app164-worker195-frozen.md`** (신규 공개곡 첫 좋아요 문제 사용자 해결 확인)이며, `references/soridraw-app160-worker195-frozen.md`는 기존 좋아요·PC↔모바일·타계정 공개 숫자의 이전 실기기 정상 기준이다. `references/soridraw-app141-baseline.md`는 수신 저장 순서의 역사적 기준이다. 정상인 좋아요 기능은 새 오류와 사용자 명시 수정 지시 없이 절대 변경하지 않는다.
- 분할바/분할모드/Studio Black pane resize/PC·태블릿 경계/생성바 split tracking/분할 성능 작업 전에는 반드시 `.agents/skills/studio-split-behavior/SKILL.md`를 읽는다. 현재 보호 기준은 `.agents/skills/studio-split-behavior/references/soridraw-app198-split-frozen.md`이며, 현재 정상 분할 동작은 구체 오류나 사용자 명시 변경 지시 없이 리팩터링·대체하지 않는다.
- 곡 저장/해제, Studio 저장 하트, Recent Song 제목·프롬프트·가사 수정, PC↔모바일 즉시 동기화, canonical Firestore 묶음 저장, `users.favoriteCount` 비용 구조를 변경하거나 감사할 때는 반드시 `.agents/skills/song-save-edit-sync-cost/SKILL.md`를 읽는다. 현재 Studio 저장하트 보호 기준은 `.agents/skills/song-save-edit-sync-cost/references/soridraw-app349-studio-heart-settlement-media-baseline.md`이다. **같은 기기 즉시 + PC↔모바일 즉시 하트·Music Note membership 동기화 + canonical Firestore는 곡별 마지막 클릭 +30초 최종 상태만 저장**을 사용자 승인 없는 최적화로 절대 늦추거나 제거하지 않는다. +30초 확정 시 저장곡이 화면에서 사라지는 전환도 금지하고, Detail에 정상 저장된 Suno 미디어/썸네일이 목록 캐시·재실행에서 사라지지 않게 보호한다. app347의 stale overwrite/media 보호도 함께 유지한다. Studio 저장 하트를 Explore 공개 좋아요와 같은 상태기로 취급하지 말고, 공통 하트/동기화 작업이면 `.agents/skills/local-first-like-sync/SKILL.md`의 Studio save-heart 구분 규칙도 함께 확인한다.
- **Music Note / Library 폴더 생성·저장·이름변경·삭제·드래그 순서이동·PC↔모바일 동기화·Firestore 비용**을 변경하거나 감사할 때는 반드시 `.agents/skills/music-note-library-folder-sync-cost/SKILL.md`를 읽는다. 현재 보호 기준은 `.agents/skills/music-note-library-folder-sync-cost/references/soridraw-app301-folder-baseline.md`다. app301 정상 폴더 경로는 구체 오류나 사용자 명시 변경 지시 없이 다시 구조 변경하지 않는다.
- 비용/캐시/동기화 변경이면 `references/cost-regression-checklist.md`도 함께 읽는다.
- 이 스킬은 정상 기능을 비용 때문에 삭제하거나 약화하는 근거로 사용할 수 없다. 현재 사용자 지시와 `CURRENT_RELEASE_STATE.md`가 항상 우선한다.

## 절대 원칙
- 현재 디렉터 지시 → 최신 GitHub HEAD/PR → `DOCS/CURRENT_RELEASE_STATE.md` 및 관련 기준 문서 → 실제 환경 상태 순으로 판단한다.
- 개발 기준은 최신 `main`이다. 구현은 `main`에서 분기한 독립 작업 브랜치와 로컬 작업공간에서 진행하고, 의미 있는 완료점에 PR로 통합한다.
- `preview` 브랜치와 `preview.soridraw.com`은 이식할 기존 기능/UI를 비교하는 임시 참조 원본이다. 신규 개발의 기본 대상이나 자동 배포 목적지가 아니다. 필요한 기능 이식이 끝나고 TEST/PRODUCTION 확인이 완료되면 온라인 PREVIEW 폐지를 진행한다.
- `test.soridraw.com`은 고정 온라인 TEST 환경이며 계속 유지한다. PC·모바일 실사용 및 통합 검증에 사용한다. TEST 배포는 TEST Hosting만 대상으로 하고, 배포 전에 정확한 Hosting site와 Firebase/Cloudflare 연결·데이터 격리를 확인한다. 격리되지 않은 운영/공유 데이터에는 쓰지 않는다. 합성 계정·합성 데이터 쓰기만 허용하며, 격리 증거가 부족하면 읽기 전용 검증만 한다.
- `soridraw.com` / `soridraw.web.app`은 PRODUCTION 정식 서비스다. TEST에서 검증한 동일 후보/아티팩트를 기준으로 정식 적용하며 디렉터의 명시 승인을 받는다. Hosting 배포와 Functions/Rules/Worker/D1/R2/Firestore/사용자 데이터 변경은 분리해서 승인·기록한다.
- 기본 흐름은 **LOCAL 개발·미리보기 → GitHub 통합 → TEST 온라인 검증 → PRODUCTION 정식 적용**이다. GitHub push/merge, 검사 PASS, TEST 적용, PRODUCTION 배포, 실제 PC·모바일 실사용 확인을 서로 혼동하지 않는다.
- 복잡한 PREVIEW 자동 승격·역방향 릴리스·배포 컨트롤러 신규 개발은 중단한다. 기존 수동 Hosting 배포·복구 절차를 재사용한다. 신규 자동화는 디렉터가 별도로 방향을 바꾸기 전까지 개발하지 않는다.
- **최종 목표는 항상 PRODUCTION**이다. 기능을 구현할 때부터 PRODUCTION의 실제 binding, 환경변수, R2/Edge/브라우저 persistent cache, 기존 사용자 업그레이드 상태를 고려하고, TEST에서 검증 가능한 범위는 사전에 확인한다.
- TEST PASS는 코드 PASS만을 뜻하지 않는다. 실제 TEST 환경에서 대상 기능과 PC/모바일 동작이 확인된 범위만 TEST 실검증 PASS로 기록한다. 서버·데이터 변경이 포함되면 해당 연결과 데이터 격리 및 비용 근거도 별도로 확인한다.
- GitHub push만으로 배포 완료라고 말하지 않는다. TEST/PRODUCTION 각각의 Hosting 버전·아티팩트 동일성과 실제 화면 동작을 확인한다.
- PREVIEW/TEST/PRODUCTION 간 기능 코드와 실행 환경의 차이를 명시한다. 환경별 Auth/Firestore/Functions/Worker/D1/R2 연결을 확인하지 않고 서로 격리됐다고 가정하지 않는다.
- 기존 정상 기능·사용자 원본 데이터·로컬 우선 처리·묶음 저장·PC↔모바일 동기화를 보호한다. 앱 버전 업데이트만으로 사용자 데이터 캐시를 무효화하거나 전체 데이터를 다시 읽게 만들지 않는다.
- 페이지 진입/새로고침/재방문/업데이트만으로 서버 write를 만들지 않는다. 변경이 없으면 서버 data read 0을 목표로 한다.
- 좋아요/공개/비공개/팔로우/프로필 수정 등 실제 변경은 바뀐 항목만 처리하고 전체 Feed/전체 프로필 재조회·재생성을 금지한다.
- **D1 mutation 합격선:** 좋아요/해제, 공개/비공개, 팔로우/해제 등 사용자 행동 1회에서 D1 `rows_written`은 1~2만 허용한다. W3+는 기능이 정상이어도 FAIL이며 원인을 줄이기 전 승격 금지.
- Music Note의 정상 동작(로컬 즉시 반영 + 여러 수정 60초 묶음 서버 저장)을 별도 승인 없이 깨지 않는다.
- UI/반응형/간격/색상은 요청 없이 변경하지 않는다.
- 데이터 삭제·대량수정·migration·PRODUCTION 데이터 변환은 승인 없이 실행하지 않는다.

## AI 작업 분담
- **Claude + Codex:** 실제 구현 담당. 서로 독립된 작업공간·브랜치에서 가능한 작업을 병렬 진행한다. 기본 분배는 Claude=서버·데이터·관리자·통합 의존 작업, Codex=기능·화면·Explore·Music Note·Studio/UI 작업이다. 난이도·사용량·가용성에 따라 GPT가 재배정할 수 있다.
- 각 에이전트는 시작 전 최신 `main`/관련 PR과 기준 SHA, 자신의 브랜치, 수정 파일, 호출 의존성을 확인한다. 파일 소유권을 겹치지 않게 지정하고 다른 에이전트의 미완료 작업을 덮어쓰지 않는다. 독립 작업은 병렬로 진행하되 같은 파일/동일 기능의 동시 수정은 금지한다.
- **GPT:** 개발 총괄감독. 전체 목표와 우선순위, Claude/Codex 작업 배분, 충돌 방지, 통합 순서, 기존 PASS 재사용, 잔여 작업, 최종 검증, TEST/PRODUCTION 배포 판단을 책임진다. GPT는 기본적으로 직접 구현하지 않으며, 두 에이전트가 처리하지 못한 잔여 작업 또는 GPT가 명확히 더 효율적인 부분만 직접 구현한다.
- 에이전트 간 전달에는 결과를 기록할 PR/Issue 번호, 기준 SHA, 브랜치, 파일 소유권, 완료 기준, 금지 범위를 명시한다. 작업 결과는 해당 PR/Issue 댓글에 최종 판정·검증 증거·미완료 항목·다음 작업·서버 변경/배포 여부를 기록한다.
- Work/독립 감사는 필요할 때 별도 담당으로 사용한다. 구현 담당자가 자기 코드를 독립 감사했다고 보고하지 않는다.

## Codex 사용량 원칙
- 대형 백엔드 작업의 현재 권장값은 `DOCS/CODEX_USAGE_BUDGET.md`를 따른다.
- 같은 저장소 전체/WORK_LOG 전체를 반복 분석하지 않는다.
- 필요한 소유 파일과 호출 경로를 찾은 뒤 좁혀서 작업한다.
- 작은 수정마다 전체 Build를 반복하지 않고, 최종 후보에서 전체 TypeScript/Build/필수 Test를 수행한다.
- 같은 접근이 반복 실패하거나 migration/데이터 손실 위험/복잡한 동시성 변경이 필요해지면 사용량을 소모하며 밀어붙이지 말고 중단 후 보고한다.

## 저장소 유지보수 원칙
- 장기 기준 브랜치는 `preview`, `main`, `production`으로 제한한다. 릴리스/백업 브랜치는 실제 복구 근거가 있을 때만 보존한다.
- 작업용 `temp/tmp/work/audit/diag/deploy/fix/final` 브랜치는 작업 종료 후 `preview` 또는 `main`에 이미 포함됐는지 확인하고 포함됐으면 같은 유지보수 흐름에서 삭제한다.
- 고유 commit이 남은 미병합 브랜치는 이름만 보고 삭제하지 않는다. 별도 감사 전까지 보존한다.
- `-v2`, `-final3`, `-work11`처럼 재시도 브랜치/Workflow를 계속 쌓는 방식을 금지한다. 기존 것을 수정·재사용하고 작업이 끝나면 정리한다.
- 일회성 `.github/workflows/temp-*` Workflow는 완료 후 제거한다. 반복 사용 검사는 목적이 명확한 공용 Workflow로 유지한다.
- 저장소 유지보수 Workflow는 자동 실행하지 않고 `workflow_dispatch` 수동 실행을 기본으로 한다.
- 필수 감사 항목이 실패했는데 최상위 Action을 `Success`로 처리하는 false-green을 금지한다. D1/schema/security처럼 다음 판단에 필요한 검사는 실패 시 전체 감사도 실패해야 한다.
- 큰 작업 완료 보고에는 생성/삭제 브랜치, 남은 임시·미병합 브랜치, 추가/삭제 Workflow를 포함한다.
- `preview`, `main`, `production`은 force-push/삭제 방지 보호를 유지해야 한다. 실제 GitHub 보호 상태가 꺼져 있으면 완료로 취급하지 말고 위험으로 기록한다.

## 작업 종료 시 반드시 갱신
코드/백엔드/배포 상태가 달라지면 같은 작업 안에서 `DOCS/CURRENT_RELEASE_STATE.md`를 갱신한다. 새 채팅은 이 문서를 기준으로 이어간다.
