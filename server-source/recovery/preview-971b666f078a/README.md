# SORIDRAW server-source recovery snapshot

- Purpose: preserve exact PREVIEW server-source inputs in main for recovery and reconciliation.
- Snapshot ref: `971b666f078a310b79971da518b18a4fde4d26af`
- Snapshot commit tree: `0363ca4c484aeedcce0c84b00902f9da7486ee1a`
- This directory is **archive-only**. It is not wired to Firebase, RTDB, Cloudflare deployment, build, or release workflows.
- Do not deploy these files directly. Do not replace `functions/src/index.ts`, `database.rules.json`, or the active Worker from this archive without a separate exact live-provenance review and approved migration PR.
- The snapshot is not proof that every archived module/patch is currently active in production. OFF/candidate code remains OFF; no activation is authorized.
- Functions exports in the archived index are historical reference only. In particular APP542/544/547 and APP669 modules carry compiled-OFF comments/guards; APP713 is canary-scoped. Archive inclusion does not change those gates.
- RTDB files are reconstruction inputs only. The current live RTDB raw source remains unavailable in the approved read-only path; historical hashes do not prove present-day byte equality.
- Explore Worker canonical + patches are the PREVIEW reference chain. Existing live evidence identifies a PREVIEW-family Worker with environment host transformation, but this archive alone does not prove exact live deployed bytes. Patch 101/103 and associated runtime transitions remain under GPT EXPLORE ownership.
- Media Worker is intentionally excluded; prior #1584 evidence says main contains the newer preserved folder/color behavior.
- No workflow, secret, IAM, runtime, user data, deployment, or production configuration was changed.

## Included source paths and exact original Git blob IDs

- `functions/src/index.ts` — `ff8c7d20e512d6713eac27a7bc578571c3aaae05` (171659 bytes)
- `functions/src/exploreOwnerFollowerWebhook542.ts` — `35bdd8394f480de97a5216886b7eb2ff02d2e324` (6911 bytes)
- `functions/src/ownerFollowScope653.ts` — `3d90b427cb52cb32507246bcdc4ada3902c16a53` (1967 bytes)
- `functions/src/ownerFollowEnrollment544.ts` — `53ed59b3e6ae1832cd6f8200b8c5c27313d443b9` (5956 bytes)
- `functions/src/ownerFollowAuthProof547.ts` — `f8c1d896a421d8c3b58b1ce25b4c2ffe776b6f31` (6540 bytes)
- `functions/src/ownerFollowLifecycle534.ts` — `5a6acc4a2fcebe0cb9245b9384102ff7c21a8fa8` (9368 bytes)
- `functions/src/explorePublicFollowEndpoint669.ts` — `4c0c739871b23583f5ea0a5b1701d11d493bc419` (5993 bytes)
- `functions/src/explorePublicFollowDeletion669.ts` — `572b3aa7c7bba293f249e4162809f58186d80f00` (1734 bytes)
- `functions/src/explorePublicFollowAuthGeneration669.ts` — `d62a331b48a9a844b2bce745031375ef6d2573dc` (705 bytes)
- `functions/src/explorePublicFollowSignal667.ts` — `593f2442d6587871d417585c5341aa7a3fa35aae` (6564 bytes)
- `functions/src/ownerFollowActorVerify713.ts` — `57a0272cb22afec8076fa9c7e4821966c61f1d2d` (5333 bytes)
- `scripts/lib/public-follow-rules-667.mjs` — `e7e64d869ec68c411fe027f05e91e7f53b9b6f3f` (4213 bytes)
- `scripts/emulator/app550.additive.database.rules.json` — `7051d018094cc109b2a171f493ea3be298a4bbe6` (21318 bytes)
- `cloudflare/explore-worker/canonical/preview-entry.js` — `23b38dc0222ba3d6433e40d64450e90576f98127` (191071 bytes)
- `cloudflare/explore-worker/canonical/preview-worker.js` — `229140eb8bb4149d696180f2c08fcc31fd22c4e7` (2158704 bytes)
- `cloudflare/explore-worker/canonical/source-base.json` — `9b12dd1a4d0d711f0cefdabdd6896c6717d82da8` (253 bytes)
- `cloudflare/explore-worker/canonical/source-sha256.txt` — `90f2924b5f8ae1fbecc67ee7006ee243b1456931` (65 bytes)
- `cloudflare/explore-worker/canonical/wrangler.preview.jsonc` — `2d0dc01a782c2daf4110d2a053588165f790bd2f` (2148 bytes)
- `cloudflare/explore-worker/patches/097-follow-abuse-guard.mjs` — `31342564b00e6d1c7d0aeda568bd3ea387244bae` (6170 bytes)
- `cloudflare/explore-worker/patches/099-stage416-public-window-defer.mjs` — `935d7a22f1b8cb91705bf097fe6bbebc0fdfeafd` (9661 bytes)
- `cloudflare/explore-worker/patches/100-music-note-next-song-legacy-parity.mjs` — `81ca10f31ac724104ae062160086920460685e26` (10944 bytes)
- `cloudflare/explore-worker/patches/101-publication-live-convergence.mjs` — `de7bad7b01f81af57d6bffafbd93381d7c9652d6` (19228 bytes)
- `cloudflare/explore-worker/patches/102-music-note-content-only-511.mjs` — `23f915030102d8377cbba4c6ad7d59aebec780ba` (55013 bytes)
- `cloudflare/explore-worker/patches/103-track-catalog-writer.mjs` — `20b1ec5ebe21bf0714581389132659dd2cc664fe` (52993 bytes)

## RTDB reconstruction pack (source-only)

The `rtdb/` directory now preserves both exact rules baselines and a deterministic, explicitly non-deployable reconstruction candidate:

- `rtdb/main-database.rules.json` — main base blob `40f4384e67251cab4b9cf6346e410ca684fff317`.
- `rtdb/preview-database.rules.json` — PREVIEW base blob `25ae33c32479cd5a38fc50ef9bed064dd4083391`.
- `rtdb/reconstructed-rules.candidate.json` — generated candidate blob `b96b67fc9b9744ad4ed9307248b7d7899358ec99`.
- `rtdb/reconstruct-rules.mjs` — read-only, local source verifier blob `9f8cd9901d7add7f2d24d1fc41e365a76742dd0d`.
- `rtdb/README.md` — exact source delta, limitations and reproduction instructions.
- Exact source copies of APP416 builder, APP418 delta verifier, APP548 owner-rule verifier, and APP667 rule/syntax verifiers are under `scripts/`.

The source comparison found exactly eight PREVIEW-vs-main additive rule paths. The candidate then adds the owner-private 532 root and public-follow 667 child, for exactly ten changed paths against main. The candidate preserves root read/write denial, 532/667 client-write denial, server-only publication/curated write boundaries, and intentionally excludes Stage416 private batch/final roots and Stage420.

The candidate includes the historical `studioHeartHandoffs` schema only as a rule reconstruction input; Studio handoff behavior remains OFF. It is not connected to Firebase configuration or deployment. The in-session structural comparison passed; the archived Node verifier is supplied for later local reproduction and was not executed by this ChatGPT GitHub-only session.

**Critical limitation:** this reconstruction is derived from main/PREVIEW source and the exact APP550/APP667 source chain. It is not proof of current live RTDB equality. Historical hashes from #46434408693 remain historical; no current raw live Rules GET was available. `database.rules.json` remains untouched and the candidate is not deployable.


## Explore Worker canonical pack

The `cloudflare/` directory now preserves both main and PREVIEW canonical snapshots, plus the PREVIEW source patch chain:

- Main canonical worker SHA256: `43b71e2892cbade0ce33911b7157286bd4c84eb7b516575769130412df34e673`.
- PREVIEW canonical worker SHA256: `a648cabb17da6e8dbe9ce482ad94f8c8fd5a5e152eaba312954592ac013dc482`.
- Main and PREVIEW entry/worker/config files are retained separately; both archived Wrangler files still declare the PREVIEW worker name and are not production configs.
- PREVIEW patches 034, 035, 097, 099, 100, 101, 102 and 103 are preserved. Patch 102→103 exact digest handoff ends at the PREVIEW canonical fingerprint.
- `cloudflare/verify-canonical-source.mjs` is a read-only local verifier for source blob pins, actual worker SHA256, patch markers and the 102→103 digest handoff.

This is exact source preservation and fingerprint evidence, not a claim that the current active production Worker equals either archived canonical. The historical 2026-11-30 live observation described the live Worker as PREVIEW-family plus notification-host transformation. Current approved Cloudflare GET evidence still shows missing 103 DO/readiness bindings and equal 431 endpoint hashes across environments. GPT EXPLORE retains Worker 101/103 and 431/416/448 ownership. No active Worker, binding, secret, D1/R2, or runtime was changed.


## Functions follow-source build provenance

The `functions/` directory preserves exact main/PREVIEW Functions index and package inputs, plus a read-only follow-source closure verifier:

- Main index blob `f85b76d1df7cd0e64f5af236bb85fa17d9cb013f`; PREVIEW index blob `ff8c7d20e512d6713eac27a7bc578571c3aaae05`.
- Main package blob `38b6115af9097891b803e1b165dd1470829aeffb`; PREVIEW package blob `34012584e2aad236be4165c07892dd68c904e962`.
- Package lock and tsconfig are byte-identical across the two source refs (`c6e9e908...` and `7ce05d03...`).
- The main/preview `deploy` script is identical and unrestricted at the archived base. PR #1710 is a separate unmerged proposal to guard the npm script; do not assume the main baseline is already protected.
- The verifier pins the six follow exports and local module dependency closure, checks the 31→72 export map, and asserts the existing compiled-OFF/canary boundaries. It is read-only and was not executed in this GitHub-only session.

This preserves the source needed to reproduce the follow-function closure without copying the entire PREVIEW export index into deployable main. Current exact runtime source generation/digest and normal ACK remain unproven; the archive is not deployable.


## Reconciliation boundaries

1. Functions: this archive preserves the selected follow-function source closure and its historical export index. It is not added to deployable `functions/src`; the production Functions list still requires a current approved GET inventory and exact source/runtime mapping.
2. RTDB: preserve the two additive follow-rule source inputs, but do not merge them into the deploy target until current live rule bytes can be reconstructed and hash-matched.
3. Explore Worker: preserve the canonical PREVIEW source and patch chain for exact diff/fingerprint work. Do not assume the chain is the current production artifact; compare with approved live Worker provenance before canonical promotion.
4. Activation: existing 431 ledger initialization PASS does not establish authority/fence/drain/settled receipt/normal ACK. 416/448 remain HOLD without approved runtime/digest/ACK and cost evidence.

Source evidence: #1592 comments 7523808523, 7524256529, 7524430780; #1575 comments 7524303126 and 7524469500.