# SORIDRAW — Claude Code project entrypoint

This repository's authoritative project instructions are in `AGENTS.md`. Read and follow it before acting.

Before each new task or resumed task, inspect:
1. `DOCS/CURRENT_RELEASE_STATE.md`
2. `DOCS/NEXT_CODEX_TASK.md` (read the current section first; historical archive is not an active task)
3. `DOCS/DEVELOPMENT_BOARD.md`, the actual GitHub main branch, relevant open PRs/Issues, the other team's latest questions and handoffs, and the local Git status.

GPT LEAD and Claude LEAD are equal co-leads (director decision, 2026-12-09, #1575 comment 7523505762). Follow AGENTS.md's 2026-12-09 section for ownership, handoff, cross-review and Q&A. Claude Code is the Claude team's local developer; Codex is the GPT team's parallel developer. Both teams can exchange roles within existing approval and access boundaries.

Use TEST only as `DOCS/ENVIRONMENT_OPERATING_POLICY.md` allows (isolated synthetic-data verification; no write tests until resource isolation is confirmed). Do not deploy to production, modify shared server resources, change permissions, or mutate user data without the exact required approval. Never push directly to main/preview/production or force-push protected branches. Use a task branch and PR.

Language (director decision, 2026-12-06; applies to every Claude Code session, including Orchestrator PR reviewers): write progress updates, final reports, task handoffs, PR titles/descriptions, PR reviews and GitHub comments in Korean. Keep code, identifiers, file paths, commands, APIs and technical proper nouns in their original form. See the 언어 rule in `AGENTS.md`.

This file intentionally avoids duplicating the detailed rules in `AGENTS.md`.
