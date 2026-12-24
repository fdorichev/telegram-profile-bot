/**
 * telegram-profile-bot — Cloudflare Worker
 *
 * Личный бот @fdorichev_github_bot: отвечает в личке на основе профиля.
 * Профиль задаётся через wrangler secret PROFILE_JSON (JSON-строка),
 * чтобы приватные данные не попадали в репозиторий.
 * Поддерживает команды /start, /help, /about, /projects, /links и свободный текст.
 * Rate limit: 15 сообщений в минуту на пользователя через Cloudflare KV.
 *
 * Деплой:
 *   wrangler deploy
 *   Установить вебхук:
 *     curl -X POST "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
 *       -H "Content-Type: application/json" \
 *       -d '{"url":"https://<worker>.<subdomain>.workers.dev/webhook/<SECRET>","secret_token":"<SECRET>"}'
 */

import { buildReply } from "./reply.js";

// ---------- константы ----------
const RATE_LIMIT_MAX = 15;      // сообщений в минуту
const MSG_MAX_LEN = 1000;       // макс. длина текста сообщения

// ---------- helpers ----------
function getEnv(env) {
  const BOT_TOKEN = env.BOT_TOKEN;
  const WEBHOOK_SECRET = env.WEBHOOK_SECRET || "";
  const PROFILE_JSON = env.PROFILE_JSON || "{}";
  return { BOT_TOKEN, WEBHOOK_SECRET, PROFILE_JSON };
}

function parseProfile(raw) {
  try {
    return JSON.parse(raw);
  } catch (_) {
    return {
      name: "FeBoss",
      about: "Информация пока не заполнена.",
      projects: [],
      links: {},
    };
  }
}

// Убирает суффикс @username из команды, если Telegram прислал /start@botname
function normalizeCommand(text) {
  return text.replace(/@[\w_]+$/, "");
}

function tgUrl(token, method) {
  return `https://api.telegram.org/bot${token}/${method}`;
}

async function tgSend(token, chatId, text, opts = {}) {
  const body = {
    chat_id: chatId,
    text: text,
    parse_mode: opts.parse_mode || "Markdown",
    disable_web_page_preview: opts.disable_web_page_preview !== false,
    ...(opts.reply_to_message_id ? { reply_to_message_id: opts.reply_to_message_id } : {}),
  };
  const res = await fetch(tgUrl(token, "sendMessage"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    console.error("Telegram sendMessage error:", await res.text());
  }
  return res.ok;
}

async function tgAnswerWebAppQuery(token, webAppQueryId, result) {
  const res = await fetch(tgUrl(token, "answerWebAppQuery"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ web_app_query_id: webAppQueryId, result }),
  });
  return res.ok;
}

// ---------- rate limiting через Cloudflare KV ----------
// Ключ: rate:{userId}:{minuteBucket}, TTL 60 сек
async function checkRateLimit(kv, userId) {
  if (!kv) return true; // если KV не подключён — не блокируем
  const minuteBucket = Math.floor(Date.now() / 60000);
  const key = `rate:${userId}:${minuteBucket}`;

  try {
    const current = await kv.get(key);
    const count = current ? parseInt(current, 10) : 0;

    if (count >= RATE_LIMIT_MAX) {
      return false;
    }

    await kv.put(key, String(count + 1), { expirationTtl: 60 });
    return true;
  } catch (err) {
    console.error("rate limit error:", err);
    return true; // при ошибке KV не блокируем
  }
}

// ---------- команды ----------
function cmdStart(profile) {
  const name = profile.name || "Пользователь";
  return (
    `Привет, ${name}! 👋\n` +
    `Я бот-профиль. Вот что я умею:\n` +
    `• /about — информация о владельце\n` +
    `• /projects — проекты\n` +
    `• /links — ссылки\n` +
    `• Просто напиши что-нибудь — и я расскажу про профиль.`
  );
}

function cmdHelp() {
  return (
    `Доступные команды:\n` +
    `• /start — приветствие\n` +
    `• /about — кто я и чем занимаюсь\n` +
    `• /projects — список проектов\n` +
    `• /links — контактные ссылки\n` +
    `• Любой текст — краткий профиль`
  );
}

// ---------- request handler ----------
export default {
  async fetch(request, env, ctx) {
    const { BOT_TOKEN, WEBHOOK_SECRET, PROFILE_JSON } = getEnv(env);

    if (!BOT_TOKEN) {
      return new Response("BOT_TOKEN not configured", { status: 500 });
    }

    const profile = parseProfile(PROFILE_JSON);
    const url = new URL(request.url);
    const path = url.pathname;

    // Health check
    if (path === "/" || path === "/health") {
      return new Response("ok", { status: 200 });
    }

    // Webhook endpoint: /webhook/<secret>
    if (path.startsWith("/webhook/")) {
      const secret = path.split("/").pop();
      if (WEBHOOK_SECRET && secret !== WEBHOOK_SECRET) {
        return new Response("unauthorized", { status: 401 });
      }
      if (request.method !== "POST") {
        return new Response("method not allowed", { status: 405 });
      }

      try {
        const update = await request.json();

        if (update.message) {
          const { message } = update;
          const chatId = message.chat.id;
          const userId = message.from?.id;
          const text = message.text || "";
          const cmd = normalizeCommand(text);

          // Rate limit: 15 сообщений в минуту на пользователя
          if (userId !== undefined) {
            const allowed = await checkRateLimit(env.RATE_LIMIT_KV, userId);
            if (!allowed) {
              await tgSend(BOT_TOKEN, chatId, "Слишком много сообщений. Подождите немного.");
              return new Response("rate limited", { status: 429 });
            }
          }

          // Лимит длины сообщения
          if (text.length > MSG_MAX_LEN) {
            await tgSend(BOT_TOKEN, chatId, "Сообщение слишком длинное.");
            return new Response("message too long", { status: 413 });
          }

          let reply;
          if (cmd === "/start") {
            reply = cmdStart(profile);
          } else if (cmd === "/help") {
            reply = cmdHelp();
          } else if (cmd === "/about") {
            reply = buildReply.about(profile);
          } else if (cmd === "/projects") {
            reply = buildReply.projects(profile);
          } else if (cmd === "/links") {
            reply = buildReply.links(profile);
          } else if (cmd.startsWith("/")) {
            reply = "Неизвестная команда. Напиши /help для списка.";
          } else {
            reply = buildReply.short(profile);
          }

          await tgSend(BOT_TOKEN, chatId, reply);
          return new Response("ok", { status: 200 });
        }

        if (update.web_app_query) {
          await tgAnswerWebAppQuery(
            BOT_TOKEN,
            update.web_app_query.id,
            {
              type: "article",
              id: "profile",
              title: "Профиль",
              input_message_content: {
                message_text: buildReply.short(profile),
                parse_mode: "Markdown",
              },
            }
          );
          return new Response("ok", { status: 200 });
        }

        return new Response("ok", { status: 200 });
      } catch (err) {
        console.error("webhook error:", err);
        return new Response("error", { status: 500 });
      }
    }

    return new Response("not found", { status: 404 });
  },
};
