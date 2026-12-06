/**
 * Stiker & tools tambahan (referensi: ZannXw v8)
 * smeme, qc, bratvid  — render lokal (canvas + sharp + ffmpeg)
 * qrcode, readqr      — memakai API gratis api.qrserver.com
 */

import { readFile, writeFile } from "fs/promises";
import { command } from "../plugins.js";
import { replyFail, withTyping, getCommandArgs } from "../utils/message.js";
import { downloadQuotedOrSelf, createTempPath, safeUnlink, writeTempFile, ffmpegConvert } from "../utils/media.js";
import { BOT_INFO } from "../config/constants.js";
import { canvas, renderBrat, fetchBratApi, parseBratArgs } from "../utils/brat.js";

const SIZE = 512;
const FONT = '"DejaVu Sans", Arial, Impact';
const quoteOf = (m) => ({ key: m.key, message: m.message });
const P = BOT_INFO.PREFIX;

async function toWebp(png) {
  const sharp = (await import("sharp")).default;
  return sharp(png).resize(SIZE, SIZE, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 90 }).toBuffer();
}

/** Pecah teks jadi baris yang muat di maxW. */
function wrap(g, text, maxW) {
  const lines = [];
  let line = "";
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && g.measureText(next).width > maxW) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

// ─── .smeme ────────────────────────────────────────────────────────────
function drawCaption(g, text, anchor) {
  const maxW = SIZE - 40;
  let fs = 64, lines;
  do {
    g.font = `${fs}px Impact`;
    lines = wrap(g, text, maxW);
    fs -= 4;
  } while ((lines.length * (fs + 8) > SIZE * 0.35 || lines.some((l) => g.measureText(l).width > maxW)) && fs > 16);

  g.font = `${fs + 4}px Impact`;
  g.textAlign = "center";
  g.textBaseline = "top";
  g.lineJoin = "round";
  g.lineWidth = Math.max(4, fs / 7);
  g.strokeStyle = "#000";
  g.fillStyle = "#fff";
  const lh = fs + 12;
  let y = anchor === "top" ? 14 : SIZE - 14 - lines.length * lh;
  for (const l of lines) {
    g.strokeText(l, SIZE / 2, y);
    g.fillText(l, SIZE / 2, y);
    y += lh;
  }
}

command(
  {
    pattern: "smeme",
    fromMe: false,
    desc: "Stiker meme dengan teks atas dan bawah",
    usage: ".smeme teks atas|teks bawah (reply gambar)",
    params: { argsRequired: true, requiresQuoted: "optional", format: "<teks atas>|<teks bawah>", examples: ["smeme kok bisa|ya bisa lah"], description: "Balas gambar (atau kirim gambar dengan caption) untuk dijadikan stiker meme." },
    type: "media",
  },
  async (message, conn) => {
    await withTyping(conn, message.from, async () => {
      try {
        const [topRaw, ...rest] = (getCommandArgs(message.body, "smeme") || "").split("|");
        const top = (topRaw || "").trim().toUpperCase();
        const bottom = rest.join("|").trim().toUpperCase();
        if (!top && !bottom) throw new Error(`Balas gambar dengan teks.\nContoh: ${P}smeme teks atas|teks bawah`);

        const media = await downloadQuotedOrSelf(conn, message, { preferQuoted: true });
        if (!media || media.type !== "image") throw new Error("Balas atau kirim sebuah gambar (bukan stiker/video).");

        const { createCanvas, loadImage } = await canvas();
        const img = await loadImage(media.buffer);
        const cv = createCanvas(SIZE, SIZE);
        const g = cv.getContext("2d");
        g.fillStyle = "#000";
        g.fillRect(0, 0, SIZE, SIZE);
        const scale = Math.max(SIZE / img.width, SIZE / img.height);
        const w = img.width * scale, h = img.height * scale;
        g.drawImage(img, (SIZE - w) / 2, (SIZE - h) / 2, w, h);
        if (top) drawCaption(g, top, "top");
        if (bottom) drawCaption(g, bottom, "bottom");

        await conn.sendMessage(message.from, { sticker: await toWebp(cv.toBuffer("image/png")) }, { quoted: quoteOf(message) });
      } catch (err) {
        await replyFail(conn, message, err?.message || "smeme gagal.");
      }
    });
  }
);

// ─── .qc ───────────────────────────────────────────────────────────────
const NAME_COLORS = ["#e17076", "#eda86c", "#a695e7", "#7bc862", "#6ec9cb", "#65aadd", "#ee7aae"];

command(
  {
    pattern: "qc",
    fromMe: false,
    desc: "Stiker kutipan chat dari teks",
    usage: ".qc <teks> (atau reply pesan)",
    params: { argsRequired: false, requiresQuoted: "optional", format: "<teks>", examples: ["qc halo semuanya"], description: "Membuat stiker bubble chat dari teks atau dari pesan yang di-reply." },
    type: "media",
  },
  async (message, conn) => {
    await withTyping(conn, message.from, async () => {
      try {
        const text = (getCommandArgs(message.body, "qc") || message.quoted?.text || "").trim();
        if (!text) throw new Error(`Tulis teksnya atau reply pesan.\nContoh: ${P}qc halo semuanya`);
        if (text.length > 300) throw new Error("Teks terlalu panjang (maks 300 karakter).");

        const jid = message.quoted?.participant || message.quoted?.sender || message.sender || message.from;
        const number = String(jid).split("@")[0].split(":")[0];
        let name = (message.quoted ? message.quoted.pushName : message.pushName) || "";
        if (!name || /^\d+$/.test(name)) name = `+${number}`;
        const color = NAME_COLORS[Number(number.slice(-3)) % NAME_COLORS.length] || NAME_COLORS[0];

        const { createCanvas } = await canvas();
        const AV = 72, PAD = 20, MAXW = 330, LH = 34;
        const probe = createCanvas(10, 10).getContext("2d");
        probe.font = `26px ${FONT}`;
        const lines = wrap(probe, text, MAXW);
        probe.font = `bold 24px ${FONT}`;
        const textW = Math.max(probe.measureText(name).width, ...lines.map((l) => (probe.font = `26px ${FONT}`, probe.measureText(l).width)));
        const bw = Math.ceil(textW + PAD * 2);
        const bh = PAD + 30 + lines.length * LH + PAD - 6;
        const W = AV + 12 + bw + 8, H = bh + 8;

        const cv = createCanvas(W, H);
        const g = cv.getContext("2d");
        // avatar (inisial)
        g.fillStyle = color;
        g.beginPath();
        g.arc(AV / 2 + 4, 4 + AV / 2, AV / 2, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#fff";
        g.font = `bold 36px ${FONT}`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(Array.from(name.replace(/^\+/, ""))[0]?.toUpperCase() || "?", AV / 2 + 4, 4 + AV / 2 + 2);
        // bubble
        const bx = AV + 12, by = 4;
        g.fillStyle = "#1f2c34";
        g.beginPath();
        g.roundRect(bx, by, bw, bh, 22);
        g.fill();
        g.textAlign = "left";
        g.textBaseline = "top";
        g.fillStyle = color;
        g.font = `bold 24px ${FONT}`;
        g.fillText(name, bx + PAD, by + PAD - 4);
        g.fillStyle = "#e9edef";
        g.font = `26px ${FONT}`;
        lines.forEach((l, i) => g.fillText(l, bx + PAD, by + PAD + 30 + i * LH));

        await conn.sendMessage(message.from, { sticker: await toWebp(cv.toBuffer("image/png")) }, { quoted: quoteOf(message) });
      } catch (err) {
        await replyFail(conn, message, err?.message || "qc gagal.");
      }
    });
  }
);

// ─── .bratvid ──────────────────────────────────────────────────────────
const BRATVID_MAX = 60;

command(
  {
    pattern: "bratvid",
    fromMe: false,
    desc: "Stiker brat animasi (teks muncul kata demi kata)",
    usage: ".bratvid [putih|hitam|hijau] [blur0-3] <teks>",
    params: { argsRequired: false, requiresQuoted: "optional", format: "[putih|hitam|hijau] [blur0-3] <teks>", examples: ["bratvid yang ini anak baik"], description: "Stiker brat bergerak, teks muncul satu per satu." },
    type: "media",
  },
  async (message, conn) => {
    await withTyping(
      conn,
      message.from,
      async () => {
        const files = [];
        try {
          const opt = parseBratArgs(getCommandArgs(message.body, "bratvid"));
          const text = (opt.text || message.quoted?.text || "").trim();
          if (!text) throw new Error(`Tulis teksnya (atau reply pesan).\nContoh: ${P}bratvid yang ini anak baik`);
          if (text.length > BRATVID_MAX) throw new Error(`Teks terlalu panjang untuk stiker animasi (maks ${BRATVID_MAX} karakter).`);

          const sharp = (await import("sharp")).default;
          const words = text.split(/\s+/).filter(Boolean).slice(0, 10);
          const lines = [];
          for (let i = 0; i < words.length; i++) {
            const part = words.slice(0, i + 1).join(" ");
            // Tampilan sama dengan .brat: API dulu (kalau tanpa tema/blur), render lokal sebagai cadangan
            let png;
            if (!opt.theme && !opt.blur) {
              try {
                png = await fetchBratApi(part);
              } catch {
                png = null;
              }
            }
            if (!png) png = await renderBrat({ text: part, theme: opt.theme, blur: opt.blur });
            const small = await sharp(png).resize(SIZE, SIZE).png().toBuffer();
            const f = await writeTempFile(small, `.bv${i}.png`);
            files.push(f);
            lines.push(`file '${f.replace(/\\/g, "/")}'`, `duration ${i === words.length - 1 ? 1.5 : 0.5}`);
          }
          lines.push(`file '${files.at(-1).replace(/\\/g, "/")}'`);
          const list = createTempPath(".txt");
          files.push(list);
          await writeFile(list, lines.join("\n"));

          const out = createTempPath(".webp");
          files.push(out);
          await ffmpegConvert(list, out, (cmd) =>
            cmd
              .inputOptions(["-f", "concat", "-safe", "0"])
              .outputOptions(["-vcodec", "libwebp", "-vf", `fps=10,scale=${SIZE}:${SIZE}`, "-loop", "0", "-an", "-q:v", "45"])
              .format("webp")
          );
          await conn.sendMessage(message.from, { sticker: await readFile(out) }, { quoted: quoteOf(message) });
        } catch (err) {
          await replyFail(conn, message, err?.message || "bratvid gagal.");
        } finally {
          await Promise.all(files.map(safeUnlink));
        }
      },
      { timeoutMs: 90_000 }
    );
  }
);

// ─── .qrcode / .readqr (api.qrserver.com) ──────────────────────────────
command(
  {
    pattern: "qrcode",
    fromMe: false,
    desc: "Buat QR code dari teks atau link",
    usage: ".qrcode <teks atau link>",
    params: { argsRequired: false, requiresQuoted: "optional", format: "<teks>", examples: ["qrcode https://contoh.com"], description: "Mengubah teks atau link jadi gambar QR code. Teks dikirim ke api.qrserver.com." },
    type: "tools",
  },
  async (message, conn) => {
    await withTyping(conn, message.from, async () => {
      try {
        const text = (getCommandArgs(message.body, "qrcode") || message.quoted?.text || "").trim();
        if (!text) throw new Error(`Tulis teks atau link.\nContoh: ${P}qrcode https://contoh.com`);
        if (text.length > 1000) throw new Error("Teks terlalu panjang (maks 1000 karakter).");
        const res = await fetch(`https://api.qrserver.com/v1/create-qr-code/?size=512x512&margin=10&data=${encodeURIComponent(text)}`, { signal: AbortSignal.timeout(20_000) });
        if (!res.ok) throw new Error("Layanan QR sedang bermasalah, coba lagi nanti.");
        await conn.sendMessage(message.from, { image: Buffer.from(await res.arrayBuffer()), caption: "QR code siap ✅" }, { quoted: quoteOf(message) });
      } catch (err) {
        await replyFail(conn, message, err?.name === "TimeoutError" ? "Layanan QR tidak merespons, coba lagi nanti." : err?.message || "qrcode gagal.");
      }
    });
  }
);

command(
  {
    pattern: "readqr",
    fromMe: false,
    desc: "Baca isi QR code dari gambar",
    usage: ".readqr (reply gambar QR)",
    params: { argsRequired: false, requiresQuoted: "optional", format: "", description: "Balas gambar QR code untuk membaca isinya. Gambar dikirim ke api.qrserver.com." },
    type: "tools",
  },
  async (message, conn) => {
    await withTyping(conn, message.from, async () => {
      try {
        const media = await downloadQuotedOrSelf(conn, message, { preferQuoted: true });
        if (!media || media.type !== "image") throw new Error("Balas atau kirim gambar yang berisi QR code.");
        const form = new FormData();
        form.append("file", new Blob([media.buffer], { type: media.mimetype || "image/jpeg" }), "qr.jpg");
        const res = await fetch("https://api.qrserver.com/v1/read-qr-code/", { method: "POST", body: form, signal: AbortSignal.timeout(20_000) });
        if (!res.ok) throw new Error("Layanan QR sedang bermasalah, coba lagi nanti.");
        const json = await res.json();
        const data = json?.[0]?.symbol?.[0]?.data;
        if (!data) throw new Error("QR code tidak terbaca. Coba gambar yang lebih jelas.");
        await conn.sendMessage(message.from, { text: `📷 *Isi QR*\n\n${data}` }, { quoted: quoteOf(message) });
      } catch (err) {
        await replyFail(conn, message, err?.name === "TimeoutError" ? "Layanan QR tidak merespons, coba lagi nanti." : err?.message || "readqr gagal.");
      }
    });
  }
);
