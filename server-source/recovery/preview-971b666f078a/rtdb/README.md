# RTDB source reconstruction candidate — NOT DEPLOYABLE

## Exact inputs

- Main baseline `database.rules.json`: main SHA `4139321c1dcef515582b0cbfee531e545b4bdc6a`, blob `40f4384e67251cab4b9cf6346e410ca684fff317`.
- PREVIEW baseline `database.rules.json`: PREVIEW SHA `971b666f078a310b79971da518b18a4fde4d26af`, blob `25ae33c32479cd5a38fc50ef9bed064dd4083391`.
- APP550 additive source: blob `7051d018094cc109b2a171f493ea3be298a4bbe6`.
- APP667 fail-closed rule helper: blob `e7e64d869ec68c411fe027f05e91e7f53b9b6f3f`.
- Existing rule-source checks archived alongside this candidate: APP416 builder, APP418 delta verifier, APP548 owner-source verifier, APP667 rule verifier and syntax verifier.

## Reconstruction result

The exact source comparison found only eight PREVIEW-vs-main additions before owner/public-follow rules:
1. `publicSync/explorePublication`
2. `publicSync/explorePublicationProfiles`
3. `publicSync/soridrawCuratedRevision`
4. `userSync/$uid/exploreLike/results/$index/canonicalSettled417`
5. `userSync/$uid/exploreLike/results/$index/acceptedAtPublicClock420`
6. `userSync/$uid/exploreLike/results/$index/basePublicLikeCount420`
7. `userSync/$uid/exploreLikeIntent416`
8. `userSync/$uid/studioHeartHandoffs`

The APP550 additive snapshot equals PREVIEW source with the exact curated-revision leaf removed and the exact owner-only `ownerFollowerSync532` root added. The candidate restores that exact curated leaf and applies only the APP667 `exploreFollowProfiles667` child through the existing fail-closed builder.

Against main, the reconstructed candidate differs at exactly ten paths: the eight listed PREVIEW additions, owner-only 532, and public-follow 667. All root-level reads/writes remain denied. The 532 and 667 client write rules remain false; 431 publication and curated revision are server-write-only. Stage416 server-only batch/final roots and Stage420 roots are intentionally absent.

## Important feature boundary

The archived `studioHeartHandoffs` RTDB schema is retained as a reconstruction input only. This does not turn on Studio handoff behavior; current Studio handoff remains OFF. Stage416 private batch/final roots and Stage420 are not included. This candidate does not activate 416, 431, 448, 532, 667, or any feature by itself.

## What this proves — and does not prove

Proved by source comparison in this PR:
- main source vs exact PREVIEW source has only the eight recorded additive paths.
- APP550 additive snapshot is exact PREVIEW-minus-curated plus owner-only 532.
- APP667 builder adds only its one exact child and fails closed on inherited grants or conflicting rules.
- the stored candidate is a deterministic source-derived reconstruction with an exact ten-path delta from main.

Not proved:
- equality with the current live RTDB raw Rules document.
- that historical stable hash `f2d20dd20871bc85485c0fc2472943a05837902a05c75f159c3d16ac19d1abc3` and historical rule hash `de49e456083e93861c045240e3faedf73c5404390fd0afd35e10ea17b3cd5424` still describe the live Rules today.
- current live 532/667/416/431/Studio handoff activation, normal business ACK, or current server writer authority.

The accepted 2026-11-30 evidence #46434408693 is historical only. Current live raw Rules cannot be fetched through the approved read-only path in this execution. Therefore `database.rules.json` remains unchanged and this candidate must never be passed to Firebase deploy. Only a future exact current-live GET + full stable hash/path comparison + independent review may promote a minimal diff into the deploy target.

## Reproduction

From repository root, run:

```bash
node server-source/recovery/preview-971b666f078a/rtdb/reconstruct-rules.mjs
```

The verifier is read-only, local-only, and has no Firebase/network/deploy code. It pins all four original Git blob IDs, checks the eight-node baseline diff, verifies APP550 and APP667 source closure, compares the stored candidate, and rejects any unapproved path or client write grant.
