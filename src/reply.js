/**
 * Формирует текстовые ответы бота из профиля.
 */
export const buildReply = {
  about(p) {
    const name = p.name || "Пользователь";
    const about = p.about || "Информация пока не заполнена.";
    return `👤 *${name}*\n\n${about}`;
  },

  projects(p) {
    const projects = Array.isArray(p.projects) ? p.projects : [];
    if (!projects.length) {
      return "Проекты пока не добавлены.";
    }
    let text = "🚀 *Проекты:*\n\n";
    for (const pr of projects) {
      text += `• *${pr.name}* — ${pr.desc || ""}`;
      if (pr.url) text += `\n  ${pr.url}`;
      text += "\n";
    }
    return text;
  },

  links(p) {
    const links = p.links || {};
    const entries = Object.entries(links);
    if (!entries.length) {
      return "Ссылки пока не добавлены.";
    }
    let text = "🔗 *Ссылки:*\n\n";
    for (const [key, value] of entries) {
      text += `• ${key}: ${value}\n`;
    }
    return text;
  },

  short(p) {
    const name = p.name || "Пользователь";
    const about = p.about || "Информация пока не заполнена.";
    return `👤 *${name}*\n\n${about}\n\nНапиши /projects или /links для подробностей.`;
  },
};
