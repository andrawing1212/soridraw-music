# #1604 soridraw-media 읽기 전용 확인

workflow `Media Worker suno-share readonly check (#1604)` · 스크립트 `scripts/media-worker-suno-share-readonly-check.mjs`
병합과 실행은 각각 별도 승인이 필요합니다.

## 실행 조건
`workflow_dispatch` 전용, `main` 만, environment `production-media-worker` 의 사람 승인, 기존 secret `CLOUDFLARE_MEDIA_WORKER_TOKEN`.
Re-run 은 거부합니다. 새 dispatch 는 코드로 막지 않으므로 **승인 1건당 dispatch 1회**만 합니다.

## 조회 (Cloudflare GET, 순서대로 각 1회)
`/accounts/{account_id}/workers/` 아래:
1. `scripts/soridraw-media/deployments` — `OLD` `8d75386b…` 단일 100%, 후보 비활성
2. `scripts/soridraw-media/versions` — 후보 `014c0c06…` 가 최신(첫 항목이며 `number` 최대)
3. `workers/soridraw-media/versions/014c0c06…?include=modules` — SHA `775f90be…`
4. `workers/soridraw-media/versions/8d75386b…?include=modules` — SHA `8f1032cb…`
5. `scripts/soridraw-media/versions/014c0c06…` — binding·runtime
6. `scripts/soridraw-media/settings` — binding·runtime·annotations

불일치·미확인·HTTP 오류는 그 자리에서 중단하며 남은 조회도 하지 않습니다(`READONLY_CHECK=STOP calls=N`).
GET 이 아닌 메서드, 목록 밖 URL, 순서·횟수 위반은 네트워크에 닿기 전에 차단합니다.
2번 버전 목록 API 는 공식 문서에 deprecated 로 표시되어 있고, "첫 항목이 최신" 문구를 근거로 1페이지만 읽습니다(2026-12-28 확인).

## 출력
annotations 키 이름, `workers/message`·`workers/tag`·`workers/triggered_by` 값(비밀·URL·이메일·긴 토큰형 문자열 제거),
binding 이름·타입, compatibility date/flags, 모듈 SHA, 판정만. binding 값·모듈 원문·응답 원문·작성자 정보는 출력하지 않습니다.
버전 응답의 flags 생략은 6번 settings 가 `[]` 를 명시해야 최종 PASS 입니다.
6번까지 가지 못하면 그 뒤의 annotations 는 확인되지 않습니다.

## 검사
`node --test test/sunoShareReadonlyCheck.test.mjs` (대역만, 외부 호출 0)

## 미검증
실제 Cloudflare 응답 형식과 토큰 읽기 권한. 형식이 다르면 중단합니다.
