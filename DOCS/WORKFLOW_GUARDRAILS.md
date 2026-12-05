# SORIDRAW 작업·배포 고정 지침

**최종 갱신:** 2026-12-06 KST  
**상위 기준:** `AGENTS.md` → `DOCS/CURRENT_RELEASE_STATE.md` → `DOCS/NEXT_CODEX_TASK.md`

## 1. 역할과 개발 방식
- 디렉터는 제품 방향·사용자 경험·최종 승인 담당.
- Claude와 Codex는 독립된 로컬 폴더/브랜치에서 실제 구현·자체 검사를 병렬 수행한다.
- GPT는 작업 선정·배분·충돌 방지·통합·기존 PASS 재사용·잔여 작업·최종 검증·배포 판단을 총괄한다. GPT는 기본 구현자가 아니며 필요한 잔여 작업만 직접 처리한다.
- 고정된 에이전트별 기능 담당은 두지 않는다. 난이도·사용량·가용성에 따라 GPT가 배정한다.

## 2. 환경과 기준 코드
- LOCAL: 개발·미리보기·TypeScript/Build/관련 검사.
- PREVIEW (`preview.soridraw.com` / `preview`): 정식앱에 이식할 기능·UI의 비교 원본. 필요한 범위만 가져오고 전체 브랜치/Hosting을 통째로 복제하지 않는다.
- TEST (`test.soridraw.com`): 사용·배포·설정 변경하지 않는다. 과거 증거는 정확한 후보와 범위가 일치할 때만 재사용한다.
- PRODUCTION (`soridraw.com`): 최종 정식 서비스. 기능을 독립적으로 이식한 후보를 명시 승인 후 수동 부분 배포한다.
- 새 개발은 최신 `main`에서 분기한다. 실제 정식 Hosting의 마지막 릴리스 태그/아티팩트와 main을 매번 대조한다. 둘이 같다고 가정하지 않는다.

## 3. 개발 흐름
1. 최신 GitHub main/preview, 관련 PR, 실제 정식 릴리스와 상태 문서를 확인한다.
2. PREVIEW와 PRODUCTION 차이 및 의존성을 확인해 독립적으로 안전한 최소 기능을 선정한다.
3. Claude/Codex가 서로 다른 파일 소유권으로 병렬 구현한다.
4. GPT가 통합·검토하고 관련 검사만 수행한다. 기존 PASS를 재사용한다.
5. 의미 있는 완료점에서 커밋/PR을 만든다.
6. PRODUCTION 배포는 디렉터의 명시 승인 후 기존 수동 Hosting 절차로 진행하고 실제 PC/모바일 동작을 확인한다.

## 4. 배포와 변경 금지
- 신규 자동 승격·역방향 배포·배포 컨트롤러 개발은 보류한다. 기존 수동 Hosting 배포·롤백 절차를 재사용한다.
- Hosting 배포와 Worker/Functions/Rules/D1/R2/Firestore/RTDB/사용자 데이터 변경은 별개다. 서버·공유 자원 변경은 별도 승인 없이는 금지한다.
- PREVIEW와 PRODUCTION은 사용자 원본 데이터를 공유한다. 사용자 데이터 삭제·복사·대량수정·migration, 권한·보안 변경, 강제 캐시 초기화 금지.
- Music Note·Library·Recent Songs의 원본, 로컬 우선, 묶음 저장, 미확정 작업, PC↔모바일 동기화를 보호한다.
- 기존 정상 UI/반응형 동작은 요청된 범위 외에 변경하지 않는다.

## 5. 검사와 기록
- 관련 단위 검사 → 최종 TypeScript/Build/필수 회귀 검사. 변경 영향이 없는 기존 PASS는 반복하지 않는다.
- D1 사용자 mutation은 1회당 W1~W2만 허용하고 W3+는 FAIL. 기존에 명시 승인된 예외는 정확한 범위만 적용한다.
- GitHub 작업 인계에는 PR/Issue 번호·기준 SHA·브랜치·소유 파일·완료 기준·금지 범위를 적는다.
- 완료/실패/중단 시 해당 PR/Issue 댓글에 판정·검증 증거·미완료·다음 작업·서버/배포 여부를 기록한다.
- GitHub 저장, 검사 PASS, 병합, Hosting 배포, 실제 PC/모바일 실검증을 서로 구분한다.
