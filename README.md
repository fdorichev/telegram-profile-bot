---
title: "Telegram Profile Bot"
type: project
status: active
updated: 2026-12-29
summary: "Personal Telegram bot on Cloudflare Workers that answers from a secret profile, project links, and RAG context stored in KV."
---

# Telegram Profile Bot

Personal Telegram bot `@fdorichev_github_bot` on Cloudflare Workers (free).
Responds in private chats based on the `PROFILE_JSON` secret in Cloudflare (owner information, projects, links).
The `profile.json` file is private — **not stored in the repository**.

## Features

- `/start` — greeting and brief help
- `/help` — list of commands
- `/about` — who I am and what I do
- `/projects` — list of projects with links
- `/links` — contact links
- Quick buttons and commands `/about` `/projects` `/links` return texts from `PROFILE_JSON` with HTML markup
- Any text — AI response based on RAG context from KV (`context`) and conversation history
- The base prompt, stop words, names, and `/start` `/help` texts are moved to the KV key `cfg` (`bot_cfg.json`) to keep the worker compact; the code reads them once per isolate with short fallbacks
- Voice messages — Whisper → text → handled as a regular message
- Model chain: `gpt-oss-120b` (Workers AI) → OpenRouter free (nemotron-lightning → nemotron-nano-omni → openrouter/free) → `llama-4-scout` (Workers AI) → stub

## Anti-spam

- **Limits:** 15 real requests per minute and 60 per day per user — one KV key `lim:{userId}` (per-minute anti-flood + daily neuron pool protection). Commands and stickers/photos without text do not spend quota; quick buttons — only the per-minute limit.
- **Length limit:** 1000 characters per message (2000+ characters — hint, without quota charge)
- **Private chats only:** in groups the bot stays silent and does not expose personal context
- **Deduplication:** repeated Telegram deliveries with the same `update_id` are filtered out (`upd:{update_id}`, TTL 24 h)
- **Webhook:** processed events (including limits and AI errors) always return 200 so Telegram does not retry them; authorization — the `X-Telegram-Bot-Api-Secret-Token` header or the exact secret in the path
- **Timeouts:** 10 s for Telegram/OpenRouter, 25 s for Workers AI/Whisper; `/stats` escapes user input (XSS)

## Structure

```
telegram-profile-bot/
├── src/
│   ├── index.js      # Cloudflare Worker (Telegram webhook, rate limiting)
│   ├── reply.js      # response generation (HTML)
├── tests/
│   └── prof_test.mjs # deterministic offline tests
├── bot_cfg.json      # local config for the cfg KV key (private, not in git)
├── wrangler.toml     # Cloudflare Workers config
├── .env.example      # environment variable template
└── README.md
```

## Tests

No network or external dependencies, pure Node:

```bash
node tests/prof_test.mjs
```

They cover response formats, HTML escaping, buttons, commands, guards (groups, deduplication, webhook authorization), `/forget`, `/health`, and `/stats` (newest-first sorting, Moscow time, XSS).

## Quick Start

### 1. Install wrangler

```bash
npm install -g wrangler
wrangler login
```

### 2. Copy and fill in the variables

```bash
cp .env.example .env
# edit .env: insert BOT_TOKEN from @BotFather
```

### 3. Create a KV namespace for rate limiting

```bash
wrangler kv namespace create RATE_LIMIT_KV
```

Add the resulting `binding` and `id` to `wrangler.toml`:

```toml
[[kv_namespaces]]
binding = "RATE_LIMIT_KV"
id = "<your-id>"
```

### 4. Add secrets to Cloudflare

```bash
wrangler secret put BOT_TOKEN
wrangler secret put PROFILE_JSON   # JSON string of the profile
wrangler secret put WEBHOOK_SECRET   # optional, to protect the webhook
```

### 5. Run locally

```bash
wrangler dev
```

### 6. Commit and deploy

```bash
git add .
git commit -m "Add telegram profile bot"
git push origin main
wrangler deploy
```

### 7. Set the webhook (once after deployment)

Replace `<WORKER_URL>` with your worker URL and `<SECRET>` with WEBHOOK_SECRET:

```bash
curl -X POST "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://<WORKER_URL>/webhook/<SECRET>","secret_token":"<SECRET>"}'
```

Check the webhook:
```bash
curl "https://api.telegram.org/bot<BOT_TOKEN>/getWebhookInfo"
```

Delete the webhook (if you need to switch to polling):
```bash
curl -X POST "https://api.telegram.org/bot<BOT_TOKEN>/deleteWebhook"
```

## Editing the profile

The profile is stored in the `PROFILE_JSON` secret in Cloudflare, not in a file. To update:

```bash
echo '{"name":"Имя","about":"О себе","projects":[],"links":{}}' | wrangler secret put PROFILE_JSON
```

After the change, restart the worker (`wrangler deploy`).

## Bot config in KV

The prompt, stop words, names, and `/start` and `/help` texts are stored in the KV key `cfg` (local copy — `bot_cfg.json`, not tracked by git). Update without a code deploy:

```bash
wrangler kv key put cfg --path bot_cfg.json --namespace-id <KV_NAMESPACE_ID> --remote
```

If the key is missing, the worker uses short fallbacks from `src/index.js`.

## Deployment and secrets

The usual path is `wrangler deploy`: it inherits existing secrets automatically (`bindings_inherit=strict`).

If you upload a new version directly via the REST API (`POST .../workers/scripts/<name>/versions`), remember:

- secrets (`BOT_TOKEN`, `PROFILE_JSON`, `WEBHOOK_SECRET`, `OPENROUTER_API_KEY`) are **not inherited automatically** — list them in metadata as `{"type": "inherit", "name": "<SECRET>"}` and add `?bindings_inherit=strict`;
- `inherit` bindings resolve against the **last uploaded** version, not the deployed one;
- check version bindings: `GET .../workers/scripts/<name>/versions/<version_id>` → `resources.bindings`;
- after uploading a version, a separate `POST .../deployments` is required, otherwise it will not roll out to production.

## Security

- `BOT_TOKEN` and `PROFILE_JSON` are stored only in Cloudflare Secrets and do not enter the repository
- `profile.json` was removed from git (the private file exists only locally)
- User input does not enter bot responses — the profile comes only from the secret
- The webhook is protected by `WEBHOOK_SECRET` in the URL path

## License

Personal use.
