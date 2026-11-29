# APP738 automatic PREVIEW — immutable reusable controller candidate

- Actual initial PREVIEW release 1795980690083000 / version dda1c66ad9acde8a verified by #46301435014; director reports normal. #46302463422 completed success, journal idle 9ddfc845e593bf6d68811e1a388676127134bbc3, complete release/file/config receipt retained. No physical rollback or production deployment proof.
- Goal: routine PREVIEW build trigger -> verified data-only artifact -> trusted Hosting writer -> exact file/config/release checks and conditional owned rollback. No routine owner SHA, baseline or journal copy/paste. Preserve existing administrator permissions and non-atomic external writer caveat.
- New path defaults OFF. Existing one-shot authentication/coordination does not imply standing authorization. Require explicit director-approved operating rule: routine PREVIEW releases use only this controller; before manual/external PREVIEW release, disable automatic route and drain controller; no simultaneous writers; residual non-atomic race remains. Preserve existing administrator rights. No permission inventory or broad role change.
- Stable authentication: same exact repo/owner/ref/caller workflow/environment/runner conditions, additionally exact immutable reusable workflow ref and job_workflow_sha. Remove changing caller workflow_sha pin only for that reusable path after independent review and explicit approval. Never trust a mutable branch alone. Existing direct one-shot WIF condition stays untouched during source preparation; do not add general reusable-workflow trust or mint new keys.
- Implementation checkout must be a literal reviewed immutable commit embedded in the reusable workflow, not passed by caller; credential-free producer, pinned actions and static artifact provenance only. Current caller main and preview refs are checked before authentication and release. Repo variable APP738_AUTO_PREVIEW_COORDINATION is OFF unless exact standing policy is deliberately enabled. Existing branch protection/environment settings could not be read via connector (403/unsupported); must confirm protection before live cutover, not enumerate all permissions. No IAM, live Hosting, user data, TEST or PRODUCTION change in source preparation.
- Auto request derived from exact completed first-attempt PREVIEW build run, unique artifact metadata, current head, exact idle journal and current complete live digest matching last verified receipt. The established first-PREVIEW transaction handles stage/release, full reserved file parity, canonical release aliases, smoke and owned rollback. Preserve pending journal for uncertain outcomes; no timer unlock. Both public hosts are verified. No physical rollback drill until safe separate plan; no fabricated PASS.
- The first automatic live activation is a separate reviewed step; require standing policy, exact WIF condition, current idle receipt, no external deployment in flight and real proof. PRODUCTION remains hard HOLD and needs distinct exact approval and environment contract.

## Proposed exact trust cutover (NOT applied)
Immutable reusable workflow commit: `bba0c1bd8617fc42cda909857377abc0520e717b`; immutable implementation checkout: `9cca41852818f44b7cd1c3682ab180e82830c29b`. The called workflow has no arbitrary controller input; its pinned implementation may change only through another independent review and explicit trust repin. Ordinary PREVIEW/main changes do not require a trust repin. Existing direct writer remains under its current exact main SHA pin during preparation. On cutover, replace only the provider attribute condition with a reviewed reusable-path restriction; do not change IAM roles or administrator rights. Proposed automatic-only condition (confirm exact real OIDC claim values before applying):
```cel
assertion.repository == 'andrawing1212/soridraw-music' &&
assertion.repository_id == '1188157610' &&
assertion.repository_owner_id == '268937716' &&
assertion.ref == 'refs/heads/main' &&
assertion.workflow_ref == 'andrawing1212/soridraw-music/.github/workflows/app738-hosting-writer.yml@refs/heads/main' &&
assertion.job_workflow_ref == 'andrawing1212/soridraw-music/.github/workflows/app738-preview-auto-trusted.yml@bba0c1bd8617fc42cda909857377abc0520e717b' &&
assertion.job_workflow_sha == 'bba0c1bd8617fc42cda909857377abc0520e717b' &&
assertion.environment == 'hosting-writer' &&
assertion.runner_environment == 'github-hosted' &&
assertion.event_name == 'workflow_run'
```
Do not treat the old direct manual writer as a working fallback after replacing the provider condition. The trusted automatic workflow is PREVIEW only; historical direct modes retain their source gates but cannot mint a token under the automatic-only condition. If a pending journal requires reconciliation, disable auto, inspect the exact outcome and prepare a narrowly reviewed recovery path; no forced unlock or replay. Automatic route is OFF until repository variable APP738_AUTO_PREVIEW_COORDINATION is explicitly set to STANDING_PREVIEW_CONTROLLER_ONLY_ACCEPT_NONATOMIC_RACE. Standing operational consent and confirmed no external in-flight writers are required before enabling. A missing variable causes the historical automatic receiver's hard HOLD. No automatic activation by this PR.

## Independent audit #1500 — exact artifact archive verification
- Original candidate 6460eb2c was rejected: name-based download and warning-only digest validation. Replace only the automatic route with authenticated GitHub run metadata -> exact numeric artifact ID -> original ZIP REST download -> mandatory SHA-256 and byte count comparison -> bounded, single-entry data-only extraction, all before Writer authentication. Revalidate the same metadata pin and ZIP after authentication. Missing or malformed digest, mismatched bytes and wrong archive entries stop execution. Never forward GitHub bearer to signed storage URL. Existing manual/production gates unchanged. No IAM or live activation.

## CURRENT — APP738 최초 PREVIEW 자동 배포 실증 PASS (2026-11-30 KST)

- PR #1500 독립 감사 PASS 후보 dcf7508fa202171bb0604c4e21b620f6353bf9e3, main d25de91e02b92b846a5d13afc902b1cd737636ca. Immutable reusable workflow bba0c1bd8617fc42cda909857377abc0520e717b / implementation 9cca41852818f44b7cd1c3682ab180e82830c29b. 디렉터가 자동 배포 운영 기준 승인 및 WIF 조건/standing variable 설정 완료 보고, 기존 PREVIEW legacy workflow disabled 화면 확인.
- 최초 credential-free build #46305360677 SUCCESS (preview 918c28e54c5afb4d5697d407d6ae7f6b23476cf1); artifact 15326689746, raw ZIP sha256:69d3bf7f82c179de446e19f9284ced67ac3944e4881dcc7d792168018088cfdd. 자동 연결 #46305466644 SUCCESS, exact ID/ZIP SHA preauth PASS, immutable WIF 및 journal App auth PASS, 기존 manual writer skipped. 실제 활성 version 35304be2b8ce412c / release 1795983372324000, full serving digest 3cf712524ee346aedd0b889b50ae9ce0e9b08adec3c44f2fae958c219e183835, config 74c802507c20257c75ce216bdd872131178b3c1248bb9f6673907bf7124b7bb7. Both public host smoke and final live confirmation passed by controller. Journal idle d7837f218b28bbd98d687fa23d0bdc6071b5e250, release ACK and source/digest retained.
- Scope: manually triggered producer -> automatically triggered real writer verified; payload identical to previous release. Routine push-trigger event itself, changed-feature PC/mobile smoke and physical rollback not yet proved. External writer exclusion remains operational, NOT technical exclusivity. No TEST, PRODUCTION, user data or shared backend mutation. PRODUCTION remains HOLD and separately approved. Do not repeat the initial release just to reprove WIF. Next use normal authorized PREVIEW change to observe push path; separately design safe physical rollback/recovery and production bidirectional release without introducing intentional outage.

---


## CURRENT — APP738 실물 복구 검증 후보 (2026-11-30 KST)
- 기존 자동 배포 #46305466644 PASS, 실제 PREVIEW version 35304be2b8ce412c, release 1795983372324000, idle journal d7837f218b28bbd98d687fa23d0bdc6071b5e250 재사용. 디렉터가 실제 rollback 검증/양방향 체계 완성 승인; 정식 실제 배포 별도 승인.
- 소스 후보: owner-only preview-rollback-drill mode, 기존 exact ZIP artifact 15326689746 (build #46305360677), source, current release, complete file/config digests 및 idle journal 고정. 현재 앱과 완전히 동일한 파일만 새 버전으로 게시한 뒤 정상 smoke 통과 상태에서 기존 rollbackPreview 경로로 원본 버전 복구. 실제 장애 주입/구버전 앱 노출 없음. 일반 장애 복구는 기존대로 pending HOLD, 계획된 정상 동일내용 drill만 최종 확인 후 idle 기록. 원본 journal 또는 artifact 변동/만료 시 실행 차단.
- 일반 자동 PREVIEW 호출 pin bba0c1bd8617fc42cda909857377abc0520e717b 유지; drill 호출만 별도 exact reusable pin e0de0c04e1d7418033a0694f9d7457724799ae44, code 563ca7c228c3132ad04240d4eb5e5eb310aeee2a. 기존 WIF/관리자 권한 변경 없음. 리뷰/검사 및 제한된 owner-dispatch 인증 조건 추가 후 실물 1회 검증 필요. PRODUCTION/TEST/공유 자원 변경 금지. 아직 물리 rollback 미실행.
- 정방향 APP737/738은 현재 운영 기능 동등성/실제 릴리스 증거 없이는 HOLD. 역방향 APP750 기존 PR-only 코드 경로 재사용 예정. 정식 출처 검증 없이 합병/배포 금지.

---


## CURRENT — APP738 실제 PREVIEW 복구 PASS / 정방향 연결 후보 (2026-11-30 KST)

- PR #1502 독립 감사 PASS (7c3ae89ecd96883def4b93ae529382fd89d7db86), main 4d9f2a2a7b3babefffd8e4f4192e72db1133d934. 실제 #46307244833 SUCCESS: 새 버전 0f1c1b23edc8ecb9 / release 1795984496808000 게시 후 기존 version 35304be2b8ce412c / restored release 1795984506320000 복구. 파일/설정 해시 동일, 양쪽 PREVIEW 도메인 정상, journal idle 49cb74b7f243384cc8573a44589f52d583e54054. 기존 자동 배포 pin 유지. 동일내용 planned drill 증거이며 실제 장애 주입, PRODUCTION 롤백 또는 PC/모바일 변경 기능 검증 아님. TEST/PRODUCTION/공유 데이터 변경 없음. 기존 검증 재사용, 재배포 금지.
- 다음 정방향 후보: 현재 고정 자동 PREVIEW 코드가 journal state.result를 읽으므로 향후 정식 거래 성공/복구가 이 필드를 정식 영수증으로 덮지 않게 PREVIEW receipt 보존, 정식 terminal receipt는 productionResult로 동일 append-only commit에 기록. 실제 PREVIEW에서 확인한 site/live-channel release alias를 정식 응답에도 제한 적용, 양쪽 실제 release ID를 증거에 고정. 공통 pending lock 유지. 기존 immutable PREVIEW pin·IAM·자동배포 변경 없음. 정식 실제 transport hard HOLD 및 APP737 기능/환경 parity, 실제 별도 정식 승인 유지. 이 후보의 자동/독립 검증 전 실제 정식 배포 금지.
- 남은 작업: 실제 운영 기능/활성 자원 증거 및 동일 바이너리/환경 계약 준비, 정식 승인 기반 실행 경로, APP750 정확한 정식 변경분 역방향 전달/검증/자동 PREVIEW 연결. 이전 QA/롤백 PASS 재사용.

---

