# Follow Functions source and build provenance — archive only

## Exact build/source inputs

| Input | Git blob |
|---|---|
| Main `functions/src/index.ts` at `4139321c1dcef515582b0cbfee531e545b4bdc6a` | `f85b76d1df7cd0e64f5af236bb85fa17d9cb013f` |
| PREVIEW `functions/src/index.ts` at `971b666f078a310b79971da518b18a4fde4d26af` | `ff8c7d20e512d6713eac27a7bc578571c3aaae05` |
| Main `functions/package.json` | `38b6115af9097891b803e1b165dd1470829aeffb` |
| PREVIEW `functions/package.json` | `34012584e2aad236be4165c07892dd68c904e962` |
| Shared `functions/package-lock.json` | `c6e9e9089483ccfde31d33739c9228b50d3f8cce` |
| Shared `functions/tsconfig.json` | `7ce05d039d680e58fcf3c03a64992831537b8bda` |

The package lock and TypeScript config are byte-identical between main and PREVIEW. The only package.json script difference is PREVIEW's additional `build:qa578` script. The main and PREVIEW `deploy` script is the same unrestricted `npm run build && firebase deploy --only functions` at the archived base. PR #1710 separately proposes a fail-closed npm deploy guard and remains unmerged/review-pending; do not treat the base main package snapshot as already guarded.

## Follow source closure

The archived six follow endpoint exports are PREVIEW-only:
- `publishExploreOwnerFollower542`
- `enrollOwnerFollow544Candidate`
- `verifyOwnerFollowEpoch547Candidate`
- `publishExplorePublicFollow669`
- `revokePublicFollowOnAuthDelete669`
- `verifyExploreFollowActor713`

Their exact local module closure is preserved under `functions/src/`:
- 542 → `ownerFollowScope653`
- 544 → `ownerFollowScope653`, `ownerFollowLifecycle534`
- 547 → `ownerFollowScope653`, `ownerFollowLifecycle534`
- 669 publish → `explorePublicFollowAuthGeneration669`, `explorePublicFollowSignal667`
- 669 deletion → `explorePublicFollowAuthGeneration669`
- 713 actor proof → no local imports

The source verifier pins all source blobs, checks the 31→72 index delta, six export presence, local import closure, package lock/config identity, and activation gates. APP542/544/547/669 remain compiled OFF. APP713 source is compiled open only for its fixed canary UID; it is not general enrollment or general rollout authority.

## Deployment/provenance boundary

Historical individual Functions GETs recorded some endpoints ACTIVE, but a resource being ACTIVE does not prove exact source bytes, compiled-open gate, normal business ACK, or current full inventory. The archived PREVIEW index is a historical export map and is not a deployable main index. This archive intentionally does not copy all 41 PREVIEW-only exports or modify main `functions/src/index.ts`.

The local verifier is source-only; it was not executed in this GitHub-only session. No Functions build/deploy, Firebase API call, secret read, IAM change, user-data operation, or production deployment occurred.

Reproduce from repository root:

```bash
node server-source/recovery/preview-971b666f078a/functions/verify-follow-source-closure.mjs
```
