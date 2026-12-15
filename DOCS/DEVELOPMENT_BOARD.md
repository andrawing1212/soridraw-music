# SORIDRAW 개발 보드 — 4개 창구
디렉터 확정: 2026-12-15 KST [#1575](https://github.com/andrawing1212/soridraw-music/issues/1575#issuecomment-7727869192). 최신 실제 상태는 관련 PR/Issue와 [CURRENT_RELEASE_STATE](CURRENT_RELEASE_STATE.md), 운영은 [CHAT_AGENT_GUIDE](CHAT_AGENT_GUIDE.md) 참조.

| 상시 개발방 | 기존 역할 통합 | 현재 목표 / 작업 위치 |
|---|---|---|
| GPT LEAD | LEAD-1 | 직접 개발·공동 총괄·통합·main/배포/복구 단일 실행 조율. #1575 및 제품 PR |
| GPT EXPLORE | LEAD-2, EXPLORE, SERVER-1/2 | 좋아요·팔로우 실제 서버 저장·종료 저장·동기화·비용·서버 원본. #1592 / #1604 |
| GPT APP | LEAD-3, LIBRARY, NOTE, STUDIO | 활성 PREVIEW 잔여 기능 이식·UI·Studio·Library·Note. #1601~1603 및 제품 PR |
| Claude 오케스트레이터 | Claude LEAD 및 기존 팀 | 동등 공동 총괄·독립 구현·로컬 실행·교차 검토. #1575 / 관련 PR/Issue |

REVIEW-1/2는 전용방으로 운영하지 않는다. 필수 독립 검토는 구현에 참여하지 않은 GPT/Claude/Codex/Claude Code 중 가용 담당에게 배정한다. Codex·Claude Code는 작업별 실행 수단이며 팀 수에 포함하지 않는다.

## 현재 이어갈 작업
- EXPLORE/Claude: 디렉터 실사용 관찰(리얼타임 작동·서버 저장 의심) [#1604](https://github.com/andrawing1212/soridraw-music/issues/1604#issuecomment-7727764054), PREVIEW Stage413 즉시 종료 저장 이식 [#7727721501](https://github.com/andrawing1212/soridraw-music/issues/1604#issuecomment-7727721501), 서버 권위 호환 [#1592](https://github.com/andrawing1212/soridraw-music/issues/1592#issuecomment-7727764599). Claude #1905 기존 소유권/진행 유지. APP425 및 466 실제 배포 PASS 재사용. 실제 저장·기기·W1~W2/30초/2분 미검증.
- APP: #1756/#1681 NOTE 후보·HOLD 및 기존 소유권 보존, #1602 APP423 Library·#1603 기존 PASS 재사용. 독립 잔여 활성 기능만 구현; 서버 의존성과 OFF 실험은 기존 HOLD 유지.
- LEAD: 정확한 준비 후보 통합·배포, 다른 방이 막혀도 독립 개발. 현재 운영 Worker 활성화 승인 소진, 재실행 금지.

## 재개
최초 또는 역할 변경: SORIDRAW LEAD 역할 이어가기. / SORIDRAW EXPLORE 역할 이어가기. / SORIDRAW APP 역할 이어가기. / 기존 Claude 오케스트레이터에서 진행해.
이후 진행해 또는 계속진행으로 실제 미완료 업무를 수행한다. 옛 역할 이름으로 재개하면 해당 통합 역할에 연결하되 기존 작업·브랜치·실행 담당은 종료/인계 전 보존한다. 별도 상시 REVIEW방 생성은 하지 않는다. 기존 작업의 상태를 완료/종료로 임의 변경하지 않는다.
[이전 보드 보존](https://github.com/andrawing1212/soridraw-music/blob/2c325ae523e764ad71a680860f9e4eb9e2531521/DOCS/DEVELOPMENT_BOARD.md). 팀 통합은 채팅/로컬 프로세스를 자동 종료·시작하지 않는다.
