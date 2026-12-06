# SORIDRAW — Claude Code project entrypoint

This repository's authoritative project instructions are in `AGENTS.md`. Read and follow it before acting.

Before each new task or resumed task, inspect:
1. `DOCS/CURRENT_RELEASE_STATE.md`
2. `DOCS/NEXT_CODEX_TASK.md` (read the current section first; historical archive is not an active task)
3. The actual GitHub main branch, relevant open PRs, and the local Git status.

GPT and Claude Code are co-leads of development (director decision, 2026-12-06): both decide direction, priorities and Codex assignments, and neither stops approved work to wait for the other's approval. Claude Code leads local implementation, checks, PRs, merging checked general code PRs into main, and day-to-day Codex coordination. GPT leads independent review, risk judgment and residual problems. Codex is the parallel implementation agent. The director owns product decisions and explicitly approves production deployment.

Use TEST only as `DOCS/ENVIRONMENT_OPERATING_POLICY.md` allows (isolated synthetic-data verification; no write tests until resource isolation is confirmed). Do not deploy to production, modify shared server resources, change permissions, or mutate user data without the exact required approval. Never push directly to main/preview/production or force-push protected branches. Use a task branch and PR.

Language (director decision, 2026-12-06; applies to every Claude Code session, including Orchestrator PR reviewers): write progress updates, final reports, task handoffs, PR titles/descriptions, PR reviews and GitHub comments in Korean. Keep code, identifiers, file paths, commands, APIs and technical proper nouns in their original form. See the 언어 rule in `AGENTS.md`.

This file intentionally avoids duplicating the detailed rules in `AGENTS.md`.
