/**
 * ZANN Rich Menu
 * Interactive HTML menu delivered through WhatsApp richResponseMessage.
 * Category tabs and search run inside the HTML card; command execution remains
 * explicit through the normal WhatsApp command parser.
 */
import { command, getMenuCommands } from "../plugins.js";
import { BOT_INFO } from "../config/constants.js";
import { ackCommand, replyFail, withTyping } from "../utils/message.js";
import { sendHtmlRichMessage } from "../utils/htmlRich.js";

const CATEGORY_META = {
  group: ["GROUP & MEMBERS", "👥"],
  admin: ["ADMIN & MODERATION", "🛡️"],
  security: ["SECURITY & PRIVACY", "🔒"],
  chats: ["CHAT CONTROLS", "💬"],
  presence: ["PRESENCE", "👁️"],
  status: ["STATUS & STORIES", "📱"],
  downloader: ["DOWNLOADER", "📥"],
  media: ["MEDIA & CONVERTERS", "🎨"],
  tools: ["TOOLS & UTILITIES", "🛠️"],
  business: ["WHATSAPP BUSINESS", "💼"],
  social: ["CHANNELS & COMMUNITIES", "🌐"],
  owner: ["OWNER & SYSTEM", "⚡"],
  info: ["INFO & HELP", "ℹ️"],
  misc: ["MISCELLANEOUS", "✨"],
};

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[ch]);
}

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Jakarta" }).format(new Date()));
  if (h < 11) return "Selamat Pagi";
  if (h < 15) return "Selamat Siang";
  if (h < 18) return "Selamat Sore";
  return "Selamat Malam";
}

async function buildRichMenu() {
  const P = BOT_INFO.PREFIX;
  const commands = getMenuCommands()
    .slice()
    .sort((a, b) => (a.patternName || "").localeCompare(b.patternName || ""));
  const categories = [...new Set(commands.map((c) => c.type || "misc"))].sort((a, b) => a.localeCompare(b));
  const meta = (c) => CATEGORY_META[c] || [c.toUpperCase(), "📌"];

  const tiles = categories.map((c) => {
    const [label, icon] = meta(c);
    const n = commands.filter((x) => (x.type || "misc") === c).length;
    return `<button class="tile" type="button" data-cat="${esc(c)}"><i>${icon}</i><b>${esc(label)}</b><span>${n} fitur</span></button>`;
  }).join("");

  const rows = commands.map((item) => {
    const c = item.type || "misc";
    const name = String(item.patternName || "");
    return `<div class="row" data-cat="${esc(c)}" data-q="${esc(`${name} ${item.desc || ""}`.toLowerCase())}"><code>${esc(P + name)}</code><p>${esc(item.desc || "-")}</p></div>`;
  }).join("");

  const tipCmd = commands[Math.floor(Math.random() * commands.length)];
  const avatar = `<div class="av ph">Z</div>`;

  return `<!doctype html>
<html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
:root{color-scheme:dark}*{box-sizing:border-box}
body{margin:0;padding:14px;background:#06141f;color:#e6f6ff;font-family:Arial,sans-serif}
.wrap{max-width:560px;margin:auto}
.card{border:1px solid #17506b;border-radius:18px;background:linear-gradient(160deg,#0a2a3d,#081b29);padding:14px}
.hero{display:flex;gap:12px;align-items:center}
.av{width:64px;height:64px;border-radius:50%;object-fit:cover;border:2px solid #22d3ee;flex:0 0 auto}
.ph{display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:800;background:#0e3a52}
.hi{font-size:12px;color:#22d3ee}.nm{font-size:19px;font-weight:800;margin:2px 0}
.chips{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}
.chip{font-size:11px;padding:5px 10px;border:1px solid #17506b;border-radius:999px;background:#08202f;color:#bfe9fb}
.search{width:100%;margin:12px 0;padding:12px 14px;border:1px solid #17506b;border-radius:14px;background:#08202f;color:#fff;font-size:14px;outline:none}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}
.tile{display:flex;flex-direction:column;align-items:center;gap:5px;padding:12px 6px;border:1px solid #17506b;border-radius:14px;background:#0a2536;color:#e6f6ff}
.tile i{font-style:normal;font-size:22px}.tile b{font-size:10px;text-align:center;line-height:1.25}.tile span{font-size:10px;color:#8fc4dc}
.tip{margin-top:12px;padding:12px 14px;border:1px solid #17506b;border-radius:14px;background:#08202f}
.tip small{font-size:10px;letter-spacing:1px;color:#22d3ee}.tip div{font-size:16px;font-weight:800;margin-top:4px}.tip p{margin:3px 0 0;font-size:12px;color:#9ccbe0}
.top{display:flex;align-items:center;gap:10px;margin-bottom:10px}
.back{border:1px solid #17506b;border-radius:10px;background:#0a2536;color:#e6f6ff;padding:8px 12px;font-size:12px}
.ttl{font-size:14px;font-weight:800}
.row{padding:11px 12px;margin-bottom:8px;border:1px solid #17506b;border-radius:12px;background:#0a2536}
.row code{font-size:14px;font-weight:800;color:#67e8f9}.row p{margin:4px 0 0;font-size:12px;color:#bcdbe9;line-height:1.4}
.hide{display:none}.empty{padding:20px;text-align:center;color:#8fc4dc;font-size:13px}
.foot{margin-top:14px;font-size:11px;color:#6f9fb6;text-align:center;line-height:1.5}
</style></head><body><main class="wrap">
<section class="card"><div class="hero">${avatar}<div><div class="hi">${greeting()}</div><div class="nm">ZANN NextGen</div><div class="chips"><span class="chip">⚡ ${commands.length} fitur</span><span class="chip">Prefix ${esc(P)}</span></div></div></div></section>
<input id="q" class="search" type="search" placeholder="Cari fitur..." aria-label="Cari fitur">
<section id="home"><div class="grid">${tiles}</div>
<div class="tip"><small>COBA PERINTAH INI</small><div>${esc(P + (tipCmd?.patternName || "menu"))}</div><p>${esc(tipCmd?.desc || "")}</p></div></section>
<section id="list" class="hide"><div class="top"><button id="back" class="back" type="button">← Kembali</button><span id="ttl" class="ttl"></span></div>${rows}<div id="empty" class="empty hide">Tidak ada yang cocok.</div></section>
<div class="foot">Ketik perintah di chat dengan prefix <b>${esc(P)}</b> · Detail: <b>${esc(P)}help nama</b></div>
</main><script>
(function(){
var cat=null,q=document.getElementById("q"),home=document.getElementById("home"),list=document.getElementById("list"),ttl=document.getElementById("ttl"),empty=document.getElementById("empty");
var rows=[].slice.call(document.querySelectorAll(".row")),names={};
[].slice.call(document.querySelectorAll(".tile")).forEach(function(t){names[t.getAttribute("data-cat")]=t.querySelector("i").textContent+" "+t.querySelector("b").textContent});
function render(){var s=(q.value||"").toLowerCase().trim();
 if(!cat&&!s){home.classList.remove("hide");list.classList.add("hide");return}
 home.classList.add("hide");list.classList.remove("hide");
 ttl.textContent=s?"Hasil: "+s:names[cat];var n=0;
 rows.forEach(function(r){var ok=(!cat||r.getAttribute("data-cat")===cat)&&(!s||r.getAttribute("data-q").indexOf(s)!==-1);r.classList.toggle("hide",!ok);if(ok)n++});
 empty.classList.toggle("hide",n>0)}
[].slice.call(document.querySelectorAll(".tile")).forEach(function(t){t.addEventListener("click",function(){cat=t.getAttribute("data-cat");q.value="";render()})});
document.getElementById("back").addEventListener("click",function(){cat=null;q.value="";render()});
q.addEventListener("input",function(){if(q.value)cat=null;render()});
})();
</script></body></html>`;
}

const sendRichMenu = async (message, conn) => {
    await ackCommand(conn, message, "⏳");
    try {
      await withTyping(conn, message.from, async () => {
        await sendHtmlRichMessage(conn, message.from, await buildRichMenu(), {
          fallbackText: `ZANN Rich Menu — gunakan ${BOT_INFO.PREFIX}menu untuk daftar perintah teks.`,
        });
      }, { timeoutMs: 30_000 });
      await ackCommand(conn, message, "✅");
    } catch (error) {
      await ackCommand(conn, message, "❌");
      await replyFail(conn, message, `Rich menu gagal: ${error?.message || error}`);
    }
};

command(
  {
    pattern: "richmenu",
    fromMe: false,
    desc: "Buka menu rich interaktif ZANN",
    usage: `${BOT_INFO.PREFIX}richmenu`,
    params: {
      argsRequired: false,
      requiresQuoted: false,
      format: "",
      description: "Kirim menu HTML interaktif dengan filter kategori dan pencarian command.",
    },
    type: "info",
  },
  sendRichMenu
);

// Backward-friendly alias requested for the full rich menu.
command(
  {
    pattern: "allmenu",
    fromMe: false,
    desc: "Alias menu rich interaktif ZANN",
    usage: `${BOT_INFO.PREFIX}allmenu`,
    type: "info",
  },
  sendRichMenu
);
