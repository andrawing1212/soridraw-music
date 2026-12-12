# SORIDRAW — 개발자 핵심 지침

**Claude Code·Codex 기본값: 담당 기능을 완성한다.** 총괄 업무·전체 현황 감사는 하지 않는다.

1. 작업 지시와 해당 PR/Issue의 최신 인계만 읽는다. 지정 SHA/브랜치를 확인하고 독립 worktree에서 시작한다(신규 작업은 최신 origin/main). 기존 소유 파일·다른 작업은 건드리지 않는다.
2. 필요한 코드만 파악 → 구현 → 영향 범위 검사 → 오류 수정 → 완료. 기존 정상 구조와 유효 PASS 재사용. 불필요한 질문, 전체 저장소 분석, 반복 빌드·보고·신규 관리 시스템 금지.
3. 기존 기능·데이터·보안·비용·동기화 보호. 전체 스캔/rebuild·migration 금지. D1 사용자 행동 W1~W2(정확한 기존 승인 예외만), Explore 30초 저장/타계정 2분, Music Note 60초 묶음 저장 및 Studio 즉시 하트 동기화/30초 최종 저장 유지.
4. main/preview/production 직접 push·force-push 금지. 작업 브랜치/PR로 반환. 서버·Rules·IAM·공유 데이터 변경 및 운영 배포는 별도 정확한 승인 없이는 금지. TEST 격리 확인 전 쓰기 금지. 관련 배포 작업만 `DOCS/ENVIRONMENT_OPERATING_POLICY.md` 확인.
5. 변경 기능에 해당할 때만 `.agents/skills/`의 관련 SKILL.md와 보호 기준을 읽는다: local-first-like-sync / studio-split-behavior / song-save-edit-sync-cost / music-note-library-folder-sync-cost. 비용 변경 시 해당 비용 체크리스트도 확인한다. 다른 문서·과거 로그는 필요한 부분만 읽는다.
6. 완료/차단 시 해당 PR/Issue에 한국어로 결과, SHA, 검사 PASS/FAIL, 남은 문제, 배포 여부를 짧게 기록한다. 실행하지 않은 것은 완료라고 하지 않는다. 자기 구현은 독립 검토가 아니다.

**역할 분기:** GPT·Claude LEAD/오케스트레이터 및 역할별 총괄 채팅만 `DOCS/LEAD_OPERATING_GUIDE.md` 참조. 일반 Claude Code·Codex 작업에는 그 관리 규칙을 적용하지 않는다. 기존 상세 규칙은 관련 예외·안전 근거가 필요할 때만 참조한다.

후속 명령: 계속진행 | 완료
