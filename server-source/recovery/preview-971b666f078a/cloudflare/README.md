# Explore Worker canonical provenance — archive only

## Exact canonical snapshots

| Input | Main `4139321c1dce` | PREVIEW `971b666f078a` |
|---|---|---|
| `preview-entry.js` blob | `ca1c975bd13aa22f245fc67009527e1c230873c1` (89,157 bytes) | `23b38dc0222ba3d6433e40d64450e90576f98127` (191,071 bytes) |
| `preview-worker.js` blob | `8f800e685b30a035dfc50dabe11db131bf638a22` (2,074,357 bytes) | `229140eb8bb4149d696180f2c08fcc31fd22c4e7` (2,155,502 bytes) |
| `source-sha256.txt` | `43b71e2892cbade0ce33911b7157286bd4c84eb7b516575769130412df34e673` | `a648cabb17da6e8dbe9ce482ad94f8c8fd5a5e152eaba312954592ac013dc482` |
| `wrangler.preview.jsonc` blob | `a89d93622208a6feff794da59cf06daeffdf4507` | `2d0dc01a782c2daf4110d2a053588165f790bd2f` |

Exact main and PREVIEW canonical files are preserved in `main-canonical/` and `explore-worker/canonical/`. Their worker source hashes are different; main canonical is not a valid substitute for the PREVIEW reference chain. Both archived Wrangler files are named `wrangler.preview.jsonc` and declare `soridraw-explore-preview`; neither should be treated as a production Wrangler config.

## PREVIEW source lineage preserved

- `source-base.json`: base version `27cc6139-a59c-41d1-9674-4c710d687050`, base SHA256 `52c4cf90573ba1812c403e8623f3ad2e8a2b4d3167409570358d28110155c832`, generated from exact active PREVIEW 034 and patch `035-explore-like-deferred-aggregate-runtime.mjs`.
- Patches 034 and 035 source are preserved alongside 097, 099, 100, 101, 102 and 103.
- The final PREVIEW worker contains the exact markers from patches 034, 035, 097, 099, 100 and 101.
- APP511 patch 102 pins source digest `916550ff8534e5c0e0fb2378c1648e736b184854258b626113c7ad8f2f041f88` → `8538d7cf237890f5719f2667f0fad4605babd741c8bbe472711aa63409f76be5`.
- APP103 patch 103 pins `8538d7cf237890f5719f2667f0fad4605babd741c8bbe472711aa63409f76be5` → final PREVIEW `a648cabb17da6e8dbe9ce482ad94f8c8fd5a5e152eaba312954592ac013dc482`.
- This establishes the preserved final artifact fingerprint and patch 102→103 digest handoff. It does **not** recreate the initial raw 034 base bytes or independently replay every earlier patch; the raw base artifact is not in this archive.

## Active Worker and release boundary

- Existing approved 2026-11-30 live observation #46435663754 described the live Worker as the PREVIEW family plus a notification-host transformation. That is historical lineage evidence, not proof of current exact active bytes.
- Existing current approved Cloudflare GET evidence #48093960184 / #48093496286 pins active PREVIEW and PRODUCTION versions, but both lack `EXPLORE_CATALOG_WRITER_103` DO binding and `SORIDRAW_CATALOG_ALL_WRITERS_READY_103`. The plain-text 431 endpoint hash was the same in both environments, so environment-specific endpoint contract remains HOLD.
- #7521932185 and correction #7522984259 exclude the unapproved Firebase/Cloud Run observation #48093509895. Do not reuse it as operational evidence.
- GPT EXPLORE retains ownership of Worker 101/103 integration and 431/416/448. This archive does not transfer that ownership or change any active Worker.
- No Worker upload, version activation, binding/secret update, D1/R2 access, user-data mutation or deployment occurred.

## Reproduction

From repository root:

```bash
node server-source/recovery/preview-971b666f078a/cloudflare/verify-canonical-source.mjs
```

The verifier is local/read-only and checks Git blob pins, actual worker SHA256 values, patch markers, and the 102→103 digest handoff. It does not access Cloudflare or deploy.
