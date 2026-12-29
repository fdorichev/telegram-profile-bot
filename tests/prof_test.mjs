// Deterministic tests for telegram-profile-bot (no network).
// Run: node tests/prof_test.mjs
import fs from "node:fs";
import worker from "../src/index.js";
import { buildReply } from "../src/reply.js";

const profile = JSON.parse(fs.readFileSync(new URL("../profile.json", import.meta.url), "utf8"));

let pass = 0, fail = 0;
function ok(name, cond, extra = "") {
  if (cond) { pass++; console.log("PASS", name); }
  else { fail++; console.log("FAIL", name, extra); }
}
function eq(name, got, want) {
  ok(name, got === want, `\n  got:  ${JSON.stringify(got)}\n  want: ${JSON.stringify(want)}`);
}

function makeKV() {
  const map = new Map();
  const opts = new Map();
  return {
    map,
    opts,
    async get(k) { return map.has(k) ? map.get(k) : null; },
    async put(k, v, o) { map.set(k, String(v)); opts.set(k, o || null); },
    async delete(k) { map.delete(k); },
  };
}

let calls = [];
globalThis.fetch = async (url, opts = {}) => {
  let body = null;
  try { body = opts.body ? JSON.parse(opts.body) : null; } catch (_) { body = opts.body; }
  calls.push({ url: String(url), method: opts.method || "GET", body });
  return new Response(JSON.stringify({ ok: true, result: {} }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};

function makeEnv(overrides = {}) {
  return {
    BOT_TOKEN: "test-token",
    WEBHOOK_SECRET: "secret",
    PROFILE_JSON: JSON.stringify(profile),
    RATE_LIMIT_KV: makeKV(),
    ...overrides,
  };
}

let uid = 880000000;
function nextUid() { return ++uid; }

async function post(env, update, { path = "/webhook/secret", header = "secret" } = {}) {
  calls = [];
  const headers = { "Content-Type": "application/json" };
  if (header !== null) headers["X-Telegram-Bot-Api-Secret-Token"] = header;
  const res = await worker.fetch(
    new Request("https://bot.test" + path, { method: "POST", headers, body: JSON.stringify(update) }),
    env,
    { waitUntil() {} },
  );
  return { status: res.status, text: await res.text(), calls };
}

function callbackUpdate(data, { chatType = "private", userId = nextUid(), updateId = nextUid() } = {}) {
  return {
    update_id: updateId,
    callback_query: {
      id: "cb-" + updateId,
      from: { id: userId, first_name: "Test" },
      message: { message_id: 1, chat: { id: userId, type: chatType } },
      data,
    },
  };
}

function messageUpdate(text, { chatType = "private", userId = nextUid(), updateId = nextUid() } = {}) {
  return {
    update_id: updateId,
    message: {
      message_id: 2,
      from: { id: userId, first_name: "Test" },
      chat: { id: userId, type: chatType },
      text,
    },
  };
}

const aboutText = profile.about;
const projectsText = buildReply.projects(profile);
const linksText = buildReply.links(profile);

// --- reply.js ---
eq("about = выбранный текст", buildReply.about(profile), aboutText);
ok("about: без старого заголовка FeBoss", !buildReply.about(profile).includes("👤"));
eq("about: HTML экранируется", buildReply.about({ about: "a < b & c" }), "a &lt; b &amp; c");
eq("projects: формат", projectsText,
  "во чё уже сделал :\n" +
  "<b>Portal Cube</b> — неевклидова 3D-галерея, 4 мира, Three.js/WebGL\n" +
  "https://github.com/fdorichev/Portal-Cube-Telegram\n" +
  "<b>Салютница</b> — зимние фейерверки, 12 залпов и слово из искр\n" +
  "https://github.com/fdorichev/Salute-Telegram\n" +
  "<b>prometheus_exporter</b> — метрики CPU/RAM для Prometheus на Python\n" +
  "https://github.com/fdorichev/prometheus_exporter\n" +
  "<b>этот бот</b> — автоответчик на Cloudflare Workers\n" +
  "весь GitHub — https://github.com/fdorichev");
eq("links: формат", linksText,
  "где меня найти :\n" +
  "GitHub — https://github.com/fdorichev\n" +
  "Telegram — https://t.me/fdorichev\n" +
  "канал «просто Федос» — https://t.me/+lumGzOJSuYRhZDdi");
ok("short: about + подсказка", buildReply.short(profile).startsWith(aboutText) && buildReply.short(profile).includes("/projects"));
eq("projects: пустой список", buildReply.projects({ projects: [] }), "Проекты пока не добавлены.");
eq("links: пустые ссылки", buildReply.links({ links: {} }), "Ссылки пока не добавлены.");

// --- callback routing ---
{
  const env = makeEnv();
  const r = await post(env, callbackUpdate("about"));
  const send = r.calls.find((c) => c.url.includes("/sendMessage"));
  const ans = r.calls.find((c) => c.url.includes("/answerCallbackQuery"));
  ok("callback about: 200 + ответ на callback", r.status === 200 && !!ans);
  ok("callback about: HTML + точный текст", send && send.body.parse_mode === "HTML" && send.body.text === aboutText, JSON.stringify(send));
}
{
  const env = makeEnv();
  const r = await post(env, callbackUpdate("projects"));
  const send = r.calls.find((c) => c.url.includes("/sendMessage"));
  ok("callback projects: HTML + точный текст", send && send.body.parse_mode === "HTML" && send.body.text === projectsText, JSON.stringify(send));
}
{
  const env = makeEnv();
  const r = await post(env, callbackUpdate("links"));
  const send = r.calls.find((c) => c.url.includes("/sendMessage"));
  ok("callback links: HTML + точный текст", send && send.body.parse_mode === "HTML" && send.body.text === linksText, JSON.stringify(send));
}
{
  const env = makeEnv();
  const r = await post(env, callbackUpdate("about", { chatType: "group" }));
  ok("callback в группе: не шлёт личный текст", !r.calls.some((c) => c.url.includes("/sendMessage")));
}
{
  const env = makeEnv();
  const r = await post(env, callbackUpdate("unknown"));
  ok("callback unknown: молчит", !r.calls.some((c) => c.url.includes("/sendMessage")));
}

// --- commands ---
for (const [cmd, expected, excluded] of [
  ["/about", aboutText, "about"],
  ["/projects", projectsText, "projects"],
  ["/links", linksText, "links"],
]) {
  const env = makeEnv();
  const r = await post(env, messageUpdate(cmd));
  const send = r.calls.find((c) => c.url.includes("/sendMessage"));
  const kb = send && send.body.reply_markup && send.body.reply_markup.inline_keyboard;
  const flat = kb ? kb.flat() : [];
  ok(`${cmd}: HTML + текст`, send && send.body.parse_mode === "HTML" && send.body.text === expected, JSON.stringify(send));
  ok(`${cmd}: кнопка исключена`, flat.every((b) => b.callback_data !== excluded) && flat.length === 2, JSON.stringify(flat));
}
{
  const env = makeEnv();
  const r = await post(env, messageUpdate("/start"));
  const send = r.calls.find((c) => c.url.includes("/sendMessage"));
  const flat = send.body.reply_markup.inline_keyboard.flat();
  ok("/start: web_app кнопка хаба", flat.some((b) => b.web_app && b.web_app.url === "https://fdorichev.github.io/Telegram-Apps/") && send.body.parse_mode === "HTML");
}
{
  const env = makeEnv();
  const r = await post(env, messageUpdate("/help"));
  const send = r.calls.find((c) => c.url.includes("/sendMessage"));
  const flat = send.body.reply_markup.inline_keyboard.flat();
  ok("/help: 3 быстрые кнопки", flat.length === 3 && send.body.parse_mode === "HTML");
}

// --- guards / infra ---
{
  const env = makeEnv();
  const upd = callbackUpdate("about");
  const r1 = await post(env, upd);
  const r2 = await post(env, upd);
  const sends1 = r1.calls.filter((c) => c.url.includes("/sendMessage")).length;
  const sends2 = r2.calls.filter((c) => c.url.includes("/sendMessage")).length;
  ok("dedupe: повтор update_id отсечён", sends1 === 1 && sends2 === 0 && r2.text === "duplicate", `${sends1}/${sends2}/${r2.text}`);
}
{
  const env = makeEnv();
  const r = await post(env, callbackUpdate("about"), { path: "/webhook", header: null });
  ok("webhook: без секрета 401", r.status === 401);
}
{
  const env = makeEnv();
  const r = await post(env, messageUpdate("привет", { chatType: "group" }));
  ok("группа: текст игнорируется", !r.calls.some((c) => c.url.includes("/sendMessage")));
}
{
  const env = makeEnv();
  const r = await post(env, messageUpdate("/forget", { userId: 990001 }));
  const r2 = await post(env, messageUpdate("/about", { userId: 990001 }));
  ok("/forget: чистит историю и отвечает", r.status === 200 && r2.calls.some((c) => c.url.includes("/sendMessage")));
}
{
  const res = await worker.fetch(new Request("https://bot.test/health"), makeEnv(), { waitUntil() {} });
  ok("/health: 200 ok", res.status === 200 && (await res.text()) === "ok");
}
{
  const env = makeEnv({ BOT_TOKEN: "" });
  const res = await worker.fetch(new Request("https://bot.test/health"), env, { waitUntil() {} });
  ok("без BOT_TOKEN: 500", res.status === 500);
}

// --- /stats: сортировка, время, XSS ---
{
  // Ключи считаем так же, как воркер: сегодня (МСК) минус i дней
  const dayKey = (i) => {
    const d = new Date(Date.now() + 3 * 3600 * 1000);
    d.setDate(d.getDate() - i);
    return `logs:${d.toISOString().slice(0, 10)}`;
  };
  const t = (h, m) => {
    const d = new Date(Date.now() + 3 * 3600 * 1000);
    d.setUTCHours(h, m, 0, 0);
    return d.toISOString();
  };
  const tAgo = (days, h, m) => {
    const d = new Date(Date.now() + 3 * 3600 * 1000);
    d.setDate(d.getDate() - days);
    d.setUTCHours(h, m, 0, 0);
    return d.toISOString();
  };
  const entry = (time, q, name = "Test") => ({ t: time, n: name, ty: "ai", q, a: "ответ" });
  const env = makeEnv();
  // сегодня: три вопроса в хронологическом порядке записи (утро → вечер),
  // плюс старый вопрос трёхдневной давности
  await env.RATE_LIMIT_KV.put(dayKey(0), JSON.stringify([
    entry(t(9, 0), "утренний"),
    entry(t(15, 0), "дневной"),
    entry(t(21, 0), "вечерний"),
  ]));
  await env.RATE_LIMIT_KV.put(dayKey(3), JSON.stringify([entry(tAgo(3, 12, 0), "старый")]));
  const res = await worker.fetch(new Request("https://bot.test/stats/secret"), env, { waitUntil() {} });
  const html = await res.text();
  ok("/stats: 200 html", res.status === 200 && html.includes("Бот-статистика"));
  const qsPart = html.split("Вопросы")[1] || "";
  const rows = [...qsPart.matchAll(/<tr><td>(.*?)<\/td><td>(.*?)<\/td><td>(.*?)<\/td><td>/g)].map((m) => m[3]);
  ok("/stats: свежие сверху (вечерний → дневной → утренний → старый)",
    rows.length === 4 && rows[0] === "вечерний" && rows[1] === "дневной" && rows[2] === "утренний" && rows[3] === "старый",
    JSON.stringify(rows));
  const times = [...qsPart.matchAll(/<tr><td>(\d{4}-\d{2}-\d{2} \d{2}:\d{2})</g)].map((m) => m[1]);
  ok("/stats: время в формате МСК и по убыванию", times.length === 4 && times[0] >= times[3] && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(times[0]), JSON.stringify(times));
}
{
  const d = new Date(Date.now() + 3 * 3600 * 1000);
  const key = `logs:${d.toISOString().slice(0, 10)}`;
  const env = makeEnv();
  await env.RATE_LIMIT_KV.put(key, JSON.stringify([
    { t: new Date().toISOString(), n: "<script>x", ty: "ai", q: "<script>alert(1)</script>", a: "ок" },
  ]));
  const res = await worker.fetch(new Request("https://bot.test/stats/secret"), env, { waitUntil() {} });
  const html = await res.text();
  ok("/stats: XSS экранируется", res.status === 200 && html.includes("&lt;script&gt;alert") && !html.includes("<script>alert"), html.slice(0, 200));
}
{
  const res = await worker.fetch(new Request("https://bot.test/stats/not-the-secret"), makeEnv(), { waitUntil() {} });
  ok("/stats: чужой секрет 401", res.status === 401);
}
// --- /stats: все вопросы за неделю (не обрезаются на 30) ---
{
  const d = new Date(Date.now() + 3 * 3600 * 1000);
  const key = `logs:${d.toISOString().slice(0, 10)}`;
  const env = makeEnv();
  const arr = Array.from({ length: 35 }, (_, i) => ({
    t: new Date(Date.now() - i * 1000).toISOString(), n: "Test", ty: "ai", q: `вопрос ${i}`, a: "ок",
  }));
  await env.RATE_LIMIT_KV.put(key, JSON.stringify(arr));
  const res = await worker.fetch(new Request("https://bot.test/stats/secret"), env, { waitUntil() {} });
  const html = await res.text();
  const qsPart = html.split("Вопросы")[1] || "";
  const rows = [...qsPart.matchAll(/<tr><td>.*?<\/td><td>.*?<\/td><td>(.*?)<\/td><td>/g)].map((m) => m[1]);
  ok("/stats: показывает все вопросы за неделю (не 30)",
    res.status === 200 && rows.length === 35 && html.includes("35 за 7 дн."), `rows=${rows.length}`);
}
// --- лог: лимит 1500 записей за неделю, режутся самые старые, TTL 7 дней ---
{
  const dayKey = (i) => {
    const d = new Date(Date.now() + 3 * 3600 * 1000);
    d.setDate(d.getDate() - i);
    return `logs:${d.toISOString().slice(0, 10)}`;
  };
  const mk = (n, tag) => Array.from({ length: n }, (_, i) => ({
    t: new Date().toISOString(), n: "Old", ty: "ai", q: `${tag}${i}`, a: "a",
  }));
  const env = makeEnv();
  await env.RATE_LIMIT_KV.put(dayKey(1), JSON.stringify(mk(800, "y")));
  await env.RATE_LIMIT_KV.put(dayKey(2), JSON.stringify(mk(800, "o")));
  const r = await post(env, callbackUpdate("about", { userId: 9955001 }));
  const day1 = JSON.parse(await env.RATE_LIMIT_KV.get(dayKey(1)));
  const day2 = JSON.parse(await env.RATE_LIMIT_KV.get(dayKey(2)));
  const todayArr = JSON.parse(await env.RATE_LIMIT_KV.get(dayKey(0)));
  const total = day1.length + day2.length + todayArr.length;
  ok("лог: не больше 1500 записей за неделю", r.status === 200 && total === 1500, `total=${total}`);
  ok("лог: режутся самые старые записи (2-дневный ключ)",
    day2.length === 699 && day2[0].q === "o101" && day1.length === 800 && todayArr.length === 1);
  const o = env.RATE_LIMIT_KV.opts.get(dayKey(0));
  ok("лог: TTL ключа — неделя (604800 с)", !!o && o.expirationTtl === 604800, JSON.stringify(o));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
