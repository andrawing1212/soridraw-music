# SORIDRAW — ECC 선별 도입 기준

- 상태: 도입 후보 PR
- 기준 브랜치: `main`
- 기준 SHA: `1320326f2d457f80de2451ee17042cffea6e62ba`
- 목적: ECC(Everything Claude Code)의 검증된 개발 워크플로만 SORIDRAW에 선별 적용한다.
- 범위: 개발 에이전트의 작업 방식과 프로젝트 지침만. 제품 코드·사용자 데이터·서버·배포 설정은 변경하지 않는다.

## 1. 도입 결론

ECC 전체 설치나 기본 동작을 SORIDRAW에 강제하지 않는다. Claude Code와 Codex는 각 도구의 공식 네이티브 플러그인 경로를 사용할 수 있고, GPT(ChatGPT)는 ECC 플러그인을 직접 설치하지 않는다. GPT는 이 저장소의 `AGENTS.md`와 이 문서의 공통 워크플로를 읽어 동일한 기준을 적용한다.

ECC는 개발 보조 도구이며 SORIDRAW의 최상위 운영 규칙을 대체하지 않는다. 충돌 시 우선순위는 다음과 같다.

1. 디렉터의 최신 명시 지시
2. `AGENTS.md`
3. `DOCS/ENVIRONMENT_OPERATING_POLICY.md`
4. `DOCS/CURRENT_RELEASE_STATE.md` 및 해당 작업의 승인 범위
5. 이 문서의 ECC 선별 워크플로
6. ECC 기본 권장사항

## 2. 채택할 기능

| ECC 기능 | SORIDRAW 적용 | 사용 기준 |
|---|---|---|
| Planner / Architect | 채택 | 신규·복잡한 작업에서만 범위, 의존성, 소유 파일, 위험, 완료 기준을 먼저 정리 |
| Search-first / Explorer | 채택 | 저장소 전체를 반복 탐색하지 않고 기존 코드·스킬·PASS를 먼저 찾은 뒤 좁혀 조사 |
| TypeScript / React 리뷰 | 채택 | 실제 변경된 TS/TSX와 직접 호출 경로만 검토 |
| Code Reviewer | 채택 | 구현자와 별도 맥락의 검토가 필요할 때 독립 검토 |
| Build Error Resolver | 채택 | 실제 실패한 검사·빌드 로그에 근거해 원인 수정까지 진행 |
| Security Reviewer / AgentShield | 제한 채택 | 설정·Hook·MCP·비밀정보 점검. `--fix`, `init`, 권한 자동 변경은 금지 |
| TDD workflow | 조건부 채택 | 신규 동작·재현 가능한 버그에는 최소 회귀 테스트 우선. 기존 PASS 재실행과 일괄 커버리지 목표 강제 금지 |
| Continuous Learning | 수동 채택 | 반복 확인된 해결책만 담당자 검토 후 프로젝트 Skill로 기록. 자동 학습 결과의 무검토 반영 금지 |
| E2E / Browser workflow | 조건부 채택 | 실제 사용자 흐름의 필요한 최소 시나리오에만 사용. TEST 자원 격리와 데이터 안전 조건을 먼저 확인 |

## 3. 채택하지 않을 기본 동작

- ECC의 `full` 프로필, 전체 에이전트·스킬·MCP를 일괄 활성화하지 않는다.
- 전역 사용자 설정을 변경하는 설치를 기본값으로 삼지 않는다. 가능하면 프로젝트 범위로 설치한다.
- 검토하지 않은 Hook의 자동 실행·자동 승인·엄격 모드를 켜지 않는다. Hook은 명령과 부작용을 먼저 읽고 최소 범위에서 승인한다.
- `--fix`, `init`, 자동 리팩터링, 자동 권한 변경, 자동 비밀정보 수정은 사용하지 않는다.
- ECC의 일반적인 TDD/coverage 숫자나 전체 테스트 실행을 SORIDRAW의 고정 합격선으로 가져오지 않는다.
- ECC 설치를 이유로 새 MCP 서버, 외부 SaaS, 브라우저 권한 또는 비밀정보 접근을 추가하지 않는다.
- 제품 런타임에 ECC 패키지나 에이전트 코드를 포함하지 않는다.

## 4. SORIDRAW 작업 흐름에 결합

1. 시작: 최신 `main`, 관련 PR, `AGENTS.md`, `DOCS/CURRENT_RELEASE_STATE.md`, `DOCS/NEXT_CODEX_TASK.md`를 확인한다. 기존 PASS와 보호 Skill을 재사용한다.
2. 계획: Planner는 신규/복잡 작업에만 사용한다. 변경 목적, 최소 파일, 데이터·비용·서버 영향, 금지 범위, 완료 기준을 명시한다.
3. 구현: Claude Code와 Codex는 별도 worktree/branch와 명확한 파일 소유권을 사용한다. 같은 파일을 동시에 수정하지 않는다.
4. 검증: 변경 영향이 있는 검사만 실행하고 실패하면 같은 작업 공간에서 수정한다. 최종 후보에서 필요한 TypeScript/Build/Test를 수행한다.
5. 검토: GPT 또는 별도 에이전트가 구현과 분리된 관점으로 diff, 데이터·비용·보안·회귀를 검토한다. 구현자가 자기 작업을 독립 감사 PASS로 보고하지 않는다.
6. 기록: PR/Issue에 한국어로 기준 SHA, 변경 파일, 검사 증거, 기존 PASS 재사용, 미완료 항목, 서버/배포 여부를 기록한다.
7. 배포: ECC는 배포 권한을 갖지 않는다. TEST·PRODUCTION·공유 서버 변경은 기존 환경 운영 정책과 디렉터 승인을 그대로 따른다.

## 5. 로컬 도구 설치 안내 — 수동 실행 필요

이 문서는 로컬 PC의 Claude Code/Codex를 원격으로 설치하거나 설정을 변경하지 않는다. 아래 명령은 로컬 개발자가 공식 ECC 저장소와 현재 도구 버전을 확인한 뒤 직접 실행한다.

### Claude Code

ECC 공식 README의 현재 권장 guided setup을 우선한다. 프로젝트 범위와 최소 Hook 프로필을 선택하고, 설치 전 변경 대상을 확인한다.

```powershell
npx ecc-universal@2.2.3 install --guided --harness claude --claude-scope project --claude-hooks minimal
```

설치 후 새 Claude Code 세션에서 플러그인 목록과 실제 skill 로딩을 확인한다. Claude 플러그인 설치와 전체 수동 설치를 중복 실행하지 않는다.

### Codex

Codex 0.146.0 이상에서 ECC의 네이티브 플러그인 경로를 사용한다.

```powershell
codex plugin marketplace add affaan-m/ECC
codex plugin add ecc@ecc
codex plugin list --json
```

Codex의 `/plugins`에서 플러그인 상태를, `/hooks`에서 각 Hook의 명령·권한·신뢰 여부를 별도로 확인한다. Hook은 검토 전 신뢰/활성화하지 않는다. 구형 managed sync와 네이티브 플러그인을 중복 설치하지 않는다.

### GPT / ChatGPT

GPT에는 ECC 플러그인 설치를 시도하지 않는다. GPT는 SORIDRAW 프로젝트의 `AGENTS.md`, 현재 상태 문서, 기능별 Skill 및 본 문서의 작업 절차를 공통 기준으로 사용한다. ECC의 Planner/Reviewer 개념은 분석·검토 절차로 활용하되, 실제 도구 실행이나 로컬 파일 접근이 가능한 것처럼 주장하지 않는다.

## 6. 도입 완료 판정

- [ ] 이 문서와 `AGENTS.md`가 ECC보다 우선하는 SORIDRAW 규칙을 명시한다.
- [ ] Claude Code/Codex 설치는 로컬 담당자가 직접 실행하고 실제 로딩을 확인한다.
- [ ] 불필요한 Hook, MCP, 자동 수정, 전역 설정 변경이 없다.
- [ ] 실제 SORIDRAW 작업 1건에서 계획·좁은 탐색·검토가 유용했는지 확인한다.
- [ ] 기존 PASS 재사용, 비용·데이터 보호, 한국어 인계, 디렉터 배포 승인 원칙이 유지된다.

GitHub 문서 반영은 로컬 플러그인 설치나 실제 런타임 로딩을 의미하지 않는다.
