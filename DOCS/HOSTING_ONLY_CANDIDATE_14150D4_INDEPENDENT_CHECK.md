# main `14150d4` Hosting-only 후보 독립 확인

**확인일:** 2026-12-06 UTC  
**확인 기준:** GitHub `origin/main` 및 정식 릴리스 태그를 fetch한 뒤 commit tree를 읽기 전용으로 비교  
**판정:** **PASS — 앱 코드 변경은 1개 파일의 안내 문구 1줄이며 Hosting-only 후보이다.**

## 고정 기준

- 다음 후보: `14150d41670d39057f56446ad2d4c51a59159594`
- 현재 정식 릴리스 태그: `soridraw-production-b78ce04`
- 현재 정식 릴리스 commit: `b78ce04d4ab04f696ad157a89743c58d41d1b156`
- `origin/main`은 확인 시점에 다음 후보와 정확히 일치한다.
- 정식 릴리스 commit은 다음 후보의 조상이다.

## tree 비교 결과

두 commit 사이의 변경은 아래 한 파일뿐이다.

| 파일 | 추가 | 삭제 | 내용 |
|---|---:|---:|---|
| `src/components/music/LyricLanguageAddCard.tsx` | 1 | 0 | 생성 버튼을 누르는 순간을 기준으로 선택이 확정된다는 안내 문구 |

따라서 Functions, Firestore Rules/index, RTDB Rules, Cloudflare Worker, DB/migration,
Firebase 배포 설정, IAM/권한 및 사용자 데이터 경로의 변경은 이 후보 차이에 포함되지 않는다.
이 판정은 소스 범위에 대한 것으로, Hosting 패키지의 SHA-256 및 실제 배포 승인을 대신하지 않는다.

## 재사용한 검증과 실행하지 않은 작업

- 이 안내 문구는 PR #1573의 Node 20.20.2 lint/build/parity 8/8 및 독립 리뷰 PASS 범위이므로 동일 검사를 반복하지 않았다.
- TEST 또는 PRODUCTION 배포, 로그인, Firestore/RTDB 쓰기, Functions/Rules/Worker/DB 변경을 실행하지 않았다.
- 직전의 폐기된 `d2b3d010` 대 `dcb4671` 비교 결과나 로컬에만 있었다고 보고된 `ec6e080`을 후보 근거로 사용하지 않았다.
- 실제 배포 전에는 별도로 준비되는 정확한 `14150d4` Hosting 아티팩트 SHA-256과 `b78ce04` 롤백 절차를 확인해야 한다.

## 읽기 전용 확인 명령

```bash
git fetch origin main tag soridraw-production-b78ce04
git rev-parse origin/main
git rev-parse 'soridraw-production-b78ce04^{}'
git merge-base --is-ancestor \
  b78ce04d4ab04f696ad157a89743c58d41d1b156 \
  14150d41670d39057f56446ad2d4c51a59159594
git diff --name-status \
  b78ce04d4ab04f696ad157a89743c58d41d1b156 \
  14150d41670d39057f56446ad2d4c51a59159594
git diff --numstat \
  b78ce04d4ab04f696ad157a89743c58d41d1b156 \
  14150d41670d39057f56446ad2d4c51a59159594
```

## 남은 경계

이 문서는 후보의 Git tree 범위만 독립 확인한다. 아티팩트 생성, 두 정식 호스트 배포,
배포 후 파일 일치 및 실제 화면 확인은 아직 수행하지 않았으며, 디렉터의 정확한 후보 승인과
기존 수동 배포·복구 절차를 따라야 한다.
