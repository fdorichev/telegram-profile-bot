# telegram-profile-bot

Персональный Telegram-бот `@fdorichev_github_bot` на Cloudflare Workers (бесплатно).
Отвечает в личке на основе файла `profile.json` (информация о владельце, проекты, ссылки).

## Что умеет

- `/start` — приветствие и краткая справка
- `/help` — список команд
- `/about` — кто я и чем занимаюсь
- /projects — список проектов со ссылками
- `/links` — контактные ссылки
- Любой текст — краткий профиль

## Структура

```
telegram-profile-bot/
├── src/
│   ├── index.js      # Cloudflare Worker (вебхук Telegram)
│   ├── profile.js    # чтение profile.json
│   └── reply.js      # формирование ответов
├── profile.json      # данные профиля (редактируй здесь)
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

### 3. Добавь секреты в Cloudflare

```bash
wrangler secret put BOT_TOKEN
wrangler secret put WEBHOOK_SECRET   # опционально, для защиты вебхука
```

### 4. Запустите локально

```bash
wrangler dev
```

### 5. Закоммитьте и задеплойте

```bash
git add .
git commit -m "Add telegram profile bot"
git push origin main
wrangler deploy
```

### 6. Установите вебхук (один раз после деплоя)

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

Удалить вебхук (еśli нужно переключиться на polling):
```bash
curl -X POST "https://api.telegram.org/bot<BOT_TOKEN>/deleteWebhook"
```

## Редактирование профиля

Правь `profile.json` — там поля:
- `name` — имя
- `about` — о себе
- `projects` — массив проектов (`name`, `desc`, `url`)
- `links` — словарь ссылок (`github`, `telegram` и др.)

После изменения `profile.json` нужно перезапустить воркер (`wrangler deploy`).

## Лицензия

Личное использование.
