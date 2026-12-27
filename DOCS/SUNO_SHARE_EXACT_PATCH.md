# #1604 운영 media Worker 정확 패치 후보 (검토용 · 배포 금지)

운영 `soridraw-media` 단일 모듈에 `GET /v1/suno-share/{code}` 만 삽입하는 후보입니다. **업로드·활성화 workflow 와 `.deploy` 트리거는 없습니다.** 배포에는 별도 PR·독립 검토·별도 승인이 필요합니다.

## 고정값
| 대상 | 바이트 | SHA-256 |
|---|---|---|
| `preview` `390aa307` 번들 | 114062 | `cf6c86115676cafdcc45a768fbe5fb447d09b9daf698654c8f60f55268c9f775` |
| + 다중 폴더 3필드 | 114131 | `e1fff3ade71001c94eea74eef44490dd4cf0b7131981065463ab9b511e118138` |
| + `titleRevision` (기록상 활성 `8d75386b`) | 114148 | `8f1032cb689926b351db713cb60d7f196c5db6b9f010bf050169fe78b9c7a322` |
| 입력 모듈 (#2354 `35676986a`) | 3588 | `79a4cb7106dd59e014e7637725dfae794cc6d08b0e60daac2c7078ab15df2d54` |
| **패치 결과** | **118586** | `775f90be00e89c45a279a23eb5d1da0cae69b5f36c0bdac265a9eb2e7ada2f93` |

이전 후보 `ffa3fa92…`(모듈 `8b814b6b3`)는 폐기합니다.

## 재현
조건: LF 추출, `wrangler@4.147.0`, `jose@6.2.18`. 저장소 루트의 Git Bash 에서 빈 작업 폴더 `W` 를 씁니다.

```sh
W=$(mktemp -d); mkdir -p "$W/src390" "$W/home"
git -c core.autocrlf=false archive 390aa307 cloudflare/media-worker | tar -x -C "$W/src390"
(cd "$W/src390/cloudflare/media-worker" && npm install --no-package-lock --no-save wrangler@4.147.0 jose@6.2.18)
node scripts/reconstruct-media-worker-suno-share-base.mjs "$W"
git show 35676986a:cloudflare/media-worker/src/sunoShareResolve.js > "$W/sunoShareResolve.js"
node scripts/media-worker-suno-share-exact-patch.mjs "$W/active-reconstructed.js" "$W/sunoShareResolve.js" "$W/patched.js"
node scripts/verify-media-worker-suno-share-exact-patch.mjs "$W/active-reconstructed.js" "$W/patched.js"
node --test test/sunoShareExactPatch.test.mjs
```

재현본은 검토용입니다. 실제 적용 시에는 재현본이 아니라 **운영에서 읽은 활성 모듈**을 입력해야 합니다.

## 차단 (미검증)
- 현재 운영 활성 버전·모듈 SHA·바인딩: 별도 승인된 읽기 경로가 없어 확인하지 않았습니다. 확인 전에는 적용할 수 없습니다.
- Cloudflare 실행 환경 동작, 실제 App Check 토큰, Cloudflare 출발 `suno.com` 307, 실기기.

## 적용을 승인받는 경우의 중단 조건
1. 활성 단일 버전 `8d75386b-83fa-4256-9335-347bcce99b2e`, 모듈 SHA `8f1032cb…` 가 아니면 중단
2. 업로드 버전 모듈 SHA 가 패치 결과와 다르거나 바인딩 이름·평문값·R2 대상이 다르면 활성화 금지
3. 활성화 후 `/health` 필드 동일, 비인증 Catalog 401, App Check 없는 `/v1/suno-share/x` 401, 실패 시 `8d75386b` 복원
- `main` 소스 재번들 배포 금지(활성 번들 대비 회귀).
