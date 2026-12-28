# #1604 soridraw-media 읽기 전용 확인

workflow `Media Worker suno-share readonly check (#1604)` · 스크립트 `scripts/media-worker-suno-share-readonly-check.mjs`
병합과 실행은 각각 별도 승인이 필요합니다.

## 실행 조건
`workflow_dispatch` 전용, `main` 만, environment `production-media-worker` 의 사람 승인, 기존 secret `CLOUDFLARE_MEDIA_WORKER_TOKEN`.
Re-run 은 거부합니다. 새 dispatch 는 코드로 막지 않으므로 **승인 1건당 dispatch 1회**만 합니다.

## 조회 (Cloudflare GET, 순서대로 각 1회)
`/accounts/{account_id}/workers/` 아래:
1. `scripts/soridraw-media/deployments` — `OLD` `8d75386b…` 단일 100%, 후보 비활성
2. `scripts/soridraw-media/versions` — 후보 `014c0c06…` 가 최신(첫 항목이고 나머지 번호는 모두 더 작음, 동률 중단)
3. `workers/soridraw-media/versions/014c0c06…?include=modules` — SHA `775f90be…`
4. `workers/soridraw-media/versions/8d75386b…?include=modules` — SHA `8f1032cb…`
5. `scripts/soridraw-media/versions/014c0c06…` — binding·runtime
6. `scripts/soridraw-media/settings` — binding·runtime·annotations

불일치·미확인·HTTP 오류는 그 자리에서 중단하며 남은 조회도 하지 않습니다(`READONLY_CHECK=STOP calls=N`).
GET 이 아닌 메서드, 목록 밖 URL, 순서·횟수 위반은 네트워크에 닿기 전에 차단합니다.
2번 버전 목록 API 는 공식 문서에 deprecated 로 표시되어 있고, "첫 항목이 최신" 문구를 근거로 1페이지만 읽습니다(2026-12-28 확인).

## 판정 (첫 오류에서 중단, `#2361` 재사용 경로와 같은 기준)
- 모든 annotations: 객체(또는 생략)이며 세 키는 문자열.
- 후보 응답(3·5번): 세 키 밖 없음, 명시된 `workers/message` 는 승인 업로드 문구. 3번은 `annotations` 필수. 두 응답에 모두 있는 값이 다르면 중단(한쪽 생략은 허용)하고, 명시된 키를 합친 결과에 `workers/message` 가 있어야 함.
- 4번 OLD 에 승인 업로드 문구가 있으면 귀속 불명확으로 중단(5·6번 조회 없음).
- 3번에 `number`·`bindings` 가 있으면 버전 목록·매니페스트와 모순되지 않아야 함.
- `COLLECTION=COMPLETE` 는 6건 수집 성공일 뿐입니다. settings 의 세 값이 3번 모듈 응답 원본과 두 후보 응답을 합친 값 모두와 같고 모르는 키가 없을 때만 `REUSE_ELIGIBLE=YES` 와 `READONLY_CHECK=PASS`, 그 밖에는 근거를 남기고 실패합니다.

## 출력
annotations 키 이름, `workers/message`·`workers/tag`·`workers/triggered_by` 값(비밀·URL·이메일·긴 토큰형 문자열 제거),
binding 이름·타입, compatibility date/flags, 모듈 SHA, 판정만. binding 값·모듈 원문·응답 원문·작성자 정보는 출력하지 않습니다.
버전 응답의 flags 생략은 6번 settings 가 `[]` 를 명시해야 최종 PASS 입니다.
6번까지 가지 못하면 그 뒤의 annotations 는 확인되지 않습니다.

## 검사
`node --test test/sunoShareReadonlyCheck.test.mjs` (대역만, 외부 호출 0)

## 미검증
실제 Cloudflare 응답 형식과 토큰 읽기 권한. 형식이 다르면 중단합니다.
