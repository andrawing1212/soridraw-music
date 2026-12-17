# Gemini 감사 세션 종료(terminal) 보장 — 재현 결과와 설계안 (비구현)

- 기준: origin/main `3839edfab`, 브랜치 `qa/gemini-audit-terminal-repro-20261218`
- 근거: #1603 GPT LEAD 인계(7819367288), APP449 배포 기록(7819541643)
- 재현 테스트: `test/geminiAuditTerminalRepro.test.mjs` (`node --test`, 7건 PASS)
- 이 문서·테스트는 제품 파일을 수정하지 않는다. 실제 수정은 App.tsx·geminiService.ts 소유자(GPT APP)가 한다.
- 테스트 방식: 실제 `geminiAuditLog.ts`·`geminiAuditSessionDisplayState.ts`와, `App.tsx`의 `runWithTimeout`, `geminiService.ts`의 `translateTitleAndLyrics`·`translateKoreanTitleToEnglish`·`generateSong` 선두를 **소스 텍스트 그대로 추출**해 모의 localStorage/모의 fetch(영구 pending) 위에서 실행. 실제 Gemini·Firebase·네트워크 호출 없음.

## 1. 재현 결과

| # | 경로 | 결과 | 테스트 |
|---|------|------|--------|
| 1-A | `runWithTimeout`(App.tsx L16584)은 `Promise.race`+`clearTimeout`만 하고 내부 작업을 취소하지 않음. 내부 fetch가 영구 pending이면 UI는 타임아웃으로 끝나도 세션은 영원히 `running` | 재현됨 | 경로1-A |
| 1-B | 내부 작업이 **늦게라도 settle되면** 기존 코드도 terminal(success)을 기록함. 문제는 "settle 전까지 running"이고, UI는 실패인데 감사는 success로 남는 불일치 | 재현됨(정상 동작 확인) | 경로1-B |
| 1-C | 늦은 실패도 failed로 기록됨 | 재현됨(정상) | 경로1-C |
| 2-A | `generateSong`(L35903): `startGeminiAuditSession`→`beginGeminiGenerationRequestBudget`→`normalizeArgs`가 outer `try` 밖. `normalizeArgs` 동기 throw 시 finish 미호출 → `running` 잔류, 요청 예산 Map(`geminiGenerationRequestBudgets`)도 `finally`(endBudget)에 못 가 누수 | 재현됨 | 경로2 |
| 2-B | `translateKoreanTitleToEnglish`(L37895): `getAuditedAI`가 try 밖. 미로그인 시 `getAI()`가 '로그인이 필요합니다' throw → `running` 잔류 | 재현됨(신규 발견) | 경로2-b |
| 2-C | 같은 패턴 정적 스캔: 시작~try 사이에 코드가 있는 지점 3곳 — `언어 혼합 필수 재작성`(gap 201줄), `곡 생성`(9), `한국어 제목 영어 변환`(11). 나머지 4곳(L947·37950·38194·38268)은 시작 직후 try로 안전 | 재현됨(정적) | 경로2-c |
| 3 | 페이지 이탈(새로고침·탭 종료·절전): 감사/Gemini 서비스에 `pagehide`/`beforeunload`/`visibilitychange` 처리 없음. 이미 기록된 호출(3.8 FAIL 1.6초)을 가진 부모가 `running`으로 영구 보존됨. APP449는 5분 후 '미확인' 표시만 함 | 재현됨 | 경로3 |

`언어 혼합 필수 재작성`은 시작~try 사이 201줄(payload 생성·측정)에서 throw하면 자식 세션이 running으로 남고, 자식 호출이 부모에 병합(`mergeGeminiAuditSessionIntoParent`는 finally 안)되지 않아 **부모와 별개의 running 세션이 하나 더** 생긴다(정적 근거, 동적 재현은 제품 파일 모의 비용이 커서 생략).

## 2. 영상 사례(부모 '곡 생성' running + 자식 3.8 호출 1.6초 FAIL) 설명 후보 — 가능성 등급

핵심 관찰: 호출 행(3.8 FAIL)은 `recordGeminiServerAttempts`/`recordGeminiAuditCall`이 **프록시 HTTP 응답(또는 오류)이 돌아온 뒤에만** 기록된다(geminiProxyClient.ts L481 fetch 이후). 즉 "3.8이 1.6초에 실패했다"는 행이 있다는 것은 그 요청 자체는 settle됐다는 뜻이며, 부모가 running인 것은 **그 이후 단계에서** 종료가 안 된 것이다. 단정하지 않고 등급으로 표기한다.

1. **페이지 이탈·탭 절전·새로고침 (높음)** — 호출 행은 즉시 localStorage에 쌓이지만 terminal은 `generateSong` 끝에서만 기록. 이탈 처리 없음(경로3로 재현). 모바일/태블릿에서 가장 흔함.
2. **후속 단계의 영구 pending (중간)** — 3.8이 429/503으로 실패 → 서버 체인이 다음 모델로 진행하거나 앱이 후속 Gemini 단계(언어 혼합 재작성, 일본어 검수, 번역 fallback 등)로 넘어간 뒤 fetch/`response.json()`이 타임아웃 없이 멈춤. `proxy fetch`에 AbortSignal·타임아웃이 없음(경로3 단언). 1-A와 같은 원인.
3. **자식 세션 sync throw (중간~낮음)** — 언어 혼합 자식(gap 201줄) throw 시 자식은 별개 running으로 남고 부모는 오류를 받아 failed가 되므로 "부모 running"은 설명하지 못함. **자식 쪽 running** 사례라면 해당.
4. **다중 탭/저장 경합 (낮음)** — `finish`/`record`는 매번 localStorage를 읽고 `index<0`이면 조용히 return. 다른 탭의 `writeSessions` 마지막 승리, 쿼터 실패 후 volatile 모드 분기(`otherTabChangedAudit`), 80개 상한 trim으로 terminal 갱신이 유실될 수 있음. 재현은 하지 않았음.
5. **generateSong outer try 밖 throw (낮음)** — 경로2로 재현되나 `normalizeArgs`는 앱이 만든 객체를 받아 실제 throw 가능성은 낮다(방어적 결함).
6. 엔진 라우터(`runV1Engine`/`runV2Engine`)는 단순 통과 래퍼라 원인 후보에서 제외(코드 확인).

## 3. 종료 보장 설계안

원칙: **감사 기록은 관찰 전용**. 어떤 변경도 물리 Gemini 호출을 추가하거나, 재시도를 만들거나, 유효한 늦은 결과를 버리면 안 된다. 서버는 이미 호출을 진행했을 수 있으므로 "UI 타임아웃"을 "실패"로 단정하지 않는다.

### 3.1 상태 모델 (감사 로그 한정, 데이터 호환)
- `GeminiAuditSessionStatus`에 `'abandoned'` 추가, 별도 필드 `endReason?: 'ui_timeout' | 'page_left' | 'setup_error'`와 `lateResolution?: 'success' | 'failed'`.
- terminal은 **정확히 한 번 기록**하는 것이 원칙이되, `abandoned`는 "잠정 terminal"로 두어 늦게 도착한 실제 결과가 있으면 한 번 더 덮어쓸 수 있다(`finish`가 `abandoned → success|failed`만 허용, `success|failed → *`는 거부). 기존 localStorage 값(`running/success/failed`)과 하위 호환.
- 표시: `abandoned(ui_timeout)` = "UI 타임아웃(서버 진행 가능)", `abandoned(page_left)` = "페이지 이탈로 종료 미확인". APP449의 `unconfirmed`는 구형·비정상 잔류용 안전망으로 유지.

### 3.2 모든 시작 지점 try/finally 단일 terminal
- 공통 헬퍼(예: `withGeminiAuditSession(operation, fn)`)로 start~terminal을 감싼다. 시작 직후 필요한 모든 준비(`beginBudget`, `getAuditedAI`, `normalizeArgs`, 언어혼합 payload 생성)를 헬퍼 **내부** try 안으로 이동. `catch`에서 failed, `finally`에서 `endBudget`+부모 병합.
- 헬퍼 내부 `settled` 플래그로 중복 terminal 방지(성공 직후 후처리 throw로 failed 덮어쓰기 방지 — 현재 generateSong은 success 기록 후 throw 불가 구조라 안전하나 플래그가 구조적으로 보장).
- 대상(최소 변경점): geminiService.ts의 `언어 혼합 필수 재작성`(L33577), `곡 생성`(L35906), `한국어 제목 영어 변환`(L37895). 나머지 4곳은 이미 안전하되 헬퍼로 통일 가능(선택).

### 3.3 runWithTimeout 타임아웃 처리
- 취소는 하지 않는다(서버 호출은 이미 진행, 취소해도 비용은 소모됨). 대신 `runWithTimeout`에 선택 인자 `auditSessionLabel`/`onTimeout` 콜백을 두거나, 호출 지점에서 **세션 id를 얻는 방식**(`translateTitleAndLyrics` 등이 `{ promise, auditSessionId }`를 반환하거나 `onSessionStart(id)` 콜백 수신)으로 타임아웃 시 `markGeminiAuditSessionAbandoned(id, 'ui_timeout')`만 호출.
- 이후 내부 작업이 settle되면 기존 `finish`가 `abandoned → success|failed`로 승격(1-B/1-C 동작 유지). 늦은 유효 결과는 감사에 반영되고 UI 쪽 처리는 현행 그대로(이미 타임아웃 에러 표시) — **자동 재요청 금지**.
- 영구 pending 보호: `markAbandoned` 시점에 이미 terminal이면 no-op. 영구 pending이면 `abandoned(ui_timeout)`로 남아 running 잔류 문제가 사라진다.
- 선택 개선(별도 승인 필요): 프록시 fetch에 넉넉한 `AbortSignal.timeout`(예: 서버 maxDuration + 여유)을 넣어 영구 pending 자체를 제거. 단 abort는 서버 호출을 취소하지 못하므로 abort 후 결과는 버려지는 대신 비용은 이미 발생 → **유효 결과 폐기 위험**이 있어 이 설계의 기본안에서는 제외하고 별도 판단.

### 3.4 늦게 도착한 결과로 terminal 갱신
- 가능, 단방향 `abandoned → success|failed`만. `endedAt`은 최초 abandoned 시각과 실제 종료 시각을 모두 보존(`endedAt`=실제, `abandonedAt`=UI 타임아웃). 호출 행(`recordGeminiAuditCall`)은 abandoned 이후에도 계속 기록(비용 관측 유지).

### 3.5 페이지 이탈
- 전역 1곳(예: geminiAuditLog.ts 모듈 로드 시 1회)에 `pagehide`(+ `visibilitychange`=hidden 은 제외: 절전 후 복귀하면 계속 진행될 수 있음) 리스너를 두고, 이 탭이 소유한 `running` 세션 id 집합(모듈 메모리)을 `abandoned(page_left)`로 **동기적으로** 저장. localStorage 동기 쓰기는 pagehide에서 허용. fetch/네트워크 없음.
- 이탈 후 서버 결과는 이 탭이 사라지므로 도착하지 않음 → 문구는 "서버 진행 가능, 결과 미확인". 복귀(bfcache) 시 같은 탭이 살아 있고 내부 작업이 settle되면 3.4로 승격.
- 앱 시작 시 "이 탭이 소유하지 않는 running" 정리는 하지 않는다(다른 탭의 진행 중 세션을 오표시할 위험). APP449 `unconfirmed` 표시에 의존.

### 3.6 기존 W0/W1·비용 계약 영향
- 물리 Gemini 호출 수·재시도·모델 체인·서버 세션 가드(5회 상한)·요청 예산 변경 없음. 모든 변경은 클라이언트 감사 로그 상태/표시에 한정.
- Firestore/D1 쓰기 추가 없음(localStorage 전용) → W0/W1 영향 없음. 서버·Rules·Functions 변경 없음.
- `endBudget` finally 이동은 메모리 Map 누수만 해소(비용 상한 동작은 동일).

## 4. GPT APP에 넘길 최소 변경 지점

1. `src/services/geminiAuditLog.ts`(감사 모듈, 소유 확인 필요): 상태 `abandoned` + `endReason`, `markGeminiAuditSessionAbandoned`, `finish`의 `abandoned→terminal` 허용/`terminal→*` 거부, `pagehide` 1회 리스너.
2. `src/services/geminiAuditSessionDisplayState.ts`: `abandoned` 표시 상태·문구 2종(+테스트).
3. `src/services/geminiService.ts`:
   - `generateSong`(L35906): start 이후 `beginBudget`·`normalizeArgs`·route 계산을 outer `try` 안으로.
   - `언어 혼합 필수 재작성`(L33577): `getAuditedAI`~payload 생성(201줄)을 try 안으로(또는 헬퍼).
   - `translateKoreanTitleToEnglish`(L37895): `getAuditedAI`를 try 안으로.
   - `translateTitleAndLyrics`/`translateLyrics`/`regenerateLyricsOnly`: 세션 id를 호출자에게 알릴 수 있는 `onAuditSession?.(id)` 옵션(또는 반환 래퍼).
4. `src/App.tsx`: `runWithTimeout`(L16584) 호출 6곳(L15988, 17404, 17405, 17548, 17560, 17568)에 타임아웃 시 `markAbandoned(id,'ui_timeout')` 연결. 추가 호출·재시도 금지.
5. 테스트: 본 PR의 `test/geminiAuditTerminalRepro.test.mjs`를 수정 후 **기대값 반전**(running→abandoned/terminal, 2-C 목록 빈 배열)으로 전환.

## 5. 한계
- 실제 사용자 영상의 정확한 원인은 단정할 수 없다. 1순위(페이지 이탈)와 2순위(후속 단계 영구 pending)는 코드·재현으로 가능성이 확인되었으나, 해당 세션의 후속 호출 내역 없이는 구분 불가.
- 언어 혼합 자식 sync throw는 정적 근거만 있다.
- 실제 Gemini·브라우저·Firebase 미사용. 서버·배포·사용자 데이터 변경 없음.
