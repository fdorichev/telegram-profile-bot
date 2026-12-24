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
- Любой текст — краткий профиль

## Защита от спама

- **Rate limit:** 15 сообщений в минуту на пользователя (через Cloudflare KV)
- **Лимит длины:** 1000 символов на сообщение

## Структура

```
telegram-profile-bot/
├── src/
│   ├── index.js      # Cloudflare Worker (вебхук Telegram, rate limiting)
│   ├── reply.js      # формирование ответов
├── wrangler.toml     # конфиг Cloudflare Workers
├── .env.example      # шаблон переменных окружения
└── README.md
```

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

## Безопасность

- `BOT_TOKEN` и `PROFILE_JSON` хранятся только в Cloudflare Secrets, не попадают в репозиторий
- `profile.json` удалён из git (приватный файл лежит только локально)
- Пользовательский ввод не попадает в ответы бота — профиль только из секрета
- Вебхук защищён `WEBHOOK_SECRET` в пути URL

## Лицензия

Личное использование.
