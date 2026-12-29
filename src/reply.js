/**
 * Формирует текстовые ответы бота из профиля.
 * HTML-разметка: ответы отправляются с parse_mode: "HTML".
 */
function clean(s) {
  return String(s ?? "").replace(/\r\n/g, "\n").trim();
}

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function aboutText(p) {
  return esc(clean(p.about) || "Информация пока не заполнена.");
}

export const buildReply = {
  about(p) {
    return aboutText(p);
  },

  projects(p) {
    const projects = Array.isArray(p.projects) ? p.projects : [];
    if (!projects.length) {
      return "Проекты пока не добавлены.";
    }
    const lines = ["во чё уже сделал :"];
    for (const pr of projects) {
      const name = esc(pr.name || "Проект");
      const desc = clean(pr.desc);
      lines.push(desc ? `<b>${name}</b> — ${esc(desc)}` : `<b>${name}</b>`);
      if (pr.url) lines.push(esc(pr.url));
    }
    if (p.github) lines.push(`весь GitHub — ${esc(p.github)}`);
    return lines.join("\n");
  },

  links(p) {
    const links = p.links || {};
    const entries = Object.entries(links);
    if (!entries.length) {
      return "Ссылки пока не добавлены.";
    }
    const lines = ["где меня найти :"];
    for (const [key, value] of entries) {
      lines.push(`${esc(key)} — ${esc(value)}`);
    }
    return lines.join("\n");
  },

  short(p) {
    return `${aboutText(p)}\n\n/projects — проекты, /links — ссылки`;
  },
};
