# Approved server provenance and migration gates

This note records only existing approved evidence referenced by #1592. It is not a fresh live inventory and does not authorize deployment.

## Firebase Functions — individual GET evidence

Source: #1592 comment 7524256529, reusing Actions #46434052672, job 141901173277 (2026-11-30 UTC).

The job's individual Functions v2 GET requests returned HTTP 200 / ACTIVE in `asia-northeast3` for the following eight functions. The overall job exited 2 because separate RTDB exact-source and App Check checks failed; do not label the whole job PASS.

| Function | Recorded updateTime UTC |
|---|---|
| `publishExploreOwnerFollower542` | 2026-11-14T16:13:17.778874519Z |
| `enrollOwnerFollow544Candidate` | 2026-11-24T11:34:30.179070299Z |
| `verifyOwnerFollowEpoch547Candidate` | 2026-11-14T16:07:19.687856189Z |
| `publishExplorePublicFollow669` | 2026-11-15T15:29:58.618735383Z |
| `privateLikeFinalReceipt416Candidate` | 2026-10-12T08:17:41.327718364Z |
| `publicLikeRelease416Candidate` | 2026-10-15T19:04:12.649961435Z |
| `publicationRelease431Candidate` | 2026-10-19T14:52:38.607817394Z |
| `publicLikeWindowConfig448Candidate` | 2026-10-16T04:36:19.289081330Z |

`verifyExploreFollowActor713` was identified as live source in #7523808523, but was not an individual GET target in the cited job. Its HTTP status, ACTIVE state and updateTime are not established by this job.

## Additional 431 evidence

- #7497035568: approved read-only observation recorded 431 Candidate and 416 Public/Private Candidates ACTIVE at 100% traffic at that observation time.
- #7504099553: separately approved 431 Production Cloud Build/Cloud Run provenance; active revision `publicationrelease431production-00001-hob`, 100% traffic.
- #7505432482: GET 405 and invalid-HMAC POST 403 rejection checks PASS; this is not a valid callback or normal operation ACK.
- #7524430780: exact 431 empty genesis ledger initialization/readback PASS, token revocation confirmed. This does not establish authority, writer fence, in-flight drain, settled receipt or normal operation ACK.

## 416 / 448 release gate

The latest accepted record #7524430780 says no approved new runtime/digest/ACK evidence exists for the integration candidate. Current prep HEAD `1a64508ab0efa6b3f781120e871c8326676426c9` had no Actions run for its exact SHA. Keep 416/448 RELEASE HOLD. Exclude unapproved observation #48093509895 per #7522984259.

## RTDB provenance

#7524256529 reuses #46434408693 / job 141902398277 as a 2026-11-30 historical unchanged-baseline observation:
- stable JSON SHA256: `f2d20dd20871bc85485c0fc2472943a05837902a05c75f159c3d16ac19d1abc3`
- source rules SHA256: `de49e456083e93861c045240e3faedf73c5404390fd0afd35e10ea17b3cd5424`
- historical additive node hashes: `/ownerFollowerSync532` = `20d4efe19bb1317f46b4700f4d96b1b65003897e21997d2b684c93df6393c0ec`; `/publicSync/exploreFollowProfiles667` = `2360eda0ad24e88e30b6d806c90f550cf2e8e4d08c209b367daf31bc2e9c8820`.

These are historical hashes and node-presence evidence, not current raw-rule bytes or proof of current reconstruction equality. Keep `database.rules.json` unchanged and do not designate the archived inputs as a deployable rules file until current live bytes can be compared.

## Explore Worker provenance

#7522984259 reuses approved Cloudflare GET evidence #48093960184 and #48093496286: active PREVIEW/PRODUCTION Worker versions are pinned, but required 103 DO binding `EXPLORE_CATALOG_WRITER_103` and readiness binding `SORIDRAW_CATALOG_ALL_WRITERS_READY_103` are absent; endpoint hashes match across environments, so environment endpoint contract remains HOLD. #7523808523 says main canonical source is older than the live Worker; PREVIEW canonical plus patches is a recovery reference, not proof of exact current live deployed bytes. Reconcile via approved Worker fingerprint/provenance before canonical promotion.

## Non-negotiable migration rules

- Preserve source only until exact live source/runtime mapping is established.
- Do not export or activate OFF candidates from the archived index.
- Do not deploy the full Functions bundle or RTDB rules from incomplete main sources.
- No new workflows, credentials, secrets, IAM changes, endpoint calls, Worker/Functions changes, user-data writes or deployment as part of this archive PR.
- GPT EXPLORE retains ownership of 431/416/448 and Worker patches 101/103; this archive does not transfer file ownership.
