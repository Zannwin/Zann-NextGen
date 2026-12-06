/**
 * Menu / Help Command
 * Categorized command browser and help explorer
 */

import { command, getMenuCommands } from "../plugins.js";
import { reply, getCommandArgs } from "../utils/message.js";
import { BOT_INFO } from "../config/constants.js";
import { getMode } from "../utils/access.js";
import { buildMenuIndex, orderedTypes, buildListMenu, buildCategoryList } from "../utils/menuIndex.js";
import { sendWaList } from "../utils/waList.js";

const CATEGORY_META = {
  rich: { title: "RICH & GAMES", icon: "🎮" },
  group: { title: "GROUP & MEMBERS", icon: "👥" },
  admin: { title: "ADMIN & MODERATION", icon: "🛡️" },
  security: { title: "SECURITY & PRIVACY", icon: "🔒" },
  chats: { title: "CHAT CONTROLS", icon: "💬" },
  presence: { title: "PRESENCE & GHOST", icon: "👁️" },
  status: { title: "STATUS & STORIES", icon: "📱" },
  downloader: { title: "DOWNLOADER", icon: "📥" },
  media: { title: "MEDIA & CONVERTERS", icon: "🎨" },
  tools: { title: "TOOLS & UTILITIES", icon: "🛠️" },
  business: { title: "WHATSAPP BUSINESS", icon: "💼" },
  social: { title: "CHANNELS & COMMUNITIES", icon: "🌐" },
  owner: { title: "BOT OWNER & SYSTEM", icon: "⚡" },
  info: { title: "INFO & HELP", icon: "ℹ️" },
  misc: { title: "MISCELLANEOUS", icon: "✨" },
};

const TYPE_ORDER = [
  "rich",
  "group",
  "admin",
  "security",
  "chats",
  "presence",
  "status",
  "downloader",
  "media",
  "tools",
  "business",
  "social",
  "owner",
  "info",
  "misc",
];

function resolveCategoryFilter(types, filterCategory) {
  const q = filterCategory.toLowerCase();
  const exact = types.filter((t) => t.toLowerCase() === q);
  if (exact.length) return exact;

  const byNameOrTitle = types.filter((t) => {
    const title = CATEGORY_META[t]?.title?.toLowerCase() || "";
    return t.toLowerCase().includes(q) || title.includes(q);
  });
  return byNameOrTitle;
}

async function buildMenuText(filterCategory = null) {
  const cmds = getMenuCommands();
  const byType = new Map();

  for (const cmd of cmds) {
    const type = cmd.type || "misc";
    if (!byType.has(type)) byType.set(type, []);
    byType.get(type).push(cmd);
  }

  const allTypes = [
    ...TYPE_ORDER.filter((t) => byType.has(t)),
    ...[...byType.keys()].filter((t) => !TYPE_ORDER.includes(t)).sort(),
  ];

  let types = allTypes;
  const isFiltered = Boolean(filterCategory);
  if (filterCategory) {
    types = resolveCategoryFilter(allTypes, filterCategory);
    if (!types.length) {
      const valid = allTypes.map((t) => `\`${t}\``).join(", ");
      return `Kategori \`${filterCategory}\` tidak ada.\n\nPilihan: ${valid}`;
    }
  }

  let lang = "en";
  try {
    const { getLang } = await import("../utils/i18n.js");
    lang = await getLang();
  } catch {
    /* ignore */
  }

  let mode = "public";
  try {
    mode = await getMode();
  } catch {
    /* BotKV may not be ready */
  }

  const p = BOT_INFO.PREFIX;
  const lines = [
    `*${BOT_INFO.NAME}* · v${BOT_INFO.VERSION}`,
    `Prefix \`${p}\` · ${mode} · ${cmds.length} command · ${lang}`,
    `Dikembangkan oleh ${BOT_INFO.DEVELOPER}`,
    "",
  ];

  for (const type of types) {
    const list = (byType.get(type) || [])
      .slice()
      .sort((a, b) => a.patternName.localeCompare(b.patternName));
    if (!list.length) continue;

    const meta = CATEGORY_META[type] || {
      title: type.toUpperCase(),
      icon: "📌",
    };

    if (isFiltered) {
      lines.push(`╭─「 ${meta.icon} *${meta.title}* 」`, `│ 📦 ${list.length} command`, "├─────────────");
      for (const cmd of list) {
        lines.push(`│ • \`${p}${cmd.patternName}\`${cmd.desc ? ` — ${cmd.desc}` : ""}`);
      }
      lines.push("╰─────────────", "");
    } else {
      lines.push(`${meta.icon} *${meta.title}*`);
      lines.push(list.map((c) => `${p}${c.patternName}`).join(", "));
      lines.push("");
    }
  }

  if (isFiltered) {
    lines.push(`_${p}help <command> untuk cara pakai & contoh_`);
  } else {
    lines.push(`_${p}menu <kategori> untuk deskripsi · ${p}help <command> untuk cara pakai_`);
  }

  return lines.join("\n").trim();
}

async function sendMenu(message, conn) {
  let arg = (getCommandArgs(message.body, "menu") || "").trim().toLowerCase();
  const cmds = getMenuCommands();
  const p = BOT_INFO.PREFIX;

  // Button list: plain ".menu" or a tapped category row. Typed ".menu <cat>" and ".menu teks" stay text.
  if ((!arg || message.isButtonReply) && arg !== "teks") {
    try {
      let mode = "public";
      try { mode = await getMode(); } catch { /* BotKV not ready */ }
      const view = arg ? buildCategoryList(cmds, arg, CATEGORY_META, p) : buildListMenu(cmds, CATEGORY_META, p, mode, { name: message.pushName, version: BOT_INFO.VERSION, developer: BOT_INFO.DEVELOPER });
      if (view) {
        await sendWaList(conn, message.from, view);
        return;
      }
    } catch {
      /* fall back to text */
    }
  }

  if (/^\d+$/.test(arg)) arg = orderedTypes(cmds)[Number(arg) - 1] || arg;
  if (!arg || arg === "teks") {
    let mode = "public";
    try { mode = await getMode(); } catch { /* BotKV not ready */ }
    await reply(conn, message, buildMenuIndex(cmds, CATEGORY_META, p, mode));
    return;
  }
  await reply(conn, message, await buildMenuText(arg));
}

command(
  {
    pattern: "menu",
    fromMe: false,
    desc: "Tampilkan semua command atau per kategori",
    usage: ".menu [kategori]",
    params: { argsRequired: false, requiresQuoted: false, format: "[kategori]", description: "Tampilkan menu atau filter per kategori (contoh: 'admin', 'tools', 'media')." },
    type: "info",
  },
  sendMenu
);

command(
  {
    pattern: "help",
    fromMe: false,
    desc: "Tampilkan menu atau bantuan satu command",
    type: "info",
    dontAddCommandList: true,
  },
  async (message, conn) => {
    const args = (message.body || "")
      .replace(new RegExp(`^\\${BOT_INFO.PREFIX}\\s*help\\s*`, "i"), "")
      .trim()
      .toLowerCase();

    if (!args) {
      await sendMenu(message, conn);
      return;
    }

    const cmds = getMenuCommands();
    const hit =
      cmds.find((c) => c.patternName === args) ||
      cmds.find((c) => c.patternName.startsWith(args));

    if (!hit) {
      const suggestions = cmds
        .filter((c) => c.patternName.includes(args))
        .slice(0, 5)
        .map((c) => `\`${c.patternName}\``);
      await reply(
        conn,
        message,
        suggestions.length
          ? `Tidak ditemukan. Maksudmu: ${suggestions.join(", ")}?`
          : `Command tidak ada. Coba \`${BOT_INFO.PREFIX}menu\`.`
      );
      return;
    }

    const meta = CATEGORY_META[hit.type] || { title: hit.type?.toUpperCase() || "MISC", icon: "📌" };

    let details =
      `*${BOT_INFO.PREFIX}${hit.patternName}*\n` +
      `${hit.desc || "_Tanpa deskripsi_"}\n\n` +
      `• *Kategori:* ${meta.icon} ${meta.title}\n` +
      `• *Lokasi:* ${hit.groupOnly ? "Khusus grup" : "Semua chat"}\n` +
      `• *Izin:* ${hit.fromMe ? "Pemilik bot" : hit.adminOnly ? "Admin grup" : "Semua orang"}`;

    if (hit.usage) {
      details += `\n• *Cara pakai:* \`${hit.usage}\``;
    }
    if (hit.params?.format) {
      details += `\n• *Format input:* \`${hit.params.format}\``;
    }
    if (hit.params?.requiresQuoted) {
      details += `\n• *Wajib reply:* ${hit.params.requiresQuoted === true ? "Ya" : "Opsional"}`;
    }
    if (hit.params?.examples?.length) {
      details += `\n• *Contoh:* \`${hit.params.examples.join("`, `")}\``;
    }

    await reply(conn, message, details);
  }
);
