# SORIDRAW — Claude Code

오케스트레이터 총괄 역할일 때만 ORCHESTRATOR.md를 적용하고 아래 개발자 지침 대신 그 지침을 따른다. 일반 개발은 담당 작업에 집중하며 전체 보드·릴리스 이력·채팅방 지침을 읽지 않는다.

1. 담당 목표·관련 PR/Issue 최신 인계만 확인. 지정 SHA·브랜치의 독립 worktree에서 작업(신규는 origin/main). 다른 담당 파일 수정 금지.
2. 필요한 코드만 읽고 자율적으로 구현→필수 검사→오류 수정→완료. PREVIEW 정상 구현·기존 정상 구조·유효 PASS 재사용. 기능 단위 클라이언트/서버 책임, 필요한 독립 검토만 교차 담당. 전체 이력/저장소 분석·반복 검사·보고·불필요한 재설계 금지.
3. 기능·원본 데이터·보안·동기화·비용 보호. 전체 스캔/rebuild·migration 금지. D1 W1~W2(정확한 기존 승인 예외만), Explore 30초 저장/타계정 2분, Music Note 60초, Studio 즉시 하트 동기화/30초 최종 저장 유지.
4. 작업 브랜치/PR로 반환. main/preview/production 직접 push·force-push 금지. 서버·Rules·IAM·공유 데이터 변경 및 운영 배포는 별도 정확 승인 필요. TEST 격리 확인 전 쓰기 금지. 운영 작업만 DOCS/ENVIRONMENT_OPERATING_POLICY.md 참조.
5. 변경 기능에 해당할 때만 .agents/skills/의 관련 SKILL.md·보호 기준 참조(like sync, studio split, song save, folder sync). 비용 변경은 관련 비용 체크리스트 확인.
6. 관련 PR/Issue에 한국어로 결과·SHA·필수 검사 PASS/FAIL·남은 문제·배포 여부만 기록. 자기 구현은 독립 검토가 아니다. 실제 차단만 보고.

후속 명령: 계속진행 | 완료
