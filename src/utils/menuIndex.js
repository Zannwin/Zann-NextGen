/**
 * Struktur menu (murni, tanpa dependensi WhatsApp/DB).
 * Urutan kategori tetap, jadi ".menu 3" selalu kategori yang sama.
 * Dipakai oleh: list tombol (.menu), menu teks (.menu teks).
 */

const GROUPS = [
  ["Rich & Game", ["rich"]],
  ["Grup & Admin", ["group", "admin", "security"]],
  ["Chat & Status", ["chats", "presence", "status"]],
  ["Media & Tools", ["downloader", "media", "tools"]],
  ["Sistem & Lainnya", ["business", "social", "owner", "info", "misc"]],
];

const LINE = "━━━━━━━━━━━━━━━";

const cut = (s, n) => {
  const str = String(s || "");
  return str.length > n ? `${str.slice(0, n - 1)}…` : str;
};

const typeOf = (c) => c.type || "misc";
const byName = (a, b) => a.patternName.localeCompare(b.patternName);
const infoOf = (meta, t) => meta[t] || { title: t.toUpperCase(), icon: "📌" };

function groupedTypes(cmds) {
  const present = new Set(cmds.map(typeOf));
  const known = new Set(GROUPS.flatMap(([, t]) => t));
  const extra = [...present].filter((t) => !known.has(t)).sort();
  return GROUPS.map(([title, types], i) => [
    title,
    (i === GROUPS.length - 1 ? [...types, ...extra] : types).filter((t) => present.has(t)),
  ]).filter(([, types]) => types.length);
}

export function orderedTypes(cmds) {
  return groupedTypes(cmds).flatMap(([, types]) => types);
}

const header = (cmds, prefix, mode) =>
  `📦 ${cmds.length} command · 🔰 ${mode} · 🔹 prefix ${prefix}`;

/** Menu teks bernomor (.menu teks). */
export function buildMenuIndex(cmds, meta, prefix, mode = "public") {
  const count = (t) => cmds.filter((c) => typeOf(c) === t).length;
  let n = 0;
  const lines = ["🤖 *ZANN NextGen*", LINE, header(cmds, prefix, mode), LINE, ""];
  for (const [title, types] of groupedTypes(cmds)) {
    lines.push(`╭─「 *${title}* 」`);
    for (const t of types) {
      const m = infoOf(meta, t);
      lines.push(`│ ${String(++n).padStart(2, "0")}. ${m.icon} ${m.title} (${count(t)})`);
    }
    lines.push("╰─────────────", "");
  }
  lines.push(`Buka kategori: *${prefix}menu <no/nama>*`, `Cara pakai: *${prefix}help <command>*`);
  return lines.join("\n");
}

// Jangan pakai process.env.TZ: panel biasanya mengisinya UTC.
const TZ = process.env.BOT_TIMEZONE || "Asia/Jakarta";

function greeting(now) {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: TZ }).format(now)) % 24;
  return h < 4 ? "Selamat malam" : h < 11 ? "Selamat pagi" : h < 15 ? "Selamat siang" : h < 19 ? "Selamat sore" : "Selamat malam";
}

function fmtUptime(sec) {
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  return d ? `${d}h ${h}j ${m}m` : h ? `${h}j ${m}m` : `${m}m`;
}

/** Level 1 (list tombol): 4 grup, tiap baris = satu kategori bernomor. ctx: {name, version, developer, uptime} */
export function buildListMenu(cmds, meta, prefix, mode = "public", ctx = {}) {
  const now = new Date();
  const when = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(now);
  const body = [
    `${greeting(now)}${ctx.name ? `, *${ctx.name}*` : ""} 👋`,
    LINE,
    `🤖 *ZANN NextGen* v${ctx.version || "1.0.0"}`,
    `👨‍💻 Developer: *${ctx.developer || "Zannwin"}*`,
    `🔰 Mode: ${mode}  ·  🔹 Prefix: ${prefix}`,
    `📦 ${cmds.length} command  ·  ⏱ aktif ${fmtUptime(ctx.uptime ?? process.uptime())}`,
    `🗓 ${when}`,
    LINE,
    "",
    ...groupedTypes(cmds).map(([title, types]) => `▫️ ${title}: ${types.reduce((a, t) => a + cmds.filter((c) => typeOf(c) === t).length, 0)}`),
    "",
    "Pilih kategori lewat tombol di bawah 👇",
  ].join("\n");
  return {
    header: "ZANN NEXTGEN · MENU",
    body,
    footer: `Dikembangkan oleh Zannwin · tombol tidak muncul? ${prefix}menu teks`,
    buttonText: "Buka Menu",
    sections: groupedTypes(cmds).map(([title, types]) => ({
      title: cut(`${title} · ${types.reduce((a, t) => a + cmds.filter((c) => typeOf(c) === t).length, 0)}`, 24),
      rows: types.map((t) => {
        const m = infoOf(meta, t);
        const list = cmds.filter((c) => typeOf(c) === t).sort(byName);
        const sample = list.slice(0, 3).map((c) => prefix + c.patternName).join(" ");
        return {
          title: cut(`${m.icon} ${m.title}`, 24),
          description: cut(`${list.length} command · ${sample}`, 72),
          id: `${prefix}menu ${t}`,
        };
      }),
    })),
  };
}

/** Level 2 (list tombol): command dalam satu kategori, 10 per bagian, plus baris kembali. */
export function buildCategoryList(cmds, type, meta, prefix) {
  const list = cmds.filter((c) => typeOf(c) === type).sort(byName);
  if (!list.length) return null;
  const m = infoOf(meta, type);
  const sections = [];
  for (let i = 0; i < list.length && sections.length < 9; i += 10) {
    const chunk = list.slice(i, i + 10);
    sections.push({
      title: cut(`Command ${i + 1}-${i + chunk.length}`, 24),
      rows: chunk.map((c) => ({
        title: cut(`${prefix}${c.patternName}`, 24),
        description: cut(c.desc || "-", 72),
        id: `${prefix}help ${c.patternName}`,
      })),
    });
  }
  sections.push({
    title: "Navigasi",
    rows: [{ title: "◀️ Menu utama", description: "Kembali ke daftar kategori", id: `${prefix}menu` }],
  });
  return {
    header: `${m.icon} ${m.title}`,
    body: `📦 *${list.length} command*\n${LINE}\nPilih command untuk lihat cara pakainya 👇`,
    footer: `Atau ketik ${prefix}help <command>`,
    buttonText: "Pilih Command",
    sections,
  };
}
