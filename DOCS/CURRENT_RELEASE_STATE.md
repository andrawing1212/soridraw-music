## PR #1521 관리자 추천곡 전환 후보 검증 · 운영 전환 보류 (2026-12-02 KST)

세 활성 Worker의 후보와 APP468 예약 없는 쓰기 경쟁 차단을 검증했습니다. 원자 삭제 선행, Writer shadow, 구버전 쓰기 차단, 목록 복구 및 롤백 조건은 [전환 절차](CURATED_1521_ROW_FENCE_RELEASE.md)에 기록했습니다. PRODUCTION 표시 캐시·재처리 대상과 APP477 종료 증거 검증이 남았습니다. 이번 작업은 운영 D1 변경·배포·플래그 전환 없이 종료했습니다. [세 후보 격리 검증](https://github.com/andrawing1212/soridraw-music/actions/runs/46718260392)

## CURRENT — PREVIEW and PROD manifest parity active PASS / real-device verification and Hosting pending (2026-11-25 KST)

- Director approval 2026-11-24T18:36:09Z, PREVIEW same 404 repair and deployment. PR #1411 merged `b90af8bc7e1ccde20f255f80e2f9dde1d181f635` after quality PASS.
- [Actions #45461526791](https://github.com/andrawing1212/soridraw-music/actions/runs/45461526791) SUCCESS at 03:37 KST, source `60693f325c58f8bc307d7e0b04080f5c58d87e77`. PREVIEW active 100% `65a4d20d-2d74-4e03-96f6-f3b98a181411`, exact rollback `87ee8915-fe13-4715-88d3-0f5d1dd10ee3`. Patched preview-entry.mjs SHA256 `742e10e4700c8e74fda5393f7a5f9358cb2499f9e85ec129e851744ed4763ad5`. Exact full core equals active PROD core after only established notification host transform; reused isolated 300-track manifest QA #45459942923. Canonical preview-entry.js guard also corrected, no unrelated gate changes.
- Live old 404 reproduced before deployment, repaired manifest invalid request returns 400 with expected error/CORS and D1 R0/W0, OPTIONS 204, existing follow/inbox auth and like CORS baseline unchanged. PROD active `9257b708-4b76-43fe-9c87-3abe0fb071b7`, TEST/owner/media versions unchanged. Namespace, bindings, runtime, schedules unchanged. No direct live authenticated synthetic mutation, no schema/Functions/Rules/Hosting change.
- Remaining: real authenticated PC/mobile like/unlike, public-count update at configured deadline, actual billing not measured. Actual 300-track production release not claimed. PREVIEW and PROD backend parity for this repair established; whole-app Hosting promotion remains pending separate final approval and direct-promotion safeguards. Do not repeat verified checks absent drift.

---

## CURRENT — full release PROD backend active PASS / PREVIEW manifest gate parity and Hosting pending (2026-11-25 KST)

- Director explicit approval 2026-11-24T18:23:48Z, production backend activation and safety verification only; no Hosting change. PR #1410 merged `4bfba5c2005e2aaeac5f73b07e572d9a3eab4810`.
- #45459553600: exact preflight PASS, active candidate manifest route POST returned 404; immediate rollback to prior production version `5313d378-351b-412c-b1d9-a7e6e9eb23fa` verified. No direct user-data rewrite.
- Root cause: common public window 448 actively produces manifests for >256 changed tracks, but read-only manifest route remained gated by disabled Stage416 flag. Client consumes manifest metadata. Corrected only that read-route condition, not legacy write flags or writer logic. Exact deployed bundle old 404 reproduced in isolated local workerd, repaired bundle returned exact requested IDs from synthetic 300-track R2 manifest with D1 R0/W0, CORS and invalid request checks PASS. Local compatibility date 2026-08-06, not deployed runtime parity.
- [Actions #45459942923](https://github.com/andrawing1212/soridraw-music/actions/runs/45459942923) SUCCESS, source `ed595e469088ef56b73fd0d80a9ca90e398a99df`. New PROD active 100% `9257b708-4b76-43fe-9c87-3abe0fb071b7`, exact rollback `5313d378-351b-412c-b1d9-a7e6e9eb23fa`. Core SHA256 `3e40fefc09f976c560b38b83d9698bd5f36c096e7779258993b702733faa0a48`. All 27 candidate bindings, runtime and other modules unchanged. Previous inactive candidate a8c3615f-5d69-48eb-b535-dc9235f36991 superseded. Real production authentication/CORS/invalid signed claim checks PASS; public latest/popular first-page content equals live PREVIEW, D1 R0/W0 in response diagnostics. Other Worker version pins and schedules unchanged. PREVIEW remains 87ee8915-fe13-4715-88d3-0f5d1dd10ee3. No direct live authenticated synthetic mutation, schema/Functions/Rules/IAM or Hosting change.
- Remaining: existing PREVIEW core also has the legacy-only manifest read gate; parity fix for PREVIEW read-only route requires separately scoped shared backend approval (do not alter other gates). Keep exact active production source. Actual authenticated PC/mobile like/public release and billing not independently verified, and 300-track test is isolated not live. Production Hosting remains unchanged and is a separate release step requiring final approval and the direct-promotion safeguards. Do not repeat passing tests absent source/version drift.

---

## CURRENT — repaired full-release PROD candidate inactive PASS / activation not approved (2026-11-25 KST)

- Director approval 2026-11-24T18:09:50Z: prepare and verify new production candidate, no active traffic switch.
- [Actions #45456695362](https://github.com/andrawing1212/soridraw-music/actions/runs/45456695362) SUCCESS, exact source `f40537fc73f0e39d85644efea475c36e4112d12a`. Corrected builder reuses active repaired PREVIEW core (no duplicate patch); production-specific host/auth and existing APP797 wrapper preserved. Exact production core SHA256 `19d5e6d8a9d1dff6ce45c2498d2194abddb409f6fb8679539f35c752eca7a149`, identical to QA-proven repaired core. Only core and legacy scheduler adapter differ from previous inactive candidate; all other modules and 27 bindings match. Runtime compatible, four existing receiver Functions active and existing secret version reused without rotation.
- New inactive PROD version `a8c3615f-5d69-48eb-b535-dc9235f36991`. Active PROD remains 100% `5313d378-351b-412c-b1d9-a7e6e9eb23fa` (exact rollback). PREVIEW remains `87ee8915-fe13-4715-88d3-0f5d1dd10ee3`, other protected Worker versions and schedules unchanged; same existing shared scheduler namespace and legacy namespace retained, no schema, Hosting, Functions, Rules or user-data write from staging. No new paid resource or plan change. Prior candidate `c8c528df-008c-4eba-95f9-26952dabe0bc` superseded and must not activate.
- Evidence scope: actual Cloudflare version registration/readback plus reused exact-source local D1 crash/lease/rollback proof and physical synthetic alarm recovery proof. Inactive candidate authenticated live execution, end-to-end real public release/Functions, production billing, and actual PC/mobile parity remain unverified; candidate registration is not active release PASS. No repeat of unsupported per-version URLs. Separate explicit approval required for active production backend change; preserve old active version, old-client compatibility and rollback, stop on drift or failed actual validation. Production Hosting remains excluded until approved release readiness.

---

## CURRENT — Full release shared scheduler PREVIEW activation PASS / PROD inactive restage pending (2026-11-25 KST)

- Director explicitly approved PREVIEW shared server repair and safe deploy/verification 2026-11-24T17:34:17Z. Reused #45440348334 exact canonical D1 handoff and crash proof; no repeat physical fixture or free-plan query.
- [Actions #45450634562](https://github.com/andrawing1212/soridraw-music/actions/runs/45450634562) SUCCESS at 2026-11-25 02:38 KST, source `ed689a4334aebb0946ddbeec4e08cf1f2876223b`. PREVIEW Explore active 100% `87ee8915-fe13-4715-88d3-0f5d1dd10ee3`; exact rollback `cfd40718-6ab5-4133-bdb2-fa69332d6810`. Patched preview-entry.mjs SHA256 `68783e7b7367261001b429291356326843db9248d9a3def6781f04c1cac9358e`; exact changed function equals QA-tested patched production core. All other modules, bindings, namespace and compatible runtime unchanged. Existing PREVIEW cron 37 hourly unchanged. PROD, TEST, owner and both media active version pins unchanged. No direct data mutation, schema, Rules, Functions or Hosting change. Before/after real auth denial and CORS smoke identical; no live authenticated mutation or PC/mobile real-device proof. Source-only earlier workflow #45450351451 failed YAML parsing before any job; corrected same PR and passed.
- Next: update pinned PREVIEW source in production candidate builder; use repaired active core without applying patch twice, retain production host/auth and legacy handoff adapter, verify exact core SHA256 `19d5e6d8a9d1dff6ce45c2498d2194abddb409f6fb8679539f35c752eca7a149`, restage new inactive PROD version only after scope approval. Earlier inactive `c8c528df-008c-4eba-95f9-26952dabe0bc` must not be activated. Production uploader currently fenced; do not bypass it without explicit matching active proof. Remaining actual public release/Functions and PC/mobile parity are not claimed; bounded aggregate read-cost impact not measured. Separate explicit PROD activation approval required.

---

## CURRENT — APP797 정식 팔로우 서버 활성화 PASS / PREVIEW Hosting 연결 소스 반영 준비 (2026-11-24 KST)

- 디렉터 승인: 기존 정상 PREVIEW 저장 구조 유지, 정식 서버 연결 및 안전 검증 후 활성화, 정식앱 Hosting 제외. 2026-11-24 사용자 보고 PREVIEW PC A / 모바일 B 팔로우·취소 자동 반영 정상. 신규 APP795/796 저장 장부 전환 보류(PR #1405).
- **정식 백엔드 실배포 PASS:** [Actions #45385219346](https://github.com/andrawing1212/soridraw-music/actions/runs/45385219346), SHA `382733e3e3ff1c3caa806a09fa702d603cb1d531`, 2026-11-24 20:34 KST. 기존 PREVIEW Explore `cfd40718-6ab5-4133-bdb2-fa69332d6810`, TEST `ddd2255a-75cc-4db9-8905-b47338558cb0` 유지. 기존 owner service 활성 `c71d7c12-ace4-4405-ab1a-d8c651c90559`, 정식 Explore 활성 100% `5313d378-351b-412c-b1d9-a7e6e9eb23fa`. 기존 owner/PROD 복구 UUID 각각 `1e987bc3-36d3-4bb0-861f-4df17f536592` / `af81502a-298d-4ec6-bc2a-0c529d6dc29e`. 새 production-only capability는 기존 PREVIEW 키를 회전하지 않음. 기존 shared enrollment callable 한 개의 기존 코드·AppCheck·HMAC·권한을 보존하고 정식 origin 추가, 나머지 Functions/Rules/DB schema/원본 미변경.
- 증거: [#45371145323](https://github.com/andrawing1212/soridraw-music/actions/runs/45371145323) 실제 private service 인증(잘못된 키 403, 올바른 키+무효 body 400), 무인증 follow 차단 PASS; 당시 10210 최종 배포 실패 후 Worker/Functions 원복 실증 PASS. [#45369733410](https://github.com/andrawing1212/soridraw-music/actions/runs/45369733410) 정확한 실행 소스의 격리 follow/unfollow/alarm/retry proof PASS, 실제 사용자 쓰기 없음. [#45385233714](https://github.com/andrawing1212/soridraw-music/actions/runs/45385233714) Follow-only, [#45385233938](https://github.com/andrawing1212/soridraw-music/actions/runs/45385233938) Product quality PASS. 기존 검사는 새 실패/변경 근거 없이 반복 금지.
- [PR #1406](https://github.com/andrawing1212/soridraw-music/pull/1406): 정식 host listener와 enrollment origin 소스를 PREVIEW 기준에 반영. 완료된 1회성 활성화 workflow 제거(이력 보존). 이번 release trigger는 PREVIEW Hosting만, shared backend 변경 0. 기존 app version 507 및 로컬 캐시 정책 유지.
- **미완료:** 이 기록 작성 시점 PREVIEW 새 Hosting 빌드/실사용 미확인. 정식 인증 사용자 팔로우 전 과정과 PC/모바일 실사용, 실제 비용, 다른 기능 동등성 및 APP737/738 직접 승격 증거는 아직 HOLD. 실제 정식 Hosting 변경 금지(별도 승인 전). 기존 사용자 데이터 삭제/이전·신규 장부·TEST 변경 없음.

---

## CURRENT — APP727 팔로우 재조회 사유·본인 RTDB retained 신호 중복 처리 수정 PREVIEW Hosting PASS / 사용자 실사용 비용 QA 대기 (2026-11-19 KST)

- **승인·기준:** 디렉터 2026-11-19 11:31:04Z APP727 원인 진단·직접 수정·필수 검사·PREVIEW Hosting. 시작 `preview 945b8c0be9724c7355a41b827eab12c56b86f679`. 근거는 APP726 이후 1분 32초 CACHE LIVE 사용자 영상: 약 45→60초 동안 팔로우 변경 2회 그대로인데 팔로우 상태 확인 Worker 1→4, R2 읽기 5→20. 이후 Worker 정체·LOCAL 재사용 증가. 영상만으로 서버 내부 개별 요청 원인은 미확정.
- **코드에서 확인한 직접적 중복 원인:** `ExplorePage.tsx`의 `followSignalVersion377Ref`는 새 Explore 화면 마운트마다 0으로 시작한다. `subscribeExploreFollowSync377`는 RTDB의 기존(last retained) 본인 알림을 구독할 때 재전달한다. 따라서 이미 처리한 **같은 서버 version**도 새 변경으로 받아 `followVisitCache715Ref.invalidate()`를 실행하고 APP726 검증 캐시·APP725 진행 중 GET 재사용을 무효화한다. APP726은 타인 공개 알림 replay만 중복 차단했으므로 이 경로가 남았다.
- **APP727 수정:** [PR #1242](https://github.com/andrawing1212/soridraw-music/pull/1242) 병합 `e7e760ee9fb41512b7013ce6266314204d614e07`. 브라우저 탭 메모리에서 로그인 UID별 **실제로 적용한** actor RTDB version만 추적. 동일/이전 retained version은 무효화 없이 무시, 더 높은 version은 기존 pending intent/최근 선택·다른 요청 시간순 보호를 통과한 경우에만 적용·버전 기록. 미확정 클릭 중이거나 더 최신 인증 GET 때문에 무시한 버전은 처리 완료로 기록하지 않아 이후 복구가 가능함. 계정 전환 시 이 기록 삭제. 추가 RTDB 구독·서버 요청·폴링·비즈니스 영구 캐시 변경 없음.
- **CACHE LIVE 진단:** 기존 `팔로우 상태 확인` 경로 아래 `APP727 서버 조회·재사용 판단 사유`를 표시. 실제 GET을 선택한 경우의 이유(검증 캐시 없음, 본인·타인 RTDB 준비 전, 30초 만료, 버전·숫자·최근 선택 불일치·pending) 및 검증 캐시 저장 불가 이유(알림 늦음, 숫자 미검증·불일치, 연결 미완료 등)를 최근 최대 8건과 이유별 누적 횟수로 기록. 이름·UID·토큰 없음. **기존 opt-in CACHE LIVE 브라우저 sessionStorage에만 기록**, Worker/D1/R2/LOCAL 숫자를 조작하거나 서버를 호출하지 않음. CACHE LIVE 초기화는 진단 집계만 초기화; 사용자 곡·로그인·원본 데이터 미변경.
- **검사:** [Follow-only #44517868871](https://github.com/andrawing1212/soridraw-music/actions/runs/44517868871) SUCCESS; [follow cooldown + owner rules #44517869099](https://github.com/andrawing1212/soridraw-music/actions/runs/44517869099) SUCCESS; [Auth Storage #44517868839](https://github.com/andrawing1212/soridraw-music/actions/runs/44517868839) SUCCESS. [Product #44517688781](https://github.com/andrawing1212/soridraw-music/actions/runs/44517688781) SUCCESS on same app source before test-only source regex update. 최초 기존 `verify-720`의 정확한 한 줄 호출 문자열 검사 실패는 다중 행 함수 호출을 허용하도록 수정한 뒤 follow CI PASS. Cloudflare owner-qa Worker 외부 빌드는 이번 Hosting-only 작업 필수 검사가 아니며 기존 서버는 변경하지 않음.
- **PREVIEW Hosting PASS:** [배포 트리거 PR #1243](https://github.com/andrawing1212/soridraw-music/pull/1243) 병합 `5f228248fae5ee957d85d77e589ac7e82e762152`; [Actions #44518397349](https://github.com/andrawing1212/soridraw-music/actions/runs/44518397349) SUCCESS. `LOCKED_PREVIEW_SHA=5f228248...`, `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_EXACT_BUILD=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`, `TEST_PRODUCTION_UNCHANGED=PASS`. 공유 Worker/Functions/RTDB Rules/D1/R2·사용자 원본·TEST·PRODUCTION 미변경.
- **실검증 요망:** PC PREVIEW에서 CACHE LIVE 진단 수치만 초기화 → 상대 공개 프로필에서 팔로우/취소 1회 확정(5초 후) → 30초 내 다른 화면과 빠르게 왕복. `팔로우 상태 확인`의 Worker/D1/R2, LOCAL과 새 `APP727 조회·저장 판단 사유`를 함께 녹화. 같은 계정·대상·서버 version/실시간 연결이 유지되면 이미 적용한 retained actor 신호가 새 GET를 유도하지 않아야 함. `GET_COLD`와 `SAVE_PUBLIC_LATE` 등 다른 원인이 관측되면 그 근거로 다음 최소 작업 판단. 상대 계정 및 본인 PC↔모바일 자동 동기화는 별도 사용자 확인 필요. **현재 코드·배포 PASS, 실사용 비용 절감·PC↔모바일 PASS 미확인.** PRODUCTION 미승격.

---

## CURRENT — APP726 팔로우 확정 후 화면 왕복 재조회 원인 수정 PREVIEW Hosting PASS / 실사용 비용·PC↔모바일 QA 대기 (2026-11-19 KST)

- **사용자 승인:** 2026-11-19 10:34:55Z, APP726 팔로우 확정 후 반복 상태 확인의 직접 원인 분석·최소 수정·필수 검사·PREVIEW 배포. 시작 `preview c9e64d64cd0b45f68cab1edb7fa11da4fd3d59b0`. 근거는 APP725 이후 2분 13초 사용자 영상(약 0:40 상태 확인 Worker 1·LOCAL 3, 1:40 Worker 2·LOCAL 6, 2:10 Worker 5·LOCAL 8; 중간 팔로우 변경도 포함되므로 증가분 전체를 오류라고 확정하지 않음).
- **확인된 직접 원인:** `ExplorePage.tsx` APP724 10초/5분 검증 GET 결과는 컴포넌트 `useRef` 내 저장, 화면을 벗어났다가 재진입하면 소멸. APP725는 **진행 중** GET만 공유하므로 완료된 GET에는 적용되지 않음. 공개 팔로워 RTDB는 구독마다 마지막 신호를 재전달하는데 `lastPublicVisitRevision715Ref`도 매 마운트 초기화돼 같은 공개 revision을 새 변경으로 오해하고 방문 캐시를 무효화할 수 있음.
- **최소 수정:** [PR #1239](https://github.com/andrawing1212/soridraw-music/pull/1239) 병합 `5fbc7ca3248473266f78339523e8dae81e036d15`. 기존 팔로우 helper에 **브라우저 탭 메모리 전용, 최대 30초** 검증된 GET 반환 결과를 제한 보관. 같은 로그인 계정·대상, 정확한 `countVerified661=true`, GET 시작 이전에 확인된 공개 `generation/revision`과 숫자 일치, 동일 계정 RTDB 스트림 정상·온라인·표시 중, 미확정 intent 없음, 최신 local choice보다 더 오래되지 않은 결과만 재사용. 동일 공개 revision의 retained replay는 무의미한 invalidation 금지, 실제 공개 revision 변경/클릭/ACK/실시간 actor 변경/오프라인·숨김·계정 전환 시 기존 공유 캐시와 in-flight 결과 모두 무효화. 보이지 않은 새 공개 알림이 있거나 신호가 도착하지 않았다면 기존 canonical GET 경로 유지. 어떤 새 RTDB 구독·폴링·D1/R2/Worker 요청·영구 캐시 저장도 추가하지 않음. 5초 묶음 저장·APP725 in-flight 공유·원본 기능 유지.
- **검사:** [Follow-only #44508524017](https://github.com/andrawing1212/soridraw-music/actions/runs/44508524017) SUCCESS; [Follow cooldown/owner-rules #44508524104](https://github.com/andrawing1212/soridraw-music/actions/runs/44508524104) SUCCESS; [Product #44508523977](https://github.com/andrawing1212/soridraw-music/actions/runs/44508523977) SUCCESS. 새로운 TS VM 테스트: 동일 retained revision, 30초 만료, 계정 전환, 잘못된 사용자 선택·숫자·미검증 상태·GET 이전 알림·새로운 공개 revision 무효화 PASS. 기존 `verify-681-follow-reload-popup`의 과거 ref 검사 문자열은 새 방어 조건에 맞게 수정 후 재검사 PASS. 별도 Cloudflare 시험용 QA Worker 빌드 실패는 이번 Hosting-only 변경과 무관하며 기존 활성 Worker 변경 없음.
- **PREVIEW Hosting 배포:** 배포 전용 [PR #1240](https://github.com/andrawing1212/soridraw-music/pull/1240) 병합, `ee6fe0d360637dc0d74ac5648c22ab66374cf390` 정확한 빌드 [Actions #44509140481](https://github.com/andrawing1212/soridraw-music/actions/runs/44509140481) SUCCESS. `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_EXACT_BUILD=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`, `TEST_PRODUCTION_UNCHANGED=PASS`. 공유 Worker/Functions/RTDB Rules/D1/R2/사용자 원본/TEST/PRODUCTION 변경 없음.
- **실검증 요망:** PC PREVIEW에서 CACHE LIVE 진단 숫자만 초기화 → 같은 타인 공개프로필에서 팔로우 후 5초 저장 확정 → 확인 결과가 한 번 성공한 뒤 30초 이내 다른 화면과 프로필을 빠르게 왕복. **새 팔로우 변경·RTDB revision 변화·탭 숨김/오프라인/다른 계정이 없고 실시간 스트림 모두 정상일 때** 반복 왕복은 LOCAL 재사용으로 Worker/D1/R2 추가 조회 0이 목표. 두 RTDB 신호 중 하나라도 미확인이면 기존 서버 재조회는 안전한 동작이며, 30초 후 새 조회 허용. 별도 다른 사용자 계정·PC/모바일에서 팔로워 숫자/목록이 동기화되는지 확인. 실사용 비용·모바일 확인 없이는 최종 PASS 아님. PRODUCTION 미승격.

---

## CURRENT — APP725 빠른 화면 왕복 팔로우 상태 확인 진행 중 GET 공유 PREVIEW Hosting PASS / 사용자 실사용 비용 QA 대기 (2026-11-19 KST)

- **승인:** 디렉터 2026-11-19 08:00:38Z, APP725는 팔로우 상태 확인의 빠른 화면 왕복 중복 요청만 최소 수정하고 기존 동기화·데이터 보호, 검사 후 PREVIEW Hosting 배포. 당시 기준 `preview e7e32240048257c60fa5d1980b3255508fd6d75b` (APP724 정상 배포 후 상태 문서).
- **영상·원인:** APP724 이후 영상 중반 이후 실제 `/v1/profiles/:id/follow-state` Worker/R2 반복 비용 발생. React `ExplorePage`에서 최근 30초 클릭 상태는 APP716 `runOrJoin`를 우회해 직접 `getExploreFollowState` 호출; 다른 화면 이동·복귀 때 APP715 컴포넌트 참조가 재생성되어 동일 계정·대상의 **이미 진행 중인** GET을 재사용하지 못함. 기존 응답 자체가 여러 D1/R2 읽기·조건부 복구를 포함해 반복 비용이 큼. 이미 완료된 GET은 이번 작업 대상이 아님.
- **코드 수정:** [PR #1236](https://github.com/andrawing1212/soridraw-music/pull/1236) 병합 `0ab1964792dcd84f46e6303743ffb41ab88a394b`. 기존 `createExploreFollowVisitReuse715`에 브라우저 탭 **메모리 전용 미완료 GET 공유**를 한정 구현. 같은 로그인 UID·같은 타깃 UID·10초 내 같은 시점의 pending request만 join; 계정 변경/로그아웃, 실제 클릭, 원격 RTDB 확정 신호, 서버 ACK, 연결 끊김, 탭 숨김·offline 전환에서 공유 요청 무효화. 새로운 선택 기록보다 앞서 시작한 GET 또는 미확정/pending 클릭에는 합류 금지. 초기 동일 계정 Explore remount는 전역 pending GET을 무조건 비우지 않고, 완성된 응답은 전역에 보관하지 않음. 과거 GET의 원래 시작시각을 그대로 전달하며, 무효화된 응답은 APP724 방문 캐시에 기억시키지 않음. 기존 5초 마지막 클릭 저장, APP721 5분 RTDB-qualified 로컬 캐시, APP527/528 보호, 기존 Worker/Functions/Rules 변경 없음.
- **검사:** [Follow-only #44485537688](https://github.com/andrawing1212/soridraw-music/actions/runs/44485537688) SUCCESS, [Follow cooldown + owner rules #44485537591](https://github.com/andrawing1212/soridraw-music/actions/runs/44485537591) SUCCESS, [Product #44485537550](https://github.com/andrawing1212/soridraw-music/actions/runs/44485537550) SUCCESS. 실제 TypeScript VM 재현: 연속 remount에서 두 번째 GET 합류, 성공 직후 전역 캐시 없음, click/ACK/remote signal/계정 전환/새 선택/pending intent가 과거 요청을 분리하고 오래된 결과 재캐시 차단. 이전 두 테스트의 `await getExploreFollowState` 소스 문자열 직접 비교 실패는 기존 실제 정본 GET 호출 검증으로 바꾼 뒤 동일 PR에서 재검사 성공. QA 전용 Cloudflare Worker 빌드 외부 실패는 이번 Hosting-only 클라이언트 변경 대상 아님.
- **PREVIEW Hosting 배포 PASS:** Hosting 전용 [PR #1237](https://github.com/andrawing1212/soridraw-music/pull/1237) 병합, 정확한 배포 코드 `74ea96f081f0e4533f601efec86dcd617ee239d1`. [Actions #44486139235](https://github.com/andrawing1212/soridraw-music/actions/runs/44486139235) SUCCESS: `LOCKED_PREVIEW_SHA=74ea96...`, `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_EXACT_BUILD=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`, `TEST_PRODUCTION_UNCHANGED=PASS`. 공유 Worker/D1/R2/Functions/RTDB Rules/실제 사용자 데이터·TEST·PRODUCTION 미변경.
- **실검증 요망 / 합격 구분:** 사용자 PC PREVIEW CACHE LIVE **진단 숫자만** 초기화 → 로그인하여 타인 프로필 진입/팔로우 1회 → 확정 5초 이후 같은 타인 프로필과 다른 화면을 **짧게 왕복하면서 상태 GET가 진행 중일 때** 재진입. 같은 계정·프로필·하나의 진행 중 GET는 Worker 1회로 집계되어야 하고 둘째 조회는 `LOCAL JOIN`으로 표시되며 추가 D1/R2 0이 목표. 다만 이미 종료된 GET 뒤의 별도 화면 재진입은 전역 완료 캐시로 재사용하지 않는 것이 의도된 한계이고, 실제 원격 변경·연결 변화는 새 GET 허용. 상대방 팔로워 수/목록과 본인 PC↔모바일 팔로잉 동기화·취소 순서 재확인. 사용자 실사용 비용 결과 없이는 물리 과금 절감/전체 문제 해결 PASS 불가. PRODUCTION 배포 미승인·미검증.

---

## CURRENT — APP724 영상 실측 기반 팔로우 확정 후 재방문 중복 GET 최소화 PREVIEW Hosting PASS / PC·모바일 실사용 비용 QA 대기 (2026-11-19 KST)

- **사용자 승인·영상:** 2026-11-19 사용자가 팔로우 비용 작업 이어가기 지시, 약 118초 CACHE LIVE 실사용 영상 제공. 화면 기록 기준 첫 공개프로필 진입 후 상태 확인 1회(Worker 1, D1 쿼리 R1/W0, R2 B5); 팔로우와 취소 두 번 확정 후 팔로우 변경 Worker 2, D1 쿼리 R3/W2, 응답 집계의 D1 행 R19/W4(행 쓰기 2/변경), R2 B20/A12. 약 96초까지 동일 대상 반복 진입으로 상태 확인 Worker 4, D1 쿼리 R4/W0, R2 B20; 이후 100초대 마지막에는 LOCAL REVISIT, 추가 Worker 0. 이 숫자는 CACHE LIVE 응답 기반 계측이며 Cloudflare 독립 청구서 증거가 아님.
- **코드 원인:** APP715/721의 `recentChoice715()`가 클릭 후 30초 동안 모든 재방문에서 캐시 재사용을 금지하고, 그 구간에 서버 확정 뒤 정확한 `getExploreFollowState` GET을 이미 성공했어도 `visit715.remember`를 차단했다. 단일 서버 변경 또는 상이한 계정 이벤트를 구분하는 보호 자체는 필수.
- **최소 수정:** [PR #1233](https://github.com/andrawing1212/soridraw-music/pull/1233) 병합 `697d857ef4b2ea4ba3fbca39f85e6ed7834145d8`. pending 클릭, 최근 미확정 선택, GET이 선택 이전에 시작됨, 선택 결과와 GET 멤버십 불일치, 검증되지 않은 `countVerified661`, 신규 RTDB 신호·오프라인/탭 숨김·계정 변경에서는 기존 서버 확인과 무효화 보호 유지. 단 **확정된 선택 이후에 시작한 정확한 GET 1회가 그 선택과 일치**하면 기존 APP721 10초/5분 (RTDB 정상 시 5분) 재방문 캐시에 기록해 30초 구간 중 동일 프로필 추가 조회를 억제. 팔로우 5초 묶음 저장, 클라이언트 캐시/서버 원본 보호 유지. 수정 4개 파일(코드 2·검사 2).
- **검사:** [Follow-only #44478468000](https://github.com/andrawing1212/soridraw-music/actions/runs/44478468000), [Cooldown/owner-rules #44478468008](https://github.com/andrawing1212/soridraw-music/actions/runs/44478468008), [Product #44478467970](https://github.com/andrawing1212/soridraw-music/actions/runs/44478467970) SUCCESS. 최초 시험 파일의 과거 정확한 코드문자열 매칭 실패는 기존 상태검사 `verify-681-follow-reload-popup.mjs`를 새 확정·캐시 보호 의미 검증으로 수정하고 재검사 PASS. Cloudflare 별도 QA Worker 빌드는 이 Hosting-only 소스 범위 밖의 실패로 공유 활성 Worker 변경 없음.
- **PREVIEW Hosting 배포 PASS:** 배포 트리거 [PR #1234](https://github.com/andrawing1212/soridraw-music/pull/1234), 정확한 PREVIEW 코드 `40514bfa520f31f18cc70c1709887ad38b240c45`; [Actions #44478956541](https://github.com/andrawing1212/soridraw-music/actions/runs/44478956541) SUCCESS. `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_EXACT_BUILD=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`, `TEST_PRODUCTION_UNCHANGED=PASS`. Worker/Functions/D1/R2/shared data/TEST/PRODUCTION 변경 없음.
- **실검증 요망:** PC PREVIEW에서 CACHE LIVE 진단만 초기화, 동일 타인 공개프로필 → 팔로우 1회 → 5초 후 서버 확정 → 다른 화면과 프로필을 30초 안에 3회 왕복. 정상 동일 계정 RTDB 연결·정확한 응답 조건에서 최초 GET 1회와 확정 후 확인 GET 1회는 허용되지만, 이후 **변경 없는 반복 재방문은 Worker/D1/R2 추가 GET 0** 목표. 실제 원격 변화·오프라인·신호 invalidation은 보호 재조회 허용. 사용자가 상대방 계정 PC/모바일의 팔로워 숫자와 목록도 확인해야 사용자 합격. 임의 서버 원본 변경·새 작업/PRODUCTION 승격 금지.

---

## CURRENT — APP723 모바일 업데이트 순간 오류 화면 완화 PREVIEW Hosting PASS / 실기기 검증 대기 (2026-11-19 KST)

- **사용자 증상·승인:** 모바일에서 업데이트 후 앱 첫 진입 시 F로 시작하는 오류 문구가 순간적으로 표시되고 사라짐. 실제 문자열은 미포착이며 사용자 수정 승인. APP722 완료 뒤 별도 작업.
- **확인된 코드 원인:** `src/App.tsx` ErrorBoundary는 청크 로드 오류를 일반 빨간 오류 화면으로 먼저 렌더링하고, `componentDidCatch`에서 기존 047 자동 새로고침을 실행함. 이 순서 때문에 복구되는 오류가 잠깐 화면에 나타날 수 있음. 사용자에게 보인 실제 오류가 이 청크 오류였는지는 아직 확인되지 않음.
- **변경:** [PR #1230](https://github.com/andrawing1212/soridraw-music/pull/1230) 병합 `5f9c2c49ed4486503ae54ad42150d2e6d8ec5b5d`. 정확히 stale chunk로 판정되고 안전한 새로고침이 가능한 동안에만 일시적인 안내 문구 표시. 동일 오류 60초 재발 시 기존 실제 오류/수동 재시도 화면 유지. 다른 Firebase·권한·서버 오류는 숨기지 않음. 재시도 중복 reload 방지. 기존 개인 캐시·로그인·음악 데이터·Worker/Functions/Rules/RTDB 변경 없음.
- **검사:** [Product CI #44473822418](https://github.com/andrawing1212/soridraw-music/actions/runs/44473822418) SUCCESS, 기존 `verify-047-stale-chunk-recovery.mjs` 실제 VM 동작 시험: 정상 1회 새로고침, 중복 회피, 60초 안 같은 오류 재발 시 실제 오류 표기, 일반 Firebase 오류 미차단 PASS. 로그인 복구/뮤직노트/최근곡 관련 독립 기존 CI 성공 기록 확인. 별도 QA Cloudflare Worker 빌드 여부는 이번 Hosting 수정 합격 기준과 별개.
- **PREVIEW 배포 PASS:** Hosting 전용 [PR #1231](https://github.com/andrawing1212/soridraw-music/pull/1231) 병합 `1e6093303268aac815a33ff2d7906b68c472d869`; [Actions #44474307635](https://github.com/andrawing1212/soridraw-music/actions/runs/44474307635) SUCCESS. `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_EXACT_BUILD=PASS`, `TEST_PRODUCTION_UNCHANGED=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`. 공유 Worker·D1·R2·Functions·Rules·사용자 원본·TEST/PRODUCTION 변경 없음.
- **실검증 요망:** 사용자 모바일에서 `https://preview.soridraw.com` 최신 버전 적용 후 첫 진입과 일반 화면 이동 시 오류가 더 이상 순식간에 나타나지 않는지 확인. 자동 새로고침 한 번으로 정상 진입하는지, 로그인·보관곡 유지되는지 확인. 같은 F 오류가 계속 나오면 문구 또는 브라우저 콘솔 정보가 필요하며 정확한 오류를 확정하지 않은 채 다른 오류를 숨기지 않는다. 실제 모바일 실검증 전 사용자 문제 완전 해결 PASS 아님.

---

## CURRENT — APP722 최초 팔로우 변경 중복 요청 제거 PREVIEW Hosting PASS / 실사용 비용·PC↔모바일 QA 대기 (2026-11-19 KST)

- **승인 및 기준:** 디렉터 2026-11-19 새 개발 채팅에서 APP722 최초 팔로우 변경의 거절 요청·중복 상태 GET 최소화 승인. 시작 PREVIEW `50ceb0f705403a7b7b2f7bc82809c0a35058d25e`, APP721 5분 검증 캐시·팝업 RTDB 구독 안정화 및 기존 검사는 재사용.
- **원인:** 최초 인증 팔로우 상태 GET에는 이미 `followProtocol=354`와 `followRevision`이 있었지만 `exploreFollowOrdering354.ts`는 이를 사용하지 않았다. 최초 PUT/DELETE가 `FOLLOW_ORDER_REQUIRED`로 거절된 다음 같은 상태를 다시 GET하고 재전송하는 경로.
- **수정:** [PR #1227](https://github.com/andrawing1212/soridraw-music/pull/1227) 병합 `1a7f0965462cb1991eea92f3e45d41ea11e2ddee`. 기존 정확한 인증 GET의 revision을 pending·이전 in-flight GET 정합성 가드 통과 후 1회 재사용. 확실한 숫자·프로토콜 354만 신뢰, 이미 진행 중인 쓰기·더 최신 revision은 덮지 않음. 최초 60초 이내 일치한 경우 검증된 순서형 저장 1회, 오래된 첫 조회 정보·레거시/미검증 서버는 기존 거절/상태 확인 안전 경로로 복귀. 기존 서버 확정, 재시도 동일 ID, 충돌 시 정지, APP714 5초 마지막 클릭 묶음 저장 및 APP721 5분 재방문 캐시·단일 RTDB 구독 유지. 변경은 3개 파일(서비스 2·검사 1), Worker/Functions/Rules·D1/R2·사용자 원본 변경 없음.
- **검사:** [Follow-only #44441972601](https://github.com/andrawing1212/soridraw-music/actions/runs/44441972601) SUCCESS, [Product #44441972606](https://github.com/andrawing1212/soridraw-music/actions/runs/44441972606) SUCCESS. 기존 VM 검사기가 복수 export를 처리하지 못한 첫 실패는 동일 PR에서 `replaceAll`로 수정 후 재검사 PASS. 별도 Cloudflare owner QA Worker 빌드 실패는 변경하지 않은 시험용 Worker의 외부 체크로, 이번 클라이언트/Hosting 릴리스의 필수 검사와 구분.
- **PREVIEW Hosting 배포 PASS:** 배포 전용 [PR #1228](https://github.com/andrawing1212/soridraw-music/pull/1228) 병합 `78bb376db0794ce199099ebf6d1e52569758014a`, [Actions #44442378192](https://github.com/andrawing1212/soridraw-music/actions/runs/44442378192) SUCCESS. `LOCKED_PREVIEW_SHA=78bb376d...`, `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_EXACT_BUILD=PASS`, `TEST_PRODUCTION_UNCHANGED=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`. 공유 Worker/D1/R2/Functions/Rules·TEST·PRODUCTION 미변경.
- **실검증 요망:** 로그인한 `preview.soridraw.com` PC에서 CACHE LIVE **진단 수치만** 초기화하고, 타인 공개프로필에 진입해 첫 팔로우 1회 클릭·마지막 클릭+5초 확정 뒤 `팔로우 변경` 요청과 `팔로우 상태 확인` GET 횟수·D1 R/W·R2 A/B 비교. **60초 이내 조회한 프로필**에서 최초 저장 시 거절 요청과 추가 상태 GET 없이 한 번에 완료되는지 확인. 이어 PC↔모바일와 상대방 팔로워 숫자/목록이 서버 확정 뒤 맞는지, 취소 후 복구가 되는지 확인. 이번 결과는 코드 검사 및 Hosting PASS이며 사용자 실기기·물리 과금 절감 PASS가 아님. 검증 후 근거 없는 새 작업·PRODUCTION 승격 금지.

---

## CURRENT — APP721 팔로우 5분 상태 캐시·팝업 RTDB 재구독 중복 제거 PREVIEW Hosting PASS / 실기기 비용 QA 대기 (2026-11-19 KST)

- **디렉터 승인:** 2026-11-18 23:28:13 UTC. APP720 기준 RTDB 확인된 팔로우 상태 캐시 120→300초 확대와 불필요한 중복비용 점검. PREVIEW 일반 앱 코드만 수정, 공유 사용자 원본·Worker/D1/R2/RTDB Rules/Functions·TEST/PRODUCTION 변경 금지.
- **수정:** [PR #1224](https://github.com/andrawing1212/soridraw-music/pull/1224) 병합 `702ca752574bd0d38726d5d01034714df2e8be9e`. `src/services/exploreFollowVisitReuse715.ts`에서 **검증된 canonical GET + 정상 동일계정 RTDB 구독**인 경우의 캐시만 **120,000ms→300,000ms**. APP715 기본 10초, 계정·대상 분리, 앱 다시 로드/탭 숨김/연결 오류/offline→online/팔로우 클릭·확정 신호에서 캐시 무효화, pending/최근 선택 독립 정본 확인, 5분 만료 시 1회 GET 유지. 캐시 만료는 마지막 GET 시작시각 기준이며 재방문으로 연장되지 않음.
- **중복비용 발견·해결:** `ExplorePage`의 기존 `subscribeExploreFollowSync377` effect가 `[user?.uid, profileConnectionsOpen376]`에 묶여 팔로워·팔로잉 팝업 열기·닫기마다 동일 RTDB 구독을 해제·재구독했음. 이미 존재하는 `profileConnectionsOpen376Ref.current`로 최신 팝업 방향을 읽도록 수정, effect 의존성은 `[user?.uid]`만 남겨 재구독 원인 제거. 실제 변경 시 열린 목록만 갱신하는 보호 유지. 새 RTDB listener/Worker/D1/R2 요청/쓰기 0. 공개 프로필 서버 GET은 기존 APP716 동일 타깃 동시 요청 합치기 유지; 실패 복구 GET·본인 프로필 집계는 정확성을 위해 보존.
- **검사:** [Follow-only #44421731938](https://github.com/andrawing1212/soridraw-music/actions/runs/44421731938), [Cooldown #44421731921](https://github.com/andrawing1212/soridraw-music/actions/runs/44421731921), [Product #44421732045](https://github.com/andrawing1212/soridraw-music/actions/runs/44421732045) SUCCESS. APP721 120초 계속 캐시·299999ms HIT·300000ms MISS, RTDB 연결 끊김 기본 10초·계정/대상/동시 GET 분리, 팝업 무재구독·기존 정본 카운트 조정 검증 PASS.
- **PREVIEW Hosting 배포 PASS:** 단일 배포 트리거 [PR #1225](https://github.com/andrawing1212/soridraw-music/pull/1225) 병합 `8caf91c80c958fcab1a4875ced033ccb3210a69f`; [Actions #44422318111](https://github.com/andrawing1212/soridraw-music/actions/runs/44422318111) SUCCESS. `LOCKED_PREVIEW_SHA=8caf91c8...`, `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_EXACT_BUILD=PASS`, `TEST_PRODUCTION_UNCHANGED=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`. 공유 Worker/D1/R2/Functions/Rules 및 Hosting 이외 사용자 원본 수정 0. APP719 PREVIEW Worker 버전 `cfd40718-6ab5-4133-bdb2-fa69332d6810` 코드는 미변경.
- **실검증 요망:** 로그인한 PREVIEW PC에서 CACHE LIVE 진단값만 초기화→타인 공개 프로필 동일 대상을 반복 방문(2분 초과~5분 이내), 팔로워 팝업 열기·닫기를 반복해 상태 확인 Worker/D1/R2 추가 요청과 RTDB 재구독 재발 여부 확인. 5분 뒤 재방문하면 정본 재조회 1회는 정상. 다른 PC/모바일에서 팔로우·취소 최종 확정 뒤 5분 이내 상태·목록 반영, 오프라인/새로고침 정본 복구 확인. 본인 프로필 집계 및 공개 첫보기 등 **별도 경로를 동일 팔로우 상태 GET 비용으로 혼동 금지**. 코드·Hosting 검증 PASS이지 사용자 실기기/Cloudflare 물리 과금 PASS 아님. 사용자 증거 전 신규 변경·PRODUCTION 승격 금지.

---

## CURRENT — APP720 PREVIEW 팔로우 상태 재방문 RTDB 확인 기반 로컬 재사용 배포 PASS / 실제 비용·동기화 검증 요망 (2026-11-19 KST)

- **승인:** 2026-11-18 22:43:38 UTC 디렉터가 기존 RTDB 확정 신호·로컬 캐시를 활용해 팔로우 상태 재방문 D1/R2 비용 최소화, 동기화·오프라인 복구 보호, 필수 검사 후 **PREVIEW Hosting만** 적용 승인. 공유 Worker/D1/R2/RTDB Rules/Functions/사용자 원본·TEST·PRODUCTION 변경 금지.
- **코드/병합:** [APP720 PR #1220](https://github.com/andrawing1212/soridraw-music/pull/1220) 병합 `5b90f5c351a0fb7daa6c97da531dd713aa1e5125`. 기존 단일 `userSync/{viewer}/exploreFollow` 구독에서 onValue 준비/오류 상태만 관찰, **새 RTDB 리스너·조회·쓰기·폴링·타이머 0**. `ExplorePage`/visit reuse의 기존 10초 캐시는 유지하며, **정확한 canonical GET `countVerified661===true` + 보이는 온라인 탭 + 동일 계정 정상 RTDB 구독**이 확인된 경우에만 최대 **120초** 재사용. pending/recent choice, 실제 클릭, 새 RTDB 확정 변경/공개 프로필 새 revision, 탭 숨김, offline→online, 구독 오류, 계정 전환 시 기존 canonical 재확인으로 복구. last-only RTDB 알림은 이력 전체가 아니므로 무기한 캐시 금지.
- **검사:** [Follow-only #44415650289](https://github.com/andrawing1212/soridraw-music/actions/runs/44415650289) SUCCESS, [Cooldown #44415650292](https://github.com/andrawing1212/soridraw-music/actions/runs/44415650292) SUCCESS, [Product #44415650250](https://github.com/andrawing1212/soridraw-music/actions/runs/44415650250) SUCCESS. APP720 전용 TypeScript 실행 기반 VM: 정상 RTDB + verified 상태 10→120초, 미검증/오류 10초 fallback, 오래된 GET/새 클릭 invalidation, 단일 RTDB 구독/변경 수신/오류, 계정·대상 분리, 동시 GET 병합 PASS. 최초 소스에서 이전 회귀 테스트의 정확한 기존 unsubscribe 문구를 복원하고 동일 PR에서 재검사 후 병합.
- **PREVIEW Hosting 배포 PASS:** [트리거 PR #1221](https://github.com/andrawing1212/soridraw-music/pull/1221) 병합 `7608e4146d19f19cf5d763830b55dd22e45e85b1`, [Actions #44416194658](https://github.com/andrawing1212/soridraw-music/actions/runs/44416194658) SUCCESS. `LOCKED_PREVIEW_SHA=7608e414...`, `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_EXACT_BUILD=PASS`, `TEST_PRODUCTION_UNCHANGED=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`. APP719 PREVIEW Worker `cfd40718-6ab5-4133-bdb2-fa69332d6810`에 대한 배포는 수행하지 않았음.
- **2026-11-19 APP720 사용자 영상 부분 실검증:** 업로드된 `20261118-2303-16.0861299.mp4`(약 129초), 한 PC 세션의 CACHE LIVE 진단 **초기화 후** 시점별 확인. 약 10초에 소울포스뮤직 프로필 최초 팔로우 상태 GET **Worker 1/D1 쿼리 R1·행 R2/R2 B5**; 40~50초 반복 방문에도 해당 GET/행 비용 동일. 약 55초 다른 프로필(Andy.J) 방문으로 상태 GET 누적 **Worker 2/D1 쿼리 R2·행 R4/R2 B10**, 약 90~100초 기존 소울포스뮤직으로 돌아와도 누적값 그대로 **변경 없는 동일 프로필 재방문에 추가 D1/R2 0 확인**. 약 110초 팔로우 변경 1건 **D1 쿼리 R1/W1·행 R6/W1·R2 A6/B10**, 영상 끝까지 상태 확인 GET 총 2회/행 R4 유지. 합계 Cloudflare 앱 Worker 5/D1 쿼리 R3 W1/행 R10 W1/R2 A6 B20(상태 확인 + 변경 포함). 화면 버튼은 `팔로우`→`팔로잉`, 해당 대상의 팔로워 수 1→2로 표시. **판정: 변경 없는 같은 프로필의 10초 초과 재방문 Worker/D1/R2 R0 부분 PASS; APP719 상태 확인 1회당 D1 행 R2 유지.** 두 GET은 서로 다른 프로필 각각 1회임. `CACHE LIVE`는 앱 응답 기반 누적 진단이며 Cloudflare 청구 대시보드와 동일한 독립 물리 측정이라고 주장하지 않음. 단일 PC 영상이므로 **타 기기/PC↔모바일 수렴, 120초 초과 재확인, offline/online 복구, 취소 경로는 미확인**. 정상 확인 근거 없는 추가 코드·배포는 없음.
- **실검증 요망:** 실제 PREVIEW 로그인 계정에서 CACHE LIVE **진단 수치만 초기화** 후 변경 없는 **타인 공개 프로필**에 (1) 10초 이전, (2) 10초 초과~120초 이내, (3) 120초 이후 재방문 시 '팔로우 상태 확인' GET과 D1 행 R/W·R2 A/B 수치 비교. 리스너가 아직 준비되지 않거나 서버에서 정확한 count envelope를 반환하지 않으면 기존 10초로 fallback하는 것은 정상. 이어 PC↔모바일 타 기기의 팔로우·취소 확정 신호, offline→online, 계정 전환·새 탭 재진입 시 정본 복구 확인. **서버 물리 비용·실기기 기능은 아직 PASS 아님.** 이후 새로운 독립 변경은 별도 승인.
 
---

## CURRENT — APP719 PREVIEW 팔로우 공통 D1 오버레이 조회 최적화 배포 PASS / 실제 계정 rows_read 실검증 요망 (2026-11-19 KST)

- **승인:** 2026-11-18 18:23:43 UTC 디렉터가 팔로우 상태 확인·팔로우 변경 공통 D1 조회문 최소 수정, 필수 검사, PREVIEW Worker 적용·실측·필요 시 롤백 승인. 사용자 원본·TEST·PRODUCTION 변경 금지.
- **소스·릴리스:** [APP719 PR #1217](https://github.com/andrawing1212/soridraw-music/pull/1217) 병합 `e89db8df6362d34391986f3ca422a331600294b3`; [배포 트리거 PR #1218](https://github.com/andrawing1212/soridraw-music/pull/1218) 병합 `7d892b0a2380861c25baeb06e0defb0edb9220b6`. GitHub 정본 Worker의 전체 파일/sha는 변경하지 않음.
- **PREVIEW Worker 배포 PASS:** [Actions #44371313856](https://github.com/andrawing1212/soridraw-music/actions/runs/44371313856) SUCCESS. 활성 Explore `07230f46-4b91-4162-bba8-195465f5f689` → `cfd40718-6ab5-4133-bdb2-fa69332d6810` 100%; 이전 버전은 정확한 롤백 기준. 15모듈 중 `preview-entry.mjs` 안 `readEffectiveFollowMembership348` 단일 함수만 교체. 기존 모듈 SHA `0d6853d7...`, 새 SHA `1692f74f...` 고정 검증 PASS; 다른 14모듈·기존 바인딩·런타임·protected 3 Worker 불변. 무인증 GET 차단 PASS, 자동 롤백 불필요.
- **기능·비용 검사:** [Follow-only #44370329447](https://github.com/andrawing1212/soridraw-music/actions/runs/44370329447), [수정 최종 Follow #44370791503](https://github.com/andrawing1212/soridraw-music/actions/runs/44370791503), [배포 가드 #44370791635](https://github.com/andrawing1212/soridraw-music/actions/runs/44370791635) PASS. 실제 SQLite 실행 계획에서 동일 PK overlay 인덱스 **SEARCH 3→1**, baseline indexed read와 결과/순서 tombstone/복구/팔로우·취소/noop 일치, D1/R2 쓰기 변화 0. 이는 **실제 Cloudflare D1 rows_read 감소 실측이 아님**.
- **보호:** TEST Explore·PRODUCTION Explore·PREVIEW Owner Worker 변경 0. 공유 D1/R2/RTDB/Functions/Rules/사용자 원본 스키마 변경·쓰기·마이그레이션·삭제 0. APP713 OFF, APP714 +5초, APP715/716 재방문 캐시, APP717 상태 GET 최적화, APP718 mutation R2 절감 유지. PREVIEW Hosting 변경 0.
- **실검증 요망:** PREVIEW 로그인 계정으로 진단 **수치만 초기화**→(A) 공개 프로필 방문·나오기·재방문에서 `팔로우 상태 확인` 한 건당 D1 쿼리 R/W·**행** R/W·R2 Class B/A 비교→(B) 팔로우 1회, 마지막 클릭+5초 뒤 `팔로우 변경` 같은 수치→(C) 취소 1회 동일. PC↔모바일 실제 자동 수렴·팔로워 수·목록 정확성 아직 PASS 아님. 10초 캐시 만료 후의 새 상태 GET 자체는 APP719 범위 밖으로 발생할 수 있음. 실제 사용자 동작·비용 실패가 확인되면 현재 활성 버전 확인 후 `07230f46...` 복구.
 
---

## CURRENT — APP718 PREVIEW 팔로우 변경 R2 비용 절감 서버 배포 PASS / 실제 기기 검증 요망 (2026-11-19 KST)

- **승인:** 2026-11-18 17:53:15 UTC 디렉터가 APP718 [PR #1214](https://github.com/andrawing1212/soridraw-music/pull/1214) 병합·PREVIEW Explore Worker 함수 두 개 적용·실측·오류 시 롤백 승인. 공유 사용자 데이터·TEST·PRODUCTION·Firebase 변경은 금지.
- **코드/릴리스:** PR #1214 병합 `5fe7a2c052986d17251f80715da154cf9b5924b3`. 단일 목적 배포 트리거 [PR #1215](https://github.com/andrawing1212/soridraw-music/pull/1215) 병합 `4f20e734f21d22c1af9a4b133dc1f6ac0b569e91`.
- **서버 배포 PASS:** [Actions #44365313822](https://github.com/andrawing1212/soridraw-music/actions/runs/44365313822) SUCCESS. PREVIEW Explore 활성 버전 `f35c6924-05f0-4435-ad35-3c37699865ae` → `07230f46-4b91-4162-bba8-195465f5f689` 100%. 정확한 구버전 롤백 보존, 자동 롤백 불필요. 15개 모듈 중 `preview-entry.mjs`의 `orchestrateFollowOverlay354`와 `handleFollowOverlay354`만 변경. 원본 모듈 SHA `4a81b779...`, 새 모듈 SHA `0d6853d7...` 고정 PASS. 다른 14모듈·바인딩·런타임 동일.
- **보호:** TEST Explore·PRODUCTION Explore·PREVIEW Owner 버전 불변 PASS. D1/R2/RTDB/Functions/Rules/사용자 데이터 이전·수정·삭제 0. APP713 OFF, APP714 +5초, APP715/716 캐시, 좋아요 및 PREVIEW Hosting 변경 없음.
- **검사와 비용:** [팔로우 #44364514197](https://github.com/andrawing1212/soridraw-music/actions/runs/44364514197) PASS, [릴리스 도구 #44364514179](https://github.com/andrawing1212/soridraw-music/actions/runs/44364514179) PASS. 정본 함수 기반 격리 시험의 정상 변경 R2 GET **9→7(-2)**, R2 PUT **6→6**, D1 관계 변경 **1→1**. 과거 사용자 영상에서 팔로우 변경 R2 Class B 13 → **11회는 예상**, 실제 인증 요청의 측정값 아님. D1 R/W·행 R/W·R2 Class B/A와 PC↔모바일 자동 수렴은 아직 실검증 PASS 아님.
- **실검증 요망:** PREVIEW 본계정에서 관리자 CACHE LIVE 초기화→공개 프로필 한 건 팔로우→마지막 클릭+5초 뒤 D1 R/W·D1 행 R/W·R2 B/A 증가분과 상대 계정 PC↔모바일 팔로워 숫자/목록 확인. 이어 취소 1회 동일하게 확인. 불필요한 새로고침·페이지 재진입을 섞지 말 것. 문제가 확인되면 정확한 활성 버전 확인 후 `f35c6924...` 안전 롤백. 이 영상이 오기 전에는 전체 사용자 실사용 PASS 선언 금지.

---

## CURRENT — APP717 PREVIEW 팔로우 상태 확인 R2 읽기 비용 후보 배포 PASS / PC·모바일 실검증 요망 (2026-11-19 KST)

- **명시적 승인:** 2026-11-18 16:35 UTC 디렉터가 실제 이용자 0명인 PREVIEW에서 팔로우 상태 확인 함수 한 개만 안전하게 적용·검증·문제 시 복구하도록 승인. 공유 원본을 지우거나 TEST/PRODUCTION으로 승격한 승인 아님.
- **기준 코드:** APP717 [PR #1211](https://github.com/andrawing1212/soridraw-music/pull/1211) 병합 `b8d24b7e0f82bfc855033e696844f38adb3e6484`; 자동 런타임 적용 경로는 단일 목적 트리거 [PR #1212](https://github.com/andrawing1212/soridraw-music/pull/1212) 병합 `416a658b7bd91d962e117662b24025e130a42d34`. GitHub canonical Worker의 전체 소스·고정 checksum과 앱 Hosting은 변경하지 않고, **활성된 15모듈 중 `preview-entry.mjs` 안 `readFollowStateSnapshot354` 함수만 교체**.
- **서버 배포 PASS:** [Actions #44353338942](https://github.com/andrawing1212/soridraw-music/actions/runs/44353338942) SUCCESS. PREVIEW Explore Worker 활성 버전 `a28c1391-1d98-41fb-b9c4-8f51aa19e0a0` → `f35c6924-05f0-4435-ad35-3c37699865ae` (100%). 이전 버전은 정확한 롤백 기준으로 유지; 자동 롤백 불필요. preflight 원본 모듈 SHA `57ef11a2...`, 교체 후 SHA `4a81b779...`, 기존 바인딩·런타임 및 다른 14개 모듈 일치 PASS.
- **보호 범위:** TEST Explore `ddd2255a-75cc-4db9-8905-b47338558cb0`, PRODUCTION Explore `af81502a-298d-4ec6-bc2a-0c529d6dc29e`, PREVIEW Owner `1e987bc3-36d3-4bb0-861f-4df17f536592` 모두 변경 없음 PASS. 공유 D1/R2/RTDB/Functions/Rules·사용자 원본 수정, migration/backfill/delete 0. 앱 APP713 OFF, APP714 마지막 클릭+5초, APP715/716 재방문 캐시·중복 GET, 좋아요 유지.
- **검사:** [팔로우 전용 #44352270263](https://github.com/andrawing1212/soridraw-music/actions/runs/44352270263) PASS, [제품 품질 #44352270342](https://github.com/andrawing1212/soridraw-music/actions/runs/44352270342) PASS, [실제 활성 함수 정합성 #44352270225](https://github.com/andrawing1212/soridraw-music/actions/runs/44352270225) PASS, [원함수 단위 복구·동시 변경 #44335565175](https://github.com/andrawing1212/soridraw-music/actions/runs/44335565175) PASS. 별도 QA Owner Worker Build 기존 FAIL은 변경 대상과 무관.
- **실검증 요망:** 배포 뒤 실제 로그인 계정에서 기존 CACHE LIVE 방식대로 초기화→다른 사람 공개프로필 재방문(상태 확인)→한 번 팔로우/취소 후 5초+ 기다림. 상태 확인 1회당 R2 B **6→5 예상(실측 미확인)**, 팔로우 변경 R2 B 13/A 6은 이번 수정 범위 밖. PC↔모바일 자동 동기화 및 상대방 팔로워 숫자/목록 정확성은 사용자 확인 전 PASS 금지. 오류가 확인되면 현재 `f35c6924...` 소유권을 확인하고 `a28c1391...`로 안전 복구. 기존 PASS 검사 반복 금지.

---

## CURRENT — APP714 팔로우 마지막 클릭 +5초, PREVIEW Hosting PASS (2026-11-18 KST)

- **사용자 명시 승인:** 팔로우·취소의 5초 정본 저장 기준을 기존 '첫 클릭 +5초'에서 정상 Explore 좋아요 app399의 **'마지막 실제 클릭 +5초'**로 통일. 버튼은 즉시 반응, 추가 클릭마다 지연 타이머 갱신, 원상 복귀는 최종 canonical 쓰기 W0. 11회 연속 토글 최종 1회 요청, 12회 원상 복귀 요청 0회 재현.
- **코드:** [PR #1198](https://github.com/andrawing1212/soridraw-music/pull/1198) 병합 `178f41d6e8e86f552a06c051392e07dc7d0255f4`; `src/services/exploreFollowBatchService380.ts`의 신규 클릭 시 `updatedAt`만 갱신. 복원·리마운트는 기존 `restoredUpdatedAt` 보호로 시계 재시작 금지. 기존 APP712 pagehide keepalive·local outbox·서버 확정·RTDB 소유자/공개 알림·cooldown 유지.
- **검사:** [Follow-only #44169212774](https://github.com/andrawing1212/soridraw-music/actions/runs/44169212774) SUCCESS (389 연속 클릭/원상 복귀, 387, 681, 빌드 등); [race #44169213001](https://github.com/andrawing1212/soridraw-music/actions/runs/44169213001) SUCCESS; [cooldown #44169212834](https://github.com/andrawing1212/soridraw-music/actions/runs/44169212834) SUCCESS; [product #44169212923](https://github.com/andrawing1212/soridraw-music/actions/runs/44169212923) SUCCESS.
- **PREVIEW 배포:** Hosting-only [PR #1199](https://github.com/andrawing1212/soridraw-music/pull/1199) 병합 `47a02319bff07e03fc29829f900ecc0c7a0819f1`; [Actions #44170038652](https://github.com/andrawing1212/soridraw-music/actions/runs/44170038652) SUCCESS. `LOCKED_PREVIEW_SHA` 일치·`FIREBASE_PREVIEW_DEPLOY=PASS`·`PREVIEW_EXACT_BUILD=PASS`·`TEST_PRODUCTION_UNCHANGED=PASS`; 공유 RTDB Rules SKIPPED, Functions·Workers·D1/R2·사용자 원본 수정 없음.
- **좋아요 Stage416 5분 방식:** 코드는 후보로 남아 있으나 `STAGE416_PRIVATE_FIVE_MINUTE_ACTIVE=false` 및 `STAGE416_SHARED_RTDB_BATCH_ACTIVE=false`. 과거 app400–407 PC↔모바일 하트 불일치와 불완전한 서버 정착 검증으로 app408 롤백, app410 복원된 5초 canonical 경로 보호. 5분 재활성화는 별도 범위 승인 전 금지.
- **검증 한계:** 이번 변경은 오직 5초 시작점. 사용자의 실제 PC·모바일 클릭·닫기·동기화는 **실검증 요망**. 1초 안에 브라우저 종료 시 서버 접수 보장은 여전히 없음. **APP713 비활성 유지**, 본계정 카나리 재지정 금지. 이 기록은 APP713 긴급 복구 기록을 덮어쓰지 않음.

---

## CURRENT — 긴급 복구 완료: 본계정 APP713 철회, PREVIEW APP712 복귀 (2026-11-18 KST)

- **원인·조치:** 본계정 UID `rcZ2GZrBndOZzT8C635eiNBjYIJ2`를 신규 APP713 시험 계정으로 사용한 뒤 기존 팔로우 기능이 회귀했다는 사용자 영상 제보. 실사용 합격 전 활성화한 것은 개발 판단 오류. **APP713 전면 보류; 임의 재활성화 금지.**
- **PREVIEW 웹:** [긴급 복원 PR #1196](https://github.com/andrawing1212/soridraw-music/pull/1196) 병합 `cd0309ff882b4b75dc7849f4dd94ad9c9d283cf6`; APP713 클라이언트 스위치를 OFF하여 모든 계정이 기존 APP712 처리 경로를 사용. [PREVIEW Hosting #44164843678](https://github.com/andrawing1212/soridraw-music/actions/runs/44164843678) **SUCCESS**. 공유 RTDB Rules·Functions·사용자 원본 변경 없음.
- **PREVIEW Cloudflare 복원 PASS:** [APP713 긴급 서버 복원 #44165158349](https://github.com/andrawing1212/soridraw-music/actions/runs/44165158349)에서 Explore 버전 `a28c1391-1d98-41fb-b9c4-8f51aa19e0a0`, owner 버전 `1e987bc3-36d3-4bb0-861f-4df17f536592` 각각 100% 활성화 PASS. TEST·PRODUCTION과 기존 DB/R2/RTDB 변경 없음.
- **Firebase 복원 PASS:** 신설 함수 `verifyExploreFollowActor713` 전용 활성 플래그 `SORIDRAW_FOLLOW_ACTOR_PROOF_713=0`(OFF), 이번에 추가한 신규 Cloud Run Service의 `allUsers roles/run.invoker` 권한 제거 PASS. 기존 다른 Functions·서비스 계정 IAM·공유 데이터 변경 없음.
- **검증 상태 구분:** **웹 Hosting 복원 PASS / Cloudflare 복원 PASS / 신규 Firebase 기능 OFF와 권한 철회 PASS**. 사용자 기기에서 실제 기존 APP712 복원 효과는 별도 미확인. 과거 APP712의 클릭 직후 창 닫기 자동 동기화 누락은 미해결 가능성이 있으므로, 이번 복구를 전체 팔로우 기능 수정 완료라고 주장하지 말 것.
- **다음 진행:** 새로운 작업 승인 없이 APP713 서버를 다시 켜거나 본계정을 카나리로 사용하지 말 것. 긴급 복구 후 원인 분석은 이미 제출된 `20261117-1956-38.2007783.mp4` 등 사용자 증거와 최신 실제 코드에서 **읽기 전용**부터 시작. 사용자에게 다른 계정 생성이나 공유 원본 데이터 수정 요구 금지.

---

## CURRENT — APP713 PREVIEW 단일 카나리 서버·Hosting 배포 PASS / PC·모바일 실검증 요망 (2026-11-18 KST)

- **최종 목표는 여전히 모든 로그인 사용자의 팔로우·취소 서버 확정 후 PC·모바일 자동 동기화.** 이번 APP713은 이 목표의 **승인된 단일 시험 계정** 단계만 완료. 해당 UID `rcZ2GZrBndOZzT8C635eiNBjYIJ2`만 새 클릭 서버 예약 경로를 사용하고 나머지 로그인 계정은 APP712 기존 경로 유지. 전면 배포·실사용 PASS 아님.
- **APP712 실패 재현:** 실제 영상에서 클릭 후 1초 내 창 닫기 시 상대방 자동 반영 실패, 재접속 후 반영. APP713은 클릭 시 서버가 지속성 예약을 받아 5초 뒤 마지막 상태를 정본에 쓰고, 브라우저가 닫혀도 서버 예약을 계속 처리하도록 수정. 서버 확정 전 타인에게 팔로워 숫자·신호를 발행하지 않음. 5초 내 원상복귀는 D1/R2 W0, APP711 예약 보호 유지.
- **Firebase 계정 재확인:** 신규 `verifyExploreFollowActor713` 한 개만 공유 Firebase `soridraw-app-866a5`에 생성. 승인된 변경은 이 함수의 Cloud Run `roles/run.invoker` 외부 호출 한 개뿐 ([Actions #44157796722](https://github.com/andrawing1212/soridraw-music/actions/runs/44157796722)); 기존 Functions/IAM/RTDB Rules·원본 데이터 무변경. 이 함수는 PREVIEW만, HMAC 서명·정확한 시험 UID·현재 Firebase Auth/Firestore 계정 생성세대/삭제/정지/토큰 취소 검증, 비정상 요청 거절, min instances 0 / max 2. 공개 호출은 거절 요청도 비용이 발생할 수 있으므로 비용 0으로 보고 금지.
- **PREVIEW Cloudflare 실제 활성 서버:** 단일 시험 계정 플래그로 owner `379a904e-abe4-4f37-abfb-3b50cf058190`, Explore `1ac63568-d7bf-427d-b655-5f510ac0ea76` 100%. 기존 DO migration tag `owner600_v1` / `v1` 보존, 기존 바인딩 유지, OPTIONS 204·무인증 POST 401 거절 PASS. [서버 활성 Actions #44160778959](https://github.com/andrawing1212/soridraw-music/actions/runs/44160778959). 이전 owner `1e987bc3-36d3-4bb0-861f-4df17f536592`, Explore `a28c1391-1d98-41fb-b9c4-8f51aa19e0a0`을 정확한 롤백 기준으로 보존.
- **앱·검사:** [PR #1193](https://github.com/andrawing1212/soridraw-music/pull/1193) squash 병합 `f3b1634de7f626b100810d95c9e7e1aefb270f46`; UI는 PREVIEW + 해당 시험 UID만 새 경로 선택. [APP713 집중 CI #44161735555](https://github.com/andrawing1212/soridraw-music/actions/runs/44161735555), 기존 팔로우 최신 경합 #44161750326·쿨다운 #44161750358·팔로우 전용 #44161750420 PASS. 사용자 원본 변경·전체조회·새 폴링 없음.
- **PREVIEW Hosting:** [배포 전용 PR #1194](https://github.com/andrawing1212/soridraw-music/pull/1194) 병합 `fe9e353376f1cbea47bbc12caa5e563df8f0296d`, [Actions #44162498949](https://github.com/andrawing1212/soridraw-music/actions/runs/44162498949) `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_EXACT_BUILD=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`, `TEST_PRODUCTION_UNCHANGED=PASS`. 실제 배포 주소 `https://preview.soridraw.com`. 공유 Functions/Worker는 이 Hosting 워크플로에서 재배포하지 않음.
- **실검증 요망 / 다음 판단:** 로그인된 시험 계정 A에서 PREVIEW 공개 프로필 B 팔로우 1회 클릭→**1초 안에 A 창 닫기**→A가 다시 접속하지 않은 채 B의 별도 PC/모바일에서 **5초 이후 팔로워 숫자·버튼·목록 자동 수렴** 확인. 이어 취소 및 5초 내 팔로우↔취소 원상복귀 W0를 필요한 범위에서만 확인. 이 사용자의 실사용 보고 전 APP713 전체 사용자 활성화 및 기능 PASS 선언 금지. 실패하면 해당 요청/서버 로그만 조사하고, 새 Hosting→APP712 이전 Hosting과 owner/Explore 이전 고정 버전으로 복구, 신규 함수 OFF 필요 여부 판단. TEST/PRODUCTION·사용자 원본 변경 금지.

---

## CURRENT — APP712 창 닫기 실사용 FAIL / 재접속 전 서버 확정 불능 (2026-11-18 KST)

- 사용자가 제공한 PREVIEW 110초 영상 `20261117-1726-00.3047372.mp4` 직접 분석. 오른쪽 사용자 브라우저에서 공개 프로필 팔로우 버튼 선택 후 창을 닫았을 때 왼쪽 상대방 팔로워 수 자동 반영에 실패. 약 38초 상대방 팔로워 1, 약 61초 재접속 후 상대방 팔로워 2. 영상 자체에는 네트워크 원본이 없으므로 `pagehide` 미발생 / 인증 사전준비 지연 / CORS OPTIONS 중단 / 본 요청 취소 중 어느 원인인지는 확정 불가. **창 종료 기능 실사용 FAIL**; 2번 연속 새로고침 검사는 사용자 PASS 보고로 재실행 금지.
- 소스상의 구조적 위험: APP712는 실제 브라우저 `pagehide`에 처음 `fetch(...,keepalive:true)`를 시도하며, 자격 증명 준비는 `primeExploreFollowExitAuth712()` 비동기; PREVIEW 앱 `preview.soridraw.com`에서 별도 workers.dev API에 Authorization·X-Firebase-AppCheck, PUT/DELETE 사용(CORS preflight 가능). 유효한 인증이 준비되지 않거나 종료 이전에 서버 접수되지 않으면 변경은 클라이언트 `localStorage`에만 남아 APP681 로그인 재접속 복구 후 확정됨. 기존 5초 정상 경로·APP711 503 재시도·데이터는 보호.
- APP712 [PR #1189](https://github.com/andrawing1212/soridraw-music/pull/1189) 코드/ [Actions #44135662944](https://github.com/andrawing1212/soridraw-music/actions/runs/44135662944) Hosting 자체는 PASS지만 **사용자 기능 FAIL은 별개**. 원인 재현 없이 이벤트 리스너를 무작정 늘리거나 전송을 확정 ACK로 위장하지 말 것. 사용자가 다시 접속하지 않아도 전달하려면 클릭 시 이미 서버가 수신한 지속성 있는 예약·최종상태 큐를 소유하도록 서버 설계를 검토해야 하며, 기존 W0 5초 최종선택·APP711 보호 및 추가 서버 비용·공유 Backend 변경 승인 경계를 따로 판단할 것. 현재 추가 코드 수정·공유 백엔드 배포 없음. 관리자 저장시간 조절은 보류.

---

## CURRENT — APP712 팔로우 새로고침·창 닫기 전송 PREVIEW Hosting 완료 / 실기기 HOLD (2026-11-18 KST)

- **승인 범위/원인:** 팔로우 클릭은 앱에 먼저 표시되고 5초 뒤 서버에 저장되지만, 기존 `flushPendingExploreFollowsForPageExit380`는 실제 문서 종료에 아무 동작을 하지 않았음. 사용자가 브라우저를 닫으면 미확정 선택은 그 기기의 localStorage에만 남아 같은 계정이 재접속해 APP681 복구가 실행될 때까지 상대방 서버 확정이 지연됐음.
- **수정:** [소스 PR #1189](https://github.com/andrawing1212/soridraw-music/pull/1189) 병합 `217613414982773cd7fea30340837f18a99cd951`. 실제 `pagehide`에서만 계정이 일치하고 최종적으로 변경된 미확정 팔로우를 준비된 Firebase Auth/AppCheck 헤더로 `fetch keepalive` 송신 시도. 5초 후 이미 진행 중인 PUT/DELETE에도 keepalive 적용. 미확인 응답은 성공으로 판단하지 않고 기존 localStorage outbox를 유지해 다음 접속 시 복구. 일반 SPA 이동 5초 유지, 원상복귀 W0, 서버 쿨다운/중복/APP711 DO 예약 보호, 기존 RTDB 서버 확정 신호 유지. 관리자 저장시간 기능 이번 작업 제외.
- **검사 PASS:** [팔로우 전용 Actions #44134914214](https://github.com/andrawing1212/soridraw-music/actions/runs/44134914214) TypeScript/빌드/APP712 종료·중복·W0·인증 경계 검사 성공. [최신 의도 경합 #44134915057](https://github.com/andrawing1212/soridraw-music/actions/runs/44134915057) PASS, [쿨다운 #44134913855](https://github.com/andrawing1212/soridraw-music/actions/runs/44134913855) PASS. 기존 APP711 서버 검증 재사용.
- **PREVIEW 배포:** [PR #1190](https://github.com/andrawing1212/soridraw-music/pull/1190) 병합, [Actions #44135662944](https://github.com/andrawing1212/soridraw-music/actions/runs/44135662944) SUCCESS. 실제 Hosting SHA `e881383ccb957978399892e34946e1b33a11db14`, `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_EXACT_BUILD=PASS`, 공유 RTDB Rules SKIPPED, TEST/PRODUCTION unchanged PASS. Cloudflare Worker, Functions, 공유 D1/R2/사용자 원본 수정 없음.
- **실검증 요망:** PREVIEW 실로그인 A가 B를 팔로우하고 1초 내 창 닫기, 별도 B PC/모바일의 자동 갱신; A 팔로우 후 새로고침 2~3회; 5초 직후 창 닫기; 5초 안에 팔로우↔취소 후 W0; 버튼·숫자·목록 일치. **현재 실제 PC/모바일 종료 수신 PASS는 미확인.** 브라우저/모바일 강제 종료에서는 cross-origin CORS preflight나 인증 준비로 keepalive가 실패할 수 있으며, 이 경우 앱은 미확정 기록을 안전하게 남기지만 사용자가 재접속하지 않는 상태의 100% 전달을 보장하지는 못함. 새 실패 증거가 나오면 그 경로만 최소 수정. 별도 관리자 저장시간 설정 작업은 승인 전 보류.

---

## CURRENT — APP711 팔로우 503 수정·PREVIEW 실사용 검증 완료 (2026-11-18 KST)

- 기준 preview 76821aa8e5a71cae34fea73d597bb93bcc93a386. APP710 진단 배포 PR #1183/#1184 완료, 읽기 전용 PR #1185/Actions 44120598139에서 실제 요청의 내부 실패가 operation-conflict임을 확인. Ray a5bfee994d881a23, 2026-11-17T15:57:36Z.
- 원인: 기존 예약과 같은 작업 ID/관계 revision/방향인데 별도로 변하는 공개 프로필 priorR2Revision까지 완전 일치를 요구함. 페이지 이동·reload 후 같은 작업 재시도에서 최신 프로필 버전이 달라지면 canonical 저장 전에 503. 실제 활성 owner 소스 SHA를 고정한 실행 테스트로 재현. CORS 오류는 이 실패 응답에 CORS 헤더가 없는 부수 현상.
- 최소 수정: 같은 불변 작업 + 프로필 버전 비역행이면 최초 예약과 최초 floor를 그대로 재사용. 서로 다른 작업/순서/세대/방향은 거절. 명시적인 인증 재요청으로 동일한 dead 예약만 새 generation으로 재예약해 알림 누락을 방지. 예약/알람 저장 성공 전 ACK 금지, 관련 없는 예약 보존, 큐 24/재시도 8 제한 유지. 데이터 초기화/강제 편집/새 polling 없음.
- 비용: 정상 중복 6회 storage write/alarm write 0 실행 확인. 추가 D1/R2/Functions 호출 없음. 중복 ACK 전 로컬 DO alarm 존재 확인 1회. dead 재요청만 기존 예약 재저장/알람 1회, 백그라운드 polling 없음.
- 검증: 활성 번들 및 원본 두 경로에서 재현/수정/중복/불변값 충돌/queue bound/8회 실패 후 재요청/알람 실패 시 ACK 거부/전달 검사 PASS. 기존 APP556/557/568 회귀 PASS. APP711 CI 44124884859(TypeScript/build 포함 공통 품질), 44124884759(팔로우 제한), 44124884595(정확한 활성 소스·예약 회귀) 모두 PASS. 배포 트리거 공통 검사 44125538099도 PASS.
- 활성: Explore a28c1391-1d98-41fb-b9c4-8f51aa19e0a0(APP710 진단) 유지. owner는 15981200-c988-44b7-8b20-73b777d4fe63 → **1e987bc3-36d3-4bb0-861f-4df17f536592** 100% 배포 완료. Actions 44125559531 성공, 2026-11-17T16:25:52Z. 단일 worker.js만 변경, 모든 바인딩·런타임·DO namespace 보존 및 TEST/PRODUCTION/Explore 불변 검사 PASS. 이전 owner 버전이 롤백 기준.
- 실사용 완료: 실제 로그인 PC PREVIEW에서 기존 실패 취소가 HTTP 200으로 성공(팔로워 2→1). 이어 팔로우 HTTP 200 → Explore 이동 → 새로고침 3회 → 소울포스뮤직 재진입(팔로워 2/팔로잉 1/팔로잉 버튼 유지) → 취소 HTTP 200 → 마지막 새로고침 뒤 팔로워 1/팔로잉 1/팔로우 버튼 유지. 실제 모바일도 동일 계정에서 버튼·팔로워 1·팔로잉 1 모두 일치한다고 사용자가 확인.
- GitHub: 수정 PR #1186(merge 42784907c3109d183e1edfaab6b56f14e9f13f07), 배포 PR #1187(merge **0ef42faa013ee329f0288cda29118b97cd263baa**). 검증 주소 https://preview.soridraw.com . Hosting/Functions/Rules/main/TEST/PRODUCTION 변경 없음. Firebase 기존 연결·Rules 읽기 전용 CI 확인 PASS. 사용자 원본 강제 수정/초기화 없음; 실사용 검증에서 승인된 정상 follow/unfollow만 수행.
- 범위 한계: 실제 과금 계정의 장기 트래픽 비용 측정이나 전체 기능 재감사는 수행하지 않음. 이번 수정의 격리 비용 회귀와 기존 알림 검증을 재사용. 예약 오류 응답의 CORS 헤더 자체는 변경하지 않았고, 재현된 정상 요청에서는 503/CORS 오류가 사라짐. 향후 다른 내부 실패가 생기면 APP710 고정 코드 로그로 구분 가능.
- 다음: 본 수정의 PREVIEW 완료. TEST/PRODUCTION 승격은 별도 사용자 명령 전까지 하지 않음.

### 이번 작업 변경 파일 / 누적 변경 파일

이번 팔로우 503 요청의 누적 기준은 preview 8a95052dc022de2ed82b406a9ad6f2cdc9039f54이며, 두 목록은 동일한 아래 15개 파일이다. 중단·재개는 새 세션으로 초기화하지 않았다.

- `.deploy/app710-preview-follow-reservation-diagnostic.trigger`
- `.deploy/app711-preview-follow-reservation-retry.trigger`
- `.github/workflows/app705-one-ray-503-readonly.yml`
- `.github/workflows/app709-public-reservation-source-readonly.yml`
- `.github/workflows/app710-preview-follow-reservation-diagnostic.yml`
- `.github/workflows/app711-preview-follow-reservation-retry.yml`
- `DOCS/CURRENT_RELEASE_STATE.md`
- `cloudflare/explore-worker/runtime/owner-follow-recovery-556.mjs`
- `scripts/app710-preview-follow-reservation-diagnostic-release.mjs`
- `scripts/app711-preview-follow-reservation-retry-release.mjs`
- `scripts/fixtures/owner-follow660/owner-follow-service-active710.mjs`
- `scripts/lib/follow-reservation-diagnostic-710.mjs`
- `scripts/lib/follow-reservation-retry-711.mjs`
- `scripts/verify-710-follow-reservation-diagnostic.mjs`
- `scripts/verify-711-follow-reservation-retry.mjs`

## CURRENT — APP669 제3자 팔로우 숫자 서버 정본 증명·발행 연결 소스, 활성 배포 HOLD (2026-11-15 KST)

- **승인된 목표 유지:** A가 B를 팔로우/취소하면 B 소유자뿐 아니라 C 방문자의 팔로워 숫자, A의 팔로잉 및 공개 방문자 숫자가 실제 확정 후 자동 갱신되고 첫 진입·PC↔모바일·페이지 이동에도 동일해야 함. APP668까지 방문자 코드가 OFF인 상태로 병합됨. **실기기/전 기능 PASS 아님.**
- **원인 진단:** APP667은 HMAC 형태·카운터·순서 계약만 가지고 있어 실제 D1 확정 관계와 최신 R2/현재 Auth 계정 세대가 검증됐다는 증거는 아님. APP668은 React ref가 인증 GET 성공으로 변경되어도 `profile?.uid`가 같으면 listener effect가 재실행되지 않을 수 있어 첫 구독이 누락되는 경합이 있었음.
- **코드 작업:** [PR #1069](https://github.com/andrawing1212/soridraw-music/pull/1069)에서 이미 존재하는 APP557 확정 intent 증명을 먼저 재사용, 딱 2명 public_profiles D1 행 + 2개 R2 프로필의 exact/pending 없는 숫자·개별 revision을 증명하고 PREVIEW 전용 도메인 HMAC로 Firebase Functions 수신기에 전달하는 소스 작성. Functions는 Firebase Auth 실제 UID 생성 시점에서 세대를 직접 계산해 기존 owner-epoch 등록 여부와 무관하게 동작하고, users Firestore 계정 삭제 진행/완료·정지 상태면 신호 발행 금지. APP667 서버 트랜잭션 멱등·재전송 유지. Auth 삭제 이벤트에서는 삭제된 세대의 RTDB 공개 신호만 제거하도록 세대 CAS 준비. APP668 방문자 수신기 장착 경합은 인증 GET 완료 상태로 해결. 추가 전역 폴링·전체 조회·D1 쓰기·원본 변경 없음.
- **현재 미활성:** Function 엔드포인트·Auth 삭제 훅·클라이언트 구독은 컴파일 OFF 또는 런타임 OFF, 현재 활성 Cloudflare Worker/DO 수신 경로에는 APP669을 연결하지 않음. RTDB 보안 규칙과 Hosting/TEST/PRODUCTION 변경 없음. PR 병합 자체가 실제 사용자 기능 활성화가 아님.
- **검증/배포 차단:** 실제 활성 PREVIEW Worker/DO 모듈·바인딩과 RTDB Rules를 읽기 전용 확인하는 신규 Workflow를 추가해 보호된 preview HEAD에서 실행하도록 설계. Functions 타입·서명·고객 계정 삭제·R2/D1 증명·재전송 검사 완료 및 정확한 활성 버전 기준 배포와 Rules 증분·계정 삭제 수신 훅 검증 뒤에만 ENABLE 가능. 기존 사용자에게 같은 A/B/C 테스트 반복 요청 금지. 테스트/검증 결과는 Actions 기록 기준으로 별도 확인.
 
---

## CURRENT — APP668 제3자 프로필 공개 팔로우 숫자 수신 경로 구현, 서버 활성화 HOLD (2026-11-15 KST)

- **현재 목표·미완료:** A 팔로우/취소 후 B 소유자와 C 방문자 화면 양쪽 숫자가 서버 확정 시 자동 수렴, PC↔모바일 첫 진입·페이지 이동 일관. **완료/실기기 PASS 아님.**
- **코드:** [PR #1068](https://github.com/andrawing1212/soridraw-music/pull/1068)에서 공개 프로필별 RTDB 숫자 수신, 순서·세대·필드 검증, 방문 중일 때만 구독, 뒤늦은 retained snapshot의 인증된 first-view GET 덮어쓰기 금지, pending follow 낙관치 보호, 확인된 변경만 공개 프로필·캐시·팔로워·팔로잉 수 갱신. 전체 Feed/목록 재조회나 신규 주기 폴링·D1/R2 조회·쓰기 없음.
- **안전한 분리:** `PUBLIC_FOLLOW_VISITOR_668_ENABLED=false` 유지. 현재 활성 RTDB Rules에 해당 공개 경로가 없고 APP667 발행기 역시 active Functions/Worker에 미연결이므로, 방문자 수신 listener는 실제 앱에서 **실행되지 않음**. owner-private RTDB는 방문자에게 공개하지 않음. 공유 규칙/Functions/Worker·원본 데이터·TEST·PRODUCTION 불변.
- **검사:** [팔로우 전용 #43699970377](https://github.com/andrawing1212/soridraw-music/actions/runs/43699970377), [팔로우 쿨다운·권한 #43699970358](https://github.com/andrawing1212/soridraw-music/actions/runs/43699970358), [제품 품질 #43699970359](https://github.com/andrawing1212/soridraw-music/actions/runs/43699970359) SUCCESS. APP667 issuer/Rules-plan 테스트 PASS 재사용, 공유 서버 활성화 검증과는 별개.
- **출시 차단:** 기존 PREVIEW Worker/DO가 증명 가능한 committed pair + 두 R2 확정 revision + Auth incarnation 및 공개 상태를 서명 발행하도록 정확한 활성 버전 기준으로 연결해야 함. Firebase 수신 endpoint·클라이언트 공개 읽기 Rules를 공유 환경과 호환되게 배포해야 하고, 계정 삭제/비공개 전환 때 과거 공개 신호를 노출하지 않도록 확실한 삭제 또는 접근 차단도 필요. 현재 `database.rules.json` 전체는 active와 불일치하므로 전체 교체 금지. 이번 PR은 source-only, Hosting 배포 트리거 없음. 실제 A/B/C 기기 테스트는 기능 활성화 후 변경 경로만 진행.

---

## CURRENT — APP667 공개 프로필 팔로우 정본 신호 발행기·보안 규칙 증분 계획 SOURCE-ONLY (2026-11-15 KST)

- **현재 승인 목표:** A가 B를 팔로우/취소하면 A의 팔로잉·B의 팔로워 수와 C가 방문 중인 B의 공개 프로필 숫자까지 서버 확정 후 모달/새로고침 없이 갱신; 첫 진입·페이지 이동·PC↔모바일 동일 숫자. **전체 기능은 여전히 미완료.**
- **기존 APP666 PREVIEW Hosting 배포 확인:** [Actions #43689245264](https://github.com/andrawing1212/soridraw-music/actions/runs/43689245264) SUCCESS, 배포 `648bf8f9f9fae06c2547b6cf4d63eb85274ff36b`, `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_EXACT_BUILD=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`, `TEST_PRODUCTION_UNCHANGED=PASS`. 실기기 PASS 아님.
- **APP667 변경:** [PR #1067](https://github.com/andrawing1212/soridraw-music/pull/1067)에서 기존 APP663 데이터 계약을 활용한 `functions/src/explorePublicFollowSignal667.ts` SOURCE-ONLY 발행기 추가. 서명된 actor+target **확정·exact·pending 0·public true** 짝만 수용. 같은 commitId·프로필별 독립 R2 revision/계정 generation, 중복·역순·같은 revision 충돌 거부, 첫 프로필 RTDB 적용 후 둘째 실패 시 같은 원본 재전송으로 복구 가능. 공개 숫자/순서 정보만 보관, 개별 목록/관계·인증 epoch 비노출. RTDB 트랜잭션 최대 2개이며 RTDB 읽기·쓰기 비용은 0이라고 주장하지 않음. 새 D1/R2 조회·쓰기 없음.
- **Rules 준비:** `scripts/lib/public-follow-rules-667.mjs`는 **현재 활성 Rules GET 결과를 입력받아 새 공개 숫자 경로 하나만 추가하는 순수 계획 함수**로 작성. 기존 owner-private·userSync·좋아요/공개·기타 ACL 불변 요구 및 상충 규칙이면 중단. `database.rules.json`을 실제 Rules 전체에 덮어쓰지 않음. 앱·Worker·Functions export·공유 RTDB Rules·사용자 데이터 **변경/배포 없음**.
- **검증:** [Follow-only #43691477090](https://github.com/andrawing1212/soridraw-music/actions/runs/43691477090) SUCCESS, 공개 신호 원본/재전송/개별 프로필 정본·증분 ACL 단위검사 포함. 제품 품질 결과는 별도 확인. 기존 APP660/662/665/666 서버/Hosting PASS 재검사 금지.
- **출시 차단점:** 실제 Cloudflare Worker의 *확정된 두 프로필 R2+operation ID+generation*을 HMAC 신호로 만드는 issuer·기존 DO 내구성 전달 연결, Firebase 수신 endpoint, 활성 Rules 증분 적용, 클라이언트 방문 프로필 구독과 공개→비공개/계정 삭제 시 알림 철회·Auth 세대 보호가 아직 없음. APP667을 PREVIEW 실시간 동기화 PASS로 표시 금지. 활성 공용 백엔드와 TEST/PRODUCTION 데이터 공유 위험 때문에 미검증 상태로 공유 배포 금지. 신규 사용자 반복 테스트 요청하지 않음.

---

## CURRENT — APP666 방문자 첫 진입 팔로우 숫자 정본 우선 / PREVIEW Hosting 배포 진행 (2026-11-15 KST)

- **디렉터 승인 목표 유지:** 첫 진입 PC·모바일 팔로워·팔로잉 수 동일, 모달 없이 서버 확정 변경 자동 반영, 새로고침·프로필 이동 후 최신 정본 유지, 방문 중인 타인의 공개 프로필 실시간 변경까지 완성. **전체 사용자 실기기 PASS 아님.**
- **코드 수정:** [PR #1065](https://github.com/andrawing1212/soridraw-music/pull/1065) 병합 (`e4a2f0eaf8f6af7b55f25277fde95a962088d9fc`). 방문자 최초 프로필 캐시(R2) 화면을 별도 인증된 기존 `follow-state` GET보다 먼저 표시하지 않고, 응답 중 먼저 도착한 재검증 결과도 인증된 숫자 확인 후 적용. 이후 늦은 first-view 재검증이 이미 확인된 팔로워·팔로잉 숫자를 덮어쓰지 못하도록 보호. GET 추가 0, RTDB/D1 읽기·쓰기/폴링 추가 0. 인증 GET 실패 시 기존 캐시·오류 안내 유지. 소유자 전용 APP665·actor APP662 및 정상 기능 불변.
- **검사 재사용:** [팔로우 전용 #43689005472](https://github.com/andrawing1212/soridraw-music/actions/runs/43689005472), [쿨다운·보안 규칙 에뮬레이터 #43689005438](https://github.com/andrawing1212/soridraw-music/actions/runs/43689005438), [제품 품질 #43689005458](https://github.com/andrawing1212/soridraw-music/actions/runs/43689005458) SUCCESS. 이 변경은 Hosting 코드만 수정. 기존 APP662/660 Worker/Functions/RTDB 배포 PASS를 재실행하지 않음.
- **배포:** 본 PR의 APP666 Hosting-only 트리거가 병합되고 기존 Release Actions가 성공해야 PREVIEW 배포 PASS. `deploy_shared_rtdb_rules=false`, `functions_deploy=false`, `worker_deploy=false`, TEST/PRODUCTION 불변.
- **미완료:** 다른 방문자가 보고 있는 제3자 프로필의 **이후** 팔로우·취소를 자동 갱신하는 공개 프로필별 서버 확정 푸시 경로는 미구현. APP663 공개 합산 숫자 신호 계약은 코드·검사 기준일 뿐 실제 publisher/RTDB Rules 및 클라이언트 활성화 아님. 공유 활성 RTDB 규칙 ≠ 저장소 파일이므로 기존 규칙 전체 교체 금지. 실제 PC·모바일 A/B/C 확인 미실시. 새 실사용 PASS 주장 금지.

---

## CURRENT — APP662 1:N 팔로잉 정본 응답·페이지 이동 보호 PREVIEW 배포 PASS / 제3자 공개 프로필 실시간 HOLD (2026-11-14 UTC)

- **디렉터 새 영상 (약 190초)과 추가 지적:** A·B 실사용 성공은 **팔로워 자동 갱신에 한정**. 팔로잉은 목록 팝업을 열거나 새로고침해야 숫자가 바뀌고, 페이지 이동·재진입 때 되돌아갈 수 있음. 2:00 이후 제3자 `소울포스뮤직` 공개 프로필을 두 클라이언트가 보는 동안 팔로워 수 1/2→1/1→1/0 등 분기. **1:N 및 방문자 실사용은 FAIL**.
- **근본 원인 구분:** [실제 활성 PREVIEW Worker GET-only #43629037952](https://github.com/andrawing1212/soridraw-music/actions/runs/43629037952)로 `handleFollowOverlay354`는 확정된 **target** R2 followerCount/followingCount를 반환하지만 **actor followingCount는 반환하지 않음** 확인. 별도 레거시 `handleFollowR2Core` 숫자는 동결된 D1 통계이므로 정본이라고 믿으면 안 됨(기존 APP386 회귀 보호 유지). 앱은 actor count 부재를 오래된 캐시에 ±1 계산해 1:N에서 틀릴 수 있었고, 재진입한 RTDB 과거 신호가 새 GET을 덮어쓸 수 있었음. 다른 방문자는 `ownerFollowerSync532/<uid>` 소유자 전용 Auth-epoch RTDB 경로를 구독할 수 없어 상대방 변경을 실시간 수신하지 않음.
- **실제 배포:** [PR #1053](https://github.com/andrawing1212/soridraw-music/pull/1053) 단 하나의 현재 Worker 모듈 안의 정본 `handleFollowOverlay354` 응답에 actor R2 settled followingCount 및 두 프로필 `sync.exact`/pending 없음 조건의 `canonicalCounts662` 추가. 별도 D1 조회·쓰기 없음, 기존 DO/Functions/owner marker/팔로우 정본·좋아요·R2 원본 변경 없음. 검증 [#43629452314](https://github.com/andrawing1212/soridraw-music/actions/runs/43629452314) PASS, [배포 #43629807931](https://github.com/andrawing1212/soridraw-music/actions/runs/43629807931) PASS, Explore Worker 활성 `88e89c7a-d07c-426f-89ff-461b87fbf0fc` (이전 `9e0f9a57-5da3-49c5-98ef-ffac999d3c39`).
- **앱 수정:** [PR #1051](https://github.com/andrawing1212/soridraw-music/pull/1051)에서 `followProtocol=354 && canonicalCounts662=true`인 Worker ACK만 정본 숫자로 사용. 레거시 호환 숫자는 정본 취급 금지. 신호 377의 최신 actor count가 오래된 로컬 팔로우 목록 숫자에 덮이지 않도록 보완, 이전 retained 이벤트가 own-profile 새 GET을 뒤집지 못하도록 진입 시간 기준 순서 보호. A·B 기존 owner 팔로워 수신 경로 보존. CI [#43629259894](https://github.com/andrawing1212/soridraw-music/actions/runs/43629259894), race [#43629259909](https://github.com/andrawing1212/soridraw-music/actions/runs/43629259909), cooldown [#43629259898](https://github.com/andrawing1212/soridraw-music/actions/runs/43629259898), 품질 [#43629260263](https://github.com/andrawing1212/soridraw-music/actions/runs/43629260263) PASS. Hosting [#43629993339](https://github.com/andrawing1212/soridraw-music/actions/runs/43629993339) `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_EXACT_BUILD=PASS`, TEST/PROD unchanged, shared RTDB Rules SKIPPED. Hosting SHA `88e9c2a9a20f4ad8890e2615f7fcde57754a05a5`.
- **필수 실검증 요청:** (a) A/B 기존 팔로워 자동 수신 회귀 여부 1회, (b) 한 계정이 두 명 이상을 팔로우할 때 **팝업 없이** 팔로잉 숫자 업데이트, (c) PC↔모바일, 새로고침·프로필 이동 후 정본 숫자 유지, (d) 마지막에 목록 사람/숫자 일치. **APP662 실기기 PASS 아직 아님.**
- **별도 HOLD:** 타인이 방문 중인 공개 프로필의 타인-타인 변경은 여전히 소유자 전용 RTDB로 전달 불가. 새 인증된 프로필별 **공개 합산 숫자만** 전달하는 전용 읽기 경로/서버 확정 publisher가 필요. 기존 공개곡 알림 경로나 소유자 전용 Auth 권한을 임의 재사용·확대 금지. 공유 RTDB 보안 규칙·Functions 변경은 별도의 명확한 보호·승인 근거 없이 배포 금지. 전역 RTDB fanout·페이지 진입 폴링·전체 목록 재조회 금지. 현재 이 항목을 실사용 PASS로 보고하지 않음.

---

## CURRENT — APP661 팔로우·목록 숫자 불일치 원인 수정 / PREVIEW Worker·Hosting 배포 PASS, 실기기 HOLD (2026-11-14 UTC)

- **실제 영상 FAIL:** A/B 서로 다른 화면의 최초 진입 팔로워·팔로잉 수가 다르고, Andy.J 팔로잉 숫자가 2→1 등으로 변하면서 실제 카드와 차이. 서버 확정 후 실시간 알림 작동은 별개.
- **정확한 코드 원인:** [읽기 전용 활성 Worker 소스 #43620258247](https://github.com/andrawing1212/soridraw-music/actions/runs/43620258247)에서 활성 `handleProfileConnections`는 D1 effective relation page를 받은 뒤 공개 프로필 R2 조회 실패·부재를 `catch(()=>null)` + `filter(Boolean)`으로 조용히 제거함을 확인. 기존 클라이언트 `ExplorePage.tsx`는 이렇게 줄어든 `items.length`를 `nextCursor=null`만으로 정확한 관계 수로 간주해 숫자까지 덮어씀. 타인 프로필의 인증된 follow-state GET 숫자가 처음 화면에 반영되지 않고, 늦은 R2 visibility refresh가 이미 확인된 숫자를 덮는 경로도 확인됨. **개별 누락 행의 구체 원인은 사용자 데이터 읽기 없이 미확정**.
- **수정·검사:** [PR #1045](https://github.com/andrawing1212/soridraw-music/pull/1045) 활성 Worker SHA 고정, 목록을 사용자가 명시적으로 열었고 R2 공개 프로필 누락이 있을 때만 최대 30 UID 대상 단일 인덱스 D1 SELECT로 복구. 공개가 아닌 프로필은 공개하지 않고 `countComplete=false`, `hasUnresolvedProfiles=true`; 전체 조회·쓰기·폴링 0. [PR #1044](https://github.com/andrawing1212/soridraw-music/pull/1044)에서 인증된 기존 대상 GET 숫자 사용, 인증된 own/target 숫자의 느린 R2 역전 방지, 인증된 완전한 목록에만 카드 수 보정, 기존 잘못된 목록 캐시 최초 명시적 열기 때만 스키마 갱신. [검사 #43622067048](https://github.com/andrawing1212/soridraw-music/actions/runs/43622067048), [#43621277512](https://github.com/andrawing1212/soridraw-music/actions/runs/43621277512), [#43621277511](https://github.com/andrawing1212/soridraw-music/actions/runs/43621277511) PASS.
- **PREVIEW 배포:** [Worker #43622262181](https://github.com/andrawing1212/soridraw-music/actions/runs/43622262181) SUCCESS, Explore 활성 `9e0f9a57-5da3-49c5-98ef-ffac999d3c39`, 이전 `a2e6390d-c879-4e31-83e3-dee8046cb6ed` 복구 가능; Owner Worker `142e7005-cf9c-4cc7-88fc-a786a8d35058` 그대로. Hosting [#43622697140](https://github.com/andrawing1212/soridraw-music/actions/runs/43622697140) SUCCESS `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_EXACT_BUILD=PASS`, `TEST_PRODUCTION_UNCHANGED=PASS`, Rules SKIPPED; 실제 Hosting SHA `ad0d59faa9e0d0879c2c355bb301ff8979febe0f`. Functions/RTDB·보안·공유 원본 데이터/TEST/PRODUCTION 불변.
- **반드시 사용자 실검증 요청:** 일반 `https://preview.soridraw.com` A/B PC·모바일 각자의 프로필 최초 숫자, 방문 타인 프로필 숫자, 팔로워·팔로잉 카드의 실제 사람이 빠짐없이 표시되는지, 30초 settled follow/unfollow 양방향 및 목록·숫자 일치. 실기기 PASS 전 전체 사용자 기능 완료 보고 금지. 실패 방향만 근거 기반 수정하고 기존 성공 서버 부품 재배포 금지.

---

## CURRENT — APP660 모든 로그인 사용자 팔로우 실시간 알림 PREVIEW 서버·Hosting 배포 PASS / A↔B 실기기 HOLD (2026-11-14 UTC)

- **승인 목표:** 모든 로그인 사용자에게 서버에서 확정된 팔로우·취소 변경만 소유자별 DO→Functions→RTDB의 작은 변경 신호로 전달. 불필요한 D1 폴링·전체 조회·방문 반복 쓰기 금지. A 단일 카나리 시험은 최종 제품 범위가 아님.
- **서버 성공:** [Actions #43616355219](https://github.com/andrawing1212/soridraw-music/actions/runs/43616355219) SUCCESS. 기존 Functions 3개 `verifyOwnerFollowEpoch547Candidate`, `publishExploreOwnerFollower542`, `enrollOwnerFollow544Candidate`의 활성 소스가 정확히 일치해 **재배포 없이 재사용 PASS**. Worker 2개 각각 exact module SHA·기존 바인딩·runtime·PREVIEW 범위 검증 후 활성화 PASS: Explore `a2e6390d-c879-4e31-83e3-dee8046cb6ed`, 소유자 DO `142e7005-cf9c-4cc7-88fc-a786a8d35058`. 보호된 TEST/PROD Worker 변경 없음 PASS. 이전 `02576623-2172-4922-85b8-3f08a5216653`, `e679a602-44fb-4b4d-9e4d-7878c00b68c3`는 복구 기준.
- **중단 원인과 최소 수정:** [PR #1034](https://github.com/andrawing1212/soridraw-music/pull/1034)에서 이미 올라간 비활성 Explore 버전 재사용. [PR #1036](https://github.com/andrawing1212/soridraw-music/pull/1036)은 모듈 개수 변수에 배열을 덮어써 항상 실패한 배포 검사를 해결. [Actions #43616076442](https://github.com/andrawing1212/soridraw-music/actions/runs/43616076442) GET-only 차이 확인 후 [PR #1039](https://github.com/andrawing1212/soridraw-music/pull/1039)는 비활성 버전에서 Cloudflare가 생략하는 `migration_tag`만 메타데이터 비교에서 허용하고 날짜·사용 모델·다른 런타임 항목은 엄격히 확인. 새로운 마이그레이션·원본 데이터 변경 없음.
- **Hosting 성공:** [PR #1041](https://github.com/andrawing1212/soridraw-music/pull/1041) → [Actions #43616631091](https://github.com/andrawing1212/soridraw-music/actions/runs/43616631091) SUCCESS: `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_EXACT_BUILD=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`, `TEST_PRODUCTION_UNCHANGED=PASS`. 실제 배포 소스 SHA `87ce0a771d72ec37880ddf3447ddb2f728920aed`. 비승인 공유 Rules·D1/R2·Auth/IAM·사용자 데이터/TEST/PRODUCTION 변경 없음.
- **실사용 HOLD — 사용자에게 테스트 요청 완료:** 일반 `https://preview.soridraw.com`에서 A→B 팔로우·취소가 B의 PC/모바일 자기 프로필 숫자를 모달/새로고침 없이 갱신하는지, B→A 역방향 동일한지, 목록·숫자가 정확하고 기존 `소울포스 뮤직` 표시 문제 재발이 없는지 확인 필요. 서버/Hosting PASS를 실제 PC·모바일 PASS로 보고 금지. 실패하면 그 방향만 근거 기반으로 수정하고 테스트 재요청. 이미 성공한 Functions·Worker 배포 재실행 금지(새 실패/변경 근거가 있는 경우만).

---

## CURRENT — APP660 PREVIEW 전체 로그인 소유자 실시간 팔로우 준비 / 서버 배포·실사용 대기 (2026-11-14 UTC)

- 현재 디렉터 승인은 모든 로그인 사용자의 PREVIEW 소유자 알림까지 확장. 이전 한 계정 제한은 최종 목표가 아님. TEST/PRODUCTION 배포·IAM 확대·원본 일괄 변경 금지.
- 실제 활성 상태 확인: Explore `02576623-2172-4922-85b8-3f08a5216653`, owner DO `e679a602-44fb-4b4d-9e4d-7878c00b68c3`. Functions 3개는 ACTIVE/compiled ON이나 실제 소스는 canary 전용. RTDB 소유자 읽기 규칙은 이미 적용되어 재배포 불필요. Actions #43610509270에서 Functions update/sourceCodeSet/operations.get 및 runtime actAs 허용 확인. IAM API 미활성 응답은 별도 조회 오류이며 권한 확대 사유가 아님. #43610776141 실제 Worker 모듈 읽기 PASS.
- 변경: 기존 배포 모듈의 소유자 제한만 PREVIEW 이중 플래그로 확장. 앱은 본인 epoch가 없을 때 최초 등록 후 본인 RTDB 경로만 구독. 폴링·전체 조회·재방문 반복 쓰기 추가 없음. 기존 canonical 12개 모듈 중 wrapper/enrollment만 수정하고 좋아요·팔로우 저장 모듈은 원본 바이트 보존. 기존 DO namespace와 예약·정본 확정 확인·재시도 엔진 유지.
- 로컬 필수 검사 PASS: TypeScript, Vite, Functions 빌드, 653/659/634/585, 545/547 인증·세대 보호, 555/556/557 정본 확정·예약 회귀, 660 A/B 소유자 분리·중복·재시작·인증·환경 차단. APP585는 source-only 검사이며 서버/실사용 PASS가 아님.
- 기존 655 Actions 경로를 재사용하여 exact source preflight → 기존 Functions 3개만 source/env PATCH → PREVIEW Worker 2개 무트래픽 staging 검증 → 활성화. IAM/secret binding/Rules 변경 없음. 서버 성공 후 별도 기존 Hosting trigger 실행. 현재 이 문서 시점 신규 배포 없음.
- **미완료:** 실제 배포 성공과 활성 revision 확인, 이후 디렉터 A↔B 양방향 follow/unfollow 및 PC·모바일 숫자·목록·새로고침 없는 자동 반영 PASS. 실사용 결과 전 완료 보고 금지.

---

## CURRENT — APP658 PREVIEW 일반 주소 승인 소유자 RTDB 수신 조건 수정·Hosting 배포 PASS / A↔B 실사용·B 숫자 HOLD (2026-11-14 KST)

- **새 영상 증거:** 디렉터가 2026-11-14 13:38 UTC에 촬영한 약 181초 영상의 두 창은 일반 `preview.soridraw.com`(우측 주소 표시)·PREVIEW 설치 앱이었고, **`?ownerFollowCanary=1`로 진입한 시험이 아니었음**을 디렉터가 명시. A 자신의 SORIDRAW 프로필과 B의 방문 프로필은 팔로워 2·1 등 숫자가 일치하지 않고 자동 전파 없음. 소울포스 뮤직 목록 카드와 B 수치 불일치도 사용자 보고. 영상은 D1 최종 회원 수·Firebase Auth epoch·서버 webhook 성공을 직접 증명하지 않음.
- **확인된 A 클라이언트 원인 및 수정:** 기존 `isApp608OwnerCanaryVisible`은 정확한 승인 UID여도 동일 탭에 테스트 URL opt-in이 없으면 RTDB listener 자체를 시작하지 않았음. [PR #1021](https://github.com/andrawing1212/soridraw-music/pull/1021) 병합 소스 SHA `909249efcbe7e0ef02f24d966164ff017a682f04`: **PREVIEW 호스트의 승인 UID 자기 프로필·보이는 탭**이라면 이미 등록된 소유자 epoch로 일반 URL/설치 앱에서도 수동 조회·새 폴링 없이 RTDB subscribe. 구형 Auth token의 epoch 누락은 해당 principal당 최대 한 번 refresh. **미등록 owner의 Auth·Firestore enrollment는 이전과 동일한 명시적 탭 opt-in에서만 수행**; 일반 페이지 방문 write 0; 다른 UID/TEST/PROD 불활성.
- **검사:** [PR #1022](https://github.com/andrawing1212/soridraw-music/pull/1022)의 기존 Follow-only CI에 이번 대상 파일·634 URL 규칙 검사만 연결. [Actions #43603379130](https://github.com/andrawing1212/soridraw-music/actions/runs/43603379130) SUCCESS (TypeScript, Vite Build, 팔로우 기존 회귀 + 634). PR #1022 병합 SHA `5593a6b1e90835019d6b766d3ff031f6afe0e545`. 과거 이미 PASS한 QA/D1/서버 설정 시험은 재실행하지 않음.
- **PREVIEW Hosting 배포:** [PR #1023](https://github.com/andrawing1212/soridraw-music/pull/1023)의 기존 전용 트리거만 변경, 배포 source SHA **`378081d02b1c33dbc4f8cfcae6dfbacad9de8e36`**. [Actions #43603594856](https://github.com/andrawing1212/soridraw-music/actions/runs/43603594856) SUCCESS: `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_EXACT_BUILD=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`, `TEST_PRODUCTION_UNCHANGED=PASS`. Cloudflare Worker/Functions/Rules/D1/R2/사용자 원본 변경 없음. 이전 APP657 Hosting은 복구 기준.
- **실사용 HOLD:** 승인 A UID `rcZ2GZrBndOZzT8C635eiNBjYIJ2`의 **최초 epoch 등록 성공 여부 미확인**. 최초 등록이 없다면 본인 PREVIEW에서 명시적 `https://preview.soridraw.com/?ownerFollowCanary=1` 접속 1회 필요; 이후 일반 주소와 설치 앱에서 자기 프로필을 열고 B의 실제 정본 팔로우·취소가 PC/모바일 수치로 자동 수신되는지 검증해야 함. 서버 APP655 배포 PASS=PC/모바일 PASS 아님.
- **B 목록·숫자 별도 HOLD:** APP657은 명시적으로 연 타 계정 목록의 120초 제한 서버 재확인과 구형 R2 역전 방지만 수정했음. 이번 영상에서도 소울포스 뮤직/수치 불일치가 보고됨. 현재 B는 일반 owner RTDB 활성 대상이 아님. 실제 public GET read-only 근거는 이전 GitHub runner 403, 본 분석의 공개 API 접근도 차단; Worker가 R2 조회 실패 행을 누락하는 코드 가능성은 미확정. **공유 Worker·D1 변경, 강제 숫자 보정, 일반 계정 전면 활성화 금지**. 해당 계정·방향의 exact canonical list/count를 안전하게 확인하기 전 원인 확정·수정 PASS 주장하지 않음.

---

## CURRENT — APP657 PREVIEW 타 계정 프로필 팔로잉 숫자 2→1·목록 캐시 회귀 방지 배포 PASS / '소울포스 뮤직' 실목록 HOLD (2026-11-14 KST)

- **실제 영상:** 2026-11-14 12:48 UTC 영상에서 승인 시험용 A가 방문한 B 프로필의 팔로워·팔로잉 값과 B 자신의 표시가 일치하지 않음. A 쪽 B 프로필에서 팔로잉 1, B 자신은 2. 숫자가 2로 바뀌었다가 페이지 이동 후 1로 되돌아가며 A의 팔로잉 팝업에서는 '소울포스 뮤직' 카드가 누락됨. 2가 정본인지 및 누락 카드가 Worker 응답에서도 빠지는지는 아직 실증하지 못함.
- **코드 원인 및 APP657 수정:** 원래 `openProfileConnections376`은 다른 사람의 팔로잉/팔로워 목록이 캐시에 있으면 명시적 재클릭에도 Worker 0으로 끝나 새 관계를 확인하지 않았고, 다른 프로필의 최신 완성 목록 숫자를 335·첫 화면의 오래된 R2 응답이 덮어쓸 수 있었음. [PR #1018](https://github.com/andrawing1212/soridraw-music/pull/1018)에서 **타 계정의 목록을 사용자가 직접 열 때만** 해당 프로필·방향별 서버 재확인(같은 탭 기준 120초 제한), 완료된 서버 페이지 숫자 우선 표시와 비동기 구형 응답의 역전 방지. 취소된 요청은 120초 갱신 성공으로 기록하지 않음. 반복 폴링/프로필 진입/포커스 서버 호출 없음. 인증 Follow Write/APP655 소유자 RTDB/좋아요/뮤직노트·라이브러리 변경 없음.
- **검사 PASS:** APP657 타깃 및 [팔로우 회귀 #43598377416](https://github.com/andrawing1212/soridraw-music/actions/runs/43598377416), [제품 품질 #43598377467](https://github.com/andrawing1212/soridraw-music/actions/runs/43598377467). 기존 캐시 전용 계약을 변경된 명시적 목록 요청 범위에서만 갱신함.
- **PREVIEW Hosting PASS:** [배포 #43598671138](https://github.com/andrawing1212/soridraw-music/actions/runs/43598671138), 배포 소스 SHA `6a8aacdf8519bd9fa7d32aa3dc0b1316840c8bf4`. Worker `02576623-2172-4922-85b8-3f08a5216653` / 기존 Functions / D1·R2 원본 / RTDB Rules / TEST·PRODUCTION 변경 없음.
- **잔여 HOLD:** 배포 후 A와 B PC·모바일로 실제 '소울포스 뮤직' 목록과 1·2 숫자 일치 확인 전까지 기능 완료로 기록 금지. [공개 API GET 진단 #43597742845](https://github.com/andrawing1212/soridraw-music/actions/runs/43597742845)은 CI runner에서 HTTP 403으로 차단되어 실제 공용 Worker 목록 응답 증거가 없음. 기존 Worker `handleProfileConnections`에서 R2 프로필 조회 실패 행을 `.filter(Boolean)`으로 조용히 제거할 가능성은 **코드상 존재하나 이번 사례 원인으로 미확정**. A·B 실제 재검증에서도 카드가 빠진다면 해당 원인만 읽기 전용으로 확인하고, 공유 Worker 수정은 변경 범위를 별도 확인할 것. 일반 계정 전체 자동 실시간 동기화는 기존대로 미활성.

---

## CURRENT — APP655 PREVIEW 승인된 단일 소유자 팔로우 자동 전달 브리지 활성화 PASS / 실사용 HOLD (2026-11-14 KST)

- **실제 배포 소스 검증:** GitHub [Actions #43589366187](https://github.com/andrawing1212/soridraw-music/actions/runs/43589366187)에서 Firebase GEN2 기존 Function 3개(`publishExploreOwnerFollower542`, `enrollOwnerFollow544Candidate`, `verifyOwnerFollowEpoch547Candidate`)의 **실제 배포 소스 아카이브**를 관리자 GET으로 검사함. 3개 모두 COMPILED_ON=TRUE, READY_608=ON, 승인된 CANARY UID 설정 존재, GENERAL_PREVIEW_653=OFF. 이전 소스코드의 OFF 상태만 보고 배포 코드도 OFF일 것이라고 추정하지 말 것. 함수 재배포와 IAM 확대는 불필요.
- **APP654 실제 Cloudflare:** [PR #1013](https://github.com/andrawing1212/soridraw-music/pull/1013) 읽기 전용 검증 결과, APP651 안전 Worker `ec426c84-381d-4aa9-ac62-316c745dea55` 100%와 시험 버전 `6b13cde4-4a53-42d2-873f-361f7cf5a931` 0%. 기존 35개 바인딩, 별도 소유자 Worker `e679a602-44fb-4b4d-9e4d-7878c00b68c3` 활성, 소유자 전달 플래그만 OFF 확인.
- **APP655 디렉터 승인 단일 계정 PREVIEW 활성화:** [PR #1014](https://github.com/andrawing1212/soridraw-music/pull/1014) 소스 검증 → 정확한 배포 트리거 [PR #1015](https://github.com/andrawing1212/soridraw-music/pull/1015) → [Actions #43589998653](https://github.com/andrawing1212/soridraw-music/actions/runs/43589998653) **SUCCESS**. 활성 Worker **`02576623-2172-4922-85b8-3f08a5216653` 100%**, 기존 0% 후보 그대로. 정확한 12개 모듈 SHA 동일(특히 APP651 Follow PUT HTTP 500 수정 유지), 35개 중 소유자 브리지 기존 바인딩 **한 개만** OFF→ON, 나머지 34개 동일. 대상은 기존 SHA-256으로 제한된 승인 Auth UID **한 계정만**. 변경 전 안전 롤백 버전 `ec426c84-381d-4aa9-ac62-316c745dea55` 보존. 별도 소유자 DO/서비스 바인딩 및 TEST·PRODUCTION Worker 활성 버전 불변 PASS.
- **보호 범위:** PREVIEW Worker 코드/바인딩 1개 범위 외 Firebase Functions·Auth·IAM·RTDB Rules·D1 원본·R2·Music Note·Library·Recent Songs·Like 및 TEST/PRODUCTION **배포·데이터 변경 없음**. 지금부터 승인 소유자의 실제 인증 팔로우 변경에 한해 기존 DO→Function→소유자 RTDB 자동 전달이 시도될 수 있음. 승인 소유자 미등록 시 APP557은 기존 canonical 팔로우 저장으로 복귀. 일반 계정 전체 자동 동기화는 **여전히 OFF**.
- **실사용 HOLD:** 서버 배포 메타 검증 PASS와 실제 두 기기 A↔B PASS는 다른 단계. A는 기존 승인 소유자 계정 `rcZ2GZrBndOZzT8C635eiNBjYIJ2`, PREVIEW `?ownerFollowCanary=1`로 진입해 자기 프로필에서 소유자 Auth 등록·RTDB 구독을 시도해야 함. B가 A를 팔로우·취소 후 A PC/모바일에서 새로고침·목록 클릭 없이 숫자 갱신되는지 한 번 확인. 사용자 승인 없이 합성 실사용 팔로우를 임의 생성하지 않음. 실패하면 동일 반복 클릭 대신 등록 callable/epoch/RTDB/DO delivery로 원인 격리. `PR #1012` 일반 계정 확대 코드는 아직 미병합·COMPILED OFF; 소유자 DO 단일 UID 하드핀 제거·일반 계정 비용/권한 설계 및 실사용 증거 없이 활성화 금지.

---

## CURRENT — APP651 PREVIEW 팔로우 HTTP 500 기본 수정 Worker 활성화 PASS / 사용자 실검증 HOLD (2026-11-14 KST)

- **디렉터 YES 승인 범위:** PREVIEW Worker의 순서형 팔로우 관계 변경 건수 판정 한 곳만 수정. 동영상 2026-11-14 06:15:51/06:18:18 UTC의 팔로우 PUT 500은 실제 안전 Worker `962ee432-fadb-456e-8836-50675aa76b84`에서 발생했고, 직전 DELETE는 200. Worker 오류 스택은 `mutateFollowOverlayRelation350`의 `meta.changes > 1` 판정까지 확인됨. 알림 트리거 부수 변경이 합산되는 조건을 격리 SQLite에서 재현.
- **서버 수정:** 직접 팔로우 관계 SQL에 `RETURNING 1 AS relation_changed`를 사용해 `result.results.length`로 실제 변경 행만 판정. 인증·기존 D1 정본·순서형 idempotency·알림 트리거·좋아요 및 다른 Worker 경로 유지. 코드 [PR #1005](https://github.com/andrawing1212/soridraw-music/pull/1005), 활성 Worker 변수명 `result2` 호환 검증 수선 [PR #1007](https://github.com/andrawing1212/soridraw-music/pull/1007).
- **실제 PREVIEW Worker 배포:** 승인된 트리거 [PR #1008](https://github.com/andrawing1212/soridraw-music/pull/1008) → [Actions #43568458681](https://github.com/andrawing1212/soridraw-music/actions/runs/43568458681) SUCCESS. 새 버전 **`ec426c84-381d-4aa9-ac62-316c745dea55` 100%**, 기존 시험 Worker 버전 `6b13cde4-4a53-42d2-873f-361f7cf5a931` 0%. 이전 안전 버전 `962ee432-fadb-456e-8836-50675aa76b84`는 복구용으로 보존. 활성 12개 모듈 중 정확히 1개 소스만 변경, 35개 기존 바인딩 동일, TEST·PRODUCTION·별도 Owner Worker 활성 버전 동일함을 배포 후 확인.
- **APP650 PREVIEW Hosting:** 팔로우 버튼의 `저장 중…` 제거, 클릭 즉시 상태/숫자 반영, HTTP 500 수신 시 정본 1회 확인 후 확정/복원. [Actions #43567403760](https://github.com/andrawing1212/soridraw-music/actions/runs/43567403760) SUCCESS, Hosting 배포 소스 SHA `74eb64d6a6d40e058cdbd29b9a308ba5680e158d`. 이후 테스트 전용 업데이트 외 기능 코드 변화 없음.
- **보호/남은 HOLD:** 공유 D1 원본·테이블·알림 트리거/Rules, R2, Firebase, 사용자 데이터 이전·삭제 및 TEST/PRODUCTION 배포 없음. 그러나 **배포 후 실제 서명된 A→B 팔로우·취소·재팔로우는 아직 미검증**이며, 상대 기기 자동 실시간 팔로워 숫자 갱신은 이번 범위에서 구현하지 않았음. Worker 배포 PASS를 실사용 PASS로 기록하지 말 것. 과거 독립 QA/공유 D1 검사를 근거 없이 재실행하지 말 것.

---

## CURRENT — APP646 공유 D1 팔로우 알림 트리거 2개 적용 PASS / 실제 팔로우 저장 사용자 검증 HOLD (2026-11-14 KST)

- **실제 장애 원인 확정:** APP645 사용자 영상(2026-11-13 21:33 UTC) 당시 PREVIEW 안전 Worker `962ee432-fadb-456e-8836-50675aa76b84`의 팔로우 PUT HTTP 500 두 건. Cloudflare D1 쿼리별 로그 [Actions #43533613826](https://github.com/andrawing1212/soridraw-music/actions/runs/43533613826)에서 `UNIQUE constraint failed`가 `soridraw_notification_inbox_001`의 `receiver_uid,bucket_ms,category,actor_uid,subject_id` 복합키에 발생한 것을 확인. 팔로우 관계 UPSERT의 conflict 처리 중 기존 알림 중복 삽입이 canonical 관계 저장을 중단. 새 버전 선택 Worker의 문제라는 초기 추정은 **반증**됐으므로 복구되었다는 근거로 사용하지 않는다.
- **APP646 코드 [PR #993](https://github.com/andrawing1212/soridraw-music/pull/993) 병합:** 실제 D1의 원래 `soridraw_notification_follow_overlay_insert_002`, `soridraw_notification_follow_overlay_update_002` 두 트리거의 알림 INSERT 구문에 기존 inbox 복합 PK를 이용한 `AND NOT EXISTS`만 추가하는 승인·복구 통제 스크립트. 격리 SQLite에서 기존 UPSERT 재팔로우 UNIQUE 실패 재현 → 수정 후 팔로우·취소·재팔로우 및 다른 계정 보존 PASS, 공유 D1 원본 트리거 정확 일치 READ-ONLY PASS [Actions #43534604518](https://github.com/andrawing1212/soridraw-music/actions/runs/43534604518).
- **디렉터 승인 후 실제 공유 D1 변경 [PR #994](https://github.com/andrawing1212/soridraw-music/pull/994), [Actions #43553066120](https://github.com/andrawing1212/soridraw-music/actions/runs/43553066120) SUCCESS:** 2026-11-14 디렉터 명시 YES는 **이 두 개 D1 트리거 DDL 변경만** 승인. 배포 전 안전 Worker 100% / 시험 Worker 0%, 알림 활성화 설정 검사 PASS. 기존 두 트리거를 하나의 D1 `batch`에서 DROP→CREATE로 원자 변경. `APP646_POST_TWO_TRIGGER_DEFINITIONS=PASS`, `APP646_SHARED_FOLLOW_NOTIFICATION_UNIQUE_GUARD=APPLIED`. 사용자 원본 행 쓰기·삭제·백필·마이그레이션 없음. Worker, Hosting, Firebase Auth/Rules/Functions, TEST·PRODUCTION Worker 코드는 변경 없음. 공용 D1 스키마에 해당 변경이 반영된 것은 사실이며 TEST/PRODUCTION도 동일 DB를 사용하므로 영향 범위 보고 시 숨기지 않는다.
- **배포 기준 SHA:** `b729b86d01ff66ec391ee3449450f37b3a36c01c` — 실제 공유 D1 변경이 이 commit의 일회성 trigger release에서 실행됨. 그 이전 APP645 PREVIEW Hosting source SHA는 `c82ce6f0357634f531b523de0e47cf41846a0b6c`로 변경하지 않음. 이 문서-only 커밋은 앱/Worker/D1을 재배포하지 않음.
- **완료와 남은 HOLD를 구분:** D1 알림 중복 충돌 **원인 수정 및 실서버 DDL 반영 PASS**. 실제 서명된 서로 다른 두 계정 A↔B의 팔로우/취소 정본, 팔로워 수·목록, PC↔모바일 실사용 **미확인**. 기존 자동 동기화 0% 시험 후보를 활성화하거나 다른 공유 자원을 수정하는 추가 승인은 없음. 별도 테스트 계정의 실팔로우 데이터를 임의로 발생시키지 않음. 신규 동일 500 증거가 나타날 때만 영향 경로 재검증하고 이미 PASS한 진단/스키마 검사는 반복 금지.
- **기타:** 읽기 전용 원인 조사 [PR #992](https://github.com/andrawing1212/soridraw-music/pull/992)는 보존하고 미병합·종료. DO 후보 PR #970은 Draft/미병합 유지. 기존 정상 좋아요·Music Note·Library·Recent Songs 데이터 동기화 보호.

---

## CURRENT — APP645 사용자 실영상 팔로우 저장 실패 → 시험 요청 분기 긴급 철회·PREVIEW Hosting 복구 PASS / 실제 저장 재확인 HOLD (2026-11-14 KST)

- **실사용 실패 확정:** 디렉터가 제공한 약 34초 동영상 `20261113-2132-45.9939437.mp4`에서 두 브라우저가 SORIDRAW 프로필을 띄운 상태로, 오른쪽 계정 팔로우 버튼이 최종 `팔로우`에 머물고 왼쪽 소유자 팔로워 숫자가 변하지 않음. **팔로우 정본 저장 실제 PASS 부재 / owner PC·모바일 자동 동기화 FAIL/HOLD.** 비디오 화면만으로 네트워크 실패 HTTP 코드·Cloudflare 시험 버전 실제 선택 여부는 확인되지 않으므로 고장 원인을 확정하지 않음.
- **긴급 최소 복구:** [PR #989](https://github.com/andrawing1212/soridraw-music/pull/989) 병합 `f27ced7261dc6498bc9229a52bc741599b327679`. APP644에서 팔로우 PUT/DELETE에 넣었던 `Cloudflare-Workers-Version-Overrides` 동작을 **완전 제거**. `src/services/exploreSocialService.ts`와 기존 quality workflow를 APP643 기준 알려진 원본 blob으로 바이트 완전 복구; APP644 전용 두 파일만 삭제. 로그인/Auth/AppCheck·기존 canonical ordered/idempotent follow·좋아요·APP527/528·다른 기능/데이터 보존.
- **실제 Hosting 복구:** [PR #990](https://github.com/andrawing1212/soridraw-music/pull/990) 병합 후 [Actions #43512346494](https://github.com/andrawing1212/soridraw-music/actions/runs/43512346494) SUCCESS: `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_EXACT_BUILD=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`, `TEST_PRODUCTION_UNCHANGED=PASS`. 실제 PREVIEW Hosting source SHA **`c82ce6f0357634f531b523de0e47cf41846a0b6c`**. 사용자 원본·Firebase Functions/Rules·Cloudflare Worker/D1/R2 재배포 없음.
- **현재 서버 경로:** APP643 안전 bridge OFF Worker `962ee432-fadb-456e-8836-50675aa76b84` 일반 트래픽 100%, ON 시험 Worker `6b13cde4-4a53-42d2-873f-361f7cf5a931` 0%은 Cloudflare에 남아 있지만 APP645 앱에서 요청 헤더가 제거되어 **클라이언트가 선택하지 않음**. 기존 Like DO v1 및 모든 바인딩 그대로. 공개 일반 사용자에게 ON 후보 확대 금지.
- **원인 분리 / 다음 검증:** APP644 시험 분기가 개입했을 가능성은 있으나 **실제 요청 헤더·응답·정본 저장 여부의 네트워크 증거가 없어 확정 금지**. 앞선 APP638/641 기본 canonical B→A 실제 재시험도 PASS된 이력은 없음. 사용자에게 같은 실패 클릭 반복을 요구하지 않는다. 안전한 관리자 읽기 전용으로 정확한 요청 시간의 status/route/actor 제한/DO reservation 여부만 확인 가능한 경우 진단하고, 새 사용자 변경을 일으키는 재시도나 기능 재활성은 금지. 영상/CI/Hosting에서 실제 B의 정상 팔로우 재성공을 추론하지 않는다.
- **최종 상태:** PREVIEW 앱 긴급 되돌리기·배포는 PASS, **실제 팔로우 저장·PC/모바일 실사용 PASS는 미확인**, 비용 실측 PASS 아님. 과거 독립 QA·35 bindings/12 modules PASS 중복 재실행 금지. PR #970 Draft는 그대로 보호. 이번 문서 갱신은 코드·인프라 재배포 없음.

---

## CURRENT — APP642–644 한 계정 전용 PREVIEW 팔로우 0% 시험 연결·Hosting PASS / 실제 A↔B 자동 갱신 HOLD (2026-11-14 KST)

- **승인 범위:** 이전 디렉터 YES로 기존 안전 Worker를 일반 요청에 100% 유지하면서, 승인된 소유자 UID 한 명과 PREVIEW 명시 시험 탭에만 0% Worker 버전 선택 요청을 연결. 기존 정상 팔로우 정본·인증·좋아요·APP527 유휴 조회 제거·APP528 120초 목록 캐시, TEST/PRODUCTION 및 공유 사용자 원본 보호.
- **APP642 Cloudflare [PR #984](https://github.com/andrawing1212/soridraw-music/pull/984), [Actions #43507248433](https://github.com/andrawing1212/soridraw-music/actions/runs/43507248433) PASS:** 기존 safe OFF Worker `73f64a79-6cac-441b-9906-9ea9e32db66d`를 100%, 소유자 bridge ON 시험 후보 `6b13cde4-4a53-42d2-873f-361f7cf5a931`를 **0%**로 실제 배포. 실행 모듈 12개 동일, LIVE binding/Secret 35개 보존, 소유자 브리지 플래그 1개만 ON인 별도 버전. 일반 요청은 시험 버전으로 가지 않음.
- **APP643 실제 CORS 확인 [PR #985](https://github.com/andrawing1212/soridraw-music/pull/985), [Actions #43509021261](https://github.com/andrawing1212/soridraw-music/actions/runs/43509021261) SUCCESS:** 기존 안전 Worker 엔트리의 승인 소유자 follow 경로+PREVIEW origin+PUT/DELETE OPTIONS preflight+요청 헤더 `Cloudflare-Workers-Version-Overrides` 조합에만 허용 응답 추가. 새 안전 Worker 버전 **`962ee432-fadb-456e-8836-50675aa76b84` 100%**, 종전 시험 후보 **`6b13cde4-4a53-42d2-873f-361f7cf5a931` 0%**. 35 바인딩/Like DO/비밀 변경 없음, 단 1개 소스 모듈 추가 OPTIONS 처리, 나머지 모듈 바이트 동일; 실제 외부 OPTIONS 204·필요 CORS 헤더 PASS. 원본 D1/R2/Functions/Rules/사용자 데이터 변경 없음.
- **APP644 앱 한정 클라이언트 [PR #986](https://github.com/andrawing1212/soridraw-music/pull/986):** `setExploreFollow`의 **기존 Firebase 인증·AppCheck를 사용하는 PUT/DELETE 요청에만**, `preview.soridraw.com` + 명시적 `?ownerFollowCanary=1`을 열었던 **해당 탭(sessionStorage)** + 기존 정확한 승인 소유자 UID 대상 조건이 모두 참일 때 0% 버전 override 헤더 추가. 조건 불일치/일반 탭/일반 프로필/TEST/PRODUCTION은 원래 RequestInit 그대로. 다른 기능·목록/Feed API 호출·서버 폴링 추가 없음. 독립 합성 표적/호스트/탭 범위 테스트, TypeScript, Vite Build, 기존 팔로우·좋아요 포함 [product quality #43509604144](https://github.com/andrawing1212/soridraw-music/actions/runs/43509604144) SUCCESS.
- **PREVIEW Hosting 배포 [PR #987](https://github.com/andrawing1212/soridraw-music/pull/987), [Actions #43510162140](https://github.com/andrawing1212/soridraw-music/actions/runs/43510162140) SUCCESS:** 실제 Hosting source SHA **`541883c3f651c5100cd28d08e48ca8e3bc5753dd`**, exact remote build PASS, `https://preview.soridraw.com/` 응답 확인, RTDB Rules SKIPPED, TEST/PRODUCTION unchanged PASS. APP644은 일반 사용자 트래픽·서버 Auth/RTDB/D1/R2/Worker/Secret/Rules 및 사용자 원본 변경 없이 Hosting만 배포. 이 문서 이후 HEAD가 달라도 새 앱 배포물로 해석 금지.
- **실사용 필수 남음 / 명확한 HOLD:** **A 소유자 계정 PC·모바일**에서 `https://preview.soridraw.com/?ownerFollowCanary=1`을 열어 Explore 자신의 프로필에 머물고, **다른 계정 B**의 PREVIEW 탭도 동일한 명시 시험 URL로 열어 A 프로필을 팔로우→취소. A는 팔로워 창 클릭·새로고침 없이 숫자가 자동 변하는지 확인. 이는 아직 실행/증명되지 않았고, signed B 실제 요청의 Cloudflare 버전 선택·정본 반영·DO alarm→Functions→RTDB 및 실제 비용도 **NOT TESTED**. 소스 PASS·CORS 204·Hosting PASS를 자동 수신 PASS로 주장하지 않는다. 오류 발생 시 동일 팔로우 재시험을 반복하지 말고 요청/브리지 예약/정본 확정/소유자 signal 순으로 최소 진단. 시험 탭 외 기본 Worker 100%를 보전하고 시험 기능을 일반 사용자에게 확대하거나 0%→100% 승격 금지.
- **상태 재사용:** APP641/642/643/644 기존 SHA·Actions PASS 재검사 금지. 현재 PR #970 Draft/미병합. GitHub 문서-only 갱신은 코드·Hosting/Worker 재배포가 아님.

---

## CURRENT — APP638/641 PREVIEW 팔로우 저장 긴급 복구·제한 간소화 실제 Worker PASS / 소유자 자동 수신 OFF (2026-11-14 KST)

- **새 실사용 실패 증거:** B의 팔로우·해제에서 서버 처리 오류/변경 제한 반복, B의 해제는 나중에 정본 반영됐지만 A는 수동 팔로워 창을 눌러야 갱신. 이전 APP634 Hosting PASS는 실패를 해결하지 못함. 별도 사용자 실제 계정 재시험·PC/모바일 자동 수신 아직 FAIL/HOLD.
- **복구(공유 Cloudflare PREVIEW Worker만):** APP635 구버전 `d5d14cf8...`로의 직접 전환은 Cloudflare HTTP400이라 **트래픽 전환 전 HOLD** (Actions #43500909012). APP637는 당시 활성 `5d0f74b1...` 35개 바인딩/12개 소스 모듈 및 Secret/좋아요 DO v1을 그대로 상속하고 owner bridge 플래그 `SORIDRAW_OWNER_FOLLOW_BRIDGE_READY_607` 하나만 `0`으로 바꾼 비활성 버전 생성 PASS, 직후 GET 404로 배포 전 HOLD (#43501732907). **APP638는 해당 비활성 버전만 재조회·검증 후 100% PREVIEW 활성화 PASS** [Actions #43502517618](https://github.com/andrawing1212/soridraw-music/actions/runs/43502517618), 안전 OFF 버전 `6437d86a-09c5-4ff0-8be5-ecfabd4a1f77`. 강제 rollback·새 DO 마이그레이션·기존 Secret 교체 없음. 이를 통해 새 소유자 전달 예약이 기존 팔로우 정본 Writer를 가로막지 않음.
- **과잉 제한 축소:** GitHub 원본 APP380 Source와 실제 esbuild Worker 모듈의 따옴표/`6e4` 표기가 다르므로 APP639 1차 엄격 소스 탐색은 version create 이전 `TARGET_EXACT_ONE_MODULE` HOLD (Actions #43503323935). [APP640](https://github.com/andrawing1212/soridraw-music/actions/runs/43504064080) 실제 활성 소스 GET-only로 확인 후 [PR #981](https://github.com/andrawing1212/soridraw-music/pull/981) / [Actions #43504391637](https://github.com/andrawing1212/soridraw-music/actions/runs/43504391637)에서 **팔로우 추가 R2 이력·10분30회·하루120회·반대 클릭 쿨다운 호출 단 1곳 제거**. 최종 PREVIEW Worker 활성 버전 **`73f64a79-6cac-441b-9906-9ea9e32db66d`**. 기본 Cloudflare actor limit 분당 60회 + Firebase/Auth + 정본 ordered idempotency·replay 유지; 좋아요 및 기타 UI·데이터 구조 불변. 기존 R2 이력 삭제·재생성 0.
- **실제 검증 경계:** 새 버전의 35개 바인딩, Like DO v1, 서버 비밀, owner bridge OFF, 대상 모듈 1개·한 호출만 차이, 다른 11개 소스 바이트 동일, TEST/PRODUCTION/별도 owner Worker 비변경, D1/R2/RTDB/Functions/Rules/사용자 원본 직접 변경 없음은 Actions PASS. 그러나 **B 실제 계정 팔로우·해제 재시험 / A 자동 반영 PASS 아니다**. Owner bridge가 의도적으로 OFF이므로 A의 타 사용자 팔로우 실시간 수신은 현재 작동하지 않는다. 앞선 클라이언트 APP634 canary opt-in Hosting 코드는 그대로이나 서버 bridge OFF이며, 구독·Firebase 등록의 실제 사용자 수신 합격 주장 금지. COST 실측 PASS도 아님.
- **GitHub 최종 앱/배포 소스 체크포인트:** APP641 Worker 코드/트리거까지 병합한 `preview` HEAD `d320fb8e124c21f76bcb97bbad0374fc4a2d2ceb`, document-only merge 이후 HEAD는 달라짐. PREVIEW Hosting 앱 변경은 마지막 Actions #43495854680에서 멈춤. 자동 동기화 재활성화는 신규 실패 원인(소유자 enrollment, DO reservation, exact settled receipt/relay)이 안전하게 증명되기 전까지 금지. PR #970 Draft/미병합 보호. 정상 팔로우 재시험을 무제한 반복시키거나 rate limit을 전면 제거하지 않으며 실제 비용·서비스 응답을 별도 확인.

---

## CURRENT — APP634 단일 계정 팔로우 자동 수신 구독 조건 수정·Hosting PASS / 실사용 HOLD (2026-11-14 KST)

- **이번 실제 실패:** B가 A를 팔로우·취소해도 A PC 브라우저에서 팔로워 수가 자동으로 변하지 않음. A가 팔로워 버튼을 눌러 기존 서버 GET을 강제할 때만 숫자가 최신으로 갱신. 사용자가 직접 확인한 **실사용 FAIL**이며 과거 증상과 동일. 이전 APP633 PREVIEW Hosting SUCCESS를 실제 자동 동기화 PASS로 해석 금지.
- **확인된 코드 결함 및 한정 수정:** `ExplorePage.tsx`의 `setSearchParams({profile:user.uid})`가 시작 URL의 `?ownerFollowCanary=1`을 지움. APP633 클라이언트 `isApp608OwnerCanaryVisible`가 그 URL값을 필수로 요구해 owner RTDB listener가 시작되지 않음. [PR #973](https://github.com/andrawing1212/soridraw-music/pull/973) 병합 SHA `014526411e1c8e2bb143afcfd2e881d6dac3c971`: `src/main.tsx`에서 명시적 PREVIEW QA URL opt-in을 **탭 한정 sessionStorage**에 캡처하고 `exploreOwnerFollowerSync542.ts`의 **기존 정확한 승인 UID 검증 이후** 이를 읽도록 수정. 새로운 Firebase Auth/RTDB/서버 polling·주기 조회 없음. TEST·PRODUCTION·일반 사용자 비적용, APP527/528 유지.
- **검증·배포:** APP634 캡처/탭 이동 helper 로컬 실행 검증 PASS, [PR #973 product-quality Actions #43495306515](https://github.com/andrawing1212/soridraw-music/actions/runs/43495306515) SUCCESS (TypeScript/build 포함). [PR #974](https://github.com/andrawing1212/soridraw-music/pull/974) 트리거 병합 후 **PREVIEW Hosting 실제 배포** [Actions #43495854680](https://github.com/andrawing1212/soridraw-music/actions/runs/43495854680) SUCCESS, 최종 앱·배포 기준 SHA `28380fac763dadcb31233bc5d2ca80a613d5a44f`, exact remote build PASS, TEST/PRODUCTION unchanged PASS. RTDB Rules/Functions/Worker/D1/R2/사용자 원본 쓰기·재배포 없음.
- **남은 합격 조건:** 업데이트된 PREVIEW 주소 `https://preview.soridraw.com/?ownerFollowCanary=1`을 승인된 A 계정의 탭에서 **새로 열고**, Explore 자신의 프로필로 이동한 뒤 B에서 실제 팔로우·취소 확정 시 A PC/모바일 숫자가 **팔로워 목록 클릭·새로고침 없이** 바뀌는지 한 번 확인해야 함. 이 실사용 경로는 **아직 재시험 증거가 없어 HOLD**. 실패 지속 시 동일 클릭 검증 반복이 아니라 실제 enrollment callable, epoch, RTDB owner listener, Cloudflare owner relay 전달 증거를 순서대로 조사. 브라우저 예외가 기존에 조용히 삼켜질 수 있음. 서버 활성 APP629/630/632와 기존 PASS 재수행 금지.
- **PR #970 여전히 Draft/미병합**, 서버 코드/운영 release branch. 과거 고정 8초 vs 현재 30초 Follow-only 검사 불일치는 APP634 직접 원인으로 해석하지 않고 별도 구형 검사 이력으로 남김. 기능 전체 완료, PC/모바일 실사용 PASS, 비용 PASS 주장 금지. 이번 기록 갱신은 document-only로 새로운 Hosting/서버 릴리스가 아님.

---

## CURRENT — 검증 재사용 체크포인트: 소유자 팔로우 자동 동기화 (2026-11-13 KST)

- **최신 APP599 롤백 구조적 NO-GO / LIVE 바인딩 검증 (2026-11-13 KST):** [PR #967](https://github.com/andrawing1212/soridraw-music/pull/967) 및 [PR #968](https://github.com/andrawing1212/soridraw-music/pull/968) 병합, 기준 앱 SHA `14099d39947e3e7cedd7bd48476e755e6e4b9431`. [APP599 실제 Actions #43410278046](https://github.com/andrawing1212/soridraw-music/actions/runs/43410278046)에서 **새 항목**인 LIVE 바인딩 23개 비교: 기존 Wrangler 구성은 vars·D1·R2·Like DO·**ratelimits 포함** 14개 명시, 대시보드 전용 변수/Secrets 이름 9개 미명시. `keep_vars:true`가 있어 보존될 가능성은 있지만 전체 이름·값·권한·런타임 구성의 정확한 동일성은 **NOT PROVEN** (9개가 삭제된다고 단정 금지). 실배포 Worker의 API 메타데이터에서 `compatibility_date=2026-08-28` 확인. 로컬 Miniflare/workerd가 지원하는 최신 날짜 `2026-08-06` 때문에 **기존 fetch 경로 런타임 응답 비교는 실행 전에 FAIL/HOLD**. 날짜를 낮춰 허위 PASS로 처리하지 않는다. APP598 원본 코드 hash 및 byte prefix/Node/Wrangler local dry-run PASS는 **기존 [#43404303307](https://github.com/andrawing1212/soridraw-music/actions/runs/43404303307) 증거 재사용**, 이 결과는 전체 경로 런타임 동등성 PASS가 아님.
- **APP599 결정적 차단 원인:** Cloudflare 공식 [Rollbacks / Bindings](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)는 **DO 클래스 생성·삭제 등 lifecycle migration 이후 그 이전 Worker 버전으로 일반 rollback 불가**를 명시한다. 현재 APP598의 `soridraw-explore-preview` 기존 Like DO `v1` 다음 신규 `OwnerFollowerRecovery557`의 `new_sqlite_classes` `v2`는 이 제약에 해당. 기존 LIVE 활성 `350ce33d-ec83-49d0-a4ae-c25d2d90f59e` 버전이 조회 가능해도, 동일 Worker에 v2 migration 적용 뒤 이 버전으로 안전하게 복구할 수 있다는 주장은 **FAIL**. **현재와 동일 Worker에 DO v2 OFF 배포 = NO-GO (새 실험 실행 금지).** 현재 Worker/Bindings/Secrets/기존 DO, TEST/PRODUCTION, 공유 D1/R2/RTDB/Functions/사용자 데이터 모두 변경 0. 앱 자동 A←B PC·모바일 수신 여전히 OFF/미검증.
- **후속 독립 설계 필요:** 기존 Worker의 DO class lifecycle을 건드리지 않는 별도 격리 owner-DO Worker/네임스페이스 같은 구조를 검토하고, 기존 Worker와 연결되는 최소 신호 라우팅·FULL LIVE 바인딩 보존·복구 절차를 별도 승인 범위에서 검증하는 것을 권장. 이것은 이번 사용자가 승인한 배포 없는 검증의 **다음 독립 작업**이며 지금 생성·배포·권한·데이터 변경 지시가 아님. 이미 확인한 APP597/598 및 독립 QA/D1/RTDB/Functions/Hosting PASS 반복 금지. 추가 근거 [#968 최종 검증 기록](https://github.com/andrawing1212/soridraw-music/pull/968#issuecomment-6850468930).

- **최신 APP597 PREVIEW Worker 실제 GET-only 검증 PASS (2026-11-13 KST):** [PR #962](https://github.com/andrawing1212/soridraw-music/pull/962) / GitHub `preview` SHA `e87eb5113c7161f36a2fefa07ee6a7fbc5d75856`의 첫 진단 실행은 Actions checkout refspec 역슬래시 오류로 Cloudflare 호출 전 FAIL. [PR #963](https://github.com/andrawing1212/soridraw-music/pull/963)에서 변수 3곳만 고쳐 병합, 최종 검증 [Actions #43400469773](https://github.com/andrawing1212/soridraw-music/actions/runs/43400469773) **SUCCESS**. Cloudflare 실제 `soridraw-explore-preview` 100% 활성 버전 `350ce33d-ec83-49d0-a4ae-c25d2d90f59e` (이전 사용자 스크린샷과 일치); 복구 **후보** 버전 `332ca384-725d-46aa-8824-e19a3543bed8`은 원격 버전 메타 조회 가능함을 확인. 활성 코드 모듈 집계 SHA-256 `82f8ffb762f8fd55f5a6284333db220dca9790981bbec91d8d6d18c102617065`; 기존 D1 `DB/RATE_DB`, R2 `PROFILE_MEDIA/EXPLORE_CACHE`, 좋아요 DO, `SORIDRAW_ENVIRONMENT=preview` 일치 PASS. 신규 팔로우 DO `OWNER_FOLLOW_RECOVERY_557` 및 owner 전송 ON 설정은 **없음**. TEST 활성 `ddd2255a-75cc-4db9-8905-b47338558cb0`, PRODUCTION 활성 `af81502a-298d-4ec6-bc2a-0c529d6dc29e`는 읽기만 수행; Cloudflare API GET 이외 요청 0, 공유 사용자 원본/D1/R2/RTDB/Worker 설정 쓰기 0.
- **APP597 GO/NO-GO:** 복구 후보 버전 조회는 **실제 롤백 기능 PASS가 아니며**, active Worker 코드 해시와 새 canonical build의 바이트·기능 동일성 **아직 입증되지 않음**. `.deploy/preview-worker-release.trigger`는 과거 Writer 고정 SHA `5bf84dee4c9db7f0ce8296a57781be9161d8e59f`를 대상으로 하므로 이 구형 릴리스 절차로 OFF 배포 강행 금지. 기존 Worker `350ce33d` 및 기존 D1/R2/DO, TEST/PRODUCTION 그대로 유지. **OFF DO 배포 HOLD**; 다음 단계는 활성 소스의 정확한 비변경 재현·v1→v2 DO migration/바인딩 경계·복구 실행 경로를 새 기능 영향 없이 검증하는 것. 활성 소스·바인딩/롤백 비교가 성립하기 전에는 어떤 Worker deploy/rollback/migration도 실행하지 않는다. 기존 QA·APP588·Functions 3개 설치·PREVIEW Hosting 및 이번 APP597 read-only PASS 재검사 금지.

- **최신 APP593–595 관리자 Cloud Shell 실제 설치 (2026-11-13 KST, 공유 Firebase 프로젝트 `soridraw-app-866a5`):** PR [#958](https://github.com/andrawing1212/soridraw-music/pull/958) → [#959](https://github.com/andrawing1212/soridraw-music/pull/959) → [#960](https://github.com/andrawing1212/soridraw-music/pull/960)로 한정 설치 스크립트 수정, 마지막 `preview` SHA `16261fbdb17a6ef48d60fc83f1874b53ab2a0858`. 2026-11-13 사용자가 제공한 실제 관리자 Cloud Shell 로그에서 HMAC Secret `SORIDRAW_OWNER_FOLLOW_HMAC_539`, `SORIDRAW_OWNER_FOLLOW_ENROLL_HMAC_544` 두 개 생성 성공 및 Gen2 Functions `publishExploreOwnerFollower542` / `enrollOwnerFollow544Candidate` / `verifyOwnerFollowEpoch547Candidate`의 `asia-northeast3` **Successful create operation 3건 확인 (실제 서버 생성 PASS)**. Firebase CLI는 그 뒤 Artifact Registry `asia-northeast3` 이미지 cleanup policy 자동 설정에 실패하여 명령 종료 상태만 FAIL. **실제 함수 생성 실패로 해석하거나 동일 배포 명령 재실행 금지.** CLI가 해당 2개 Secret에 런타임 compute 서비스 계정의 Secret Accessor 권한을 부여한 로그도 확인됨. 함수들은 코드 컴파일 OFF로 설정되어 있으므로 **앱 자동 동기화 활성화 PASS 아님**. 이번 로그는 별도 `gcloud functions describe` 사후 상태 조회, PC·모바일 실사용, 청구 비용 확인을 포함하지 않음.
- **이전 APP592 IAM HOLD는 과거 이력:** GitHub Actions 서비스 계정의 `secretmanager.secrets.list` 권한 부족은 **그 GHA 배포 경로에서만 유효**하다. 관리자로 인증한 Cloud Shell의 APP593 경로에서 비밀 2개·신규 함수 3개 설치는 완료되었으므로 더 이상 “Secret과 Functions가 미설치”라고 현재형으로 보고하지 않는다. GHA 권한은 확대하지 않았음. Artifact Registry cleanup policy는 **공유 리전 리포지토리의 자동 이미지 삭제 규칙**이므로 재배포나 전체 이미지 삭제로 해결하지 말고, 기존 정책·보존 기간과 영향 확인 후 별도 판단한다.
- **다음 실행점:** 기존 독립 QA→D1 2컬럼/RTDB Rules→PREVIEW Hosting→Functions 3개 생성 PASS 증거를 재사용. 2026-11-13 제공 Cloudflare 콘솔 캡처 기준 PREVIEW 활성 Worker 버전 `350ce33d`, 현재 소유자 DO 바인딩은 미표시, 소유자 전송 활성 플래그는 없음. Worker 활성 버전·릴리스 번들·롤백을 정확히 맞춘 **PREVIEW 1계정 한정** 연결이 남음. TEST·PRODUCTION Worker, 공유 데이터 원본·기존 팔로우·좋아요, 서버 Secret 값, GHA IAM 변경 금지. **실제 A←B PC·모바일 자동 수신은 아직 미검증/HOLD**.

- **최신 APP591 / 실제 PREVIEW Hosting PASS (2026-11-13):** PR [#955](https://github.com/andrawing1212/soridraw-music/pull/955) 병합 SHA `732cd3a982d7d568ebe35cbbd726711632ecb54b`, [PREVIEW Hosting Actions #43320921340](https://github.com/andrawing1212/soridraw-music/actions/runs/43320921340) **SUCCESS**. 팔로우 owner-listener가 PREVIEW 명시 카나리 URL 외에서는 Firebase Auth 확인조차 하지 않도록 조기 종료하는 보호 수정만 배포. Functions/Worker/RTDB/D1/사용자 원본/TEST/PRODUCTION 변경 없음; 자동 팔로우 수신 활성화는 계속 OFF. 아래 `b3b444...` Hosting 기록은 이보다 이전 성공 이력이다.
- **APP592 공유 Functions 최초 설치 시도 / IAM HOLD (2026-11-13):** PR [#956](https://github.com/andrawing1212/soridraw-music/pull/956) 병합 `preview` SHA `90550fab2ed4ff9da3151672d682c3666e5946b3`. [Actions #43322423137](https://github.com/andrawing1212/soridraw-music/actions/runs/43322423137) exact release guard·Functions 소스 빌드·기존 Firebase 인증·Google Cloud 프로젝트 `soridraw-app-866a5` 확인 PASS. 다음 **읽기 전용** `gcloud secrets list`에서 GHA 서비스 계정 `secretmanager.secrets.list` **IAM_PERMISSION_DENIED**. 이후 Secret Manager 2건 생성·Functions 542/544/547 설치·Worker/DO/Rules/사용자 데이터 변경은 **실행되지 않음**. 프로젝트 콘솔 표시 `SORIDRAW-1212`는 동일 프로젝트의 이름이며 별도 프로젝트가 아니므로 재확인 요구 금지. 원인 증거는 [#956 실제 실패 기록](https://github.com/andrawing1212/soridraw-music/pull/956#issuecomment-6838042587).
- **다음 실행 한 지점:** 서버 기능 코드를 다시 작성하거나 기존 QA/APP588/Hosting을 재실행하는 대신, 기존 GitHub Actions Firebase 서비스 계정의 공유 프로젝트 **Secret Manager 최소권한 확보 또는 신뢰할 수 있는 관리자 직접 비밀키 설정**을 먼저 해결한다. 프로젝트 전체 권한 무단 확대 금지. IAM 해결 증거 전 동일 APP592 배포 재시도 금지. Worker 현재 활성 버전 `350ce33d`와 팔로우 DO 미바인딩은 2026-11-13 제공된 콘솔 캡처 기준으로 보존; source-only Worker 배포 경로를 활성 배포로 착각하지 말 것. 실제 A←B PC·모바일 실사용은 미검증/HOLD.

- **목적/우선순위:** 새 채팅에서는 이 섹션과 현재 `preview` HEAD·관련 PR/배포 버전만 확인한다. 이 아래 날짜의 `CURRENT`는 당시의 역사 기록이며 현재 릴리스 상태가 아니다. 유효한 과거 PASS를 재수행하지 않고 미완료 작업부터 시작한다.
- **애플리케이션 기준:** 마지막 실제 PREVIEW Hosting 소스 SHA `b3b444616b5410146da0968cf0f34641cae61887` (PR #914 병합, 이후 #945/#946/#948/#949/#950/#951/#952/#953 관련 소스·보호·릴리스 정리). 이 문서만 변경·병합하는 것은 새 앱 실행물이나 새 Hosting 배포를 뜻하지 않는다. 확인: [PREVIEW Hosting Actions #43305621570](https://github.com/andrawing1212/soridraw-music/actions/runs/43305621570).
- **PASS 재사용 ① 독립 QA:** 독립 QA에서 합성 팔로우→취소 Worker/DO→Functions→RTDB 수신 실전송 PASS(기록된 지연 3,103ms / 1,690ms). [PR #914 QA 진행 기록](https://github.com/andrawing1212/soridraw-music/pull/914), [격리 DO 실행 #43034099641](https://github.com/andrawing1212/soridraw-music/actions/runs/43034099641). **이는 공유 서버 및 실제 PREVIEW 로그인 PC·모바일 PASS가 아니며 실제 통합 청구 금액도 확인되지 않았다.** 구성 변화·신규 실패 없이 기존 DO/에뮬레이터/QA 시험을 반복하지 않는다.
- **PASS 재사용 ② 공유 사전 준비:** [Actions #43301911627](https://github.com/andrawing1212/soridraw-music/actions/runs/43301911627) 실제 적용·사후 검사 SUCCESS. 공유 D1 `profile_stats`에 인증 관련 컬럼 `owner_follow_auth_epoch_532`, `owner_follow_auth_created_at_ms_544` **정확히 2개** 추가; RTDB `ownerFollowerSync532/$uid` 개인 소유자 전용 규칙 **1개** 추가. 기존 원본 행·기존 다른 RTDB Rules 보호, PREVIEW/TEST/PRODUCTION 3 Worker 활성 버전 유지. **일회성 APP588 마이그레이션과 구형 '컬럼 0개' 전제 검사를 다시 실행하지 않는다.**
- **PASS 재사용 ③ Hosting:** [Actions #43305621570](https://github.com/andrawing1212/soridraw-music/actions/runs/43305621570) PREVIEW Hosting 및 실제 `preview.soridraw.com` 응답 PASS; 같은 릴리스에서 Functions/Worker/RTDB Rules/D1 변경 **없음**, TEST/PRODUCTION Hosting 변경 없음. Hosting PASS를 팔로우 자동 수신 PASS로 대체하지 않는다.
- **현재 소스·활성화 경계:** 위 기준 SHA에서 소유자 신호 클라이언트/명시 카나리 진입, Functions 542/544/547, Worker precommit/postcommit/DO/HTTP 바인딩 기능 스위치 **컴파일 OFF**. Wrangler 체크인 구성에는 카나리 UID 및 전달 ON 변수가 없다. 기존 Worker 배포 workflow는 역사적 Worker hash를 핀하며 Hosting workflow는 Functions 배포를 제외한다. 현재 **실제 Firebase Functions 배포·HMAC 설정·PREVIEW Worker 연결 및 실사용 전달은 PASS 아님**; 소스 내 준비 상태와 실제 배포 상태를 구분한다.
- **카나리 계정:** 디렉터가 PREVIEW 본인 계정의 UID를 한 명 시험 대상으로 제공했다. UID/계정 식별자, 토큰, 서버 비밀키는 공개 GitHub 문서·트리거·CI 로그에 저장하지 않는다. 실제 Auth 계정 존재/생성시각·보호 조건·서버 측 카나리 지정은 관리자 인증 기반으로 아직 검증하지 못했다.
- **미완료/다음 실행점:** 안전한 공유 Firebase Auth 읽기 전용 실계정 확인 → PREVIEW 전용 1소유자 설정/독립 HMAC·Functions 3개와 Worker 정확한 bundle/바인딩/롤백 검증 → 승인 범위 안의 제한적 연결 → 다른 실제 계정의 팔로우/취소 후 카나리 A의 PC·모바일 자동 정본 수신 및 Cloudflare·Firebase 실제 비용 검증. 기존 좋아요·팔로우, APP527 불필요 조회 방지, APP528 120초 목록 캐시, 공유 사용자 원본 및 TEST/PRODUCTION 보호.
- **재검사 조건:** 동일 소스 SHA + 동일 관련 실제 배포 Worker/Functions/Rules/D1 계약 + 신규 장애 없음 → 위 증거 재사용. 새 코드/활성 버전/규칙/비밀 설정/권한/인증 세대가 바뀌거나 실사용 실패가 발생한 **영향 경로만** 차등 검사한다. 보안·원본 영향 고위험 변경에는 기존 별도 승인/롤백 검증을 그대로 적용한다. 모든 보고에서 `소스 CI` / `실제 공유 서버 변경` / `Hosting` / `PC·모바일 실사용`의 PASS/HOLD를 분리한다.
- **이번 체크포인트 변경:** 두 기존 문서만 수정. GitHub 문서-only 변경 자체는 코드·Worker/Functions·D1/R2·RTDB·사용자 원본·TEST/PRODUCTION 또는 Hosting 배포가 아니다.

---

## CURRENT — 정식앱 Hosting 배포 사전 위임 / 독립 QA 팔로우 실연동 PASS (2026-11-12 KST)

- **배포 권한 최신 확정:** 디렉터가 개발 책임자에게 PREVIEW 및 준비 완료된 PRODUCTION **일반 코드·Hosting 배포 판단/실행을 사전 위임**했다. 건별 승인을 반복하지 않고 실제 사용·환경 호환·롤백 안전을 확인한 뒤 기존 릴리스 경로로 배포한다. TEST 앱은 현재 사용하지 않으며 기존 리소스를 변경·삭제하지 않는다. 공유 Firebase·Cloudflare Worker/D1/R2·Rules·권한·사용자 원본 등 고위험 변경은 이 위임에 포함되지 않아 별도 범위 승인 필요. 특정 작업의 명시적 배포 금지는 우선한다. 상위 원칙은 `AGENTS.md`, 실행 지침은 `DOCS/WORKFLOW_GUARDRAILS.md`.
- **팔로우 독립 QA (실제 전송만 확인):** QA Firebase `soridraw-app` (#1083981050742)의 Blaze 결제 연결 `True`, 전용 Cloudflare Worker Secret 설정 및 인증 `HTTP 200`을 디렉터가 Cloud Shell/콘솔로 확인. 합성 B→A 팔로우·취소를 한 번씩 실행한 결과 `APP583_QA_LIVE_FOLLOW_UNFOLLOW_RTDB_PASS`, 전달 지연 3,103ms / 1,690ms, 최종 버전 2. 예산 알림은 총지출 강제 차단이 아니며 실제 청구금액 미확인. 공유 운영 Firebase `soridraw-app-866a5`는 검증 대상 아님.
- **실제 앱 릴리스 HOLD:** PR #914 `b31619db05c81e2e7c49ab990d911e7d575b0b36`는 Draft/기능 OFF/미병합. 기존 `preview` 기준 `3a2a6a5cc9e18b37e62e00a881bd429c81ef09b5`에서 코드·Hosting 변경 없음. 독립 QA Admin RTDB 수신 PASS는 실제 앱 Firebase Web SDK PC·모바일 자동 업데이트 또는 운영 정본 팔로우 경로 PASS가 아니다. 공유 백엔드 활성화 승인 전까지 무리한 병합·배포 금지. 아래 5,000명 기준의 오래된 'QA 결제 보류'·Spark 상태 서술은 당시 이력이며 현행 QA 상태로 사용하지 않는다.

---

## CURRENT — 등록 사용자 5,000명 기준 / QA 결제 보류 / 팔로우 최소 구조 결정 (2026-11-12 KST)

- **디렉터 최신 확정:** 100,000명→1,000명으로 변경했던 과거 기준을 **5,000명**으로 대체. DAU·동시 접속·팔로우 변경량을 분리해 비용과 구조를 판단. 원본 데이터·로컬 우선·PC↔모바일 정확성 보호.
- **QA 결제 명시 보류:** Google 추가 할당량 승인 메일은 확인됐지만 QA `soridraw-app`(#1083981050742) 결제 연결/Blaze/유료 QA 구성은 실행하지 않음. 기존 확인은 `billingEnabled=False`; 새로 연결·결제된 것으로 주장하지 않음. `soridraw-app-866a5` 공유 서버/데이터는 변경 금지.
- **팔로우 구조 최소화:** 실제 클릭은 서버 즉시 요청; 교차 계정 A의 **정본 확정 후 자동 업데이트**만 미해결. APP527의 불필요한 자동 D1 조회 금지, APP528 120초 목록 캐시 보호. 새 D1 트리거/outbox·전체 조회·주기적 polling은 우선 배제. PR #914의 기존 per-owner DO 복구→단일 HMAC Functions→작은 owner RTDB 신호를 우선 재사용 후보로 검토. 비용·실기기 동기화는 아직 미검증.
- **검증/릴리스:** 기존 `preview` `b3830926a85a4b75e6cf35e978b59a6543d98ffc`, PR #914 `879cab56a85a4b75e6cf35e978b59a6543d98ffc` Draft/OFF. 기존 Cloudflare DO 실격리/Emulator/CI PASS 재사용. 새 코드 배포·QA 결제·실사용 A/B·공유 backend 활성화·병합은 실행하지 않음. 상세 근거는 [FOLLOW_SYNC_5000_MINIMUM_DECISION.md](FOLLOW_SYNC_5000_MINIMUM_DECISION.md).
- **과거 기록 해석:** 아래 1,000명 기준 및 QA 결제 추진 관련 단락은 작성 당시 상태의 역사적 기록이며 최신 승인으로 재사용하지 않는다.

---

## CURRENT — 디렉터 운영 목표 1,000명 확정 / PR #914 독립 QA 확인과 HOLD (2026-11-12 KST)

- **현행 운영 규모 지시:** 디렉터가 10만 명 전제를 명시적으로 철회하고 **1,000명**을 현실적인 기준으로 확정. 검증·운영비용·구조 판단은 실제 사용 패턴과 1,000명 규모를 기준으로 하며, 10,000/100,000명 의무 부하검사·그 규모만을 위한 새 백엔드 계층·반복 감사 금지. 과거 10만 명 수치와 부하 추정치는 당시의 역사적 분석으로만 보존하고 현행 릴리스 합격 기준으로 재사용하지 않는다. **원본 데이터·Local First·변경 항목만 처리·기존 정확한 PC↔모바일 동기화 보호는 유지.**
- **PR #914 상태:** `candidate/app526-owner-follower-live-signal` 후보 `d3420eaf445a181c4d6e28a585c70a1109b4cb32`, **Draft / 미병합 / 팔로워 실시간 기능 COMPILED OFF**. PREVIEW 기준 HEAD `2a5bb3990d307a14b2f91e1b4585ec7c6a656b95` (이 기록 시점). PR을 병합하거나 Functions/Rules/공유 D1/R2/RTDB·PRODUCTION을 배포하지 않음.
- **실제 Cloudflare 격리 QA 완료:** [APP559 GitHub Actions #43034099641](https://github.com/andrawing1212/soridraw-music/actions/runs/43034099641) SUCCESS. 자동 만료형 독립 임시 Cloudflare 계정에서 DO 예약 2건·1개 알람·자동 알람·장애 복구 ACK·8회 재시도 후 HOLD·합성 데이터/알람 정리 PASS. 임시 Worker 즉시 삭제는 확인되지 않았고 자동 계정 만료에 의존하며 실제 과금 행수는 확인되지 않음. 공유 Cloudflare 계정·원본은 변경하지 않음.
- **독립 Firebase QA 격리 — 사용자 Cloud Shell/콘솔 화면 근거 (2026-11-12 KST):** QA `soridraw-app` / project number `1083981050742` / **Spark, billingEnabled=False**. 공용 PREVIEW·PRODUCTION `soridraw-app-866a5` / `91309780603` / **Blaze, billingEnabled=True**. 프로젝트 번호 서로 다름, 양측 상대 프로젝트 서비스 계정의 직접 프로젝트 IAM 바인딩 0건, 사용자 관리 서비스 계정 키 QA 0/운영 2, QA 서비스 계정 자체 정책 직접 교차 권한 0·공개 권한 0·조회 실패 0. QA 서비스 계정 목록은 최신 연속 2회 모두 **1개**이며 기존 첫 조회 2개와의 차이는 설명되지 않음. 현장 로그/화면 기반 확인이지 전체 계층·외부에 복사된 비밀키의 완전 격리 보증은 아님.
- **남은 실제 차단:** QA Auth 제공업체 미설정, QA Firestore/RTDB 미생성, QA Functions 실행에 Blaze 필요; **QA 별도 결제 연결·월 $5 예산 알림·실사용량 제한 미설정**. 예산 알림은 과금을 자동 차단하지 않는다. 실제 Worker→DO→Firebase Functions→RTDB→합성 A↔B의 팔로우/취소 후 10~20초 자동 갱신, PC/모바일 확인 및 실제 비용 측정은 **미검증**. 별도 결제 활성화/데이터베이스·Functions 생성·백엔드 배포는 비용·격리·롤백 검증과 명확한 실행 승인 전까지 HOLD.
- **다음 작업 판단:** 1,000명 기준 현재 APP527/528·30초 canonical 팔로우 묶음 저장을 보호하면서 PR #914 다중 계층의 실익을 **소스와 기존 증거만으로 우선 재평가**. 더 단순한 구조의 정확성·장애 복구·실제 비용을 비교한 뒤 최소 QA 범위를 확정한다. 이 문서 갱신 자체는 앱 코드·공유 서버·데이터·Hosting 변경이 아니다.

---

## CURRENT — 알림 Stage029 공유 D1 좋아요·팔로우 실수집 ON / PREVIEW 30일 정리 활성화 PASS, A→B 실수신 미검증 (2026-11-10 KST)
- **디렉터 승인:** 기존 좋아요·팔로우 저장 및 PC↔모바일 동기화 보호, 실알림 수집 비용 최적화 후 안전성 검증 시 PREVIEW 활성화. PRODUCTION Hosting 및 사용자 원본 변경 금지. PR #914(APP547)는 Draft/OFF 유지.
- **실측 비용 검증:** Stage028 [Cloudflare D1 Readonly #42781097105](https://github.com/andrawing1212/soridraw-music/actions/runs/42781097105) PASS. 2026-11-03~09(UTC) 7일 Cloudflare 계정 D1 전체 R22,968/W1,685, 그중 공유 canonical D1 R20,836/W243 (비용 집계·원본 행 조회 0·쓰기 0). Stage011 격리 실측 고유 알림 1건 추가 D1 R 약 +3/W+2, 동일 2시간 묶음 중복 수집 W0. 원래 좋아요·팔로우 Writer 코드·정본 스키마·묶음 저장 불변. 10만명 가정 하루 1명당 고유알림 1건이면 월 추가 D1 쓰기 약 600만 행; Workers Paid(월 포함 5,000만 행) *가정*에서는 추가 D1 쓰기 요금 없을 수 있으나 실제 10만명·전체 비용 확인으로 간주 금지. 수신자별 PK와 30일 만료 인덱스가 함께 필요하며 인덱스 제거 시 전체 스캔 발생을 SQLite PLAN으로 검증. 무조건 W3+ 차단하거나 원본 경로 변경하지 않음.
- **소스·검사:** [PR #927](https://github.com/andrawing1212/soridraw-music/pull/927) merge `b6b439bb74d3cdf44ba500e10c426a1db7e192a4`. Stage029 on/off/세 Worker/정본 D1 트리거 4개+기존 17개/30일 정리/정확한 번들 재현·복구 검사. source-only, PREVIEW 현재 실서버 읽기 전용, 제품 품질/TS/Build SUCCESS. 기존 PREVIEW Worker bundle SHA256 `da67be2c626b4dd47cd04625d0261fce96e9b107cce8ba5793434c804a2b2c28` **불변**. 원본 D1 likes/follows 정본 DDL·데이터 수정 없음.
- **실서버 활성화:** [PR #928](https://github.com/andrawing1212/soridraw-music/pull/928) 1회성 owner-exact-head 승인 trigger merge `3b5e4473dda8a970800c683b0aed1051c86d8558`. [실제 Actions #42783035785](https://github.com/andrawing1212/soridraw-music/actions/runs/42783035785) SUCCESS (2026-11-10 08:30 UTC). PREVIEW Worker 새 version `350ce33d-ec83-49d0-a4ae-c25d2d90f59e`; 실행 코드는 기존과 동일, PREVIEW 전용 `SORIDRAW_NOTIFICATION_RETENTION_013=1`, `SORIDRAW_NOTIFICATION_SCHEMA_READY_013=1` 설정, 기존 cron `37 * * * *` 유지. **공유 D1 `soridraw_notification_activation_002.id=1.enabled` 0→1 정확히 1행 변경 후 재확인 PASS**. 공유 D1 4개 알림 트리거는 PREVIEW·TEST·PRODUCTION 모든 canonical Writer에 영향을 주므로 TEST/PROD Worker 불변을 별도 확인. GET OPTIONS 204/미인증 401/POST 405/Origin 403, 기존 Feed 200 W0 PASS. 사용자 원본 일괄 변경·백필·삭제 없음. rollback 불필요(활성화 사후검사 PASS).
- **보호·복구:** 새 알림은 실제 정본 확정 이후 추가 inbox/만료 인덱스 W2, 같은 actor/receiver/subject/2시간 버킷 중복은 W0. 만료 정리는 PREVIEW에서만 매시간 UTC :37, 최대 8회×200개/종류·정확히 30일 경계·변경 없는 R2 스냅샷 W0. 수집 장애가 생기면 기존 canonical 데이터를 건드리지 않고 공유 D1 1행만 **OFF**로 돌릴 수 있도록 `notification-social-029-emergency-off.yml` 수동 workflow 준비; 한 번 사용된 ON release workflow는 제거. 실제 안전한 OFF 실행은 별개로 아직 미실시.
- **미검증·정상 종료 조건:** 사용자가 제공한 PC PREVIEW 서명된 본인 GET 200/0건은 Stage027 당시 PASS. Stage029 활성화 후 *새로운* A→B 좋아요·팔로우 알림의 실제 생성·인증된 B 수신, A/B PC↔모바일 표시 및 시간차는 **미확인**, 자동 만료 cron 실제 첫 삭제도 별도 미확인. 실계정 2개로 기존 정본 좋아요/팔로우 동작을 한 번씩 수행해 B 알림 패널 재열기로 검증 필요. 수신에 실패하면 미완료로 유지하고 기존 원본·수집중단 복구 판단.

---

## CURRENT — 알림 Stage027 PREVIEW 실인증 GET 상태 표시 Hosting 배포 PASS / 사용자 PC 조회 PASS·실알림 수집 OFF (2026-11-10 KST)
- **현재 승인:** 기존 좋아요·팔로우 W1~W2/동기화 보호, 실알림 비용 최소화와 실제 로그인 수신 검증. PR #914(APP547)는 Draft/OFF·보류. 사용자 원본·공유 D1 수집 활성화·TEST/PRODUCTION Hosting 금지.
- **구현:** [PR #924](https://github.com/andrawing1212/soridraw-music/pull/924) merge `680b292377232f34704420857dfdd65fc2e993a3`. 기존 PREVIEW 알림 패널에서 본래 **사용자 명시 열기 1회** 발생하는 Firebase ID token+AppCheck GET의 결과만 표시: 확인 중/검증된 본인 수신함 건수/HTTP 오류 코드. 요청·폴링·토큰 로그·브라우저 저장·새 D1 쓰기 **추가 없음**. 계정 전환/닫기/응답 지연 시 이전 사용자 결과 표시 차단. 기존 예시 알림은 실제 인증된 건수에 합산하지 않음.
- **검사·Hosting:** PR 알림 통합 격리·로컬 기록 격리·공통 제품 품질/TS/Build 모두 PASS. [실제 PREVIEW Hosting 배포 run #42774788583](https://github.com/andrawing1212/soridraw-music/actions/runs/42774788583) **SUCCESS**. 정확한 release source SHA `680b292377232f34704420857dfdd65fc2e993a3`, `https://preview.soridraw.com/` 검증 PASS. 공유 RTDB Rules SKIPPED, TEST/PRODUCTION 불변 PASS. 기존 PREVIEW Worker `332ca384-725d-46aa-8824-e19a3543bed8` (Stage026) 변경 없음.
- **실인증 검증 아직 미완료:** 검증 UI는 배포됐으나 이 세션에서 실제 사용자의 서명된 JWT+AppCheck 요청을 직접 실행하지 않음. 디렉터가 PREVIEW에 로그인해 알림 패널을 1회 열면 `PREVIEW 서버 인증 연결 정상 · 본인 수신함 N건 조회` 표시로 실제 HTTP 200 확인 가능(개인정보·토큰 제출 불필요). 수집 OFF이므로 0건은 정상일 수 있으며, 이 메시지는 좋아요·팔로우 실수신 PASS가 아님.
- **비용 차단:** 이미 물리 측정된 Stage011 고유 알림 1건의 추가 `D1 R 약 +3/W+2`는 기본키 수신함 조회와 만료 인덱스 유지를 위한 구조. 현재 2시간 단위 배우·대상·수신자 중복 W0, 수집 OFF W0, 탐색·알림 패널 단순 방문 쓰기 W0. **기존 좋아요·팔로우 전체 W1~W2 합산 기준 초과 위험 때문에 공유 D1 래치 계속 OFF**. 인덱스를 빼서 30일 만료 전체 스캔을 유발하는 값싼 편법 금지.
- **남은 작업:** 실계정 인증 200 확인→실제 A→B 좋아요·팔로우 전달 경로 비용 W1~W2를 만족하는 독립 설계 또는 디렉터 제품 선택→세 Worker/공유 D1 롤백 경로 재검증→수집 ON 및 PREVIEW PC·모바일 실사용. Stage027은 사용자 1차 실알림 출시 완료가 아님.

- **PC 실사용 증거 추가 (2026-11-10 16:45 KST):** 디렉터가 로그인한 PREVIEW 알림 패널의 스크린샷을 제공했고, `PREVIEW 서버 인증 연결 정상 · 본인 수신함 0건 조회` 표시 확인. Stage027 클라이언트는 기존 Firebase ID Token + AppCheck GET 성공 및 본인 수신함 데이터 검증 후 이 상태를 표시하므로 **사용자 PC의 실인증 서버 조회 PASS** (사용자 제공 화면 기준). 별도 관리자 HTTP 로그나 모바일 환경은 검증하지 않음. 화면의 좋아요·팔로우·관리자 개인 메시지는 `예시` 표기가 있는 샘플이며 실제 소셜 알림 수신 0건. A→B 실알림 송수신, 30일 실제 삭제, 모바일 동작은 미확인. 공유 D1 수집 OFF, 사용자 원본 변경 없음.

---

## CURRENT — 알림 Stage026 PREVIEW Worker 30일 예약 스케줄 실제 배포 PASS / 수집·정리 실행 OFF (2026-11-10 KST)
- **승인 범위:** 디렉터는 알림 1차 출시를 우선하고 보관 30일 유지를 지시. PREVIEW Worker의 안전한 일반 배포만 진행하며 PR #914(APP547)는 Draft/OFF 유지, TEST·PRODUCTION Hosting/Worker 및 공유 사용자 원본 변경 금지.
- **코드/배포:** Stage025 30일 예약 진입점 후보 PR #920 병합 `448708f218573af0d8fa67036a364916bf0b4399`. 실행 중이던 Stage021 알림 GET-only Worker의 빌드 SHA256 `c0b500d3b14bdc767dc601fb07b865c54af20835abb3a9d3937551fa08f08216` 정확 재현 후 새 스케줄 최소 삽입 후보 번들 SHA256 `da67be2c626b4dd47cd04625d0261fce96e9b107cce8ba5793434c804a2b2c28` 확인. 릴리스 게이트 PR #921 소스 merge `e3d5d16b9322c34a39258b56b50168eda9e7b7a5`, one-use 승인 트리거 PR #922 merge `d939b57b3d061f50eee9dcb6a5abeb44a58b7d44`. [실제 배포 Actions #42772177891](https://github.com/andrawing1212/soridraw-music/actions/runs/42772177891) SUCCESS. **새 활성 PREVIEW Worker version `332ca384-725d-46aa-8824-e19a3543bed8`**.
- **실제 사후검증:** PREVIEW cron 정확히 `37 * * * *` (UTC) 하나만 등록. GET 옵션 204/미인증 401/POST 405/허용하지 않은 Origin 403, 기존 Explore Feed 200 및 D1 W0 PASS. PREVIEW Worker 번들 exact hash, TEST·PRODUCTION Worker 버전/바인딩 불변, 공유 D1 4개 알림 트리거 및 기존 17개 트리거 불변, 알림 `activation.enabled=0` PASS. 배포 성공으로 rollback 불필요.
- **활성화 명확한 구분:** Worker 예약 실행은 등록됐으나 `SORIDRAW_NOTIFICATION_RETENTION_013` 및 `SORIDRAW_NOTIFICATION_SCHEMA_READY_013` 런타임 플래그는 둘 다 존재하지 않음. 따라서 매시간 스케줄 호출이 오더라도 **공유 D1/ R2 만료 정리는 실행되지 않음**. 알림 수집 래치 역시 OFF, 좋아요·팔로우 실알림 생성되지 않음. 알림 계정별 실제 Firebase JWT+AppCheck 인증 GET 200, PC↔모바일 실수신은 미검증.
- **ON 전 필수 판단:** 기존 격리 물리비용 실측 Stage011에서 알림 트리거 ON은 정본 변경 1회당 약 `D1 R+3/W+2` 증가; 기존 팔로우/좋아요 쓰기 예산과 충돌 위험. 공유 D1 수집 ON은 TEST·PRODUCTION의 같은 DB Writer에도 영향. 실제 사용자 동작·비용 호환/복구가 확정되기 전 ON 금지.
- **완료점:** 본 Stage026은 PREVIEW Worker 예약 **배포 PASS**, 알림 전체 기능·실제 자동 삭제·사용자 수신 **미완료**. 1회성 배포 워크플로는 후속 PR에서 제거해 재실행 경로를 폐쇄하고 기존 GET API·로컬 생성 기록 보호.

---

## CURRENT — 알림 Stage021 PREVIEW Worker GET 전용 최소 릴리스 PASS / 실제 인증 사용자 200 미검증 (2026-11-09 KST)
- **디렉터 승인:** 2026-11-09 YES. Stage020에서 검증한 현재 활성 PREVIEW Worker 동일 소스(`5bf84dee4c9db7f0ce8296a57781be9161d8e59f`)에 Stage019의 알림 GET 전용 import·route만 삽입. PREVIEW Worker 외 TEST·PRODUCTION, 공유 D1/Functions/Rules/Hosting/R2/사용자 원본은 변경 금지.
- **코드·승인:** 전용 안전 릴리스 코드 PR #905 병합 `240aa385635d8f14d6bf0db7af37ebb3ca1502df`; 1회 owner-account exact-HEAD 승인 기록의 단일 트리거 PR #906 병합 `c5e0d9a5d773b63a4ae49131f655bea809be2f78`. [실제 배포 Actions 42569346089](https://github.com/andrawing1212/soridraw-music/actions/runs/42569346089) **SUCCESS**.
- **실행물 동등성:** 기존 활성 Worker `2960d485-fe66-4136-9f84-41ce3e0d4b58`, 이전 모듈 SHA256 `ac2e5ffb9abbb530a0ae5bd99a6b5e86fc066281985a5b8cb5fb95fe45b4b9e3`, 최소 GET 후보 SHA256 `c0b500d3b14bdc767dc601fb07b865c54af20835abb3a9d3937551fa08f08216` 사전검사 PASS. 실제 새 PREVIEW 버전 `e8772114-3f75-4143-90f3-b321592b2e74`. 다른 Worker 구성·바인딩 유지, PREVIEW GET opt-in `SORIDRAW_NOTIFICATION_INBOX_READ_ONLY_019=1`만 신규. 공유 D1 notification activation enabled=0 및 기존 4 트리거 불변 PASS. TEST/PRODUCTION Worker 버전 불변 PASS, 기존 cron 비활성/불변 PASS.
- **실제 HTTP 검증:** 알림 GET 전용 OPTIONS=204, 인증 없는 GET=401, POST=405, 금지 Origin=403; 기존 Explore Feed HTTP 200, D1 쓰기 W0 **PASS**. 이 검사는 실제 운영 요청이며 사용자 개인정보 토큰·원본 곡 변경 없이 실행함. 동작 실패 시 이전 버전 rollback 절차를 마련했으나 본 배포는 PASS하여 rollback 실행하지 않음. 1회 실행 Workflow는 완료 후 GitHub에서 제거.
- **제한:** 유효한 실제 Firebase ID token+AppCheck를 가진 사용자 세션이 없어서 **실제 로그인 사용자의 GET 200/수신 데이터, PC·모바일 동기화는 미검증**. 알림 D1 수집은 계속 OFF이며, 사용자에게 새 알림이 실시간 생성되는 상태 아님. 앱 Hosting의 서버 inbox 연결 기능 활성화·정식 배포는 별도 작업. 최초 GET은 사용자가 수신함을 직접 열 때만 하도록 설계되어 상시 폴링 없음.

---

## CURRENT — 알림 Stage018 공유 D1 기존 트리거 4개 분홍 점 정책으로 교체 PASS / 수집 OFF (2026-11-09 KST)
- **디렉터 승인:** 2026-11-09 YES — 공유 canonical D1의 기존 Stage009 알림 트리거 4개만 교체. 알림 수집 래치 OFF 유지, 기존 사용자 원본/캐시/Worker·Hosting·Functions·R2·TEST·PRODUCTION 변경 금지.
- **소스·검사:** source PR #900 merge `ee2d2f3ac1297637abd4ab08aa64203508ae1f42`, 기존 Stage017 후보 SQL blob `741166506e6dc0886a25a41ed0f3161fa334af5e`. 이전 Stage009 SQL과 비교하여 4개 트리거의 알림 설정(master/like/follow) 필터만 제거. 기존 소유자·공개·본인제외·중복방지·활성화 OFF 조건을 유지. 격리 SQLite 교체/계정·알림 통합 및 제품 품질·TypeScript·Build PASS.
- **실제 공유 D1 실행:** 1회 owner-account exact-HEAD 승인 기록을 요구하는 단일 트리거 PR #901 merge `deef111e709ad4f38983fb9be9d9f69fdf20bed8`. [Stage018 live run 42565040201](https://github.com/andrawing1212/soridraw-music/actions/runs/42565040201) **SUCCESS**. 배포 전 정확한 기존 4개, Stage007 객체, 기존 17개 core 트리거, `activation.enabled=0`, 세 Worker 활성 버전 및 공유 DB 바인딩 PASS. 기존 4 DROP + 새 4 CREATE (Wrangler 1회 파일 실행) 결과 D1 query.meta **rows_read=1,242 / rows_written=4**. 사용자 원본 행 조회·백필·삭제 없음.
- **실행 후:** 새 4개 트리거 SQL 정확 일치 PASS, 기존 17개 및 Stage007 메타데이터 원형 PASS, `activation.enabled=0` PASS, PREVIEW/TEST/PRODUCTION Worker 버전·DB 바인딩 불변 PASS. 사전·사후 SELECT-only 검사 모두 rows_written=0. 공유 Worker/Hosting/Functions/R2/Rules 배포 및 알림 수집 활성화 없음. 1회 실행 Workflow는 완료 후 제거하여 재실행 경로를 닫음.
- **미완료:** 실제 알림 생성·조회·좋아요/팔로우 이벤트 비용, 사용자 PC↔모바일 수신·미확인 동기화, 30일 서버 정리 스케줄 및 정식 환경의 실제 동작은 **미검증/NO-GO**. 수집 ON/Worker·Client 활성화 및 공유 리소스 추가 변경은 별도 승인 필요. PREVIEW 이전 알림 UI가 보이는 것과 실제 서버 알림 수신은 구분한다.

---

## CURRENT — 알림 Stage012 격리 Cloudflare D1 만료 삭제 실제 비용 측정 PASS / DB 삭제 확인 (2026-11-08 KST)
- **디렉터 승인:** 2026-11-08 YES — 30일 만료 알림 정리를 단일 임시 Cloudflare D1에서 실제 물리적 R/W·실행시간 측정하고 그 DB만 삭제. 공유 D1/사용자 원본/활성화 설정/Worker/Hosting/Functions/운영 R2 변경 금지.
- **소스·검사:** #889 병합 `06741808244a21093b1c6a6afc82f5add7a0d727` (Stage012 source SHA `7cf07d8fd711ca0d28bb3909c7084caf0d8d9812`). PR 사전 SQLite 및 기존 제품 품질·TS·Build PASS. [실제 물리 측정 #42489430117](https://github.com/andrawing1212/soridraw-music/actions/runs/42489430117) **SUCCESS**. Stage007 스키마/Stage009 OFF 트리거, 별도 source-only 개인 메시지·전체 공지 만료 인덱스, 정확한 005 정리 함수를 임시 DB에만 적용.
- **실제 Cloudflare D1 쿼리 meta (청구 행수 기준 측정, 인덱스 비용 포함):** 105건×3종 만료 + 경계 1건씩. 1차 종류별 100건(합계 300 삭제): **R1202/W300**, SQL 총 2.04ms / 네트워크 포함 1.31s. 2차 종류별 5건(합계 15 삭제): **R64/W15**, SQL 총 1.695ms / 1.25s. 3차 만료 없음: **R10/W0**, SQL 총 1.058ms / 1.24s. 30일 정확한 경계 3건은 보존. 합성 R2 캐시는 최초 1회 갱신, 재실행 시 추가 갱신 W0 (실제 R2 비용 측정 아님).
- **자원 정리:** 임시 D1 `soridraw-notify-retention-012-42489430117-1` 소유 이름·UUID 대조 후 삭제, GET 404 존재하지 않음 **PASS**. GitHub always cleanup에서 소유 DB 기록 없음 **PASS**. 운영 공유 D1·Worker·Hosting에 접근/변경하는 실행 경로 없음; 실제 알림 활성화 latch는 계속 **OFF**. 일회성 자동 재실행 워크플로는 측정 후 제거.
- **한계 및 판단:** 격리 작은 합성 D1이며 운영 공유 D1의 기존 트리거 17개, 실사용 Worker batch/동시성·실제 사용자 10만명·실 청구서·실제 R2 비용은 재현하지 않음. 코드·격리 비용 **PASS**, 운영 알림 실제 수집/30일 스케줄·PC↔모바일 수신 **미완료 / NO-GO**. 서버 활성화와 운영 스케줄은 별도 승인 필요.

---

## CURRENT — 알림 Stage011 임시 격리 Cloudflare D1 실제 행당 비용 실측 PASS / 임시 DB 삭제 PASS (2026-11-08 KST)
- **디렉터 승인:** 2026-11-08 YES — 실제 사용자 원본을 건드리지 않고 단일 임시 Cloudflare D1 생성, 기존 Stage007 8개 객체와 Stage009 4개 트리거의 물리적 R/W를 측정하고 종료 시 해당 임시 D1만 삭제. 공유 D1 latch는 OFF, Worker/Hosting/Functions 배포 및 사용자 데이터 변경 금지.
- **코드/검사:** PR #887 병합 `20f444ffeb99d96aac1bae6fb492d2601f0a9043`. [측정 run #42486971704](https://github.com/andrawing1212/soridraw-music/actions/runs/42486971704) **SUCCESS**, 오프라인 source hash/SQLite·제품 품질 PASS. 임시 D1 고유 이름 `soridraw-notify-cost-011-42486971704-1`, 공유 D1 UUID는 코드에서 접근 차단.
- **실제 Cloudflare D1 `query.meta.rows_read / rows_written` (각 종류·상태별 3회 모두 동일):**
  | 정본 변경 1회 | 트리거 없음 | 트리거 설치·OFF | 격리 DB에서만 ON |
  |---|---|---|---|
  | 좋아요 INSERT | R0 W2 | R1 W2 | R3 W4 |
  | 기존 팔로우 INSERT | R0 W2 | R1 W2 | R3 W4 |
  | 팔로우 오버레이 INSERT | R0 W2 | R1 W2 | R3 W4 |
  | 오버레이 0→1 UPDATE | R1 W1 | R2 W1 | R4 W3 |
  - **증분 해석:** 설치·OFF만으로 이벤트당 R+1, **W+0**. 가상 ON 시 기존 무트리거 정본 대비 **R+3, W+2**. 이 W2 증분에는 알림 inbox 및 만료 보조 인덱스 갱신이 포함됨. 총 36개 측정 이벤트, ON으로 12개 합성 알림 생성, 중복 좋아요 W0 / legacy 팔로우+오버레이의 중복 알림 행 0.
- **자원 복구:** 메인 작업의 소유 DB명·ID 대조 후 DELETE **PASS**; GitHub `always()` 별도 cleanup에서 **소유 DB 기록 없음 PASS**. 임시 D1 삭제 확인, 운영 공유 D1/user source 변경·Worker 배포·사용자 알림 수집 0.
- **검증 한계:** 5개 가상 canonical 테이블 기준 독립 D1 **물리적** D1 계량값이지만, 운영 공유 D1 기존 17개 트리거·실제 Worker batch/네트워크·동시성·실제 유저 규모·Cloudflare 전체 청구서까지 재현하지 않음. 특히 W4 총량을 운영 실제 좋아요 Writer 1회 과금으로 일반화 금지. 격리 ON은 임시 D1 안에서만 수행; 실제 수집 latch는 OFF. 사용자 PC↔모바일 수신/보존 처리 아직 미검증.
- **판정:** 소스 수준 격리 호환 및 임시 D1 물리적 증분 비용 측정 **PASS**. 알림 실제 수집 ON·Worker 릴리스·실사용 **별도 승인과 검증 전까지 NO-GO**.

---

## CURRENT — 알림 Stage010 실제 공유 D1 비용 기준값 + 격리 부하 PASS / 수집 OFF (2026-11-08 KST)
- **디렉터 승인:** 2026-11-08 YES — 기존 공유 D1 사용자 데이터를 변경하지 않고 운영 비용 기준값(읽기 전용)과 격리 알림 트리거 부하·구형 Writer 호환을 검증. 알림 활성화·Worker/Hosting/Functions 배포 금지.
- **코드/검사:** PR #885 병합 `733aac5dd3810b99920142892ea02929d4e79eae`; [Actions #42485238752](https://github.com/andrawing1212/soridraw-music/actions/runs/42485238752) PASS. PR 제품 품질 CI PASS. 기존 GraphQL-only 비용 스크립트 `scripts/report-cloudflare-d1-usage-readonly.mjs`를 그대로 재사용.
- **Cloudflare GraphQL 실측(2026-11-02~11-08 UTC, 총 7개 일별 집계 구간, 마지막 날짜 일부):** 공유 D1 `rowsRead=5,996`, `rowsWritten=56`, `readQueries=98`, `writeQueries=18`. 계정 전체 D1 `rowsRead=5,997`, `rowsWritten=59`, `readQueries=98`, `writeQueries=19`. 이는 실제 사용량 총계이며 현재 Stage007/009 DDL 비용 등 기존 기능 전체가 섞여 있어 알림 트리거 **이벤트별 증분 비용이 아님**. 30일 단순 환산·과금 예측은 미확정이며 플랜 비용·Workers/R2/Firebase는 포함되지 않음.
- **격리 SQLite 부하:** Stage009 원본 4 트리거 pinned SHA 기준, 기존 Writer 대 후보의 사용자 정본 결과 비교. OFF 1,000×3=3,000건 → 추가 논리적 쓰기 **0건**. 테스트 환경 ON 10,000×3=30,000건 → 추가 논리적 쓰기 **20,000건** (각 이벤트 W0~W1, legacy + overlay 동일 버킷 중복 방지). OFF 재전환·중복 재생 3,000건 → **0건**. 정본 내용 변화·중복 알림 키 없음. 테스트 실행 시간 1,351.4ms는 로컬 SQLite에 한정, Cloudflare CPU/과금·17개 다른 운영 트리거 부하가 아님.
- **운영 상태 확인:** 12개 알림 객체(5 테이블·3 인덱스·4 트리거) 스키마 일치, `activation.enabled=0`, 실제 공유 D1 SQL 쓰기 0, 클라이언트/Worker 미활성화 유지. GraphQL 집계 및 SELECT-only 메타데이터 외 사용자 행 조회 없음.
- **판정:** 격리 호환성 PASS / 운영 전체 비용 기준값 확보. **실제 알림 활성화 GO는 아직 아님.** 활성화된 트리거의 실제 Cloudflare 이벤트당 `rows_read/written`·CPU 및 PC↔모바일 수신·30일 보존/정리·공유 데이터 안전 검증이 남음. 비승인 원본 변경·인공 운영 사용자 이벤트를 만들지 않음.

---

## CURRENT — 알림 D1 Stage009 트리거 4개 실제 설치 PASS / 활성화 OFF 유지 (2026-11-08 KST)
- **사용자 승인:** 2026-11-08 YES — 공유 canonical D1에 알림 트리거 4개(좋아요 INSERT, legacy 팔로우 INSERT, overlay 팔로우 INSERT 및 following UPDATE)만 추가. 활성화 래치 OFF(0) 고정, 기존 사용자 원본·Worker/Hosting/Functions/R2 변경 금지.
- **정본 후보:** #879 격리 31개 이벤트, 추가 논리적 알림 쓰기 7건(이벤트당 W0~W1); #880 source-only SQL blob `69c7be8779cf8b6b22aee023d41a1fc50b4f41a4`, 원본 001 4문 그대로 추출. 코드 릴리스 경로 #880 + 메타 조회 5개 테이블 수정 #882.
- **처음 실패:** #881 [42483830668](https://github.com/andrawing1212/soridraw-music/actions/runs/42483830668) 은 사전 검사에 3개 테이블만 조회해 기존 17개 트리거 중 6개만 확인한 **검증기 오류**로 D1 변경 전에 차단. 실패한 릴리스 재실행 없음.
- **실제 완료:** #883 trigger-only PR 병합 `cc387e00cf04349bc9369763ebd06327d6f36e2b`; [Stage009 live run 42484117688](https://github.com/andrawing1212/soridraw-music/actions/runs/42484117688) 1회 **SUCCESS**. 소유자 exact PR HEAD 승인, fixed source/SQL pin, 사전 Stage007 8객체·latch OFF·신규 4개 부재 확인, 기존 core 트리거 17개 스키마 lock 및 세 환경 Worker 버전·DB 바인딩 확인 후 설치. Cloudflare 실행 **4 CREATE TRIGGER SQL / rows written=4**, rows read=0(DDL 실행 보고). 설치 후 신규 4개 정확한 SQL + 기존 17개/Stage007 전부 불변 + latch OFF(0) + PREVIEW·TEST·PRODUCTION 활성 Worker/binding 불변 PASS. 사후 조회 rows written=0.
- **기능·비용 미검증:** 실제 좋아요·팔로우 이벤트가 발생할 때의 Cloudflare `rows_read/rows_written`·CPU·청구 비용은 **미측정**; OFF 트리거의 활성화 래치 조건 조회가 실 이벤트 비용에 미치는 영향은 별도 실측 필요. 사용자 데이터에 인공 테스트 쓰기를 하지 않았으므로 기존 사용자 기능의 **운영 실사용 PASS를 주장하지 않음**. 알림 API/클라이언트는 OFF, 알림 생성/전달·실 PC↔모바일 수신 미검증.
- **다음 단계:** 트리거를 설치한 상태지만 알림 수집 및 사용자는 **계속 비활성화(NO-GO)**. 정본 수집 활성화/Worker API 배포/실사용/30일 cleanup schedule/실비용 측정은 단계별 별도 승인과 안전성 검증 후에만 진행. 자동 DROP/기존 원본 되돌림 없음.

---

## CURRENT — 알림 D1 Stage007 실제 공유 스키마 설치 PASS / 알림 기능 OFF 유지 (2026-11-08 KST)
- **명시 승인:** 디렉터 2026-11-08 YES — 공유 D1에 알림용 **테이블 5개·인덱스 3개·초기 OFF 활성화 1행만 실제 추가**. 좋아요/팔로우 알림 트리거, 활성화, Worker·Hosting·Functions 배포, 사용자 원본 마이그레이션·삭제는 승인 범위에서 제외.
- **소스 기준:** #876 병합 `8684f0708a17993085c13fba0ecf63d18b403f92`; 고정 Stage007 SQL blob `d20f09f596032822f21ae279c59bce835b802469`. 기존 공용 D1 릴리스 시스템을 변경하지 않고 소유자 서명·1회 PR용 경로를 별도 구현.
- **실행 결과:** #877 승인 트리거만 병합한 `preview` SHA `d287ed5cab68bcef4c3f8936c1b4c8b7b50eb6ce`. [release run 42480911910](https://github.com/andrawing1212/soridraw-music/actions/runs/42480911910) **SUCCESS** (2026-11-08 21:35 KST). 적용 전 `NOTIFICATION_D1_PREDEPLOY_VERDICT=PASS_ABSENT`, 세 Worker 활성 버전·공유 D1 바인딩 일치. Wrangler D1 실행 **9 SQL문 / Cloudflare 과금 지표 rows written=14**, 기존 사용자 레코드 backfill/delete 없음.
- **실제 설치 후:** 5개 테이블 + 3개 인덱스 정확한 스키마 PASS, 알림용 트리거 4개 미설치, `soridraw_notification_activation_002(id=1).enabled=0` PASS, PREVIEW/TEST/PRODUCTION Worker 활성 버전·DB 바인딩 변경 없음. Postflight 읽기 쓰기 0, 자동 DROP 롤백 없음.
- **사용자 기능:** 알림 클라이언트/Worker API 활성화 스위치 계속 OFF. PC·모바일 실제 알림 생성/수신 **미검증(기능 비활성)**. 기존 Explore/좋아요·팔로우/Music Note/Library/Recent 기능 변경 없음.
- **향후 별도 승인:** 알림 트리거 추가 및 정본 수집 활성화, 30일 정리 스케줄, Worker API 배포/실인증·실사용, 비용/호환 검증은 아직 NO-GO. 이 기록은 아래 11월 7일 코드 후보 및 'D1 미배포' 역사 상태보다 우선한다.

---

## CURRENT — 알림 계정 설정 API·PC↔모바일 동기화 CODE CANDIDATE / 서버 활성화 금지 (2026-11-07 KST)
- **디렉터 승인:** 2026-11-07 "YES" — 인증 API와 PC·모바일 알림 설정 동기화 **코드·검사까지만 진행**. 공유 D1/Worker/Rules/Functions 실제 배포는 별도 승인.
- **후보 PR #867:** `GET/PUT /v1/me/notifications/preferences` (인증된 Firebase UID만 사용, 기존 Worker `/auth-test` 경유 JWT·AppCheck 검증), 타인 UID 지정 거부, no-store/Origin 허용, 요청 크기 제한 및 실패 시 쓰기 재시도 없음. D1 설정 CAS revision으로 PC/모바일 stale overwrite 방지(409 최신 설정 제공).
- **계정 동기화 코드:** 알림 설정 화면을 *명시적으로 열 때만* 본인 설정 GET, 실제 토글 변경 시만 PUT. 이전 브라우저별 로컬 OFF/개별 값은 서버 revision=0인 첫 연결에만 1회 이관; 서버에 기존 변경이 있으면 그 값을 우선하고 충돌 시 구형 로컬 설정으로 덮지 않음. 기본값 그대로인 계정은 열기만으로 W0. 서버 ACK 후에만 로컬 저장 확정하며 in-flight 중 개별 토글 잠금. 상시 polling/앱 로딩 시 추가 서버 읽기·쓰기 없음. **다른 기기 변경은 설정창 재진입 시 반영**하며 실시간 푸시 동기화라고 주장하지 않음.
- **2중 릴리스 차단:** 클라이언트 `NOTIFICATION_ACCOUNT_SYNC_ENABLED_003=false`, Worker `NOTIFICATION_PREFS_003_COMPILED_OPEN=false` + 환경 플래그 확인. 현재 사용자는 기존 로컬 알림 설정 UI만 사용하며 실제 계정 API 요청·D1 비용 0. 기존 좋아요·팔로우 Writer, DB 원본, 캐시·Music Note/Library/Recent 유지.
- **잔여 필수:** D1 후보 마이그레이션/활성 Worker 실인증·구형 Worker 호환·기기별 localStorage 충돌 이행·소규모 실사용/비용 측정·보안/백엔드 배포 허가. 코드 검사 PASS는 사용자 PC·모바일 실사용 PASS가 아님.

---

## CURRENT — 알림 저비용 정본 트리거·UID별 설정 CAS·30일 보관 후보 / 활성화 금지 (2026-11-07 KST)
- **승인 범위:** 사용자 YES로 기존 좋아요·팔로우 서버 확정 변화와 알림 기록 연결 후보, 수신자 권한·보관기간·비용 검증. 실사용/공유 DB·Worker 배포는 승인 범위 밖.
- **실제 코드 확인:** 좋아요 요청 `/v1/me/likes/batch` 응답은 legacy queue ACK이며 확정 아님. 정본 `likes` INSERT만 알림 후보. 팔로우 legacy `follows` INSERT 및 overlay `explore_follow_overrides_348`의 net-new/0→1만 후보. 서버에서 owner와 actor 도출, 중복·해제·비공개·본인 제외.
- **코드 후보:** PR #866. 기존 Worker/Writer·기존 원본 변경 없이 `cloudflare/explore-worker/candidates/20261107_01_notification_inbox_candidate.sql`의 기본 OFF 래치와 추가 D1 테이블/트리거/만료 인덱스 후보, 서버별 UID 알림 조회·개인 설정 CAS 및 30일 bounded cleanup 함수. 일반 알림 UI·생성 기록 탭 그대로 유지.
- **주의:** 아직 UI→서버 설정 이동·JWT/AppCheck HTTP 바인딩·관리자 권한 연결·물리 cleanup schedule·비용 실측 미완료. 소스 SQLite PASS여도 배포·실사용 PASS가 아님. 공유 D1 migration/Worker/Rules/Functions/TEST/PROD 절대 자동 배포 금지. 별도 승인 전 실 알림 0.

---

## CURRENT — 알림 패널 첫 구현 PREVIEW Hosting PASS / 이벤트 전달 백엔드 미구현 (2026-11-07 KST)
- **디렉터 승인:** 영상 참고, 왼쪽 메뉴 '알림' 클릭 시 메뉴 오른쪽 간결한 세로 패널. 각 알림은 왼쪽 보낸 사람 프로필 사진, 가운데 내용, 오른쪽 팔로우 또는 곡 썸네일. 곡 썸네일은 실제 검증된 `audioUrl`이 있을 때 기존 GlobalPlayer로 재생, 그렇지 않으면 허용된 곡 페이지 경로로만 이동. 알림 종류는 좋아요(해제 제외)·신규 팔로우(해제 제외)·곡 생성 완료·관리자 공지·개인 메시지. 알림 주기 기본 2시간(하루 12회), 변경 권한은 관리자 메뉴 전용.
- **1차 실제 구현:** #846 merge `883d58b0c0ccd670966706a1bd078dd757fcd99e` — StudioLeftRail에 알림 팝오버, 별도 NotificationPanel/CSS, 개인별 유형 설정(현 단계 브라우저 로컬 저장), 관리자 App Settings의 수집 주기 설정(기존 `app_settings/notification_schedule`, 관리자 명시 저장 시에만 1 write; 기존 Rules의 `appSettings` 권한 적용). 기존 탐색 좋아요·팔로우/곡 저장 UI·RTDB 흐름 변경 없음.
- **강제 구분:** 사용자 원본·실제 좋아요/팔로우/완성/관리자 메시지의 발송 이벤트는 **아직 생성·수집·전달하지 않음**. PREVIEW 주소에서만 *'화면 미리보기 · 실제 사용자 알림이 아닙니다'*라고 표시된 예시가 보이며, 다른 환경에는 실제 알림처럼 가짜 행을 제공하지 않음. 일반 사용자에게 취합 주기 변경 UI 없음. 백엔드 전달 기능이 붙기 전 관리자 저장 값은 서버 취합 실행에 실제 영향을 주지 않음. 사용자 유형 설정도 계정 간 동기화 미구현.
- **검사·배포:** #846 최종 SHA `ef9ac6018274a0309141bb6bfb86ec0df2704766`, [quality run 42257711125](https://github.com/andrawing1212/soridraw-music/actions/runs/42257711125) SUCCESS (Notification UI 계약, 관리자 권한 경계, TS, Build, Like/Studio 관련). PREVIEW Hosting-only #847 merge `e676efc247929877af30ccefd17464a35bb2e8e2`, [run 42258260521](https://github.com/andrawing1212/soridraw-music/actions/runs/42258260521) SUCCESS: `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_EXACT_BUILD=PASS`, `TEST_PRODUCTION_UNCHANGED=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`. Worker/Functions/D1/R2/Rules 원본 변경 없음.
- **OPEN (기능 전체 완료 아님):** 좋아요·팔로우 확정 이벤트의 server-side actor/owner 검증, 곡 완료 이벤트, 관리자 공지·개인 메시지 발행, 수신자별 권한·영속 알림함·읽음 처리, 2시간 모음 전송 worker/scheduler와 전달 비용/멱등성, 브라우저별 선호도 계정 동기화를 설계·구현·검증 후 별도 고위험 공유 백엔드 배포 승인 필요. 이번 UI는 실기기 PC/모바일 아직 미검증. **일반 Preview Hosting 자동 승인으로 공유 서버 자원을 변경하지 않는다.**

---

## CURRENT — Studio 저장·해제 ‘서버 접수 마지막 클릭’ 순서 및 첫 진입 미완료 인계: PREVIEW PASS / 실기기 OPEN (2026-11-06 KST)
- **디렉터 요청:** 앱 업데이트/재실행 직후 PC·모바일의 Studio 하트와 Music Note membership 불일치. 화면 캐시만 맞추지 말고 **서버가 마지막으로 접수한 SAVE/UNSAVE 클릭**을 최종 사용자의 의도로 판단해 두 기기가 복구되도록 승인.
- **확인한 기존 한계:** 인계 RTDB slot seq는 `Date.now()`·이전 같은 slot seq 기반으로만 생성해 20곡/slot 정리 뒤 계정 내 최종 접수 순서를 복구하지 못할 수 있었음. 다른 기기 `onChildAdded`가 서버에 남아 있는 미완료 인계를 받아도 복구 타이머 위주이며 Studio/Music Note 첫 표시에는 투영하지 않았음.
- **소스 수정:** PR #836 검증 `c3e008bd10954903eb89e8f44574c8ca557d0cd1`, merge `dd8c79db4052a3348b378a939afba23c12732232`. 기존 영속 UID root `userSync/$uid/studioHeartHandoffs.version`을 쓰는 동일 transaction에서 `seq = max(root.version, previous.seq, Date.now())+1`으로 단조 증가하는 서버 접수 순서 부여(새 쓰기 아님). 기존 account-private RTDB slot listener에서 UID·정확 documentId·유효 곡 JSON 확인한 미완료 receipt를 기존 비정본 Music Note/Studio 하트 미리보기 레이어에 바로 표시. 미확정 최신 로컬 클릭 우선, 과거 서버 ACK local outbox보다 최신 seq일 때만 새 서버 요청 우선. 처리된 slot 제거 시 해당 비정본 미리보기만 정리. 곡별 5초 묶음·W0/W1 유지, 추가 Firestore read/write·전체 재조회·캐시 강제 초기화 없음.
- **검사·배포:** #836 CI **6/6 PASS** (RTDB emulator/ACL/20슬롯, Studio 10곡, Music Note Catalog, Recent·Auth, TS/Build 및 접수 순서/첫 진입 회귀). Hosting-only #837 merge `f6566f4314f59c09ab2f73bb23f919eea0caccfb`. [PREVIEW run #42230782362](https://github.com/andrawing1212/soridraw-music/actions/runs/42230782362) SUCCESS, `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_EXACT_BUILD=PASS`, `TEST_PRODUCTION_UNCHANGED=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`. 공유 데이터·Rules·Functions·Workers·D1/R2/TEST/PROD 변경 없음.
- **OPEN(제품 합격 금지):** RTDB slot은 완료 뒤 삭제되므로 **처리 완료된 모든 곡에 대한 영구적인 서버 마지막 클릭 원장은 아님**. 서버 접수 전 A 종료도 B에서 원격 복구 불가. 이미 R2 Music Note Catalog가 누락된 정본을 자동 복구하는 기능도 아니며, 공유 영구 원장/백엔드/Rules 변경은 이번 Hosting-only 승인 범위 밖으로 별도 승인·안전 검토 필요. PC↔모바일 재실행 초기 일치와 저장·해제 1초 종료 실사용 미확인. GitHub CI PASS와 PREVIEW Hosting PASS를 실제 사용자 PASS로 취급하지 않음.

---

## CURRENT — Studio 저장 하트↔Music Note 표시 불일치: 검증된 목록 기준 수정·PREVIEW Hosting PASS / 실기기 확인 OPEN (2026-11-06 KST)
- **디렉터 보고:** 앱 업데이트 후 스튜디오에서 노란색 저장 하트로 표시되지만 Music Note 목록과 저장 상태가 맞지 않는 현상이 반복. 사진에서 스튜디오 제목 `깊어지는 시간의 궤적` 하트 저장 상태 확인; Music Note 사진은 일부 목록만 보여 서버 원본 누락 여부 불명.
- **확인한 원인:** Studio `isSongFavorited`가 브라우저의 영속 `recentHeartAuthority` 값을 먼저 반환하는 반면 Music Note는 독립 `favoritesStore`와 UID별 Catalog 갱신 목록을 사용. 과거 `confirmed:true` 하트 영수증이 지금 화면의 정확 문서 membership과 다르더라도 하트에 남을 수 있었음.
- **최소 수정:** #833 검증 SHA `ccd68a3599cedd68b3c40e60b2eb2d188ea64eab`, 소스 merge `6d9006cc86cd266c7fa5c0c44e20af99b3130b1f`. 같은 UID의 전체 Catalog가 검증된 R2 결과이거나 cache/profile revision 영수증 일치 + 기존 RTDB initial-ready 상태인 경우, Studio 하트를 **Music Note와 동일한 활성 `favoritesStore.statusMap`**의 정확한 `favoriteFirestoreId` / `musicNoteFavoriteId` 기준으로 표시. 미검증 Catalog는 과거 하트를 지우는 근거로 쓰지 않음. 아직 확정 전 로컬 pending은 우선, 더 최신으로 명시된 remote preview는 그보다 우선. 편집으로 분리된 Recent Song은 기존 단독 저장 의미 유지. 사용자 원본/카탈로그/하트 데이터를 별도로 재작성하지 않음.
- **검사:** #833 PR CI **6/6 PASS** (Studio 10곡 / RTDB handoff 에뮬레이터 / Music Note Catalog / Recent 복원 / Auth / TS+Build). 과거 confirmed=true/실제 표시 없음, confirmed=false/표시 있음, pending save/unsave, 순서가 보장된 remote preview 및 기존 비용 보호 회귀 포함.
- **배포:** Hosting-only #834 merge `e279b6a66dec8c30cef284dd4bd437c160f84da3`, [PREVIEW run #42211215658](https://github.com/andrawing1212/soridraw-music/actions/runs/42211215658) SUCCESS: `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_EXACT_BUILD=PASS`, `TEST_PRODUCTION_UNCHANGED=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`. 공유 Rules/Functions/Workers/D1/R2 및 사용자 원본 변경 0, 추가 페이지 방문 서버 read/write 없음(코드 계약).
- **실사용 OPEN:** 인증 PC·모바일에서 동일 곡의 Studio 하트와 Music Note 목록이 앱 업데이트, 재접속, 저장 및 해제 확정 후 일치하는지 사용자 확인 필요. 실제 Firestore 원본이 누락됐는지 여부는 이 코드 검사로 판단 불가. 별도 빠른 종료/서버 ACK 전 클릭 손실 문제는 여전히 미해결 가능; 이 표시 전용 수정으로 전체 동기화 완료 처리 금지.

---

## CURRENT — Studio 하트 빠른 종료 후 기기 간 불일치: 이전 outbox 차단·최신 인계 복구 수정, PREVIEW 배포 PASS / 실기기 QA OPEN (2026-11-06 KST)
- **새 디렉터 실사용 FAIL:** PR #827 배포 후에도 A가 하트 저장/해제 후 약 1초에 종료하면 B가 약 3초 뒤 실행해도 최종 상태가 맞지 않는 경우 발생. 양쪽 기기를 함께 다시 실행하면 그제야 `저장되었습니다.` 알림 후 일치. 첫 화면 목록 지연 문제는 별도로 이미 사용자 PASS.
- **코드에서 확인한 원인·보완:** B에 같은 곡의 오래된 로컬 pending outbox가 존재하면 새 A 영속 RTDB receipt를 무조건 건너뛰던 경로. **B의 이전 요청이 서버 ACK된 seq**보다 A의 영속 영수증 seq가 정확히 더 최신이고 다른 기기일 때만 B가 해당 receipt를 이어받도록 수정. 미확정 최신 로컬 클릭·다른 곡·같은/오래된 seq는 그대로 보호. 예전 in-flight 처리가 새 영수증 이벤트를 삼키는 경우 재예약. 정본 이미 일치할 때 새 Firestore 쓰기 없이 기존 exact read 결과로 B 캐시/하트 교정.
- **큰 곡 인계 보호:** 기존 24k RTDB receipt 제한을 넘는 전체 Studio UI 스냅샷은 가사·프롬프트·키워드·Suno 소유권/미디어와 음악 저장에 필요한 필드는 보존하고 UI 비필수 메타만 제외한 **구버전도 읽을 수 있는 일반 JSON**으로 대체. 필수 내용이 여전히 큰 경우 잘라 저장하지 않음. RTDB 수신 실패/인계 미접수 시 성공으로 간주하지 않음.
- **검사:** #830 마지막 검증 SHA `a563158ea0b7d2fb55021691d29f4a8faef33231`, PR CI **6/6 PASS** (RTDB emulator, 10-song, Recent, Music Note, Auth, TS/build). 소스 merge `1e30420fd2e4fc2a2a7668a20547dd999141506b`.
- **PREVIEW Hosting 배포:** #831 merge `cda9e1f6e0358b4502f582f202c72fe39211137d`, [Actions 42202832481](https://github.com/andrawing1212/soridraw-music/actions/runs/42202832481) **completed SUCCESS**. `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_EXACT_BUILD=PASS`, `TEST_PRODUCTION_UNCHANGED=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`. RTDB Rules/Functions/Workers/D1/R2/공유 원본 변경 없음. 기존 5초 묶음 저장·정상 W0/W1 목표 유지, 예외 복구에는 bounded 비용 가능(실측 아님).
- **OPEN / 합격 기준:** 로그인된 PC↔모바일에서 A 저장 및 해제 각각 1초 뒤 종료 → B 3초 뒤 실행 → 추가 A 실행 없이 B의 Recent 하트·Music Note가 최종 일치하는지 실기기 검증 필요. 서버 **ACK 전에 A가 종료되어 RTDB 영수증 자체가 미접수된 경우 B 단독 복구 불가능**(현재 설계 한계), 따라서 사용자 기능을 전체 PASS라고 보고하지 않음. 정상 기능이 다시 FAIL이면 무리한 반복 재시도/서버 전체 스캔 대신 실제 접수/ACK/로컬 pending 증거로 경로 판별 후 최소 조치.

---

## CURRENT — Studio 하트 빠른 종료 후 다른 기기 인계: 재시도 경로 수정·PREVIEW Hosting PASS / 실사용 OPEN (2026-11-06 KST)
- **디렉터 실사용 확인:** 앞선 Music Note 첫 진입 목록 표시 지연은 해결(PASS). 새 문제는 A에서 하트 저장/해제 직후 1초 만에 앱 종료, 약 3초 뒤 B 실행 시 최종 상태 불일치가 생길 수 있음. 5초 이전 B 진입도 늦게라도 일치해야 한다는 목표.
- **확인한 코드 원인:** 다른 기기의 RTDB 영속 인계 receipt에 대한 claim/저장 실패가 child_changed를 발생시키지 않을 때 B가 다시 시도하지 않아 미완료 요청이 멈출 수 있었음. 서버 ACK 이전 A 종료로 receipt 자체가 도착하지 않은 경우는 별개이며 B에서 복구 불가능.
- **최소 코드 수정:** #827 검증 SHA `6cc745721dba33ac470a14d5670a6af24f28d3f5`, 소스 merge `e8f8716f108989746ad48d230c2a9dede601a525`. B는 실제 받은 exact UID/곡/seq/최종 원하는 상태 receipt만 보관, 실패 claim도 60초 기존 쿨다운으로 최대 3회 제한 재시도. 삭제/더 최신 seq가 오면 오래된 시도 차단, 네트워크 재연결 시 미완료에 한해 재개. 정상 데이터 R/W 추가 0 목표, 전역 폴링·새 백엔드 없음. 기존 5초 묶음/W0-W1, Studio Recent/Music Note, 사용자 원본 유지.
- **검사·배포:** #827 CI 6/6 SUCCESS (RTDB emulator, 10곡, Recent, Music Note, Auth, TypeScript/Build). #828 Hosting-only merge `3495b13d885e99e4f99239aa66b6424c4eb83113`, [Actions run 42130638887](https://github.com/andrawing1212/soridraw-music/actions/runs/42130638887) SUCCESS: PREVIEW Hosting, exact build, TEST/PRODUCTION unchanged PASS, SHARED_RTDB_RULES_DEPLOY SKIPPED. 공유 Rules/Functions/Workers/D1/R2 및 원본 데이터 변경 없음.
- **OPEN:** PC↔모바일에서 저장/해제 각각 A 1초 종료 → B 최초 진입 → 5초 이후 최종 자동 일치 실사용 재시험 필요. 서버 ACK 전 A 종료를 100% 복구하지 못하므로 전체 문제 완료 선언 금지. 사용량 비용은 실제 실측하지 않았으며 실패 재시도 추가 호출만 예외적 발생 가능.

---

## CURRENT — Music Note 첫 진입 때 변경곡 한 개만 먼저 표시되는 현상: PREVIEW 수정 배포 PASS, 실기기 QA OPEN (2026-11-06 KST)
- **디렉터 확인:** 이번 문제는 PR #819 하트 패치의 회귀가 아니라 전날부터 있었던 별도 화면 표시 문제. 저장/해제 PC↔모바일 양방향 반영은 실제 디렉터 확인 PASS. 그러나 A에서 변경한 뒤 B가 Music Note에 진입하면 변경곡 한 개만 1~2초 표시되고 나중에 전체 목록이 나타나는 현상.
- **원인 확인:** 전체 Music Note Catalog가 아직 준비되지 않은 초기 구간에도 RTDB 변경곡 한 개가 favoritesStore에 들어오면 FavoritesPage의 기존 'isFavoritesLoading && 목록 길이 0' 조건이 로더를 우회. 또한 UID별 로컬 캐시 존재만으로 Loading false가 되는 경로는 완전한 Catalog 영수증과 별개.
- **수정:** PR #822 merge c40d739dc0bc474131229ab9d152378ddffebe23 (검증 commit 80457a2ba237b22bbbd9348a6622afa860c031ac). 검증된 same-UID warm Catalog 영수증이 있을 때만 즉시 전체 목록 표시. 그 외에는 Catalog 수신 전 한 곡 delta가 존재하더라도 기존 지연형 소형 로더를 표시. Catalog 수신/오류 후 기존 완료 처리는 유지. 저장/해제·원본·폴더/검색·RTDB·서버 읽기/쓰기 추가 없음.
- **검사·배포:** PR #822 관련 CI 7/7 SUCCESS (Music Note warm-first-paint, Music Note Catalog, Recent/login, Studio 10곡/RTDB, 반응형, auth, likes, TypeScript/Build). trigger-only PR #823 merge e50ae0274705c2d3b7a87fde196c5d3765fd4710. [PREVIEW Actions 42121427452](https://github.com/andrawing1212/soridraw-music/actions/runs/42121427452) SUCCESS: SHARED_RTDB_RULES_DEPLOY=SKIPPED, FIREBASE_PREVIEW_DEPLOY=PASS, PREVIEW_EXACT_BUILD=PASS, TEST_PRODUCTION_UNCHANGED=PASS.
- **실사용 남음:** 동일 로그인 계정 A에서 저장/해제→B에서 Music Note 최초 진입 시 바뀐 곡 한 개만 선표시되지 않는지 PC·모바일에서 확인 OPEN. CI+배포 PASS ≠ 제품 실사용 PASS. 캐시 초기화 요구·전체 서버 재조회 금지.

---
## CURRENT — 5초 미만 종료 후 기기 간 저장 해제: Music Note PASS / Studio 최근 하트 표시 FAIL → 수정 배포, 실기기 재검증 OPEN (2026-11-06 KST)
- **디렉터 실사용 FAIL:** PC→모바일·모바일→PC 모두 출발 기기 하트 해제 후 5초 전 종료, 다른 기기 Music Note 해제 정상이나 Studio 최근 생성곡 하트 채워진 상태 유지. 5~10초 동기화 미달.
- **원인:** 받는 기기가 studioHeartHandoffs 요청을 서버에 확정하더라도 recentHeartAuthorityRef 과거 저장=true 확정 기록 갱신 누락. Studio 하트는 Music Note보다 그 기록을 우선. 원래 기기 재진입 시 canonical 완료 확인 경로도 같은 누락.
- **수정:** PR #819 merge 2ee6196f6f41b1c77484c46fcdb55a85603a40fa (검증 4437f961c68173993b2fd1284be4407e62e941e2). 서버 확정·정확한 인계 영수증 정산 후 해당 곡의 Recent authority만 갱신/지속 저장. 재진입 시 확인된 canonical 결과에도 적용. 더 최신 로컬/RTDB 클릭 및 다른 문서 링크 보호. 추가 Firestore read/write, 공유 Rules/Worker/Functions/D1/R2 변경 없음.
- **검사·배포:** PR #819 GitHub CI 6/6 SUCCESS, 정확 링크/신규 요청 보호/복구 후 Recent 표시 회귀 포함. PR #820 merge 685625c7d8eb465c80b280b9c748923ca774f9d6; [PREVIEW Hosting Actions 42117514214](https://github.com/andrawing1212/soridraw-music/actions/runs/42117514214) SUCCESS. SHARED_RTDB_RULES_DEPLOY=SKIPPED, FIREBASE_PREVIEW_DEPLOY=PASS, PREVIEW_EXACT_BUILD=PASS, TEST_PRODUCTION_UNCHANGED=PASS.
- **남은 확인:** 양방향 5초 전 종료→다른 기기 5~10초 후 Studio Recent 하트 꺼짐, Music Note 해제 유지, 새로고침 후 유지하는지 실제 PC·모바일 재시험 OPEN. CI PASS와 실사용 PASS 구분. 사용자 캐시 초기화/원본 변경 금지.

---
## CURRENT — Studio 하트 5초 미만 종료 후 기기 간 인계 / PREVIEW 배포 PASS, 실기기 QA OPEN (2026-11-06 KST)
- **승인:** 디렉터 YES로 공유 RTDB Rules 읽기 전용 대조 → 기존 규칙 불변·UID 전용 인계 경로 한 개만 추가 확인 시 PR #816 병합과 PREVIEW Hosting/공유 Rules 배포 승인. PRODUCTION/TEST Hosting 변경 금지.
- **소스 및 검사:** PR #816 merge `f5612b8876e3bbf1d1a23e440d5cb3d3140fc167` (검증 head `1b88aa4f92e2ddb8e0dfc4bf2c3bbd304905f1d0`), CI **7/7 SUCCESS**. RTDB emulator 두 기기 claim 단일 승자·오래된 ACK 차단, 20개 슬롯/24KB 제한, 기존 5초 정산·10곡/Recent/Music Note/로그인·TypeScript·Build 보호. [Live GET-only run 42114181734](https://github.com/andrawing1212/soridraw-music/actions/runs/42114181734): `ADD_ONLY_STUDIO_HEART_HANDOFF`, 기존 ACL 변경 0, 원본 사용자 데이터 변경 0.
- **배포:** trigger-only PR #817 merge `074d771ab6fb3e84c996ed1bf6e9f8acbf9728fd`; [Actions 42114809401](https://github.com/andrawing1212/soridraw-music/actions/runs/42114809401) **SUCCESS**. 공유 RTDB Rules 두 차례 live re-GET 후 정확히 `studioHeartHandoffs` 자식 한 개만 추가, post-PUT exact 확인 PASS. PREVIEW Hosting 배포·exact build·TEST/PRODUCTION Hosting 불변 PASS. 공유 Rules는 세 앱 공용이나 기존 규칙은 변경 0; Functions/Workers/D1/R2/Firestore 사용자 원본 이전·삭제 없음.
- **실기기 QA 구분:** 디렉터 모바일 저장 해제→10초 이상 대기→종료→PC 하트/Music Note 일치 PASS는 기존 5초 정산의 실사용 검증. **새로운 5초 이내 앱 종료 후 다른 기기 인계**는 인증 PC·모바일에서 아직 미검증(OPEN). 새 기능 전체 제품 PASS로 보고하지 않음.

---

## CURRENT — Studio 하트 5초 묶음·반복 클릭 제한 / 소스 QA PASS · PREVIEW Hosting 릴리스 요청 (2026-11-06 KST)
- **승인 범위:** 디렉터 YES — 30초→5초 곡별 최종 상태 묶음, 첫 클릭 기준 최대 15초 대기, 다중 시간대 반복 클릭 감지, 기존 RTDB live preview 및 Firestore W0/W1 최적화 유지. 모바일 A 종료 후 다른 기기 B가 미완료 요청을 이어받는 별도 기능까지 최종 목표.
- **이번에 실제 구현한 부분:** PR #814 소스 head `3ade7aff56a35896a0210ef8b196dd9151d73384`, merge `4d6655648a5336d02c582c772cc72c17c6298480`. 곡별 마지막 클릭 5초, 최초 클릭 후 최대 15초에 정산 시도, 신규/구 pending outbox 재개 호환, 같은 곡 5초 6회/30초 10회/5분 20회 시 20초/60초/5분 단계적 UI 클릭 차단 및 한 번만 안내. 제한된 클릭은 UI/RTDB/Firestore로 보내지 않으며 다른 곡 정상 10곡 저장은 보호. `favoriteCount` 별도 공통 30초 통계 묶음 유지.
- **소스 QA:** PR #814 최종 후보 GitHub Actions 5/5 SUCCESS (Studio ten-song + new 5s guard/15s cap, Music Note, Recent login, Auth storage, product quality, TS/Build). 코드 검사와 실제 PC·모바일 동작은 구분.
- **제품 핵심 문제 OPEN / 미완료:** A가 5초 전 종료하면 현재 새 PREVIEW 코드도 그 요청을 Firestore에 확정할 수 없음. RTDB `userSync/{uid}/musicNote` 마지막 미리보기 1개를 영속 곡별 요청으로 간주하거나 PC가 무조건 재적용하면 과거 데이터 부활/충돌 위험. 안전한 10곡 인계에는 별도 UID-소유 곡별 bounded receipt 경로와 원자적 최종 상태/중복 commit/악성 요청 제한·공유 RTDB rules 안전 검증이 필요함. **공유 RTDB Rules/Functions/Worker/D1/R2 사용자 원본에 대한 변경 없음.** 공유 Rules 배포는 Hosting 자동 승인 대상이 아니며 별도 사전 승인을 필요로 함.
- **릴리스 요청:** PREVIEW Hosting-only 소스 변경. `deploy_shared_rtdb_rules=false`, TEST/PRODUCTION 변경 금지. Actions 배포 결과와 실기기 QA는 아직 OPEN; 배포 PASS 또는 근본 문제 해결로 주장 금지.

---

## HISTORICAL — Studio 하트 표시 불일치 보정 / PREVIEW 배포 PASS · 종료 후 저장 완료는 FAIL (2026-11-06 KST)
- **디렉터 재현:** PC를 닫은 상태에서 모바일의 기존 저장곡 하트를 해제하고 곧바로 모바일 앱 종료. 30초 후 PC 시작 시 최근 생성곡 하트는 해제된 것으로 보이는데 Music Note 원곡은 저장된 채 남음. 서버 원본에 확인되지 않은 미확정 RTDB preview가 다른 기기에 확정 상태처럼 반영된 것이 원인 경로. 사용자 원본 삭제·정리 금지.
- **수정:** PR #810 (검증 head `890a67474497ae65222a6bc7186786b6f6436b10`, merge `1af402bac6296894490672a480eecc3ec295422b`). 수신 첫 RTDB retained `heart-preview-save/unsave`와 구버전 로컬 preview replay를 확정 상태로 처리하지 않음. 실시간 live preview는 이전과 동일하게 즉시 반영. Recent 하트 권위 저장은 canonical 확인 결과로 제한하며, 미확정 preview가 영구 Recent UNSAVE 표시를 기록하지 않도록 변경. 같은 기기 로컬 pending outbox 및 앱 재접속 후 자동 재시도 유지. 클릭 안내 '처리 중'과 canonical 성공 후 '완료'를 분리.
- **비용·보호:** 곡별 최신 클릭 +30초, net-zero W0/변경 W1, 10곡 독립 outbox, 기존 PC↔모바일 실시간 표시, Suno 미디어·Music Note 원본 보존. 이번 수정은 추가 Firestore/D1 read/write 또는 공유 Rules/Functions/Worker 변경 없음. 모바일 앱이 canonical 쓰기 전에 강제 종료되면 타 기기가 대신 확정 저장할 수 있다는 보장은 **하지 않음**.
- **검사:** PR #810 후보 관련 GitHub CI **5/5 SUCCESS** (종료/reconnect 회귀, 10곡/30초 보호, Recent login, Music Note, auth/likes 및 TS/Build). 소스 검사와 실사용 PASS 구분.
- **릴리스:** PR #811 merge, Hosting-only PREVIEW exact SHA `329ee1fbb5c6236ab3b669b628941dcbd757799e`. Actions run [42075969125](https://github.com/andrawing1212/soridraw-music/actions/runs/42075969125) **SUCCESS**; `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_EXACT_BUILD=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`, `TEST_PRODUCTION_UNCHANGED=PASS`. TEST/PRODUCTION 미배포.
- **정정 — 디렉터 제품 판정 FAIL:** (1) A 모바일에서 저장 해제 후 즉시 종료하고 PC B를 나중에 열었을 때 Recent와 Music Note 표시가 일치하는 것만 확인했으며, **원래 저장 해제 요청은 서버에 확정되지 않았음.** (2) A의 같은 브라우저를 재실행해야 pending이 확정됨. 이는 사용자 요구를 충족하지 못하므로 과거 **‘실사용 PASS/CLOSED’ 표기를 취소**한다. #810은 미확정 신호의 허위 표시만 막았고 종료 후 요청 인계는 해결하지 못함.
- **OPEN:** 모바일 A의 미확정 저장·해제를 A가 꺼진 상태에서 B가 서버 정본으로 확정하는 기능은 **미구현**. 5초 단축도 A가 5초 전에 종료되면 이 문제를 해결하지 못한다. 추가 공유 RTDB 규칙 변경은 승인/검증 전 배포 금지. 일반 저장/10곡 PC·모바일 실사용과 비용 실측은 별도 미검증.

---

## CURRENT — Music Note·Library 재진입 로딩 최소화, 통일된 소형 로더 / 소스 QA PASS · PREVIEW Hosting 릴리스 (2026-11-04 KST)
- **디렉터 실사용 신고:** 앱을 새로 실행한 뒤 Music Note 최초 진입에서 큰 ‘노트를 불러오는 중’ 화면이 상대적으로 길게 나타남. Library는 앱 재실행과 무관하게 매번 아주 짧은 보라색 스피너가 깜빡임. 정상 사용자 곡 데이터·저장 기능은 보호하며 두 화면의 로딩 디자인을 통일할 것.
- **확인된 원인:** PREVIEW 신규 세션에 `sessionStorage` 검증 키가 없으면 이전 Catalog 검증 기록이 있는 로컬 리스트까지 전부 숨기는 Music Note 초기 페인트 가드. Library는 페이지 컴포넌트가 매번 `tracks=[]` + `loading=true`로 시작하여 동일 UID의 이미 실행 중인 workspace session/list도 첫 페인트에 사용하지 않음.
- **이번 수정:** PR #772 merge `417a0ac6517f774b1de065bfd2214fafe9be3c9d`, 최종 검사 SHA `a88211714ddf990a075f97add4dc74b497e0f828`. Music Note는 **동일 UID에 남은 변경 없는 Catalog revision 영수증 + 이미 로드된 프로필 최신 버전 일치**가 둘 다 확인될 때만 로컬 목록을 즉시 화면에 표시. 아직 검증되지 않았거나 구버전·다른 UID는 기존 서버 검증 경로로 유지. 앱 첫 세션의 실제 R2 Catalog 검증·원본/최신값 병합 및 local-first 저장은 그대로. Library는 동일 UID의 이미 가진 세션/메모리 목록을 첫 화면에 사용; 계정 변경/공유 `?track` 라우트는 기존처럼 엄격히 분리.
- **공통 로딩 UI:** `src/components/music/MusicListLoadingState.tsx` 하나를 Music Note·Library workspace·Library playlist에서 재사용. 실제 목록이 없을 때만 마운트하고 180ms 미만의 순간 수신에서는 스피너를 보여주지 않음; 오래 걸리는 진짜 초기 로드에서만 작고 중립적인 ‘곡 목록을 확인하는 중...’ 표시. 기존 탭·분할바·카드 디자인 변경 없음.
- **QA:** PR #772 최종 후보 **5/5 SUCCESS** (product-quality, recent-login-restore, music-note-sync, auth-storage-source-and-build 및 새 warm-entry fixture/TS/Build, source-and-split). 초기 Music Note 구버전 테스트의 ‘무조건 로컬 숨기기’ 가정을 새 검증된 캐시 예외에 맞춰 수정 후 동일 작업 내 재검사 통과.
- **비용·안전:** 앱 진입·재방문 추가 서버 read/write 0. 기존 공유 Worker/Rules/Functions/D1/R2·사용자 원본·캐시 초기화·TEST/PRODUCTION 변경 없음.
- **현재 상태:** 검증된 소스가 `preview`에 병합됨. Hosting-only 릴리스 트리거 배포/배포본 exact match는 릴리스 Actions 완료 후 확정. 인증 PC·모바일의 첫 진입/재실행/계정 전환 실사용 QA는 OPEN.

---

## CURRENT — 검색어 입력 시 Music Note 선택·폴더 이동 지연 회귀 최소 수정 / QA PASS → PREVIEW Hosting 릴리스 (2026-11-04 KST)
- **실사용 실패:** 디렉터 동영상 20261104-0757·0759에서 `아인` 등 검색어 입력 상태의 Music Note 다곡 선택·선택모드·폴더 이동 시 심한 지연. 검색 정확도는 사용자 판정 PASS. 이전 복수 폴더 저장은 사용자 실사용 PASS.
- **확정 코드 원인:** #766 이후 선택/모달 상태를 바꿀 때마다 음악 가사·키워드·한글표시명 검색을 전체 목록에 반복 적용하고, `mergeMusicNoteSearchSource`가 기존 검색곡까지 매 렌더 복사해 결과 재사용을 방해. UI 선택이 검색과 무관해도 긴 문자열 파싱·대량 객체 생성이 다시 실행됨.
- **수정:** PR #768 merge `c7893f152ed91f4abebf207b917b9d7bb9489b04`; exact validated `8f6601ba88155f7b84173ef1963036d3dfb1d057`. `src/lib/songMetadataSearch.ts`에서 원본 객체별/마지막 검색어별 결과 1건을 메모리 WeakMap으로 재사용하고, 제목·가사·키워드 필드 교체/버전 변경 시 무효화. 한글 표시 키워드의 별도 계산은 캐시 MISS에서만 수행. Music Note `activeFavoriteSource`는 같은 원본·검색상태에 React memo 적용. 목록/원본 병합 시 중복하지 않은 기존 객체의 참조를 유지해 선택 반복 시 재검색을 방지. 검색 범위/결과, Library 정상 동작, Music Note 폴더 저장·선택/정렬/분할 UI 로직 변경 없음.
- **검사:** PR #768 최종 head 관련 4/4 SUCCESS (product-quality, auth-storage + TypeScript/Build + 새 검색/선택 300회 positive·negative fixture 및 identity/merge 테스트, Music Note sync, split UI). 테스트는 동일 검색어 선택 반복에 lyrics 중첩 필드 재탐색/키워드 레이블 재계산 0, 원본 수정 시 무효화, 서버검색 중복 병합 결과 보존을 확인. 실제 반응속도 장치 측정은 별도이며 CI 성공만으로 실사용 PASS 아님.
- **안전/비용:** 검색은 메모리 계산만; 추가 Firestore/RTDB/R2/D1 read/write 0. 기존 원본곡·폴더·Library 저장/공유 Worker·Rules·Functions·TEST/PRODUCTION·캐시 초기화 변경 없음.
- **배포:** 검증된 source merge의 PREVIEW Hosting 전용 트리거. Actions Hosting/정확 일치/환경 불변 PASS 후 최종 배포로 기록. 검색어가 남은 상태의 PC 연속 선택·폴더 이동 및 모바일 실사용 확인은 OPEN.
- **별도 OPEN:** 구형 곡 직접입력 ‘다음곡에 적용’ 복원 실패는 이 성능 수정 범위 밖이며 원본 미확정 상태 유지.

---

## CURRENT — Music Note·Library 저장된 키워드/가사 검색 확장 · 소스 검사 PASS · PREVIEW Hosting 릴리스 (2026-11-04 KST)
- **디렉터 실사용 판정:** Music Note 여러 곡 폴더 저장→새로고침·재접속 **PASS(CLOSED)** (2026-11-04 사진). 기존 기능 보호. 과거 곡 ‘다음곡에 적용’ 직접입력은 여전히 OPEN; #762 진단에서 해당 favorites 원본은 존재하나 직접입력 필드 미검출, recent ID 일치 없음. 데이터 소실 단정·임의 복원 없음.
- **확인한 기존 검색:** Music Note는 제목·선택 장르/스타일/사운드/분위기/주제와 목록 객체에 가사가 있는 경우 검색했으나 저장된 한글 표시 메타·상황/가사 변형 모두 포괄하지 못함. Library workspace는 제목·프롬프트만, playlist는 제목·제작자·장르 중심.
- **이번 수정:** #766 source merge `383f6badf6a5dce9b9f43107d7312d27399a5ec5`, 검증 후보 `f9a4d58d56d40babe22a7979cf383cffc31d07a5`. 공통 순수 검색 함수 `src/lib/songMetadataSearch.ts`가 현재 앱에 이미 저장/로딩된 제목, 키워드 선택(장르·스타일·사운드·분위기·주제·상황·보컬/직접입력), 한글 키워드 라벨, 프롬프트와 가사 원문/언어 변형, Suno 세부 트랙 가사를 대소문자·공백 정규화 부분 문자열로 검색. Library 폴더는 현재 로딩된 본인 workspace 원곡을 ID로 연결하여 메타데이터 활용, 공유곡의 private source는 읽지 않음. 리스트 표시/멀티선택 두 경로 동일 필터. UI 레이아웃·저장·폴더/색상·다음곡 로직 변경 없음.
- **비용/개인정보:** 입력 시 기존 보유 목록 메모리만 필터링; 검색 추가 Firestore/RTDB/R2/D1 R0/W0. 서버 전체 스캔·원본 일괄 읽기·검색 인덱스 쓰기/가사 Catalog 복사/캐시 강제 초기화 없음. 기존 Music Note Enter 선택적 검색은 그대로.
- **검사:** PR #766 관련 CI **4/4 SUCCESS** (product-quality, app498 Auth/TS/Build + 새 키워드·가사 fixtures, Music Note sync, split UI). Search helper no I/O/static and selection vs displayed filter parity tests PASS.
- **한계/실사용:** 오래된 Music Note의 원본 가사가 compact Catalog에 없으면 기존 가사 부분 검색 불가. 이미 로드된 가사만 찾으며, 과거 모든 가사의 완전한 전역 텍스트 검색이라고 보고하지 않음. PREVIEW 인증 PC·모바일 직접 검색 QA OPEN.
- **배포:** Hosting-only 릴리스 trigger. 실제 결과는 Actions run 확정 후 구분. 공유 Worker·Firestore/RTDB Rules·Functions·D1/R2, TEST/PRODUCTION 미변경.

---

## CURRENT — Music Note 여러 곡의 복수 폴더 저장·재접속 초기화 수정 / 소스 QA PASS · PREVIEW Hosting 릴리스 (2026-11-04 KST)
- **디렉터 실기기 신고 (2026-11-04):** Music Note 마이 노트에서 여러 곡을 선택해 폴더에 저장하면 화면에는 반영되지만 새로고침 또는 앱 종료 후 기존 목록이 다시 표시됨. Library 폴더는 정상으로 보여 이번 변경 대상에서 제외. 디렉터 스크린샷 4장의 당시 사용자 현상과 CACHE LIVE 진단을 확인.
- **확인된 코드 원인 두 개:** 새 복수 폴더 소속 `noteFolderIds`는 Favorites 정본에 써도 앱/R2 Media Worker Catalog 허용 필드에서 누락되어 목록 재수신 시 첫 폴더 `noteFolderId`만 남음. 별도로 Music Note `folder-update` 성공 mutation이 확정 변경분을 Catalog pending delta로 전달하지 않아 서버 저장과 R2 파생 목록이 불일치.
- **최소 수정:** #764 source merge `cc9297ab10a650fccbc5f964ac2da001c0373b32` / 검증 후보 `68cb1d203f14707e2ed7c4a5bbf65a5137bfc2da`. 사용자 수동 Save 시 정본 `noteFolderIds`와 **기존 모든 Media Worker가 이미 허용하는** `musicNoteFolderIds`를 동일하게 기록하고 새 앱의 Catalog projection/필터가 두 형태를 인식. 성공한 `folder-update/folder-delete`의 **정확히 변경된 곡들만** 기존 확정 Catalog delta outbox에 넘김 (12곡 fixture 포함, 전량 조회/재생성 없음). 오래된 Catalog에 배열이 아예 없는 명시 선택곡만 클릭 시 본인 `favorites/{id}` 문서를 정확하게 조회한 뒤 기존 소속을 보전해 저장; 권한/원본 상태/계정 다르면 저장 중단. 원본에 이미 저장돼 있지만 Catalog에서 누락된 배열은 동일한 명시적 Save로 호환 표현을 보정.
- **QA:** PR #764 8/8 SUCCESS (source-and-split, Auth/TS/Build, Music Note Catalog 521/519/517/516, Recent login, product-quality). 여러 폴더 유지·과거 원본 보전·12곡 일괄 Catalog 전달 fixture PASS. 원본 자동 백필·문서 전체 scan·페이지 진입 읽기/쓰기·Library 코드 변경 0.
- **배포:** 기존 PREVIEW Hosting 전용 릴리스 트리거만 변경. 실제 Hosting 성공/앱 PC·모바일 검증은 릴리스 Actions 및 실사용으로 별도 판정. 공유 Worker·Rules·Functions·D1/R2 전체 rebuild·TEST/PRODUCTION 불변.
- **미완료 및 위험:** 기존 구형 Catalog가 원본에 저장된 과거 복수 폴더 소속을 이미 누락했다면 새 코드 배포 자체만으로 모든 항목이 한 번에 자동 복구되지는 않음. 사용자 명시적 폴더 저장에서 대상곡별 정확 복구/전달. 인증 PC↔모바일에서 여러 곡 저장→새로고침→앱 종료·재접속 실제 확인 OPEN.
- **별도 다음곡 진단 (같은 스크린샷):** 해당 Music Note `favorites` 원본은 존재하지만 직접입력 필드가 검출되지 않았고, 최근 생성곡에서는 일치하는 ID가 없었음. 이것은 원본 전반 소실 증거가 아니므로 다른 저장 위치를 추정으로 덮어쓰지 않음. 폴더 저장과 별개로 OPEN.

---

## CURRENT — 오래된 곡 ‘다음곡에 적용’ 원본 위치 진단 · 코드/검사 PASS, PREVIEW Hosting 릴리스 트리거 (2026-11-04 KST)
- **디렉터 YES 승인:** 예전 곡에서 ‘다음곡에 적용’ 클릭 이후 관리자 CACHE LIVE 버튼으로 원본 보관 위치와 직접입력 필드 존재 여부를 직접 확인하는 진단 기능. 사용자 곡 제목·ID 수동 입력 불필요.
- **코드:** #762 merge `eb5501769d7ed447ec05f4c8905c10fb032f0388`, 검증 후보 `6e86109ccc773a07f86163e3e24ec8d7b5928028`. Music Note / Library / 재생기 최근 클릭 식별정보만 탭 메모리 보관. 사용자 명시적 관리자 버튼 시 본인 UID의 exact favorites / suno_tracks / playlist item / recent aggregate 중 존재하는 경로 최대 **4개 문서** 조회. 과거 수동 명령·직접작사·커스텀 필드의 경로/값 유무만 표시하며 내용 노출 없음. recent 최근 목록에 없거나 task ID 중복 시 유실로 판정하지 않음. 공유곡은 계정 소유 원본 진단 대상 아님.
- **검사:** PR #762 최종 후보 source-and-split, product-quality, auth-storage, Music Note sync **4/4 SUCCESS** (기존 454/468/201 보호 검사·새 필드 위치 fixture·TS/Build 포함). 실패한 이전 테스트 모의환경을 같은 PR에서 수정 후 재검사.
- **배포:** 기존 `.deploy/preview-app-release.trigger`의 PREVIEW Hosting 전용 트리거만 변경. 실제 Hosting 성공 여부는 배포 Actions run으로 별도 판단. 공유 Rules/Functions/Workers/D1/R2, TEST/PRODUCTION, 사용자 원본, 카탈로그 및 캐시 강제 초기화 변경 없음.
- **남은 실제 QA:** PREVIEW 인증 PC/모바일 옛 곡 클릭 → CACHE LIVE 원본 위치 버튼 → 직접입력 필드가 어느 원본 문서에 남는지 **실사용 미확인**. 진단 결과는 자동 복구가 아니며 '원본 없음' 단정 금지. 기존 #760/#761 복원 기능 자체의 실제 옛 곡 FAIL은 별도 해결 전까지 OPEN.

---

## CURRENT — Library PC 색상 표시·묶음 실시간 전송 수정 PREVIEW 배포 PASS / 실기기 Library QA OPEN (2026-11-04 12:41 KST)
- **디렉터 실사용 검증:** 2026-11-04 PC↔모바일 Music Note 색상 양방향 동기화 **PASS(CLOSED)**. Music Note는 이번 변경 범위에서 제외. 같은 영상/신고에서 Library는 PC 색상 점이 변하지 않고, PC→모바일은 전달되나 모바일→PC 화면은 반영되지 않으며, 묶음 변경 중 첫·마지막 외 중간 곡의 변화가 누락되는 증상 **FAIL**.
- **Library 원인 및 최소 수정:** Studio Black 결과 패널 공통 button 배경 `!important`가 PC Library 색상 점의 인라인 배경을 가리는 문제를 색상 원을 내부 span에 분리해 수정. 묶음 변경 시 선택곡마다 같은 RTDB 신호 노드를 연속 교체해 중간 변경이 수신되지 않을 수 있는 경로를 최대 30곡 단위로 묶은 순차 신호로 수정. 개별 곡의 기존 durable pending outbox/정본 쓰기/회색 해제 동작은 보존. Music Note·공유 Firebase/Worker·기존 사용자 원본 변경 없음.
- **GitHub/검사:** PR [#753](https://github.com/andrawing1212/soridraw-music/pull/753) source merge `3727e6e2d6618e96e61b6272b9e60a3907e0a132` (validated head `6d9651680d8b9b022c3ad2f8296be67f61f4eb03`). 관련 CI **4/4 SUCCESS** (color regression, source-and-split, auth-storage, app521 Music Note/catalog; TypeScript·Build 포함).
- **실제 PREVIEW Hosting:** 배포 전용 PR [#754](https://github.com/andrawing1212/soridraw-music/pull/754) merge **`0feb4527dc5cc4766352bd431e6fa9963e427bbb`**, [Actions run 41768464029](https://github.com/andrawing1212/soridraw-music/actions/runs/41768464029) **completed/success**, `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_EXACT_BUILD=PASS`, `TEST_PRODUCTION_UNCHANGED=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`. 배포 대상 `https://preview.soridraw.com`, TEST/PRODUCTION Hosting 불변.
- **완료 구분:** 코드·CI·PREVIEW Hosting PASS. **Library 인증 PC/모바일 실기기 표시 및 양방향·묶음 누락 수정은 배포 후 실사용 확인 전까지 OPEN**. 기존 과거 색상 전체 복원 여부 역시 별도 미확정. 새로운 실패 영상이 나오면 Library 동작만 최소 수정하고 Music Note는 재개하지 않음. 대량 원본 재작성·캐시 초기화 금지.

---

## CURRENT — 공유 Media Worker 색상 보존 3개 환경 실제 배포 PASS / 사용자 실기기 검증 OPEN (2026-11-04 08:27 KST)
- **디렉터 명시 승인:** 기존 `preview` source `71e11ad842faf7f6841f919e83c4f0c4af355169`의 동일 Worker 색상 보존 코드로 PREVIEW·TEST·PRODUCTION 3개 Media Worker 배포, 구형 버전 URL 비활성화, 배포 전후 검증 승인. TEST 앱 Hosting은 여전히 사용하지 않고 변경하지 않음.
- **실제 배포 기록:** GitHub Actions [41739067356](https://github.com/andrawing1212/soridraw-music/actions/runs/41739067356) 2026-11-04 08:27 KST **SUCCESS**. 승인 SHA를 유지하고 PR #745 첫 trigger run [41738044533](https://github.com/andrawing1212/soridraw-music/actions/runs/41738044533)은 앱 TypeScript 패키지 미설치로 Cloudflare API 접촉 전 FAIL. runner-only PR #746 수정/검사 PASS/병합, 재시도 trigger PR #747 merge `8d6976744ac3ae34df7382be33fada186b2a7518`에서 성공. 기존 color patch #743, version URL fence #744 병합.
- **Cloudflare 활성 버전(공식 API 배포 로그):** PREVIEW `83175bcc-fe25-4d17-86c0-1592e47d358e` → **`705418cc-9445-45e5-920b-d3ece6ed7023`**; TEST `f0a86688-5ffc-42ed-aecd-c01f8c17c636` → **`2bf14a7f-2e1b-4553-b153-65867dadf406`**; PRODUCTION `2c2e3236-d9a6-4771-b2ba-7baff496145c` → **`a2f49bb0-a75d-428e-bff2-de78e47081a7`**. 세 Worker compiled code SHA256 `3d932ad703d09503e5e078d7d3c34065e8e68ab115f46c7bd885f9ff87a2feb3` 동일.
- **활성화 후 검사:** 세 환경 /health, OPTIONS/CORS, MEDIA 각각 환경 전용, CATALOG `soridraw-user-catalog`, shared flag=1 전부 PASS. 일반 workers.dev 주소 유지, version URLs `previews_enabled=false` 전부 재확인 PASS. 서버 자원 대량 복사·대량 갱신·백필·D1/Firestore 수정·Hosting/Rules/Functions 배포 없음; 정상 사용자 요청에 따른 일반 Writer 쓰기는 별개. Emergency rollback 불필요.
- **한계/합격 구분:** 배포 PASS·API/CORS PASS와 별개로 인증 PC↔모바일 실제 지정색 저장·해제·새로고침/동기화는 아직 **미검증**. 과거 구형 Worker가 이미 제거한 색상을 서버에서 임의 복원하지 않으며, 기존 수동 복원 절차/원본 보존을 유지. 최종 사용자 기능 PASS는 실제 사용 확인이 필요하다. 아래 “Worker 미배포” 표기는 본 항목 이전 역사 상태이며 현재 판정이 아님.

---

## CURRENT — 색상 앱 수정 병합·검사 완료 / Hosting 릴리스 준비 / 공유 Worker 미배포 (2026-11-04 KST)
- **실제 GitHub 기준:** PR #734 merge `68264649f79ab57d94636eba6a5fda17a8171932`, PR #741 merge 및 작업 시작 시 preview HEAD **`dbb6a69f90facb6107bedc0f5cfe4d1d1c366611`**. 아래 과거 #734 Draft/HOLD 표기는 당시 기록이며 현재 미병합을 뜻하지 않는다. #741은 확정 색상만 기존 Catalog 변경분 큐로 전달하고, Library 저장 중 새 클릭/다른 계정 pending을 보존한다.
- **검사 증거 재사용:** #741 exact candidate `bf0d3e05e120c45571f6cd045fcd09ae4da9b1b6` CI 6/6 SUCCESS. 병합 SHA product-quality run [41635057662](https://github.com/andrawing1212/soridraw-music/actions/runs/41635057662) SUCCESS(TypeScript/Build 포함). 이번 Hosting 릴리스 후보는 trigger와 이 상태 기록만 변경하며 제품 소스/배포 Workflow는 변경하지 않는다.
- **실제 Hosting은 아직 이전 코드:** 최신 성공 run [41565238009](https://github.com/andrawing1212/soridraw-music/actions/runs/41565238009), source `8bc1c3b685a196e5f31072a7ef0c00bc5f6f1b88`. #741 Hosting 배포는 아직 실행하지 않았다. 기존 `firebase-hosting-custom-preview.yml`의 trigger만 준비. 현재 사용자 지시상 PR 병합은 별도 승인 대상이므로 병합 전 대기한다. 승인을 받으면 이 릴리스 PR 병합이 **Hosting만** 자동 배포한다.
- **활성 Worker 읽기 전용 증거:** [41635057757](https://github.com/andrawing1212/soridraw-music/actions/runs/41635057757) 2026-11-03 21:21 KST capture SUCCESS / deploy SKIPPED. PREVIEW `83175bcc-fe25-4d17-86c0-1592e47d358e`, TEST `f0a86688-5ffc-42ed-aecd-c01f8c17c636`, PRODUCTION `2c2e3236-d9a6-4771-b2ba-7baff496145c`. 모두 CATALOG=`soridraw-user-catalog`, shared flag=1. 이는 캡처 시점 증거이며 다음 실제 Worker 배포 직전 drift 재확인이 필요하다.
- **실제 활성 소스 재현:** 위 artifact의 JS를 네트워크 없는 VM에서 실행. 세 환경 모두 Library `colorTags/favoriteColorTags` 투영 누락, TEST/PRODUCTION은 Music Note `favoriteColorTag/colorTag`도 누락. 색상 필드 없는 구버전 upsert는 세 환경 모두 기존 색상 승계 없음. PREVIEW JS SHA256 `e52948ff2b49ddcf1343b499147fd0d0b5d3242a02b895b539d83aa4a99b49ea`, TEST/PRODUCTION `c7591d0329521e321c28b5155673b1c606318367cca72849e44343816220e5aa`. 합성 fixture만 사용, 원본 사용자 데이터 R0/W0. 마커 존재 여부만으로 판단한 결과가 아니다.
- **범위와 남은 위험:** Hosting-only 적용은 #741 앱 측 저장 전달/동시 클릭 보호를 활성화하는 부분 완료다. Library 색상 전달은 현 Worker에서 여전히 잘리며, 타 환경의 구형 Writer가 공유 Catalog 색상을 다시 누락시킬 수 있다. **전체 색상 복원·PC↔모바일 동기화 PASS 아님.** 공유 Worker의 세 환경 호환 수정 및 색상을 보존하는 rollback 경로는 미완료이며, TEST/PRODUCTION/공유 backend 변경은 이번 Hosting 릴리스에 포함하지 않는다. 과거 색상 대량 복구/Firestore rewrite/R2 rebuild/캐시 초기화 없음.
- **실사용:** 인증된 PC·모바일 검증은 미수행. 기존 UI 개선/최근 생성곡 0곡 CLOSED 유지.

---

## CURRENT — Canonical 지정색 기기 복원 버튼 PREVIEW 배포 · 전체 PC↔모바일 복원 OPEN (2026-11-03 KST)
- **실제 변경:** #735 source `826518f177ad98c09e6b2189bcb9ee227a2e63d7`: Music Note/Library에서 색상 필드 *누락*을 회색 해제와 구분해, Catalog 투영 누락 시 이미 남아 있는 브라우저 색상을 삭제하지 않음. #736 PREVIEW Hosting SHA `778d82686870479b45a634a9800607fbf1f8a1f1`, workflow `41551374419` SUCCESS.
- **복원 기능:** #737 source `605737f5b8ebf24e68f859242c19338c7655df9d`: 관리자 CACHE LIVE 기존 '과거 지정색 자동 찾기'의 **명시적 수동 Firestore 조회를 한 번 완료한 뒤**, 검색 결과 아래 '기존 색상 복원' 버튼으로 이미 읽은 원본에서 **삭제/숨김/저장해제 아닌 활성곡**, **기기 Catalog의 동일 ID가 실제 존재**, **Catalog 색상 필드 자체가 빠진 경우**만 현 기기에 복구. UID별 기기 로컬 색상표의 비어있는 키만 작성, 기존 색/명시적 gray/null/사용자 최신 클릭 우선. 현재 페이지에는 이벤트로 반영. 복원 버튼의 **추가 Firestore/R2 R0/W0**, 원본·공유 데이터 쓰기 0, 캐시 강제 초기화 0. 초기 React 빈 상태가 UID별 기존 기기 색상표를 덮는 위험도 차단.
- **검사/배포:** #737 candidate `8b261ed81868177faf2198e77d260c8ebcfcbf5c`의 UI split, Auth498, Quality 3/3 SUCCESS(TS/Build). #738 Firebase PREVIEW Hosting SHA `a16078f24e25ec8ad187f5a3af6fc9f44b3b7bda`, workflow `41552620520` completed/SUCCESS. exact build & TEST/PRODUCTION unchanged PASS. 공유 Worker/Rules/Functions/D1/R2 원본 변경 없음.
- **사용자 원본 과거 색상 증거:** 2026-11-03 본인 수동 진단 `favorites` 692건 중 지정색 106, Library workspace 12항목. 이 수치는 **현재 활성 목록에 모두 포함됐다는 증거는 아니며**, 현재 새 복원 버튼이 실제로 몇 건 적용했는지, 실기기 PC/모바일 화면이 정상인지 **아직 미확인**. 복원 기능은 현재 로그인 **그 기기만** 대상이며 다른 기기 동기화를 완료했다고 주장하지 말 것. 서버 원본 색상이 없는 항목/ID 불일치/명시적 해제는 임의 재생성 금지. 과거 2026-08-25 백업의 현재 실제 값은 미확인.
- **공유 Catalog OPEN/HOLD:** 라이브러리 서버+브라우저 projector의 `colorTags`/`favoriteColorTags` 누락, 구버전 클라이언트가 최신 R2 색상을 지울 위험 보호 후보 #734 Draft SHA `51e5ccbc154acb521331edc2cc4835da241baf46`, 5/5 CI PASS. 공유 Worker 배포 및 R2 코드 승격 **미실행**. 실제 운영 R2/Firestore ID별 정확 비교·구버전 활성 Worker/보호되는 rollback 경로 미확인, 공유 버킷 PREVIEW/TEST/PRODUCTION 영향 가능. PR #734 검증 완료만으로 실제 전체 색상·PC↔모바일 동기화 완료 판정 금지. 기존 버킷 전량 rebuild/Firestore mass rewrite 무단 실행 금지.
- **기존 CLOSED 보호:** Studio Black UI 대부분 성공 완료, 최근 생성곡 로그인 후 0곡 해결 완료는 재개하지 않음.

---

## CURRENT — 색상 로컬 덮어쓰기 방지 PREVIEW 배포 PASS · 실제 원본색 전체 복원/기기 동기화 미완료 (2026-11-03 KST)
- **확인된 실사용 원본:** 2026-11-03 관리자 수동 Firestore 819문서 R / W0 진단: Music Note `favorites` 색상 현재 필드 106건, Library `suno_tracks` 색상 12항목 잔존. Music Note 현 브라우저 표시/영속 Catalog 색상 0, local color map 0. 원본 106건 중 **활성/삭제·숨김 구분과 Catalog 실제 누락 수는 아직 디렉터의 확장 진단 실행 결과가 없어 미확인**. 692 canonical vs 586 Catalog의 차이 106을 색상 개수와 동일시해서는 안 됨.
- **이번 범위:** #731 source merge `adf45c3d034789d3432942dbdd25fdb85f467826` — Music Note / Library 둘 다 **현재 행의 명시적 canonical 색상/해제 값이 오래된 기기 local map보다 우선**, 단 사용자가 지금 누른 아직 저장 안 된 클릭 pending은 local-first 보존. Music Note `favoriteColorTag:null`이 오래된 `colorTag` 색상으로 되살아나는 오류도 막음.
- **데이터 보호:** 페이지의 수동 '색상 동기화'는 **그 페이지에서 실제 클릭해 pending 표시된 곡·색상 키만 서버에 업데이트**. 다른 페이지/옛 PC의 과거 local 색상표 전량을 재업로드하지 않음. 쓰기 성공한 pending만 최신값과 비교해 해제; 도중 새 클릭은 보존. 앱 시작·페이지 방문·새로고침으로 새 Firestore fetch/write 0. 기존 음악 원본/백업/LocalStorage 삭제·전량 재기록 0. 수동 동기화의 cross-page 일괄 저장은 의도적으로 비활성화됨.
- **검사·배포:** #731 최종 candidate `3c142962628fdb2c58b626d282a007439a4c25eb`에서 split-guard, app498 auth/quota, 408 Quality 3/3 SUCCESS, TS/Build PASS. app459 검사 오탐은 최신 APP716 baseline이 이미 병합된 경우 **정확한 전체 코드 동일성 비교**로 수선했으며 분할 UI 코드는 변경 0. #732 PREVIEW Hosting merge SHA `3e9d86929407aa39c07871c86746a6f3069a157e`, workflow `41544093040` completed/SUCCESS, exact build + TEST/PRODUCTION unchanged PASS, Rules/Functions/Worker/D1/R2/공유 원본 미변경.
- **여전히 OPEN (완료로 보고 금지):** 106+12개 원본 색상이 현재 앱 화면과 다른 PC·모바일에 모두 복원됐는지 아직 확인되지 않음. 사용자 기기의 R2 Catalog에 색상 자체가 누락됐을 때는 이번 UI 우선순위 변경만으로 복구 불가. 미검증 공유 backend 변경/전량 R2 rebuild·Firestore 692곡 다시쓰기·캐시 강제 삭제 금지. Library의 `cloudflare/media-worker/src/index.js` `LIBRARY_CATALOG_FIELDS`에 `colorTags`/`favoriteColorTags`가 없는 반면 `src/lib/userDataEngine.ts` Library projection에도 해당 필드가 없어, **Library Catalog 컬러 누락은 재현 가능한 코드 경로**이나 공유 Worker 수정은 이번 Hosting 승인 범위 밖으로 보류. Music Note의 양쪽 allowlist에는 `favoriteColorTag`가 있으므로 R2의 원본 수신/과거 snapshot/active filtering을 별도 판정해야 함.
- **다음 필요한 실제 증거:** 관리자 CACHE LIVE 기존 버튼 수동 1회로 '활성곡 지정색', 'Catalog 활성 ID 일치', '활성 색상 원본이 있으나 Catalog 행 무색' 숫자. 이 버튼은 문서 약 819회 읽기 비용의 **사용자 의도 진단**이며 일반 페이지에서 자동 실행하지 않음. 값이 확인되면 목록에 있는 정확한 활성색만 최소 범위로 복구, 공유 backend/원본 수정이 필요하다면 안전성·승인 조건을 따름. 디렉터에게 곡 제목/ID 기억 요청 금지.
- **다른 완료 상태 보호:** Studio Black UI 대부분 성공·완료(CLOSED), 최근 생성곡 0곡 문제 완료(CLOSED), 이번 색상 버그와 혼합하지 않음.

---

## CURRENT — 색상 원본 106+12 잔존 · 819회 일회성 조회 비용 정상 · 활성/과거 제외 구분 진단 PREVIEW 배포 (2026-11-03 KST)
- **실제 사용자 2026-11-03 관리자 CACHE LIVE 스크린샷:** 서버 읽기 **819건**, 쓰기 **0**, cache mutation **0**. 서버 조사 내역 대략 `favorites` 692 + Library tracks 72 + playlist headers 42 + items 13 = 819. 명시적인 **관리자 버튼 1회로만 조회**, 페이지 진입/업데이트/정기 반복 조회 0. 무한반복·폭주 징후 없음. Firebase Firestore 공식 무료 읽기 한도는 eligible DB 기준 50,000/일(819은 약 1.64%)이며 실제 청구 여부는 프로젝트 전체 사용량·위치·요금제에 따름. **관리자 일회성 진단으로 수용**하되 일반 사용자/상시 화면 동기화로 전용 금지, 반복 클릭 주의.
- **색상 현재 원본 증거:** `favorites` canonical 692문서 내 지정색 현재 필드 106건, legacy 0; `suno_tracks` workspace 56색상 항목 중 지정 12건; playlist items 34건 내 지정 0. 현재 기기 Music Note 목록/IndexedDB Catalog 색상 0, Library 기기 로컬 색상표 0. 색상 106+12가 Firestore에 **남아 있음**은 확정. 과거 전체 지정수/현재 0인 나머지의 과거색/2026-08-25 백업 현존은 미확인.
- **중요한 추가 불확실성:** 서버 `favorites` 692 vs 기기 Catalog 586의 차이는 106이지만 이것이 색상 106건과 우연히 같은 것일 수 있다. 106건 전부가 현재 활성 목록에서 색상 누락됐다고 **단정 금지**. 삭제·숨김·unsave 문서의 오래된 색상은 올바르게 목록에서 제외돼야 하며 무차별 복원/전체 서버 컬러 덮어쓰기 금지.
- **완료한 보강:** PR #728 source SHA `4f646c98b092dcf79d7d5a8d45f92b540a7e1c7e` (candidate `8740aa065baa9fae86121c4c81f1ba1a6d2528c3`, Quality run `41540897588` SUCCESS). 기존 관리자 원클릭 색상 진단에 **활성곡/삭제·숨김·unsaved 구분**, 활성 지정색 중 기기 Catalog ID 포함, 포함 행의 색상 누락 건수를 추가. 기존 fetch 결과만 계산하므로 **추가 Firestore 읽기·쓰기 0**. PREVIEW Hosting #729 SHA `1558d31447daab7d8ada7f485c559e9c342dfbff`, run `41541311746` completed/SUCCESS, exact build + TEST/PRODUCTION unchanged PASS. 공유 사용자 원본·Rules/Functions/Worker/D1/R2 미변경.
- **여전히 미완료:** 활성 지정색 건수, Catalog 내 실제 누락 건수는 새 진단을 로그인 사용자가 **명시적 1회** 실행해 확인하기 전 미확정. 일반 사용자 화면의 색상 복원·PC↔모바일 저장/동기화 결함·2026-08-25 백업에서 과거 추가색 복구는 아직 미완료. 819건을 다시 읽는 진단은 비용 있는 **관리자 의도적 선택**이며 강제하거나 자동 반복하지 말 것. 기존 앱 '전체 색상 동기화' 버튼은 낡은 캐시로 Firestore 원본 덮어쓰기 위험이 있으므로 사용하지 않도록 권고.
- **다음 최소 수정 방향:** 활성/제외 판정 및 Catalog ID 중첩 결과 근거로 canonical↔Catalog↔현재 UI의 *유실된 필드*만 수정. 일반 방문·PC↔모바일 조회 비용을 기존 수준으로 보호하고, 원본 대량 재작성·캐시 초기화·무단 Worker/서버 변경 금지. Studio UI/Recent Songs CLOSED 상태 유지.


- **신규 실제 사용자 진단 증거:** 2026-11-03 KST 관리자 CACHE LIVE 원클릭 #724 조회 스크린샷. 이 기기 로컬 Music Note 색상표 0 / 현재 목록 0 / Music Note Catalog 캐시 0. Library 음악 로컬 0·폴더 로컬 0. **Firestore 서버 뮤직노트 favorites 692건 중 current color field 지정 106건 / legacy color 0**, Library `suno_tracks` 색상 항목 56건 중 지정 12건 / legacy 0, Library playlist items 34건 중 지정 0건. 수동 819개 문서 읽기, 쓰기 0, 캐시 변경 0. 발견된 샘플 24건은 색상별로 정상 표시됐다. 진단은 서버 저장 상태를 확인했지만 당시 앱 목록과 카탈로그의 색상이 무색(0)이므로 **원본 존재와 표시/캐시 동기화가 불일치**한다.
- **확정 vs 미확정:** 적어도 뮤직노트 106건과 라이브러리 색상 12항목이 현재 Firestore에 남아 있음은 **실사용 증거로 확인(PASS)**. 이것이 원래 지정했던 전체 개수라는 근거는 없다. 2026-08-25 백업의 당시 과거 색상 총수/지금 백업 객체 존재 여부와 현재 0색 나머지 곡의 복구 가능성은 여전히 미확인. UI/로컬/R2의 0건 결과는 Firestore 원본 삭제 증거가 아니다. 특정 색상 없는 필드를 임의 재생성·복구했다고 주장하지 않는다.
- **우선할 결함:** 서버 canonical 106/12 vs Catalog/기기 0 색상 — 정확한 ID 매칭과 R2/catalog projection·delta 및 목록 hydration에서 기존 색상 필드가 누락/무시되는 원인을 우선 추적. 기존 `userDataEngine.ts`의 projected summary allowed keys에는 Music Note `favoriteColorTag`, `colorTag`가 포함되어 있으므로 단순 allowlist 변경을 성공 해결책으로 가정하지 말 것. 라이브러리는 track workspace 및 playlist item 별도 판단. 색상 수정 저장은 on-exit 의존, 수동 색상 동기화는 로컬 map 전체를 서버에 쓸 수 있어 오래된 기기에서 현재 원본을 덮어쓸 위험이 있으므로 **전체 색상 동기화 버튼 사용 금지 권고**.
- **안전한 다음 경로:** 기존 색상 있는 원본을 **읽기/표시 측에서 우선 보전**하고 PC↔모바일 같은 UID에서 동일하게 표시되도록 검증. 목록 전체 재생성, `favorites` 692건 대량 rewrite, 색상 null/gray 일괄 갱신, 캐시 삭제, 원본 백업에서 무차별 backfill, 공유 Worker/Rules/DB 변경은 별도 안전 판단 전 금지. 실제 서버 복구 쓰기 0; 추가 검사에서 새로 지정/해제하는 색상은 최종 사용자 의도 우선.
- **검사·배포 별개:** #724 #725 PREVIEW Hosting build PASS는 자동검색 UI 배포 결과일 뿐 실제 색상 목록 복구·기기 동기화 PASS가 아님. 디렉터는 곡 제목을 기억하거나 문서번호를 찾을 필요 없음.


- **디렉터 신고:** 수개월 동안 지정색이 보이지 않고 PC↔모바일 색상 동기화가 안 됨. 어떤 곡에 색상을 지정했는지 기억할 수 없으며, 옛 곡 제목이나 ID를 사용자에게 찾게 해서는 안 된다. 기존 #721 '특정곡 정확 제목 입력' 진단만으로는 충분하지 않아 **자동검색으로 대체**했다. 이전 수동 진단은 보조용으로 남기되 필수 단계 아님.
- **구현:** #724 Source merge SHA `caa160d49119d93ec5da11c3a6ee49c226ac541c`. 관리자 CACHE LIVE → **과거 지정색 자동 찾기 · 곡 제목 불필요**. 클릭 1회에서 현재 기기/UID 로컬 색상표 3종, Music Note 저장곡 및 영속 Catalog 캐시를 살피고, 로그인 계정 범위만 Firestore `favorites`(`uid` query), `suno_tracks/{uid}/tracks`, `user_playlists/{uid}/lists/.../items`에서 지정색 필드를 제한 조회한다. 색상별로 구/신 필드 현황 및 일부 제목 최대 24건 보여줌. 사용자가 제목이나 문서번호를 입력할 필요 없음.
- **비용/안전:** 버튼 클릭 전 서버 데이터 읽기 0, 읽기 전용, 자동 재조회 없음, 서버/캐시 쓰기·삭제·복구 0. 1회 수동 최대 700 favorites + 100 tracks + 60 playlist headers + 400 playlist items (상한 감지 + empty query 최소 청구 포함 대략 1,400회 이내). 부분 조회/권한 오류는 '색 없음'으로 오판하지 않고 잘림·미판정 표시. 다른 계정 전체 검색/백필 금지. 구버전 legacy 지정색과 명시적 회색 해제 충돌 시 자동 재적용 금지.
- **검사/배포:** PR #724 candidate `d70fcc37fda1d1f4baefbcbc79daf2e8098892ec`; Quality Action `41538267030` SUCCESS(TypeScript, Build, 기존 보호 검사). PREVIEW Hosting 전용 PR #725 merge SHA `3efc397a256a948102342611b6dea9e38bfce6e2`, Action `41538762108` completed/success. Exact PREVIEW build, TEST+PRODUCTION unchanged PASS, 공유 Rules·Functions·Worker·D1/R2·사용자 원본 무변경.
- **백업 단서:** 2026-08-25 Storage V1 842문서 백업(run `32830504168`, `docs/SORIDRAW_BACKEND_V2_STEP3_3_STORAGE_BACKUP_RESULT.md`)에는 `favorites`와 Library playlist items의 전체 필드가 포함됨. prefix `backend-v2-backups/step3-3/backend-v2-backup-2026-08-25T09-20-03-568Z`. **현재 저장 객체 접근·특정 원본의 당시 실제 색상은 미확인**, `suno_tracks`는 백업 범위 밖.
- **미완료·다음 증거:** 실제 인증된 사용자 계정에 색상이 몇 건 남아 있는지/필드가 삭제됐는지/고의 회색 해제됐는지는 아직 서버 자동검색 결과를 받지 못해 미확인. **색상 실제 복구와 PC↔모바일 즉시 동기화 버그 수정은 아직 시작 전**이며, UI 도구 배포 완료와 혼동하면 안 된다. 현재 관리자 CACHE LIVE에서 버튼 **'내 과거 색상 기록 자동 찾기 (읽기 전용)' 1회** 실행한 영역별 집계만 필요하며 곡 제목·UID·문서번호는 요구하지 않는다. 이후 백업 read-only 조회 및 최신 사용자 변경과 충돌 방지 여부를 판단하고 안전한 복구 범위를 결정한다. 서버색 부재/캐시 부재를 영구 삭제 확정으로 해석하지 않는다.
- **기존 UI 완료 상태 유지:** Studio Black UI 개선 대다수는 디렉터 평가 기준 완료(CLOSED); 이 색상 데이터 정합성 작업과 혼합하지 않는다. 과거 Recent Songs 0곡 CLOSED도 보존.


---

## CURRENT — 최근 생성곡 로그인 후 0곡 문제 해결 완료 (디렉터 최종 확인, 2026-11-03 KST)
- **현재 상태: 완료(CLOSED).** 디렉터가 이미 여러 차례 해결 완료를 알려준 사항이며, 2026-11-03 개발방에서 이를 다시 미완료·다음 권장 작업으로 제시한 것은 잘못된 상태 보고다.
- **재추천 금지:** 로그인 후 최근 생성곡이 0곡으로 표시되던 app520 관련 문제(과거 서버 최근곡 10곡 확인 기록)는 미완료 작업이나 다음 개발 우선순위로 제시하지 않는다. 새로 재현되는 별도의 오류 증거 또는 디렉터의 명시적인 재개 지시가 있을 때만 다시 검토한다.
- **과거 기록 해석:** 아래 2026-10-31자 '미해결', '실기기 재확인 대기' 내용은 당시의 역사적 기록이며 **현재 장애 상태가 아니다.** 최신 완료 판단은 이 항목이 우선한다.
- **근거·변경 범위:** 디렉터의 완료 확인에 따른 상태 기록 정정이다. 이번 기록 자체가 별도의 PC·모바일 재시험이나 새로운 배포 검증을 뜻하지 않는다. 제품 코드·기존 곡·서버·사용자 데이터·Hosting 변경 없음.

---

## CURRENT — Studio Black UI 개선 완료(CLOSED) · 디렉터 평가 대부분 성공 (2026-11-03 KST; PR #691~#717)
- **현재 결론: 완료(CLOSED).** 2026-11-02 디렉터 영상과 요청에 따른 Split Home / Studio Black PC·태블릿 UI 개선(#691~#717)은 코드 반영과 PREVIEW Hosting 배포까지 완료했다. **디렉터의 종합 실사용 평가는 '지금까지 UI 개선은 대부분 성공적'**이다. 이는 모든 항목의 개별 실기기 시험 PASS를 뜻하지 않는다. 기존 중간 시안과 수정 전 실패는 HISTORY로 취급하고, 이미 적용된 사항을 미완료 과제로 재추천하지 않는다.
- **상단 내비게이션·태블릿:** 관리자 Split Home 메뉴가 전역 CSS 때문에 숨겨지던 문제 수정 #691; 태블릿(1100~1599px) Split Home 로고 노출·흰색 Playfair 표현 복원 #693/#695.
- **생성바·PC↔태블릿 전환:** 접힌 생성바의 스와이프 후 위치 복귀 #693, 브라우저 가로폭 변경 중 왼쪽 레일에서 밀렸다 돌아오는 현상 #695, 1600px PC↔태블릿 경계에서의 별도 좌우 튐 #697. #698에서 Studio Black PC 펼친 왼쪽 메뉴 폭 214→232px(+18px) 조정(접힌 64px 보존). 디렉터의 #698 기록에는 이전 생성바 PC↔태블릿 동작 PASS 확인이 있다.
- **네 버튼 접기·펼치기:** 왼쪽/Builder/Result/오른쪽 패널의 260ms 전환 #699; 상단 내비게이션과 가로선 2개 고정 #701; 중간의 세로 튐·스냅샷 잔상 수정 #703/#705. **최신 소유권은 #708**: 남는 중앙 콘텐츠를 최종 자리에 고정하고 접히는 pane만 노출/가림으로 전환하여 가로 흔들림 보정. **#705의 위치·폭 보간 시안은 최종 상태가 아니며 #708이 대체한다.**
- **분할 화면 콘텐츠 폭:** Sori Studio / Recent / Music Note / Library의 넓은 PC 분할 화면에서 내부 콘텐츠 폭을 제한하고 초과 공간은 블랙 좌우 여백으로 배분 #710; 초기 1104px이 과하게 좁아 최종 공용 최대폭을 **1300px**로 조정 #712. Tablet/Compact Mobile/Classic 및 기존 split hot path는 변경하지 않음.
- **분할선 접기 버튼 간격:** Builder/Result 접기 버튼을 분할선에서 각각 **12px 더 안쪽**으로 이동 #714(기존 펼치기 버튼 6px inset 보존). 드래그 중 과거 위치에 머물고 마우스 해제 시에만 새 위치로 이동하던 결함을 #716에서 수정: **실제 분할선 X 좌표로 두 버튼의 -55px/+21px 위치를 같은 rAF에 갱신**하고 pointer-up에서 기존 CSS에 소유권 반환.
- **마지막 코드/배포:** #716 소스 병합 SHA `60816fee5871db520d69519ef17c0b00355b8ccc`; #717 Hosting 전용 배포 SHA `58c8f5729b484b6cfbcbb02d686ad8f868d3d9a2`, Actions run `41528930019` SUCCESS. 소스의 source-and-split / product-quality, TS/React Build PASS; 배포의 exact build·TEST/PRODUCTION 미변경 PASS. 공유 사용자 원본·Rules·Functions·Worker·D1/R2 불변.
- **완료 판정 및 재개 규칙:** PR #708의 접기 전환, #710→#712의 화면 폭·블랙 여백 최종 1300px, #714→#716의 분할선 접기 버튼 간격·드래그 중 위치 수정까지 **구현·검사·PREVIEW 배포 완료**로 처리한다. 디렉터 평가상 UI 개선은 **전반적으로 성공적**이다. 일부 기기/상황별 개별 실사용 테스트는 직접 입증되지 않았으므로 전 항목 PC·모바일 QA PASS라고 과장하지 않는다. 그러나 이 점만으로 완료된 UI 개선을 다시 미완료나 '다음 권장 작업'으로 등록하지 않는다. **새로운 구체적 재현 증거 또는 디렉터의 명시적 지시가 있을 때에만 해당 부분을 다시 연다.**

---

## HISTORY — Studio Black 접기/펼치기 수직 튐 방지 당시 PREVIEW 배포 기록 (2026-11-03 KST; 최신 #708이 대체)
- **증거:** 2026-11-02 19:18 사용자 영상에서 좌·우 메뉴 및 중앙 pane 접기/펼치기의 세로 튐 반복. 이전 #703 사용자 QA FAIL, 이번 수정의 실제 로그인 PC/모바일 체감은 **미확인**.
- **수정:** PR #705 병합 `d005e8ba3eae3828d47b62fab79a7c894b5e5c34`. 생존 center/Builder/Result의 X좌표·폭만 260ms 애니메이션하고 Y·높이 고정; 접히는 패널 효과, 상단 메뉴/가로선 2개, split pointer·scroll·반응형은 보호. 역사적 app463 글꼴 검사 범위만 해당 CSS로 한정.
- **검사:** 소스 최종 SHA `6f980015f9faa2e84cce5d266219333a80487981`의 source-and-split / product-quality CI 모두 PASS. 별도 Chromium 재현으로 브라우저 기본 height 보간 원인 확인. 사용자 실기기 PASS로 간주하지 않음.
- **PREVIEW 배포:** PR #706 최종 배포 소스 SHA `29373dba38656af28e08dea4ed798c4b4414bb55`, Hosting run `41512095011` SUCCESS, LOCKED SHA·exact build PASS, 공유 RTDB Rules SKIPPED, TEST/PRODUCTION unchanged PASS. 사용자 원본·Worker/Functions/D1/R2 미변경.
- **남은 합격 기준:** PREVIEW 로그인 PC에서 네 버튼 반복 시 세로 튐이 사라졌는지 실사용 검증. 이 문서의 오래된 장애 스냅샷을 현재 신규 작업 승인으로 해석하지 않음.

---

## HISTORY — app520 Recent Songs 로그인 0곡: 당시 문제 기록 (2026-10-31 KST · 2026-11-03 완료로 종료)
- **실제 사용자 증거:** PREVIEW 관리자 CACHE LIVE 원본 1건 조회에서 인증 계정의 Firestore `user_recent_songs/{uid}` 문서 존재, 서버 곡 10/화면 인식 가능한 곡 10, PREVIEW 브라우저 기본 캐시 0, 동일 origin의 백업 10. **백업과 서버 10곡의 정확한 ID 일치 여부는 미확인.**
- **제품 장애는 미해결로 유지:** app520 이전 보완 #536/#544가 PREVIEW에 배포됐으나 로그인 후 목록은 0곡. #546 진단 배포 PASS. 원본 손실로 단정하거나 로컬·서버 곡을 강제 재생성/삭제하지 않는다.
- **코드 비교:** PREVIEW와 PRODUCTION 소스는 모두 공유 Firebase 프로젝트 `soridraw-app-866a5`를 사용하지만, origin별 브라우저 저장소는 분리. PRODUCTION 코드는 빈 객체 캐시도 warm으로 취급해 원본 조회를 생략할 수 있음. PREVIEW는 빈 캐시 재조회 보완이 있으나, 이전 pending text marker가 원본 읽기를 차단하고 이후 marker 복구 effect가 서버 조회를 재개하지 않을 수 있는 추가 경로를 확인.
- **최소 수정 후보:** 로컬 본캐시가 빈 경우 고아 pending marker가 원본 Firestore 1회 읽기를 막지 않게 하고, marker가 지워진 경우 필요한 기존 읽기를 재시도. 실제 미확정 곡 데이터가 남아 있는 경우에는 기존 pending 보호 유지. 동일 UID별 비용/기능 계약 보호. 테스트/배포만으로 실사용 PASS 주장 금지.
- **다음 합격 기준:** PREVIEW 로그인 후 서버 10곡이 Studio 최근곡에 표시되고, 새로고침/재로그인에서도 유지. 서버 원본·기기 백업/캐시에 대한 파괴적 조작, 공유 Rules·Functions·Worker·D1·TEST·PRODUCTION 배포 금지.

---

## HISTORY — app520 PREVIEW Hosting 배포 및 당시 재확인 기록 (2026-10-31 KST · 현재 CLOSED)
- 디렉터 승인: PR #536의 로그인 후 최근 생성곡 복구를 `preview`에 병합하고 Firebase PREVIEW Hosting에만 배포. 코드 SHA `2be61304a05076c13ad95e9a9fea67c7a235670f`, 병합 SHA `53fecbab864c59d23c90f0a2cd002adf94b256d6`.
- 검사 PASS: 최근 생성곡 로그아웃 캐시 보호·재로그인 빈 캐시 재조회·기존 RTDB 동기화·TS/빌드 #41130751834, 로그인 저장소 #41130751800, 좋아요 #41130751801. 기존 오래된 단언 검사 app290/app116은 현재 소스의 변경된 문자열과 호환되지 않아 이번 CI에서 제외(숨겨진 PASS 아님).
- 배포 완료: 보호된 트리거 PR #537 병합 SHA `8b609c09ab2fb9a8df09dfab2c9ed6051d146aae`, 기존 Firebase PREVIEW Hosting 전용 워크플로 run #41132051323 SUCCESS. `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_EXACT_BUILD=PASS`, `TEST_PRODUCTION_UNCHANGED=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`. 공유 Rules·Functions·Worker·D1·사용자 데이터 변경 없음. PREVIEW 웹앱 `https://preview.soridraw.com`.
- PC Chrome·Edge 두 브라우저 로그아웃→재로그인 최근 생성곡 0곡 증상은 사용자가 실제 재현. 본 코드는 소스/가상 검사 PASS이며 인증된 실기기 재확인 전까지 기능 PASS로 간주하지 않음. 원본 곡이 Firestore에 존재하는지 직접 미확인. 기존 곡·캐시·하트·Library 복구/삭제/재저장 금지.
- 해당 사용자 증상이 해결됐는지 확인 전 TEST/PRODUCTION RELEASE HOLD. 독립 감사 미실시.

---

## CURRENT — app515 Music Note V2 릴리스 HOLD (2026-10-28 KST)
- 현재 GitHub: `preview` 확인 HEAD `d983f4a68f18050c21294f691efe455fcd3b34a0`; app515 제품 Draft PR #512 HEAD `357686900da3abcbddb6a691d9a5c96f2f36e483`, 미병합·미배포, 최신 관련 CI 5/5 PASS(소스/가상 검사). 실서버·실기기 PASS 아님.
- 릴리스 안전 PR #521은 별도 감사 PASS 후 `main` 병합 완료, 실제 `main` HEAD `b33fb67aeffebe9e09104175eb3fbab7cd15874b`. PREVIEW 수동 배포 및 TEST/PRODUCTION 구버전 자동 롤백 차단 소스 설치됨. 실제 배포 차단 실행은 미검증.
- V2 후보는 구버전 부모 `user_structures/{uid}` 저장과 신버전 `user_structures/{uid}/folder_state/v2` 폴더 정본을 분리하고, 충돌/pending/ACK 미확정·수동 복원과 조회 비용을 보호. P1 집중 독립 감사 PASS 및 P2 소스 검토 기록은 PR #512에 보존. 신규 실기기 합격으로 해석 금지.
- 공유 Firestore/Auth 실제 프로젝트 `soridraw-app-866a5`와 PREVIEW Hosting `soridraw`는 서로 다름. 공유 Rules release/Functions 상태, `asia-northeast3` 트리거·실청구 비용 및 구형 PC/신형 PC·모바일 혼합 인증 시험은 미검증.
- 기존 PC·모바일 저장곡/가사/프롬프트/미디어/폴더/하트/로컬 pending·캐시 변경 금지. `먼 길을 돌아온 밤` 실제 canonical 원본 존재 여부 미확정. 전체 읽기·강제 재저장·migration·캐시 삭제 금지.
- **다음 단일 작업:** 공유 Firebase 현재 Rules/Functions/트리거·권한을 *읽기 전용*으로 확인하고 증거 기록. 인증 불가면 미확인으로 중단. Rules(구형 부모 유지) → 신규 V2 Function 하나 → V2 PREVIEW 앱은 각각 별도 디렉터 승인 뒤에만. TEST/PRODUCTION 전부 RELEASE HOLD.
- 참조: PR #512, PR #521, `DOCS/MUSIC_NOTE_V2_ROLLBACK_POLICY.md`. 아래 오래된 CURRENT는 이 기록으로 대체되는 당시 스냅샷.

---

## CURRENT — app511 legacy Library atomic batch guard, no Rules deploy (2026-10-26 KST)
- `fix/app511-legacy-playlists-monotonic-rules` based on app510 #506 `4814f7ffaf9f168bfe692eb553cffabc9a947a2b`. Current `preview` baseline `6e8543eb6525dd22a97a6d684de111613b0934bd`; deployed PREVIEW app501 still PC↔mobile Music Note QA FAIL.
- Existing main/TEST old `playlistService.ts` batches actual Library rename/reorder/add/delete/move/color/order *together with* absolute `users.syncVersions.playlists`. Blanket shared Rules monotonic guard would reject **entire old-client canonical playlist mutation** if lower version; do not deploy. This draft briefly explored Rules protection but **reverted firestore.rules to byte-identical baseline before PR**. No shared Rules/DB changes.
- New `scripts/verify-511-legacy-playlist-atomic-safety.mjs` asserts 6+ mixed atomic writers, app510 new-new transaction, no destructive Rules guard, and deterministic old 50/new 51 atomic rejection hazard. Mandatory targeted product CI execution. Static/source simulation only, actual Firestore emulator/old-client PC-mobile mixed live QA still REQUIRED. app510 modern-modern monotonic only; cross-version risk remains. Details `DOCS/APP511_LEGACY_ATOMIC_RULES_SAFETY.md`.
- No browser storage clear, mass migration, forced canonical recreation, environment deploy or user originals changed. app511 and app510 Draft, independent Work audit pending; main/TEST/PRODUCTION unchanged.
---

## CURRENT — app510 quota emergency coalescing + Library transactional revision candidate (2026-10-26 KST)
- Working branch `fix/app510-quota-cooldown-monotonic-library` derived from app509 red-team tests, itself based on app508 integrated source `e5157de7bef31670c675562c2dce5e7acb914640` (preview base `6e8543eb6525dd22a97a6d684de111613b0934bd`). All old PRs #503 app508 and #504 app509 frozen.
- app509 mock explicitly reproduced P1 #505: 5 quota-full edits produced 5 expedited structure writes; two sessions version 51 then 50 allowed downgrade. app510 candidate introduces 5-second **undurable-only** per-UID emergency cooldown after first urgent attempt and Firestore transactional conditional Library revision at canonical batch settlement. Normal Music Note and Library +60s unchanged, no additional page read.
- **Cost tradeoff:** Library transaction adds Firestore users/{uid} **R1 per actual compatibility revision settlement**, not on page entry. It can skip stale writes; transaction retries under conflict may increase reads. Quota burst bound targets fewer structure writes than per-click urgent; localStorage blocked + offline + tab close still unsafe. **Old open TEST/PROD cached app with absolute updateDoc may still lower revision**; shared Rules backward-compatibility review required before release. Never claim cross-version monotonicity solved.
- app510 source, TypeScript/Build/runtime CI and separate independent Work READ ONLY audit pending. PREVIEW live app501 PC↔mobile Music Note QA FAIL; exact favorite original of `먼 길을 돌아온 밤` UNKNOWN. main/TEST/PRODUCTION, Firebase hosting, Cloudflare, user originals unchanged; no data migration or deletion. Derived favoriteCount ACK idempotency #502 excluded.
---

## CURRENT — app508 browser quota integrated candidate (2026-10-26 KST)
- Integration Draft `fix/app508-all-storage-quota-integration` from app505 #498 `19576687cf5ae2f7fb0d7a8328033ebd2cb5f624`, with app506 #500 `f7dbda9c2c4c5498e48e061f244412697c522a4e` and app507 #501 `d1b2329666408d3373784f6fe601e73454217ef4`, all originally from preview `6e8543eb6525dd22a97a6d684de111613b0934bd`.
- Scope: mobile Explore '다음곡에 적용' quota-safe SPA Studio handoff, one-song read-only admin exact Firestore diagnostic, admin-click storage size breakdown, quota-failed-only Music Note folder canonical fallback and Library compatibility revision fallback. Existing +30s Studio heart, +60s folders/Library, +150s Recent healthy behavior untouched.
- User original song `먼 길을 돌아온 밤` Firestore canonical existence UNKNOWN; do not reset old PC browser or re-save original. No full cache clear, destructive migration, forced app-wide refresh, shared-data writes. app508 CI/full executable suite and separate Work READ-ONLY audit required before PREVIEW merge/deploy. App version/live PREVIEW remains app501 user QA FAIL. TEST/main/PRODUCTION unchanged, Stage416/Reader OFF.
- Remaining: offline+storage blocked+tab-close not crash-proof; app502 actual one-doc authenticated verification R1 pending; actual mobile storage usage unmeasured; user device acceptance pending; derived favoriteCount exactly-once ambiguity issue #502 (not modified). See `DOCS/APP508_QUOTA_INTEGRATION_AUDIT.md`.
---

## CURRENT — app505 브라우저 quota 안전 통합 후보, 병합·배포 HOLD (2026-10-26 KST)
- 기준 preview HEAD `6e8543eb6525dd22a97a6d684de111613b0934bd` · live Firebase PREVIEW app501 사용자 Music Note 실사용 QA **FAIL**. main/TEST 및 PRODUCTION 유지, Stage416/Reader OFF.
- app502 PR #495 단일곡 Admin CACHE LIVE read-only query (원본 PC 존재 여부는 여전히 미확정), exact source `256c99eefb39a740fd874a460d1bd7e8c3a9b8f8` CI PASS. app503 PR #496 quota-safe Explore/GlobalPlayer 다음곡 전달 `ef06a0128df90ae271558c8b553e0489e78161cd` CI PASS. app504 PR #497 Admin 수동 크기 진단 `58c9d48de4a1e2488e4035b1c9b1568619007b88` CI PASS.
- **통합 브랜치 `fix/app505-storage-diagnostics-integration`**: 세 PR의 기능·회귀검사를 `preview` 기초에서 결합. 두 CACHE LIVE 변경을 동시 보존. 자동 시험 및 독립 Work 검증 전 PR Draft/합병·Firebase Hosting 배포 금지. 사용자의 PC/모바일 인증기기 캐시나 Firestore 원본 삭제·이전·재저장 절대 금지.
- app504는 관리자 클릭 시 기기 내 크기만 계산하며, 실제 모바일 용량·원인 분포 및 저장 원본 확정은 **미측정**. 아직 IndexedDB migration / 자동 cache eviction / full read 는 실행하지 않음. 상세 `DOCS/BROWSER_STORAGE_CAPACITY_PLAN.md` 참고.
- 검증 이후에도 사용자 모바일 실제 '다음곡에 적용' 동작, 동일 3브라우저 정확 favorites 원본, 비용/캐시, PC↔모바일 동작까지 PASS 전 TEST 승격 금지. TEST→PRODUCTION 별도 명시 승인.
---

## CURRENT — app501 PREVIEW 실제 사용자 3브라우저 Music Note/하트 동기화 FAIL (2026-10-26 KST)
- **실사용 QA 판정 FAIL:** app501 Firebase PREVIEW Hosting은 run #40258981882 / exact SHA `13a3b961ac0a362db51a5d6d084f77fb57262fb9`에서 배포 PASS, 소스 독립 감사 SHA `d1fabebfcd3473f8d1f7c0b5605dde91e8b20942` PASS였으나 실제 사용자가 확인한 기존 누락곡 `먼 길을 돌아온 밤`은 수정되지 않음.
- **동일 계정의 실제 기기별 상태:** 기존 PC Chrome: Recent 저장하트 체크 + Music Note 곡 **있음**. 모바일: 저장하트 **체크** + Music Note 곡 **없음**. 다른 PC 브라우저: 저장하트 **해제** + Music Note 곡 **없음**. 나머지 두 최근곡은 비교 기준이며, 다른 PC 최초 진입에서 `어제의 네게 묻는다`가 일시 누락했다가 새로고침 뒤 등장한 전력이 있음.
- **현재 GitHub 소스에서 근거 확인:** `src/App.tsx` `isSongFavorited`는 `readRecentHeartAuthority(song)`가 있으면 `favoritesStore.getStatusMap()` 확인보다 앞서 `saved`를 반환한다. `rememberRecentHeartAuthority`는 UID별 브라우저 localStorage (`RECENT_HEART_AUTHORITY_STORAGE_BASE`)에 하트를 저장·재복원하므로 정식 Firestore Music Note 문서가 없는 상황에서도 기존 PC/모바일 하트가 유지될 수 있다. 또한 `applyRemoteStudioHeartPreview`는 RTDB 수신 곡을 `__studioHeartRemotePreviewLocal`로 브라우저 캐시에 표시할 수 있어 기존 PC에만 Music Note 행이 남을 수 있음. 이는 **관측 증상과 일치하는 소스 경로**이고, 정확한 Firestore 원본 존재 여부는 사용자 인증 read-only 단건 확인 전 **미확정**.
- **데이터 안전:** 원본 PC 브라우저의 Recent/Music Note 제목·프롬프트·가사·미디어·하트 기록·대기열·캐시를 삭제/재저장/해제/초기화하지 않는다. 모바일 하트를 무조건 해제해 화면만 일치시키지 않는다. 제목만으로 다른 사용자 Favorites 스캔이나 전체 backfill 금지. 현재 서버에 원본이 없을 가능성도 있어 원본 PC 브라우저를 소중한 복구 근거로 보존.
- **다음 최우선 작업(정확한 단건 확인):** 실제 로그인된 동일 사용자 세 브라우저에서 `buildRecentSongSyncKey`, `favoriteFirestoreId`/`musicNoteFavoriteId`, local recent-heart authority, Studio pending, Music Note Catalog/버전을 가능한 비민감 진단값만 읽어 구분하고, 정확한 한 `favorites/{favoriteFirestoreId}`를 인증 Firestore `getDocFromServer`로 **READ ONLY R1** 진단한다(전체 조회 금지, 자동 페이지 진입 서버 read/write 증가 금지, 공개 GitHub 로그에 UID/곡 본문·토큰 노출 금지). 서버에 있으면 Catalog/기기 cache 부분만, 없으면 사용자 명시 복구 승인 후 원본 PC에 남은 동일 곡만 추가 저장하는 복구안을 설계. 단말 인증된 데이터에 현재 도구로 바로 접근 불가 → 직접 원본 존재/부재 주장 금지.
- **릴리스:** PREVIEW app501은 배포된 상태지만 **사용자 기능 합격 아님**. main/TEST `b13360df1bab52e2d3b746ea47dc4e3718eef85c`, PRODUCTION `fa81b02b695a8e935cdbbf8cab1efe1b2c9387f4` 유지. Worker/Functions/Cloudflare/D1/Rules/공유 사용자 원본 미변경, Stage416/Reader OFF. TEST·PRODUCTION 승격 HOLD. GitHub PR #491 실사용 FAIL 증거 issuecomment 6407028513 참고.
- **3중 진행:** Stage416 1/4·25%(OFF), 앱 속도 개선 이전 5/5·100%(과거 기준), app501 저장 안전 수정/배포 5/6·83%, **6번째 실사용 QA FAIL**. 다음은 app502에 상응하는 정확한 ID 단건 서버-로컬 차이 진단 및 보존적 복구 설계이며, 현재 별도 코드·배포 없음.
---

## CURRENT — app501 Firebase PREVIEW Hosting 배포 PASS / Music Note 실기기 QA 대기 (2026-10-26 KST)
- **소스:** app501 PR #491 독립 소스 감사 **PASS** 고정 SHA `d1fabebfcd3473f8d1f7c0b5605dde91e8b20942`, 코드 preview merge `139b6427abb315d4158fbe477e7c3f88afc44e0d`. 릴리스 전용 PR #492 앱 버전 500→501 + 냉동 Worker 검사 frontend 허용 버전 + 고정 PREVIEW Hosting 트리거만 변경. 정확한 Firebase 배포 SHA **`13a3b961ac0a362db51a5d6d084f77fb57262fb9`**.
- **PREVIEW 실배포:** canonical `.github/workflows/firebase-hosting-custom-preview.yml` run **40258981882 SUCCESS**. 로그의 `LOCKED_PREVIEW_SHA=13a3b961...`, `PREVIEW_APP_VERSION=501`, `PREVIEW_EXACT_BUILD=PASS` (배포된 `https://preview.soridraw.com/`의 실제 index.html SHA256 일치), `FIREBASE_PREVIEW_DEPLOY=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`, `TEST_PRODUCTION_UNCHANGED=PASS` 전부 확인. PR #492 preflight product CI #40258811630 PASS, PR #491 소스 CI #40257124683/#40257124727 PASS.
- **범위·데이터:** Firebase PREVIEW Hosting만 변경. Worker/Functions/Cloudflare/D1/공유 RTDB Rules/Firestore Rules/사용자 canonical originals/개인 브라우저 cache/migration/backfill 삭제·수정 **0**. TEST main `b13360df1bab52e2d3b746ea47dc4e3718eef85c`, PRODUCTION `fa81b02b695a8e935cdbbf8cab1efe1b2c9387f4` 불변. Stage416/Reader OFF. 상태 문서만 갱신하는 후속 commit은 배포 소스 SHA와 구별.
- **남은 실제 문제:** 기존 PC Music Note 최근 3곡, 모바일 2곡, 새 PC 브라우저 최초 1곡→새로고침 2곡. `먼 길을 돌아온 밤`은 기존 PC에서만 보였으나 이는 canonical 서버 문서인지 PC cached speculative preview인지 **미확인**. app501은 향후 거짓 저장을 방어하지만 **기존 원본 강제 복구 아님**. 사용자 인증된 exact-ID Firestore read-only 확인, 실제 PC/모바일/new browser 표시 및 서버 비용 실측 미검증. 저장하트 변경·곡 재생성·사이트 캐시 삭제·전체 동기화 금지.
- **3중 진행:** Stage416 1/4·25% (OFF), 앱 속도 개선 기존 5/5·100% (과거 기준), app501 Music Note 저장 안정화 5/6·83% (코드/CI/감사/Hosting PASS, 실기기 QA 대기). 실사용 PASS 전 TEST/PRODUCTION 승격 HOLD.
- **다음:** PREVIEW app501에서 기존 PC/모바일/새 PC 브라우저 Music Note 최근 3곡 목록·Recent 하트 상태를 변경하지 않고 비교. 불일치 시 원본 확인 후 보존적 단일곡 복구만 별도 설계.
---

## CURRENT — app501 독립 감사 재FAIL (22→21→20 대기열 복구) 최소 수정 (2026-10-26 KST)
- **고정 감사 SHA `c94c0e5ec6beedb840ceb28b8a5bbf29a1ea5856`**: CI PASS, 독립 감사 **FAIL**. 과거 대기열이 22건이면 첫 서버 저장 완료 후 삭제를 시도해도 `writeAll()`의 `ordered.length > 20` 무조건 거부로 22→21 기록이 반영되지 않아, 재접속 시 이미 끝난 곡이 다시 처리될 위험.
- **최소 보강:** `src/lib/studioHeartBatch.ts`의 **20개 초과 대기열**은 이전에 저장되어 있던 `documentId`만 유지·수정·제거하는 경우에 쓰기를 허용. **새로운 documentId가 끼어드는 경우는 차단**하여 기존 저장곡을 밀어내지 않음. `writeStudioHeartPendingIntentChecked`의 20건 이상 새 곡 `blocked-capacity` → 기존 단일 곡 저장은 그대로 유지. 기존 곡 30초 batch/RTDB 즉시 동기화/Media/Catalog/비용 로직 변경 없음.
- **강화 검증:** 22곡 대기에서 기존 곡 업데이트·재시도 저장, 정상 서버 확정 후 삭제 22→21→20, 삭제된 곡 재시작 후 재처리되지 않음(로컬 저장 기록 확인), 기존 나머지 20곡 보존, 20곡에서 신규 곡 여전히 차단, 19곡에서 신규 저장 허용. 이전 20→21 데이터 무손실, 모바일 quota, 3곡 가상 동기화, Catalog phantom tests 전부 재실행.
- **상태:** PR #491 동일 개발 브랜치 Draft에서 코드·테스트 수정. 최종 HEAD GitHub CI 및 독립 감사 PASS 전 PREVIEW 병합/배포 HOLD. 라이브 PREVIEW app500, TEST/PRODUCTION/실사용자 원본/브라우저 저장소/Worker/Functions/Rules 불변. 사용자 「먼 길을 돌아온 밤」 등 3곡 실제 Firestore 원본 미검증.
- **다음:** 최종 exact SHA CI TypeScript/Build/제품 QA → 감사방 22→21→20 포함 집중 읽기 전용 재감사 → PASS일 때만 PREVIEW 릴리스 경로 검토.
---

## CURRENT — app501 독립 감사 FAIL 대응 P1 20→21 Studio 대기곡 보호 (2026-10-26 KST)
- 감사 기준 `12ea676e3a66306599b9af9901f6348f9fab40a3`에서 P1 FAIL: `studioHeartBatch.writeAll` 20개 초과 `slice`가 기존 가장 오래된 pending 곡을 조용히 버려 canonical 30초 저장 유실 가능.
- **수정된 코드 SHA `acf8499cce1cae057ffc49d93f3a15b2cff3f7e1`:** 기존 대기곡을 읽거나 저장할 때 목록 `slice(0,20)` 제거. `writeAll` 20 초과 새 곡은 기존 20개 변경 없이 거부, `writeStudioHeartPendingIntentChecked` 새 `blocked-capacity` 상태 반환, App은 해당 새 곡만 기존 단일곡 canonical 서버 저장으로 fallback (기존 pending·30초 타이머/실시간 신호 불변). 이미 queued 동일 곡 변경은 20개 상태에서도 허용. 오래된 원본 pending 기록이 21개 이상이더라도 임의 잘라내지 않음.
- **신규 테스트:** 실제 20개 상태에서 21번째 write 거부 및 기존 20개 바이트 단위 보존; legacy unchecked writer도 원본 보존; 20개에서 같은 곡 수정; 기존 1개 정상 settle 후 21번째 저장; 22개 legacy storage read/write no-truncate. 기존 app501 quota 및 PC/mobile 가상 3곡·Music Note preview Catalog 격리 검증도 계속 실행.
- **검증:** GitHub 최종 HEAD CI TypeScript/Build/전체 관련 테스트 결과 확인 및 독립 감사 재검증 전 PASS/승격 주장 금지. 사용자 사진의 실제 3곡 Firestore canonical 여부 미확인; 기존 PC/모바일 표시 불일치 실사용 검증 전.
- **안전:** PR #491 Draft 개발 브랜치만 변경. 실제 preview.soridraw.com 앱은 app500 유지. user original data/브라우저 저장소/UI/Worker/Functions/Rules/Firebase Hosting/TEST/PRODUCTION 미변경. Stage416 OFF/Reader OFF.
- **다음:** exact 최종 SHA CI 확인 → 감사방 독립 재감사(20→21 기존 곡 무손실 집중) → PASS인 경우에만 PREVIEW 승인된 릴리스 절차 판단, 이후 실기기/Firestore 인증 읽기 검증. 데이터 강제 복구나 전체 캐시 삭제 금지.
---

## CURRENT — app501 Music Note 새 브라우저 hydrate / RTDB 임시목록 격리 수정 (2026-10-26 KST)
- **사용자 직접 증거:** 기존 PC Music Note 최근 3곡, 모바일 2곡, 다른 PC 브라우저 최초 접속 1곡 → 새로고침 후 2곡. `먼 길을 돌아온 밤`은 기존 PC에만 보이고 `어제의 네게 묻는다`는 최초 접속 때 누락했다가 새로고침 후 표시. 모든 Recent 하트 저장으로 보고. 실제 사용자 Firestore 문서는 사용자 인증·곡 ID 없어서 읽기 전용 미확인. 브라우저 표시/RTDB preview를 canonical로 오인 금지.
- **코드상 수정:** 기존 app500 `applyRemoteStudioHeartPreview`는 RTDB 수신곡을 local cache로 저장하면서 파생 Catalog 재출판 경로를 호출할 수 있고, 전체 Catalog onData의 `localNewer`는 `__studioHeartRemotePreviewLocal`을 새로운 canonical 곡으로 채택할 가능성이 있었음. app501 PR #491에서 preview 수신, catalog read/refresh의 `writeFavoritesCache(..., {publishDerived:false})`를 적용하고, pending/remote-preview 표식은 newer canonical merge에서 제외. 수동 refresh의 `favoritesStore.setFavorites(merged)` 중복 overwrite 제거, 기존 `setFavorites`가 실제 활성 optimistic overlay를 유지.
- **검증 범위:** app501 기존 실제 pending read-back/3곡 가상 PC-모바일 테스트에 Catalog A,C/E + phantom B/pending D 가상 회귀 및 정적 no-republish 검증 추가. Firestore 원본 접근·실기기 PC/모바일 기능·서버 원본 저장 검사는 아직 수행하지 않음. CI 및 독립 감사 전 배포·최종 PASS 주장 금지.
- **최종 구현 후보 브랜치:** `fix/app501-studio-heart-quota-safe`, 소스 보강 `c6e297db3aeb28f7b7950fe5505514c2a6a08d6c`. 이번 문서 커밋의 정확한 최종 SHA/Actions는 GitHub에서 별도 확인. 기존 배포 PREVIEW app500, TEST/PRODUCTION/Worker/Functions/Rules/공유 원본 변경 없음. 기존 저장된 곡·브라우저 캐시 초기화 금지. Stage416 OFF, Reader OFF.
- **다음 작업:** 새 커밋 최종 Actions TypeScript/Build/제품/회귀 확인 → Work/GPT-6 감사방 exact SHA 독립 소스 감사 → FAIL이면 수정/재감사, PASS이면 별도 PREVIEW 릴리스 검증 및 사용자의 기존 PC/모바일 캐시·새 브라우저 실측. 원본 3곡은 권한 있는 exact-id Firestore 읽기 전용 확인 전 절대 자동 복구/강제 재저장하지 않음.
---

## CURRENT — app501 PC↔모바일 Music Note 목록 불일치 / 3곡 저장 검증 확대 (2026-10-26 KST)
- **신규 사용자 증거:** 같은 계정 PC에서 Recent 저장하트 클릭 시 모바일에 보이기도 하나, 모바일에서 저장한 곡은 모바일 Music Note에 없고 PC에는 RTDB 화면 미리보기가 남을 수 있음. 이전 테스트 3곡에서 두 기기의 Music Note 목록이 실제 불일치함. 사용자 기존 Music Note 대부분 정상 저장 → **기존 곡 저장 해제/재저장/데이터 삭제/브라우저 초기화 금지**.
- **소스 확인:** 배포된 app500은 모바일 localStorage pending 쓰기 실패가 무시되더라도 다른 기기로 heart-preview 신호를 송출하고 30초 timer에서는 저장할 pending이 없음. 이는 비대칭 증상과 일치하지만 모바일 실제 QuotaExceededError와 실제 Firestore 미확정 여부는 사용자 기기·서버 실측 전 미확정.
- **수정/검증 후보:** 기존 app501 Draft PR #491 브랜치에서 동일 UID의 서로 다른 PC·모바일 로컬 저장소를 모사하여 A=PC, B=모바일, C=모바일(PC 오프라인) 각각 개별 곡 pending 및 기기 분리·저장공간 부족·복구·브라우저 재실행을 자동 확인. 같은 밀리초에 이전 pending과 신규 본문이 달라도 읽기값이 옛것이면 새 저장 성공으로 판정하지 않도록 read-back 확인을 전체 내용까지 강화. 기존 정상 30초 Firestore 배치·RTDB 즉시표시 보호.
- **엄격한 결과 구분:** 위 테스트는 **가상 로컬저장소 + 소스 회귀**이며 실제 Firebase Firestore 저장 확인, 실제 Android Chrome 저장 공간, PC↔모바일 브라우저 결과를 증명하지 않음. 서버 원본·기존 곡은 미접촉. 전체 CI 결과 및 독립 감사 전 PASS/배포 주장 금지. Firebase PREVIEW 현행은 app500, TEST/PROD/Worker/Functions/Rules 불변. Stage416 OFF, Reader OFF.
- **다음:** 고정 PR HEAD에서 app501/기존 제품/TypeScript/Build CI 결과 확인 → 독립 감사 → 실제 3곡 브라우저·해당 문서만 read-only Firestore 확인 가능한 검증 수단 확보. PREVIEW 배포 전 실제 원본 위험/단말 교차 검증 필수.
---

## CURRENT — app500 PREVIEW 사용자 실사용 회귀: Recent 저장하트→Music Note 누락 (2026-10-26 KST)
- **사용자 실제 QA:** app500 `preview.soridraw.com` 로그인 유지·새 탭(1,2) **PASS**. **FAIL:** 최근 생성곡 저장하트를 눌러 저장한 새 곡이 Music Note에 나타나지 않음. **TEST/PRODUCTION 승격 즉시 HOLD**, 원본 삭제·캐시 초기화·재저장 반복·임의 라이브 데이터 수정 금지.
- **코드상 재현 가능 원인:** 기존 `src/lib/studioHeartBatch.ts`의 `writeAll()`이 localStorage `QuotaExceededError`를 무시하고, `src/App.tsx` `queueStudioHeartPendingIntent`는 실제 임시저장 실패에도 곧바로 `true`·'저장되었습니다.' 반환. 정산 timer는 저장되지 않은 intent를 찾지 못하고 종료해 Music Note 항목이 남지 않을 수 있음. 사용자 기기의 정확한 오류 원인은 실제 브라우저 진단 전 미확정.
- **안전 수정 후보:** PR 개발 branch `fix/app501-studio-heart-quota-safe`는 기존 30초 W0/W1 묶음 저장을 그대로 유지하되 pending intent 성공을 같은 UID·곡 ID·시각·요청 상태의 **localStorage read-back**으로 확인. 새 곡의 pending 쓰기 실패 + 기존 pending 없음이면 기존 **단일 곡 정식 Firestore 저장** 경로로 전환, '저장됨' 거짓 안내 금지. 해당 곡에 이전 pending이 남은 실패라면 기존 예약을 덮어쓰거나 경쟁 저장하지 않고 오류를 알림. 정상 경로 서버 IO/화면/UI 변화 없음.
- **검사 게이트:** `scripts/verify-501-studio-heart-quota-safe.ts`에 실제 mock localStorage full/정상/기존 pending 보호 및 App 연결 검사 추가. TypeScript / Build / 전 제품 검사 및 Work/사용자 실기기 검증 전 `APP501_RELEASE=HOLD`. 배포 명령 없음. PREVIEW 라이브 app500 Hosting source `8da70f240bbca8e1b8305f11cdd8cd240efcda10`, 최신 preview HEAD 문서 merge `2868753884598658b3784036c6e42f44f3a47c7e`; TEST/PROD/Worker/Functions/Rules/공유 원본 변동 없음.
- **Codex/Work:** 5시간 주기당 중복 요청 금지. 추가 AI 작업자 명령 없이 ChatGPT가 별도 preview PR에서 최소 수정.
---

## CURRENT — app500 Firebase PREVIEW Hosting 배포 완료 / 실기기 QA 대기 (2026-10-26 KST)
- **PREVIEW 배포 성공:** 사용자 명시 승인 기반 app500 로그인 유지 안정화. PR #488 코드 승격 merge `4f5af7e9212649300f981ca0ab280da5733da71d`; 릴리스 전용 PR #489 merge **실제 배포 소스 SHA** `8da70f240bbca8e1b8305f11cdd8cd240efcda10`. 배포 Workflow `.github/workflows/firebase-hosting-custom-preview.yml` run **`40242015534` SUCCESS**, 잠금 SHA 위와 정확히 일치.
- **사이트 실제 확인:** Workflow가 `https://preview.soridraw.com/` 원격 index.html과 로컬 배포 빌드 SHA256 일치 확인 **PREVIEW_EXACT_BUILD=PASS**, 사이트 `/app-version.json` **500**, `FIREBASE_PREVIEW_DEPLOY=PASS`. 직접 별도 브라우저/모바일 측정은 하지 않았으며 URL 검증은 배포 CI의 실제 HTTP 확인 결과임.
- **릴리스 사전품질:** Work Medium 로그인 소스/격리 Firebase SDK 감사 `c3d96814964e8d7d6197f0b72c3cd969820661a0` P1 2건 PASS. 앱 버전 468→500 및 Worker 동결 테스트 버전 허용만 추가해 소스 릴리스 후보 `08897d5392dcefd643cbc9823b6162f5b6667b96` Auth SDK/TS/Build `40241336836` SUCCESS, 전체 회귀 `40241336861` SUCCESS, 배포 전용 PR #489 제품 검사 `40241818578` SUCCESS.
- **서버/사용자 데이터:** Firebase Hosting만 배포. `SHARED_RTDB_RULES_DEPLOY=SKIPPED`, Worker/Functions/D1/migration/user original data 변경 없음. Workflow `TEST_PRODUCTION_UNCHANGED=PASS`: TEST·PROD HTML 및 main/production SHA 보존. Stage416 OFF, Reader OFF, app497 #485/#469 HOLD.
- **미검증/위험:** 실제 모바일 Chrome 저장소 포화·기존 LOCAL/SESSION/IDB 로그인 ON/OFF·브라우저 완전 종료→재진입·두 탭 공존·Google/이메일 로그인·Music Note/Library 작성 중 초안/하트 대기열 PC↔모바일 실측 **UNVERIFIED**. Firebase SDK 내부 persistence 확장 부분은 향후 SDK 업그레이드 시 재감사. 청구 실제 비용 미계측. 실기기 QA FAIL이면 **TEST 승격 HOLD**, 사용자 원본/브라우저 데이터 전체 삭제 금지.
- **다음 한 작업:** 사용자가 **PREVIEW 사이트에서** PC/모바일 기존 계정으로 로그인 유지 ON/OFF, 브라우저 전체 종료/재실행, 두 탭, 초안 보존을 검증. 문제가 생기면 재현 시나리오를 받아 preview만 수정. TEST/PRODUCTION은 별도 명시 승인 전 승격 금지. Codex/Work 중복 요청 금지: 약 5시간 주기당 합친 명령 한 개를 사용자에게 직접 전달.
---

## CURRENT — app500 사용자 승인 PREVIEW Hosting 배포 요청 (2026-10-26 KST)
- 사용자: Work Medium 독립 감사 PASS 후 **PREVIEW 배포 진행 승인**. TEST/PRODUCTION 승인 아님.
- 감사받은 로그인 소스 SHA `c3d96814964e8d7d6197f0b72c3cd969820661a0` (Work: P1 2건 PASS, 실제 Chrome 실기기 QA 미완료). 릴리스 PR #488이 `preview`에 merge commit `4f5af7e9212649300f981ca0ab280da5733da71d`로 승격됨.
- Work 감사 이후 변경은 앱 `public/app-version.json` 468→500 및 냉동 app434 Worker 검사 버전 500 허용 2개뿐; Worker 코드/Functions/Rules/D1/공유 원본 불변. 앱 버전 변경만으로 서버 읽기·데이터 재생성 금지.
- 릴리스 후보 head `08897d5392dcefd643cbc9823b6162f5b6667b96`: Auth + 실제 Firebase SDK + TypeScript + Build CI `40241336836` PASS, 전체 제품 회귀 `40241336861` PASS.
- 릴리스 실행은 별도 명시적 trigger PR `release/app500-preview-hosting-20261026`만 사용: `.deploy/preview-app-release.trigger` → canonical `.github/workflows/firebase-hosting-custom-preview.yml` Firebase Hosting-only. Worker/Functions/RTDB Rules/Cloudflare/TEST/PRODUCTION/사용자 원본 변경 없음.
- merge 전 보호 브랜치 main `b13360df1bab52e2d3b746ea47dc4e3718eef85c`, production `fa81b02b695a8e935cdbbf8cab1efe1b2c9387f4`. 이전 라이브 PREVIEW app468; Hosting 실제 app500 배포 결과·정확한 index/버전/TEST·PROD 불변 검증 전까지 **배포 완료 아님**.
- 실제 모바일 Chrome 기존 저장소/ON-OFF/브라우저 완전 종료·재실행/두 탭/Google·이메일/초안·좋아요 대기열은 **미검증**. PREVIEW 확인 후 사용자 실사용 검증, 실패 시 TEST 승격 금지.
- Codex/Work는 5시간 주기 내 동일 작업 추가 반복 요청 금지. 명령은 사용자에게 직접 전달하고 필요할 때만 한 번의 통합 요청.
---

## CURRENT — app500 Work P1 ×2 후 직접 복구 후보 (2026-10-25 KST)
- **사용자 명시 운영 규칙:** Codex·Work 사용량 제한 때문에 **한 사용 주기(약 5시간)에 같은 문제로 여러 작업을 반복 요청하지 않는다**. 반드시 합친 단일 명령을 채팅에서 **사용자에게 직접 전달**, GitHub 댓글은 보조 기록. 현 Codex/Work 사용량 소진 시 추가 명령 금지. Work·Codex 동시 코드 수정 금지.
- **기준:** 개발 PR #488 `fix/app500-durable-auth-quota-recovery` base actual preview `5a2c29efb0b2101729ab63d7de533c009d83fa77`. Codex가 로컬 P1 SDK 검사를 했으나 **commit/push 전 사용량 소진·중단**; 그 작업물은 GitHub에 전달되지 않음. 마지막 감사받은 SHA `fe5d176bd8452179ad8c190d21bd18f868db2a50`는 Work Medium P1 2건 FAIL (기존 LOCAL 탭 강제 로그아웃, 초기 자격 증명 quota 오류). 기존 app468 PREVIEW Hosting은 미변경.
- **ChatGPT 최소 직접 보완 진행:** `src/lib/authRestorePersistence.js`로 기존 SDK auth LOCAL/SESSION 키의 **존재만 판정**하여 최초 인증을 **기존 저장소 단 한 곳**에서 복원. Firebase SDK 여러 저장소 배열의 자동 이전/타 저장소 키 삭제를 회피. 초기 기존 동일 UID의 저장 실패 중 **quota/security만** 원본 보존하며 새 UID·초기화 완료 후 오류는 전파. `src/firebase.js`는 명시적 Popup resolver 유지, 신규 로그인 persistence는 기존 `App.tsx`에서 계속 결정. `App.tsx`는 `auth.authStateReady()` 이후 신규 로그인 선택. source verifier 확장 및 실제 `firebase/auth` 패키지로 무네트워크 초기화 검사 추가. **최종 SDK/전체 CI 검증 전**.
- **보호:** 기존 LOCAL 사용자 인증 키 임의 이전·삭제/신규 UID 재사용/Firestore canonical 사용자 데이터/초안/Music Note·Library/좋아요/Stage416 OFF/Reader OFF/기존 UI/Worker·Functions·Rules 변경 금지. 앱 버전·PREVIEW/TEST/PROD 배포 변경 없음. `APP500_RELEASE=HOLD`.
- **다음:** 정확한 최종 PR HEAD에서 SDK quota, Auth recovery, 전체 제품 CI PASS 확인 → 독립 Work 재감사는 5시간 제한/사용량 회복 뒤 단일 명령만 사용자에게 전달 → 사용자 Chrome 기존·빈 캐시/두 탭/브라우저 완전 재시작 실측 전 PREVIEW/TEST 승격 금지.
---

## CURRENT — app500 로그인 유지 OFF/ON 감사 FAIL 대응 수정 후보 (2026-10-25 KST)
- **사용자 우선 지시:** 말로만 감사·보류 반복하지 않고 실제 로그인 저장 개선을 완성. app500 source-only PR #488 `fix/app500-durable-auth-quota-recovery`, 시작 기준 preview `5a2c29efb0b2101729ab63d7de533c009d83fa77`, 실제 PREVIEW app468 Firebase Hosting `d4c2c39af3aec6f895bdfff33afdb6f8f2c37805` unchanged.
- **기존 후보 `f2c807007b1e4d678a5f7a8e4a8f3767b91f7789` 소스 감사 FAIL 두 건 수정:** `getAuth` SDK 기본 restore는 SESSION을 IndexedDB로 이동시킬 수 있음 → `initializeAuth`에서 명시적 `browserPopupRedirectResolver`와 로그인 유지 ON=`IndexedDB→LOCAL→SESSION`, OFF=`SESSION→IndexedDB→LOCAL` 우선순위를 사용. 사용자 로그인 유지 설정만 호스트 전용 SameSite=Lax 기능성 쿠키 `soridraw_remember_login_v1`(1/0) 및 기존 localStorage에 동시 저장, quota 시 쿠키 복구, Firebase 토큰 쿠키 저장 금지. 저장소 전체 차단과 브라우저 eviction에서 100% 영구 로그인 보장 불가.
- **임시 로그인 알림:** 사용자가 ON인데 `session/memory`로 로그인 성공하면 기존 토스트로 명확하게 장기 저장 실패를 알림 (Google/이메일). 기존 UID/초안·Music Note/Library·UI 레이아웃·Worker·Functions·Rules 공유 원본 변경 없음.
- **검증:** old `f2c8070` 2 CI PASS는 새 후보 PASS가 아님. 관련 검사 확장 진행, 새 exact SHA CI 최종 PASS 전. 독립 Work 실행 0, Chrome 모바일 종료→재진입 실기기 0, PREVIEW/TEST/PRODUCTION 배포 0. `APP500_RELEASE=HOLD`. GitHub app497 #485/#469는 기존 HOLD.
- **다음:** 최종 HEAD 기준 app498 auth + product 전체 CI 성공→ Work 독립 감사→ PREVIEW 승격/실사용 검증. TEST/PROD 승격 금지.
- Stage416 1/4 25% OFF, 과거 속도 5/5 100%(재검증 전), app500 2/4 50%(코드/자동검증 단계).
---

## CURRENT — app500 Auth 영구 저장 quota 대응 후보 (2026-10-25 KST)
- **사용자 우선 요청:** 모바일 Chrome 저장 공간 부족 시 장기 로그인 유지 우선 복구. app497 릴리스 엔진 작업은 HOLD 유지; 원래 PREVIEW 배포 app468 `d4c2c39af3aec6f895bdfff33afdb6f8f2c37805` 변화 없음.
- **기준:** 작업 시작 실제 preview `5a2c29efb0b2101729ab63d7de533c009d83fa77`. source-only Draft [PR #488](https://github.com/andrawing1212/soridraw-music/pull/488) `fix/app500-durable-auth-quota-recovery`; 최종 감사/병합/배포 **아직 없음**.
- **핵심 후보:** Firebase `getAuth` 시작 시 영구 사용자 session 복원 기능 유지(앱 시작 강제 `setPersistence(local/session)` 제거). 신규 자동로그인 ON: IndexedDB 영구 저장→localStorage 영구 저장→session→memory. localStorage rememberLogin preference 쓰기 실패로 IndexedDB 시도를 차단하지 않음. popup 내부 late quota 오류 시 다음 영구 저장 방법부터 복구. 이미 인증된 사용자 세션/UID 이동 및 초기화 금지.
- **변경:** `src/firebase.js`, `src/App.tsx`, `src/lib/authStorageRecovery.ts`, `scripts/verify-498-auth-storage-recovery.mjs`, 기존 품질 CI workflow 및 `DOCS/APP500_DURABLE_AUTH_STORAGE_REPAIR.md`. 앱 사용자 UI/추천·좋아요/Firestore·D1/Functions/Rules/Worker 원본 구조 변경 없음.
- **검증:** GitHub source PR 자동 CI 진행/최종 SHA 완료 판정 전. 코드 리뷰·독립 감사와 모바일 Chrome 실제 기존 세션/용량 부족/브라우저 종료→재실행/다중 탭 검증은 **미완료**. `AUTOLOGIN_PERSISTENCE=UNVERIFIED`, `APP500_RELEASE=HOLD`. 모든 영구 저장이 브라우저에서 차단되면 100% 자동로그인 보장 불가.
- **다음:** PR #488 final SHA TypeScript/Build/회귀 CI 확인 → 독립 감사 → PREVIEW 검증 배포 기준 확인 → 사용자 실기기 판정. app497 Draft PR #485 충돌 통합은 그 후 재개. 공유 사용자 데이터 변환·삭제/TEST/PROD 승격 금지.
- **진행률:** Stage416 1/4·25% OFF, 기존 앱 속도 5/5·100% 과거 기록(재측정 전), app500 Auth quota 후보 2/4·50%(코드 후보 작성·자동/실기기 검증 미완료).

---

## CURRENT — app499 자동로그인 유지 감사 + app497 배포엔진 재개 (2026-10-25 KST)
- **사용자 명령:** 모바일 Chrome 로그인 유지 추가확인 후 이전 개발방의 app497 TEST→PRODUCTION 배포엔진 승인 안전장치 작업 재개. 기준 실제 preview HEAD `e4b232118e0623486528e52d952787eaede7dcce`; 실제 PREVIEW Hosting app468 `d4c2c39af3aec6f895bdfff33afdb6f8f2c37805`. TEST/main/PRODUCTION 공유 원본 변경 없음.
- **자동로그인 소스 감사:** `DOCS/APP499_AUTH_PERSISTENCE_AUDIT.md` 참조. app466 모바일 Chrome 계정 로그인 성공은 사용자 이미지로 확인, session fallback Toast가 표시됨. app467은 Toast만 제거해 **영구 로그인 복구 보장 아님**. `src/firebase.js`의 비동기 startup persistence와 `src/App.tsx`의 local→session→memory fallback은 localStorage quota 시 장기 로그인을 보장하지 못함. 기기 Chrome 전체 종료→재실행 실측, PC↔모바일·기존 캐시·빈 캐시·UID/미저장 작업 유지 테스트 **미실시, AUTOLOGIN_PERSISTENCE=UNVERIFIED/AT_RISK**. 자동 사용자 데이터/브라우저 캐시 삭제 금지. 인증 서버·배포 변경 없음.
- **이전 배포엔진 작업 재개:** 동결된 PR #469 `f521b9c8808397d47b596f840ff816cac374dd91`는 변함없이 미병합·실서비스 배포 금지. 새 소스-only Draft [PR #485](https://github.com/andrawing1212/soridraw-music/pull/485) `fix/app497-signed-owner-acceptance-gate`를 frozen PR commit 기준 생성. 미승인 `TEST_AUTO_CHECKED`만 발급하고 `TEST_VERIFIED` 자동 발급 및 고정 parity PASS 제거; 별도 owner-only manual workflow와 정확한 source/tree/Hosting/Worker/Media/PC·모바일/기존·빈 캐시/측정 parity/HMAC 무결성 검사, PROD load 단계 fail-closed verification 후보 구현. secret `SORIDRAW_RELEASE_ATTESTATION_KEY` 실제 구성·Work 독립 감사·현 preview app468 코드와의 통합·기기 실측 검증은 **미완료**. **PR #485는 WIP Draft, 병합·배포 금지.**
- **테스트 (정확한 최종 후보 SHA `75815fa28e7f34d74babe4af7623591359115038`):** Owner 승인 서명·누락·위조 거절/승인 워크플로 연결/기존 배포엔진 smoke [CI #40178687962](https://github.com/andrawing1212/soridraw-music/actions/runs/40178687962) PASS, 전체 제품 회귀 [CI #40178687954](https://github.com/andrawing1212/soridraw-music/actions/runs/40178687954) PASS. 이전 Firebase `SITE:@VERSION` 모순된 fixture를 정확한 명령 기준으로 수정. **PR #485 GitHub mergeable=false** — frozen PR #469를 기반으로 해 최신 app468 preview와 충돌 중, 해당 소스 미병합·미배포. Source-only CI PASS ≠ Work 독립 감사·실사용 TEST/PRODUCTION 승인 PASS.
- **다음:** app497 현 PREVIEW app468과 소스/워크플로 충돌 해결, 정확한 검증 대상 SHA 고정, CodeX High/독립 Work 감사, Functions/Worker/Rules/공유 데이터 read-only 현실 상태 비교, 사용자 승인 뒤에만 TEST. `TEST_VERIFIED`는 실제 PC+모바일 승인과 signed exact artifact 이전 불가. Stage416 OFF·Reader OFF 유지. 일반 기능과 UI 변경 금지.
- **진행률:** Stage416 1/4·25% OFF, 기존 속도 5/5·100% 과거 기록(재검증 전), app499 로그인 유지 2/4·50%(소스 점검 완료/실기기 미검증), app497 승인 게이트 2/4·50%(후보 구현/독립 검증 및 통합·배포 미완료).
---

## CURRENT — app468 PREVIEW 다음곡→스튜디오 이동 및 브라우저 저장 공간 복구 배포 PASS (2026-10-25 KST)
- **사용자 실기기 신고:** 모바일 Chrome app467에서 ‘다음 곡에 적용’ 후 스튜디오 곡 생성 화면으로 자동 이동하지 않는 회귀. 별도로 app466 로그인 시 코드 22와 session-only fallback 발생, 브라우저 저장 공간 부족 가능성이 확인됨.
- **원인 분리 (소스 검증):** 로그인 수정 이전 app465에도 `src/App.tsx` 생성 결과 ‘다음 곡에 적용’ 콜백은 키워드 복원과 scroll만 있고 `navigateStudioWorkspaceView('create')`가 누락됨. Music Note `src/pages/FavoritesPage.tsx`, Library `src/pages/SunoLibraryPage.tsx` 모두 `sessionStorage.setItem` 뒤 `localStorage.setItem`을 보호 없이 실행한 다음 `navigate('/studio?applyPending=1...')`하여, QuotaExceededError 발생 시 경로 전환이 중단될 수 있음. App 소비자도 storage read/remove가 예외에 취약. **특정 실제 클릭의 원본 콘솔을 수집하지 않았으므로 Quota가 사용자 실패의 단독 원인인지 확정은 아님.**
- **app468 수정:** [PR #482](https://github.com/andrawing1212/soridraw-music/pull/482) merged `3014dc6db6989db555c41f5b12a76b907a45e5f5`. `src/lib/nextSongPendingBridge.ts` same-tab exact pending recipe memory bridge + 기존 session/local handoff keys 개별 안전 쓰기/읽기/제거, 더 최신 클릭 무효화 금지. `src/pages/FavoritesPage.tsx`, `src/pages/SunoLibraryPage.tsx`는 bridge 통해 곡 설정 전달; `src/App.tsx`는 메모리 우선 소비 및 성공 후에만 handoff key 정리, 생성 결과 카드 적용 버튼은 기존 URL-owned `navigateStudioWorkspaceView('create')` 호출. 기존 Music Note 원본 요청 병합/Library 원본 hydration/Studio Split 성능·CSS/자동로그인 로직/유저 초안·원본 캐시 삭제 **변경 없음**. `public/app-version.json=468`.
- **검증:** exact fix PR head `85a1fe5a36d30803a526cdd1f205d65fcfc18d7f`에서 Auth+new next-song fallback [CI #40176498173](https://github.com/andrawing1212/soridraw-music/actions/runs/40176498173) PASS, Music Note/Library UI safety [CI #40176498155](https://github.com/andrawing1212/soridraw-music/actions/runs/40176498155) PASS, full product [CI #40176498193](https://github.com/andrawing1212/soridraw-music/actions/runs/40176498193) PASS. Quota/SecurityError/양쪽 저장소 차단/정상 저장/중복 클릭/legacy resume/원본곡 정확한 command restore/TypeScript/Build PASS. Frozen app434 Worker test는 Hosting 버전 허용만 468 추가, Worker source bytes untouched.
- **실제 PREVIEW 릴리스:** release-only PR [#483](https://github.com/andrawing1212/soridraw-music/pull/483) merged. exact deployed HEAD `d4c2c39af3aec6f895bdfff33afdb6f8f2c37805`; canonical Firebase Preview Hosting [run #40176769887](https://github.com/andrawing1212/soridraw-music/actions/runs/40176769887) SUCCESS. `LOCKED_PREVIEW_SHA` exact, `FIREBASE_PREVIEW_DEPLOY=PASS`, remote `PREVIEW_APP_VERSION=468`, `PREVIEW_EXACT_BUILD=PASS`, `TEST_PRODUCTION_UNCHANGED=PASS`. Shared RTDB Rules `SKIPPED`, Cloudflare/Functions/D1/R2/TEST/main/PRODUCTION/shared original user data no change.
- **미검증/위험:** 사용자 모바일 Chrome에서 Music Note·Library·최근 생성곡 ‘다음곡에 적용’ 클릭→Studio Create 이동 및 원본 설정 적용 실제 QA **대기**, PC/모바일 결과 일관성 미검증. 특정 사용자 Chrome에서 자동로그인 ON(영구 저장)가 닫았다 다시 열 때 유지되는지 **미검증** (session-only fallback일 수 있음). 완전 차단 storage에서는 SPA 탭 이동은 메모리 handoff로 보호하나 탭 새로고침 시 pending 메모리는 소실 가능; 실제 사용자 데이터 캐시 전체 삭제 금지. 별도 Work 독립 감사 미완료. 사용자 인증 원본 상태/비용 계측 미실시.
- **원래 개발 과제 유지:** app497 TEST_VERIFIED 사용자 승인/동일 artifact 검증 릴리스엔진 P1; PR #469 HOLD 유지. Stage416 OFF, Reader OFF. 수정 안정화 후 app497 Codex High→CI→Work 감사→통합 TEST.
- **진행률:** Stage416 1/4·25% (OFF); 기존 속도 5/5·100% (과거 측정); app468 다음곡 오류 3/4·75% (PREVIEW 실제 배포 성공, 문제 기기 실측 전).
---

## CURRENT — app467 PREVIEW 성공 로그인 알림 정리 배포 PASS (2026-10-25 KST)
- **실사용 결과:** 사용자 모바일 Chrome에서 app466 Google 로그인이 성공했고 화면 중앙에 `현재 브라우저에서는 로그인 유지 대신 탭 단위로 로그인됩니다.` 성공 알림이 표시된 스크린샷 확인. 이 문구는 로그인 실패가 아닌 Firebase Auth가 session persistence로 fallback했다는 의미이므로 브라우저 종료 시 다시 로그인할 수 있음. 사용자가 불필요한 팝업 제거 요청.
- **변경:** PR [#479](https://github.com/andrawing1212/soridraw-music/pull/479) source merged `30271ddcdb410ee14bb50decfd3bb3ebb1ade700`: `src/App.tsx`에서 **성공한 session fallback 안내 Toast만 제거**. memory-only 임시 로그인 경고와 실제 로그인 오류 안내는 그대로. Auth local/session/memory fallback과 기존 자동로그인 보존 로직 변경 없음. 버전 `466→467`; app434 frozen Worker source unchanged, Hosting version compatibility test allowed value 467 추가.
- **QA:** Auth source CI [#40175185418](https://github.com/andrawing1212/soridraw-music/actions/runs/40175185418) PASS, product comprehensive CI [#40175185464](https://github.com/andrawing1212/soridraw-music/actions/runs/40175185464) PASS. `scripts/verify-498-auth-storage-recovery.mjs` 성공 session Toast 부재 + 중요한 memory 경고 보존 회귀검증 PASS. TypeScript/Build PASS.
- **PREVIEW 실제 배포:** Hosting-only release PR [#480](https://github.com/andrawing1212/soridraw-music/pull/480) merged. exact release SHA `be0f62a806397cf8fba650b00d3448856beada00`. Canonical Firebase PREVIEW workflow [run #40175374820](https://github.com/andrawing1212/soridraw-music/actions/runs/40175374820) SUCCESS. TypeScript/Build·기존 회귀검사 PASS, `FIREBASE_PREVIEW_DEPLOY=PASS`, 원격 `https://preview.soridraw.com/`의 exact index 확인 `PREVIEW_EXACT_BUILD=PASS`, `PREVIEW_APP_VERSION=467`, `TEST_PRODUCTION_UNCHANGED=PASS`. RTDB Rules SKIPPED; Functions/Cloudflare Worker/D1/R2/shared user originals no modification. Existing cache/drafts not cleared.
- **아직 확인 필요:** 특정 모바일 Chrome에서 새 앱467 로그인 성공 후 경고 미표시 실기기 재확인, 기존 탭 새로고침/브라우저 종료 후 로그인 유지 여부. **안내 제거 자체로 영구 자동로그인이 복구되는 것은 아님.** Work 독립 감사 아직 별도 미실시. 실사용 증빙 없는 항목을 PASS로 보고하지 않는다.
- **원래 개발 작업 그대로:** app497 P1 TEST_VERIFIED self-certified 배포엔진 승인 검증 수정 → Codex High → CI → Work 독립 감사 → 통합 TEST 검증. PR #469 안전 승격 HOLD 유지, Stage416 OFF/Reader OFF. TEST/main/PRODUCTION 변경 금지 유지.
---

## CURRENT — app466 PREVIEW 모바일 Google 로그인 저장공간 복구 실제 배포 완료 (2026-10-25 KST)
- **승인·소스:** 사용자 명시 요청 “그렇게해서 수정배포해 빨리” (PREVIEW-only). 기준 preview `57de311b60cc34a2f0519bb449bb91cd70bae192`, source PR [#476](https://github.com/andrawing1212/soridraw-music/pull/476) **MERGED** into preview `ff07b8b6bc8ac0ced3576cf81f318ca995886582`. Hosting-only release trigger PR [#477](https://github.com/andrawing1212/soridraw-music/pull/477) **MERGED**, exact deployed preview source commit `290fc9a549dfef8fa4102b1efcb1b4606372b20e`. `public/app-version.json=466`.
- **실제 Firebase PREVIEW Hosting:** [GitHub release run #40173877847](https://github.com/andrawing1212/soridraw-music/actions/runs/40173877847) **SUCCESS**. Source pinned `290fc9a549dfef8fa4102b1efcb1b4606372b20e`, TypeScript/Build/기존 Music Note·My Likes·Explore 관계 regressions PASS, Firebase Hosting `soridraw-preview.web.app` 배포 PASS, 실주소 `https://preview.soridraw.com/`의 `index.html` exact match PASS, 원격 `app-version.json=466` PASS, 실제 TEST/PRODUCTION index unchanged PASS, main/production git refs unchanged PASS. 공유 RTDB Rules deploy **SKIPPED**, Functions/Workers/D1/R2 변경 **없음**. Shared 사용자 원본 대량변경/캐시 삭제 **없음**.
- **추가 QA:** PR source exact HEAD `c653ecad826ce652b61625c1d92642bb7726182f`의 전용 [Auth CI #40173640388](https://github.com/andrawing1212/soridraw-music/actions/runs/40173640388) **PASS** 및 [제품 종합 CI #40173640415](https://github.com/andrawing1212/soridraw-music/actions/runs/40173640415) **PASS**. `scripts/verify-435-preview-worker-release-artifact.mjs`의 Hosting 허용 버전만 465→466 확장; 기존 app434 Worker SHA/코드/계약 변경 없음.
- **보호 조치:** `src/App.tsx` 이미 `auth.currentUser`가 존재하면 브라우저 지속성 모드를 강제로 바꾸지 않음. Google popup 중 기존 Auth session 수립 뒤 storage 오류가 나더라도 새로운 방식으로 migration하지 않음. 로그인 직전 Web Storage 4KB disposable probe(오직 probe key만 제거), QuotaExceeded 22/1014·SecurityError 등에서 Auth local→session→memory fallback; 팝업 오류 뒤 사용자가 직접 재시도, 자동 popup 반복 금지. 기존 Music Note 60초 저장/Studio 하트 +30초/Recent +150초/원본·로컬 캐시 로직 변경 없음.
- **남은 위험·미검증:** 문제가 발생한 특정 모바일 Chrome에서 Google 계정 선택→로그인 성공, 자동로그인 브라우저 종료 후 유지, 실제 PC/모바일 동일 계정 전환과 저장 대기 데이터 보존 **실사용 미검증**. `memory` fallback은 탭을 닫으면 로그인 해제 가능하고 일부 브라우저에서 인증 저장 차단을 완전히 복구하지 못할 수 있음. 별도 Work 독립 감사 **미실시**. 실제 운영 read/write 원가 **미측정**(새 backend endpoint/data query 없음). 앱 사이트 데이터 삭제 금지. 재현 시 브라우저 원본 error code/메시지 수집해 app498 후속 수정; 이 사실을 배포 PASS와 혼동 금지.
- **다음 원래 작업:** app497 TEST_VERIFIED self-certified 릴리스 엔진 P1 수정 → CI → Work 독립 감사 → PREVIEW 통합검증 → 사용자 TEST 승격. PR #469 기존 HOLD·Stage416 OFF·Reader OFF 유지. TEST/main/PRODUCTION 승격 승인 없음.
- **진행률:** Stage416 1/4·25% (OFF); 기존 속도 개선 5/5·100% (과거 측정); app498 모바일 로그인 안정화 3/4·75% (실제 PREVIEW 배포 완료, 문제 기기 실측 미검증).

---

## CURRENT — app497 self-certified release TEST_VERIFIED P1 identified; release engine HOLD (2026-10-25 KST)
- **Source audit finding on frozen app494 PR #469** `f521b9c8808397d47b596f840ff816cac374dd91`: `.github/workflows/soridraw-release-promotion.yml` (approx lines 309-359) writes `state:'TEST_VERIFIED'`, a GitHub release manifest/tag and final main promotion immediately after automated server checks **without checking user-confirmed physical PC/mobile TEST acceptance proof**. Its manifest `parity:{reference:'PREVIEW',status:'PASS'}` is a literal constant; PROD preflight accepts `m.state==='TEST_VERIFIED'` but does not verify signed physical/old-cache TEST acceptance. Existing Worker does perform curated/feed/profile API parity — this finding is about **unsupported user/device evidence and opaque constant parity in the manifest**, not absent server checks.
- **Decision:** Freeze PR #469 UNMERGED and TEST/PRODUCTION deployment HOLD until Codex adds fail-closed two-stage TEST_AUTO_CHECKED→owner-approved TEST_VERIFIED attestation with exact source/Hosting/Worker/Media identity, independent Work audit and separate production approval. No fabricated PASS. Read `DOCS/APP497_RELEASE_ATTESTATION_AUDIT.md` for exact references, false-positive limitations and minimal remediation acceptance.
- **app497 read-only regression audit candidate:** `audit/app497-release-attestation-gaps` script `scripts/audit-497-release-attestation-gaps.mjs` checks the frozen PR #469 workflow via GitHub fetch; its own CI PASS only means the **release blocker was reproduced**, NEVER indicates release readiness. GitHub `DOCS/WORK_AUDIT_CHECKLIST.md` requires actual TEST→PRODUCTION device/cache state parity; source review by this same ChatGPT is NOT independent Work audit.
- **Current shared data:** #203 known curation canonical/PREVIEW/TEST/PROD `13/13/12/12` as last audited, no new live parity read. Reader/Shadow/Ready OFF; actual Functions 42/42 named live, RTDB Rules additive read-only PASS from app496. No TEST/PRODUCTION deployment, backend writes, Functions/Rules/Worker/Hosting changes by app497.
---

## CURRENT — app496 actual Cloud Functions metadata discovered; whole TEST backend HOLD (2026-10-25 KST)
- **Read-only actual Cloud Functions:** [CI #40143885291](https://github.com/andrawing1212/soridraw-music/actions/runs/40143885291), [CI #40144104220](https://github.com/andrawing1212/soridraw-music/actions/runs/40144104220) both SUCCESS, bounded Cloud Functions API GET on shared Firebase project `soridraw-app-866a5`. **42 live Functions**, of which **8 Stage416 and 2 other candidate identities** are already deployed, while no Stage420-family endpoint was found by audited prefixes. ACTIVE metadata is NOT feature activation; all controlled switches/Reader remain OFF. No Functions deploy or original user data read/write. Full evidence and 10 names in `DOCS/APP496_LIVE_FUNCTIONS_RELEASE_INVENTORY.md`.
- **Generated function list 42/42 PASS:** naive base-source `41/42` was a parser limitation because `getFirestoreServerUsage` is appended to generated `functions/src/securedIndex.ts` by `functions/scripts/apply-firestore-usage-export.cjs`. [Final actual metadata GET #40144402152](https://github.com/andrawing1212/soridraw-music/actions/runs/40144402152) SUCCESS: all **42/42** live names exist in the prebuild-generated exports; zero unidentified live endpoints. Last guard enhancement now fails closed if a deployed endpoint is unaccounted for; recheck final PR #474 CI before merge.
- **Shared RTDB actual source/live parity:** live GET `418_SHARED_RTDB_LIVE_READ_ONLY=PASS`, additive `418_SHARED_RTDB_RULES_DELTA_PREFLIGHT=PASS`, source/live exact two public publication nodes `434_SHARED_RTDB_RULES_ONLY_TWO_ADDITIVE_NODES=ALREADY_EXACT`. No Rules deploy needed solely because source blobs differ from TEST. Any feature requiring new shared Rules remains a separate review.
- **Live audit nuance:** `soridraw-release-system-audit.yml` includes remote ephemeral D1 create/cleanup proof and other dynamic tests; not 100% pure GET-only despite protecting user canonical data. Do not launch it expecting zero backend state changes/cost.
- **Release blocker:** #469 app494 fixed source SHA `f521b9c8808397d47b596f840ff816cac374dd91` CI PASS but independent Work audit NOT DONE, PR UNMERGED. Latest preview source before app496 `df0d06829ae0da92eaa3911810f74b16a9c7fe04`; TEST main `b13360df1bab52e2d3b746ea47dc4e3718eef85c`. #203 curated canonical/PREVIEW/TEST/PROD 13/13/12/12 HOLD, TEST/PROD old Writer, Reader OFF. Whole completed PREVIEW UI/Functions/Workers/Rules release must be checked before separate TEST approval. No TEST/PRODUCTION deploy.
---

## CURRENT — app495 integrated TEST source inventory made; engine WORK gate remains HOLD (2026-10-25 KST)
- **Completed source-only release-scope audit:** `DOCS/APP495_INTEGRATED_TEST_RELEASE_SCOPE.md` frozen PREVIEW `27ff8ad784b69ccebdcc5f4603226f055a26c2df` vs current TEST/main `b13360df1bab52e2d3b746ea47dc4e3718eef85c`: `src/**` **64** (31 added + 33 modified), `functions/**` **26** (25 added + 1 modified), Explore Worker **49** (42 added + 7 modified), Media Worker **1** modified, RTDB `database.rules.json` **1** modified, `public/app-version.json` **1** modified. Counts are file differences, not the number of completed features.
- **Real PREVIEW Hosting source baseline cross-check:** latest verified Hosting release `bdeb181ff9364052553a7dfe37002a9ba7b3335c`, GitHub run #39851967427 PASS and remote app version **465**. All current PREVIEW client `src/**`, Functions source, Media Worker, RTDB Rules, and `public/app-version.json` Git blobs are byte-identical to that Hosting commit; only three Explore Worker source files subsequently changed for separately deployed PREVIEW curated Writer. This source equality does **not** prove every Cloud Function/Rules live deployment.
- **Deployment controller gap:** the release engine handles Hosting, Explore Worker and Media Worker, but not Functions or Rules. Before authorizing whole TEST promotion, classify the 26 Functions source deltas and shared RTDB Rules by actual live deployment/compatibility and deliberate approvals; keep Stage416/420 disabled candidate exports OFF, no bulk Functions/Rules release. Full list in app495 document. Signed-in PC/mobile functional/old-PWA-cache tests and actual billing not yet done.
- **Still first gate:** PR #469 SHA `f521b9c8808397d47b596f840ff816cac374dd91` CI #40135214346 PASS but **independent Work audit NOT DONE, PR UNMERGED**. Default-main Release Controller legacy version must not be used to authorize initial TEST; GitHub official `workflow_dispatch --ref preview` selects specified source branch (actual `github.workflow_sha` still to verify in read-only preflight). No TEST/PRODUCTION deploy.
- **#203:** canonical/PREVIEW/TEST/PROD curated 13/13/12/12 HOLD; Reader OFF, TEST/PROD old Writers, old-flight termination unproven, no user data or cache repair.
---

## CURRENT — app494 Firebase exact-version clone command fixed; independent audit HOLD (2026-10-25 KST)
- **No release-engine production deployment.** Source-only [PR #469](https://github.com/andrawing1212/soridraw-music/pull/469) final candidate SHA `f521b9c8808397d47b596f840ff816cac374dd91` (6 files), targeted [CI #40135214346](https://github.com/andrawing1212/soridraw-music/actions/runs/40135214346) **SUCCESS** (TypeScript, Build, Functions TS, Worker dry-run, app492 8 CLI fault cases, app493 5 executed Bash Hosting rollback cases, existing quality tests). `408_QUALITY=PASS;NO_DEPLOYMENT;NO_SHARED_DATA_CHANGE`.
- **New genuine P1 identified and corrected in source:** Firebase documentation says immutable Hosting version cloning is `firebase hosting:clone SITE:@VERSION_ID TARGET:live`, *not* `SITE@VERSION_ID`. The old app493 rollback source and old TEST→PRODUCTION promotion source lacked the colon, and an overly-permissive mocked CLI accepted the invalid command. Both production clone and same-site old-version Hosting rollback now use `:@`; tests require correct format and forbid old format. Official https://firebase.google.com/docs/hosting/manage-hosting-resources.
- **Independent WORK audit still NOT PERFORMED.** Previous audit-request comments for SHAs before `f521b9c...` are stale. Updated exact SHA [audit request PR #469 comment #6389895729](https://github.com/andrawing1212/soridraw-music/pull/469#issuecomment-6389895729). No Work PASS and PR #469 UNMERGED; CI PASS != independent audit.
- **Release-engine gate:** the default `main` Release Controller still has old code. For initial TEST promotion, the only potential safe entry is a separately approved/manual `workflow_dispatch` selecting the audited `preview` workflow definition (GitHub `--ref preview`); **do not use default `main` issue-comment for initial promotion**. Verify actual `github.workflow_sha` and source hash in read-only preflight first. Exact rollout remains engine+Work audit → full completed PREVIEW UI/features inventory/QA → integrated TEST with separate user approval → TEST_VERIFIED → separately approved PRODUCTION; Reader OFF, no original user data copies.
- Current #203 snapshot remains canonical/PREVIEW/TEST/PROD `13/13/12/12`, new PREVIEW Writer active only, old TEST/PROD Writers and old-flight retirement unresolved. No TEST/PROD/Hosting/Worker/Functions/Rules/D1/R2/cache/flag/user original changes.
---

## CURRENT — app493 release-engine recovery CI PASS / independent audit HOLD (2026-10-25 KST)
- **Fixed user order:** Release Engine correction + independent audit → inventory and verify **all completed PREVIEW UI/features and Worker/Media/Functions** → immutable live production-contract read-only preflight → separately authorized **full integrated TEST** deploy → TEST_VERIFIED physical PC/mobile/old-cache/like/Library/Music Note/media parity → separately authorized PRODUCTION exact artifact. No partial Writer-only TEST promotion.
- **PR #469 source-only final audit candidate:** `fix/app492-release-controller-partial-failure-guard` HEAD `c138a44bcf1d691e41267b5b9aa99bc7c8a616ae`, 6 files; [quality CI #40134256386](https://github.com/andrawing1212/soridraw-music/actions/runs/40134256386) **SUCCESS** (TypeScript/Build/Functions TS/Worker dry-run/all targeted). app492 eight pre-mutation markers + eight Worker/Media CLI partial failure and rollback mocks PASS; app493 five actual extracted Firebase Hosting rollback Bash mock scenarios PASS; exact old version/index rollback and no-rebuild guards PASS.
- **Correction summary:** Worker and Media activation pre-mark possible partial CLI mutation, explicitly restore old active 100% (Explore also Cron) after any failed CLI and report manual HOLD on unverified recovery. Controller marks TEST/PRODUCTION Worker, Media, Hosting, branch mutation attempts before external commands, and partial GitHub TEST_VERIFIED release/tag creation before publish. It checks/removes orphan release/tag; Hosting rollback clones exact preceding Firebase Hosting version and verifies its actual live version/index hash with bounded retries. Any failed fallback remains a FAIL.
- **Release safety:** PR #469 UNMERGED, independent Work audit **NOT PERFORMED**; final head fixed for audit, [PR audit request](https://github.com/andrawing1212/soridraw-music/pull/469#issuecomment-6389767787) is only a request, not PASS. Real failover to previous Hosting version in production-like conditions NOT tested, client device/old cache unverified. Main default controller `github.workflow_sha` is older than preview engine; prior to TEST must prove safe dispatch with `ref=preview` and exact controller identity, not run default old main definition. Separate release-system read-only live audit and TEST promotion authorization still needed.
- **No runtime mutation:** PREVIEW Hosting/Worker not deployed by this correction, no TEST/PRODUCTION deploy, D1/R2/Firestore/Firebase Functions/Rules/user original writes/migration/cache repair, no Reader or Writer-shadow flags enabled. #203 canonical/PREVIEW/TEST/PROD 13/13/12/12 with TEST/PROD legacy writers and old in-flight proof HOLD; PREVIEW Writer live v2960d485... remains as tested. PRODUCTION protected.
---

## CURRENT — 사용자 확정 통합 TEST 릴리스 순서 / 배포엔진 선행 (2026-10-25 KST)
- **사용자 지시 2026-10-25 KST:** "순서대로 진행해. 잘 기억해두고 진행해." 앞서 확정된 범위는 **밀려 있는 PREVIEW 완료 UI·기능 전체를 하나의 동일 릴리스로 TEST에 승격**하는 것. Explore Writer만 따로 TEST 배포하고 완료라고 하지 말 것. 아직 미검증·미병합·비활성 기능은 완료품으로 포함했다고 주장하지 않는다.
- **작업 고정 순서:** (1) 배포엔진 위험 수정/회귀검사 및 별도 최종 SHA 독립 감사 → (2) PREVIEW 기능/화면/Worker/Media/Functions/Rules/환경변수 전수 목록과 미완료 구분, 전체 릴리스 검증 → (3) 고정된 PREVIEW SHA의 TEST+PRODUCTION 계약·캐시·아티팩트 사전검사, read-only 배포엔진 preflight → (4) 명시적 **테스트배포 요청**에 따라 동일 완성 버전 **전체** TEST 배포 → (5) TEST 실제 PC·모바일/로그인/원본데이터/동기화/비용/과거 PRODUCTION 캐시 업그레이드 검증 및 `TEST_VERIFIED` 동결 → (6) **명확한 별도 정식배포 승인 후** 완전히 동일한 검증 아티팩트 PRODUCTION 승격. 각 FAIL은 즉시 STOP; 사용자 원본 데이터 복제/삭제/백필 금지. 공유 Reader v466은 별도 Writer 3환경 호환/구형 요청 완전 종료 증거/파생 캐시 일치/감사/승인이 있기 전 OFF.
- **실제 배포엔진 P1 발견:** `.deploy/release-worker-runtime.mjs`, `.deploy/release-media-worker-runtime.mjs` 두 활성화 경로는 `wrangler versions deploy` **반환 성공 후에만** `deployed=true`를 기록한다. 원격 변경 뒤 CLI 비정상 종료 시 자체 rollback 건너뜀. `.github/workflows/soridraw-release-promotion.yml` 역시 Worker/Media/Hosting/branch 조치 **성공 후** `*-mutated=true`를 기록하여 외부 명령 부분 성공일 때 외부 rollback까지 건너뛸 수 있었음. 이는 소스 검사로 판명된 잠재적 복구 취약점이며 실제 사고 발생 증명은 아님.
- **app492 SOURCE-ONLY FIX CANDIDATE:** Draft [PR #469](https://github.com/andrawing1212/soridraw-music/pull/469) `fix/app492-release-controller-partial-failure-guard` (기준 `preview` `4961f0bdb4ec1e5738534a2347d01cd604a5956b`). 2 Worker runtimes 변경 시도 사전 표시 + 실제 기존 버전/cron 복구 증명 또는 FAIL/HOLD; 릴리스 컨트롤러의 TEST/PRODUCTION 8 mutation 마커 사전 기록; 사전검사+독립 fault-injection 경로 추가. **PR DRAFT / CI·감사 미확정 / preview 코드 미병합 / LIVE 배포 없음.** TEST/PRODUCTION 원본·Hosting·Worker·Functions/Rules 미변경.
- **남은 별도 P1 검토:** GitHub 기본 `main`에서 구동되는 Release Controller `github.workflow_sha`와 최신 `preview` 소스의 엔진 버전 선택 차이, 이전 Firebase Hosting 재빌드 방식 rollback의 정확성 및 부분 실패 확인, TEST/PRODUCTION 실제 runtime/config 차이, 기존 PROD 로컬/PWA 캐시. 현재 `main` SHA `b13360df1bab52e2d3b746ea47dc4e3718eef85c`; PREVIEW `4961f0bd...`와 diverged. **Release Engine 전체 PASS 아님; 테스트배포 금지.**
- **추천곡 현황:** 공유 canonical/PREVIEW/TEST/PRODUCTION `13/13/12/12`; PREVIEW Writer `2960d485-fe66-4136-9f84-41ce3e0d4b58` 실서버 PASS. TEST/PRODUCTION 구형 Writer 남음, Read/shared 3 flags OFF; old in-flight 종료 불증명. 전체 TEST 승격을 이유로 공유 reader나 손상된 cache를 강제 켜거나 덮어쓰지 말 것.
---

## CURRENT — #203 app491 PREVIEW live Writer verified; TEST/PRODUCTION remain HOLD (2026-10-25 KST)
- **New read-only after-deployment evidence:** GitHub Actions #40127800218 live Cloudflare audit, commit `82fe59ffef985220c81a9133012c2c114807158c`, overall **FAIL on intended cross-environment readiness**. PREVIEW deployed active 100% Worker `2960d485-fe66-4136-9f84-41ce3e0d4b58` is verified against its actual downloaded 2,412,226-byte bundled source: `APP490_ACTUAL_PREVIEW_WORKER_STRICT_WRITER_ROUTE=PASS`, `APP489_ACTIVE_PREVIEW_WRITER_100_PERCENT_AND_MODULE_ROUTES=PASS`. Real PREVIEW bindings plus all curated shadow/shared reader/all-writers-ready flags OFF, Workers.dev revision GET and real hosted Firebase guest PREVIEW PC 1280x800 + mobile-size 390x844 Chromium runtime API selection PASS (observed 1 each). This is automated browser route verification, NOT personal signed-in UI/state/device testing.
- **Exact recurring curated parity:** shared canonical=13 / PREVIEW v307=13 PASS exact IDs/order; TEST v307=12 and PRODUCTION v307=12 both FAIL, missing 1 relative to canonical and order DRIFT. `P0_CURATED_THREE_ENV_PARITY=FAIL`, no reconciliation performed. TEST real browser selected Worker GET origin PASS, but TEST Worker source is missing compatible v466 writer route (`TEST_WRITER_ROUTE_MISSING_477`); full writer readiness HOLD before PRODUCTION is evaluated. TEST/PROD live Worker unchanged. Old in-flight Writer drain proof still unavailable; no reader flags changed.
- **Important app489 audit false-fail corrected:** Previous live read-only run #40127280042 also FAIL because app477 verifier looked for source-quote literal `segments307[1] === 'curation'`, while Wrangler's actual Worker bundle uses semantically identical `segments307[1] === "curation"`. Downloaded active source artifact #12573163875 and negative checks confirmed all other routes/guard cues present; no product Worker mutation needed. app490 fixes source-only quote-insensitive *strict comparison* regex and adds captured live module regression guard; PR #467 exact head `54db4b79e671f654810f731cd38c54de5adcac5a` CI #40127639187 PASS merged preview `82fe59ffef985220c81a9133012c2c114807158c`. app489 PR #466 merged `6f29216299688fd6f1b40d96c0b84ca31664fb27`, source CI #40126957158 PASS.
- **No new runtime deployment beyond app488:** current PREVIEW Worker version unchanged; Cloudflare user writes 0, no R2 repairs, no Firebase Hosting/Functions/Rules, migration, TEST/main/PRODUCTION Worker deploy or release flag ON. app489/490 GET-only run does bounded SELECT/real public GET and intercepts app runtime curated API, does not write canonical user data. Actual total Cloudflare billing and physical signed-in PC↔mobile UI still NOT VERIFIED.
- **Next only:** preserve verified PREVIEW 100% active Writer with reader OFF; prepare compatibility and independent audit for TEST Worker Writer-first stage **without deploying TEST** until user's explicit TEST promotion instruction. PRODUCTION requires separate explicit approval. Do not enable shared v466 Reader or modify 13/13/12/12 derived caches before all active Writers compatible and independently verified old-flight drain/approved reconciliation. Stage416 remains 1/4·25% OFF; historical speed 5/5·100% not remeasured; #203 A prepared, B PREVIEW 1 of 3 Writer deployments done, C/D HOLD.
---

## CURRENT — #203 app488 PREVIEW Writer-only live deployed; Reader OFF / parity HOLD (2026-10-25 KST)
- **PREVIEW Writer-only deployment SUCCESS:** [GitHub Actions run #40124096807](https://github.com/andrawing1212/soridraw-music/actions/runs/40124096807), one-use owner-authorized trigger-only PR #464 merged preview as `f1cc3206b92dcfb7f37a0f8a0e6a86119667d98a`. Audited exact Worker product `5bf84dee4c9db7f0ce8296a57781be9161d8e59f` selected; integrated source-only PR #463 HEAD `3b408a38262804111140bc8b950a82e947342742` merged preview as `00282576a849f2eaaa60b3d668589888e57ea1d3`. PR/merge quality CI #40122179358 / #40123681550 / #40123820338 SUCCESS. app487 strict modern legacy-command verifier pinned and actual release-stage PASS.
- **Live PREVIEW Worker version:** before `86470d9a-0051-47e7-8ced-f319913f5b58`; after **`2960d485-fe66-4136-9f84-41ce3e0d4b58`**, real Worker deployed, 100% active observed in release smoke. Real remote PREVIEW/TEST/PRODUCTION curation 3 flags OFF and bindings PASS before and after upload; PREVIEW Cron empty/unchanged PASS; queue 035+069 both zero immediately pre-upload PASS. Source approval one-use PR/head/owner comment PASS. TEST Worker `ddd2255a-75cc-4db9-8905-b47338558cb0` and PRODUCTION Worker `af81502a-298d-4ec6-bc2a-0c529d6dc29e` confirmed unchanged.
- **Real PREVIEW Worker smoke PASS:** curated v307 13 items first and warm; warm curated D1 R0/W0 Edge. R2-only latest/popular Feed, profile tracks/signal, genre, search, 192 liked-card route D1 R0/W0; unauthorized batch/likes-revision 401; Stage416 unsigned route 403; HEAD-only warm revision R0/W0. No Firebase Hosting/Functions/Rules deployment, schema migration, shared original user-data writes, queue draining, repair of TEST/PRODUCTION derived caches, or Reader flag activation. Cost: smoke warm D1 R0/W0 proven; actual account-level D1/R2/DO charge totals and PC/mobile physical effects **NOT MEASURED**.
- **Still HOLD:** Reader/shared v466 OFF, shadow OFF, all-writers-ready OFF; old TEST/PRODUCTION Writers still present and old in-flight writer retirement not proven. Last checked canonical/PREVIEW/TEST/PRODUCTION curated **13/13/12/12**, not yet 13/13/13/13. Direct browser `preview.soridraw.com` headless PC/mobile warm/cold parity and full cross-environment recommendations **NOT VERIFIED** by this deployment; the live smoke used the PREVIEW Worker route with PREVIEW Origin. Music Note issue #237 and cost work remain next-after-#203, not claimed repaired.
- **Audit distinction:** Prior dedicated WORK old integrated `2aebe85...` was FAIL due stale app427 verifier. app487 delta fixed with exact staged CI and developer source review; **separate new-SHA WORK audit was NOT performed**. This must remain explicit in release history; do not record independent WORK PASS. User authorized PREVIEW direct verification/deploy, not TEST/PRODUCTION promotion.
- **Next one task:** Read-only live active PREVIEW Writer route/module and post-deploy flags/binding audit + browser PC/mobile test; then plan approved TEST compatible Writer-first release with Reader OFF and independent old-flight drain proof. No new shared reader, canonical cache repair, or TEST/PRODUCTION until their separate approvals. Stage416 1/4·25% OFF; historical speed 5/5·100% previous reference only; #203 A/B/C/D rollout A source prepared, B one of three Writers deployed (not B complete), C/D not started.
---

## CURRENT — #203 app487 app486 release-verifier P1 correction staged; independent audit HOLD (2026-10-25 KST)
- Dedicated Work found **P1 release STOP** on integrated PR #463 SHA `2aebe85c5721dc9a5f33526c0d7bf60a5431a365`: app434 pinned app427 verifier expected an unmarked canonical `userInput:''` to suppress genuine legacy `requestPayload` command; app459+ current `src/lib/musicNoteNextSongRecipe.ts` correctly treats historical unmarked blank as an auto-default and preserves the stored real command. This is a stale verifier contract, not proof the modern recipe behavior is wrong.
- app487 source-only candidate on existing Draft PR #463 branch `prep/app486-writer-infra-integration`: update **only** `scripts/verify-427-legacy-next-song-parity.mjs` fixtures to check legacy blank→real command and proven `manualCommandCleared:true`→blank, and `.github/workflows/cloudflare-explore-preview-release.yml` to pin new audited-size verifier from `github.workflow_sha` before product checkout and overlay verifier only after verifying historical app427 blob. Preserve immutable app481 8/8 product blobs and exact audited app481 target. New verifier Git blob `8e2e69b2afec1977dc6d31ed33d554a99f9dc023`; historical app427 blob `7c80e7e52d92e0ac81f102b6ceae75d42a3b2eaf`.
- Current candidate changes are **UNVERIFIED** until final fixed SHA CI, release-stage offline dry-run and separate Work independent audit; old Work FAIL on `2aebe85` is not superseded by a self-claim. PR remains DRAFT/unmerged. **No live workflow dispatch, .deploy trigger, Worker/Hosting/Functions deploy, remote flags, D1/R2 writes, data changes, TEST/main or PRODUCTION.** PREVIEW current HEAD remains `fb99c777225aed60bea0d0fe1b6039401ab019ef`; live curated canonical/PREVIEW/TEST/PRODUCTION last 13/13/12/12 FAIL; reader OFF; writer compatibility and old in-flight drain remain HOLD.
- Next: offline verify exact checkout/historical pin/release-era test against app481 source, TypeScript/Build/targeted guard CI and Work fixed-SHA audit. Separate owner-approved PREVIEW-only trigger only after PASS. Stage416 1/4·25% OFF; historical app speed 5/5·100% not remeasured; #203 four-stage rollout 0/4.
---

## CURRENT — #203 app486 full PREVIEW Writer+release preflight candidate (2026-10-25 KST)
- Baseline protected `preview` commit `fb99c777225aed60bea0d0fe1b6039401ab019ef`; integration Draft PR #463 `prep/app486-writer-infra-integration`. Integrates previously independent PASS product PR #461 fixed `5bf84dee4c9db7f0ce8296a57781be9161d8e59f` (all eight audited Worker/runtime/test blobs **identical**) plus independently PASS release infrastructure PR #462 fixed `7217b3742aa604dffd69f605d1d5b6d684b4243b`. Neither source PR has been merged or deployed. The two branches overlap in existing CI and docs, now reconciled into one preview preflight tree.
- Combined quality CI tests v466/467/468/469 Writer CAS/repair, app477/478/480 live-readiness source barriers and app482–485 release safeguards; Wrangler PREVIEW **--dry-run** only. Important newly found integration deadlock: app482 self-test rejected the current .deploy trigger simply because it was not old app434; once a valid app481 trigger was eventually submitted the release would abort before approval verification. app486 replaces that **self-test-only** assertion with an offline synthetic obsolete-product fixture; actual release trigger verification with PR owner approved final HEAD SHA and one-use push persists unchanged.
- Current app486 CI and Work independent integrated audit **PENDING**. No .deploy trigger updates, PR merge, Cloudflare/Firebase/Functions deploy, user data/R2 writes, schema migration, live flags or cache repair. New Reader and Writer-ready flags remain OFF. Old Worker in-flight retirement HOLD and canonical/PREVIEW/TEST/PROD 13/13/12/12 mismatch remain FAIL. No TEST/PRODUCTION promotion. PREVIEW Worker deployment requires fresh explicit user approval only after integrated preflight and separate Work audit.

---

## CURRENT — #203 app484 release-entry repair (2026-10-25 KST)
- Existing dedicated 감사방 app483 SHA `bfd6524fa2e5c2ea9573ad5f8554a67ab02ddd04` FAIL: manual `workflow_dispatch` unavailable without default `main` registration; partial Wrangler CLI failure may have changed live Worker before flagging `deployed=1`.
- app484 PR #462 Draft: PREVIEW-only `push` of `.deploy/preview-worker-release.trigger` from *separately authorized trigger-only PR*. GitHub owner `andrawing1212` must leave exact `APPROVE_APP481_PREVIEW_WRITER_ONLY_HEAD=<release-PR-head-sha>` issue comment before merge. GET-only API verifies one matching merged PR with same PR/head and merge SHA, trigger-only PR/commit files, owner approval, current preview SHA, first and unique push run; otherwise FAIL/HOLD. This avoids touching default `main` and static trigger text is not authorization.
- Deploy CLI failure after upload begins now triggers remote active-version check and rollback verification if needed. Preserves cron post-check and queue035/069 zero. Does NOT prove in-flight jobs or edge propagation. app481 product PR #461 fixed SHA `5bf84dee4c9db7f0ce8296a57781be9161d8e59f` unchanged. Current 13/13/12/12, old Writer retirement HOLD. No merge/trigger, deployment, flags, D1/R2 or TEST/PRODUCTION changes. Source CI and separate 감사방 required for release.

---

## CURRENT — #203 app483 app482 감사 FAIL 보완 (2026-10-25 KST)
- Separate dedicated 감사방 source audit for app482 PR #462 fixed SHA `8d4eaafc936fa32ef30ff355f4b50e7fc5d0538d` **FAIL 3**: static trigger approval reusable, postdeploy actual Cloudflare cron unverified, attempted old Writer rollback not proven. No merge or deploy.
- app483 isolated infra PR #462 repair: **manual GitHub workflow_dispatch only** from `preview`, owner `andrawing1212` action and explicit typed current HEAD SHA/phrase, `GITHUB_RUN_ATTEMPT=1`, GET-only Actions list exactly one unique approved dispatch run for the current SHA; matching trigger text alone is NOT approval and repeated run/reused HEAD HOLDS. Frozen product app481 SHA `5bf84dee4c9db7f0ce8296a57781be9161d8e59f` unchanged. User must initiate actual deployment separately; this implementation/CI is NOT authorization.
- Strict Cloudflare live cron response rechecked **after deployment**, earlier predeploy and snapshot safety remain. On failure rollback command must succeed and GET-only deployment version report old exact active 100% before declaring rollback verified; otherwise operator HOLD. Both known shared D1 like batch queues `035` and `069` require zero before Writer upload. Other in-flight Durable Object/background tasks **not proven zero**, and queues can change between check/deploy; do not claim universal drain.
- Product PR #461 and app475 PR #454 untouched, PREVIEW protected branch unchanged; no trigger edit, Cloudflare/Firebase/Functions changes, shared user data writes, cache repair or deploy. Code CI + separate 감사방 exact final SHA **PENDING**. Old Writer in-flight drain and 13/13/12/12 parity remain HOLD.

---

## CURRENT — #203 app482 PREVIEW Writer deployment barrier source-only candidate (2026-10-24 KST)
- app481 product candidate PR #461 fixed `5bf84dee4c9db7f0ce8296a57781be9161d8e59f`, separate **감사방** source PASS, quality CI #40098729457 PASS. Remains DRAFT/unmerged and **undeployed**. Current `preview` baseline `fb99c777225aed60bea0d0fe1b6039401ab019ef`. Original app475 PR #454 SHA `ef3a5abe272d7a5e81c6743ec0c6d8f8846ae82d` unchanged.
- app482 release-infra branch `infra/app482-preview-writer-release-barrier` is **separate from product**: protects existing `.github/workflows/cloudflare-explore-preview-release.yml` with trusted `github.workflow_sha` gate, required future explicit `curated_writer_only_481=true` and audited product SHA, fails closed on missing/duplicate trigger controls and any one-time like R2 repair flags, live **3 environments all curated flags OFF**, PREVIEW D1/R2/RATE_DB/DO bindings, 100% active version, no PREVIEW cron, **D1 like pending069 exactly zero** at deploy. No old temporary cron or like queue auto-drain for Writer-only release; restore old Worker only after live shared Reader OFF recheck. Negative fixtures in `scripts/verify-482-preview-writer-release-gate.mjs` are wired into existing CI. This is a predeployment control, **not an approval, deployment, or remote live success**.
- **STOP**: current `.deploy/preview-worker-release.trigger` still points to legacy app434 `8eb3264f1c7abaf36a59026248a61c6700e3b9a0`. Do NOT edit trigger yet. app482 requires separately approved trigger with exact app481 SHA and explicit `repair_shared_like_snapshot_156=false` and `repair_shared_like_snapshot_191=false`; no automatic test/prod. Current canonical/PREVIEW/TEST/PRODUCTION 13/13/12/12, PREVIEW flags OFF, current live PREVIEW Writer v466 incompatible, old in-flight completion proof HOLD. No deployment, new v466 reader ON or data repair. app482 infra CI and independent **감사방** review must PASS before merging infrastructure to protected preview; product app481 is a separate future step.

---

## CURRENT — #203 app480 audit PASS / live Worker readiness HOLD (2026-10-24 KST)
- Independent dedicated 감사방 source PASS on PR #459 fixed SHA `a586e4e940ed3cb91a25ecda054258b8e0807331`, quality CI #40064416623 PASS. Source-only PR #459 merged into preview as `8ad53be2e860bb0d1deec77f2d0dbdaf33872193`; follow-up preview push CI #40097597593 PASS. Product candidate app475 PR #454 remains DRAFT SHA `ef3a5abe272d7a5e81c6743ec0c6d8f8846ae82d`, unmerged/undeployed.
- Read-only live workflow #40097597597 overall **FAIL/HOLD (correct release stop)**. Shared canonical D1=13 (fingerprint 2d75e6737537e5), PREVIEW v307=13 matching, TEST v307=12 and PRODUCTION v307=12, each missing one and order DRIFT. Nothing restored or migrated.
- PREVIEW real Firebase-hosted browser chosen curated **GET** Worker endpoint PASS, `PREVIEW_RUNTIME_SELECTED_API=PASS observed=1`. Actual PREVIEW Worker version `86470d9a-0051-47e7-8ced-f319913f5b58` lacks verified new writer route: `APP477_WRITER_READINESS=HOLD reason=PREVIEW_WRITER_ROUTE_MISSING_477`. PREVIEW live shared D1/R2/isolated cache/DO bindings PASS; its three rollout variables remain OFF.
- TEST and PRODUCTION active Worker source/version/bindings and browser GET routing **NOT VERIFIED by this run**: fail-fast at PREVIEW, do not infer PASS. Independent old in-flight Writer drain certification still HOLD. No app, Worker, Functions or Hosting deployment; shared original data read-only; canonical writes 0.
- No TEST/PRODUCTION promotion; no new shared reader enablement; no derived cache reconciliation before all Writers replaced/retired and approved. Next: preserve product app475 SHA; separately preflight PREVIEW writer-only stage with reader OFF; any deployment requires explicit approval. 13/13/13/13 & PC/mobile parity not achieved.

---

## CURRENT — #203 app477 active Writer gate source candidate (2026-10-24 KST)

- app479 after separate 감사방 app478 FAIL (one remaining frontend selection gap): deployed Firebase guest app is now launched in a real headless browser; actual /v1/curated-revision or /v1/curated request origin is intercepted (no Worker D1 call) and compared to the correct PREVIEW/TEST/PRODUCTION Worker. An embedded URL literal alone cannot PASS; missing requests, mismatched VITE_EXPLORE_API_BASE selection, or blocked browser are HOLD/FAIL. Offline override negative regression added. PR #459 stays DRAFT; independent exact-SHA audit, real Cloudflare/browser probe and old in-flight retirement are NOT yet PASS. No app475, server, user-data or flag changes.

- app478 follow-up to 감사방 FAIL PR #459 SHA c1f0cc9e03a3624c1d6ebae7363f95539414cad9: enforce explicit isolated EXPLORE_CACHE on all three Workers, verify Firebase real origin deployed bundle and Cloudflare zone routes/custom domain ownership, add deterministic late old D1 writer/member/visibility/CAS/ACK/rollback fixtures. Existing PR #454 app475 exact SHA unchanged. Prior app477 audit FAIL remains until new fixed SHA independent re-audit. Current active runtime and 13/13/12/12 parity are still unverified/FAIL, all v466 reader/ready flags must stay OFF. No deployment, migration or user data writes.


- Candidate branch: audit/app477-curated-active-writer-gate from preview bb2a784b827f668725b55acbb5a5bdb54b13ac9b. Scope: read-only verification script and existing CI/workflow; no app runtime modification.
- Product app475 PR #454 audited SHA ef3a5abe272d7a5e81c6743ec0c6d8f8846ae82d untouched, still DRAFT/unmerged/unreleased.
- app477 fail-closed checks all three live deployments 100% single version, active module route cues, bindings/flags, Workers.dev routes and public revision. Cloudflare GET only; no D1 query, R2 write, data migration or deployment.
- CRITICAL HOLD: Cloudflare 100% active version alone cannot prove old in-flight Worker requests have finished. The release gate intentionally cannot mark ready without independently verifiable drain evidence; a self-declared proof is not sufficient.
- Latest confirmed original/preview/test/prod = 13/13/12/12 FAIL (run 40035848324). Stage416 1/4 25%; historical speed 5/5 100%; #203 rollout A-D completed 0/4. Current app477 source PR/CI and live audit still pending.
- Next: PR CI and independent audit at exact SHA. No TEST/PRODUCTION promotion, reader ON, shared data modification or Cloudflare deploy.

---
## CURRENT — #203 mixed-writer retirement design locked (2026-10-24 KST)

- **New exact release gate:** `DOCS/CURATED_203_MIXED_WRITER_ROLLOUT.md`. Writer first on each environment, reader OFF; three active Writer versions/routes + old in-flight completion attestation; bounded canonical vs shared v466 and three legacy v307 R2 reconciliation; only then separate reader activation. No data original copy/delete/backfill. If old in-flight drain proof unavailable, STOP.
- This documentation **does not deploy app475** or enable any Cloudflare flags. Product PR #454 exact audited SHA `ef3a5abe272d7a5e81c6743ec0c6d8f8846ae82d` remains DRAFT/unmerged. Last measured shared D1/PREVIEW/TEST/PRODUCTION **13/13/12/12**, three PREVIEW flags real ABSENT_OFF. TEST/PRODUCTION still old Writer. #237 and costs deferred.
- **Next one Codex High task** (source-only): read-only active Worker v466 compatibility attestation with fail-closed gates + deterministic legacy-last-writer/rollback regression. Do not deploy. Independent Work exact-SHA audit after implementation.

---

## CURRENT — #203 PREVIEW live curation flags OFF confirmed; 13/13/12/12 remains FAIL (2026-10-24 KST)

- **Read-only Cloudflare result:** [run #40035848324](https://github.com/andrawing1212/soridraw-music/actions/runs/40035848324), GitHub preview diagnostic PR #455 merged to `0c7e18de014e83ab9085bb0c5f31e1d7a5b6ffb6`. Actual PREVIEW live `SORIDRAW_CURATED_WRITER_SHADOW471=ABSENT_OFF`, `SORIDRAW_CURATED_SHARED_V466=ABSENT_OFF`, `SORIDRAW_CURATED_ALL_WRITERS_READY466=ABSENT_OFF` all **PASS**; real shared DB, isolated rate DB, two scoped R2 buckets and existing Durable Object binding **PASS**. PREVIEW active Worker version `86470d9a-0051-47e7-8ced-f319913f5b58` unchanged. No Worker/Hosting/Functions deploy or original shared data write.
- **Same live audit intentionally overall FAIL for real display drift:** canonical **13** / PREVIEW **13** correct / TEST **12** missing one / PRODUCTION **12** missing one. Existing parity is not repaired by flags-off confirmation.
- **Product candidate separate:** PR #454 DRAFT `ef3a5abe272d7a5e81c6743ec0c6d8f8846ae82d` unmerged/unreleased; CI #40019525140 PASS; user-supplied Work Medium PASS **only prior P1×2/P2×1 injected source cases**, not live cross-origin/browser. Current PREVIEW branch changed only for read-only audit workflow, not product app475. TEST/PRODUCTION old writer source and bindings read-only #38198040888 PASS but no v466 writer; **never enable new shared reader until all writers replaced and actual mixed-mode/cross-origin parity verified.** Flags stay OFF.
- **Next one task:** source-level old TEST/PRODUCTION writer retirement/activation barrier design and full compatibility gate for #203. No merge/deploy/reader activation without complete audit. Only after #203 proceed to Music Note #237, then deferred cost work.

---

## CURRENT — user priority restored: finish cross-environment synchronization before cost work (2026-10-23 KST)

- **Director instruction:** STOP additional 1k/10k cost work until existing synchronization problems are solved sequentially. First complete curated SORIDRAW recommendation parity #203/app466; only then Music Note saved-membership mismatch #237. Do not begin both fixes simultaneously. PREVIEW admin-only, TEST small beta cohort, PRODUCTION regular users + dual-active beta remain the operating model.
- **Exact source review performed at draft PR #447** `d5f3d132c5d0ccbabb52d95a99de55404b4f33fd` and [PR review #5630448326](https://github.com/andrawing1212/soridraw-music/pull/447): **release FAIL** despite targeted GitHub CI PASS. The review is a source-level blocker assessment, **not independent Work full audit or production proof**.
- **P0 compatibility defect:** app377 TEST/PRODUCTION old Worker writes shared D1 curation/publication but not new v466 shared R2 snapshot; current v466 revision/read path trusts the R2 revision and can remain stale indefinitely after an old-only mutation. One newer writer's post-CAS D1 read does not solve mutations occurring later. Need a safe mixed-runtime rollout/writer-fence without full warm-entry D1 scan.
- **P1 current-writer repair defect:** after a successful canonical publication/visibility change, `syncCuratedPublicationResults307` may fail its derived R2 update; the outer `catch` only logs and returns canonical success without durable retry/proof. The shared snapshot may stay stale without a new mutation. Add deterministic failure→eventual-bounded-repair regression and change-only recovery; do not roll back confirmed originals or add idle polling.
- **Actual runtime baseline remains FAIL:** canonical 13 / PREVIEW 13 / TEST 12 / PRODUCTION 12 (last live run). app466 flag OFF, PR #447 DRAFT/unmerged, app465 accepted UI frozen. Music Note #237 is the **next separate** source-of-truth task only after curation remediation. TEST/PRODUCTION not approved, no shared original writes or deployment in this read-only audit.
- **Next one execution:** implement safe compatibility fence and publication repair in **PREVIEW source candidate** with exact reproducible tests and protected TypeScript/Build/Worker dry-run; fix any PR branch conflict against current preview. Then independent Work exact-SHA PASS and guarded PREVIEW verification. TEST/PRODUCTION promotions require explicit user approval.

---

## CURRENT — 1k/10k cost sensitivity run / read-only live metering pending (2026-10-23 KST)

- Added `DOCS/COST_ACCEPTANCE_1K_10K_2026_10_23.md` plus pure no-network `scripts/verify-1k-10k-cost-scenarios.mjs` on audit branch. This is **scenario arithmetic, not real monthly billing**; PREVIEW admin-only, TEST invited beta, PRODUCTION general users + beta concurrent TEST origin correctly separated.
- Assumed 20% DAU / 2 daily production visits: 1k => 12,000 prod sessions/month; 10k => 120,000; 10 beta users add just 600 TEST sessions/month, 2 admins add 120 PREVIEW sessions/month. Example Worker/R2/RTDB fanout operations are hypothetical, not measured. Exact model and formulas in cost guide.
- Historical private RTDB monitoring baseline exists but does not provide per-feature/public-like fanout or current user denominator; actual all-account D1/Workers/R2/DO/Firestore/RTDB/Functions/Hosting usage and current invoice **UNMEASURED**. Next safe action is read-only usage collection with existing D1 and private RTDB scripts, no escalation/writes.
- Critical P0 release gates unchanged: app466 PR #447 DRAFT flag OFF and independent audit pending; curated D1 13/PREVIEW 13/TEST 12/PRODUCTION 12; Music Note #237 sampled canonical parity unverified. This audit includes no user-data or deployment changes.

---

## CURRENT — 1k–10k cost standard / PREVIEW admin-only / beta TEST+PRODUCTION (director, 2026-10-23 KST)

- **Current operating distribution (supersedes older history below):** PREVIEW (preview.soridraw.com) is exclusively for **administrators**, with **no beta testers**. TEST (test.soridraw.com) is used by administrators plus a **small invited beta user group**. PRODUCTION (soridraw.com) serves the majority of users; the **same beta tester may actively use TEST and PRODUCTION simultaneously**. Do not assume that all users or all three origins are active after each edit.
- **Current cost acceptance scale (superseded by director decision 2026-11-12 KST):** realistic **1,000-user operation only** is the current product and monthly-cost acceptance target. 10,000/100,000-user load or financial QA is not mandatory and 100k is no longer the current product goal. State actual active-user fractions, edits, visits, and warm/cold cache assumptions; preserve Local First, changed-item-only, accuracy and user-data safety without adding large-scale infrastructure by default. This replaces the prior 2026-10-23 1k–10k scenario requirement; other established functional contracts remain unchanged.
- **Beta TEST→PRODUCTION canonical continuity:** with the same verified Firebase Auth UID, settled originals (Recent songs, Music Note/favorites/notes/folders, Library/playlists, publication/public profile, Explore likes/follows, songs/counts and media) must appear in TEST and PRODUCTION consistently, including simultaneous sessions, old PRODUCTION warm cache, cold sign-in and PC↔mobile. PREVIEW is used only for administrator development QA; do **not** include a beta PREVIEW→PRODUCTION journey. Never merge unknown/anonymous UIDs or copy/migrate/overwrite canonical user data during code promotion.
- **Shared original / isolated implementation:** the three apps intentionally share the same account/canonical user originals; Hosting, compatible Worker/Functions code and per-environment Edge/R2 **derived** caches can differ. TEST/PRODUCTION beta edits are real shared account changes. Release promotes code, not cloned user records. Where Cloudflare R2 stores an actual canonical object, preserve the established canonical binding and do not misclassify it as an expendable environment cache.
- **Cost invariant:** three deployed environments must not cause 3× Firestore/D1 canonical writes or speculative fan-out. Only truly active administrators use PREVIEW. Active beta sessions on TEST and PRODUCTION may make their own bounded origin-local revision/GET/cache requests, but one logical song save/like/publication must not be duplicated across origins as canonical mutations. No idle-origin per-user polling, account-wide refetch, cache purge, or app-update-driven data re-read. For unchanged warm revisits, original DB reads/writes 0 remains the target.
- **Measurement and QA gate:** model actual Firestore reads/writes, Cloudflare D1 billed rows, Workers requests, R2 HEAD/GET/PUT and any Durable Objects usage, with 1k/10k users, normal production-only users, a minimal TEST beta cohort and genuinely concurrent TEST+PRODUCTION beta sessions. Check old warm+new cold browser, PC/mobile, same song IDs/state controls and pending +30s favorite, +60s Music Note and +150s Recent durable settlement. Do not invent numeric cost results before request traffic and service metering are verified.
- **Known open P0 blockers:** app466 PR #447 DRAFT flag OFF; source CI PASS but independent Work PASS and safe app377 mixed-Worker rollout fence missing. Curated canonical D1=13 / PREVIEW=13 / TEST=12 / PRODUCTION=12. Music Note #237 per-UID canonical sampled verification incomplete. **No claim of TEST↔PRODUCTION live parity until actually checked.**
- **No release/data action authorized:** documentation only; no app code, branch promotion, Worker/Hosting/Functions deployment, shared data changes, bulk backfill, migration or activation of the shared v466 R2 candidate.

---

## CURRENT — P0 actual curated 13/12/12 CONFIRMED twice; audit source archival restored (2026-10-23 KST)

- **GitHub repeat read-only run:** [#39861568822](https://github.com/andrawing1212/soridraw-music/actions/runs/39861568822), after [audit PR #445](https://github.com/andrawing1212/soridraw-music/pull/445) merged `d0fe1c02bdde9fbf356bb6bf838d129fed2d087d`. Canonical D1=**13 active public promoted songs**; PREVIEW=**13 exact IDs+order PASS**; TEST=**12 missing1 FAIL**; PRODUCTION=**12 missing1 FAIL**. Same fingerprints as initial [#39860820744](https://github.com/andrawing1212/soridraw-music/actions/runs/39860820744), confirming stable operational drift instead of a single race-window observation. All public sources report `R2-CURATED-307` and carry distinct revision fingerprints.
- **Diagnostic tool operational gate:** `scripts/diagnose-p0-curated-three-env-readonly.mjs` syntax and self-test PASS; Cloudflare D1 SELECT only, no canonical writes, no Firebase IO, no Worker/Hosting deploy. Existing live PREVIEW Worker source capture **SUCCESS** and artifact upload SUCCESS (2,371,686 source bytes). Workflow terminal FAIL is **expected** parity failure and intentionally not suppressed.
- **Next engineering gate (not yet implemented):** same shared canonical D1 across environments does not ensure equal R2-derived recommendations. Fix origin-independent small revision/proof and concurrency-safe bounded changed-item R2 updates **in PREVIEW** with deterministic tests, backward compatibility with app377, and independent Work audit. Never directly overwrite TEST/PRODUCTION derived objects to conceal missing proof. Approval for TEST/PRODUCTION promotion remains absent.
- **Music Note remains separate P0** (Issue #237): need authenticated UID + exact saved-song sample canonical Firestore and shared Catalog revision compare. Do not infer original missing or copy PREVIEW local state. No all-user scan, cache wipe, bulk re-save.
- **Frozen environments:** PREVIEW source app465 + audit scripts; TEST app377, PRODUCTION app377 unchanged. Stage416 OFF. User-approved tablet UI unchanged. Shared original user data unchanged.

---

## CURRENT — P0 recommended-track THREE LIVE ENVIRONMENTS confirmed mismatch (2026-10-23 KST)

- **Physical data verification now completed for public curated top20:** [GitHub Actions run 39860820744](https://github.com/andrawing1212/soridraw-music/actions/runs/39860820744) from `preview` commit `f4f155fc63e5cfe75c9324ba5d32000597c8a8dd`, source PR #444. The bounded read-only D1 SELECT checked 13 active `soridraw` curated membership rows / 13 public/published tracks; PREVIEW `/v1/curated?collection=soridraw&limit=20` returned 13 same track IDs **in exact canonical order**, PASS. TEST 12 and PRODUCTION 12, **each missing exactly one canonical promoted track** (extra 0) and ordered list differs. TEST/PRODUCTION track ID fingerprint is identically `95658bbb0d6ca0`; PREVIEW and canonical same `2d75e6737537e5`. All three returned `R2-CURATED-307` but different revision fingerprints. This is a **live operational confirmation** of unresolved [#203](https://github.com/andrawing1212/soridraw-music/issues/203) derived-cache cross-env authority drift, not merely speculative version difference.
- **Writes:** D1 canonical write 0, Firebase IO 0, R2 explicit PUT/delete 0, Worker/Hosting deploy 0; public GET/HEAD may warm ordinary Edge cache. The action ended **expected FAIL** because two environments are wrong. After FAIL, original Worker source archive step was unintentionally skipped by the new probe; the follow-on docs + audit workflow branch `audit/p0-curated-fail-keep-existing-source-audit` changes only failure handling to run the original archive first then preserve terminal FAIL. Do not misreport initial archived Worker source as completed.
- **Approved intended next work:** isolate #203 cross-env revision/fan-out and concurrency; do not overwrite derived TEST/PRODUCTION snapshots or promote code merely to make counts 13. Fix canonical/derived invalidation safety in PREVIEW and test simultaneous curations, then use explicit user approved staged promotion. Underlying runtime recommendation R2 may be older even when Firebase user originals are shared.
- **Separate Music Note P0:** per-song canonical favorite IDs for user's specific UID are **still unverified**. No permission to sweep user collections, guess account or use PREVIEW browser cache as canonical. Existing issue #237 remains open. Preserve possible unique local pending/outbox records; no force cache clears and no TEST/PRODUCTION promotions.
- **Status snapshot:** PREVIEW app465, TEST/PRODUCTION app377; README/user-corrected app465 tablet UI frozen; Stage416 OFF; shared data unchanged. This run's curated comparison counts PASS only for PREVIEW, not across environments; P0 overall remains FAIL.

---

## CURRENT — P0 curated 3-environment bounded live audit READY FOR PR CI (2026-10-23 KST)

- **Working source:** `audit/p0-curated-three-environment-readonly`, based on `preview` `b9f7b6d9aaa8658d32868bf805bd1f6870842f96` app465. User directed continuation of safe diagnostics through existing GitHub Actions instead of ineffective standalone Firebase plugin.
- **Added read-only diagnostic:** `scripts/diagnose-p0-curated-three-env-readonly.mjs` reads only shared canonical Cloudflare D1's active `curated_picks` top **40** rows joined to the corresponding public `tracks`, then top **20** public SORIDRAW recommendations and revision for each PREVIEW/TEST/PRODUCTION Worker. Compares **exact track ID membership and ordering**, reports only counts and hashes (no titles, raw IDs, Firebase user data, secret), and fails on divergence. Static SQL is parameterized SELECT only; D1 query REST uses HTTP POST transport (not a mutation statement). If an environment R2 revision is absent, it **stops before** its public body GET so it will not cause lazy R2 bootstrap. Ordinary Worker Edge GET/HEAD may warm an Edge cache; no D1/Firestore/Functions data writes or migrations are requested. Authenticated Cloudflare token supplied by existing GitHub secret, not in code.
- **Runner:** extend the **existing** `.github/workflows/cloudflare-explore-cache-live-source-readonly.yml` (no new workflow and no deployment trigger), which self-triggers once on workflow-file push to preview. Existing live PREVIEW Worker source archival remains unchanged. New steps check JS syntax, run synthetic self-test and perform live read comparison. A mismatching recommendation list is an expected **P0 FAIL**, not grounds to perform automated repair or promote releases.
- **Not yet verified:** actual live three public curated identities/revisions and canonical rows until PR checks and this audit push-run complete. No claim of same-user Music Note fix: sampling per-song Firestore requires a verified target UID and exact sample favorites IDs (unavailable in current tool context). Do not scan `favorites` collection or infer the correct original from one environment's cache.
- **Safety:** no existing app runtime, data structures, Worker/Functions code, Firebase Rules, release triggers, shared originals, main/TEST/production changed by this audit. Stage416 remains OFF. No deployment included. Next: independent PR review+CI, merge only the audit script/workflow/docs, inspect actual GitHub Action read-only diagnostic logs, then plan delta fixes from grounded results.

---

## CURRENT — P0 three-environment Music Note + curated recommendations parity FAIL / PREVIEW product baseline (2026-10-23 KST)

- **New same-user physical report:** PREVIEW app465 / TEST app377 / PRODUCTION app377 display different Music Note saved-song membership, including mixed recent-day individual saves. The user's newer `SORIDRAW 추천` curator promotions appear in PREVIEW, while TEST and PRODUCTION retain older promotions. User explicitly wants **PREVIEW as the feature/code behavior baseline**, and says version alignment may be necessary. This does **not** authorize treating PREVIEW browser cache as canonical original, mass merging/overwriting user data, TEST promotion or PRODUCTION deployment.
- **Source-read diagnosis for Music Note:** `src/firebase.js` on all 3 branches uses the same `soridraw-app-866a5` project. `cloudflare/media-worker/wrangler.jsonc` declares shared `CATALOG=soridraw-user-catalog` for all 3 Worker environments (live binding read remains unverified). Browser local/IndexedDB state is origin-separated. `src/services/userDomainSyncService.ts` listens to one retained `userSync/{uid}/musicNote` item, which cannot enumerate all missed mutations after one app has slept; PREVIEW app426 `refreshCatalogSnapshotAfterKnownMutation` is present in `src/lib/userDataEngine.ts`, TEST/PRODUCTION app377 source lacks that recovery. Issue [#237](https://github.com/andrawing1212/soridraw-music/issues/237) documents prior PC↔mobile real FAIL. Per-song canonical Firestore and shared Catalog snapshot have not been independently inspected; do **not** assert missing song was deleted.
- **Confirmed source-level curated issue:** Existing open blocker [#203](https://github.com/andrawing1212/soridraw-music/issues/203) matches user report. In `cloudflare/explore-worker/canonical/preview-entry.js`, curator mutation writes shared canonical `curated_picks` in `env.DB` then mutates only invoking environment's `curatedBucket307(env)=EXPLORE_CACHE||PROFILE_MEDIA` R2. Existing R2 snapshot and its `/v1/curated-revision` do not cross-check shared D1; other envs' R2/Edge/browser caches can remain old. Concurrent snapshot read-modify-write is unconditional and can lose a promoted entry in derived R2 despite both D1 INSERTs. Separate env cache isolation is intentional for derived state, but **same final user-visible curated membership is required**. Actual three live curated API track sets/etags were not readable through the available direct external DNS path; do not claim measured current contents.
- **Canonical priorities:** PREVIEW is the approved **code/functional baseline**; authoritative saved Music Note originals are the latest confirmed per-song `favorites` Firestore identity and shared private Catalog with timestamp/pending/outbox guards. Curated recommendations are the shared canonical D1 `curated_picks` verified mutation state, **not** whichever environment's R2 happened to show newest items. Recent aggregate (`user_recent_songs/{uid}`), Music Note (`favorites`), Library (`suno_tracks`/playlists), and Explore published tracks have distinct membership semantics: parity is within the same category/UID/track, not a claim all page counts must match.
- **Recovery order:** (1) read-only compare same UID, exact track/favorite IDs, current save state across each app's local cache+pending/outbox against canonical Firestore, private shared Catalog revision and original song/media evidence; (2) read-only compare D1 curated membership with all three public API IDs/revisions and each env R2/Edge; (3) design a bounded changed-ID catch-up and durable no-data-loss reconciliation of **only verified confirmed mutations**; (4) protect 30s heart, 60s detail, 150s Recent trailing batches, closed-tab missed 2+ signals, old PROD cached-to-new upgrade and thumbnail/URL/color; (5) fix curated cross-env revision/fan-out + R2 concurrent writes with atomic/conditional guards, no permanent D1 read on unchanged entry; (6) exact-SHA TypeScript/Build/regressions/independent audit and PREVIEW real physical QA; (7) ONLY after confirmed parity and explicit user's TEST/PRODUCTION approval use exact release-promotion pipeline, verifying same UI ID lists under warm/cold caches. Avoid unsafe force migration/cache wipe/full rebuild, and stop if missing original source cannot be resolved.
- **Status:** DATA PARITY **FAIL by user physical observation**, source root-cause candidates identified, actual live per-song canonical verification **NOT DONE**, no new app/backend code or data remediation. Stage416 1/4·25% OFF, historical speed 5/5·100% unretested; this P0 cross-env investigation 1/4·25% (1 source diagnosis; 2 live read-only comparisons; 3 safe remediation/CI; 4 multi-env physical QA+release gate). PREVIEW app465 accepted UI remains frozen; main/production app377 unchanged and not promoted. Related issue follow-up comments added to #203 and #237.
- **Next single action:** obtain an authorized **read-only live comparison** of sample exact favorite IDs + 3 curated API track IDs/revisions and shared canonical D1 membership. Do not equalize versions or perform one-time data sync before establishing source-of-truth and preservation of unique per-origin local pending changes.

---

## CURRENT — app465 tablet expanded one-pane UI USER VISUAL PASS (2026-10-23 KST)

- **User verdict:** after app465 PREVIEW release request and own physical tablet check, user explicitly replied "통과야" (2026-10-23 KST). Accept the specifically reported correction in the Recent Songs, Music Note and Library one-pane expanded states: SORI STUDIO enlarged Builder left/right black gutters and result-only scrollbar placement at the outer right rail. This is **user real-use PASS**, not a claim of independently measured full PC/mobile matrix or canonical Firebase artifact postflight.
- **Frozen accepted UI:** app464 Create tablet gutters were separately user-confirmed correct; app465's tablet 1100..1599.98px one-pane three-page layout is now accepted. Preserve app461 Classic summaries, app462 scrollbar/divider hit zones, app463 12px Music Note keyword text and app464 Create gutters. Do not rework the splitter, Generate bar, normal split, page styles or scrollbar position without new observed defect/user direction.
- **Release chain:** source PR [#440](https://github.com/andrawing1212/soridraw-music/pull/440), merged source `ff6ffc8c06a0724c350cf41c8d3229f5645f2290`; frozen split/Music Note/Library/TypeScript/Build run [#39851081223](https://github.com/andrawing1212/soridraw-music/actions/runs/39851081223) SUCCESS, product quality incl TypeScript/Build/read-only Rules run [#39851081137](https://github.com/andrawing1212/soridraw-music/actions/runs/39851081137) SUCCESS. Hosting-only trigger PR [#441](https://github.com/andrawing1212/soridraw-music/pull/441) merged as `bdeb181ff9364052553a7dfe37002a9ba7b3335c`; version465, `deploy_hosting=true`, `deploy_shared_rtdb_rules=false`. This is a release **request**, not independently verified canonical push-run completion.
- **Pending independent technical postflight:** Firebase PREVIEW Hosting push workflow SUCCESS, live `https://preview.soridraw.com/app-version.json=465`, exact index/build hash, TEST/PRODUCTION live HTML no-change and full PC/phone/width matrix not independently verified from connector here. Never promote user visual PASS to technical Hosting PASS. No new deployment, Worker/Functions/RTDB Rules/D1/Firestore/cache/schema/user data changes in this documentation update.
- **Protected environment:** `preview` app465 source; `main`/TEST app377, `production` app377 source unchanged as last verified. Shared canonical user originals untouched; Stage416 stays OFF. No user request to promote TEST/PRODUCTION.
- **Progress:** Stage416 1/4·25% OFF; historical speed 5/5·100% (not retested here); app465 3/4·75% by source merge + CI + user visual PASS, with exact Firebase live technical postflight outstanding. Next one action: read-only PREVIEW release artifact verification when available, then await a new directed UI task or explicit TEST request. 

---

## CURRENT — app465 tablet expanded one-pane gutters + right-rail scrollbar SOURCE CANDIDATE (2026-10-23 KST)

- **User physical acceptance:** app464 tablet Create horizontal gutters look correct in real use. New screenshots + 79.9s video `20261022-2022-43.7313762.mp4` show the remaining problem only in tablet native widths (1100..1599.98): Recent, Music Note, Library normal split acceptable, but expanding SORI STUDIO (result collapsed) leaves asymmetric narrow left/wide right black content gutters, and expanding the result (Builder collapsed) leaves the vertical scroll thumb ~18px inside from the rail. Both one-pane directions need matching visible guides. Do not change app464 Create or accepted normal split.
- **Source diagnosis:** 1031's common Builder centered `100%-24px` child inset explicitly excludes collapsed states. Tablet 779's result-collapsed Builder carries `padding-right:36px` after main right reserve removal, unlike app464 Create's effective 18px right pad. Conversely in builder-collapsed result-only, Studio main still reserves 18px right; the split result scroll reach-through rule 777 alone does not reliably own one-pane rail placement. Wide >=1600px already uses a separate 334/337 fullscreen contract; compact <1100px is separate.
- **Candidate app465:** `fix/app465-tablet-onepane-gutters-scrollbar` from `preview` `644f77996a54c2fd52acf5e937f67c5cad2bb2d5`. Append a 1100..1599.98px only + three-view-only + collapse-state-only rule to `src/components/studio/studioLayout.css`: result-collapsed Builder right inner padding 18px and centered direct children `min(100%-24px,1500px)`, so combined main/inner/child black margins are 30px each; builder-collapsed result main right gutter 0 and result pane right=0, pad-right36, preserving list/content x-width while the native scrollbar reaches the rail. Extend existing `verify-459-split-bounds-only.mjs`, set app-version465 and only frozen Worker Hosting version allowlist +465. No App.tsx/LiteStudioSplitWorkspace.tsx modifications or resize/drag/watcher additions.
- **Protection:** Preserve app461 Classic summaries, app462 native scrollbar/split pointer ownership, app463 12px Music Note keywords, app464 Create gutters and native Generate resize containment, app1031 normal split, 660/820/1080/1100/1600 boundaries and scrolling. No backend, RTDB Rules/Functions/Worker/D1/Firestore/cache/schema/shared originals, Stage416 OFF. main/TEST and production not promoted.
- **Verification status:** GitHub source branch candidate in progress, TypeScript/Build/frozen UI split CI and user tablet real-hand confirmation PENDING. No PR merge / PREVIEW Hosting deploy claimed until checks. Physical check 3 pages × both expanded states and return to normal, vertical scroll far-right boundary, page switching, 1100/1600 thresholds, app464 Create parity.
- **Next one action:** open preview-target PR, obtain scoped split+TypeScript/Build and product quality CI, verify no unintended code changes. After PASS merge and follow guarded Hosting-only PREVIEW workflow, verify remote version/hash and protected environments, then user visually confirms app465 one-pane tablet result.

---

## CURRENT — app464 UI source QA PASS / PREVIEW release trigger merged, live technical postflight pending (2026-10-23 KST)

- **New user request:** video `20261022-1953-13.9195741.mp4` shows the lower Generate row poking right only during external Chrome/PWA window resize; tablet Create left/right black margins look tighter than Music Note and Library. User expressly confirmed app463 12px Music Note keyword fix working.
- **Fixed source:** app464 PR [#437](https://github.com/andrawing1212/soridraw-music/pull/437) merged as `d9332d7752b1bc5a4b6098a75f44b232387d106c`. In `studioLayout.css`, under Studio Black native window-resizing state only, the floating Generate portal disables its extra compositor `transform`, so existing app750 left/width geometry remains the sole owner; original drag/rest transform returns afterward. For 1100..1599.98px Create-vertical-only, direct Builder content + masthead children match existing Music Note/Library 1031 centered `min(100%-24px,1500px)` width / 12px each-side inset. This does not move the Builder scroll shell/scrollbar or change the actual divider/generation interaction logic.
- **Source CI:** split controls/Music Note/Library/TypeScript/Build [#39845944666](https://github.com/andrawing1212/soridraw-music/actions/runs/39845944666) SUCCESS; broader product quality incl TypeScript/Build and shared Rules read-only [#39845944658](https://github.com/andrawing1212/soridraw-music/actions/runs/39845944658) SUCCESS. Existing app459 frozen split check extended with app464 CSS assertions; TSX pointer/rAF untouched.
- **PREVIEW release request:** Hosting-only trigger PR [#438](https://github.com/andrawing1212/soridraw-music/pull/438) merged as `8e8a96d2fbfcd58ac10f19cbc59ead9b8998ac0c`. Source `preview` version464; `deploy_hosting=true` and `deploy_shared_rtdb_rules=false`, Worker/Functions/D1/schema/user data change=false. **Actual Firebase PREVIEW deployment run, live app-version.json=464, exact index build parity and TEST/PRODUCTION HTML no-change are NOT independently verified here** because the connector did not surface the push workflow run and live origin URL could not be read from web/container. Do not report official Hosting completion PASS.
- **User visual acceptance pending:** physically resize from wide PC through tablet and toward 1100px in both directions, fast/slow; Generate row never protrudes and recovers without snap; Create horizontal gutter aligns with Music Note/Library at same tablet width; native scrollbar and split drag still good. Static CI is not physical layout approval.
- **Frozen accepted behavior:** app461 Classic keyword summaries, app462 vertical-scrollbar splitter hit separation, app463 Music Note 12px keyword labels. Main/TEST/PRODUCTION not promoted. No new reads/writes, cache migration or shared user data changes. Stage416 OFF.
- **Next:** verify canonical Firebase Hosting PREVIEW workflow + served build/version when accessible; user visual tests app464. Do not modify existing app461–463 accepted UI to solve unrelated issues.

---

## CURRENT — app464 native outer-window Generate overshoot + Create tablet gutters SOURCE CANDIDATE (2026-10-23 KST)

- **User acceptance:** app463 Music Note selected keyword 12px PREVIEW UI verified good by user. Preserve app461 normal summary, app462 vertical scrollbar/splitter exclusive pointer zones and app463 Music Note 12px.
- **Video:** `20261022-1953-13.9195741.mp4` shows native desktop external-window width changes; Generate row can overshoot the right edge while resizing, with normal resting layout recovering. User also reports Create's left/right black gutter is tighter than Music Note/Library when entering tablet.
- **Root cause/approved constraints:** existing app750 resize CSS recomputes floating Generate portal left and width from the live Builder root geometry while app797 portal still has an independent translate3d/scaleX transform for divider dragging. Source can double-apply X on native resize. app1031 Music Note/Library split Builder direct children use `min(100% - 24px, max)` content width; Create tablet child inset lacked this equivalent. No splitter rAF/pointer/Generate bar redesign and no scrollbar-shell change allowed.
- **Candidate app464:** append scoped CSS `APP464_NATIVE_RESIZE_GENERATE_AND_TABLET_CREATE_GUTTERS` in `src/components/studio/studioLayout.css`: suppress only floating Generate portal `transform` during `html.soridraw-window-resizing` (existing app750 left/width controls), restore automatically afterward; at viewport 1100..1599.98px and Create vertical workspace only, match app1031 child's `width:min(100%-24px,1500px)` and centered 12px per-side inner gutter. Leave app750 formulas, native scroll shell, split rAF, Generated buttons/layout, Music Note/Library/Recent, wide PC and compact untouched.
- **Protected source:** `LiteStudioSplitWorkspace.tsx`, `App.tsx`, splitter CSS and all services/backends unchanged. Extend `verify-459-split-bounds-only.mjs` with app464 CSS-only assertions. Hosting-only version464, frozen Worker hosting allowlist only.
- **Working branch:** `fix/app464-resize-generate-tablet-gutters` from `preview` `9045bb995a487aa49fe5e58a782c92676079e591`. CI/PR/PREVIEW Hosting and physical dynamic resizing acceptance PENDING. Do not count static CSS as physical behavior proof.
- **Data/safety:** Firebase/Cloudflare Worker/Functions/Rules/schema/Firestore/D1/user originals unchanged, Stage416 OFF. TEST/main and PRODUCTION require separate approval.
- **Next:** exact source CI TypeScript/Build/app448/app459 splitter and app464 source contract. Only on PASS merge into preview, release Hosting-only and verify canonical run/live app-version + TEST/PROD no-change; user then checks window fast/slow resize from wide to tablet and Create gutter parity.

---

## CURRENT — app463 Music Note keyword 12px source PASS, PREVIEW Hosting trigger merged; remote postflight unverified (2026-10-23 KST)

- **User UI request:** two screenshots from 2026-10-22 19:26/19:28 show Music Note saved-song applied keywords unreadably small (9px default; 8px at narrow/mobile). app463 changes only keyword chip `font-size:12px; line-height:1.1` in `studioLayout.css`, with an extra responsive-content-page selector to beat the mobile 8px rule. Existing horizontal keyword scroll strip height, rows, buttons, layout, color/opacity, click/wheel/drag behavior all protected.
- **Source merged:** PR [#434](https://github.com/andrawing1212/soridraw-music/pull/434) merged `2aed69fcfbd7b3bf0623c2092d939f4238f6f5b5`. Exact final candidate `24fb959eff671294f658bfe371e13c483a0e24a2`. Split + TS/Build [Actions #39842159919](https://github.com/andrawing1212/soridraw-music/actions/runs/39842159919) SUCCESS; product quality [Actions #39842159994](https://github.com/andrawing1212/soridraw-music/actions/runs/39842159994) SUCCESS. Initial verifier false-positive mistook `line-height:` for `height:`; whole CSS declaration matcher corrected and both final CI runs PASS.
- **PREVIEW Hosting release requested:** trigger-only PR [#435](https://github.com/andrawing1212/soridraw-music/pull/435) merged `16d18b6b0b487b5e139f7c2c1e2b70c3289bac23`. `preview` source `public/app-version.json=463`, `.deploy/preview-app-release.trigger` `deploy_hosting=true`, `deploy_shared_rtdb_rules=false`. Worker/Functions/Cloudflare/D1/schema/shared user data unchanged.
- **Pending official postflight:** GitHub connector workflow-run lookup filters PR runs and does not expose push-triggered canonical Firebase Hosting run; live remote `https://preview.soridraw.com/app-version.json` and exact index HTML unavailable through available container/web access. Therefore do NOT claim Firebase PREVIEW deploy SUCCESS or exact TEST/PRODUCTION no-change postflight PASS yet. User visual keyword readability and 18px-height fit also UNVERIFIED until physical test.
- **Other protection:** app461 Classic growing summary and app462 native scrollbar/splitter user visual PASS unchanged; source split controls/Generate bar, local-first Music Note 60s batch, Stage416 OFF, shared data and TEST/PRODUCTION promotion untouched.
- **Next:** verify official Firebase PREVIEW App Release push run and exact served version/build plus TEST/PRODUCTION non-change when technical access available; let user evaluate 12px keyword labels and horizontal scrolling. No extra source modification without observed defect.

---

## CURRENT — app463 Music Note saved-song selected-keyword text 12px SOURCE CANDIDATE (2026-10-23 KST)

- **User screenshots:** `image(20261022-192633).png` and `image(20261022-192854).png` show selected keyword metadata in each Music Note song row unreadably small on a narrow Studio Black Result pane; request is to enlarge only the selected keyword text. No user request to change card height, colors, filters, state icons, tag contents, or scrolling.
- **Root cause:** `src/pages/FavoritesPage.tsx` renders `.soridraw-musicnote-keyword-chip` at base 9px; `src/components/studio/studioLayout.css` applies 8px on narrow/mobile panes. Keyword strip is horizontal scroll, one line, with 18px/20px height and overflow clipping.
- **Candidate fix:** `APP463_MUSIC_NOTE_SONG_KEYWORD_12PX` appended to `studioLayout.css`; Music Note list only, same size 12px at wide/narrow split/compact. It changes only `font-size` and `line-height` on keyword label spans, preserving current strip height and horizontal mouse/pointer/wheel scroll plus button/card geometry. Contrast/color remains unchanged. `verify-209-search-persistence-mobile.mjs` extends source-only guard, app-version=463 and frozen Worker release allowlist +463.
- **Branch:** `fix/app463-musicnote-keyword-font-12px`, base `preview` `13e996f53ae97e3154d1e4a3f2d122970c1491b4`. CI/PR and PREVIEW deployment pending. User accepted app461 Classic summaries and app462 native scrollbar/splitter separation; both are frozen.
- **Data/cost:** no service, query, data representation, Firestore/RTDB/D1/Worker, Functions, cache or user data change. No backend reads/writes added; shared original user data untouched. Stage416 OFF.
- **Release:** PREVIEW Hosting only once source QA PASS, using existing canonical Hosting-only trigger; main/TEST/PRODUCTION unchanged. Physical review is still needed for narrow & wide keyword readability and horizontal scrolling; don't label real UI PASS before user inspection.
- **Next:** exact SHA source CI with TypeScript/Build/frozen split checks, then PREVIEW Hosting-only release and exact remote build check; await user visual acceptance.

---

## CURRENT — app462 PREVIEW scrollbar/divider separation USER VISUAL PASS (2026-10-23 KST)

- **User acceptance:** user explicitly confirmed “잘 적용됐어” after the app462 PREVIEW release request. Treat the reported scrollbar/divider input-zone improvement as accepted in real use; do not require the user to repeat the same visual check. Scope of this acceptance is the reported center scrollbar grip improvement, not an independent complete device/resolution performance matrix.
- **Source:** app462 PR #430 merged `47a23f54ef7ed3bc2a6911a6d3936ad8574a9e07`, CI split/TypeScript/Build `39814055281` PASS and product quality `39814055158` PASS. Firebase Hosting-only trigger PR #431 merged `fda493c2c91a3efd2593bb85b359b52b60408060`. The user reports the change working on PREVIEW; official GitHub Hosting push-run identity and remote exact-build hash remain unverified in this chat (do not claim technical deployment audit PASS).
- **Frozen user-approved behavior:** native Builder vertical scrollbar remains draggable; adjacent right-side 16px hit region controls horizontal split with the original 1px line. Preserve existing split/pane drag speed, scroll state, Generate bar, card layout and accepted app461 Classic summary behavior. No code or release changes in this documentation update.
- **Environments:** `preview` only; TEST/main and PRODUCTION not promoted. No worker/Functions/Rules/Cloudflare/shared user-data migration or cache invalidation; Stage416 remains OFF.
- **Next:** leave app462 UI unchanged unless the user reports a new issue; continue with user's next instruction. Independent technical Hosting artifact verification can be done in release audit without asking user to redo the completed visual test.

---

## CURRENT — app462 scrollbar/divider hit-zone source PASS, PREVIEW release requested — live verification pending (2026-10-23 KST)

- **User goal:** the native vertical scrollbar immediately LEFT of the Studio Black center divider must be grabbable across the thumb, while the horizontal splitter remains draggable to its RIGHT. Source video `20261022-1610-50.2531472.mp4`; app461 Classic keyword auto-growing UI already user-accepted.
- **Fix source:** PR [#430](https://github.com/andrawing1212/soridraw-music/pull/430) merged `47a23f54ef7ed3bc2a6911a6d3936ad8574a9e07` to `preview`. Lite V2 CSS only: keep fixed splitter left coordinate and 1px visible line, expand transparent button to24px then clip left8px to leave effective16px right-of-boundary drag hit; native Builder scrollbar area to left no longer intentionally overlaid. Existing TypeScript pointer/rAF path, splitter bounds, Generate bar, pane scroll preservation, UI and data untouched.
- **Source CI PASS:** frozen split/Build/TypeScript Actions [#39814055281](https://github.com/andrawing1212/soridraw-music/actions/runs/39814055281) SUCCESS (including app462 hit-zone assertions and unchanged app459 split bounds). Product quality Actions [#39814055158](https://github.com/andrawing1212/soridraw-music/actions/runs/39814055158) SUCCESS.
- **PREVIEW release trigger:** PR [#431](https://github.com/andrawing1212/soridraw-music/pull/431) merged `fda493c2c91a3efd2593bb85b359b52b60408060`; `.deploy/preview-app-release.trigger` now explicitly requests Hosting-only app462. GitHub PREVIEW source `public/app-version.json=462`; `deploy_shared_rtdb_rules=false`, Worker/Functions/schema/user-data change=false. **Do not yet claim Firebase Hosting deployment PASS:** canonical push-run/result + actual https://preview.soridraw.com/app-version.json and exact HTML build could not be retrieved with available connected tools at time of status record.
- **Live checks outstanding:** official Firebase PREVIEW Hosting workflow conclusion; app462 served build and version; TEST/PRODUCTION unchanged proof; physical PC pointer hit testing (whole native thumb vertical drag with zero divider resize; 16px right-of-boundary horizontal drag with no scroll; fast drag/release; 1100/1600 profiles, touch/pen when available). Static CI != physical pointer acceptance.
- **Main/TEST/PRODUCTION:** no requested promotion; shared original user data, Firebase Functions/Rules and Cloudflare unchanged by these source changes; Stage416 OFF.
- **Next one action:** confirm official app462 Hosting run and real URL identity before telling user deployment completed. If success, ask user to physically test scrollbar and adjacent divider; fix only if user reports regression.

---

## CURRENT — app462 splitter/Builder native-scrollbar exclusive hit zones SOURCE CANDIDATE (2026-10-23 KST)

- **User real-use verdict:** app461 normal-mode keyword selected-summary growth was PREVIEW-deployed and visually accepted by user (2026-10-23 01:15 KST; no change to Studio Black split). The next supplied video `20261022-1610-50.2531472.mp4` shows the Studio Black split Builder pane's native vertical scrollbar immediately to the left of the divider, with pointer dragging extremely difficult except at the scrollbar's leftmost edge.
- **Cause from actual preview source:** `src/components/studio/studioLayout.css` creates a body-portaled splitter button at `boundary - 8px`, 16px wide, z-index130 above a 4px/thin Builder native scrollbar. Its left 8px transparent mouse hit surface overlays the scrollbar; users cannot reliably grab the native thumb.
- **app462 proposed fix:** Append `APP462_SCROLLBAR_SPLITTER_EXCLUSIVE_HIT_ZONES` strictly for `html[data-soridraw-theme="studio-black"] body > button.soridraw-studio-splitter.soridraw-lite-studio-splitter` on >=1100px. Keep existing `left` position and TS drag/resize/scroll preservation untouched, grow transparent button box from16px to24px, clip off left8px for hit-testing, move 1px painted line back to exact boundary using flex-start + 8px child margin. Net actual pointer hit = 16px on RIGHT of boundary, native Builder scrollbar left region fully free. No visual thicker divider, shifted boundary, new hover marker or paint redesign.
- **Changed files:** `studioLayout.css`; append source assertions to existing `scripts/verify-459-split-bounds-only.mjs` (without weakening frozen getSplitBounds gate); version 462; frozen Hosting-only Worker allowlist; CURRENT/NEXT docs. No React TSX/JS event change, Worker/Functions/Firebase Rules/data change, migration/backfill, cost impact or local-first change.
- **Branch:** `fix/app462-splitter-scrollbar-hit-zones` from `preview` `f0f39fa5a090ebd2caf51961a2e09343d5f559f7`; CI and Work-style independent audit still required before merging/deploy. Browser physical video and source confirm existing overlap; new behavior requires user PREVIEW PC real-device confirmation. Isolated container Chromium automation unavailable; do not claim true hover/drag PASS based on static assertions.
- **Release:** NOT DEPLOYED, main/TEST/PRODUCTION untouched, Stage416 OFF. Respect app461 accepted normal mode; app448/459/460 split speed, pane bounds, Generate bar, 661/660/820/1080 thresholds, scroll-top/bottom preservation and scroll result edge geometry unchanged.
- **Next one action:** final app462 source CI + protected splitter/performance audit. On PASS only, commit/merge PREVIEW, then guarded Hosting-only release if accepted as safe; user tests actual scrollbar grab on thumb and adjacent 16px right-side split drag, including pointer-up no snap.

---

## CURRENT — app461 Classic normal Studio summary auto-height and fixed readable font SOURCE CANDIDATE (2026-10-22 KST)

- **User screenshots:** `image(20261022-140504).png` through `image(20261022-140830).png` show selected Genre/Style/Sound/Mood text shrinking nearly illegibly or clipping within the dashed bottom summary in normal/compact Studio, while split is to remain the visual reference and must NOT change during this first experiment.
- **Root cause:** `App.tsx` CycleSection supplies selected-count font sizes down to 8.75px; `studioLayout.css` enforces narrower dense / container-query font scales and 34–44px summary content caps, while JSX summary containers have fixed 64px height and clipping.
- **Candidate change:** CSS-only `APP461_COMPACT_SUMMARY_GROW_WITH_CONTENT` at the end of `src/components/studio/studioLayout.css`, strictly scoped to Classic normal Studio (`html[data-soridraw-theme="classic"] .soridraw-studio-main`) at phone/PC widths. For five cards (Genre, Style, Sound, Mood, Theme), selected text is fixed to 13px (Genre role chip remains 10px), line limits and selected-count shrink are overridden, long labels/custom entries wrap, and the dashed summary grows vertically from a 64px minimum. The outer card and following cards remain in normal document flow. No changes to keyword selection, edit button, card colors, or Studio Black split/compact UI, split drag logic, Generate bar or backend.
- **Branch:** `fix/app461-compact-summary-grow` based on `preview` HEAD `6492fcd5a12f9feef8b0d1ab6de159bf78dbf452`. Candidate app-version 461; frozen Worker validator only accepts the new Hosting version (Worker files unchanged). Source PR/CI and real mobile checks pending; exact final commit to be recorded after verification.
- **Deployment:** NOT deployed. Live Firebase PREVIEW remains app460. `main`, TEST, PRODUCTION, Firebase Rules/Functions, Cloudflare Worker/D1, shared original user data and Stage416 OFF unchanged. User first approves normal mode before any split-mode counterpart.
- **Next:** verify source/CSS contract and TS/Build via PR CI, then await explicit PREVIEW deployment request and user visual normal-mode acceptance; only after user acceptance consider split-mode expansion.

---

## CURRENT — app460 Classic Dark/mobile resting search fully rounded — Firebase PREVIEW DEPLOYED (2026-10-22 KST)

- **User latest screenshots:** `image(20261022-123720).png` and `image(20261022-123759).png` show Classic Dark standalone mobile Music Note search pill flattened/clipped on the right next to colors. `image(20261022-123807).png` is the correct rounded split reference.
- **Fix:** only inactive standalone/mobile Music Note + Library search surface now uses exact parent slot width with 0 intrinsic minimum and its own 46px/16px rounded clipping. Preserve focused 260px input/X, color palette, filter, tabs and original app457 split UI. Previous app459 row-width compression and existing full-center-workspace 430px minimum split bounds **unchanged**.
- **Source:** PR [#425](https://github.com/andrawing1212/soridraw-music/pull/425) merged as `a6e1d4642fd6e2ae2598b486c73a73bf81637e8c`, tested SHA `40542f7679c6bd9549cc4453d5dfa8b288d7e8a3`. Frozen split verifier adjusted for later versions to require **exact getSplitBounds identity** relative to app459 baseline, not to anticipate pre-app459 tablet-only code; all unrelated splitter functionality remains protected. Exact source CI UI/split+TypeScript/Build #39781442420 SUCCESS and product quality #39781442314 SUCCESS.
- **PREVIEW release:** PR [#426](https://github.com/andrawing1212/soridraw-music/pull/426) merged `d3e9ead7d03c2356c3875c9670b2a9d1e6f3f440`. Canonical Firebase [#39781912125](https://github.com/andrawing1212/soridraw-music/actions/runs/39781912125) SUCCESS: TypeScript/Build PASS, Firebase PREVIEW Hosting PASS, remote `app-version.json=460` PASS, exact index/build identity PASS, TEST and PRODUCTION refs/HTML unchanged PASS, shared RTDB Rules deploy SKIPPED. No Functions, Cloudflare, Worker, Firestore/D1 writes, data migration or user original change. Stage416 OFF.
- **Still pending:** physical mobile/external Classic Dark visual of idle search pill rounded edge and focused X and no palette overlap. CI/source/Hosting verification do not claim real UI visual PASS. User approved split compact visual remains common reference across modes; no TEST/PRODUCTION promotion.
- **Next:** user visually checks app460 PREVIEW screenshot-level result, including Library. If needed, alter only the scoped standalone compact row without degrading split app457 behavior or app459 bounds.

---

## CURRENT — app460 mobile standalone idle search rounded edge SOURCE CANDIDATE (2026-10-22 KST)

- User supplied 12:37 screenshots: Classic Dark narrow standalone Music Note search button shows straight/clipped right edge near color bar, whereas accepted split result search has both rounded corners. app459 PREVIEW fixes the overall row budget and workspace splitter bounds; preserve these.
- Code: passive CSS APP460_STANDALONE_IDLE_SEARCH_PILL_EXACT_FIT scoped to <=1099px actual mobile page Music Note/Library. When unfocused, the search surface is exactly 100% of its relative flex slot, min-width0, height46 and rounded/clip-path16. No changes to the active search overlay, X, palette/filter, split result >=1100px or splitter geometry.
- app-version460, frozen Worker Hosting version allowlist +460 only, app209 frozen app459 assertions remain isolated. Source branch candidate, NOT YET deployed; live PREVIEW remains app459 until CI and Hosting-only release. No backend/user-data writes, Stage416 OFF, TEST/PRODUCTION unchanged.
- Next: source CI TypeScript/Build/split and product-quality, deploy to Firebase PREVIEW only on PASS and verify exact live build/version; real mobile image remains acceptance gate.

---

## CURRENT — app459 narrow phone/external top controls + real workspace split bounds Firebase PREVIEW DEPLOYED (2026-10-22 KST)

- **User input:** `image(20261022-115228).png` and `20261022-1152-37.8648214.mp4`. app458 compact Music Note/Library mobile/external row overflow: search/color/filter bar protrudes and resting search can intrude into colors; narrow PC app window split panes can compress disproportionately. User requested priority (1) row no-overflow, then (2) dynamic splitter left/right min bounds, preserving accepted wide-PC and app457 UI.
- **Source:** PR [#422](https://github.com/andrawing1212/soridraw-music/pull/422) merged `447641658cbe78c1e0046214ea88cee3bf6e6af8`, exact tested head `56348f0d61dad274b15f36dea1168597d8424f83`. Changes `studioLayout.css`, `LiteStudioSplitWorkspace.tsx` **getSplitBounds only**, source verifier app209 + NEW `verify-459-split-bounds-only.mjs`, narrowly scoped source-only quality workflow guard, app-version459, frozen Worker Hosting version allowlist459, CURRENT/NEXT docs.
- **Priority1 fix:** CSS @container row max420, mobile-page Music Note/Library in split, detached/external, dark standalone and phone. Uses row's own inline width to adapt invisible seven-dot click-button widths and gaps with clamp; painted dot glyph diameters and reset glyph remain unchanged; closed search is clipped to its own slot; focused search popup preserved and capped to phone viewport so X/text stays within screen. Modeled row widths256–420px pass exact min-width geometry budget without overflow; 320/360/390/400/414/430 phone viewport models PASS. User physical click still pending.
- **Priority2 fix:** existing 430px tablet-safe pane floor extended to wide-PC based on **actual split center workspace** width rather than viewport profile; if workspace >=860px each pane cannot be dragged narrower than430px (or original24% when that is larger). If total available is <860px, 430+430 is impossible: divider bound is 50/50 (no further crushing). Original24%..76% remains when the actual center workspace width >=~1792px. Only `getSplitBounds` changed; frozen gate compares every byte outside that function against preview and ensures full protected splitter/rAF/Generate code identity; no new per-frame reads. Existing wide/tablet persisted percentages remain separated.
- **QA:** #39776514277 targeted search/split/TS/React Build SUCCESS and #39776514446 product quality TS/Build SUCCESS at exact source SHA. Earlier #39776075542 failed as it correctly detected the intended bounds change under old splitter-unchanged policy; the *new* gate preserves all unrelated splitter code and was verified PASS.
- **Firebase PREVIEW release:** trigger PR #423 merged and deployed as exact `preview` SHA `7cf2ce75551d3b90f9b6ebf6df375c252d9cccae`; canonical [Actions #39776944798](https://github.com/andrawing1212/soridraw-music/actions/runs/39776944798) **SUCCESS**: TypeScript/Build PASS, PREVIEW Hosting PASS, live app-version.json=**459** PASS, exact live index/build hash PASS, TEST/PRODUCTION refs + HTML unchanged PASS, RTDB Rules SKIPPED. Functions/Cloudflare Worker/D1 unchanged, shared original user data untouched, no migration/read-write increment, Stage416 OFF.
- **Remaining safety/UX:** actual real device/mobile/PC detached window visual/click and fast+slow divider across external resize are **NOT YET PHYSICALLY VERIFIED**; width<860px cannot contain two truly430px panes without an explicit one-column routing redesign, so remain centered rather than hiding data. No TEST/PRODUCTION approval. User-approved app457 compact split top row remains permanent canonical.
- **Next:** user opens app459 PREVIEW on mobile/externally resized PC; checks search collapsed collision, seven dots, filter fully inside, focused input X, and split pane min states; if remaining issue, minimum scoped CSS/layout revision before TEST.

---

## CURRENT — app459 mobile/external top-row overflow + real workspace-width split bounds SOURCE CANDIDATE (2026-10-22 KST)

- **User app458 screen/video:** `20261022-1152-37.8648214.mp4` and `image(20261022-115228).png` show mobile/external Music Note search/color/filter row protruding at narrow widths; collapsed search can overlap color area, and narrow browser split may crush left/right panes.
- **Priority 1 fix:** CSS `APP459_COMPACT_ROW_FIT_WITHOUT_COLLISION`, shared for actual responsive-mobile Music Note/Library in split/external/dark/physical mobile. Row's own CSS container width (not global viewport) reduces only the invisible hit-button spacing/gaps below420px. Seven painted colored dots and refresh icon sizes unchanged, search/filter keep min42px, no overflow for modeled row widths256..420px; resting search clipped to its own rectangle. Focused min260px search popup retained with phone-viewport cap and X. No new layout reads or backend.
- **Priority 2 split:** `LiteStudioSplitWorkspace.getSplitBounds` now applies the same existing 430px minimum-per-pane target to ALL split profiles based on **actual center layout width**, not just tablet viewport profile. On any layout width>=860px, both panes stay >=430px if physical width allows. Below860px, 430+430 is physically impossible; divider is limited to 50/50 so neither pane can be crushed further by dragging. Once 24% of workspace width >=430px, wide desktop retains its original 24%..76% behavior. Persisted wide/tablet percentages and drag rAF path untouched. No auto destructive collapse.
- **Tests pending:** exact-SHA source CI TypeScript/Build/app209 + split general quality; mobile 320/360/390/430 and narrow/wide external dynamic drag; 430/860/1200/1800 actual workspace bounds; click focus/X in Music Note + Library. Current PREVIEW live app458 until gated Hosting-only release. TEST/PRODUCTION, Rules, Cloudflare, Worker, Functions and shared user data unchanged. Stage416 OFF.
- **Known physical limit:** window's central split workspace below860px cannot display two 430px panes simultaneously without a different one-column layout; no automatic view switch is introduced in this scoped repair. Real device user acceptance required.

---

## CURRENT — app458 canonical compact controls for split, detached window, dark mode and mobile — Firebase PREVIEW DEPLOYED (2026-10-22 KST)

- **User design rule — PERMANENT:** The user-approved **app457 narrow Studio Black split RESULT Music Note / Library UI** is the canonical source of truth for the Music Note and Library **top region** in split result, external/detached window, ordinary dark standalone mode, and actual mobile devices. Future changes to these shared controls must preserve parity across all modes rather than restyling only one. User reference: `20261022-1109-48.1951008.mp4`, three screenshots at 11:12/11:13/11:15. Second screenshot is the desired compact reference; narrow external had vertical-wrapped filter, dark mobile had different search/reset sizing.
- **Deployed correction:** CSS `APP458_CANONICAL_COMPACT_TOP_CONTROLS_ALL_SHELLS` in `studioLayout.css` matches viewport <1100 and actual Music Note/Library responsive page-mobile mode (no theme restriction) for standalone/external/mobile. Reuses app457 compact width logic: search/filter both flex from 42px, filter max104 and own container-width >=103px label, search icon centered→left while growing, 260px active search over fixed seven-color bar and 32px X, stable refresh icon16 with button clamp34..52, placeholder opacity only once search slot>=200, 3 tabs max480. On <=399px only invisible dot-button click spacing reduces to fit smaller phones; dots remain same visual size. **Existing split CSS and splitter engine untouched**. Desktop standalone non-mobile unchanged.
- **Source code and CI:** source PR [#419](https://github.com/andrawing1212/soridraw-music/pull/419) merged `52ea5333d1012b95cb8b44b57a6e4892fd60fb41` from fixed SHA `bba9eb77808b338544e5f7e9acec563343285d85`. Targeted UI/split+TypeScript/Build [#39771108163](https://github.com/andrawing1212/soridraw-music/actions/runs/39771108163) SUCCESS and product quality [#39771108147](https://github.com/andrawing1212/soridraw-music/actions/runs/39771108147) SUCCESS. Frozen Worker verifier **Hosting app-version allowlist +458 only**; no backend code change.
- **PREVIEW release:** release PR #420 merged exact Hosting deploy SHA `d339bd6b438cae33a5b675d8eabcc8ea3be17530`; canonical [#39771447456](https://github.com/andrawing1212/soridraw-music/actions/runs/39771447456) SUCCESS: TypeScript+Build PASS, Firebase PREVIEW Hosting PASS, exact live HTML/build hash PASS, live app-version **458** PASS, TEST and PRODUCTION refs and HTML unchanged PASS, shared RTDB Rules deploy SKIPPED. No Worker/Functions/Cloudflare/D1/Firestore/shared canonical original user data changes, no migration/write, Stage416 OFF.
- **Not claimed:** no physical iOS/Android/external-window UI acceptance yet. User next checks narrow desktop detached window vs accepted split inner and physical mobile Music Note/Library including Library playlist, placeholder, 7 dots, filter label, search focus/X and layout reversibility; TEST/main and PRODUCTION promotion not approved.
- **Next:** user visual results on app458; any corrections limited to shared compact top UI without altering app457 working split, data, server cost or split-performance design.

---

## CURRENT — app458 common Music Note/Library compact UI for split/external/dark/mobile SOURCE CANDIDATE (2026-10-22 KST)

- **User final app457 verdict:** split RESULT's compact Music Note/Library top controls are fully approved. This is the **single canonical UI reference for future changes to these pages**, including detached/external window, standalone dark mode, actual iOS/Android browsers. Source video `20261022-1109-48.1951008.mp4` + three provided screenshots show external narrow window with wrapped `필터`, fixed small search, growing/shrinking colors and independent dark mobile reset layout; reference second photo shows accepted split internal compact row.
- **Change:** add `APP458_CANONICAL_COMPACT_TOP_CONTROLS_ALL_SHELLS` CSS scoped to standalone/external browser viewport <=1099 AND actual Music Note/Library page responsive-mode=mobile. No `data-soridraw-theme` restriction, so Studio Black external, ordinary dark and real mobile share exactly the accepted split 457 search/palette/filter contract. Search & filter flex grow together to filter max104 then search alone grows; search icon is centered at narrow button then glides toward left16; focused query opens overlay min260 above intact palette + full X target; seven dot buttons fixed at28px; reset glyph remains16px with 34..52 continuous width; filter label appears only if its OWN wrapper >=103px; search hint fades at OWN slot >=200px; tabs remain three equal columns with max480. Narrow phones <=399 compress **only invisible color button spacing** to20px while preserving dot diameter. No changes to standalone wide page.
- **Protected:** split app457 code completely unchanged, divider engine/rAF/pointer/Generate bar, song list, user Music Note/Library Local First data, Stage416 OFF, Firebase Rules, Functions, Cloudflare Worker/D1, user original data. No backend read/write or migration.
- **Status:** candidate on branch only, PREVIEW live still app457. Run app209 split/standalone contract test, TypeScript/Build/product quality; inspect 320/360/390/430/500/660 widths and Library modes, focus/X, then Hosting-only PREVIEW deployment per user's ongoing workflow. TEST/PRODUCTION not approved. **Source of truth:** future top UI changes must be shared across split-result compact and standalone/external/mobile, not re-diverged by theme.

---

## CURRENT — app457 Firebase PREVIEW deployed, breakpoint control shake repair (2026-10-22 KST)

- **User sources:** two real screen recordings `20261022-1049-53.4192618.mp4` and `20261022-1052-35.6191262.mp4`: search hint `제목이나 키워드로 검색해보세요...` appears as pane expands and the search/color/filter control group visibly shifts or shakes momentarily. app456 otherwise approved as good.
- **Correction:** one layout contract for split-result Studio Black Music Note and Suno Library across **both** mobile and tablet result widths, replacing the discontinuous mode-specific search/search-hint/filter layout during divider drag. Search + filter still grow together initially; filter caps at104px and shows label only once >=103px; refresh+7 colored dots and app456 centered search→left, fluid reset button preserved. Placeholder is always absolute with fade once search's own slot reaches >=200px, so it does not change layout width; focused search retains the 260px overlay and full X target. Pure scoped CSS; no React drag work/observer.
- **Source:** fixed SHA `45da1bafccd800604f5d39e2c632bd1e35825ab7`; source PR #416 merged `3160a660d731a21c4699c0fbce51841c6f48b5e1`; release trigger PR #417 merged and deployed as `efd56032e77f7915a192b1151578e746094af69e`, app-version **457**.
- **Quality verification:** targeted Music Note/Library UI+split TypeScript/Build [#39767537536](https://github.com/andrawing1212/soridraw-music/actions/runs/39767537536) SUCCESS; full product quality including TS/Build [#39767537285](https://github.com/andrawing1212/soridraw-music/actions/runs/39767537285) SUCCESS.
- **PREVIEW release verification:** canonical Firebase workflow [#39767924833](https://github.com/andrawing1212/soridraw-music/actions/runs/39767924833) SUCCESS: locked SHA `efd56032e77f7915a192b1151578e746094af69e`, Hosting PASS, exact index/build-hash PASS, live `https://preview.soridraw.com/app-version.json` reports 457, TEST/PRODUCTION refs and live index unchanged PASS, RTDB Rules deploy SKIPPED. No Functions/Workers/Cloudflare/D1, shared user-data writes or migrations; Stage416 OFF.
- **Remaining:** actual user physical pointer drag (slow/fast across mobile/tablet transition both ways) and placeholder fade/X test is pending; automated checks do not claim real UI acceptance. No TEST/PRODUCTION approval or promotion.
- **Next action:** user verifies app457 PREVIEW and reports whether the single mid-expansion shake has disappeared. If new failure, amend only split-result CSS.

---

## CURRENT — app457 eliminate responsive-mode search row shake SOURCE CANDIDATE (2026-10-22 KST)

- **Actual user videos:** 20261022-1049 and 20261022-1052 show Music Note result-pane buttons briefly shift when the search hint `제목이나 키워드로 검색해보세요...` appears mid-divider drag. The hint itself is absolutely positioned; root cause is the mobile-to-tablet content-mode boundary switching search surface between absolute and relative width and filter between app455 capped flex and older tablet sizing, while placeholder display also switches. This can look like old UI layered with new UI.
- **Fix in PR candidate:** add a single Studio Black split-result Music Note/Library top-controls geometry contract without `data-soridraw-responsive-mode` branch. Search + filter keep continuous `flex:1 1 42px`; filter max104px with threshold 103px label; refresh+color tray remains app456 unchanged. Inactive search stays relative width100, active search alone overlays max(260px,100%) with full X. Search glyph uses same 456 center-to-left function in mobile AND tablet. Placeholder is absolute display:flex throughout but opacity0 until search slot's own inline width >=200px, then fades in; never claims layout width. No extra observers or drag-time JS.
- **Version 457.** Frozen Worker Hosting version allowlist only, app209 source verifier and docs. **PREVIEW live remains app456 until gated deployment.** TEST/PRODUCTION unchanged. Protect split rAF/Generate, color dots/reset, Library playlist, local-first Music Note and shared user data, Stage416 OFF.
- **Next:** verify exact source TypeScript/Build/app209 split and product-quality workflows, plus browser seam 640–680 both directions, then user-approved Firebase PREVIEW Hosting-only release and exact remote app-version/hash checks. Actual logged-in user drag remains final acceptance.

---

## CURRENT — app456 Firebase PREVIEW Hosting deployed and verified (2026-10-22 KST)

- **Release:** User explicitly requested standard deployment of already-finished app456. Source PR #412 merged as `51116dcd6b4fd4afd4fc1c3279307b41b247b7ef`, status PR #413 merged as `2fc9bedd531b45152d6f7c3d17007f96cbeec013`, PREVIEW release trigger PR #414 merged at exact deployed `preview` SHA `b8135cae02749e1130dc045febd0d09dc909f1a0`. App version **456**.
- **UI scope:** For Studio Black split-result Music Note/Library: search magnifier centered while search/filter grow initially, then smoothly shifts toward left input inset once filter reaches 104px; reset/refresh pill interpolates 34→52px while icon/colored dots remain fixed. Existing app455 fluid row, app454 focused search overlay/X, split pointer/rAF/Generate preserved.
- **Verification:** source UI/split CI #39764253765 SUCCESS; product quality #39764253909 SUCCESS. Firebase canonical PREVIEW workflow [#39765270132](https://github.com/andrawing1212/soridraw-music/actions/runs/39765270132) SUCCESS: exact locked SHA `b8135cae...`, TypeScript/Build PASS, Hosting PASS, live `https://preview.soridraw.com/` exact index/build hash PASS, live `app-version.json=456` PASS, TEST/PRODUCTION refs and live HTML unchanged PASS, shared RTDB Rules deploy SKIPPED; no Functions/Worker/Cloudflare/D1 or user original data write/migration. Stage416 remains OFF.
- **Still pending:** User actual physical split drag/browser verification of icon center→left smoothness, reset pill width transitions, focused overlay/X, filter completion and reverse movement. CI/synthetic checks are not user-validated UI PASS. No TEST or PRODUCTION promotion. Next task: collect real PREVIEW app456 result.

---

## CURRENT — app456 source PASS and merged into preview; Hosting NOT deployed (2026-10-22 KST)

- **Actual source branch:** `preview` merge `51116dcd6b4fd4afd4fc1c3279307b41b247b7ef` from PR [#412](https://github.com/andrawing1212/soridraw-music/pull/412), fixed code SHA `439c4b0b7f655ff566e30e34e16eb89d5e652014`. Source app-version.json **456**. **Actual live Firebase PREVIEW continues app455** because user said to fix code quickly, not to deploy. TEST/main and PRODUCTION unchanged.
- **What changed:** under Studio Black split-result Music Note/Library, narrow search magnifier follows the centered button as search+filter grow together until the filter reaches its 104px cap, then smoothly shifts to a 16px left inset as search alone expands. The refresh/reset button slowly grows 34→52px using a row-relative width while its glyph/dots remain same size; no abrupt mobile/tablet reset width jump. Focused search still overlays 260px and X stays clickable.
- **Verified:** exact source PR CI [#39764253765](https://github.com/andrawing1212/soridraw-music/actions/runs/39764253765) UI/split TypeScript/Build **SUCCESS**, [#39764253909](https://github.com/andrawing1212/soridraw-music/actions/runs/39764253909) product quality TypeScript/Build **SUCCESS**. Isolated Chromium geometry 400–660px: right gap 0, reset smoothly grows 38→52px, search icon remains centered until 104px, then moves continuously to 16px, filter stops 104px. Not actual logged-in PREVIEW browser acceptance.
- **No change:** splitter rAF/pointer/Generate engine, React search data flow, Music Note local-first saves, Firestore/RTDB Rules, Cloudflare D1/Worker/Functions, shared user originals, Stage416 OFF; no user-data migration or backend deployment.
- **Next:** on explicit `프리뷰배포`, release full exact source app456 using the approved Firebase PREVIEW workflow after release checks; then test actual drag transitions both directions, focus/X and appVersion456. Never promote TEST or PROD without permission.

---

## CURRENT — app456 centered narrow search + smooth reset width SOURCE CANDIDATE (2026-10-22 KST)

- **User app455 real-video/photos:** layout is almost correct; magnifier remains left while filter has only a funnel icon, though magnifier should stay centered like the funnel until filter reaches its complete 104px label+chevron width. Color palette reset/refresh button also abruptly jumps in horizontal width during narrow→wide responsive change, while its glyph stays 16px.
- **Source patch:** CSS only in `studioLayout.css`: result-pane Music Note/Library controls (Studio Black split only) declare stable 100%-sized row inline-size query context. Reset button width grows continuously from 34px to 52px based on row width, glyph remains centered at 16px and `전체` text remains hidden, no color dots resized. Narrow result search slot inline-size context computes icon center until ~104px search width then fluidly interpolates to a 16px left inset by 160px, while focus/query keeps the existing left-anchored 260px overlay. Filter cap104 + app455 flex sharing preserved, no hard breakpoint-triggered icon swap. Non-split mobile/Classic, splitter/Generate, backend data unchanged.
- **Version:** app456 proposed; only app-version.json and frozen Worker **version allowlist** increment. Existing 455 verification scope fenced to its own CSS; new verifier asserts 456 styles. **No PREVIEW deployment requested or executed; current live PREVIEW remains app455.** Need PR CI PASS and user PREVIEW release instruction before Hosting. TEST/PROD unmodified.
- **Protected:** Stage416 OFF, Firestore/D1 RTDB rules, Cloudflare/Worker/Functions, shared canonical data, no new backend I/O, 60-sec Music Note batch save, app448 split pointer/rAF/Generate.
- **Next:** CI TypeScript, Build, app209 and split/quality; browser fixture narrow search center→left/reset smooth growth; user physical acceptance only after separately approved PREVIEW deployment.

---

## CURRENT — app455 mobile result search/filter continuous layout Firebase PREVIEW DEPLOYED (2026-10-22 KST)

- **Verified PREVIEW baseline:** source PR #409 merged `fa04c0bd12c5aacd8a7a148103377d31679c477c`; final source fixed commit `afd111bc69b8e0c17b9477d915e5b4b8d0291ff6`; release trigger PR #410 merged `02965d29a9184b1bf3f55f34af23a00d58052b96`, app version **455**.
- **User video app454 FAIL:** mobile-result top search, seven-dot color bar, and filter left packed with a visible gap on the right; while sliding split divider the entire row seemed to shift before the remaining search began resizing. User explicitly requests no right gap at first, search+filter share widening initially, filter expands from icon-only to text+arrow then locks; from there search alone grows without any pause; reverse on narrowing, mobile dots never change shape/width.
- **Exact change:** APP455_SPLIT_SEARCH_FILTER_CONTINUOUS_FLEX CSS scoped to Studio Black Music Note/Library *mobile-width result pane only*. Search and filter wrapper start `flex:1 1 42px`, filter capped `max-width:104px`; 7-dot tray remains unchanged intrinsic width; CSS container query on filter wrapper shows label/chevron only at 103px+; focused search still overlays at max(260px,100%) above palette as app454. Standalone mobile, non-mobile split, tabs, song list, splitter rAF/pointer/Generate untouched. App version 455; frozen Worker verifier Hosting version allowlist +455 only; app209 source checks updated (app454 rule boundary preserved).
- **Automated CI PASS:** search/split/TS/Build #39726623865 SUCCESS; product quality #39726623864 SUCCESS at fixed `afd111bc...`. Earlier `af930e6d...` control CI FAIL was an old app454 verifier accidentally scanning the new app455 CSS; corrected verifier scope without disabling app454 guard and rerun PASS.
- **Browser isolated-layout check (not real app):** Chromium mock at row widths 400..660px right gap 0; fixed palette 292px sample; filter grows from 48 to capped 104px and then remains constant; search grows continuously from 48 to 252px; active focus opens 260px overlay. Simulated fixture only; *user real browser UI not yet verified.*
- **PREVIEW release PASS:** canonical Firebase Hosting workflow [#39726868723](https://github.com/andrawing1212/soridraw-music/actions/runs/39726868723) SUCCESS with locked `02965d29a9184b1bf3f55f34af23a00d58052b96`: TS/Build PASS, Hosting PASS, PREVIEW HTML/build hash PASS, remote `app-version.json=455` PASS, TEST/PRODUCTION branch+HTML unchanged PASS, shared RTDB Rules `SKIPPED`. No Functions, Workers, Cloudflare, shared original user data, migration, Firestore/D1 change; Stage416 OFF.
- **Next:** user fast/slow real splitter drag in Music Note and Library across 430→660→wide; see if right gap is gone from very start, filter icon→text at full width without snapping, color tray remains same, search continues smoothly and reverse; search focus 260px/X and card actions. Real acceptance pending. TEST/PRODUCTION require separate approval.

---

## CURRENT — app455 split search+filter fluid-width correction SOURCE CANDIDATE (2026-10-22 KST)

- **User real-video verdict on live app454:** top-row controls are visibly left packed with blank space on the right at narrow split widths (e.g. 24s); dragging the divider has a visible snap/reposition when the filter changes to text, rather than one uninterrupted search growth. Need 3-control row filled from the first narrow pane frame.
- **Precise request:** at narrow pane, make search and filter BOTH share the row's spare width, preserving the exact mobile color tray, until the filter has enlarged enough to show icon+text+chevron. Thereafter cap color/filter widths, keep filter right aligned, and give all added/shrinking width to search continuously; reverse on narrowing. Preserve app454 clicked 260px search overlay over color dots. This is a Studio Black result-pane Music Note/Library layout change only.
- **Candidate:** passive CSS `APP455_SPLIT_SEARCH_FILTER_CONTINUOUS_FLEX` on page-mobile result width (<=660), search `flex:1 1 42px`, filter wrapper `flex:1 1 42px; max-width:104px`, mobile palette unchanged; wrapper-only CSS inline-size query shows filter text only once the button itself reaches >=103px, avoiding mode breakpoint snaps. Search field inactive fills its slot; active uses `max(260px, 100%)` overlay. Tabs, list, desktop/standalone layout and split engine untouched.
- **Preliminary local Chromium isolated-layout check:** 400/410/420/430/460/490/520/530/560/600/660px row: right gap **0px**, palette fixed 292px in isolated fixture, filter grows 48→104px and caps; search grows continuously 48→252px, active 260px overlay. This is **NOT live app visual acceptance**.
- **Protect:** app448 rAF/pointer/Generate, app453 UI outside narrow row, app454 overlay/X, backend/Rules/Cloudflare/Functions, shared data Local First, Stage416 OFF, main/production. No read/write/migration. Candidate branch only, PREVIEW live still 454 until CI/Hosting release.
- **Next:** CI TS+Build+app209/split+product safety, then Hosting-only PREVIEW after checks; user physical video acceptance. No TEST/PROD approval.

---

## CURRENT — app454 mobile result search overlay Firebase PREVIEW DEPLOYED (2026-10-22 KST)

- **PREVIEW source:** app454 source PR #406 merged as `943cd47417895dc27b5f7adceb0d0c573f862616` from original source SHA `587a08b91a87805485e16889c02f9849d3ac9d17`. Release PR #407 merged `8f93f680aaa3e8a378b1ec11677d5af775b17a90`. Current public version **454**; no TEST/PRODUCTION promotion.
- **User real video app453 feedback:** PREVIEW app453 generally improved; narrow right result pane search remains awkward intermediate width, clicked search too narrow for typing. User requested 42px search same as filter and right-expanding input overlay above unchanged mobile color bar only at mobile-size result width.
- **Completed:** appended passive `APP454_SPLIT_MOBILE_SEARCH_OVERLAY` CSS, matching *only* Studio Black Music Note/Library result pane page-mobile <=660px mode. Search slot row footprint stays **42x46px** with or without focus; search inner field opens **260px** rightward over existing color dots with active z-index; icon normal left inset on expansion, 32x32 full X click area from app453 retained. All seven dots, reset and filter never resize; >660px split and standalone mobile untouched. No splitter engine/drag tracking/Generate modification, no added server I/O.
- **CI:** targeted split/search/TypeScript/Build #39707889881 SUCCESS and product quality #39707889865 SUCCESS; frozen Worker verifier version 454 *allowlist only*, no Worker change.
- **Firebase PREVIEW release:** exact workflow [#39708218886](https://github.com/andrawing1212/soridraw-music/actions/runs/39708218886) **SUCCESS** for locked trigger SHA `8f93f680aaa3e8a378b1ec11677d5af775b17a90`, React TS/Build PASS, Firebase Hosting deploy PASS, live `preview.soridraw.com` exact index hash PASS, remote `app-version.json=454` PASS; TEST/PRODUCTION branch refs and live HTML unchanged PASS; shared RTDB Rules `SKIPPED`, no Worker/Functions/Cloudflare or shared user data changes; Stage416 OFF.
- **Still pending:** actual logged-in PC Studio Black Music Note/Library drag + click, 42px collapsed vs 260px focus, text and X interaction, color tray not shrinking, fast/slow split speed/pointer-up, user visual acceptance; do not call physical UI PASS from CI. Next one action: collect user's app454 PREVIEW observation; revise only scoped CSS if needed before TEST approval.

---

## CURRENT — app454 mobile-width split search overlay source candidate (2026-10-22 KST)

- **User real video report:** app453 PREVIEW overall better, but at minimum result-pane width search remains mid-sized; on click it cannot show typed query because too narrow. User explicitly requests exact same collapsed search width as 42px filter and a right-expanding search popup **on top of** the unchanged seven-dot color bar **only for mobile-size result pane**.
- **Source edit in PR candidate:** passive CSS in `studioLayout.css` scoped to Studio Black Music Note/Library result pane when page declares `data-soridraw-responsive-mode="mobile"` (<=660px content). Search slot remains 42x46 in the row whether inactive/active; inner search surface width 42 inactive, 260px on focus/nonempty query and layers above color bar, with proper left icon and full right X hit; palette and filter sizes untouched. Standalone mobile and >660px result pane remain app453. App version 454 plus Worker freeze verifier **allowlist only**.
- **Protect:** Lite split rAF/pointer/Generate, stored data, searches/backends, Stage416 OFF, Firebase/Functions/Worker/RTDB, main/production. No migration/read/write.
- **Status:** code candidate only; not deployed; targeted CI, browser real UI, user speed/pointer-up pending. Current live PREVIEW app453 until separately verified Hosting-only release. Next action: TS/Build/search/split quality, then PREVIEW-only real-use release; TEST/PRODUCTION unchanged.

---

## CURRENT — app453 Firebase PREVIEW Hosting DEPLOYED, UI real-use check next (2026-10-22 KST)

- **User direction:** for a strictly visual split UI defect, prefer a quick PREVIEW real-device test over a prolonged independent code-only audit. Source fix PR #403 merged `57ee51ef18bed307247c13f937f299a647bb3d24`; final source verifier SHA `0e9bf4e239d60a7f04d2841d229b691ef35ca6a6`. Hosting-only release trigger PR #404 merged `1aceae54d0ebb93affcf26fcb815e100b8243793`.
- **Verified release:** GitHub Actions #39706071655 **SUCCESS**. React TypeScript/Build PASS; PREVIEW Hosting deployed, actual `https://preview.soridraw.com/` index built artifact hash PASS, `app-version.json=453` PASS, TEST and PRODUCTION branch/live HTML unchanged PASS. Shared RTDB Rules deploy SKIPPED, no Functions/Worker/Cloudflare changes, no user data migration/write and Stage416 OFF.
- **User-visible fix:** Music Note + Library result-pane tabs fit available width rather than clipping behind forced 480px; mobile refresh+seven colored dots stay fixed in PC split widths with no `전체` text morph; filter keeps own geometry; only search stretches, magnifier anchored left; empty-focused/typed search X gets 32x32 hit box. Standalone mobile CSS and splitter drag rAF/Generate bar not changed.
- **Tests:** source/split CI #39705760899 PASS; product quality #39705760920 PASS after version allowlist extension only (`verify-435-preview-worker-release-artifact.mjs`). **Actual user visual and click behavior after app453 remains UNVERIFIED** — screenshots/video/fast+slow drag and X full-hit area need user physical check. This is not a claim of browser UI PASS.
- **Next one action:** user opens app453 PREVIEW in Studio Black Music Note and Library, tests narrow↔wide splitter, three tabs, all mobile dots, filter, left search magnifier, full X click; report any visible failing state. No TEST or PRODUCTION promotion without separate approval.

---

## CURRENT — app453 result top controls real-device repair (PREVIEW source candidate, 2026-10-22 KST)

- **Why:** user-provided app452 video shows cropped top tabs, magnifier centered after split drag, X click area working only partially, color tray changing from mobile refresh+dots to desktop `전체`.
- **Fix proposal:** one end-of-file CSS override inside Studio Black result-pane Music Note/Library only. Tabs shrink as a 3-column grid rather than remain 480px wide behind scrolling. Mobile refresh + colored dots remain fixed width at all pane widths, filter stays fixed with existing responsive behavior, search uses the remaining width with left-anchored magnifier, X uses an explicit 32×32 clickable target.
- **Protected:** Lite V2 splitter/drag/rAF and Generate bar, mobile standalone layout, all React data/state, shared user data, Firebase, Functions, Worker/Cloudflare, Rules, Stage416 OFF. Added source assertions in verify-209 only.
- **STATUS:** feature branch/PR candidate only; not deployed; TypeScript/Build/CI/browser geometry/real PC+mobile acceptance pending. Live PREVIEW remains app452. TEST/PRODUCTION unchanged. Exact PR source SHA must be audited before PREVIEW release.

---

## CURRENT — app452 PREVIEW Music Note / Library top controls and empty-search Cancel X deployed (2026-10-22 KST)

- **Current baseline:** `preview` source+release-trigger merge `176815fcb92b8d6b1791974472929f6abb8d1492`; product PR #400 merged source `7f05dda23cbb0333ac2e572f7c5529738e315667`, release trigger PR #401; public app version **452**.
- **User 27.9s video request:** dragging Studio Black divider left made Music Note/Library top three-tabs and color filter tray stretch; empty-focused search showed caret but no X. Both pages share the same CSS contract and the new UI is scoped to result-pane split widths.
- **Completed:** `FavoritesPage.tsx` / `SunoLibraryPage.tsx` add passive `soridraw-stable-mode-viewport` + `soridraw-stable-top-controls`; empty focus OR nonempty text shows X, cancel clears query, blurs and restores inactive state. `studioLayout.css` passive split-only selector keeps the three tabs fixed at 480px (viewport horizontal scroll if narrower), prevents color tray flex-grow (colors maintain intrinsic width and scroll when space insufficient) and lets search receive the changing available space. Search field reserves right-side X hit space even when empty-focused. Standalone/mobile original three-tab sizing and all existing colors/buttons remain untouched.
- **Absolute protected code:** `LiteStudioSplitWorkspace.tsx`, `StudioSplitEngineWorkspace.tsx`, `liteSplitWorkspace.css`, divider pointer/rAF, app448 Generate bar, backend/Rules/Cloudflare/Firestore user data all identical to previous preview. No new network read/write or server expense; Stage416 OFF. User has not yet provided a new fast/slow drag feel confirmation after app452.
- **Exact candidate CI PASS:** targeted app457 control/source/split/TypeScript/Build workflow #39701085092 SUCCESS and overall product quality #39701085089 SUCCESS at source SHA `9baadd0cc001950f2d5f9d1a31801cce5309ff98`. Existing `verify-209-search-persistence-mobile.mjs` checks both X paths and fixed layout. Existing `verify-303-studio-split-browser-history.mjs` PASS. Frozen Worker verifier extended **version allowlist only** to 452, no Worker change.
- **PREVIEW Hosting release:** canonical `.github/workflows/firebase-hosting-custom-preview.yml` GitHub run **#39701418484 SUCCESS** all 25 steps: app452 Hosting deployed; actual `preview.soridraw.com` `index.html` SHA and `app-version.json=452` match built artifact; Firebase shared RTDB Rules deploy **SKIPPED** from trigger false; no Functions or Workers deployed. TEST `main` remains `b13360df1bab52e2d3b746ea47dc4e3718eef85c`, PRODUCTION `fa81b02b695a8e935cdbbf8cab1efe1b2c9387f4`; TEST/PROD live HTML before/after unchanged.
- **NEXT:** user tests `https://preview.soridraw.com` Studio Black split Music Note + Library with fast & slow divider drag. Ensure top tabs do not stretch, color tray width doesn't grow, only search receives spare space. Click empty search X, cancel restores initial state; test with typed term too. PC 660px Result responsive handoff, tablet/mobile and actual speed remain **USER ACCEPTANCE PENDING**. No TEST/PRODUCTION promotion without required approval; no Codex usage in this work.

---

## CURRENT — app451 PREVIEW Master mode Apply USER CONFIRMED (2026-10-22 KST)

- After the app451 PREVIEW recovery release (#39695878693 SUCCESS), the user reported **`적용됐어.`** following the request to check the Master split-frame mode setting. Record **user-confirmed Apply success on PREVIEW**, resolving the previously reported blocking failure to apply at all. This report does **not explicitly establish** separate Guest/second-device real-time propagation, every-mode round trip, persistence across a subsequent reload, or tablet/mobile behavior; these remain scoped validation items rather than automatic PASS.
- Protect unchanged shared canonical user data, default RTDB Rules, Stage416 OFF, TEST/PRODUCTION and frozen app448 splitter and Generate layout. No new product code or deployment in this documentation checkpoint. No Codex usage.
- Next: leave app451 PREVIEW in place, optionally validate cross-page persistence and Guest/other-device propagation before requesting any TEST promotion. Do not deploy TEST or PRODUCTION without their required user approval.

---

## CURRENT — app451 Master saved mode / Studio cache repair deployed to PREVIEW (2026-10-22 KST)

- **User real-device video FAIL of app450**: Admin split performance Apply displayed red `다른 마스터의 변경이 먼저 적용됐습니다`; navigating away/back reverted to `품질우선`, Studio drag mode unchanged. Confirmed cause: old version-signal Remote Config bootstrap localStorage marker falsely treated newly added split parameter default revision0 as current server revision.
- **app451 product fix:** PR #394 merged code `f9a9ff10701056d70d1c8a5820dc8f7812ddfe96`. Existing Master-only callable gains authenticated `action:'read'` to return authoritative latest Remote Config template mode/revision before enabling Apply, without any write; successful Apply publishes existing RC template using ETag, returns revision and updates local Studio immediately. Stale conflict retries actual server read. Guest/signed-in Studio only checks missing split config via throttled bootstrap when splitter mounts, not on all app navigation or per drag; old cache revisions cannot overwrite a newer confirmed one. app version bumped to **451** for existing browser update.
- **CI PASS exact PR #394 head `1350b373c1db319760c2347946ac9ae41257db73`:** app451 dedicated remote-config/server-read+guest-bootstrap/ABA regression #39694892169 SUCCESS, frozen app408/448/Stage416 and general quality #39694892170 SUCCESS.
- **Release partial then recovered:** first PREVIEW run #39695334775 updated **only** existing `masterSetSplitFrameMode` Function then stopped before Hosting because strict inventory demanded an unrelated pre-existing `syncSunoLibraryLatest10Bundle` be ACTIVE. This was a pre-existing unchanged state, not newly broken by app451. Guard corrected via PR #396, merge `2b510ec77b2dd197bcec3935489a2720072cb867`, to require exact before/after state+updateTime parity on all unrelated Functions. Retry trigger PR #397 merged as `e0c3a4b535c870d48aae5910d9639428eed6a32a`.
- **FINAL PREVIEW RELEASE:** GitHub Actions #39695878693 **SUCCESS ALL 15 steps**: exact code/Build/TS/regressions PASS, existing Master Function only redeployed and confirmed ACTIVE, all unrelated Function inventory state+updateTime unchanged, Firebase PREVIEW Hosting `soridraw-preview` deployed, `https://preview.soridraw.com/` actual HTML SHA matched built artifact, TEST/PRODUCTION HTML and branch refs unchanged. No shared RTDB Rules PUT, no user data changes/migration, no new DB, no Cloudflare, no Stage416 activation.
- **Remaining:** user has not yet re-tested actual logged-in Master Apply then navigation and Guest/other-device Studio after app451; mark `PREVIEW USER ACCEPTANCE PENDING`. Mock/CI/backend deployment PASS is not direct logged-in UI acceptance. 100k live RC costs unmeasured; feature reuses existing app-wide listener plus bounded Studio-first bootstrap. No Codex use.
- **Environment:** `preview` currently at release `e0c3a4b535c870d48aae5910d9639428eed6a32a` before docs checkpoint; `main`/`production` and TEST/PRODUCTION hosting unchanged. Stage416 still OFF. Old PR #383/#386 unsafe shared-RTDB Rules draft must stay unmerged.
- **Next:** actual Master opens `preview.soridraw.com/admin/app-settings`, sets 성능우선→적용, navigates away/back confirms current applied still 성능우선, then Studio split performance changes, then 보통/품질우선 and guest second browser. If FAIL capture exact red error/text; fix narrowly before TEST promotion.

---

## CURRENT — app451 urgent fix for app450 Master setting reset, PREVIEW candidate (2026-10-22 KST)

- User supplied a 34s real PREVIEW video of Admin > App Settings. **Actual failure reproduced:** selecting performance/normal then Apply shows red `다른 마스터의 변경이 먼저 적용됐습니다`, switching pages resets to `품질우선` and Studio does not change. This is NOT a saved success; app450 live PREVIEW user acceptance FAIL.
- **Root cause:** app450 `versionSignalService.ts` reused an old persisted `soridraw_stage5_rc_bootstrap_complete_v1` marker, so newly added app450 setting was not initially fetched on devices with previous app cache. UI incorrectly treated default mode/revision=0 as current server truth. Once server Remote Config revision exceeds 0 the callable rejects expectedRevision 0 as stale (correct server safety, broken client loading).
- **Fix branch:** `fix/app450-master-server-reload` based on last deployed PREVIEW HEAD `8704250541e618f5577d7bc8f9cae232cf615568`, PR #394. App version **451** to ensure real browsers load new code. Master-only existing callable adds `action:'read'` server truth via authorized `admin.remoteConfig().getTemplate()` on Master settings entry, zero writes; Apply still requires same Master Auth+Origin, ETag protection, revision guard. UI blocks Apply until true server read, uses authoritative returned mode+revision, on successful publish immediately updates local Studio mode/event, refreshes from server after stale conflict. **No new callable**.
- Guest/signed-in Studio reuses the existing Remote Config listener. Only when split UI mounts, missing new parameter triggers at most a one-off, 24h-throttled bootstrap fetch so old version-signal cache cannot conceal the newly published setting; newer confirmed revision cannot be rolled back by older cached RC events. No per-drag request or extra socket. app448 split CSS/generation layout unchanged.
- New tests `scripts/verify-451-split-mode-client-reentry.mjs` simulate old bootstrap flag, server rev5, Studio rev0 cache, server fetch, revisits without more fetches, and regression of mode rollback after updated rev. Extended `verify-450-remote-config-master.mjs` checks Master read auth, no publish, saved value after route revisit. React/Functions TS/Build and protected CI must pass before PREVIEW redeploy.
- Release workflow only updates the already deployed `masterSetSplitFrameMode` and Firebase PREVIEW Hosting; checks all unrelated Functions inventories and TEST/PROD unchanged. No shared RTDB Rules, no Cloudflare, no shared user data mutation, no Stage416 activation, no new DB. Until release SUCCESS app450 live remains broken and app451 is NOT yet deployed.
- Next: exact final CI PASS → merge PR #394 into preview → trigger PREVIEW-only release via existing guarded workflow → verify actual PREVIEW artifact and Master settings reentry, then user repeat physical click. TEST/PRODUCTION untouched without approval.

---

## CURRENT — app450 PREVIEW DEPLOYED via EXISTING Remote Config, no shared RTDB Rules change (2026-10-22 KST)

- **User instructed immediate application** of Admin > App Settings split performance control. Source PR #391 merged at `fc64b6a1747902a8645207d81cdf55d36662e81e`, release trigger PR #392 merged at `910861e79d67264c49e056d331da8846f518618a`.
- **GitHub Actions PREVIEW release #39690606880 SUCCESS**: exact source locked, React TypeScript and Build, Functions TypeScript and Build, navigation 214, split app448 303, Master ETag/ABA negative tests PASS; existing Functions inventory read before/after, **only new `masterSetSplitFrameMode` Function** deployed to Firebase project `soridraw-app-866a5`; Firebase Hosting `soridraw-preview` deployed to `preview.soridraw.com`. GHA verified exact deployed HTML SHA and unchanged TEST/PRODUCTION HTML and refs. No RTDB Rules deploy, no Cloudflare change, no shared user data mutation.
- **App version:** `public/app-version.json` is now `450` in released Hosting. Master card three modes unchanged: 성능우선, 보통, 품질우선; only Master can Apply. Function reads one canonical user role record per Apply, fetches/publishes the existing Firebase Remote Config template with **ETag protection, no force**, per-environment `{mode,revision}` to reject stale/ABA. Default enabled environment PREVIEW only, later TEST/PRODUCTION explicit trusted authorization; old TEST/PRODUCTION code and shared originals untouched.
- **Delivery:** existing app-level `versionSignalService` already opens Remote Config realtime on supported hosts; app450 reuses same connection and version-signal service for Guest+signed-in Studio. **No new RTDB subscription/DB/Rules, no per-drag request**, pointer-up deferred change preserves frozen app448 Generate/split logic.
- **Verification LIMITS:** automatic/build/Firebase deployment and static site verification PASS; direct Master login/Apply, Guest+other-device actual realtime reception, tablet/mobile responsiveness, 100k-socket usage/actual Firebase RC bill not performed in this assistant turn. The PREVIEW site could not be independently opened through the public web access tool, though GitHub runner `curl` verified exact HTML. Mark **PREVIEW USER ACCEPTANCE PENDING**, not TEST or PRODUCTION ready.
- **Historical drafts #386 and #383** based on unsafe default shared RTDB Rules design remain DRAFT/unmerged and MUST NOT be used. Their old FAIL does not apply to this new Rules-free delivery, but still documents the rejected architecture. No destructive data change, Stage416 OFF.
- **Next**: user opens https://preview.soridraw.com/admin/app-settings as Master, switches 성능우선→보통→품질우선, checks second Guest Studio/browser and signed-in Studio (including mid-drag update), plus mobile/tablet. On success and separate user TEST deployment approval, promote exact verified code; never merge historical Rules draft.

---

## CURRENT — app450 simplified via EXISTING Firebase Remote Config, release candidate QA (2026-10-22 KST)

- User explicitly directed immediate implementation instead of further expansion. Work on `fix/app450-existing-remote-config-fast`, branch from PREVIEW `1332254e140ef5c8dc3e60d06ef4cc9719367729`. New DRAFT PR #391. PREVIEW Hosting last confirmed app448 until a verified release workflow runs. `public/app-version.json` becomes **450 only in candidate**.
- **Product:** Admin > App Settings retains existing Master-only 성능우선/보통/품질우선 control. New control reuses the already-mounted Firebase Remote Config realtime listener in `src/services/versionSignalService.ts` for Guest and signed-in Studio. No new RTDB listener/socket, no new database, no shared default RTDB Rules change, no user data migration, no Cloudflare change. On mid-pointer change still applies after pointer-up, preserving app448 frozen geometry and Generate 4px.
- **Master Apply:** `functions/src/masterSplitFrameMode450.ts`, precise one-callable isolation. Canonical `users/{uid}.staffRole='master'`, trusted Origin/environment match, default PREVIEW-only server allowlist, ETag-protected `admin.remoteConfig().getTemplate()/publishTemplate(template)` without force, per-environment `{mode,revision}` default Hybrid 0, optimistic revision guard prevents ABA/stale two-Master Apply; publishes no Firestore/RTDB data write. Same artifact permits separately approved TEST/PRODUCTION environment switches without code fork.
- **Release preparation:** dedicated GitHub `.github/workflows/preview-app450-remoteconfig-release.yml`, trigger-only, scoped to exactly `masterSetSplitFrameMode` plus Firebase PREVIEW Hosting, no Rules/Worker/migration, checks Functions inventory and protected branch/site response; release has NOT yet been triggered. PR QA `.github/workflows/verify-app450-existing-remote-config.yml` covers TypeScript, Build, 214, 303, 418/434, Master conflict/ABA, isolated one-callable stage. Final head QA and live Firebase principal permissions still need verification before any claim of deployment.
- **Old app450 audit:** PR #386/#383 remain DRAFT/unmerged, their shared RTDB Rules method FAIL/BLOCKED and never deployed. New candidate entirely removes the need for their Rules PUT; it does not approve those old drafts. MASTER security and existing private menu RTDB ACL unchanged.
- **Protected:** Stage416 OFF, shared original user data unchanged, main/PRODUCTION unchanged, no Codex usage. PREVIEW-only if exact QA and deployment complete; if backend upload/verification fails stop and report partial, do not claim success.
- **Next:** stabilize PR #391 CI; merge complete PREVIEW code only after passing protected QA; trigger scoped PREVIEW release with exact source SHA; verify real site, no PROD change, Master/Guest multi-device acceptance pending if not observed.

---

## CURRENT — app450 separate audit FAIL; shared Rules release prohibited (2026-10-22 KST)

- **Independent audit result received from the user:** overall app450 release **FAIL**, even though source, Emulator and CI checks mostly PASS. Fixed candidates DRAFT PR #386 `7516a826e562a2c18eb9f6614dbf0f99ddd9773c` and read-only backend-prep PR #383 `e365b0512d419ce7b4cda13d897b84c74853e273` remain UNMERGED and UNDEPLOYED. The 7 areas audited: guest/auth subscribe PASS source/mock; Admin/Master standard CAS PASS source/mock; exact additive candidate Rules + app448 unchanged PASS; **100k cost FAIL unmeasured, promotion FAIL, shared Rules safe deploy P1 FAIL**.
- **P1** shared RTDB Settings Rules `PUT` is a whole-Rules overwrite with **no proven atomic conditional update**; the Emulator showed stale `If-Match` is unsafe there. Double GET and GitHub concurrency cannot prevent concurrent Console/CLI/service-account rules edits. **DO NOT deploy default RTDB Rules**. PR #383 also pins the old Function source blob; cannot release final #386 code through it.
- **P2** mode-only Master compare admits ABA A→B→A; SDK's first reconnect snapshot may be local cache; hard `environment !== preview` blocks same-artifact TEST/PRODUCTION promotion; 100k additional connections/billing and physical devices unverified.
- **New safely documented investigation:** `DOCS/APP450_AUDIT_FAIL_RELEASE_ALTERNATIVES.md` compares exclusive shared-Rules writer proof (unavailable) against one **new dedicated RTDB signal-only instance** with independent Rules, no canonical data copying, atomic `{mode,revision}` record, and explicit 100k extra-socket cost gates. This is **design only**; no dedicated instance was created and no new billing authorization was given.
- **Protected:** PREVIEW last-live Hosting app448, Stage416 OFF, shared user original data untouched, main/PRODUCTION unchanged. This work has DOCS-only GitHub commits, no Firebase/Cloudflare deploy and no further Codex usage.
- **Next:** verify concrete isolated-signal RTDB cost/limits, practical admin bootstrap and explicit owner approval for any additional billable resource. If not approved, remain release BLOCKED until enforceable exclusive shared Rules writer proof. Independently review a new fixed-SHA source candidate only after safe architecture selection.
- **Progress:** Stage416 1/4·25% OFF; historical app speed 5/5·100%; app450 2/5·40% release milestones, FAIL and not deployed.

---

## CURRENT — app450 exact-SHA independent audit handoff #388, no deployment approval (2026-10-22 KST)

- **Actual preview HEAD before this docs-only checkpoint:** `1a7aea39b3b4ebcee7adb627f4335d2ef27bbac5` (latest release-state docs, NO new product code/RTDB Rules live deployment); last confirmed Firebase PREVIEW Hosting is still app448. main/PRODUCTION untouched.
- **Fixed unified candidate:** DRAFT/unmerged PR #386 exact final source SHA **`7516a826e562a2c18eb9f6614dbf0f99ddd9773c`**, supersedes earlier intermediate `515bc8...` in historical sections. Combined test GitHub Actions `39675950774` and `39675950941` **SUCCESS** at final SHA. Includes guest/auth scalar listener, `.info/connected`/offline readiness, Master `expectedMode` atomic scalar transaction, strict guest leaf RTDB Rules, isolated Function package. App448 splitter/CSS source untouched. Success is CI/mocked/RTDB demo emulator **not** live acceptance or Work independent audit.
- **Codex release preparation:** DRAFT PR #383 at `e365b0512d419ce7b4cda13d897b84c74853e273`, CI `39670790334` PASS. GET-only fail-closed script deliberately never writes or deploys, and still pins old PR inputs; unsafe to use without repin and independent release verification.
- **This follow-up:** direct GitHub source/ACL/API docs review completed; compared old and isolated Master permission checks, final PR diff and protected tests. Created **GitHub issue #388** (https://github.com/andrawing1212/soridraw-music/issues/388) for *separate independent Work auditor*, with exact SHAs, pass/fail criteria, costs and STOP reasons. **Issue creation is NOT a Work audit run or Work PASS.**
- **P1 RELEASE STOP:** official Firebase `/.settings/rules.json` REST PUT replaces full shared RTDB rules. Generic data ETag does NOT prove special Rules Settings endpoint CAS; emulator stale If-Match overwrote an unrelated rule, and no authorized real server writer was invoked. Shared Rules PUT / Functions / Hosting cannot be promoted. The baseline RTDB source has no reusable preexisting publicly readable guest setting leaf.
- **P2 UNVERIFIED:** mode-only concurrent-Master compare-and-set has ABA possibility; fresh server confirmation vs locally cached snapshot on reconnect, real SDK offline behavior, PC/tablet/mobile and 100k RTDB subscriptions/load/billing require independent and user testing. In-service shared original user data unchanged, Stage416 OFF.
- **Next exact action:** hand off issue #388 and PR #386/#383 to *separate* Work auditor in read-only mode. Review PASS/FAIL by source/security/cost/release; no mutations or app450 deployment until Work + separate safe Rules release mechanism pass. Codex 22% usage remaining when last reported; no new Codex usage in this work.
- **Three metrics:** Stage416 1/4·25% OFF; previously accepted speed effort 5/5·100% historical; app450 2/5·40% release milestones (source candidate verified, independent Work and safe deployment outstanding).

---

## CURRENT — app450 unified audit candidate CI PASS, Work and live release BLOCKED (2026-10-22 KST)

- **Current verified PREVIEW baseline:** `53ca74357e344b4648f5d8a93db0e3cbcd6c7e58`, last confirmed Firebase PREVIEW Hosting app448. No app450 source, shared Rules, or Functions deployed. `preview` changes here are DOCS ONLY. main/PRODUCTION unchanged.
- **Unified product+security candidate:** DRAFT PR #386, exact head `515bc8b3e36f37d886bbe42def9846048e125216` (unmerged). It combines guest/authorized scalar listener, browser offline + RTDB `.info/connected` fail-closed Master readiness, reconnect scalar confirmation, client `expectedMode`, server Master-only RTDB atomic transaction conditional on current expected mode, hard PREVIEW-only write gate, exact public guest scalar leaf Rules and isolated single-Function artifact. app448 CSS/drag code unchanged.
- **CI verified on that exact combined SHA:** #39674743372 SUCCESS (guest ACL emulator, legacy 418/434/450, actual service offline mocked fixture, app448 303, React/Functions TS, Build); #39674743324 SUCCESS (atomic Master stale Apply mocked fixture, isolated Node22 package only one Function, React/Functions TS, Build). **NOT independent Work, physical device or production proof.**
- **Historical Codex Medium backend preparation:** DRAFT PR #383 source `781edfcb04927ffe340228b3e8ba1af7e52ba6b4`, supplemental CI head `e365b0512d419ce7b4cda13d897b84c74853e273`, read-only tests #39670790334 PASS, old product quality #39670790347 PASS. Original PR #383 immutable SHA guard pins PR #379/#380/#381, **not new PR #386**. Never replay release packet on new source without separately audited exact pins.
- **Critical P1 STOP:** RTDB `/.settings/rules.json` atomic/CAS full-tree conditional update remains unsupported/unproven. Emulator stale If-Match led to lost concurrent ACL sibling, real server never tested with writes. No permitted live PUT, Function deploy, Hosting deploy, bulk user data operations or TEST/PRODUCTION promotion. Code CI cannot override this STOP. Future release needs endpoint-specific audited atomic protocol or verified exclusive writer.
- **P2 pending:** true physical online/offline RTDB SDK cache freshness, two Master real device test, ABA-safe revision sequence, 100k listener bandwidth/billing and old TEST/PRODUCTION client tests are NOT complete. The mode-only RTDB transaction prevents stale conflict when values differ, not ABA.
- **Codex usage:** user reported 22% left for current 5-hour limit. Following that report, only direct GitHub edits and GitHub CI (no further Codex invocation). High remains reserved. Stage416 OFF, Stage416 1/4·25%; historical app-speed 5/5·100%; app450 2/5·40% release milestones because Work/security deployment/user PREVIEW acceptance remain incomplete.
- **Next:** independent Work read-only PASS/FAIL on exact PR #386 `515bc8b3e36f37d886bbe42def9846048e125216`, and separate read-only audit of PR #383 release STOP proof. Any FAIL: scoped fixes in development branch, no TEST promotion or shared data mutation.

---

## CURRENT — app450 Guest+Rules emulator PASS, isolated Function artifact PASS; deploy safety still BLOCKED (2026-10-22 KST)

- User instructed continuation using **Medium first; Codex High reserved at most one run**. No Codex session invoked here; ChatGPT changed source only on unmerged feature/draft branches, not preview/main/production.
- **Source PR #379** exact head `f156ea7a382ffbe992fbeeb331405af49ba3542f`: Guest Studio subscribes to environment-only RTDB mode via shared ref-counted listener, no Auth needed and signed-in navigation shares same listener. Cancel/error resets Master-ready, online/visibility triggers reconnect. app448 pointer/Generate/CSS unchanged. Source Actions **#39664846545 and #39664846656 SUCCESS** (TypeScript/Build/split/static + product regressions). Source branch is UNMERGED.
- **Shared Rules PR #380** exact head `2651575eb452b55d703a8504a67bb3ca2f5b1aaa`, draft BASE `feature/app450-guest-policy-medium`, one Rules file additive child, parent read false/client write false; only preview/test/production scalar leaves public-readable; unknown children denied. Exact candidate GitHub Action **#39665345869 SUCCESS** on merge tree `c6dcd43`, based on source `f156ea7`: strict 418/434/450 test, frozen 303, React/Functions TS, Build, RTDB *demo emulator* PASS. Emulator asserted exact loaded Rules and demonstrated three Guest scalar reads, private/menu/parent reads denied and guest writes/deletes denied. Earlier emulator runs failed due stale PR merge base using `auth=owner` seed; superseded by final PASS. NO REAL DATABASE WRITES. Earlier auth-only draft #375 stays unmerged and is superseded for guest scope.
- **Targeted Function packaging PR #381** exact head `a83e8bef059eac29060e90223ccb01e651b5777a`, DRAFT and UNMERGED. Extracts existing `masterSetSplitFrameMode` to standalone `functions/src/masterSplitFrameMode450.ts`, normal index re-exports, preserves Master check/Origin-env/PREVIEW-only guard/one RTDB write, creates isolated Node22 artifact with exact one export and locked dependencies. **#39666428636 SUCCESS** isolated package, TypeScript/Build, app448 split/214; **#39666428842 SUCCESS** existing product/Rules-readonly regression. First packaging run failed from false positive matching Stage416 name in a comment; corrected by compiled runtime import allowlist. Stage package build PASS is NOT Function deployment.
- **Release safety remains P1 BLOCKER:** Safe shared Rules actual GET→reGET→conditional conflict-proof PUT→postGET full parity, isolated Function targeted live deploy and inventory rollback design are NOT implemented/audited/live. Read-only `scripts/verify-450-rtdb-release-prepost.mjs` checks drift but no live PUT, so there is no approved deploy route. Firebase REST Rules PUT replaces the full tree; double GET alone cannot protect a concurrent writer. Must validate ETag/CAS or approved exclusive-writer guarantee before any live Rules update. Work independent security/audit still NOT performed for these new candidates. No PREVIEW Hosting v450, no 10万 subscriber measured cost, concurrent Masters/physical devices unverified.
- **Protected status:** PREVIEW Hosting remains app448 release source `b57c8f61eef364e03b1fa8f3fe07dd7d29e5fb31` per last verified deployment. No app450 Functions/Rules deployed, no worker/D1/Firestore/shared canonical user data writes/migrations. TEST/main and PRODUCTION unchanged at last read. Stage416 remains OFF.
- **Next ONE task:** independent Work fixed-SHA review of PRs #379/#380/#381 and the actual emulator/job logs; if PASS, separately design and audit a fail-closed conditional shared Rules+targeted Function deployment workflow before any PREVIEW rollout. Stop on FAIL and repair only proven scope using Medium. High remains unspent.
- **3 progress measures:** Stage416 1/4·25% OFF; historical app speed 5/5·100% (older accepted work, not fresh device test); app450 2/5·40% by 5-phase release path (design/source automatic validation done, independent audit/security live release PREVIEW/device acceptance unfinished).

---

## CURRENT — app450 independent Work audit FAIL, P1 guest + backend release blockers (2026-10-22 KST)

- **Latest event:** The user supplied the independent audit's final **FAIL** for pinned PREVIEW `ae5f8b3d9db9b3526b4fa98c44e81bfd985ce32e` and shared Rules DRAFT PR #375 head `5101437eeaf2e18045b52173faebfe5d5b9218db`. Source Master-only authorization/legacy ACL comparisons PASS; **release NOT approved**. Earlier "Work not performed yet" entries are historical.
- **P1 Guest:** Guest access to `/studio` is supported but the app450 RTDB scalar is currently subscribed in the signed-in menu lifecycle and the isolated Rules node only permits authenticated read. Thus "all users" misses online guests. Correct scope is compatible signed-in AND guest Studio sessions; preserve privacy by authorizing at most the exact environment scalar node, never opening the shared `publicSync` parent/root/private collection; subject to separate independent Rules security audit.
- **P1 backend release:** Currently only source CI and read-only Rules tests passed. No approved reusable workflow to GET/reGET/add-only exact one shared node, PUT with conflict protection/after-GET parity and fail-closed recovery, plus deploy only `masterSetSplitFrameMode`. Existing PREVIEW Hosting workflow is insufficient. Shared RTDB Rules cannot be blindly overwritten; do not merge PR #375 unchanged or deploy Function/Rules/Hosting before further review.
- **P2:** Two Masters, stale UI, realtime errors/reconnect, Guest/auth transitions and actual Firebase Rules Emulator denied/access tests unproven. 100k listener/startup/broadcast total cost **unmeasured**, not automatically zero. The one RTDB setting write on Master Apply and app448 split visual engine baseline remain protected.
- **Deployment/data:** Last confirmed PREVIEW Hosting **app448**, release source `b57c8f61eef364e03b1fa8f3fe07dd7d29e5fb31`; app450 Function/RTDB Rules/Hosting NOT DEPLOYED. TEST main `b13360df1bab52e2d3b746ea47dc4e3718eef85c` and PRODUCTION `fa81b02b695a8e935cdbbf8cab1efe1b2c9387f4` remained unchanged at last read. No user canonical data migrations/copies/backfills/deletes; Stage416 OFF.
- **This development turn:** code/Rules/backend left untouched. A docs-only corrective task handoff is being prepared for Codex at `DOCS/NEXT_CODEX_TASK.md`; it is **NOT** implementation, CI PASS, deployed or independent re-audit. Do not report correction PASS.
- **Next:** isolated guest-safe signal/RULES candidate + tests on preview task branch, then separate fail-closed exact backend release workflow; pin both SHAs, independent Work re-audit PASS, controlled PREVIEW backend deployment and physical PC/tablet/mobile guest+Master/2-session validation. No TEST/PRODUCTION without explicit later approval.
- **Progress (three required scopes):** Stage416 **1/4·25%** inactive; previously accepted app-speed effort **5/5·100%** historical only; app450 5-phase path **2/5·40%** (design and source automated QA done; independent audit FAILED and correction not started).

---

## CURRENT — app450 backend audit candidate ready; Firebase deploy not approved by independent Work (2026-10-22 KST)

- User approved continued PREVIEW work. Final UI: 관리자 → 앱 설정, Master-only 분할바 프레임, 성능우선 / 보통 / 품질우선. Existing app448 splitter stays frozen.
- Source PR #366 and split QA #370 previously PASS. Dual-write risk removed by PR #372 merged de97309c889d03e1d066ab2f363f912f8e3a84fb, CI #39650847101 SUCCESS: Master Apply writes ONE authoritative small RTDB mode per environment, not a second Firestore document; clients subscribe only to their environment scalar (unknown hosts have no new listener).
- Exact shared ACL guard PR #373 merged abff554f2af981b2dd9b0c75aed58551d62ce190, CI #39651918094 SUCCESS. It includes new strict negative tests, read-only live Rules comparison and candidate builder preserving the actual live tree. Legacy publication/like Rules compatibility PR #374 merged f55bbee6aa2e2812a426d70d027d3bf266ca125b, CI #39652598594 SUCCESS: unrelated Rules releases do not create/delete the Master node.
- Final shared RTDB Rules draft PR #375 head 5101437eeaf2e18045b52173faebfe5d5b9218db, CI #39653108137 SUCCESS. Exactly one signed-in-read/client-write-denied publicSync/splitFrameModes sibling added. Existing ACL unchanged. Historical draft #367 closed unmerged as superseded by #375.
- Independent Work audit NOT performed in this conversation. Draft #375 unmerged. Current PREVIEW Hosting remains app448 at release b57c8f61eef364e03b1fa8f3fe07dd7d29e5fb31; new Function and shared RTDB Rules NOT deployed. Existing Firebase Hosting pipeline has no targeted Master callable deployment capability.
- Costs: one Master auth role read + RTDB W1 per Apply, Firestore setting write 0, per-page D1/Firestore read 0; one extra tiny RTDB listener per signed-in app session. Actual 100k listener cost and full real-device matrix unmeasured.
- NEXT: independent Work fixed-SHA source+PR375 audit using DOCS/WORK_AUDIT_CHECKLIST.md; fail-closed reusable targeted Functions+exact-one-live-RTDB-rule release gate (double live GET, preserve original tree, verify after), then PREVIEW Hosting version450 and actual two-client/PC/tablet/mobile testing. Main/PRODUCTION unchanged, no data migration or Stage416 enablement.

---

## CURRENT — app450 분할바 프레임 source+QA PASS, PREVIEW backend release SECURITY BLOCKED (2026-10-22 KST)

- **Latest user instruction**: Continue app450 and deploy to PREVIEW, UI located under **관리자 페이지 → 앱 설정**. Title **분할바 프레임**, **성능우선**=pure-pane, **보통**=local-responsive, **품질우선**=pure-pane-hybrid. Only Master sees this card and only Master can Apply; regular Admin retains existing App Settings without frame control. User did not approve any TEST/PRODUCTION release or changes to shared canonical data.
- **Source merged on `preview`**: feature PR #366 merged commit **`93e95f3fefde5ba1bed6108455fe7142039ce3f3`**. Last source head `c74e234895e8ee3ad4fe8c261b1323990554cd2e`, GitHub product quality Actions **#39647560757 SUCCESS** (React TS, Build, Functions TS, read-only live shared RTDB Rules gate), post-merge quality **#39647926902 PASS**, Follow-only **#39647926818 PASS**, Stage416 readonly **#39647927060 PASS**.
- **App450 QA complete**: existing split QA trigger PR #370 merged `8a9b3e5f8d0a9420586c50cfcb967ce21112d37f`. Existing `scripts/verify-303-studio-split-browser-history.mjs` now runs frozen app448 split contracts AND imports `scripts/verify-214-navigation-visibility-sync.mjs` app450 Master policy checks. Workflow **#39648490129 SUCCESS**: split+admin policy, TypeScript and Build PASS. Static test, not live two-client/desktop/tablet/mobile fanout.
- **What changed / protected**: `AdminAppSettingsPage.tsx` mounts the Master-only `MasterSplitFramePanel`; `MasterPermissionsPage.tsx` is byte-exact unchanged. Only three existing drag engine values are selectable; `LiteStudioSplitWorkspace.tsx` app448 pointer-up/generation bar geometry/CSS unchanged. Global mode is committed on the next animation frame AFTER pointer-up cleanup. Applied UI mode follows confirmed RTDB snapshot, not optimistic callable acknowledgment, to avoid concurrent Master stale mode; cannot Apply before a real server snapshot. Default `pure-pane-hybrid` unchanged unless Master applies. Stage416 OFF.
- **Backend candidate, NOT deployed**: `masterSetSplitFrameMode` new Functions callable merged as source only. Server requires `requireMasterCaller`, exact allowlisted mode and Origin/env match, PREVIEW-only enabled by default; one merged app_settings/navigation_visibility Firestore write + one RTDB small publicSync/splitFrameModes/[env] write per Apply. This is an environment-scoped operational setting, not canonical user data.
- **Shared RTDB Rules audit blocker**: security PR #367 remains **DRAFT/UNMERGED** at `2f4e74d3bfb1f16a8e00daeaa28467e9ff221267`. Source-only structural comparison confirms **one exactly specified authenticated-read/client-write-disabled sibling** and NO other existing ACL changes. However existing live Rules gate `scripts/verify-418-rtdb-rules-delta.mjs` and release candidate `scripts/verify-434-publication-rtdb-additive.mjs` accept only previously approved exact additive nodes; they currently DO NOT permit this new node. DO NOT bypass, alter live Rules or do a full snapshot overwrite. Add exact-negative-self-tested scope to a separately audited, reusable backend release path and verify current shared live Rules + old TEST/PRODUCTION contracts first.
- **Backend deployment gap**: canonical `.github/workflows/firebase-hosting-custom-preview.yml` uploads PREVIEW Hosting and optionally an old strict 434-only RTDB Rules candidate, but it **does not deploy the new `masterSetSplitFrameMode` Function**. Do NOT deploy Hosting alone or claim success based on source merge; this would be an incomplete user-visible function. Need independent Work audit, approved Functions-specific/shared-RTDB exactly-additive release sequence, then Firebase PREVIEW Hosting release with app450 version and live two-session Master/PC/mobile checks. Never use Stage416 full backend release for unrelated app450.
- **Costs**: new function uses no per-page Firestore/D1 read, only Master Apply W1 Firestore+W1 RTDB; app root adds **one very small authenticated RTDB listener per signed-in active app session**, no polling/per-drag requests. Extra initial RTDB transfer and up-to-100k concurrent listener broadcast costs NOT MEASURED. No claim of zero RTDB cost. Guest Studio, session recovery and mobile full-device tests NOT VERIFIED. Offline/old clients cannot immediately switch.
- **Live environment**: PREVIEW Hosting remains **app448** verified earlier by Firebase run #39579346778, exact deployed source `b57c8f61eef364e03b1fa8f3fe07dd7d29e5fb31` (later GitHub code/doc commits are not the live Hosting artifact). New Functions/Rules/Worker/Firestore/D1/user data never deployed or rewritten. TEST `main` `b13360df1bab52e2d3b746ea47dc4e3718eef85c` and PRODUCTION `production` `fa81b02b695a8e935cdbbf8cab1efe1b2c9387f4` unchanged as checked before. Direct live backend postdeploy check remains pending.
- **Audit status**: ChatGPT GitHub source review found and fixed pointer-up capture ordering and stale concurrent Master UI state (contained in PR #366); source ACL structural check PASS but **independent Work audit NOT PERFORMED**. This is a release blocker, not a completed PREVIEW deployment. Stage416 1/4·25% OFF, app448 user-accepted baseline protected. No further migration, backend push, or TEST/PROD promotion until guards pass.

---

## CURRENT — app450 최종 위치: 관리자 → 앱 설정, 적용 권한 Master 유지 (2026-10-21 KST)

- **Latest user correction 2026-10-21 23:06 KST:** “위치를 그냥 관리자페이지 앱 설정으로 다시 옮겨줘”. Placement is now **Admin page → App Settings**, NOT Master permissions. This modifies placement only; Master-only Apply permission remains server-enforced. Options/title unchanged: **분할바 프레임**, **성능우선**=pure-pane / **보통**=local-responsive / **품질우선**=pure-pane-hybrid.
- **Open source PR #366** `feature/app450-master-split-frame-control`: restored `MasterPermissionsPage.tsx` byte-identically to preview baseline, inserted `MasterSplitFramePanel` under `AdminAppSettingsPage.tsx`, hides panel unless cached authoritative profile indicates `staffRole=master`; `masterSetSplitFrameMode` still requires server `requireMasterCaller`. The panel matches existing App Settings theme; selected draft requires Apply with confirmation. Master-only policy does NOT grant regular Admin write permission.
- **Backend safety gate unchanged:** shared RTDB rules PR #367 is DRAFT/unmerged, strict #418 live rules gate blocks uncontrolled additions; no new Functions/Rules/Hosting deployed. App450 source PR #366 must pass pinned final TS/Build/tests and undergo independent security/cost audit of BOTH PRs before release. Do NOT claim app450 available/live to users.
- **Live PREVIEW remains app448** at previous verified release source `b57c8f61eef364e03b1fa8f3fe07dd7d29e5fb31`. No TEST/PROD promotion or shared user data change; Stage416 OFF. App449 failed performance experiment remains rejected.
- **Next:** verify final location+Master-only UI, dedicated verifier 214/450, Studio split verifier 303, shared RTDB rule exact-additive audit and release plan; only then Functions+Rules+PREVIEW Hosting release. Unverified physical PC/mobile mode fanout and cost at 100k signed-in sessions.

---

## CURRENT — app450 Master-only 분할바 프레임 implementation PRs OPEN, shared Rules audit blocks deployment (2026-10-21 KST)

- **Final user instruction:** 2026-10-21 22:30 KST implement and PREVIEW deploy app450 Master-wide control. User clarified at 22:31 KST: place it inside **마스터 권한** (NOT Admin App Settings); only Master may apply. Three exact labels: 성능우선=Pure Pane; **보통**=Local Responsive; 품질우선=Pure Pane Hybrid. Global initial fallback quality/Hybrid.
- **Implementation PR #366** (branch `feature/app450-master-split-frame-control`) is OPEN, NOT merged/deployed. New `MasterPermissionsPage` tab and `MasterSplitFramePanel` with 3 options + confirmation + Apply; strict environment-scoped `masterSetSplitFrameMode` callable with `requireMasterCaller`; Firestore app_settings navigation doc merge; new tiny RTDB signal `publicSync/splitFrameModes`; Studio mode change deferred until pointer-up. Exactly app448 Lite splitter hot path/Generate bar stays untouched. Diagnostic URL mode can still override temporarily. PREVIEW/TEST/PROD fields isolated.
- **Why one additional tiny RTDB listener:** existing TEST/PRODUCTION `adminSetNavigationVisibility` callable can .set and erase nested fields of shared navigation signal. New separate sibling uses the SAME Firebase RTDB connection, 1 additional small auth listener per signed-in app session; no Firestore/D1 reads on page visit, no drag-time network, no polling. Cost at 100k sessions remains **unmeasured**, do not falsely claim server cost zero. Offline/old clients cannot switch until reconnect/compatible app code, no unconditional 'everyone instant' guarantee.
- **Shared RTDB Rules PR #367 DRAFT** (branch `rules/app450-master-split-frame-additive`) is separate, unmerged. It adds ONLY auth read/client write false/3-value validator sibling. Existing GitHub read-only live Rules gate `verify-418-rtdb-rules-delta.mjs` correctly rejected unfamiliar added root in combined first candidate (#39610645147 FAIL); actual live Rules were NOT written. **Do not weaken #418/#434 release protection or merge/deploy rules before separate independent Work security/cost/old-client audit and dedicated exact-additive release plan.** After split, code-only QA #39611519367 SUCCESS including Functions TS, React TS, Build and current live shared Rules read-only gate; latest source commits need final QA reconfirmation. Source PR #366 and Rules PR #367 require combined release validation.
- **DEPLOYMENT BLOCKED:** user requested PREVIEW rollout, but this feature cannot work until the shared RTDB read rules, Master callable Functions and Hosting client are deployed in safe order. Independent Work audit has NOT yet happened and backend live protocol not proven. No Hosting, Functions, RTDB Rules, Worker, D1, Firestore canonical user data, caches, migrations or backfill were modified. Do not call implementation tested/activated or user rollout complete. Existing PREVIEW app448 remains live at source `b57c8f61eef364e03b1fa8f3fe07dd7d29e5fb31`, Firebase run #39579346778 SUCCESS. TEST/main and PRODUCTION unchanged. Stage416 OFF.
- **Next:** complete #366 TypeScript/Build and targeted 214/450 + 303 QA, have separate Work independent audit of #366+#367 exact SHAs, verify existing shared live RTDB rules gap read-only, derive approved additive rule release guard, deploy Functions and Rules in audited sequence, then app450 Hosting PREVIEW and PC/tablet/mobile two-session propagation and 100k-cost checks. No TEST/PROD until explicitly approved. Existing app449 speed regression must never reappear.
- **Progress:** Stage416 1/4·25% OFF; historical speed improvements 5/5·100% historical; app450 current implementation candidate and CI only, Rules/security/independent audit/deploy/user validation pending — NOT a production-ready percentage PASS.

---

## CURRENT — app450 분할바 프레임 관리자 전체 설정: 설계/명칭 확정, 구현 전 (2026-10-21 KST)

- **요청:** 관리자 > 앱 설정에서 제목 `분할바 프레임` 아래 세 모드 `성능우선` (`pure-pane`) / **`보통`** (`local-responsive`) / `품질우선` (`pure-pane-hybrid`)을 선택하고 `적용`하면 모든 호환 앱 사용자에게 실시간으로 전파. 22:10 KST에 사용자가 `최적우선`→`보통`으로 수정 지시. 최초 기본값 품질우선=기존 Hybrid를 유지.
- **GitHub 검토:** `AdminAppSettingsPage.tsx`, `navigationVisibilitySyncService.ts`, `functions/src/index.ts`의 `adminSetNavigationVisibility`, `database.rules.json`, `firestore.rules`, `StudioSplitEngineWorkspace.tsx` 확인. 이미 공용 메뉴 설정 RTDB `publicSync/navigationVisibility` 구독이 있어 비용을 통제하며 작은 모드 신호를 재사용할 수 있는 후보. 단 구버전 앱/오프라인/미로그인 사용자와 환경별 PREVIEW·TEST·PRODUCTION 분리를 반드시 검증할 것.
- **설계 인계:** `DOCS/APP450_SPLIT_FRAME_GLOBAL_CONTROL_SPEC.md`, `DOCS/NEXT_CODEX_TASK.md`에 실행 범위/권한/비용/합격선 기재. **설계 문서만 변경.** 앱 UI, Functions, DB Rules, 배포, 실제 전역 모드 또는 사용자 데이터는 변경되지 않았으며 실제 기능은 미구현. Code/CI/실사용 PASS 아님.
- **기존 앱 상태 보호:** Firebase PREVIEW app448, 배포 source `b57c8f61eef364e03b1fa8f3fe07dd7d29e5fb31` (Actions #39579346778 PASS) 그대로. app449 속도 악화 실사용 FAIL 이력이 있으므로 해당 생성바 루트 신호 복사 금지. Stage416 OFF. TEST/PRODUCTION 변경 없음.
- **다음:** Codex High 구현 → 독립 Work 비용/모바일/이전 배포 코드 검증 → 승인된 PREVIEW 순서. 현재 설계 완료, 구현 미착수.

---

## CURRENT — app448 user-accepted exact source RESTORED to PREVIEW after app449 Local Responsive speed regression (2026-10-21 KST)

- **Current decision and user A/B FAIL:** user 2026-10-21 09:36 UTC: "방금 수정으로 하이브리드와 속도가 오히려 비슷해졌어. 생성바에 문제가 있는거 같은 느낌이야. 448로 다시 되돌려야될거 같아." app449 Local Responsive added three Generate/Builder <html> signal updates at 660/820/1080; user perceives drag degraded to Hybrid-like responsiveness. The signals and global CSS invalidation are a plausible explanation, **not measured/proven causality**. Do not reuse app449 experiment or declare it PASS.
- **Rollback code:** PR #362 merged `2b59b7644439a01a2c2026f2cbdaefce4bb0fcc2`. Four files reverted byte-for-byte to original app448 release `37fca3801975faeadc3bdaf6294d95e189e5aadc`: `src/components/studio/LiteStudioSplitWorkspace.tsx` blob `ce1b1b6cf44b7917abd910570ecf12fe2210a570`, scoped split QA `e62a1fdd1b941aad7ff670831fea5a768a92aad4`, `public/app-version.json` 448 `ac84cc9de12fb35f8efb856757d2239125e83cdd`, frozen Worker verifier `fe5611fa052eccee79a80e383296ac46a01b07ae`. User-accepted PC + Compact Generate 4px rebase and app446 pointer-up bar geometry protected; also app447 Note/Library tabs max480px, app445 responsive, app442 split gutters. Existing Pure Pane, Local Responsive diagnostic and Hybrid default restored to exact app448 source behavior.
- **CI**: rollback PR #362 TypeScript/Build/existing data-safe regression Actions #39578602341 **SUCCESS**, postmerge follow #39578878338 and product #39578878375 SUCCESS. Prior exact app448 source dedicated split browser-history #39568016338 SUCCESS; restored split verifier/source blob identical to those tested. No synthetic postrollback speed gain claim.
- **PREVIEW Deployment:** Hosting-only release trigger PR #363 merged pinned `b57c8f61eef364e03b1fa8f3fe07dd7d29e5fb31`, Actions #39579346778 **SUCCESS**: exact pinned release build, TypeScript/Build/required tests, Firebase PREVIEW Hosting PASS, live https://preview.soridraw.com HTML exact match and app-version.json **448** PASS, TEST and PRODUCTION SHA+HTML unchanged PASS. Github branch history preserved; later docs-only commits do not change deployed source.
- **Backend/shared data:** Worker/Cloudflare, Functions, RTDB/Firestore Rules, D1, schema, media, user canonical records, caches, migrations, backfill not modified or deployed. Release trigger explicitly shared rules/Worker/Functions/D1/user-data = false. User backend costs not measured; no new client data-path requests were introduced.
- **Status**: app448 user-accepted specific Generate mouse-release correction remains accepted (user 08:34 UTC). app449 Local Responsive Generate-only experiment **USER FAIL / ROLLED BACK**. PREVIEW code+Hosting rollback PASS; physical hand re-confirmation of restored site is pending. Runtime default remains Hybrid; no TEST/main or PRODUCTION promotion; independent Work audit, broad PC/tablet/mobile A/B and billed cost not performed. Stage416 1/4·25% OFF; historical speed task 5/5·100% historical only; rollback action source+CI+PREVIEW Hosting **3/4·75%**, user site A/B recheck pending.
- **Next**: no further experimental Generate root marker/Hybrid surgery unless user explicitly requests a new measured investigation. User may verify app448 at https://preview.soridraw.com/ by choosing Local Responsive for prior fast drag and accepting its existing delayed Generate change. If rollback feels wrong, check current rendered build and browser cache first; do not reset shared data. No deployment without approval.

---

## CURRENT — app449 Local Responsive Generate-only Hybrid handoff PREVIEW LIVE; user's real-hand A/B pending (2026-10-21 KST)

- **app448 closure**: user 2026-10-21 08:34 UTC explicitly confirmed after app448 PREVIEW "좋아졌어. 이제 이건 마무리". The reported PC/full Generate button mouseup resize improvement is user-accepted in the tested environment. Preserve app448 4px compact/full compositor rebase, precise app446 pointer-up handoff, app447 Music Note/Library 480px top-tab cap, app445 Builder 660/820/1080 and app442 gutter. No claim of quantitatively zero button snap across all devices.
- **New observation and request**: user's 08:34 two videos compare Pure Pane vs Hybrid; user's 08:45 observation that Local Responsive feels distinctly faster than Hybrid and pane/card UI looks the same while dragging, with only floating Generate bar responsive layout delayed until mouseup. User at **09:02 UTC** explicitly requested borrowing only the already-working Hybrid Generate-bar transition. This is a concrete user-directed scope; do not replace all Local Responsive with Hybrid or change unrelated UI.
- **app449 source**: feature PR #357 merged `f5a005a0385a42f99ad2aa4318921ef0744068ec`: after existing Local Responsive pane sync, mirror only three already-existing Builder-root Generate-bar signals `soridrawBuilderContentMode`, `soridrawBuilderMode`, `soridrawBuilderActionCompact` when Builder resolved mode signature changes at 660/820/1080. No Hybrid Result-root marker, Hybrid tablet fastpath, extra per-frame DOM read, React render, observer, second pane responsive sync, CSS, API, network or other behavior change. **Local Responsive remains a manually selectable diagnostic mode; runtime default remains Pure Pane Hybrid until user hand A/B PASS.** Existing app448 Generate bar geometry/sizing code untouched.
- **Code/QA gates**: PR #357 product TypeScript/Build/data regressions #39574360628 PASS; follow-only #39574611024 PASS. Existing split QA trigger PR #358 merged `eb86b39506203ffba5e0ba9254a78538eeab120d`, scoped Verify Split Browser History #39574974111 PASS (app449 signal-only contract, old split boundaries, TypeScript, Build). Version/frozen Worker verifier PR #359 merged `b981255084a95937453fe8224df77a6ff2d05798`, quality #39575256089 PASS, postmerge product #39575553194 and follow #39575553287 PASS; Worker bundle unchanged.
- **LIVE PREVIEW**: Firebase Hosting-only trigger PR #360 merged deployed exact source `8ab514476eccc4afbfd694a2f0a051731f1d6ee9`, GitHub Actions **#39576104206 SUCCESS** with TypeScript, Build, existing regressions, Firebase PREVIEW Hosting, remote PREVIEW exact HTML + app-version.json **449** PASS and TEST/PRODUCTION unchanged PASS. No Worker/Functions/Rules/Cloudflare D1/Firestore/shared canonical user data/cache reset/media changes/migrations/backfills. TEST/main remains app377 baseline; PRODUCTION unchanged. Later docs commits are not the deployed artifact.
- **Risk and remaining physical gate**: additional three root HTML mode markers at mode crossings can invalidate CSS; only after real 660/820/1080 Builder crossings, but potential perceptual slowdown or other coupled UI is not excluded by static tests. USER must select Local Responsive manually in diagnostic, compare same desktop widths/direction/pointer type vs Hybrid, check Generate bar live layout vs pointerup zero late snap, PC & tablet widths, external 1100px routing, Create/Recent/Music Note/Library and mobile output. Full real-browser PC/tablet/mobile cross-device matrix, independent Work audit, measured FPS and actual backend billing NOT PERFORMED. Do not claim Local Responsive faster in app449 until user real-hand evaluation.
- **Progress**: Stage416 1/4·25% OFF; historical speed improvement project 5/5·100% historical only; app448 scoped source/QA/Hosting/user improvement acceptance **4/4·100%**; **app449 focused source+CI+Hosting+user acceptance 3/4·75%**, last user Local Responsive A/B PENDING. No TEST promotion/PRODUCTION approval and no default-mode switch yet.
- **Next**: user hand A/B on https://preview.soridraw.com with Local Responsive diagnostic, 660/820/1080 repeated fast/slow crossing; collect whether Generate bar changes live and whether drag is faster. If new issue, localize root mode boundary update without touching accepted app448 bar and app447 tabs. Switch default only after user explicit acceptance and cross-device verification; do not deploy automatically from this docs entry.

---

## CURRENT — app448 PC/full Generate-bar pointer-up scale correction PREVIEW deployed; physical hand QA pending (2026-10-21 KST)

- **User's corrected report:** 2026-10-21 08:03 UTC, after the earlier general positive statement: tablet-or-smaller Generate bar looked good, but PC/full Generate bar still visibly resized its INTERNAL button geometry at mouse release. Attached video `20261021-0759-32.7126939.mp4` (30.63 sec, 1638x1294 at 30fps) shows repeated desktop split drags and changing full-bar button widths. **The previous app447 user PASS was LIMITED to earlier test context; the full-PC release snap is a separate physical FAIL in app447.** Do not report app447 as fully resolved or rollback compact acceptance.
- **Root cause identified in current source:** `LiteStudioSplitWorkspace.tsx` full floating Generate portal uses compositor `translate3d/scaleX`, which scales internal buttons; app447 only rebased width when Builder <=820px drift >=4px, while Builder >820px still allowed up to 8% before pointer-up removed scaleX. This can make internal desktop buttons jump to real flex dimensions. Video supports a visible complaint, but video without pointer timestamps does not by itself measure the exact browser before/after computed rects.
- **app448 scoped product fix:** PR #352 merged to preview `696312e36b2c031a3846d97b321eb1bca82b3c4e`: add PC/full (>820px Builder) >=4px width-rebase alongside unchanged Compact <=820px 4px rebase; keep existing 8% fallback and compositor fast path; no new drag rAF DOM reads, observers, React state, root-wide broadcasts, layout redesign or change to mouse controls. Only `src/components/studio/LiteStudioSplitWorkspace.tsx` and `scripts/verify-303-studio-split-browser-history.mjs` changed. First product CI #39567110136 FAILED due test-only double-escaped regex/TypeScript parse, fixed in same source PR; final product CI #39567328608 PASS, postmerge Follow-only #39567604150 PASS.
- **Independent scoped regression:** existing split browser-history workflow trigger PR #353 merged `303979487a50bb9c92154dc9feed4f11c3317ba7`; action #39568016338 **SUCCESS** verifying PC/full and Compact <4px residual drift, existing app442 gutter, app445 live 660/820/1080, app446 pointer-up handoff, app447 Music Note+Library max480px, TypeScript and Build. This is source/math/synthetic verification, not user real-hand or measured speed.
- **app448 PREVIEW release:** version+frozen Worker compatibility PR #354 merged `96d5f584ce33cec540a0b39ee54ff36bddada932`, CI #39568288775 PASS; no Worker bytes changed/deployed. User-approved Hosting-only trigger PR #355 merged **deployed exact source** `37fca3801975faeadc3bdaf6294d95e189e5aadc`. Firebase PREVIEW App Release Action #39568931418 **SUCCESS**: source locked, TypeScript/Build/Music Note+My Likes+Follow+Stage420 dormant regressions PASS, Firebase Hosting deployment PASS, remote https://preview.soridraw.com HTML hash and `app-version.json=448` exact PASS, TEST and PRODUCTION branches+HTML unchanged PASS. No additional Worker/Functions/Rules/D1/Firestore/shared canonical user data/cache reset/migration/backfill/media mutations.
- **Protect accepted baseline:** app447 Compact/tablet-or-smaller bar behavior, Note/Library three-mode tabs max480px, app446 bar resting geometry, app445 live Builder 660/820/1080, app442 gutters and smooth Pure Pane Hybrid, divider, scroll/collapse, data Local First 60sec Music Note save and other existing functionality. PC full bar now uses more occasional layout width rebases than original 8% tolerance; **potential performance cost** and actual PC hand speed remain unverified. No measured FPS gain/cost or perfect zero-snap claim.
- **Validation remaining:** USER PC real-hand pointer-up and rapid/sustained left-right drag after app448, especially Builder >820px and at 820/1080 boundaries; check compact <=820 unchanged, Note/Library tabs, page roundtrips, tablet/phone, scroll/collapse. Independent Work audit NOT PERFORMED, full PC/tablet/mobile matrix NOT independently completed, billed Firestore/D1 metrics NOT measured. No TEST_VERIFIED or TEST/PRODUCTION promotion authorization. Stage416 1/4·25% OFF. Historical speed work 5/5·100% is earlier record only. app448 focused task **3/4·75%**: source, CI/split QA, PREVIEW Hosting complete; USER HAND acceptance pending.
- **Next:** await concrete user PC PREVIEW hand test; if PC pointer-up still jumps or drag feels slower, do not add another speculative fix; capture exact width/frame or rollback app448 full-width 4px branch ONLY after user-approved PREVIEW release, preserving app447 compact and tabs. No further coding/deployment before new evidence.

---

## CURRENT — app447 PREVIEW user real-hand improvement ACCEPTED; freeze accepted behavior (2026-10-21 KST)

- **User real-hand response:** 2026-10-21 02:35 UTC, immediately after app447 PREVIEW release report and requested split/Generate bar/Music Note/Library verification: "괜찮아. 좋아졌어." Record **USER-ACCEPTED / real-hand perceived improvement PASS** for the app447 fixes in the user's tested context. This replaces the prior "user physical feedback pending" for the reported issue; do not infer a quantified speed gain, mathematically perfect no-snap, or that every PC/tablet/mobile breakpoint and data-flow matrix was individually tested.
- **Freeze currently accepted app447 behavior:** the compact Generate bar <=820px bounded 4px rebase and Music Note / Library top-tabs 480px cap, existing app442 gutter, app445 live 660/820/1080 responsive switching, app446 pointer-up handoff, splitter speed, all existing working buttons and UI. No new tuning/rollback without a new concrete reported defect. The user's positive confirmation is not approval to merge pending unrelated code.
- **Actual PREVIEW Hosting remains app447**, release source/trigger merge `d12e6b39ac040a052f824a1f95cc11ab6549bdfa`, Firebase release #39532616846 SUCCESS with exact remote HTML/version 447 and unchanged TEST/PRODUCTION. Previous state-document update PR #350 merged preview `eaa4488ad449e0de7f8400f571351179f005b911`. This entry changes documentation only; it is not a new app release.
- **Scope and remaining gates:** targeted PREVIEW user acceptance PASS. Independent Work audit NOT PERFORMED; complete physical PC/tablet/mobile matrix and measured FPS/Firestore/D1 billed cost NOT independently verified; TEST_VERIFIED not claimed. Stage416 1/4·25% OFF. Historical speed project 5/5·100% is historical-only. app447 scoped source correction, QA, PREVIEW Hosting, user acceptance **4/4·100%**. TEST and PRODUCTION remain unmodified; no promotion unless explicitly requested and required release gates pass.
- **Next:** no immediate app447 fix or deployment. Await a new concrete request or user approval for a future TEST rollout; do not treat this positive review as deployment authorization. Preserve shared canonical data, current batching, and low read/write costs.

---

## CURRENT — app447 Firebase PREVIEW Hosting RELEASED, exact app447 verified; physical PC/mobile QA PENDING (2026-10-21 KST)

- **User approval:** 2026-10-21 02:13 UTC "진행해" in direct response to explicit question to deploy app447 PREVIEW only. No TEST or PRODUCTION promotion authorization.
- **Deployed PREVIEW app447 pinned source/trigger merge:** `d12e6b39ac040a052f824a1f95cc11ab6549bdfa` (PR #349), Firebase Hosting release GitHub Actions #39532616846 **SUCCESS**, 2026-10-21 02:23 UTC. Workflow pinned commit, TypeScript PASS, Build PASS, existing Music Note / My Likes / Follow / Stage420 dormant regression PASS, Firebase Hosting deploy PASS, remote PREVIEW HTML exact build and `/app-version.json` = **447** PASS, TEST+PRODUCTION HTML and branch refs unchanged PASS. This is action-run verification, not authenticated human browser physical QA.
- **Release preparation:** PR #348 merged `d36743b24e39fd051707d87fb5e6cf5a0dc7c560`; `public/app-version.json` 446→447 and `scripts/verify-435-preview-worker-release-artifact.mjs` allowlist/marker advanced to app447 only. Product-quality CI #39531995515 PASS; post-merge product #39532203353 PASS and follow #39532203441 PASS. Frozen Worker bytes/hash/patch100/101 unaffected and Worker NOT redeployed.
- **Product UI changes already merged in earlier app447 PRs:** Music Note + Library mobile Result three tabs capped to 480px (PR #342, #343); compact Builder <=820px Generate bar compositor width rebase on >=4px deviation while wide Builder preserves existing 8% batching (PR #345, #346). Source split/TS/Build QA #39530323518 PASS, product #39530032281 PASS, follow #39530260074 PASS. Generated inner-button zero-snap and real-hand drag smoothness are **NOT verified** by these static tests.
- **Unchanged / protected:** Lite V2 Pure Pane Hybrid split geometry, real-time Builder responsive 660/820/1080, 1100 viewport routing, app442 gutter parity and app445 user-perceived drag feel, app446 pointer-up outer Generate geometry handoff, Music Note/Library local-first and save batching, UI outside approved two fixes. Stage416 OFF.
- **Infrastructure and shared data:** Firebase PREVIEW Hosting ONLY. Cloudflare Worker, Functions, RTDB/Firestore Rules, D1, schemas, persistent user source data, media, caches, migrations/backfill untouched. Release trigger explicitly `deploy_shared_rtdb_rules=false`, `functions_deploy=false`, `worker_deploy=false`, `release_shared_user_data_change=false`, `main_test_change=false`, `production_change=false`. TEST app377/main `b13360df1bab52e2d3b746ea47dc4e3718eef85c` and PRODUCTION baseline are unchanged by release, verified in #39532616846.
- **Costs:** No source-level API/read/write behavior change in this app447 UI-only release, and no backend deployments. Real billed Firestore/D1 read/write cost measurements not run this turn; never mark measured-cost PASS without data.
- **Remaining risk / physical test:** User must A/B test https://preview.soridraw.com on PC with narrow Builder center→left through <=820px and near 660px, repeated fast/sustained left-right drags, mouse release checking INTERNAL Generate button sizes/position versus app446 and no speed loss; verify Note/Library 3-tab row max 480px and phone/tablet appearance/navigation; 1080px Builder responsive, split gutter, scroll/collapse and page roundtrips. Compact mode may incur extra CSS layout writes; additional perceived slowdown or button snap is possible. Independent Work audit NOT PERFORMED; authenticated PC/mobile QA PENDING. Do not promote TEST/PRODUCTION until user acceptance and release gates.
- **Immediate next:** collect concrete user hand test result for app447. If FAIL, inspect exact screen/mode; revert only app447 compact 4px rebase, preserve 480px tabs and app445/446 protected geometry, and require new PREVIEW release approval. Do NOT speculate or modify unrelated UI/backend.
- **Progress:** Stage416 1/4 (25%) OFF; historical app-speed project 5/5 (100%) historical-only, not new drag measurement; app447 source+QA+Hosting+physical acceptance = 3/4 (75%), physical acceptance PENDING.
- **GitHub documentation:** documentation-only branch/PR will follow this release. Deployed artifact/source remains exact `d12e6b39ac040a052f824a1f95cc11ab6549bdfa`; later documentation merges do not change deployed artifact.

---
## CURRENT — app447 Note/Library tab + compact Generate bar correction code PASS, PREVIEW Hosting still app446 (2026-10-21 KST)

- User 2026-10-21 01:48 UTC replied "그래 그렇게 수정해봐" to recommendation to fix Generate bar internal button deformation separately while retaining already-corrected Music Note/Library top-tab width behavior. Interpreted as authorization for **code changes** on `preview`, not an explicit new Hosting deployment. **Do not deploy without a separate request.**
- **Code candidate A already merged:** CSS section 370 `src/components/studio/studioLayout.css` for Result mobile-pane Music Note and Library mode-tab rows changes `max-width:100%!important` to `max-width:480px!important`, retaining width 100%, so top 3 tabs may shrink below 480px but do not stretch above the approved cap. Source PR #342, QA PR #343; product quality #39526977340 and split verifier #39527252521 PASS. No page data/behavior changes beyond tab geometry.
- **Code candidate B newly merged:** `src/components/studio/LiteStudioSplitWorkspace.tsx` existing `syncGenerationBarGeometry` retains 797 compositor `translate3d/scaleX`, the proven 8% base-width rebase for Builder >820px and the app446 pointer-up precise root geometry handoff. When actual Builder width **<=820px** (the intentional Compact threshold), add a bounded rebase condition when `Math.abs(actionGeometry.width - base.width) >= 4` pixels. This limits visual scale of internal compact Generate buttons to <4px difference from actual layout base at each frame instead of up to 8% on narrow panes. **It does not mathematically remove compositor scaling entirely.** It increases width layout writes only within the compact band and therefore could reduce physical drag smoothness. No new rAF DOM reads/observer/React state, expensive root broadcast, button layout redesign, or server reads/writes. PR #345 merged `de5b8a3e3dfc74922653619bcf6a14bfaee5baf8`; product-quality run #39530032281 PASS (TS, Build, data/cost regressions). Follow-only #39530260074 PASS.
- QA PR #346 merged `1b2deedf500b8e1bc061336b560b0dcda94b23cd`; scoped Verify app303 Split Browser History run #39530323518 PASS (new compact 4px bounding+wide 8% preserve, tab cap, app446 release handoff, app445 live Builder 660/820/1080, app442 gutter, TS and Build). Tests are static/source/math contracts, **NOT real-hand speed or perfect zero-snap verification**.
- **Current actual deployment unchanged:** PREVIEW Firebase Hosting is still app446 pinned `2c58878bd8eb39d0d84d842334d697c7a9379be3`, release #39524355127 SUCCESS. `public/app-version.json` is still 446 on latest preview source, and no new Hosting or version bump occurred. Before eventual app447 PREVIEW release: get explicit deploy instruction, version bump + frozen Worker compatibility guard, re-run all release gates and remote exact HTML/version, verify main/TEST and PROD unchanged.
- **Physical status:** User app446 Generate bar second pointer-up button move was FAIL; app447 compact rebase is a *candidate* to make button deformation sub-perceptual, not confirmed fixed; may introduce additional compact drag work. User app445/~5–10% faster feeling is subjective and must remain protected. If user reports slowdown/visible twitch, revert ONLY new compact rebase branch, keep tab 480px correction and app445/app446 protected geometry.
- No Worker/Functions/Rules/D1/Firestore/shared canonical user data/backfill/Cloudflare changes. No TEST/main or PRODUCTION promotion. Stage416 OFF. Independent Work audit and authenticated PC/mobile human QA **not executed**.

---

## CURRENT — app447 tab-width candidate source PASS; app446 Generate bar physical FAIL (2026-10-21 KST)

- User videos (2026-10-21 01:09 UTC): `20261021-0056-02.4078611.mp4` (74.9s, 1790x1252) shows Music Note three tabs becoming extremely wide while moving divider left after Result starts narrow; `20261021-0105-10.9628343.mp4` (42.5s, 2082x1380) shows visible floating Generate bar during repeated drag. User reports app446 divider feels slightly better, but Generate bar inner button size/position still snaps AGAIN at pointer-up. Same stretched three-tab problem in Suno Library. Do not claim app446 Generate bar fix physical PASS: **FAIL (user observed)** for the residual release-only button snap. Other unrelated user-tested behaviors not reported as defective need not be revisited.
- **Confirmed tab stretching CSS defect:** Music Note `FavoritesPage.tsx` and Library `SunoLibraryPage.tsx` use `grid-cols-3 w-full max-w-[480px]`. Studio Black `studioLayout.css` section 370 on a `data-pane-mode="mobile"` Result used `max-width:100%!important`, overriding approved 480px cap while Result grows from narrow toward 661px during a gesture, and allowing oversized/stale-mode widths. Three tabs then grow continuously and can abruptly shrink on reclassification; this is not a needed feature. Visual top three controls should have constant <=480px width once space allows and move with the pane; below 480px continue fitting available width. Music Note and Library share the same fix. This is primarily a UI correctness/stability issue; no measured performance gain should be claimed.
- **app447 source-only fix (NOT YET HOSTING DEPLOYED):** change one CSS declaration in `src/components/studio/studioLayout.css` section 370 mobile-Result three-tab group from `max-width:100%` to `max-width:480px` (preserve `width:100%`, existing Tailwind desktop max, 46px row/40px buttons, colors, interactions, responsive page <1100). Add static contract for both source pages to `scripts/verify-303-studio-split-browser-history.mjs`. Product PR #342 merged preview `713fd74552b95e3a86d599aaeacf57555ec68582`; product-quality #39526977340 PASS (TypeScript/Build/legacy tests). QA-only PR #343 merged preview `ecb0cec206be502263826b220772b6d95e86d24c`; split-browser-history, app442 gutter, app445 mode, app446 geometry regression, TypeScript and Build run #39527252521 PASS. No app version bump or Firebase release trigger: deployed PREVIEW still app446 exact `2c58878bd8eb39d0d84d842334d697c7a9379be3`. TEST/main, PRODUCTION and canonical user data unchanged.
- **Separate open Generate bar defect:** `LiteStudioSplitWorkspace.tsx` live `syncGenerationBarGeometry` uses portal-level `transform: translate3d(...) scaleX(var(--soridraw-action-live-scale-x))` plus occasional 8% `width` rebasing. This necessarily scales the INTERNAL buttons/text along with the outer bar while dragging; `clearLiveExternalGeometry` removes inline X/width/scale on pointer-up, restoring unscaled real flex layout. app446 only pre-committed the outer resting left/width and therefore did not address inner button re-scaling. This is a source-backed likely cause of the remaining visual snap, but the exact contribution needs a DOM/visual before-after measurement at same divider X. **Do not blindly increase continuous width writes or remove the compositor fast path**, which might undo app445 user-perceived speed. Investigate separate alternative where outer geometry follows drag but inner controls are not transformed, preserving full/compact design and existing actions, then physical A/B against app446. No code fix for Generate bar in app447.
- **Release constraint:** user has not explicitly requested an additional PREVIEW Hosting deployment in this feedback; app447 is validated SOURCE on preview branch only, no deployment, no worker/functions/rules/cache/database changes, no TEST/PROD promotion. Need future explicit release request and app version bump/Hosting-only workflow. Independent Work audit and full physical PC/mobile validation not performed. Stage416 remains OFF.

---

## CURRENT — app446 PREVIEW Generate bar pointer-up geometry handoff DEPLOYED; physical QA pending (2026-10-21 KST)

- User explicit approval 2026-10-21 00:42 UTC: implement and deploy the Generate bar release-only size/position snap fix on PREVIEW. Prior user physical report: app445 Hybrid feels subjectively ~5–10% faster than app444 (not measured); other normal functions need not be individually mentioned. Video shows Generate row apparently shrinking/reflowing again upon mouse release LEFT of split midpoint. The deliberate wide/Compact 820px composition change is NOT itself a defect.
- **app446 runtime fix narrowly scoped:** in `src/components/studio/LiteStudioSplitWorkspace.tsx` add `commitRestingGenerationBarGeometry()` invoked only at `finishDrag`, after exact final Builder root measurements and before `clearLiveExternalGeometry()` removes temporary bar width/x/scale. One-shot `actionAnchor.getBoundingClientRect()`, existing `getStudioActionFloatingGutter` and `resolveStudioActionFloatingGeometry` compute real resting `--soridraw-action-fixed-left/width` so CSS owner does not fall back to stale prior values. Skip if generation-bar perf frozen/off, no floating portal, or no valid anchor. No measurement/observer/React render added to pointermove/rAF hot path; no new CSS/UI dimension. Possible remaining internal flex/scale visual differences are **unverified until physical QA**.
- Product source PR #337 merged preview `b52c2392ded552788f3f2132825ab03155a814fb`. App version 446; frozen Worker hash verifier Hosting allowlist accepts 446 but Worker bytes unchanged. Existing split history verifier includes app446 release order checks and app445 660/820/1080 mode, app442 gutter protection.
- Product CI #39523614651 SUCCESS (TypeScript, Build, regression/data/source guards). First split CI #39523982374 FAILED due **test-only false positive**: verifier regex expected exactly one comment line while production code had two. Corrected guard to compare concrete call offsets in test PR #339, final preview commit `c3e82e7d0b431d3d1f5048a8bd656df3f2e0d4ec`. Split QA #39524145646 SUCCESS (new app446 contract, TypeScript, Build) and follow-only QA #39524145652 SUCCESS. Earlier follow-only CI #39523913623 failed solely because it reused the same faulty split verifier; succeeded after correction. No behavior was weakened to satisfy test.
- **Firebase PREVIEW Hosting-only** release PR #340; exact deployed source commit `2c58878bd8eb39d0d84d842334d697c7a9379be3`, Actions #39524355127 SUCCESS: pinned source, TypeScript/Build, product regressions, Hosting, remote exact index/app version 446, TEST and PRODUCTION unchanged PASS. No Worker, Functions, RTDB Rules, Firestore, D1, canonical user data, migration, cache reset, main/TEST or PRODUCTION changes. Stage416 OFF.
- **PHYSICAL QA PENDING:** On https://preview.soridraw.com in Hybrid, drag center→LEFT slowly/quickly with Builder wide→compact→mobile, release at multiple narrow positions, verify Generate bar width/left/contents do not visibly shrink AGAIN after mouseup. Reverse LEFT→center→RIGHT, verify full/Compact transition 820px, live Builder 660/820/1080, 12px gutters, app445 feel, Generate buttons, scrolling/collapse. Static tests and HTML identity do not demonstrate actual pointerup visual parity or 5–10% measured FPS. Rollback only the isolated app446 helper/call if no benefit or new defect; preserve app445 normal baseline. Work independent audit not performed.

---

## CURRENT — app445 user A/B positive, Generate bar release-size snap under investigation (2026-10-21 KST)

- **User 2026-10-21 00:23 UTC physical feedback:** app445 felt ~5–10% faster than app444 (subjective approximation, NOT instrumented speed measurement). All other tested areas presumed normal unless specifically reported; user no longer lists every PASS. Important outstanding defect: the bottom **Generate bar** changes visual width continuously as the split divider moves but appears to resize a second time at pointer-up, most noticeably when the Builder pane is LEFT of the split midpoint. Videos: `20261021-0015-23.3024558.mp4` (32.6s, 896×396 bar close-up) and `20261021-0018-28.2526046.mp4` (32.6s, 1396×1410 whole Studio).
- **Video-supported:** clear full 5-control to compact bar composition changes as the Builder gets narrow, and sizeable bar width and button proportions change. Those discrete 820px design transitions are intentional; source video alone cannot prove exact pointerup frame versus a mode-boundary crossing without event timing. Do not mislabel the intended composition change itself as the defect.
- **Concrete code hypothesis:** in `src/components/studio/LiteStudioSplitWorkspace.tsx`, live `syncGenerationBarGeometry` derives width/left from pane width and `actionInsetsRef.current` captured **once at pointerdown**, then applies temporary inline `width` plus compositor `--soridraw-action-live-x` and `--soridraw-action-live-scale-x`. Width is occasionally rebased at 8% deltas or content-mode change. `finishDrag` runs `applyPercent(...,false)`, commits root Builder measurements and invokes `clearLiveExternalGeometry()`, removing all inline width/left/scale and handing position/size back to the resting root/CSS action-bar geometry. If actual anchor insets or CSS composition changed as the left Builder became narrow, live and rest geometry can disagree and visibly snap on pointerup. The region left of center is especially sensitive because the Generate bar width stops being capped by its 896px internal maximum and must track every pane-width change. **Root cause candidate only** until browser computed-style/event trace confirms.
- **Next targeted work (not yet authorized / no code or Hosting changes this turn):** compare actual tracked visual left/width and resting CSS left/width at identical Builder width immediately before and after pointerup at <820, 820–1080 and >1080 bands, both directions, without instrumenting each drag rAF in production. Make one geometry owner/contract agree at the handoff; preserve full↔compact threshold, button dimensions, 12px gutter, app445 content-band live signal and 5–10% perceived improvement. Fix should not add per-frame DOM reads, root wide CSS writes or full render/reflow; if no measurable visual parity improvement, roll back isolated change.
- **No implementation or deployment by this investigation.** PREVIEW app445 deployed code remains `58a2fe2ff0b1710c802ab857f349569005f71cbf`; TEST/main and PRODUCTION untouched; no Worker/Functions/Rules/D1/Firestore/user data/cache changes. Work independent audit remains outstanding.

---

## CURRENT — app445 PREVIEW Builder 1080px live mode candidate DEPLOYED; physical QA pending (2026-10-21 KST)

- User request 2026-10-20 23:18 UTC (new real-hand 74.7s screen video `20261020-2312-56.6720158.mp4`): optimize mode composition instead of text, intermittent mobile/tablet/PC Builder composition not always switching while drag, seek natural precise immediate boundaries with less stutter. Protect app444 user-confirmed rollback speed and app442 gutter/local-frame.
- Video observation: Builder transitions between 3-column desktop, 2-column Compact (Genre full / Style+Sound, Mood+Theme) and one-column mobile while divider moves. Video does not provide DOM computed state or exact per-frame pane widths to prove every missed transition. Code gap identified: production Pure Pane Hybrid signature watched Builder pane 660/820 + Result mobile, **omitted Builder content-mode 1080** despite content CSS/root Generate bar using 1080 tablet/PC, so root Builder content mode could stay stale until pointer-up.
- app445 candidate modifies **only** `src/components/studio/LiteStudioSplitWorkspace.tsx`: include computed Builder content-band in existing math-only Hybrid boundary signature and conditionally update `contentResponsiveModeRef.current.builder` + `html.dataset.soridrawBuilderContentMode` only on actual content-mode changes within the existing boundary branch. No extra per-pixel measurement, observer, custom event, React render or width broadcast; pane geometry, 660/820 immediate `syncPaneModes(rootSync:false,hysteresisPx:0)`, card CSS, app442 gutters and Generate bar geometry preserved. This is a concrete missing-signal correction, not proof of all reported visual artifacts or frame-rate improvement.
- Source PR #332 merged `dafbe902edf579feb880b36d369d5ba9da99ef14`. Existing `scripts/verify-303-studio-split-browser-history.mjs` extended with Builder 660/820/1080 band checks + no hot-path broadcasts; app version 445 and frozen Worker exact SHA verifier allowed Hosting 445. Product CI #39515370616 PASS (TypeScript, Build, legacy and data/cost regressions). Split/browser-history QA PR #333 trigger commit `d80f24ffbbdd405c1bf507cdc4d1b25b0efe49d3`, run #39515657715 SUCCESS (new edge guard, app442 24px gutter, routing, TypeScript, Build). Existing targeted quality checks passed on source commit.
- **Firebase PREVIEW Hosting-only** approved release PR #334; deployed exact source SHA `58a2fe2ff0b1710c802ab857f349569005f71cbf` via Actions #39515890304 SUCCESS: pinned source, TypeScript/Build, regression checks, Hosting deployed, live index/version 445 exact, TEST and PRODUCTION unchanged verified. No Worker, Functions, Rules, D1, Firestore, canonical user data or cache mutation/migration; Stage416 OFF.
- **Pending real-hand acceptance:** At https://preview.soridraw.com/ with Pure Pane Hybrid active, slowly cross LEFT Builder effective widths 660, 820, 1080 both directions (not overall browser viewport); card changes must occur before pointer-up, no stale mode or extra snap/flicker, same divider X = same 12px gutter, Generate bar follows, unchanged fast back-and-forth smoothness vs app444. Recent/Music Note/Library, external 1100/1600 breakpoints, PC/tablet/mobile verify as available. If 1080 state fix causes jank/no visible benefit or regression, return only app445 JS change to app444 accepted baseline. Do not layer speculative CSS changes.
- Independent Work audit / real browser computed-state / physical FPS not completed; do not claim bug fully fixed or TEST-ready. main/TEST and PRODUCTION remain unchanged; wait for user's physical A/B report.

---

## CURRENT — app444 PREVIEW restored, user physical PASS (2026-10-21 KST)

- User confirmed on 2026-10-20 23:05 UTC that the app444 PREVIEW rollback worked (원상복구 됐어). The restored split behavior is physically accepted for this rollback; not an instrumented speed measurement or exhaustive device audit.
- app444 PREVIEW Hosting pinned SHA `ae4324bb36fc8c81bfe4b2deabae7370434797ff`. CSS and split regression are byte-identical to the user-accepted app442 baseline. app443 Builder-only experiment is discontinued because physical testing found no meaningful gain.
- Freeze Pure Pane Hybrid default, live Builder UI transitions, app442 12px gutters and local-frame owner, divider and Generate bar alignment, scrolling and shared user-data safety. No new optimization unless specifically requested.
- Docs-only update; no code, app hosting, Worker, Functions, Rules or canonical user data changes. TEST and PRODUCTION unchanged. Independent Work audit remains unperformed.

---

## CURRENT — app444 PREVIEW rollback to user-approved app442 Hybrid CSS (2026-10-21 KST)

- User real-hand A/B of app443 reported approximately no discernible improvement over original Pure Pane Hybrid, subjectively perhaps 2-3% slower; no instrumented measurement and **do not claim a measured performance regression**. Product decision: priority-1 desktop Builder contain/layout style experiment is **NOT ACCEPTED** for lack of benefit. No next speculative optimization.
- Revert ONLY the app443 CSS experiment in src/components/studio/studioLayout.css. Resulting CSS blob is **exact byte-identical to app442 verified source** (fce89748ecd501d96ac0894c23bdf639063c740c). The split browser-history verifier script is also byte-identical to app442 (4626fe65fb562de719e38c575d73a4cf0a91f0ec). Keep app442 1030/1031 local-frame gutters, 660/820/1080 breakpoints, actual direct split geometry, Pure Pane Hybrid default, Generate bar, scroll, app441 first-frame navigation, existing data/cache/save sync protections.
- App version 444 to identify a new Hosting release while avoiding stale PWA behavior; frozen canonical Worker verifier allows Hosting 444 without changing Worker bytes. Source product PR #327 merged preview 3b138fb24076c65e95efd25b68f92df59e7176ef. Product CI #39511092855 PASS (TypeScript, Build, all present legacy/data regressions). Split verification trigger PR #328 preview SHA 8950304e1e2bf32e08705b398b9a164d208ffd7a; run #39511423160 PASS (app442 gutter, navigation/browser history, TypeScript, Build). Existing Follow-only and additional quality runs also passed on product commit.
- Firebase PREVIEW Hosting-only rollback release PR #329, deployed exact pinned SHA ae4324bb36fc8c81bfe4b2deabae7370434797ff via Actions #39511665081 SUCCESS. Workflow confirmed TypeScript, Build, Hosting, PREVIEW live exact version/build and TEST and PRODUCTION unchanged.
- No Worker, Functions, Firestore, D1, RTDB Rules, canonical user data, cache reset, migration, main/TEST or PRODUCTION changes. No additional server reads or writes from this CSS removal. Stage416 OFF. Independent Work audit not performed.
- Physical status: app442 had user hand-drag speed recovery PASS. app443 optimization had **NO PERCEPTIBLE BENEFIT** user report. app444 restores app442 layout exactly, but after-rollback real-hand recheck is PENDING. Do not imply app444 measured faster than app443. No new optimization or TEST/PRODUCTION promotion without explicit direction.

---

## CURRENT — app443 PREVIEW Hybrid Builder layout isolation DEPLOYED; user physical A/B pending (2026-10-21 KST)

- User explicit priority-1 task and Preview deployment authorization: 2026-10-20 22:20 UTC. Goal: lighten left Sori Studio while retaining Pure Pane Hybrid's **LIVE** 660/820 Builder responsive UI reflow (Pure Pane delayed reflow until mouse release is unacceptable), while preserving user-accepted app442 Preview real-hand drag speed and 12px gutters.
- **Chosen minimal candidate:** ONE CSS declaration rule added at the end of `src/components/studio/studioLayout.css`: at external viewport >=1100, while `.soridraw-lite-studio-split-workspace.is-dragging[data-v2-drag-perf-mode="pure-pane-hybrid"]`, apply `contain:layout style` only to `> .soridraw-studio-builder-pane[data-pane-mode="desktop"] .soridraw-studio-main`. Extends existing section 657 layout/style containment from 661–1080 pane band to Builder desktop band. Builder mobile composition, resting state, Pure Pane, legacy split mode, Result, card widths/colors/heights, scroll, margin and splitter/pane geometry untouched. Existing root Generate-bar responsive marker is intentionally UNCHANGED because it controls both floating portal and inline reservation. No new state/observer/IO.
- App version **443**. Product PR #322 merged preview source `89587b3ff0089f61b85c904fa07f3dcc0ce07f08`. Additional precise contract in `scripts/verify-303-studio-split-browser-history.mjs` enforces Hybrid-only drag-only Builder-only CSS; `scripts/verify-435-preview-worker-release-artifact.mjs` allows Hosting version 443 but preserves byte-for-byte canonical Worker lock. Product CI #39508398837 PASS (TypeScript, Build, source/data regressions).
- Initial split QA run #39508676903 failed **test-only false positive**: forbidden width declaration regex erroneously matched required CSS `@media (min-width:1100px)`, not a product defect. Fixed matcher to scan Builder CSS declarations, PR #324. Final split QA #39508917855 SUCCESS (existing split route + app442 gutter + app443 isolation checks, TypeScript and Build). Final follow-quality run #39508917931 SUCCESS.
- **Firebase PREVIEW Hosting-only deployment:** release PR #325; locked artifact commit `83a1c59acc3752b198c2706ff6efc40562e10841`; Actions #39509226119 SUCCESS: pinned SHA, TypeScript, Build, legacy regression tests, Firebase Hosting, exact served index and remote app version 443, and TEST/PRODUCTION unchanged PASS.
- **Costs / backend / data:** NO Worker/Functions/Rules/Firestore/D1 changes, no database reads/writes induced by this CSS, no migration/canonical user data mutation/cache reset. Stage416 remains OFF. No TEST/main or PRODUCTION promotion.
- **HONEST acceptance status:** app443 source/Hosting/CI PASS. Real hand speed improvement over app442 **NOT YET VERIFIED**; only user physical A/B can decide. Ask user to compare Hybrid fast slow back/forth drag, especially Builder >1080 and crossing 820/660; card reflow must remain live (not deferred to pointer-up), no release jump, no 24px gutter drift, no scroll/collapse/Generate bar shift. If any visible regression/slowdown, restore app442 CSS baseline before expanding the optimization. Do not call app443 a measured FPS speedup.
- **PROTECTED last known good:** app442 Preview user PASS for recovered drag (hosted code `945c28668c7502f2de84419d251eedd6f1ca4c95`), app441 first-frame route/nav, app442 local-frame gutters, Pure Pane Hybrid default, existing live 16px hit/1px divider and 660/820/1080/1100 thresholds, PC/tablet/mobile parity, app save/cache/data cost. Independent Work audit not executed; do not promote.

---

## CURRENT — app442 PREVIEW user physical PASS for splitter speed recovery (2026-10-21 KST)

- **User's own actual-hand result at 2026-10-20 22:04 UTC:** "개선됐어. 프리뷰만 느리던 증상이 일단 테스트나 정식앱 수준으로 돌아왔어." This supersedes app441 physical slow-drag FAIL **for the reported PREVIEW-specific sluggishness**. Label: **PASS (user physical perception, provisional)**, not a new quantitative FPS/latency measurement or a blanket full-device QA acceptance.
- The preceding app442 minimal CSS 1030/1031 change routes 12px/side Recent/Music Note/Library split gutters through rendered StudioPageFrame view state instead of an effect-maintained html marker. This is consistent with the 24px-width-change hypothesis, but neither the exact root-cause mechanism nor every 24px state parity across all transitions is independently proven by this reply.
- **Freeze recovered behavior:** PREVIEW app442 released pinned SHA `945c28668c7502f2de84419d251eedd6f1ca4c95`, deployed via successful Firebase run #39502963638. Keep Pure Pane Hybrid default, 12px gutters, live divider+pane synchronized geometry, 660/820/1080 responsive boundaries, navigation/first-frame app441 acceptance, and existing save/caching/sync protections unchanged. No further speculative engine tuning or screen restructuring.
- **Remaining verification:** exact same-divider-X 24px gutter parity, lengthy/fast/slow drag, responsive edge crossings, collapse/scroll, PC/mobile device matrix and independent Work audit were not specifically confirmed by this short user feedback. Do not ask for old synthetic screenshots or reopen resolved real-hand speed issue without new concrete failing evidence.
- **Environment/changes at this turn:** GitHub release records only; no new product code changes, no Firebase/Worker/Functions/Rules, no user data changes, no deploy, no TEST/main or PRODUCTION promotion. Stage416 remains OFF. NEXT action only on further specific user instruction; focus on preserving this confirmed speed recovery.

---

## CURRENT — app442 PREVIEW RELEASED, split gutter 24px physical QA pending (2026-10-21 KST)

- User explicitly approved PREVIEW release on 2026-10-20 21:32 UTC. Physical video comparing Pure Pane vs Pure Pane Hybrid and Recent/Music Note/Library navigation showed 12px-per-side / 24px-total Builder card width drift at the same splitter position. This proves visible layout-state drift, not its complete performance cause.
- app442 fixes ONLY Studio Black CSS 1030 (Recent right padding) and 1031 (Builder gutter for Recent, Music Note, Library), selecting the existing rendered StudioPageFrame data-workspace-view rather than the effect-maintained global html data-soridraw-lite-workspace. Agreed 12px-per-side dimensions and divider geometry are unchanged. Production Pure Pane Hybrid remains default. No engine or backend change.
- Source product PR #317, merged preview 5b8db3f13809af78ea174f06a606459d67b4c581; app version 442. Existing script verify-303-studio-split-browser-history.mjs extended to assert local frame owner. Frozen Worker source byte check remains exact; its allowed Hosting version set expanded from 441 to 442 (prior CI failed only this stale gate).
- Product CI https://github.com/andrawing1212/soridraw-music/actions/runs/39502143965 PASS (TypeScript, Build, regressions). Split-specific PR #318, source addae5bb4b71c44c0a5c9cee13507198645bc4fc, existing split-browser-history run https://github.com/andrawing1212/soridraw-music/actions/runs/39502637664 PASS (app442 gutter guard, routing, TypeScript, Build).
- PREVIEW Firebase Hosting-only PR #319 source 945c28668c7502f2de84419d251eedd6f1ca4c95. Release https://github.com/andrawing1212/soridraw-music/actions/runs/39502963638 SUCCESS: pinned SHA, TypeScript, Build, app regression tests, Hosting, exact live HTML and version 442 PASS, TEST/PRODUCTION unchanged PASS.
- No change to Worker, Functions, Firestore, D1, RTDB Rules, canonical user data, cache resets, data migrations or TEST/main/PRODUCTION. Stage416 remains 1/4 OFF. Independent Work audit not performed.
- USER REAL-HAND QA PENDING at https://preview.soridraw.com: hold divider at same X while switching Pure Pane / Hybrid and Recent / Music Note / Library and confirm NO 24px Builder width jump. Test fast and slow drag, 660/820/1080/1100 boundaries, pointer-up/no snap, scroll, collapse, Generate bar, PC/mobile. Synthetic speed and source CI do not prove human-feel smoothness.
- If width is stable but Hybrid still slower than Pure Pane, isolate only the extra hybrid responsive boundary or tablet fastpath work. Never blindly switch engine, change accepted gutters, or redesign CSS. Preserve app441 first-frame navigation, split geometry, current UI, Music Note 60s/Studio heart 30s/Recent 150s batch, cache/data safety and likes.
- State: app442 PREVIEW released PASS. Physical width and speed acceptance UNVERIFIED; no TEST/PRODUCTION promotion until separate user approval.

---

## CURRENT — app441 split performance: real screenshot numbers and historic owner reconstruction (2026-10-21 KST)

- **User physical report remains FAIL:** Music Note divider on PREVIEW *feels* like pre-optimization jank, especially after the app438–441 first-frame UI work. The user requests no more blind PERF iterations; find historical speed breakthrough and smallest actual cause, then validated PREVIEW fix/real hand acceptance. This user report is not negated by synthetic FPS.
- **Screenshots (same shown synthetic Benchmark Surface 1400×900; both 2560×1366 DPR1, active library workspace):** PREVIEW app441 Music Note **80.8fps / P95 25.8ms / render 98.8ms/s** and Library **119.3fps / P95 14.5ms / render 56.9ms/s**. TEST app377 Music Note **71.1fps / P95 27.8ms / render 124.2ms/s**, Library **102.9fps / P95 16.7ms / render 109.7ms/s**. Library-view current DOM PREVIEW 2,068 (builder 872/result 666; Library list 602) vs TEST 2,061 (builder 872/result 666; Library list 602). Synthetic data show PREVIEW faster, NOT proof of real mouse smoothness. The reported 4s capture is a synthetic rAF sweep, not the user-described long hand drag or recent page-entry transitions.
- **Historical actual GitHub commits confirmed:** `1f90127be8a4` (591: direct pane geometry instead of inherited CSS root churn); `ce3591169490` (607: avoid expensive App root rerenders on responsive mode); `22f52fab23fd` (624: cover Lite dragging marker as well); `523d74adea3a` (764: Pure Pane normal path); `ce893e7d4faf` (798: hybrid signature/boundary-only publication); `ef6d32c67e2c` (hybrid default); `c160b792fc73` (1001: PC tablet-band containment); CSS 576/585/657/1005 off-screen/region containment. The 2026-08-15 architecture PDF also documents 758/759/760–764 milestone. Old fixes relied on SAME rAF real pane+splitter geometry, not faster fake divider.
- **Latest source comparison:** PREVIEW vs TEST split engine router, `liteSplitWorkspace.css`, `studioLayout.css`, `splitPerfDiagnostics.ts` blobs match. Pure Pane `applyPercent`/latest-X/rAF and App `syncBuilderActionMode` mutation filtering/drag-time state suppression remain. Differences include app438/439 pre-paint `useLayoutEffect` in `LiteStudioSplitWorkspace.tsx`, `FavoritesPage.tsx`, `SunoLibraryPage.tsx`, plus result scroll reset; these effects are page-entry/owner transitions, not currently shown to fire per pointer frame. Music Note app428 publication refresh occurs after canonical detail edits, not per drag. Past 460/476 header double-owner failure is historic and `masthead-scrolled` no longer occurs in the current pages; no proof of recurrence.
- **Judgment:** No code-backed evidence so far that legacy splitter was restored or that app438 directly causes steady-state slower FPS. Synthetic measurement contradicts direct FPS regression; visible jank remains an **unresolved real-hand regression report**. Investigate any interaction-specific first drag/entry timing, repeated layout/paint long frames and renderer ownership without altering frozen app441 good UI. **Do not introduce speculative UI/CSS containment, drag snapshot, engine rollback, or fake divider just to ship a candidate.**
- **Change/QA state:** This is a source/history/screenshot triage, not a performance repair. Product files 0, TypeScript/Build/Tests not rerun, no live authenticated browser perf replay available from this task. PREVIEW app441 Hosting remains; TEST/PRODUCTION same. No Firebase/Cloudflare/Functions/Rules/user data/cache changes. Need exact root and measured/hand-visible improvement before claiming PASS.
- **Progress:** Stage416 1/4·25% OFF; historical app-speed 5/5·100% unchanged (not split regression PASS). New split performance task 2/4·50%: historic mechanism + screenshot analysis completed; real-hand cause proof and safe improvement/QA pending.

---

## CURRENT — app441 split-drag performance investigation ACTIVE (2026-10-21 KST)

- **New user instruction supersedes only the split-PERFORMANCE portion of the app441 UI freeze:** investigate why PREVIEW Music Note/Library split dragging feels slower than TEST, determine measured cause, then optimize the smallest proven owner. The app441 page-entry/navigation user-PASS behavior remains frozen. User's prior 87s, 30fps screen recording is qualitative evidence, not a 144/165Hz FPS benchmark.
- **Actual source baseline:** `preview` HEAD `0d12d30856ce4d5c0fedad38a61ffeab63e28acd` (docs-only after app441 Hosting product SHA `8091aa4f80721f150df1668cd4f4a1f684eabbfb`); `main`/TEST `b13360df1bab52e2d3b746ea47dc4e3718eef85c` (app377); PRODUCTION remains app377. No new deployment authorized for this investigation step.
- **Read-only findings:** `StudioSplitEngineWorkspace.tsx`, `liteSplitWorkspace.css`, `studioLayout.css`, `splitPerfDiagnostics.ts`, and `contentResponsive.ts` split design were inspected; the first four have identical PREVIEW/TEST blobs. `LiteStudioSplitWorkspace.tsx` differs: missing localStorage width defaults corrected; app438/439 first-paint page/layout effects and Result scroll/observer reconciliation. Pointer move's latest-X/rAF and Pure Pane geometry remain structurally the same. Music Note and Library page sources differ, but their recent masthead portal changes run on page entry rather than directly on each pointermove. None of these facts proves or disproves a sustained FPS regression.
- **Existing performance protections:** current CSS already applies 576/585 list/region containment and 1005 wide-PC during drag; pane-local responsive mode event is boundary-only, without an added page ResizeObserver in Lite; ADMIN/MASTER panel already provides auto 1400×900 3-set benchmark, two-page comparison, real-hand comparison, render/area/layout A/B and comprehensive copy report. DO NOT duplicate these optimizations or load instrumentation in normal users.
- **NEXT evidence gate:** Compare same warm-data/viewport/pointer/browser at PREVIEW vs TEST (PRODUCTION if needed). Remove unintended URL diagnostics `splitEngine`/`v2DragPerf`; keep normal `pure-pane-hybrid`. Collect 3-set FPS/P95/max, LoAF/forced style-layout, layout ACK/width error, per-pane/region cost and actual pointer tracking. Distinguish first entry/OS-window resizing from sustained splitter drag; compare Music Note and Library independently. Existing Master PERF tool can produce these results. Check whether different DOM counts and cached content invalidate an apples-to-apples comparison.
- **Change gate:** Code optimization only AFTER a reproducible measured bottleneck; smallest Music Note/Library rendering owner first, never fake compositor-only divider. Preserve split boundaries 660/820/1080/1100px, 430px tablet min, 24–76% wide, 16px hit/1px line, pointer-up/scroll/collapse/generation bar, accepted app441 first frames, Music Note 60s/Studio save-heart 30s/Recent 150s batching, and zero backend changes. Independent audit before any relevant PREVIEW deployment.
- **This step:** read-only source comparison and task definition; product source changes 0, TypeScript/Build/Test not rerun, measured FPS 0, GitHub docs-only update candidate. Firebase/Worker/Functions/Rules/D1/Firestore/cache/user-data untouched; TEST/PRODUCTION untouched. Not performance PASS. Progress Stage416 1/4·25% OFF; historical speed project 5/5·100% not remeasured; new splitter investigation 2/4·50% (baseline and static owner comparison only; measurement and minimal fix/verification pending).

---

## CURRENT — app441 PREVIEW user acceptance PASS; navigation/UI freeze (2026-10-21 KST)

- **User confirms: “이번에는 다 정상이야.”** This is the user's physical acceptance of the requested app441 first-frame left-rail selection fix and the previously corrected Studio Black / Explore page transitions. Explicit PASS for the previously failing Create→Explore→Recent, Music Note→Explore→Recent, Library→Explore→Recent selection flash, along with the other page-entry defects the user reports now working normally. Do not silently treat this as a separate full cross-device, billing, or independent Work audit.
- **Frozen verified PREVIEW release:** app441, Firebase PREVIEW Hosting exact source SHA `8091aa4f80721f150df1668cd4f4a1f684eabbfb` ([run #39482587973](https://github.com/andrawing1212/soridraw-music/actions/runs/39482587973)); TypeScript / Build / current regression tests PASS, remote version 441 and exact bundle PASS, TEST / PRODUCTION unchanged. Product change [PR #311](https://github.com/andrawing1212/soridraw-music/pull/311), Hosting release [PR #312](https://github.com/andrawing1212/soridraw-music/pull/312). Physical user acceptance: **PASS** on the reported navigation/UI faults.
- **Protection:** Freeze the current functioning Explore first-frame, Studio Split left/right initial widths, Music Note/Library list first-frame, Recent right-pane, exact Explore→Recent destination, and immediate correct Studio left-rail selected state. No further geometry, routing, CSS, Explore card/cache, data, or backend changes without a new concrete request.
- **No promotion authorization:** This user message is confirmation, NOT an instruction to deploy TEST or PRODUCTION. No new Hosting, Worker, Functions, Rules, shared D1/Firestore, user-data migration/backfill, or cache purge. Independent Work audit and cost direct billed measurements remain unverified; Stage416 1/4·25% OFF and historical app speed 5/5·100% not remeasured.
- **Next:** Do not schedule further work on the accepted UI; await the user's next feature/bug or explicit TEST deployment instruction. Treat older “physical QA pending” entries below as historical states superseded by this PASS.

---

## CURRENT — app441 PREVIEW RELEASED; left rail retained-selection flash corrected (2026-10-21 KST)

- **User physically confirmed app440 previous fixes mostly PASS** (Explore first-frame, correct Explore→Recent destination, Studio Recent right-pane overlap removed, Music Note/Library, split left/right width). Last observed FAIL in `20261020-1906-04.5071755.mp4`: on **Create/Music Note/Library → Explore → Recent**, the Studio left rail momentarily highlights the **previous workspace** before highlighting Recent; page itself is correct throughout. This one highlighted-button flash is the ONLY user-requested app441 scope. All other user-confirmed app440 PASS features are protected.
- **Cause:** the parent App retains `studioWorkspaceView` across Explore, then the Studio rail was rendered from that stale state on the first `/studio?view=recent` render; the existing post-route layout effect correctly settled state later. **Fix only rail active marker:** `src/App.tsx` derives `studioRailActiveWorkspace` directly from `location.search` on `/studio` in Studio Black and passes it only to `StudioLeftRail.activeWorkspace`. Default unqualified URL stays Create; Classic/non-Studio selection unchanged. Existing useLayoutEffect still owns actual page transition; no split engine/CSS/geometry, Explore feed, route history, data or server changes.
- **Source:** [PR #311](https://github.com/andrawing1212/soridraw-music/pull/311) merged product+regression source SHA `6076eca38cb38eeb6b51cef0c8997ff059100314`. Only `src/App.tsx` and `scripts/verify-303-studio-split-browser-history.mjs`. Source [CI #39481788222](https://github.com/andrawing1212/soridraw-music/actions/runs/39481788222) PASS TypeScript/Build/quality; [follow checks #39482078256](https://github.com/andrawing1212/soridraw-music/actions/runs/39482078256) PASS. New verifier asserts route-highlight first-frame URL owner and protected Back/Forward, split pane ownership, Explore exact Recent link.
- **Verified release:** [PR #312](https://github.com/andrawing1212/soridraw-music/pull/312) merge exact deployed `preview` SHA **`8091aa4f80721f150df1668cd4f4a1f684eabbfb`**, app-version `441`; only app-version, existing frozen Worker guard allowlist (+441, Worker bytes unchanged), Hosting-only deployment trigger. [Firebase PREVIEW Action #39482587973](https://github.com/andrawing1212/soridraw-music/actions/runs/39482587973) job `118834678412` SUCCESS: `LOCKED_PREVIEW_SHA=8091aa4f80721f150df1668cd4f4a1f684eabbfb`, `FIREBASE_PREVIEW_DEPLOY=PASS`, actual live `https://preview.soridraw.com/app-version.json` = **441**, `PREVIEW_EXACT_BUILD=PASS`, `TEST_PRODUCTION_UNCHANGED=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`, TypeScript/Build PASS. No Cloudflare/Functions/Rules/D1/schema/user-data/cache wipe. `main` `b13360df1bab52e2d3b746ea47dc4e3718eef85c`, `production` `fa81b02b695a8e935cdbbf8cab1efe1b2c9387f4`.
- **Remaining verification:** app441 **real PC/mobile rail-selection first-frame physical PASS unverified** until user repeats Create→Explore→Recent, Music Note→Explore→Recent, Library→Explore→Recent with intact warm cache. CI and actual Hosting PASS are distinct from user visual PASS. Independent Work audit not performed; cost direct billed metrics not remeasured. No TEST/PRODUCTION promotion without authorization. Stage416 1/4·25% OFF; historical speed 5/5·100% not remeasured.

---

## CURRENT — app440 PREVIEW LIVE, navigation regression fixed in source, physical right-pane QA pending (2026-10-21 KST)

- **User evidence and exact scope:** app439 physical FAIL for Studio Black split Music Note/Library → Recent Result first-frame overlapping/jumping, recorded `20261020-1834-56.3831053.mp4`. Additional user-discovered FAIL: Explore left rail → Recent Songs opened **Create**, not Recent. User-confirmed PASS from app438 must remain frozen: Explore home first frame and split horizontal widths/gutters. Music Note Create→Music Note first-frame after app439 has no new PASS/FAIL report.
- **Two proven source problems and scoped correction:** `src/components/explore/ExploreShell.tsx` incorrectly linked both Create and Recent to `/studio`; Recent now links `/studio?view=recent`. `src/App.tsx` previously called `setStudioWorkspaceView(view)` before routing, while a passive URL-sync effect depended on the local state and could read the old route during transition. This can cause transient old/new Result commits. In-Studio routing is now **URL-first (one navigation owner)** and Back/Forward/external deep-link URL→workspace state reconciliation runs in `useLayoutEffect` before paint; off-route/Classic selection remains.
- **Product source:** [PR #307](https://github.com/andrawing1212/soridraw-music/pull/307), merged `preview` `4089917bbc4316306d05c4ac31b079ef7c833e37`; exact product files `src/App.tsx` and `src/components/explore/ExploreShell.tsx` only. Source quality TypeScript/Build/frozen checks [CI #39477943276](https://github.com/andrawing1212/soridraw-music/actions/runs/39477943276) PASS. Split pane CSS/spacing/width/drag handlers unchanged; Explore cards/data cache unchanged; no Worker/Functions/Rules/shared user data modifications.
- **Release:** [PR #308](https://github.com/andrawing1212/soridraw-music/pull/308) app version `440`, frozen Worker version compatibility guard allow 440 only, Hosting-only trigger; release source SHA **`c4d53023773e5aa9c8890297754acc2a8a0a185f`**. [Firebase PREVIEW Hosting Action #39478829206](https://github.com/andrawing1212/soridraw-music/actions/runs/39478829206) job `118821752925` SUCCESS: `LOCKED_PREVIEW_SHA=c4d53023773e5aa9c8890297754acc2a8a0a185f`, TypeScript/Build PASS, `FIREBASE_PREVIEW_DEPLOY=PASS`, actual `https://preview.soridraw.com/app-version.json` **440**, `PREVIEW_EXACT_BUILD=PASS`, `TEST_PRODUCTION_UNCHANGED=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`; no Worker/Functions/D1/migration/data/cache resets.
- **Regression verification update:** [PR #309](https://github.com/andrawing1212/soridraw-music/pull/309) merged test-only SHA `d11a030b8e7240c393607f6cf7aed09e79e97971`. app303 legacy static check originally FAIL [run 39478829181](https://github.com/andrawing1212/soridraw-music/actions/runs/39478829181) because it demanded old state-first code/old deferred Explore route; verifier now asserts the **new safer URL owner + useLayoutEffect + exact Explore Recent URL + preserved Back/Forward and frozen Lite owner**. [follow regression run #39479756655](https://github.com/andrawing1212/soridraw-music/actions/runs/39479756655) **SUCCESS**, and PR quality [#39479406476](https://github.com/andrawing1212/soridraw-music/actions/runs/39479406476) SUCCESS. Test-only update did not change Hosting bytes or retrigger Hosting.
- **Environment refs:** `preview` `d11a030b8e7240c393607f6cf7aed09e79e97971` after post-release verifier; `main` `b13360df1bab52e2d3b746ea47dc4e3718eef85c`, `production` `fa81b02b695a8e935cdbbf8cab1efe1b2c9387f4` unchanged. TEST and PRODUCTION NOT promoted.
- **Still UNVERIFIED:** user real app440 PC/mobile visual first-frame Recent Result overlap elimination; Explore→Recent visible destination physical acceptance; browser Back/Forward physical acceptance; real costs and independent Work audit. Do NOT mislabel those as physical PASS because Hosting and source checks passed.
- **Next:** on app440 warm existing browser cache, click Explore left rail→Recent, then Music Note→Recent and Library→Recent in Studio Black without clearing cache; check wrong route gone and right cards do not reflow/overlap. If fail, record exact frame and isolate owner, do not blindly change the frozen split CSS/geometry. Stage416 1/4·25% OFF, historical app speed 5/5·100% unremeasured.

---

## CURRENT — app439 PREVIEW RELEASED, user physical QA pending (2026-10-21 KST)

- **Actual user PASS preserved from app438:** Explore first-entry arrangement and Studio Split first-entry horizontal Builder/Result widths. No changed CSS or Explore source in app439.
- **Actual user FAIL after app438:** (1) Recent right Result content overlap/jump entering from Music Note or Library, (2) Create→Music Note list appears low then jumps upward, supported by 20261020-1808 PC video. The post-paint masthead portal in Music Note and Library and inherited Result scroll state were identified as source timing defects.
- **Scoped app439 fix:** [PR #304](https://github.com/andrawing1212/soridraw-music/pull/304) merged source SHA `947f1ca942ff14e37dea28535d604bbee4bebdb2` touching ONLY `src/pages/FavoritesPage.tsx` and `src/pages/SunoLibraryPage.tsx` masthead-host useLayoutEffect, and `src/components/studio/LiteStudioSplitWorkspace.tsx` result pane workspace-change scrollTop reset. No UI redesign, viewport thresholds, splitter drag, Explore cache/liked state, backend, favorite data or Rules changes. [Source quality CI #39474394739](https://github.com/andrawing1212/soridraw-music/actions/runs/39474394739) SUCCESS TypeScript/Build + frozen checks.
- **Exact released source:** [PR #305](https://github.com/andrawing1212/soridraw-music/pull/305) merged `preview` **`88985fac941387fe8c5b9fab9e78982fe302b1ea`**, app-version `439`, frozen Worker integrity allowlist +439 only, Hosting-only trigger. [Firebase PREVIEW Hosting #39475323311](https://github.com/andrawing1212/soridraw-music/actions/runs/39475323311), job `118809671685`, SUCCESS: `LOCKED_PREVIEW_SHA=88985fac941387fe8c5b9fab9e78982fe302b1ea`, TypeScript PASS, Build PASS, existing Music Note cross-device & frozen likes tests PASS, `FIREBASE_PREVIEW_DEPLOY=PASS`, live `https://preview.soridraw.com/app-version.json` **439**, `PREVIEW_EXACT_BUILD=PASS`, `TEST_PRODUCTION_UNCHANGED=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`. Worker, Functions, D1, Rules, user original data/cache/migration unchanged. `main` `b13360df1bab52e2d3b746ea47dc4e3718eef85c`, `production` `fa81b02b695a8e935cdbbf8cab1efe1b2c9387f4`.
- **Still UNVERIFIED:** user physical PC/mobile first-frame after app439, expected no Recent right overlap after Music Note/Library, no Music Note in-flow header/vertical jump from Create. Independent Work audit not performed; actual D1/Firestore billing and touch drag feel not remeasured. Never claim full feature PASS from CI/Hosting alone.
- **Next:** user checks exactly two failed transitions at app439 without deleting app/browser caches. If FAIL, inspect ONLY the specific source owner and frame timing with new clip; preserve app438 PASS and frozen split geometry. No TEST/PRODUCTION promotion. Stage416 1/4·25% OFF; historical speed 5/5·100% unremeasured; app439 release and CI done, physical QA pending.

---

## CURRENT — app438 Studio/Explore first-frame PREVIEW HOSTING RELEASED (2026-10-21 KST)

- **User-visible video regression:** Studio Black Split Recent initially narrow gutters then snaps, Result area shakes after navigating, Music Note list appears lower then moves up; Explore first-entry rails briefly overlap/reflow. Original videos recorded 2026-10-20 17:14/17:31. First-frame source timing was corrected, but user PC/mobile post-release video/physical PASS **still unverified**.
- **Scoped product source:** [PR #300](https://github.com/andrawing1212/soridraw-music/pull/300) merged `a2aacdd130fa21053eb85b0886913175cb5ea2d2`, modifies only `src/components/studio/LiteStudioSplitWorkspace.tsx`: workspace root CSS state, page geometry and top-card settling before paint. [PR #301](https://github.com/andrawing1212/soridraw-music/pull/301) merged `677ddf34c362dcc98661e586a910c057fbe19d15`, only `src/pages/ExplorePage.tsx`: existing local curated/latest/popular rails hydrate before paint. No visual specification, CSS values, server/cache policy, like/media/user data/Worker/Functions/Rules changed.
- **Release:** [PR #302](https://github.com/andrawing1212/soridraw-music/pull/302) merged exact released `preview` SHA **`ac8d9a3829018ee20718c8278314db8d69433a4e`**, `public/app-version.json=438`, Hosting-only trigger, minimal Worker integrity script allowlist app438 (audited Worker bytes unchanged). [Firebase PREVIEW Action #39471086276](https://github.com/andrawing1212/soridraw-music/actions/runs/39471086276) job `118794997406` **SUCCESS**; log confirms `LOCKED_PREVIEW_SHA=ac8d9a3829018ee20718c8278314db8d69433a4e`, TypeScript PASS, Build PASS, verify-031/281 PASS, `FIREBASE_PREVIEW_DEPLOY=PASS`, live `https://preview.soridraw.com/app-version.json` **438**, `PREVIEW_EXACT_BUILD=PASS`, `TEST_PRODUCTION_UNCHANGED=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`. Firebase Hosting only; no Cloudflare/Rules/Functions/D1 changes, no user-data migration/copy/reset.
- **Unverified:** independent Work audit not performed; actual first-frame visual PC/mobile, tablet split touch/pen, performance/read bill metrics pending user physical QA. Passing CI and verified HTML do **not** certify elimination of visible motion. User should navigate Recent→Music Note→Library→Recent and Explore repeatedly on PC/mobile without cache reset; if a remaining jump is visible, fix only its owner rather than redesigning UI.
- **Separate unresolved:** app437 mobile-added Suno URL PC visibility, Music Note old colors, #293 old-client final-state collision, Recent duplication, historical Next Song command are NOT claimed resolved by app438 UI release. Keep frozen Explore likes intact. `main` remained `b13360df1bab52e2d3b746ea47dc4e3718eef85c`, `production` `fa81b02b695a8e935cdbbf8cab1efe1b2c9387f4`.
- **Progress:** Stage416 1/4·25% OFF; historical app speed 5/5·100% unremeasured; app438 first-frame correction 3/4·75% (diagnosis/source CI/Hosting verified, final physical QA pending).

---

## CURRENT — app437 PREVIEW small visible fix RELEASED, PC/mobile physical QA pending (2026-10-21 KST)

- **Correct observed physical bug (do not mislabel):** URL was **registered on mobile**, shown in that device's Music Note song **그날의 나에게**, but **not shown on PC** with the same account. Earlier statements alleging user deleted URL were incorrect; deletion→legacy fallback is an independently reproduced potential issue, **not user's screenshot**. Previously assigned Music Note color filters also showed no matches.
- **User's updated priority:** visible small fix → fast PREVIEW → real PC/mobile check, with #293 full conflict/data-safety rearchitecture separate. No more Codex usage while reported quota is 13%. Focused code [PR #296](https://github.com/andrawing1212/soridraw-music/pull/296) → preview merge `9ed51b7d5325e981675e5e620014615b68edd49c`: explicit Detail Suno URL Save/Remove triggers existing single canonical flush after persistent draft and RTDB preview; server failure leaves draft pending and error display. Normal text editing batch still only on page-exit. Client and Cloudflare media Worker Music Note query/projectors now include `favoriteColorTag/colorTag`; recognized legacy alias fallback honors explicit gray/null removals. Regression verify-281 extended; **no Firestore Rules/shared canonical data migration/backfill/cache purge**.
- **Release artifact:** app437 version-guard [PR #297](https://github.com/andrawing1212/soridraw-music/pull/297) merge `b65f767988c8e330186c649967ad59ba6185b4c9` retains Explore Worker audited exact SHA/digest guard, fixes stale versions 434/435-only expectation. [Quality CI run 39461271626](https://github.com/andrawing1212/soridraw-music/actions/runs/39461271626) SUCCESS: TypeScript, Build, frozen likes/RTDB read-only. Media Worker PREVIEW [run 39460880132](https://github.com/andrawing1212/soridraw-music/actions/runs/39460880132) SUCCESS. [PR #298](https://github.com/andrawing1212/soridraw-music/pull/298) → exact released preview source **`98c53cd216bd6cd39a81b19ae038e9fa74cc1b14`**. [Firebase PREVIEW Hosting run 39461790324](https://github.com/andrawing1212/soridraw-music/actions/runs/39461790324) SUCCESS; TypeScript, Build, verify-031, verify-281, Hosting deploy, actual `https://preview.soridraw.com/app-version.json` **437** in remote workflow log, exact build PASS, TEST and PRODUCTION unchanged PASS, shared RTDB Rules deploy SKIPPED. Direct browser from this chat unable to access preview; runner remote check is proof of version.
- **Still UNVERIFIED:** user real same-account mobile→PC URL/thumbnail parity and old assigned-color filters; color fields absent from existing historical R2 snapshot may still require safe changed-item rehydration. Existing mobile app436 URL may have been only local draft until page-exit; **do not assume backend origination**. User QA: open app437 mobile same song, keep URL untouched, navigate away, then PC app437 check; try existing assigned colors with no cache reset/recolor/data deletion. If fail, investigate **just that song ID / exact canonical vs device cache** read-only.
- **Separate unresolved safety:** #293 old-client unconditional update vs URL/color final states, deletion/recreate revision bypass Emulator acceptance FAIL, remains blocked; this app437 patch does NOT guarantee last-write conflict protection. Explicit per-URL action may add one Firestore W1 before page exit; real costs and 100k-user scaling not measured. Stage416 1/4·25% OFF, historical app speed 5/5·100% unremeasured, frozen Explore likes physical PASS. app437 engineering/build/release PASS, user physical QA pending, no TEST/PRODUCTION promotion or user-data mutation.

---

## CURRENT — user priority corrected: MOBILE-added Suno URL missing on PC, color filters broken (2026-10-21 KST)

- **Exact user-observed FAIL:** same-account `그날의 나에게` has a **mobile-entered/visible Suno URL and thumbnail**, while PC Music Note does **not display that mobile registration**. User did NOT report that they deleted a URL. Earlier description about deleted URL reappearing was a separate code-reproduced possible risk and must never replace this physical bug report. User wants **small result-first PREVIEW fixes and immediate PC/mobile check** rather than postponing every visual correction for future full concurrency rearchitecture.
- **Small independent candidate (separate from #293 full concurrency gate):** `fix/294-mobile-suno-url-pc-color-preview` from preview `e99643dc835af6ed6b138efd8e5c76b3f18dc39a`. On an explicit Detail Suno URL Save/Remove, after the existing durable queued edit/RTDB preview request, attempt one immediate canonical flush and do not claim server success while the draft remains pending. Normal title/lyrics typing stays page-exit batched. Music Note catalog color aliases (`favoriteColorTag`, `colorTag`) are added to **both** client projection and Cloudflare Worker Firestore select; color UI only consumes actual recognized aliases, honors explicit gray/null removal. A small regression is added to existing verify-281.
- **Scope limitation:** an immediate canonical save may help PC see the registered URL through the normal sync path, **but the user's actual server source for this specific song is not read/verified**. Existing R2 catalog records may not contain historical colors until an actual authorized changed-item refresh; no mass backfill/cache purge. This patch **does NOT solve** historical writer/revision/delete-recreate protection in #293. Do not claim last-write guarantee, color recovery or PC/mobile PASS before actual verification.
- **Release discipline:** user now explicitly requests rapid PREVIEW real-site check. Require scoped source review + TS/Build + relevant tests in official PREVIEW release workflow before calling deployment complete; shared Firestore Rules, migration, user data changes, TEST/PRODUCTION promotion remain prohibited. Worker Preview-only deploy may occur if the change merges; no shared Rules. Preserve frozen Explore likes, Stage416 OFF, music-note ordinary batching and PC/mobile normal UI.
- **Budget:** user-reported Codex balance 13%; use no further Codex calls for this small patch. Prior #293 full emulator failure and saved branch `fix/293-music-note-final-state` remain untouched.

---

## CURRENT — #293 old-client URL/color conflict policy APPROVED, code-only preparation (2026-10-21 KST)

- **Explicit user decision:** permit rejecting **conflicting stale URL/color writes from older clients only** to protect newest server-confirmed Music Note URL add/change/**delete** and color set/**clear**. This is **not** approval to ban old clients, break unrelated edits/save-heart/publication/Library, deploy shared Firestore Rules, or change real user data.
- **Codex Medium then high-stage STOP (user-provided, no product commit):** `FavoritesPage.tsx` detail draft flush uses `updateFavorite` without the draft `baseVersion`; `App.tsx` canonical favorite updates use unconditional `updateDoc`; `firestore.rules` favorites update permits owner/admin without protected field revision. New-client transaction alone cannot stop old-client late overwrite. `sunoLinks:[]` + `sunoShareUrl:null` + legacy `sunoUrl` deletion resurrection reproduced; existing verify-031/281 PASS not coverage for this failure. Exact Codex model and remaining quota unconfirmed. No code/commit/push/Rules deployment, no shared data writes; app420 stash preserved.
- **Authorized next step:** Codex one scoped implementation+Emulator test pass on a PREVIEW working branch: additive per-field URL/color revision, compare-and-set against original draft base, durable conflict drafts, legacy-only fallback correctness, client+Cloudflare catalog color projection, and **draft Firestore Rules guarded only for protected field revisions**. Preserve true old-client nonconflicting edits, save-heart +30s, Music Note 60s, Recent +150s, user song creation/deletion; prove old-client offline/late write and delete/recreate in Emulator. Never assume a Rules-only guard safely blocks all possible legacy write paths without tests. No migration/backfill, cache reset, or production data changes.
- **Release gate:** shared Rules **activation/deployment requires separate explicit approval** after code-only CI and independent Work audit. PREVIEW/TEST/PRODUCTION deployment not approved here. If enforcing guard breaks legitimate old writer save-heart/delete, stop and report measured tradeoffs rather than disabling normal operation. Cached reopen R0/W0 target; mutation-specific transaction read/retry billed cost measured. Task implementation/CI/audit/QA remain 0/4, app436 physical FAIL; Stage416 OFF; frozen Explore likes PASS. See [Issue #293](https://github.com/andrawing1212/soridraw-music/issues/293).

---

## CURRENT — Music Note URL latest-save/delete and color-filter P0 diagnosis (2026-10-20 KST)

- **New physical FAIL, PREVIEW app436:** user's same-account PC Music Note and mobile show different media for **그날의 나에게** (PC plain music tile; mobile Suno/playable thumbnail). User 14.8s PC video shows historical assigned-color filters returning empty while All lists songs. These are observed visual results, not proof of canonical URL or color field deletion. User requests confirmed latest URL registration/**removal** and color assignment/removal survive app updates, different devices and schema revisions.
- **Read-only source diagnosis pinned product `555b5740c3894f9ee893ab18349aa70f1d60ee50`:** `src/lib/userDataEngine.ts` Music Note summary projection excludes `favoriteColorTag` and `colorTag`, though `src/pages/FavoritesPage.tsx` reads those for the filter/server reconciliation. `getFavoriteSunoLinks` falls back to legacy `sunoUrl`/`sunoSongUrl` when modern `sunoLinks:[]` is empty, even after a current URL removal can set `sunoShareUrl:null`. Detail URL changes use durable IndexedDB draft and page-exit canonical flush; prove server ACK, tombstone semantics, stale media catalog/overlay resolution before concluding exact device cause.
- **Persistent implementation instruction:** [Issue #293](https://github.com/andrawing1212/soridraw-music/issues/293) records precise paths, acceptance tests, legacy/UID-safe/non-destructive recovery and cost requirements. Require Codex High single-worker PREVIEW implementation, TypeScript/Build/relevant tests, exact commit independent Work audit, then PREVIEW human PC/mobile QA. Neither PC nor mobile should be assumed canonical from thumbnails; no speculative overwrite, URL/cache purge, recolor, source deletion, backfill or migration.
- **No product fix yet:** This diagnosis only created Issue #293 and docs. No app code, shared user data, Firebase/Cloudflare/Rules/Functions or TEST/PRODUCTION deployment changed. app436 physical acceptance remains FAIL; separate Recent 9/10 duplicate and legacy Next Song command issues remain open; frozen Explore likes remain PASS, Stage416 OFF. Real backend billing and historical-color backup availability unverified.
- **Progress:** Stage416 1/4·25% OFF; historical app-speed 5/5·100% (not remeasured); URL/color task 0/4·0% product implementation (diagnosis done, implementation+CI / independent audit / PREVIEW deployed QA / real PC/mobile QA pending). Next: Issue #293 narrow source implementation, not a forced data rewrite. No TEST/PRODUCTION promotion.

---

## CURRENT — app436 PREVIEW real-device FAIL: mobile #2/#3 apparent duplicate (2026-10-20 KST)

- **Observed:** User screenshot of `https://preview.soridraw.com/app-version.json` confirms served version **436**. Actual same-account PC Studio still 9 songs (top '어른의 자리' generated 2026-10-19 06:54); mobile still 10. User explicitly states mobile items **#2 and #3 are the same song**; photographed #2 is '내가 꿈 꿨던 어른', created 2026-10-19 06:49. #3 title/timestamp/hidden song IDs were not supplied, so do **not** assert matching canonical ID or delete a row from source data. **app436 real-device QA FAIL**; target is same unique songs, not a forced count of 10.
- **Likely code-level identity gap, not yet proven as actual row cause:** `getRecentSongIdentityKey` selects only one alias (generationBatchId+generationIndex else soridrawSongId else title-sensitive legacy key). `normalizeRecentSongList` and `mergeRecentSongLists` dedup on that one key. Two physical copies of the same generated song with missing batch fields in one row can get different keys even if they share a stronger alias. Current generation display insertion `setHistory(prev => [...generatedResults,...prev].slice(0,10))` does not itself dedup. Existing `isSameRecentSongSyncItem` handles multiple aliases but has different semantics; protect different generationIndex siblings. No title-only dedup.
- **Safety:** app436 strict one-copy 9→10 transaction might correctly skip because duplicate source evidence is not proven; never force 10th write, clear cache, mass edit canonical Firestore, reset favorites or change Explore likes. User-confirmed Explore like/unlike remains PASS/frozen. TEST/PRODUCTION unchanged; Stage416 OFF.
- **Next evidence:** just one screenshot of **mobile Recent #3 card** showing title and created timestamp (and optionally prompt start) to compare with item #2. If same immutable batch/source identity can be established, implement local-safe multi-alias presentation dedup with regression for same song incomplete metadata vs two distinct songs with equal titles. No automatic user source deletion, no mass migration. Review and PREVIEW only with explicit safety + QA. Older Music Note Next Song direct command separate open FAIL.
- **Refs:** app436 PREVIEW source HEAD before docs `53ff1ae28ecae5402df0f87929e6c4c4ebe2edc2`; PR #289 source, PR #290 Hosting release, physical error [Issue #237](https://github.com/andrawing1212/soridraw-music/issues/237). No new product deploy in this status correction.

---

## CURRENT — app436 Recent 9/10 guarded PREVIEW Hosting release requested, live verify pending (2026-10-20 KST)

- **User approval:** after frozen Explore like/unlike PC↔mobile physical PASS, user explicitly requested scoped safety review then PREVIEW deploy for real-device testing rather than waiting for repeated offline-only reviews. No TEST or PRODUCTION code promotion approval.
- **Reviewed source:** PR #289 (Recent-only recovery; old code PR #285 superseded) final exact commit `a6b66a5618d173ddde40da0d5f13e08fdc6265cf`, [CI 39434621473](https://github.com/andrawing1212/soridraw-music/actions/runs/39434621473) **SUCCESS**: TypeScript/Build, prior 451/454, frozen Explore likes/publication/save-heart/media checks, live shared RTDB Rules read-only. Assistant scoped safety review, **no independent Work audit**. Follow-up safeguards include generation batch+index before device-assigned IDs, strict canonical9/local10 + UID-local generation marker + all nine canonical IDs intact + newer original generated timestamp; transaction only for that narrow case, no speculative delete/clear resurrection. Existing 150-second text write on stable IDs patches only exact canonical text row (preserves a recovered 10th and canonical like/public/lock/media/genre). Normal cached Studio re-entry R0/W0 source guard. Real-device outcomes/billed cost **not yet verified**.
- **GitHub merges:** source PR #289 → `preview` `5a215ed8b5ca81cf4cdcf38c4dd3fc58376adf78`; Hosting release PR #290 → `preview` `66c399671d6485cf81dd737a6f9bbe2606d742a7`. `public/app-version.json=436`; `.deploy/preview-app-release.trigger` changed: `deploy_hosting=true`, `deploy_shared_rtdb_rules=false`, Worker/Functions/D1/migration/user data flags false, Stage416 OFF. Existing shared RTDB two-field like fix was not changed.
- **Deployment verification blocker:** PREVIEW Firebase Hosting push workflow's own result and live `https://preview.soridraw.com/app-version.json` response are not accessible from this chat's current tools. **Do not report deployed PASS until live version 436 and exact release output are verified.** GitHub source push is not proof of Hosting deploy. Latest source refs after PR#290: main `b13360df1bab52e2d3b746ea47dc4e3718eef85c`, production `fa81b02b695a8e935cdbbf8cab1efe1b2c9387f4` unchanged. Hosting artifact and PC/mobile test awaiting confirmation.
- **Next physical QA (no cache deletion):** confirm PREVIEW app-version 436; open **mobile first** with 10-song only-copy and wait for bounded recovery opportunity; then PC in same account, compare 10 vs 10 and title/media/heart. A local 10th without durable unconfirmed marker or with uncertain server version deliberately fails closed (no false fix). Do not force overwrite missing row. Old Music Note Next Song manually typed command still unresolved and not part of app436. Explore likes user-verified PASS remains frozen. app436 actual acceptance pending; Stage416 1/4·25% OFF; prior performance improvements 5/5·100% unremeasured; 100k-user billed cost unmeasured.

---

## CURRENT — Explore likes physical PASS frozen; app436 Recent guarded 10/9 recovery candidate (2026-10-20 KST)

- **User confirmed Explore likes physically NORMAL** after live shared RTDB 2-field rules release on PC and mobile. This is the new protected normal state: private hearts, unlike, same-account alert delivery, existing fast paths. Do not modify Explore likes/RTDB/Worker/Functions/shared Rules in app436. User instructed to continue the next task and preserve all working features.
- **Remaining user physical FAIL:** same UID Studio Recent 10 songs on mobile / 9 PC; Music Note historical Next Song manual command not restored. No permission to pick a device as authoritative, delete a track, rewrite user collections, reset caches or infer a missing historical command.
- **Draft app436 bounded repair** based on preview `ac8c29ad2d64e1df8f1fc122c84c6c0c75d46e5b`: files `src/lib/recentUnconfirmedRecovery436.ts`, `src/App.tsx`, `scripts/verify-451-recent-retained-signal-recovery.mjs`. Reuses prior PR #285 stable `soridrawSongId` identity precedence for title edits, and adds an *owner-local, generation-marker-only* transaction to recover a genuinely newly generated song if server still has room (9→10), all marked IDs are present locally and the song creation timestamps are newer than the authoritative canonical revision. An ambiguous or previously deleted song **cannot** pass the guard. One attempt per UID session, zero read for healthy cache, one bounded Firestore transaction on genuine pending generated edits; no polling, global backfill, data copy or UI change. Read-only snapshot verification must remain authoritative, never treat a preview as canonical.
- **Status:** candidate is NOT verified/merged/deployed. Exact SHA CI TypeScript, Build, 451/453 and existing frozen like/public/profile/media tests required; independent safety review to examine cross-device generation, retained-draft conflict, 150s edit and explicit deletion before any PREVIEW release. If actual local-only tenth has no prior unconfirmed generation marker or canonical revision is newer, code must fail closed: this candidate alone may not solve the device mismatch. PC/mobile acceptance remains FAIL until user verifies post-deploy. Stage416 OFF; TEST/PRODUCTION unchanged; app speed historical 5/5 unremeasured; 100k billed cost unmeasured.

---

## CURRENT — shared Explore like RTDB two-field Rules live VERIFIED (2026-10-20 KST)

- **User scope approved and applied:** Only `userSync/$uid/exploreLike/results/$index/acceptedAtPublicClock420` (positive bounded numeric) and `basePublicLikeCount420` (bounded count) were added to shared Firebase Realtime Database Rules. Account-only UID read/write, required signal fields, maximum 50 rows, and unknown-field-denied remain intact. No like client/Worker/Functions/D1 schema change or user-data backfill/reset.
- **Code:** reviewed PR #286 merged to `preview` commit `12e88276babe388056f2e991a5df74e510b2dcf3`, exact quality run [39420214064](https://github.com/andrawing1212/soridraw-music/actions/runs/39420214064) initial attempt SUCCESS (TypeScript/Build, 127/410, private signal schema, actual live read-only old-rule delta PASS).
- **Rules-only release trigger:** PR #287 merged to `preview` `7355892f20f5e488eca0c2c593c85c7e30c792d9`, `deploy_shared_rtdb_rules=true`, `deploy_hosting=false` (Hosting, Worker, Functions, shared D1 not requested). Actual push release Action's own conclusion is **not independently accessible in this chat**. However a NEW authenticated **read-only live Firebase GET** from the independent repeat quality run at [39420214064](https://github.com/andrawing1212/soridraw-music/actions/runs/39420214064), job `118621723831`, verifies at 2026-10-20 12:18 UTC: `418_SHARED_RTDB_LIVE_READ_ONLY=PASS`, `418_SHARED_RTDB_RULES_DELTA_PREFLIGHT=PASS additive-server-only-416` (435 metadata now present), `434_SHARED_RTDB_RULES_ONLY_TWO_ADDITIVE_NODES=ALREADY_EXACT`, `434_STAGE416_PRIVATE_RULES_PRESERVED_EXACT=STAGE416_DORMANT`. This is direct proof live Rules have the two approved metadata fields and no unexpected live/source drift.
- **Environment/safety:** PREVIEW app Hosting remains app435 from prior release; `main` `b13360df1bab52e2d3b746ea47dc4e3718eef85c` and `production` `fa81b02b695a8e935cdbbf8cab1efe1b2c9387f4` unchanged at last verified refs. Shared user data contents not migrated or rewritten. Stage416 client OFF; no claim of billed cost measurement.
- **Next/remaining:** USER real PC↔mobile same-account Explore likes/unlikes for `지금 너로, 충분해` and `거기 아직 있어`; accept only if retry toast disappears and hearts converge without refreshing. Existing older unannounced signal and local pending intent could still require bounded recovery. app435 whole-app physical QA FAIL remains until other issues resolved: Recent 10 mobile/9 PC (unmerged draft PR #285; stable-ID candidate only, no proven missing-row recovery), historical Music Note direct user command not restored. TEST/PRODUCTION code/Hosting unchanged; no authorization for code promotion.

---

## CURRENT — shared Firebase RTDB like alert schema release approval (2026-10-20 KST)

- User explicitly approved deploying ONLY the two additive bounded UID-private fields `acceptedAtPublicClock420` and `basePublicLikeCount420`, subject to an independent safety check. Approval is NOT permission for other backend/schema/user-data writes or TEST/PRODUCTION code promotions.
- Draft PR #286 changes the exact `userSync/$uid/exploreLike/results/$index` .validate whitelist and two CI gates. The canonical Firebase PREVIEW release pipeline has an exact 435 two-field-only candidate mode and `deploy_hosting=false` Rules-only option; this is NOT a Hosting/Worker/Functions code deploy. It preserves checked live Stage416 server-only roots, public publication nodes, old account UID read/write restrictions, max-50 signal batch, and deny-unknown fields.
- Before executing: require exact-SHA CI TypeScript/Build/source contract + live read-only preflight success; ensure 434/418 guards reject partial, unexpected, widened changes; inspect the full PR diff for scope violations. On actual trigger require twice-read live rules unchanged, exact PUT 2-field delta (or no-op if already live), post-GET exact candidate equality, main/production refs and Hosting outputs unchanged; stop on ANY failure.
- Physical same-account PC↔mobile live sync and toast elimination still unverified, app435 user acceptance stays FAIL. Independent Work audit is **not** falsely declared passed. No cache reset/outbox purge, no shared user data migration/backfill, Stage416 OFF. Separate Recent PR #285 remains unmerged. Historical Next Song manual command remains unresolved.

---

## CURRENT — app435 Explore cross-device toast exact publisher/RTDB Rules mismatch candidate (2026-10-20 KST)

- **New user physical QA:** on both PC/mobile, like/unlike shows `좋아요 변경은 접수됐지만 다른 기기 알림은 재시도 중이에요.`; not limited to one track; at least `지금 너로, 충분해` and `거기 아직 있어` private liked hearts diverge. Original accepted like/outbox/cache is NOT deleted.
- **Source-determined primary candidate:** `src/services/exploreLikeService.ts` `publishConfirmedLikeSignal127` emits optional `acceptedAtPublicClock420` and `basePublicLikeCount420` for 420/448 delayed public-count protection. Shared `database.rules.json` `userSync/$uid/exploreLike/results/$index/$other=false` does NOT whitelist those fields, rejecting any accepted private RTDB set() containing them; toast dispatched solely on that notification failure. **Live error code / actual live rules exact bytes not independently verified yet**.
- **Minimal proposed remedy (security REVIEW and shared Rules release approval required):** whitelist only those two optional typed/bounded numeric fields with the original `auth.uid === $uid`, max-50 list, required keys, `$other=false`, canonical status validation, Stage416 OFF, existing sender/receiver code untouched. Extend `scripts/verify-127-atomic-personal-like.mjs` to guard contract parity. No new network IO/RTDB paths or D1/Firestore writes. Rule change is *shared among PREVIEW/TEST/PRODUCTION*, so **DO NOT deploy without independent safety audit and explicit shared Rules approval**. Physical parity and 100k billing pending.
- **Other open items:** app435 PC Recent 9 vs mobile 10 (PR #285 separate draft only), legacy manual Next Song command un-restored. app435 overall physical acceptance FAIL, Stage416 1/4·25% OFF, historical speed 5/5·100% unremeasured, app435 3/4·75%.

---

## CURRENT — app435 Firebase PREVIEW release **DEPLOYED PASS** (2026-10-20 KST)

- **PREVIEW Hosting verified release SHA:** `096b5a37e504e7b4c8b956e9176f9e2ab22d1160`, app version **435** at `https://preview.soridraw.com/`. Protected `preview` branch source PR #282 reviewed product `6c7f8a6356e31fcc7e23156eb0e54d622395c0dc`, release PR #283 metadata/version 435. PR #282 & #283 merged. GitHub release Action [39403755287](https://github.com/andrawing1212/soridraw-music/actions/runs/39403755287) **SUCCESS**, logs `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_APP_VERSION=435`, `PREVIEW_EXACT_BUILD=PASS`, `SHARED_RTDB_RULES_DEPLOY=SKIPPED`, `TEST_PRODUCTION_UNCHANGED=PASS`. App source still matches independent Work scoped PASS. Version-only Worker lock test updated for 434/435 and frozen Worker bytes/hash untouched.
- Postmerge CI on release SHA: product quality [39403755415](https://github.com/andrawing1212/soridraw-music/actions/runs/39403755415) **SUCCESS** and follow-only [39403755369](https://github.com/andrawing1212/soridraw-music/actions/runs/39403755369) **SUCCESS**. Main `b13360df1bab52e2d3b746ea47dc4e3718eef85c`, production `fa81b02b695a8e935cdbbf8cab1efe1b2c9387f4` unchanged; no worker, Functions, shared Rules, D1 migration/backfill or shared user data mutation. Standalone legacy test mismatches 290-recent/290-studio/427-legacy remain separately known; not misreported as all-extra-tests PASS.
- **Next:** user real PC/mobile PREVIEW QA for historical Music Note Next Song tempo/command/genre, offline retry, Recent cross-device title, saved heart/public/media. Stage416 OFF 1/4·25%, historical app speed improvements 5/5·100% not remeasured, app435 development/release completed but physical acceptance pending (3/4·75%). TEST/PRODUCTION require explicit promotion request. **This doc-only status update is not a new Hosting release; deployed artifact SHA remains `096b5a37e504e7b4c8b956e9176f9e2ab22d1160`.**

---

## CURRENT — app435 reviewed PR #282 merged, protected PREVIEW Hosting-only release request (2026-10-20 KST)

- PR #282 audited exact product SHA `6c7f8a6356e31fcc7e23156eb0e54d622395c0dc` independent Work PASS for prior P1/P1/P2 defects, merged to `preview` at `f4f9c002dcf2c8b596860358055087b272315e74`. Exact quality CI 39396836062 SUCCESS; 451/454, TypeScript/Build, like/follow/publication, live RTDB Rules read-only. App version bump to 435 is release metadata only; no application behavior source changed since Work PASS.
- New release PR from `release/app435-preview-hosting` changes only `public/app-version.json`, `.deploy/preview-app-release.trigger`, and status docs. Trigger `deploy_shared_rtdb_rules=false` and all Workers/Functions/D1/shared-data deploy flags false. **PREVIEW Hosting deploy not yet confirmed**; verified only when release Action exact HTML/version 435 and TEST/PRODUCTION unchanged checks PASS.
- Three standalone legacy verification mismatches remain explicitly known: 290-recent outdated comment text, 290-studio preexisting app434 mismatch, 427-legacy command empty-marker policy conflict. Work scoped PASS was not an assertion of all 20 historical tests PASS. No new migration/backfill/cache reset; Stage416 OFF. Real PC/mobile and billed 100k-user cost unverified; PREVIEW app435 acceptance only, no TEST/PRODUCTION authorization.
- Progress: Stage416 1/4·25% OFF; speed 5/5·100% historical not remeasured; app435 work 3/4·75% until PREVIEW Hosting verify and user QA.

---

## CURRENT — app435 independent Work FAIL P1/P1/P2 narrow remediation (2026-10-20 KST)

- **Pinned parent FAIL:** `deb7d1b7bdef23d0b0d7fd5f6e8aada1b72f9d55`, PR #282 Draft on `fix/app435-integrated-parity`, baseline preview `11f46242f3c08fc9076dd10abe90be0008aac098` (app434 deployed). The user-provided independent Work audit found P1 historical tempoConfig surviving exact canonical tempo:null, P1 Recent live inline item cache-write failure incorrectly ACKing/version advancing, P2 offline/missing source silently applying stale Music Note next-song settings. GitHub [audit note](https://github.com/andrawing1212/soridraw-music/pull/282#issuecomment-6287002026).
- **Current dev candidate:** `musicNoteNextSongRecipe.ts` discards old tempoConfig, tempoSource and isRandomTempo when confirmed current tempo or verified pending tempo changes without same-layer dependent fields, preserving same-layer verified/current settings. `recentSongsSyncGate.ts` requires itemPersisted for local inline ACK; `App.tsx` passes actual `saveRecentSongsCache` result while still updating UI instantly and retaining future recovery signals if storage fails. `FavoritesPage.tsx` fails closed on missing/offline/mismatched owned original and both owned Apply buttons use guarded wrapper with retry toast; shared-note view remains an explicit shared recipe path.
- **Tests:** strengthened 451 source + executable success/failure inline ACK and restart read gate; strengthened 454 actual Studio tempo restoration (default 90–110 vs historic 145–155), verified newer config, actual owned hydrate/apply offline/missing/wrong owner/success, and shared-view protection. Frozen like/follow/publication, Recent A/B retention and Studio +30s/Music Note 60s/Recent 150s retained. Independent Work audit result FAIL remains true for old SHA; this *new* candidate still requires exact-SHA CI and future separate independent audit before release.
- **Safety:** no shared user data mutations, Firebase/Cloudflare/Rules/Functions/Worker deployment, main/TEST/PRODUCTION changes, or PREVIEW release. Stage416 OFF 1/4·25%; historic speed 5/5·100% not remeasured; app435 dev 3/4·75%, independent re-audit and real PC/mobile QA pending. GPT-6 Astra High additional use currently unavailable per user; do not request another high audit until they approve/are able.

---

## CURRENT — app435 targeted re-fix: cross-device exact click freshness + custom genre clear (2026-10-20 KST)

- PR #282 draft `fix/app435-integrated-parity`, parent source `58c0ee486ed67505b2fe645fbbbeb4cfd3924ceb`; base `preview` `11f46242f3c08fc9076dd10abe90be0008aac098` (app434 deployed). Source review [#282 audit note](https://github.com/andrawing1212/soridraw-music/pull/282#issuecomment-6286160619) failed two edge cases: stale local/request `customGenreInput` resurrected despite exact canonical `genre:[]`, and action memo returned a previously successful original after remote device mutation with unchanged local sourceVersion.
- **Developer fix candidate (requires exact new SHA CI + separate read-only independent audit)**: one-click merge ignores old `customGenreInput` when canonical or version-confirmed pending edit specifies genre without current custom input; preserves original or pending explicit current custom input. `getOrLoadMusicNoteOriginalRecipe456` now coalesces *in-flight* reads only; each sequential deliberate Next Song click refreshes one exact favorite document (not whole collection, no route-entry read or polling). 454 regression executes final Favorites→Studio genre restore and sequential cross-device changes with sourceVersion=0 plus concurrent dedupe, missing/offline retries, command/clear tests.
- Protect app410/421 likes/follows, app434 publication, 30s Studio save-heart, 60s Music Note, 150s Recent, Stage416 OFF. No shared Firestore/D1/RTDB original data changes, Worker/Functions/Rules edits, TEST/main/PRODUCTION or PREVIEW deploy. Stage416 1/4 · 25%, speed 5/5 · 100% historical/unmeasured, app435 3/4 · 75% candidate until independent audit. Real PC/mobile and 100k billed costs **unverified**.

---

## CURRENT — app435 exact-verified Next Song click round-trip repairs (2026-10-20 KST)

- **Branch** `fix/app435-integrated-parity`, PR #282 draft/unmerged, baseline `preview` `11f46242f3c08fc9076dd10abe90be0008aac098` (app434 deployed). Former candidate `e09d55def288b398420574c8199562f47306852d` independent source audit **FAIL** on real FavoritesPage click final resolver and old local direct command/clear outranking exact server legacy original.
- **Scope:** In `musicNoteNextSongRecipe.ts`, a demonstrably stored nonempty original requestPayload command defeats unverified stale cached command/clear; only version-compatible durable pending command or marked clear can override. In `FavoritesPage.tsx`, exact owned document click hydration sets a transient `__musicNoteNextSongOriginalVerified462` only on success; final click consumes premerged exact recipe rather than re-resolving old `requestPayload`, and explicit empty/null canonical genre skips generated-prompt display fallback. Original list/detail UI unchanged, no new database requests or writes.
- **Regression:** verify-454 now executes the real extracted FavoritesPage `applyKeywordsToNext` handler with `pendingAppliedKeywords` and mock display-genre inference and checks true exact null tempo / empty genre / historical direct command, stale local clear/command rejection, durable pending edit, and ordinary nonempty genre path. Existing 451/453 retained-edit and Recent persisted-version gates unchanged. Await new exact-SHA CI and **separate independent Work audit**; do not merge, deploy or modify shared data before audit PASS.
- **Protected:** Stage416 OFF 1/4 (25%); speed improvement historical 5/5 (100% unremeasured); app435 implementation 3/4 (75%, audit pending). 30s Studio save-heart, 60s Music Note, 150s Recent, app410/421 like/follow, app434 Explore publication, media/UI untouched. TEST/PRODUCTION remain unchanged; 100k billed cost and PC/mobile physical parity unverified.

---

## CURRENT — app435 canonical null/empty and genre/subgenre precedence safety (2026-10-20 KST)

- PR #282 fixed-SHA candidate after previous boundary repair `8c4d4fe4080dfc2459f55a0aa3ff355ec60df087` had GitHub CI 39324552584 PASS. Additional exact-original click gate protects explicit canonical `null`/empty array from legacy requestPayload and stale local subgenre, including verified pending genre changes. 454 targeted executable tests strengthened. **New commit still requires exact CI + separate independent audit before merge/deploy**.
- Preview baseline remains `11f46242f3c08fc9076dd10abe90be0008aac098` / app434 deployed; Stage416 OFF, TEST/PRODUCTION unchanged. Shared user data untouched, no Worker/Functions/Rules changes. Current app435 candidate 3/4 75% pending audit and live PC/mobile parity.

---

## CURRENT — app435 original-recipe and Recent cache durability correction (2026-10-20 KST)

- App434 remains deployed; base preview `11f46242f3c08fc9076dd10abe90be0008aac098`. app435 PR #282 `fix/app435-integrated-parity` stays draft/unmerged pending full exact SHA CI and independent audit. Previous head `4eb6bc17f9c4453a48c77988304a84b12d11f271` failed source audit on stale canonical recipe precedence and acknowledged Recent cache-write failure.
- Explicit next-song click: exact owned canonical original wins over stale local cached genre/tempo/vocal and explicit cleared null/[]; truly missing old fields may be recovered. Only verified, source-version-compatible durable pending Music Note Detail updates override, and historical stored direct input / newest proven manual clear remain protected. No extra server reads apart from existing explicit one-document hydration.
- Closed-device Recent A/B: after bounded canonical B aggregate read, document version advances ONLY if local recovered cache is durably persisted. Storage failure retains old revision and unverified retained gap for next-visit retry; unsettled A text and settled B saved/public/media protection remain separate. No new poll/listener/full scan/write.
- Stage416 OFF (1/4, 25%). Speed 5/5 100% historical and not remeasured. app435 code candidate 3/4 75% until independent audit. Shared user data and Worker/Functions/Rules/TEST/PRODUCTION unchanged; PREVIEW app434. PC/mobile actual QA and 100k billing still unverified.

---

## CURRENT — app435 FAIL-correction candidate (2026-10-20 KST)

- Base `preview` remains `11f46242f3c08fc9076dd10abe90be0008aac098` (app434 deployed). Work candidate PR #282 branch `fix/app435-integrated-parity`; previous exact source `4d9c24c15b02c644fd21e672f271de6e62c532f6` independently FAIL on two boundary cases. Current patch is **developer correction only, requires exact new SHA CI + separate read-only audit before merge/deploy**.
- Legacy click recipe 455: preserve layer-resolved newest canonical command vs older requestPayload deletion marker; protect latest proven clear. Test 454 adds actual click merge conflict fixtures.
- Recent retained draft: after guarded canonical gap read caches settled B, advance the verified canonical document version even while A text preview is unsettled; acknowledge only confirmed pending signals, not draft; 451 adds warm re-entry R0 and newer B2 revision read fixtures. Keep RTDB live draft R0 and local draft text protection.
- Stage416 OFF 1/4 (25%), speed prior 5/5 (100%, not newly measured), app435 implementation candidate 3/4 (75%, audit pending). No user data, Worker/Functions/Rules/D1, main/test/prod, or deployed PREVIEW changes. Real PC/mobile and 100k billing **unverified**.

---

## CURRENT — app435 retained-preview gap + old direct-input collision corrected (2026-10-20 KST)

- **Current branch:** `fix/app435-integrated-parity`; PREVIEW `preview` baseline `11f46242f3c08fc9076dd10abe90be0008aac098` **UNCHANGED**, app434 Hosting/Worker remains active. PR #282 draft/unmerged; TEST/PRODUCTION unchanged.
- **User-approved scope:** Fix two independently found FAIL causes only. Issue #237: PC/mobile Recent missed song B after retained RTDB edit-preview A; Issue #229: actual legacy direct command masked by auto-persisted `appliedKeywords.userInput:''`. Preserve recent 150-second UID batch, Music Note 60-second local-first, Studio save-heart 30-second, Explore app410/app421 and app434 publication improvements. No shared Firestore/D1/R2/RTDB user-data writes or cache resets.
- **Recent bounded missed-song repair #460:** first `userSync/{uid}/recentSongs` retained `edit-preview` sets per-UID local gap marker **separate from canonical document version/ACK**. When a previously unknown retained signal could hide older already settled song B, `App.tsx` does **one guarded Firestore `user_recent_songs/{uid}` aggregate read**, merging only older settled songs and protecting the newer unsettled A text. Successful cache application marks that one retained version gap verified; same preview repeat/reopen is R0. Live edit-preview remains RTDB R0 and never promotes itself to canonical ACK. Full scans/writes/polling avoided; genuinely new retained signals can cause one extra bounded read. Executable source-backed regression `verify-451` includes warm-cache profile revision stale N, B canonical N+1 and A retained draft; `verify-453` protects title/lyrics and existing saved heart/public/lock/media.
- **Legacy direct command repair #459:** Earlier apps stored empty top-level and appliedKeywords `userInput:''` by default even when historical `requestPayload.appliedKeywords.commandInput` (or known alias) contains actual instructions. `musicNoteNextSongRecipe.ts` now skips unproven empty defaults and restores the known nonempty stored direct command; never extracts command from generated prompt/lyrics. A genuinely marked later explicit clear (optional `manualCommandCleared` / `manualCommandClearedAt`) is respected with highest-precedence current value. `mergeMusicNoteNextSongClickRecipe455` prefers real latest local nonempty over older history; exact action-only favorite document hydration bypasses stale same-version detail cache. `verify-454` tests both original/local default empties and known old command plus explicit clear.
- **Important legacy uncertainty:** old records without a provenance/clear marker cannot distinguish a user intentionally cleared command from an automatically written empty default. This implementation **prefers demonstrably stored nonempty direct commands** when ambiguous. It never fabricates missing source. Physical user historical-song test still required.
- **QA:** full GitHub Quality run [39317923338](https://github.com/andrawing1212/soridraw-music/actions/runs/39317923338) **SUCCESS** on pre-doc source SHA `1c6d0c61934ab6e836cd7ddcff8ed81df1c6c626`; TypeScript, Build, Functions Build, 450-454 executable checks and frozen like/follow/publication, shared Rules read-only. After docs updates use actual new PR head and rerun exact SHA check. No Work independent PASS or real physical PC↔mobile parity yet.
- **Gate:** PR #282 **must not merge/deploy** until separate Work exact-SHA audit PASS. User #277 Explore personal hearts/count and broader #237 Music Note/Suno historical parity still not proven; TEST/PRODUCTION BLOCK. Stage416/420 OFF; 100k billing not measured.
- **Progress:** Stage416 1/4=25% (OFF), prior speed 5/5=100% (no new physical retest), app435 focused code & CI 3/4=75%, independent audit and user device acceptance pending.

---

## CURRENT — app435 #282 targeted historical Next Song and safe Recent preview repair (2026-10-20 KST)

- **PREVIEW still app434:** baseline `preview` `11f46242f3c08fc9076dd10abe90be0008aac098`; **app435 draft PR #282 unmerged and undeployed**, TEST/PRODUCTION code unchanged; no user data changed, no bulk writes.
- Earlier app435 independent Work audit FAIL `eeda03739b1bbe4888aa517c1747a4a7a24d172c`; further read-only exact-code review of `4cd0537c9f8c98b4d3ce600ea9ed35b78410a836` found P0 local draft row spread overwrites canonical save-heart identity/isPublic, plus legacy same-version detail cache masking persisted direct command.
- **Current code candidate**, before latest docs commit `dfc2edb3b8a851189df20c687aa60335de56e486` on `fix/app435-integrated-parity`; exact PR head may advance for docs.
- **Next Song root repaired:** in `FavoritesPage.tsx`, both Music Note list and detail `Next Song` explicitly use per-UID exact one original `favorites/{id}` `getDocFromServer`; `getOrLoadMusicNoteOriginalRecipe456` memoizes per-song/source-version only within session, bypasses old same-version memory/IndexedDB detail cache and retries absent/offline sources. Owner mismatch blocked. `mergeMusicNoteNextSongClickRecipe455` restores known persisted legacy aliases while honoring explicitly saved newest blank values; no generated prompt or lyrics used as original command. Studio continues `pendingAppliedKeywords` and `userInput` route.
- **Recent P0 separate repair:** `protectRecentCanonicalSnapshotFromPreview453` copies only title/prompt/lyrics/language map when remote canonical is older, preserves canonical saved heart/favorite ID, public/lock/media/owner identity; newer canonical timestamps outrank older draft. Live RTDB edit-preview `pickRecentSongLiveTextPreview457` also prevents nullable heart/public/media from stomping UI. `pickRecentSongLiveAppliedKeywords457` prevents null generation batch/index and genre drift from the compact signal. Live previews do not trigger Firestore reread/ACK; canonical changed-song sync remains bounded.
- **Media:** `musicNoteCompactMediaSync452` passes complete Suno share/cover/playback URLs before optional oversized arrays; bounded 24k itemJson without truncation.
- **Tests:** executable 450-454 updated with same-UID live preview, canonical A old vs cache draft A new and canonical B new, source exact document retrieval/caching/retry, older original direct command, audio URLs. Latest GitHub CI exact SHA required after docs; prior passing Run 39310563922 is superseded. **Do not claim QA PASS or Work PASS until latest exact SHA succeeds.**
- **Still user-P0 open:** #277 personal Explore hearts/count PC↔mobile first-load drift, #237 past Music Note/Suno/Recent list and saved-heart parity and stale caches, #229 real old-song direct command acceptance. No guarantee if historical original genuinely lacks saved command. app434 public/private/live-feed improvements remain protected. Stage416/420 OFF; Studio +30s heart, Recent 150s batch, Music Note 60s batch preserved. No verified 100k cost/real browser parity yet.
- **Next:** full GitHub TypeScript/Build + 450-454 & frozen regressions on exact head; independent Work/GPT-6 new exact SHA audit PASS; then only explicitly guarded PREVIEW merge/release, PC+mobile actual old-user-data QA. TEST/PROD BLOCK.

---

## CURRENT — app435 independent Work FAIL corrections, CI PASS, UNMERGED (2026-10-20 KST)

- **Current user priority:** Restore same-account PC/mobile parity, protect historical songs/media and Explore likes. Work independent audit of PR #282 initial source `eeda03739b1bbe4888aa517c1747a4a7a24d172c` **FAIL** on Recent stale canonical overwrite + incomplete Suno playback URLs, and the user specifically re-reported old Music Note '다음곡에 적용' manual-command loss. **Never merge the initial failing SHA**.
- **Candidate branch/PR:** `fix/app435-integrated-parity`, [PR #282](https://github.com/andrawing1212/soridraw-music/pull/282) currently draft/unmerged; use actual latest PR head and rerun GitHub checks after any doc change. Base `preview` before this patch `11f46242f3c08fc9076dd10abe90be0008aac098` still deploys app434.
- **Work P0-A correction:** RTDB `edit-preview` is never ACKed as Firestore and never triggers canonical read; exact cache preview marker keeps latest remote title/prompt/lyrics when a bounded missed-revision Firestore response is stale; other canonical songs are still merged; only a truly settled snapshot may ACK. `recentSongCanonicalPreviewGuard453` and `verify-453` execute conflict A old server/remote newer + B changed.
- **Work media correction:** bounded 24k fallback carries exact `audioUrl`, `sunoAudioUrl`, `streamAudioUrl`, other playback aliases ahead of optional oversized Suno arrays; `verify-452` exercises playable URL + cover + long historical media simultaneously. No URL trimming or data modification.
- **User P0 old Next Song:** on explicit own Music Note Apply (list and Detail), hydrate the exact original `favorites/{id}` document once even when local row has appeared fully loaded, then merge missing persisted legacy recipe and `requestPayload` into local newest recipe; no source prompt fabricated as direct command, no per-entry whole collection read. `verify-454` and app427 contracts protect original command aliases. If the original command was never persisted, restoration is unproven; user historical device QA required. GitHub Issue #229 remains open.
- **CI:** Updated integrated candidate passes TypeScript/Build/legacy like/follow/app434 publication/server Rules plus new 450-454 regression suites in [Run 39309692434](https://github.com/andrawing1212/soridraw-music/actions/runs/39309692434). This is **NOT independent re-audit**. New exact PR head after docs commits must be independently audited before merge/deploy.
- **Explicit remaining FAIL/unverified:** same-UID Explore personal filled-heart/counters initial divergence (#277), Music Note / Recent 2-device original count/ID/Suno media parity (#237), exact historical manual command user QA (#229). app434 improvements public/private, title and new public track updates must not regress. No 100k billing or cross-origin cache UA acceptance yet.
- **Safety:** shared user Firestore, R2, D1, RTDB data NEVER migrated/backfilled/deleted, no cache reset; app349 Studio heart +30s, Recent 150s grouped edit and RTDB no-read preview, Music Note 60s, app410/421 Explore likes, Stage416/420 OFF. Existing PREVIEW Worker/Hosting app434; TEST/PRODUCTION unchanged. Stage416 1/4=25%, speed old 5/5=100% not reverified, integrated correction engineering QA 3/4=75%, independent audit and user PC/mobile acceptance **PENDING**.

---

## CURRENT — app434 USER REAL-DEVICE FAIL: same-UID parity, Suno media, Explore likes (2026-10-20 KST)

- **Release != User PASS:** app434 PREVIEW Worker [39292729273] and Firebase Hosting/Rules [39294242410] deployed SUCCESS, but **actual PC/mobile acceptance FAIL**. User reports app434 improvements for #226 items 1,2,3,4,7; #8 appears improved but unconfirmed. Protect these.
- **#237 P0 still FAILED in real use:** same-account PC/mobile Recent-generated count and IDs differ; Studio saved-heart state and Music Note saved membership differ; historical Music Note songs, existing Suno URLs and card thumbnails differ. No PC/mobile source is presumed correct. No cache reset, destructive canonical overwrite, re-create, backfill or bulk read.
- **#277 NEW P0 user FAIL:** immediate first app434 entry shows same-account Explore personal hearts and likeCount disagreeing across PC/mobile on several already-liked tracks. New clicks before public settlement may repeatedly reverse hearts/counts; heart/count can differ independently, making existing #410/#421 USER PASS no longer reliable. Personal ledger corruption is not proven; diagnose read-only.
- **Source mapping, hypothesis NOT root-cause proof:** app421 `80bd7734ed211cb883327c1cf3ca7072ff9c77ab` → app434 `8eb3264f1c7abaf36a59026248a61c6700e3b9a0`: `exploreLikeService.ts` unchanged but new `ExplorePage.tsx` live-publication card count/caches path could compete with existing per-UID overlay. `resolveExploreLikeRemoteDisplayCount420` accepts remote provisional counts conditionally on local shared baseline; reproduce warm-cache mismatch without deleting stale guards. `userDataEngine.ts` app426 catalog known-mutation refresh; Suno media overlays and detail drafts can remain device-local when canonical/projection is stale. See Issues #237/#277.
- **Safety:** keep Stage416 5-minute public path OFF; Stage420 cutover OFF; app410/421 likes/follows, app349 immediate saved hearts / +30s canonical, Music Note 60s detail batch, app434 public/private/live feed/title/display, old next-song #229, PC/tablet/mobile UI unchanged. Never clone one device cache onto another.
- **P0 priority:** executable first-upgrade and private/public liked/count reverse-order tests (#277) plus recent aggregate / favorite membership / exact Suno media revision tests (#237), then minimum verified patch, TypeScript/Build/regression, GPT-6 exact SHA independent audit, PREVIEW real-device acceptance; TEST/PRODUCTION BLOCK. Data+cost measured only after safe reproducible tests.
- **Progress:** Stage416 1/4 25% (OFF); speed previous 5/5 100% unchanged/unverified for these bugs; app434 release steps 3/3 100% yet user acceptance FAIL; current parity triage 1/4 25% (GitHub symptoms/issues/source map completed, tests/patch/audit pending).
- **Environment:** no code changes, no new deployments, no shared data operations in this documentation task. Latest pre-triage preview HEAD `0b22b95e8903461008538c8a2285d35385084bdb`.

---

## CURRENT — app434 PREVIEW FULL DEPLOY PASS (2026-10-19 KST)

- **Branch / release HEAD:** `preview` release-trigger merge `7e0032fbdd607ee54a09c3aaba16497d9f018f57`; app version **434**; immutable independently audited product code `8eb3264f1c7abaf36a59026248a61c6700e3b9a0` and canonical PREVIEW Worker SHA256 `916550ff8534e5c0e0fb2378c1648e736b184854258b626113c7ad8f2f041f88`. PR #275 Hosting+Rules release trigger merged at `7e0032fbdd607ee54a09c3aaba16497d9f018f57`; no `main`/PRODUCTION promotion.
- **Firebase Candidate Function:** `publicationRelease431Candidate` created successfully in Run 39272527661 (Cloud Run user UI healthy); final CLI exit 1 was **post-create Artifact Registry cleanup-policy** only, exact function inventory postflight still unverified. **Do not rerun initial create.** Existing `SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET` bound at creation. Address: `https://asia-northeast3-soridraw-app-866a5.cloudfunctions.net/publicationRelease431Candidate`.
- **Cloudflare PREVIEW Worker:** Run [39292729273](https://github.com/andrawing1212/soridraw-music/actions/runs/39292729273) **SUCCESS**: existing like/follow/publication regression gates PASS, Stage416 signed release gate PASS, remote D1 read-only preflight PASS, protected Worker versions snapshot PASS, audited canonical deployment + smoke verification PASS. TEST/PRODUCTION Worker versions protected.
- **Shared RTDB app434 public publication Rules:** PR #274 additive safety workflow and strict guard independently quality PASS Run 39293256307; guarded Firebase release Run [39294242410](https://github.com/andrawing1212/soridraw-music/actions/runs/39294242410) **SUCCESS**. Remote before: `418_SHARED_RTDB_RULES_DELTA_PREFLIGHT=PASS additive-server-only-416-without-public-publication-429`; app434 guard saw **exactly two missing publication nodes**, two pre-PUT checks PASS; `434_STAGE416_PRIVATE_RULES_PRESERVED_EXACT=STAGE416_DORMANT`; post-PUT `SHARED_RTDB_RULES_EXACT_MATCH=PASS`. Existing Stage416 private roots and unrelated permissions preserved. **No user-data migration, backfill, deletion or other data modification.** Shared Rules are intentionally common across PREVIEW/TEST/PRODUCTION.
- **Firebase PREVIEW Hosting:** same Run 39294242410 **SUCCESS**, `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_APP_VERSION=434`, `PREVIEW_EXACT_BUILD=PASS`, `TEST_PRODUCTION_UNCHANGED=PASS`. Actual URL: `https://preview.soridraw.com/`. TypeScript / Build / like/follow regressions PASS in release.
- **Protected working functions:** app421 legacy likes/follows, app410 personal-like and dormant Stage416, app349 Studio save heart, Music Note/Library sharing, #229/#237, UI/CSS/split/PC-tablet-mobile unchanged. No `main`/TEST/PRODUCTION app code or Hosting promotion. App version != data revision; no bulk feed/profile regeneration.
- **Remaining verification:** User live functional acceptance on PC/mobile (same-account/publication RTDB new signal, Explore feeds/recommend/latest/popular, public profiles, publish/unpublish, like/unlike, follow, preserved cache after upgrade); production-context and 100k cost measurements not yet validated. Candidate Function exact ACTIVE/runtime inventory from gcloud still lacks automated postflight due cleanup policy. Artifact Registry cleanup policy is separate scoped operations item; don't use unapproved --force.
- **Next work after PREVIEW live acceptance:** separately design/audit/fix release engine reliability and duration (pin tests to audited artifact without outdated verifier drift, preflight release jobs before trigger, avoid duplicate install/tests, distinguish successful Functions creation from post-create registry policy), then TEST promotion only on explicit request; PRODUCTION only on explicit approval.
- **Progress:** Stage416 public 5-min activation still 1/4 25% (OFF); speed 5/5 100%; **app434 PREVIEW release complete**, user functional validation pending.

---

## CURRENT — app434 Worker PREVIEW deployed PASS; safe shared Rules release rebase prepared (2026-10-19 KST)

- **Worker Run [39292729273](https://github.com/andrawing1212/soridraw-music/actions/runs/39292729273): SUCCESS**, commit `ad96e2d658f2123d19dc4e0712e7afc4411aeda8`; exact audited app434 source `8eb3264f1c7abaf36a59026248a61c6700e3b9a0`; preflight/Cloudflare Worker deploy/smoke/protected TEST/PRODUCTION checks PASS. Hosting remains previous app421; Rules app434 publication nodes not deployed.
- **Shared RTDB Rules safety:** user-data RTDB common across environments. Existing live Stage416 server-only roots MUST NOT be removed. Original app434 local `database.rules.json` lacks those roots, so raw PUT is forbidden. Earlier safe fix PR #265 (Run 39287822644 SUCCESS) could not be merged cleanly on latest PREVIEW due diverged docs. Exact audited four non-doc file blobs from #265 reapplied unchanged onto latest PREVIEW in this branch: Hosting workflow only changes Rules path to exact additive derived candidate; quality workflow adds targeted checks; verifier192 enforces this policy; verifier434 independently checks current Rules and Stage416 preservation. No release trigger touched and no Rules write initiated.
- **Stop gates:** independent review + CI on this new branch; then guarded app434 Hosting trigger (Rules=true). The workflow must verify live Rules are exactly base+Stage416 missing only two publication nodes before PUT; no user data copy/migration/backfill. After deploy verify remote app434 build and no TEST/PRODUCTION change.
- **Function:** publicationRelease431Candidate created successfully, Cloud Run showed healthy, but cleanup-policy post-create error leaves exact Function inventory read-only postflight unverified. No re-create allowed.

---

## CURRENT — app434 Worker Run 39291805942 predeploy VM test environment failure (2026-10-19 KST)

- **Release PR #271 merge `f0e19d2df15c78e807e83fdeb753c03083dac352`** triggered [Run 39291805942](https://github.com/andrawing1212/soridraw-music/actions/runs/39291805942). **FAIL BEFORE WORKER DEPLOY** at `Pin audited app427-compatible verifier`; Worker preflight, snapshots, Cloudflare deploy, Rules, Hosting all SKIPPED.
- **Exact log:** audited app204 verifier PASS; app427 test's TypeScript `transpileModule` emitted `Object.defineProperty(exports,...)` for module source, but node `vm.runInNewContext` received only `globalThis`, causing `ReferenceError: exports is not defined`. This is a test harness VM environment problem, not demonstrated user functionality failure.
- **Minimal correction branch:** add `exports: {}` solely to `scripts/verify-427-legacy-next-song-parity.mjs` VM sandbox. Update Worker release workflow's immutable verifier427 commit/blob pin to exact corrected test `72d7d05fb41e3606641bdc1b281158ab9cea5e14` / `7c80e7e52d92e0ac81f102b6ceae75d42a3b2eaf`. App/Worker source and canonical SHA256 `916550ff8534e5c0e0fb2378c1648e736b184854258b626113c7ad8f2f041f88` unchanged. No test skipped or relaxed.
- **BLOCK:** validate full strict verifier on exact audited source in CI, then independent merge review; only then new Worker trigger. Never rerun initial Function; no live RTDB/D1 user data or TEST/PRODUCTION changes. Shared Rules additive fix remains separate PR #265, must not deploy raw `database.rules.json`.

---

## CURRENT — app434 Worker Run 39290235396 additional obsolete 204 patch-text regex fixed (2026-10-19 KST)

- PR #269 merge 3774b51eba542c821ca9a30e970bbe98dbe6088a triggered Run 39290235396, FAIL BEFORE WORKER DEPLOY in strict pinned-verifier precheck. Both verifier git blobs fetched correctly; app204 test failed at line 58 scanning entire legacy patch100 source for note?.lyrics string, despite that string occurring only in the source's explicit negative no-lyrics safety guard.
- Corrected verify-204-explore-next-song-parity.mjs retains its direct no-finished-lyrics assertion on the actual canonical runtime function and requires patch100 to contain its explicit generated-lyrics rejection guard; never suppress the actual safety test.
- Release Workflow now pins corrected strict verifier204 Git blob 4a760c8b7d007ee5d9d55ebb1c4f1869485d2e67 from commit 0e8b1ebf3b1dc940a9faf01157a073fc2859a275, plus independently checked verifier427 blob 1ef8ead0419426860e7fc13b34be688744ed992e; audited Worker source remains 8eb3264f1c7abaf36a59026248a61c6700e3b9a0 / SHA256 916550ff8534e5c0e0fb2378c1648e736b184854258b626113c7ad8f2f041f88.
- No Worker preflight/Cloudflare deploy/Hosting/Rules/shared D1 modification ran in this failed release. PR CI PASS and a distinct trigger required before retry. Exact like/follow/cost contracts, main and production remain protected.
- Separately verified additive public RTDB PR #265 has read-only live quality SUCCESS (Stage416 dormant, public publication roots missing), but was not merged/deployed as of this record.

---

## CURRENT — app434 Worker Run 39288697951 strict 427 test false-positive (2026-10-19 KST)

- PREVIEW Worker PR #267 merged at `6d746299414c5303912530e3ce836af958612486`. Run [39288697951](https://github.com/andrawing1212/soridraw-music/actions/runs/39288697951) **FAIL BEFORE PREVIEW CLOUDFLARE DEPLOY** at pinned-verifier precheck. Release SHA, Worker source SHA256, root dependencies and corrected app204 verification passed.
- **Precise failure:** old `verify-427-legacy-next-song-parity.mjs` asserts no `note?.lyrics` string anywhere in patch100 source; patch100 necessarily contains that string only inside its explicit NEGATIVE runtime safety guard, so regex wrongly flags the protective check as possible generated-lyrics leakage. The actual audited canonical `buildMusicNoteShareBundle015` runtime has no such field, confirmed by source-bound function extraction.
- **Fix:** tighten `verify-427-legacy-next-song-parity.mjs` to inspect actual canonical runtime function and assert no finished lyrics, and **also** require patch100's explicit reject-check to remain. Worker release workflow pins both verifier204 and verifier427 by immutable Git blob SHAs and executes them on exact audited product `8eb3264f1c7abaf36a59026248a61c6700e3b9a0`, while rechecking canonical Worker SHA256 `916550ff8534e5c0e0fb2378c1648e736b184854258b626113c7ad8f2f041f88`. No Worker/product modifications.
- **Release guard:** CI PASS + independent source audit required before separate Worker trigger; Worker D1 preflight, smoke, rollback, TEST/PRODUCTION snapshot cannot be bypassed. Worker/Rules/Hosting not yet deployed.
- **Parallel Rules:** PR #265 read-only live Rules audit Run 39287822644 SUCCESS (`434_SHARED_RTDB_RULES_ONLY_TWO_ADDITIVE_NODES=ADD_ONLY_TWO_PUBLICATION_NODES`, `434_STAGE416_PRIVATE_RULES_PRESERVED_EXACT=STAGE416_DORMANT`), but PR remains unmerged and no shared RTDB writes have run.

---

## CURRENT — app434 Worker Run 39285238235 FAIL: fixed verifier shadowed by audited checkout (2026-10-19 KST)

- PR #264 merge `186e21ae311ca514d433240e500f0051448ed2c8` triggered PREVIEW Worker Run [39285238235](https://github.com/andrawing1212/soridraw-music/actions/runs/39285238235). All early Worker checks PASS, but `Verify existing like and action regressions` failed on old app204 regex at `scripts/verify-204-explore-next-song-parity.mjs:36`; **Worker deployment, preflight and version snapshot never ran**.
- **Root cause:** Worker Workflow correctly checks out exact audited product `8eb3264f1c7abaf36a59026248a61c6700e3b9a0` and therefore restores the obsolete bundled app204 verifier even after PR #263 fixed the same test on `preview`. Do not change the pinned audited product code to bypass this.
- **Isolated release fix prepared:** after exact checkout, fetch only known PR #263 merge `19b484e45f28254710b0e47a4cfa5286afb51e91` and replace only the app204 test file, guarded by immutable verifier Git blob `f14d55b91860c69d13ebbfd1d07d611990124bf8`. Run app204 and app427 strict checks and confirm immutable Worker SHA256 `916550ff8534e5c0e0fb2378c1648e736b184854258b626113c7ad8f2f041f88`. No Worker/client/application file altered; all original regressions preserved.
- Independent CI PASS required before merging workflow-only fix, then separate one-time Worker trigger retry. Never use an old failed trigger to silently redeploy; Cloudflare/Hosting/Rules are still not deployed for app434.
- **Parallel shared Rules correction PR #265**: quality Run [39285460436](https://github.com/andrawing1212/soridraw-music/actions/runs/39285460436) failed due old `verify-192-cross-account-public-like-live.mjs` demanding unsafe `--data-binary @database.rules.json`; this was updated on PR branch to require additive Stage416-safe release and must gain new CI PASS before merge. No shared Rules write occurred.
- PREVIEW Candidate Function remains created / Cloud Run green, prior cleanup-policy exit 1; no Function recreation. TEST/PRODUCTION and shared user data unchanged.

---

## CURRENT — app434 Worker release blocked by obsolete app204 next-song marker gate (2026-10-19 KST)

- **Worker release attempt #2** PR #262 merge `cf4fb44649a94fa03c45fe8a85229b3df33c3069`, Run [39277598795](https://github.com/andrawing1212/soridraw-music/actions/runs/39277598795) **FAIL BEFORE DEPLOY** in `Verify existing like and action regressions`. Root TypeScript installation worked; no Worker deployment or D1 write occurred.
- **Exact cause:** `scripts/verify-204-explore-next-song-parity.mjs` asserts obsolete inline `SORIDRAW_PUBLIC_NEXT_SONG_COMMAND_PARITY_204_20260926` marker and direct `applied.userInput ?? note?.userInput` in canonical Worker. Independently audited patch100 replaced that function with stronger app427 requestPayload/canonical/legacy merge and original-command precedence, so the old marker/direct expression are absent by design. The new canonical Worker contains `SORIDRAW_MUSIC_NOTE_LEGACY_NEXT_SONG_PARITY_427_20261018` and the expected `requestApplied`, `mergeMissing`, `firstCommand`, and persisted-only `shareText015(applied.userInput,4000)` runtime guards.
- **Release gate correction only:** retain all app204 existing field/fallback/no-finished-lyrics checks, replace only obsolete textual marker/direct fallback assertions with app427 stronger runtime checks, and add `verify-427-legacy-next-song-parity.mjs` to both Worker release regression suites. No app/Worker/Functions/RTDB Rules/D1/user data changes; no trigger touched in this PR.
- **Gates:** CI PASS → distinct release trigger retry → Worker preflight and smoke PASS → only then RTDB Rules/Hosting. If any further regression fails, STOP; no silent test bypass.

---
## CURRENT — app434 Worker release blocked by missing root CI TypeScript dependency (2026-10-19 KST)

- **PREVIEW-only Worker request:** PR #260 merge `3f7de76c5df3a31e2eb87fbd6873a9aff239ff57` triggered Run [39276384675](https://github.com/andrawing1212/soridraw-music/actions/runs/39276384675), overall **FAIL BEFORE WORKER DEPLOY**.
- **Precisely logged cause:** `Verify existing like and action regressions` called `scripts/verify-192-cross-account-public-like-live.mjs`, which imports `typescript` from the project root. Existing Worker release workflow installed only Worker tooling in its subdirectory; root `node_modules/typescript` was missing (`ERR_MODULE_NOT_FOUND`). Product code/Worker source fault not found.
- **Isolated release-system correction:** add `npm ci --ignore-scripts --no-audit --no-fund` in root, with `require.resolve('typescript')` and `require.resolve('tsx')` guard **before** the unchanged Worker regression suite. No bypass/skip of any existing tests, D1 preflight, SHA256 verification, or rollback. No product/Worker bytes changed.
- **Deployment status:** prior Function is created and shown green in user Cloud Run screenshots; missing Artifact Registry cleanup policy still unresolved; Function exact postflight inventory unverified. PREVIEW Worker has NOT been deployed (steps `One-shot preflight`, `Snapshot protected Worker versions`, `Deploy canonical PREVIEW Worker once` all skipped). Shared Rules and Hosting remain app421 / not deployed. TEST/PRODUCTION untouched.
- **NEXT:** CI for release-workflow correction, compare diff narrowly, then independently verify/reapprove and change `.deploy/preview-worker-release.trigger` in a new one-time PR for retry. No Worker trigger edit in this correction PR. If Worker release gate fails again, stop without Hosting.

---
## CURRENT — app434 Candidate Function CREATED; Firebase cleanup-policy postdeploy FAILED (2026-10-19 KST)

- **Trigger:** PR #258 merged to `preview` SHA `734b9e807b3732417a80c05a4b46e5f59a0ae66e`; one-function release Run [39272527661](https://github.com/andrawing1212/soridraw-music/actions/runs/39272527661) has overall GitHub Actions **FAIL**, but this is **not a Function creation failure**.
- **Confirmed from Firebase CLI job logs:** isolated exact audited Candidate packaging PASS; prior Stage420 missing-secret discovery issue bypassed; authenticated project `soridraw-app-866a5`; target not existing before creation preflight PASS; `publicationRelease431Candidate(asia-northeast3)` **Successful create operation** (2nd Gen Node.js 22). Reported HTTPS URL: `https://asia-northeast3-soridraw-app-866a5.cloudfunctions.net/publicationRelease431Candidate`.
- **Secret binding:** Firebase CLI confirmed access to existing `SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET` for runtime service account `91309780603-compute@developer.gserviceaccount.com`; logs show it granted the Secret Accessor role to that account. This is a live secret-access IAM change performed automatically by Firebase deployment, not a new secret or change to the secret payload.
- **Only post-create error:** Firebase CLI detected no Cloud Functions container Artifact Registry cleanup policy in `asia-northeast3` and returned `Functions successfully deployed but could not set up cleanup policy`. The workflow therefore skipped `Verify exact one-function delta and protected refs`, and final `431_EXACT_ONE_PREVIEW_FUNCTION_DEPLOY=PASS` was not emitted.
- **STOP:** do not rerun initial-create release (function now exists); do not create duplicate Function or run Worker/Rules/Hosting. Live Cloud Functions/Cloud Run ACTIVE, Node.js runtime, secret binding, HTTP method/auth behavior, and unrelated Function inventory must be **read-only verified** first. No CLI postflight result is available yet; source of creation is the actual Firebase tool log.
- **Operational follow-up:** handle `asia-northeast3` Artifact Registry image cleanup policy separately with scoped approval/least privilege; do not make an unreviewed `--force` deploy or set an unreviewed policy just to change the CI badge. Correct the release workflow so successful creation followed by a cleanup-policy-only error still checks live ACTIVE and unaffected Functions before marking release successful, with new independent audit.
- **Unchanged:** product and canonical Worker SHA256 `916550ff8534e5c0e0fb2378c1648e736b184854258b626113c7ad8f2f041f88`, app434 audited product SHA `8eb3264f1c7abaf36a59026248a61c6700e3b9a0`, old Worker/Hosting app421 triggers, shared RTDB Rules/D1 schema/user data contents, TEST/PRODUCTION branches. Real PREVIEW PC/mobile and 100k-scale cost unverified.
- **Progress:** Stage416 1/4 25%; app speed 5/5 100%; app434 release blocked at Function ACTIVE/inventory postflight, despite SUCCESSFUL creation. Follow release order: Function VERIFIED → exact PREVIEW Worker → read-only Rules+Hosting app434 → user live testing.

---
## CURRENT — app434 Function 403: missing unrelated Stage420 secret; isolated-package release fix prepared (2026-10-19 KST)

- **Confirmed user Cloud Console:** project ID `soridraw-app-866a5`. Secret Manager shows only `SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET`. The `SORIDRAW_LIKE_GUARD_HMAC_V1_SECRET` required by unrelated Stage420 exports is absent. Do not create a placeholder secret or add broad IAM access.
- **Actual failure:** Function Run `39257665533` failed while firebase-tools analyzed every export from `functions/lib/securedIndex.js` even though `--only functions:publicationRelease431Candidate` was specified. No active Function creation was verified. Worker/Rules/Hosting deployment requests remain 0.
- **Safe fix prepared on dedicated branch:** build exact audited app434 Function TS into compiled JS as normal, byte-copy `explorePublicationReleaseEndpoint431.js` and `explorePublicationRelease431.js` into a temporary isolated Functions package with only `publicationRelease431Candidate` export and identical shared RTDB Admin initialization. Pin dependency versions from audited functions lockfile. Deploy with separate temporary Firebase config so CLI never sees unrelated Stage420 functions/secrets.
- **No product change or deployment:** app434 source stays audited SHA `8eb3264f1c7abaf36a59026248a61c6700e3b9a0`; canonical Worker SHA256 stays `916550ff8534e5c0e0fb2378c1648e736b184854258b626113c7ad8f2f041f88`. No trigger modification in fix; no IAM, Secret Manager, Rules, shared user data or D1 changes.
- **Gate:** CI → separate independent audit of isolated Function release path → verify live Function inventory after the previous failed attempt → fresh audited trigger for one Function only → ACTIVE and secret binding → only then Worker → Rules → Hosting app434. Never rerun the failing workflow blindly.

---
## CURRENT — app434 PREVIEW Function initial deploy FAIL: Secret Manager metadata permission (2026-10-19 KST)

- **baseline:** `preview` PR #255 merge `5591e9343e04743aac9c06b6eb633b3dd00ae9e0`; exact independent product/release artifact remains `8eb3264f1c7abaf36a59026248a61c6700e3b9a0` (Worker SHA256 `916550ff8534e5c0e0fb2378c1648e736b184854258b626113c7ad8f2f041f88`).
- **Function release trigger executed:** PR #255 added only `.deploy/publication-signal-preview-release-431.trigger`, requiring `release=app434`, `audit_result=PASS` and exact audit SHA. Workflow Run [39257665533](https://github.com/andrawing1212/soridraw-music/actions/runs/39257665533) **FAIL**.
- **verified SUCCESS before failure:** exact target checkout, TypeScript/Function source checks, Google auth, `gcloud secrets describe SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET`, full existing Functions inventory, target Function missing preflight.
- **failure at Firebase discovery before function creation log:** firebase-tools CLI analyzes the entire `default` codebase and tried `secretmanager.secrets.get` for unrelated existing `SORIDRAW_LIKE_GUARD_HMAC_V1_SECRET` (referenced by Stage420 in `functions/src/index.ts`). Google Secret Manager returned HTTP 403 (insufficient metadata permission or secret not found). **Do not change product/function exports or blindly create a new secret.**
- **deployment hold:** GitHub Action is FAIL; no `431_EXACT_ONE_PREVIEW_FUNCTION_DEPLOY=PASS` and no ACTIVE/inventory postflight. There was no logged create step before the CLI 403, but independent Cloud Functions live inventory after FAIL is **unverified**; do not assert complete no-op. Worker/RTDB Rules/Hosting triggers remain untouched, so none of those releases was requested; PREVIEW Hosting still app421 pending fresh URL check. TEST/PRODUCTION code branches unchanged.
- **required remediation:** identify the `FIREBASE_SERVICE_ACCOUNT_SORIDRAW` deploy principal, use Cloud Console to verify the Secret exists, and grant only the necessary `secretmanager.secrets.get` metadata permission scoped to that existing secret (or use an audited isolated deployment mechanism). Check current target Function live inventory before any retry. **No IAM/Secret Manager change was executed in this workstream.**
- **stop-on-failure:** do not re-run this old initial-create workflow automatically, do not create another Function release trigger, do not deploy Worker/RTDB Rules/Hosting until the missing permission and target state are verified and a separate safe retry passes. Shared user data/D1 migration/delete/backfill = 0; 100k-user billing and PC/mobile live test unverified.
- **state/progress:** P0-1 4/6 67%, P0-2 4/5 80%, P0-3 3/5 60%, Stage416 1/4 25%, app speed 5/5 100%; app434 overall PREVIEW release **BLOCKED** at Function step.

---

## CURRENT — app434 release audit PASS; isolated PREVIEW Function push-trigger repair (2026-10-19 KST)

- **independent final release artifact audit PASS:** app434 exact release source `8eb3264f1c7abaf36a59026248a61c6700e3b9a0`; Worker SHA256 `916550ff8534e5c0e0fb2378c1648e736b184854258b626113c7ad8f2f041f88`; no product changes after product-audit SHA.
- **discovered release block:** the `publication-signal-preview-release-431.yml` `workflow_dispatch` lives only in `preview`; GitHub default `main` does not have it, so manual dispatch cannot execute.
- **minimal release-system edit:** the same existing PREVIEW Function workflow now additionally supports a `preview` branch push of the dedicated `.deploy/publication-signal-preview-release-431.trigger` path. For app434 push it requires `release=app434`, `audit_result=PASS` and exact pre-audited SHA above; source is checked out by SHA before preflight/one-Function-only deploy. Manual mode retained but cannot be invoked until default branch includes the workflow.
- **this commit is NOT a release trigger:** no `.deploy/*` trigger files added/changed. Product code, audited Worker bytes, Functions implementation, shared RTDB Rules, D1, UI/CSS, TEST/PRODUCTION and user data are unchanged.
- **status:** PREVIEW live remains app421; Function, Worker, Rules and Hosting deployment all 0. Independent focused audit of the workflow change is still required before creating any Function trigger.
- **next:** separate workflow-only independent audit → explicit PREVIEW Function trigger referencing `8eb3264f...` → verify ACTIVE and exact binding → Worker release → shared read-only Rules and Hosting app434, all with stop-on-failure.
- **progress unchanged:** Stage416 1/4 25% · app speed 5/5 100% · P0-1 4/6 67% · P0-2 4/5 80% · P0-3 3/5 60%. Release-system fix: workflow change prepared, audit/deploy pending.

---
## CURRENT — app434 product audit PASS; PREVIEW release artifact materialized; focused release audit pending (2026-10-19 KST)

- **product audit PASS:** GPT-6 independently passed app434 source `8b793206c67277dbe78b97426a340bcb2a613cdb` for the same-timestamp publication receive/ACK ordering fix.
- **release preflight blocker found before deploy:** the canonical PREVIEW Worker workflow deploys the repository-owned complete `canonical/preview-worker.js` and does **not** replay `release-patches.json`. At the audited source, patch100/101 existed as audited patch files but the canonical Worker itself did not contain them. Deploying that runtime would have omitted #229/app431~434 Worker behavior, so the coordinated PREVIEW release was stopped before any service changed.
- **release artifact correction:** PR #252 → `7f1a4031974547b0884d747bbc502303d74a9555`. No new publication algorithm was authored. The exact audited base Worker was transformed by the unchanged audited patch100 then patch101, and that output became the canonical PREVIEW Worker.
- **artifact lock:** canonical Worker SHA256 = `916550ff8534e5c0e0fb2378c1648e736b184854258b626113c7ad8f2f041f88`; `canonical/source-sha256.txt` matches. PREVIEW app identity is now source-only `app-version.json=434`.
- **provenance verifier:** `scripts/verify-435-preview-worker-release-artifact.mjs` fetches the exact app434 audited base, proves current patch100/101 blobs are byte-identical to that audit SHA, re-materializes them in order, requires byte-for-byte equality with canonical Worker, verifies SHA256, Candidate Function endpoint binding and app version 434.
- **QA:** first PR #252 Run `39167908417` failed only because the new verifier used Node's default stdout buffer for a ~2 MB `git show`; product/app428~434 checks before that point were PASS and no deployment occurred. Verifier-only buffer handling was fixed. Final Run `39168027033` **SUCCESS**: app428~434, exact patch100/101 materialization, canonical SHA256, Function endpoint binding, app version 434, Functions build, TypeScript, Build, frozen likes/catalog and live RTDB Rules read-only preflight PASS. Guest browser smoke remained on-demand/skipped.
- **unchanged/frozen:** client app434 logic after the audited SHA is unchanged; Functions implementation, RTDB Rules, D1 schema, #229 logic, #237, app421 likes/follows, app349 save-heart, Music Note batching and UI/CSS remain protected.
- **deployment:** **none**. Firebase Hosting/Functions/RTDB Rules and Cloudflare Worker were not deployed. PREVIEW live remains app421. TEST/PRODUCTION unchanged. Shared user data/D1 migration/backfill/delete = 0.
- **cost:** 100k-scale RTDB/Worker/R2 real billing remains unverified until PREVIEW live measurement.
- **next gate:** latest `preview` HEAD after the docs-only merge is the exact focused release-artifact audit SHA. Verify artifact provenance/release path only; do not re-open already-PASS app434 product logic without a concrete regression.
- **after focused PASS:** deploy in compatibility order: `publicationRelease431Candidate` Function → exact canonical PREVIEW Worker → read-only publication RTDB Rules + Hosting app434 → actual preview URL/cost/PC-mobile-second-account verification.

### Progress remains frozen until the exact release artifact passes independent audit
| Work | Progress | State |
|---|---:|---|
| P0-1 공개곡 정합성 #226 | **4/6 · 67%** | product audit PASS; exact release artifact audit pending |
| P0-2 legacy next-song/shareBundle #229 | **4/5 · 80%** | patch100 product logic audit PASS; deployment pending |
| P0-3 Music Note membership/save-heart #237 | **3/5 · 60%** | code correction frozen; real-device pending |
| Stage416 | **1/4 · 25%** | P0 hold |
| Curated PR #200 | **0/4 · 0%** | hold |
| app421 likes | **5/5 · 100%** | USER PASS / frozen |
| app speed | **5/5 · 100%** | complete / protect |

---

## CURRENT — app434 same-timestamp publication version ordering fixed; independent re-audit pending (2026-10-19 KST)

- **app433 audit FAIL target:** `e89fbbad0a3e89d0e7615cb3ec263cb6fdb3382f`.
- **product correction merge:** PR #250 → `07810831d99fd37b366412265564085ae0a1de2a`.
- **audit finding corrected:** the RTDB receiver no longer drops a higher `signal.version` merely because the exact R2 row timestamp is equal. Per-track receive ordering is now `row.at` first and `signal.version` as the equal-timestamp tie-breaker. Older timestamps remain rejected.
- **settled ACK corrected:** local settled records now persist `at + version + checkedAt`. A public v10 ACK cannot suppress a same-timestamp private v11 signal. Existing timestamp-only localStorage rows remain readable as `version=0`, so app upgrades do not require cache reset/migration and cannot hide a newer version.
- **UI wiring:** Explore passes the actual server signal version into both settled-check and settled-write paths. app433's Recommended/Latest insertion policy and delayed-public-card guard remain unchanged.
- **executable regression:** `scripts/verify-434-publication-signal-version-order.mjs` transpiles and executes the actual `explorePublicPublicationSyncService.ts` receiver with mocked RTDB/localStorage. Public v10 → same-timestamp private v11 is delivered; v10 ACK does not suppress v11; v11 settles; legacy timestamp-only ACK remains upgrade-safe.
- **QA:** PR #250 head `9dfbe57e920b6ea2676f986d5f332045ff1bb53c`; Run `39162669251` **SUCCESS**. app434 service/ACK tests, app428~433 regressions, Functions build, TypeScript, Build, frozen likes/catalog and live RTDB Rules read-only preflight PASS. Browser smoke remained on-demand/skipped.
- **unchanged/frozen:** Worker patch100/101 implementation, Functions implementation, RTDB Rules, D1 schema, #229, #237, app421 likes/follows, app349 save-heart, Music Note batching, UI/CSS, shared user source data.
- **cost status unchanged:** 10만 active Recommended/Latest 규모 RTDB/Worker/R2 실제 청구비용은 PREVIEW 실측 전이며 PASS로 주장하지 않는다. app434는 신호 순서 정합성만 수정했고 추가 서버 read/write를 만들지 않는다.
- **deployment:** none. PREVIEW live remains app421. TEST/PRODUCTION unchanged. No shared user-data mutation, D1 migration/schema/backfill/delete.
- **next gate:** latest `preview` HEAD after the docs-only merge is the exact GPT-6 independent re-audit SHA. Do not deploy before PASS.

### Progress remains frozen until independent PASS
| Work | Progress | State |
|---|---:|---|
| P0-1 공개곡 정합성 #226 | **4/6 · 67%** | app434 exact audit-fail correction merged; re-audit pending |
| P0-2 legacy next-song/shareBundle #229 | **4/5 · 80%** | code PASS / frozen |
| P0-3 Music Note membership/save-heart #237 | **3/5 · 60%** | code correction frozen; real-device pending |
| Stage416 | **1/4 · 25%** | P0 hold |
| Curated PR #200 | **0/4 · 0%** | hold |
| app421 likes | **5/5 · 100%** | USER PASS / frozen |
| app speed | **5/5 · 100%** | complete / protect |

---

## CURRENT — app433 app432 audit FAIL corrections merged; independent re-audit pending (2026-10-19 KST)

- **audit FAIL target:** `ddbe172fd178f6504a50cff26ed831c5a743460f`.
- **product correction merge:** PR #248 → `843c1f044012f0f2c413c92969b861f6234a9ee1`.
- **Recommended/Latest explicit insertion:** new-public insertion no longer depends on inferring `sort=latest` from the shared backing request URL. A pure policy explicitly allows `recommended` and `latest`, denies `popular`. The recommendation home continues to derive its rails/models from the updated `tracks` pool.
- **public→private race guard:** each mounted live-sync path records the latest server publication signal per track using signal `version + at + status`. A delayed older public Edge-card response is rechecked immediately before cache/UI apply and is refused after a newer private signal. Executable regression also proves a newer signal version wins when R2 timestamps are equal within one millisecond.
- **cost claim correction:** removed the invalid `115.2 MB/event absolute max` assertion. The verifier now uses `Buffer.byteLength(..., 'utf8')` only as an application-body diagnostic. Run sample for max-length multibyte test signal = **2084 bytes**. This is not a Firebase billed-byte ceiling.
- **100k cost remains unverified:** RTDB publication fanout and live-card Worker requests are still O(active Recommended/Latest viewers) per publication signal. Cloudflare `caches.default` is Edge/PoP-local; Edge HIT gives R2=0, while cold/concurrent misses may each reach exact R2. Real 100k RTDB/Worker/R2 billing/network cost requires PREVIEW measurement and is **not claimed PASS** by source tests.
- **frozen:** Worker patch100/101 behavior, Functions implementation, RTDB Rules, D1 schema, #229, #237, app421 likes/follows, app349 save-heart, Music Note batching and UI/CSS are unchanged by app433.
- **QA:** PR #248 head `d48dd823f402b7db5b4115be9af6fccaa39a6153`; Run `39160917679` **SUCCESS**. app433 executable policy/race tests PASS; app428~432 regressions, Functions build, TypeScript, Build, frozen likes/catalog and live RTDB Rules read-only preflight all PASS.
- **deployment:** none. PREVIEW live remains app421. TEST/PRODUCTION unchanged. No shared user-data mutation, D1 migration/schema/backfill/delete.
- **next gate:** latest `preview` HEAD after the docs-only merge is the exact GPT-6 independent re-audit SHA. Do not deploy before PASS.

### Progress remains frozen until independent PASS
| Work | Progress | State |
|---|---:|---|
| P0-1 공개곡 정합성 #226 | **4/6 · 67%** | app433 audit-fail correction merged; re-audit pending |
| P0-2 legacy next-song/shareBundle #229 | **4/5 · 80%** | code PASS / frozen |
| P0-3 Music Note membership/save-heart #237 | **3/5 · 60%** | code correction frozen; real-device pending |
| Stage416 | **1/4 · 25%** | P0 hold |
| Curated PR #200 | **0/4 · 0%** | hold |
| app421 likes | **5/5 · 100%** | USER PASS / frozen |
| app speed | **5/5 · 100%** | complete / protect |

---

## CURRENT — app432 new-public live Feed + bounded realtime fanout; independent audit pending (2026-10-19 KST)

- **preview product merge:** PR #246 → `49a76941cec8c9efa8c374b81672ae945b84fdf6`, based on app431 audit target `70133154913c7a88e91e6eefed9981c2b439a51b`.
- **Remaining audit gap closed in source:** a newly published track can enter an already-open Recommended/Latest Feed without navigation. RTDB carries only one latest tiny changed-track signal; it does **not** carry the public card payload.
- **Realtime subscription scope:** only an active visible Recommended/Latest home Feed listens to the global publication signal. Search, hidden tabs and Popular do not keep that global listener. Public-profile pages listen to an owner-scoped `publicSync/explorePublicationProfiles/{owner}` path, not the global Feed bus.
- **Shared Edge card:** a public signal resolves `/v1/publication-live-card?trackId&updatedAt`. The route is Auth + App Check, D1 R0/W0 and uses Cloudflare `caches.default` keyed by exact track+R2 timestamp. Edge HIT performs R2 read 0; R2 is consulted only on an Edge-cache miss and exact `updatedAt` match. Private signals remove the exact local row and do not fetch a card.
- **Fanout payload bound:** shared RTDB keeps one row only (`trackId/ownerUid/at/status`). The app432 verifier hard-bounds a 100k simultaneously active Feed event to <=115.2 MB of application-level signal payload. This is a source-level upper envelope, **not measured Firebase invoice/network overhead**; independent audit must judge acceptability.
- **Authority/failure safety unchanged:** browser public RTDB write remains false. Worker writes exact R2 state/tombstone first, then HMAC → `publicationRelease431Candidate` Function → Admin RTDB. Callback outage falls back to existing revision/resume recovery; no stale card is acknowledged because Edge card key and R2 `updatedAt` must match the signal.
- **Action data stays lazy:** prompt/lyrics/shareBundle are not broadcast. Existing exact action paths remain responsible when a user explicitly applies/saves a public track.
- **Frozen:** #229 patch100 lyric-mode parity unchanged; #237 +30s pending save-heart/Catalog overlay unchanged; app421 likes/follows, app349 save-heart settlement, Music Note batching and UI/CSS unchanged.
- **QA:** PR #246 final head `f00d5409db67e2d3280678a3812de1dd50aae75d`; Run `39159780057` **SUCCESS** after one verifier-only regex syntax correction. app428~432 verifiers, Functions build, TypeScript, Build, frozen likes/catalog and live RTDB Rules read-only additive preflight PASS.
- **Deployment:** none. PREVIEW live remains app421. Hosting/Worker patch100+101/app431 Function/RTDB Rules are source-only. TEST/PRODUCTION and shared user source data unchanged; no D1 schema/migration/backfill/delete.
- **Next gate:** latest `preview` HEAD after this docs-only merge is the exact GPT-6 independent audit SHA. Do not deploy before PASS.

### Progress remains frozen until independent PASS
| Work | Progress | State |
|---|---:|---|
| P0-1 공개곡 정합성 #226 | **4/6 · 67%** | app432 source+QA complete; audit pending |
| P0-2 legacy next-song/shareBundle #229 | **4/5 · 80%** | code PASS / frozen |
| P0-3 Music Note membership/save-heart #237 | **3/5 · 60%** | code correction frozen; real-device pending |
| Stage416 | **1/4 · 25%** | P0 hold |
| Curated PR #200 | **0/4 · 0%** | hold |
| app421 likes | **5/5 · 100%** | USER PASS / frozen |
| app speed | **5/5 · 100%** | complete / protect |

---

## CURRENT — app431 server-issued publication invalidation; independent re-audit pending (2026-10-19 KST)

- **preview product merge:** PR #244 → `27e44757a818e686f9970f198ac2ec23f8b7c4ae`, superseding app430's browser-writable shared publication signal.
- **Why app431 exists:** GPT-6 re-audit of `c99b70f3e7bc3a3cd26217a19edc6238270002a4` found three #226 blockers: unrelated-viewer fanout, client-writable invalidation abuse, and stale R2 completion risk. app430 bounded fanout/staleness; app431 removes the remaining browser write authority entirely.
- **Fanout/cost:** a public signal triggers the exact Worker/R2 state route only for an already-visible changed track or the currently viewed owner's public profile. An unseen/new Feed publication only marks the existing Feed revision path stale for the next normal revision/resume check. No immediate request for unrelated viewers, no new polling, no whole Feed/profile read.
- **Authority:** browsers are READ-ONLY on `publicSync/explorePublication`; RTDB Rules use `.write=false`. After canonical publication mutation and exact R2 projection succeed, the Worker HMAC-signs the exact track/owner/status/R2 timestamp and calls the dedicated Firebase Function. The Function validates signature, track-owner binding, freshness and idempotency, then Admin-writes the compact RTDB invalidation.
- **R2 failure safety:** Worker attempts server invalidation only after the exact R2 state/tombstone write returns its timestamp. Browser code no longer publishes proof. Receivers still fetch exact R2 only when relevant and accept/ack only when `state.updatedAt === signal.at`; missing/stale R2 remains unacked. Callback outage does not falsify user mutation; existing revision/resume recovery remains fallback.
- **Cost boundary:** exact state route stays D1 R0/W0; no client-side public write path; unrelated viewers stay Worker/R2 R0 for the signal. Relevant requests remain bounded and coalesced.
- **Release safety:** new Function source is not deployed. A dedicated PREVIEW workflow requires an exact audited SHA + `audit_result=PASS` and deploys only `publicationRelease431Candidate`. Worker PREVIEW var targets only the Candidate Function; TEST/PRODUCTION promotion runtime maps to separate Test/Production Function identities.
- **Frozen:** #229 patch100 lyric-mode parity unchanged; #237 pending save-heart/Catalog overlay unchanged; app421 likes/follows and app349 +30s save-heart settlement unchanged; UI/CSS unchanged.
- **QA:** PR #244 head `4dfeaf3ddb6ff22f0c665b9a60b2f066cbed6f12`; Run `39157177833` **SUCCESS**. Logs confirm app431 browser-write false, HMAC server issuer/owner binding, duplicate idempotency, unrelated-viewer immediate R2 zero, environment endpoint separation and one-function release guard PASS; TypeScript, Build, Functions build, frozen like/catalog regressions and live Rules read-only preflight also PASS.
- **Deployment:** none. Firebase PREVIEW live remains app421; new Function/Worker patch101/Rules/Hosting are source-only. TEST/PRODUCTION unchanged. No shared user-data change, D1 migration/schema/backfill/delete.
- **Next gate:** latest `preview` HEAD after this docs-only merge is the exact GPT-6 independent re-audit SHA. Do not deploy before PASS.

### Progress remains frozen until independent PASS
| Work | Progress | State |
|---|---:|---|
| P0-1 공개곡 정합성 #226 | **4/6 · 67%** | re-audit FAIL blockers corrected through app431; re-audit pending |
| P0-2 legacy next-song/shareBundle #229 | **4/5 · 80%** | code PASS / frozen |
| P0-3 Music Note membership/save-heart #237 | **3/5 · 60%** | code correction frozen; real-device pending |
| Stage416 | **1/4 · 25%** | P0 hold |
| Curated PR #200 | **0/4 · 0%** | hold |
| app421 likes | **5/5 · 100%** | USER PASS / frozen |
| app speed | **5/5 · 100%** | complete / protect |

---

## CURRENT — app430 #226 public live-sync audit blockers corrected; re-audit pending (2026-10-19 KST)

- **preview product merge:** PR #242 → `c03d32a617062e5b85e747f5a981bf2b2019245d`, correcting only the three new #226 blockers found by the GPT-6 re-audit of `c99b70f3e7bc3a3cd26217a19edc6238270002a4`.
- **Fanout/cost correction:** cross-account publication signals now cause an exact Worker/R2 read only when the changed track/owner is already relevant to the loaded screen (same visible track, represented creator on loaded Feed, or currently viewed public profile). A fully unrelated new publication performs **no immediate Worker/R2 read**; it only marks the existing Feed revision path stale for the next normal revision/resume check. No new polling or whole Feed/profile read.
- **Permission/abuse correction:** shared publication rows must belong to the authenticated writer and carry a fresh <=5-minute Worker proof timestamp. Exact publication-state reads require Firebase Auth + App Check. A locally known different owner blocks the request before Worker/R2.
- **Failure/stale-R2 correction:** Worker returns `publicationStateUpdatedAt429` only after the exact per-track R2 state/tombstone write succeeds. Client emits no shared invalidation without that proof. Receiver applies/acks only when fetched R2 `updatedAt === signal.at`; an older public state cannot complete a newer private signal.
- **Cost boundary:** exact state route remains D1 R0/W0; relevant publication reads are batched to <=50 IDs with a 30-second minimum per mounted Explore screen. Unrelated viewers remain Worker/R2 R0 for that signal.
- **Frozen:** #229 patch100 lyric-mode parity unchanged; #237 app429 pending save-heart/Catalog overlay unchanged; app421 likes/follows and app349 +30s save-heart settlement unchanged; UI/CSS unchanged.
- **QA:** PR #242 latest head `44e14789596b064083d374aeb5668b0d03b3734b`; Run `39155796269` **SUCCESS**: app428/app429/app430 verifiers, Worker patch100+101 materialization, TypeScript, Build, frozen personal-like/catalog regressions, Functions build, and live shared RTDB Rules read-only additive preflight.
- **Deployment:** none. Firebase PREVIEW live remains app421; Worker patch100/101 and tightened RTDB Rules remain source-only. TEST/PRODUCTION unchanged. No shared user-data change, D1 migration/schema/backfill/delete, or Functions deploy.
- **Next gate:** latest `preview` HEAD after this docs-only merge is the exact GPT-6 independent re-audit SHA. Do not deploy before PASS.

### Progress remains frozen until independent PASS
| Work | Progress | State |
|---|---:|---|
| P0-1 공개곡 정합성 #226 | **4/6 · 67%** | second re-audit FAIL blockers corrected; re-audit pending |
| P0-2 legacy next-song/shareBundle #229 | **4/5 · 80%** | code PASS / frozen |
| P0-3 Music Note membership/save-heart #237 | **3/5 · 60%** | code correction frozen; real-device pending |
| Stage416 | **1/4 · 25%** | P0 hold |
| Curated PR #200 | **0/4 · 0%** | hold |
| app421 likes | **5/5 · 100%** | USER PASS / frozen |
| app speed | **5/5 · 100%** | complete / protect |

---

## CURRENT — app429 audit FAIL corrections merged; independent re-audit pending (2026-10-19 KST)

- **preview product merge:** PR #240 → `68e0679b82980a6eca58344bc9619da7ebc3cf8a`.
- Previous integrated audit of `85f3d5e8bd67cc5e9e98731f8e5d60ace3b9fb2a` was **FAIL**. The four reported blockers were corrected minimally; progress does not advance until GPT-6 re-audit PASS.
- **#226:** legacy polluted optimistic publication cache is repaired from pending `baseState` before warm-cache return. Cross-account warm Feed/profile now receives bounded changed-ID RTDB invalidation and verifies exact public/private/card state from shared R2; no polling/full Feed/profile read, D1 R0/W0.
- **#229:** Worker public nextSong now preserves persisted `isLyricMode` and `lyricMode`; lyricDraft/finished lyrics remain excluded and absent historical command is not fabricated.
- **#237:** Catalog canonical catch-up explicitly re-applies remote-preview + local +30s pending save-heart overlays before replacing visible Music Note membership; canonical cache remains pending-free.
- New Worker patch 101 stores only per-changed-track shared R2 publication state/tombstone. Shared RTDB Rules add one bounded authenticated invalidation node. No D1 schema/migration/backfill/delete and no shared user source-data rewrite.
- PR #240 exact head `a177be87c7fb217a252fcc7407746be6fd7ddded`; Quality Run `39152290177` **SUCCESS** including app428/app429 verifiers, TypeScript, Build, frozen like/catalog regressions, Functions build and live Rules read-only additive audit.
- **Deployment:** none. PREVIEW live remains app421. Worker patches 100/101 and new RTDB rule are source-only. TEST/PRODUCTION unchanged.
- **Next:** latest preview HEAD after this docs merge becomes the exact re-audit SHA. Do not deploy before independent PASS.

### Progress (frozen until re-audit)
| Work | Progress | State |
|---|---:|---|
| P0-1 공개곡 정합성 #226 | **4/6 · 67%** | audit FAIL corrected; re-audit pending |
| P0-2 legacy next-song/shareBundle #229 | **4/5 · 80%** | audit FAIL corrected; re-audit pending |
| P0-3 Music Note membership/save-heart #237 | **3/5 · 60%** | audit FAIL corrected; re-audit pending |
| Stage416 | **1/4 · 25%** | P0 hold |
| Curated PR #200 | **0/4 · 0%** | hold |
| app421 likes | **5/5 · 100%** | USER PASS / frozen |
| app speed | **5/5 · 100%** | complete / protect |

---

## CURRENT — app425/426/427/428 integrated on preview; audit/deploy pending (2026-10-18 KST)

- **preview HEAD:** `3cb856b8b660828aa78ec754c7e013ee1c85db95`. PREVIEW live Hosting is still app421; these fixes are code-only on GitHub and are **not deployed yet**.
- **P0-1 공개곡 정합성 #226:** **4/6 · 67%**. PR #234 title display normalization merged+QA PASS. PR #238 pending-vs-confirmed separation + failed-row base restoration + exact published metadata refresh after Music Note canonical settlement merged; Run `39137484806` SUCCESS incl. app428 verifier, TypeScript, Build, frozen likes/catalog, Rules audit. Independent GPT-6 audit and PREVIEW real-device remain.
- **P0-2 구형 다음곡 적용/shareBundle #229:** **4/5 · 80%**. PR #236 merged on preview; Run `39136124590` SUCCESS. Shared read-time legacy normalizer now covers current appliedKeywords, requestPayload.appliedKeywords, known direct requestPayload fields and stored command aliases while refusing prompt-as-command fabrication. Public Worker patch 100 added but not deployed. Independent audit + PREVIEW old-song validation remain.
- **P0-3 Music Note membership / Recent save-heart PC↔mobile #237:** **3/5 · 60%**. PR #235 merged; Run `39135608042` SUCCESS. Remote canonical mutation now schedules bounded private R2 Catalog catch-up so a closed device that missed retained RTDB mutations can reconcile complete Music Note membership and Recent save-heart authority without Firestore scan/bootstrap. Independent audit + PREVIEW PC/mobile validation remain.
- **Title display requested by user:** Explore 공개설정 제목/곡 선택 카드/공개곡 더보기는 display-only formatter로 `[Nu Metal] 무거운 발걸음 | Heavy Footsteps` 형태 사용. Canonical stored title is not rewritten.
- **Superseded branch cleanup:** old draft PR #232 closed unmerged because it had stale base + TypeScript failure; its useful work is superseded by PRs #234/#235/#236/#238.
- **Protected:** app421 closed-device Explore-like recovery USER PASS/frozen; app349 Studio save-heart immediate same-device + same-UID RTDB preview + per-song +30s canonical settlement; Music Note 60s/detail batching; follows; UI/CSS; shared canonical user data.
- **Backend/data:** no migration/backfill/delete, no shared user-data rewrite, no TEST/PRODUCTION deployment. Worker patch 100 exists in source only and requires audited PREVIEW Worker release together with compatible Hosting artifact when approved.
- **Next gate:** freeze exact integrated preview SHA, GPT-6 independent audit across #226/#229/#237 + title display + cost/cache compatibility. PASS only then prepare one coordinated PREVIEW release and real-device matrix.

### Updated progress
| Work | Progress | State |
|---|---:|---|
| P0-1 공개곡 정합성 #226 | **4/6 · 67%** | code + QA complete, audit/deploy pending |
| P0-2 legacy next-song/shareBundle #229 | **4/5 · 80%** | code + QA complete, audit/deploy pending |
| P0-3 Music Note membership/save-heart #237 | **3/5 · 60%** | code + QA complete, audit/deploy pending |
| Stage416 5-minute public like | **1/4 · 25%** | P0 hold |
| Curated PR #200 | **0/4 · 0%** | separate hold |
| app421 Explore-like recovery | **5/5 · 100%** | USER PASS / frozen |
| app speed | **5/5 · 100%** | complete / protect |

---
## MASTER ROADMAP — 2026-10-18 KST / 사용자 고정 진행표

### 현재 기준
- GitHub `preview` 기준 HEAD: `a221120e9ea56e2216acebf67d823cfabb5babc8`.
- PREVIEW 실사용 기준 앱: app421. app421 PC↔mobile closed-device like recovery는 사용자 실기기 PASS 후 동결.
- TEST / PRODUCTION은 이번 작업에서 변경하지 않는다.
- 진행 보고는 아래 표를 기준으로 **매 작업마다 완료/진행중/대기 + 단계수 + %**를 반드시 표시한다.

### 전체 우선순위와 진척도

| 우선순위 | 작업 | 현재 단계 | 진척도 | 상태 |
|---|---|---:|---:|---|
| P0-1 | 공개곡 정합성 #226 | 2 / 6 | 33% | 진행중 |
| P0-2 | 구형 Music Note 다음곡 적용 + 공개 shareBundle 호환 #229 | 2 / 5 | 40% | 진행중 |
| P1 | Stage416 공개 좋아요 5분 집계 활성화 | 1 / 4 | 25% | P0 완료까지 대기 |
| P2 | curated recommendations PR #200 안전성 | 0 / 4 | 0% | 별도 대기 |
| 완료 | app421 closed-device 좋아요 수렴 | 5 / 5 | 100% | USER PASS / 동결 |
| 완료 | 앱 속도 개선 | 5 / 5 | 100% | 완료 / 보호 |

### P0-1 — 공개곡 정합성 #226
1. **증상/원인 분류 — 완료**
   - 실패한 공개가 route 재진입 뒤 공개 버튼만 다시 켜지는 false-public.
   - 다른 계정/기기의 warm Feed와 공개프로필이 navigation에 의존해 뒤늦게 수렴.
   - 공개 후 Music Note 제목/장르 수정이 Explore/public profile/search projection에 반영되지 않음.
2. **연결 기능 영향지도 — 완료**
   - Music Note local draft/60초+page-exit canonical batch
   - publication confirmed cache / pending outbox / retry / pageSync
   - same-UID RTDB signal
   - Explore Feed cache/revision
   - Public Profile first-view cache/revision/trackCount
   - Worker canonical tracks/stats
   - R2 Feed/Profile/card/search
   - shared-note/follower-save / curation / public like identity / origin별 browser+Edge cache
3. **최소 구현 — 미완료**
   - pending과 confirmed 공개상태 분리.
   - 실패 row는 prior/base confirmed state 유지 + durable retry만 보존.
   - 성공 변경은 exact changed track만 Feed/Profile/Search에 반영.
   - 이미 공개된 Music Note title/genre 수정은 기존 Music Note canonical batch 이후 exact public metadata update.
   - canonical 성공과 R2/derived failure를 분리해 false failure/false success 금지.
4. **자동 회귀/비용 QA — 미완료**
   - publish/unpublish/title edit exact-track tests.
   - warm Feed + warm profile 다른 계정/기기 no-navigation convergence.
   - unchanged entry/re-entry/update D1/Firestore data R0/W0 목표.
   - full Feed/profile scan/rebuild, per-card polling/listener 없음.
5. **GPT-6 독립 감사 — 미완료**
   - exact commit SHA 고정 후 WORK_AUDIT_CHECKLIST 전 항목 PASS 필요.
6. **PREVIEW 배포 + 실기기 — 미완료**
   - 감사 PASS exact artifact만 PREVIEW 배포.
   - PC/mobile same UID + second account + 공개/비공개/제목변경 실제 검증.

### P0-2 — 구형 Music Note 다음곡 적용 / 공개 shareBundle #229
1. **사용자 증상 + 현재 코드 gap 확인 — 완료**
   - 최근 곡은 정상이나 약 6개월 전 일부 곡은 다음곡 적용 시 일부 설정/명령이 누락.
   - Music Note 직접 apply가 `requestPayload` legacy shape를 충분히 읽지 않음.
   - public shareBundle builder도 legacy source를 충분히 읽지 않아 공개 시 같은 누락이 전파될 수 있음.
2. **역사 저장 형식 감사 — 완료**
   - 2026-04-27 계열 코드에서 generation에는 userInput이 있었지만 일부 Music Note 저장에는 원문 command가 실제 persisted되지 않은 경로 확인.
   - 따라서 저장돼 있으나 reader가 놓친 값과 애초에 저장되지 않은 값을 구분.
3. **공통 legacy normalizer 구현 — 미완료**
   - 최신 `appliedKeywords` 우선.
   - 비어 있는 값만 `requestPayload.appliedKeywords` → known requestPayload direct recipe → top-level aliases 순으로 보완.
   - generated prompt/style을 원래 command로 추정 금지.
   - Music Note / GlobalPlayer / own Explore / public shareBundle / shared-note가 같은 field contract를 사용.
4. **legacy fixture + parity QA — 미완료**
   - recent canonical / old appliedKeywords / old requestPayload.appliedKeywords / old direct recipe / conflicting values / historically absent command를 각각 검증.
   - 공개 전후 next-song recipe parity.
   - migration/backfill/full collection read 없음.
5. **독립 감사 + PREVIEW 실사용 — 미완료**
   - #226과 통합된 exact commit으로 감사.
   - 과거곡 1~2개 실제 적용 + 공개 shareBundle 검증.

### P1 — Stage416 공개 좋아요 5분 집계
- **현재 1/4 · 25% / 대기.**
- Functions는 존재하나 public activation HARD OFF.
- #226/#229를 먼저 끝내고 좋아요 frozen app421을 건드리지 않은 상태에서 재개.
- 재개 순서: activation source/guard 재감사 → PREVIEW-only Worker+Function activation → controlled Master E2E → 독립 감사/비용 확인.
- 개인 하트 즉시성, PC↔mobile 수렴, public count window, O(1) 변경분, unchanged R0/W0 보호.

### P2 — curated recommendations PR #200
- 현재 **0/4 · 0% / 별도 대기**.
- 알려진 우려: concurrent R2 snapshot overwrite, cross-environment revision authority.
- Stage416 또는 사용자가 별도 우선순위를 지정한 뒤 분리 작업.
- 공개곡 P0나 좋아요 작업에 섞지 않는다.

### 완료/동결 항목
- app421 closed-device PC↔mobile like recovery: **5/5 · 100% USER PASS**.
- 앱 속도 개선: **5/5 · 100% 완료**.
- 위 정상 기능은 새 재현 오류 없이 재설계/리팩터링 금지.

### 고정 실행 순서
`P0-1/#226 + P0-2/#229 설계 통합 → 최소 구현 → TS/Build/Test → exact SHA → GPT-6 독립감사 → PASS exact PREVIEW 배포 → 사용자 실기기 → Stage416 → curated PR #200 → TEST 승인 시 승격 → PRODUCTION은 별도 명시 승인`.

### 진행 보고 형식 — 매 응답/작업 후 필수
- 전체: `P0-1 2/6 33% | P0-2 2/5 40% | Stage416 1/4 25% | Curated 0/4 0%`
- 이번 단계: 무엇을 끝냈는지 / 무엇이 남았는지.
- 코드/commit/push/배포 여부.
- TypeScript/Build/Test.
- Firebase/Cloudflare/shared data 변경 여부.
- 비용·PC/mobile·다른 계정 검증 여부.
- 실패가 있으면 다음 단계로 진행하지 않고 FAIL 원인과 최소 수정 범위를 먼저 고정.

---
## CURRENT ADDENDUM — 구형 Music Note 다음곡 적용 legacy parity P0 추가 (2026-10-18 KST)

- **사용자 실기기 증상:** 약 6개월 전 생성한 일부 Music Note 곡은 카드의 장르/키워드가 남아 있어도 `다음곡에 적용` 후 Studio 명령창의 과거 직접 입력 등 일부 생성 설정이 누락된다. 최근 곡은 정상. GitHub Issue #229로 별도 추적한다.
- **코드상 호환 공백 확인:** Music Note 직접 적용은 exact favorites 문서를 hydrate한 뒤에도 `song.appliedKeywords`와 top-level `userInput/commandInput/directInput/customPrompt`만 읽고 `requestPayload` 계열을 보지 않는다. 반면 Explore own-source recovery와 GlobalPlayer는 이미 `requestPayload.appliedKeywords` legacy 형태를 일부 인정한다.
- **공개 영향 확인:** 현재 public shareBundle builder도 `note.appliedKeywords`만 recipe authority로 삼고 `requestPayload` legacy shape를 보지 않아, 구형 곡을 지금 공개해도 public `nextSong` payload가 불완전해질 수 있다. 따라서 Issue #226 공개곡 정합성 완료 조건에 #229 old-source publication parity를 포함한다.
- **안전 방향:** 사용자 데이터 migration/backfill 없이 explicit apply/publication 시 이미 읽은 한 곡 객체만 read-time normalization. 최신 canonical 값 우선, legacy는 빈 필드 보완만. generated prompt를 원래 command로 추정 금지, 전체 favorites scan/앱 업데이트 read 금지.
- **보호 대상:** 최근곡 적용 결과, app421 likes/follows, trackId/likeCount/publication identity, Music Note 60초/page-exit canonical batching, shared-note/follower-save identity, UI/CSS 모두 불변.

---

## CURRENT ADDENDUM — 변경 전 연결 기능 영향지도 필수 (2026-10-18 KST)

- **사용자 고정 지시:** 직접 수정 대상 파일만 보고 고치지 않는다. 캐시/동기화/공개/좋아요/팔로우처럼 상태가 여러 화면과 기기에 전파되는 작업은 **코드 수정 전에 호출·저장·캐시·신호·파생화면·다른 계정/기기까지 연결 기능 영향지도(dependency impact map)를 먼저 만든다.**
- 현재 공개곡 P0의 1차 연결 범위: Music Note 상세 local draft/Firestore batch, publication outbox+state cache, pageSyncCoordinator, owner-UID RTDB publication signal, Explore Feed session cache/revision, Public Profile first-view cache/revision+trackCount, Worker canonical `tracks`/stats, R2 Feed/Profile/card projections, Search(title/search_text/genre), follower-save/shared-note 권한 snapshot, curation 공개상태 projection, 공개곡 likeCount/card identity, PREVIEW/TEST/PRODUCTION origin별 브라우저·Edge cache.
- **수정 규칙:** 연결된 기능을 모두 바꾸는 것이 아니라, 영향 유무를 먼저 판정하고 **필요한 최소 경로만 수정**한다. 영향 없음은 근거와 함께 보호 대상으로 고정한다. 캐시 키/schema/revision/signal payload/track identity를 바꾸면 기존 기기·다른 origin·다른 계정의 업그레이드 경로를 반드시 검사한다.
- **금지:** 한 증상을 고치기 위해 전체 Feed/Profile refresh, 캐시 전체 삭제, 앱 버전 기반 invalidation, per-card polling/listener, 좋아요/팔로우 정상 경로 재작성으로 우회하지 않는다.

---

## CURRENT — P0 공개곡 정합성 실사용 FAIL 접수 / 원인 3계층 확인 / 수정 전 (2026-10-18 KST)

- **새 최우선 사용자 FAIL:** PREVIEW app421 Music Note 공개에서 `PUBLICATION_BATCH_PENDING` 경고 후 route 재진입 시 공개 버튼만 다시 켜지고 canonical 공개 Feed에는 없는 false-public UI가 재현됨. 기존부터 다른 기기/계정의 Feed↔공개프로필 수렴이 navigation에 의존하는 경우와, 공개 후 Music Note 제목 수정이 Explore 제목에 반영되지 않는 문제도 함께 보고됨. GitHub Issue #226으로 통합.
- **원인 A — confirmed/pending 혼합 확정:** `queuePublicationMutation`이 pending desired state를 publication cache에 먼저 기록하고, 실패 outbox가 남으면 hydration의 `overlayPendingPublicationStates`가 서버 bundle 위에 다시 desired public을 덮는다. 따라서 서버 row 실패 뒤에도 route/reload에서 공개 버튼이 confirmed public처럼 보일 수 있다.
- **원인 B — shared-public change signal 공백 확인:** publication RTDB는 `userSync/{ownerUid}/explorePublication` owner UID 전용이라 같은 계정 기기에는 유효하지만 다른 계정 warm Feed/public-profile cache에는 변경 신호가 없다. Feed/Profile의 bounded revision recovery는 resume/activity에 의존해 profile 방문/route 변화가 우연한 수렴 트리거가 될 수 있다.
- **원인 C — public title update path 누락 확정:** Music Note 제목 저장은 local draft + same-account detail preview만 보내며, 이미 공개된 canonical Explore track/title을 갱신하는 publication mutation이 연결되어 있지 않다. 현재 source-refresh path도 일반 title edit과 연결되지 않는다.
- **app421 관계:** app420 product merge `142f5b32...` → app421 source `80bd7734...` 사이에 `explorePublicationService.ts`와 `FavoritesPage.tsx`는 변경되지 않아 A/C는 app421에서 새로 추가된 mutation 로직이 아니다. 다만 app421은 Explore dormant/cache code를 바꿨으므로 B의 표시 타이밍 상호작용은 회귀검사 대상이다.
- **안전 원칙:** canonical `tracks`를 공개 진실로 유지, pending retry와 confirmed state 분리, changed-track only 수렴, whole Feed/profile scan·polling·per-card listener 금지. Music Note local-first/batched 저장 및 app421 likes/follows/UI는 보호한다.
- **배포 상태:** 이 진단 단계에서 코드 수정/배포/shared D1·R2·Firebase user data 변경 **0**. PREVIEW live app421 유지, TEST/PRODUCTION unchanged.
- **Progress:** Stage416 **1/4 · 25%** 일시 대기; app speed **5/5 · 100%**; 새 세부작업 `공개곡 정합성 P0` **1/5 · 20%** = 실사용 증상 분류 + 코드 원인 3계층 확인 완료, 구현/QA/독립감사/PREVIEW 실기기 미완료.

---

## CURRENT — app421 closed-device PC↔mobile like recovery USER REAL-DEVICE PASS (2026-10-18 KST)

- **User acceptance:** PREVIEW app421 real-device test passed. The previously failing case where one PC/mobile origin was closed/backgrounded while the other changed likes now converges correctly on reopen without requiring page/tab navigation. Treat the app421 closed-device recovery detail task as **5/5 · 100%**.
- **Frozen live release:** Firebase PREVIEW remains app421 from release commit `53ad809c5097bb8c896683cb51e8cb49d084e910`, Run `39103253798` SUCCESS; exact build PASS and TEST/PRODUCTION unchanged. Current preview branch includes documentation merge `ee62fb859b71dd9ee5017a6a66f5e0ab68d5ca0e`.
- **Protected behavior:** app410 existing heart/membership convergence, app422 ACK published-base protection, app423 retained changed-ID replay, app424 dormant 1m/4m revision-gated recovery and existing follow behavior must not be changed without a newly demonstrated defect.
- **Backend/data:** no new Worker/Functions/RTDB Rules/D1/R2 schema or shared canonical user-data change is needed for this PASS. Existing net-zero durable UID completion-receipt limitation and physical R2/Edge cost measurement remain separate follow-up items, not regressions in this accepted app421 test.
- **Progress:** Stage416 overall remains **1/4 · 25%** because its public five-minute coalescing activation is a separate unfinished backend project; app speed improvement **5/5 · 100%**; app421 closed-device recovery **5/5 · 100%**.
- **Next product work:** resume the already queued Stage416 2/4 PREVIEW public-five-minute activation path only after its exact current source/guard is independently re-audited. Curated recommendation PR #200 remains a separate draft blocker (concurrency + cross-environment revision) and must not be mixed into the like work.

---

## CURRENT — PREVIEW app421 Firebase Hosting release SUCCESS; closed-device like recovery live, real-device verification pending (2026-10-18 KST)

- **PREVIEW release commit:** `53ad809c5097bb8c896683cb51e8cb49d084e910` (PR #222 merged after explicit user PREVIEW deployment approval). Candidate head `e87b08bfdf5353ff33eef72e845acd8178134df5`; release scope remained exactly `public/app-version.json` 420→421 plus `.deploy/preview-app-release.trigger`.
- **Firebase PREVIEW App Release:** Run `39103253798` **SUCCESS**. TypeScript PASS, Build PASS, My Likes/Music Note/follow regression checks PASS, Firebase Hosting deploy PASS, live `PREVIEW_APP_VERSION=421`, `PREVIEW_EXACT_BUILD=PASS`, `TEST_PRODUCTION_UNCHANGED=PASS`.
- **Parallel release regressions:** Follow-only Run `39103253783` SUCCESS; 408 Targeted Like Repair Quality Run `39103253787` SUCCESS.
- **Environment changes:** Firebase PREVIEW Hosting only. `SHARED_RTDB_RULES_DEPLOY=SKIPPED`; Cloudflare Worker, Firebase Functions, D1/R2 schema/data, shared canonical user data, TEST/main, PRODUCTION unchanged.
- **Included product behavior:** previously merged app423/424 closed-device recovery is now live in PREVIEW app421: retained public changed-ID replay plus true dormant 1m/4m revision-gated recovery, including forced dormant revision cache bypass. Existing app410 frozen like convergence, app422 ACK published-base protection, follows and other release regressions remain protected by CI.
- **Not yet claimed PASS:** actual signed-in PC/mobile physical close/background 1 minute and 4 minute recovery, multiple missed private/public signals, final heart/count parity without page navigation, and physical R2/Edge request-cost measurement. Existing net-zero durable UID completion receipt remains deferred separately.
- **Next user validation:** same account PC/mobile → one side fully closed/background about 1 minute while the other likes/unlikes → reopen and compare heart + visible count without navigation; repeat about 4 minutes and with opposite direction. Second account should continue to see canonical shared public aggregate. If mismatch remains, do not promote to TEST; reopen only the exact failed recovery path.
- **Progress:** Stage416 overall **1/4 · 25%**; app speed improvement **5/5 · 100%**; current detail task **app421 PREVIEW release 4/5 · 80%** = code/QA/release/live exact-build complete, physical PC/mobile verification pending.

---

## CURRENT — app421 PREVIEW Hosting candidate PR #222 exact QA PASS, deployment NOT started (2026-10-18 KST)

- **Actual preview product code:** `80bd7734ed211cb883327c1cf3ca7072ff9c77ab` = app423/424 closed-device like recovery merged (#213), legacy 033 verifier repaired (#217), forward-compatible app420 protected like version check (#220), shared Stage416 public proof version check (#221). Actual Firebase PREVIEW is still **app420** from Run [39036662143](https://github.com/andrawing1212/soridraw-music/actions/runs/39036662143). No app421 deployment in this turn.
- **Candidate PREVIEW app421:** **DRAFT** PR [#222](https://github.com/andrawing1212/soridraw-music/pull/222), head `e87b08bfdf5353ff33eef72e845acd8178134df5`. ONLY files `public/app-version.json` (420→421) and `.deploy/preview-app-release.trigger`. [Exact candidate targeted like QA 39099651971](https://github.com/andrawing1212/soridraw-music/actions/runs/39099651971) **SUCCESS**, including TypeScript, Build, existing app410/app420 and app423/424 regressions. Existing 033 legacy audit [39098638303](https://github.com/andrawing1212/soridraw-music/actions/runs/39098638303) SUCCESS; readonly Stage416 [39098139652](https://github.com/andrawing1212/soridraw-music/actions/runs/39098139652) SUCCESS; Follow [39098139601](https://github.com/andrawing1212/soridraw-music/actions/runs/39098139601) SUCCESS.
- **CI-only release barrier repairs:** obsolete 033 line expectation rejected current Feed/Search cache split on prior app420 baseline; corrected in #217. app420 actor count test had exact version420 assertion, and Stage416 Master public proof allowed only 418/419/420; changed only test assertions in PRs #220 and #221 to apply the full existing regression to **all newer integer app versions**, without relaxing behavior/security/cost protections. Early PR #218 QA failed for these two exact-version guards, superseded and **closed**. Current PR #222 contains no test/script code changes and is green.
- **Release gating:** This user's latest `계속 진행해` was treated as development/preflight continuation, not a new explicit `프리뷰배포` command. Do **NOT** merge PR #222 until explicit PREVIEW release approval: merging its trigger auto-runs guarded Firebase PREVIEW Hosting. Upon approval, target TypeScript/Build/likes/follows/Hosting SUCCESS, exact live `preview.soridraw.com/app-version.json`=421 & SHA256 index, TEST and PRODUCTION unchanged. Shared D1/R2/Firebase canonical data, Cloudflare Worker, Functions and RTDB Rules unchanged by this Hosting-only release.
- **User test after release still pending:** sign into same account on PC/mobile, close one for 1m then 4m while other clicks likes/unlikes, reopen and compare account heart/public count without navigation; another account shared 448 public aggregate stays canonical; no D1 read spikes, R2/Edge metadata request costs measured. Net-zero durable completion receipt still deferred and not falsely claimed solved. Curated PR #200 remains DRAFT excluded, Work audit quota reserved.

---

## CURRENT — app421 PREVIEW Hosting candidate prepared, release NOT yet approved or deployed (2026-10-18 KST)

- **GitHub preview product HEAD:** `86d5fd9bb0173eb955af60eb60f3c16bedfc6048` (PR #213 client dormant like recovery merged and legacy 033 CI test adapted to modern Feed/Search cache-first via PR #217). Actual Firebase PREVIEW still **app420**, old Hosting Run [39036662143](https://github.com/andrawing1212/soridraw-music/actions/runs/39036662143). GitHub push or Draft PR does not deploy the app.
- **Legacy 033 regression:** earlier source merge Run `39098139629` FAILED due to pre-existing old one-line static expectation `const cachedRows = readExploreFeedSessionCache(requestUrl);`; modern pre-app423 code used split Feed/Search cache readers. Updated **only** `scripts/verify-033-explore-feed-revision.mjs` in PR #217 to verify both actual cache readers. Canonical workflow source and release logic unchanged; legacy 033 deploy job remains hard-disabled. Rerun [39098638303](https://github.com/andrawing1212/soridraw-music/actions/runs/39098638303) **SUCCESS**; targeted app410-like QA [39098626587](https://github.com/andrawing1212/soridraw-music/actions/runs/39098626587) **SUCCESS**; Stage416 readonly [39098139652](https://github.com/andrawing1212/soridraw-music/actions/runs/39098139652) and follow-only [39098139601](https://github.com/andrawing1212/soridraw-music/actions/runs/39098139601) SUCCESS.
- **Prepared release, no automatic deploy:** Draft PR [#218](https://github.com/andrawing1212/soridraw-music/pull/218) branch `release/preview-app421-closed-device-like-recovery` with just `public/app-version.json` from 420→421 and `.deploy/preview-app-release.trigger` (Firebase Hosting PREVIEW only). The trigger will deploy **when and only when merged to preview**. Keep Draft/unmerged until explicit `프리뷰배포` instruction or equivalent; the current user's `계속 진행해` is work-continuation, not an independent Hosting/Worker deployment command. Source PR #213 changed only client/QA, curated PR #200 excluded.
- **Next gate:** check Draft PR #218 exact SHA CI Run `39098826809` before approval. On explicit PREVIEW deploy approval mark ready and merge trigger PR, wait canonical Firebase Hosting Run SUCCESS, verify version421 and SHA256 exact build, confirm TEST/PRODUCTION unchanged. Shared Firebase Rules, Functions, Cloudflare Worker/D1/R2, original account data, main/production are not changed by the prepared PR.
- **Real client caveat:** app423/424 simulated closed-origin 1m/4m and stale public revision cache checks PASS, but real authenticated PC/mobile reopen and displayed heart/count parity **not yet PASS**. net-zero durable UID settlement receipt remains intentionally deferred and cannot be reported as repaired. Work audit quota reserved.

---

## CURRENT — app423/424 dormancy recovery code merged to preview; runtime PREVIEW still app420 (2026-10-18 KST)

- **Actual GitHub code HEAD:** `preview` merge commit `6865422a39c843919e4e27e79724c0b054909cc8`, PR [#213](https://github.com/andrawing1212/soridraw-music/pull/213) merged; exact tested source HEAD `c89539566e1b00dea13e715115679ea9b294eef7`. This is **DEVELOPMENT SOURCE only, NOT hosting deployment**. Browser live PREVIEW remains Firebase app420 from release Run [39036662143](https://github.com/andrawing1212/soridraw-music/actions/runs/39036662143) until a separate requested PREVIEW Hosting release with version bump.
- **User incident:** when PC + mobile same UID are both open, immediate private heart/counter and cross-account shared 448 public like/unlike settled display PASS (actual user feedback); if one was closed for ~1 minute and reopened, heart/counter can differ and become further inconsistent. **Not yet reverified on live product after fix.**
- **Merged focused client fix:** app423 buffers recent RTDB public like changed IDs received before cached cards mount, replaying changed-card R2 only when visible (<=256 rows/3min). app424 records genuine hidden/pagehide once in `src/main.tsx`; for one actual resume (including a tab first opened already visible), independent private R2 revision (5min hot gate override) and Latest/Popular shared R2/feed revision (2min hot gate override) are checked, resolving new snapshot only on a changed revision. **Additional defect fixed before merge:** existing `src/services/exploreRevisionRequestCache.ts` retained stale public revision for 60 sec and could skip the refresh due to a recent same-UID optimistic like. Forced dormant revision URL `__soridraw_dormant_resume=1` now bypasses those two client caches once; ordinary route, hot-tab and app update retain original cache behavior.
- **Exact quality:** Run [39097921024](https://github.com/andrawing1212/soridraw-music/actions/runs/39097921024) **SUCCESS** for source `c8953956...`; TypeScript / Build, app410 frozen/private, app422 ACK, like/follow/Stage416 regression, app423 deferred RTDB, app424 1min/4min actual lifecycle simulation, actual revision-response cache bypass, ordinary hot route server data reentry0. Initial script/fixture-only matcher failures from development were addressed in final PASS.
- **Cost expectation:** no new Firestore/D1 reads/writes, no new Worker, Functions, RTDB Rules, per-card listeners or polling; normal route re-entry does not trigger extra calls. A **genuine** closed/background origin restart performs existing R2/Edge HEAD metadata calls (private 1 + Latest/Popular max2) even if unchanged and fetches R2 Feed body only when version changed. Infrastructure R2/Edge request cost **not physically measured**, so do not call all backend operations literally zero.
- **Remaining verification before TEST/PROD:** actual two signed-in browser/mobile 1-minute and 4-minute fully closed/background tests, multiple missed private/public RTDB events, old provisional heart+number vs canonical public count, failed connection handling, cross-account settled numbers, measured R2/D1 response diagnostics. 448 net-zero durable settlement evidence still separately deferred; this patch does not claim it solved that limitation. Independent Work audit saved for final integrated release, not used in this task.
- **Environment:** no Firebase Hosting deployment in latest coding turn, no Cloudflare/Functions/Rules/D1/R2/shared user data migration. `main` (TEST) `b13360df1bab52e2d3b746ea47dc4e3718eef85c` and `production` `fa81b02b695a8e935cdbbf8cab1efe1b2c9387f4` unchanged. Curated PR #200 remains distinct/unmerged, not included.
- **Next:** hold PREVIEW deployment until user explicitly requests `프리뷰배포`; on approval bump version from app420, run protected release workflow and verify exact live site and TEST/PROD non-change, then collect PC/mobile real-device outcome. Reopen only proven remaining defect; no change to already working live likes.

---

## CURRENT — app424 real-dormant 1m/4m PC-mobile like catchup QA PASS, PR #213 DRAFT, PREVIEW app420 unchanged (2026-10-18 KST)

- **Confirmed original incident:** PREVIEW app420 live user verifies same-account PC/mobile while simultaneously open PASS, cross-account public 448 aggregate PASS, but previously closed mobile/PC reopened after ~1 min can show stale heart and count and may diverge further 1 min later. Original UI screenshots are a **FAIL**; do not declare repaired in live app yet.
- **Code prepared in draft PR [#213](https://github.com/andrawing1212/soridraw-music/pull/213):** exact HEAD `c6814ab32d63fad1b272e059bd78b9a3322a1f3a`, branch `fix/app423-closed-device-retained-like-replay`, baseline preview `d59fd21ac141e3632e57b297fae77226103b682e` (subsequent preview `b16b14d87c56459f5f6b9a32dd6e5e31003dc176` is DOCS-only). app423 3min retained public changed-ID RTDB-before-card replay plus app424 new dormant lifecycle token: app shell records real hidden/pagehide in localStorage and each channel consumes once per browser session. True closed/background resume >15s bypasses prior hot-tab 5min account-private R2 revision check and 2min shared Feed revision gate ONCE; latest & popular shared R2 snapshots are fetched only if a revision differs. UI/local-first outbox/legacy app410+app422 and 448 aggregation preserved.
- **Automated QA:** [GitHub 408 Run 39081132873](https://github.com/andrawing1212/soridraw-music/actions/runs/39081132873) **SUCCESS** pinned to exact HEAD; TypeScript PASS, Build PASS, Stage416, app410/app422 frozen, public/like/follow regressions, `APP423_CLOSED_DEVICE_LATE_VISIBLE_RTDB_REPLAY=PASS`, `APP424_TRUE_DORMANT_1M_4M_REVISION_GATE=PASS`, `APP424_EXPIRED_OR_REPLACED_RTDB_USE_REVISIONS=PASS`, `APP424_APP_UPDATE_AND_PAGE_REENTRY_DATA_READS=0`. These are simulated runtime/code checks; **actual physical PC/mobile dormant/restart, Edge cache parity and billed R2 reads unverified**.
- **Expected read cost:** normal SPA reentry and code update do not create a new read; on one genuine resume, one authenticated account R2 revision metadata and up to latest+popular shared edge/R2 revision metadata may occur, plus changed R2 snapshot only if revision changed. No additional D1 query/write code, Firestore, per-card listeners, timers, Worker/Functions/RTDB Rules, R2 backfill or data migration. Do not call R2/edge metadata requests literally zero infrastructure calls; actual per-user fee not measured.
- **Remaining boundary:** Client resumed without a successful private R2 check (offline/transient) waits for existing retry gate; independently signed real A→B/PC-mobile real one-minute/four-minute multi-batch close/reopen test pending. The 448 net-zero completion receipt remains deferred separately; nothing claims it is solved.
- **Release state:** PR #213 DRAFT/unmerged/not deployed, no preview app version bump. Live Firebase PREVIEW remains app420, release Run `39036662143`, source trigger `fbc3435e6042783505163abb5c5743f54d817522`. Curated PR #200 separately DRAFT. main TEST `b13360df1bab52e2d3b746ea47dc4e3718eef85c`, PRODUCTION `fa81b02b695a8e935cdbbf8cab1efe1b2c9387f4` unchanged; shared original user data unchanged.
- **Next:** independent exact-SHA source audit/ready check of scoped client-only PR #213, then PREVIEW-only deliberate deployment authorization/workflow, followed by live A↔B test (one browser closed 1m, 4m, multiple toggles, heart+count parity without navigation, D1 R0 and R2 metadata costs). If FAIL, do not promote to TEST; Work final integrated audit quota remains reserved.

---

## CURRENT — app420 live PC/mobile FAIL when one origin was closed; app423 retained-public-event replay QA PASS / deployment NOT done (2026-10-18 KST)

- **User real-device observation after PREVIEW app420 release:** both devices open with same UID: real-time private heart and interim count PASS; another account sees 448 shared public like/unlike aggregation PASS. **New FAIL:** PC/mobile same account differ on likes/counts if either client was closed during a click then reopened ~1 minute later; 1 more minute can continue to show mismatched hearts/counts. Uploaded screenshots show different account-local fill and visible count for the same songs. Do not classify as normal shared-window delay or as complete like sync PASS.
- **Source-identified regression path:** public RTDB `publicSync/exploreLike` retained change may arrive while ExplorePage's cached Feed cards/visible track map are not mounted. `queueRelevantRows192` previously discarded its non-visible track and never retried after cards appeared. Private-R2 revision check `checkExplorePersonalLikeRevision127` previously ran on `visibilitychange` only; new app tab already visible could skip it. Warm cached Feed never requests ordinary revision without explicit change signal.
- **Implementation in isolated DRAFT PR [#213](https://github.com/andrawing1212/soridraw-music/pull/213)**: head `33b9714cb5fd43d3cd951ab92a89d53ef8e8479c`, base `preview` `d59fd21ac141e3632e57b297fae77226103b682e`. Only React Explore UI and existing regression harnesses modified. Buffer only <=256 changed-track RTDB rows up to 3 min if cards not yet mounted; when matching cards appear, reuse existing bounded up-to-50-card R2 changed-card refresh, no full Feed or public shared count writes, no new listener/timer/poll or UI changes. Call existing five-minute-gated authenticated private revision check also on first Explore mount.
- **Automated QA:** [Run 39052190957](https://github.com/andrawing1212/soridraw-music/actions/runs/39052190957) **SUCCESS** incl. TypeScript, Build, Stage416 existing delayed 80/256 test, frozen app410, app422, and new `APP423_CLOSED_DEVICE_LATE_VISIBLE_RTDB_REPLAY=PASS`, shared changed-card D1 R0, duplicate/stale skip. Initial run `39052025241` failed solely due to missing new React ref in extracted Stage416 fixture; final run PASS after fixture update.
- **NOT proved:** origin absent beyond RTDB ~3min public retention, or multiple signals replaced while closed; five-minute private revision throttle may defer account R2 update if short gap not recognized. Real closed-to-open one- and four-minute device tests pending; public revision freshness and account membership consistency not established for all idle durations. This PR is **partial repair**, still DRAFT/unmerged and **NOT deployed**.
- **Current deployment unchanged:** Firebase PREVIEW app420 release source `fbc3435e6042783505163abb5c5743f54d817522` Run `39036662143` SUCCESS. Shared D1/R2/Worker/Functions/RTDB rules, main/TEST and production unchanged. Net-zero receipt remains separate known pending; curated PR #200 still DRAFT.
- **Next:** finish bounded changed-signal-gap/expired-retained recovery design without per-entry full scans or R2 storm; run independent exact-SHA check of app410 membership + public settled number after 1min and extended sleep before approving PR #213 for PREVIEW release. Work audit quota remains reserved.

---

## CURRENT — PREVIEW app420 Firebase Hosting release SUCCESS; app422 ACK published-base fix included (2026-10-17 KST)

- **Actual release target:** PREVIEW `preview.soridraw.com` **app420**, GitHub source/deployment trigger commit `fbc3435e6042783505163abb5c5743f54d817522`. App code PR [#209](https://github.com/andrawing1212/soridraw-music/pull/209) merged `142f5b32bd1480c77c385e441b9089347c7568ad`; release trigger PR #211 merged `fbc3435e...`. [Firebase PREVIEW release Run 39036662143](https://github.com/andrawing1212/soridraw-music/actions/runs/39036662143) **SUCCESS**: TypeScript PASS, Build PASS, targeted My Likes/profile/follow/Stage420 protected preflight PASS, Firebase Hosting PASS, actual PREVIEW `index.html` sha256 exact local dist **PASS**, live PREVIEW `app-version.json` = **420**, TEST/PRODUCTION build/source unchanged **PASS**.
- **Scope / cost:** One client implementation file `src/services/exploreLikeService.ts` plus three existing regression scripts. The ACK's account-private optimistic like count remains independent from the server-returned published public `result.likeCount`; both local display lock and same-account notification use the published base. Actual ON/6→OFF/5 with published5 tested. No added D1/Firestore/RTDB/Cloudflare request or write path; physical billing and signed real-device results **not measured**. Frozen app410 likes, follow and existing 448 shared-public window protected by automated PASS (PR head QA Run 39032323212 plus preview merge QA 39036541745; Stage416 readonly Run 39036541706; Follow-only Run 39036541703).
- **Explicit user-approved deferred risk:** 448 **net-zero** public count unchanged may carry no account-level durable completion receipt; missed private signal / brand-new device proof remains unimplemented. User authorized limited PREVIEW real-world testing with this known limitation and separate later work, not a claim of complete app420 independent audit PASS. No new server fan-out, migration, backfill, bulk cache deletion.
- **Unchanged environment:** `main` (TEST) `b13360df1bab52e2d3b746ea47dc4e3718eef85c`, `production` `fa81b02b695a8e935cdbbf8cab1efe1b2c9387f4`. No Worker, Functions, RTDB Rules (release log `SHARED_RTDB_RULES_DEPLOY=SKIPPED`), Cloudflare D1/R2, shared original user data modification. TEST/PRODUCTION HTML unchanged per deployment workflow.
- **Curated PR #200 NOT included:** draft PR #200 candidate `281846c2cf9f0a08fc30f8b8cfadaffe33eb8c49` stays unmerged with stage-shared v421 flag OFF; multi-environment curation parity still unverified.
- **Next test (user):** real PREVIEW PC and mobile SAME ACCOUNT liked heart/count public5→provisional6→OFF5, second account still canonical public5 until shared publication, both-device account-private signal without navigation, no stale 6 restore on reload; verify existing other likes/follows. A/B authenticated and live cost remain unverified until user results. TEST promotion only by explicit approval; PRODUCTION promotion requires separate clear authorization.

---

## CURRENT — app422 client-only private/public ACK baseline separated, QA PASS, release HOLD (2026-10-17 KST)

- **Director-confirmed desired behavior:** shared/public likeCount remains canonical across different accounts; a signed-in person's private heart and interim ±1 count should remain stable on their PC/mobile from the existing same-UID changed-track signal, until the shared 448 settlement actually publishes a newer shared count. Never turn that actor-private interim number into globally shared Feed/Explore/R2 count. Real net-zero common settlement may leave public total unchanged; equality is not proof of settlement.
- **Targeted client-only implementation:** draft PR [#209](https://github.com/andrawing1212/soridraw-music/pull/209), isolated `fix/app422-private-public-ack-baseline` based on `preview` `404239e125c3cc0c5aa62c97a8438f9b7d146d6a`, exact HEAD `07c0fcd8a9e33cb2f75695ce6ec8065538aa7195`. In `src/services/exploreLikeService.ts`, private ACK count remains optimistic while both persistent display lock and same-UID accepted RTDB row use **only returned published `result.likeCount`** as optional `basePublicLikeCount420`, not `pending.baseLikeCount` (which may be the earlier private 6). Unknown published baseline stays unknown. No UI/CSS, network path, 5s batch, server, backend/cache schema or shared data changes.
- **Exact automated QA PASS:** [GitHub 408 Run 39032323212](https://github.com/andrawing1212/soridraw-music/actions/runs/39032323212) SUCCESS. Direct actual `flushPendingLikes` exercise public5→actor ON6→actor OFF5 keeps remote ACK public baseline5 (not previous private6); app422 helper/private remote scenarios, app410 frozen, older like/follow regressions, TypeScript, Build PASS. No actual live 2-account or PC/mobile acceptance yet; no measured physical backend billing, but no added backend IO code.
- **Important remaining app420 limitation:** current 448 shared net-zero settlement omits an account-scoped durable completion receipt; unknown missed RTDB and clean new device cannot prove net-zero complete. New UID/operation-range persistence + RTDB/Functions/DO fan-out cost unquantified, **NOT authorized/implemented**. Thus PR #209 client-only repair does NOT upgrade overall app420 FAIL to independent PASS; keep it DRAFT/unmerged/undeployed until release plan/audit acceptance.
- **Recommendation still separate:** curated PR #200 `281846c2cf9f0a08fc30f8b8cfadaffe33eb8c49` draft/QA PASS, staged shared-v421 flag OFF, no live cross-environment parity. Both modules independent; do not merge or deploy latest `preview` while broader app420/curation gates remain. PREVIEW Hosting app419 last recorded; verify live before claim. TEST/PRODUCTION/shared D1/R2/Firebase data unchanged.
- **Next:** request one consolidated independent Work audit ONLY after development candidates are pinned and no remaining known unacceptable issue; preserve remaining quota. Independently validate code correctness, net-zero incomplete-signal risk and product acceptance; if FAIL, focused revision first; then PREVIEW exact verified release + real PC/mobile and two-account like/curation tests with no unintended TEST/PRODUCTION promotion.

---

## CURRENT — app421 delayed-publication revision race fixed in draft, QA PASS; NOT deployed (2026-10-17 KST)

- **Candidate:** PR #200 `fix/app421-curated-cross-device-revalidation`, exact HEAD `281846c2cf9f0a08fc30f8b8cfadaffe33eb8c49`, DRAFT/not merged. QA [39024082737](https://github.com/andrawing1212/soridraw-music/actions/runs/39024082737) SUCCESS: TypeScript, Build, protected app405 likes, app421 concurrency/cold bootstrap/staged shared-v421 binding, late visibility receipt canonical regression.
- **New failure discovered via source review and fixed:** old PUBLIC result can arrive after new PRIVATE mutation and reinsert private song into recommended list even if R2 ETag CAS succeeds. Updated `syncCuratedPublicationResults307` to check one current canonical D1 `tracks` row for each actually changed curated member: current PRIVATE always removes, PUBLIC resolves current exact snapshot if receipt version stale. Behavioral regression `APP421_PUBLICATION_LATE_SIGNAL_CANONICAL=PASS` covers both late directions. No new D1 read for unchanged page entry; **one additional targeted D1 PK query for each actually affected curated member on publication**, exact track detail GET only if version differs; current real billing not measured.
- **Unresolved:** stage-shared `CURATED_SHARED_V421` remains OFF everywhere and would require coordinated PREVIEW/TEST/PRODUCTION rollout. Current source old PROD vs new shared key in mixed-mode cannot guarantee parity. No real 2-account PC/mobile acceptance, cross-POP read, deployed Cloudflare Worker binding check, independent Work exact-SHA audit, or actual-cost measurement. Independent app420 net-zero retained like-count FAIL (`c0ac756c980bcea0ac2adb78841606d6f82370e1`) remains a PREVIEW Hosting release blocker. **NO deployment**; no Firebase, Cloudflare, shared D1/R2 data or main/production changes.
- **Next:** independent PR #200 exact-SHA read-only audit, original/backend binding and cost checks, separate app420 repair/audit PASS, then gated PREVIEW code promotion and live user A→B verification. TEST/PRODUCTION only on their separate explicit approvals.

---

## CURRENT — app421 PR #200 bounded R2 CAS same-track/cross-env still BLOCKED (2026-10-17 KST)

- **Candidate code and QA:** Draft PR #200 branch `fix/app421-curated-cross-device-revalidation`, new HEAD `686221895af7667d4df230caf25f169e2d5f0225`. Quality Run [38994316357](https://github.com/andrawing1212/soridraw-music/actions/runs/38994316357) **SUCCESS** (TypeScript, Build, existing app405/410 like regressions, simulated A/B/C browser refresh, failure 503 handling and deterministic **two concurrent different-song promotions**).
- **Actual new fix:** Cloudflare documented conditional `R2Bucket.put(...,{onlyIf:{etagMatches:etag}})` in BOTH `writeCuratedSnapshot307` and `syncCuratedPublicationResults307`. Losing stale writers reload and retry up to four times instead of unconditionally overwriting; mutation failure no longer deletes a concurrently successful R2 snapshot. GitHub PR #200/Issue #203 comments contain evidence.
- **Still not safe to deploy:** Simultaneous *opposite actions on the same song* lack an authoritative total order after D1 accepts changes; conditional R2 write alone cannot guarantee the final state. Cold curated R2 bootstrap still has an unconditional put susceptible to overwrites. Cross-environment PREVIEW/TEST/PRODUCTION `EXPLORE_CACHE` revisions remain distinct; no common canonical revision refresh has been implemented. New real account/PC/mobile and shared backend tests are **NOT done**. Candidate code is **NOT merged into preview**.
- **Recommended next bounded design** (requires independent cost judgement): on **actual curation mutation only**, reconcile at most 40 explicit D1 `curated_picks` memberships and any changed exact-track details before conditional R2 CAS; compare both membership set and privacy, use versioned shared R2 authority when all environments can safely consume it. Never list the entire Feed or read D1 on unchanged page entry. Verify races (promote/promote, same-song promote/remove, curation/publication, cold build) deterministically before release; if W1 with bounded R ≤40 cannot meet correctness, present tradeoff and stop.
- **Separate app420 release blocker remains FAIL:** `c0ac756c980bcea0ac2adb78841606d6f82370e1` public net-zero retained private-like replay. Existing PREVIEW Hosting app419 remains unchanged, no safe latest-preview deployment. Firebase/Cloudflare/Rules/D1/R2/shared data/main/TEST/PRODUCTION unchanged during this work.
- **Next:** Codex implementation on PR #200 only → independent exact-commit Work/GPT-6 PASS including cross-env safety → separate app420 audit PASS → authorized PREVIEW release + real A/B acceptance. Current PR remains DRAFT.
- **Progress:** curated candidate 2/4 (50%): implementation + partial QA; remaining critical concurrency/authority validation and live verified release. Stage416 1/4 (25%), app speed 5/5 (100%).

---

## CURRENT — PR #200 code-review BLOCKED: concurrent curated R2 writes and environment-local revision divergence (2026-10-17 KST)

- **New blocking source findings:** Candidate PR #200 at exact `631132ea4faa1de47b36e9c426bd4b8f3dd7d873` has two unaddressed conditions. `writeCuratedSnapshot307` and `syncCuratedPublicationResults307` both use unconditional read-modify-`bucket.put` of the same R2 curated object, so concurrent promotions/removal/publication can silently drop a previously accepted song while both D1 W1 actions succeeded. The existing scripted A→B→C sequential QA does not cover this. Independent PR code review/real-world safety PASS is **NOT** established.
- **Cross-environment original-vs-cache mismatch:** `curatedBucket307 = env.EXPLORE_CACHE || env.PROFILE_MEDIA`, with environment-local `EXPLORE_CACHE` precedence, means PREVIEW-created R2 snapshot revisions do not automatically invalidate TEST/PRODUCTION derived snapshots despite shared D1 `curated_picks`. Bounded per-device revision read alone does not solve the other environment reading a stale revision indefinitely. Production-first cross-env parity remains BLOCKED.
- **Actionable Codex handoff:** [GitHub Issue #203](https://github.com/andrawing1212/soridraw-music/issues/203), with deterministic race schedule, exact code locations, Cloudflare official conditional R2 `onlyIf.etagMatches` reference, known canonical-order limitation of CAS alone, bounded cost and new QA criteria. [PR #200](https://github.com/andrawing1212/soridraw-music/pull/200) remains **DRAFT, NOT MERGED**; blocking review comment added.
- **Previously verified PR automated tests:** Run [38953913731](https://github.com/andrawing1212/soridraw-music/actions/runs/38953913731) SUCCESS for covered browser/false-success cases, TypeScript/Build/likes. **PASS does not cover concurrent writes or cross-env parity**. Do not claim user-visible fix or deploy.
- **Independent app420 blocker unchanged:** product `c0ac756c980bcea0ac2adb78841606d6f82370e1` net-zero public count/retained actor count FAIL. Existing PREVIEW Hosting app419, latest preview Hosting deployment blocked. This check made no code modifications to PR #200, no live Firebase/Cloudflare/RTDB/D1/R2 mutation, no TEST/PRODUCTION promotion.
- **Next:** Codex High/Extra High if necessary implements concurrency-safe targeted membership/R2 synchronization and staged shared revision source *on draft PR only*, adds deterministic overlapping PUT/DELETE and visibility tests, TypeScript/Build/cost QA; then separate GPT-6/Work exact SHA read-only audit; app420 audited fix must also PASS before PREVIEW Hosting release.
- **Progress:** Stage416 1/4=25%, app speed 5/5=100%, curated 2/4=50% (existing code+partial QA only, blocking concurrency/parity tasks remain).

---

## CURRENT — SORIDRAW curated promotion cross-device QA repaired; independent audit + app420 gate still BLOCK deployment (2026-10-17 KST)

- **Latest curated candidate:** draft PR #200 [https://github.com/andrawing1212/soridraw-music/pull/200](https://github.com/andrawing1212/soridraw-music/pull/200), exact branch HEAD `631132ea4faa1de47b36e9c426bd4b8f3dd7d873`. Base preview commit originally `5f339c5638ce1dcd03af24c7bad3d9b1f14b2c73`; NO code merge/deployment.
- **Source-confirmed 3 failures:** (1) curator A updates own UI while B reload/Explore entry indefinitely reuses warm curated browser snapshot (revisions only on hidden→visible resume); (2) unversioned 20-card Edge body may remain stale on other Cloudflare POPs despite updated R2; (3) Worker returned HTTP 200 after a successful canonical D1 membership write even if R2 bucket/payload absent or promoted song detail resolution/public R2 update failed, so A falsely saw success.
- **Focused candidate repair:** cached paint followed by existing 60s-gated D1-free revision check on Explore entry; body refetch only for changed revision with `revisionCheck=1` (bypass unversioned Edge body, preserve R2 revision-keyed Edge). Worker R2 snapshot writer now throws on missing R2/details; D1 accepted but R2 publish failure invalidates only bounded curated derived cache and responds HTTP 503 `CURATION_PUBLICATION_PENDING_421` (idempotent operator retry, no fake success). No UI layout change, new listener, full Feed scan, schema migration or added D1 write on ordinary reads.
- **Final QA Run:** [38953913731](https://github.com/andrawing1212/soridraw-music/actions/runs/38953913731) SUCCESS on exact `631132ea...`: simulated A→B→C account/browser promotion + changed/unchanged revision, actual extracted Worker writer R2-null/detail-failure/valid publish, protected app405/app410 like, TypeScript, Build, Functions guard and no-deployment PASS.
- **Residual cross-environment PARITY FAILURE RISK:** PREVIEW/TEST/PROD canonical workers select `EXPLORE_CACHE` before shared `PROFILE_MEDIA` for curated R2 snapshot. Different environment-local derived R2 entries cannot receive shared D1 curated membership mutations automatically. Do NOT silently switch PREVIEW to writing shared `PROFILE_MEDIA` before production-first binding/security/caching audit. Same-environment device freshness repair DOES NOT by itself solve cross-environment parity.
- **app420 independent FAIL remains:** `c0ac756c980bcea0ac2adb78841606d6f82370e1` mispaints retained provisional private count after a public net-zero like window. Existing PREVIEW Hosting remains app419; preview code release including app420 is BLOCKED independently from curated candidate. No Worker/Hosting/Firebase/Cloudflare/shared user-data mutation this work; main/TEST/PRODUCTION unchanged.
- **Next only:** independent read-only exact-SHA curated PR #200 audit (failure behavior + staged env parity), separate app420 like fix/audit; only then guarded PREVIEW deployment and real signed A→B + PC/mobile acceptance. Source PR remains DRAFT, not merged. No live browser/user-data/cost outcome verified.
- **Progress:** Stage416 1/4=25%; app speed 5/5=100%; curated fix 2/4=50% (code/QA done; independent audit and live release/acceptance pending).

---

## CURRENT — app420 third independent audit FAIL repaired with exact public-base guard; NEW re-audit required (2026-10-17 KST)

- **Third independent audit FAIL target:** product SHA `a63eb5f32ffb85c14f89ec493ad11e3546959a49`. The first-retained-snapshot heart-only rule fixed stale `public 7 <- retained private 6`, but it also suppressed the valid opposite case on a fresh device **before** public release: `public 5 + retained accepted private 6` should show the same-account provisional 6 immediately. One first-snapshot rule could not distinguish those two states safely.
- **Minimal repair merged:** PR #198, product merge SHA `c0ac756c980bcea0ac2adb78841606d6f82370e1` (PR head `4adec9c93cdef22e19bb21ec214690a22ad36cfd`). The accepted UID-private changed-track row now carries optional `basePublicLikeCount420`, the exact public count used when that actor provisional +/-1 was created. The receiver applies the provisional count only while its current displayed public count still equals that base. If public count has already advanced, the public count wins and the stale private display lock is retired; personal heart/membership still applies.
- **Legacy/mixed-client safety:** app419/older rows without `basePublicLikeCount420` keep the previous first-retained heart-only protection. No mandatory migration or new RTDB route. Account liked-card cache uses the same expected-base guard.
- **Quality:** PR head Quality Run `38944750283` SUCCESS. TypeScript, Build, strict personal-like/catalog contracts, 191/frozen-like contracts, Functions TypeScript source check, live shared RTDB Rules read-only audit and no-deploy guard all passed. New executable countercases cover `public5 -> private6` allow, `public7 <- stale private6` reject, unlike -1, retained->live monotonic state, decoder/base propagation and React/cache repaint guards.
- **Scope/cost:** client-only changed code in `src/services/exploreLikeService.ts`, `src/pages/ExplorePage.tsx`, `src/services/exploreLikedTracksService.ts` plus focused verifier updates. No Worker/Functions/Rules/D1/R2 schema change, no new listener/poll/read/write, no whole Feed/account scan, no cache wipe, migration, shared user-data mutation or TEST/PRODUCTION change.
- **Deployment:** NOT deployed. `preview.soridraw.com` remains app419. PREVIEW Hosting app420 is blocked until a separate GPT-6/Work read-only audit PASS of exact product SHA `c0ac756c980bcea0ac2adb78841606d6f82370e1`.
- **Required re-audit countercases:** fresh pre-release `public5/private6`, missed/expired-public `public7/private6`, ON->OFF/net-zero base chaining, duplicate/replayed retained rows, later genuine live same-UID callback, newer local pending precedence, another account advancing public count, 1/3/5/10/20min windows, app419 rows without base field, liked-card cache parity, zero additional backend IO.
- **Progress:** Stage416 1/4·25%; app speed 5/5·100%; current subtask (app420 exact-public-base repair) 2/4·50% — implementation/CI merged, independent audit + PREVIEW deploy/live PC-mobile acceptance pending.

---

## CURRENT — app420 second independent audit FAIL (fresh-device retained private count) corrected; NEW re-audit required (2026-10-16 KST)

- **Independent audit FAIL target:** product SHA `9f304a726280c2630840431a04b6627ba51e1407`. General delayed-private ordering passed when a device had the local public-settlement ledger, but a **fresh device/origin** with no ledger could receive the retained UID-private RTDB row after the 3-minute PUBLIC signal expired and incorrectly install its old provisional count for up to 25 minutes. PREVIEW deployment remained blocked.
- **Minimal repair merged:** PR #196, new product merge SHA `a63eb5f32ffb85c14f89ec493ad11e3546959a49`. In `startLikeSignal127`, the first Firebase `onValue` callback is explicitly classified as the retained initial snapshot. If this origin has no prior 127 signal watermark and no proven local public-settlement record, the initial retained row is **heart/membership authority only**: it cannot install or replace a deferred private count lock and UI receives `privateCountExact416=false`. The first snapshot marker is consumed even when the snapshot is empty, so a later real live callback still receives normal same-UID provisional +/-1 authority. Subsequent live callbacks remain unchanged.
- **Why this closes the audit case:** fresh device currently showing public 7 may receive old retained private 6; heart is repaired but public 7 remains visible and no 25-minute 6 lock is created. Once subscribed, a genuinely new same-account change still carries the provisional count immediately. Existing known public-ledger/server-clock ordering, newer local outbox precedence, app410 membership and app448 shared-window behavior are unchanged.
- **Quality:** GitHub Run `38903284828` SUCCESS. Explicit executable checks: `APP420_NEW_DEVICE_FIRST_RETAINED_HEART_ONLY_NO_STALE_COUNT`, `APP420_NEW_DEVICE_SUBSEQUENT_LIVE_PRIVATE_COUNT_STILL_SYNCED`, `APP420_AUDIT_LATE_PRIVATE_AFTER_PUBLIC_7_STAYS_7`, `APP420_REAL_REACT_LATE_PRIVATE_HEART_ONLY_PUBLIC_7_STAYS_7`, app420 version 420, app410/app141 protected regressions, TypeScript and Build.
- **Safety/cost:** client-only change. No new Firebase/D1/R2/Worker/Functions read/write, no per-card listener, polling, Feed/account scan, cache wipe, schema migration, shared user data mutation or TEST/PRODUCTION change. PREVIEW Hosting is still the prior app419 until a NEW independent audit PASS explicitly clears release.
- **Gate:** independent GPT-6/Work read-only re-audit exact `a63eb5f32ffb85c14f89ec493ad11e3546959a49`. Required countercases: initial retained non-null stale row, initial null then subsequent live row, same-UID fresh live A↔B, newer local pending, duplicate RTDB replay, public signal expired/new device, 1/3/5/10/20min windows, cross-account public count unchanged until release, app419 signal compatibility, zero new backend IO. Developer CI is not independent PASS.
- **Progress:** Stage416 1/4·25%; app speed 5/5·100%; app420 code/test repair complete, external re-audit + PREVIEW deploy/real PC-mobile acceptance pending.

---

## CURRENT — app420 external audit FAIL corrected in code; NEW independent audit required (2026-10-16 KST)

- **Original external audit FAIL:** exact SHA `3460c9d346295e3086875003a437add53a5c2ffc`, reported 2026-10-16. Actual delayed accepted UID-private 127 notification (private count 6) arrived after settled public changed-card signal (count 7), but receiver stamped remote lock with `Date.now()` and overwrote newer public count for up to 25min. PREVIEW build version remained 419. External verdict FAIL; never deploy original SHA.
- **Repaired PREVIEW product merge SHA:** `9f304a726280c2630840431a04b6627ba51e1407`, PR #194. The existing Cloudflare Worker batch ACK already returns `publicSignalAcceptedAt` on the server clock. Carry that tiny original ACK timestamp (`acceptedAtPublicClock420`) as OPTIONAL existing UID-RTDB changed-track result metadata, through decoder and persistent private display lock. Compare server acceptance time to server public-release `row.at`, NEVER private RTDB reception time. The existing bounded local public-release ledger recognizes already-published rows and suppresses any older provisional count while still updating the personal heart. Same-device ACK after public release and out-of-order RTDB replay are guarded. On any new accepted private action after the latest public release, keep the provisional +1/-1, and preserve app410 pending-outbox/newer local intention precedence. App419 private signal without optional timestamp remains readable, no mandatory migration or new RTDB route.
- **App version:** `public/app-version.json=420`; legacy Stage416 public-window verifier updated to allow 420 without disabling checks. The existing local changed-track settled ledger TTL is bounded to 25min (same as actor provisional guard), no network/DB read added.
- **Focused regression:** Run `38897965277` SUCCESS. Executable checks: `APP420_AUDIT_LATE_PRIVATE_AFTER_PUBLIC_7_STAYS_7`, `APP420_POST_PUBLIC_NEW_PRIVATE_CLICK_PROTECTED_6`, `APP420_REAL_RTDB_DECODER_SERVER_TIME_AND_APP419_COMPAT`, `APP420_REAL_REACT_LATE_PRIVATE_HEART_ONLY_PUBLIC_7_STAYS_7`, app420 version, app410 frozen path, full TypeScript / Build / existing likes and public-window regressions. Earlier fix-branch failures were outdated 419-only version/fixture source checks, adjusted and re-run to full PASS; no checks suppressed.
- **Changed product files:** `src/services/exploreLikeService.ts`, `src/pages/ExplorePage.tsx`, `src/services/explorePublicLikeSyncService.ts`, `public/app-version.json`; updated executable tests: `scripts/verify-180-like-live-signal-and-cached-paint.mjs`, `scripts/verify-420-actor-count-before-public-release.mjs`, `scripts/verify-127-atomic-personal-like.mjs`, `scripts/verify-444-stage416-master-public-e2e.mjs`.
- **Safety:** NO PREVIEW Hosting deploy yet; live site still app419 unless separately released. Firebase Functions/Rules, Cloudflare Worker, shared original D1/R2/user data unchanged. No schema migration, whole read, polling, new DB write, full cache reset, or TEST/PRODUCTION release. main `b13360df1bab52e2d3b746ea47dc4e3718eef85c`, production `fa81b02b695a8e935cdbbf8cab1efe1b2c9387f4` unchanged.
- **Gate:** a separate GPT-6/Work independent read-only audit of NEW `9f304a726280c2630840431a04b6627ba51e1407` is still required. Developer CI PASS is not the external audit PASS. Only after independent PASS may the PREVIEW app420 Hosting-only fixed workflow deploy; then exact URL/app-version and real PC↔mobile user acceptance. TEST/PRODUCTION require explicit approval.

---

## CURRENT — app420 revised public repaint safety; external audit pending (2026-10-16)

- **Latest PREVIEW code SHA:** 3460c9d346295e3086875003a437add53a5c2ffc, PR #192 merged. Actual PREVIEW Hosting remains app419; app420 has NOT been deployed.
- **New issue found during code audit after #190:** old PUBLIC changed-card signal left newer actor count lock intact, but React list repaint and personal liked-card cache unconditionally overwrote actor count with old public count. This violated +1/-1 despite keeping the lock.
- **#192 fix:** feed/profile/liked React changed-card paints and private liked-card display pass through existing UID-only actor overlay; R2/shared public caches remain public-only. Avoid unnecessary React redraws by comparing final visible like counts. Historical other-UID/no-op test fixtures updated.
- **Regression quality:** GitHub Actions Run 38886509436 SUCCESS, including TypeScript/Build, baseline likes and app448. Earlier #192 CI failed due to test-fixture missing new callback dependency, fixed before latest successful run.
- **Separate independent audit remains NOT DONE:** audit exact 3460c9d346295e3086875003a437add53a5c2ffc, including stale/duplicate public signal, private pending ACK, already-desired, concurrent multi-user same song, PC/mobile parity, missed 20-minute event and 25-minute lock expiry, mixed old app, zero idle reads. Developer self-review and CI are not separate independent PASS.
- **Non-changes:** Firebase/Cloudflare/RTDB Rules/shared canonical D1/storage/original user data, TEST/PRODUCTION not modified. main b13360df1bab52e2d3b746ea47dc4e3718eef85c and production fa81b02b695a8e935cdbbf8cab1efe1b2c9387f4 checked.
- **Next:** exact SHA independent GPT-6/Work audit; if PASS only Firebase PREVIEW Hosting app420 deployment, exact URL/build verification, real PC↔mobile acceptance. Do not deploy on CI alone.

---

## CURRENT — app420 audit-detected count defect fixed on preview; independent exact-SHA approval pending (2026-10-16)

- **Latest product code SHA:** `463d0370e4fced1f0737ea03ecc5da01581df70f` / PR #190. Previous implementation SHA `ce8650eb12445e8f00b015260242d211f9701d6f` had **audit FAIL** despite CI PASS: an `already-desired` same-UID canonical ACK could preserve a phantom private +1 for 25min, and a stale public signal could borrow a later R2 card updatedAt to retire a newer private actor lock. **Do not deploy the old SHA.**
- **Narrow repairs:** `src/services/exploreLikeService.ts` treats `already-desired`/rejected status as canonical returned count, only genuinely deferred applied-intent ACK retains optimistic count. `src/pages/ExplorePage.tsx` retires actor guard using the PUBLIC signal's actual `row.at`, not `Math.max(row.at, card.updatedAt)`. Added executable no-change ACK and old-signal guards to regressions. Baseline app410 and existing shared 448 window unchanged.
- **Verification:** final PR #190 HEAD `947db76b554e4859183e6f06ed91e5bfa8b7d68b`, quality Run `38883990100` SUCCESS incl TypeScript, Build, Functions TS, APP420_ALREADY_DESIRED_NO_PHANTOM_ACTOR_COUNT, APP420_REAL_PRIVATE_ACK_STALE_PUBLIC_5_ACTOR_6, APP420_SAME_UID_ON_6_OFF_5_REMOTE_SIGNAL, app141/app410 and Stage416. This is CI and read-only code-path verification, NOT a separate GPT-6 Astra Work independent final audit and NOT real PC/mobile acceptance.
- **Release gate:** no PREVIEW Hosting deploy yet, live PREVIEW remains app419; no Worker/Functions/RTDB Rules/D1 schema/data or TEST/PRODUCTION changes. **Independent audit of `463d0370e4fced1f0737ea03ecc5da01581df70f` required before PREVIEW app420 release.** If PASS, only Hosting deploy, exact build and real PC↔mobile verification; if FAIL, focused repair/new exact SHA + CI. Review 25min private lock on missed public signal, mixed app419/app420 sessions and concurrent same-song likes.
- **Progress:** Stage416 1/4·25%, app speed 5/5·100%, app420 implementation and focused repair 2/4·50% (independent audit/deploy + live acceptance pending).

---

## CURRENT — app420 own-heart ±1 count / same-UID PC↔mobile candidate merged, independent audit pending (2026-10-16 KST)

- **PREVIEW product code merge SHA:** `ce8650eb12445e8f00b015260242d211f9701d6f`, PR #188 merged. Base preview before implementation `30914bc01f537e434164d94d43f5cf0784cf0764`. Feature requirements: GitHub Issue #186. **Still NOT deployed**; last PREVIEW live Hosting app419.
- **Scope of actual changes:** `src/services/exploreLikeService.ts`, `src/pages/ExplorePage.tsx`; executable regression `scripts/verify-420-actor-count-before-public-release.mjs` and extended `scripts/verify-180-like-live-signal-and-cached-paint.mjs`, `scripts/verify-416-finalize-e2e.mjs`; CI workflow `.github/workflows/verify-408-like-repair-code.yml`.
- **Exact behavior change:** a verified false→true actor like renders +1 (true→false -1) with frozen app413 ambiguous/missing-membership no-double-count guard. During active common 448 window, a private canonical batch ACK confirms *membership* and preserves the sender's current provisional count rather than replacing it with old published track_stats count. The same UID changed-track 127 signal carries the accepted provisional heart/count through the existing RTDB channel. Short-lived own-count lock for deferred publication has bounded max 25min (Master max 20min), not 90s; actor-only UI count equality cannot retire this deferred lock. On a newer settled 192 changed-card publication, an older guard is removed while a newer local pending operation is protected. Shared/public caches receive only published card count.
- **CI:** final PR HEAD `004c7833832262b95a05cc58fad19e88081bb5ef`; Run `38862904490` **SUCCESS**. Earlier failed Runs `38861960745` and `38862068120` were missing new function in isolated historical test fixtures, corrected; Run `38862280786` and later candidates PASS. TypeScript, Build, frozen app410/app413/app141, app448, 191/192, no extra network/mutation assertions passed.
- **Safety:** normal 5s client canonical intake unchanged; Cloudflare Worker/DO/D1/R2 unchanged; Firebase Functions/Rules/RTDB structure unchanged; shared user original data, migration/backfill/delete 0; main/TEST and PRODUCTION unchanged; UI/CSS unchanged. No new periodic polling or full personal/feed read. Extra cost from new code: no new backend read/write on idle, click or navigation.
- **Outstanding gate:** separate GPT-6/Work **independent exact-SHA audit not yet PASS**. Pay attention to public projection race with multi-user same-song count, actor pending on new release, stale/duplicate RTDB signal and retained 25min lock if public notification is lost, mixed old-client/server schema compatibility. **Do NOT deploy or promote until independent audit PASS.** Actual PC↔mobile user test and live D1 billing not performed. Stage416 1/4·25%, app speed 5/5·100%, actor count change 2/4·50% (design + implementation/CI complete; audit + PREVIEW/live QA pending).
- **Next:** independent audit exact commit `ce8650eb12445e8f00b015260242d211f9701d6f` using `DOCS/WORK_AUDIT_CHECKLIST.md`; if FAIL fix minimally, re-run CI/new SHA; if PASS perform PREVIEW Hosting app420 release from audited exact source, live URL verification and A↔B real device acceptance. TEST/PRODUCTION separate approval.

---

## CURRENT — app420 actor like/count provisional parity: spec locked, implementation pending (2026-10-16 KST)

- **Base PREVIEW:** `1a3994f263bb1f8f53b83e304152fe0a55a20f38` (app419 Hosting live). User has confirmed **Master 1-minute saving succeeded and 1-minute shared PUBLIC release works**; this supersedes earlier app419 save-failure pending acceptance notices. Overall shared public-count parity with different accounts is not separately certified.
- **New confirmed real-device defect:** own Explore heart follows ON/OFF, but during personal-server batch ACK the own displayed count can revert to the old published total before the next public-window release. Other devices signed into the **same account** must receive the latest accepted personal heart and **provisional ±1 count together**. The previous assistant's assessment located the private/public authority mix; exact end-to-end runtime cause remains to be proven by executable test.
- **Canonical design contract:** authenticated verified false→true must show +1, true→false -1 immediately, same UID both directions without navigating. Do not treat a deferred-448 personal ACK's `track_stats.like_count` as published-new count. Cross-account public total remains last published until the fixed 1/3/5/10/20-min window ends. Then matching changed-card publication retires only the older private overlay and all accounts converge. Newer local outbox intent and app410 membership are never overwritten by an old ACK.
- **Source risk points:** `src/services/exploreLikeService.ts` `stabilizeExploreLikeOptimisticCount413`, `flushPendingLikes` `canonicalLikeCount`, UID 127 signal and `displayLocks` 90s TTL; `src/pages/ExplorePage.tsx` remote and public-count handlers. Preemptive+1 for **unknown/ambiguous** membership breaks app413 safety and is forbidden; use verified membership authority.
- **Implementation task:** GitHub [Issue #186](https://github.com/andrawing1212/soridraw-music/issues/186) (Codex High; protected app410/141/164/413/448 regressions, executable local ACK→same UID signal→public release tests, no extra D1/Firestore/RTDB writes, no whole reads).
- **Status:** analysis/design 1/4·25%; implementation **not started**, tests and independent SHA audit **not run**, PREVIEW code/deploy **unchanged**, shared user data untouched, TEST/PRODUCTION untouched. Stage416 1/4·25%; app speed 5/5·100%.
- **Next:** implement Issue #186 on preview -> TypeScript/Build/targeted tests -> exact-SHA independent audit -> only approved safe PREVIEW release -> PC↔mobile manual acceptance. Do not conflate shared public count with private provisional display.

---

## CURRENT — app419 Master 1-minute save repeat FAIL: retained RTDB listener correction deployed PREVIEW; real-user confirmation pending (2026-10-16)

- **User-visible repeat FAIL** at ~14:36 KST: Master selected public cadence 1 minute, saw save failure, and reentry reverted to 5 minutes. Previous one-shot `get()` fix was insufficient and must not be represented as accepted.
- **Root cause (Firebase documented):** RTDB transaction handler may initially see uncached `null`; a one-shot `get()` may release the local cache before `transaction()`, causing an immediate false version conflict for actual policy version 1. Explicit `on('value')` listener keeps **only** the Master timing node cached while version-checked transaction runs; `off('value')` in finally releases listener on success, rejection or abort. Only an actual Master setting save initiates this short-lived read. No ordinary user/page/like cost increase.
- **Source:** `functions/src/exploreLikeBatchSettings416.ts`; test `scripts/verify-416-like-batch-master.mjs`. PR #183 merged to preview commit `7691cca03afc6dc9846d1864b08cf6a7fb110ce7`. Full quality Run `38857004280` SUCCESS: cold-cache v1→v2 save PASS, no-op W0, stale/race rejection, no leaked RTDB listeners, TypeScript, Build and frozen-like regression PASS.
- **Actual PREVIEW Firebase deploy:** single `masterSetLikeBatchTiming416` only; release trigger merge `8531215b5b5a0508df8cac7468897616e57221aa`; Run `38857264207` **SUCCESS**, ACTIVE, target single export PASS, TEST/PRODUCTION unchanged PASS. PREVIEW Hosting still app419. No get/config Function, Worker, RTDB Rules, D1, shared original data or TEST/PRODUCTION mutation/release.
- **Live observed policy before repair:** `publicMinutes=5, privateMinutes=1, version=1`. Diagnostic reads were read-only; deployment did not change these values or simulate an authenticated Master action.
- **Acceptance:** after this deployment an actual authenticated Master 5→1 save plus leave/reentry check **not yet performed**; no claim of real-user PASS. Also 1-minute cross-account A→B public count, net-zero, live D1 cost and PC/mobile parity pending. TEST promotion BLOCKED.
- **Progress:** Stage416 1/4·25%, app speed 5/5·100%, this Master save repair code+release done, real-user acceptance pending.

---

## CURRENT — app419 Master public timing save HTTP 409 repair deployed PREVIEW / user retry pending (2026-10-16 KST)

- **PREVIEW release trigger HEAD before docs checkpoint:** `81c56dff46b589cd6e1b12a85b5d4974f9a86c33`. Product fix merge `b710bd4692fbdf0b4b9444cb8988e3c20e86f7e7`, PR #180.
- **User acceptance:** app419 Master UI 5min→1min save **FAIL** on 2026-10-16 despite app419 Hosting/Config Function deploy. This was not a missing Function. Live read-only inventory proved `masterGetLikeBatchTiming416` and `masterSetLikeBatchTiming416` **ACTIVE** since 2026-10-12; RTDB Master timing node `privateMinutes=1, publicMinutes=5, version=1, audit length=1`; two recent save HTTP statuses `409`, get `200`.
- **Root cause and narrow correction:** a cold Firebase Admin RTDB transaction updater could initially receive uncached null, see local version 0 and prematurely abort when the server stored version 1. `changeLikeBatchTiming416` now calls `timingRef.get()` once before its optimistic versioned transaction, hydrating only the tiny Master policy node; a genuine concurrent stale expected version still fails closed. One additional RTDB read **per Master setting save**, not per ordinary user/page/like. No full reads/scans.
- **Focused tests:** `scripts/verify-416-like-batch-master.mjs` cold-cache v1→v2 save PASS, stale-version overwrite refused PASS, no-op W0 existing guard PASS. Full quality Run `38854749384` SUCCESS including TypeScript, Build, Functions TypeScript, frozen app410/191/catalog contracts and shared Rules read-only audit.
- **Deployment:** only `masterSetLikeBatchTiming416` on shared Firebase project `soridraw-app-866a5`, PREVIEW Master naming/path, region us-central1. GitHub Release Run `38854999807` **SUCCESS**, exact single export PASS, deployed Function ACTIVE PASS, main/production branch refs unchanged PASS. No app Hosting redeploy required; live PREVIEW app remains **419**, `https://preview.soridraw.com/`. Existing Master GET Function, Config Function, Cloudflare Worker, shared D1 and RTDB Rules unchanged.
- **Shared-data safety:** no settings writes during diagnostic/deployment; no user canonical data mutations, no D1 migration/backfill/delete, no TEST/PRODUCTION promotion. Read-only PREVIEW small Master setting state probe only. Legacy app410 immediate personal likes protected.
- **Status:** release pipeline PASS; **real authenticated Master 1-minute save after this deploy and subsequent A→B cross-account 1-minute public count remains unverified**. Do NOT promote to TEST on CI alone.
- **Progress:** Stage416 overall 1/4·25%; app speed 5/5·100%; this Master save recovery 3/4·75% (cause, code/test, deployment done; real Master acceptance pending).
- **Next:** Master reloads PREVIEW admin → change public window from 5min to 1min → save → leave/reenter admin and confirm it remains 1min. Then A→B same published song cross-account with no navigation, net-zero, no repeated D1 read. If save still fails, capture only safe error code, do not trigger another blind redeploy.

---

## CURRENT — app419 PREVIEW Hosting + public config Function deployed / exact build PASS (2026-10-16 KST)

- **Current release trigger HEAD:** `180aeabcc319dd257de95570016108bad62be218`; app419 source merge `1f03c91f7d9372d131cb3517318c0284caceebfc`, quality Run `38851063066` SUCCESS (Functions TS, TypeScript, Build, frozen personal likes, 191, shared RTDB rules read-only check).
- **PREVIEW config Function deployed:** `publicLikeWindowConfig448Candidate` release Run `38851277873` SUCCESS; build, Firebase authentication, deploy, ACTIVE verification, protected main/production refs PASS. Function now emits `Cache-Control: no-store` for each new common-window configuration lookup.
- **PREVIEW Hosting deployed:** Run `38851564475` SUCCESS; locked HEAD `180aeabcc319dd257de95570016108bad62be218`; `https://preview.soridraw.com/` remote app version **419** and exact index.html SHA match PASS. TypeScript/Build, My Likes/Follow regressions, TEST/PRODUCTION unchanged checks PASS.
- **App UI:** hidden Master left-side `개인 최종상태 서버 저장` (dormant Stage416 diagnostic server field retained). Right-side `모든 사용자 공개숫자 공동 집계` remains; public-only save auto-refreshes one stale revision and retries. Existing app410 personal likes and app418 common public-window Worker unchanged.
- **Strict non-changes:** shared RTDB Rules deployment SKIPPED; Cloudflare Worker unchanged; shared canonical D1 schema/migration/backfill/delete 0; original user data change 0; main/TEST and PRODUCTION unchanged. This is code and Function release, not a data migration.
- **Acceptance still pending:** authenticated Master save 5→1 persistence and 1-minute A→B PC/mobile cross-account auto-update without page navigation, net-zero like→unlike behavior, and live D1 billed costs need manual PREVIEW real-device tests. Do not promote to TEST before acceptance PASS.
- **Progress:** Stage416 overall 1/4·25%; app speed 5/5·100%; app419 PREVIEW deployment 4/4·100% (live user acceptance separate).
- **Independent audit:** prior code/CI checks PASS, but separate GPT-6 Astra independent exact-SHA audit **not recorded as PASS** in this release; record as unverified rather than implying its completion.

---

## CURRENT — app419 public-like timing admin fix merged to PREVIEW code / quality PASS / not deployed (2026-10-16 KST)

- **PREVIEW code merge checkpoint:** `59f8721cf1915fefe2ae2628987831f0f58285aa` (PR #168 merged). Product implementation before docs-only checkpoints: `caa27e8416c8ae25db4e1bc71ddf5f1b6cc3ef8b`.
- **User-visible decision:** the left Master selector **“개인 최종상태 서버 저장”** is removed from the admin UI because normal app410/app418 personal likes do not use `privateMinutes`. The backend field is retained only for dormant Stage416 diagnostic compatibility; personal like/storage behavior is unchanged.
- **Public cadence save fix:** only `publicMinutes` is editable user intent. A stale settings revision re-reads the latest timing once, preserves the latest hidden `privateMinutes`, and retries the selected public cadence once instead of requiring a page reopen.
- **Fresh new-window config:** `publicLikeWindowConfig448Candidate` now sends `Cache-Control: no-store`. Because it is read once per **new shared window**, not per user/page, a new window cannot inherit the previous cached 5-minute value after the Master selects 1 minute.
- **Quality:** final PR-head Run `38849897278` **SUCCESS**. Functions TypeScript, app TypeScript, Build, app410 personal-like/catalog contracts, 191/frozen like contracts, and live shared RTDB Rules read-only audit all PASS. Earlier Run `38849413381` failed only because a historical verifier still expected the retired combined-window notice; verifier expectations were corrected and rerun.
- **Changed code/tests:** `src/components/Stage416LikeBatchMasterPanel.tsx`, `functions/src/exploreLikePublicConfig448.ts`, `scripts/verify-448-common-public-like-window.mjs`, `scripts/verify-433-stage416-public-5min-gap.mjs`, `scripts/verify-416-like-batch-master.mjs`.
- **Safety/cost:** shared D1 schema/write path/migration/backfill/delete 0; personal-like path change 0; Worker change 0; shared user data change 0; TEST/PRODUCTION change 0. Config remains one tiny read per new shared public window, never per user/page.
- **Deploy status:** **not deployed**. Live PREVIEW remains app418 until a separate PREVIEW deployment is explicitly requested and the release gate is satisfied.
- **Progress:** Stage416 overall **1/4·25%**, app speed improvement **5/5·100%**, this admin/public-cadence code fix **4/4·100%**; live deployment/real-device acceptance remains separate.
- **Next:** exact-product-SHA independent audit before any PREVIEW release. If the user later requests PREVIEW deployment and the audit passes, deploy only the config Function + Hosting required here, then repeat the 1-minute A→B real-device acceptance. TEST/PRODUCTION remain forbidden without promotion approval.
---

## CURRENT — app418 PREVIEW live wiring fixed / A→B real-device retest next (2026-10-16 KST)

- **preview HEAD before docs checkpoint:** `8b3bbe0e58b2ce4d558f04edb8e68e79cb3ca653`.
- **First real-device acceptance:** FAIL — with public window set to 1 minute, Account A like did not auto-refresh Account B.
- **Root cause:** app418 Worker release path referenced `SORIDRAW_PUBLIC_RELEASE416_ENDPOINT`, but the PREVIEW Worker had no endpoint binding and `publicLikeRelease416Candidate` had not been deployed. Public-window settlement could not complete the RTDB changed-track invalidation needed by other viewers.
- **Fix:** PR #164 added the PREVIEW Worker endpoint binding and a single-Function PREVIEW deploy path; PR #165 fixed CI verifier dependencies. `publicLikeRelease416Candidate` Run `38790526729` SUCCESS and ACTIVE with HMAC secret binding. Worker binding release Run `38791091574` SUCCESS; live Worker version `1fde33ed-69fa-412e-876a-3c7d2c9ad330`; log confirms `SORIDRAW_PUBLIC_RELEASE416_ENDPOINT` binding present, Feed/Profile smoke PASS, TEST/PRODUCTION Workers unchanged.
- **Important timing correction:** normal app410/app418 personal likes do **not** use the Master left-side `privateMinutes` window. `STAGE416_PRIVATE_FIVE_MINUTE_ACTIVE=false` and `STAGE416_SHARED_RTDB_BATCH_ACTIVE=false`; the proven normal personal path remains the existing fast/legacy intake. The app418 shared public cadence uses the right-side `publicMinutes` setting.
- **Data/safety:** no D1 schema change, migration/backfill/delete, shared RTDB Rules deployment, Hosting change, TEST change or PRODUCTION change in this wiring fix.
- **Next:** user repeats the same A→B PREVIEW test with only the right-side public setting at 1 minute. B must update automatically after the common public window closes without page/tab navigation. Do not promote to TEST until this passes.

---

## CURRENT — app418 PREVIEW live / user acceptance next (2026-10-16 KST)

- **preview release commit before docs checkpoint:** `9a2958e929b52993e6f2c3a4338458c69a4aff26`.
- **Audited product SHA:** `ccaf2279250722cf0adf12dac974836357ac2a34`; independent PR #160 final re-audit PASS.
- **PREVIEW config Function:** Run `38769147047` SUCCESS; `publicLikeWindowConfig448Candidate` ACTIVE.
- **PREVIEW Worker:** Run `38779499228` SUCCESS; live version `754c6395-c650-4187-826e-012fb74c6c25`; canonical worker SHA256 `fbc35053b49b6addb4f2571deb0a998abe988a33b2c68a7334b8fc52122adbc5`. Feed/Profile smoke PASS, public-like-card D1 R0/W0 PASS, TEST/PRODUCTION Workers unchanged.
- **PREVIEW Hosting:** Run `38779861310` SUCCESS; `https://preview.soridraw.com/` exact build PASS; remote app version **418**; TEST/PRODUCTION unchanged.
- **Released behavior:** app410 personal heart remains immediate/protected. Public likes use one Master-configured 1/3/5/10/20-minute common window. Same-song changes coalesce to one fixed deadline. Both 069 and legacy 075 preregister changed tracks before D1 settlement. Config failure is fail-closed. Net-zero public windows skip public R2/notification. Release retry uses checkpointed exact changed set.
- **Shared data safety:** D1 schema change 0, migration/backfill/delete 0, shared RTDB Rules deployment 0, TEST/PRODUCTION code/data change 0.
- **Cost evidence:** unchanged/public-card smoke D1 R0/W0 and R2-only Feed/Profile reads PASS. Changed-track membership recount cost still scales with likes on that changed track, so large-scale rows_read remains a measurement item after PREVIEW acceptance.
- **Next:** user PREVIEW real-device acceptance at 1-minute public window. Do not promote to TEST until this passes.

---

## CURRENT — app418 075 compatibility repair / CI PASS / independent re-audit next (2026-10-16 KST)

- **Audit product SHA:** `ccaf2279250722cf0adf12dac974836357ac2a34`; DRAFT PR #160. Base preview `1b20d1a0b95c276ba32f45565d12f01b4e008bd4`.
- **Last independent FAIL fixed:** legacy `075` wave now reads that wave's exact non-zero membership-delta track IDs and calls the shared-window preregistration hook **before** its likes/cursor D1 batch. If preregistration/config/storage fails, the 075 D1 queue/cursor is not advanced, so retry can recover the same public change.
- **Previously fixed and retained:** config failure has no 5-minute fallback (fail-closed); net-zero public windows skip R2/manifest/public notification; public release exact changed-set checkpoint preserves retry/idempotency.
- **Quality Run:** `38777780859` **SUCCESS**. Explicit PASS markers include `COMMON_PUBLIC_448_075_PREREGISTER_BEFORE_D1`, `CONFIG_FAIL_CLOSED`, `ZERO_NET_PUBLIC_IO_ZERO`, `RELEASE_RETRY_CHECKPOINT`. TypeScript, Build, Functions TypeScript, app410 personal-like/catalog contracts, 191/frozen likes, and shared RTDB Rules read-only audit all PASS.
- **Intermediate CI note:** commits before the canonical Worker SHA lock refresh failed only because the expected SHA still pointed to the previous Worker bytes. `source-sha256.txt` is now updated to the exact current Worker hash and the final run above passed.
- **No deploy/data change:** PREVIEW Worker/Hosting not deployed from this candidate. Shared D1 schema/user data/migration/backfill 0; TEST/PRODUCTION unchanged.
- **Next:** independent exact-SHA re-audit only. PASS → merge PR #160 → PREVIEW Worker → Hosting → `preview.soridraw.com` live verification → 1-minute same-song multi-account user test.

---

## CURRENT — app418 independent-audit FAIL 3건 최소 수정 / CI PASS / 재감사 대기 (2026-10-16 KST)

- **제품 감사 후보 SHA:** `41221206c2880472e2f39ec2f66fd49cbc9d407c`; branch `fix/app418-audit-fail-minimal-449`, DRAFT PR #160. Base preview `1b20d1a0b95c276ba32f45565d12f01b4e008bd4`.
- **직전 독립 감사 FAIL 3건만 수정:** (1) 공동창 변경곡 등록을 canonical D1 drain보다 먼저 durable 처리해 등록 실패 시 개인 큐가 소비되지 않게 함 (2) publicMinutes 설정 조회 실패 시 5분 fallback 제거, D1 정산 전 fail-closed (3) 창 종료 시 실제 공개 숫자 변화 0이면 R2 projection/manifest/공개 알림 0.
- **재시도 안전:** 공개 release는 현재 공개 count와 canonical membership 차이를 먼저 계획하고, exact changed-track plan을 기존 Durable Object release checkpoint에 저장한 뒤 track_stats/R2/알림을 수행. 중간 실패 후 재시도는 checkpoint를 재사용하고 published 완료 후 중복 공개하지 않음.
- **Quality:** Run `38773426335` **SUCCESS** — TypeScript, Build, Functions TS, app410 개인 좋아요/catalog 보호, 191/frozen likes, shared RTDB Rules read-only audit 모두 PASS. 전용 448 verifier에 preregister-before-D1, config fail-closed, zero-net public IO 0, release checkpoint retry 검사를 추가.
- **비변경:** app410 UI/개인 membership, 446 table/journal, shared D1 schema, migration/backfill, Functions config code, TEST/PRODUCTION 모두 변경 없음. 배포 0.
- **남은 gate:** GPT-6 exact-SHA 독립 재감사 PASS 전 PR #160 merge 및 PREVIEW Worker/Hosting 배포 금지. 감사에서는 기존 3 FAIL 재현이 실제로 막혔는지와 `COUNT(l.user_uid)` changed-track recount 비용이 배포 blocker인지/측정 리스크인지 명시 판정.

---

## CURRENT — app418 shared public-like window implemented / config Function PREVIEW PASS / independent audit next (2026-10-16 KST)

- **preview HEAD:** `4a82a8f457cfe3afff8e3daf092d3606cb2c55af`.
- **Product implementation merge:** `18005cc536842de2f15eaf8b91d64969499af628` (PR #151).
- **Goal:** app410 personal heart/membership remains protected. Public Explore like counts collect only changed track IDs into one shared Master-configured 1/3/5/10/20-minute window and publish each changed track once at the fixed common deadline.
- **Implemented behavior:** A/B/C likes on the same song during one open window settle personal membership independently but do not update public `track_stats.like_count` per user. Window close recomputes only changed track IDs from canonical membership, materializes only changed public R2 cards, emits one public invalidation, then advances to the next aligned window. Later clicks do not extend the current deadline.
- **Cost/safety:** no 446 hold table/journal, no D1 migration/backfill, no whole Feed/profile rebuild. Shared D1 schema/user data unchanged. TEST/PRODUCTION unchanged.
- **Quality:** Run `38764154717` SUCCESS — TypeScript, Build, Functions TypeScript, app410/127/191/Stage416 regressions, shared Rules audit, dedicated 448 A/B/C same-window/fixed-deadline/changed-track-only/no-446 checks.
- **PREVIEW config Function:** `publicLikeWindowConfig448Candidate` deployment Run `38769147047` SUCCESS. Build/auth/deploy/ACTIVE verification/protected refs all PASS. First run `38765724201` had a false-red after the Function was actually created because Firebase CLI could not auto-create an Artifact Registry cleanup policy; PR #157 changed only that exact post-deploy warning handling and PR #158 retried successfully.
- **Not yet released:** PREVIEW Worker + Hosting app418 are NOT deployed yet. Independent exact-SHA backend audit must PASS first, then deploy Worker/Hosting and perform same-song multi-user real PREVIEW verification.
- **Old Stage416 #147:** historical only. Do not merge/migrate 446 into app418.

---

## CURRENT — app418 shared public-like window candidate / PR #151 (2026-10-16 KST)

- **Branch / head:** `fix/common-public-like-window-448` / `ba6d26b732111cef4c000124655b442f3f154fce`; base latest `preview` `aa00be22322aaf5d16b1cc2d2eb064d9a65c9497`. DRAFT PR #151.
- **Goal:** app410 personal heart/membership stays local-first and protected. Public Explore like counts collect changed track IDs into one shared 1/3/5/10/20-minute window and update each changed track once at the fixed common deadline.
- **Implemented:** personal canonical membership settles without immediate `track_stats.like_count` publication; common-window close recomputes only changed track IDs from canonical membership, updates `track_stats`, materializes exact changed-card R2, then emits one public invalidation. No full feed rebuild, no 446 hold journal/table, no shared D1 migration/backfill.
- **Admin timing:** existing Master `publicMinutes` setting is read once per new shared window through PREVIEW-only `publicLikeWindowConfig448Candidate`; an already-open window keeps its original deadline and the new setting applies to the next window.
- **Quality:** exact branch CI Run `38764154717` reached app410/127/191/Stage416/TypeScript/Build/Functions TypeScript and shared Rules checks; final result was being re-run after verifier-harness compatibility fixes. Dedicated 448 checks include A/B/C same-window aggregation, fixed deadline, changed-track-only recount, release-only public invalidation, and no 446 migration.
- **Deploy status:** PREVIEW not yet activated from this candidate. New isolated release workflow deploys only `publicLikeWindowConfig448Candidate`; Worker/Hosting remain separate PREVIEW-only release steps. TEST/PRODUCTION unchanged.
- **Old Stage416 #147:** preserved as historical candidate only; do not merge/migrate 446 for app418. app418 replaces that public-delay approach with the simpler shared-window model.
- **Safety:** no user-data delete/overwrite/migration, no TEST/PRODUCTION code change, app410 personal-like frozen regressions remain mandatory.

---

## CURRENT — Stage416 #147 candidate CI PASS but PREVIEW release BLOCKED (2026-10-15 KST)

- **Release head:** preview `307b6fab4765cf82dc6c8c027ddb2d7a9a42c1df` (unchanged while this docs-only update is merged). Implementation lives only in DRAFT PR #147, branch `fix/stage416-mixed-track-public-correctness`; quality-tested exact source commit `be4a0d2860f2ff8b405213fe3030f81a9635a144`, documented final branch HEAD `d2b850d11fd7c6493792ad37a4e8a8a8275f6008`.
- **Quality:** [Run 38740570418](https://github.com/andrawing1212/soridraw-music/actions/runs/38740570418) SUCCESS including 446 same-song Master/ordinary public=11 and 191 recovery=1, SQLite 447 due public=10/atomic retry, legacy 156/191, TS/Build/Firebase Functions TS, app410 protection. Both private and public timing values 1/3/5/10/20min independently preserved.
- **STOP:** Master signed net delta 446 journal is additive CANDIDATE ONLY, not migrated. Worker main/production reference source still has unmasked 191 raw canonical count (live deployed versions not yet verified); with shared canonical D1/R2, other environment may leak held Master changes early. 446 journal adds D1 write(s) and due DELETE; W2 cost NOT measured/proven. **No independent release audit PASS, no user permission for shared table migration, no PREVIEW activation.** TEST/PRODUCTION code/data unaffected.
- **Next safe step:** independent read-only cross-env actual Worker and cost compatibility audit; verify Stage416 exact branch before considering release. Never self-approve migration or activate any Worker/Functions from green code CI alone.

---

## CURRENT — Stage416 second independent audit FAIL / PREVIEW activation blocked (2026-10-15 KST)

- **최종 감사 결과:** 제품 `142667f24a70f6c8597c9dfe7250a4072a0d1860`은 191 복구 직접 조기 공개 차단은 PASS, 그러나 (1) Master와 ordinary가 **같은 곡**에서 각각 -1/+1일 때 ordinary 공개 결과 **11 대신 10** (Master 변경 조기 노출), (2) Stage416 ON이면 ordinary 실패 R2의 191 복구까지 전역 차단되어 **1회 필요/0회 실행**. 독립 감사 최종 **FAIL**. 기존 CI PASS는 이 혼합 상황을 다루지 않았음.
- **재현 증거:** [Run 38727425830](https://github.com/andrawing1212/soridraw-music/actions/runs/38727425830)에서 실제 Worker 함수 추출 실행: `STAGE416_SAME_TRACK_PUBLIC_EXPECTED=11 ACTUAL=10,10,10`, `STAGE416_ORDINARY_RECOVERY_EXPECTED=1 ACTUAL=0`. 재현 PR [#147](https://github.com/andrawing1212/soridraw-music/pull/147)은 **DRAFT**, **병합/배포 금지**. Scope/task [#148](https://github.com/andrawing1212/soridraw-music/issues/148).
- **현재 안전 상태:** PREVIEW Master 공개 5분 activation **HARD OFF / 미배포**. `preview` 정상 앱/Worker/Functions 39개 유지, 공유 Canonical 데이터 미변경, TEST/PRODUCTION 미변경.
- **즉시 후속:** Codex High로 두 경로만 원자성·재시도·차단 대상을 분리해 정확 수정. signed Master 보류 중 ordinary same-track 공개 숫자 11, ordinary 복구 1, 5분 종료 10을 필수 executable 합격선으로 유지. app410/UI/데이터 구조 전체 재설계 금지. 수정 PR #147 관련 시험 PASS 전 merge/deploy 금지. **최종 exact SHA 독립 감사 PASS 전에 Stage416 activation trigger 변경·실제 배포 금지.**

---

## CURRENT — Stage416 191 early-public fix full CI PASS + PREVIEW dry preflight PASS / final narrow independent audit gate (2026-10-15 KST)

- **최신 기준:** `preview` code + quality workflow exact commit `142667f24a70f6c8597c9dfe7250a4072a0d1860` (PR #140, #141, #142, #144). PREVIEW deployment **read-only trigger commit** `6a2024398b7dc9b7ef445d1f0f3ee9514c420ef1` (PR #145). `AGENTS.md` 기준으로 이 구간을 다시 설계하거나 확대하지 않음.
- **감사 FAIL 수정:** legacy `repairSharedPublicLikeCounts191` 3곳이 Master-only Stage416 공개 5분 보류 상태의 최신 D1 숫자를 조기 R2 공개하는 위험을 막음. 앱/UI/Functions/공유 원본 구조는 수정하지 않았으며 ordinary `baseWorker.scheduled` 즉시 집계는 그대로. Master-only activation 전체에서 선택적인 legacy 191 R2 복구를 보류하는 방식이므로 ordinary 누락 복구 지연 영향은 새 독립 감사에서 꼭 확인.
- **실행 회귀:** Run `38723601670` **SUCCESS**. `STAGE416_191_MASTER_WINDOW_MIXED_GATE=PASS`, `STAGE416_OPEN_WINDOW_ORDINARY_USERS_STAY_IMMEDIATE=PASS`, `STAGE416_OPEN_WINDOW_SIGNED_IDS_ONLY_JOIN=PASS`, TypeScript, Build, Functions TypeScript, 기존 191/app410 검증 PASS. 신규 191 전용 verifier를 실제 CI에 등록한 PR #144 포함.
- **PREVIEW dry preflight:** Run `38724015843` **SUCCESS**, immutable Functions product source `2d2ac47970a0f1099ff53bb7b041097b3a3fe91a`, `STAGE416_SINGLE_FUNCTION_PREFLIGHT=PASS`, `416_ACTIVATION_EXISTING_TARGET_PREFLIGHT=PASS name=recordPrivateLike416`, `FUNCTIONS_DEPLOY=0`, `SHARED_DATA_CHANGE=0`. PR #145 trigger는 `preflight_only=true; audit_result=PENDING`으로 고정. 배포되지 않음.
- **현재 상태:** PREVIEW Worker / Functions / Hosting 실제 Stage416 activation **미배포**. 기존 39 Functions와 public 5-minute HARD OFF 유지. 일반 app410 좋아요 코드 보호, TEST/PRODUCTION 및 공유 데이터 변경 0.
- **남은 명확한 한 단계:** 최종 exact code `142667f24a...`과 preflight `6a202439...`를 대상으로 **이전에 FAIL낸 191 early-public leak 경로만 중심으로 독립 표적 감사**. legacy 191 전체 복구를 Stage416 활성화 동안 중단하는 것의 ordinary 영향 및 Master/ordinary mixed same-track or different-track, public deadline release, no-write on reentry 검증. PASS 후에만 GitHub Actions external guard SHA exact 승인 확인 및 `.deploy/stage416-preview-settle-one-function.trigger` PR 승인된 방식으로 Functions 4개 1개씩 PREVIEW actual update → Worker PREVIEW activation → Master 단일 실제 unlike 검증. 중간 FAIL 시 다음 deploy 중단. TEST/PRODUCTION 금지.

---

## CURRENT — Stage416 191 premature-public-repair fix merged / CI PASS / activation 미배포 (2026-10-15 KST)

- **이번 범위:** Master-only Stage416 공개 5분 지연 도중 legacy `repairSharedPublicLikeCounts191`가 R2 공개 숫자를 조기 수정하는 독립 감사 FAIL만 최소 수정. 다른 기능/환경 범위 확대 금지.
- **최신 수정·검사 기준:** `preview` code commit `73d63ae00c50d198cf1bf9aff208c4979db61d46` (PR #140/#141/#142). Worker `cloudflare/explore-worker/canonical/preview-entry.js`의 기존 191 복구 호출 3곳에 Stage416 public ON 차단, 관련 verifier `scripts/verify-440-stage416-public-window-coalescing.mjs` 기대값 갱신, 신규 `scripts/verify-416-191-public-hold-guard.mjs` 추가.
- **GitHub CI:** SORIDRAW 408 Targeted Like Repair Quality Run `38721061437` SUCCESS. Stage416 440 검사, Functions TypeScript, 앱 TypeScript 등 해당 workflow 전체 통과. 직전 두 FAIL은 구형 440 검사 기대값 정렬로 해결.
- **독립 감사:** 기존 activation SHA `2d2ac479...`에 대한 독립 감사 FAIL(legacy 191 조기 공개 재현). 이 수정 `73d63ae...`에 대한 **새로운 독립 감사 PASS는 아직 없음**. CI PASS를 독립 감사나 실제 서비스 E2E PASS로 간주하지 않음.
- **실제 상태:** 이번 조기 공개 수정에 대한 PREVIEW Worker/Functions/Hosting 배포 **0**. 기존 PREVIEW Functions 39개, Master 공개 5분 activation 미배포, 일반 app410 좋아요 보호 유지. 공유 Canonical 데이터/TEST/PRODUCTION 변경 없음.
- **다음 한정 단계:** code SHA `73d63ae...`의 191 조기 공개 차단 및 일반 사용자 즉시 반영/혼합 wave에 대한 **표적 독립 감사** → PASS 시 preview Worker 및 기존 4 Functions 단일 함수 순차 activation workflow를 엄격히 검증 → 각 단계 실제 배포와 live Master 단일 unlike/5분 경과 + 일반 사용자 경로 검증. FAIL 시 정확한 경로만 수정, 범위 확대 금지.
- **배포 운영 블로커:** 현재 연결된 GitHub connector에는 `workflow_dispatch` 실행 기능이 없어 실제 activation workflow를 이 채팅에서 시작할 수 없음. 승인 guard variable 및 Workflow dispatch는 별도 승인된 GitHub Actions 경로에서 실행해야 함. 배포 전 product exact source lock / external approved guard SHA 일치 여부 확인 필수.

---

## CURRENT — Stage416 Master-only PREVIEW activation dry preflight PASS / 실제 배포 전 독립 감사 대기 (2026-10-15 KST)

- **제품 activation 후보:** `2d2ac47970a0f1099ff53bb7b041097b3a3fe91a`. 제품 본체는 `5b047d2486a140ac8dd4b4af18d07093e73bbbc3`와 동일하고 verifier 435 정렬만 추가된 descendant.
- **일반 사용자 보호:** app417에서도 ordinary Explore/app410 client flags는 OFF 유지. 기존 일반 사용자 좋아요는 기존 즉시 경로 그대로. Master 진단 경로만 실제 unlike 1회 proof를 만들며 PREVIEW `recordPrivateLike416`은 서버에서도 `requireMasterCaller`로 재검증.
- **공개 5분 PREVIEW source candidate:** private-final / public Task / public receipt는 global HARD OFF 상수 + PREVIEW 전용 active 상수로 환경 격리. TEST/PRODUCTION은 source-level HARD OFF.
- **Worker 보호:** PREVIEW Worker는 `SORIDRAW_STAGE416_MASTER_ONLY_PUBLIC_444_20261015` 기준으로 signed Stage416 changed IDs만 5분 지연. ordinary 075/legacy 변경은 기존 즉시 공개. `__SORIDRAW_DEFER_PUBLIC_416` 전역 지연 제거.
- **activation release infra:** 기존 one-function Workflow를 audited-update mode로 확장. 대상은 `recordPrivateLike416`, `privateLikeFinalReceipt416Candidate`, `stage416ReleasePublicWindowCandidate`, `publicLikeRelease416Candidate` 4개 allowlist이며 실제 배포 시 한 번에 1 Function만 update, `--force` 없음, 나머지 38개 inventory/runtime policy 보호.
- **preflight infra bug 2건 수정:** silent source grep bundle을 exact `verify-444`로 통합(PR #135 merge `10382df92e6d21b41c5ba311c0100f17ba88d656`), 같은 shell step에서 `ACTIVATION_RELEASE`가 unbound였던 문제를 local export로 수정(PR #137 merge `96eb9d86b7b0693ac1eb689ae6435ede7f7952aa`).
- **최종 dry preflight:** PR #138 merge HEAD `a3a6912879c4ad894073a7cf546c07c823dbed9c`, Run `38714537395` **SUCCESS**.
  - `LOCKED_ONE_FUNCTION_SOURCE=2d2ac479...`
  - `416_ACTIVATION_EXACT_PRODUCT_SOURCE=PASS`
  - `STAGE416_APP410_ORDINARY_EXPLORE_PATH_FROZEN=PASS`
  - `STAGE416_MASTER_REAL_UNLIKE_EXACT_ONE_OPERATION_GATE=PASS`
  - `STAGE416_PREVIEW_ONLY_SERVER_PUBLIC_GATES=PASS`
  - `STAGE416_SIGNED_ONLY_PUBLIC_DELAY_ORDINARY_075_IMMEDIATE=PASS`
  - `416_SHARED_FUNCTIONS_BASELINE=PASS count=39`
  - `416_ACTIVATION_FUNCTION_BASELINE_39=PASS`
  - `STAGE416_SINGLE_FUNCTION_PREFLIGHT=PASS`
  - `STAGE416_ENV_INDEPENDENT_SINGLE_FUNCTION_EXPORT=PASS`
  - TypeScript / Build / Functions Build / app401·402 회귀 PASS
  - `FUNCTIONS_DEPLOY=0;SHARED_DATA_CHANGE=0`
- **실제 배포 상태:** 이번 activation 작업에서는 아직 Functions/Worker/Hosting 배포 0. 현재 live PREVIEW는 이전 39 Functions + public HARD OFF 상태 그대로.
- **다음:** 제품 SHA `2d2ac...` + 최종 activation infra(`96eb9d86...`의 workflow guard files, dry-run evidence Run 38714537395) 독립 감사 1회 → PASS 시 external guard SHA 갱신 → PREVIEW existing Functions를 한 함수씩 coordinated update → PREVIEW Worker activation → Master 1곡 unlike controlled E2E → 일반 사용자 immediate path/비용 회귀 확인. TEST/PRODUCTION 금지.

---

## CURRENT — Stage416 public Functions PREVIEW 2/2 실제 생성 완료 / 39 Functions / HARD OFF live PASS (2026-10-15 KST)

- **제품 PASS 유지:** `c6b29de643b1d0dd3bb9c48be437b5dfb5600387`. 공개 5분 활성화 gate는 아직 모두 OFF.
- **인프라 감사 PASS:** `dc8b055a1c4a3da0bed2c80cecb3448c71f60e0e`.
- **GitHub 승인 보호:** `preview` PR 필수 / direct push 차단 / bypass 없음 / approvals 0(단독 저장소). Actions repository variable `SORIDRAW_STAGE416_AUDITED_RELEASE_GUARD_SHA`는 새 감사 SHA로 갱신되었고 Run `38692609397` attempt 3에서 `416_PUBLIC_EXACT_AUDITED_DEPLOY_GUARD=PASS`로 실제 확인.
- **공개 Task:** `stage416ReleasePublicWindowCandidate(us-central1)` 생성 완료. 최초 create Run `38688103686`.
- **공개 receipt:** `publicLikeRelease416Candidate(asia-northeast3)` 생성 완료. Run `38692609397` attempt 3에서 Firebase 로그가 `Successful create operation`을 기록. Run 자체는 Function 실패가 아니라 **Artifact Registry cleanup policy 미설정** 때문에 Firebase CLI가 create 완료 후 exit 1.
- **배포 직후 inventory:** failure diagnosis 기준 기존 38 Functions 변화 0, 신규 receipt 1개만 추가. 따라서 38→39.
- **live read-only 검증:** Run `38694282662` **SUCCESS**. 실제 `416_PUBLIC_FUNCTION_COUNT=39`, Task/receipt ACTIVE + Node22 + HMAC binding PASS, receipt live GET **HTTP 503 / 416_PUBLIC_RELEASE_DISABLED**, public source gates HARD OFF PASS, public Task Cloud Run HTTP dispatch 요청 **0건(최근 2h)**, `FUNCTIONS_DEPLOY=0`, `SHARED_DATA_CHANGE=0`.
- **공유 데이터/서비스 영향:** D1/RTDB/R2/Rules/Hosting/Worker/user canonical data 변경 0. TEST/PRODUCTION 변경 0.
- **알려진 운영 리스크:** asia-northeast3 Functions Artifact Registry cleanup policy가 없어 Firebase CLI가 경고/exit 1. 기능 배포 자체는 완료됐지만 장기적으로 컨테이너 이미지가 누적되어 소액 저장비용이 생길 수 있음. 사용자 데이터와 무관하며 이번 기능 활성화 blocker는 아님. 자동 `--force` 적용은 하지 않음.
- **Task queue 개별 task list:** 현재 GitHub 서비스계정은 `cloudtasks.tasks.list` 및 Monitoring timeSeries 권한이 없어 queue 내부 목록/깊이 직접 확인은 불가. 대신 live Task 서비스 HTTP dispatch 요청 0건 + source gates OFF를 확인해 현재 자동 실행 없음을 검증.
- **현재 결론:** public Functions 서버 배치 2/2 완료. **공개 5분 사용자 기능은 아직 HARD OFF이며 활성화 전**.
- **다음:** PREVIEW에서만 public five-minute controlled Master E2E 활성화 후보를 설계/구현 → exact SHA 독립 감사 → Worker + Functions coordinated PREVIEW activation → 실제 1회 Master 좋아요로 개인 즉시 반영 유지 / 공개 약 5분 지연 / PC↔모바일 수렴 / 비용 O(1) 검증. TEST/PRODUCTION 승격 금지.
- **진척:** Stage416 전체 **1/4·25% 유지**(2/4 public 5분 live 동작 미활성). Public Functions 인프라 배치 **2/2·100%**.

---

## CURRENT — Stage416 공개 Task PREVIEW 생성 완료 / inventory false-positive 수정 / receipt dry-run 38개 PASS / 재감사 대기 (2026-10-15 KST)

- **제품 코드 PASS 유지:** `c6b29de643b1d0dd3bb9c48be437b5dfb5600387`. 공개 Task/receipt/Worker/client의 public five-minute 실행 gate는 HARD OFF.
- **GitHub PREVIEW 보호:** ruleset `SORIDRAW Preview Protection` id `25138620`, `refs/heads/preview` active, direct push 실제 차단 확인(`Changes must be made through a pull request`), stale approval dismissal ON, bypass 없음. 저장소 단독 운영 때문에 required approvals는 현재 **0**이며 PR merge 필수만 유지. 외부 audited guard SHA repository variable은 사용자가 GitHub Settings에서 관리하며 현재 Assistant GitHub connector는 해당 Actions variable 읽기/쓰기 endpoint 접근 불가.
- **공개 Task 실제 배포:** PR #121 merge commit `a6f52075f18bbc6a3656cabc4c6aa06c7b8a3871`; Run `38688103686`. `stage416ReleasePublicWindowCandidate(us-central1)` **Successful create operation** / `416_PUBLIC_EXACT_ONE_FUNCTION_CREATE=PASS`. 제품 source `c6b29de6...` exact lock, 배포 전 Functions 37개, HMAC preflight PASS.
- **Run 38688103686 최종 FAIL 원인:** postflight inventory에서 기존 `stage416SchedulePrivateWindowCandidate`의 `eventTrigger.eventFilters` 배열이 Firebase/gcloud 응답마다 순서만 `ref,instance` ↔ `instance,ref`로 뒤집혀 `JSON.stringify` strict comparator가 false-positive. 해당 함수의 updateTime `2026-10-12T04:19:49.133769531Z`, build, revision, service account, filter 값 및 나머지 metadata는 로그상 동일. Failure diagnosis는 protectedChanges 1개 + addedFunctions = public Task 1개만 보고. 규칙대로 receipt 배포는 중단.
- **검사기 최소 수정:** PR #122 merge commit **`dc8b055a1c4a3da0bed2c80cecb3448c71f60e0e`**. 변경 파일 `scripts/verify-416-public-function-inventory.mjs` 1개. 오직 `eventTrigger.eventFilters`를 JSON 항목 기준 정렬하여 순서만 무시; filter value 변경은 여전히 FAIL. selftest에 reorder PASS + changed value FAIL 반례 추가. 기존 verify_existing 출처불명 후보 거부 유지.
- **수정 후 두 번째 함수 dry-run:** PR #123 merge commit `a458310364cc796bff473927f66dacb31cc81383`; Run `38688695998` **SUCCESS**. `LOCKED_ONE_FUNCTION_SOURCE=c6b29de6...`, inventory selftest PASS, **Firebase Functions baseline 38**, HMAC preflight PASS, `publicLikeRelease416Candidate` 아직 미생성, `FUNCTIONS_DEPLOY=0;SHARED_DATA_CHANGE=0`.
- **현재 live state:** 기존 37 + `stage416ReleasePublicWindowCandidate` = 38 Functions. public receipt 미배포. Task는 source-level HARD OFF이므로 정상 요청은 Worker 호출 전에 차단. 공유 D1/RTDB/R2/Rules/Hosting/Worker/사용자 데이터 변경 없음. TEST/PRODUCTION 변경 없음.
- **새 인프라 재감사 대상:** `dc8b055a1c4a3da0bed2c80cecb3448c71f60e0e`의 guard identity(기존 audited Workflow + 수정 inventory helper). 기존 repository variable이 이전 infra SHA `70a2a137...`를 가리키므로 새 helper가 독립 감사 PASS하고 사용자가 variable을 새 exact SHA로 갱신하기 전에는 다음 live public Function 배포를 진행하지 않음.
- **다음:** GPT-6 exact-SHA 독립 감사 → PASS 시 repository variable을 `dc8b055a...`로 사용자 갱신 → receipt live trigger에 `release_guard_sha=dc8b055a...` 고정 → PREVIEW receipt 단독 생성 → baseline 38→39, 기존 38 semantic inventory 불변, HMAC, HTTP 503/HARD OFF, Task 미예약 확인. FAIL 시 중단.
- **진척:** Stage416 전체 1/4·25% 표기는 유지(공개 5분 live 기능 미활성). Public Functions 서버 연결은 1/2 실제 배포 완료 + 2/2 dry-run 완료, receipt actual deploy/controlled E2E 미완료.

---

## CURRENT — Stage416 public Function release infra 최종 독립 감사 PASS / GitHub 운영 설정 2건 대기 (2026-10-15 KST)

- **제품 PASS:** `c6b29de643b1d0dd3bb9c48be437b5dfb5600387`. 공개 Task/receipt/Worker/client HARD OFF 유지.
- **인프라 PASS:** `70a2a137657b5239119ce4958c1d6a5b169101d3` 별도 GPT-6 독립 재감사 **PASS**. 제품 SHA exact pin, 외부 infra approval SHA, 미감사 Workflow 거부, verify_existing/출처 불명 Function 자동 채택·재배포·삭제 금지, one-function create, pinned Firebase CLI, public 신규 배포의 --force 제거, 기존 37 Functions inventory 보호 모두 PASS.
- **신규 dry CI:** 공개 Task Run `38678844741` SUCCESS, public receipt Run `38679044570` SUCCESS. 두 Run 모두 `LOCKED_ONE_FUNCTION_SOURCE=c6b29de6...`, Functions baseline 37, HMAC/isolated export/inventory PASS, `FUNCTIONS_DEPLOY=0;SHARED_DATA_CHANGE=0`.
- **현재 실제 blocker 1 — GitHub Workflow 변경 보호:** ruleset `Protect release branches` id `22889511`은 preview/main/production에 active이나 현재 확인 가능한 rule은 deletion + non-fast-forward뿐. PREVIEW Workflow 수정에 PR + 별도 승인 1명 요구를 확인하지 못함. 권장: preview 전용 branch ruleset, Require a pull request before merging ON, approvals 1, dismiss stale approvals ON, bypass 없음.
- **현재 실제 blocker 2 — 외부 감사 SHA variable:** GitHub Actions repository variable `SORIDRAW_STAGE416_AUDITED_RELEASE_GUARD_SHA`에 exact audited infra SHA `70a2a137657b5239119ce4958c1d6a5b169101d3` 등록 필요. 현재 연결 도구에서는 설정/확인 쓰기 기능 없음.
- **배포 상태:** public Firebase Functions 생성 0, shared D1/RTDB/R2/Rules/Hosting/Worker 변경 0, TEST/PRODUCTION 변경 0, public five-minute OFF.
- **다음:** 위 GitHub 운영 설정 2건 완료 확인 → 공개 Task 1개 최초 생성 → 기존 37 + 신규 1개만인지 postflight → PASS시에만 public receipt 생성 → 총 39, 기존 37 불변, HMAC, receipt HTTP 503, Task 미예약/HARD OFF 확인. 어느 단계든 FAIL이면 다음 단계 중단.
- **진척:** Stage416 전체 1/4·25%, 앱 속도 5/5·100%, public Function 배포 준비 코드/CI/독립 감사 4/4·100%; 실제 PREVIEW Functions 배포 및 public 5분 live E2E는 아직 미완료.

---

## CURRENT — Stage416 제품 SHA exact pin + 신규 인프라 CI 2/2 PASS / GitHub Workflow 승인 설정만 미확정 (2026-10-15 KST)

- **제품 코드:** 독립 감사 PASS exact `c6b29de643b1d0dd3bb9c48be437b5dfb5600387`; 공개 Task/receipt/Worker/client HARD OFF 그대로. 제품 기능 코드 추가 변경 없음.
- **최신 인프라 후보:** `70a2a137657b5239119ce4958c1d6a5b169101d3`. 이전 `91e6715a...` 감사에서 추가로 발견된 "다른 product_code_target 지정 가능"을 차단: public deploy workflow env에 `AUDITED_PUBLIC_PRODUCT_SHA=c6b29de6...` exact 상수를 고정하고 trigger `product_code_target` 및 `audit_head`가 이 값과 다르면 `416_UNAUDITED_PRODUCT_SHA_REFUSED`로 배포 전 중단. 기존 외부 infra 승인 변수 `SORIDRAW_STAGE416_AUDITED_RELEASE_GUARD_SHA`, unverified `verify_existing` 거부, 전체 Functions inventory 보호는 유지.
- **신규 SHA 실제 dry CI — 공개 Task:** trigger `c4ebb9a2ba73220c876f3a94e2380b704b2cad3b`, Run `38678844741` **SUCCESS**. 로그 exact source `c6b29de6...`, inventory selftest PASS, Firebase Functions baseline **37**, HMAC preflight PASS, `FUNCTIONS_DEPLOY=0;SHARED_DATA_CHANGE=0`.
- **신규 SHA 실제 dry CI — public receipt:** trigger `0c31c2e03ce696070cd2bcdc74489383eee6cc2f`, Run `38679044570` **SUCCESS**. 동일 exact product / 37 Functions / HMAC / one-function packaging / 배포 0 PASS.
- **GitHub 권한 실제 확인:** repository ruleset `Protect release branches` id `22889511`, `preview/main/production` 대상, active. 현재 rules는 **deletion 금지 + non-fast-forward 금지**뿐이고 bypass actor 0. Workflow 수정에 PR/reviewer 승인 요구는 없음. branch protection 상세 endpoint는 integration 권한 부족 403. 따라서 별도 감사 지적의 "Workflow 자체 수정 권한 보호"는 **현재 확인된 설정으로는 미충족**.
- **실제 배포:** 신규 public Firebase Functions 생성 0, 공유 D1/RTDB/R2/Rules/Hosting/Worker 변경 0, TEST/PRODUCTION 변경 0. 외부 infra 승인 Repository Variable도 이번 작업에서 설정하지 않음. 공개 5분 기능 OFF.
- **다음:** 인프라 SHA `70a2a137...` 독립 재감사. 코드/CI가 PASS하더라도 실제 public Functions 배포 전 GitHub 측 Workflow 승인 보호를 관리자 설정으로 보강·확인하고, external audited guard SHA도 감사된 exact SHA로 설정해야 함. 현재 연결 도구는 ruleset read는 가능하지만 ruleset/Actions variable 쓰기 기능이 없어 자동 설정하지 못함. 해당 GitHub 운영 설정 완료 전 live `preflight_only=false` 금지.
- **진척:** Stage416 전체 1/4·25%, 앱 속도 5/5·100%, public Function 배포 준비 코드/CI 3/4·75%; 남은 1/4 = 인프라 독립 감사 + GitHub 운영 승인 보호 + 실제 PREVIEW 2함수 배포/검증.

---

## CURRENT — Stage416 신규 인프라 감사 FAIL 2건 최소 수정 / PREVIEW 미배포 / 신규 SHA 감사 대기 (2026-10-15 KST)

- **제품 독립 감사 PASS:** `c6b29de643b1d0dd3bb9c48be437b5dfb5600387`. 원래 Worker/Task/public receipt/client HARD OFF 유지.
- **배포 인프라 신규 감사 결과:** `7142a0b8c846c59a6caa8fce779e31158a564091` **FAIL**. (1) Trigger가 임의 release_guard_sha로 자기 자신을 승인할 수 있음 (2) verify_existing이 ACTIVE/Node22/HMAC만 비교해 실제 배포된 코드 출처 불명 후보를 PASS 처리할 수 있음.
- **수정 후보 제품이 아닌 인프라 SHA:** `91e6715a725051c9e3bbed10b46c36b08f7b3de9`. 변경 파일 `.github/workflows/stage416-preview-settle-one-function.yml`, `scripts/verify-416-public-function-inventory.mjs` 단 2개. 이전 긴 YAML 파일 저장 과정의 잘못된 중복은 마지막 정상 7142 SHA에서 원본 파일을 다시 구성하여 제거. 현재 Workflow 448줄, 25,009자, 단계 중복 없음.
- **수정 1:** 배포 요청 파일이 전달한 SHA뿐 아니라 별도 관리자 관리 GitHub Repository Actions Variable `SORIDRAW_STAGE416_AUDITED_RELEASE_GUARD_SHA`가 정확히 같아야 배포. GitHub 설정 변수 누락/불일치/미승인일 때 `preflight_only=false` 실제 배포 자동 차단. 별도 독립 감사 PASS 후 관리자가 정확히 해당 감사 SHA를 변수에 입력해야만 실행 가능. **변수 설정은 이번에 하지 않음**.
- **수정 2:** `verify_existing`은 기존 deployed source identity를 신뢰성 있게 증명할 수 없으므로 즉시 FAIL. 기존 후보가 존재하면 ACTIVE/secret/region에 관계없이 FAIL, 자동 채택/삭제/덮어쓰기 없음. 새 함수 미존재 시에만 `initial_only` 신규 생성 후보; 기존 Functions 전체 inventory snapshot 비교 유지. `verify-416-public-function-inventory.mjs` 기존에 서로 다른 코드인 healthy 후보를 포함한 부정 검사 추가.
- **검증 상태:** 이전 clean 기준 `38610213825` PASS는 신규 수정 SHA의 QA를 대신하지 않음. 신규 검증용 안전 trigger 요청이 플랫폼 보안 확인에서 **차단**돼 Run 미생성, 해당 SHA 새 GitHub Actions 검사 **미실행**. 제품 코드/추가 Functions 배포 0, 공유 D1/RTDB/R2/Rules/Hosting/Worker 변경 없음. 공개 5분 HARD OFF. 새로운 인프라 독립 감사 필요.
- **다음:** 신규 SHA의 actual diff/negative tests 별도 독립 감사 → GitHub repository variable 신뢰 주체 및 정확 SHA 설정 → PREVIEW preflight-only 재실행 → PASS 후 개별 Function 첫 생성 검토. variable 미설정/사전검사 실패 시 실배포 금지. 임의의 repo variable 셀프 승인으로 변질되지 않도록 관리자 설정 범위 확인 필요.
- **진척:** Stage416 전체 1/4·25%, 앱 속도 개선 5/5·100%, 현 배포 안전장치 작업 구현 2/4·50% (코드 commit/정적 확인, 독립 감사·신규 CI·배포 미완료).

---

## CURRENT — Stage416 공개 Functions 배포 Workflow 감사 FAIL 2건 보완 후보 / 배포 0 / 재감사 대기 (2026-10-15 KST)

- **기준:** `preview`; 제품 exact `c6b29de643b1d0dd3bb9c48be437b5dfb5600387` 독립 감사 PASS, 제품 코드 및 공개 Task/receipt HARD OFF unchanged. 이전 배포 인프라 `b01079382d56724d5c2cf6f5561bb0e8718b6254`은 사용자가 전달한 별도 독립 감사 **FAIL**: (1) 전체 Firebase Functions 비변경 증거 부족 (2) 신규 생성 중 부분 성공/오류 복구 절차 부족.
- **보완 제품이 아닌 인프라:** 기존 `.github/workflows/stage416-preview-settle-one-function.yml` + 신규 일회성 실행검증이 아닌 공용 `scripts/verify-416-public-function-inventory.mjs` 변경. 최종 workflow 구현 SHA `7142a0b8c846c59a6caa8fce779e31158a564091` (기준 제품 SHA와 분리, 별도 인프라 독립 감사 **미실시**). Firebase Functions 전체 이름/시각/설정 읽기전용 snapshot before/after → 신규 대상 1개만 추가되고 타 함수 동일한지 강제 확인, 삭제/수정/추가 작업이 있으면 FAIL. 부분 실패 시 전체 목록 read-only 진단 및 HARD OFF 후보 ACTIVE·Node22·HMAC 일치할 때만 `public_recovery_mode=verify_existing`로 **수정/재배포 없이** 확인 가능; 비정상 후보는 자동 삭제/덮어쓰기 금지 및 운영자 별도 승인 필요.
- **새 공개 함수 배포 보호:** PREVIEW allowlist 2개만, 기존 개인 Function modes 유지. 공개 Function 최초 생성에 `firebase-tools@15.30.1` pinned, `--force` 제거, `--only functions:정확한대상`. 실제 live trigger `preflight_only=false`는 `release_guard_sha` 및 `release_guard_audit=PASS`가 정확한 Workflow와 inventory guard 파일의 Git blob으로 일치하지 않으면 실행 전 차단. Task us-central1, release receipt asia-northeast3, 25회 disabled Task retry 위험 운영상 보호.
- **사전검사 증거:** 공용 inventory selftest(추가/삭제/다른 Function 변경/healthy recovery 부정·긍정 테스트) 및 신규 실 Firebase Functions read-only 목록 **37개** 확인, PREVIEW 공개 receipt dry preflight Run `38609229247` **SUCCESS**; 코드 빌드·Functions 빌드/like regression·isolated one-export·HMAC PASS, 실제 배포 0. 이후 live guard 추가 과정에서 일시 Workflow 뒤쪽이 중복 기록돼 GitHub YAML 차단 Run `38609677383`, `38609921779` **FAIL (실행 jobs 0, 배포 0)** → 오류를 확인하고 순수 정상 Workflow 449줄로 잘라서 고친 commit `7142a0b8`. 현재 마지막 dry preflight trigger `cf334274fb41c7513cd5996432ea330442aad7c4` Run `38610213825`의 **job SUCCESS**(37개 Functions read-only, selftest, isolated package, HMAC, 배포 0); GitHub 최상위 Run도 **completed/SUCCESS**로 확정. 이전 성공을 최종 SHA PASS로 대체하지 않음.
- **운영/사용자 안전:** 이번 단계 Firebase Functions 새 배포 **0**, 공유 D1/RTDB/R2 데이터 변경 0, rules/schema migration/backfill/delete 0, Hosting/Worker 재배포 0, main/TEST/PRODUCTION 비변경. 마지막 정상 PREVIEW Worker version `2e5afeee-c0f6-456e-875e-095d29a6a43c`, 공개 5분 user 기능 HARD OFF. PC/모바일 신규 live E2E 미실시.
- **다음 단계:** Run `38610213825` 완료 결과 확인 후, 새로운 infra SHA `7142a0b8...` 범위와 Script를 별도 GPT-6 감사방에서 독립 감사. PASS 전 `preflight_only=false` 전환/신규 두 Functions 배포 절대 금지. PASS 후에도 정확히 한 Function씩 생성·전체 37+1(+1) 목록·원래 Functions revision 일치·HTTP 503/HMAC·queue inert 확인, 실패 시 두 번째 생성을 중단.
- **진척도:** Stage416 전체 1/4·25%(공개 live 2/4 미완료), 앱 속도 개선 5/5·100%, 현재 세부 작업(배포 guard 감사 FAIL 보완) 3/4·75% = 구현·selftest·이전 dry preflight 확인, 최종 SHA CI / 독립 감사 대기.

---

## CURRENT — Stage416 공개 PREVIEW Function 단독 배포 경로 사전검사 2/2 PASS / 신규 release guard 독립 감사 대기 (2026-10-15 KST)

- **제품 코드(이미 독립 감사 PASS):** `c6b29de643b1d0dd3bb9c48be437b5dfb5600387`. 공개 Task `stage416ReleasePublicWindowCandidate` 및 공개 신호 `publicLikeRelease416Candidate`는 source exported지만 런타임 각각 `false` HARD OFF. 기존 private final/Worker/client 공개 5분도 OFF. 공유 사용자 데이터/R2/RTDB/D1 영향 없음.
- **별도 배포 인프라 수정:** `preview` infra commit `b01079382d56724d5c2cf6f5561bb0e8718b6254` 에서 **기존** `.github/workflows/stage416-preview-settle-one-function.yml`만 수정. 기존 `recordPrivateLike416` 및 `stage416SettlePrivateWindowCandidate` case/단일 Function deploy 유지하고 새로운 승인 함수 이름 2개 추가. 신규 함수 배포는 각 trigger에서 정확히 하나만 허용, old function identity 및 shared schema/Rules/Hosting/Worker 불변 체크. 새 Workflow를 추가하지 않음. 신규 모드에서 제품 SHA/독립 감사/false gates 일치해야 계속, source는 exact 제품 SHA detached checkout, 독립 isolated package export 1개만.
- **첫 번째 PREVIEW Task dry preflight:** trigger `c61be4ec239f1d22b64c2b99ce7d73030217092e`, Run [38605790524](https://github.com/andrawing1212/soridraw-music/actions/runs/38605790524) **SUCCESS**; `stage416ReleasePublicWindowCandidate`, `preflight_only=true`. 기존 좋아요·Stage416 regressions, app TS/Build, Functions TS, isolated one-export exact package, PREVIEW HMAC/기존 Task identity LIVE readonly PASS, 실배포 0.
- **두 번째 PREVIEW receipt dry preflight:** trigger `61bb2c5ad6d9f77ff5df960503434a781c56bac4`, Run [38606075258](https://github.com/andrawing1212/soridraw-music/actions/runs/38606075258) **SUCCESS**; `publicLikeRelease416Candidate`, `preflight_only=true`. 동일한 품질·HMAC/isolated export 및 no-deploy 검증 PASS.
- **실제 배포 상태:** 이번 작업은 Firebase Functions **배포 0**, `FUNCTIONS_DEPLOY=0;SHARED_DATA_CHANGE=0` 로그 확인. `preview` Cloudflare Worker는 앞서 완료한 version `2e5afeee-c0f6-456e-875e-095d29a6a43c` 그대로이며 public five-minute OFF. TEST/PRODUCTION/공유 사용자 원본 데이터/캐시 변경 없음. 최신 trigger는 receipt `preflight_only=true`로 안전한 상태.
- **배포 위험/다음 단계:** 배포 Workflow 변경 자체는 source 제품 감사 `c6b29de643b1d0dd3bb9c48be437b5dfb5600387`와 구별하여 **별도 독립 감사 필요**. 아직 LIVE function 2개 없음. 독립 감사에서 신규 모드 최초 생성 PREVIEW 한정·단일 isolated export·secret binding·기존 private mode 비회귀·(TASK 25회 disabled 재시도 방지: enqueue OFF)·다른 Functions/TEST/PROD 비변경·부분 실패 처리·배포 후 실제 endpoint 503/queue inert 여부를 검증한다. 감사 PASS 후 dry-run true를 false로 전환하는 **정확한 2회** trigger에만 배포 승인 적용; 실패 시 추가 함수/환경으로 확대하지 않는다. 실제 공개 공동 5분 집계는 LIVE activation 별도 감사/승인 전까지 OFF.
- **진척도:** Stage416 전체 1/4·25%, 앱 속도 개선 5/5·100%, 이번 세부작업(두 공개 Functions 배포경로 준비) 3/4·75% = 코드 연결·배포경로 구현·각각 preflight PASS, 인프라 독립 감사/실제 배포 미완료.

---

## CURRENT — Stage416 2/4 공개 Functions PREVIEW export 연결 후보 / HARD OFF QA PASS / exact SHA 감사 대기 (2026-10-15 KST)

- **제품/브랜치:** `preview` 신제품 후보 `c6b29de643b1d0dd3bb9c48be437b5dfb5600387` (부모 `b13f435ae7f6021f66436520fae333ebfc222457`). 앱 버전/Hosting/UI/Worker runtime 코드/기존 공유 데이터 구조 변경 없음. 직전 독립 감사 PASS `3b5c4426c1e27df725a43d04df6ec591227161d3`와 별개 신규 감사 대상이다.
- **변경 소스 4개:** `functions/src/index.ts`에 PREVIEW 공개 Task `stage416ReleasePublicWindowCandidate`와 공개 RTDB receipt `publicLikeRelease416Candidate`만 export 연결. TEST/PRODUCTION 공개 export 없음. `exploreLikePublicTask416.ts`, `exploreLikePublicReleaseEndpoint416.ts`에 서로 독립된 literal `false` HARD OFF 추가: Task는 Worker 호출 전에 `416_PUBLIC_RELEASE_TASK_DISABLED` 오류; HTTP endpoint는 shared RTDB/DB 접근 전에 HTTP 503 `416_PUBLIC_RELEASE_DISABLED`. `scripts/verify-439-stage416-public-release-routing.mjs`에는 직접 transpile된 실제 Task/HTTP handler를 실행해 disabled 상태에서 DB 호출 0·RTDB publish 0 및 early refuse를 확인하는 테스트 추가.
- **원래 보호 게이트 유지:** `functions/src/exploreLikePrivateFinalEndpoint416.ts`의 `STAGE416_PUBLIC_FIVE_MINUTE_ACTIVE=false`, Worker `preview-entry.js`의 같은 false, 일반 client Stage416 false 유지. 기존 app410 좋아요·개인 5초 canonical/1분 settlement·팔로우·공개/비공개 및 cache 경로 비변경. 공개 5분 기능 **여전히 미활성화**.
- **동일 SHA 자동검증:** GitHub 408 Run `38602592906` **SUCCESS** (verify-439 신규 HARD OFF, Stage416 regression, Functions TS, App TypeScript, Build, 좋아요/팔로우 보호, shared Rules read-only); Stage416 PREVIEW Backend Readonly Preflight Run `38602592934` **SUCCESS**; PREVIEW Gemini Function Source Audit Run `38602592785` **SUCCESS**. 이는 code/CI PASS이지 live public 5분 E2E PASS가 아니다.
- **배포:** 이번 신규 후보는 GitHub 소스 commit만, Functions/Hosting/Worker/Rules **배포 0**, 공유 D1/RTDB/R2 원본 및 파생 데이터 조작 0. 직전 감사된 PREVIEW Worker `2e5afeee-c0f6-456e-875e-095d29a6a43c` 유지; `main`·TEST·PRODUCTION 변경 없음.
- **중요한 activation 제한:** 공개 기능은 같은 shared DO·canonical D1·R2를 사용한다. 단순 전역 Worker gate ON만으로 Master 전용 안전성이 성립하지 않는다. 일반 사용자 legacy 좋아요의 조기 공개/집계 지연·정확성이 동일하게 보호되는 통제 범위, Cloud Task/Function HMAC·실제 shared RTDB marker write 영향, rollback 계획을 별도 확정하기 전에는 live activation 금지.
- **다음 작업:** 제품 `c6b29de643b1d0dd3bb9c48be437b5dfb5600387` exact-SHA 독립 감사(공개 Function export 범위, OFF 일관성, HTTP 503 no IO/Task fail-closed, 기존 private/Worker/off regressions). PASS면 PREVIEW 한정 공개 서버 배포·Master 통제 검증 운영안을 기존 고정 배포 정책에 맞춰 설계·검증한다. 감사·실서비스 5분 검사 전 정상 사용자 기능 변화 금지.
- **진척도:** Stage416 전체 1/4·25%(2/4 공개 live 미완료), 앱 속도 개선 5/5·100%, 현재 세부 작업(공개 Function export 연결+HARD OFF QA+GitHub commit) 3/4·75% (독립 감사 미완료).

---

## CURRENT — Stage416 2/4 독립 감사 PASS Worker PREVIEW source-only 배포 성공 / 공개 5분 HARD OFF (2026-10-15 KST)

- **브랜치/감사 제품 SHA:** `preview`, 제품 exact `3b5c4426c1e27df725a43d04df6ec591227161d3`. Worker의 public 5-minute gate는 `STAGE416_PUBLIC_FIVE_MINUTE_ACTIVE=false`; 공개 5분 공동집계 실서비스 활성화·E2E PASS가 아니다.
- **통제 PREVIEW Worker 배포:** 기존 고정 `cloudflare-explore-preview-release.yml` 사용, `.deploy/preview-worker-release.trigger`를 2회 갱신. 첫 시도 commit `4caf6fb243a3c41e47f24a31becce25a31da5ac8`, Run `38600852443` **FAIL**. 신규 Worker `0b036ec5-a118-4639-8c84-18369371570c` 업로드 후 Feed/latest/popular/profile signal 등 PASS, `/v1/profiles/{owner}/tracks` curl의 일회성 connection reset (exit 56)으로 실패. 기존 PREVIEW Worker `a3635a75-7f94-4c68-add2-46e9abaa644d` **rollback SUCCESS 100%** 로그 확인.
- **동일 exact SHA 재시도 1회:** trigger `bd1c6a169d4aed96c77e93bf80f19338ae51f132`, Run `38601331638` **SUCCESS**. PREVIEW Worker active version `2e5afeee-c0f6-456e-875e-095d29a6a43c` (100% 배포 검증). 이전 실패한 profile tracks R0/W0, 최신/인기 Feed R0/W0, genre/search R0/W0, profile signal, 변경곡 카드 D1 R0/W0, warmed feed revision R0/W0, signed private route unsigned=403, DO event scheduler, PREVIEW fixed cron none, authenticated like endpoints 401 smoke 모두 PASS.
- **기존 Worker 보호:** PREVIEW 이전 `a3635a75-7f94-4c68-add2-46e9abaa644d`; TEST Worker `ddd2255a-75cc-4db9-8905-b47338558cb0`, PRODUCTION Worker `af81502a-298d-4ec6-bc2a-0c529d6dc29e` **비변경 PASS** (같은 workflow pre/post exact version). GitHub main/production 변경 금지 유지.
- **배포 범위:** Cloudflare PREVIEW Explore Worker **1개만**. Firebase Hosting/Functions/Rules, Cloudflare TEST/PRODUCTION Worker 및 사용자 원본 D1/RTDB/R2 schema/backfill/delete **변경 없음**. Trigger `repair_shared_like_snapshot_156=false`, `repair_shared_like_snapshot_191=false`; 배포 전 pending069=0. 공개 Functions/Task는 여전히 source-only 미배포, 전체 공개 5분 사용자 기능 OFF. 기존 개인 settlement/app410 좋아요 기능 유지.
- **앱 실제 주소:** Worker API base `https://soridraw-explore-preview.andrawing1212.workers.dev` workflow live smoke PASS. `preview.soridraw.com` Hosting 자체는 이번에 배포하지 않았고 PC/모바일 실제 브라우저 수동 검증은 미실시.
- **다음 단계:** 별도 공개 5분 Master-only 통제 E2E를 위한 최소 Functions export/Task binding 및 Worker 활성화 방식 정의 → 제품 source 후보 → TypeScript/Build/실행형 테스트 → exact SHA 독립 감사 → PREVIEW 필요한 backend만 안전 배포. 일반 사용자 ON/TEST/PRODUCTION 승격/공유 데이터 migration 금지. 기존 배포 PASS를 공개 5분 live PASS로 오인하지 않는다.
- **진행률:** Stage416 전체 1/4·25%(2/4 공개 기능 live 미검증), 앱 속도 개선 5/5·100%, 이번 Worker source-only PREVIEW 배포 1/1·100%.

---

## CURRENT — Stage416 2/4 exact-SHA 독립 코드 감사 PASS / PREVIEW 통제 배포 준비 단계 (2026-10-15 KST)

- **감사 기준:** `preview` 제품 commit `3b5c4426c1e27df725a43d04df6ec591227161d3`; 이전 doc-only HEAD `b461b9c16a85e69dc19470bc7c3529668e0dc335`. 사용자가 전달한 **별도 GPT-6 독립 재감사 최종 판정 PASS**. 이 PASS는 **코드 감사**이며 실 Cloudflare 알람 전송, 5분 실제 집계/과금, Master 통제 E2E 또는 PC↔모바일 실화면 PASS가 아니다.
- **독립 감사 확인:** DO 공개 창 조회 실패 시 fail-closed로 canonical/191 호출 0; `/schedule` 오류 뒤 대기 marker 및 alarm 유지 → 저장소 복구 뒤 alarm 메서드 재실행 PASS(독립 모의 저장소). 이전 PUBLISHED 후 partial-delete 복구와 만료 후 next-window dedup 유지 코드 PASS; 5,000/5,500곡 대규모 로컬 개발 검사 기록 PASS, 이번 독립 감사에서 workerd 실엔진 자체 재실행은 하지 않음. 새 차단 오류 미발견.
- **제품 품질 근거:** exact SHA 408 GitHub Run `38594672253` SUCCESS (TypeScript/Build/Functions/like regressions), 426 Worker Run `38594672463` SUCCESS, Stage416 PREVIEW read-only preflight `38594673140` SUCCESS. 실제 청구비·실서비스 공개 5분 검증은 아직 미측정/미실시.
- **배포 전 확인한 구조:** `cloudflare/explore-worker/canonical/preview-entry.js` 의 `STAGE416_PUBLIC_FIVE_MINUTE_ACTIVE=false` 고정; `functions/src/exploreLikePublicTask416.ts` / `exploreLikePublicReleaseEndpoint416.ts` 는 source-only이며 `functions/src/index.ts` 에 해당 **공개** Task/Release export 미연결. 기존 `stage416-preview-backend-release.yml`은 오래된 private prerequisites 배포이며 RTDB Rules / additive D1 table / 여러 Functions / secret까지 다루므로 **이번 public 5분 단독 배포 경로로 재사용 금지**.
- **현재 실제 브랜치:** main `b13360df1bab52e2d3b746ea47dc4e3718eef85c`, production `fa81b02b695a8e935cdbbf8cab1efe1b2c9387f4`. 이번 감사 인계와 문서 정리에서는 코드·공유 데이터·배포 변경 0.
- **다음 작업:** PREVIEW에 한정된 exact-product-SHA 배포 범위/Functions export/Worker binding·secret/롤백 계획을 먼저 읽기 전용으로 확정. 공개 5분 기능은 별도 Master 통제 실검증 단계 전까지 OFF; 기존 5초 개인 settlement/app410 좋아요/팔로우/UI 보호. 허용되지 않은 Rules/D1 migration/Hosting/TEST/PRODUCTION 배포 금지. 배포 여부와 실제 live binding은 실행 후에만 PASS.
- **진행:** Stage416 전체 1/4·25%, 앱 속도 개선 5/5·100%, 이번 신규 FAIL 수정 4/4·100%, 독립 코드 감사 PASS. Stage416 2/4 배포/실환경 검증은 **미완료**.

---

## CURRENT — Stage416 2/4 공개 창 조회 오류 fail-closed 최소 수정 / CI PASS / 독립 exact-SHA 감사 대기 (2026-10-15 KST)

- **브랜치 및 제품 commit:** `preview` / `3b5c4426c1e27df725a43d04df6ec591227161d3` (부모 `1ada5daba729a9adbd7ea06cd9d974c23f5b3a62`). 이번 신규 독립 감사 대상은 반드시 이 제품 SHA로 고정한다. 과거 `f580c36a670e56559590ad36efe115cd5dc4bf41`은 이번 오류가 남은 이전 감사 FAIL 후보이다.
- **독립 감사 신규 FAIL 1건 수정:** `ExploreLikeBatchScheduler103.runAggregate194()`의 Stage416 공개 창 DO storage.get 오류를 `.catch(()=>null)`로 숨기던 경로를 제거. 공개 5분 기능이 ON이면 저장소 조회 실패가 즉시 상위 실행으로 전파되어, canonical D1 집계·공개 R2 반영·191 복구가 조회 상태 불명확인 채 진행되지 않는다. 기존 `/schedule` 오류 전파 및 DO alarm 재시도 경로를 그대로 사용한다. 실제 빈 창 `null`과 기능 OFF 경로는 종전처럼 처리한다.
- **변경 파일 2개만:** `cloudflare/explore-worker/canonical/preview-entry.js` (+4/-1), `scripts/verify-440-stage416-public-window-coalescing.mjs` (+69/-0). Worker 실제 `runAggregate194` 메서드를 그대로 추출하여 DO get 실패 주입→canonical/191 호출 0, 저장소 복구 후 기존 창 합류·보류, 정상 빈 창 Stage416 pending / legacy 191, 공개 기능 OFF 시 storage get 0 및 기존 경로 유지까지 실행 확인한다. 새 별도 진단 도구/Workflow/인프라 없음.
- **GitHub CI 검증 (동일 제품 SHA):** 408 좋아요 품질 Run `38594672253` **SUCCESS** (Stage416 verify-440 포함, TypeScript, App Build, Functions TypeScript, frozen 좋아요·팔로우 회귀 및 shared Rules read-only), 426 Dormant Worker Bundle Run `38594672463` **SUCCESS**, Stage416 PREVIEW Backend Readonly Preflight Run `38594673140` **SUCCESS**. 코드 메서드 대상 오류 주입·복구 사전 테스트도 PASS. 이전 5,000곡·5,500곡, 실제 workerd verify-442/443은 `f580c36a` 개발방 검증 기록이 있으나 이번 CI에서 신규 재실행한 것으로 주장하지 않는다. 독립 감사·실서비스 테스트는 아직 미실시.
- **비용·안전:** 이번 변경으로 신규 D1/RTDB/R2 IO 경로 없음. Storage 실패 시 fail-closed로 조기 공개를 차단. 기존 private/개인 하트·캐시·UI·데이터 구조 변경 없음. PUBLIC 5분 Stage416 gate **HARD OFF** 유지.
- **배포/데이터:** 이번 수정은 GitHub `preview` source commit에만 존재. Firebase Hosting/Functions, Cloudflare Worker, Rules **배포 0**. 공유 D1/RTDB/R2 사용자 데이터 수정 0. `main`/TEST/PRODUCTION 변경 0.
- **다음 단계:** `3b5c4426c1e27df725a43d04df6ec591227161d3` exact-SHA 독립 재감사. 실제 `/schedule` 예외 이후 durable alarm/기존 대기 작업 보존과 자동 복구, 개인 settlement 비회귀, legacy 191 조기 공개 차단, 기능 OFF 보호, 비용/데이터 무변경을 확인한다. 감사 PASS 전 Worker/Functions 배포·Stage416 ON·TEST 승격 금지.
- **진행률:** Stage416 전체 1/4·25%, 앱 속도 개선 5/5·100%, 이번 신규 FAIL 1건 코드 수정·검증·commit 4/4·100%. **독립 감사 PASS 또는 배포 완료로 해석하지 않는다.**

---

## CURRENT — Stage416 2/4 감사 FAIL 2건 복구 후보 / 자동검증 PASS / exact-SHA 독립 재감사 대기 (2026-10-15 KST)

- **작업 branch / 시작 HEAD:** `preview` / `12460ac140f3c28bad07899ea80acba8b01a8479`. 작업 전·커밋 전 GitHub 최신 HEAD 재확인, 다른 신규 commit 없음. 기존 로컬 제품 4개·테스트 5개 수정안을 보존하고 이어서 완성했다.
- **새 감사 대상 제품 SHA:** `f580c36a670e56559590ad36efe115cd5dc4bf41` (제품 코드 4개 + 테스트 12개). 이 항목 아래의 과거 `61a33fdf76257de6fd0339cdabf7c09c75cc184c` 후보는 FAIL 이력이 있는 이전 기준이며 현재 감사 대상이 아니다.
- **상태:** 개발방 자동검증 PASS이며 독립 감사 PASS/배포 PASS/실기기 PASS가 아니다. Stage416 전체 **1/4 · 25%**, 앱 속도 개선 **5/5 · 100%** 유지. 이번 FAIL 복구의 구현·검증을 완료했고, GitHub 제품/문서 commit 전달 후 복구 작업 **4/4 · 100%**로 종료한다. Stage416 2/4 자체는 재감사 전 완료 판정하지 않는다.

### 수정 내용과 보호 범위

1. **FAIL 1 — PUBLISHED 후 부분 삭제 복구:** due 창을 transaction으로 seal하고, 최초 materialization의 정확한 release claim(동일 windowId/releaseToken, inline rows 및 기존 manifest identity)을 삭제 prefix 밖에 durable checkpoint로 확정한 뒤 RTDB에 보낸다. PUBLISHED 응답 유실이면 동일 claim에 서명 시각만 갱신해 재시도한다. 로컬 published checkpoint가 있으면 HTTP 재발표 없이 정리만 계속한다. 1,000행 단위 창 삭제와 event alias 삭제는 같은 transaction이며 마지막 current/checkpoint 제거와 다음 창 승격도 atomic하다. 축소된 잔여 목록으로 재발표하지 않는다. Functions는 같은 windowId/releaseToken의 변경된 claim을 conflict로 거부한다.
2. **FAIL 2 — 마감 동시 변경 유실:** 만료·sealed 창에 신규 canonical changed ID를 합류시키지 않는다. 곡별 dedup된 next 저장소에 보존하고 현재 창 정리 시 새 fixed 5분 창으로 승격한다. next는 현재 창 종료까지의 대기 버퍼이며 다음 deadline은 새 창을 여는 시점에 고정한다. 기존 deadline은 연장하지 않는다. canonical drain이 await 중 이전 창이 종료되어도 captured timing으로 새 창을 만들고 알람을 보존한다. 실제 scheduler의 public-only alarm은 private canonical drain 없이 다음 창을 발표한다.
3. **verify-439:** 68행의 이전 `const projection=await materialize` 문자열이 `projectionResult` 구조와 달라 실패했다. 두 위치가 실제 존재하고 STALE_TASK가 projection보다 앞선다는 검사를 유지·강화했다. verify-442는 wrong windowId와 wrong deadline 각각에서 D1/R2/HTTP 접근 시 throw하는 adapter로 IO 0을 실행 검증한다.
4. **mock / 보호검사:** DurableObjectTransaction의 getAlarm/setAlarm/deleteAlarm 및 transaction rollback을 구현했다. verify-407/411의 추출 함수 fixture는 누락됐던 외부 `STAGE426_COMPILED_OPEN`을 실제 소스에서 읽어 주입한다. 제품 191 함수나 gate를 변경하지 않았다. 기존 검사 삭제·무조건 PASS 처리 없음.
5. 개인 app410 하트·PC↔모바일, app416 개인 settlement/receipt, 5초 canonical 경로, follow/publication, Music Note/Library/Studio 저장하트, UI 및 정상 캐시는 보호 범위다. `src/`, Rules, canonical base Worker, manifest/lockfile, workflow, `.deploy/`, 배포용 dist의 최종 diff는 0. 모든 Stage416 공개 활성화 gate는 OFF 유지.

### 실행 검증 결과 (Node 22, 로컬 데이터만)

| 검증 | 결과 / 범위 |
| --- | --- |
| verify-442 신규 장애·동시성 검사 | PASS. 5,000곡 공개 후 1,000행 단위 **6개 삭제 중단점**(곡 5,000 + event 1행), 저장소 상태를 유지한 재실행, RTDB 추가 변경 0, D1/R2 재projection 0, alias/checkpoint 최종 정리 |
| PUBLISHED 응답 유실 | PASS. PUBLISHED 직후 실행 중단 후 20분 늦은 재시도에도 동일 release identity, RTDB 추가 변경 0 |
| 5분 경계·동시 변경 | PASS. 마감 -1ms / 정확한 마감 / 마감 이후, 목록 확보 후 B곡 변경, 발표와 join 동시 실행, 같은 release 중복 호출, A곡 상쇄 최종 0 및 B곡 최종 숫자 정확성 |
| 다음 창 및 rollback | PASS. 늦은 변경 유실 0, 5,500곡 next dedup, 마지막 승격 transaction 오류/rollback 후 복구, 정상 종료 후 임시 상태 정리 |
| verify-443 실제 workerd | PASS. SQLite DO에서 5,000곡 공개 후 세 번째 삭제 page commit 직후 중단 → Miniflare dispose → 같은 SQLite/R2 경로로 새 isolate 시작 → 복구 RTDB W0. 실제 engine alarm으로 다음 창 B 발표, 중복 0, 남은 storage/alarm 0 |
| Stage416 회귀 | PASS. verify-416 소스/실행 검사 23개 + verify-421~442 Stage416 22개 = 45개. 별도 live-worker-compatibility는 로컬 canonical source 입력으로 PASS. verify-438 변경 claim conflict/W0 추가 검사도 PASS |
| 기존 보호 경로 | PASS. 127/175/178/180/191/192/197, 211/212/303/334/365 공개·비공개/기기 간 보호, 354/355/356/377/385/386/387 팔로우, 390 receipt, 401 cross-device, 402 private-heart-count, 407/411/412/413/414/417, Music Note shared-dedup 및 389 follow-only |
| 추가 기존 진단 | 401 existing-derived-journal / 402 like-notification-trust-recovery / 411 existing-r2-writers 진단 실행 완료. 해당 스크립트의 역사적 BLOCKED/구형 unguarded-writer 진단은 현재 신규 기능 배포 PASS 근거로 사용하지 않는다 |
| App TypeScript / Build | `npm run lint` PASS / `npm run build` PASS. 기존 1,500kB chunk 크기 warning만 있음 |
| Functions TypeScript | `./functions/node_modules/.bin/tsc -p functions/tsconfig.json --noEmit` PASS |
| 기타 | Worker entry syntax, `git diff --check` PASS. 실제 191 제품 함수 변경 0 |

재현 명령 (저장소 루트, npm 의존성 설치 후):

```sh
node scripts/verify-439-stage416-public-release-routing.mjs
node scripts/verify-442-stage416-public-crash-race.mjs
npm install --prefix /tmp/stage416-runtime-check miniflare@4.20260730.0
MINIFLARE_MODULE=/tmp/stage416-runtime-check/node_modules/miniflare/dist/src/index.js node scripts/verify-443-stage416-public-workerd.mjs
npm run lint
npm run build
./functions/node_modules/.bin/tsc -p functions/tsconfig.json --noEmit
```

### push 후 자동 CI 추가 확인 및 검사 보정

- 최초 push HEAD `347875a2a91513ba8b3dc2080cdf176cf0f5ee6d`에서 Quality `38586562240`, Worker bundle dry-run `38586562200`, PREVIEW readonly preflight `38586562241`은 SUCCESS. Isolated D1 `38586562153`은 기존 verify-400의 오래된 source guard 때문에 FAIL이었다. 이 실패를 PASS로 숨기거나 무시하지 않았다.
- verify-400/404-075는 이제 기존 두 track_stats mutation의 RETURNING만 정확히 허용하고 개별 likes membership의 RETURNING 부재를 별도로 검사한다. verify-406은 기존 scheduler의 반환된 receipt/changed IDs를 실제 호출부가 받는다는 현재 계약을 검사한다. 기존 canonical parity, D1 비용, preselect race 검사는 유지했다. **이 후속 수정은 테스트 3개만이며 제품 코드 4개는 `dc002309852d652e39c2f8fa46968f48e4cbbd73`와 동일하다.**
- Isolated D1 workflow의 12개 스크립트(398/399/400/401/402/403/404-069/404-075/406/407/411/412)는 모든 항목을 로컬 Miniflare로 실행했고, 실패한 source guard를 보정한 뒤 관련 항목까지 모두 PASS했다. 최종 GitHub CI 결과는 최종 전달 보고에서 별도로 확인한다. 제품을 바꾸지 않았으므로 이미 PASS한 TypeScript/Build 결과는 그대로 적용된다.

### 비용·데이터·남은 검증

- 공개 release **D1 write 0** 유지. 새 전체 Feed/profile/track scan 없음. 고정된 변경 ID만 기존 projection에 전달한다. 체크포인트 이후 재시도는 D1/R2 materialization·manifest 재생성 0, PUBLISHED duplicate는 RTDB **추가 변경 0**(응답 유실 재시도에서 identity 확인 transaction/read는 있을 수 있음).
- DO 비용은 seal/checkpoint/published 상태와 다음 창의 unique changed-track 저장·전환에 추가된다. checkpoint는 1개와 최대 3개 inline-row chunk, next는 곡별 dedup이고 정상 종료 후 수거한다. 무제한 완료 이력 보관 없음. 진행 중 changed-track 집합 크기에 비례하는 저장소/transaction 작업은 존재하며 live 과금 수치는 미측정이다.
- 페이지 진입·재진입·앱 업데이트 신규 IO를 추가한 client 변경 0. R2는 기존 bounded 8-slot manifest 사용. 공유 사용자 원본/파생 D1·RTDB·R2 실제 변경 **0**. migration/backfill/강제 캐시 초기화 없음.
- **미검증:** 독립 exact-SHA 재감사, 배포 환경 실검증 및 PC↔모바일 실기기 재검증은 남아 있다. 추가 RTDB Rules emulator 실행은 JAR 다운로드 도메인 `storage.googleapis.com`의 환경 정책 403 차단으로 미실행; PASS로 계산하지 않았다. Rules 변경 없음이며 관련 소스 보호검사는 PASS다.
- **배포 상태:** 이번 작업 Firebase Hosting/Functions/Rules, Cloudflare Worker 배포 없음. `preview.soridraw.com` 서비스는 기존 배포 유지. Stage416 일반 사용자 ON 금지. `main`·TEST·PRODUCTION 변경 없음.
- **브랜치/Workflow:** 신규 원격 브랜치 및 Workflow 생성·삭제 없음. 기존 임시·미병합 브랜치는 이 작업에서 변경하지 않았다. preview/main/production의 force-push·삭제 방지 ruleset `22889511` active 확인.
- **다음 한 작업:** 아래 새 제품 exact SHA를 GPT-6 감사방에서 독립 재감사. PASS 전 신규 공개 집계 활성화·배포 금지.

---

## CURRENT — Stage416 2/4 공개 5분 공동집계 source candidate 구현·대규모 회귀 PASS / 독립 감사 전 (2026-10-14 KST)

- **기준 branch / product commit:** `preview` / `61a33fdf76257de6fd0339cdabf7c09c75cc184c`.
- **이번 작업 목표:** 검증된 개인 canonical settlement(기존 5초 경로)은 그대로 두고, 공개 좋아요 숫자만 첫 실제 canonical 변화 기준 고정 5분 window로 합쳐서 변경된 곡만 한 번에 공개 반영하는 Stage416 2/4 source candidate 구현.
- **핵심 구현:**
  - Stage416 signed 069 canonical wave의 실제 `delta != 0` changed track ID를 **기존 track_stats mutation의 RETURNING 결과**에서 회수. 추가 D1 SELECT/query 0.
  - 첫 Stage416 changed wave는 공개 projection을 보류하고 exact changed IDs를 Durable Object pending-open에 안전하게 보존. final receipt가 public window를 연 뒤 pending IDs를 합침.
  - 이미 public window가 열려 있으면 그 사이 legacy/Stage416 canonical changed IDs를 같은 fixed deadline window에 합침. 뒤늦은 이벤트가 deadline을 연장하지 않음.
  - 공개 due 시 exact changed IDs만 canonical D1 bounded read → shared track-card / profile / latest / popular R2 반영 → 그 뒤에만 Firebase RTDB `publicSync/exploreLike` 공개 신호 → ACK 후 window 정리.
  - 공개 release는 D1 write 0. retry/duplicate는 동일 release token/marker 기준 no-op 보호.
  - 256개 초과 changed IDs는 RTDB에 전부 밀어 넣지 않고, bounded R2 rolling manifest(8 slots)에 exact IDs를 보존하고 RTDB에는 legacy-compatible inline 256 + manifest metadata만 게시. 클라이언트는 현재 화면에 보이는 ID만 edge-cached manifest와 교집합 조회하며 D1 R0/W0.
  - 검색/장르 R2 경로는 catalog ID를 **shared track-card**로 hydrate하므로 release 시 track-card likeCount 갱신이 그대로 검색/장르 결과에도 반영되는 기존 구조를 재사용.
- **대규모 안전성:** pending-open을 단일 4096-ID 값으로 제한하지 않고 digest-keyed chunk storage로 변경. 5,000 changed-ID 실행형 검증에서 pending 저장 → window merge → paged release read → 전체 paged clear 누락 0.
- **일반 사용자 보호:** `STAGE416_PUBLIC_FIVE_MINUTE_ACTIVE=false` 유지. Worker public coalescing gate, client early-public-signal gate, Functions final/public endpoint 모두 source-only HARD OFF. 현재 app410~416 일반 좋아요/하트/숫자 동작은 기존 즉시 192 경로 유지.
- **자동검증:** Quality Run `38568344287` **SUCCESS** on exact product commit `61a33fdf76257de6fd0339cdabf7c09c75cc184c`.
  - TypeScript PASS
  - App Build PASS
  - Functions TypeScript PASS
  - Stage416 private/canonical existing contracts PASS
  - app410~416 / 127/175/178/191/192/197/390 보호 PASS
  - live shared RTDB Rules read-only audit PASS
  - `STAGE416_PUBLIC_WINDOW_5000_IDS_PAGED_READ_CLEAR=PASS`
  - high-volume 600-ID exact manifest / duplicate RTDB W0 / manifest intersection D1 R0W0 PASS
- **비용 판정:** page/update/re-entry 신규 server IO 0. canonical private settlement 기존 비용 계약 유지. public release D1 changed-data bounded read + 필요한 popular rank bounded read만 허용, D1 write 0. exact changed-ID 추출에 추가 D1 query 0.
- **배포/데이터:** 이번 작업에서 Firebase Hosting/Functions, Cloudflare Worker, Rules 배포 **0**. shared D1/RTDB/R2 user-data migration/backfill/delete **0**. TEST/PRODUCTION 비변경.
- **현재 gate:** 코드 구현/자동회귀는 PASS지만 **독립 감사 전**. exact SHA 독립 감사 PASS 전 PREVIEW public 5-minute gate ON, public Functions/Worker coordinated deploy, 일반 client ON, TEST 승격 금지.
- **다음 작업:** `61a33fdf76257de6fd0339cdabf7c09c75cc184c` exact SHA를 WORK_AUDIT_CHECKLIST 기준으로 독립 감사. 특히 early-public leak, legacy join, >256 manifest, >1000 paging, retry/duplicate, 191/192/search/genre, app410~416 회귀와 비용을 별도 검증.

---

## CURRENT — Stage416 fresh 모바일 실사용 E2E PASS / private settlement blocker 종료 (2026-10-14 KST)

- **사용자 fresh mobile controlled proof:** PREVIEW 새 기기 컨텍스트에서 1회 클릭 즉시 `ACCEPTED`, receipt 유효, version `1791971188927`, local outbox 서버 등록 완료.
- **배포 후 실제 서버 타임라인 read-only Run `38545499107` SUCCESS:**
  - Callable: `2026-10-14T09:46:28Z` HTTP 200
  - Scheduler: `09:46:29Z` HTTP 200
  - **첫 Settle:** `09:47:28Z` HTTP 204 — 배포 전과 달리 500 없음
  - Final receipt endpoint: `09:47:38Z` HTTP 200
  - fresh operation 구간에 `416_GLOBAL_SETTLEMENT_STATE_CORRUPT` / `416_GLOBAL_SETTLEMENT_TARGET_UNAVAILABLE` 없음
  - PREVIEW Worker↔shared D1 binding TRUE
  - private acceptance row 존재
  - pending069=NO
  - diagnostic D1 mutation=0
- **24h error summary의 CORRUPT 1건:** `08:48 KST` 배포 전 실패 이력으로만 남아 있으며 fresh postdeploy operation에는 재발하지 않음.
- **결론:** `accepted → scheduler → 첫 settle 2xx → Worker/D1 canonical drain → final receipt 200` 실제 PREVIEW E2E PASS. 이번 stale-cache settlement blocker 종료.
- **감사/배포 증거:** audit SHA `1cd605fef46c672506be287fbc3d0c7d60f5f7b1` PASS, QA Run `38538985008` SUCCESS, Settle Function deploy Run `38540479746` SUCCESS.
- **보호:** 일반 Stage416 client는 여전히 OFF. app410 baseline, TEST/PRODUCTION, shared user data, Worker/Rules/Hosting 비의도 변경 없음. main `b13360df1bab52e2d3b746ea47dc4e3718eef85c`, production `fa81b02b695a8e935cdbbf8cab1efe1b2c9387f4`.
- **다음 큰 단계:** private final settlement 실서비스 증명이 끝났으므로 **공개 5분 공동 집계(public aggregation/coalescing)** 구조를 독립 단계로 진행. 한 클릭 때문에 전체 Feed/전체 인기곡 재계산 금지, changed-track only, D1 W1~W2 및 unchanged page/re-entry R0 목표 유지.
- **진행률:** ① Stage416 전체 1/4 완료 및 다음 2/4 진입 준비 ② 앱 속도 개선 5/5·100% ③ settlement stale-cache 세부 작업 5/5·100%.

---

## CURRENT — Stage416 settlement stale-cache 수정 독립 감사 PASS / PREVIEW Settle Function 배포·사후 read-only PASS / fresh 실사용 1회 대기 (2026-10-14 KST)

- **독립 감사 exact SHA:** `1cd605fef46c672506be287fbc3d0c7d60f5f7b1` — PASS.
- **수정 요지:** RTDB transaction callback이 process-local stale global high-water를 먼저 볼 때 즉시 `416_GLOBAL_SETTLEMENT_STATE_CORRUPT`로 끝내지 않고 unchanged no-op probe로 authoritative server state와 재조정. 최종 snapshot에서 target global version/settledVersion을 증명하지 못하면 `416_GLOBAL_SETTLEMENT_TARGET_UNAVAILABLE`로 fail-closed.
- **자동검증:** Run `38538985008` SUCCESS.
  - stale cache → authoritative reconcile PASS
  - settlement changed-write W1 유지
  - 추가 explicit read 0
  - authoritative fence 부재 false success 차단 PASS
  - app410~416 / cross-env / orphan / settled duplicate / TypeScript / Build / Functions / live Rules read-only PASS
- **PREVIEW 배포:** `stage416SettlePrivateWindowCandidate` 단일 Function만 배포. Release commit `c75be88ea67eca436dab3e27f0418eb9c959d065`, Run `38540479746` SUCCESS, exact source `1cd605fef46c672506be287fbc3d0c7d60f5f7b1`.
  - PREVIEW_ONE_APPROVED_FUNCTION_DEPLOY=PASS
  - STAGE416_SINGLE_FUNCTION_POSTFLIGHT=PASS
  - MAIN_PRODUCTION_UNCHANGED=PASS
  - NO_SHARED_D1_R2_RULES_WORKER_HOSTING_DATA_MUTATION=PASS
- **배포 후 read-only:** commit `748abdc313d6fac57218abfd5b2a9ac49456ca62`, Run `38541001126` SUCCESS.
  - settle Function ACTIVE, updated `2026-10-14T09:14:15Z`
  - Eventarc error 24h = 0, binding PASS
  - live private=1분/public=5분
  - PREVIEW Worker ↔ shared D1 binding TRUE
  - pending069=NO
  - diagnostic D1 mutation 0
  - 24h error summary의 `416_GLOBAL_SETTLEMENT_STATE_CORRUPT:1`은 **배포 전 08:48 KST 실사용 실패 기록**이며, 배포 후 fresh settlement가 아직 없으므로 수정 실서비스 재현 PASS 근거로 사용하지 않는다.
- **변경 없음:** Worker/Hosting/RTDB Rules/D1/R2/shared user data migration/backfill/delete 0. 일반 Stage416 client OFF.
- **TEST/PRODUCTION:** unchanged. main `b13360df1bab52e2d3b746ea47dc4e3718eef85c`, production `fa81b02b695a8e935cdbbf8cab1efe1b2c9387f4`.
- **현재 gate:** 수정본 배포 자체와 정적/자동/read-only 검증은 PASS. **배포 후 fresh controlled operation의 첫 settle이 500 없이 한 번에 끝나는 실서비스 검증 1회가 남음.**
- **진행률:** ① Stage416 전체 1/4·25% ② 앱 속도 개선 5/5·100% ③ 현재 세부 작업(정산 stale-cache 실제 PREVIEW 수정) 4/5·80%.

---

## CURRENT — controlled PREVIEW 재시도 STALE_OR_DUPLICATE 확인 / stale 진단 operation 로컬 retire 보완·Hosting 배포 PASS (2026-10-14 KST)

- 사용자 두 번째 controlled retry는 UI `서버 거절 · STALE_OR_DUPLICATE`, receipt/version 미확정으로 종료.
- read-only Run `38533459799`: 실제 Callable은 `08:10:56Z` HTTP 200으로 정상 도달했으나 Scheduler/Settle 신규 실행 0. 즉 wrapper 500 문제는 해결됐고, 이번 요청은 서버가 논리적으로 stale로 거절한 상태.
- **데이터 안전:** 해당 retry는 canonical settlement를 시작하지 않았고 D1 mutation 0, pending069 없음. 일반 사용자 Stage416 client OFF 유지.
- **진단 도구 원인:** Master controlled proof는 ambiguous/internal failure에는 같은 operation을 재시도해야 하지만, authoritative `STALE_OR_DUPLICATE`까지 localStorage에 계속 보존해 같은 stale diagnostic operation을 반복하는 구조였음.
- **최소 수정:** controlled proof 전용으로만 `STALE_OR_DUPLICATE` 수신 시 exact local proof key를 삭제. CALLABLE_INTERNAL/network ambiguity는 기존처럼 same operation 보존. 일반 Explore 좋아요/outbox/server path는 변경 없음.
- **수정 commit:** `8c611bcf3a485e251ef294f70e97fa34bb6051b0`.
- **QA:** 408 Run `38533913465` SUCCESS — TypeScript, Build, Stage416 source checks, 개인 좋아요/카탈로그 회귀, live Rules read-only PASS.
- **PREVIEW Hosting:** release commit `13844ef25ca8d716fec710643476891934b110cf`, Run `38534219323` SUCCESS. `PREVIEW_APP_VERSION=416`, exact build PASS, shared RTDB Rules deploy SKIPPED, TEST/PRODUCTION unchanged PASS.
- **다음 사용자 동작:** PREVIEW hard refresh 후 기존 `같은 1회 검증 재시도`를 1회 눌러 stale proof를 로컬에서 retire → 버튼이 `Stage416 서버 1회 검증`으로 바뀌면 새 검증을 1회 시작. fresh accepted/version 이후 90초 settlement 확인.
- **진행률:** Stage416 전체 1/4·25% 유지, 앱 속도 5/5·100%, Issue118 backend/audit/deploy PASS, controlled real-use final gate 미완료.

---

## CURRENT — controlled PREVIEW 1회 검증 첫 호출 CALLABLE_INTERNAL 원인 교정 / 재검증 대기 (2026-10-14 KST)

- 사용자 Master controlled proof 첫 시도(약 16:59 KST)는 UI `CALLABLE_INTERNAL`, receipt/version 미확정, local outbox 동일 operation 대기 상태로 종료. 90초 후에도 화면이 같았던 것은 1분 정산 단계에 들어가기 전에 Callable 자체가 실패했기 때문.
- read-only 진단 Run `38532295535`: `recordPrivateLike416`에 같은 시각 HTTP 204 1회 뒤 HTTP 500 1회, Scheduler/Settle 신규 실행 0. 즉 server acceptance/window 생성 전 내부 오류로 판정.
- **정확한 원인:** PREVIEW 단일 Function 배포 workflow의 임시 wrapper가 새 `handleAuthenticatedPrivateClick416(database, request, config)` 시그니처에 `config`를 넘기지 않고 2개 인자만 전달. 제품 코드 PR #120 로직 문제가 아니라 release wrapper drift.
- **수정:** single-function wrapper가 `STAGE416_ENVIRONMENTS.preview`를 명시 전달하고 원본과 동일하게 `timeoutSeconds:60` 적용. commit `a92e3ea4aa031299a64ce7f45eddb83cbc8937c8`.
- **PREVIEW 재배포:** `recordPrivateLike416` only, Run `38532474337` **SUCCESS**. postflight, main/production unchanged, no shared D1/R2/Rules/Worker/Hosting/data mutation 모두 PASS.
- **사후 read-only:** Run `38532896847` **SUCCESS**. Function/queue/Eventarc/Worker-D1 연결 상태 정상. diagnostic write 0.
- **안전:** TEST/PRODUCTION 변경 없음, shared data migration/backfill/delete 0, 일반 Stage416 client OFF 유지. 기존 failed local operation은 삭제하지 않고 same operation 재시도를 기다리므로 lost-click 보호와 일치.
- **다음 gate:** 사용자 화면의 `같은 1회 검증 재시도` 버튼으로 **같은 operation을 1회 재시도**. 성공 응답 후 약 90초 뒤 서버 read-only로 accepted→scheduler→settle→Worker/D1/R2→final ACK를 확인.

---

## CURRENT — PR #120 독립 감사 PASS → preview 병합 / Issue118 PREVIEW backend 배포·사후감사 PASS / controlled 실사용 1회 대기 (2026-10-14 KST)

- **독립 감사 PASS exact product HEAD:** `9c4c22c31f29a4a7d8b98064a5a47be8de1dcffc`.
- **감사 결론:** 직전 blocker였던 `seq1 canonical settlement 완료 + 최초 Callable 응답 유실 + env proof 정리 후 same-op retry`는 exact settled-operation proof로 해결. generic `STALE_OR_DUPLICATE` 성공 오인 없음, same-device seq2 진행 회복, 회귀/TypeScript/Build/Functions PASS.
- **PR #120:** 임시 QA workflow만 제거한 뒤 `preview` merge 완료. merge commit `f57bea5237d54a7ea2e87ad404dba9c8f1357c56`.
- **merge 직후 QA:** 기존 app401 verifier가 ordered Stage416 receipt 새 변수명을 고정 문자열로 검사해 Run `38527605739`만 FAIL. 제품 실패 아님. assertion만 새 실제 경로로 정렬한 commit `9abb88e51641db4c0c05da5deb5d5a367043d7b4`, 재검증 Run `38527817569` **SUCCESS**. App TypeScript/Build/Functions/보호 좋아요 회귀 PASS.
- **PREVIEW 배포 1 — Callable:** `recordPrivateLike416` 단일 Function, Run `38528686713` **SUCCESS**. exact release source는 제품 코드 포함 `ba56237ea7f8385ec88456c60222e90a9cb170f1`; Function ACTIVE update `2026-10-14T07:32:53Z`.
- **PREVIEW 배포 2 — Settle Task:** `stage416SettlePrivateWindowCandidate` 단일 Function, Run `38529684657` **SUCCESS**. Function ACTIVE update `2026-10-14T07:41:18Z`.
- **배포 workflow 보정:** 환경분리 후 single-function package가 새 의존 모듈을 누락해 predeploy 단계에서 3회 차단됨: Run `38528249277`(stale guard literal), `38528380601`(environment module 누락), `38529432830`(serverClick module 누락). 셋 모두 Firebase deploy 단계 이전 실패라 live 서비스 변경 0. 이후 workflow guard/package dependency만 최소 수정.
- **사후 read-only:** Run `38530026542` **SUCCESS**.
  - `recordPrivateLike416` ACTIVE
  - `stage416SettlePrivateWindowCandidate` ACTIVE
  - Scheduler/Callable/Settle runtime service account 동일
  - Eventarc binding PASS, 24h transport subscription ERROR 0
  - Cloud Tasks queue `stage416SettlePrivateWindowCandidate` RUNNING
  - live Master timing private=1분 / public=5분
  - PREVIEW Worker ↔ shared D1 binding match TRUE
  - existing private acceptance row 존재, pending069 없음
  - diagnostic D1 mutation 0
- **비용/데이터:** 이번 배포 자체 D1/R2/RTDB Rules/Hosting/Worker 변경 0. user-data migration/backfill/delete 0. postdeploy diagnostic DB write 0. page/update/re-entry 신규 IO 없음.
- **보호 상태:** `STAGE416_PRIVATE_FIVE_MINUTE_ACTIVE=false`, `STAGE416_SHARED_RTDB_BATCH_ACTIVE=false`. 일반 사용자 Stage416 client는 아직 OFF이며 app410/app416 canonical 좋아요가 계속 기준.
- **TEST/PRODUCTION:** branch 및 환경 변경 없음. main `b13360df1bab52e2d3b746ea47dc4e3718eef85c`, production `fa81b02b695a8e935cdbbf8cab1efe1b2c9387f4`.
- **현재 gate:** 서버 코드/배포/readonly 검증은 PASS. 다음은 **PREVIEW Master controlled 1회 검증**으로 실제 `accepted → 1분 due → Worker/D1/R2 canonical settlement → settled-operation proof → final ACK`를 확인한다. 이 실사용 PASS 전 일반 client ON / TEST 승격 / 공개 5분 공동집계 후속 활성화 금지.
- **진행률:** Stage416 전체 1/4·25% 유지, 앱 속도 5/5·100%, Issue118 개발/감사/PREVIEW backend 적용 100%, 실사용 controlled gate 전.

---

## CURRENT — PR #120 감사 FAIL 보완: 이미 정산된 seq1 응답 유실 시 exact operation settlement proof / QA PASS / 독립 재감사 대기 (2026-10-14 KST)

- **직전 GPT-6 독립 감사 FAIL 대상:** `2ad92fd69f2859abe672235a2ed038982124c5f6`.
- **감사에서 확인된 남은 blocker:** same-device seq1(A곡)이 서버에서 이미 Worker/D1/R2 최종 정산되고 env pending/sealed도 ACK 후 정리됐는데, 클라이언트가 최초 Callable 응답만 잃은 경우. 기존 재시도는 exact env proof가 사라졌으므로 `STALE_OR_DUPLICATE`가 될 수 있고, 이를 fail-closed로 유지하면 seq2가 영구 대기할 수 있음.
- **핵심 수정:** shared global Stage416 UID state에 **최신 canonical settled operation proof를 device별 최대 1개** additive하게 기록. proof는 `deviceSequence + operationId + trackId + liked + rowVersion + settled-window count`로 구성하며, Worker/D1/R2 canonical receipt가 성공한 뒤 기존 `settledVersion`을 올리는 **같은 RTDB transaction** 안에서만 기록한다.
- **재시도 판정:** global reservation 단계에서 요청이 해당 device의 exact settled proof와 완전히 일치할 때만 `SETTLED_DUPLICATE_CONFIRMED`으로 accepted 반환. 일반 `STALE_OR_DUPLICATE`는 성공으로 승격하지 않는다.
- **비용 보호:** settled proof 저장은 기존 completed-window global fence W1에 함께 저장되므로 추가 changed write 0. exact settled duplicate retry는 global transaction logical W0, env pending 재생성/changed write 0. page/update/re-entry 신규 IO 0.
- **bounded 구조:** global `devices`가 기존 최대 32 device이므로 `settledDevices`도 device별 latest proof 1개만 유지하며 전체 사용자/곡/좋아요 수에 비례한 history를 만들지 않는다. migration/backfill 없음.
- **기존 same-device ordering 유지:** seq N ambiguous일 때 seq N+1 전송 금지, same operation retry 우선, terminal rejection durable 기록 후에만 다음 seq 진행.
- **신규 실행형 검증:** `scripts/verify-431-stage416-settled-lost-response-proof.mjs`.
  - seq1 accepted 서버 상태 생성
  - client response lost 상황으로 로컬 ACK 미확정 가정
  - canonical settled fence + exact settled operation proof 기록
  - env pending/sealed 제거 후 same seq1/op retry
  - exact settled proof로 accepted W0
  - 그 뒤 seq2 다른 track 정상 accepted
  - 다른 operation의 generic stale은 여전히 reject
- **개발 QA Run:** `38525747336` **SUCCESS**.
- **핵심 PASS:** `STAGE416_SETTLED_SEQ1_OPERATION_PROOF_RECORDED`, `STAGE416_LOST_RESPONSE_SEQ1_RETRY_PROVEN_ACCEPTED`, `STAGE416_SETTLED_DUPLICATE_RETRY_CHANGED_WRITES=0`, `STAGE416_SEQ2_AFTER_PROVEN_SEQ1_ACCEPTED`, `STAGE416_GENERIC_STALE_NOT_PROMOTED_TO_SUCCESS`, `STAGE416_SETTLED_PROOF_PAGE_UPDATE_REENTRY_IO=0`.
- **전체 회귀:** Issue118 ordering/settlement, protected likes, App TypeScript, App Build, Functions TypeScript, Safety 모두 PASS.
- **변경 없음:** Firebase/Functions/Cloudflare/Hosting 배포 0, shared user data 변경 0, D1/R2 schema/table/key 변경 0, migration/backfill/delete 0, TEST/PRODUCTION 변경 0, Stage416 general client OFF.
- **현재 gate:** 새 exact HEAD GPT-6 독립 감사 PASS 전 PR #120 merge / PREVIEW Stage416 활성화 / Functions 배포 금지.

---

## CURRENT — PR #120 감사 FAIL 보완: same-device seq1 미확정 시 seq2 전송 차단 / QA PASS / 독립 재감사 대기 (2026-10-14 KST)

- **직전 독립 감사 FAIL 대상:** `4140f8ff2123fd6f9870db2c00ea3b3c9a2c13af`. global orphan lease 보완은 PASS했지만, 같은 browser device에서 seq1(A곡) Callable 응답이 ambiguous한 동안 drain이 catch 후 seq2(B곡)를 계속 전송할 수 있어, seq2가 먼저 env device sequence를 올린 뒤 seq1 retry가 `STALE_OR_DUPLICATE`로 거절되어 서로 다른 곡 A가 유실될 수 있는 경로가 확인됨.
- **핵심 수정:** Stage416 private registration drain을 **terminal-result 직렬화**로 변경. 같은 durable ordered drain에서 seq N은 `ACCEPTED / DUPLICATE_CONFIRMED / 명시적 terminal rejection` 중 하나가 확정되기 전 seq N+1을 네트워크로 보내지 않는다.
- **ambiguous 처리:** 네트워크 오류, `PRIOR_WINDOW_NEEDS_SEAL` retry exhaustion, `STALE_OR_DUPLICATE`, unknown 오류는 fail-closed로 drain 즉시 중단. durable outbox와 같은 operationId/deviceSequence를 그대로 보존해 다음 recovery가 seq1부터 재시도한다.
- **명시적 terminal rejection:** 현재 서버가 exact rejection으로 확정할 수 있는 `DEVICE_LIMIT / TRACK_LIMIT`만 terminal로 분류. 이 경우 exact local outbox operation을 먼저 제거·재검증하고 pre-click local membership/count로 rollback한 뒤에만 다음 sequence 진행. rejection persistence 실패 시 다음 sequence 전송 금지.
- **정상 기능 보호:** same-track supersession, app410 frozen canonical path, app412/413/414, app416 intent/quarantine, 127/175/178/191/192/197/390 회귀 모두 보호. Stage416 general client flag는 계속 OFF.
- **신규 코드:** `src/services/exploreLikePrivateRegistrationOrder416.mjs`의 순수 ordered drain helper를 실제 `drainStage416PrivateRegistrations416()`에 연결. transport는 terminal/recoverable failure를 구조화하되 `STALE_OR_DUPLICATE`는 accepted/rejected 어느 쪽으로도 추측하지 않음.
- **신규 실행형 검증:** `scripts/verify-430-stage416-same-device-ambiguous-sequence.mjs`.
  - seq1 A ambiguous failure → seq2 network call 0
  - 동일 operationId seq1 retry → exact receipt 후 seq2 전송
  - 서로 다른 A/B track 모두 생존
  - STALE_OR_DUPLICATE fail-closed
  - TRACK_LIMIT terminal rejection durable record 후에만 seq2 진행
  - rejection persistence 실패 시 seq2 차단
- **개발 QA candidate:** `e33715d7fba6bc847e76596266b2822eb0854eb3`.
- **개발 QA Run:** `38519953280` **SUCCESS**.
- **핵심 PASS:** `STAGE416_AMBIGUOUS_SEQ1_BLOCKS_SEQ2_NETWORK_SEND`, `STAGE416_SEQ1_RETRY_REUSES_OPERATION_THEN_SEQ2_SENDS`, `STAGE416_DIFFERENT_TRACK_SEQ1_SEQ2_BOTH_SURVIVE`, `STAGE416_STALE_OR_DUPLICATE_REMAINS_FAIL_CLOSED`, `STAGE416_FINAL_REJECTION_RECORDED_BEFORE_SEQ2`, `STAGE416_FAILED_REJECTION_PERSISTENCE_BLOCKS_SEQ2`.
- **비용:** 정상 accepted W2 비변경, exact proven duplicate W0 유지. ordering fix 자체 page/update/re-entry IO 0. explicit terminal rejection에서만 기존 tentative intent cleanup + local rollback 수행; full scan/rebuild 없음.
- **변경 없음:** Firebase/Functions/Cloudflare/Hosting 배포 0, shared user data 변경 0, D1/R2 schema/migration/backfill/delete 0, TEST/PRODUCTION 변경 0.
- **현재 gate:** 새 exact HEAD 독립 GPT-6 재감사 PASS 전 PR #120 merge / PREVIEW Stage416 활성화 / Functions 배포 금지.

---

## CURRENT — PR #120 핵심원인 보완: global-only orphan reservation lease / no-retry 회복 QA PASS / 독립 감사 대기 (2026-10-14 KST)

- **직전 독립 감사 FAIL:** `33bf13666e27894d16cd1ef23d39077de75b52ae`. global version reservation 직후 Functions가 중단되고 같은 operation retry가 아예 오지 않으면, lower global-only reservation이 영구적으로 higher settlement를 막을 수 있는 구조적 차단점이 확인됨.
- **핵심원인 교정:** global reservation을 영구 acceptance/fence가 아니라 **짧은 in-flight lease**로 한정. Stage416 authenticated Callable은 `timeoutSeconds: 60`, global reservation lease는 `120s`로 고정해 살아 있는 호출보다 lease가 항상 길게 유지되도록 함.
- **정산 판단:** exact click이 어느 환경 pending/sealed에 실제 materialize되면 global row version은 별도 영구 barrier가 아니며 해당 **environment batch revision**이 canonical ordering fence가 됨. 반대로 어떤 환경에도 materialize되지 않은 global-only reservation만 lease 동안 higher settlement를 차단.
- **no-retry orphan 회복:** lease 만료 + 3개 환경 bounded UID snapshot에 exact/same-track materialization 증거 없음이 확인된 reservation은 due-settlement 시 UID당 **단일 global transaction W1 최대 1회**로 exact cleanup. 신규 device orphan은 exact slot 제거, 기존 device orphan은 predecessor snapshot 복원.
- **race 보호:** settlement가 expired orphan을 관측한 뒤 same-operation retry가 lease를 refresh하면 cleanup transaction이 최신 lease를 재검증해 삭제하지 않고 fail-closed. genuine retry는 환경 materialization이 아직 필요할 때만 lease refresh; environment-proven exact duplicate는 logical W0 유지.
- **rolling compatibility:** 이전 candidate의 `leaseUntilMs` 없는 epoch-ms reservation에는 15분 bounded legacy grace 적용. predecessor metadata 없는 ambiguous legacy row는 destructive cleanup하지 않음.
- **신규 실행형 검증:** `verify-428-stage416-no-retry-orphan-lease.mjs`, `verify-429-stage416-reservation-lifecycle-edges.mjs`.
- **최종 코드/test HEAD:** `cd7660fd73d11ff645c14c73859b6843f111959b`.
- **최종 QA:** Run `38513702935` **SUCCESS**. no-retry orphan expiry→higher settlement, live reservation block, environment-proven duplicate W0, retry-vs-cleanup race, existing-device predecessor restore, legacy grace/ambiguous non-destructive handling, protected likes, App TypeScript, App Build, Functions TypeScript 모두 PASS.
- **핵심 PASS:** `STAGE416_GLOBAL_ONLY_RESERVATION_HAS_BOUNDED_LEASE`, `STAGE416_NO_RETRY_ORPHAN_EXPIRES_AND_V102_SETTLES`, `STAGE416_EXPIRED_LEASE_ENV_PROVEN_DUPLICATE_W0`, `STAGE416_SETTLED_BATCH_FENCE_DOES_NOT_REBASE_MATERIALIZED_ROW`, `STAGE416_GENUINE_EXPIRED_RETRY_RENEWS_THEN_MATERIALIZES`, `STAGE416_CLEANUP_RACE_WITH_RETRY_REFRESH_FAILS_CLOSED`, `STAGE416_EXISTING_DEVICE_NO_RETRY_ORPHAN_RESTORES_PREDECESSOR`, `STAGE416_PREVIOUS_CANDIDATE_NO_LEASE_HAS_BOUNDED_LEGACY_GRACE`, `STAGE416_AMBIGUOUS_LEGACY_CLEANUP_IS_NONDESTRUCTIVE`.
- **비용:** accepted click 기존 RTDB W2 모델 유지. exact environment-proven duplicate W0 유지. no-retry orphan cleanup은 실제 장애 회복 시 UID당 changed write 최대 W1. settlement bounded read는 기존 3/attempt(현재 env 제외 peer roots 2 + global 1) 유지. page/update/re-entry 신규 IO 0.
- **변경 없음:** shared user data, D1 schema/table/key, Worker runtime deploy, Rules, R2 schema, migration/backfill/delete 변경 0. Firebase/Functions/Cloudflare/Hosting 배포 0. 일반 Stage416 client OFF.
- **현재 gate:** exact 새 HEAD 독립 감사 PASS 전 PR #120 merge / PREVIEW Stage416 활성화 / Functions 배포 금지.

---

## CURRENT — PR #120 재감사 FAIL 보완: 중단 후 신규기기 retry orphan 예약 정리 / QA PASS / 재감사 대기 (2026-10-14 KST)

- **독립 감사 FAIL 대상:** `be96753594d0b4326dad05ce28982d6f6d446749`. 신규 기기 A가 global v101 예약 직후 Functions가 중단되고, 같은 operation 재시도에서 env `TRACK_LIMIT`으로 거절되면 재시도 호출의 `reservationCreatedDevice=false` 때문에 exact v101 예약이 남아 정상 v102 정산을 막을 수 있는 경로가 확인됨.
- **최소 수정:** rejection cleanup 권한을 "이번 호출이 device slot을 만들었는가"가 아니라 **global exact reservation 자체의 predecessor metadata + canonical settled fence**로 판단. `previous:null`은 해당 exact unsettled reservation이 신규 device slot을 만든 증거이므로 재시도 호출에서도 제거 가능. 기존 기기는 exact predecessor snapshot으로 rollback.
- **정상 요청 보호:** `allocatedVersion <= settledVersion`인 이미 canonical 정산 완료 예약은 cleanup하지 않는다. predecessor metadata가 없는 legacy/ambiguous 예약도 추측 삭제하지 않고 fail-closed. `PRIOR_WINDOW_NEEDS_SEAL`은 기존대로 cleanup 대상이 아니며 same-operation retry reservation을 유지.
- **신규 실행형 검증:** `scripts/verify-427-stage416-interrupted-new-device-retry-cleanup.mjs`. 신규 A v101 예약 → env 저장 전 Functions 중단 → 동일 operation retry → `TRACK_LIMIT` 거절 → exact orphan v101 제거 → B v102 정상 접수 → Worker/D1/R2 정산 성공을 실제 함수 흐름으로 재현.
- **개발 QA:** 코드/test candidate `f2b25868ae2e7faa9027dd16954a8629c840c42f`, Run `38495796906` **SUCCESS**. 신규 interrupted-retry 검증, 기존 426 existing-device rollback, Issue118 ordering/settlement, protected like regressions, App TypeScript, App Build, Functions TypeScript 모두 PASS.
- **핵심 PASS:** `STAGE416_INTERRUPTED_NEW_DEVICE_V101_RESERVATION_PERSISTS_FOR_RETRY`, `STAGE416_RETRY_TRACK_LIMIT_CLEANS_EXACT_ORPHAN_V101`, `STAGE416_RETRY_CLEANUP_USES_RESERVATION_METADATA_NOT_CALL_FLAG`, `STAGE416_REJECTED_ORPHAN_V101_DOES_NOT_BLOCK_VALID_V102`, `STAGE416_VALID_V102_AFTER_INTERRUPTED_RETRY_WORKER_D1_DELIVERY`.
- **비용:** 정상 accepted click RTDB W2 모델 비변경, exact proven duplicate W0 유지. 거절된 exact unsettled reservation cleanup에서만 RTDB changed write 최대 1회. settlement bounded read 3/attempt 유지. page/update/re-entry IO 0.
- **변경 없음:** D1 schema/table/key, Worker runtime, Rules, R2 schema, shared user data, migration/backfill/delete 변경 0. Firebase/Functions/Worker/Rules/Hosting 배포 0. 일반 Stage416 client OFF 유지.
- **현재 gate:** 새 exact HEAD 독립 재감사 PASS 전 PR #120 merge, Stage416 개인 1분 활성화, PREVIEW 배포 금지.

---

## CURRENT — PR #120 감사 FAIL 보완: 거절된 기존 기기 예약 deadlock 제거 / QA PASS / 재감사 대기 (2026-10-14 KST)

- **독립 감사 FAIL 대상:** `38783d2e5a0813bdd00165215418d411635c4b06`. 기존 기기 A가 v101을 예약한 뒤 `TRACK_LIMIT` 등으로 실제 env 접수되지 않으면 global device reservation v101이 남아, 정상 기기 B의 v102 정산을 계속 막을 수 있는 논리 경로가 확인됨.
- **최소 수정:** global device reservation에 직전 device snapshot을 1단계만 보존. authoritative env 확인 뒤 exact 요청이 `DEVICE_LIMIT / TRACK_LIMIT / STALE_OR_DUPLICATE`로 거절되면, 신규 기기는 기존처럼 exact slot만 제거하고 **기존 기기는 직전 accepted/reserved device 상태로 exact rollback**한다. global high-water 숫자는 되돌리지 않아 동시성 monotonicity를 유지한다.
- **안전 가드:** `PRIOR_WINDOW_NEEDS_SEAL`은 rollback 대상이 아니며 같은 operation retry reservation을 그대로 보존. predecessor 정보가 없는 legacy/ambiguous reservation은 추측 삭제하지 않고 fail-closed로 보존.
- **신규 실행형 검증:** `scripts/verify-426-stage416-rejected-existing-device-reservation.mjs`. 기존 기기 A v100 → A v101 `TRACK_LIMIT` 거절 → A global state v100 복원 → 다른 기기 B v102 정상 접수 → Worker/D1 최종 정산 성공을 한 흐름으로 재현.
- **개발 QA:** candidate `cad5e54728018f75e3c505fe8468b5a0cd9b2fd5`, Run `38433380984` **SUCCESS**. `STAGE416_REJECTED_EXISTING_DEVICE_RESERVATION_ROLLBACK=PASS`, `STAGE416_REJECTED_V101_DOES_NOT_BLOCK_VALID_V102_SETTLEMENT=PASS`, 기존 Issue118 ordering/settlement, protected likes 회귀, app TypeScript, app Build, Functions TypeScript 모두 PASS.
- **비용:** 정상 accepted click RTDB W2 모델 비변경. 거절된 기존기기 reservation cleanup에서만 RTDB changed write 최대 1회 추가. 정산 peer+global bounded read 3/attempt 유지. page/update/re-entry IO 0.
- **변경 없음:** D1 schema/table/key, Worker runtime, Rules, R2 schema, shared user data, migration/backfill/delete 변경 0. Firebase/Functions/Worker/Rules/Hosting 배포 0. 일반 Stage416 client OFF 유지.
- **현재 gate:** 새 exact HEAD 독립 재감사 PASS 전 PR #120 merge, Stage416 개인 1분 활성화, PREVIEW 배포 금지.

---

## CURRENT — Issue #118 감사 FAIL 3건 교정 완료 / 최종 회귀 PASS / 재감사 대기 (2026-10-14 KST)

- **작업 branch:** `gpt56/stage416-lost-click-fix`
- **기준 preview:** `2d282ffb6fb4d9c95f654c782c20a1e2cf2ae922`
- **직전 감사 대상:** `beb6f445ce354b5561519e76239c3d9b3e3a4d97` → GPT-6 독립 감사 **FAIL**.
- **FAIL 1 — 동시 예약 역순 저장:** A가 v100 예약 후 지연되고 B가 v101 예약·저장한 뒤 A가 저장될 때 click 유실 가능. 교정 후 같은 operationId를 유지하면서 관측된 env/global high-water보다 최신 버전으로만 안전 rebase한다.
- **FAIL 1 실행형 재현:** A 예약 → B 예약 → B 저장 → A 저장 순서를 직접 재현. `STAGE416_CONCURRENT_RESERVATION_REBASE_NO_LOST_CLICK=PASS`.
- **FAIL 2 — 환경 간 최종 확정 역전:** 높은 버전 환경이 낮은 버전보다 먼저 Worker/D1/R2로 확정되는 경로를 차단했다. 실제 due settlement에서 현재 환경을 제외한 **다른 두 transient private root만 bounded read**하고, 더 낮은 active window/seal이 있으면 higher seal을 RTDB에 그대로 보존한 채 Cloud Task retry로 대기한다.
- **FAIL 2 실행형 재현:** PREVIEW v101 확정 시도 → TEST v100 존재 → v101 Worker/D1 호출 0 → TEST v100 전달/ACK → PREVIEW v101 전달/ACK. `STAGE416_CROSS_ENV_FINAL_DELIVERY_STRICT_100_101=PASS`, `STAGE416_BLOCKED_HIGHER_WORKER_D1_CALLS=0`.
- **FAIL 3 — 거절된 신규기기 예약 슬롯 잔존:** 새 global device slot을 만든 요청이 최종적으로 DEVICE_LIMIT / TRACK_LIMIT / STALE로 거절된 경우 exact reservation만 조건부 회수한다. accepted/duplicate/PRIOR_WINDOW_NEEDS_SEAL reservation은 삭제하지 않는다. `STAGE416_REJECTED_NEW_DEVICE_RESERVATION_SLOT_RELEASED=PASS`.
- **최종 개발 QA:** Run `38424104197` SUCCESS. Stage416 421/422/423 + callable/server/expired-window + app416 intent + 127/175/178/191/192/197/390/412/413/414 회귀 + app TypeScript + app Build + Functions TypeScript PASS.
- **비용:** 정상 accepted click RTDB changed writes 모델 W2 유지, exact proven duplicate W0 유지. cross-env settlement gate는 **실제 due window 시도당 peer RTDB read 2**만 추가하며 page/update/re-entry IO는 0. rejected 신규기기 cleanup은 거절 상황에서만 exact global reservation RTDB write 최대 1회 추가.
- **관리자 운영값:** live 확인 기준 private=1분 / public=5분 그대로. 이번 후보는 값을 읽거나 활성화하지 않으며 일반 Stage416 client flag는 계속 OFF.
- **변경 없음:** D1 schema/table/key, Worker runtime, Rules, R2 schema, shared user data, migration/backfill/delete 변경 0.
- **배포:** Firebase/Functions/Worker/Rules/Hosting 배포 0. TEST/PRODUCTION 변경 0.
- **현재 gate:** 새 독립 감사 PASS 전 PR #120 merge, preview client activation, 개인 1분 실사용 활성화 금지.

---
## CURRENT — Stage416 lost-click blocker 직접 수정 완료 / QA PASS / 독립 감사 대기 (2026-10-14 KST)

- **작업 branch:** `gpt56/stage416-lost-click-fix`
- **기준 preview:** `2d282ffb6fb4d9c95f654c782c20a1e2cf2ae922`
- **제품/Functions 코드 commit:** `8c61b49234f7d335af1993575bbf7b95ad518b82`
- **목표 한 건:** Issue #118 환경분리 후보의 global version 선할당이 env pending 실제 저장보다 먼저 accepted처럼 재사용되어 same-operation retry에서 click을 잃을 수 있던 blocker 제거.
- **교정 구조:** cross-environment global state는 canonical acceptance가 아니라 **version reservation only**. 같은 operation 재시도는 reservation version을 재사용하지만, 해당 환경 private root의 exact pending/sealed operation 증거가 있어야만 `DUPLICATE_CONFIRMED`를 반환한다.
- **환경분리:** PREVIEW legacy identity 유지, TEST/PRODUCTION callable/task/privateRoot/finalRoot/timing/Worker endpoint는 additive source로 분리. 일반 Stage416 client flag는 계속 OFF.
- **관리자 운영값:** live read-only 확인 기준 private=1분 / public=5분 그대로. 이번 수정은 이 값을 활성화하지 않음.
- **QA:** 임시 검사 commit `d1c5ceda6bdb2397138397f07cc17312cf2459a4`, Run `38419094013` SUCCESS.
- **핵심 PASS:** `STAGE416_GLOBAL_RESERVATION_IS_NOT_ACCEPTANCE`, `STAGE416_PRIOR_SEAL_RETRY_REUSES_VERSION_AND_PERSISTS`, `STAGE416_LIMIT_AND_STALE_REJECTIONS_NEVER_GLOBAL_ACCEPT`, `STAGE416_GLOBAL_ONLY_DUPLICATE_AUTHORITY=0`, PREVIEW→TEST→PRODUCTION→PREVIEW strict version interleaving PASS.
- **비용 보호:** accepted click의 RTDB changed writes 모델 W2, exact proven duplicate changed writes W0, page/update/re-entry IO 0. D1 schema/table/key 변경 0.
- **기존 기능 회귀:** app416 late-accepted quarantine, app415 reload quarantine, app414 stale outbox authority, app410 retained repair, app413 count, app412 stale outbox, 127/175/178/191/192/197/390 회귀 PASS.
- **빌드:** app TypeScript PASS, app Build PASS, Functions TypeScript PASS.
- **배포/데이터:** Firebase/Worker/Rules/D1/R2/Hosting 배포 0. shared user data migration/backfill/delete/overwrite 0. TEST/PRODUCTION 변경 0.
- **현재 gate:** GPT-6 독립 감사 전 merge/activation/deploy 금지.

---
## CURRENT — Stage416 개인 1분 / 공개 5분 서버 설정 확인, lost-click 차단점 단일 작업 진행 중 (2026-10-13 KST)

- 사용자 Master가 관리자 `좋아요 저장·공개 집계 주기`에서 **개인 최종상태 1분 / 공개 공동집계 5분**으로 저장.
- read-only diagnostic trigger `8b0e48a3fdb5cc36369914fba0e96ebf30248384`, Run `38414453319` SUCCESS.
- 실제 shared RTDB 설정 확인: `STAGE416_LIVE_PRIVATE_MINUTES 1`, `STAGE416_LIVE_PUBLIC_MINUTES 5`, `STAGE416_TIMING_READONLY=PASS`.
- 진단 중 D1 write 0, 배포 0. `STAGE416_PRIVATE_ACCEPTANCE_ANY=YES`, `STAGE416_PENDING_069_ANY=NO` 확인.
- 일반 Stage416 client는 여전히 OFF. 현재 app416 좋아요 실사용 경로는 변경/배포하지 않음.
- 현재 단일 차단점: Issue #118 corrected commit `142420...`의 global version 선할당이 env pending 실제 저장보다 먼저 확정되어 same-operation retry에서 click 유실 가능.
- Issue #118에 최신 preview 기준 lost-click 한 건만 Codex 재요청(comment `6148102510`). D1 schema/Worker/release workflow/client activation/deploy 금지.
- 다음: corrected branch/final SHA가 나오면 독립 코드·실행형 verifier 확인. 이 blocker PASS 전 개인 1분 일반 사용자 ON 금지.

---
## CURRENT — app416 사용자 실사용 PASS 처리 / 다음 작업은 5분 공동집계만 진행 (2026-10-13 KST)

- **사용자 판단:** app416 좋아요 실사용감은 현재 수준에서 PASS. 서버 확정 전 짧은 새로고침 과도구간은 원인 파악 완료 상태로 유지하고 추가 수정하지 않음.
- **다음 우선순위:** 기존에 진행하던 **좋아요 5분 공동집계(Stage416 5-minute server aggregation)**를 다시 최우선으로 복귀.
- **운영 UI:** 관리자/Master 앱 설정의 `좋아요 저장·공개 집계 주기` 및 Stage416 검증 패널을 그대로 기준으로 사용.
- **작업 방식:** 한 번에 여러 작업 병행 금지. 5분 공동집계 완료/검증 전 Worker 사용량 감사, 팔로우 비용 최적화, TEST 승격 등 후속 작업 시작 금지.
- **보호:** 현재 app416 실사용 좋아요 즉시 반영/PC↔모바일 동기화/5초 canonical fallback 경로는 정상 기준으로 동결. 정상 기능을 깨면서 5분 집계를 맞추지 않음.

---
## CURRENT — app416 PREVIEW 배포 완료 / 독립 감사 PASS / 실기기 검증 대기 (2026-10-13 KST)

- **독립 감사:** HEAD `d6bfdb02abeb2668cd3fb4f370f9321573f551d3`, 제품 코드 `5b4d50b58fc3072f5fd970a53367746d9cd68222` 기준 GPT-6 독립 재감사 **PASS**. 직전 app415 FAIL 원인인 reload-restored historical Stage416 row의 late `accepted` 권한 부활 경로 제거 확인.
- **배포 trigger commit:** `0c9a0c103769add0cf15567c91d8d2bce9f827c8`.
- **Firebase PREVIEW Hosting Run:** `38389032059` SUCCESS.
- **배포 검증:** TypeScript PASS, Build PASS, 기존 profile/My Likes/follow 회귀 PASS, dormant Stage420 보호 PASS, `FIREBASE_PREVIEW_DEPLOY=PASS`, `PREVIEW_APP_VERSION=416`, `PREVIEW_EXACT_BUILD=PASS`, `TEST_PRODUCTION_UNCHANGED=PASS`.
- **변경 없는 백엔드:** `SHARED_RTDB_RULES_DEPLOY=SKIPPED`. Worker/Functions/Rules/D1/R2/shared user data 변경 0. migration/backfill/delete 0.
- **배포 주소:** `https://preview.soridraw.com/`.
- **비용 구조:** app416 제품 수정은 로컬 상태 권한 판단만 변경. 업데이트/새로고침/재진입 신규 D1/Firestore/Worker data read/write 경로 0. warm revisit R0/W0 회귀검사 유지.
- **사용자 실사용 기확인:** 다른 사용자 공개 좋아요 숫자의 like/unlike 자동 반영은 페이지 이동·새로고침 없이 사용자 실테스트 PASS.
- **현재 남은 합격선:** app416 업데이트 직후 여러 곡 개인 하트 정확성, PC↔mobile 양방향 like/unlike 자동 수렴, 한쪽 refresh 후 유지, 5분 이상 시간경과 후 유지, Explore 재진입 후 유지.
- **TEST / PRODUCTION:** 변경 없음. 사용자 PREVIEW 실기기 PASS 전 TEST 승격 금지. PRODUCTION은 명확한 별도 승인 전 금지.

---
## CURRENT — app416 후보: reload-restored 416 late-accepted 권한 부활 차단 / 자동검증 PASS / 미배포 (2026-10-13 KST)

- **직전 독립 감사:** app415 `5c4d894856acbeea762af24d41db428afdb8c02c` FAIL. reload-restored historical 416 row는 기본 UI/My Likes 권한이 0이었지만, 동일 operationId의 뒤늦은 `accepted` transition이 오면 `markLiveIntent416`으로 격리가 해제되어 stale heart/count/My Likes가 다시 권한을 얻을 수 있는 예외 확인.
- **app416 최소 수정:** `src/services/exploreLikeIntent416.ts`의 late `accepted` branch에서 reload quarantine을 해제하지 않는다. accepted는 exact cleanup/settlement metadata로만 보존. `rejected`는 기존처럼 정리하며, **새로 도착한 실제 live `pending`**만 quarantine을 해제하고 provisional UI 권한을 다시 얻는다.
- **신규 실행형 회귀검사:** reload-restored old pending → same operation late accepted → heart authority 없음 / count detail 없음 / My Likes candidate 없음 / repaint 없음. 이후 newer live pending은 즉시 authority 회복.
- **소스 commit:** `5e5afdc707b1090dd93eb0a60f05dd7391275a70`.
- **감사 누락 케이스 test commit:** `d283549ff9402bca6d5b2181bcadb03862674f81`.
- **앱 버전:** app416 bump `5b4d50b58fc3072f5fd970a53367746d9cd68222`. 이 앱 버전 416은 내부 기능명 Stage416과 별개.
- **최종 Quality Run:** `38388071448` SUCCESS on `5b4d50b58fc3072f5fd970a53367746d9cd68222`. TypeScript PASS, app Build PASS, Functions build PASS, app410 retained repair PASS, app412 stale-outbox quarantine PASS, app414 old-outbox UI quarantine PASS, app390/app141 ordering PASS, app197 warm revisit R0/W0 PASS, live shared RTDB Rules read-only/additive PASS.
- **app416 핵심 PASS:** `APP416_LATE_ACCEPTED_RELOAD_HINT_STAYS_QUARANTINED=PASS`; `APP415_RELOAD_RESTORED_HINT_HAS_NO_UI_OR_MYLIKES_AUTHORITY=PASS`; `APP415_POST_RELOAD_NEW_LIVE_HINT_STILL_FAST=PASS`; `STAGE416_RELOAD_NO_SERVER_WRITE_AND_EXPIRED_UID_SAFE=PASS`.
- **데이터/비용:** 새 D1/Firestore/Worker data read/write 0. cache reset 0, migration/backfill/delete 0, shared user data 변경 0. 기존 5초 canonical batch와 다른 사용자 공개 좋아요 자동 반영 경로 비변경.
- **사용자 실사용 사실:** 다른 사용자 공개 좋아요 like/unlike 자동 반영은 페이지 이동·새로고침 없이 사용자 실테스트 PASS.
- **현재 상태:** **GPT-6 독립 재감사 전 / PREVIEW app416 미배포**. Worker/Functions/Rules/D1/R2/shared user data/main/TEST/PRODUCTION 변경 0. `408_QUALITY=PASS;NO_DEPLOYMENT;NO_SHARED_DATA_CHANGE`.

---
## CURRENT — app415 후보: 업데이트/새로고침 복원 416 임시 하트의 권한 제거 / 자동검증 PASS / 미배포 (2026-10-13 KST)

- **직전 감사:** app414 `preview` HEAD `bc406a37490f7b0f7167dca244be5e4e58c8164d` 독립 감사 FAIL. app412 old-outbox UI quarantine은 유효하지만, 새로고침 후 localStorage에서 복원된 Stage416 임시 하트가 canonical 개인 좋아요보다 우선하거나 app410 retained repair를 막을 가능성이 남아 PREVIEW 배포 보류.
- **사용자 실기기 관찰:** 배포/업데이트 직후 하트가 불안정한 경우가 있으나 일정 시간 뒤 정상 수렴하는 패턴 확인. 반면 **다른 사용자 공개 좋아요 숫자 자동 반영은 실제 like/unlike 모두 페이지 이동·새로고침 없이 정상 PASS**.
- **app415 최소 수정:** `exploreLikeIntent416.ts`에서 reload 전용 localStorage 복원 row를 별도 추적. 복원 row는 삭제하지 않고 exact cleanup/reconciliation을 위해 보존하지만, `readExploreLikeIntent416`, detail/count overlay, My Likes candidate에서 권한 0. app410 same-version retained canonical repair도 더 이상 복원 hint 때문에 막히지 않음.
- **현재 세션 정상 기능 보호:** 새로고침 이후 **새로 들어온 실제 live 416 event**는 restored 표식을 해제하고 즉시 provisional authority를 다시 얻음. 이 기기의 fresh explicit click은 app412 marker가 있는 outbox가 최우선이라 기존 local-first 즉시 하트와 5초 canonical batch를 그대로 유지.
- **데이터/비용:** 캐시 전체 삭제 0, 사용자 데이터 삭제/변환/backfill 0, 새 D1/Firestore/Worker read/write 0. 업데이트 자체가 데이터 서버 읽기를 강제하지 않음. warm revisit R0/W0 유지.
- **app415 source:** `9b9c91c787f2ce9eb3c356f23e99e467e8ff805e`; browser-reload executable test fix `f5fc1e615ebdead04b9a503d9f19b0671507d981`; version 415 commit `0419139b0851e773d0b5ba4dd7f56e4e0f894ad8`.
- **최종 Quality Run:** `38386251533` SUCCESS on `0419139b0851e773d0b5ba4dd7f56e4e0f894ad8`. TypeScript PASS, Build PASS, Functions build PASS, app410 retained repair PASS, app412 stale-outbox quarantine PASS, app414 old-outbox UI quarantine PASS, app390/app141 ordering PASS, app197 warm revisit R0/W0 PASS, live shared RTDB Rules read-only/additive PASS.
- **app415 신규 검증:** `APP415_RELOAD_RESTORED_HINT_HAS_NO_UI_OR_MYLIKES_AUTHORITY=PASS`, `APP415_POST_RELOAD_NEW_LIVE_HINT_STILL_FAST=PASS`, `STAGE416_RELOAD_NO_SERVER_WRITE_AND_EXPIRED_UID_SAFE=PASS`.
- **현재 상태:** **GPT-6 재감사 전 / PREVIEW 미배포**. Worker/Functions/Rules/D1/R2/shared user data/main/TEST/PRODUCTION 변경 0. 최종 자동검사 `408_QUALITY=PASS;NO_DEPLOYMENT;NO_SHARED_DATA_CHANGE`.

---
## CURRENT — app414 후보: 여러 곡 하트가 시간/새로고침 뒤 되돌아가는 공통 로컬 권한 오류 수정 / 미배포 (2026-10-13 KST)

- **사용자 실기기 범위 확대:** app413에서 특정 1곡만의 문제가 아니라 여러 Explore 곡의 개인 하트가 첫 PC↔모바일 동기화 직후에는 맞지만, 일정 시간이 지나거나 한쪽 새로고침 뒤 다시 빈 하트로 바뀌는 현상 확인.
- **app410 대비 코드 대조:** app410 사용자 실기기 PASS 이후 `exploreLikeIntent416.ts`는 변경 0. 현재 `exploreLikeService.ts`의 의미 있는 좋아요 변경은 app412 stale-outbox gate와 app413 count guard 중심.
- **확인된 공통 결함:** app412는 과거 app400~411의 `explicitReplayEligible412` 없는 outbox를 **서버 재전송에서는 격리**했지만, 개인 하트 membership, public count overlay, app410 retained repair blocker, accepted 127 signal blocker, exact personal baseline merge, visible hydration, My Likes candidate, 새 explicit click의 기존 pending 판단에서는 여전히 현재 pending처럼 사용했다.
- **영향:** 공유 D1 canonical relation/공개 count가 정상이어도 기기별 오래된 unmarked outbox가 서버 확정값보다 우선하여 빈/찬 하트를 다시 칠하거나, newer accepted same-account state가 로컬 캐시에 영구 반영되는 것을 막을 수 있다. 이 결함은 특정 곡 1개가 아니라 **과거 격리 row가 남은 곡들에 공통으로 발생 가능**하다.
- **app414 최소 수정:** historical unmarked outbox는 저장소에서 삭제/변환하지 않고 그대로 보존하되 `isExploreLikeActivePending414` / `readActiveLikeOutbox414`를 통해 **현재 명시 클릭(`explicitReplayEligible412=true`)만 UI/동기화 권한**으로 인정한다.
- **보호 범위:** fresh explicit click의 local-first 즉시 하트, 5초 canonical batch, app410 same-version retained repair, 416 same-account 빠른 힌트, My Likes, app413 exact count ACK는 유지. Stage416 client flags는 OFF 유지.
- **데이터/비용:** shared user data 삭제·변환·backfill 0. historical outbox local 삭제 0. 페이지 진입/재진입 추가 Worker/D1/Firestore read/write 0. partial/new-device에서 격리 row가 더 이상 missing-ID 검증을 막지 않으므로 필요한 기존 bounded `/v1/me/likes?trackIds=...` 복구만 허용.
- **소스 commit:** `eb45091bed36960ae6ba4d5e06a5be4b88f70f2f`.
- **회귀검사 보호 commit:** `0f316384683add18d8b800072797640c56b5e8b4`; `verify-127-atomic-personal-like.mjs`에 unmarked row UI authority 0, retained canonical repair 비차단, fresh explicit pending 권한 보존 검사를 추가.
- **버전:** app414 bump commit `3fcff8f4762aae28bcb79357e893e7fd87452793`.
- **공식 좋아요 품질검증:** final candidate `73d70b916b9c5aa5b303b753f0c195f2fc059b2c`, Quality Run `38382577342` SUCCESS. TypeScript PASS, app Build PASS, Functions build PASS, app410 retained repair PASS, app412 stale-outbox write quarantine PASS, app390/app141 ordering PASS, app197 warm re-entry R0/W0 PASS, live shared RTDB Rules read-only/additive preflight PASS.
- **app414 신규 검증:** `414_STALE_OUTBOX_UI_AUTHORITY_QUARANTINED=PASS`, `414_RETAINED_CANONICAL_REPAIR_NOT_BLOCKED=PASS`, `414_FRESH_EXPLICIT_CLICK_AUTHORITY_PRESERVED=PASS`, `414_QUARANTINED_OUTBOX_CANNOT_BLOCK_APP410_RETAINED_REPAIR=PASS`, `APP414_NEW_PUBLIC_TRACK_QUARANTINED_OUTBOX_NO_UI_AUTHORITY=PASS`.
- **검증 중 발견/정리:** app414 의미 변경으로 production helper 일부를 직접 실행하던 기존 verifier fixture가 old outbox를 전부 active pending으로 가정해 순차 실패했으며, 제품 코드 확대 없이 verifier만 새 explicit marker 의미에 맞춰 교정했다. 최종 Quality Run에서 전체 관련 회귀 PASS.
- **현재 상태:** 소스 수정 + 공식 자동검증 완료. **GPT-6 독립 감사 전 / PREVIEW 미배포**. TEST/PRODUCTION 변경 없음. `408_QUALITY=PASS;NO_DEPLOYMENT;NO_SHARED_DATA_CHANGE`.
- **중요:** 이번 수정은 코드상 확인된 공통 결함을 제거한다. 사용자의 시간경과/새로고침 증상을 이것 하나가 100% 전부 설명한다고 실기기 검증 전 확정하지 않는다. app414 배포 후에도 동일 증상이 남으면 다음 후보는 416 reload-restored provisional hint / snapshotPending guard 순서로 좁혀 검사한다.

---
## CURRENT — app413 PREVIEW: 같은 계정 공개 좋아요 1→2 유령 표시 수정 / Worker+Hosting 배포 PASS (2026-10-13 KST)

- **사용자 실기기 신고:** app412에서 `창문을 조금 열고(테스트)`가 empty heart + public count 1인 상태에서 같은 SORiDRAW 계정으로 heart를 1회 클릭하자 filled heart + count 2로 즉시 표시.
- **즉시 live read-only 판정:** Run `38363943947` SUCCESS. 클릭 후에도 canonical D1 `likes` relation=1, `track_stats.like_count=1`, owner-liked=1, q035/q066/q069=0. 즉 같은 계정 relation이 2개 생긴 것이 아니라 **클라이언트 표시만 2로 과대계산**.
- **정확 원인:** stale local membership이 `false`인데 public card count가 이미 1이면 `computeExploreLikeAction127(false,true,1)`이 optimistic count 2를 만든다. 현 legacy W1 `/v1/me/likes/batch` 응답의 `results`는 `legacy-queued` liked 상태만 갖고 exact `likeCount`가 없었고, exact 418 settlement ACK도 그 results를 그대로 반환. 클라이언트는 count 부재 시 `pending.optimisticLikeCount`(2)를 canonical-like display lock/changed-track signal에 재사용할 수 있었음.
- **app413 client 최소 수정:** 새 pure guard `stabilizeExploreLikeOptimisticCount413`. 기존 pending이 없는 첫 explicit click에서 local heart=false + desired=true + current public count>0이면 heart는 즉시 filled로 바꾸되 public count는 현재값을 유지. count=0 첫 like는 기존처럼 즉시 1. 정상 unlike/active pending coalescing은 기존 계산 유지.
- **app413 Worker 최소 수정:** exact 069 batch가 `atomic-drain-batch-418`로 실제 settle된 경우에만 `readExactSettledLikeCounts413`가 그 batch의 changed track IDs(max50)만 PK-bounded D1 SELECT하여 `track_stats.like_count`를 response result에 넣음. page/update/re-entry read 0, whole Feed/profile/account scan 0. count read 실패는 이미 settled된 mutation을 5xx/replay하지 않고 기존 successful ACK를 유지.
- **회귀/비용:** actual changed batch당 count 확인은 max50 changed IDs only. 일반 앱 업데이트/Explore 진입/재진입 추가 D1 read/write 0. D1 schema/migration/backfill/delete 없음. one-account-one-track canonical relation invariant 유지.
- **QA:** source commit `1fd2d6bcef74b78c1700f05e034e1c04f673f406`; verifier alignment `97755c27b8c301598d5b19b2f49d42ff30b4580a`. Quality Run `38364999508` SUCCESS: `413_STALE_EMPTY_HEART_NO_DOUBLE_PUBLIC_COUNT=PASS`, app410 retained repair, app412 stale-outbox quarantine, app390/app141, TypeScript/Build/Functions/Rules regressions PASS. Follow `38364999640` SUCCESS, Stage416 readonly `38364999626` SUCCESS, dormant Worker check `38364999516` SUCCESS.
- **Worker 배포:** 첫 Run `38365285519`은 실제 deploy 전 old verifier107에서 중단(서버 변경 0). verifier contract만 app413 의미로 교정 후 Run `38365460909` SUCCESS. PREVIEW Worker active version `a3635a75-7f94-4c68-add2-46e9abaa644d`; `413_EXACT_CHANGED_TRACK_COUNT_AFTER_SETTLEMENT=PASS`, Feed/Profile/Search smoke PASS, pending035=0/pending069=0, fixed cron clear PASS, TEST/PRODUCTION Workers unchanged PASS.
- **Hosting 배포:** trigger `471b9a5814a977375edcd444bd1ddaac8fcb7ee9`, Run `38365644196` SUCCESS. `PREVIEW_APP_VERSION=413`, `PREVIEW_EXACT_BUILD=PASS`, Firebase PREVIEW Hosting only. shared RTDB Rules SKIPPED, TEST/PRODUCTION unchanged PASS.
- **공유 사용자 데이터:** 변경/삭제/복구 작업 0. 기존 `창문을 조금 열고(테스트)` canonical SORiDRAW like relation 1건은 그대로 유지. app413은 double-display 방지이며 이 existing relation을 임의 삭제하지 않음.
- **사용자 기대값:** app413 업데이트 후 해당 곡은 canonical relation이 이미 1이므로 **filled heart + count 1**이 정상. 사용자가 현재 relation을 해제하려면 filled heart를 1회 unlike하여 empty + 0으로 수렴하는지 확인. 같은 계정에서 다시 2가 보이면 FAIL.
- **Stage416:** 일반 client OFF / Issue #118 HOLD. 이번 app413 incident fix와 분리.

---
## CURRENT — app412 PREVIEW: 과거 Explore 좋아요 outbox 자동 부활 차단 배포 PASS / 기존 잘못 저장된 1건은 보존 (2026-10-13 KST)

- **사용자 신고:** `창문을 조금 열고(테스트)` 카드가 사용자가 누른 적 없는데 공개 likeCount=1, 현재 기기 하트는 empty로 관측.
- **live read-only 사실 확인:** Run `38357167441` / 추가 trace `38357446485` SUCCESS. 정확한 public track 존재=1, canonical `likes` relation=1, `track_stats.like_count=1`. 관계 1건은 곡 owner `SORiDRAW(@soridraw)` 본인 계정. 해당 relation created_at `1791868582575` (2026-10-13 14:16:22 KST). q035/q066/q069 pending=0.
- **Stage416 배제 근거:** owner의 Stage416 persistent acceptance receipt는 version39 / accepted_at `1791864896089` (13:14:56 KST)로 사고 like relation보다 약 61분 앞서며, current legacy queues도 0. 이번 relation 생성 시각과 controlled v39 receipt는 동일 사건으로 보지 않는다.
- **원인:** app409 Auth-ready recovery와 hydration/pagehide/legacy canonical flush가 `retryCount=0` durable outbox를 과거 실험 row와 현재 명시적 클릭으로 구분하지 못했다. 오래된 pending row가 로그인/업데이트/재진입 뒤 자동 canonical batch에 포함될 수 있었음.
- **app412 최소 수정:** `ExploreLikePendingMutation.explicitReplayEligible412` local-only marker 추가. 이 marker는 `setExploreTrackLike`의 **새 명시적 사용자 클릭**에서만 `true`로 저장. Auth-ready recovery, 5초 scheduler, canonical batch selection, visible hydration scheduler, visibility/pagehide exit flush는 marker가 없는 historical app400~411 row를 canonical 서버로 보내지 않음.
- **데이터 보호:** historical unmarked outbox는 삭제/변환하지 않고 local-only quarantine. 사용자가 같은 곡을 다시 명시 클릭하면 새 operation row로 교체되면서 marker가 붙고 기존 정상 5초 canonical 정산/재시작 복구를 사용.
- **정상 기능 보호:** app410 same-version retained local repair, app399 canonical batch, like/unlike, PC↔mobile changed-track signal, app390 conflict/ACK ordering, Stage416 client OFF 모두 회귀 PASS.
- **검증:** Quality Run `38360197897` SUCCESS. `APP412_STALE_OUTBOX_AUTH_RECOVERY_WRITE0=PASS`, `APP412_STALE_OUTBOX_HYDRATION_EXIT_WRITE0=PASS`, `APP412_NEW_EXPLICIT_CLICK_REPLAY_ELIGIBLE=PASS`, `APP412_NO_LOCAL_OUTBOX_DELETION=PASS`, TypeScript/Build/Functions TS/live RTDB Rules read-only audit PASS. Follow Run `38359444129` SUCCESS, Stage416 readonly preflight `38359444123` SUCCESS.
- **PREVIEW 배포:** source/test candidate `5372170e1bef3ed3dc36a0afb8c2952cb8977a9e`; release trigger `8f947cc51d349cb35deac43e2c2bf16ca64534f2`; Firebase PREVIEW Run `38360420805` SUCCESS. `PREVIEW_APP_VERSION=412`, `PREVIEW_EXACT_BUILD=PASS`, Hosting only.
- **비변경:** Worker/Functions/D1/R2/shared RTDB Rules/shared user data/main/TEST/PRODUCTION 변경 0. release에서 shared RTDB Rules SKIPPED, TEST_PRODUCTION_UNCHANGED=PASS.
- **중요:** 이미 잘못 생성된 `창문을 조금 열고(테스트)`의 SORiDRAW canonical like relation 1건은 사용자 원본 데이터이므로 **자동 삭제하지 않았다**. app412 수정은 추가 phantom auto-replay 차단이며 기존 1건 삭제는 별도 명시 승인 필요.
- **실사용 상태:** app412 PC/모바일 업데이트 후 '아무 클릭 없이 새 phantom canonical like가 더 생기지 않음'은 사용자 실기기 검증 전. 기존 사고 곡 count=1은 의도적으로 그대로 남아 있으므로 이 숫자 자체를 app412 실패로 해석하지 않는다.

---
## CURRENT — Issue #118 global-version correction audit FAIL / lost-click blocker (2026-10-13 KST)

- Codex corrected branch `codex/stage416-global-version`, commit `1424204006072b0ffff78b34bb0fe4df96218688` 생성. 공식 Codex session은 `couldn't complete`로 종료했고 PR/CI 없음.
- correction은 shared `privateLikeGlobalVersion416/{uid}` sequencer를 추가해 cross-env monotonic version 충돌을 피하려 했고, synthetic interleaving verifier도 추가함.
- **독립 감사 FAIL:** global version allocation이 environment private-root acceptance보다 먼저 commit됨. env transaction이 `PRIOR_WINDOW_NEEDS_SEAL`/DEVICE_LIMIT/TRACK_LIMIT 등으로 pending 저장을 거절해도 global sequencer는 operation을 accepted처럼 기억할 수 있음.
- 같은 operation 재시도 시 `GLOBAL_DUPLICATE_CONFIRMED`가 먼저 반환되어 env pending write를 건너뛸 수 있어 실제 좋아요 intent 유실 위험.
- Issue #118에 lost-click blocker 교정 지시 완료. env acceptance가 실제 성립하기 전에는 global duplicate-confirmed/accepted receipt로 승격되지 않도록 bounded crash-safe protocol 필요.
- 기존 `142420...` 및 이전 A/B branch 모두 merge/deploy 금지.
- preview product code/functions/worker/D1/R2/Rules/Hosting, TEST, PRODUCTION, shared user data 변경 0. 일반 Stage416 client OFF 유지.

---
## CURRENT — Issue #118 Codex 산출물 2개 감사 / cross-env version collision로 merge BLOCKED (2026-10-13 KST)

- **Codex 공식 상태:** Issue #118 bot session은 `Codex couldn't complete this request`로 종료. Draft PR 없음.
- **남은 산출물:** A `codex/issue-118-stage416-env-isolation` / `e4d36ba87aee475889f7f0ebe67c73ded33ca20d` (current preview `2ea0e6f...` 기반), B `codex/stage416-env-isolation` / `47c639f8982a2c4d3f77738c45496db1e3d084c5` (이전 `a80b0e5...` 기반).
- **A 감사:** callable/task/root/timing/Worker endpoint는 환경 분리했지만 final receipt Function/final RTDB root가 PREVIEW 단일 identity로 남아 end-to-end isolation 불완전.
- **B 감사:** A보다 나아 final receipt Function + final RTDB root까지 PREVIEW/TEST/PRODUCTION별로 분리. 그러나 **critical version collision** 존재.
- **critical blocker:** 각 env private root가 독립 `version=1,2,...`를 생성하지만 shared D1 `explore_like_private_acceptance_416`는 `user_uid`별로 `excluded.version > current.version`만 허용하고 shared personal R2도 `privateLikeVersion416` monotonic version을 사용. 따라서 PREVIEW에서 이미 v39인 사용자의 TEST v1/PROD v1 settlement는 stale로 거부될 수 있음.
- **판정:** A/B 모두 merge/deploy 금지. Issue #118에 환경별 transient isolation은 유지하되 uid별 canonical settlement version은 세 환경 전체에서 strictly increasing이 되도록 교정 지시 완료. D1 schema/user data migration 없이 해결해야 함.
- **비변경:** preview product code/functions/worker/D1/R2/Rules/Hosting, TEST, PRODUCTION, shared user data 변경 0. 일반 Stage416 client flags OFF 유지.

---
## CURRENT — Stage416 release contract 감사 FAIL / environment-isolated transient backend 선행 필요 (2026-10-13 KST)

- **Issue #117 Codex 결과:** 공식 세션은 실패했지만 두 source branch가 남음: A `codex/issue-117-functions-promotion` / `9b1abe00c12a8412fa65a5b0960764dd51c78b8b`, B `codex/stage416-functions-promotion-contract` / `97859b162ac5a48fd3ff306991df39cad61fcbb4`.
- **독립 감사 판정:** 두 안 모두 merge 금지. A는 TEST/PRODUCTION 실제 Functions 승격 단계가 없고, B는 TEST deploy만 있으며 PRODUCTION deploy가 없음.
- **구조적 차단점:** 현재 `src/firebase.js`는 PREVIEW/TEST/PRODUCTION host 모두 Firebase project `soridraw-app-866a5`와 같은 `getFunctions(app,'us-central1')`를 사용하며 Stage416 client transport는 callable name `recordPrivateLike416` 고정. settle source도 single task target `stage416SettlePrivateWindowCandidate`이고 TEST/PRODUCTION용 별도 runtime identity가 없음. 같은 이름을 같은 Firebase project에 재배포하면 환경별 승격이 아니라 기존 shared Function 덮어쓰기.
- **Worker routing 위험:** settle runtime은 `SORIDRAW_PRIVATE_BATCH416_WORKER_URL` 미설정 시 PREVIEW Worker endpoint로 fallback. TEST/PRODUCTION 독립 Function identity 없이 release workflow만 추가하면 wrong-environment Worker routing 가능.
- **결론:** user canonical likes/D1는 계속 공유하되 Stage416 transient RTDB window/pending/sealed, timing config, callable/task runtime identity는 환경별로 additive 분리해야 함. 기존 PREVIEW controlled path는 호환 유지.
- **새 선행 작업:** Issue #118 `Stage416 environment-isolated transient backend prerequisite` 생성 및 Codex 요청. Release Controller #117 수정은 #118 완료/독립 감사 전 보류.
- **비변경:** 두 Codex branch 모두 preview에 merge 안 됨. 실제 Functions/Worker/D1/R2/Rules/Hosting/user data/TEST/PRODUCTION 변경 0. 일반 Stage416 client OFF 유지.

---
## CURRENT — Stage416 bounded WAITING retry PREVIEW 배포 PASS / activation 차단점 1개 남음 (2026-10-13 KST)

- **Codex source:** Issue #115 branch `codex/issue-115-bounded-prior-seal-retry`, commit `e0ec9c86e0634e588b74d8f265a088ec240bdc10`; PR #116로 `preview` merge commit `73e1ac8dbdb3c77794a60adc4fd2db99cc2cf46f`.
- **독립 QA:** Run `38348077284` SUCCESS. `STAGE416_WAITING_PRIOR_SEAL_SAME_TASK_BOUNDED_RETRY=PASS`, `STAGE416_WAITING_PRIOR_SEAL_PRESERVES_NEWER_WINDOW=PASS`, 기존 ACK/EMPTY/NOT_DUE/app410/frozen like, Functions TypeScript, app TypeScript, Build, RTDB Rules audit PASS.
- **동작 변경:** `WAITING_FOR_PRIOR_SEAL`은 더 이상 60초마다 새 Cloud Task를 만들지 않고 fail-closed하여 동일 Cloud Task의 기존 `maxAttempts=25`, `30~3600s` backoff를 사용. `NOT_DUE`의 exact later deadline +1s reschedule은 유지. newer window/pending은 실패 동안 변경하지 않음.
- **배포 Workflow 첫 시도:** Run `38348257733` FAIL, 실제 Function 배포 전 preflight에서 중단. 원인은 제품 오류가 아니라 workflow가 이전 source literal `result.reason==='NOT_DUE'?1_000:0`을 고정 검사하던 release guard drift. 서버 변경 0.
- **배포 guard 별도 수정:** commit `66362eac78e082135764af7219b414acd8a29604`에서 기존 workflow의 preflight를 새 의미에 맞게 강화: WAITING 분기+throw, NOT_DUE 분기+1s deadline을 각각 명시 확인. 제품 코드와 분리.
- **PREVIEW 단일 Function 배포:** trigger `60ba858ffbe1fcc69631ebc46d955d7685f638b9`, Run `38348348201` SUCCESS. `stage416SettlePrivateWindowCandidate` 한 Function만 교체. Hosting/Worker/D1/R2/RTDB Rules/recordPrivateLike416/shared user data/main/production 변경 없음.
- **사후 read-only:** trigger `ad1dcc342cb42e2dbea489369159bf780d2da28d`, Run `38348670497` SUCCESS. Function ACTIVE, Eventarc condition 0, Queue RUNNING, PREVIEW Worker↔shared D1 match, private acceptance YES, pending069 NO, D1 mutation 0, EMPTY last remains 03:11:40 UTC.
- **판정:** controlled E2E backend 4/4 PASS + WAITING 비용 안전성 PASS. 일반 Stage416 client는 여전히 OFF.
- **남은 activation 차단점:** 고정 TEST→PRODUCTION promotion workflow가 Firebase Functions를 release component로 포함하지 않아 PREVIEW에서 검증된 `recordPrivateLike416`/`stage416SettlePrivateWindowCandidate` exact artifact와 환경별 Worker endpoint/secret contract를 TEST/PRODUCTION으로 동일 승격할 수 없음. 이 release-system gap 해결 전 일반 activation/TEST 승격 금지.

---
## CURRENT — Stage416 WAITING_FOR_PRIOR_SEAL bounded retry source 완료 / 배포 없음 (2026-10-13 KST)

- **기준:** 최신 `preview` HEAD `26b7a63f98bdef691bae63e9bf8909d1f2d79ad7`의 Issue #115 한정 수정.
- **최소 수정:** `WAITING_FOR_PRIOR_SEAL`은 더 이상 60초 뒤 새 Cloud Task를 enqueue하거나 현재 invocation을 성공 종료하지 않는다. `416_WAITING_FOR_PRIOR_SEAL`로 fail-closed하여 동일 Task가 기존 `retryConfig.maxAttempts=25`와 30~3600초 backoff를 사용한다.
- **NOT_DUE 보호:** RTDB의 exact later deadline에 기존 +1초 cushion을 더한 새 task reschedule은 그대로 유지한다.
- **데이터 보호:** WAITING 실패 시 prior frozen seal, newer window, pending rows를 변경하지 않는다. prior ACK가 해소되면 동일 task retry가 보존된 newer window를 DELIVERED할 수 있고, 플랫폼 retry 소진 뒤에도 다음 authenticated click의 기존 expired-window repair 입력이 남는다.
- **비용/범위:** WAITING 1회당 신규 enqueue 0. 정상 페이지/업데이트/re-entry IO, Feed/profile scan, Worker/D1/R2/Rules/Hosting, shared user data, 일반 app410 좋아요 경로 변경 0. Stage416 일반 client flag는 OFF 유지.
- **릴리스 상태:** source/test/docs만 수정. PREVIEW 포함 Functions 배포 0, TEST/PRODUCTION 변경 0. 독립 감사와 별도 릴리스 판단 전 activation/승격 금지.

---
## CURRENT — Stage416 controlled E2E PASS / activation 독립 감사 FAIL (비용·승격 안전성) (2026-10-13 KST)

- **감사 대상:** `preview` HEAD 기준 controlled E2E PASS 뒤 제품 source `f2aa1dd88cd8cafe48be290423d2481fa50f4869` + 배포/진단 증거 `38344204076`, `38344369373`, `38346090880`. `WORK_AUDIT_CHECKLIST.md` 기준 코드 수정 없이 독립 검토.
- **기능 회귀:** Stage416 변경 diff는 `functions/src/exploreLikePrivateServerClick416.ts`, `functions/src/exploreLikePrivateSeal416.ts`와 관련 verifier에 한정. UI/Music Note/Library/Feed/profile 코드 변경 0. app411 일반 client는 `STAGE416_PRIVATE_FIVE_MINUTE_ACTIVE=false`, `STAGE416_SHARED_RTDB_BATCH_ACTIVE=false` 유지.
- **controlled E2E:** live `accepted → window → Scheduler/Eventarc → due Task → Worker/D1 acceptance → final receipt → exact ACK` 4/4 PASS. stale EMPTY 및 ACK_STILL_PENDING 수정은 실제 서버에서 재발 0 확인.
- **AUDIT FAIL 1 — unbounded WAITING chain:** `dispatchPrivateWindowTask416`의 `WAITING_FOR_PRIOR_SEAL`은 60초 뒤 새 Cloud Task를 enqueue하고 현재 Task는 성공 종료. `PrivateWindowTask416`에는 attempt/age cap이 없고 새 scheduleTime마다 새 task id가 생성되므로 `retryConfig.maxAttempts=25`가 이 수동 chain 전체를 제한하지 못함. live 증거로 prior ACK 고착 중 version39 task가 03:46:54~04:14:56 매분 `RESCHEDULED`되어 28회 누적. 장기 장애 시 사용자 변경 없이 UID당 최대 1,440 Task/day 수준으로 계속 증가 가능하여 10만 사용자 비용 철학 위반.
- **AUDIT FAIL 2 — TEST/PRODUCTION Functions promotion gap:** 고정 `.github/workflows/soridraw-release-promotion.yml`은 주석/구성상 Firebase Functions/Rules를 release component로 배포하지 않음. Stage416 Function 패치는 PREVIEW 전용 `.github/workflows/stage416-preview-settle-one-function.yml`로만 배포됨. 따라서 일반 client activation을 TEST/PRODUCTION으로 승격할 exact Function artifact/env contract가 현재 고정 승격 경로에 없음. `stage416SettlePrivateWindowCandidate` source fallback endpoint도 PREVIEW Worker URL이므로 환경별 binding 검증 전 승격 불가.
- **비용 구조 중 PASS:** normal page/update/re-entry에는 Stage416 client OFF라 추가 IO 0. 실제 handoff는 changed tracks only; D1 acceptance는 one receipt + `ceil(changed/50)` queue rows(1 track=W2, 최대 256 tracks=7 intake rows)로 전체 Feed/전체 사용자 수와 무관한 bounded changed-item 구조. final canonical read도 exact changed IDs `WHERE id IN (...)`; whole Feed/profile scan 없음.
- **데이터 안전:** migration/backfill/delete/reset 없음. shared D1/R2/Rules/Hosting/main/production 비변경. final diagnostic read-only D1 write 0.
- **판정:** controlled backend proof는 PASS지만 **일반 Stage416 activation / TEST 승격은 FAIL**. 현재 app410/app411 사용자 경로는 OFF 유지하므로 현 사용자 기능에 신규 영향 없음.

---
## CURRENT — Stage416 controlled E2E live PASS / exact ACK 자연 재시도 성공 (2026-10-13 KST)

- **최종 read-only Run:** `38346090880` SUCCESS. ACK patch 배포 `38344369373` 이후 old Task의 자연 backoff 재시도가 실제 발생했고, 새 `416_SEAL_ACK_STILL_PENDING` 오류는 0. 마지막 ACK error는 배포 전 `03:58:21 UTC`.
- **old frozen seal 정리 증거:** `04:14:21` Settle HTTP204 직후 `04:14:28` final receipt Function HTTP200. 이전 500/error 재발 없이 exact frozen seal ACK가 새 코드에서 정리된 시간 흐름과 일치.
- **version39 final 정산 증거:** prior ACK 해소 뒤 `04:14:56` Settle HTTP204, `04:15:04` final receipt Function HTTP200. 그 이후 같은 window의 매분 reschedule가 더 이상 관측되지 않음.
- **stale EMPTY 회귀 없음:** EMPTY 마지막 시각은 계속 `03:11:40 UTC`; ACK patch 이후 신규 EMPTY 0.
- **canonical 상태:** `STAGE416_PRIVATE_ACCEPTANCE_ANY=YES`, `STAGE416_PENDING_069_ANY=NO`, PREVIEW Worker↔shared D1 binding 정상. read-only audit D1 write 0.
- **controlled E2E 판정:** `accepted → RTDB window → Scheduler/Eventarc → due Task → Worker/D1 persistent acceptance → final receipt → exact RTDB seal ACK`를 한 controlled flow에서 실서버로 증명. **controlled E2E 4/4 PASS**.
- **보호 상태:** app410 frozen likes, app411 일반 사용자 Stage416 client OFF, Worker/D1/R2/Rules/Hosting/main/production 비변경. 공유 사용자 원본 변경/삭제/백필 없음.
- **릴리스 의미:** 이 PASS는 backend controlled gate의 성공이며 일반 사용자 5분 client path를 즉시 ON한다는 뜻은 아님. 다음 단계는 independent audit + 비용/회귀 기준 확인 후 activation 후보를 별도 설계.

---
## CURRENT — Stage416 exact frozen-seal ACK patch PREVIEW 배포 완료 / old Task backoff 재시도 대기 (2026-10-13 KST)

- **확정 live blocker:** version39 due 이후 stale EMPTY는 재발 0이었으나, old frozen seal ACK가 `416_SEAL_ACK_STILL_PENDING`으로 반복되어 version39 window가 WAITING_FOR_PRIOR_SEAL 계열 reschedule에 고착.
- **원인:** `acknowledgeUserPrivateSeal416`도 local RTDB transaction view에 exact seal이 없을 때 `undefined`로 abort하여 서버 conflict compare 전에 false가 될 수 있었음. 직후 exact `sealed` read에서는 동일 seal이 살아 있어 coordinator가 `416_SEAL_ACK_STILL_PENDING`을 던지는 live 증거와 일치.
- **최소 수정:** source `a3079e84...`에서 ACK mismatch를 same-value no-op transaction probe로 바꿔 server reconciliation 후 **동일 id+version일 때만** `sealed:null`. 첫 QA `38343993434` FAIL은 genuinely-aborted transaction의 기존 fallback을 예외로 바꾼 회귀. 최종 `f2aa1dd88cd8cafe48be290423d2481fa50f4869`에서 aborted transaction은 다시 `false`를 반환해 기존 exact read + bounded Task retry 안전장치 유지.
- **검증:** Quality Run `38344204076` SUCCESS. `STAGE416_STALE_ACK_TRANSACTION_RECONCILES_EXACT_SEAL_ONLY=PASS`, `STAGE416_SERVER_SEAL_ACK_RETRY_CANNOT_DROP_NEW_CLICK=PASS`, Functions/app TypeScript, Build, app410 frozen likes, RTDB live Rules audit PASS. 배포/공유데이터 변경 0.
- **PREVIEW 단일 Function 배포:** trigger `46e942247d1aee4d1395882b745199c162f4c1eb`, Run `38344369373` SUCCESS. `stage416SettlePrivateWindowCandidate`만 교체. `PREVIEW_ONE_APPROVED_FUNCTION_DEPLOY=PASS`, postflight PASS, main/production unchanged, Worker/D1/R2/Rules/Hosting/shared data 변경 0.
- **배포 후 read-only Run:** `38344713907` SUCCESS. 배포 완료 04:03:13 UTC 이후 04:03:55 / 04:04:55 Settle HTTP204가 있으나 새 `416_SEAL_ACK_STILL_PENDING` error는 아직 0. 기존 old Task의 마지막 500은 03:58:13 / safe error 03:58:21로 **배포 전**. 새 EMPTY도 03:11:40 이후 0. D1 private acceptance YES, pending069 NO.
- **현재 대기 이유:** old failed Task는 Cloud Tasks exponential backoff 중. 과거 간격 50s→68s→128s→247s→488s로 늘어 다음 old-task retry는 대략 04:14 UTC 전후 추정. 강제 Task 실행 금지; 자연 재시도에서 새 ACK 코드가 exact seal을 지우는지 확인.
- **사용자 조작:** 없음. 버튼/좋아요/새로고침 불필요.
- **판정:** ACK source/test/deploy는 PASS, live old-task retry proof는 **대기**. Stage416 전체 완료 선언 금지.

---
## CURRENT — version39 due 정산: EMPTY 재발 0 / D1 receipt 유지 / frozen seal ACK 고착으로 final FAIL (2026-10-13 KST)

- **due 후 read-only Run:** `38343738803` SUCCESS. version39 accepted 시각 03:41:54 UTC, Scheduler 03:41:55 HTTP200, 5분 due 이후 Settle 03:46:54부터 매분 HTTP204 reschedule 관측.
- **개선 확인:** 새 `EMPTY`는 03:11:40 이후 추가 0. 이전 stale EMPTY 문제는 이번 실증에서는 재발하지 않음.
- **canonical 전달:** shared D1 `STAGE416_PRIVATE_ACCEPTANCE_ANY=YES`, pending069=NO 유지. final receipt Function HTTP200이 03:42:09, 03:42:50, 03:43:57, 03:46:05, 03:50:12에 관측됨.
- **현재 최초 차단점:** `stage416SettlePrivateWindowCandidate`가 `416_SEAL_ACK_STILL_PENDING`으로 03:42:12, 03:42:50, 03:43:58, 03:46:05, 03:50:13 총 5회 오류. version39 due Task는 prior frozen seal ACK 대기 때문에 03:46:54 이후 매분 reschedule되어 final settle 완료 못함.
- **판정:** RTDB stale EMPTY 수정은 실서버 PASS. Stage416 controlled E2E 전체는 **FAIL / ACK 단계 미완료**. 다음 수정 범위는 exact frozen seal ACK transaction 한 곳뿐이며, 사용자 추가 클릭/Task force-run/data reset 금지.
- **보호:** app410 frozen likes, app411 Hosting, Worker/D1/R2/Rules/shared user data/main/production 비변경. 진단 자체 D1 write 0.

---
## CURRENT — app411 controlled retry ACCEPTED / prior expired window D1 receipt 생성 / final ACK pending (2026-10-13 KST)

- **사용자 화면 실증:** same-operation controlled retry가 `ACCEPTED`, receipt valid, version 39, local outbox server registered complete로 전환. 이전 `PRIOR_WINDOW_NEEDS_SEAL` 반복에서 탈출.
- **즉시 read-only Run:** `38342979008` SUCCESS. recordPrivateLike416 03:41:51~54 UTC 요청, 새 Scheduler onCreate `03:41:55 HTTP200` 확인. `STAGE416_PRIVATE_ACCEPTANCE_ANY=YES`, `PENDING_069_ANY=NO`, D1 mutation audit write 0.
- **prior expired window canonical 전달:** public accepted signal max `03:41:52.165 UTC`; final receipt Function 03:42:09 / 03:42:50 HTTP200. 즉 Worker/D1 persistent acceptance + final callback 경로가 실제 실서버에서 처음 확인됨.
- **남은 차단점:** Settle Task에서 `416_SEAL_ACK_STILL_PENDING` 발생, 03:41:52 / 03:42:42 HTTP500 bounded retry. 이는 exact durable receipt 이후 RTDB frozen seal ACK가 아직 정리되지 않았다는 의미. 데이터 삭제/강제 ACK/Task force-run 금지.
- **새 version 39 window:** Scheduler 생성 확인. privateMinutes 기본 5분 due 이후 new window Settle이 prior ACK 대기에서 벗어나 정상 DELIVERED되는지 확인 필요.
- **판정:** controlled E2E 즉시 접수/이전 창 canonical delivery는 PASS, 전체 final ACK는 아직 미완료. Stage416 전체 진행률은 1/4·25% 유지, controlled E2E 3/4·75% 유지.
- **보호:** app410 frozen likes / app399 canonical batch / app409 recovery / app410 retained repair / follow / My Likes / Studio heart / UI 변경 없음. Worker/D1/R2/Rules/Hosting/main/production 비변경.

---

## CURRENT — Stage416 RTDB transaction reconciliation PREVIEW dual-function 배포 완료 / same-operation 재실행 대기 (2026-10-13 KST)

- **사용자 실증 실패 기준:** app411 Master controlled proof의 same-operation 재시도는 최종 8회까지 `PRIOR_WINDOW_NEEDS_SEAL`, receipt 미확정, outbox 등록 대기. 재시도 직후 read-only Run `38340849113`에서 03:11:38 UTC Settle HTTP204 뒤 03:11:40 UTC `EMPTY`가 새로 확인됐고 shared D1 `explore_like_private_acceptance_416`=NO, pending069=NO.
- **원인 수정 방향:** Admin RTDB transaction callback이 local cache에서 시작한 뒤 `undefined`로 abort하면 서버 conflict compare 전에 판정이 끝날 수 있으며, `.get()`으로 cache를 데운 뒤 같은 transaction을 재호출하는 방식은 실서버에서 충분하지 않았음. 서버 상태를 바꾸지 않는 exact same-value transaction probe로 RTDB 자체 conflict reconciliation을 강제하되, **실제 stale gate 두 군데만** 적용: private click의 `PRIOR_WINDOW_NEEDS_SEAL`, settle의 `EMPTY`.
- **비용/기능 보호:** 정상 accepted click, duplicate/stale/limit abort, NOT_DUE, ACK 경로는 기존 의미와 상태변경 write 계약 유지. 일반 app410 좋아요 동결 경로 및 app411 Hosting/UI 변경 0. Worker/D1/R2/RTDB Rules/shared user data 변경 0.
- **구현/검증:** 초기 broad 후보 `547ff376...`과 축소 후보 `ea585cf...`는 각각 기존 W0 테스트가 범위를 과하게 잡았음을 발견하여 FAIL로 중단. 최종 코드/검사 기준 `59917f17072fd0ef970b836203aa2e8a882bbf17`. Quality Run `38341523036` **SUCCESS**: Stage416 stale reconciliation, Functions TypeScript, 앱 TypeScript, Build, app410 frozen likes, RTDB Rules audit PASS.
- **PREVIEW Function 배포:** settle 전용 trigger `b67ac85a02aae7fc6d340e09b32164dc28620299` / Run `38341722912` **SUCCESS**. private click 전용 trigger `9f0067e4c8c220a198f86cc2bf5a039f0c09a20d` / Run `38342074694` **SUCCESS**. 기존 Function 두 개만 교체, Hosting/Worker/D1/R2/Rules/main/production 변경 없음.
- **배포 후 read-only 기준선:** diagnostic trigger `019cd99c112dc8c2462e9285c76532cb4cbaf07b` / Run `38342504423` **SUCCESS**. Scheduler ACTIVE, Eventarc condition 0, Task Queue RUNNING, PREVIEW Worker shared-D1 binding match, 최근 새 Callable/Settle 요청 0, private acceptance NO, pending069 NO, D1 mutation 0.
- **다음 사용자 액션:** 현재 app411 Master 패널의 **같은 1회 검증 재시도**를 딱 1회 실행. 새 좋아요 클릭/새로고침/새 operation 생성 금지. 이번에는 기존 expired window가 Task에서 `EMPTY`로 빠지지 않고 seal→Worker/D1 receipt까지 진행한 뒤 같은 operation이 ACCEPTED되어 새 window를 생성해야 함.
- **PASS 게이트:** 동일 operation 시간창에서 PRIOR recovery → Settle DELIVERED → shared D1 persistent acceptance receipt YES → final callback/ACK → pending069 소진을 read-only로 확인해야 함. 실패 시 추가 반복 클릭 없이 즉시 중단하고 새 최초 단절점만 분석.
- **진행률:** Stage416 전체 **1/4·25%**, 앱 속도 **5/5·100%**, controlled E2E **3/4·75%**. 실서버 persistent receipt/final ACK 전 4/4 금지.

---

## CURRENT — app411 controlled click exposed Task stale-empty bug / settle fix PREVIEW deployed / same operation retry pending (2026-10-13 KST)

- **사용자 controlled click 실증:** 사용자 Master가 app411 `Stage416 서버 1회 검증` 실행. privacy-safe request timeline Run `38338306114`에서 `recordPrivateLike416` POST가 `02:39:58 → 02:40:00 → 02:40:06 → 02:40:16 UTC`에 4회 발생. 기존 bounded retry 2s/5s/10s 간격과 정확히 일치하여 같은 operation이 `PRIOR_WINDOW_NEEDS_SEAL` 분기를 반복한 것으로 해석 가능. 같은 구간 새 Scheduler onCreate는 0.
- **Task 실패 실증:** 같은 구간 settle Task HTTP204는 02:39:58 / 02:40:01, 결과는 EMPTY. 이 두 Task는 Callable repair가 만든 exact expired-window recovery와 시간상 일치. shared D1 Stage416 persistent acceptance receipt는 계속 NO, pending069 NO.
- **확정 원인:** `sealUserPrivateLikes416`도 RTDB transaction callback이 local cache에서 시작하는데, Task service local cache가 empty일 경우 `!value?.window → return undefined`로 transaction을 즉시 abort하고 서버 상태 비교 없이 `EMPTY`를 반환할 수 있었음. 따라서 Callable은 실제 expired window를 보고 repair Task를 만들지만 Task는 local empty cache만 보고 종료하는 반복이 가능.
- **source fix:** `a8465eff8d43dc0876ae933ceeb6e1e05c45f5f7` + test correction `545853592460d9c7c1b5c90047aa3adcdc12315f`. 오직 `disposition.reason==='EMPTY'`인 aborted seal에서만 `privateRef.get()`으로 authoritative RTDB state를 1회 refresh하고 동일 expectedWindowId/nowMs로 한 번 재판정. 정상 due seal은 extra authoritative read 0.
- **재현 테스트:** 첫 QA `38338587746` FAIL은 테스트가 이미 소비된 deviceSequence 1을 새 click처럼 재사용한 verifier 오류. 제품 fix는 유지. 캡처된 due server state를 그대로 써 Task stale-empty만 재현하도록 정정 후 Quality Run `38338706914` **SUCCESS**. `STAGE416_SETTLE_STALE_EMPTY_CACHE_REFRESH_DELIVERS_REAL_WINDOW=PASS`, `STAGE416_NORMAL_DUE_SETTLE_EXTRA_AUTHORITATIVE_READ=0`, Functions TypeScript/app TypeScript/Build/frozen like regressions/Rules audit PASS.
- **PREVIEW backend 배포:** single Function trigger `7cad1f74027512db0eb93cbd78dda777c5e38892`; Run `38338926688` **SUCCESS**. `stage416SettlePrivateWindowCandidate`만 source `54585359...`로 교체. `recordPrivateLike416`, app411 Hosting, Worker, D1/R2, RTDB Rules, shared user data 변경 0. main/production unchanged PASS.
- **현재 행동:** 사용자는 페이지/좋아요를 건드리지 말고 app411 Master 패널의 `같은 1회 검증 재시도`를 **1회만** 눌러 기존 operation/deviceSequence를 재사용. retry 성공 시 expired old window가 새 settle fix로 Worker/D1까지 전달된 뒤 동일 operation이 새 window로 ACCEPTED되어야 함.
- **진행률:** Stage416 전체 **1/4·25%**; 앱 속도 **5/5·100%**; 세부 작업 `Stage416 controlled E2E proof gate` **3/4·75%**. same-operation retry 이후 Scheduler→due Task→D1 persistent receipt→final ACK를 확인하기 전 4/4로 올리지 않음.

---

## CURRENT — app411 Master controlled Stage416 E2E gate PREVIEW 배포 / 실실행 1회 대기 (2026-10-13 KST)

- **일반 사용자 보호:** app410에서 사용자 실기기 PASS한 Explore 좋아요 동작은 그대로 유지. app411은 **Master 앱 설정 진단 UI/전용 service만 추가**했고 일반 Explore click/outbox/canonical app399 batch/app409 recovery/app410 retained repair 코드는 변경하지 않음. Stage416 일반 client flags 계속 OFF.
- **구현:** product `b6bec3174dd29d8ca4fd0d83977055f2f4d72b91` + one-track read 최적화 `4707a0ab32717eead72be43b0782c19309306e9c` + verifier 정정 `69416c86c209ce05b8e80de320b3cb788e9f1542`. 새 `src/services/stage416ControlledProof416.ts`와 기존 Master `Stage416LikeBatchMasterPanel`만 연결.
- **controlled gate 안전조건:** server-side `masterGetLikeBatchTiming416` 성공이 먼저 필요. 이 기기의 기존 canonical-liked 후보 1곡만 사용하고 `/v1/me/likes?trackIds=<exact one>`로 실제 `liked=true`를 **최대 1회 확인**. 같은 `liked=true`만 Stage416에 전송하므로 사용자 최종 선택/공개 count를 의도적으로 바꾸지 않는 no-op 목표. operation/device sequence를 localStorage에 먼저 고정하고 재시도도 같은 operation만 사용. prior expired window는 기존 2s/5s/10s bounded retry helper 재사용. polling/whole scan/새 schema 없음.
- **QA:** 최초 `4707a0a...` Run `38336678399` FAIL은 verifier가 비용 최적화 전 destructuring 문자열을 찾던 검사 오류. 제품 순서는 실제로 Master→prepare→private callable이었음. verifier만 정정 후 Quality Run `38336802234` **SUCCESS**. `STAGE416_MASTER_CONTROLLED_E2E_ONE_OPERATION_GATE=PASS`, exact one-track canonical check PASS, general Explore path unchanged PASS, no new schema/polling PASS, Functions TypeScript/app TypeScript/Build/frozen like regressions/RTDB Rules audit PASS. Follow-only Run `38336581227` SUCCESS.
- **PREVIEW app411:** release trigger `f557c163ad1bae14c879fe69556674b0645377b1`; Hosting Run `38336992721` **SUCCESS**. `preview.soridraw.com` remote `app-version=411`, exact build PASS. shared RTDB Rules SKIPPED. Functions/Worker/D1/R2/shared data는 app411 Hosting 배포에서 변경 0. TEST/PRODUCTION unchanged PASS.
- **pre-click live baseline:** Readonly Run `38337210526` SUCCESS. `STAGE416_PRIVATE_ACCEPTANCE_ANY=NO`, `PENDING_069_ANY=NO`. 과거 24h Scheduler 2 / Settle 67 / logging-era EMPTY 65 상태 유지. 따라서 다음 persistent acceptance receipt가 생기면 app411 controlled operation과 시간상 분리 확인 가능.
- **비용:** 일반 업데이트/방문/페이지 이동 추가 server read/write 0. Master proof 실행 1회에만 Master 권한 확인 + exact membership 1곡 bounded read + 기존 Stage416 O(1) server path. 전체 liked list/feed/catalog scan 없음.
- **진행률:** Stage416 전체 **1/4·25%**; 앱 속도 **5/5·100%**; 세부 작업 `Stage416 controlled E2E proof gate` **3/4·75%**. 남은 1단계는 로그인된 Master가 app411 앱 설정에서 controlled proof를 1회 실행하고, due 이후 D1 receipt/final callback을 read-only로 확인하는 것.
- **사용자 실행 위치:** PREVIEW → 관리자 `앱 설정` → `좋아요 저장·공개 집계 주기` → 아래 `캐시 진단 표시` ON → `Stage416 서버 1회 검증`. raw UID/trackId/opId는 UI/로그에 표시하지 않음.

---

## CURRENT — app410 보호 유지 / Stage416 aborted RTDB stale-cache fix PREVIEW Callable 배포 완료 (2026-10-13 KST)

- **app410 보호:** 사용자 실기기 PASS 동결 유지. Hosting은 app410 / Run `38275509549` 그대로이며 좋아요 UI·canonical app399 batch·app409 startup recovery·app410 retained repair를 변경하지 않음. Stage416 client flags 계속 OFF.
- **24h 독립 감사:** Readonly Runs `38333348534`, `38333463196`, `38334163928` SUCCESS. 24h Cloud Run 기준 `recordPrivateLike416` 2122 requests, Scheduler 2 HTTP200, Settle 67 HTTP204. Eventarc transport topic/subscription 존재, subscription ERROR 0. Scheduler 안전 시각은 05:01:01 / 08:34:12 UTC. 현재 로깅 도입 뒤 Settle `EMPTY=65`, RESCHEDULED=0, STALE=0; EMPTY는 10:47:22~15:39:03 UTC에 집중. Shared D1 `explore_like_private_acceptance_416` receipt는 0, pending069도 0.
- **역사 해석 정정:** 67−65의 2건을 DELIVERED로 보지 않음. non-delivery 로그는 08:57 UTC 이후 추가됐고 두 초기 Task는 그 이전. 08:34 Scheduler→08:39 Settle 뒤에도 D1 receipt/final callback이 없었으므로 canonical 성공 증거가 아님. 08:55의 early deadline task-ID collision fix 이전 이력과 부합.
- **실제 단절 원인 판정:** `recordUserPrivateClick416`는 transaction callback에서 expired/duplicate 등 no-write 판단 시 `undefined`를 반환해 transaction을 즉시 abort. RTDB transaction callback은 SDK local cache에서 시작할 수 있으므로, 장기 Callable 인스턴스의 stale expired window를 서버 확정 상태로 오인해 `PRIOR_WINDOW_NEEDS_SEAL`→repair Task를 만들 수 있었고, Task의 실제 서버 state는 이미 window 없음→`EMPTY`가 될 수 있음. 과거 인스턴스의 local cache 자체는 소급 관찰 불가하지만, live 시간대/무삭제·동일 D1·동일 settle source 증거와 exact stale-cache 재현이 모두 이 메커니즘과 일치.
- **source fix:** `ddaa32e25146ba9a6867b8c1afd752f76c02747f`. 정상 committed click은 추가 read 0. **transaction이 abort된 예외 분기에서만** 같은 RTDB ref `.get()`으로 서버 snapshot을 1회 갱신하고 동일 `receivedAtMs`로 transaction을 한 번 재실행. 실제 expired server window면 기존 exact repair Task, stale local window면 false repair 없이 정상 click 수락. 무한 retry/poll 없음.
- **통합 검증:** source-only shared-state e2e `6bda4722...` 및 수정 QA Run `38334898118` SUCCESS. `STAGE416_EXPIRED_WINDOW_SHARED_STATE_REQUEUE_TO_DELIVERED=PASS`, `STAGE416_BLOCKED_CLICK_RETRY_AFTER_EXACT_ACK=PASS`, `STAGE416_STALE_ABORT_CACHE_REFRESH_PREVENTS_FALSE_EMPTY_REQUEUE=PASS`, `STAGE416_NORMAL_ACCEPTED_CLICK_EXTRA_AUTHORITATIVE_READ=0`; Functions TypeScript, app TypeScript/Build, frozen likes 모두 PASS. 공유 데이터/네트워크를 쓰는 테스트 아님.
- **PREVIEW backend 배포:** trigger `e4cf84b918519db255e5a5ccb037cdd680d4aeb3`; single Function Run `38335089397` SUCCESS. `recordPrivateLike416`만 source `ddaa32e2...`로 교체, postflight PASS. Worker/D1/R2/RTDB Rules/Hosting/shared user data 변경 0, TEST/PRODUCTION unchanged PASS.
- **비용:** 정상 accepted click 추가 authoritative read 0. aborted retry/expired/duplicate 같은 예외 판단에서만 RTDB server snapshot 1회. page entry/update/revisit로 발생하는 read/write 추가 없음.
- **진행률:** Stage416 전체 **1/4·25%**(새 코드의 실제 accepted→window→Task→Worker/D1 live E2E 아직 미증명); 앱 속도 **5/5·100%**; 세부 작업 `Stage416 서버 예약 경로 독립 검증` **4/4·100%**.
- **다음:** app410 user path를 켜지 않고 controlled E2E 증거를 만들 수 있는 최소 진단 게이트를 설계/검증. 실서버 accepted→window create→Eventarc/Task→Worker D1 persistent receipt→final callback을 한 operation 기준으로 증명하기 전 Stage416 client activation 금지.

---

## CURRENT — app410 사용자 실기기 PASS 동결 / Stage416 backend 독립검증 재개 (2026-10-13 KST)

- **사용자 확인:** app410의 마지막 단일 하트 drift 수정 실기기 **PASS**. PC/모바일 `골목길 탐험대` 상태 일치 확인. 이번 좋아요 복구 세부 작업 **4/4·100% 완료**.
- **새 좋아요 보호 기준:** `.agents/skills/local-first-like-sync/references/soridraw-app410-like-convergence-frozen.md`. Stage416 client 5분 path OFF, app399 canonical batch 복구, app409 pending Auth-ready recovery, app410 same-version retained local-only repair를 보호.
- **다음 작업:** 사용자 기능과 분리해 Stage416 backend만 독립 검증. client 재활성화/제품 좋아요 코드 수정 금지. 우선 과거 app400~407 활성 시간대의 Callable vs Scheduler/Eventarc/Task 기록을 **read-only 24h 범위**로 다시 대조하여 서버 단절 위치를 좁힌다.
- **현재 진행률:** Stage416 전체 1/4·25%; 앱 속도 5/5·100%; 새 세부 작업 `Stage416 서버 예약 경로 독립 검증` 1/4·25%.
- **환경:** PREVIEW app410 유지. TEST/PRODUCTION 비변경. shared user data / Functions / Worker / D1 / RTDB Rules 변경 없음.

---

## CURRENT — app410 단일 retained 하트 drift 복구 PREVIEW 배포 / 실기기 확인 대기 (2026-10-12 16:12 UTC)

- **사용자 실기기 결과:** app409에서 대부분 정상화됐고, 정확히 `골목길 탐험대` 한 곡만 모바일은 filled heart + 1, PC는 empty heart + 1. 다른 곡은 정상. 공개 숫자 1은 양쪽 동일하므로 shared/public count 문제는 아니고 **PC의 개인 membership 한 row만 stale false**로 남은 문제로 확정.
- **원인:** `applyRemoteLikeSignal127`가 retained same-account RTDB signal에 대해 `signal.version <= lastSeen`이면 즉시 return. 기기가 이미 그 version watermark를 기록한 뒤 로컬 membership 한 row만 어긋난 경우, 서버 추가 조회 없이도 exact retained row가 다시 배달되지만 이를 재적용하지 않아 heart drift가 영구 잔류할 수 있었음.
- **app410 수정:** product commit `ffd49ca4a87344ac4aac9f2827198440d168cafd`. **오직 `signal.version === lastSeen`인 exact retained row**를 로컬 membership과 대조. outbox pending, unpublished signal retry, active 416 private intent, future 420 hint, opposite unresolved guard가 있으면 절대 덮지 않음. stale local membership만 수정하고 liked-card local index를 맞춤. 기존 personal-only repaint channel을 사용해 **heart만 다시 그림**.
- **비용/공개 숫자 보호:** app410 retained repair에는 `fetch`, Worker request, Callable, RTDB 추가 listener/write, D1/Firestore/R2 read/write가 없음. 기존 RTDB listener가 원래 받는 retained payload만 재사용. `privateCountExact416:false`로 shared/public likeCount를 덮지 않음. 전체 liked catalog/feed scan 없음.
- **검증:** Quality [38275331236](https://github.com/andrawing1212/soridraw-music/actions/runs/38275331236) SUCCESS. `410_SAME_VERSION_RETAINED_HEART_REPAIR_LOCAL_ONLY=PASS`, `410_RETAINED_REPAIR_ZERO_SERVER_IO_AND_PUBLIC_COUNT_UNCHANGED=PASS`; TypeScript/Build/frozen likes PASS. Follow [38275331107](https://github.com/andrawing1212/soridraw-music/actions/runs/38275331107) SUCCESS. Stage416 readonly preflight [38275331141](https://github.com/andrawing1212/soridraw-music/actions/runs/38275331141) SUCCESS.
- **PREVIEW 배포:** trigger `eb533c91c5577a0215cf0242358da8bf91debad8`; Hosting Run [38275509549](https://github.com/andrawing1212/soridraw-music/actions/runs/38275509549) SUCCESS. `preview.soridraw.com` **app410 / exact build PASS**. `SHARED_RTDB_RULES_DEPLOY=SKIPPED`; Functions/Worker/D1/R2/shared user data 변경 0; TEST/PRODUCTION unchanged PASS.
- **다음 실기기 확인:** PC app410 업데이트 후 같은 `골목길 탐험대`를 **클릭하지 말고** 확인. retained exact row가 현재 signal에 남아 있으면 empty→filled로 자동 복구되어야 하며 숫자 1은 그대로 유지되어야 함. 다른 곡의 현재 정상 heart/count는 변하면 안 됨. 만약 여전히 empty라면 그 track은 현재 retained signal에 더 이상 포함되지 않은 것이므로 다음 수정은 전체 scan이 아니라 exact visible track의 기존 account-private revision/targeted canonical path만 사용.
- **진행률:** Stage416 1/4·25%(제품 client OFF); 앱 속도 5/5·100%; 이번 단일 하트 복구 3/4·75%(코드/QA/PREVIEW 배포 완료, 사용자 실기기 확인만 남음). TEST/PRODUCTION 승격 금지.

---

## CURRENT — app409 PC↔모바일 좋아요 초기 불일치 복구 PREVIEW 배포 / 실기기 확인 대기 (2026-10-12 15:58 UTC)

- **사용자 재현 결함:** app407 업데이트 직후 아무 클릭 전 같은 계정 PC/모바일 Explore 카드의 하트·숫자가 서로 달랐음. 예: 한 기기 1/filled, 다른 기기 0/empty. 이는 카드 숫자만의 문제가 아니라 개인 like membership/local catalog가 기기별로 갈린 상태.
- **원인:** app400~407에서 Stage416 5분 client path가 활성화되어 마지막으로 검증된 app399 `/v1/me/likes/batch` canonical 정산을 차단했으나, Stage416 final settlement는 Scheduler 0 / D1 acceptance NO 등으로 E2E 미입증. local outbox/즉시 hint만 남고 canonical accepted127 신호가 만들어지지 않는 경우 기기별 상태가 장기 잔류할 수 있었음.
- **app408 롤백:** product `ba86d7ed90957c6edee935ec909f99370cdb57a6`에서 `STAGE416_PRIVATE_FIVE_MINUTE_ACTIVE=false`, `STAGE416_SHARED_RTDB_BATCH_ACTIVE=false`; app399 canonical 5초 정산 복구. app401~407 안전장치/ordering/diagnostic은 유지. 기존 outbox 삭제·ID 재생성 없음.
- **app409 보강:** product `79113aa21ec0d6f9ff4ab083e9450bd6a32f9849`. Stage416 OFF 상태에서 Auth가 준비되면 **기존 durable outbox에 실제 pending user mutation(retryCount=0)이 있을 때만** 기존 `schedulePendingFlush`를 호출. Explore 카드 hydration을 기다리지 않고 오래된 app400~407 pending을 정산. empty outbox는 네트워크/서버 IO 0, ambiguous retryCount>0 자동 재전송 금지, Stage420 OFF 보호.
- **테스트 보강:** 기존 413 harness가 schedule 함수 아래 app409 Auth 블록까지 잘못 eval해 `onAuthStateChanged is not defined`로 첫 QA 실패(38273264491). 제품 import 문제 아님. verifier를 정확히 분리한 `14d8f0c9f98a8551cdfc6b8c30f07a3c7d9bd606`에서 별도 Auth mock으로 empty=0회 / pending=1회 검증.
- **자동검증:** Quality [38273565621](https://github.com/andrawing1212/soridraw-music/actions/runs/38273565621) SUCCESS. `APP409_AUTH_READY_EXISTING_PENDING_ONLY=PASS`, `APP409_STARTUP_EXISTING_PENDING_ONLY_NO_IDLE_IO=PASS`, app408 Stage416 OFF/legacy canonical 복구, TypeScript, Build, frozen like regressions PASS. Stage416 readonly preflight [38273264637](https://github.com/andrawing1212/soridraw-music/actions/runs/38273264637) SUCCESS. Follow check [38273264588](https://github.com/andrawing1212/soridraw-music/actions/runs/38273264588) SUCCESS.
- **PREVIEW:** release trigger `3193ea758088ada1e7033c6bd9d97aefb1e1bafd`; Hosting Run [38273830554](https://github.com/andrawing1212/soridraw-music/actions/runs/38273830554) SUCCESS. `preview.soridraw.com` **app409 / exact build PASS**. `SHARED_RTDB_RULES_DEPLOY=SKIPPED`; Functions/Worker/D1/R2/shared user data 변경 0; TEST/PRODUCTION unchanged PASS.
- **실기기 합격 조건:** PC/모바일 모두 app409 업데이트 후 아무 클릭 없이 동일 카드 하트/숫자가 자동 수렴하고, 이후 PC→모바일 / 모바일→PC like/unlike가 페이지 이동 없이 맞으며 새로고침 후 유지. 첫 정산 네트워크 왕복은 발생할 수 있으므로 app400~407의 오래된 pending이 있는 기기는 최초 몇 초 내 자동 수렴 여부까지 본다. 클릭/탭 이동을 수렴 트리거로 인정하지 않음.
- **진행률:** Stage416 전체 1/4·25%(제품 client OFF, backend additive ready); 앱 속도 5/5·100%; PC↔모바일 좋아요 복구 3/4·75%(코드/QA/PREVIEW 배포 완료, 실기기 PASS만 남음). TEST/PRODUCTION 승격 금지.

---

## CURRENT — app408 Stage416 클라이언트 롤백 / 검증된 좋아요 canonical 동기화 복구 PREVIEW 배포 (2026-10-12 15:49 UTC)

- **사용자 실사용 결함:** app407 업데이트 직후 아무 조작 전부터 같은 계정 PC/모바일의 Explore 하트·숫자가 서로 다르게 표시됨. 예: 같은 카드가 한 기기에서는 하트/1, 다른 기기에서는 빈하트/0. 카드 렌더는 개인 membership이 true면 공개 숫자를 최소 1로 맞추므로 단순 숫자 캐시가 아니라 **기기별 개인 좋아요 카탈로그/미정산 의도 불일치**가 핵심.
- **원인 확정 범위:** app400부터 `STAGE416_PRIVATE_FIVE_MINUTE_ACTIVE=true` + `STAGE416_SHARED_RTDB_BATCH_ACTIVE=true`가 기존 app399의 검증된 5초 `/v1/me/likes/batch` canonical 저장을 차단했다. 반면 Stage416 server final settlement는 Scheduler 0 / D1 acceptance NO 등으로 아직 E2E 미입증 상태였다. 즉 tentative same-account hint는 보일 수 있지만 canonical final이 막혀 업데이트/재접속한 기기가 각자 로컬 상태로 시작할 수 있는 위험이 실제 사용자 화면에서 재현됨.
- **app408 직접 수정:** 제품 commit `ba86d7ed90957c6edee935ec909f99370cdb57a6`. `STAGE416_PRIVATE_FIVE_MINUTE_ACTIVE=false`, `STAGE416_SHARED_RTDB_BATCH_ACTIVE=false`. app401~407의 하트 보호·op ordering·진단 코드는 유지. 기존 durable outbox를 삭제/변환하지 않고 Stage420 OFF의 기존 eligibility 규칙으로 app399 canonical batch가 그대로 이어받게 함. 즉 기존 Stage416 미정산 rows도 새 ID 생성 없이 기존 operationId로 정상 정산 후보가 됨.
- **기존 즉시 동기화 보호:** `publishExploreLikeIntent416` same-account 즉시 hint는 유지. 차이는 **미완성 5분 서버 소유 final path만 OFF**, 검증된 canonical batch와 accepted 127 RTDB 신호를 다시 살린 것. 일반 페이지 진입 전체 scan/rebuild 추가 없음.
- **회귀검증:** 408 Quality [38272489224](https://github.com/andrawing1212/soridraw-music/actions/runs/38272489224) SUCCESS. `APP408_PRIVATE_FIVE_MINUTE_ROLLBACK_OFF`, `STAGE416_CLIENT_OFF_LEGACY_CANONICAL_SYNC_RESTORED`, `EXISTING_STAGE416_OUTBOX_LEGACY_SETTLEMENT_ELIGIBLE`, `LEGACY_5SEC_CANONICAL_FLUSH_RESTORED` PASS. TypeScript, Build, Functions build, 127/175/180/178/191/192/197/390/417 등 frozen like 회귀 PASS. Follow-only check [38272489289](https://github.com/andrawing1212/soridraw-music/actions/runs/38272489289) SUCCESS. Backend readonly preflight [38272489273](https://github.com/andrawing1212/soridraw-music/actions/runs/38272489273) SUCCESS.
- **PREVIEW 배포:** release trigger `5186770e5528d9039431e54d2eb50ae0d4e16f85`; Hosting Run [38272717811](https://github.com/andrawing1212/soridraw-music/actions/runs/38272717811) SUCCESS. `preview.soridraw.com` **app408 / exact build PASS**. TypeScript/Build 및 profile/My Likes/follow 회귀 PASS. `SHARED_RTDB_RULES_DEPLOY=SKIPPED`; Functions/Worker/D1/R2/user data 변경 없음. TEST/PRODUCTION unchanged PASS.
- **다음 실기기 확인:** PC와 모바일 모두 app408로 갱신 후 **좋아요를 누르지 않은 상태로 Explore 첫 화면**의 동일 카드 하트/숫자가 수렴하는지 확인. 기존 Stage416 outbox가 있으면 app408의 복구된 canonical path가 그대로 정산한다. 그 다음 한 곡을 PC→모바일, 모바일→PC 각각 좋아요/해제하여 페이지 이동/새로고침 없이 수렴 확인. 불일치가 남으면 Stage416을 다시 켜지 말고 해당 기기의 outbox↔accepted127↔local catalog 단절만 좁혀 수정.
- **진행률:** Stage416 전체 1/4·25%(클라이언트 기능 일시 OFF, backend additive ready); 앱 속도 5/5·100%; 이번 PC↔모바일 좋아요 복구 3/4·75%(코드/QA/PREVIEW 배포 완료, 사용자 실기기 확인 대기). TEST/PRODUCTION 승격 금지.

---

## CURRENT — PREVIEW app407 로컬 서버접수 진단 직접 수정·배포 PASS / 단일 실사용 응답 대기 (2026-10-12 15:28 UTC)

- **사용자 지시 반영:** Codex로 넘기지 않고 ChatGPT가 직접 수정. 정상 app406 좋아요/해제·PC↔모바일·새로고침 동작은 변경하지 않고 Stage416의 기존 Callable 응답을 **기기 로컬에서만** 확인하는 기본 OFF 진단을 추가.
- **제품 source:** `c4fce678df9f5cbea6850d5a91dfcccd1b43b1fa` (`public/app-version.json` 406→407). 변경: `src/services/exploreLikePrivateDiagnostic416.ts` 신규, `exploreLikePrivateRtdbTransport416.ts`, `exploreLikeService.ts`, `Stage416LikeBatchMasterPanel.tsx`, `verify-416-client-rtdb-binding.mjs`, app version. 신규 진단은 기존 캐시 진단 ON + 해당 UID일 때만 sessionStorage에 동작하며 원본 UID/trackId/operationId는 저장하지 않고 operation은 8자리 opaque token만 표시. 새 fetch/Callable/RTDB/D1/Firestore IO 없음.
- **진단 의미:** 기존 `recordPrivateLike416`의 실제 브라우저 응답을 최초/복구 재접수별로 `서버 승인/거절·reason·receipt 유효성·version·로컬 outbox 서버등록 완료`로 표시한다. transport가 원래 보내던 Callable을 관찰만 하며, 추가 요청/폴링/자동 재시도는 만들지 않음. 기존 `recover416`과 operationId/deviceSequence 순서도 변경 없음.
- **자동검증:** 408 Quality [38269975727](https://github.com/andrawing1212/soridraw-music/actions/runs/38269975727) SUCCESS — 신규 `STAGE416_PRIVATE_ACCEPTANCE_LOCAL_DIAGNOSTIC_NO_SERVER_IO=PASS`, `NO_RAW_IDS=PASS`, Stage416 전체 source 회귀, Functions build, TypeScript, Build, 기존 127/175/180/178/191/192/197/390/417 좋아요 회귀 모두 PASS. Stage416 backend readonly preflight [38269975617](https://github.com/andrawing1212/soridraw-music/actions/runs/38269975617) SUCCESS.
- **PREVIEW 배포:** release trigger `c0e1366ea0067c42a15497e167d25d35f664088c`; Firebase PREVIEW Run [38270217668](https://github.com/andrawing1212/soridraw-music/actions/runs/38270217668) SUCCESS. `preview.soridraw.com` app407 / exact build PASS. TypeScript·Build 및 기존 profile/My Likes/follow 회귀 PASS. **SHARED_RTDB_RULES_DEPLOY=SKIPPED**, Hosting only. TEST/PRODUCTION unchanged PASS.
- **백엔드/데이터 비변경:** Functions 재배포 0, Cloudflare Worker 0, D1/R2 mutation 0, RTDB Rules 0, 공유 사용자 데이터/마이그레이션/백필/삭제 0. 이번 앱 업데이트 자체가 서버 데이터 read/write를 추가하지 않음.
- **다음 실사용 1건:** Master 계정에서 관리자 앱 설정의 **캐시 진단 표시 ON** → Explore에서 기존 공개곡 좋아요 또는 해제 1회 → 앱 설정의 “Stage416 서버 접수 진단” 확인. `서버 승인 + receipt 유효 + 서버 등록 완료`면 Callable→RTDB transaction 접수까지 증명되어 다음은 같은 시각의 server window/Eventarc만 read-only 확인. `CALLABLE_* / PRIOR_WINDOW_NEEDS_SEAL / STALE_OR_DUPLICATE` 등이면 그 최초 단절 단계만 수정. 원인 전 추가 재시도 엔진·UI 좋아요 수정 금지.
- **진행률:** Stage416 전체 1/4·25%; 앱 속도 5/5·100%; 5분 서버 최종 정산 3/4·75%. app407 진단 구현/자동검증/PREVIEW 배포는 100%, **실제 한 클릭 서버 응답 및 5분 canonical E2E는 아직 미검증**. TEST/PRODUCTION 승격 금지.

---

## CURRENT — Stage416 Eventarc 전달 조건 추가 검사 PASS / 단절 구간 미확정 (2026-10-12 15:06 UTC)

- **기준:** PREVIEW app406 Hosting 사용자 정상확정 유지. 이번 readonly 진단 후 preview `e877e07ba166befd4ea0dad02d03cb4eb57aa443`을 기준으로 검사; 새 제품/Functions/Worker/Rules/공유 사용자 데이터 변경·배포 없음.
- **신규 GitHub 진단:** [Run 38267591402](https://github.com/andrawing1212/soridraw-music/actions/runs/38267591402) SUCCESS. 기존 `.github/workflows/stage416-preview-readonly-settlement-diagnostic.yml`에 Eventarc trigger describe 읽기 전용 단계만 추가(`af745549`), 기존 trigger로 실행(`e877e07b`). Scheduler Cloud Run 100분 entries=0. Settle 32 entries/HTTP204=14, non-delivery EMPTY=14, RESCHEDULED/STALE=0; Callable 최근 579 entries(HTTP200=239, HTTP204=97), accepted:true는 미검증. Cloudflare 416 D1 acceptance=NO, 069 pending=NO. 단일 indexed 공개곡 D1 likes row=1, stats=1, 공유 R2=1, D1 indexed read=2/write=0.
- **Eventarc의 정확한 해석:** ACTIVE·trigger resource·`ref.v1.created`·`privateLikeBatch416/{uid}/window`·`instance=*`·Pub/Sub transport metadata 확인. 그러나 trigger describe의 `conditions`는 **0개**였으므로 전달 성공/실패를 판정할 수 없다(`STAGE416_EVENTARC_EVENT_DELIVERY_PROVEN=NO`). Workflow SUCCESS는 설정 조회 및 다른 읽기 전용 검사 성공이지 개별 이벤트 delivery PASS가 아니다.
- **중요 정정 (이전 14:48 노트 일부 대체):** `src/services/exploreLikeService.ts` 하단 `recover416`이 **이미 존재**, 계정 로그인과 네트워크 재연결 시 동일 `operationId`/`deviceSequence` 재전송을 제한된 횟수·간격으로 시도한다. 따라서 "복구 경로 없다"는 종전 표현은 틀렸다. 다만 기존 온라인 연결에서 최초 Callable 실패 후 자동 재시도되는 시점과 성공 여부는 보장·실증되지 않았고, 이를 원인이라고 확정할 수 없다. 기존 `scripts/verify-416-client-rtdb-binding.mjs`, `verify-416-server-only-click.mjs`, `verify-416-private-task-routing.mjs`도 이 소스 계약을 검사하지만 실제 Firebase Eventarc 실전 전달은 대체할 수 없다.
- **다음 작업 고정:** 새 재시도 엔진 만들지 않는다. 한 Admin/Master 테스트 계정의 본인 실제 클릭 한 건에서 **원래 Callable `accepted,reason,version`** 과 정확한 하나의 server `window` create 여부를 privacy-safe / 기본 OFF 방식으로 연결 확인한다. accepted:true와 window create가 증명된 뒤 Eventarc/Task 단계로 분기하고, 첫 단절 구간만 최소 수정한다. 원본 데이터/전체 읽기/무단 Task 실행/Worker migration/제품 UI 수정 금지. Codex 구현→Work 독립 감사→PREVIEW 실기기 게이트를 보호한다.
- **진행률 변동 없음:** Stage416 1/4·25%; 앱 속도 개선 5/5·100%; 5분 서버 정산 3/4·75%(실 E2E FAIL/미입증). 신규 TypeScript/Build/제품 실기기 검사는 실시하지 않았으며 TEST/PRODUCTION 승격 금지.

---

## CURRENT — Stage416 서버 접수 재시도 공백 코드 확인 / 제품 수정 보류 (2026-10-12 14:48 UTC 이후)

- **읽기 전용 소스 감사 기준:** preview `817264e9da0963bffb0580c95d8784aef77547a9`; app406 사용자 실기기 모바일 해제/새로고침 PASS 동결. 추가 앱/Functions/Worker/Rules/D1/R2/사용자 데이터 변경 없음.
- **새 확인 사항(코드상 위험):** `src/services/exploreLikeService.ts`는 화면 즉시 동기화용 `publishExploreLikeIntent416`과 별도로 server-only `publishPrivateRtdbBatchClick416`을 클릭 시 비동기 호출한다. 단말의 `deviceId/deviceSequence`와 outbox는 호출 전에 로컬 보존하지만, 호출이 거절/예외로 종료되면 `console.warn`만 하고 해당 operation의 `privateServerRegistered416`은 false/미설정으로 남는다. 활성 416 플래그에서 `schedulePendingFlush`는 조기 종료한다. **후속 소스 정독으로 정정:** 파일 하단 `recover416`이 기존 동일 `operationId`·`deviceSequence`의 미등록 outbox 요청을 로그인 및 `online` 이벤트에서 최대 3회/세션·최소 60초 간격으로 재접수 시도한다. 즉 재접수 경로 자체는 이미 있다. 다만 최초 호출 거절 즉시 자동 재접수하거나 계속 열린 온라인 세션에서 반복 확인하는 구조가 아니므로, 해당 세션이 장시간 그대로 남는 경우 자동 수렴은 아직 입증되지 않았다. **이것도 실제 장애의 확정 원인이 아니다.**
- **기존 서버 증거 재확인:** read-only run `38262662237` / `38263043769`에서 Scheduler onCreate request 0, Callable HTTP200/204 다수(accepted:true 불명), Settle HTTP204/EMPTY 다수, Eventarc trigger ACTIVE 등록, D1 416 acceptance NO. 한 operation별 window 생성/예약/최종 저장의 증거가 여전히 필요하다. HTTP 성공은 논리 승인 증거가 아니다.
- **Codex 다음 좁은 작업:** (1) 한 Admin/Master 진단 계정의 사용자가 실제 클릭한 **한 operation**만, 브라우저가 이미 받은 Callable 반환 `accepted,reason,version`과 동일 outbox의 `privateServerRegistered416`을 로컬 기본 OFF로 구분하는 개인정보 비노출 진단(서버 추가 read/write 금지), (2) 소스/에뮬레이터 테스트로 accepted:true ⇔ 해당 UID 새 window create, Eventarc schedule, Task due/EMPTY 분기를 독립 검증, (3) 최초 단절 단계가 증명된 뒤에만 단일 지점 최소 수정. 성공 여부가 모호한 요청은 기존 operationId/deviceSequence의 중복/최종 receipt 없이 새 ID로 재시도하지 않는다. 로그인/페이지 진입 무조건 재전송·poll 금지.
- **보호/게이트:** app406 UI/캐시 복원, app160/164/402/404 및 팔로우·Studio 하트, 정상 방문 R0/W0, shared canonical 원본, Stage420 OFF, TEST/PRODUCTION 비변경 유지. 진단 결과 전 제품 배포 보류. Work 독립 감사 및 단일 클릭+5분 서버 D1/타계정 공개 숫자 실증 없이는 Stage416 최종 정산 PASS 불가.
- **진행률(검증기준 불변):** Stage416 전체 1/4·25%; 앱 속도 개선 5/5·100%; 최종 5분 서버 정산 3/4·75%(제품 E2E 미검증). 금번은 소스 및 기존 Actions 로그 재검토, TypeScript/Build/새 실기기 검증·배포 없음.

---

## CURRENT — app406 실사용 PASS 보호, Stage416 예약 생성 이벤트 불명확 / 기능 배포 보류 (2026-10-12 UTC)

- **사용자 정상확정:** 2026-10-12 14:09 UTC 모바일 좋아요 해제 후 새로고침 0 유지 PASS. app406 이 기능은 유지·수정 금지.
- **서버 재검사 38261359548:** 호출 Callable 수백 건 HTTP200/204, Task 최근 90~100분 EMPTY=21, signed shared D1 `explore_like_private_acceptance_416` existence NO, 069 pending NO, RTDB 공개 숫자 bus 마지막 2026-10-10. 단일 「골목길 탐험대」 shared D1 canonical like row=1, 집계=1.
- **로그 조회 누락 제거 38262662237:** 종전 서비스 통합 조회는 1200건 cap에 막혀 예약 생성 함수 로그를 단정할 수 없었음. 서비스별 독립 100분 조회: `stage416SchedulePrivateWindowCandidate` **로그 0건**, `stage416SettlePrivateWindowCandidate` 총 72 entries/HTTP204 33, `recordPrivateLike416` 600 entries(잘린 표본, HTTP200 247/204 101). 독립 예약 생성 0건은 중요한 단서지만 정확한 server accepted:true 부재로 원인 확정 불가.
- **Eventarc 설정 읽기 전용 38263043769:** schedule Function ACTIVE, 이벤트 `google.firebase.database.ref.v1.created`, 필터 `privateLikeBatch416/{uid}/window`, instance wildcard, triggerRegion us-central1, Eventarc trigger resource 존재. 해당 100분 scheduler request log 0건; Settle EMPTY=23, 416 D1 acceptance 여전히 NO. 설정이 등록돼 있다는 뜻이지 RTDB window 생성 이벤트의 실제 수신 PASS는 아님.
- **코드 구조 확인:** `src/services/exploreLikeService.ts`가 사용자 즉시 하트용 `publishExploreLikeIntent416`을 서버 `publishPrivateRtdbBatchClick416`과 독립 비동기로 실행하고 return. server-only Callable이 `accepted:true`를 증명해야 outbox의 `privateServerRegistered416` 설정. 거절/예외도 화면은 긍정적 상태를 유지할 수 있으며 해당 작업이 정상 canonical로 끝났다는 보장은 없음.
- **다음 단계:** 진단/테스트 계정 1건에 한해 기존 Callable 반환 `accepted,reason,version`을 개인정보 비노출·로컬 기본 OFF로 확인하도록 좁힌 뒤, (A) 클릭의 RTDB server window create 실패 / (B) Eventarc onCreate 수신 실패 / (C) due Task 실패 중 한 갈래를 증명. 원인 확인 전 좋아요 UI 재수정·공유 D1 like 원본 삭제·전체 스캔·Task 강제 재실행·Worker migration 금지. 배포 승인은 PREVIEW 검증 완료 코드에만; 이 진단은 제품 재배포 안 함.
- **검사/수정:** GitHub PREVIEW 읽기 전용 기존 Workflow/trigger 및 이 문서만 변경; 앱 Hosting app406, Functions, Worker, D1/R2/RTDB Rules, TEST/PRODUCTION 변경 없음. 416 서버 최종 정산 실사용 PASS 아님. 3중 진행률 Stage416 25%, 앱 속도 100%, 최종 5분 정산 75%(제품 미검증).

---

## Stage416 후속 점검 — app406 실사용 PASS 이후 최종 정산 증거 불합격 (2026-10-12 14:15 UTC)

- 사용자 app406 모바일 좋아요 해제+refresh PASS 확인 및 보호(직전 CURRENT). 같은 제품 release 406 유지.
- **신규 read-only 38261359548 SUCCESS:** Firebase Callable HTTP200/204 존재하지만 요청별 `accepted:true` 부재; 최근 90분 Task 결과 `EMPTY=21` / `RESCHEDULED=0` / `STALE=0`. canonical D1 416 acceptance ANY=NO, 069 pending=NO, 공개 버스 마지막 10/10. 「골목길 탐험대」 실제 likes=1, stats=1, shared R2=1 그대로. 새 서버 변경/배포 없음.
- **범위 확정:** 416 잠정 화면 신호와 서버 Callable 접수는 별도 비동기 동작이며, 클릭 화면이 정상이라는 사실만으로 서버 저장 성공을 뜻하지 않음. 단일 operation의 실제 가입/거절 이유를 추적하기 전에는 원인 미확정. 작업 지시는 `DOCS/NEXT_CODEX_TASK.md` 최신 섹션. 사용자에게 반복 좋아요 테스트 요청 전 privacy-safe proof를 먼저 확보해야 함.
- **비용/안전:** 이번 점검 read-only, indexed single-song 조회 및 기존 간단한 queue 존재 확인만 사용. Firebase Hosting/Functions, Worker, 공유 데이터/Rules, TEST/PRODUCTION 미변경. app406 정상 복원 기능 건드리지 않음.
- **현재 진행률:** app406 모바일 PASS 100%; Stage416 전체 25%, 앱 속도 100%, 5분 서버 최종 정산 75%(E2E 미확정). 원인 추적은 계속, 제품 배포 전.

---

## CURRENT — app406 모바일 새로고침 좋아요 해제 사용자 실사용 PASS, Stage416 5분 서버 정산 별도 진행 (2026-10-12 KST)

- **사용자 2026-10-12 14:09 UTC 확인:** 「골목길 탐험대」의 PC 좋아요/해제→모바일 반영→**모바일 새로고침 시 빈 하트+0 유지**를 app406에서 정상 작동으로 확인. 이전 app405 모바일 reload 1 복귀 오류는 사용자 실기기 기준 PASS로 종료·보호한다. 더 이상 같은 UI/복원 경로 임의 수정 금지.
- **배포 고정:** PREVIEW app406 Hosting [Run 38259848293](https://github.com/andrawing1212/soridraw-music/actions/runs/38259848293) SUCCESS, source `82be614a2ee8bfbae0a1b8a77f900f2a1bf0ff9d`, QA [38259528489](https://github.com/andrawing1212/soridraw-music/actions/runs/38259528489) PASS, TEST/PRODUCTION unchanged. 사용자 확인은 모바일 reload 화면 회귀에 한정하며 5분 서버 최종 D1 정산 PASS를 의미하지 않는다.
- **다음 작업 승인/범위:** 사용자 요청에 따라 Stage416 최종 정산 조사로 전환. 동일 `operationId`의 Auth/AppCheck server `accepted` → private RTDB window → Cloud Task due → Worker 서명 전달 → 공유 D1 `explore_like_private_acceptance_416` 및 canonical like count → R2/pub bus를 작은 읽기 전용 증거로 확인. 기존 19 EMPTY는 전체 익명 Task 집계라 원인 추정 금지. 정확한 결함 확인 전 원본 데이터 수정/삭제/전체 백필/강제 재접수 금지. app406의 이미 정상인 모바일 복원 코드 보호.
- **진행률:** app406 모바일 reload PASS 100%. Stage416 전체 1/4·25%, 앱 속도 5/5·100%, 5분 서버 최종 정산 3/4·75%(실사용 미입증). 새 서버 코드/배포 없음.

---

## CURRENT — PREVIEW app406 모바일 좋아요 해제 뒤 새로고침 숫자 1 복귀 경로 보정 배포 PASS / 실기기 QA 전 (2026-10-12 KST)

- **신규 사용자 재현:** 「골목길 탐험대」에서 좋아요 클릭은 PC+모바일 하트/수치 모두 1, 새로고침에도 정상; 좋아요 **해제 직후 둘 다 빈 하트+0**이나 **모바일 새로고침만 1**로 복귀. 사용자 새 재현 조건으로 app405 실사용 FAIL 지속. PC에서는 정상인 경우가 있음.
- **정확히 발견한 프론트 race:** `ExplorePage.tsx`의 `getSoridrawCuratedTracks307(false)` 효과는 `[profileUid,submittedQuery]`만 의존. 모바일에선 빠른 로컬 curated R2 캐시가 표시될 때 `auth.currentUser`/`user`가 아직 null이라 사용자 416 pending/outbox 카운트 overlay 없이 공유 canonical 1로 렌더됨. 이후 `onAuthStateChanged`가 user를 복원해도 curated 로더 효과가 재실행되지 않는 코드 경로. 모바일 화면 hidden→visible 재검증은 새 overlay 적용해 0으로 바뀔 수 있음. 이것은 재현과 일치하는 **검증 가능한 race 경로**이지 개별 모바일 런타임 trace까지 확인한 결과는 아님.
- **수정 app406:** `src/pages/ExplorePage.tsx`의 UID 변경 전용 효과가 `readCachedSoridrawCuratedTracks307()`로 **계정 중립 원본을 추가 서버 읽기 0으로 재사용**하고 `overlayExploreLikeDisplayCounts(user.uid, neutral406)`를 이미 표시된 curated 카드에 재적용. `src/services/exploreCurationService.ts`에 로컬 캐시 읽기 전용 동기 접근자 추가. 계정 전환 시 이전 계정 임시 숫자를 다음 계정에 전파하지 않도록 중립 원본에서 계산. 기존 React 카드 구조, UI, 사용자 데이터/실시간 클릭, Worker D1 정산 무변경.
- **변경 파일:** `src/pages/ExplorePage.tsx`, `src/services/exploreCurationService.ts`, `scripts/verify-402-private-heart-count-pair.mjs`, `public/app-version.json`(405→406). 기준 구현/테스트 `f2a5a72f62532250479ebf4a5479683dbfa35476`, exact 앱 source `82be614a2ee8bfbae0a1b8a77f900f2a1bf0ff9d`, Release trigger commit `1d47d6de2f2874f71e20a6d56c439fd736884c83`.
- **검사:** 408 [38259528489](https://github.com/andrawing1212/soridraw-music/actions/runs/38259528489) SUCCESS: TypeScript·Build, app406 늦은 UID restore source regression, 기존 app402/405 및 likes/follow 회귀, RTDB Rules read-only PASS. 신규 검사에서 UID-only 효과와 R2/D1 추가 fetch 0을 소스 단위로 확인. **PC·모바일 실제 체험 PASS 아님.**
- **PREVIEW 배포:** [Release Run 38259848293](https://github.com/andrawing1212/soridraw-music/actions/runs/38259848293) SUCCESS, `preview.soridraw.com` PREVIEW_APP_VERSION=406 / PREVIEW_EXACT_BUILD=PASS, Hosting only, SHARED_RTDB_RULES_DEPLOY=SKIPPED, TEST_PRODUCTION_UNCHANGED=PASS. Functions/Cloudflare Worker/D1/R2/사용자 원본/마이그레이션/백필/삭제 0.
- **남은 근본 문제:** 단일 곡 「골목길 탐험대」는 shared D1 indexed likes row 1건, stats=1, R2 card=1, curated=1 ([38256077221](https://github.com/andrawing1212/soridraw-music/actions/runs/38256077221)); 서버 원본과 shared count는 일치. 모바일의 임시 0이 실제 승인된 해제인지 미확인. Stage416 최근 90분 Task `EMPTY=19`, D1 acceptance 없음 ([38256513112](https://github.com/andrawing1212/soridraw-music/actions/runs/38256513112)). **최종 5분 저장 FAIL/미확정**, app406은 늦은 Auth 클라이언트 복원만 보완하므로 20분 넘은 provisional hint 만료나 canonical D1 미정산은 해결하지 않음. 절대 UI 임시 숫자를 D1 진실로 착각하거나 원본 like row 삭제/리셋 금지.
- **다음:** 사용자의 같은 계정 PC 좋아요→모바일 동기화→양쪽 새로고침, PC 해제→모바일 동기화→**모바일만 바로 새로고침** 실기기 확인. 이후 실제 단일 operationId(개인정보 마스킹) server accepted/window/Task→D1 final 진단 필수. TEST/PRODUCTION 변경 금지.
- **진행률:** Stage416 전체 1/4·25%, 앱 속도 5/5·100%, 5분 최종 정산 3/4·75%(사용자 실사용 FAIL). app406 클라이언트 보정의 구현+QA+PREVIEW 릴리스 PASS, 실기기 FAIL 여부 보류.

---

## CURRENT — 「골목길 탐험대」 D1 실값 1 확인, app405 새로고침 0/1 분기 및 Stage416 Task EMPTY 다수 (2026-10-12 KST)

- **사용자 추가 재현(사진/실사용):** 모바일 화면 껐다 켜면 빈 하트+0, 다시 새로고침 시 빈 하트+1 복귀; PC에서도 때로 0/1로 불일치. 같은 계정 PC·모바일 첫 좋아요/해제 실시간 일치는 PASS였으나 재진입·새로고침 이후 같은 곡만 수치 불일치 → **app405 제품 실사용 FAIL**. 이미 정상인 다른 곡과 임시 UI는 추가 수정 금지.
- **단일 곡 READ-ONLY 원본 증거:** [Run 38255681232](https://github.com/andrawing1212/soridraw-music/actions/runs/38255681232) SUCCESS: 공개 추천곡 「골목길 탐험대」 1곡 식별, curated R2 count=**1**, 공유 R2 changed-card count=**1**, 공유 D1 `track_stats.like_count`=**1**. [Run 38256077221](https://github.com/andrawing1212/soridraw-music/actions/runs/38256077221) SUCCESS: `likes WHERE track_id=?` indexed 확인, 실재 canonical like row **1건**과 track_stats **1** 일치, 해당 조회 D1 rows_read=2, rows_written=0. 아이디/좋아요 사용자/비공개 내역 출력 없음. **따라서 reload 시 1은 임의 숫자 생성이 아니라 서버에 영속된 1.** 현재 기기의 0은 개인 미정산 optimistic overlay일 수 있으며, 그 서버 row가 현재 테스트 계정인지 다른 계정인지 **미확인**. 빈 하트+1도 다른 계정이 좋아요했다면 정상 가능, 절대 0 강제 수정 또는 data reset 금지.
- **Stage416 정산 진단의 숨겨진 결함:** 이전 진단 Workflow `SETTLEMENT_TASK_NOT_DELIVERED\\s+`는 이중 이스케이프로 미전달 분류를 영원히 0으로 만드는 결함; 정규식 수정 commit `8218ad4b627d7efea9730b7e3c11a4d136333e7e`. [Run 38256513112](https://github.com/andrawing1212/soridraw-music/actions/runs/38256513112) SUCCESS: 최근 90분 익명 Task 미전달 로그 `EMPTY=19`, `RESCHEDULED=0`, `STALE=0`. Settle HTTP204는 19건이며 **19건 모두 처리할 Window 없음**. 해당 19건이 테스트 곡의 UID/window에서 왔다고 단정하면 안 됨. Callable HTTP200/204 다수이나 개별 클릭 `accepted:true` 증거는 없음. 416 D1 private acceptance=NO, 069 pending=NO, 공개 RTDB 좋아요 신호 마지막 갱신 10/10 UTC. Stage416 최종 정산 여전히 **FAIL/미확정**, 특히 클라이언트 즉시 개인 optimistic RTDB intent ≠ 서버 window accepted ≠ D1 canonical final.
- **진단 도구 신뢰성 수정:** 처음 원격 Worker 대용량 버전 소스/배포 API 응답이 4KB에서 잘못된 JSON을 반환하며 Run 38254588916/38255263970 실패. 이전 [Run 38243351165](https://github.com/andrawing1212/soridraw-music/actions/runs/38243351165)의 소스 활성화 PASS에 근거하고, 새 한 곡 검사는 Cloudflare **현재 DB binding만** 재확인하도록 대용량 API 조회 생략. 초기 제목 정확일치 0건은 제목 중 문자/공백 표시 차이였음; NFKC/공백정규화/부분 두 토큰 매칭으로 하나 정확 식별. 환경/사용자 데이터 변경 없음.
- **금번 변경:** PREVIEW GitHub 진단 Workflow 및 트리거만 수정·push (최신 product source app405 유지). Firebase Hosting/Functions/Worker/D1/R2/Rules/main/production 코드 및 원본 데이터 수정·배포·마이그레이션·삭제 **0**.
- **다음 작업 고정:** 더 이상의 숫자 UI 땜질/좋아요 강제 초기화 중단. 개인정보 비노출의 **같은 클릭 operationId 단위** PREVIEW 서버 접수 proof→UID/window pending seal→Cloud Task 결과→signed handoff D1→public bus를 좁혀 실제 빠진 구간을 확정한 뒤 한곳만 최소 수정. 공개 집계 숫자 1의 소유 회원 여부는 증명되지 않았으므로 개인 데이터를 스캔하거나 타인 계정 데이터를 추정하지 않음. 이후 TypeScript/Build/좋아요·팔로우 회귀, Worker/D1 비용, Work 독립 감사, PREVIEW 실기기; TEST/PRODUCTION 금지.
- **진행률:** 근본 원인 조사 3/4·75%(server count + queue-class 분류 완료 / 개인 operation 증거 미확보); Stage416 전체 1/4·25%, 앱 속도 5/5·100%, 5분 최종 정산 3/4·75%(제품 FAIL). 새 배포 없음.

---

## CURRENT — PREVIEW app405 추천곡 reload 숫자 복원 보정 배포 PASS / Stage416 서버 최종 정산 여전히 FAIL (2026-10-12 KST)

- **실사용 신고:** app404에서 같은 계정 PC↔모바일 하트 즉시 동기화/새로고침은 사용자 일부 곡 PASS 확인. 하지만 추천곡 `골목길 탐험대`에서 PC 해제 직후 0 → 모바일 새로고침 후 빈 하트+1 → 모바일 재좋아요 +2 → PC 새로고침 +2. 사진 3장 확보. 주의: 빈 하트+1은 **다른 계정의 1좋아요가 있을 때도 합법적인 표시**여서 사진만으로 canonical 원본이 부정확하다고 단정하거나 사용자 레코드 삭제 금지.
- **코드 원인 중 하나:** `src/pages/ExplorePage.tsx` curated 최초 로딩(`getSoridrawCuratedTracks307`), 관리자 curated 로딩, 앱 활동 재검증 경로에서 `setCuratedTracks307`에 공유 R2의 오래된 public likeCount를 그대로 저장하여 이미 수신·persist된 viewer-only 416 pending `optimisticLikeCount` overlay를 거치지 않음. 이후 재좋아요 시 이 숫자를 클릭의 기존 count로 사용해 UI +2가 나타날 수 있는 경로. 기존 `overlayExploreLikeDisplayCounts`를 세 curated 입구에만 적용(UID 범위, 본인 로컬 데이터 우선, shared R2/D1 write 0), 집계/캐시/서버 본문 변경 없음.
- **코드 및 검증:** `src/pages/ExplorePage.tsx`, `scripts/verify-402-private-heart-count-pair.mjs`, `public/app-version.json`(404→405). 코드+검사 최종 소스 commit `9537665929f2c1d6de0ea981966ea308c7a4cca0`. [408 Run 38244194395](https://github.com/andrawing1212/soridraw-music/actions/runs/38244194395) SUCCESS: app405 curated entry assertions, 기존 416 서버/클라이언트 좋아요, 팔로우 보호, TypeScript, Build, live Rules read-only PASS. 실기기 UX 및 Work 독립 감사 미검증.
- **배포:** app405 [PREVIEW Firebase Hosting Run 38244405202](https://github.com/andrawing1212/soridraw-music/actions/runs/38244405202) SUCCESS, `preview.soridraw.com` `PREVIEW_APP_VERSION=405`, exact index build PASS, TEST/PRODUCTION unchanged PASS, RTDB Rules skipped. Functions/Cloudflare Worker/D1/R2/사용자 원본/DB migration/backfill/delete 변경 0. 릴리스 트리거 `867cb22f7cf06bc18b79087aeb76c25e7215436d`.
- **서버 읽기 전용 진단:** [38242496215](https://github.com/andrawing1212/soridraw-music/actions/runs/38242496215), [38242959363](https://github.com/andrawing1212/soridraw-music/actions/runs/38242959363), [38243351165](https://github.com/andrawing1212/soridraw-music/actions/runs/38243351165) PASS. 11:25 UTC까지 Settle Function HTTP204 24건 관측, **Cloudflare D1 `explore_like_private_acceptance_416` 존재 NO**, pending 069 NO, RTDB `publicSync/exploreLike` 마지막 갱신 10/10 03:46 UTC. Non-delivery (RESCHEDULED/STALE/EMPTY) 안전 로그 패턴 0건이며 **HTTP204는 416 canonical 성공의 증거가 아님**. 실제 PREVIEW Worker 활성 트래픽 100%, 서명 route/handler on, Worker DB binding은 공유 D1 정확 일치 확인. 정확한 사용자의 등록 accepted/Cloud Task final 결과는 사용자 정보 없이 읽는 로그로 미확정. Function/Worker/D1 reset 및 전체 재처리 금지.
- **남은 리스크와 다음 한 작업:** app405 추천곡 reload 모바일↔PC 실사용 다시 검증. 5분 뒤 최종 Worker/D1 receipt와 다른 계정 공개 count 반영은 별도 근본 FAIL이며 앱 UI 보정으로 성공이라 판단하지 않음. 실패 시 정확한 단일 UID/window에서 서버 accepted→Task → canonical handoff 상태의 프라이버시 안전 증거를 확보한 뒤 수정. shared user data 강제 삭제·리셋 금지, TEST/PRODUCTION 승격 금지.
- **3중 진행률 유지:** Stage416 전체 1/4·25%; 앱 속도 5/5·100%; 좋아요 5분 정산 3/4·75%(실사용 FAIL). app405 표시 경로 소스/QA/배포 PASS, 실사용 검증 전.

---

## CURRENT — PREVIEW app404 새로고침 후 개인 좋아요 이전값 복귀 수정 배포 SUCCESS / 실제 PC·모바일 검증 전 (2026-10-12 KST)

- **사용자 재현:** 같은 UID PC·모바일 간 실시간 좋아요·해제는 바르게 수신되지만 새로고침 시 이전 하트/숫자로 되돌아가는 app403 결함. 「성적표 대소동」, 「창문을 조금 열고」, 「조금 달라진 기분」 사진 비교. 이 결함은 server 5분 정산 실사용 실패와 **별도**로 관리.
- **원인/수정:** `src/services/exploreLikeIntent416.ts` 수신 힌트는 이전에 모듈 메모리 전용, 재실행 첫 RTDB snapshot은 보안상 skip하므로 기존 canonical cache가 복귀. app404는 **실시간으로 실제 받은 동일 UID의 pending/accepted 잠정 변경만** 기기 localStorage에 UID-scoped 최대 50건·Master 최대 20분+30초 한도로 저장/복원. 무검증 cold RTDB 최초 snapshot replay는 계속 금지. rejected/정확한 accepted 또는 signed final receipt 시 같은 operationId overlay 제거, 계정 전환 시 삭제, 손상/만료/다른 계정 자료 무시. `exploreLikeService.ts`는 서버에 변화 없는 새로고침 시 viewer 전용 낙관적 하트-숫자 쌍만 복원. Canonical D1/R2/public cache 변경 없음.
- **코드:** `src/services/exploreLikeIntent416.ts`, `src/services/exploreLikeService.ts`, `scripts/verify-416-private-like-intent.mjs`, `.github/workflows/verify-408-like-repair-code.yml`, `public/app-version.json` (403→404). 구현 `3f86f10bd839f29312e547ed8d195c2bc0b2dae8`, QA 포함 `6428ab036ca097b5e7d77df13e4e1a859bd99833`, app404 버전 `d4a083b5155e396beb99f36d1752741ffee155ac`.
- **검사:** 408 Targeted Like Repair Quality [38240513420](https://github.com/andrawing1212/soridraw-music/actions/runs/38240513420) SUCCESS, **app404 exact** 408 QA [38240795296](https://github.com/andrawing1212/soridraw-music/actions/runs/38240795296) SUCCESS. Stage416 두 기기 시뮬레이션·동일 기기 refresh·거절·정확 최종 수신·다른 UID/손상/20m 만료·서버 추가 쓰기 0 재현 PASS. TypeScript, Build, 기존 좋아요/팔로우·Rules read-only PASS. 실제 브라우저 PC↔모바일 촬영 재검증 전.
- **PREVIEW 배포:** `preview` app404 Hosting only, 트리거 commit `5a6a0c52f467ac565d81ae25cd01c1187fa0b05a`, [Release Run 38241014684](https://github.com/andrawing1212/soridraw-music/actions/runs/38241014684) **SUCCESS**. `preview.soridraw.com` `PREVIEW_APP_VERSION=404`, exact `index.html` build SHA PASS, TEST/PRODUCTION Hosting 및 branch 비변경 PASS. RTDB Rules Deploy=SKIPPED, Firebase Functions/Cloudflare Worker/D1/R2/공유 원본 사용자 데이터 변경/마이그레이션/백필 0.
- **남은 위험:** 앱404는 **이미 그 기기에 수신된 잠정 상태**만 새로고침 때 보호하며, 다른 기기에서 앱을 꺼둔 동안 놓친 신호를 전계정 강제 동기화하지 않음. 임시 hint는 **canonical 확정이 아니므로** 만료 뒤 또는 서버 final 실패 시 다시 이전 값이 보일 수 있음. 앞선 5분 최종 D1 접수 미확인/공개 B 카운트 미반영은 별도 FAIL로 지속; 신뢰할 만한 실제 Task→D1→final 증거 전 Stage416 완료 판정 불가.
- **다음 한 작업:** 사용자 A계정/모바일↔PC에서 변경 직후 각자 refresh, 반대 클릭/다시 refresh, 마지막 클릭 +5분+30초 뒤 canonical·공개 B 숫자 확인. 실사용 FAIL이면 source 기록과 정확한 server receipt 확인 후 단일 단계 보완. 새 버전만으로 전체 Explore read/write 발생 금지. TEST/PRODUCTION 승격 금지.
- **진행률:** Stage416 1/4·25%, 앱 속도 5/5·100%(기존 합격 세부 작업), 개인 5분 정산 3/4·75%(실기기 FAIL 보류). app404 복원 소스+QA+Hosting 배포 PASS, 실기기 QA 전.

---

## CURRENT — app403 PC↔모바일 좋아요 실시간 일치 후 reload 회귀 재현/코드 원인 경로 확인 (2026-10-12 KST)

- **제품 FAIL:** 사용자 제공 모바일/PC 비교 화면에서 같은 계정의 실시간 좋아요/해제는 반영되지만 각 기기 새로고침 후 수신했던 최신 하트·잠정 숫자가 이전 캐시 상태로 돌아감. 예시 「성적표 대소동」, 「창문을 조금 열고」, 「조금 달라진 기분」. 하트와 계정 내 잠정 숫자 0/1이 뒤바뀜. 5분 정산 및 reload 보존 정상 기능 보장 미달.
- **코드로 확인한 수신 복원 단절:** `src/services/exploreLikeIntent416.ts`은 remote intent를 `localIntentByUid416` 메모리에만 유지, cold reload 첫 `onValue` snapshot을 무조건 건너뜀, 반면 `seenVersion416`은 UID-scoped localStorage에 남김. `src/services/exploreLikeService.ts`은 수신 메모리 힌트가 없으면 기존 outbox/accepted/R2/cache로 fallback. `ExplorePage.tsx`는 active remote-intent 개인 잠정 하트·숫자 UI만 repaint하므로 reload 후 과거 값 표시는 소스상 충분히 설명됨. 이는 서버 D1 final 실패와 구분되는 별도 결함이며, 해당 곡의 정확한 최종 D1 저장/Task 실패 지점은 여전히 미확정.
- **안전 지침:** 첫 RTDB client-writable 임시 신호를 cold reload 때 무조건 재생하거나 60분 영구 canonical로 사용하는 단순 패치 금지. pending/operationId/version과 server-only `privateLikeFinal416` 증거를 구분하고 이전 opposite click/최종 ACK/기존 개인 캐시 보호. D1/Firestore 읽기·쓰기/전체 Feed scan/페이지 재진입 mutation 금지. 세부 Codex 작업은 `DOCS/NEXT_CODEX_TASK.md` 최신 섹션 기준.
- **현재 실행 상태:** 코드 수정 0, commit은 상태문서 기록만, PREVIEW Hosting app403 및 이전 `recordPrivateLike416` 단일 Function 배포 유지. TEST/PRODUCTION 변경 없음, 실사용 PASS 아님. Stage416 전체 1/4·25%, 앱 속도 5/5·100%, 개인 좋아요 5분 3/4·75%.

---

## POSTDEPLOY READONLY — app403 Stage416 Callable 복구 배포 직후 기준 상태 (2026-10-12 10:43 UTC)

- 신규 코드 배포 [38237388824](https://github.com/andrawing1212/soridraw-music/actions/runs/38237388824) SUCCESS 이후 서버 익명 감사 [38238069865](https://github.com/andrawing1212/soridraw-music/actions/runs/38238069865) SUCCESS: `recordPrivateLike416`, Schedule, Settle 동일 runtime identity; Cloud Tasks queue RUNNING; Master private/public 각 5분. 새 클릭이 없는 시점의 공개 버스 마지막 갱신 2026-10-10 03:46:49 UTC, D1 416 acceptance / 069 pending 각 bounded SELECT 존재 NO, 검사 결과 D1 write 0.
- **의미:** 변경된 Callable 함수의 배포/운영계정/예약대기열은 정상이나 **이전 사용자의 미완료 좋아요가 자동 복구됐다는 뜻이 아님**. 다음 새 인증 클릭에서 기존 만료 서버 창을 발견하면 서버 복구 Task 생성 → 정확한 원본 클릭 재전송 → 5분 후 최종 정산을 실사용으로 추적해야 함. 이 시점에서 실사용 기능 FAIL/미검증이며 TEST 승격 보류.
- 세 진행률 변경 없음: Stage416 1/4·25%, 앱 속도 5/5·100%, 개인 5분 정산 3/4·75%. Preview app403, TEST/PRODUCTION 비변경.

---
