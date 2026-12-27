# LOCAL 관리자 시험 환경 (#1604 / #1603)

앱 소스를 고치지 않고 Vite + Firebase Emulator 로 띄우는 격리 환경. 유료 자원·운영 로그인·운영 데이터 없음.
정식 build/배포에는 쓰이지 않는다.

## 실행

필요: Node, Java 21 (`JAVA_HOME`), firebase CLI.

```bash
npm install --no-package-lock
node qa/local-admin-sandbox/start.mjs                              # PC 전용: http://localhost:5199/explore
SANDBOX_LAN=192.168.0.10 node qa/local-admin-sandbox/start.mjs     # 같은 Wi-Fi 모바일 (IP 는 이 PC 의 사설 주소)
```

PowerShell 은 `$env:SANDBOX_LAN='192.168.0.10'; node qa/local-admin-sandbox/start.mjs`. 종료는 Ctrl+C.
PC 전용으로 돌아갈 때는 `Remove-Item Env:SANDBOX_LAN`.

### 같은 Wi-Fi 모바일 시험

1. `ipconfig` 로 휴대폰과 같은 공유기에 연결된 어댑터의 IPv4 를 확인해 `SANDBOX_LAN` 에 넣는다.
   `SANDBOX_LAN=1` 은 후보가 정확히 하나일 때만 열고, 여럿이면 후보 목록을 출력하고 끝난다.
2. 콘솔의 `http://<IP>:5199/explore?sandbox_key=<키>` 를 **그대로** 휴대폰 브라우저에서 연다(PC 도 LAN 모드에서는 이 주소를 쓴다).
   키는 실행마다 새로 만들어지고, 처음 열면 cookie 로 저장된 뒤 주소에서 사라진다. 키를 문서·PR에 남기지 않는다.
3. 접속이 안 되면: 휴대폰이 게스트 Wi-Fi·LTE 가 아닌지, 공유기의 단말 격리(AP isolation), PC 방화벽을 확인한다.
   이 스크립트는 방화벽을 바꾸지 않는다. 허용이 필요하면 `node.exe` 의 TCP 5199 인바운드를 "개인" 프로필·로컬 서브넷으로만
   담당자가 직접 판단해 추가한다(시험 후 삭제).

LAN 구간은 암호화되지 않은 HTTP 다. 신뢰하는 네트워크에서만 쓰고 시험이 끝나면 바로 종료한다.
HTTP LAN 주소는 비보안 컨텍스트라 **Suno 플레이어가 재생되지 않는다**(`crypto.subtle` 없음). 휴대폰 재생 시험은 아래 HTTPS 를 쓴다.

### HTTPS 휴대폰 시험 (mkcert)

`SANDBOX_HTTPS_CERTS` 를 줄 때만 켜진다. 모든 포트가 1000 올라가 앱 `6199`, CA 전달 `6200` 이 되고,
PC 의 `http://localhost:5199` 서버와 함께 띄울 수 있다(같은 폴더에서 두 개를 띄우지 말고 실행 사본을 나눈다).

인증서 만들기(PowerShell, 저장소 **밖** 폴더). `mkcert` 는 공식 배포 실행 파일을 로컬 도구 폴더에 두면 된다.
**`mkcert -install` 은 실행하지 않는다**(PC 신뢰 저장소를 바꾼다).

```powershell
$certs = "$env:LOCALAPPDATA\sd-lan-sandbox\certs"; New-Item -ItemType Directory -Force "$certs\ca"
$env:CAROOT = "$certs\ca"
mkcert -cert-file "$certs\server.pem" -key-file "$certs\server.key" <PC 사설 IP> localhost 127.0.0.1
Copy-Item "$certs\ca\rootCA.pem" "$certs\ca.pem"
Remove-Item "$certs\ca\rootCA-key.pem"   # CA 개인키 폐기: 휴대폰에 설치한 CA 로 다른 인증서를 만들 수 없게 한다
$env:SANDBOX_HTTPS_CERTS = $certs; $env:SANDBOX_LAN = '<PC 사설 IP>'
node qa/local-admin-sandbox/start.mjs
```

CA 개인키를 지우므로 PC IP 가 바뀌거나 만료되면 `$certs` 를 지우고 새로 만든 뒤 휴대폰 CA 도 교체한다.
`server.key` 는 복사·전송·커밋하지 않는다. 휴대폰에는 `ca.pem`(공개 인증서)만 보낸다.

휴대폰 설치: 콘솔의 `CA 공개 인증서` 주소를 휴대폰에서 연다(평문 HTTP 이므로 **설치 전에 지문 대조**).
USB 케이블·근거리 공유로 `ca.pem` 을 `.crt` 이름으로 옮겨도 된다.

- iPhone·iPad(Safari): 내려받기 허용 → 설정 > 일반 > VPN 및 기기 관리 > 내려받은 프로파일 > 세부사항에서 SHA-256 지문 대조 → 설치 →
  설정 > 일반 > 정보 > **인증서 신뢰 설정** 에서 해당 `mkcert …` 켜기.
  **제거:** 같은 신뢰 설정 끄기 → VPN 및 기기 관리 > 프로파일 제거.
- Android(메뉴 이름은 제조사마다 다름): 설정에서 "CA 인증서" 검색 > 인증서 설치 > CA 인증서 > 내려받은 파일 →
  신뢰할 수 있는 자격 증명 > **사용자** 탭에서 SHA-256 지문 대조(다르면 즉시 삭제).
  **제거:** 신뢰할 수 있는 자격 증명 > 사용자 > 해당 항목 > 삭제. Chrome 이 아닌 일부 앱·브라우저(Firefox 등)는 사용자 CA 를 쓰지 않을 수 있다.

그다음 콘솔의 `https://…?sandbox_key=…` 주소를 연다. **인증서 경고가 뜨면 무시하고 진행하지 말고** 설치·지문·IP 를 다시 확인한다.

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
| Auth·Firestore·RTDB | Emulator 는 127.0.0.1 만. 앱 서버의 `gate.mjs` 가 검사해 전달한다. 규칙 파일은 저장소의 것 |
| Storage | 앱 클라이언트가 import 하지 않음 |
| Functions·Cloudflare Worker | 실행하지 않음. `mockBackend.ts` 가 합성 응답, 쓰기는 전부 503 |
| Remote Config·App Check | 비활성 shim. flag 는 조작 막대가 직접 주입 |
| 그 밖의 외부 요청 | `guard.js` 가 fetch·XHR·WebSocket·beacon 차단/우회, CSP `connect-src 'self'`, 외부 프레임은 `https://suno.com` 만 |
| 자격증명 | CLI 설정 폴더를 빈 임시 폴더로, `GOOGLE_*`·`FIREBASE_*`·`VITE_*` 제거, `.env*` 미사용 |
| CLI 외부 요청 | MOTD(임시 설정에 확인 시각을 미리 기록)·업데이트 확인(`NO_UPDATE_NOTIFIER`)·사용 통계 끔. 남는 HTTP(S) 요청은 닫힌 `127.0.0.1:9` proxy 로 보내 실패시킨다 |

사용자가 직접 누르는 링크 이동(원본 열기 등)은 막지 않는다.

외부 연결에 대한 정확한 범위: 위 조치는 CLI 의 알려진 요청을 끄고 proxy 설정을 따르는 요청을 실패시키는 것이지, OS 수준의
외부 통신 차단이 아니다("서버 프로세스 외부 연결 0"을 보장하지 않는다). Emulator jar 가 없는 PC 의 첫 실행은 jar 내려받기가
필요해 실패하므로, `firebase setup:emulators:firestore`·`database` 를 따로 실행한다. 휴대폰·PC 브라우저는 Suno 플레이어를 열면 `suno.com` 에 직접 접속한다.

## LAN 접근 제한 (`lanAddress.mjs`, `gate.mjs`)

- HTTPS 모드: HTTP/1.1 + TLS 1.2 이상, cookie 는 `__Host-` + `Secure`, `Origin` 은 `https` 만. CA 전달 서버는 같은 subnet·Host·별도 키로 공개 인증서 한 장만 준다.
- 바인딩: 연결된 **물리** 어댑터의 사설 IPv4 하나만(`0.0.0.0` 없음, VPN·Tailscale·가상 어댑터 제외). 선택·바인딩이 어긋나면 종료.
- 접속: 같은 subnet + 실행별 접속 키 + `Host`/`Origin` 일치. Emulator 포트가 LAN 에서 열려 있으면 종료.
- 파일: 기본 거부. `src/`·`node_modules/`·`public/`·sandbox 클라이언트 파일만. dotfile·`.env`·`.git`·저장소 루트 파일은 403.
  `..`·인코딩된 점/구분자·백슬래시가 든 경로는 mock·Emulator 경로를 포함해 모두 403. RTDB 는 앱 namespace 로 고정.
- 규칙 우회: 관문이 Auth Emulator 로부터 받아 전달한 토큰만 통과(`Bearer owner`·위조 토큰 거부). Auth 는 합성 계정 비밀번호
  로그인·조회·토큰 갱신만, Emulator 관리 경로와 RTDB long-polling 은 차단.
- Vite HMR websocket 도 차단하므로 콘솔의 `[vite] failed to connect to websocket` 는 정상이다.
- 접속 키를 가진 사람은 합성 계정으로 로그인해 합성 데이터를 규칙 범위 안에서 바꿀 수 있다.

## 검증하지 않는 것

운영 권한·운영 규칙 배포 상태, 비용, Remote Config 게시·전파, 실제 Worker 의 삭제/비공개 판정과 캐시 전파,
Google 로그인, 실제 휴대폰·iOS Safari.
