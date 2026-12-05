# SORIDRAW — Claude Code project entrypoint

This repository's authoritative project instructions are in `AGENTS.md`. Read and follow it before acting.

Before each new task or resumed task, inspect:
1. `DOCS/CURRENT_RELEASE_STATE.md`
2. `DOCS/NEXT_CODEX_TASK.md` (read the current section first; historical archive is not an active task)
3. The actual GitHub main branch, relevant open PRs, and the local Git status.

Claude Code is the local development lead. Codex is the parallel implementation agent. GPT is an independent reviewer and residual-problem solver. The director owns product decisions and explicitly approves production deployment.

Do not use TEST. Do not deploy to production, modify shared server resources, change permissions, or mutate user data without the exact required approval. Never push directly to main/preview/production or force-push protected branches. Use a task branch and PR.

This file intentionally avoids duplicating the detailed rules in `AGENTS.md`.
