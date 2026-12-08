# Functions export delta: main vs PREVIEW

Exact source comparison:
- main `functions/src/index.ts`: `4139321c1dcef515582b0cbfee531e545b4bdc6a`
- PREVIEW `functions/src/index.ts`: `971b666f078a310b79971da518b18a4fde4d26af`
- main named exports: 31
- PREVIEW named exports: 72
- main-only exports: 0
- PREVIEW-only exports: 41

The 41 PREVIEW-only export names are listed below. This is a source diff, not a current production inventory and not an instruction to copy or deploy all 41.

## Follow / account lifecycle (6)

- `enrollOwnerFollow544Candidate`
- `publishExploreOwnerFollower542`
- `publishExplorePublicFollow669`
- `revokePublicFollowOnAuthDelete669`
- `verifyExploreFollowActor713`
- `verifyOwnerFollowEpoch547Candidate`

See `follow-functions-map.md` for module dependencies and the distinction between GCP resource ACTIVE, compiled-open gates, and business ACK.

## Like Stage416 (20)

- `masterGetLikeBatchTiming416`
- `masterGetLikeBatchTiming416Production`
- `masterGetLikeBatchTiming416Test`
- `masterSetLikeBatchTiming416`
- `masterSetLikeBatchTiming416Production`
- `masterSetLikeBatchTiming416Test`
- `privateLikeFinalReceipt416Candidate`
- `privateLikeFinalReceipt416Production`
- `privateLikeFinalReceipt416Test`
- `publicLikeRelease416Candidate`
- `recordPrivateLike416`
- `recordPrivateLike416Production`
- `recordPrivateLike416Test`
- `stage416ReleasePublicWindowCandidate`
- `stage416SchedulePrivateWindowCandidate`
- `stage416SchedulePrivateWindowProduction`
- `stage416SchedulePrivateWindowTest`
- `stage416SettlePrivateWindowCandidate`
- `stage416SettlePrivateWindowProduction`
- `stage416SettlePrivateWindowTest`

Existing approved evidence says Candidate resources are active, but Production receiver/settlement authority, exact integrated runtime, normal ACK and cost gates are not proven. Keep Production and test variants out of main deploy exports until the GPT EXPLORE-owned exact integration candidate passes its own gates.

## Like Stage420 (10)

- `masterGetAtomicLikeLimit420`
- `masterGetExploreLikeLimit420`
- `masterGetExploreLikePolicy420`
- `masterRecoverHeldAtomicLike420`
- `masterSetExploreLikePolicy420`
- `masterUnlockAtomicLike420`
- `masterUnlockExploreLike420`
- `publishExploreLikeIntent420`
- `recoverExploreLikePermit420`
- `renewExploreLikePermit420`

Stage420 is OFF/rolled back in PREVIEW and is not an active feature migration target. Preserve only in the PREVIEW recovery archive; do not activate or add to main deploy exports.

## Publication release Stage431 (3)

- `publicationRelease431Candidate`
- `publicationRelease431Production`
- `publicationRelease431Test`

Candidate and Production have separate approved provenance; Production was created as a separately approved single function. Test was not found in the approved function inventory. Preserve the exact production source generation/digest chain separately; do not substitute PREVIEW candidate bytes or add any of these exports to main as part of this archive.

## Public like window config Stage448 (1)

- `publicLikeWindowConfig448Candidate`

Candidate is recorded ACTIVE. Production config/runtime and Worker secret equality/normal ACK remain unproven; keep HOLD and retain GPT EXPLORE ownership.

## Other (1)

- `masterSetSplitFrameMode`

This export is PREVIEW-only in the source diff; the evidence collected for this archive does not establish its current live runtime status or activation dependency. Do not migrate without separate provenance.

## Migration policy

- First reconcile each exact live function name + region + updateTime + source generation/image digest against source blob and full local dependency closure.
- A function resource marked ACTIVE does not establish that its compiled-open gate is true, a Worker caller is connected, or a normal application ACK succeeds.
- Keep OFF experiments and Test variants out of main deploy exports.
- No bulk Functions deploy or full RTDB Rules deploy from the incomplete main source.
- GPT EXPLORE retains ownership of 431/416/448 and Worker 101/103. This document only records the exact export delta and existing gates.

Evidence references: #1592 comments 7523808523, 7524256529, 7522590143, 7522984259, 7524430780.