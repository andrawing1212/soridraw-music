# Follow Functions migration map

This map is a source reconciliation aid for the archive snapshot `971b666f078a310b79971da518b18a4fde4d26af`. It does not declare any function safe to deploy or activate.

## Endpoint-to-source dependency closure

| Function export | Source module | Local source dependencies | Existing approved runtime evidence | Migration status |
|---|---|---|---|---|
| `publishExploreOwnerFollower542` | `functions/src/exploreOwnerFollowerWebhook542.ts` | `ownerFollowScope653.ts` | Individual Functions v2 GET ACTIVE, #7524256529; updateTime 2026-11-14T16:13:17.778874519Z | Source archived; exact current runtime source digest not proven. Source guard says compiled OFF. |
| `enrollOwnerFollow544Candidate` | `functions/src/ownerFollowEnrollment544.ts` | `ownerFollowScope653.ts`, `ownerFollowLifecycle534.ts` | Individual Functions v2 GET ACTIVE, #7524256529; updateTime 2026-11-24T11:34:30.179070299Z | Source archived; exact current runtime source digest not proven. Source guard says compiled OFF. |
| `verifyOwnerFollowEpoch547Candidate` | `functions/src/ownerFollowAuthProof547.ts` | `ownerFollowScope653.ts`, `ownerFollowLifecycle534.ts` | Individual Functions v2 GET ACTIVE, #7524256529; updateTime 2026-11-14T16:07:19.687856189Z | Source archived; exact current runtime source digest not proven. Source guard says compiled OFF. |
| `verifyExploreFollowActor713` | `functions/src/ownerFollowActorVerify713.ts` | none | Identified as live in #7523808523; the cited 8-function summary does not provide its updateTime | Source archived; canary UID gate in source; verify exact live mapping before any change. |
| `publishExplorePublicFollow669` | `functions/src/explorePublicFollowEndpoint669.ts` | `explorePublicFollowAuthGeneration669.ts`, `explorePublicFollowSignal667.ts` | Identified as live in #7523808523; not in the 8-function updateTime table in #7524256529 | Source archived; endpoint guard says compiled OFF; exact live mapping not current. |
| `revokePublicFollowOnAuthDelete669` | `functions/src/explorePublicFollowDeletion669.ts` | `explorePublicFollowAuthGeneration669.ts` | Identified as live in #7523808523; not in the 8-function updateTime table in #7524256529 | Source archived; deletion hook guard says compiled OFF; exact live mapping not current. |

## Shared helpers

- `ownerFollowScope653.ts`: environment/scope fence used by 542, 544 and 547.
- `ownerFollowLifecycle534.ts`: existing `users/{uid}` document lifecycle reservation/read used by 544 and 547; no standalone deleted-UID tombstone table.
- `explorePublicFollowAuthGeneration669.ts`: account-incarnation generation used by 669 publish and deletion.
- `explorePublicFollowSignal667.ts`: signed pair publisher helper; not itself an HTTP endpoint or deployed function.

## Interpretation guardrails

1. A Cloud Functions resource being `ACTIVE` only proves a resource/revision exists and receives configured traffic. It does not prove the handler's internal compiled-open guard is enabled or that a normal business ACK succeeds.
2. A PREVIEW export name is not proof of current production source bytes. Use exact source-generation / image digest provenance before calling a module canonical.
3. Do not add these modules to deployable `functions/src/index.ts` or change their compiled-open guards as part of this archive.
4. Do not change APP542/544/547/669/713 activation, secret bindings, RTDB paths, Worker callers, IAM, or user data.
5. GPT SERVER may own source-preservation and dependency mapping; GPT EXPLORE retains the 431/416/448 and Worker 101/103 integration work. Coordinate before any shared-file edit.

Source references: #1592 comments 7523808523 and 7524256529.