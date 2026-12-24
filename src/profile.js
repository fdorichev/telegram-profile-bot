/**
 * Читает profile.json из привязанных ассетов (local durability) или из KV.
 * В wrangler.toml файл лежит рядом с кодом — через assets.
 */
export async function readProfile(env, path) {
  // Пробуем прочитать из привязанных ассетов (Wrangler assets)
  let raw;
  try {
    const asset = await env.__STATIC_CONTENT.get(path);
    if (asset) {
      raw = await asset.text();
    }
  } catch (_) {
    raw = null;
  }

  if (!raw) {
    // Фолбэк: встроенный дефолт (на случай, если ассеты не подключены)
    raw = JSON.stringify({
      name: "FeBoss",
      about: "Разработчик Telegram Mini Apps.",
      projects: [],
      links: {},
    });
  }

  return JSON.parse(raw);
}
