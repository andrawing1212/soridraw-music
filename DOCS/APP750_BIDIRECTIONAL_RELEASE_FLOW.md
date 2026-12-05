# APP750 — 양방향 자동 배포 설계 (역사적 기록 / 현재 사용 중단)

> **SUPERSEDED 2026-12-06 KST.** 이 문서는 과거의 PREVIEW↔PRODUCTION 양방향 자동화 설계와 검증 이력을 보존하기 위한 기록이다. 현재 작업 지시나 배포 승인으로 사용하지 않는다.

현재 유효한 운영 방식은 `DOCS/PREVIEW_PRODUCTION_DIRECT_PROMOTION.md`의 **수동 부분 이식·배포 기준**이다.

- 새 양방향 배포·자동 승격·역방향 동기화 기능을 개발하지 않는다.
- TEST는 사용하지 않는다.
- 새 구현은 최신 main 기준 독립 브랜치에서 진행하고 PREVIEW는 기능/UI 참조 원본으로 사용한다.
- 정식 Hosting 배포는 디렉터의 명시 승인 후 기존 수동 절차로만 수행한다.
- 이 문서 아래에 남아 있던 과거 설계·후보·검증 기록은 역사 보존용이며, 현재 지침과 충돌하면 현재 `AGENTS.md` 및 `DOCS/WORKFLOW_GUARDRAILS.md`가 우선한다.
