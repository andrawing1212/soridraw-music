# LOCAL 관리자 시험 환경 (#1604 / #1603)

앱 소스를 고치지 않고 Vite + Firebase Emulator 로 띄우는 격리 환경. 유료 자원·운영 로그인·운영 데이터 없음.
정식 build/배포에는 쓰이지 않는다.

## 실행

필요: Node, Java 21 (`JAVA_HOME`), firebase CLI.

```bash
npm install --no-package-lock
node qa/local-admin-sandbox/start.mjs                  # PC 전용: http://localhost:5199/explore
SANDBOX_LAN=1 node qa/local-admin-sandbox/start.mjs    # 같은 Wi-Fi 모바일: 출력되는 http://<PC IP>:5199/explore
```

PowerShell 은 `$env:SANDBOX_LAN='1'; node qa/local-admin-sandbox/start.mjs`. 종료는 Ctrl+C.

실제 재생을 들으려면 본인의 공개·링크 공개 곡 주소를 실행할 때만 넘긴다(저장소·PR에 남기지 않는다):
`SANDBOX_SUNO_URL=https://suno.com/song/<id>` → `합성 곡 1` 에 연결. 없으면 플레이어에 "곡 없음"이 표시된다.

## 시험 순서

화면 왼쪽 위 `LOCAL 격리` 막대를 연다.

1. `flag admin` → `계정 관리자` → 곡 카드를 누르면 플레이어와 `TEST · NEW` 배지.
2. `계정 일반` → 플레이어 없음("Suno에서 열기"). `flag member` 면 플레이어는 있고 배지는 없음.
3. `flag off` → 열린 플레이어가 닫히고 기존 새 창 동작으로 복구.
4. `곡2 비공개/삭제` → 저장 값을 지우고 새로고침한다. 다시 로그인하면 곡2 카드가 없다.

**관리자 화면이 잠기면** `초기화` 후 `계정 관리자`. 앱의 현재 관리자 확인 방식(`passive`)은 저장된 프로필이 있으면
새로고침·재로그인 뒤 `admin` 상태 화면을 최대 24시간 잠근다(`src/lib/adminRoleVerification.ts`).

계정(합성): `admin@local.test`, `user@local.test` (Emulator 안에서만 존재, 종료하면 사라짐).

## 격리 방식

| 대상 | 처리 |
|---|---|
| Firebase 설정 | `firebase/*` 를 `shims/` 로 바꿔 `demo-soridraw-local` 가상 설정 강제. shim 없는 `firebase/*` import 는 실패 |
| 운영 식별자 | 제공되는 `src/` 코드에서 project ID·API key·sender/app ID·reCAPTCHA key 치환 |
| Auth·Firestore·RTDB | Emulator(127.0.0.1) + 같은 origin Vite proxy. 규칙 파일은 저장소의 것 |
| Storage | 앱 클라이언트가 import 하지 않음 |
| Functions·Cloudflare Worker | 실행하지 않음. `mockBackend.ts` 가 합성 응답, 쓰기는 전부 503 |
| Remote Config·App Check | 비활성 shim. flag 는 조작 막대가 직접 주입 |
| 그 밖의 외부 요청 | `guard.js` 가 fetch·XHR·WebSocket·beacon 차단/우회, CSP `connect-src 'self'`, 외부 프레임은 `https://suno.com` 만 |
| 자격증명 | CLI 설정 폴더를 빈 임시 폴더로, `GOOGLE_*`·`FIREBASE_*`·`VITE_*` 제거, `.env*` 미사용 |

사용자가 직접 누르는 링크 이동(원본 열기 등)은 막지 않는다.

## 검증하지 않는 것

운영 권한·운영 규칙 배포 상태, 비용, Remote Config 게시·전파, 실제 Worker 의 삭제/비공개 판정과 캐시 전파,
Google 로그인, 실제 휴대폰·iOS Safari.
