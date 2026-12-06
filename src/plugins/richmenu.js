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

// Jangan pakai process.env.TZ: panel biasanya mengisinya UTC.
const TZ = process.env.BOT_TIMEZONE || "Asia/Jakarta";

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: TZ }).format(new Date())) % 24;
  if (h < 5) return "Selamat Malam";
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

  const tiles = categories.map((c, i) => {
    const [label, icon] = meta(c);
    const n = commands.filter((x) => (x.type || "misc") === c).length;
    return `<button class="tile${c === "rich" ? " hot" : ""}" style="--i:${i}" type="button" data-cat="${esc(c)}"><span class="led"></span><i>${icon}</i><b>${esc(label)}</b><span>${n} fitur</span></button>`;
  }).join("");

  const rows = commands.map((item) => {
    const c = item.type || "misc";
    const name = String(item.patternName || "");
    return `<div class="row" data-cat="${esc(c)}" data-q="${esc(`${name} ${item.desc || ""}`.toLowerCase())}"><code>${esc(P + name)}</code><p>${esc(item.desc || "-")}</p></div>`;
  }).join("");

  const tipCmd = commands[Math.floor(Math.random() * commands.length)];
  const avatar = `<div class="ringav"><div class="av ph">Z</div></div>`;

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

/* ── efek hidup: lampu, garis cahaya, jam ── */
.card{position:relative;overflow:hidden}
.card>*{position:relative;z-index:2}
.orb{position:absolute;border-radius:50%;filter:blur(46px);pointer-events:none;z-index:0;animation:drift 9s ease-in-out infinite alternate}
.o1{width:190px;height:190px;background:#22d3ee;opacity:.22;top:-70px;right:-50px}
.o2{width:160px;height:160px;background:#3b82f6;opacity:.17;bottom:-60px;left:-40px;animation-delay:-4s}
.o3{width:110px;height:110px;background:#67e8f9;opacity:.12;top:40%;left:45%;animation-delay:-2s}
.topline{position:absolute;left:0;right:0;top:0;height:2px;z-index:3;background:linear-gradient(90deg,transparent,#22d3ee,#e6f6ff,#22d3ee,transparent);background-size:300% 100%;animation:slide 4s linear infinite}
.sp{position:absolute;width:3px;height:3px;border-radius:50%;background:#e6f6ff;box-shadow:0 0 6px #67e8f9;z-index:1;animation:tw 3s ease-in-out infinite}
.s1{top:12%;left:8%}.s2{top:22%;left:72%;animation-delay:-1s}.s3{top:60%;left:90%;animation-delay:-2s}.s4{top:75%;left:15%;animation-delay:-.5s}.s5{top:38%;left:50%;animation-delay:-1.6s}
.card[data-ph=pagi] .sp,.card[data-ph=siang] .sp{opacity:0;animation:none}
.card[data-ph=siang] .o1{opacity:.34;background:#67e8f9}
.card[data-ph=sore] .o1{opacity:.3;background:#2dd4bf}
.ringav{flex:0 0 auto;width:70px;height:70px;padding:3px;border-radius:50%;background:conic-gradient(#22d3ee,#0e3a52,#67e8f9,#0e3a52,#22d3ee);animation:spin 6s linear infinite;box-shadow:0 0 18px rgba(34,211,238,.45)}
.ringav .av{width:100%;height:100%;border:0;animation:spin 6s linear infinite reverse}
.nm{color:#fff;text-shadow:0 0 14px rgba(34,211,238,.65)}
.clk{margin-top:12px;padding:11px 13px;border:1px solid #17506b;border-radius:14px;background:rgba(8,32,47,.72)}
.clr{display:flex;align-items:center;justify-content:space-between;gap:8px}
.phz{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:#67e8f9;letter-spacing:.5px}
.phz i{font-style:normal;font-size:18px;animation:fl 3s ease-in-out infinite}
#tm{font-size:24px;font-weight:800;letter-spacing:1px;font-variant-numeric:tabular-nums;color:#fff;text-shadow:0 0 12px rgba(34,211,238,.7)}
#dt{font-size:11px;color:#8fc4dc;margin-top:2px}
.tl{position:relative;height:6px;margin:12px 2px 4px;border-radius:99px;background:linear-gradient(90deg,#0a2536 0,#0a2536 20.8%,#12607a 20.8%,#12607a 45.8%,#1593ad 45.8%,#1593ad 62.5%,#0f766e 62.5%,#0f766e 75%,#0a2536 75%);box-shadow:inset 0 0 0 1px #17506b}
.tlf{position:absolute;left:0;top:0;bottom:0;width:0;border-radius:99px;background:linear-gradient(90deg,rgba(34,211,238,.1),#22d3ee);box-shadow:0 0 10px #22d3ee}
.tld{position:absolute;top:50%;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;background:#fff;box-shadow:0 0 0 3px rgba(34,211,238,.35),0 0 14px 4px #22d3ee;animation:pulse 1.6s ease-in-out infinite}
.tlm{position:relative;height:14px;font-size:9px;color:#6f9fb6;margin:0 2px}.tlm span{position:absolute;top:0;transform:translateX(-50%);white-space:nowrap}.tlm span:first-child{transform:none}.tlm span:last-child{transform:translateX(-100%)}
.run{height:3px;margin:12px 0 2px;border-radius:99px;background:repeating-linear-gradient(90deg,#22d3ee 0 10px,transparent 10px 22px);background-size:44px 100%;opacity:.8;animation:rn 1.2s linear infinite}
.tile{position:relative;animation:up .5s ease both;animation-delay:calc(var(--i)*45ms);transition:transform .15s,box-shadow .15s,border-color .15s}
.tile:active{transform:scale(.94);border-color:#22d3ee;box-shadow:0 0 16px rgba(34,211,238,.55)}
.tile .led{position:absolute;top:7px;right:8px;width:6px;height:6px;border-radius:50%;background:#22d3ee;box-shadow:0 0 7px #22d3ee;animation:bl 2.2s ease-in-out infinite;animation-delay:calc(var(--i)*.23s)}
.tile.hot{border-color:#22d3ee;box-shadow:0 0 14px rgba(34,211,238,.3)}
.foot b{color:#bfe9fb;text-shadow:0 0 8px rgba(34,211,238,.45)}
@keyframes up{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
@keyframes drift{from{transform:translate(0,0) scale(1)}to{transform:translate(22px,-16px) scale(1.18)}}
@keyframes slide{to{background-position:-300% 0}}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes pulse{50%{transform:scale(1.25)}}
@keyframes tw{0%,100%{opacity:0;transform:scale(.4)}50%{opacity:.95;transform:scale(1.3)}}
@keyframes fl{50%{transform:translateY(-3px)}}
@keyframes bl{50%{opacity:.2}}
@keyframes rn{to{background-position:44px 0}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style></head><body><main class="wrap">
<section class="card" id="cd" data-ph="malam"><div class="orb o1"></div><div class="orb o2"></div><div class="orb o3"></div><div class="topline"></div><i class="sp s1"></i><i class="sp s2"></i><i class="sp s3"></i><i class="sp s4"></i><i class="sp s5"></i><div class="hero">${avatar}<div><div class="hi" id="hi">${greeting()}</div><div class="nm">ZANN NextGen</div><div class="chips"><span class="chip">⚡ ${commands.length} fitur</span><span class="chip">Prefix ${esc(P)}</span></div></div></div><div class="clk"><div class="clr"><div class="phz"><i id="pi">🌙</i><span id="pl">Malam</span></div><div style="text-align:right"><div id="tm">--:--:--</div><div id="dt"></div></div></div><div class="tl"><div class="tlf" id="tlf"></div><i class="tld" id="tld"></i></div><div class="tlm"><span style="left:0">00</span><span style="left:20.8%">🌅 05</span><span style="left:45.8%">☀️ 11</span><span style="left:62.5%">🌇 15</span><span style="left:75%">🌙 18</span><span style="left:100%">24</span></div></div><div class="run"></div></section>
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
(function(){var TZ=${JSON.stringify(TZ)},cd=document.getElementById("cd"),tm=document.getElementById("tm"),dt=document.getElementById("dt"),pi=document.getElementById("pi"),pl=document.getElementById("pl"),tlf=document.getElementById("tlf"),tld=document.getElementById("tld");
var f=new Intl.DateTimeFormat("en-GB",{timeZone:TZ,hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false}),d=new Intl.DateTimeFormat("id-ID",{timeZone:TZ,weekday:"long",day:"numeric",month:"short"});
function tick(){try{var p={};f.formatToParts(new Date()).forEach(function(x){p[x.type]=x.value});var h=+p.hour%24,m=+p.minute,s=+p.second;
 tm.textContent=("0"+h).slice(-2)+":"+("0"+m).slice(-2)+":"+("0"+s).slice(-2);dt.textContent=d.format(new Date());
 var ph=h<5?"malam":h<11?"pagi":h<15?"siang":h<18?"sore":"malam",ic={pagi:"🌅",siang:"☀️",sore:"🌇",malam:"🌙"};
 cd.setAttribute("data-ph",ph);document.getElementById("hi").textContent="Selamat "+ph.charAt(0).toUpperCase()+ph.slice(1);pi.textContent=ic[ph];pl.textContent=ph.charAt(0).toUpperCase()+ph.slice(1);
 var pct=((h*3600+m*60+s)/86400*100).toFixed(2)+"%";tlf.style.width=pct;tld.style.left=pct}catch(e){}}
tick();setInterval(tick,1000)})();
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
