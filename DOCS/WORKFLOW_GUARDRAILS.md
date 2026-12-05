# SORIDRAW 작업·배포 고정 지침

**최종 갱신:** 2026-12-06 KST  
**상위 기준:** `AGENTS.md` → `DOCS/CURRENT_RELEASE_STATE.md` → `DOCS/NEXT_CODEX_TASK.md`

## 역할
- **디렉터:** 제품 방향·사용자 경험·우선순위의 최종 결정자. PRODUCTION 배포 승인자.
- **Claude Code (PC 로컬):** 개발 책임자. 저장소 분석, 작업 선정·분해, 구현, 검사, Codex 배정·통합, 브랜치/PR 및 결과 기록.
- **Codex:** Claude Code가 배정한 독립 기능을 별도 로컬 폴더/브랜치에서 구현·검사. 파일 소유권을 겹치지 않는다.
- **GPT:** 독립 감독·검토자. GitHub 근거·기존 PASS·회귀·데이터/비용/보안/배포 위험을 검토하고 잔여 문제를 해결한다. 중복 지시로 이중 총괄하지 않는다.

## 환경과 기준
- LOCAL: 실제 개발·미리보기·검사.
- PREVIEW (`preview.soridraw.com`): 정식앱에 이식할 기능/UI 비교 원본. 필요한 부분만 이식한다.
- TEST (`test.soridraw.com`): 사용·배포·설정 변경하지 않는다.
- PRODUCTION (`soridraw.com`): 최종 정식 서비스. 디렉터 명시 승인 후 기존 수동 Hosting 절차로 부분 배포한다.
- 새 작업은 최신 `main`에서 별도 브랜치로 시작한다. 실제 정식 Hosting 배포 태그/아티팩트와 main을 혼동하지 않는다.

## GitHub 작업 흐름
1. Claude Code가 최신 main, 관련 PR, AGENTS.md, CURRENT_RELEASE_STATE.md, NEXT_CODEX_TASK.md를 확인한다.
2. 작업별 브랜치 생성. main/preview/production 직접 push 및 force-push 금지.
3. 독립 작업은 Codex에 파일 소유권을 분리해 배정한다.
4. 관련 검사만 수행하고 기존 PASS를 재사용한다.
5. Claude Code가 결과를 통합하고 PR을 연다. GPT가 독립 검토한다.
6. 충돌·검사 실패·데이터 위험이 없는 일반 코드 변경은 기존 저장소 정책에 따라 병합할 수 있다. 고위험 변경·권한·서버·데이터 작업은 별도 승인.
7. PRODUCTION Hosting 배포는 디렉터의 명시 승인을 받은 후 기존 수동 배포·롤백 절차로 수행한다.

## 보호 규칙
- PREVIEW와 PRODUCTION은 사용자 원본 데이터를 공유한다. 사용자 데이터 삭제·복사·대량수정·migration, 권한/보안 변경, 공유 서버 자원 변경은 별도 승인 없이 금지.
- Hosting 배포와 Functions/Rules/Worker/D1/R2/Firestore/RTDB 변경은 별개다.
- Music Note·Library·Recent Songs 원본, 로컬 우선, 묶음 저장, 미확정 작업, PC↔모바일 동기화를 보호한다.
- TEST는 사용하지 않는다. 과거 TEST 증거는 동일 후보·동일 범위가 입증될 때만 재사용한다.
- 신규 자동 승격·역방향 배포 시스템 개발은 보류한다.
- 기존 정상 UI·반응형 동작은 요청된 범위 밖에서 변경하지 않는다.

## 검사·기록
- 변경 영향 범위의 단위 검사 후 최종 후보에서 TypeScript/Build/필수 회귀 검사를 수행한다.
- D1 사용자 mutation은 1회당 W1~W2 허용, W3+ FAIL(기존 명시 승인 예외는 해당 범위만).
- 모든 인계는 결과를 기록할 GitHub PR/Issue 번호, 기준 SHA, 브랜치, 파일 소유권, 완료 기준, 금지 범위를 포함한다.
- PASS/FAIL, 증거, 잔여 작업, 다음 작업, 서버 변경/배포 여부를 해당 PR/Issue에 기록한다.
- GitHub 저장·검사·병합·배포·실사용 검증을 구분한다.
