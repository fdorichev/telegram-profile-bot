---
title: "Telegram Profile Bot"
type: project
status: active
updated: 2026-12-29
summary: "Personal Telegram bot on Cloudflare Workers answering from a private RAG context."
---
# Telegram Profile Bot
## Purpose
Personal Telegram bot `@fdorichev_github_bot` on Cloudflare Workers. Answers private-chat questions using a private RAG context, owner profile data, and project links.
## Status
Active.
## Start Here
- [Project documentation](README.md) — commands, anti-spam limits, structure, deployment.
## Key Docs
- [README](README.md)
- `src/index.js`, `src/reply.js` — Worker implementation.
- `tests/prof_test.mjs` — deterministic offline tests.
## Canonical and Generated
- Canonical source: this directory.
- Private and excluded from indexing: `profile.json`, `bot_cfg.json`, `context.md`, `.dev.vars`, `.env*`.
## Related
- [Telegram Obsidian Bot](../telegram-obsidian-bot/_README.md)
- [Projects](../_README.md)
## Last Reviewed
2026-12-29
