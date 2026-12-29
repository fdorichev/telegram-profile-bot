# telegram-profile-bot

Персональный Telegram-бот `@fdorichev_github_bot` на Cloudflare Workers (бесплатно).
Отвечает в личке на основе секрета `PROFILE_JSON` в Cloudflare (информация о владельце, проекты, ссылки).
Файл `profile.json` приватный — **не хранится в репозитории**.

## Что умеет

- `/start` — приветствие и краткая справка
- `/help` — список команд
- `/about` — кто я и чем занимаюсь
- `/projects` — список проектов со ссылками
- `/links` — контактные ссылки
- Быстрые кнопки и команды `/about` `/projects` `/links` отдают тексты из `PROFILE_JSON` с HTML-разметкой
- Любой текст — ответ ИИ на основе RAG-контекста из KV (`context`) и истории диалога
- Базовый промпт, стоп-слова, имена и тексты `/start` `/help` вынесены в KV-ключ `cfg` (`bot_cfg.json`), чтобы воркер оставался компактным; код читает их один раз на изолят с короткими фолбэками
- Голосовые — Whisper → текст → как обычное сообщение
- Цепочка моделей: `gpt-oss-120b` (Workers AI) → OpenRouter free (nemotron-lightning → nemotron-nano-omni → openrouter/free) → `llama-4-scout` (Workers AI) → заглушка

## Защита от спама

- **Лимиты:** 15 реальных запросов в минуту и 60 в день на пользователя — один KV-ключ `lim:{userId}` (минутный антифлуд + защита дневного пула нейронов). Команды и стикеры/фото без текста квоту не тратят; быстрые кнопки — только минутный лимит.
- **Лимит длины:** 1000 символов на сообщение (2000+ символов — подсказка, без списания квоты)
- **Только private-чаты:** в группах бот молчит и не раскрывает личный контекст
- **Дедупликация:** повторные доставки Telegram с тем же `update_id` отсекаются (`upd:{update_id}`, TTL 24 ч)
- **Вебхук:** обработанные события (включая лимиты и ошибки AI) всегда возвращают 200, чтобы Telegram не ретраил их; авторизация — заголовок `X-Telegram-Bot-Api-Secret-Token` или точный секрет в пути
- **Таймауты:** 10 с на Telegram/OpenRouter, 25 с на Workers AI/Whisper; `/stats` экранирует пользовательский ввод (XSS)

## Структура

```
telegram-profile-bot/
├── src/
│   ├── index.js      # Cloudflare Worker (вебхук Telegram, rate limiting)
│   ├── reply.js      # формирование ответов (HTML)
├── tests/
│   └── prof_test.mjs # детерминированные тесты без сети
├── bot_cfg.json      # локальный конфиг для KV-ключа cfg (приватный, не в git)
├── wrangler.toml     # конфиг Cloudflare Workers
├── .env.example      # шаблон переменных окружения
└── README.md
```

## Тесты

Без сети и внешних зависимостей, чистый Node:

```bash
node tests/prof_test.mjs
```

Покрывают форматы ответов, HTML-экранирование, кнопки, команды, guard'ы (группы, дедупликация, авторизация вебхука), `/forget`, `/health` и `/stats` (сортировка свежие-сверху, время МСК, XSS).

## Быстрый старт

### 1. Установите wrangler

```bash
npm install -g wrangler
wrangler login
```

### 2. Скопируйте и заполните переменные

```bash
cp .env.example .env
# отредактируй .env: вставь BOT_TOKEN от @BotFather
```

### 3. Создайте KV namespace для rate limiting

```bash
wrangler kv namespace create RATE_LIMIT_KV
```

Добавьте в `wrangler.toml` полученные `binding` и `id`:

```toml
[[kv_namespaces]]
binding = "RATE_LIMIT_KV"
id = "<ваш-id>"
```

### 4. Добавь секреты в Cloudflare

```bash
wrangler secret put BOT_TOKEN
wrangler secret put PROFILE_JSON   # JSON-строка профиля
wrangler secret put WEBHOOK_SECRET   # опционально, для защиты вебхука
```

### 5. Запустите локально

```bash
wrangler dev
```

### 6. Закоммитьте и задеплойте

```bash
git add .
git commit -m "Add telegram profile bot"
git push origin main
wrangler deploy
```

### 7. Установите вебхук (один раз после деплоя)

Замени `<WORKER_URL>` на URL твоего воркера, `<SECRET>` — на WEBHOOK_SECRET:

```bash
curl -X POST "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://<WORKER_URL>/webhook/<SECRET>","secret_token":"<SECRET>"}'
```

Проверить вебхук:
```bash
curl "https://api.telegram.org/bot<BOT_TOKEN>/getWebhookInfo"
```

Удалить вебхук (если нужно переключиться на polling):
```bash
curl -X POST "https://api.telegram.org/bot<BOT_TOKEN>/deleteWebhook"
```

## Редактирование профиля

Профиль хранится в secreto `PROFILE_JSON` в Cloudflare, не в файле. Обновить:

```bash
echo '{"name":"Имя","about":"О себе","projects":[],"links":{}}' | wrangler secret put PROFILE_JSON
```

После изменения нужно перезапустить воркер (`wrangler deploy`).

## Конфиг бота в KV

Промпт, стоп-слова, имена и тексты `/start` и `/help` лежат в KV-ключе `cfg` (локальная копия — `bot_cfg.json`, в git не попадает). Обновить без деплоя кода:

```bash
wrangler kv key put cfg --path bot_cfg.json --namespace-id <KV_NAMESPACE_ID> --remote
```

Если ключа нет, воркер работает на коротких фолбэках из `src/index.js`.

## Деплой и секреты

Обычный путь — `wrangler deploy`: он сам наследует существующие секреты (`bindings_inherit=strict`).

Если загружаешь новую версию напрямую через REST API (`POST .../workers/scripts/<name>/versions`), помни:

- секреты (`BOT_TOKEN`, `PROFILE_JSON`, `WEBHOOK_SECRET`, `OPENROUTER_API_KEY`) **не наследуются сами** — перечисли их в metadata как `{"type": "inherit", "name": "<SECRET>"}` и добавь `?bindings_inherit=strict`;
- `inherit`-биндинги резолвятся против **последней загруженной** версии, а не задеплоенной;
- проверить биндинги версии: `GET .../workers/scripts/<name>/versions/<version_id>` → `resources.bindings`;
- после загрузки версии нужен отдельный `POST .../deployments`, иначе она не поедет в прод.

## Безопасность

- `BOT_TOKEN` и `PROFILE_JSON` хранятся только в Cloudflare Secrets, не попадают в репозиторий
- `profile.json` удалён из git (приватный файл лежит только локально)
- Пользовательский ввод не попадает в ответы бота — профиль только из секрета
- Вебхук защищён `WEBHOOK_SECRET` в пути URL

## Лицензия

Личное использование.
